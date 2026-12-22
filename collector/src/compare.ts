import type { AveragePrice, AveragePrices } from './gccdeals.ts';
import { RESALE_NAMES, soldOnSite } from './resale.ts';
import type { ResaleListing, ResaleSource } from './resale.ts';
import type { RepairRisk } from './repairs.ts';

/**
 * Resale value of an auction lot, from identical cars for sale on resale sites.
 *
 * Identical: the same make and model, built the same year or one year apart, with a mileage in the same band: 50,000 km
 * wide under 200,000 km (0 to 49,999 km, 50,000 to 99,999 km, and so on), then a single one, 200,000 km and more. At least
 * two identical cars are needed. Each identical car's price is brought to the lot's year and mileage, then the value is the
 * median of those prices. Listings that left the site recently still count: their price was a real asking price. The rules
 * are simple on purpose, so that a buyer can check them by hand.
 *
 * With fewer than two, the average price of the model and year stands in for them, when it is known (gccdeals.ts): alone, or
 * halfway with the one identical car there is. Such a value is always of low confidence, and says what it rests on. Without
 * it, there is no reliable price, and none is given.
 */

/**
 * Price change per year of age: a car one year older is worth about 12 % less. Measured on Cars24, the same model
 * across years (12.7 % in 2026).
 */
export const PER_YEAR = 0.12;
/** Price change per 10,000 km: at most 7.5 % within a band of 50,000 km. */
export const PER_10K_KM = 0.015;
/**
 * The mileage a price is corrected for, at most (15 %): cars of the last band can be further apart than that, and an old
 * car's price no longer falls with every kilometre.
 */
export const KM_APART = 100_000;
/** Mileage bands: a car is compared only with cars of its band (0 to 49,999 km, 50,000 to 99,999 km…). */
export const KM_BAND = 50_000;
/**
 * From this mileage, a single band: six in ten of the auction cars without a price are above it, but only one in seven of
 * the cars for sale, so that bands of 50,000 km seldom held two identical cars. On the listings above it, the single band
 * gives a price as close to the asking price as the bands did: half of them within 13 %.
 */
export const KM_TOP = 200_000;
/** From this mileage, hardly any car is for sale: the value is less sure, whatever the number of identical cars. */
export const KM_UNSURE = 300_000;
/**
 * A mileage above one of these is a typing error (515,000 km for 51,500): in all, and for each year since the car was
 * built. The taxis and vans at auction do up to 122,000 km a year. In a single band, such a listing would stand among the
 * identical cars, at the price of a car that has hardly driven.
 */
export const KM_MAX = 1_000_000;
export const KM_MAX_YEAR = 125_000;
/** Years apart, at most. */
export const YEARS = 1;
/** Identical cars needed for a price. */
export const MIN_IDENTICAL = 2;
/** Comparables on resale sites are GCC cars: an imported car sells for less. */
export const IMPORTED_FACTOR = 0.85;
/** Listings that left the site this many days ago at most still count as comparables; an average price is that old at most. */
export const HISTORY_DAYS = 180;
/** Prices of like cars further apart than this, the highest over the lowest, say nothing sure. */
export const APART_MAX = 2;
/**
 * The mileage an average price is corrected for, at most: it is further from the lot's than an identical car's, which is of
 * the lot's own band.
 */
const AVERAGE_KM_APART = 150_000;
/** Half of the cars for sale ask a price this close to the average of their model, brought to their mileage. */
const AVERAGE_SPREAD = 0.12;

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
  year: number;
  km: number;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year and mileage. */
  adjusted: number;
  url: string;
  /** No longer on the site: sold, or taken down; `sold` when the site marked it sold. */
  gone?: true;
  sold?: true;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gives it. */
  model?: string;
}

export type Confidence = 'high' | 'medium' | 'low';

export type NoValue =
  /** Make, model or year unknown. */
  | 'unknown_car'
  /** Sold for parts, without engine, not working or without papers: resale prices of running cars do not apply. */
  | 'not_comparable'
  /** The lot's mileage is not known, or not believable (a wrong meter): no car can be said identical to it. */
  | 'no_km'
  /** Fewer than two identical cars for sale (`comps` holds the one there is). */
  | 'not_enough';

export type ValueNote =
  | 'imported'
  | 'condition'
  /** Two identical cars only. */
  | 'few'
  /** Fewer than two identical cars: the average price of the model stands in for them. */
  | 'average'
  /** A mileage of KM_UNSURE or more. */
  | 'high_km'
  /** The inspection report shows signs of a flood: damage no repair price covers, and a car that sells for less. */
  | 'flood'
  /** The engine did not start at the inspection: what it needs is not known. */
  | 'no_start';

/**
 * The average price of a model that a value rests on, for want of two identical cars. Its amounts are null when the server
 * leaves them out, for a viewer without a paid plan: they give the value.
 */
export interface AverageUsed {
  /** AED: the average price of the model, for a car built in the lot's year. */
  price: number | null;
  /** The year it is published for: the lot's own, or when it has none, the years just before and after. */
  years: number[];
  /** The mileage it stands at: the usual one of a car of that age. */
  km: number;
  /** The cars for sale it rests on: this many at least. */
  cars: number;
  /** The day it was taken (2026-11-20). */
  day: string;
  /** The price brought to the lot's mileage and specs. */
  adjusted: number | null;
}

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  /** Identical cars found. */
  count: number;
  conf: Confidence | null;
  /** Why there is no value. */
  none: NoValue | null;
  /** What lowered the confidence or changed the value. */
  notes: ValueNote[];
  /** Every identical car, closest first. */
  comps: Comparable[];
  /** With fewer than two identical cars: the average price that stands in for them. */
  average?: AverageUsed;
}

/** The resale listings by car (carKey), ready for many lookups. */
export interface ListingIndex {
  exact: Map<string, ResaleListing[]>;
  /** The average prices by car and year, and the day they were taken; none when they are not known, or too old. */
  averages: Map<string, Map<number, AveragePrice>>;
  averagesDay: string;
  /** Listings still on the sites, in all and by site. */
  listed: number;
  listedBy: Record<ResaleSource, number>;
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
  '4X4', '4WD', 'AWD', '2WD', 'V6', 'V8', 'AT', 'MT', '1500', '2500', '3500', 'SR5', 'SLINE',
]);
/** A word that only names a version: one of those, a model year ("MY20") or a BMW drive ("xDrive40i"). */
const versionWord = (w: string) => VERSION_WORDS.has(w) || /^MY\d{2}$/.test(w) || /^[SX]DRIVE\d*[A-Z]?$/.test(w);

/**
 * The same car under another name: the name of another market (an American Nissan Rogue is the X-Trail sold here, a Kia
 * Sedona the Carnival, a Korean Hyundai Avante the Elantra), or the name a site writes in full (a Mini "Cooper
 * Countryman" is the Countryman). `from`: the first year the two are the same car (the first Rogue was another car).
 */
const SAME_CAR: Record<string, { key: string; from?: number }> = {
  'NISSAN|ROGUE': { key: 'NISSAN|XTRAIL', from: 2014 },
  'KIA|SEDONA': { key: 'KIA|CARNIVAL' },
  'KIA|GRANDCARNIVAL': { key: 'KIA|CARNIVAL' },
  'KIA|MORNING': { key: 'KIA|PICANTO' },
  'HYUNDAI|AVANTE': { key: 'HYUNDAI|ELANTRA' },
  'HYUNDAI|GRANDEUR': { key: 'HYUNDAI|AZERA' },
  'HYUNDAI|STAREX': { key: 'HYUNDAI|H1' },
  'HYUNDAI|GRANDSTAREX': { key: 'HYUNDAI|H1' },
  'MINI|COOPERCOUNTRYMAN': { key: 'MINI|COUNTRYMAN' },
  'MINI|COOPERCLUBMAN': { key: 'MINI|CLUBMAN' },
  'MINI|COOPERPACEMAN': { key: 'MINI|PACEMAN' },
};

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
  while (md.length > 1 && versionWord(md[md.length - 1] ?? '')) md = md.slice(0, -1);
  let joined = md.join('');
  if (mk === 'TOYOTA' && joined === 'LANDCRUISERPRADO') joined = 'PRADO';
  // A "C 63 AMG" is a C 63, an "AMG GT" a GT; an "E 300 AMG" is an E 300 with the AMG look.
  if (mk === 'MERCEDESBENZ') joined = joined.replace(/AMG/g, '') || joined;
  // A 740i is a 740, a 750Li a 750L.
  if (mk === 'BMW') joined = joined.replace(/^(M?\d{3}L?)I$/, '$1');
  // An "MG 5" is a 5.
  if (mk === 'MG') joined = joined.replace(/^MG(?=.)/, '');
  return { mk, md: joined };
}

/**
 * Sites write some makes and models differently: one key per car. The year tells a car that took another's name from a
 * given year (without it, the name is kept).
 */
export function carKey(make: string | null, model: string | null, year: number | null = null): string | null {
  const n = names(make, model);
  if (!n) return null;
  const k = `${n.mk}|${n.md}`;
  const same = SAME_CAR[k];
  return same && (same.from === undefined || (year !== null && year >= same.from)) ? same.key : k;
}

/** The car's own name, before another name is taken for it: a Rogue's is not an X-Trail's (carKey gives both one key). */
export function nameKey(make: string | null, model: string | null): string | null {
  const n = names(make, model);
  return n && `${n.mk}|${n.md}`;
}

/** A model as a site writes it, to show beside another name: "X-TRAIL" is "X-Trail". */
export const displayModel = (model: string) =>
  model
    .trim()
    .split(/([\s-]+)/)
    .map((w) => (/^[A-Z]{3,}$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join('');

/**
 * The model of a resale listing: a Patrol "Safari" or "Super Safari" (the older Patrol, still sold beside the new one) is
 * a model of its own, whether the site writes it in the model or in the version.
 */
export function listingModel(l: Pick<ResaleListing, 'make' | 'model' | 'variant'>): string {
  return carKey(l.make, l.model) === 'NISSAN|PATROL' && /\bsafari\b/i.test(l.variant ?? '') ? `${l.model} Safari` : l.model;
}

/** The band of a mileage: 0 under 50,000 km, 1 from 50,000 to 99,999 km… and 4 from 200,000 km, whatever the mileage. */
export const kmBand = (km: number) => Math.floor(Math.min(km, KM_TOP) / KM_BAND);

/**
 * A mileage that can be believed: known, not under 1,000 km on a car two years old or more (a meter not read, or
 * replaced), and not a typing error (KM_MAX; a model year is on the road from the year before).
 */
export function believable(km: number | null, year: number, now = new Date()): km is number {
  if (km === null || km < 0) return false;
  const age = now.getUTCFullYear() - year;
  return !(km < 1_000 && age >= 2) && km <= Math.min(KM_MAX, KM_MAX_YEAR * Math.max(1, age + 1));
}

/** The resale listings grouped by car, ready for many lookups, with the average prices of the models when they are known. */
export function indexListings(listings: ResaleListing[], known: AveragePrices | null = null, now = new Date()): ListingIndex {
  const exact = new Map<string, ResaleListing[]>();
  const listedBy: Record<ResaleSource, number> = { cars24: 0, carswitch: 0 };
  let listed = 0;
  for (const l of listings) {
    const k = carKey(l.make, listingModel(l), l.year);
    if (!k || l.price === null || l.year === null) continue;
    const list = exact.get(k);
    if (list) list.push(l);
    else exact.set(k, [l]);
    if (!l.goneAt) {
      listed += 1;
      listedBy[l.source] += 1;
    }
  }
  const averages: ListingIndex['averages'] = new Map();
  if (known && now.getTime() - Date.parse(known.day) <= HISTORY_DAYS * 86_400_000) {
    for (const p of known.prices) {
      const k = carKey(p.make, p.model, p.year);
      if (!k) continue;
      const years = averages.get(k) ?? new Map<number, AveragePrice>();
      years.set(p.year, p);
      averages.set(k, years);
    }
  }
  return { exact, averages, averagesDay: known?.day ?? '', listed, listedBy };
}

/** The resale sites and the cars each has for sale, as the snapshot names them. */
export const resaleSourcesOf = (index: ListingIndex) =>
  (Object.keys(RESALE_NAMES) as ResaleSource[]).map((s) => ({ name: RESALE_NAMES[s], listed: index.listedBy[s] }));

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

/** The value a share `q` of the way through sorted numbers: 0.5 gives the middle one. */
export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

/** The identical car's price brought to the lot's year and mileage (for KM_APART at most). */
export function adjust(price: number, compYear: number, lotYear: number, compKm: number, lotKm: number, most = KM_APART): number {
  const apart = Math.max(-most, Math.min(most, compKm - lotKm));
  return price * (1 - PER_YEAR) ** (compYear - lotYear) * (1 + (PER_10K_KM * apart) / 10_000);
}

/**
 * The usual mileage of a car for sale, by its age on a day: 10,000 km, and 14,000 km a year (measured on 4,000 cars for sale
 * in December 2026), up to 200,000 km: older cars that did more are seldom for sale.
 */
const usualKm = (year: number, day: string) =>
  Math.round(Math.min(KM_TOP, 10_000 + 14_000 * Math.max(0, 1970 + Date.parse(day) / 31_557_600_000 - year)) / 1_000) * 1_000;

/**
 * The average price of a lot's model, brought to its mileage and specs (`factor`); null when it is not known. That of its
 * own year, else of the years just before and after, each brought to it: their middle when both are known.
 *
 * Measured on 22 December 2026 on the 938 cars for sale whose model and year have one: half of them ask a price within 12 %
 * of it, three in four within 20 %, nine in ten within 30 % (one year apart: 13, 24 and 34 %), as close as the identical
 * cars themselves (10, 18 and 30 %). The cars whose auction ended reached the same share of it as of a value from identical
 * cars (0.64 and 0.63).
 */
function averageOf(index: ListingIndex, k: string, year: number, km: number, factor: number): (AverageUsed & { adjusted: number }) | null {
  const known = index.averages.get(k);
  const own = known?.get(year);
  const used = own ? [own] : [year - 1, year + 1].flatMap((y) => known?.get(y) ?? []);
  if (!used.length) return null;
  const at = usualKm(year, index.averagesDay);
  const price = used.reduce((sum, p) => sum + p.price * (1 - PER_YEAR) ** (p.year - year), 0) / used.length;
  return {
    price: Math.round(price),
    years: used.map((p) => p.year),
    km: at,
    cars: used.reduce((sum, p) => sum + p.cars, 0),
    day: index.averagesDay,
    adjusted: Math.round(adjust(price, year, year, at, km, AVERAGE_KM_APART) * factor),
  };
}

const LEVELS: Confidence[] = ['high', 'medium', 'low'];
const lower = (c: Confidence): Confidence => LEVELS[Math.min(LEVELS.indexOf(c) + 1, LEVELS.length - 1)] ?? 'low';

export function resaleValue(lot: LotToValue, index: ListingIndex, now = new Date()): ResaleValue {
  const empty = (none: NoValue): ResaleValue => ({ value: null, low: null, high: null, count: 0, conf: null, none, notes: [], comps: [] });
  const k = carKey(lot.make, lot.model, lot.year);
  // A wreck says so even when the site leaves out its make or year.
  if (notComparable(lot)) return empty('not_comparable');
  if (!k || lot.year === null) return empty('unknown_car');
  const year = lot.year;
  const km = lot.km;
  // The auction house says its meter is wrong: its band is not known either.
  if (!believable(km, year, now) || lot.flags.includes('wrong_odometer')) return empty('no_km');
  const band = kmBand(km);

  const factor = lot.specs === 'imported' ? IMPORTED_FACTOR : 1;
  const own = nameKey(lot.make, lot.model);
  const comps: Comparable[] = (index.exact.get(k) ?? [])
    .flatMap((l) => {
      const y = l.year;
      if (y === null || l.price === null || Math.abs(y - year) > YEARS || !believable(l.km, y, now) || kmBand(l.km) !== band) return [];
      return [
        {
          source: l.source,
          id: l.id,
          year: y,
          km: l.km,
          variant: l.variant,
          city: l.city,
          price: l.price,
          adjusted: Math.round(adjust(l.price, y, year, l.km, km) * factor),
          url: l.url,
          ...(l.goneAt ? { gone: true as const } : {}),
          ...(soldOnSite(l) ? { sold: true as const } : {}),
          ...(nameKey(l.make, listingModel(l)) !== own ? { model: displayModel(listingModel(l)) } : {}),
        },
      ];
    })
    .sort(
      (a, b) =>
        Math.abs(a.year - year) - Math.abs(b.year - year) ||
        Number(a.gone === true) - Number(b.gone === true) ||
        Math.abs(a.km - km) - Math.abs(b.km - km),
    );
  const n = comps.length;
  const average = n < MIN_IDENTICAL ? averageOf(index, k, year, km, factor) : null;
  const prices = [...comps.map((c) => c.adjusted), ...(average ? [average.adjusted] : [])].sort((a, b) => a - b);
  const [lowest = 0] = prices;
  const highest = prices.at(-1) ?? 0;
  // Too few, or the one identical car asks twice the average of its model, or half of it: neither tells which is right.
  if (n < MIN_IDENTICAL && (!average || highest > lowest * APART_MAX)) return { ...empty('not_enough'), count: n, comps };

  const middle = quantile(prices, 0.5);
  const value = round500(middle);
  const low = round500(average ? Math.min(lowest, middle * (1 - AVERAGE_SPREAD)) : n >= 4 ? quantile(prices, 0.25) : lowest);
  const high = round500(average ? Math.max(highest, middle * (1 + AVERAGE_SPREAD)) : n >= 4 ? quantile(prices, 0.75) : highest);

  const notes: ValueNote[] = [];
  let conf: Confidence = n >= 6 ? 'high' : n >= 3 ? 'medium' : 'low';
  if (average) notes.push('average');
  else if (n < 3) notes.push('few');
  if (km >= KM_UNSURE) {
    notes.push('high_km');
    conf = 'low';
  }
  if (lot.specs === 'imported') {
    notes.push('imported');
    conf = lower(conf);
  }
  if (lot.flags.some((f) => f === 'accident' || f === 'insurance_cancelled')) {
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
  return { value, low, high, count: n, conf, none: null, notes, comps, ...(average ? { average } : {}) };
}
