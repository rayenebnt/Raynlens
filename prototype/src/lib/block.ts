// Which car a house's live room has on its block, among those Raynlens has of its sale. One rule for all: the server
// (server/src/halls.ts), which tells the site, and the extension's panel beside the room (extension/panel/SaleView.tsx).
//
// Raynlens lacks some cars of a sale: those the house added to it last. Such a car is never taken for another one of the same
// name and year, whose max bid is not its own. The number of the car at the house counts first, which Marhaba's room gives
// by its list of the cars to come, as the car leaves it (cameUp). The name alone counts only for a car whose turn it may be.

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
