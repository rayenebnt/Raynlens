// Which car a house's live room has on its block, among those Raynlens has of its sale. One rule for all: the server
// (server/src/halls.ts), which tells the site, and the extension's panel beside the room (extension/panel/SaleView.tsx).
//
// Raynlens lacks some cars of a sale: those the house added to it last. Such a car is never taken for another one of the same
// name and year, whose max bid is not its own. The number of the car at the house counts first, which Marhaba's room gives
// by its list of the cars to come, as the car leaves it (cameUp); then its photo, when it is that of one car of the sale. The name
// alone counts only for a car whose turn it may be, and whose photo is no other than the room's. Copart's live page always gives the number, and so
// does Gulf Cars Auction's list of its sale; its room, the car's place in the order, by which the server finds it (server/src/halls.ts numbered).
//
// Al Qaryah and Copart sell on several lanes at once, each with its own block: which one a car goes to is here too (lanesAt, inLane).

import { bareMake, spellingsOf } from './makes.ts';

/** A car of a sale in the hall, as Raynlens knows it. */
export interface SaleCar {
  /** Its number at the house. */
  id: number;
  make: string | null;
  model: string | null;
  year: number | null;
  /** Its place in the run order; null when it is not known. */
  run: number | null;
  /** The number its house gives it, once it proved not to be its place (lib/lot.ts HallSale.given). */
  given?: number | null;
  /** It was seen on the block, at that place. */
  up: boolean;
  /** Its turn is over: it came up, or left the sale. */
  done: boolean;
  /** Its photo is another one than the room shows; absent when it is the same, or when either is not known. */
  unlike?: boolean;
}

/** The car on a block, as its room shows it. */
export interface BlockSeen {
  run: number;
  /** As the room writes it: "TOYOTA CAMRY". */
  name: string | null;
  year: number | null;
  /** Its number at the house, when it is known. */
  lot: number | null;
  /** The cars to come, by their numbers at the house; empty when the room does not list them. */
  next: readonly number[];
  /** The only car of the sale whose photo the room shows, by its number at the house; null or absent when none is known to be. */
  pictured?: number | null;
}

/** A car may come up so many places away from the one it had in the run order: the house changed its list. */
const NEAR = 3;

/** A car has the name and the year a room gives: its make, as the houses may write it, and its model (not asked for with
 *  `model` false). */
export function isNamed(c: Pick<SaleCar, 'make' | 'model' | 'year'>, name: string | null, year: number | null, model = true): boolean {
  if (!c.make || year === null || c.year !== year) return false;
  const n = bareMake(name ?? '');
  return spellingsOf(c.make).some((m) => !!m && n.includes(m)) && (!model || n.includes(bareMake(c.model ?? '')));
}

/**
 * The number of the car that came up on a block, `steps` places after the one before, from the cars the room listed to come
 * then (`before`) and those it lists now, both in the order of the sale: as many left the list, and it is the last of them.
 * Null when it cannot be told: a car added to the sale without ever being listed, others withdrawn at the same moment.
 */
export function cameUp(before: readonly number[], now: readonly number[], steps: number): number | null {
  const still = new Set(now);
  const first = before.findIndex((n) => still.has(n));
  // The last car of the sale leaves an empty list.
  const left = first >= 0 ? first : now.length ? 0 : before.length;
  return left > 0 && left === steps ? before[steps - 1]! : null;
}

/**
 * The car of a sale that is on the block; null when Raynlens does not have it, or cannot tell which one it is.
 *
 * By its number at the house when it is known: that car, or none. Unless that car is clearly another one: Al Qaryah's page may
 * still give the number of the car before.
 *
 * Else by its photo: that car, whatever its place, when it has the make and the year the room gives. The house may call it at another
 * number than the one its list gave.
 *
 * Else by its name and year, never among the cars still to come: the one whose place it is in the run order, or whose house gives
 * it that number, a car left aside at its turn being called back with it; or the only one whose turn may have come, its place not
 * being known, or a few places away: not when the room shows another photo than its own.
 *
 * At Copart and Gulf Cars Auction, by its number alone.
 */
export function carOnBlock<C>(house: string, cars: readonly C[], of: (car: C) => SaleCar, b: BlockSeen): C | null {
  const all = cars.map((car) => ({ car, is: of(car) }));
  if (house === 'cp' || house === 'gc') return all.find(({ is }) => is.id === b.lot)?.car ?? null;
  if (b.lot !== null) {
    const own = all.find(({ is }) => is.id === b.lot);
    if (!own) return null;
    // Marhaba's number comes with the car: its make and year are enough, however the model is written.
    if (own.is.run === b.run || (house === 'mh' ? isNamed(own.is, b.name, b.year, false) : !own.is.up && isNamed(own.is, b.name, b.year))) return own.car;
  }
  const next = new Set(b.next);
  const shown = b.pictured == null ? undefined : all.find(({ is }) => is.id === b.pictured && !next.has(is.id) && isNamed(is, b.name, b.year, false));
  if (shown) return shown.car;
  const alike = all.filter(({ is }) => !next.has(is.id) && isNamed(is, b.name, b.year));
  const there = alike.find(({ is }) => is.run === b.run) ?? alike.find(({ is }) => is.run === null && is.given === b.run && !is.up);
  if (there) return there.car;
  const may = alike.filter(({ is }) => !is.up && !is.done && !is.unlike && (is.run === null || Math.abs(is.run - b.run) <= NEAR));
  // Of several, the one whose number was not its place: the others have theirs.
  const loose = may.filter(({ is }) => is.run === null && !!is.given);
  return (may.length === 1 ? may[0] : loose.length === 1 ? loose[0] : undefined)?.car ?? null;
}

// ---------------------------------------------------------------- a sale on several lanes at once

/** The lane a room or a car's page names, "lane-a", "(lane-b)": "a", "b". Null for anything else. */
export function laneIn(text: string | null | undefined): string | null {
  const m = /^\(?\s*lane[\s_-]*([a-z]|\d{1,2})\s*\)?$/i.exec((text ?? '').trim());
  return m ? m[1]!.toLowerCase() : null;
}

/** A lane of a sale ("a"), and the run numbers that go to it as far as is known; null on a side where nothing ends them. The
 *  only lane of a house that names none: null, and every number. */
export interface Lane {
  lane: string | null;
  from: number | null;
  to: number | null;
}

/** The next cars of a block are of its lane too: this many. */
const SOON = 10;

/** What is known of a lane: the run numbers of its cars, and the one on its block, which its room says itself. */
interface Known {
  lane: string;
  runs: number[];
  block: number | null;
}
const middleOf = (l: Known): number => l.block ?? [...l.runs].sort((a, b) => a - b)[l.runs.length >> 1]!;

/**
 * Where a lane ends and the next one starts: after the number that leaves the fewest cars of each among those of the other. Several
 * may do as well: the first and the last of them. The car on a block is never left on the wrong side.
 */
function cutOf(a: Known, b: Known): [first: number, last: number] {
  const cars = [...a.runs.map((run) => ({ run, is: -1 })), ...b.runs.map((run) => ({ run, is: 1 }))].sort((x, y) => x.run - y.run);
  const fits = (n: number) => n >= (a.block ?? 0) && n < (b.block ?? Infinity);
  let wrong = 0;
  let least = fits(0) ? 0 : Infinity;
  let best: [number, number] = [0, 0];
  cars.forEach(({ run, is }, i) => {
    wrong += is;
    if (cars[i + 1]?.run === run || !fits(run) || wrong > least) return;
    best = wrong < least ? [run, run] : [best[0], run];
    least = wrong;
  });
  return best;
}
/** With more of the cars than this out of the lane their number is of, the lanes do not share one series of numbers. */
const MOST_OUT = 0.2;

/**
 * The lanes of a sale, by its cars whose lane is known and by the car on each block. The whole sale has one series of run
 * numbers, and each lane a stretch of it: the first lane starts with the first number, the next one where that one ends. Where
 * exactly is not known before the cars around it are: the numbers between belong to none. A first lane seen alone may have
 * another one after it.
 *
 * Its house may give a car a number among those of another lane, which another car has too: it does not count (cutOf). A lane
 * whose numbers cannot be told has none (from 1 to 0).
 */
export function lanesOf(cars: Iterable<{ lane: string | null; run: number | null }>, blocks: Iterable<{ lane: string | null; run: number }> = []): Lane[] {
  const known = new Map<string, Known>();
  const of = (lane: string): Known => {
    const l = known.get(lane) ?? { lane, runs: [], block: null };
    known.set(lane, l);
    return l;
  };
  for (const { lane, run } of cars) if (lane !== null && run !== null) of(lane).runs.push(run);
  for (const { lane, run } of blocks) {
    if (lane === null) continue;
    const l = of(lane);
    l.runs.push(run);
    l.block = Math.max(l.block ?? 0, run);
  }
  const all = [...known.values()].sort((a, b) => middleOf(a) - middleOf(b) || a.lane.localeCompare(b.lane));
  const cuts = all.slice(1).map((b, i) => cutOf(all[i]!, b));
  const own = all.map((l, i) => ({ ...l, runs: l.runs.filter((run) => run > (cuts[i - 1]?.[1] ?? 0) && run <= (cuts[i]?.[0] ?? Infinity)) }));
  const count = (lanes: Known[]) => lanes.reduce((n, l) => n + l.runs.length, 0);
  if (count(all) - count(own) > count(all) * MOST_OUT) return [...known.keys()].sort().map((lane) => ({ lane, from: 1, to: 0 }));
  const told = own.filter((l) => l.runs.length);
  return own.map((l) => {
    const i = told.indexOf(l);
    if (i < 0) return { lane: l.lane, from: 1, to: 0 };
    const first = i === 0 && /^[a1]$/.test(l.lane);
    const after = told[i + 1];
    const last = Math.max(...l.runs, l.block === null ? 0 : l.block + SOON);
    return { lane: l.lane, from: first ? null : Math.min(...l.runs), to: after ? Math.min(last, Math.min(...after.runs) - 1) : first ? last : null };
  });
}

/**
 * The lanes of a sale of Copart. The page of each names every car still to come on it: those are its own. A car whose turn was over before
 * anybody opened that page has no lane that is known. Its number tells it, when the lanes share one series of numbers, each a stretch of it
 * in the order of their letters: one then starts just after the last number of the one before. With one lane known, or when their numbers
 * mix, as when each counts its own cars, a number says nothing (from 1 to 0).
 */
function lanesNamed(cars: Iterable<{ lane: string | null; run: number | null }>, blocks: Iterable<{ lane: string | null; run: number }>): Lane[] {
  const known = new Map<string, { lane: string; first: number; last: number }>();
  for (const { lane, run } of [...cars, ...blocks]) {
    if (lane === null) continue;
    const l = known.get(lane) ?? { lane, first: Infinity, last: 0 };
    known.set(lane, run === null ? l : { lane, first: Math.min(l.first, run), last: Math.max(l.last, run) });
  }
  const all = [...known.values()].sort((a, b) => a.lane.localeCompare(b.lane));
  const inOrder = all.length > 1 && all.every((l, i) => l.last >= l.first && (i === 0 || l.first > all[i - 1]!.last));
  return all.map(({ lane, first, last }, i) => {
    const before = all[i - 1];
    const follows = before && before.lane.charCodeAt(0) + 1 === lane.charCodeAt(0);
    return inOrder ? { lane, from: lane === 'a' ? 1 : follows ? before.last + 1 : first, to: last } : { lane, from: 1, to: 0 };
  });
}

/** The lanes of a house's sale, by what is known of its cars and by where each lane stands: none at a house that has one. */
export const lanesAt = (house: string, cars: Iterable<{ lane: string | null; run: number | null }>, blocks: Iterable<{ lane: string | null; run: number }> = []): Lane[] =>
  house === 'cp' ? lanesNamed(cars, blocks) : lanesOf(cars, blocks);

/** Whether a car goes to a lane of its sale: by its own lane when it is known, else by its run number. */
export const inLane = (car: { lane: string | null; run: number | null }, { lane, from, to }: Lane): boolean =>
  car.lane !== null && lane !== null ? car.lane === lane : (from === null || (car.run !== null && car.run >= from)) && (to === null || (car.run !== null && car.run <= to));
