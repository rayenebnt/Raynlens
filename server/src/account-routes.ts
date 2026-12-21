// The accounts on the web, once they are on (src/config.ts):
//   POST /api/auth/start        {email, lang}            sends a code to the address
//   POST /api/auth/verify       {email, code, lang, kind} opens a session: a cookie on the site, a token for the extension
//   POST /api/auth/logout                                ends it
//   GET  /api/account                                    the account and what it has; the car of its free analysis, whole
//   POST /api/account/free-car  {car}                    spends the free analysis on a car
//   POST /api/account/delete                             deletes the account (its subscription ended first)
//   POST /api/pay/checkout      {plan, billing, back}    Stripe's payment page for an offer
//   POST /api/pay/portal        {back}                   Stripe's customer portal: invoices, card, plan, cancellation
//   GET  /api/pay/done?session_id=…&back=…               where Stripe sends the buyer back: recorded, then the site
//   POST /api/stripe/webhook                             Stripe's notices, checked by their signature
// A session is a token: the site keeps it in a cookie only the server reads (HttpOnly), the extension sends it in its
// Authorization header. Requests that change something must come from the site or the extension (their Origin), with
// JSON: another site cannot make a browser send them.
import type { IncomingMessage } from 'node:http';
import { emailOf, FOUNDERS_MAX, langOf, type Account, type Accounts, type Kind, type Standing } from './accounts.ts';
import type { Access, PubLot } from './access.ts';
import type { Mailer } from './mail.ts';
import { StripeError, type Stripe } from './stripe.ts';

export const SESSION_COOKIE = 'raynlens_session';
const SESSION_MAX_AGE_S = 90 * 86_400;
/** Per address of the network, in memory only: codes asked and codes tried in an hour. */
const STARTS_PER_HOUR = 12;
const TRIES_PER_HOUR = 40;
const HOUR = 3_600_000;
/** Where on the site a buyer goes back to: one of its addresses after the #. */
const BACK = /^#[a-z0-9-]{1,60}$/i;

/** Who asks: their account and what it has, and what of the analyses they may see. */
export interface Viewer {
  account: Account | null;
  standing: Standing | null;
  /** Their session's token, to end it. */
  token: string | null;
  kind: Kind | null;
  /** Every analysis whole: a paid plan. */
  full: boolean;
  /** The cars they see whole all the same: their free analysis. */
  open: Set<string>;
}

export interface Reply {
  json(status: number, data: unknown, headers?: Record<string, string>): void;
  redirect(location: string, headers?: Record<string, string>): void;
}

export interface AccountRoutesOptions {
  accounts: Accounts;
  stripe: Stripe;
  mailer: Mailer;
  access: Access;
  /** The site's address (PUBLIC_URL): the origin the site's requests come from. */
  publicUrl: string;
  log: (msg: string) => void;
  now?: () => number;
}

const cookieOf = (req: IncomingMessage, name: string): string | null => {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(String(req.headers.cookie ?? ''));
  return m?.[1] ? m[1] : null;
};

/** The address of the network a request comes from, through the host's proxy: its last hop. In memory only. */
const addressOf = (req: IncomingMessage): string => {
  const fwd = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return fwd.at(-1) ?? req.socket.remoteAddress ?? '?';
};

/** The body of a request, up to `max` bytes. */
export async function bodyOf(req: IncomingMessage, max: number): Promise<Buffer | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) return null;
    parts.push(chunk as Buffer);
  }
  return Buffer.concat(parts);
}

export function createAccountRoutes(o: AccountRoutesOptions) {
  const now = o.now ?? Date.now;
  const site = new URL(o.publicUrl).origin;
  const https = site.startsWith('https:');
  const hits = { start: new Map<string, number[]>(), verify: new Map<string, number[]>() };

  /** Counts a request of this address; false past the hour's limit. */
  function allow(kind: keyof typeof hits, address: string, max: number): boolean {
    const at = now();
    const map = hits[kind];
    const recent = (map.get(address) ?? []).filter((t) => t > at - HOUR);
    if (recent.length >= max) return false;
    recent.push(at);
    map.set(address, recent);
    // The addresses of the hour past go.
    if (map.size > 5_000) for (const [k, v] of map) if (!v.some((t) => t > at - HOUR)) map.delete(k);
    return true;
  }

  const sessionCookie = (token: string, maxAge = SESSION_MAX_AGE_S) =>
    `${SESSION_COOKIE}=${token}; Path=/api; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${https ? '; Secure' : ''}`;

  /** The token a request carries: the site's cookie, the extension's header, or (the extension's live channel) its address. */
  function tokenOf(req: IncomingMessage, url: URL): { token: string; kind: Kind } | null {
    const auth = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(String(req.headers.authorization ?? ''))?.[1];
    if (auth) return { token: auth, kind: 'ext' };
    const cookie = cookieOf(req, SESSION_COOKIE);
    if (cookie && /^[A-Za-z0-9_-]{20,200}$/.test(cookie)) return { token: cookie, kind: 'web' };
    const param = url.pathname === '/api/live' ? url.searchParams.get('session') : null;
    if (param && /^[A-Za-z0-9_-]{20,200}$/.test(param)) return { token: param, kind: 'ext' };
    return null;
  }

  function viewerOf(req: IncomingMessage, url: URL): Viewer {
    const t = tokenOf(req, url);
    const s = t ? o.accounts.session(t.token) : null;
    if (!s) return { account: null, standing: null, token: null, kind: null, full: false, open: new Set() };
    const standing = o.accounts.standing(s.account.id);
    return {
      account: s.account,
      standing,
      token: t!.token,
      kind: s.kind,
      full: standing.plan !== 'free',
      open: new Set(s.account.freeCar ? [s.account.freeCar] : []),
    };
  }

  /** The account as the site and the extension read it. */
  function accountView(a: Account, s: Standing) {
    return {
      email: a.email,
      plan: s.plan,
      billing: s.billing,
      founder: s.founder,
      freeCar: a.freeCar,
      since: s.since ?? a.created,
      until: s.until,
      ends: s.ends,
      late: s.late,
      /** Something was paid: Stripe's customer portal has the invoices. */
      portal: a.customer !== null,
    };
  }
  const founders = () => ({ max: FOUNDERS_MAX, taken: FOUNDERS_MAX - o.stripe.foundersLeft() });

  /** Requests that change something come from the site or the extension, with JSON. */
  function fromUs(req: IncomingMessage): boolean {
    const origin = String(req.headers.origin ?? '');
    const sameSite = origin === site || /^chrome-extension:\/\/[a-p]{32}$/.test(origin);
    return sameSite && /^application\/json\b/.test(String(req.headers['content-type'] ?? ''));
  }

  async function jsonOf(req: IncomingMessage): Promise<Record<string, unknown> | null> {
    const raw = await bodyOf(req, 10_000);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw.toString('utf8') || '{}') as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  /** The lot of a free analysis, whole, for a viewer who sees the others without their figures. */
  const freeLotOf = (v: Viewer): PubLot | undefined => (v.account?.freeCar && !v.full ? o.access.whole(v.account.freeCar) : undefined);

  const backOf = (raw: unknown) => (typeof raw === 'string' && BACK.test(raw) ? raw : '');

  /** Says what went wrong with Stripe, without its details to the browser. */
  function stripeFailed(reply: Reply, err: unknown, what: string) {
    if (err instanceof StripeError && err.status === 409) return reply.json(409, { error: err.code ?? 'conflict' });
    o.log(`pay: ${what}: ${(err as Error).message}`);
    reply.json(502, { error: 'payment' });
  }

  /** Answers one of the accounts' addresses; false when the address is not one of them. */
  async function handle(req: IncomingMessage, url: URL, reply: Reply): Promise<boolean> {
    const p = url.pathname;
    const method = req.method ?? 'GET';
    /** Answers, and says the address was one of the accounts'. */
    const answer = (status: number, data: unknown, headers?: Record<string, string>) => {
      reply.json(status, data, headers);
      return true;
    };

    if (p === '/api/stripe/webhook') {
      if (method !== 'POST') return answer(405, { error: 'method' });
      const body = await bodyOf(req, 1_000_000);
      if (!body) return answer(413, { error: 'too_large' });
      try {
        const ok = await o.stripe.webhook(body, typeof req.headers['stripe-signature'] === 'string' ? req.headers['stripe-signature'] : undefined);
        reply.json(ok ? 200 : 400, ok ? { received: true } : { error: 'signature' });
      } catch (err) {
        o.log(`pay: a notice from Stripe failed: ${(err as Error).message}`);
        reply.json(500, { error: 'failed' });
      }
      return true;
    }

    if (p === '/api/account' && (method === 'GET' || method === 'HEAD')) {
      const v = viewerOf(req, url);
      if (!v.account || !v.standing) return answer(200, { account: null, founders: founders() });
      // A renewal whose notice was lost: Stripe is asked again.
      if (v.standing.until !== null && v.standing.until < now() && v.standing.subscription) {
        await o.stripe.refresh(v.account).catch((err: unknown) => o.log(`pay: subscription not read again: ${(err as Error).message}`));
        v.standing = o.accounts.standing(v.account.id);
      }
      reply.json(200, { account: accountView(v.account, v.standing), founders: founders(), lot: freeLotOf(v) ?? null });
      return true;
    }

    if (p === '/api/pay/done' && (method === 'GET' || method === 'HEAD')) {
      const back = backOf(url.searchParams.get('back'));
      const v = viewerOf(req, url);
      let plan: string | null = null;
      if (v.account) {
        try {
          plan = (await o.stripe.done(v.account, String(url.searchParams.get('session_id') ?? '')))?.plan ?? null;
        } catch (err) {
          o.log(`pay: the payment page was not read back: ${(err as Error).message}`);
        }
      }
      // Paid but not recorded yet (another browser, Stripe slow): Stripe's notice records it in a moment.
      reply.redirect(`/?paid=${plan ?? 'wait'}${back}`);
      return true;
    }

    const posts = ['/api/auth/start', '/api/auth/verify', '/api/auth/logout', '/api/account/free-car', '/api/account/delete', '/api/pay/checkout', '/api/pay/portal'];
    if (!posts.includes(p)) return false;
    if (method !== 'POST') return answer(405, { error: 'method' });
    if (!fromUs(req)) {
      req.resume();
      return answer(403, { error: 'origin' });
    }
    const body = await jsonOf(req);
    if (!body) return answer(400, { error: 'body' });

    if (p === '/api/auth/start') {
      const email = emailOf(body.email);
      if (!email) return answer(400, { error: 'email' });
      if (!allow('start', addressOf(req), STARTS_PER_HOUR)) return answer(429, { error: 'wait', wait: HOUR });
      const made = o.accounts.newCode(email);
      if ('wait' in made) return answer(429, { error: 'wait', wait: made.wait });
      try {
        await o.mailer.sendCode(email, made.code, langOf(body.lang));
      } catch (err) {
        o.log(`auth: the code was not sent: ${(err as Error).message}`);
        return answer(502, { error: 'mail' });
      }
      reply.json(200, { sent: true });
      return true;
    }

    if (p === '/api/auth/verify') {
      const email = emailOf(body.email);
      if (!email || typeof body.code !== 'string') return answer(400, { error: 'code' });
      if (!allow('verify', addressOf(req), TRIES_PER_HOUR)) return answer(429, { error: 'wait', wait: HOUR });
      const check = o.accounts.checkCode(email, body.code);
      if (check !== 'ok') return answer(400, { error: check });
      const lang = langOf(body.lang);
      const { account, created } = o.accounts.accountFor(email, lang);
      if (!created) o.accounts.setLang(account.id, lang);
      const kind: Kind = body.kind === 'ext' ? 'ext' : 'web';
      const token = o.accounts.newSession(account.id, kind);
      const standing = o.accounts.standing(account.id);
      const data = { account: accountView(account, standing), created, founders: founders() };
      if (kind === 'ext') reply.json(200, { ...data, token });
      else reply.json(200, data, { 'Set-Cookie': sessionCookie(token) });
      return true;
    }

    const v = viewerOf(req, url);
    if (p === '/api/auth/logout') {
      if (v.token) o.accounts.endSession(v.token);
      reply.json(200, { done: true }, { 'Set-Cookie': sessionCookie('', 0) });
      return true;
    }
    if (!v.account || !v.standing) return answer(401, { error: 'signed_out' });

    if (p === '/api/account/free-car') {
      const car = typeof body.car === 'string' ? body.car : '';
      if (v.full) return answer(409, { error: 'paid' });
      if (v.account.freeCar) return answer(409, { error: 'spent', car: v.account.freeCar });
      const lot = /^(?:mh-|aw-)?\d{1,12}$/.test(car) ? o.access.whole(car) : undefined;
      if (!lot) return answer(404, { error: 'car' });
      if (!o.accounts.setFreeCar(v.account.id, car)) return answer(409, { error: 'spent' });
      const account = o.accounts.byId(v.account.id)!;
      reply.json(200, { account: accountView(account, v.standing), lot });
      return true;
    }

    if (p === '/api/account/delete') {
      if (o.stripe.hasLiveSubscription(v.account)) return answer(409, { error: 'subscribed' });
      o.accounts.deleteAccount(v.account.id);
      reply.json(200, { done: true }, { 'Set-Cookie': sessionCookie('', 0) });
      return true;
    }

    if (p === '/api/pay/checkout') {
      const plan = body.plan;
      if (plan !== 'day' && plan !== 'week' && plan !== 'pro' && plan !== 'merchant') return answer(400, { error: 'plan' });
      try {
        const page = await o.stripe.checkout(v.account, { plan, billing: body.billing === 'year' ? 'year' : 'month' }, langOf(body.lang), backOf(body.back));
        reply.json(200, page);
      } catch (err) {
        stripeFailed(reply, err, 'the payment page was not made');
      }
      return true;
    }

    if (p === '/api/pay/portal') {
      try {
        reply.json(200, await o.stripe.portal(v.account, backOf(body.back) || '#account'));
      } catch (err) {
        stripeFailed(reply, err, 'the customer portal was not opened');
      }
      return true;
    }
    return false;
  }

  return { handle, viewerOf };
}

export type AccountRoutes = ReturnType<typeof createAccountRoutes>;
