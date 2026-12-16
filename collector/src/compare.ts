import type { ResaleListing } from './cars24.ts';

/**
 * Resale value of an auction lot, from comparable cars for sale on resale sites.
 *
 * Comparable: same make and model, built within two years of the lot (one, when there are enough).
 * Each comparable's price is brought to the lot's year and mileage, then the value is the median of those prices.
 * The rules are simple on purpose, so that a buyer can check them by hand.
 */

/** Price change per year of age: a car one year older is worth about 7 % less. */
export const PER_YEAR = 0.07;
/** Price change per 10,000 km, within ±15 % in all. */
export const PER_10K_KM = 0.015;
const KM_CAP = 0.15;
/** Comparables on resale sites are GCC cars: an imported car sells for less. */
export const IMPORTED_FACTOR = 0.85;
/** Comparables shown with a lot, closest first. */
const KEEP = 8;

export interface LotToValue {
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: 'gcc' | 'imported' | null;
  title: string;
  flags: string[];
  notes: string[];
  defects: string[];
}

export interface Comparable {
  source: ResaleListing['source'];
  id: string;
  year: number;
  km: number | null;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year and mileage. */
  adjusted: number;
  url: string;
}

export type Confidence = 'high' | 'medium' | 'low';

export type NoValue =
  /** Make, model or year unknown. */
  | 'unknown_car'
  /** Sold for parts, without engine, not working or without papers: resale prices of running cars do not apply. */
  | 'not_comparable'
  /** No car of this model and age for sale on the resale sites. */
  | 'no_comparables';

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  /** Comparables used. */
  count: number;
  conf: Confidence | null;
  /** Why there is no value. */
  none: NoValue | null;
  /** What lowered the confidence or changed the value. */
  notes: ('km_unknown' | 'imported' | 'condition' | 'wide_years' | 'few')[];
  comps: Comparable[];
}

const key = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '');

const MAKES: Record<string, string> = {
  MERCEDES: 'MERCEDESBENZ',
  MERCEDESAMG: 'MERCEDESBENZ',
  BENZ: 'MERCEDESBENZ',
  VW: 'VOLKSWAGEN',
  CHEVY: 'CHEVROLET',
  ROLLSROYCE: 'ROLLSROYCE',
  LANDROVER: 'LANDROVER',
};

/** Sites write some makes and models differently: one key per car. */
export function carKey(make: string | null, model: string | null): string | null {
  let mk = key(make);
  let md = key(model);
  if (!mk || !md) return null;
  // "Range Rover Sport" is filed under Land Rover by some sites and under Range Rover by others.
  if (mk === 'RANGEROVER' || mk === 'RANGE') {
    mk = 'LANDROVER';
    if (!md.startsWith('RANGEROVER')) md = `RANGEROVER${md}`;
  }
  mk = MAKES[mk] ?? mk;
  return `${mk}|${md}`;
}

/** The resale listings grouped by car, ready for many lookups. */
export function indexListings(listings: ResaleListing[]): Map<string, ResaleListing[]> {
  const out = new Map<string, ResaleListing[]>();
  for (const l of listings) {
    const k = carKey(l.make, l.model);
    if (!k || l.price === null || l.year === null) continue;
    const list = out.get(k);
    if (list) list.push(l);
    else out.set(k, [l]);
  }
  return out;
}

const NOT_RUNNING = /\b(scrap|no engine|without (documents|papers)|not working|parts only)\b/i;

/** Sold for parts or not on the road: its value is not that of a running car. */
export function notComparable(lot: LotToValue): boolean {
  return (
    lot.flags.includes('salvage') ||
    lot.defects.length > 0 ||
    NOT_RUNNING.test(lot.title) ||
    lot.notes.some((n) => NOT_RUNNING.test(n))
  );
}

const round500 = (n: number) => Math.round(n / 500) * 500;

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

/** The comparable's price brought to the lot's year and mileage. */
export function adjust(price: number, compYear: number, lotYear: number, compKm: number | null, lotKm: number | null): number {
  let p = price * (1 - PER_YEAR) ** (compYear - lotYear);
  if (compKm !== null && lotKm !== null) {
    const f = Math.max(-KM_CAP, Math.min(KM_CAP, (PER_10K_KM * (compKm - lotKm)) / 10_000));
    p *= 1 + f;
  }
  return p;
}

const LEVELS: Confidence[] = ['high', 'medium', 'low'];
const lower = (c: Confidence): Confidence => LEVELS[Math.min(LEVELS.indexOf(c) + 1, LEVELS.length - 1)] ?? 'low';

export function resaleValue(lot: LotToValue, index: Map<string, ResaleListing[]>): ResaleValue {
  const empty = (none: NoValue): ResaleValue => ({ value: null, low: null, high: null, count: 0, conf: null, none, notes: [], comps: [] });
  const k = carKey(lot.make, lot.model);
  // A wreck says so even when the site leaves out its make or year.
  if (notComparable(lot)) return empty('not_comparable');
  if (!k || lot.year === null) return empty('unknown_car');
  const year = lot.year;
  const all = (index.get(k) ?? []).filter((l) => l.year !== null && Math.abs(l.year - year) <= 2);
  const near = all.filter((l) => Math.abs((l.year ?? 0) - year) <= 1);
  const used = near.length >= 3 ? near : all;
  if (!used.length) return empty('no_comparables');

  const notes: ResaleValue['notes'] = [];
  const factor = lot.specs === 'imported' ? IMPORTED_FACTOR : 1;
  const comps: Comparable[] = used
    .map((l) => ({
      source: l.source,
      id: l.id,
      year: l.year ?? year,
      km: l.km,
      variant: l.variant,
      city: l.city,
      price: l.price ?? 0,
      adjusted: Math.round(adjust(l.price ?? 0, l.year ?? year, year, l.km, lot.km) * factor),
      url: l.url,
    }))
    .sort(
      (a, b) =>
        Math.abs(a.year - year) - Math.abs(b.year - year) ||
        Math.abs((a.km ?? 0) - (lot.km ?? 0)) - Math.abs((b.km ?? 0) - (lot.km ?? 0)),
    );
  const prices = comps.map((c) => c.adjusted).sort((a, b) => a - b);
  const n = prices.length;
  const value = round500(quantile(prices, 0.5));
  const low = round500(n >= 4 ? quantile(prices, 0.25) : (prices[0] ?? value));
  const high = round500(n >= 4 ? quantile(prices, 0.75) : (prices[n - 1] ?? value));

  let conf: Confidence = n >= 6 && used === near ? 'high' : n >= 3 ? 'medium' : 'low';
  if (n < 3) notes.push('few');
  if (used !== near) notes.push('wide_years');
  if (lot.km === null) {
    notes.push('km_unknown');
    conf = lower(conf);
  }
  if (lot.specs === 'imported') {
    notes.push('imported');
    conf = lower(conf);
  }
  if (lot.flags.some((f) => f === 'accident' || f === 'wrong_odometer' || f === 'insurance_cancelled')) {
    notes.push('condition');
    conf = lower(conf);
  }
  return { value, low, high, count: n, conf, none: null, notes, comps: comps.slice(0, KEEP) };
}
