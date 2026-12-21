// The accounts, once they are on (src/config.ts): who a person is, proved by a code sent to their e-mail address, and
// what they paid for, as Stripe tells it (src/stripe.ts). In a database of their own (ACCOUNTS_DB), beside the
// collection's: each account's address, language, car of the free analysis and Stripe customer, its subscriptions and
// passes, its sessions. Neither the browser nor the device is kept: the limits on codes live in memory only, and a code
// waits in the database for ten minutes at most, as a keyed hash.
// Stripe keeps its test payments apart from the real ones: so do the accounts. What was paid with test keys (`live`
// false) opens nothing once the real keys are in, and the other way round.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Lang = 'en' | 'fr' | 'ar';
export const LANGS: readonly Lang[] = ['en', 'fr', 'ar'];
export type PassPlan = 'day' | 'week';
export type SubPlan = 'pro' | 'merchant';
export type PaidPlan = PassPlan | SubPlan;
export type Plan = 'free' | PaidPlan;
export type Billing = 'month' | 'year';
/** Where a session was opened: the site (a cookie), or the browser extension (a token it sends). */
export type Kind = 'web' | 'ext';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** A code works this long, this many tries. */
export const CODE_MS = 10 * MINUTE;
export const CODE_TRIES = 5;
/** At least this long between two codes to one address, and at most so many an hour. */
export const CODE_GAP_MS = 30_000;
export const CODES_PER_HOUR = 5;
/** A session lasts this long; used again a day or more after it was last renewed, it starts again. */
export const SESSION_MS = 90 * DAY;
const RENEW_MS = DAY;
/** Founding members: the first 50 Pro subscribers, at the founding price for as long as they stay. */
export const FOUNDERS_MAX = 50;
/** How long a pass opens the analyses. */
export const PASS_MS: Record<PassPlan, number> = { day: DAY, week: 7 * DAY };

export interface Account {
  id: number;
  /** As typed, in lower case. */
  email: string;
  created: number;
  lang: Lang;
  /** The car of the free analysis, once chosen. */
  freeCar: string | null;
  /** The account's customer at Stripe (in the mode of the keys in use), once it paid or tried to. */
  customer: string | null;
}

/** A subscription as Stripe last told it. */
export interface Subscription {
  /** Stripe's id (sub_…). */
  id: string;
  account: number;
  plan: SubPlan;
  billing: Billing;
  founder: boolean;
  /** Stripe's word: active, trialing, past_due (a payment failed, Stripe tries again), canceled, unpaid, incomplete… */
  status: string;
  /** When the period paid for ends, and the subscription renews. */
  periodEnd: number | null;
  /** Cancelled: it stops at the end of the period. */
  cancelAtEnd: boolean;
  started: number;
}

/** A pass bought: it opens the analyses from `starts` to `ends`. */
export interface Pass {
  /** Stripe's payment page it was bought on (cs_…). */
  id: string;
  account: number;
  plan: PassPlan;
  starts: number;
  ends: number;
}

/** What an account has now. */
export interface Standing {
  plan: Plan;
  billing: Billing;
  founder: boolean;
  /** When the paid plan started. */
  since: number | null;
  /** When a pass ends, or a subscription renews (or stops, cancelled). */
  until: number | null;
  /** A subscription that stops at the end of its period, or a pass. */
  ends: boolean;
  /** A payment of the subscription failed: Stripe tries again, the plan stays on meanwhile. */
  late: boolean;
  /** The subscription it rests on, if any. */
  subscription: string | null;
}

/** The subscriptions that still open the analyses. */
const LIVE = ['active', 'trialing', 'past_due'];

/** An e-mail address as the accounts keep it, or null when it cannot be one. */
export function emailOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z0-9-]{2,}$/.test(e)) return null;
  return e;
}

export const langOf = (raw: unknown): Lang => (LANGS.includes(raw as Lang) ? (raw as Lang) : 'en');

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export type CodeCheck = 'ok' | 'wrong' | 'expired' | 'tries';

interface AccountRow {
  id: number;
  email: string;
  created: number;
  lang: string;
  free_car: string | null;
  customer?: string | null;
}
interface SubRow {
  id: string;
  account: number;
  plan: string;
  billing: string;
  founder: number;
  status: string;
  period_end: number | null;
  cancel_at_end: number;
  started: number;
}
interface PassRow {
  id: string;
  account: number;
  plan: string;
  starts: number;
  ends: number;
}

const accountOf = (r: AccountRow): Account => ({
  id: r.id,
  email: r.email,
  created: r.created,
  lang: langOf(r.lang),
  freeCar: r.free_car,
  customer: r.customer ?? null,
});
const subOf = (r: SubRow): Subscription => ({
  id: r.id,
  account: r.account,
  plan: r.plan === 'merchant' ? 'merchant' : 'pro',
  billing: r.billing === 'year' ? 'year' : 'month',
  founder: r.founder === 1,
  status: r.status,
  periodEnd: r.period_end,
  cancelAtEnd: r.cancel_at_end === 1,
  started: r.started,
});
const passOf = (r: PassRow): Pass => ({ id: r.id, account: r.account, plan: r.plan === 'week' ? 'week' : 'day', starts: r.starts, ends: r.ends });

export interface AccountsOptions {
  now?: () => number;
  /** Stripe's real payments (keys sk_live_…), or its test ones. */
  live?: boolean;
}

export function openAccounts(path: string, o: AccountsOptions = {}) {
  const now = o.now ?? Date.now;
  const live = o.live ? 1 : 0;
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      created INTEGER NOT NULL,
      lang TEXT NOT NULL DEFAULT 'en',
      free_car TEXT
    );
    -- The account's customer at Stripe, in each of its modes: test, or real (live 1).
    CREATE TABLE IF NOT EXISTS customers (
      account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      live INTEGER NOT NULL,
      id TEXT NOT NULL UNIQUE,
      PRIMARY KEY (account, live)
    );
    CREATE TABLE IF NOT EXISTS codes (
      email TEXT PRIMARY KEY,
      hash TEXT NOT NULL,
      expires INTEGER NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY,
      account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      renewed INTEGER NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account);
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      plan TEXT NOT NULL,
      billing TEXT NOT NULL,
      founder INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      period_end INTEGER,
      cancel_at_end INTEGER NOT NULL DEFAULT 0,
      started INTEGER NOT NULL,
      updated INTEGER NOT NULL,
      live INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS subscriptions_account ON subscriptions(account);
    CREATE TABLE IF NOT EXISTS passes (
      id TEXT PRIMARY KEY,
      account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      plan TEXT NOT NULL,
      starts INTEGER NOT NULL,
      ends INTEGER NOT NULL,
      live INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS passes_account ON passes(account);
    -- Founding places taken, for good: a founder who leaves does not give the place back.
    CREATE TABLE IF NOT EXISTS founders (subscription TEXT PRIMARY KEY, at INTEGER NOT NULL, live INTEGER NOT NULL);
    -- Stripe's notices already handled: each one counts once.
    CREATE TABLE IF NOT EXISTS stripe_events (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  const setting = (key: string): string | null =>
    (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
  const setSetting = (key: string, value: string | null) => {
    if (value === null) db.prepare('DELETE FROM settings WHERE key = ?').run(key);
    else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  };

  // The key of the codes' hashes: made once, it stays with the accounts.
  let secret = setting('code_secret');
  if (!secret) {
    secret = randomBytes(32).toString('hex');
    setSetting('code_secret', secret);
  }
  const codeHash = (email: string, code: string) => createHmac('sha256', secret).update(`${email}:${code}`).digest();

  /** The codes sent lately to each address, in memory only. */
  const sent = new Map<string, number[]>();

  /** An account with its customer in the mode of the keys in use. */
  const ACCOUNT = 'SELECT a.*, c.id AS customer FROM accounts a LEFT JOIN customers c ON c.account = a.id AND c.live = ?';
  const byId = (id: number): Account | null => {
    const r = db.prepare(`${ACCOUNT} WHERE a.id = ?`).get(live, id) as AccountRow | undefined;
    return r ? accountOf(r) : null;
  };

  function subscriptionsOf(account: number): Subscription[] {
    return (
      db.prepare('SELECT * FROM subscriptions WHERE account = ? AND live = ? ORDER BY started DESC').all(account, live) as unknown as SubRow[]
    ).map(subOf);
  }

  return {
    setting,
    setSetting,

    /**
     * A new code for this address, or how long to wait before the next one. A new code replaces the one before.
     */
    newCode(email: string): { code: string } | { wait: number } {
      const at = now();
      const recent = (sent.get(email) ?? []).filter((t) => t > at - HOUR);
      const last = recent.at(-1);
      if (last !== undefined && at - last < CODE_GAP_MS) return { wait: CODE_GAP_MS - (at - last) };
      if (recent.length >= CODES_PER_HOUR) return { wait: (recent[0] ?? at) + HOUR - at };
      recent.push(at);
      sent.set(email, recent);
      // Codes past their time go: an address that asked and never came back stays no longer.
      db.prepare('DELETE FROM codes WHERE expires <= ?').run(at);
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      db.prepare(
        'INSERT INTO codes (email, hash, expires, tries) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, tries = 0',
      ).run(email, codeHash(email, code).toString('hex'), at + CODE_MS);
      return { code };
    },

    /** Checks a code typed for this address: right, it is used up; wrong five times, it is too. */
    checkCode(email: string, code: string): CodeCheck {
      const at = now();
      const row = db.prepare('SELECT hash, expires, tries FROM codes WHERE email = ?').get(email) as
        | { hash: string; expires: number; tries: number }
        | undefined;
      if (!row || row.expires <= at) {
        if (row) db.prepare('DELETE FROM codes WHERE email = ?').run(email);
        return 'expired';
      }
      if (row.tries >= CODE_TRIES) return 'tries';
      const typed = code.replace(/\s+/g, '');
      const right = /^\d{6}$/.test(typed) && timingSafeEqual(codeHash(email, typed), Buffer.from(row.hash, 'hex'));
      if (right) {
        db.prepare('DELETE FROM codes WHERE email = ?').run(email);
        sent.delete(email);
        return 'ok';
      }
      db.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ?').run(email);
      return row.tries + 1 >= CODE_TRIES ? 'tries' : 'wrong';
    },

    /** The account of this address, made now if it has none. */
    accountFor(email: string, lang: Lang): { account: Account; created: boolean } {
      const r = db.prepare(`${ACCOUNT} WHERE a.email = ?`).get(live, email) as AccountRow | undefined;
      if (r) return { account: accountOf(r), created: false };
      const id = Number(db.prepare('INSERT INTO accounts (email, created, lang) VALUES (?, ?, ?)').run(email, now(), lang).lastInsertRowid);
      return { account: byId(id)!, created: true };
    },

    byId,

    byCustomer(customer: string): Account | null {
      const r = db.prepare('SELECT account FROM customers WHERE id = ?').get(customer) as { account: number } | undefined;
      return r ? byId(r.account) : null;
    },

    /** The account's customer at Stripe, in the mode of the keys in use: a new one replaces one Stripe no longer has. */
    setCustomer(account: number, customer: string): void {
      db.prepare('INSERT INTO customers (account, live, id) VALUES (?, ?, ?) ON CONFLICT(account, live) DO UPDATE SET id = excluded.id').run(
        account,
        live,
        customer,
      );
    },

    setLang(account: number, lang: Lang): void {
      db.prepare('UPDATE accounts SET lang = ? WHERE id = ?').run(lang, account);
    },

    /** Spends the free analysis on this car: once per account. False when it was spent already. */
    setFreeCar(account: number, car: string): boolean {
      return db.prepare('UPDATE accounts SET free_car = ? WHERE id = ? AND free_car IS NULL').run(car, account).changes === 1;
    },

    /** A new session for the account: its token, given once (only its hash is kept). */
    newSession(account: number, kind: Kind): string {
      const token = randomBytes(32).toString('base64url');
      const at = now();
      db.prepare('INSERT INTO sessions (hash, account, kind, renewed, expires) VALUES (?, ?, ?, ?, ?)').run(tokenHash(token), account, kind, at, at + SESSION_MS);
      return token;
    },

    /** The account a session token opens, renewed once a day at most; null when it is unknown or over. */
    session(token: string): { account: Account; kind: Kind } | null {
      if (!token || token.length > 200) return null;
      const at = now();
      const hash = tokenHash(token);
      const row = db.prepare('SELECT account, kind, renewed, expires FROM sessions WHERE hash = ?').get(hash) as
        | { account: number; kind: string; renewed: number; expires: number }
        | undefined;
      if (!row) return null;
      if (row.expires <= at) {
        db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash);
        return null;
      }
      if (at - row.renewed >= RENEW_MS) db.prepare('UPDATE sessions SET renewed = ?, expires = ? WHERE hash = ?').run(at, at + SESSION_MS, hash);
      const account = byId(row.account);
      return account ? { account, kind: row.kind === 'ext' ? 'ext' : 'web' } : null;
    },

    endSession(token: string): void {
      db.prepare('DELETE FROM sessions WHERE hash = ?').run(tokenHash(token));
    },

    /** Ends every session of the account but this one (none: all of them). */
    endOtherSessions(account: number, keep?: string): void {
      if (keep) db.prepare('DELETE FROM sessions WHERE account = ? AND hash <> ?').run(account, tokenHash(keep));
      else db.prepare('DELETE FROM sessions WHERE account = ?').run(account);
    },

    /** What the account has now: its subscription if one is on (Merchant before Pro), else its pass, else nothing paid. */
    standing(account: number): Standing {
      const at = now();
      const subs = subscriptionsOf(account).filter((s) => LIVE.includes(s.status));
      const sub = subs.find((s) => s.plan === 'merchant') ?? subs[0];
      if (sub) {
        return {
          plan: sub.plan,
          billing: sub.billing,
          founder: sub.founder,
          since: sub.started,
          until: sub.periodEnd,
          ends: sub.cancelAtEnd,
          late: sub.status === 'past_due',
          subscription: sub.id,
        };
      }
      const pass = db
        .prepare('SELECT * FROM passes WHERE account = ? AND live = ? AND starts <= ? AND ends > ? ORDER BY ends DESC LIMIT 1')
        .get(account, live, at, at) as PassRow | undefined;
      if (pass) {
        const p = passOf(pass);
        // Passes bought one after the other follow each other: the plan runs to the end of the last one.
        const last = (db.prepare('SELECT max(ends) AS ends FROM passes WHERE account = ? AND live = ?').get(account, live) as { ends: number }).ends;
        return { plan: p.plan, billing: 'month', founder: false, since: p.starts, until: last, ends: true, late: false, subscription: null };
      }
      return { plan: 'free', billing: 'month', founder: false, since: null, until: null, ends: false, late: false, subscription: null };
    },

    subscriptions: subscriptionsOf,

    subscription(id: string): Subscription | null {
      const r = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND live = ?').get(id, live) as SubRow | undefined;
      return r ? subOf(r) : null;
    },

    /** Records a subscription as Stripe tells it; a founding price takes one of the founding places for good. */
    putSubscription(s: Subscription): void {
      db.prepare(
        `INSERT INTO subscriptions (id, account, plan, billing, founder, status, period_end, cancel_at_end, started, updated, live)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET plan = excluded.plan, billing = excluded.billing, founder = excluded.founder,
           status = excluded.status, period_end = excluded.period_end, cancel_at_end = excluded.cancel_at_end, updated = excluded.updated`,
      ).run(s.id, s.account, s.plan, s.billing, s.founder ? 1 : 0, s.status, s.periodEnd, s.cancelAtEnd ? 1 : 0, s.started, now(), live);
      if (s.founder) db.prepare('INSERT OR IGNORE INTO founders (subscription, at, live) VALUES (?, ?, ?)').run(s.id, now(), live);
    },

    /** The founding places taken so far. */
    foundersTaken(): number {
      return (db.prepare('SELECT count(*) AS n FROM founders WHERE live = ?').get(live) as { n: number }).n;
    },

    /**
     * Records a pass bought at `at`, once per payment page: it starts then, or at the end of a pass still running, so
     * that two passes follow each other.
     */
    addPass(id: string, account: number, plan: PassPlan, at: number): Pass {
      const known = db.prepare('SELECT * FROM passes WHERE id = ?').get(id) as PassRow | undefined;
      if (known) return passOf(known);
      const running = (db.prepare('SELECT max(ends) AS ends FROM passes WHERE account = ? AND live = ?').get(account, live) as { ends: number | null })
        .ends;
      const starts = Math.max(at, running ?? 0);
      const pass: Pass = { id, account, plan, starts, ends: starts + PASS_MS[plan] };
      db.prepare('INSERT INTO passes (id, account, plan, starts, ends, live) VALUES (?, ?, ?, ?, ?, ?)').run(id, account, plan, starts, pass.ends, live);
      return pass;
    },

    /** True the first time Stripe's notice `id` is seen, false after: each notice counts once. */
    firstEvent(id: string): boolean {
      return db.prepare('INSERT OR IGNORE INTO stripe_events (id, at) VALUES (?, ?)').run(id, now()).changes === 1;
    },

    /** Forgets a notice, so that Stripe's next try counts: its handling failed. */
    forgetEvent(id: string): void {
      db.prepare('DELETE FROM stripe_events WHERE id = ?').run(id);
    },

    /** Deletes the account, its sessions, subscriptions and passes. */
    deleteAccount(account: number): void {
      db.prepare('DELETE FROM accounts WHERE id = ?').run(account);
    },

    /** How many accounts, and how many pay now: for the server's status, no address. */
    counts(): { accounts: number; paying: number } {
      const at = now();
      const accounts = (db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }).n;
      const paying = (
        db
          .prepare(
            `SELECT count(DISTINCT account) AS n FROM (
               SELECT account FROM subscriptions WHERE live = ? AND status IN ('active', 'trialing', 'past_due')
               UNION SELECT account FROM passes WHERE live = ? AND starts <= ? AND ends > ?)`,
          )
          .get(live, live, at, at) as { n: number }
      ).n;
      return { accounts, paying };
    },

    close(): void {
      db.close();
    },
  };
}

export type Accounts = ReturnType<typeof openAccounts>;
