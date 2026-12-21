import { abroad, RESALE_NAMES, soldOnSite } from './resale.ts';
import type { ResaleListing, ResaleSource } from './resale.ts';
import type { RepairRisk } from './repairs.ts';

/**
 * Resale value of an auction lot, from identical cars for sale on resale sites.
 *
 * Identical: the same make and model, built the same year or one year apart, with a mileage in the same band of 50,000 km
 * (under 50,000 km, 50,000 to 99,999 km, and so on). At least two identical cars are needed: with fewer, there is no
 * reliable price, and none is given. Each identical car's price is brought to the lot's year and mileage, then the value
 * is the median of those prices. Listings that left the site recently still count: their price was a real asking price.
 * The rules are simple on purpose, so that a buyer can check them by hand.
 *
 * Where the UAE sites have fewer than two identical cars, identical cars for sale in Saudi Arabia (CarSwitch KSA) can
 * stand in, with care: only for a car at most ABROAD_YEARS old, only Saudi cars of GCC specs, their prices brought to UAE
 * prices by the gap measured between the two countries on the same cars, and only when they give a price. The value is
 * then the lowest price, not the median, and the confidence is low.
 */

/**
 * Price change per year of age: a car one year older is worth about 12 % less. Measured on Cars24, the same model
 * across years (12.7 % in 2026).
 */
export const PER_YEAR = 0.12;
/** Price change per 10,000 km: at most 7.5 % within a band. */
export const PER_10K_KM = 0.015;
/** Mileage bands: a car is compared only with cars of its band (0 to 49,999 km, 50,000 to 99,999 km…). */
export const KM_BAND = 50_000;
/** Years apart, at most. */
export const YEARS = 1;
/** Identical cars needed for a price. */
export const MIN_IDENTICAL = 2;
/** Comparables on resale sites are GCC cars: an imported car sells for less. */
export const IMPORTED_FACTOR = 0.85;
/** Listings that left the site this many days ago at most still count as comparables. */
export const HISTORY_DAYS = 180;
/**
 * Saudi cars stand in for a car this many years old at most (built in 2021 or after, in 2026). Saudi Arabia lets in no
 * used car older than five years: older cars are scarcer there, and dearer (Saudi prices of the same car were 8 % above
 * the UAE's for these years, 30 % and more for older ones, in December 2026).
 */
export const ABROAD_YEARS = 5;
/** The gap between the two countries is measured on at least this many Saudi cars with identical cars in the UAE. */
export const ABROAD_MIN_PAIRS = 100;
/** A gap outside this range is not believed (a site that changed, a currency mistaken): no Saudi car then stands in. */
export const ABROAD_GAP_RANGE = [0.8, 1.4] as const;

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
  /** The inspection report shows signs of a flood: damage no repair price covers, and a car that sells for less. */
  | 'flood'
  /** The engine did not start at the inspection: what it needs is not known. */
  | 'no_start'
  /** Too few identical cars in the UAE: cars for sale in Saudi Arabia stand in (the lowest price, a low confidence). */
  | 'saudi';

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
  /** Every identical car, closest first: those for sale in the UAE, then those in Saudi Arabia. */
  comps: Comparable[];
  /**
   * When Saudi cars stand in: how many of the identical cars are Saudi, and the gap their prices were divided by, between
   * the two countries (1.08: 8 % dearer there).
   */
  saudi?: { cars: number; gap: number };
}

/** How much dearer the same car is for sale in Saudi Arabia, measured on `cars` Saudi cars with identical cars in the UAE. */
export interface AbroadGap {
  gap: number;
  cars: number;
}

/** The resale listings by car (carKey), ready for many lookups. */
export interface ListingIndex {
  /** The UAE sites' listings. */
  exact: Map<string, ResaleListing[]>;
  /** Saudi Arabia's, of GCC specs only: they stand in where the UAE has too few (resaleValue). */
  abroad: Map<string, ResaleListing[]>;
  /** The gap between Saudi and UAE prices, measured at each reading; null: no Saudi car stands in. */
  abroadGap: AbroadGap | null;
  /** Listings still on the UAE sites, and on each site. */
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

/** The band of a mileage: 0 under 50,000 km, 1 from 50,000 to 99,999 km… */
export const kmBand = (km: number) => Math.floor(km / KM_BAND);

/**
 * A mileage that can be believed: known, and not under 1,000 km on a car two years old or more (a meter not read, or
 * replaced).
 */
export function believable(km: number | null, year: number, now = new Date()): km is number {
  return km !== null && km >= 0 && !(km < 1_000 && year <= now.getUTCFullYear() - 2);
}

/** The resale listings grouped by car, ready for many lookups; the gap between Saudi and UAE prices measured anew. */
export function indexListings(listings: ResaleListing[], now = new Date()): ListingIndex {
  const exact = new Map<string, ResaleListing[]>();
  const saudi = new Map<string, ResaleListing[]>();
  const listedBy: Record<ResaleSource, number> = { cars24: 0, carswitch: 0, carswitch_ksa: 0 };
  let listed = 0;
  for (const l of listings) {
    const k = carKey(l.make, listingModel(l), l.year);
    if (!k || l.price === null || l.year === null) continue;
    const away = abroad(l.source);
    // A Saudi car of other specs (American, Korean…) is not the car sold here.
    if (away && l.specs !== 'gcc') continue;
    const into = away ? saudi : exact;
    const list = into.get(k);
    if (list) list.push(l);
    else into.set(k, [l]);
    if (!l.goneAt) {
      if (!away) listed += 1;
      listedBy[l.source] += 1;
    }
  }
  return { exact, abroad: saudi, abroadGap: abroadGapOf(exact, saudi, now), listed, listedBy };
}

/** The cars of a list identical to one built in `year` with `km`: one year apart at most, a believable mileage in its band. */
const identicalIn = (list: ResaleListing[] | undefined, year: number, km: number, now: Date) =>
  (list ?? []).filter(
    (l): l is ResaleListing & { year: number; km: number; price: number } =>
      l.year !== null && l.price !== null && Math.abs(l.year - year) <= YEARS && believable(l.km, l.year, now) && kmBand(l.km) === kmBand(km),
  );

/**
 * How much dearer the same car is for sale in Saudi Arabia: each Saudi car still for sale, at most ABROAD_YEARS old,
 * against the UAE cars identical to it still for sale, their prices brought to its year and mileage (the median of
 * them); the median of these ratios. Null with fewer than ABROAD_MIN_PAIRS such cars, or a gap past belief.
 */
export function abroadGapOf(exact: Map<string, ResaleListing[]>, saudi: Map<string, ResaleListing[]>, now = new Date()): AbroadGap | null {
  const from = now.getUTCFullYear() - ABROAD_YEARS;
  const ratios: number[] = [];
  for (const [k, cars] of saudi) {
    const here = exact.get(k)?.filter((l) => !l.goneAt);
    if (!here?.length) continue;
    for (const c of cars) {
      if (c.goneAt || c.year === null || c.year < from || c.price === null || !believable(c.km, c.year, now)) continue;
      const year = c.year;
      const km = c.km;
      const same = identicalIn(here, year, km, now).map((l) => adjust(l.price, l.year, year, l.km, km));
      if (same.length) ratios.push(c.price / quantile(same.sort((a, b) => a - b), 0.5));
    }
  }
  if (ratios.length < ABROAD_MIN_PAIRS) return null;
  const gap = quantile(ratios.sort((a, b) => a - b), 0.5);
  if (gap < ABROAD_GAP_RANGE[0] || gap > ABROAD_GAP_RANGE[1]) return null;
  return { gap: Math.round(gap * 1000) / 1000, cars: ratios.length };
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

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

/** The identical car's price brought to the lot's year and mileage. */
export function adjust(price: number, compYear: number, lotYear: number, compKm: number, lotKm: number): number {
  return price * (1 - PER_YEAR) ** (compYear - lotYear) * (1 + (PER_10K_KM * (compKm - lotKm)) / 10_000);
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

  const factor = lot.specs === 'imported' ? IMPORTED_FACTOR : 1;
  const own = nameKey(lot.make, lot.model);
  /** The identical cars of a list, each price brought to the lot's year and mileage (and to UAE prices: `gap`). */
  const compsIn = (list: ResaleListing[] | undefined, gap = 1): Comparable[] =>
    identicalIn(list, year, km, now).map((l) => ({
      source: l.source,
      id: l.id,
      year: l.year,
      km: l.km,
      variant: l.variant,
      city: l.city,
      price: l.price,
      adjusted: Math.round((adjust(l.price, l.year, year, l.km, km) * factor) / gap),
      url: l.url,
      ...(l.goneAt ? { gone: true as const } : {}),
      ...(soldOnSite(l) ? { sold: true as const } : {}),
      ...(nameKey(l.make, listingModel(l)) !== own ? { model: displayModel(listingModel(l)) } : {}),
    }));
  const closest = (a: Comparable, b: Comparable) =>
    Number(abroad(a.source)) - Number(abroad(b.source)) ||
    Math.abs(a.year - year) - Math.abs(b.year - year) ||
    Number(a.gone === true) - Number(b.gone === true) ||
    Math.abs(a.km - km) - Math.abs(b.km - km);
  let comps = compsIn(index.exact.get(k));
  // Too few in the UAE: the identical cars for sale in Saudi Arabia stand in, for a recent car, when they give a price.
  let gap: number | null = null;
  if (comps.length < MIN_IDENTICAL && index.abroadGap && year >= now.getUTCFullYear() - ABROAD_YEARS) {
    const saudi = compsIn(index.abroad.get(k), index.abroadGap.gap);
    if (comps.length + saudi.length >= MIN_IDENTICAL) {
      comps = [...comps, ...saudi];
      gap = index.abroadGap.gap;
    }
  }
  comps.sort(closest);
  const n = comps.length;
  if (n < MIN_IDENTICAL) return { ...empty('not_enough'), count: n, comps };

  const prices = comps.map((c) => c.adjusted).sort((a, b) => a - b);
  const median = round500(quantile(prices, 0.5));
  // With Saudi cars, the lowest price: the max bid then still holds if the car sells here for less than there.
  const value = gap === null ? median : round500(prices[0] ?? median);
  const low = gap === null ? round500(n >= 4 ? quantile(prices, 0.25) : (prices[0] ?? value)) : value;
  const high = gap === null ? round500(n >= 4 ? quantile(prices, 0.75) : (prices[n - 1] ?? value)) : median;

  const notes: ValueNote[] = gap === null ? [] : ['saudi'];
  let conf: Confidence = n >= 6 ? 'high' : n >= 3 ? 'medium' : 'low';
  if (n < 3) notes.push('few');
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
  // Prices of another market, brought to this one by an average gap: a value to take with care.
  if (gap !== null) conf = 'low';
  const saudi = gap === null ? {} : { saudi: { cars: comps.filter((c) => abroad(c.source)).length, gap } };
  return { value, low, high, count: n, conf, none: null, notes, comps, ...saudi };
}
