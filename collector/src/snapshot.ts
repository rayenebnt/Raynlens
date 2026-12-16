// npm run snapshot: gives the prototype a picture of the collected data, as it stands now.
//
//   <prototype>/public/data/lots.json   the open lots, with their resale value and comparables
//   <prototype>/public/photos/          the main photo of each lot, 50 to a sheet (needs ImageMagick's `montage`)
//
//   npm run snapshot -- --no-photos     the data only, with the photos of the last run
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import { indexListings, resaleValue } from './compare.ts';
import type { ResaleValue } from './compare.ts';
import { config } from './config.ts';
import { getBytes } from './http.ts';
import { photoAt } from './normalize.ts';
import type { Fees, LotDetail } from './normalize.ts';
import { openStore } from './store.ts';
import type { LotRow } from './store.ts';

const { values: args } = parseArgs({ options: { 'no-photos': { type: 'boolean', default: false } } });

/** One photo per lot, at this size (the site keeps the photo's own shape inside it). */
const PHOTO_W = 320;
const PHOTO_H = 240;
const COLS = 5;
const PER_SHEET = 50;

export interface SnapshotLot {
  id: number;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: 'gcc' | 'imported' | null;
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
  /** Current bid, AED. */
  price: number | null;
  bids: number;
  step: number | null;
  /** UTC. */
  endsAt: string | null;
  yard: LotDetail['yard'];
  fees: Fees | null;
  vat: boolean | null;
  deposit: { percent: number; min: number | null; max: number | null } | null;
  /** Photos on the lot's page. */
  photos: number;
  /** Where its main photo is in the sheets. */
  photo: { sheet: number; cell: number } | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
}

export interface Snapshot {
  at: string;
  auction: { name: 'Emirates Auction'; open: number; withDetails: number };
  resale: { name: string; listed: number }[];
  sheets: { file: string; cols: number; rows: number; w: number; h: number }[];
  lots: SnapshotLot[];
}

const store = openStore(config.dbPath);
const rows = store.lots('open');
const listings = store.resaleListings();
const index = indexListings(listings);
const out = join(config.prototypeDir, 'public');
const at = new Date().toISOString();

function lotOf(l: LotRow): Omit<SnapshotLot, 'photo'> {
  const d = l.detail ? (JSON.parse(l.detail) as LotDetail) : null;
  const flags = JSON.parse(l.flags) as string[];
  const notes = d?.notes ?? [];
  const defects = d?.defects ?? [];
  return {
    id: l.id,
    title: l.title,
    make: l.make,
    model: l.model,
    year: l.year,
    km: l.odometer_km,
    specs: l.specs as SnapshotLot['specs'],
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
    features: d?.options ?? [],
    price: l.price,
    bids: l.bids,
    step: l.min_increment,
    endsAt: l.ends_at,
    yard: d?.yard ?? null,
    fees: d?.fees ?? null,
    vat: d?.vat ?? null,
    deposit: d && d.depositPercent !== null ? { percent: d.depositPercent, min: d.depositMin ?? null, max: d.depositMax ?? null } : null,
    photos: d?.photos.length ?? 0,
    url: l.url,
    report: d?.inspectionReport ?? null,
    detailsAt: l.detail_at,
    resale: resaleValue(
      { make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: l.specs as SnapshotLot['specs'], title: l.title, flags, notes, defects },
      index,
    ),
  };
}

/** Downloads the main photo of each lot (once: they are kept in data/photos) and lays them out in sheets. */
async function photoSheets(lots: LotRow[]): Promise<{ sheets: Snapshot['sheets']; cells: Map<number, { sheet: number; cell: number }> }> {
  const cache = join(dirname(config.dbPath), 'photos');
  mkdirSync(cache, { recursive: true });
  const files: (string | null)[] = [];
  let fetched = 0;
  for (const l of lots) {
    const file = join(cache, `${l.id}.jpg`);
    if (!existsSync(file) && l.image) {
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
    files.push(existsSync(file) ? file : null);
  }
  const dir = join(out, 'photos');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const run = promisify(execFile);
  const sheets: Snapshot['sheets'] = [];
  const cells = new Map<number, { sheet: number; cell: number }>();
  for (let s = 0; s * PER_SHEET < lots.length; s += 1) {
    const part = files.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    const rowsInSheet = Math.ceil(part.length / COLS);
    const name = `sheet-${String(s).padStart(2, '0')}.jpg`;
    // A lot without a photo keeps its cell, left empty.
    await run('montage', [
      ...part.map((f) => f ?? 'xc:#1b1f24'),
      '-tile', `${COLS}x${rowsInSheet}`,
      '-geometry', `${PHOTO_W}x${Math.round((PHOTO_W * 9) / 16)}+0+0`,
      '-background', '#1b1f24',
      '-strip', '-interlace', 'Plane', '-quality', '68',
      join(dir, name),
    ]);
    sheets.push({ file: `photos/${name}`, cols: COLS, rows: rowsInSheet, w: PHOTO_W, h: Math.round((PHOTO_W * 9) / 16) });
    part.forEach((f, i) => {
      const lot = lots[s * PER_SHEET + i];
      if (f && lot) cells.set(lot.id, { sheet: s, cell: i });
    });
  }
  console.log(`photos: ${fetched} downloaded, ${cells.size} of ${lots.length} lots with a photo, ${sheets.length} sheets`);
  return { sheets, cells };
}

const { sheets, cells } = args['no-photos']
  ? { sheets: [] as Snapshot['sheets'], cells: new Map<number, { sheet: number; cell: number }>() }
  : await photoSheets(rows);

const lots: SnapshotLot[] = rows.map((l) => ({ ...lotOf(l), photo: cells.get(l.id) ?? null }));
const snapshot: Snapshot = {
  at,
  auction: { name: 'Emirates Auction', open: rows.length, withDetails: rows.filter((r) => r.detail).length },
  resale: [{ name: 'Cars24', listed: listings.filter((l) => l.source === 'cars24').length }],
  sheets,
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
console.log(`written to ${join(out, 'data', 'lots.json')}${sheets.length ? ` and ${sheets.length} photo sheets` : ''}`);
if (!args['no-photos'] && readdirSync(join(out, 'photos')).length !== sheets.length) console.log('photos: some sheets are missing');
store.close();
