// The collected data, as the collector's `npm run snapshot` writes them beside the prototype (public/data/lots.json).
// These types mirror collector/src/snapshot.ts. The page loads the file once, before the app starts.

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
export type NoValue = 'unknown_car' | 'not_comparable' | 'no_comparables';
export type ValueNote = 'km_unknown' | 'imported' | 'condition' | 'wide_years' | 'few';

export interface Comparable {
  source: 'cars24';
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
}

export interface Snapshot {
  at: string;
  auction: { name: 'Emirates Auction'; open: number; cars: number; withDetails: number };
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
}

let loaded: Snapshot | null = null;

/** Fetches the data once. The app's modules read them when they load, so this runs first. */
export async function loadSnapshot(): Promise<Snapshot> {
  const res = await fetch('./data/lots.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`data/lots.json: ${res.status}`);
  loaded = (await res.json()) as Snapshot;
  return loaded;
}

export function snapshot(): Snapshot {
  if (!loaded) throw new Error('The data are read before they are loaded.');
  return loaded;
}
