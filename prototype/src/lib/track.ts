import type { Conf } from './data';

// Our accuracy: the likely price shown before each sale, compared with the final hammer price.
// SAMPLE figures for the prototype: the real ones will come from the hammer prices recorded since RECORDING_SINCE (data.ts).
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
  make: string;
  model: string;
  year: number;
  lot: string;
  /** Day of the sale, yyyy-mm-dd. */
  date: string;
  /** Final hammer price. */
  price: number;
  /** Our likely price before the sale. */
  ours: number;
  gap: number;
  conf: Conf;
}

/** Sample results of eight models, with the gap each had. The big miss is a low-confidence car. */
const SAMPLES: [string, string, number, string, string, number, Conf, number][] = [
  ['Toyota', 'Land Cruiser', 2014, '0928', '2026-12-09', 98_000, 'high', 0.021],
  ['Nissan', 'Patrol', 2012, '0871', '2026-12-09', 61_500, 'medium', -0.034],
  ['Honda', 'Accord', 2016, '0904', '2026-12-08', 33_000, 'high', 0.008],
  ['Lexus', 'LS 430', 2006, '0855', '2026-12-08', 19_500, 'medium', 0.062],
  ['Nissan', 'Altima', 2015, '0832', '2026-12-04', 21_000, 'high', -0.012],
  ['Range Rover', 'Sport', 2010, '0817', '2026-12-04', 27_500, 'low', -0.118],
  ['Mitsubishi', 'Pajero', 2013, '0796', '2026-12-02', 26_000, 'high', 0.027],
  ['Kia', 'Optima', 2015, '0788', '2026-12-02', 18_500, 'medium', 0.044],
];

const LATEST: Result[] = SAMPLES.map(([make, model, year, lot, date, price, conf, gap]) => {
  const ours = Math.round(price / (1 + gap) / 500) * 500;
  return { make, model, year, lot, date, price, ours, gap: (price - ours) / ours, conf };
});

export const latestResults = (): Result[] => LATEST;
