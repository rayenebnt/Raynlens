// npm run snapshot: gives the prototype a picture of the collected data, as it stands now.
//
//   <prototype>/public/data/lots.json   the cars of the open lots, with their resale value and comparables
//   <prototype>/public/photos/s<n>.jpg  the main photo of each of them, six to a sheet (sheets.ts)
//
//   npm run snapshot -- --no-photos     with the photos already downloaded only
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { indexListings } from './compare.ts';
import { config } from './config.ts';
import { getBytes } from './http.ts';
import { photoAt } from './normalize.ts';
import { SHEETS, writeSheets } from './sheets.ts';
import type { PhotoSpot } from './sheets.ts';
import { openStore } from './store.ts';
import type { LotRow } from './store.ts';
import { lotView, repairBookOf, repairPricesOf } from './view.ts';
import type { Snapshot, SnapshotLot } from './view.ts';

const { values: args } = parseArgs({ options: { 'no-photos': { type: 'boolean', default: false } } });

/** One photo per lot, asked at this size (the site keeps the photo's own shape inside it: 320 x 180). */
const PHOTO_W = 320;
const PHOTO_H = 240;

export type { Snapshot, SnapshotLot } from './view.ts';

const store = openStore(config.dbPath);
const open = store.lots('open');
const listings = store.valueListings();
const index = indexListings(listings);
const book = repairBookOf(store.reports(), store.reportedLots());
const viewed = open.flatMap((l) => {
  const v = lotView(l, index, book);
  return v ? [{ row: l, view: v }] : [];
});
const rows = viewed.map((x) => x.row);
const out = join(config.prototypeDir, 'public');
const at = new Date().toISOString();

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

const base = viewed.map((x) => x.view);
const spots = await photos(rows, new Set(base.filter((l) => l.resale.value !== null).map((l) => l.id)));

const lots: SnapshotLot[] = base.map((l) => ({ ...l, photo: spots.get(l.id) ?? null }));
const snapshot: Snapshot = {
  at,
  auction: { name: 'Emirates Auction', open: open.length, cars: rows.length, withDetails: rows.filter((r) => r.detail).length },
  resale: [{ name: 'Cars24', listed: index.listed }],
  photoSheets: SHEETS,
  lots,
  repairPrices: repairPricesOf(book),
};
mkdirSync(join(out, 'data'), { recursive: true });
writeFileSync(join(out, 'data', 'lots.json'), JSON.stringify(snapshot));

const valued = lots.filter((l) => l.resale.value !== null);
const why = (k: string) => lots.filter((l) => l.resale.none === k).length;
console.log(
  `snapshot: ${lots.length} lots · ${valued.length} with a resale value ` +
    `(${valued.filter((l) => l.resale.conf === 'high').length} high, ${valued.filter((l) => l.resale.conf === 'medium').length} medium, ` +
    `${valued.filter((l) => l.resale.conf === 'low').length} low) · no value: ${why('unknown_car')} car unknown, ` +
    `${why('not_comparable')} not comparable, ${why('too_far')} only cars more than four years apart, ${why('no_comparables')} nothing to compare with`,
);
const fromReport = lots.filter((l) => l.repairs?.basis === 'report');
console.log(
  `repairs: ${fromReport.length} lots from their inspection report, ${lots.filter((l) => l.repairs?.basis === 'typical').length} typical of ` +
    `${book.inspected} inspected cars, ${lots.filter((l) => !l.repairs).length} without`,
);
console.log(`${open.length - rows.length} other vehicles left out (motorbikes, buses, trucks, machines, boats)`);
console.log(`written to ${join(out, 'data', 'lots.json')} and ${join(out, 'photos')}`);
store.close();
