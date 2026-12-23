/// <reference types="chrome" />
// What the cars of Al Qaryah read on the visitor's pages are worth: asked of the Raynlens server by the worker, a page of
// cars at a time. The answers are kept for the browser's session only, where the side panel finds them too. The server is
// sent the facts of the cars, their sale and the address of their photo (aq-read.ts), never anything of the visitor: it
// keeps them, and shows on the Raynlens site those whose sale it knows.

import { aqKey } from './aq';
import type { AqSale, AqSeen } from './aq-read';
import { accountNow } from './account-now';
import { readSession } from './keep';
import { EXTENSION_SERVER, keyHeaders, type SnapshotLot } from '../lib/snapshot';

export const AQ_STORE = 'rl.aq';

/** A car estimated. */
interface Kept {
  /** What is known of it (AqSeen), as sent: its estimate rests on it. As text, for the browser's storage changes the order
   *  of an object's fields: the same facts would look new. */
  facts: string;
  /** When it was estimated, ms. */
  at: number;
  /** Its estimate, as a lot of the data; null when it is not a car. */
  lot: SnapshotLot | null;
}
interface Store {
  /** The account they were estimated for: the server leaves the figures out for some plans. */
  who: string;
  /** By key (aq-<lot number>), the last asked for at the end. */
  cars: Record<string, Kept>;
}

const NONE: Store = { who: '', cars: {} };
async function readStore(): Promise<Store> {
  const v = ((await chrome.storage.session.get(AQ_STORE)) as Record<string, Partial<Store> | undefined>)[AQ_STORE];
  return v && typeof v.who === 'string' && v.cars && typeof v.cars === 'object' ? { who: v.who, cars: v.cars } : NONE;
}

/** The estimates kept, by key, as the storage gives them: for the side panel. */
export function aqLots(v: unknown): SnapshotLot[] {
  const cars = (v as Partial<Store> | undefined)?.cars;
  return cars && typeof cars === 'object' ? Object.values(cars).flatMap((k) => k.lot ?? []) : [];
}

/** An estimate is asked again after this long: resale prices move by the hour. */
const FRESH_MS = 10 * 60_000;
/** Cars kept, at most: a few pages of the site's lists. */
const KEEP = 400;
/** As many as the server takes at once (collector/src/alqaryah.ts AQ_MAX_CARS). */
const AT_ONCE = 150;

/** A sale begun this long ago is over: a car a page shows then is on offer in another one. */
const OVER_MS = 12 * 3_600_000;
/** Of the sale known and the one just read, the car's: its own page has the last word, until that sale has begun. */
function saleOf(was: AqSale | null, seen: AqSale | null, now: number): AqSale | null {
  if (!was || Date.parse(was.at) + OVER_MS <= now) return seen;
  if (!seen) return was;
  return seen.own || !was.own || (Date.parse(was.at) <= now && seen.at > was.at) ? seen : was;
}

/**
 * What a page shows of a car, with what was known of it: its damage and its remarks, which only its own page says, its
 * sale, its photo, which a list shows as it comes into view. Not when they differ: another car under the same number.
 */
function whole(seen: AqSeen, was: AqSeen | undefined, now: number): AqSeen {
  if (!was || was.name !== seen.name || was.odometer !== seen.odometer) return seen;
  return {
    ...(seen.damage !== null || was.damage === null ? seen : was),
    start: seen.start ?? was.start,
    state: seen.state.length ? seen.state : was.state,
    sale: saleOf(was.sale, seen.sale, now),
    run: seen.run ?? was.run,
    photo: seen.photo ?? was.photo,
    url: seen.url ?? was.url,
  };
}

async function ask(cars: AqSeen[], headers: Record<string, string>): Promise<SnapshotLot[] | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/estimate`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cars }),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok ? ((await res.json()) as { lots: SnapshotLot[] }).lots : null;
  } catch {
    return null;
  }
}

async function estimate(cars: AqSeen[]): Promise<SnapshotLot[] | null> {
  if (!EXTENSION_SERVER || !cars.length) return null;
  const token = await readSession().catch(() => '');
  const headers = { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const account = token ? await accountNow(headers) : null;
  const who = token ? `${token} ${account?.plan ?? ''}` : '';
  const old = await readStore();
  const kept = old.who === who ? old.cars : {};
  const now = Date.now();
  const all = cars.slice(0, AT_ONCE).map((seen) => {
    const key = aqKey(seen.lot);
    const had = kept[key];
    const known = whole(seen, had && (JSON.parse(had.facts) as AqSeen), now);
    return { key, had, seen: known, facts: JSON.stringify(known) };
  });
  const due = all.filter((c) => !c.had || c.had.facts !== c.facts || now - c.had.at > FRESH_MS);
  if (!due.length) return all.flatMap((c) => c.had?.lot ?? []);
  const lots = await ask(due.map((c) => c.seen), headers);
  // No answer: what was known of the same cars, if anything.
  if (!lots) return all.some((c) => c.had) ? all.flatMap((c) => c.had?.lot ?? []) : null;
  const byKey = new Map(lots.map((l) => [aqKey(l.id), l]));
  const next = { ...kept };
  const out: SnapshotLot[] = [];
  for (const c of all) {
    const asked = due.includes(c);
    const k: Kept = asked || !c.had ? { facts: c.facts, at: now, lot: byKey.get(c.key) ?? null } : c.had;
    // Written anew at the end: the last asked for are the last to go.
    delete next[c.key];
    next[c.key] = k;
    if (k.lot) out.push(k.lot);
  }
  const store: Store = { who, cars: Object.fromEntries(Object.entries(next).slice(-KEEP)) };
  await chrome.storage.session.set({ [AQ_STORE]: store }).catch(() => {});
  return out;
}

let turn: Promise<unknown> = Promise.resolve();
/**
 * What these cars are worth, as lots of the data (what is not a car left out); null when nothing is known of them: no server
 * to ask, or no answer. One page of cars after another: two tabs never write over each other's.
 */
export function estimated(cars: AqSeen[]): Promise<SnapshotLot[] | null> {
  const mine = turn.then(() => estimate(cars));
  turn = mine.catch(() => {});
  return mine;
}

/** The estimates known now of these cars, by key: for the mark of the toolbar button. */
export async function known(keys: string[]): Promise<SnapshotLot[]> {
  const { cars } = await readStore();
  return keys.flatMap((k) => cars[k]?.lot ?? []);
}
