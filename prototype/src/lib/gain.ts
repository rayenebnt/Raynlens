import { GONE, type Car } from './data';
import { dealsAmong, type Deal } from './deals';

// The good deals still open on the site (lib/deals.ts), without the cars that left the sale during the visit.

export type { Deal };
export { profitAtMax, totalOf } from './deals';

/** The good deals still open among these cars, the largest profit at the max bid first. */
export const dealsOf = (cars: readonly Car[], now: number): Deal[] => dealsAmong(cars, now).filter((d) => !GONE.has(d.car.id));
