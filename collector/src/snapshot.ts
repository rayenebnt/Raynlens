// npm run snapshot: gives the prototype a picture of the collected data, as it stands now.
//
//   <prototype>/public/data/lots.json   the cars of the open lots, with their resale value and comparables
//   <prototype>/public/photos/s<n>.jpg  the main photo of each of them, six to a sheet (sheets.ts)
//
//   npm run snapshot -- --no-photos     with the photos already downloaded only
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { indexListings, resaleValue } from './compare.ts';
import type { ResaleValue } from './compare.ts';
import { config } from './config.ts';
import { getBytes } from './http.ts';
import { cityOf, isCar, photoAt, specsOf } from './normalize.ts';
import type { City, Fees, LotDetail, Specs } from './normalize.ts';
import { SHEETS, writeSheets } from './sheets.ts';
import type { PhotoSheets, PhotoSpot } from './sheets.ts';
import { openStore } from './store.ts';
import type { LotRow } from './store.ts';

const { values: args } = parseArgs({ options: { 'no-photos': { type: 'boolean', default: false } } });

/** One photo per lot, asked at this size (the site keeps the photo's own shape inside it: 320 x 180). */
const PHOTO_W = 320;
const PHOTO_H = 240;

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
  /** Its main photo, in one of the sheets. */
  photo: PhotoSpot | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
}

export interface Snapshot {
  at: string;
  /** Open vehicle lots, cars among them (the others are motorbikes, buses, trucks, machines and boats). */
  auction: { name: 'Emirates Auction'; open: number; cars: number; withDetails: number };
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
}

const store = openStore(config.dbPath);
const open = store.lots('open');
const bodyOf = (l: LotRow) => (l.detail ? (JSON.parse(l.detail) as LotDetail).bodyType : null);
const rows = open.filter((l) => isCar({ body: bodyOf(l), title: l.title, make: l.make, model: l.model }));
const listings = store.resaleListings();
const index = indexListings(listings);
const out = join(config.prototypeDir, 'public');
const at = new Date().toISOString();

function lotOf(l: LotRow): Omit<SnapshotLot, 'photo'> {
  const d = l.detail ? (JSON.parse(l.detail) as LotDetail) : null;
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

/**
 * Downloads the main photo of each lot (once: they are kept in data/photos) and puts them in sheets beside the prototype.
 * The cars with a resale value come first, the ones the site shows most, then the others; each group by closing time,
 * so that a page loads few sheets.
 */
async function photos(lots: LotRow[], valued: Set<number>): Promise<Map<number, PhotoSpot>> {
  const cache = join(dirname(config.dbPath), 'photos');
  mkdirSync(cache, { recursive: true });
  const cached: { id: number; file: string }[] = [];
  let fetched = 0;
  for (const l of lots) {
    const file = join(cache, `${l.id}.jpg`);
    if (!args['no-photos'] && !existsSync(file) && l.image) {
      try {
        const { data } = await getBytes(photoAt(l.image, PHOTO_W, PHOTO_H));
        if (data?.length) {
          writeFileSync(file, data);
          fetched += 1;
          if (fetched % 200 === 0) console.log(`photos: ${fetched} downloaded`);
        }
      } catch (err) {
        console.log(`photo of lot ${l.id}: ${(err as Error).message}`);
      }
    }
    if (existsSync(file)) cached.push({ id: l.id, file });
  }
  const ends = new Map(lots.map((l) => [l.id, l.ends_at ?? '']));
  cached.sort((a, b) => Number(valued.has(b.id)) - Number(valued.has(a.id)) || (ends.get(a.id) ?? '').localeCompare(ends.get(b.id) ?? '') || a.id - b.id);
  const dir = join(out, 'photos');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const spots = writeSheets(cached, dir);
  console.log(`photos: ${fetched} downloaded, ${spots.size} of ${lots.length} cars with a photo, in ${Math.ceil(spots.size / 6)} sheets`);
  return spots;
}

const base = rows.map(lotOf);
const spots = await photos(rows, new Set(base.filter((l) => l.resale.value !== null).map((l) => l.id)));

const lots: SnapshotLot[] = base.map((l) => ({ ...l, photo: spots.get(l.id) ?? null }));
const snapshot: Snapshot = {
  at,
  auction: { name: 'Emirates Auction', open: open.length, cars: rows.length, withDetails: rows.filter((r) => r.detail).length },
  resale: [{ name: 'Cars24', listed: listings.filter((l) => l.source === 'cars24').length }],
  photoSheets: SHEETS,
  lots,
};
mkdirSync(join(out, 'data'), { recursive: true });
writeFileSync(join(out, 'data', 'lots.json'), JSON.stringify(snapshot));

const valued = lots.filter((l) => l.resale.value !== null);
const why = (k: string) => lots.filter((l) => l.resale.none === k).length;
console.log(
  `snapshot: ${lots.length} lots · ${valued.length} with a resale value ` +
    `(${valued.filter((l) => l.resale.conf === 'high').length} high, ${valued.filter((l) => l.resale.conf === 'medium').length} medium, ` +
    `${valued.filter((l) => l.resale.conf === 'low').length} low) · no value: ${why('unknown_car')} car unknown, ` +
    `${why('not_comparable')} not comparable, ${why('no_comparables')} nothing to compare with`,
);
console.log(`${open.length - rows.length} other vehicles left out (motorbikes, buses, trucks, machines, boats)`);
console.log(`written to ${join(out, 'data', 'lots.json')} and ${join(out, 'photos')}`);
store.close();
