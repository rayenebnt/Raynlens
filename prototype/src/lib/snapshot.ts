// The collected data: from the Raynlens server when it serves the page (it then adds a raynlens:api meta to it), else
// from the file the collector's `npm run snapshot` writes beside the prototype (public/data/lots.json). These types
// mirror collector/src/view.ts. The page reads them once, before the app starts; lib/live.ts then follows the changes.

export type City = 'dubai' | 'sharjah' | 'abudhabi' | 'alain' | 'ajman' | 'uaq' | 'rak' | 'fujairah';

/**
 * The auction houses: Emirates Auction (online, each lot closing at its own time), Marhaba (live sales, in the hall and
 * online), Al Wataneya (sealed offers, closing together on a day).
 */
export type House = 'ea' | 'mh' | 'aw';

/** A live sale, in the hall and online at the same time: its cars come up one after another, in their run order. */
export interface HallSale {
  id: number;
  /** UTC: when the sale starts. */
  at: string;
  endsAt: string | null;
  /** "Sharjah Al Sajaa Branch", when the sale page says. */
  branch: string | null;
  /** The car's place in the run order: from the sale page (its first twelve cars), else from the sale's run list. */
  run: number | null;
  /** Cars in the sale. */
  cars: number | null;
  /** AED: the starting price the house sets, and the highest bid placed online before the sale; null when none. */
  start: number | null;
  prebid: number | null;
  /** The earlier sales the car was in and came back from, not sold, the earliest first: when each began, and its starting price. */
  passes?: { at: string; start: number | null }[];
  /**
   * UTC: when the car left Marhaba's site or its lists, for a car whose sale is over: sold or withdrawn, Marhaba does not
   * say. Absent while its sale is to come or under way, and when it is still listed.
   */
  left?: string;
}

/**
 * An Al Wataneya sale. Most take sealed offers ("silent auctions"): each buyer's offer stays hidden until the close, and
 * can be raised, never lowered; the vehicle goes to the highest offer once Al Wataneya approves it (in 4 to 21 working
 * days), and the results go to the bidders only. Others are online auctions with visible bids.
 */
export interface Tender {
  sealed: boolean;
  /** UTC: when offers opened, or open. */
  opens: string | null;
  /** Offers are not open yet. */
  upcoming: boolean;
  /** AED: the lowest offer the sale accepts, when it sets one. */
  min: number | null;
  /** A government vehicle. */
  government: boolean;
  /** UTC: when the vehicle left Al Wataneya's lists after its close. Absent while it is listed. */
  left?: string;
}

/** Al Wataneya's sales: its vehicles on offer, and when their offers close. */
export interface TenderSales {
  name: string;
  /** When Al Wataneya was last read. */
  at: string | null;
  /** Vehicles on offer, of every kind (cars, motorbikes, buses, trucks). */
  open: number;
  /** The cars on offer the site shows. */
  cars: number;
  /** The closing times to come, with the cars shown closing then. */
  closes: { at: string; cars: number }[];
}

/** Marhaba's sales to come and under way. `cars`: in the sale, as its page says; `shown`: those Raynlens shows. */
export interface HallSales {
  name: string;
  /** When Marhaba was last read. */
  at: string | null;
  /** Its cars on the site whose sale is not over. */
  cars: number;
  sales: { id: number; at: string; endsAt: string | null; branch: string | null; cars: number | null; shown: number }[];
}

export interface FeeTier {
  /** Sale prices from min to max (AED, both included); max null means "and above". */
  min: number;
  max: number | null;
  fee: number | null;
  percent: number | null;
}

export interface Fees {
  /** Administrative fee by sale price, before VAT. */
  admin: FeeTier[];
  loading: number | null;
  possession: number | null;
  latePerDay: number | null;
}

export type Confidence = 'high' | 'medium' | 'low';
/**
 * A value compares a car with identical cars for sale only: the same make and model, built at most a year apart
 * (IDENTICAL_YEARS), in the same band of 50,000 km (KM_BAND). no_km: the auction gives no mileage to trust, so no band;
 * not_enough: fewer than two identical cars for sale (`count` and `comps` hold the one there is). no_price: the site's own
 * reason, for a car of a live sale with no price yet (no starting price, no bid); sealed: a car sold by sealed offers, which
 * has no price to judge (Al Wataneya): its value gives the highest offer to make.
 */
export type NoValue = 'unknown_car' | 'not_comparable' | 'no_km' | 'not_enough' | 'no_price' | 'sealed';
export type ValueNote = 'imported' | 'condition' | 'few' | 'flood' | 'no_start';

export const KM_BAND = 50_000;
export const IDENTICAL_YEARS = 1;
/** The cars identical to one built in `year` with `km` on the clock: their years and their band of mileage. */
export function identicalTo(year: number, km: number) {
  const k1 = Math.floor(km / KM_BAND) * KM_BAND;
  return { y1: year - IDENTICAL_YEARS, y2: year + IDENTICAL_YEARS, k1, k2: k1 + KM_BAND };
}

/** The used-car sites whose asking prices the values compare with. */
export type ResaleSource = 'cars24' | 'carswitch';
export const RESALE_NAMES: Record<ResaleSource, string> = { cars24: 'Cars24', carswitch: 'CarSwitch' };

export interface Comparable {
  source: ResaleSource;
  id: string;
  year: number;
  km: number;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year and mileage. */
  adjusted: number;
  url: string;
  /** No longer on the site: sold, or taken down; `sold` when the site marked it sold (CarSwitch). */
  gone?: true;
  sold?: true;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gives it. */
  model?: string;
}

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  count: number;
  conf: Confidence | null;
  none: NoValue | null;
  notes: ValueNote[];
  comps: Comparable[];
}

/**
 * An Emirates Auction lot like the car, followed to its end by the collector (collector/src/recent.ts): its last bid when
 * it closed. Not a confirmed sale price: the sale stays subject to the seller's approval.
 */
export interface AuctionResult {
  id: number;
  year: number;
  km: number | null;
  specs: 'gcc' | 'us' | 'imported' | null;
  accident?: true;
  /** AED. */
  price: number;
  bids: number;
  /** UTC: when it closed. */
  at: string;
  /** The same car under another name (an X-Trail beside a Rogue): the name the lot had. */
  model?: string;
}

/** A resale listing like the car that left the site: sold, or taken down; most likely sold when a buyer had reserved it. */
export interface Departure {
  source: ResaleSource;
  id: string;
  year: number;
  km: number | null;
  variant: string | null;
  /** AED: its last asking price. */
  price: number;
  reserved?: true;
  /** The site marked it sold (CarSwitch). */
  sold?: true;
  /** UTC: the last time it was on the site, and when it was found gone. */
  seen: string;
  gone: string;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gave it. */
  model?: string;
}

/** How cars like a lot sold lately: the closest of each kind (four at most), how many in all, the range of the results. */
export interface RecentSales {
  results: AuctionResult[];
  resultsAll: number;
  low: number | null;
  high: number | null;
  departures: Departure[];
  departuresAll: number;
  reservedAll: number;
  soldAll?: number;
}

export type CarClass = 'A' | 'B' | 'C' | 'D';
export type RepairOp =
  | 'tyre'
  | 'rim'
  | 'faded_paint'
  | 'panel_paint'
  | 'bumper'
  | 'bumper_new'
  | 'bumper_refit'
  | 'windshield'
  | 'windshield_chip'
  | 'headlight'
  | 'headlight_restore'
  | 'taillight'
  | 'warning'
  | 'engine'
  | 'ignition'
  | 'oil_leak'
  | 'alternator'
  | 'electrical'
  | 'engine_mount'
  | 'head_gasket'
  | 'cooling'
  | 'gearbox'
  | 'gearbox_service'
  | 'gearbox_leak'
  | 'ac'
  | 'ac_recharge'
  | 'shocks'
  | 'arm_bushes'
  | 'ball_joint'
  | 'link_rods'
  | 'tie_rod_ends'
  | 'rack_boots'
  | 'cv_boot'
  | 'steering_rack'
  | 'brake_fluid'
  | 'brakes'
  | 'caliper'
  | 'battery'
  | 'exhaust'
  | 'seat'
  | 'headliner'
  | 'window'
  | 'fuel_tank'
  | 'diagnosis';
export type RepairRisk = 'flood' | 'no_start' | 'no_engine';

/** One repair: from a remark of the inspection report, priced for the car's class (collector/src/repairs.ts). */
export interface RepairLine {
  op: RepairOp;
  /** fix: counted at the middle of its range. check: not checked or cause unknown, only in the high end. */
  kind: 'fix' | 'check';
  /** Units: tyres, pairs, panels; a range when the report does not say how many. */
  qty: [number, number];
  /** AED, this car, all units. */
  low: number;
  high: number;
  /** What is counted in the costs. */
  cost: number;
  /** The report's items it comes from; empty for the diagnosis. */
  said: Said[];
}

/** An item of the inspection report and the inspector's words, in English as written. */
export interface Said {
  code: string;
  item: string;
  words: string;
}

export interface NotedLine extends Said {
  /** wear: normal for a used car. past: an old repair. Neither is counted. */
  why: 'wear' | 'past';
}

export interface Repairs {
  /**
   * report: from the lot's inspection report. typical: no report, the middle of inspected cars of its class and age.
   * damage: from the damage the auction house declares (Marhaba).
   */
  basis: 'report' | 'typical' | 'damage';
  class: CarClass;
  inspectedAt: string | null;
  cost: number;
  low: number;
  high: number;
  lines: RepairLine[];
  noted: NotedLine[];
  risks: RepairRisk[];
  /** With basis typical: the inspected cars the figures come from. */
  of?: number;
}

export interface PriceSource {
  title: string;
  url: string;
  date: string;
  quote: string;
}

export interface RepairPrice {
  unit: 'tyre' | 'rim' | 'pair' | 'unit' | 'panel' | 'job' | 'seat' | 'side' | 'door';
  A: [number, number];
  B: [number, number];
  C: [number, number];
  D: [number, number];
  /** The price of the worst case of a check, when it is not the high end of the range (another gearbox). */
  worst?: { A: number; B: number; C: number; D: number };
  sources: PriceSource[];
}

/** The price table the repairs come from, with its sources: the method page shows it. */
export interface RepairPrices {
  tyreLifeYears: number;
  prices: Record<RepairOp, RepairPrice>;
  inspected: number;
}

/** Where a lot's photo is: its sheet, a JPEG of several photos side by side, and the photo's top left corner in it (pixels). */
export interface PhotoSpot {
  sheet: string;
  x: number;
  y: number;
}

/** The sheets' size, and the size of each photo in them (pixels). */
export interface PhotoSheets {
  width: number;
  height: number;
  photoWidth: number;
  photoHeight: number;
}

export interface SnapshotLot {
  /** The lot's number at its house: two houses can use the same number. */
  id: number;
  /** Absent from files written before Marhaba: Emirates Auction. */
  house?: House;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: 'gcc' | 'us' | 'imported' | null;
  flags: string[];
  body: string | null;
  fuel: string | null;
  gearbox: string | null;
  color: string | null;
  keys: string | null;
  doors: string | null;
  seats: string | null;
  origin: string | null;
  notes: string[];
  defects: string[];
  features: string[];
  conditions: string[];
  /** Current bid, AED. */
  price: number | null;
  bids: number;
  step: number | null;
  /** UTC. */
  endsAt: string | null;
  yard: string | null;
  city: City | null;
  fees: Fees | null;
  vat: boolean | null;
  /**
   * The deposit to bid: this share of the highest bid you want to place, within these bounds; or, with `tiers`, the
   * deposit of the first tier the bid fits in (`upTo` null: any bid).
   */
  deposit: { percent: number; min: number | null; max: number | null; tiers?: DepositTier[] } | null;
  photos: number;
  /** Its main photo, in one of the sheets. */
  photo: PhotoSpot | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
  /** What the car needs repaired, priced: from its inspection report, else typical of inspected cars like it. */
  repairs: Repairs | null;
  /**
   * From the server: closed once the lot has ended, its price then being its last bid; for a Marhaba car, once its sale
   * is over, its result not known. Absent from the file.
   */
  status?: 'open' | 'closed';
  /** Marhaba: the live sale the car goes to. Its `endsAt` is the sale's start. */
  sale?: HallSale;
  /** Marhaba: the damage and the state the house declares, as written ("Front End", "RUN & DRIVE"). */
  declared?: { damage: string[]; state: string[] };
  /** Al Wataneya: its sale. Its `endsAt` is when offers close; a sealed one has no price: the offers are hidden. */
  tender?: Tender;
  /** How cars like it sold lately; absent when none did, or when it is no running car. */
  recent?: RecentSales;
}

/** A deposit by the highest bid it allows: Al Wataneya's 5,000 AED to bid up to 100,000, and so on. */
export interface DepositTier {
  upTo: number | null;
  deposit: number;
}

/** From the server: the number of the last change the lots include, to follow the next ones (lib/live.ts). */
export interface LiveCursor {
  run: string;
  seq: number;
  since: string;
}

export interface Snapshot {
  at: string;
  auction: { name: 'Emirates Auction'; open: number; cars: number; withDetails: number };
  /** Marhaba Auctions, when it was read. */
  marhaba?: HallSales;
  /** Al Wataneya Auctions, when it was read. */
  wataneya?: TenderSales;
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
  repairPrices: RepairPrices;
  /** The recent sales the lots are compared with, in all: auction results, and listings gone (some reserved before). */
  recentTotals?: { results: number; departures: number; reserved: number; sold?: number };
  live?: LiveCursor;
}

let loaded: Snapshot | null = null;

/** The server the browser extension was built for (src/env.d.ts), or ''. */
export const EXTENSION_SERVER = typeof __RAYNLENS_SERVER__ === 'string' ? __RAYNLENS_SERVER__ : '';
/** That server's access code, which the extension sends (src/env.d.ts), or ''. */
export const EXTENSION_KEY = EXTENSION_SERVER && typeof __RAYNLENS_KEY__ === 'string' ? __RAYNLENS_KEY__ : '';
/** The headers that carry the extension's access code; the site's goes in its cookie. */
export const keyHeaders = (): Record<string, string> => (EXTENSION_KEY ? { 'X-Raynlens-Key': EXTENSION_KEY } : {});
/** The extension's access code in an address (its live channel, which cannot send headers): '&key=…', or ''. */
export const keyParam = () => (EXTENSION_KEY ? `&key=${encodeURIComponent(EXTENSION_KEY)}` : '');

/** The server asks for the access code (it answered 401): the site shows where to type it in (main.tsx). */
export class NeedKey extends Error {}

/**
 * The Raynlens server's API: on the site, when the server serves the page (it says so in a meta); in the extension's
 * panel, when the extension was built for a server. Null for the page alone.
 */
export function apiBase(): string | null {
  const at = document.querySelector<HTMLMetaElement>('meta[name="raynlens:api"]')?.content;
  if (at) return new URL(at, document.baseURI).href;
  return EXTENSION_SERVER ? `${EXTENSION_SERVER}api/` : null;
}

async function read(url: string, headers: Record<string, string> = {}): Promise<Snapshot> {
  const res = await fetch(url, { cache: 'no-cache', headers });
  if (res.status === 401) throw new NeedKey(`${url}: the access code is missing or wrong`);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as Snapshot;
}

/** The lots from the server now, with the number of the last change they include. */
export const readLive = (api: string) => read(`${api}lots`, keyHeaders());

/**
 * Fetches the data once. The app's modules read them when they load, so this runs first. From the server when there is
 * one; if it does not answer, from the file beside the page, which the server serves too. When the server asks for its
 * access code, the site says so (NeedKey); the extension's panel reads the data it carries.
 */
export async function loadSnapshot(): Promise<Snapshot> {
  const api = apiBase();
  if (api) {
    try {
      loaded = await readLive(api);
      return loaded;
    } catch (err) {
      if (err instanceof NeedKey && !EXTENSION_SERVER) throw err;
      console.warn('Raynlens: the server did not give the lots, the page reads its own file.', err);
    }
  }
  loaded = await read('./data/lots.json');
  return loaded;
}

export function snapshot(): Snapshot {
  if (!loaded) throw new Error('The data are read before they are loaded.');
  return loaded;
}
