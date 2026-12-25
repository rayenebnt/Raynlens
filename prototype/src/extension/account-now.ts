/// <reference types="chrome" />
// The account logged in from the side panel, as the server knows it now, for the worker: the marks follow its plan, should
// it have changed while the side panel was closed (a payment on the site, a subscription over, the session gone).

import { keepPlan, writeSession } from './keep';
import type { Plan } from '../lib/app';
import { EXTENSION_SERVER, type SnapshotLot } from '../lib/snapshot';

export interface AccountNow {
  plan: Plan;
  /** The car of its free analysis, and that car whole. */
  freeCar: string | null;
  lot: SnapshotLot | null;
}

/** Asked at most this often for the same session. */
const FRESH_MS = 60_000;
let last: { at: number; session: string; is: Promise<AccountNow | null> } | null = null;

/** The account of these headers' session; null when the server does not say. */
export function accountNow(headers: Record<string, string>): Promise<AccountNow | null> {
  const session = headers.Authorization ?? '';
  if (last && last.session === session && Date.now() - last.at < FRESH_MS) return last.is;
  const is = read(headers);
  last = { at: Date.now(), session, is };
  void is.then((a) => {
    if (!a && last?.is === is) last = null;
  });
  return is;
}

async function read(headers: Record<string, string>): Promise<AccountNow | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/account`, { cache: 'no-store', credentials: 'omit', headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const r = (await res.json()) as { account: { plan: Plan; freeCar: string | null } | null; lot?: SnapshotLot | null };
    if (!r.account) await writeSession('');
    const plan: Plan = r.account?.plan ?? 'visitor';
    const freeCar = r.account?.freeCar ?? null;
    await keepPlan(plan, freeCar);
    return { plan, freeCar, lot: freeCar ? (r.lot ?? null) : null };
  } catch {
    return null;
  }
}
