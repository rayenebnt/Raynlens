// A lot as the site and the extension read it: its facts, its terms and its resale value, from the store's row.
// `npm run snapshot` writes these for the prototype; the Raynlens server (../server) serves them live.
import { notComparable, resaleValue } from './compare.ts';
import type { ListingIndex, ResaleValue } from './compare.ts';
import { cityOf, isCar, specsOf } from './normalize.ts';
import type { City, Fees, LotDetail, Specs } from './normalize.ts';
import { PRICES, type RepairPrice } from './repair-prices.ts';
import { classOf, repairsOf, TYRE_LIFE_YEARS, typicalOf, typicalRepairs } from './repairs.ts';
import type { RepairOp, Repairs, TypicalRepairs } from './repairs.ts';
import type { Report } from './report.ts';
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
  /** What the car needs repaired and what it costs: from its inspection report, else typical of inspected cars like it. */
  repairs: Repairs | null;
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
  /** The repair prices the repairs come from, with their sources: the method page shows them. */
  repairPrices: RepairPrices;
  /** Served by the Raynlens server: the number of the last change these data include, to follow the next ones. */
  live?: { run: string; seq: number; since: string };
}

export const detailOf = (l: LotRow): LotDetail | null => (l.detail ? (JSON.parse(l.detail) as LotDetail) : null);

export interface RepairPrices {
  /** Tyres older than this, from their date of manufacture, are replaced. */
  tyreLifeYears: number;
  prices: Record<RepairOp, RepairPrice>;
  /** Inspected cars the typical repairs of lots without a report come from. */
  inspected: number;
}

/** The inspection reports, and what inspected cars need, for the lots without one. */
export interface RepairBook {
  reports: Map<number, Report>;
  typical: TypicalRepairs;
  inspected: number;
}

/**
 * The repair book from the reports read and the lots they belong to. The typical repairs come from the cars a resale value
 * applies to only: a wreck sold for parts says nothing of what a running car needs.
 */
export function repairBookOf(reports: Map<number, Report>, reported: LotRow[]): RepairBook {
  const samples = reported.flatMap((l) => {
    const report = reports.get(l.id);
    if (!report) return [];
    const d = detailOf(l);
    const car = { make: l.make, model: l.model, body: d?.bodyType ?? null };
    const r = repairsOf(report, car);
    const lot = { make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: null, title: l.title, flags: JSON.parse(l.flags) as string[], notes: d?.notes ?? [], defects: d?.defects ?? [], risks: r.risks };
    if (notComparable(lot) || !isCar({ body: car.body, title: l.title, make: l.make, model: l.model })) return [];
    const inspected = report.inspectedAt ? Number(report.inspectedAt.slice(0, 4)) : null;
    return [{ cls: classOf(car), age: l.year !== null && inspected !== null ? inspected - l.year : null, cost: r.cost }];
  });
  return { reports, typical: typicalRepairs(samples), inspected: samples.length };
}

export const repairPricesOf = (book: RepairBook): RepairPrices => ({ tyreLifeYears: TYRE_LIFE_YEARS, prices: PRICES, inspected: book.inspected });

const NO_BOOK: RepairBook = { reports: new Map(), typical: () => null, inspected: 0 };

/** The lot as the site reads it, without its photo; null when it is not a car (motorbikes, buses, trucks, machines, boats). */
export function lotView(l: LotRow, index: ListingIndex, book: RepairBook = NO_BOOK, now = new Date()): Omit<SnapshotLot, 'photo'> | null {
  const d = detailOf(l);
  if (!isCar({ body: d?.bodyType ?? null, title: l.title, make: l.make, model: l.model })) return null;
  const report = book.reports.get(l.id);
  const car = { make: l.make, model: l.model, body: d?.bodyType ?? null, year: l.year };
  // A lot whose page links no report, or one not read yet, gets the repairs of inspected cars like it.
  const repairs = report ? repairsOf(report, car) : typicalOf(book.typical, car, now.getUTCFullYear());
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
      {
        make: l.make,
        model: l.model,
        year: l.year,
        km: l.odometer_km,
        specs: specs === 'us' ? 'imported' : specs,
        title: l.title,
        flags,
        notes,
        defects,
        risks: repairs?.risks ?? [],
      },
      index,
    ),
    repairs,
  };
}
