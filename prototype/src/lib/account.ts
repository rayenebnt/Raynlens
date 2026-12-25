// The real accounts, when the Raynlens server has them on: it then adds a raynlens:accounts meta to the page
// (server/src/web.ts). The person logs in with a code sent by e-mail, the server keeps the session in a cookie the page
// cannot read, and payments go through Stripe's own pages: its payment page and its customer portal (invoices, card,
// change of plan, cancellation). Without the meta, the account stays simulated in the browser (lib/app.tsx).
//
// The server's answer about the account is kept here, outside React: the page reads it before it starts (main.tsx), and
// lib/live.ts reads it again with the lots, so a payment or a cancellation recorded by Stripe shows by itself.
//
// The extension's side panel uses the same accounts: it asks the server whether it has them on and adds the meta itself
// (extension/panel/main.tsx). Its session is a token the server gives it at log-in, sent with its requests
// (lib/snapshot.ts, keyHeaders), as the extension cannot count on the site's cookie.

import { useSyncExternalStore } from 'react';
import { apiBase, EXTENSION_SERVER, extSession, keyHeaders, setSession, type SnapshotLot } from './snapshot';

/** The accounts are real: the server has them on. Read once, before the app starts. */
export const ACCOUNTS_ON =
  typeof document !== 'undefined' && document.querySelector<HTMLMetaElement>('meta[name="raynlens:accounts"]')?.content === 'on';

/** Founding members: the first 50 Pro subscribers. The server says how many places are taken. */
export const FOUNDERS = { max: 50, taken: 13 };

export type ServerPlan = 'free' | 'day' | 'week' | 'pro' | 'merchant';

/** The account as the server gives it (server/src/account-routes.ts, accountView). */
export interface ServerAccount {
  email: string;
  plan: ServerPlan;
  billing: 'month' | 'year';
  founder: boolean;
  freeCar: string | null;
  /** When the paid plan started, or the account was made. */
  since: number;
  /** When a pass ends, or a subscription renews (or stops, cancelled). */
  until: number | null;
  /** A subscription that stops at the end of its period. */
  ends: boolean;
  /** A payment of the subscription failed: Stripe tries again, the plan stays on meanwhile. */
  late: boolean;
  /** Something was paid: Stripe's customer portal has the invoices. */
  portal: boolean;
}

interface Founders {
  max: number;
  taken: number;
}

/** What GET /api/account answers. */
export interface AccountRead {
  account: ServerAccount | null;
  founders: Founders;
  /** The car of the free analysis, whole. */
  lot: SnapshotLot | null;
}

/** What POST /api/auth/verify answers. */
export interface Verified {
  account: ServerAccount;
  /** The address had no account: it was made now. */
  created: boolean;
  founders: Founders;
  /** The extension's session, which it keeps (the site's is in a cookie). */
  token?: string;
}

/**
 * A refusal of the server, by its word: email, wait, mail (the code was not sent), wrong, expired, tries (the code),
 * paid, spent, car (the free analysis), subscribed, payment, no_customer, signed_out; network when it did not answer.
 */
export class AccountError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    /** For `wait`: how long, in ms. */
    readonly wait: number | null = null,
  ) {
    super(`${status} ${code}`);
  }
}

// ---------------------------------------------------------------- what the page knows of the account

let current: ServerAccount | null = null;
/** The car of the free analysis, whole, as the server last gave it. */
let openLot: SnapshotLot | null = null;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The account the server last gave, or null when logged out; the page draws again when it changes. */
export function useServerAccount(): ServerAccount | null {
  return useSyncExternalStore(subscribe, () => current);
}

export const serverAccount = () => current;

/** The account changed: what the server said, and the founding places with it. */
export function setServerAccount(account: ServerAccount | null, founders?: Founders): void {
  if (founders) Object.assign(FOUNDERS, { max: founders.max, taken: founders.taken });
  if (JSON.stringify(account) === JSON.stringify(current)) return;
  current = account;
  if (!account?.freeCar) openLot = null;
  for (const l of listeners) l();
}

/** The cars the account sees whole besides the lots: its free analysis, if it has one (lib/data.ts adds them). */
export const openLots = (): SnapshotLot[] => (openLot ? [openLot] : []);

/**
 * Counts the changes the page makes to the account (code checked, free analysis, log-out, delete), once as each starts
 * and once as it ends: a reading of the account begun before then may not have it, and is not kept.
 */
let changes = 0;

async function change<R>(run: () => Promise<R>): Promise<R> {
  changes++;
  try {
    return await run();
  } finally {
    changes++;
  }
}

// ---------------------------------------------------------------- the requests

async function call<R>(path: string, body?: Record<string, unknown>): Promise<R> {
  const api = apiBase();
  if (!api) throw new AccountError(0, 'network');
  // The site's session is its cookie; the extension's goes in a header, with its access code.
  const credentials: RequestCredentials = EXTENSION_SERVER ? 'omit' : 'same-origin';
  // The extension opens on its last lots when its server is silent: it does not wait for the account for ever.
  const signal = EXTENSION_SERVER ? AbortSignal.timeout(20_000) : null;
  let res: Response;
  try {
    res = await fetch(
      `${api}${path}`,
      body === undefined
        ? { cache: 'no-store', credentials, headers: keyHeaders(), signal }
        : { method: 'POST', credentials, headers: { 'Content-Type': 'application/json', ...keyHeaders() }, body: JSON.stringify(body), signal },
    );
  } catch {
    throw new AccountError(0, 'network');
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* not JSON: a proxy's page */
  }
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : res.status === 401 ? 'signed_out' : 'network';
    throw new AccountError(res.status, code, typeof data.wait === 'number' ? data.wait : null);
  }
  return data as R;
}

/** The account now, with the car of its free analysis: kept here, unless the page changed it meanwhile, and given back. */
export async function readAccount(): Promise<AccountRead> {
  const at = changes;
  const r = await call<AccountRead>('account');
  if (at !== changes) return r;
  // The extension's session is over (logged out elsewhere, the account deleted): it is let go.
  if (!r.account && extSession()) setSession('');
  openLot = r.account?.freeCar && r.lot ? r.lot : null;
  setServerAccount(r.account, r.founders);
  return r;
}

/** Sends a 6-digit code to the address. */
export const startCode = (email: string, lang: string) => call<{ sent: true }>('auth/start', { email, lang });

/** Checks the code: the session opens (a cookie only the server reads), and the account is known. */
export const verifyCode = (email: string, code: string, lang: string): Promise<Verified> =>
  change(async () => {
    const r = await call<Verified>('auth/verify', { email, code, lang, kind: EXTENSION_SERVER ? 'ext' : 'web' });
    if (r.token) setSession(r.token);
    openLot = null;
    setServerAccount(r.account, r.founders);
    return r;
  });

export const logOut = (): Promise<void> =>
  change(async () => {
    await call('auth/logout', {});
    setSession('');
    openLot = null;
    setServerAccount(null);
  });

/**
 * Spends the free analysis on a car: the car comes back whole, with the account. The caller puts the car in the lists,
 * then the account (setServerAccount), so that the page draws both at once.
 */
export const spendFreeCar = (car: string): Promise<{ account: ServerAccount; lot: SnapshotLot }> =>
  change(async () => {
    const r = await call<{ account: ServerAccount; lot: SnapshotLot }>('account/free-car', { car });
    openLot = r.lot;
    return r;
  });

export const deleteAccount = (): Promise<void> =>
  change(async () => {
    await call('account/delete', {});
    setSession('');
    openLot = null;
    setServerAccount(null);
  });

/** Where on the site to come back to after Stripe: the page's address after the #, or nothing. */
const backHere = () => (/^#[a-z0-9-]{1,60}$/i.test(window.location.hash) ? window.location.hash : '');

/**
 * Stripe's payment page for an offer, or its customer portal for a subscriber who changes plan: the browser goes there.
 * `then` is kept for the return (lib/app.tsx reads it).
 */
export async function goPay(offer: { plan: string; billing: string }, lang: string, then?: string): Promise<void> {
  const r = await call<{ url: string }>('pay/checkout', { plan: offer.plan, billing: offer.billing, lang, back: backHere() });
  try {
    if (then) sessionStorage.setItem(THEN_KEY, then);
    else sessionStorage.removeItem(THEN_KEY);
  } catch {
    /* blocked storage: the return only says the plan is on */
  }
  window.location.assign(r.url);
}

/** Stripe's customer portal: invoices, card, change of plan, cancellation. The browser goes there. */
export async function goPortal(): Promise<void> {
  const r = await call<{ url: string }>('pay/portal', { back: backHere() || '#account' });
  window.location.assign(r.url);
}

// ---------------------------------------------------------------- back from Stripe

const THEN_KEY = 'raynlens.then';

/**
 * Back from Stripe's payment page (server/src/account-routes.ts, /api/pay/done): `?paid=<plan>` once recorded, or
 * `?paid=wait` while Stripe's notice is on its way. Read once, then taken out of the address.
 */
export function takePaid(): { plan: string; then: string | null } | null {
  const url = new URL(window.location.href);
  const plan = url.searchParams.get('paid');
  if (!plan) return null;
  url.searchParams.delete('paid');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  let then: string | null = null;
  try {
    then = sessionStorage.getItem(THEN_KEY);
    sessionStorage.removeItem(THEN_KEY);
  } catch {
    /* blocked storage */
  }
  return /^(day|week|pro|merchant|wait)$/.test(plan) ? { plan, then } : null;
}
