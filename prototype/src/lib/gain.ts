import { basisOf, GONE, isOpen, isValued, type Car, type Valued } from './data';
import { profitAt } from './money';

// What the good deals still open leave if each one goes at its max bid: the figure of the site's "up for grabs" counters.
// A max bid keeps 10% of margin after costs, so paying less leaves more. The resale value stays an estimate, so the
// counters only count good deals: a value resting on few comparables is never a good deal (lib/money.ts, scoreOf).

export interface Deal {
  car: Valued;
  /** The estimated profit if the car goes at its max bid. */
  profit: number;
}

/** The estimated profit of a car bought at its max bid. */
export const profitAtMax = (c: Valued) => profitAt(basisOf(c), c.resale, c.maxBid);

/** The good deals still open among these cars, the largest profit at the max bid first. */
export function dealsOf(cars: readonly Car[], now: number): Deal[] {
  return cars
    .filter(
      (c): c is Valued =>
        isValued(c) && c.band === 'good' && c.conf !== 'low' && c.maxBid > 0 && c.bid <= c.maxBid && isOpen(c, now) && !GONE.has(c.id),
    )
    .map((car) => ({ car, profit: profitAtMax(car) }))
    .filter((d) => d.profit > 0)
    .sort((a, b) => b.profit - a.profit || a.car.endsAt - b.car.endsAt);
}

export const totalOf = (deals: readonly Deal[]) => deals.reduce((s, d) => s + d.profit, 0);
