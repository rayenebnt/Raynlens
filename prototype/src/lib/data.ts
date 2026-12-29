// The cars of the sale, from the collected data (lib/snapshot.ts): the open lots of Emirates Auction, the cars of
// the live sales of Marhaba, Al Qaryah, Copart and Gulf Cars Auction, to come, under way, and up to 30 days after, and those of
// Al Wataneya and PLC Auction, with their resale value from the listings of the resale sites. From the file beside the page, prices, bids and end times are those
// of the moment the data were collected. From the Raynlens server, lib/live.ts keeps them current: it changes the lists
// below in place, then the page draws them again (useData).

import { snapshot, type PhotoSpot, type Pub, type Snapshot, type SnapshotLot, type Teaser } from './snapshot';
import { carAt, carFrom, carOf, compareText, isListed, isValued, keyOf, photoOf, sampleOf, withPub, type Band, type Car, type Photo, type SpecGroup, type Specs, type Valued } from './car';
import { detailsChanged } from './details';
import { unpack, type LightSnapshot, type PackedLots } from './light';
import { openLots } from './account';

export type { AuctionResult, City, Departure, NoValue, RecentSales, RepairOp, RepairPrices, ValueNote } from './snapshot';
export * from './car';

const SNAP = snapshot();

/** When the data were collected. From the server: when it last read the sale (its bids come in between). */
export let DATA_AT = Date.parse(SNAP.at);
const sourcesOf = (s: Omit<Snapshot, 'lots' | 'repairPrices'>) => ({ auction: s.auction, marhaba: s.marhaba ?? null, wataneya: s.wataneya ?? null, alqaryah: s.alqaryah ?? null, plc: s.plc ?? null, copart: s.copart ?? null, gulf: s.gulf ?? null, resale: s.resale });
export let SOURCES = sourcesOf(SNAP);
/** The recent sales the cars are compared with, in all (the method page); null in files written before them. */
export let RECENT_TOTALS = SNAP.recentTotals ?? null;
/**
 * From the server, to a viewer without a paid plan: the totals of the site's counters, which their lots, without figures,
 * cannot add up (lib/lot.ts). Null otherwise.
 */
export let TEASER: Teaser | null = SNAP.teaser ?? null;
/** The car whose analysis everyone can open, as an example: the server's, or one of the data (lib/car.ts sampleOf). */
export let SAMPLE_LOT = '';
/** The year the data were first read, to tell a car's age. */
export const DATA_YEAR = new Date(DATA_AT).getUTCFullYear();
/** The collector has recorded the closing prices since this day: the likely price will come from them. */
export const RECORDING_SINCE = Date.parse('2026-12-16T00:00:00+04:00');

/** The cars of the sale, the soonest to close first: open, or over for less than two days before the data (car.ts isListed). */
export const CARS: Car[] = [];
/**
 * Every car of the data: the sale's, and those of a live sale kept after it, up to 30 days, until they come back in a sale
 * or leave the house's lists. The watchlist follows them.
 */
export const ALL_CARS: Car[] = [];
/** Every car of the visit by lot: those that left the sale since the page opened stay, so their pages still read. */
export const CAR_BY_ID = new Map<string, Car>();
/**
 * A car of the data: the site has its page, and it can be followed, compared, noted as won. In the extension, a car of Al
 * Qaryah may be known by its estimate alone (extension/aq.ts): a list gives no date, and the server keeps the cars only
 * when it knows their sale.
 */
export const onSite = (c: Pick<Car, 'id'>): boolean => CAR_BY_ID.has(c.id);
export const VALUED: Valued[] = [];
/** The lots that left the data during the visit (withdrawn, closed two days ago, or a month after a live sale). */
export const GONE = new Set<string>();
export const YEARS: number[] = [];

// The cars as the changes leave them, until the next drawing of the page puts them in the lists above.
const next = new Map<string, Car>();
let sheets = SNAP.photoSheets;
const redraws: (() => void)[] = [];

/** Runs after each change of the lists (lib/sales.ts groups the cars by day again). */
export function afterChange(fn: () => void): void {
  redraws.push(fn);
}

/** Puts the changed cars in the lists the page reads. */
export function publish(): void {
  const cars = [...next.values()].sort((a, b) => a.endsAt - b.endsAt || compareText(a.id, b.id));
  CARS.length = 0;
  ALL_CARS.length = 0;
  VALUED.length = 0;
  for (const c of cars) {
    ALL_CARS.push(c);
    CAR_BY_ID.set(c.id, c);
    GONE.delete(c.id);
    if (!isListed(c, DATA_AT)) continue;
    CARS.push(c);
    if (isValued(c)) VALUED.push(c);
  }
  for (const id of CAR_BY_ID.keys()) if (!next.has(id)) GONE.add(id);
  YEARS.splice(0, YEARS.length, ...[...new Set(CARS.flatMap((c) => (c.year === null ? [] : [c.year])))].sort((a, b) => a - b));
  for (const fn of redraws) fn();
}

/** The photo of a car the data do not have: one on a block of a hall (lib/hall-now.ts). */
export const photoAt = (spot: PhotoSpot | undefined): Photo | null => (spot ? photoOf(spot, sheets) : null);

/** Lots as cars: whole ones with their details, light ones without (lib/details.ts asks for them). */
const carsOf = (lots: SnapshotLot[] | PackedLots): Car[] =>
  Array.isArray(lots) ? lots.map((l) => carOf(l, sheets)) : unpack(lots).map((l) => carFrom(l, sheets));

/** Every lot again: the server's lots after it restarted, or after too many changes at once. */
export function takeAll(s: Snapshot | LightSnapshot): void {
  sheets = s.photoSheets;
  next.clear();
  for (const c of carsOf(s.lots)) next.set(c.id, c);
  detailsChanged();
  // The car of the account's free analysis, whole (lib/account.ts), while it is in the sale.
  for (const l of openLots()) if (next.has(keyOf(l))) next.set(keyOf(l), carOf(l, sheets));
  TEASER = s.teaser ?? null;
  DATA_AT = Date.parse(s.at);
  SOURCES = sourcesOf(s);
  RECENT_TOTALS = s.recentTotals ?? null;
}

/**
 * Lots that appeared or changed (a description, a resale value, a close), and lots that left the sale: Emirates Auction's
 * by their number, the other houses' by their key (mh-<number>, aw-<lot>, aq-<lot>). Returns the cars whose bid went up with
 * it, online or in the hall.
 */
export function takeLots(lots: SnapshotLot[] | PackedLots, drop: (number | string)[]): string[] {
  const moved: string[] = [];
  const cars = carsOf(lots);
  for (const c of cars) {
    const was = next.get(c.id);
    if (was && (c.hall ? c.hall.bid !== null && c.hall.bid !== was.hall?.bid : was.bid > 0 && c.bid > was.bid)) moved.push(c.id);
    next.set(c.id, c);
  }
  detailsChanged(cars.map((c) => c.id));
  for (const id of drop) next.delete(String(id));
  return moved;
}

/**
 * A new bid on an Emirates Auction lot: the car's figures at its price, and its end, which a late bid pushes back. True
 * when its price moved. To a viewer without a paid plan, the server adds what anyone may know of the car at that price
 * (`pub`); a car without its figures stays so.
 */
export function takeBid(id: number, price: number | null, bids: number, endsAt: string | null, pub?: Pub): boolean {
  const c = next.get(String(id));
  if (!c) return false;
  let moved = carAt(c, price ?? c.bid, bids);
  if (pub) moved = withPub({ ...moved, pub: c.pub?.hidden ? { ...pub, hidden: true } : pub });
  const ends = endsAt ? Date.parse(endsAt) : c.endsAt;
  next.set(c.id, ends === moved.endsAt ? moved : { ...moved, endsAt: ends });
  return price !== null && price !== c.bid;
}

/**
 * A new bid in the hall on the car on the block (Marhaba, Al Qaryah), as the live room shows it to whoever has it open with the
 * extension: the car's figures at that price. `pub` as for takeBid. True when its price moved.
 */
export function takeHallBid(id: string, bid: number, pub?: Pub): boolean {
  const c = next.get(id);
  if (!c?.hall) return false;
  let moved: Car = { ...carAt(c, bid), hall: { ...c.hall, bid } };
  if (pub) moved = withPub({ ...moved, pub: c.pub?.hidden ? { ...pub, hidden: true } : pub });
  next.set(id, moved);
  return bid !== c.bid;
}

/** The counters' totals changed (the server sends them as the deals move). */
export function takeTeaser(t: Teaser | null): void {
  TEASER = t;
}

/** When the server last read the sale. */
export function takeDataAt(at: number): void {
  if (at > DATA_AT) DATA_AT = at;
}

takeAll(SNAP);
publish();

export const specGroup = (s: Specs): SpecGroup => s;

// The example stays the same for the whole visit: the server keeps the one it gave whole while the visit lasts.
SAMPLE_LOT = SNAP.sample ?? sampleOf(CARS);

/** The cars a first visit already follows, so the watchlist shows what it does: one of each band, open as long as possible; none of
 *  a sale in the hall, whose turn the reader would be told of without having chosen them (extension/passer.ts). */
export const SAMPLE_WATCH: string[] = (() => {
  const pick = (band: Band) =>
    CARS.filter((c) => c.band === band && c.photo && !c.hall && c.id !== SAMPLE_LOT).sort((a, b) => b.endsAt - a.endsAt)[0]?.id;
  return [SAMPLE_LOT, pick('good'), pick('fair'), pick('risky'), pick('none')].filter((id): id is string => !!id);
})();
