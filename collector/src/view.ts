// A lot as the site and the extension read it: its facts, its terms and its resale value, from the store's row.
// `npm run snapshot` writes these for the prototype; the Raynlens server (../server) serves them live.
import { resaleValue } from './compare.ts';
import type { ResaleValue } from './compare.ts';
import type { ResaleListing } from './cars24.ts';
import { cityOf, isCar, specsOf } from './normalize.ts';
import type { City, Fees, LotDetail, Specs } from './normalize.ts';
import type { PhotoSheets, PhotoSpot } from './sheets.ts';
import type { LotRow } from './store.ts';

export interface SnapshotLot {
  id: number;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: Specs;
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
  /** The sale's conditions: "Conditional on provider's approval", "To be Sold As Is Where Is"… */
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
  /** Photos on the lot's page. */
  photos: number;
  /** Its main photo: in one of the sheets of the snapshot, or alone (a "sheet" of one photo) on the server. */
  photo: PhotoSpot | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
  /** Closed: the lot has ended and its price is its last bid. Absent from the snapshot, whose lots are all open. */
  status?: 'open' | 'closed';
}

export interface Snapshot {
  at: string;
  /** Open vehicle lots, cars among them (the others are motorbikes, buses, trucks, machines and boats). */
  auction: { name: 'Emirates Auction'; open: number; cars: number; withDetails: number };
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
  /** Served by the Raynlens server: the number of the last change these data include, to follow the next ones. */
  live?: { run: string; seq: number; since: string };
}

export const detailOf = (l: LotRow): LotDetail | null => (l.detail ? (JSON.parse(l.detail) as LotDetail) : null);

/** The lot as the site reads it, without its photo; null when it is not a car (motorbikes, buses, trucks, machines, boats). */
export function lotView(l: LotRow, index: Map<string, ResaleListing[]>): Omit<SnapshotLot, 'photo'> | null {
  const d = detailOf(l);
  if (!isCar({ body: d?.bodyType ?? null, title: l.title, make: l.make, model: l.model })) return null;
  const flags = JSON.parse(l.flags) as string[];
  const notes = d?.notes ?? [];
  const defects = d?.defects ?? [];
  const features = d?.options ?? [];
  const specs = specsOf(l.specs, notes, features);
  const yard = d?.yard?.name ?? null;
  return {
    id: l.id,
    title: l.title,
    make: l.make,
    model: l.model,
    year: l.year,
    km: l.odometer_km,
    specs,
    flags,
    body: d?.bodyType ?? null,
    fuel: d?.fuel ?? null,
    gearbox: d?.transmission ?? null,
    color: d?.exteriorColor ?? null,
    keys: d?.keys ?? null,
    doors: d?.doors ?? null,
    seats: d?.seats ?? null,
    origin: d?.origin ?? null,
    notes,
    defects,
    features,
    conditions: d?.conditions ?? [],
    price: l.price,
    bids: l.bids,
    step: l.min_increment,
    endsAt: l.ends_at,
    yard,
    city: cityOf(yard),
    fees: d?.fees ?? null,
    vat: d?.vat ?? null,
    deposit: d && d.depositPercent !== null ? { percent: d.depositPercent, min: d.depositMin ?? null, max: d.depositMax ?? null } : null,
    photos: d?.photos.length ?? 0,
    url: l.url,
    report: d?.inspectionReport ?? null,
    detailsAt: l.detail_at,
    resale: resaleValue(
      { make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: specs === 'us' ? 'imported' : specs, title: l.title, flags, notes, defects },
      index,
    ),
  };
}
