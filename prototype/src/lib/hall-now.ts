// Where each sale in the hall stands: the car on its block and those to come, as the Raynlens server says it at each change
// (server/src/halls.ts). It learns it from the houses' live rooms, read by the extension in the browser of whoever has one
// open (extension/hall.ts). With nobody in a room, where its sale stands is not known (`lost`): the site then gives the last
// car seen and the planned order, and guesses nothing from the time gone by. The highest bid comes with the car itself
// (lib/car.ts Hall.bid).
//
// Without React, which the extension's boxes on the houses' pages do without: the pages follow it with useHalls (lib/halls.ts).

import type { Car, Hall, House } from './car';

export interface HallNow {
  house: House;
  /** The sale (Hall.id). */
  sale: number;
  /** The run number of the car on the block. */
  run: number;
  /** That car, by its number at the house; null when the site does not have it: then its make, if known, and its year. */
  id: number | null;
  make: string | null;
  year: number | null;
  /** AED: the highest bid seen on a car the site does not have; null for any other, which carries its own. */
  bid: number | null;
  /** The hall's light for such a car (Hall.green); null when it is not known, and for a car the site has. */
  green?: boolean | null;
  /** UTC: when it came up. */
  since: string;
  /** Nobody has said where the sale stands for a while. */
  lost: boolean;
  /** The cars to come after it, by their numbers at the house, in their order; empty when the room does not list them. */
  next: number[];
  /** The sale is paused: for the prayer or not, and when it resumes (UTC), null when the room does not say. */
  pause?: { prayer: boolean; until: string | null } | null;
}

/** A pause of a sale in the hall: for the prayer, or for another reason, and when it ends (ms; null when it is not said). */
export interface HallPause {
  prayer: boolean;
  until: number | null;
}

let halls: ReadonlyMap<string, HallNow> = new Map();
const listeners = new Set<() => void>();

const keyOfHall = (house: House, sale: number) => `${house}-${sale}`;

function put(next: ReadonlyMap<string, HallNow>) {
  halls = next;
  for (const l of listeners) l();
}

/** What the server says now of every sale in the hall under way: it takes the place of what was known. */
export function takeHalls(now: HallNow[]): void {
  put(new Map(now.map((h) => [keyOfHall(h.house, h.sale), h])));
}

/** The page lost the server: where the sales stand is not known until it says it again. */
export function loseHalls(): void {
  if ([...halls.values()].some((h) => !h.lost)) put(new Map([...halls].map(([k, h]) => [k, { ...h, lost: true }])));
}

/** Where every sale in the hall under way stands, and when that changes. */
export const allHalls = () => halls;
export function onHalls(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Where the sale of a car stands; null when no room of it was ever seen. */
export const hallNow = (house: House, hall: Pick<Hall, 'id'>, all = halls): HallNow | null => all.get(keyOfHall(house, hall.id)) ?? null;

/** The pause that sale is in now. With nobody in its room any more, what the room last said of it holds until the end it gave. */
export function pauseNow(h: HallNow | null, now: number): HallPause | null {
  const p = h?.pause;
  if (!p) return null;
  const until = p.until === null ? null : Date.parse(p.until);
  return h.lost && (until ?? 0) <= now ? null : { prayer: p.prayer, until };
}

/** The car on the block of that sale, by its key; null when the site does not have it. */
export const blockId = (h: HallNow): string | null => (h.id === null ? null : `${h.house}-${h.id}`);

/**
 * Where a car stands in its sale in the hall:
 *   now    on the block
 *   next   to come, `n` cars after the one on the block (1: just after it)
 *   past   its turn is over: since `at`, when it was seen on the block; else (null) it passed before, or was withdrawn
 * Null when it is not known.
 */
export type Place = { is: 'now' } | { is: 'next'; n: number; run: number } | { is: 'past'; at: number | null };

export function placeOf(c: Pick<Car, 'id' | 'house' | 'hall'>, all = halls): Place | null {
  const h = c.hall;
  if (!h) return null;
  const now = hallNow(c.house, h, all);
  if (now && !now.lost) {
    if (blockId(now) === c.id) return { is: 'now' };
    const i = now.next.findIndex((n) => `${now.house}-${n}` === c.id);
    if (i >= 0) return { is: 'next', n: i + 1, run: now.run + i + 1 };
  }
  // Its turn is over: the server says so once the next car has settled on the block, a few seconds after it came up.
  if (h.done !== null || (h.up !== null && now && !now.lost)) return { is: 'past', at: h.up };
  if (now && !now.lost && h.run !== null && h.run > now.run) return { is: 'next', n: h.run - now.run, run: h.run };
  return null;
}

/** The order of a sale's cars from its block on: the car on it, those to come, then those whose place is not known. */
export function rankOf(c: Pick<Car, 'id' | 'house' | 'hall'>, all = halls): number {
  const p = placeOf(c, all);
  return p?.is === 'now' ? 0 : p?.is === 'next' ? p.n : Infinity;
}
