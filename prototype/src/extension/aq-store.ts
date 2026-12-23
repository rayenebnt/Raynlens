/// <reference types="chrome" />
// What the cars of Al Qaryah read on the visitor's pages are worth: asked of the Raynlens server by the worker, a page of
// cars at a time. The answers are kept for the browser's session only, where the side panel finds them too. The server is
// sent the facts of the cars, their sale and the address of their photo (aq-read.ts), never anything of the visitor: it
// keeps them, and shows on the Raynlens site those whose sale it knows.

import { aqKey, MOST_CARS } from './aq';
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
  /** The Raynlens site has a photo of it; left out when the server does not say. */
  pic?: boolean;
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
/** Cars kept, at most: a few sales. */
const KEEP = 900;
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

/** What the server answers: the cars as lots, and which of them its site has a photo of (their lot numbers). */
interface Answer {
  lots: SnapshotLot[];
  photos?: number[];
}

async function ask(cars: AqSeen[], headers: Record<string, string>): Promise<Answer | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/estimate`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cars }),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok ? ((await res.json()) as Answer) : null;
  } catch {
    return null;
  }
}

/** Cars as estimated: their lots, and those the Raynlens site has a photo of, by key; null when the server does not say. */
export interface Estimated {
  lots: SnapshotLot[];
  pics: string[] | null;
}
const answerOf = (of: { key: string; k: Kept | undefined }[]): Estimated => ({
  lots: of.flatMap(({ k }) => k?.lot ?? []),
  pics: of.some(({ k }) => k?.pic !== undefined) ? of.flatMap(({ key, k }) => (k?.pic ? [key] : [])) : null,
});

async function estimate(cars: AqSeen[], again: boolean): Promise<Estimated | null> {
  if (!EXTENSION_SERVER || !cars.length) return null;
  const token = await readSession().catch(() => '');
  const headers = { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const account = token ? await accountNow(headers) : null;
  const who = token ? `${token} ${account?.plan ?? ''}` : '';
  const old = await readStore();
  const kept = old.who === who ? old.cars : {};
  const now = Date.now();
  const all = cars.slice(0, MOST_CARS).map((seen) => {
    const key = aqKey(seen.lot);
    const had = kept[key];
    const known = whole(seen, had && (JSON.parse(had.facts) as AqSeen), now);
    return { key, had, seen: known, facts: JSON.stringify(known) };
  });
  const lacks = (c: (typeof all)[number]) => c.had?.pic === false && c.seen.photo !== null;
  const due = all.filter((c) => !c.had || c.had.facts !== c.facts || now - c.had.at > FRESH_MS || (again && lacks(c)));
  const next = { ...kept };
  for (let i = 0; i < due.length; i += AT_ONCE) {
    const some = due.slice(i, i + AT_ONCE);
    const answer = await ask(some.map((c) => c.seen), headers);
    // No answer: what was known of these cars, if anything, holds.
    if (!answer) break;
    const lots = new Map(answer.lots.map((l) => [aqKey(l.id), l]));
    const pics = answer.photos && new Set(answer.photos);
    for (const c of some) next[c.key] = { facts: c.facts, at: now, lot: lots.get(c.key) ?? null, ...(pics ? { pic: pics.has(c.seen.lot) } : {}) };
  }
  const known = all.map(({ key }) => ({ key, k: next[key] as Kept | undefined }));
  if (due.length) {
    // Written anew at the end: the last asked for are the last to go.
    for (const { key, k } of known) {
      delete next[key];
      if (k) next[key] = k;
    }
    const store: Store = { who, cars: Object.fromEntries(Object.entries(next).slice(-KEEP)) };
    await chrome.storage.session.set({ [AQ_STORE]: store }).catch(() => {});
  }
  return known.some(({ k }) => k) ? answerOf(known) : null;
}

let turn: Promise<unknown> = Promise.resolve();
/**
 * What these cars are worth, as lots of the data (what is not a car left out); null when nothing is known of them: no server
 * to ask, or no answer. One page of cars after another: two tabs never write over each other's. `again`: the photos its
 * site lacks are sent once more, however recently they were.
 */
export function estimated(cars: AqSeen[], again = false): Promise<Estimated | null> {
  const mine = turn.then(() => estimate(cars, again));
  turn = mine.catch(() => {});
  return mine;
}

/** The estimates known now of these cars, by key: for the mark of the toolbar button. */
export async function known(keys: string[]): Promise<SnapshotLot[]> {
  const { cars } = await readStore();
  return keys.flatMap((k) => cars[k]?.lot ?? []);
}
