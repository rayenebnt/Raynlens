// How cars identical to a lot sold lately (the same model, built the same year or one year apart, in the same band of
// mileage: compare.ts), in the words each source allows:
//
//   - Emirates Auction lots followed to their end, with their last bid when they closed. That is not a confirmed sale
//     price: the sale stays subject to the seller's approval, and Emirates Auction publishes no final price.
//   - Al Wataneya's cars, with their last bid as read just after their close or in its last minutes (wataneya.ts
//     readAwCloses). Not a confirmed sale either: Al Wataneya still has to approve it, and publishes no result.
//   - Resale listings that left their site, with their last asking price: sold, or taken down. One a buyer had reserved
//     before it left was most likely sold, at about that price (Cars24 sells at the price it shows); one the site marked
//     sold (CarSwitch) was sold.
//
// The site shows them beside a car's analysis. Nothing here changes a resale value (compare.ts). A sale whose mileage is
// not known is left out: it cannot be said identical.
//
// They give one figure of their own (`usual`): a car whose model is not for sale on the resale sites has no resale value, but
// when identical cars, or others of its model, ended their auction lately, what they ended at says how high to bid for it. It
// says nothing of a profit.
import { republished, soldOnSite, type ResaleListing } from './resale.ts';
import {
  adjust,
  APART_MAX,
  believable,
  bring,
  carKey,
  CLOSEST,
  displayModel,
  HISTORY_DAYS,
  kmBand,
  listingModel,
  MIN_IDENTICAL,
  nameKey,
  notComparable,
  quantile,
  usualKm,
  YEARS,
} from './compare.ts';
import { isCar, specsOf } from './normalize.ts';
import type { Specs } from './normalize.ts';
import { repairsOf } from './repairs.ts';
import type { AwEnded, LotRow, Store } from './store.ts';
import { awFacts, detailOf, modelFor } from './view.ts';
import type { House, SnapshotLot } from './view.ts';

/**
 * A lot is followed to its end when the collector saw it this close before its end (a list reading, or a bid on the
 * live channel), and found it closed this soon after. Otherwise bids may have come that it did not see: its last price
 * says nothing of how it ended.
 */
export const SEEN_BEFORE_END_MS = 10 * 60_000;
export const FOUND_AFTER_END_MS = 20 * 60_000;
/** Shown with a lot: the closest of each kind. */
const KEEP = 4;
/** With this many sales of the lot's specs (GCC or imported), only those are shown. */
const ENOUGH = 3;
/** For want of identical cars, the usual price comes from others of the model, this many years apart at most. */
const USUAL_YEARS = 5;
/** A car whose sale ended with a bid: an Emirates Auction lot followed to its end, or an Al Wataneya car. */
export interface AuctionResult {
  /** Al Wataneya's; absent for Emirates Auction's. */
  house?: 'aw';
  /** The lot's number at its house. */
  id: number;
  year: number;
  km: number | null;
  specs: Specs;
  /** Its page or the list says it had an accident. */
  accident?: true;
  /** AED: the last bid when it closed. The sale stays subject to the seller's approval. */
  price: number;
  /** Read in the last minutes before its close only: its last bid is that much or more. */
  atLeast?: true;
  /** How many bids; 0 when not known (Al Wataneya does not say). */
  bids: number;
  /** UTC: when it closed. */
  at: string;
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

/** Recent sales of cars identical to a lot. */
export interface RecentSales {
  /** Cars identical to it whose auction ended with a bid, closest first (at most four). */
  results: AuctionResult[];
  /** How many there are in all, and the lowest and highest of their last bids (AED). */
  resultsAll: number;
  low: number | null;
  high: number | null;
  /** Resale listings identical to it that left their site, closest first (at most four). */
  departures: Departure[];
  departuresAll: number;
  /** Of all those, the ones a buyer had reserved before they left, and the ones the site marked sold. */
  reservedAll: number;
  soldAll: number;
  /** For a lot without a resale value for want of cars of its model for sale: how high to bid, from the results. */
  usual?: UsualPrice;
}

/** A sale in the index, with the car's own name (compare.ts nameKey) and the name its source gave it. */
export type Named<T> = T & { name: string | null; label: string };

/** The recent sales, by car (compare.ts carKey), ready for many lookups. */
export interface RecentIndex {
  results: Map<string, Named<AuctionResult>[]>;
  departures: Map<string, Named<Departure>[]>;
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

/**
 * An Emirates Auction lot as a result: closed with at least one bid, followed to its end, a car that runs (a wreck's
 * price says nothing of a running car's). Null for any other.
 */
export function resultOf(l: LotRow): AuctionResult | null {
  if (l.status !== 'closed' || l.bids < 1 || l.final_price === null || l.year === null || !l.ends_at) return null;
  if (!followedToEnd(l)) return null;
  const d = detailOf(l);
  if (!isCar({ body: d?.bodyType ?? null, title: l.title, make: l.make, model: l.model })) return null;
  const flags = JSON.parse(l.flags) as string[];
  const notes = d?.notes ?? [];
  if (notComparable({ make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: null, title: l.title, flags, notes, defects: d?.defects ?? [] })) return null;
  return {
    id: l.id,
    year: l.year,
    km: l.odometer_km,
    specs: specsOf(l.specs, notes, d?.options ?? []),
    ...(flags.includes('accident') ? { accident: true as const } : {}),
    price: l.final_price,
    bids: l.bids,
    at: l.ends_at,
  };
}

/** An Al Wataneya car as a result, its close past at `now`: one that runs. Null for any other. */
export function awResultOf(c: AwEnded, now: Date): AuctionResult | null {
  const facts = awFacts(c);
  if (!facts || facts.year === null || Date.parse(c.endsAt) > now.getTime()) return null;
  const risks = c.report ? repairsOf(c.report, facts).risks : [];
  if (notComparable({ ...facts, flags: [], notes: [], defects: [], risks })) return null;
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
  };
}

/** Where the recent sales are kept (store.ts). */
type RecentStore = Pick<Store, 'closedSince' | 'awEnded' | 'valueListings'>;
/** The recent sales of the last HISTORY_DAYS days, as the store keeps them (snapshot.ts, and the server's feed). */
export const recentOf = (store: RecentStore, now = new Date(), listings = store.valueListings()): RecentIndex => {
  const since = new Date(now.getTime() - HISTORY_DAYS * 86_400_000).toISOString();
  return indexRecent(store.closedSince(since), listings, now, store.awEnded(since, now.toISOString()));
};

/**
 * The recent sales: the closed lots (those of the last HISTORY_DAYS days; store.closedSince), the resale listings that
 * left the sites in that time (store.valueListings keeps only those), and Al Wataneya's cars that closed with a bid.
 */
export function indexRecent(closed: LotRow[], listings: ResaleListing[], now = new Date(), aw: AwEnded[] = []): RecentIndex {
  const since = now.getTime() - HISTORY_DAYS * 86_400_000;
  const results = new Map<string, Named<AuctionResult>[]>();
  const departures = new Map<string, Named<Departure>[]>();
  const totals = { results: 0, departures: 0, reserved: 0, sold: 0 };
  for (const l of closed) {
    const k = carKey(l.make, l.model, l.year);
    const r = k ? resultOf(l) : null;
    if (!k || !r || ms(r.at) < since) continue;
    add(results, k, { ...r, name: nameKey(l.make, l.model), label: displayModel(l.model ?? '') });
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
  for (const c of aw) {
    const r = awResultOf(c, now);
    const facts = r && awFacts(c);
    if (!r || !facts || ms(r.at) < since) continue;
    // Al Wataneya writes models its own way: filed under the name the other sites know, for their cars to find it.
    const model = modelFor({ exact: known }, facts.make, facts.model, r.year);
    const k = carKey(facts.make, model, r.year);
    if (!k) continue;
    add(results, k, { ...r, name: nameKey(facts.make, model), label: displayModel(model ?? '') });
    totals.results += 1;
  }
  return { results, departures, totals };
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
  /** Its price now: its bid, or the price its sale starts at. */
  bid?: number | null;
}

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
function usualPrice<T extends AuctionResult>(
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
  const at = (x: { year: number; km: number | null }) => ({ year: x.year, km: believable(x.km, x.year, now) ? x.km : usualKm(x.year, now.toISOString()) });
  const to = at(lot);
  const far = (x: T) => Math.abs(x.year - to.year) / 1.5 + Math.abs(at(x).km - to.km) / 50_000;
  const near = different(results, lot, USUAL_YEARS, now)
    .sort((a, b) => far(a) - far(b))
    .slice(0, CLOSEST);
  const price = middle(near.map((x) => bring(k, x.price, at(x), to)));
  return price === null ? null : { price, count: near.length, near };
}

/**
 * Recent sales of cars identical to the lot; null when there is none, or when the lot is no running car (its value is not
 * that of one either). Without its mileage, none is identical: only its usual price at auction can be known. Marhaba and
 * Al Wataneya write models their own way ("K5 GT-Line"): as for their resale value, the model the other site knows is taken
 * (view.ts modelFor).
 */
export function recentSales(lot: LotToMatch, index: RecentIndex, now = new Date()): RecentSales | null {
  if (!lot.comparable || lot.year === null) return null;
  const year = lot.year;
  const km = believable(lot.km, year, now) ? lot.km : null;
  // The lot's car in each map, and its own name: a sale of the same car under another name says that name.
  const carIn = (map: Map<string, unknown>) => {
    const model = lot.house === 'ea' ? lot.model : modelFor({ exact: map }, lot.make, lot.model, year);
    return { key: carKey(lot.make, model, year), own: nameKey(lot.make, model) };
  };
  const shown =
    <T>(own: string | null) =>
    ({ name, label, ...x }: Named<T>): T =>
      (name !== own ? { ...x, model: label } : x) as T;
  const rk = carIn(index.results);
  const dk = carIn(index.departures);
  // The server shows a car after its sale, two days or a month: its own result is not a car like it.
  const results = (rk.key ? (index.results.get(rk.key) ?? []) : []).filter((x) => !((x.house ?? 'ea') === lot.house && x.id === lot.id));
  const r = km === null ? [] : like(results, year, km, lot.specs, (x) => x.at, now);
  const d = km === null || !dk.key ? [] : like(index.departures.get(dk.key) ?? [], year, km, lot.specs, (x) => x.gone, now);
  const found = lot.short && rk.key ? usualPrice(results, { ...lot, year, km }, rk.key, now) : null;
  if (!r.length && !d.length && !found) return null;
  const prices = r.map((x) => x.price);
  const usual = found && {
    price: found.price,
    count: found.count,
    ...(found.near ? { near: found.near.map(shown<AuctionResult>(rk.own)) } : {}),
  };
  return {
    results: r.slice(0, KEEP).map(shown<AuctionResult>(rk.own)),
    resultsAll: r.length,
    low: prices.length ? Math.min(...prices) : null,
    high: prices.length ? Math.max(...prices) : null,
    departures: d.slice(0, KEEP).map(shown<Departure>(dk.own)),
    departuresAll: d.length,
    reservedAll: d.filter((x) => x.reserved).length,
    soldAll: d.filter((x) => x.sold).length,
    ...(usual ? { usual } : {}),
  };
}

/** The lot's view with its recent sales, when there are any (snapshot.ts, and the server's feed). */
export function withRecent<
  T extends Pick<SnapshotLot, 'id' | 'house' | 'make' | 'model' | 'year' | 'km' | 'specs' | 'resale'> & Partial<Pick<SnapshotLot, 'flags' | 'repairs' | 'price'>>,
>(view: T, index: RecentIndex): T {
  const { none } = view.resale;
  const recent = recentSales(
    {
      ...view,
      // A meter its house says is wrong is no mileage to match on.
      km: view.flags?.includes('wrong_odometer') ? null : view.km,
      comparable: none !== 'not_comparable',
      // A car its report says was flooded, or does not start, does not go for the price of the others.
      short: none === 'not_enough' && !view.repairs?.risks.length,
      accident: view.flags?.includes('accident') ?? false,
      bid: view.price,
    },
    index,
  );
  return recent ? { ...view, recent } : view;
}
