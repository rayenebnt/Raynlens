import type { ResaleListing } from './cars24.ts';
import type { RepairRisk } from './repairs.ts';

/**
 * Resale value of an auction lot, from comparable cars for sale on resale sites.
 *
 * Comparable: the same model, built within two years of the lot (one, when there are enough); otherwise the other
 * versions of the model (an S 500 with the S 350 and S 560, a 528i with the 520i and 530i); otherwise cars up to four
 * years apart, with a low confidence. Each comparable's price is brought to the lot's year and mileage, then the value is
 * the median of those prices. Listings that left the site recently still count: their price was a real asking price.
 * The rules are simple on purpose, so that a buyer can check them by hand.
 */

/**
 * Price change per year of age: a car one year older is worth about 12 % less. Measured on Cars24, the same model
 * across years (12.7 % in 2026); at 7 %, the value of a lot older than its comparables came out 4 to 11 % too high.
 */
export const PER_YEAR = 0.12;
/** Price change per 10,000 km, within ±15 % in all. */
export const PER_10K_KM = 0.015;
const KM_CAP = 0.15;
/** Comparables on resale sites are GCC cars: an imported car sells for less. */
export const IMPORTED_FACTOR = 0.85;
/** Comparables shown with a lot, closest first. */
const KEEP = 8;
/** Years apart: the same year or one more when there are enough (NEAR), two (WIDE), at most four (FAR). */
const NEAR = 1;
const WIDE = 2;
const FAR = 4;
/**
 * Three or four years apart, a value is off by about 20 % (half the time, on Cars24 itself): its range is at least that.
 */
const FAR_SPREAD = 0.2;
/** Listings that left the site this many days ago at most still count as comparables. */
export const HISTORY_DAYS = 180;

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
  /** What the lot's inspection report says no repair price covers: a flood, an engine that did not start, no engine. */
  risks?: RepairRisk[];
}

export interface Comparable {
  source: ResaleListing['source'];
  id: string;
  /** As the site writes it, when it is another version of the lot's model ("S 550" for an S 500). */
  model?: string;
  year: number;
  km: number | null;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year and mileage. */
  adjusted: number;
  url: string;
  /** No longer on the site: sold, or taken down. */
  gone?: true;
}

export type Confidence = 'high' | 'medium' | 'low';

export type NoValue =
  /** Make, model or year unknown. */
  | 'unknown_car'
  /** Sold for parts, without engine, not working or without papers: resale prices of running cars do not apply. */
  | 'not_comparable'
  /** No car of this model for sale on the resale sites. */
  | 'no_comparables'
  /** Cars of this model are for sale, but all more than four years apart from the lot (`nearest` says how far). */
  | 'too_far';

export type ValueNote =
  | 'km_unknown'
  | 'imported'
  | 'condition'
  /** Two years apart. */
  | 'wide_years'
  /** Three or four years apart: low confidence, wider range. */
  | 'far_years'
  /** Other versions of the model ("S 550" for an S 500). */
  | 'family'
  | 'few'
  /** The inspection report shows signs of a flood: damage no repair price covers, and a car that sells for less. */
  | 'flood'
  /** The engine did not start at the inspection: what it needs is not known. */
  | 'no_start';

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
  notes: ValueNote[];
  comps: Comparable[];
  /** With `too_far`: the year of the closest car of this model for sale. */
  nearest?: number;
}

/** The resale listings by car, ready for many lookups: by model, and by family of versions. */
export interface ListingIndex {
  exact: Map<string, ResaleListing[]>;
  family: Map<string, ResaleListing[]>;
  /** Listings still on the sites. */
  listed: number;
}

const key = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
const words = (s: string | null | undefined) => (s ?? '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);

const MAKES: Record<string, string> = {
  MERCEDES: 'MERCEDESBENZ',
  MERCEDESAMG: 'MERCEDESBENZ',
  BENZ: 'MERCEDESBENZ',
  VW: 'VOLKSWAGEN',
  CHEVY: 'CHEVROLET',
  ROLLSROYCE: 'ROLLSROYCE',
  LANDROVER: 'LANDROVER',
};

/** Words that only name a version: a "Patrol Platinum LE" is a Patrol, a "Camry Hybrid" a Camry. */
const VERSION_WORDS = new Set([
  'HYBRID', 'PLATINUM', 'LIMITED', 'PREMIUM', 'LUXURY', 'TITANIUM', 'BASE', 'STANDARD',
  'LE', 'LS', 'LT', 'LTZ', 'SE', 'SEL', 'SL', 'SV', 'EX', 'GL', 'GLS', 'GLX', 'GX', 'GXR', 'VXR', 'EXR', 'XLE', 'XSE',
  '4X4', '4WD', 'AWD', '2WD', 'V6', 'V8', 'AT', 'MT', '1500', '2500', '3500',
]);

/**
 * One make, one model, as the sites write them differently: "Range Rover Sport" is filed under Land Rover by some and
 * under Range Rover by others, the Range Rover HSE and Vogue are versions of the Range Rover, and the words that only
 * name a version (Platinum, Hybrid, GXR) are left out, as resale sites put them apart from the model.
 */
function names(make: string | null, model: string | null): { mk: string; md: string } | null {
  let mk = key(make);
  let md = words(model);
  if (!mk || !md.length) return null;
  if (mk === 'RANGEROVER' || mk === 'RANGE') {
    mk = 'LANDROVER';
    if (md[0] !== 'RANGE') md = ['RANGE', 'ROVER', ...md];
  }
  mk = MAKES[mk] ?? mk;
  if (mk === 'LANDROVER' && md[0] === 'RANGE' && md[1] === 'ROVER') {
    const rest = md[2];
    return { mk, md: rest === 'SPORT' || rest === 'SVR' ? 'RANGEROVERSPORT' : rest === 'EVOQUE' || rest === 'VELAR' ? `RANGEROVER${rest}` : 'RANGEROVER' };
  }
  while (md.length > 1 && VERSION_WORDS.has(md[md.length - 1] ?? '')) md = md.slice(0, -1);
  let joined = md.join('');
  if (mk === 'TOYOTA' && joined === 'LANDCRUISERPRADO') joined = 'PRADO';
  // A "C 63 AMG" is a C 63, an "AMG GT" a GT; an "E 300 AMG" is an E 300 with the AMG look.
  if (mk === 'MERCEDESBENZ') joined = joined.replace(/AMG/g, '') || joined;
  // A 740i is a 740, a 750Li a 750L.
  if (mk === 'BMW') joined = joined.replace(/^(M?\d{3}L?)I$/, '$1');
  return { mk, md: joined };
}

/** Sites write some makes and models differently: one key per car. */
export function carKey(make: string | null, model: string | null): string | null {
  const n = names(make, model);
  return n && `${n.mk}|${n.md}`;
}

/**
 * Mercedes-AMG cars (C 43, E 53, G 63, S 65) cost far more than the other versions of their class: a family of their own,
 * by engine (a C 63 is not a C 43).
 */
const AMG = /^[A-Z]+(32|35|43|45|53|55|63|65)S?$/;
const AMG_ENGINE: Record<string, string> = { '32': '32', '35': '45', '45': '45', '43': '53', '53': '53', '55': '63', '63': '63', '65': '65' };

/**
 * The family of versions of a model, to compare with when the model itself has no car for sale: the classes of
 * Mercedes-Benz (S 500, S 560), the series of BMW (528i, 530i), the lines of Lexus (LS 400, LS 460). Any other model
 * is its own family.
 */
export function familyKey(make: string | null, model: string | null): string | null {
  const n = names(make, model);
  if (!n) return null;
  const { mk, md } = n;
  let fam: string | null = null;
  if (mk === 'MERCEDESBENZ') {
    const m = /^([A-Z]+?)(?=\d|CLASS)/.exec(md);
    const amg = AMG.exec(md)?.[1];
    if (m) fam = `${m[1]}${amg ? `-AMG${AMG_ENGINE[amg] ?? amg}` : ''}`;
  } else if (mk === 'BMW') {
    const series = /^M?([1-8])(\d\d[A-Z]*|SERIES)$/.exec(md);
    const x = /^(X[1-7])\d\d[A-Z]*$/.exec(md);
    fam = series ? `${series[1]}SERIES` : x ? (x[1] ?? null) : null;
  } else if (mk === 'LEXUS') {
    fam = /^(ES|LS|RX|GS|IS|GX|LX|NX|UX|RC|LC|CT|HS|SC|TX)\d+[A-Z]*$/.exec(md)?.[1] ?? null;
  }
  return `${mk}|${fam ?? md}`;
}

/** The resale listings grouped by car, ready for many lookups. */
export function indexListings(listings: ResaleListing[]): ListingIndex {
  const exact = new Map<string, ResaleListing[]>();
  const family = new Map<string, ResaleListing[]>();
  const add = (map: Map<string, ResaleListing[]>, k: string, l: ResaleListing) => {
    const list = map.get(k);
    if (list) list.push(l);
    else map.set(k, [l]);
  };
  let listed = 0;
  for (const l of listings) {
    const k = carKey(l.make, l.model);
    if (!k || l.price === null || l.year === null) continue;
    add(exact, k, l);
    add(family, familyKey(l.make, l.model) ?? k, l);
    if (!l.goneAt) listed += 1;
  }
  return { exact, family, listed };
}

const NOT_RUNNING = /\b(scrap|no engine|without (documents|papers)|not working|parts only)\b/i;

/** Sold for parts or not on the road: its value is not that of a running car. */
export function notComparable(lot: LotToValue): boolean {
  return (
    lot.flags.includes('salvage') ||
    lot.defects.length > 0 ||
    lot.risks?.includes('no_engine') === true ||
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

export function resaleValue(lot: LotToValue, index: ListingIndex): ResaleValue {
  const empty = (none: NoValue): ResaleValue => ({ value: null, low: null, high: null, count: 0, conf: null, none, notes: [], comps: [] });
  const k = carKey(lot.make, lot.model);
  // A wreck says so even when the site leaves out its make or year.
  if (notComparable(lot)) return empty('not_comparable');
  if (!k || lot.year === null) return empty('unknown_car');
  const year = lot.year;
  const within = (list: ResaleListing[], gap: number) => list.filter((l) => l.year !== null && Math.abs(l.year - year) <= gap);
  const exact = index.exact.get(k) ?? [];
  const family = index.family.get(familyKey(lot.make, lot.model) ?? k) ?? exact;

  // The same model within one year when there are enough, else two; else its other versions within two years; else
  // any of them within four years.
  let used = within(exact, NEAR);
  let reach: 'near' | 'wide' | 'family' | 'far' = 'near';
  if (used.length < 3) {
    used = within(exact, WIDE);
    reach = 'wide';
  }
  if (!used.length) {
    used = within(family, WIDE);
    reach = 'family';
  }
  if (!used.length) {
    used = within(family, FAR);
    reach = 'far';
  }
  if (!used.length) {
    // The closest year for sale, the newer one when two are as close.
    const nearest = family.reduce<number | null>((best, l) => {
      const y = l.year ?? year;
      return best === null || Math.abs(y - year) < Math.abs(best - year) || (Math.abs(y - year) === Math.abs(best - year) && y > best) ? y : best;
    }, null);
    return nearest === null ? empty('no_comparables') : { ...empty('too_far'), nearest };
  }

  const notes: ValueNote[] = [];
  const factor = lot.specs === 'imported' ? IMPORTED_FACTOR : 1;
  const comps: Comparable[] = used
    .map((l) => {
      const other = carKey(l.make, l.model) !== k;
      return {
        source: l.source,
        id: l.id,
        ...(other ? { model: l.model } : {}),
        year: l.year ?? year,
        km: l.km,
        variant: l.variant,
        city: l.city,
        price: l.price ?? 0,
        adjusted: Math.round(adjust(l.price ?? 0, l.year ?? year, year, l.km, lot.km) * factor),
        url: l.url,
        ...(l.goneAt ? { gone: true as const } : {}),
      };
    })
    .sort(
      (a, b) =>
        Math.abs(a.year - year) - Math.abs(b.year - year) ||
        Number(a.model !== undefined) - Number(b.model !== undefined) ||
        Number(a.gone === true) - Number(b.gone === true) ||
        Math.abs((a.km ?? 0) - (lot.km ?? 0)) - Math.abs((b.km ?? 0) - (lot.km ?? 0)),
    );
  const prices = comps.map((c) => c.adjusted).sort((a, b) => a - b);
  const n = prices.length;
  const value = round500(quantile(prices, 0.5));
  let low = round500(n >= 4 ? quantile(prices, 0.25) : (prices[0] ?? value));
  let high = round500(n >= 4 ? quantile(prices, 0.75) : (prices[n - 1] ?? value));

  let conf: Confidence = n >= 6 && reach === 'near' ? 'high' : n >= 3 ? 'medium' : 'low';
  if (n < 3) notes.push('few');
  const far = comps.some((c) => Math.abs(c.year - year) > WIDE);
  if (far) {
    notes.push('far_years');
    conf = 'low';
    low = Math.min(low, round500(value * (1 - FAR_SPREAD)));
    high = Math.max(high, round500(value * (1 + FAR_SPREAD)));
  } else if (comps.some((c) => Math.abs(c.year - year) > NEAR)) notes.push('wide_years');
  if (comps.some((c) => c.model !== undefined)) {
    notes.push('family');
    conf = lower(conf);
  }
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
  // What the inspection found that no price covers: the value and the repairs are then too uncertain for a firm advice.
  if (lot.risks?.includes('flood')) {
    notes.push('flood');
    conf = 'low';
  }
  if (lot.risks?.includes('no_start')) {
    notes.push('no_start');
    conf = 'low';
  }
  return { value, low, high, count: n, conf, none: null, notes, comps: comps.slice(0, KEEP) };
}
