// Where each live sale stands: the car on its block and those to come, as the Raynlens server says it at each change
// (server/src/halls.ts). It learns it from the houses' live rooms, read by the extension in the browser of someone of the Raynlens
// team who has one open (extension/hall.ts); at Marhaba, with nobody there, from its own page of the rooms that are open, every few
// seconds (`every`); at Gulf Cars Auction, with nobody there, from the public list of the sale, which its cars leave as their turns are over, and
// which says nothing of the bids. When nothing says where a sale stands, it is not known (`lost`): the site then gives the last car seen and the
// planned order, and guesses nothing from the time gone by. The highest bid comes with the car itself (lib/car.ts Hall.bid).
//
// Al Qaryah and Copart sell on several lanes at the same time: each stands where it is, and a car waits for the block of its own. One
// may be over hours before another (`ended`). Copart's sales are held online alone: their live page stands for the hall, and only the
// team's browsers say what happens there. Marhaba may hold two sales at the same time, each in its hall. With where the sales stand
// comes the number of the live room of each, for the way straight there (extension/way.ts), and those whose hour has come but whose
// room is not open: they have not begun (isShut).
//
// Without React, which the extension's boxes on the houses' pages do without: the pages follow it with useHalls (lib/halls.ts).

import { inLane, lanesAt, type Lane } from './block.ts';
import { resultOf, turnResult, type Car, type Hall, type House, type Result } from './car.ts';
import type { PhotoSpot } from './lot.ts';
import { carName, makeModel } from './makes.ts';
import { isFirstUp } from './outcome.ts';

/** With so few cars before it, a car is about to come up: a quarter of an hour or so. */
export const SOON_CARS = 5;

/** What the room shows of a car on its block, for one that the site does not have. */
export interface HallOther {
  /** Its run number. */
  run: number;
  /** Its make and its model, when the site knows them; its year, when the room says it. */
  make: string | null;
  model?: string;
  year: number | null;
  /** Its photo, when the room shows one. */
  photo?: PhotoSpot;
  /** AED: the highest bid seen on it. */
  bid: number | null;
  /** The hall's light (Hall.green); null when it is not known. */
  green?: boolean | null;
  /** UTC: when it came up. */
  since: string;
}

/** Of a car on the block that the site has, only its run number and since when: the others are then null, they come with the car. */
export interface HallNow extends HallOther {
  house: House;
  /** The sale (Hall.id). */
  sale: number;
  /** Of a sale on several lanes at once, which one ("a"), and the run numbers that go to it as far as is known (lib/block.ts
   *  Lane). Null at a house that has one; left out by a server that does not know of lanes. */
  lane?: string | null;
  from?: number | null;
  to?: number | null;
  /** The furthest one its lane has come to, when that is another one: the hall called back a car it had left aside. */
  reached?: number;
  /** The car on the block, by its number at the house; null when the site does not have it. */
  id: number | null;
  /** Nobody has said where the sale stands for a while; or its lane is over. */
  lost: boolean;
  /** The last cars that came up before it and that the site does not have, the last one first. */
  gone?: HallOther[];
  /** The cars to come after it, by their numbers at the house, in their order; empty when the room does not list them. */
  next: number[];
  /** The run numbers, from the one on the block on, of the cars the site leaves out on purpose: they stand out of the UAE. Left out when there are none. */
  aside?: number[];
  /** The sale is paused: for the prayer or not, and when it resumes (UTC), null when the room does not say. */
  pause?: { prayer: boolean; until: string | null } | null;
  /** Its bid is read every so many seconds only, by its house's page: nobody of the team is in the room. */
  every?: number;
  /** UTC: since when nothing has moved there, for minutes, though the room is open. */
  still?: string;
  /** UTC: when something last moved on a lane that is over, its last car having come up, while its sale goes on, on another one. */
  ended?: string;
}

/** A pause of a sale in the hall: for the prayer, or for another reason, and when it ends (ms; null when it is not said). */
export interface HallPause {
  prayer: boolean;
  until: number | null;
}

/** The sales in the hall under way that a room was seen for, by house and number: where each stands, lane by lane, the first lane
 *  first. */
export type Halls = ReadonlyMap<string, readonly HallNow[]>;

/** The numbers of the live rooms, by house and sale ("aq-20270114"): those Raynlens knows. */
export type Rooms = Readonly<Record<string, string>>;

let halls: Halls = new Map();
let rooms: Rooms = {};
let shut: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const keyOfHall = (house: House, sale: number) => `${house}-${sale}`;

function put(next: Halls) {
  halls = next;
  for (const l of listeners) l();
}

/** What the server says now of every sale in the hall under way, of the live rooms, and of the sales whose room is not open: it takes the
 *  place of what was known. */
export function takeHalls(now: HallNow[], known: Rooms = {}, closed: readonly string[] = []): void {
  rooms = known;
  shut = new Set(closed);
  const next = new Map<string, HallNow[]>();
  for (const h of [...now].sort((a, b) => (a.lane ?? '').localeCompare(b.lane ?? ''))) {
    const key = keyOfHall(h.house, h.sale);
    next.set(key, [...(next.get(key) ?? []), h]);
  }
  put(next);
}

/** The page lost the server: where the sales stand is not known until it says it again. */
export function loseHalls(): void {
  if ([...halls.values()].some((lanes) => lanes.some((h) => !h.lost))) put(new Map([...halls].map(([k, lanes]) => [k, lanes.map((h) => ({ ...h, lost: true }))])));
}

/** Where every sale in the hall under way stands, and when that changes. */
export const allHalls = () => halls;
export function onHalls(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The live rooms known now. */
export const allRooms = () => rooms;

/** The hour of that sale may have come, but not its beginning: its house has not opened its room. */
export const isShut = (house: House, sale: number): boolean => shut.has(keyOfHall(house, sale));

/** Where a sale stands on each of its lanes that somebody followed; empty when no room of it was ever seen. */
export const lanesNow = (house: House, hall: Pick<Hall, 'id'>, all = halls): readonly HallNow[] => all.get(keyOfHall(house, hall.id)) ?? [];

/** The lanes of a sale that sells on several at once, the first one first, by what is known of its cars and by where each stands;
 *  none at a house that has one. */
export const saleLanes = (house: House, hall: Pick<Hall, 'id'>, cars: Iterable<Pick<Car, 'hall'>>, all = halls): Lane[] =>
  lanesAt(house, [...cars].flatMap((c) => c.hall ?? []), lanesNow(house, hall, all).map((l) => ({ lane: l.lane ?? null, run: reachedBy(l) })));

/** That lane of a sale is over, while the sale goes on. */
export const isOver = (house: House, hall: Pick<Hall, 'id'>, lane: string | null, all = halls): boolean =>
  lanesNow(house, hall, all).some((l) => (l.lane ?? null) === lane && l.ended !== undefined);

/** Where the sale of a car stands, on the lane the car goes to; null when no room of it was ever seen, or when nothing says which
 *  lane that is. */
export function hallNow(c: Pick<Car, 'id' | 'house' | 'hall'>, all = halls): HallNow | null {
  const h = c.hall;
  if (!h) return null;
  const lanes = lanesNow(c.house, h, all);
  return lanes.find((l) => blockId(l) === c.id) ?? lanes.find((l) => inLane(h, { lane: l.lane ?? null, from: l.from ?? null, to: l.to ?? null })) ?? null;
}

/** The pause that sale is in now. With nobody in its room any more, what the room last said of it holds until the end it gave. */
export function pauseNow(h: HallNow | null, now: number): HallPause | null {
  const p = h?.pause;
  if (!p) return null;
  const until = p.until === null ? null : Date.parse(p.until);
  return h.lost && (until ?? 0) <= now ? null : { prayer: p.prayer, until };
}

/** How often the bid of the car on that block is read, in seconds, when it is not at once; null when it is. */
export const everyOf = (h: Pick<HallNow, 'every' | 'lost'> | null): number | null => (h && !h.lost ? (h.every ?? null) : null);

/** Since when nothing moves in that hall, its room still open (ms): most likely a pause it does not say. Null while it goes. */
export const stillSince = (h: HallNow): number | null => (h.still && !h.lost && !h.pause ? Date.parse(h.still) : null);

/** Its room is open, but the sale has not begun, or that lane of it (outcome.ts isFirstUp). `cars`: those of that lane. */
export function isBefore(h: HallNow, cars: readonly Pick<Car, 'id' | 'house' | 'hall'>[]): boolean {
  if (h.lost || h.reached || h.gone?.length) return false;
  const on = blockId(h);
  const its = cars.find((c) => c.id === on)?.hall ?? { bid: h.bid, start: null, green: h.green ?? null };
  return isFirstUp(h.house, h.run, its, cars.flatMap((c) => (c.id === on || !c.hall ? [] : [c.hall])));
}

/** How far that sale has come in its run order: the car on the block, or a later one when it was called back. */
export const reachedBy = (h: Pick<HallNow, 'run' | 'reached'>): number => Math.max(h.run, h.reached ?? 0);

/** The run number of a car the room lists to come, `i` cars before it: its own (`own`) at Copart, whose live page gives it with the car, and at Gulf
 *  Cars Auction, whose list has it, with gaps where cars were withdrawn; elsewhere, by its place in that list, for its house may call it at another
 *  number than the one it gave. */
export const runAhead = (h: Pick<HallNow, 'house' | 'run'>, i: number, own: number | null): number =>
  ((h.house === 'cp' || h.house === 'gc') && own !== null ? own : h.run + i + 1);

/** The car on the block of that sale, by its key; null when the site does not have it. */
export const blockId = (h: HallNow): string | null => (h.id === null ? null : `${h.house}-${h.id}`);

/** Whether the site leaves out on purpose the car on the block, or the one so many cars after it. */
export const isAside = (h: Pick<HallNow, 'run' | 'aside'>, n = 0): boolean => !!h.aside?.includes(h.run + n);

/** The name of a car the site does not have, as it writes those it has (lib/makes.ts); null when it does not know it. */
export function otherName(o: Pick<HallOther, 'make' | 'model'>): string | null {
  if (o.make === null) return null;
  const { make, model } = makeModel(o.make, o.model ?? '');
  return carName(make, model);
}

/**
 * Where a car stands in its sale in the hall, on its lane:
 *   now    on the block
 *   next   to come, `n` cars after the one on the block (1: just after it)
 *   past   its turn is over: since `at`, when it was seen on the block; else (null) it passed before, or was withdrawn
 * Null when it is not known.
 */
export type Place = { is: 'now' } | { is: 'next'; n: number; run: number } | { is: 'past'; at: number | null };

export function placeOf(c: Pick<Car, 'id' | 'house' | 'hall'>, all = halls): Place | null {
  const h = c.hall;
  if (!h) return null;
  const now = hallNow(c, all);
  if (now && !now.lost) {
    if (blockId(now) === c.id) return { is: 'now' };
    const i = now.next.findIndex((n) => `${now.house}-${n}` === c.id);
    if (i >= 0) return { is: 'next', n: i + 1, run: runAhead(now, i, h.run) };
  }
  // Its turn is over: the server says so once the next car has settled on the block, a few seconds after it came up.
  if (h.done !== null || (h.up !== null && now && !now.lost)) return { is: 'past', at: h.up };
  if (now && !now.lost && h.run !== null && h.run > reachedBy(now)) return { is: 'next', n: h.run - reachedBy(now), run: h.run };
  return null;
}

/** What became of a car (car.ts resultOf); of its turn in a hall, the moment the next car is on the block: a few seconds before the
 *  server has settled it. */
export const resultNow = (c: Parameters<typeof resultOf>[0] & Pick<Car, 'id'>, now: number, all = halls): Result | null =>
  resultOf(c, now) ?? (c.hall && placeOf(c, all)?.is === 'past' ? turnResult(c.house, c.hall, c.hall.up ?? now, now) : null);

/** The order of a sale's cars from its block on: the car on it, those to come, then those whose place is not known. */
export function rankOf(c: Pick<Car, 'id' | 'house' | 'hall'>, all = halls): number {
  const p = placeOf(c, all);
  return p?.is === 'now' ? 0 : p?.is === 'next' ? p.n : Infinity;
}
