// What the good deals still open leave if each one goes at its max bid: the figure of the site's "up for grabs" counters.
// A max bid keeps 10% of margin after costs, so paying less leaves more. The resale value stays an estimate, so the
// counters only count good deals: a value resting on few comparables is never a good deal (lib/money.ts, scoreOf).
// The Raynlens server reads this file too, to give the viewers without a paid plan the same counters without the figures
// (lib/lot.ts, Pub and Teaser): which is why it imports with the .ts extension.

import { basisOf, isOpen, isValued, type Car, type Valued } from './car.ts';
import { profitAt } from './money.ts';

export interface Deal {
  car: Valued;
  /** The estimated profit if the car goes at its max bid. */
  profit: number;
}

/** The estimated profit of a car bought at its max bid. */
export const profitAtMax = (c: Valued) => profitAt(basisOf(c), c.resale, c.maxBid);

/** Whether a car with its figures is a good deal still open now. */
const isDeal = (c: Car, now: number): c is Valued =>
  isValued(c) && c.band === 'good' && c.conf !== 'low' && c.maxBid > 0 && c.bid <= c.maxBid && isOpen(c, now);

/**
 * The good deals still open among these cars, the largest profit at the max bid first. A car from the server to a
 * viewer without a paid plan (`pub`) is one when the server says so, at the place it says.
 */
export function dealsAmong(cars: readonly Car[], now: number): Deal[] {
  return cars
    .filter((c): c is Valued => (c.pub ? c.pub.deal !== null && isValued(c) && isOpen(c, now) : isDeal(c, now)))
    .map((car) => ({ car, profit: profitAtMax(car) }))
    .filter((d) => d.car.pub !== null || d.profit > 0)
    .sort((a, b) => placeOf(a, b) || b.profit - a.profit || a.car.endsAt - b.car.endsAt);
}

/** Two deals from the server keep its order. */
const placeOf = (a: Deal, b: Deal) => (a.car.pub?.deal != null && b.car.pub?.deal != null ? a.car.pub.deal - b.car.pub.deal : 0);

export const totalOf = (deals: readonly Deal[]) => deals.reduce((s, d) => s + d.profit, 0);
