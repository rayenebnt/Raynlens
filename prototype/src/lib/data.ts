// The cars of the sale, from the collected data (lib/snapshot.ts): the open lots of Emirates Auction, with their resale
// value from the cars for sale on Cars24. Prices, bids and end times are those of the moment the data were collected.

import {
  bandOf,
  costsAt,
  depositFor,
  marginAt,
  maxBidFor,
  profitAt,
  scoreOf,
  STANDARD_DEPOSIT,
  STANDARD_FEES,
  TARGET_MARGIN,
  type CostBasis,
  type DepositRule,
} from './money';
import {
  snapshot,
  type City,
  type Comparable,
  type Confidence,
  type Fees,
  type NoValue,
  type PhotoSpot,
  type SnapshotLot,
  type ValueNote,
} from './snapshot';

export type { City, NoValue, ValueNote } from './snapshot';
export type Conf = Confidence;
/** GCC, imported from the US, imported from elsewhere, or not said by the site. */
export type Specs = 'GCC' | 'US' | 'IMPORT' | 'NA';
export type SpecGroup = Specs;
/** 'none': no resale value, so no score. */
export type Band = 'good' | 'fair' | 'risky' | 'none';
export type Comp = Comparable;

/** A lot's main photo: a part of a sheet of photos, in pixels (lib/snapshot.ts). */
export interface Photo {
  sheet: string;
  sheetWidth: number;
  sheetHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Car {
  id: string;
  /** Make and model: "Toyota Land Cruiser". */
  name: string;
  /** As the site writes it: "2008 Toyota Land Cruiser". */
  title: string;
  make: string;
  model: string;
  year: number | null;
  km: number | null;
  specs: Specs;
  body: string | null;
  fuel: string | null;
  gearbox: string | null;
  color: string | null;
  keys: string | null;
  doors: string | null;
  seats: string | null;
  origin: string | null;
  /** From the list: salvage, insurance_cancelled, wrong_odometer, accident. */
  flags: string[];
  notes: string[];
  defects: string[];
  features: string[];
  conditions: string[];
  bid: number;
  bids: number;
  step: number;
  endsAt: number;
  /** Its main photo, beside the page. */
  photo: Photo | null;
  /** Photos on the lot's page. */
  photos: number;
  url: string;
  report: string | null;
  yard: string | null;
  city: City | null;
  fees: Fees;
  vat: boolean;
  depositRule: DepositRule;
  /** The lot's page was read: its fees, VAT and deposit are its own, not the standard ones. */
  detailed: boolean;
  resale: number | null;
  low: number | null;
  high: number | null;
  /** The closest comparables (eight at most). */
  comps: Comp[];
  /** All the comparables used. */
  compsTotal: number;
  conf: Conf | null;
  valueNotes: ValueNote[];
  none: NoValue | null;
  /** Costs on top of the current bid. */
  costs: number;
  /** At the current bid. */
  profit: number | null;
  margin: number | null;
  maxBid: number | null;
  score: number | null;
  band: Band;
}

/** A car with a resale value, and so a max bid and a score. */
export interface Valued extends Car {
  resale: number;
  low: number;
  high: number;
  conf: Conf;
  none: null;
  profit: number;
  margin: number;
  maxBid: number;
  score: number;
  band: Exclude<Band, 'none'>;
}

export const isValued = (c: Car): c is Valued => c.resale !== null;

export const basisOf = (c: Car): CostBasis => ({ fees: c.fees, vat: c.vat, city: c.city });
/** The deposit to bid up to this price. */
export const depositAt = (c: Car, price: number) => depositFor(c.depositRule, price);
/** The price the deposit is worked out for: the max bid, or the next bid when there is no max bid. */
export const depositPrice = (c: Car) => (isValued(c) && c.maxBid > 0 ? c.maxBid : c.bid + c.step);

const SPECS: Record<string, Specs> = { gcc: 'GCC', us: 'US', imported: 'IMPORT' };

function photoOf(spot: PhotoSpot): Photo {
  const sheets = snapshot().photoSheets;
  return { ...spot, sheetWidth: sheets.width, sheetHeight: sheets.height, width: sheets.photoWidth, height: sheets.photoHeight };
}

function carOf(l: SnapshotLot): Car {
  const fees = l.fees ?? STANDARD_FEES;
  const vat = l.vat ?? true;
  const depositRule: DepositRule = l.deposit
    ? { percent: l.deposit.percent, min: l.deposit.min ?? STANDARD_DEPOSIT.min, max: l.deposit.max ?? STANDARD_DEPOSIT.max }
    : STANDARD_DEPOSIT;
  const bid = l.price ?? 0;
  const step = l.step ?? 100;
  const basis: CostBasis = { fees, vat, city: l.city };
  const r = l.resale;
  const name = [l.make, l.model].filter(Boolean).join(' ') || l.title.replace(/^\d{4}\s+/, '');
  const car: Car = {
    id: String(l.id),
    name,
    title: l.title,
    make: l.make ?? '',
    model: l.model ?? '',
    year: l.year,
    km: l.km,
    specs: (l.specs && SPECS[l.specs]) || 'NA',
    body: l.body,
    fuel: l.fuel,
    gearbox: l.gearbox,
    color: l.color,
    keys: l.keys,
    doors: l.doors,
    seats: l.seats,
    origin: l.origin,
    flags: l.flags,
    notes: l.notes,
    defects: l.defects,
    features: l.features,
    conditions: l.conditions,
    bid,
    bids: l.bids,
    step,
    endsAt: l.endsAt ? Date.parse(l.endsAt) : 0,
    photo: l.photo ? photoOf(l.photo) : null,
    photos: l.photos,
    url: l.url,
    report: l.report,
    yard: l.yard,
    city: l.city,
    fees,
    vat,
    depositRule,
    detailed: l.detailsAt !== null,
    resale: null,
    low: null,
    high: null,
    comps: r.comps,
    compsTotal: r.count,
    conf: null,
    valueNotes: r.notes,
    none: r.none ?? 'no_comparables',
    costs: costsAt(basis, bid),
    profit: null,
    margin: null,
    maxBid: null,
    score: null,
    band: 'none',
  };
  if (r.value === null || r.conf === null) return car;
  const margin = marginAt(basis, r.value, bid);
  const score = scoreOf(margin, r.conf);
  return {
    ...car,
    resale: r.value,
    low: r.low ?? r.value,
    high: r.high ?? r.value,
    conf: r.conf,
    none: null,
    profit: profitAt(basis, r.value, bid),
    margin,
    maxBid: maxBidFor(basis, r.value, step),
    score,
    band: bandOf(score),
  };
}

const SNAP = snapshot();

/** When the data were collected. */
export const DATA_AT = Date.parse(SNAP.at);
export const SOURCES = { auction: SNAP.auction, resale: SNAP.resale };
/** The year the data were collected, to tell a car's age. */
export const DATA_YEAR = new Date(DATA_AT).getUTCFullYear();
/** The collector has recorded the closing prices since this day: the likely price will come from them. */
export const RECORDING_SINCE = Date.parse('2026-12-16T00:00:00+04:00');

export const CARS: Car[] = SNAP.lots.map(carOf);
export const CAR_BY_ID: ReadonlyMap<string, Car> = new Map(CARS.map((c) => [c.id, c]));
export const VALUED: Valued[] = CARS.filter(isValued);

export const BAND_COUNT: Record<Band, number> = CARS.reduce(
  (acc, c) => ({ ...acc, [c.band]: acc[c.band] + 1 }),
  { good: 0, fair: 0, risky: 0, none: 0 } as Record<Band, number>,
);

export const YEARS = [...new Set(CARS.flatMap((c) => (c.year === null ? [] : [c.year])))].sort((a, b) => a - b);
export const specGroup = (s: Specs): SpecGroup => s;

const CONF_RANK: Record<Conf, number> = { high: 3, medium: 2, low: 1 };

/**
 * Bids rise most in the last hours: below half the max bid, the bid says little of the price the car will reach, and a
 * profit at that bid would be the best case of an opening bid. The site then shows no profit for it, only the max bid.
 */
export const isEarly = (c: Car) => isValued(c) && c.maxBid > 0 && c.bid < c.maxBid * 0.5;

/** Within one verdict, the cars whose bid has already climbed come first. */
export const byEarly = (a: Car, b: Car) => Number(isEarly(a)) - Number(isEarly(b));

/**
 * The car whose analysis everyone can open, as an example: a car with a photo and a read page,
 * whose bid has already climbed (so its profit is not the best case of an opening bid),
 * whose value rests on the most comparables, closing as late as possible so the example stays open.
 */
export const SAMPLE_LOT: string =
  VALUED.filter((c) => c.photo && c.detailed && c.maxBid > 0)
    .sort(
      (a, b) =>
        byEarly(a, b) ||
        CONF_RANK[b.conf] - CONF_RANK[a.conf] ||
        b.compsTotal - a.compsTotal ||
        b.endsAt - a.endsAt,
    )[0]?.id ??
  CARS[0]?.id ??
  '';

/** The cars a first visit already follows, so the watchlist shows what it does: one of each band, open as long as possible. */
export const SAMPLE_WATCH: string[] = (() => {
  const pick = (band: Band) =>
    CARS.filter((c) => c.band === band && c.photo && c.id !== SAMPLE_LOT).sort((a, b) => b.endsAt - a.endsAt)[0]?.id;
  return [SAMPLE_LOT, pick('good'), pick('fair'), pick('risky'), pick('none')].filter((id): id is string => !!id);
})();

// ---------------------------------------------------------------- what the verdict says

export type Advice = 'over' | 'loss' | 'good' | 'thin' | 'unsure' | 'early';
export function adviceOf(c: Valued): Advice {
  if (c.maxBid <= 0) return 'loss';
  if (c.bid > c.maxBid) return 'over';
  // A wide margin on a few comparables: the value itself is the doubt.
  if (c.band !== 'good' && c.conf === 'low' && c.margin >= TARGET_MARGIN) return 'unsure';
  if (isEarly(c)) return 'early';
  return c.band === 'good' ? 'good' : 'thin';
}

/** The attention points of a car, most serious first. */
export type WatchKey =
  | 'over'
  | 'scrap'
  | 'noDocs'
  | 'noEngine'
  | 'notWorking'
  | 'insurance'
  | 'odometer'
  | 'accident'
  | 'us'
  | 'import'
  | 'noKeys'
  | 'kmUnknown'
  | 'km'
  | 'approval'
  | 'recovery'
  | 'early'
  | 'conf';
export interface Watch {
  key: WatchKey;
  level: 'risky' | 'fair';
}

export function watchOuts(c: Car): Watch[] {
  const out: Watch[] = [];
  const said = (re: RegExp) => [c.title, ...c.notes, ...c.defects].some((x) => re.test(x));
  if (isValued(c) && c.bid > c.maxBid) out.push({ key: 'over', level: 'risky' });
  if (c.flags.includes('salvage') || said(/\bscrap\b|\bsalvage\b/i)) out.push({ key: 'scrap', level: 'risky' });
  if (said(/without (documents|papers)/i)) out.push({ key: 'noDocs', level: 'risky' });
  if (said(/\bno engine\b/i)) out.push({ key: 'noEngine', level: 'risky' });
  if (c.defects.some((d) => /not working/i.test(d))) out.push({ key: 'notWorking', level: 'risky' });
  if (c.flags.includes('insurance_cancelled')) out.push({ key: 'insurance', level: 'fair' });
  if (c.flags.includes('wrong_odometer')) out.push({ key: 'odometer', level: 'fair' });
  if (c.flags.includes('accident')) out.push({ key: 'accident', level: 'fair' });
  if (c.specs === 'US') out.push({ key: 'us', level: 'risky' });
  if (c.specs === 'IMPORT') out.push({ key: 'import', level: 'fair' });
  if (c.keys && /no keys/i.test(c.keys)) out.push({ key: 'noKeys', level: 'fair' });
  if (c.km === null) out.push({ key: 'kmUnknown', level: 'fair' });
  else if (c.km > 150_000) out.push({ key: 'km', level: 'fair' });
  if (c.conditions.some((x) => /provider'?s approval/i.test(x))) out.push({ key: 'approval', level: 'fair' });
  if (c.conditions.some((x) => /company recovery/i.test(x))) out.push({ key: 'recovery', level: 'fair' });
  if (isEarly(c)) out.push({ key: 'early', level: 'fair' });
  if (c.conf === 'low') out.push({ key: 'conf', level: 'fair' });
  return out;
}

/** What is in the car's favour, to balance the attention points. */
export type CheckKey = 'gcc' | 'report' | 'keys' | 'clean';
export function checks(c: Car): CheckKey[] {
  const out: CheckKey[] = [];
  if (c.specs === 'GCC') out.push('gcc');
  if (c.report) out.push('report');
  if (c.keys && Number(c.keys) > 0) out.push('keys');
  // Many lots list nothing even when damaged: "nothing reported" only counts with an inspection report.
  if (c.detailed && c.report && !c.flags.length && !c.notes.length && !c.defects.length) out.push('clean');
  return out;
}
