import { CARS, type Car, type Conf, type PastSale } from './data';
import { roundTo } from './rng';

// Our accuracy: the likely price shown before each sale, compared with the final hammer price.
// SAMPLE figures for the prototype: the real ones come from the first months of the service.
// The gap of a sale is (final price − our likely price) / our likely price.

/** The first sale followed: 1 July 2026, noon in Dubai. */
export const TRACK_SINCE = Date.UTC(2026, 6, 1, 8);

/** Edges of the gap buckets: under −15%, −15 to −10%, … , over +15%. */
const EDGES = [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15];
const COUNTS = [25, 50, 161, 384, 372, 149, 62, 37];

export interface Bucket {
  from: number | null;
  to: number | null;
  n: number;
}

export const BUCKETS: Bucket[] = COUNTS.map((n, i) => ({
  from: i > 0 ? EDGES[i - 1] : null,
  to: i < EDGES.length ? EDGES[i] : null,
  n,
}));

export const TRACK_TOTAL = COUNTS.reduce((a, b) => a + b, 0);
export const shareOf = (b: Bucket) => b.n / TRACK_TOTAL;
/** The buckets between −10% and +10%. */
export const isWithin10 = (b: Bucket) => b.from !== null && b.to !== null && b.from >= -0.1 && b.to <= 0.1;
export const WITHIN_10 = BUCKETS.filter(isWithin10).reduce((a, b) => a + b.n, 0) / TRACK_TOTAL;
/** The median of the absolute gaps. */
export const MEDIAN_GAP = 0.041;

/** The median gap by confidence level: the more data, the closer. */
export const BY_CONF: { conf: Conf; gap: number; n: number }[] = [
  { conf: 'high', gap: 0.029, n: 690 },
  { conf: 'medium', gap: 0.056, n: 420 },
  { conf: 'low', gap: 0.114, n: 130 },
];

export interface Result {
  car: Car;
  sale: PastSale;
  ours: number;
  gap: number;
}

/** The latest results: a recent sale of eight models, with the gap it had. The big miss is a low-confidence car. */
const PLAN: [Conf, number][] = [
  ['high', 0.021],
  ['medium', -0.034],
  ['high', 0.008],
  ['medium', 0.062],
  ['high', -0.012],
  ['low', -0.118],
  ['high', 0.027],
  ['medium', 0.044],
];

export function latestResults(): Result[] {
  const used = new Set<string>();
  const byId = [...CARS].sort((a, b) => a.id.localeCompare(b.id));
  const out: Result[] = [];
  const fits = (c: Car) => c.sales.length > 0 && c.sales[0].price >= 50_000 && !used.has(`${c.make} ${c.model}`);
  for (const [conf, gap] of PLAN) {
    const car = byId.find((c) => c.conf === conf && fits(c)) ?? byId.find(fits);
    if (!car) continue;
    used.add(`${car.make} ${car.model}`);
    const sale = car.sales[0];
    const ours = roundTo(sale.price / (1 + gap), 500);
    out.push({ car, sale, ours, gap: (sale.price - ours) / ours });
  }
  return out.sort((a, b) => b.sale.date.localeCompare(a.sale.date) || a.sale.lot.localeCompare(b.sale.lot));
}
