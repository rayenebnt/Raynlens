// The collected data: from the Raynlens server when it serves the page (it then adds a raynlens:api meta to it), else
// from the file the collector's `npm run snapshot` writes beside the prototype (public/data/lots.json). These types
// mirror collector/src/view.ts. The page reads them once, before the app starts; lib/live.ts then follows the changes.

export type City = 'dubai' | 'sharjah' | 'abudhabi' | 'alain' | 'ajman' | 'uaq' | 'rak' | 'fujairah';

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
export type NoValue = 'unknown_car' | 'not_comparable' | 'no_comparables' | 'too_far';
export type ValueNote = 'km_unknown' | 'imported' | 'condition' | 'wide_years' | 'far_years' | 'family' | 'few' | 'flood' | 'no_start';

export interface Comparable {
  source: 'cars24';
  id: string;
  /** As the site writes it, when it is another version of the lot's model ("S 560" for an S 500). */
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

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  count: number;
  conf: Confidence | null;
  none: NoValue | null;
  notes: ValueNote[];
  comps: Comparable[];
  /** With `too_far`: the year of the closest car of this model for sale. */
  nearest?: number;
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
  /** report: from the lot's inspection report. typical: no report, the middle of inspected cars of its class and age. */
  basis: 'report' | 'typical';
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
  id: number;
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
  deposit: { percent: number; min: number | null; max: number | null } | null;
  photos: number;
  /** Its main photo, in one of the sheets. */
  photo: PhotoSpot | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
  /** What the car needs repaired, priced: from its inspection report, else typical of inspected cars like it. */
  repairs: Repairs | null;
  /** From the server: closed once the lot has ended, its price then being its last bid. Absent from the file. */
  status?: 'open' | 'closed';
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
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
  repairPrices: RepairPrices;
  live?: LiveCursor;
}

let loaded: Snapshot | null = null;

/** The server the browser extension was built for (src/env.d.ts), or ''. */
export const EXTENSION_SERVER = typeof __RAYNLENS_SERVER__ === 'string' ? __RAYNLENS_SERVER__ : '';

/**
 * The Raynlens server's API: on the site, when the server serves the page (it says so in a meta); in the extension's
 * panel, when the extension was built for a server. Null for the page alone.
 */
export function apiBase(): string | null {
  const at = document.querySelector<HTMLMetaElement>('meta[name="raynlens:api"]')?.content;
  if (at) return new URL(at, document.baseURI).href;
  return EXTENSION_SERVER ? `${EXTENSION_SERVER}api/` : null;
}

async function read(url: string): Promise<Snapshot> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as Snapshot;
}

/** The lots from the server now, with the number of the last change they include. */
export const readLive = (api: string) => read(`${api}lots`);

/**
 * Fetches the data once. The app's modules read them when they load, so this runs first. From the server when there is
 * one; if it does not answer, from the file beside the page, which the server serves too.
 */
export async function loadSnapshot(): Promise<Snapshot> {
  const api = apiBase();
  if (api) {
    try {
      loaded = await readLive(api);
      return loaded;
    } catch (err) {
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
