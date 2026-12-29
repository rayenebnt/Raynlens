// npm run snapshot: gives the prototype a picture of the collected data, as it stands now.
//
//   <prototype>/public/data/lots.json   the cars of the open lots of Emirates Auction, of the sales to come of Marhaba and Gulf
//                                       Cars Auction, of Al Wataneya's and of those of Al Qaryah, PLC Auction and Copart the
//                                       store holds, with their resale value and comparables
//   <prototype>/public/photos/s<n>-<hash>.jpg  the main photo of each of them, six to a sheet (sheets.ts)
//
//   npm run snapshot -- --no-photos     with the photos already downloaded only
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { indexListings, resaleSourcesOf } from './compare.ts';
import { config } from './config.ts';
import { keptAverages } from './gccdeals.ts';
import { getBytes } from './http.ts';
import { dubaiDay } from './marhaba.ts';
import { photoAt } from './normalize.ts';
import { aqPhotoName, awPhotoName, eaPhotos, fitJpeg, gcPhotoName, isComingSoon, mhPhotoName, SHEETS, writeSheets } from './sheets.ts';
import type { PhotoSpot } from './sheets.ts';
import { recentOf, withPast, withRecent } from './recent.ts';
import { openStore } from './store.ts';
import type { LotRow } from './store.ts';
import { lastFollowedSale, tapeOf } from './tape.ts';
import type { SaleTape } from './tape.ts';
import {
  aqSalesOf, aqShownLots, awShownLots, cpSalesOf, cpShownLots, detailOf, gcSalesOf, gcShownLots, hallOverAt, hallSalesOf, heard, lotView, mhShownLots, plSalesOf, plShownLots,
  repairBookOf, repairPricesOf, tenderSalesOf, withDamage,
} from './view.ts';
import type { Snapshot, SnapshotLot } from './view.ts';

const { values: args } = parseArgs({ options: { 'no-photos': { type: 'boolean', default: false } } });

/** One photo per lot, asked at this size (the site keeps the photo's own shape inside it: 320 x 180). */
const PHOTO_W = 320;
const PHOTO_H = 240;
/** Beside a photo's file, the mark that the auction's site no longer has it. */
const GONE = '.gone';

export type { Snapshot, SnapshotLot } from './view.ts';

const store = openStore(config.dbPath);
const now = Date.now();
const open = store.lots('open');
const listings = store.valueListings();
const index = indexListings(listings, keptAverages(store));
const book = withDamage(repairBookOf(store.reports(), store.reportedLots()), store, now);
const viewed = open.flatMap((l) => {
  const v = lotView(l, index, book);
  return v ? [{ row: l, view: v }] : [];
});
const rows = viewed.map((x) => x.row);

// Marhaba: the cars of its sales to come and under way, and for a while those whose sale is over (mhShownLots).
const mhSales = store.mhSales();
const mhViewed = mhShownLots(store, index, book, now);
// Al Wataneya: the cars on offer, and for a while those whose offers closed (awShownLots).
const awViewed = awShownLots(store, index, book, now);
// Al Qaryah: the cars the extension read, whose sale is known (aqShownLots).
const aqViewed = aqShownLots(store, index, book, now);
// Copart: the cars the extension read, whose sale is known (cpShownLots).
const cpViewed = cpShownLots(store, index, book, now);
// Gulf Cars Auction: the cars of its sales to come and under way, and for a while those whose sale is over (gcShownLots).
const gcViewed = gcShownLots(store, index, book, now);
// PLC Auction: the cars the extension read, whose end is known, and that no other house's lot is (plShownLots).
const plViewed = plShownLots(store, index, book, now, [...viewed, ...mhViewed, ...awViewed, ...aqViewed, ...cpViewed, ...gcViewed].map((x) => x.view));
// The last sale the collector followed live, for the site to play again when it cannot follow one (public/data/tape.json).
const followed = lastFollowedSale(store, now);
const taped = followed ? tapeOf(store, followed.day, followed.rows, (row, at) => lotView(row, index, book, at)) : null;

const out = join(config.prototypeDir, 'public');
const at = new Date().toISOString();
/** A lot's key: its house and its number (two houses can use the same number). */
const keyOf = (l: Pick<SnapshotLot, 'house' | 'id'>) => (l.house === 'ea' ? String(l.id) : `${l.house}-${l.id}`);

interface PhotoJob {
  key: string;
  /**
   * The photos the lot may show, best first: each one's file kept in data/photos, and where to download it from when it
   * is not kept yet. The next one stands in only for one the auction's site no longer has.
   */
  choices: { file: string; url: string }[];
  /** The other houses' photos come at any size: they are cut to the site's shape before they are kept. */
  fit: boolean;
  endsAt: string;
  valued: boolean;
}

/**
 * Downloads the main photo of each lot (once: they are kept in data/photos) and puts them in sheets beside the prototype.
 * The cars with a resale value come first, the ones the site shows most, then the others; each group by closing time,
 * so that a page loads few sheets.
 */
async function photos(jobs: PhotoJob[]): Promise<{ spots: Map<string, PhotoSpot>; soon: Set<string> }> {
  const cached: { id: string; file: string }[] = [];
  /** The Marhaba cars whose photo is still the red "Coming Soon" card: no photo of the car. */
  const soon = new Set<string>();
  let fetched = 0;
  /** The lots shown with a later choice of photo, the better one gone from the auction's site. */
  let standIns = 0;

  /**
   * The first of a lot's photos that is kept or downloaded. One the site answers it no longer has (404) is marked so, and
   * not asked again; the next one stands in for it. Any other failure, or with --no-photos one not downloaded yet: no
   * photo this time, rather than a lesser one.
   */
  async function photoOf(j: PhotoJob): Promise<string | null> {
    for (const [i, c] of j.choices.entries()) {
      if (existsSync(c.file)) {
        if (i > 0) standIns += 1;
        return c.file;
      }
      if (existsSync(c.file + GONE)) continue;
      if (args['no-photos']) return null;
      try {
        const { status, data } = await getBytes(c.url);
        if (status === 404) {
          writeFileSync(c.file + GONE, '');
          continue;
        }
        if (!data?.length) return null;
        writeFileSync(c.file, j.fit ? fitJpeg(data) : data);
        fetched += 1;
        if (fetched % 200 === 0) console.log(`photos: ${fetched} downloaded`);
        if (i > 0) standIns += 1;
        return c.file;
      } catch (err) {
        console.log(`photo of lot ${j.key}: ${(err as Error).message}`);
        return null;
      }
    }
    return null;
  }

  for (const j of jobs) {
    const file = await photoOf(j);
    if (!file) continue;
    if (j.key.startsWith('mh-') && isComingSoon(readFileSync(file))) soon.add(j.key);
    else cached.push({ id: j.key, file });
  }
  const order = new Map(jobs.map((j) => [j.key, j]));
  cached.sort((a, b) => {
    const x = order.get(a.id);
    const y = order.get(b.id);
    return Number(y?.valued) - Number(x?.valued) || (x?.endsAt ?? '').localeCompare(y?.endsAt ?? '') || a.id.localeCompare(b.id);
  });
  const dir = join(out, 'photos');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const spots = writeSheets(cached, dir);
  console.log(
    `photos: ${fetched} downloaded, ${spots.size} of ${jobs.length} cars with a photo, in ${Math.ceil(spots.size / 6)} sheets` +
      ` (${soon.size} Marhaba "Coming Soon" cards left out; ${standIns} lots with their list photo, their front view gone)`,
  );
  return { spots, soon };
}

// How cars identical to each lot sold lately: auctions that ended with a bid, resale listings that left their site.
const recentIndex = recentOf(store, new Date(now), listings);
// The server gives the cars that went through an auction when a page asks for them; a data file has them all.
const base: Omit<SnapshotLot, 'photo'>[] = [...viewed, ...mhViewed, ...awViewed, ...aqViewed, ...cpViewed, ...gcViewed, ...plViewed].map((x) =>
  withPast(withRecent(heard(x.view), recentIndex), recentIndex, 'row' in x ? x.row.image : null, new Date(now)),
);
const cache = join(dirname(config.dbPath), 'photos');
mkdirSync(cache, { recursive: true });
/** An Emirates Auction lot's photo: its first front view, never a photo of its VIN (eaPhotos). */
const eaJob = (row: LotRow, view: Omit<SnapshotLot, 'photo'>): PhotoJob[] => {
  const choices = eaPhotos(row.id, row.image, detailOf(row)?.photos ?? []).map((p) => ({
    file: join(cache, p.name),
    url: photoAt(p.url, PHOTO_W, PHOTO_H),
  }));
  return choices.length ? [{ key: keyOf(view), choices, fit: false, endsAt: view.endsAt ?? '', valued: view.resale.value !== null }] : [];
};
const jobs: PhotoJob[] = [
  ...viewed.flatMap(({ row, view }) => eaJob(row, view)),
  // The lots of the sale played again: closed, they are not among the lots above.
  ...(taped ? taped.rows.flatMap((row, i) => eaJob(row, taped.tape.lots[i]!)) : []),
  ...mhViewed.flatMap(({ car, view }) => {
    const url = car.photos[0];
    return url
      ? [{
          key: keyOf(view),
          choices: [{ file: join(cache, mhPhotoName(car.id, url)), url }],
          fit: true,
          endsAt: view.endsAt ?? '',
          valued: view.resale.value !== null,
        }]
      : [];
  }),
  ...awViewed.flatMap(({ car, view }) => {
    // The photo the lists show, else the first of its page.
    const urls = [...new Set([car.listed.photo, car.data?.photos[0]].filter((u): u is string => !!u))];
    return urls.length
      ? [{
          key: keyOf(view),
          choices: urls.map((url) => ({ file: join(cache, awPhotoName(car.listed.lot, url)), url })),
          fit: true,
          endsAt: view.endsAt ?? '',
          valued: view.resale.value !== null,
        }]
      : [];
  }),
  ...[
    ...aqViewed.map(({ car, view }) => ({ view, url: car.photo, name: aqPhotoName })),
    ...gcViewed.map(({ car, view }) => ({ view, url: car.photo, name: gcPhotoName })),
  ].flatMap(({ view, url, name }) =>
    url
      ? [{
          key: keyOf(view),
          choices: [{ file: join(cache, name(view.id, url)), url }],
          fit: true,
          endsAt: view.endsAt ?? '',
          valued: view.resale.value !== null,
        }]
      : [],
  ),
];
const { spots, soon } = await photos(jobs);

const lots: SnapshotLot[] = base.map((l) => {
  const k = keyOf(l);
  // The "Coming Soon" card is no photo of the car: it is not counted among the car's photos either.
  return { ...l, photos: soon.has(k) ? Math.max(0, l.photos - 1) : l.photos, photo: spots.get(k) ?? null };
});
const mhLots = lots.filter((l) => l.house === 'mh');
const awLots = lots.filter((l) => l.house === 'aw');
const aqLots = lots.filter((l) => l.house === 'aq');
const plLots = lots.filter((l) => l.house === 'pl');
const cpLots = lots.filter((l) => l.house === 'cp');
const gcLots = lots.filter((l) => l.house === 'gc');
const snapshot: Snapshot = {
  at,
  auction: { name: 'Emirates Auction', open: open.length, cars: rows.length, withDetails: rows.filter((r) => r.detail).length },
  marhaba: hallSalesOf(mhSales, mhLots, store.lastMhPullAt(), now),
  wataneya: tenderSalesOf(awLots, store.awOpenCount(at), store.lastAwPullAt(), now),
  alqaryah: aqSalesOf(aqLots, store.lastAqSeenAt(), now, store.aqDays(dubaiDay(new Date(now)))),
  plc: plSalesOf(plLots, store.lastPlSeenAt(), now),
  copart: cpSalesOf(cpLots, store.lastCpSeenAt(), now),
  gulf: gcSalesOf(store, gcLots, now),
  resale: resaleSourcesOf(index),
  photoSheets: SHEETS,
  lots,
  repairPrices: repairPricesOf(book),
  recentTotals: recentIndex.totals,
};
mkdirSync(join(out, 'data'), { recursive: true });
writeFileSync(join(out, 'data', 'lots.json'), JSON.stringify(snapshot));
// The sale played again: what its lots show while their bids move, the cars they are compared with included, without the
// other lists the car pages give (no car page opens for them).
const tapeFile = join(out, 'data', 'tape.json');
if (taped) {
  const tape: SaleTape = {
    ...taped.tape,
    lots: taped.tape.lots.map((l) => ({
      ...l,
      features: [],
      conditions: [],
      // The board shows each repair with its cost (prototype/src/screens/Run.tsx); the report's own words, and what it notes
      // without counting it, show on car pages only.
      repairs: l.repairs && { ...l.repairs, lines: l.repairs.lines.map((x) => ({ ...x, said: [] })), noted: [] },
      photo: spots.get(keyOf(l)) ?? null,
    })),
  };
  writeFileSync(tapeFile, JSON.stringify(tape));
  console.log(
    `tape: the Emirates Auction sale of ${tape.day}, ${tape.lots.length} cars, ${tape.events.length} changes from ${tape.from} to ${tape.to}` +
      ` · ${tape.lots.filter((l) => l.photo).length} with a photo`,
  );
} else {
  rmSync(tapeFile, { force: true });
  console.log('tape: no Emirates Auction sale followed live in the last days');
}

for (const [house, list] of [
  ['Emirates Auction', lots.filter((l) => l.house === 'ea')],
  ['Marhaba', mhLots],
  ['Al Wataneya', awLots],
  ['Al Qaryah', aqLots],
  ['PLC Auction', plLots],
  ['Copart', cpLots],
  ['Gulf Cars Auction', gcLots],
] as const) {
  const valued = list.filter((l) => l.resale.value !== null);
  const why = (k: string) => list.filter((l) => l.resale.none === k).length;
  console.log(
    `snapshot: ${house} ${list.length} lots · ${valued.length} with a resale value ` +
      `(${valued.filter((l) => l.resale.conf === 'high').length} high, ${valued.filter((l) => l.resale.conf === 'medium').length} medium, ` +
      `${valued.filter((l) => l.resale.conf === 'low').length} low, of which ${valued.filter((l) => l.resale.forecast).length} forecasts) · ` +
      `no value: ${why('unknown_car')} car unknown, ${why('not_comparable')} not comparable, ${why('odd_km')} hardly driven, ${why('not_enough')} no car of the model close enough for sale`,
  );
}
const { totals } = recentIndex;
console.log(
  `recent sales: ${totals.results} cars whose auction was followed to its end, ${totals.departures} resale listings gone ` +
    `(${totals.reserved} reserved before, ${totals.sold} marked sold) · ${lots.filter((l) => l.past).length} lots with cars like them seen at auction, ` +
    `${lots.filter((l) => l.recent?.departuresAll).length} with resale departures`,
);
const fromReport = lots.filter((l) => l.repairs?.basis === 'report');
console.log(
  `repairs: ${fromReport.length} lots from their inspection report, ${lots.filter((l) => l.repairs?.basis === 'typical').length} typical of ` +
    `${book.inspected} inspected cars, ${lots.filter((l) => l.repairs?.basis === 'damage').length} from declared damage, ${lots.filter((l) => !l.repairs).length} without`,
);
const mhOver = mhLots.filter((l) => l.sale && hallOverAt(l.sale) <= now).length;
console.log(
  `${open.length - rows.length} other vehicles left out (motorbikes, buses, trucks, machines, boats); ` +
    `Marhaba: ${mhLots.length - mhOver} to come or selling, ${mhOver} after their sale; ` +
    `Al Wataneya: ${awLots.filter((l) => l.status !== 'closed').length} on offer, ${awLots.filter((l) => l.status === 'closed').length} closed`,
);
console.log(`written to ${join(out, 'data', 'lots.json')} and ${join(out, 'photos')}`);
store.close();
