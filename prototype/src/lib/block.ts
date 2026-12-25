// Which car a house's live room has on its block, among those Raynlens has of its sale. One rule for all: the server
// (server/src/halls.ts), which tells the site, and the extension's panel beside the room (extension/panel/SaleView.tsx).
//
// Raynlens lacks some cars of a sale: those the house added to it last. Such a car is never taken for another one of the same
// name and year, whose max bid is not its own. The number of the car at the house counts first, which Marhaba's room gives
// by its list of the cars to come, as the car leaves it (cameUp). The name alone counts only for a car whose turn it may be.
//
// Al Qaryah sells on several lanes at once, each with its own block: which one a car goes to is here too (inLane).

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
  /** It was seen on the block, at that place. */
  up: boolean;
  /** Its turn is over: it came up, or left the sale. */
  done: boolean;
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
 * Else by its name and year, never among the cars still to come: the one whose place it is in the run order; or the only one
 * whose turn may have come, its place not being known, or a few places away.
 */
export function carOnBlock<C>(house: string, cars: readonly C[], of: (car: C) => SaleCar, b: BlockSeen): C | null {
  const all = cars.map((car) => ({ car, is: of(car) }));
  if (b.lot !== null) {
    const own = all.find(({ is }) => is.id === b.lot);
    if (!own) return null;
    // Marhaba's number comes with the car: its make and year are enough, however the model is written.
    if (own.is.run === b.run || (house === 'mh' ? isNamed(own.is, b.name, b.year, false) : !own.is.up && isNamed(own.is, b.name, b.year))) return own.car;
  }
  const next = new Set(b.next);
  const alike = all.filter(({ is }) => !next.has(is.id) && isNamed(is, b.name, b.year));
  const there = alike.find(({ is }) => is.run === b.run);
  if (there) return there.car;
  const may = alike.filter(({ is }) => !is.up && !is.done && (is.run === null || Math.abs(is.run - b.run) <= NEAR));
  return may.length === 1 ? may[0]!.car : null;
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

/**
 * The lanes of a sale, by its cars whose lane is known and by the car on each block. The whole sale has one series of run
 * numbers, and each lane a stretch of it: the first lane starts with the first number, the next one where that one ends. Where
 * exactly is not known before the cars around it are: the numbers between belong to none. A first lane seen alone may have
 * another one after it.
 */
export function lanesOf(cars: Iterable<{ lane: string | null; run: number | null }>, blocks: Iterable<{ lane: string | null; run: number }> = []): Lane[] {
  const own = new Map<string, { lane: string; min: number; max: number; to: number }>();
  const add = (lane: string | null, run: number | null, to: number) => {
    if (lane === null || run === null) return;
    const l = own.get(lane) ?? { lane, min: run, max: run, to };
    own.set(lane, { lane, min: Math.min(l.min, run), max: Math.max(l.max, run), to: Math.max(l.to, to) });
  };
  for (const { lane, run } of cars) add(lane, run, run ?? 0);
  for (const { lane, run } of blocks) add(lane, run, run + SOON);
  const all = [...own.values()].sort((a, b) => a.min - b.min || a.lane.localeCompare(b.lane));
  return all.map(({ lane, min, to }, i) => {
    const before = all[i - 1];
    const after = all[i + 1];
    const first = !before && /^[a1]$/.test(lane);
    return {
      lane,
      from: first ? null : before ? Math.max(min, before.max + 1) : min,
      to: after ? Math.min(to, after.min - 1) : first ? to : null,
    };
  });
}

/** Whether a car goes to a lane of its sale: by its own lane when it is known, else by its run number. */
export const inLane = (car: { lane: string | null; run: number | null }, { lane, from, to }: Lane): boolean =>
  car.lane !== null && lane !== null ? car.lane === lane : (from === null || (car.run !== null && car.run >= from)) && (to === null || (car.run !== null && car.run <= to));
