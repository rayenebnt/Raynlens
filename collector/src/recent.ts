// How cars like a lot sold lately, in the words each source allows. Identical ones: the same model, built the same year or one
// year apart, in the same band of mileage (compare.ts).
//
//   - At auction (pastSales): the lots of Emirates Auction followed to their end; Al Wataneya's cars, their last bid read just
//     after their close or in its last minutes (wataneya.ts readAwCloses); the cars of Marhaba, of Al Qaryah and of Gulf Cars
//     Auction whose turn in the hall somebody saw (../../server/src/halls.ts). Each with its last bid, and what became of it, sold
//     or not, as far as anything tells: no house publishes its results (../../prototype/src/lib/outcome.ts).
//   - Resale listings that left their site, with their last asking price: sold, or taken down. One a buyer had reserved
//     before it left was most likely sold, at about that price (Cars24 sells at the price it shows); one the site marked
//     sold (CarSwitch) was sold. One whose mileage is not known is left out: it cannot be said identical.
//
// The site shows them beside a car's analysis. They change no resale value (compare.ts), but for a forecast on one or two ads that the
// auctions speak against: it is taken back (`isUnbacked`).
//
// The auctions give one figure of their own (`usual`): a car whose model is not for sale on the resale sites has no resale
// value, but when identical cars, or others of its model, ended their auction lately, what they ended at says how high to bid
// for it. It says nothing of a profit.
import { republished, soldOnSite, type ResaleListing } from './resale.ts';
import {
  adjust,
  APART_MAX,
  believable,
  bring,
  carKey,
  CLOSEST,
  displayModel,
  FEW,
  HISTORY_DAYS,
  kmBand,
  listingModel,
  MIN_IDENTICAL,
  nameKey,
  notComparable,
  quantile,
  takenBack,
  usualKm,
  YEARS,
} from './compare.ts';
import { isCar, specsOf } from './normalize.ts';
import type { Specs } from './normalize.ts';
import { readFindings } from './repair-rules.ts';
import { mediaOf } from './sheets.ts';
import { AW_SAME_CLOSE_MS } from './store.ts';
import type { AwEnded, LotRow, Store } from './store.ts';
import { aqFacts, aqOverAt, aqPassesOf, aqSaleId, awFacts, bidsSeen, detailOf, gcFacts, gcSince, hallSeen, mhAtSales, mhFacts, modelFor } from './view.ts';
import type { HallPass, HallSale, House, SnapshotLot } from './view.ts';
import { asksSeller, hasNoBid, isOpening, isSold, isUnbid, outcomeOf, type Outcome } from '../../prototype/src/lib/outcome.ts';

/**
 * A lot is followed to its end when the collector saw it this close before its end (a list reading, or a bid on the
 * live channel), and found it closed this soon after. Otherwise bids may have come that it did not see: its last price
 * says nothing of how it ended.
 */
export const SEEN_BEFORE_END_MS = 10 * 60_000;
export const FOUND_AFTER_END_MS = 20 * 60_000;
/** Shown with a lot: the closest listings that left the resale sites, and the closest cars that went through an auction. */
const KEEP = 4;
const PAST_KEPT = 5;
/** With this many sales of the lot's specs (GCC or imported), only those are shown. */
const ENOUGH = 3;
/** For want of identical cars, the usual price comes from others of the model, this many years apart at most; so do those shown. */
const USUAL_YEARS = 5;
/** A car whose auction is over: an Emirates Auction lot followed to its end, an Al Wataneya car, or one of Marhaba, Al Qaryah or
 *  Gulf Cars Auction whose turn in the hall was seen. */
export interface AuctionResult {
  /** Absent for Emirates Auction's. */
  house?: 'aw' | 'mh' | 'aq' | 'gc';
  /** The lot's number at its house. */
  id: number;
  year: number;
  km: number | null;
  specs: Specs;
  /** Its page or the list says it had an accident. */
  accident?: true;
  /** AED: the last bid on it; null when there was none. */
  price: number | null;
  /** AED: without a bid, the price it started at. */
  start?: number;
  /** Read in the last minutes before its close only: its last bid is that much or more. */
  atLeast?: true;
  /** How many bids; 0 without any, and when not known (only Emirates Auction says). */
  bids: number;
  /** UTC: when it closed, or its sale in the hall started. */
  at: string;
  /** What became of it (../../prototype/src/lib/outcome.ts). Absent when nothing tells. */
  is?: Outcome;
  /** The same car under another name (an X-Trail beside a Rogue): the name the lot had. */
  model?: string;
}

/** A resale listing that left the site: sold, or taken down. */
export interface Departure {
  source: ResaleListing['source'];
  id: string;
  year: number;
  km: number | null;
  /** Trim, engine and grade, as the site writes them. */
  variant: string | null;
  /** AED: its last asking price. */
  price: number;
  /** A buyer had reserved it (with a refundable deposit) when it left: most likely sold. */
  reserved?: true;
  /** The site marked it sold. */
  sold?: true;
  /** UTC: the last time it was on the site, and when it was found gone: it left in between. */
  seen: string;
  gone: string;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gave it. */
  model?: string;
}

/** What cars identical to a lot, or for want of two, the closest of its model, end their auction at. */
export interface UsualPrice {
  /** AED: the middle of their last bids, each brought to the lot's year and mileage. Null where the server left it out, for
   *  a viewer without a paid plan (server/src/access.ts). */
  price: number | null;
  /** How many different cars it rests on: two at least. */
  count: number;
  /** They are not identical: others of the model, in other years or with other mileages. The sales it rests on, closest first. */
  near?: AuctionResult[];
}

/** The cars like a lot that went through an auction lately, each car once, at its latest result. */
export interface PastSales {
  /** The lot's own car, on sale before under another number, or at another house. */
  own?: AuctionResult;
  /** The cars identical to it, closest first (at most five). */
  same: AuctionResult[];
  /** How many there are in all; those sold, or most likely so, and those not; and the lowest and highest last bids of the sold ones (AED). */
  all: number;
  sold: number;
  unsold: number;
  low: number | null;
  high: number | null;
  /** To make up five: the closest of its model, of other years or mileages. First those its usual price rests on. */
  near: AuctionResult[];
}

/** The resale listings like a lot that left their site lately, and its usual price at auction when it has no resale value. */
export interface RecentSales {
  /** Identical to it, closest first (at most four). */
  departures: Departure[];
  departuresAll: number;
  /** Of all those, the ones a buyer had reserved before they left, and the ones the site marked sold. */
  reservedAll: number;
  soldAll: number;
  /** For a lot without a resale value for want of cars of its model for sale: how high to bid, from the results. */
  usual?: UsualPrice;
}

/** A sale in the index, with the car's own name (compare.ts nameKey) and the name its source gave it; and, on Emirates Auction,
 *  its picture. */
export type Named<T> = T & { name: string | null; label: string; pic?: string };

/** The recent sales, by car (compare.ts carKey), ready for many lookups. */
export interface RecentIndex {
  results: Map<string, Named<AuctionResult>[]>;
  departures: Map<string, Named<Departure>[]>;
  /** Emirates Auction's lots whose car has been for sale again since (backForSale). */
  again: Set<number>;
  /** In all: results; departures, and of those the reserved ones and the ones marked sold. */
  totals: { results: number; departures: number; reserved: number; sold: number };
}

const add = <T>(map: Map<string, T[]>, k: string, x: T) => {
  const list = map.get(k);
  if (list) list.push(x);
  else map.set(k, [x]);
};
const ms = (iso: string | null) => (iso ? Date.parse(iso) : Number.NaN);

/** The lot's last price is how it ended: the collector saw it just before its end, and found it closed just after. */
export function followedToEnd(l: Pick<LotRow, 'ends_at' | 'last_seen_at' | 'last_bid_at' | 'closed_at'>): boolean {
  const end = ms(l.ends_at);
  const seen = Math.max(ms(l.last_seen_at), l.last_bid_at ? ms(l.last_bid_at) : 0);
  const found = ms(l.closed_at);
  return end - seen <= SEEN_BEFORE_END_MS && found - end >= 0 && found - end <= FOUND_AFTER_END_MS;
}

/** The picture of an Emirates Auction car: a car put back on sale comes under another number, with the same one. */
export const pictureOf = (image: string | null): string | undefined => (image ? mediaOf(image) : undefined);

/**
 * Emirates Auction's lots, among those closed, whose car has been for sale again since: its seller did not let it go. It comes
 * back a day or so after its close, under another number and with the same picture.
 */
export function backForSale(closed: LotRow[], open: LotRow[]): Set<number> {
  const lots = new Map<string, LotRow[]>();
  const carOf = (l: LotRow) => l.image && [pictureOf(l.image), l.year, l.make, l.model].join(' ');
  for (const l of [...closed, ...open]) {
    const k = carOf(l);
    if (k) add(lots, k, l);
  }
  return new Set(closed.filter((l) => lots.get(carOf(l) ?? '')?.some((x) => x.id !== l.id && ms(x.first_seen_at) > ms(l.ends_at))).map((l) => l.id));
}

/**
 * An Emirates Auction lot as a result: closed, followed to its end, a car that runs (a wreck's price says nothing of a running
 * car's). Null for any other. `again`: its car has been for sale again since.
 */
export function resultOf(l: LotRow, now = new Date(), again = false): AuctionResult | null {
  if (l.status !== 'closed' || (l.bids > 0 && l.final_price === null) || l.year === null || !l.ends_at) return null;
  if (!followedToEnd(l)) return null;
  const d = detailOf(l);
  if (!isCar({ body: d?.bodyType ?? null, title: l.title, make: l.make, model: l.model, seats: d?.seats })) return null;
  const flags = JSON.parse(l.flags) as string[];
  const notes = d?.notes ?? [];
  if (notComparable({ make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: null, title: l.title, flags, notes, defects: d?.defects ?? [] })) return null;
  const bid = l.bids > 0;
  // Its page, once cut down, no longer says whether its seller's approval was asked for: nearly all of them ask for it.
  const firm = !!d && !d.light && !asksSeller(d.conditions);
  const end = outcomeOf({ house: 'ea', over: ms(l.ends_at), bid, none: !bid, firm, again }, now.getTime());
  return {
    id: l.id,
    year: l.year,
    km: l.odometer_km,
    specs: specsOf(l.specs, notes, d?.options ?? []),
    ...(flags.includes('accident') ? { accident: true as const } : {}),
    price: bid ? l.final_price : null,
    ...(!bid && l.price ? { start: l.price } : {}),
    bids: l.bids,
    at: l.ends_at,
    ...(end ? { is: end.is } : {}),
  };
}

/** An Al Wataneya car as a result, its close past at `now`: one that runs. Null for any other. */
export function awResultOf(c: AwEnded, now: Date): AuctionResult | null {
  const facts = awFacts(c);
  if (!facts || facts.year === null || Date.parse(c.endsAt) > now.getTime()) return null;
  const risks = c.report ? readFindings(c.report).risks : [];
  if (notComparable({ ...facts, flags: [], notes: [], defects: [], risks })) return null;
  // Its lists give it a later close: it is for sale again.
  const again = ms(c.listed.endsAt) - ms(c.endsAt) > AW_SAME_CLOSE_MS;
  const end = outcomeOf({ house: 'aw', over: ms(c.endsAt), bid: true, again }, now.getTime());
  return {
    house: 'aw',
    id: c.listed.lot,
    year: facts.year,
    km: facts.km,
    specs: facts.specs,
    price: c.bid,
    ...(c.after ? {} : { atLeast: true as const }),
    bids: 0,
    at: c.endsAt,
    ...(end ? { is: end.is } : {}),
  };
}

/** What the results of the halls are read from (store.ts). */
type HallStore = Pick<Store, 'mhShownCars' | 'mhSales' | 'mhRuns' | 'aqShownCars' | 'aqRuns' | 'gcShownCars' | 'hallCars' | 'hallEnds'>;
/** A result, with its car as its house writes it. */
export interface HallResult {
  r: AuctionResult;
  make: string | null;
  model: string | null;
}
/** A turn of a car in the hall that is over, since `over` (UTC ms); `again`: it came back in a later sale. */
type Turn = HallPass & Pick<HallSale, 'left' | 'kept' | 'back'> & { over: number; again?: true };

/**
 * The cars of Marhaba, of Al Qaryah and of Gulf Cars Auction that had their turn in the hall in the last HISTORY_DAYS days while
 * somebody followed it (store.ts hall_cars), each at the last turn whose bids were seen: cars that run.
 */
export function hallResults(store: HallStore, now = new Date()): HallResult[] {
  const at = now.getTime();
  const out: HallResult[] = [];
  const passed = (p: HallPass): Turn => ({ ...p, over: Date.parse(p.at), again: true });
  const file = (house: 'mh' | 'aq' | 'gc', id: number, facts: (NonNullable<ReturnType<typeof aqFacts>> & { specs?: Specs }) | null, turns: Turn[]) => {
    const shown = (x: Turn) => ({ bid: x.bid ?? null, start: x.start, green: x.green ?? null });
    // For one sold, the price it was opened at alone tells nothing of what it went for.
    const t = turns.findLast((x) => (x.bid !== undefined || hasNoBid(house, shown(x))) && x.over <= at && !(x.sold && isOpening(house, x.bid ?? null, x.start)));
    if (!facts || facts.year === null || !t) return;
    // Nor what a car hit all over went for.
    if (facts.declared.wreck || notComparable({ ...facts, specs: null, notes: [], defects: facts.declared.heavy, risks: facts.declared.repairs.risks })) return;
    // Nobody bid: Marhaba opens a car at its starting price, and Al Qaryah shows that price until a bid tops it. Gulf Cars Auction's room says so,
    // whatever its light.
    const none = isUnbid(house, shown(t)) && (house === 'gc' || !t.green);
    const start = t.bid ?? t.start;
    // Sold there, by its house's word, though it came back since.
    const end = t.sold
      ? { is: 'sold' as const }
      : outcomeOf({ house, over: t.over, bid: true, none: none && house !== 'aq', green: t.green ?? null, left: !!t.left, kept: t.kept, back: t.back, again: t.again }, at);
    out.push({
      r: {
        house,
        id,
        year: facts.year,
        km: facts.km,
        specs: facts.specs ?? null,
        ...(facts.flags.includes('accident') ? { accident: true as const } : {}),
        price: none ? null : t.bid!,
        ...(none && start !== null ? { start } : {}),
        bids: 0,
        at: t.at,
        ...(end ? { is: end.is } : {}),
      },
      make: facts.make,
      model: facts.model,
    });
  };
  const mh = mhAtSales(store, at, HISTORY_DAYS);
  for (const { car, passes, at: start, over, after } of mh.cars) {
    const last = { at: start, start: car.startBid || null, ...bidsSeen(mh.seen.get(`${car.saleId}-${car.id}`)), ...after, over };
    file('mh', car.id, mhFacts(car), [...passes.map(passed), last]);
  }
  const runs = store.aqRuns();
  const seen = hallSeen(store, 'aq', at, HISTORY_DAYS);
  const ends = store.hallEnds('aq');
  for (const car of store.aqShownCars(new Date(at - HISTORY_DAYS * 86_400_000).toISOString())) {
    if (!car.sale) continue;
    const s = seen.get(`${aqSaleId(car.sale.at)}-${car.lot}`);
    const last = { at: car.sale.at, start: car.start, ...bidsSeen(s), over: s?.done ? Date.parse(s.done) : aqOverAt(car.sale.at, ends) };
    file('aq', car.lot, aqFacts(car), [...aqPassesOf(car, runs, seen).map(passed), last]);
  }
  const bids = hallSeen(store, 'gc', at, HISTORY_DAYS);
  for (const car of store.gcShownCars(new Date(at - HISTORY_DAYS * 86_400_000).toISOString())) {
    const turn = (sale: number) => bidsSeen(bids.get(`${sale}-${car.id}`));
    // One its house took off its sale did not have its turn there; one still in it has not had it yet.
    const last = car.goneAt && !car.withdrawn ? [{ at: car.sale.startsAt, start: car.start, ...turn(car.sale.id), ...gcSince(car), over: Date.parse(car.goneAt) }] : [];
    file('gc', car.id, gcFacts(car), [...car.before.map(({ sale, at, start }) => passed({ at, start, ...turn(sale) })), ...last]);
  }
  return out;
}

/** Where the recent sales are kept (store.ts). */
type RecentStore = Pick<Store, 'closedSince' | 'awEnded' | 'valueListings' | 'lots'> & HallStore;
/** The recent sales of the last HISTORY_DAYS days, as the store keeps them (snapshot.ts, and the server's feed). `open`: Emirates
 *  Auction's lots for sale now. */
export const recentOf = (store: RecentStore, now = new Date(), listings = store.valueListings(), open = store.lots('open')): RecentIndex => {
  const since = new Date(now.getTime() - HISTORY_DAYS * 86_400_000).toISOString();
  return indexRecent(store.closedSince(since), listings, now, { open, aw: store.awEnded(since, now.toISOString()), halls: hallResults(store, now) });
};

/**
 * The recent sales: the closed lots (those of the last HISTORY_DAYS days; store.closedSince), the resale listings that
 * left the sites in that time (store.valueListings keeps only those), Al Wataneya's cars that closed with a bid (`aw`), and
 * the cars seen in the halls (`halls`). `open`: the lots for sale now, among which some closed ones came back.
 */
export function indexRecent(
  closed: LotRow[],
  listings: ResaleListing[],
  now = new Date(),
  { open = [], aw = [], halls = [] }: { open?: LotRow[]; aw?: AwEnded[]; halls?: HallResult[] } = {},
): RecentIndex {
  const since = now.getTime() - HISTORY_DAYS * 86_400_000;
  const again = backForSale(closed, open);
  const results = new Map<string, Named<AuctionResult>[]>();
  const departures = new Map<string, Named<Departure>[]>();
  const totals = { results: 0, departures: 0, reserved: 0, sold: 0 };
  for (const l of closed) {
    const k = carKey(l.make, l.model, l.year);
    const r = k ? resultOf(l, now, again.has(l.id)) : null;
    if (!k || !r || ms(r.at) < since) continue;
    const pic = pictureOf(l.image);
    add(results, k, { ...r, name: nameKey(l.make, l.model), label: displayModel(l.model ?? ''), ...(pic ? { pic } : {}) });
    totals.results += 1;
  }
  const known = new Set(results.keys());
  for (const l of listings) {
    const k = carKey(l.make, listingModel(l), l.year);
    if (k) known.add(k);
    // A republished ad that leaves its site says nothing of its car, sold or taken down elsewhere months ago.
    if (!k || !l.goneAt || republished(l) || l.price === null || l.year === null || ms(l.goneAt) < since) continue;
    const reserved = l.siteStatus === 'RESERVED';
    const sold = soldOnSite(l);
    add(departures, k, {
      source: l.source,
      id: l.id,
      year: l.year,
      km: l.km,
      variant: l.variant,
      price: l.price,
      ...(reserved ? { reserved: true as const } : {}),
      ...(sold ? { sold: true as const } : {}),
      seen: l.seenAt ?? l.goneAt,
      gone: l.goneAt,
      name: nameKey(l.make, listingModel(l)),
      label: displayModel(listingModel(l)),
    });
    totals.departures += 1;
    if (reserved) totals.reserved += 1;
    if (sold) totals.sold += 1;
  }
  // The other houses write models their own way: filed under the name the other sites know, for their cars to find it.
  const others = [
    ...aw.flatMap((c) => {
      const r = awResultOf(c, now);
      const facts = r && awFacts(c);
      return facts ? [{ r, make: facts.make, model: facts.model }] : [];
    }),
    ...halls,
  ];
  for (const { r, make, model: written } of others) {
    if (ms(r.at) < since) continue;
    const model = modelFor({ exact: known }, make, written, r.year);
    const k = carKey(make, model, r.year);
    if (!k) continue;
    add(results, k, { ...r, name: nameKey(make, model), label: displayModel(model ?? '') });
    totals.results += 1;
  }
  return { results, departures, again, totals };
}

const imported = (s: Specs) => s === 'us' || s === 'imported';

/**
 * The sales of one kind identical to the lot: its model (already picked), built the same year or one year apart, in the
 * same band of mileage (compare.ts kmBand); of its specs (GCC or imported) when there are enough of them. Closest first:
 * in years, then in mileage, then the latest.
 */
function like<T extends { year: number; km: number | null; specs?: Specs }>(
  all: T[],
  year: number,
  km: number,
  specs: Specs,
  at: (x: T) => string,
  now: Date,
): T[] {
  const band = kmBand(km);
  let list = all.filter((x) => Math.abs(x.year - year) <= YEARS && believable(x.km, x.year, now) && kmBand(x.km) === band);
  const same = list.filter((x) => x.specs === undefined || imported(x.specs) === imported(specs));
  if (same.length >= ENOUGH) list = same;
  const far = (x: T) => Math.abs((x.km ?? 0) - km);
  return [...list].sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || far(a) - far(b) || at(b).localeCompare(at(a)));
}

/** The car of a lot, as recent sales are looked up. */
export interface LotToMatch {
  /** Its number at its house: a car whose sale ended is not one of its own recent sales. */
  id: number;
  house: House;
  make: string | null;
  model: string | null;
  year: number | null;
  /** Null when not known or not believable: then no sale can be said identical. */
  km: number | null;
  specs: Specs;
  /** Its resale value says it is not comparable with running cars (a wreck, a car without engine). */
  comparable: boolean;
  /** No car of its model is for sale to give its value: its usual price at auction is looked for (`usual`). */
  short?: boolean;
  /** It had an accident, as its page or the list says. */
  accident?: boolean;
  /** Its price now: its bid, the one of its hall included, or the price its sale starts at. */
  bid?: number | null;
  /** On Emirates Auction, its picture (pictureOf). */
  pic?: string;
}

/** The lot's car in a map of the index, and its own name: a sale of the same car under another name says that name. */
function carIn(lot: LotToMatch & { year: number }, map: Map<string, unknown>) {
  const model = lot.house === 'ea' ? lot.model : modelFor({ exact: map }, lot.make, lot.model, lot.year);
  return { key: carKey(lot.make, model, lot.year), own: nameKey(lot.make, model) };
}
const shown =
  <T>(own: string | null) =>
  ({ name, label, pic: _, ...x }: Named<T>): T =>
    (name !== own ? { ...x, model: label } : x) as T;

/** How far a car is from the lot, in years and in mileage: the usual one for its age where it is not known. */
function apart(lot: { year: number; km: number | null }, now: Date) {
  const at = (x: { year: number; km: number | null }) => ({ year: x.year, km: believable(x.km, x.year, now) ? x.km : usualKm(x.year, now.toISOString()) });
  const to = at(lot);
  const far = (x: { year: number; km: number | null }) => Math.abs(x.year - to.year) / 1.5 + Math.abs(at(x).km - to.km) / 50_000;
  return { at, to, far };
}

/** A result the usual price may rest on: a last bid of Emirates Auction or of Al Wataneya, those it was measured on. */
type Priced = Named<AuctionResult> & { price: number };
const priced = (x: Named<AuctionResult>): x is Priced => x.price !== null && (x.house === undefined || x.house === 'aw');

/**
 * The different cars of some results that can be set beside the lot: a car put back on sale is one car, at its latest price.
 * The same year and the same mileage say so. Without a mileage nothing does, and each lot counts as a car of its own: of
 * 4,000 pairs of the same model and year without one on 22 December 2026, 98 % were on sale at the same time.
 */
function different<T extends AuctionResult>(results: T[], lot: LotToMatch & { year: number }, years: number, now: Date): T[] {
  const cars = new Map<string, T>();
  for (const x of results) {
    const km = believable(x.km, x.year, now) ? x.km : null;
    if (Math.abs(x.year - lot.year) > years || imported(x.specs) !== imported(lot.specs) || !!x.accident !== !!lot.accident) continue;
    if (km !== null && x.year === lot.year && km === lot.km) continue;
    const car = km === null ? `${x.house ?? 'ea'} ${x.id}` : `${x.year}|${km}`;
    const before = cars.get(car);
    if (!before || before.at < x.at) cars.set(car, x);
  }
  return [...cars.values()];
}

/** The last bids on the cars closest to the lot, of its model and up to USUAL_YEARS apart, each brought to the lot (compare.ts bring). */
function closestBids<T extends AuctionResult & { price: number }>(results: T[], lot: LotToMatch & { year: number }, k: string, now: Date): { near: T[]; prices: number[] } {
  const { at, to, far } = apart(lot, now);
  const near = different(results, lot, USUAL_YEARS, now)
    .sort((a, b) => far(a) - far(b))
    .slice(0, CLOSEST);
  return { near, prices: near.map((x) => bring(k, x.price, at(x), to)) };
}

/**
 * What cars identical to the lot end their auction at: the middle of their last bids, each brought to its year and mileage
 * as an asking price is (compare.ts adjust). On the 77 cars with a result that had at least two others like them on
 * 22 December 2026, each left out in turn, it fell within 7 % of the last bid for half of them, 18 % for three in four and
 * 36 % for nine in ten, 1 to 3 % too high in the middle. Emirates Auction and Al Wataneya are taken together: apart, it was
 * no closer. Repairs are not taken off: the cars it rests on needed some too, and taking off the lot's own made it worse.
 *
 * For want of two, the four closest of its model, up to USUAL_YEARS apart and whatever their mileage (the usual one for its
 * age when it is not known), each brought to the lot's at the rates of its make (compare.ts bring). On 219 cars with a
 * result, each left out in turn: within 14 % for half of them, 25 % for three in four.
 *
 * Two different cars are needed (`different`): the lot itself may have been on sale before. Imported cars, and those with an
 * accident, sell for less: each kind on its own. Null too when the last bids are too far apart to say anything (APART_MAX),
 * or when the lot's own bid is already that far above the lowest: buyers see a better car in it.
 */
function usualPrice<T extends AuctionResult & { price: number }>(
  results: T[],
  lot: LotToMatch & { year: number },
  k: string,
  now: Date,
): { price: number; count: number; near?: T[] } | null {
  const middle = (prices: number[]): number | null => {
    const sorted = [...prices].sort((a, b) => a - b);
    const [lowest = 0] = sorted;
    if (sorted.length < MIN_IDENTICAL || Math.max(sorted.at(-1) ?? 0, lot.bid ?? 0) > lowest * APART_MAX) return null;
    return Math.round(quantile(sorted, 0.5) / 100) * 100;
  };
  const { km } = lot;
  if (km !== null) {
    const same = different(results, lot, YEARS, now).flatMap((x) =>
      believable(x.km, x.year, now) && kmBand(x.km) === kmBand(km) ? [adjust(x.price, x.year, lot.year, x.km, km)] : [],
    );
    if (same.length >= MIN_IDENTICAL) {
      const price = middle(same);
      return price === null ? null : { price, count: same.length };
    }
  }
  const { near, prices } = closestBids(results, lot, k, now);
  const price = middle(prices);
  return price === null ? null : { price, count: near.length, near };
}

/**
 * A forecast of this much or more (AED) that rests on one or two ads (compare.ts FEW) is taken back when it stands at over so many times the
 * middle of the last bids on the cars closest to the lot, two of them at least: those ads are of a better car, or ask too much. The value of a
 * car worth as much, when it rests on three ads or more, is nearly always within about three times those bids (29 December 2026). Below that
 * amount bids say less: what a cheap car needs before it sells weighs more than its price.
 */
const UNBACKED_FROM = 20_000;
const UNBACKED = 3.5;

/** Whether what cars like the lot reached at auction speaks against its forecast. */
function isUnbacked(view: Viewed, index: RecentIndex, now: Date): boolean {
  const { value, forecast, average, comps } = view.resale;
  if (value === null || value < UNBACKED_FROM || !forecast || average || comps.length > FEW || view.year === null) return false;
  const seen = toMatch(view);
  const lot = { ...seen, year: view.year, km: believable(seen.km, view.year, now) ? seen.km : null };
  const { key } = carIn(lot, index.results);
  if (!key) return false;
  const prices = closestBids(resultsFor(lot, key, index).filter(priced), lot, key, now).prices.sort((a, b) => a - b);
  return prices.length >= MIN_IDENTICAL && value > quantile(prices, 0.5) * UNBACKED;
}

/** The results of the lot's car, but for the lot's own: the server shows a car after its sale, two days or a month. */
const resultsFor = (lot: LotToMatch, key: string | null, index: RecentIndex): Named<AuctionResult>[] =>
  (key ? (index.results.get(key) ?? []) : []).filter((x) => !((x.house ?? 'ea') === lot.house && x.id === lot.id));

/**
 * The resale listings identical to the lot that left their site, and its usual price at auction; null when there is neither, or
 * when the lot is no running car (its value is not that of one either). Without its mileage, none is identical: only its usual
 * price can be known. Marhaba and Al Wataneya write models their own way ("K5 GT-Line"): as for their resale value, the model
 * the other site knows is taken (view.ts modelFor).
 */
export function recentSales(lot: LotToMatch, index: RecentIndex, now = new Date()): RecentSales | null {
  if (!lot.comparable || lot.year === null) return null;
  const year = lot.year;
  const km = believable(lot.km, year, now) ? lot.km : null;
  const rk = carIn({ ...lot, year }, index.results);
  const dk = carIn({ ...lot, year }, index.departures);
  const d = km === null || !dk.key ? [] : like(index.departures.get(dk.key) ?? [], year, km, lot.specs, (x) => x.gone, now);
  const found = lot.short && rk.key ? usualPrice(resultsFor(lot, rk.key, index).filter(priced), { ...lot, year, km }, rk.key, now) : null;
  if (!d.length && !found) return null;
  const usual = found && {
    price: found.price,
    count: found.count,
    ...(found.near ? { near: found.near.map(shown<AuctionResult>(rk.own)) } : {}),
  };
  return {
    departures: d.slice(0, KEEP).map(shown<Departure>(dk.own)),
    departuresAll: d.length,
    reservedAll: d.filter((x) => x.reserved).length,
    soldAll: d.filter((x) => x.sold).length,
    ...(usual ? { usual } : {}),
  };
}

/** What tells a car from the others of its model when it is put back on sale: its picture on Emirates Auction, or its year and
 *  its mileage, but for one in round thousands, which two cars may share. */
const marksOf = (x: { pic?: string; year: number; km: number | null }, now: Date): string[] => [
  ...(x.pic ? [x.pic] : []),
  ...(believable(x.km, x.year, now) && x.km % 1000 !== 0 ? [`${x.year} ${x.km}`] : []),
];

/**
 * The cars like the lot that went through an auction lately, sold or not: those identical to it, and to make up PAST_KEPT, the
 * closest of its model, up to USUAL_YEARS apart. Those of its kind come first (GCC or imported, with an accident or not). Each
 * car once, at its latest result (marksOf). When it is the lot's own, it stands apart. Null when there is none, or for a lot
 * that is no running car.
 */
export function pastSales(lot: LotToMatch, index: RecentIndex, now = new Date()): PastSales | null {
  if (!lot.comparable || lot.year === null) return null;
  const year = lot.year;
  const km = believable(lot.km, year, now) ? lot.km : null;
  const { key, own } = carIn({ ...lot, year }, index.results);
  const results = resultsFor(lot, key, index);
  const seen = new Set<string>();
  const cars = [...results]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((x) => {
      const marks = [`${x.house ?? 'ea'}-${x.id}`, ...marksOf(x, now)];
      const known = marks.some((m) => seen.has(m));
      for (const m of marks) seen.add(m);
      return !known;
    });
  const mine = new Set(marksOf({ ...lot, year, km }, now));
  const itself = (x: Named<AuctionResult>) => marksOf(x, now).some((m) => mine.has(m));
  const before = cars.find(itself);
  const others = cars.filter((x) => !itself(x));
  const same = km === null ? [] : like(others, year, km, lot.specs, (x) => x.at, now);
  const basis = new Set<AuctionResult>(lot.short && key ? usualPrice(results.filter(priced), { ...lot, year, km }, key, now)?.near : []);
  const { far } = apart({ year, km }, now);
  const kind = (x: AuctionResult) => Number(!!x.specs && !!lot.specs && imported(x.specs) !== imported(lot.specs)) + Number(!!x.accident !== !!lot.accident);
  const near = others
    .filter((x) => !same.includes(x) && Math.abs(x.year - year) <= USUAL_YEARS)
    .sort((a, b) => Number(basis.has(b)) - Number(basis.has(a)) || kind(a) - kind(b) || far(a) - far(b) || b.at.localeCompare(a.at))
    .slice(0, Math.max(0, PAST_KEPT - same.length));
  if (!before && !same.length && !near.length) return null;
  const sold = same.filter((x) => isSold(x.is));
  const prices = sold.flatMap((x) => x.price ?? []);
  const as = shown<AuctionResult>(own);
  return {
    ...(before ? { own: as(before) } : {}),
    same: same.slice(0, PAST_KEPT).map(as),
    all: same.length,
    sold: sold.length,
    unsold: same.filter((x) => x.is === 'unlikely' || x.is === 'unsold').length,
    low: prices.length ? Math.min(...prices) : null,
    high: prices.length ? Math.max(...prices) : null,
    near: near.map(as),
  };
}

/** What the recent sales are looked up with for a lot. */
type Viewed = Pick<SnapshotLot, 'id' | 'house' | 'make' | 'model' | 'year' | 'km' | 'specs' | 'resale'> & Partial<Pick<SnapshotLot, 'flags' | 'repairs' | 'price' | 'sale'>>;
const toMatch = (view: Viewed): LotToMatch => ({
  ...view,
  // A meter its house says is wrong is no mileage to match on.
  km: view.flags?.includes('wrong_odometer') ? null : view.km,
  // What sound cars like it reach says nothing of one hit all over, or sold as a total loss.
  comparable: view.resale.none !== 'not_comparable' && !view.flags?.some((f) => f === 'wreck' || f === 'totalled'),
  // A car its report says was flooded, or does not start, does not go for the price of the others. A bent chassis is only
  // known of the cars whose report was read: the others it is compared with have some too.
  short: view.resale.none === 'not_enough' && !view.repairs?.risks.some((k) => k !== 'chassis'),
  accident: view.flags?.includes('accident') ?? false,
  bid: Math.max(view.price ?? 0, view.sale?.bid ?? 0) || null,
});

/** The lot's view with its recent sales, when there are any, and without a forecast they speak against (snapshot.ts, and the server's feed). */
export function withRecent<T extends Viewed>(view: T, index: RecentIndex, now = new Date()): T {
  const told = isUnbacked(view, index, now) ? { ...view, resale: takenBack(view.resale) } : view;
  const recent = recentSales(toMatch(told), index, now);
  return recent ? { ...told, recent } : told;
}

/** The lot's view with the cars like it that went through an auction, when there are any; `image`: Emirates Auction's own photo of it. */
export function withPast<T extends Viewed>(view: T, index: RecentIndex, image: string | null = null, now = new Date()): T {
  const pic = pictureOf(image);
  const past = pastSales({ ...toMatch(view), ...(pic ? { pic } : {}) }, index, now);
  return past ? { ...view, past } : view;
}
