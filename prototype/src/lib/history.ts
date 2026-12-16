import type { Car } from './data';
import { gauss, int, rng, roundTo, seedOf } from './rng';

// Price history (Pro): the monthly medians of the last 12 months for cars like this one,
// the hammer price at auction and the resale value of listings. Sample data from a fixed seed:
// prices ease a little every month, and dip in July and August, when fewer buyers stay in the UAE.

export interface Month {
  /** The 15th of the month, UTC. */
  ms: number;
  hammer: number;
  resale: number;
  sales: number;
}

/** How far each month sits from its trend, July and August being the low season. */
const SEASON = [0.01, 0.012, 0.008, 0.004, 0, -0.012, -0.036, -0.048, -0.02, 0, 0.006, 0.004];

export function historyOf(car: Car, now: number): Month[] {
  const r = rng(seedOf(`history-${car.id}`));
  const d = new Date(now + 4 * 3_600_000); // the month in Dubai
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const out: Month[] = [];
  for (let i = 11; i >= 0; i--) {
    const ms = Date.UTC(y, m - i, 15);
    const month = new Date(ms).getUTCMonth();
    const age = i / 11;
    const last = i === 0;
    const hammer = last ? car.likely : roundTo(car.likely * (1 + 0.075 * age + SEASON[month] + gauss(r) * 0.008), 500);
    const resale = last ? car.resale : roundTo(car.resale * (1 + 0.05 * age + SEASON[month] * 0.4 + gauss(r) * 0.005), 500);
    out.push({ ms, hammer, resale, sales: int(r, 2, 8) });
  }
  return out;
}

/** Change from the first month to the last, as a fraction. */
export const changeOf = (xs: number[]) => (xs[xs.length - 1] - xs[0]) / xs[0];
