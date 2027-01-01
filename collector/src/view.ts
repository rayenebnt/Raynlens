// A lot as the site and the extension read it: its facts, its terms and its resale value, from the store's row.
// `npm run snapshot` writes these for the prototype; the Raynlens server (../server) serves them live.
import { AQ_HOUR, AQ_LIST, AQ_NAME, aqTold } from './alqaryah.ts';
import type { AqCar, AqDay } from './alqaryah.ts';
import { carKey, notComparable, outbid, resaleValue } from './compare.ts';
import type { ListingIndex, ResaleValue } from './compare.ts';
import { CP_NAME, CP_PARTS, cpFeesOf, cpNameOf, cpNotHeld, cpOverAt, cpPageOf, cpSaleId, isTotalled } from './copart.ts';
import type { CpCar, CpKnownDay } from './copart.ts';
import { GC_LIST, GC_NAME, gcPageOf, isKept } from './gulf.ts';
import { dubaiAt, dubaiDay, MH_NAME, MH_OVERRUN_HOURS, MH_SALE_HOURS, mhSaleEnd, mhSaleOver } from './marhaba.ts';
import type { MhCar, MhSale } from './marhaba.ts';
import { runsOf } from './mhrun.ts';
import { plannedOf, planIn } from './mhweek.ts';
import { bodyOf, cityOf, isCar, specsOf } from './normalize.ts';
import type { City, Fees, LotDetail, Specs } from './normalize.ts';
import { aedOf, PL_COPART, PL_FEE, PL_LIST, PL_NAME, plAuction, plId, plRef } from './plc.ts';
import type { PlCar } from './plc.ts';
import { PRICES, type RepairPrice } from './repair-prices.ts';
import { readFindings } from './repair-rules.ts';
import {
  COLLISION, OTHERS, REPAIRED, damageRepairs, houseRepairs, repairsOf, sampleOf, totalLoss, TYPICAL_MIN, TYRE_LIFE_YEARS, typicalRepairs, untriedOf, withUsual,
} from './repairs.ts';
import type { Declared, HouseDamage, RepairOp, Repairs, TypicalRepairs, Untried } from './repairs.ts';
import type { PastSales, RecentIndex, RecentSales } from './recent.ts';
import type { Report } from './report.ts';
import { AW_NAME, awBidOf, awBody, awPageOf, isAwCar } from './wataneya.ts';
import { eaPhotos, mediaOf } from './sheets.ts';
import type { PhotoSheets, PhotoSpot } from './sheets.ts';
import { showsAll } from './sight.ts';
import type { Sight } from './sight.ts';
import type { AqKept, AqRun, AwShownCar, CpKept, GcKept, HallCar, LotRow, MhRun, MhShownCar, PlKept, Store } from './store.ts';
import { isUnbid, KEPT_MS } from '../../prototype/src/lib/outcome.ts';

export { MH_OVERRUN_HOURS, MH_SALE_HOURS, mhSaleEnd, mhSaleOver };

/**
 * The auction houses: Emirates Auction (online, each lot closing at its own time), Marhaba and Al Qaryah (live sales, in the
 * hall and online), Al Wataneya (online, its vehicles closing together on a day), PLC Auction (online, each car closing at
 * its own time; it bids for its customers at other houses), Copart (online live sales, the cars coming up one after another),
 * Gulf Cars Auction (live sales, in the hall and online).
 * The collector reads the first three and the last one; the cars of Al Qaryah, of PLC Auction and of Copart come from the browser
 * extension, off the pages opened there (alqaryah.ts, plc.ts, copart.ts).
 */
export type House = 'ea' | 'mh' | 'aw' | 'aq' | 'pl' | 'cp' | 'gc';

/**
 * An earlier sale of a car: when it began (UTC; noon in Dubai on its day when its time is not known), the car's starting price
 * in it, and what the hall showed of it there when somebody followed it: the last bid seen and the light, as in HallSale.
 */
export interface HallPass extends Pick<HallSale, 'bid' | 'green' | 'greenBid'> {
  at: string;
  start: number | null;
  /** Its house said it was sold there (Marhaba). */
  sold?: true;
}

/** A live sale, in the hall and online at the same time, or online only (Copart): its cars come up one after another, in their
 *  run order. */
export interface HallSale {
  id: number;
  /** UTC: when the sale starts. */
  at: string;
  endsAt: string | null;
  /** "Sharjah Al Sajaa Branch", when the sale page says. */
  branch: string | null;
  /** The car's place in the run order: from the sale page (its first twelve cars), else from the sale's run list. */
  run: number | null;
  /** Al Qaryah and Copart sell on several lanes at once: the one the car goes to ("a", "b"), when its page or its room says so. */
  lane?: string;
  /**
   * The run number its house gives it, when it proved not to be its place (server/src/halls.ts): another car came up at it, or the
   * hall was past it while the house still had the car to come. `run` is then null, until it comes up.
   */
  given?: number;
  /** Cars in the sale. */
  cars: number | null;
  /** AED: the starting price Marhaba sets, and the highest bid placed online before the sale; null when none. */
  start: number | null;
  prebid: number | null;
  /** UTC: when that bid was last read, at a house whose cars come from the pages opened there (Copart). */
  bidAt?: string;
  /** The earlier sales the car was in, and came back from not sold, the earliest first. Absent when there was none. */
  passes?: HallPass[];
  /**
   * UTC: since when its house (Marhaba, Gulf Cars Auction) no longer offers the car, once its turn, or its sale, was over: most likely sold
   * (../../prototype/src/lib/outcome.ts). Absent before that, while it still does, and when it was `kept`.
   */
  left?: string;
  /** Its house still offered it days after its turn (KEPT_MS): it was not sold there. */
  kept?: true;
  /** Gulf Cars Auction offers it again since its turn, for less long than that. */
  back?: true;
  /** Gulf Cars Auction took it off the sale before its turn. Its `done` is then when it was found to be gone. */
  withdrawn?: true;
  /** Al Qaryah, Copart, in the extension: its card in a list gives no date. `at` then holds one some weeks away, never to be shown. */
  undated?: true;
  /** UTC: when the car came up on the block, as seen in the house's live room. Absent when nobody saw it there. */
  up?: string;
  /**
   * UTC: since when its turn in the sale is over, as seen there: the hall went on to the next car, or the room no longer lists
   * it (sold, not sold or withdrawn: nothing says which). Absent while it is on the block or still to come, and when nobody
   * saw it.
   */
  done?: string;
  /**
   * AED: the last bid seen on it in the hall, the amount only: the highest one now while the car is on the block, then how
   * far the bids went (its result is not known). Absent when none was seen.
   */
  bid?: number;
  /**
   * The hall's light for the car, as its room showed it to everyone. True, green: the highest bid wins, the seller's minimum being
   * reached, or there being none. False: the seller has yet to accept that bid. Absent when nobody saw it.
   */
  green?: boolean;
  /** AED: the highest bid as the light turned green. Absent when that was not seen. */
  greenBid?: number;
  /** UTC: when the sale was seen to end in its hall, its last car having come up; or, its cars still coming up close to its end or
   *  past it, until when it goes on at least. Absent otherwise: it is then over some time after its announced end (mhSaleOver). */
  over?: string;
}

/**
 * An online sale whose bids Raynlens reads now and then, not as they come. Al Wataneya's: its vehicles close together
 * ("silent auctions": no auctioneer), each vehicle's page showing its highest bid; the vehicle goes to that bid once Al
 * Wataneya approves it (in 4 to 21 working days), and the results go to the bidders only. PLC Auction's: each car closes at
 * its own time, its bid read when the extension saw its page.
 */
export interface Tender {
  /** UTC: when bids opened, or open. */
  opens: string | null;
  /** Bids are not open yet. */
  upcoming: boolean;
  /** AED: the lowest bid the sale accepts, when it sets one. */
  min: number | null;
  /** A government vehicle. */
  government: boolean;
  /** UTC: when its highest bid (the lot's price) was last read; null when it never was. At its end or later: its last bid. */
  bidAt?: string | null;
  /** UTC: when the vehicle left Al Wataneya's lists after its close. Absent while it is listed. */
  left?: string;
}

export interface SnapshotLot {
  /** The lot's number at its house: two houses can use the same number. */
  id: number;
  house: House;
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
  /**
   * The deposit to bid: this share of the highest bid you want to place, within these bounds; or, with `tiers`, the
   * deposit of the first tier the bid fits in (`upTo` null: any bid).
   */
  deposit: { percent: number; min: number | null; max: number | null; tiers?: { upTo: number | null; deposit: number }[] } | null;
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
  /**
   * Closed: the lot has ended and its price is its last bid; for a Marhaba car, its sale is over and its result not known.
   * Absent from the snapshot.
   */
  status?: 'open' | 'closed';
  /** Marhaba, Al Qaryah, Copart, Gulf Cars Auction: the live sale the car goes to. Its `endsAt` is the sale's start. */
  sale?: HallSale;
  /** Marhaba, Al Qaryah, PLC Auction, Copart, Gulf Cars Auction: the damage and the state the house declares, as written ("Front End",
   *  "RUN & DRIVE"). */
  declared?: { damage: string[]; state: string[] };
  /** Al Wataneya, PLC Auction: its sale. Its `endsAt` is when bids close; its price is its highest bid, null before the first. */
  tender?: Tender;
  /** PLC Auction, Gulf Cars Auction: the house's own name for the car ("41-12345678"); PLC Auction: the house that sells it ("Copart"). */
  ref?: string;
  from?: string;
  /** PLC Auction, in the extension only: the car is on the site as another house's lot, under this key. */
  same?: string;
  /** PLC Auction, in the extension only: sold at a fixed price, which is its price here. No auction. */
  fixed?: true;
  /** Emirates Auction, once closed: the car has been for sale again since, under another number (recent.ts backForSale). */
  again?: true;
  /** Al Qaryah, while its sale is not over: its page was read before the addresses of its photos were taken there (toReread). */
  reread?: true;
  /** How cars like it sold lately on the resale sites, and its usual price at auction without them (recent.ts): absent when none
   *  did, or when it is no running car. */
  recent?: RecentSales;
  /** The cars like it that went through an auction lately (recent.ts). The server gives them with the car's details alone. */
  past?: PastSales;
}

/** The live sales to come of a house (Marhaba, Al Qaryah, Copart, Gulf Cars Auction), with the cars each has. */
export interface HallSales {
  name: string;
  /** When the house was last read. */
  at: string | null;
  /** Its cars on the site whose sale is not over. */
  cars: number;
  /**
   * The sales to come and under way. `cars`: in the sale, as its house says (Marhaba, Gulf Cars Auction); `shown`: those Raynlens shows
   * (cars, with a known sale); `usual`: its calendar gives its day alone, `at` is then the hour the house usually starts; `planned`: one its
   * calendar shows ahead of time (Marhaba), without a number nor a car yet: `id` is then not the house's; `yard`: its number there, which the
   * page of its live sale goes by, once the calendar gave it (Copart).
   */
  sales: { id: number; at: string; endsAt: string | null; branch: string | null; cars: number | null; shown: number; usual?: true; planned?: true; yard?: number }[];
}

/** The online sales of Al Wataneya, or of PLC Auction: the vehicles on offer, and when their bids close. */
export interface TenderSales {
  name: string;
  /** When the house was last read. */
  at: string | null;
  /** Vehicles on offer, of every kind (cars, motorbikes, buses, trucks). */
  open: number;
  /** The cars on offer the site shows. */
  cars: number;
  /** The closing times to come, with the cars shown closing then. */
  closes: { at: string; cars: number }[];
}

export interface Snapshot {
  at: string;
  /** Open vehicle lots, cars among them (the others are motorbikes, buses, trucks, machines and boats). */
  auction: { name: 'Emirates Auction'; open: number; cars: number; withDetails: number };
  /** Marhaba Auctions, when it was read. */
  marhaba?: HallSales;
  /** Al Wataneya Auctions, when it was read. */
  wataneya?: TenderSales;
  /** Al Qaryah Auctions, once some of its cars were read. */
  alqaryah?: HallSales;
  /** PLC Auction, once some of its cars were read. */
  plc?: TenderSales;
  /** Copart, once some of its cars were read. */
  copart?: HallSales;
  /** Gulf Cars Auction, when it was read. */
  gulf?: HallSales;
  resale: { name: string; listed: number }[];
  photoSheets: PhotoSheets;
  lots: SnapshotLot[];
  /** The repair prices the repairs come from, with their sources: the method page shows them. */
  repairPrices: RepairPrices;
  /** The recent sales the lots are compared with (recent.ts), in all: the method page says how many. */
  recentTotals?: RecentIndex['totals'];
  /** Served by the Raynlens server: the number of the last change these data include, to follow the next ones. */
  live?: { run: string; seq: number; since: string };
}

export const detailOf = (l: LotRow): LotDetail | null => (l.detail ? (JSON.parse(l.detail) as LotDetail) : null);

/**
 * What stays of a lot's page once the lot has left the site: what its result (recent.ts) and its repairs (repairBookOf) are
 * read from, and the photos it is shown with (eaPhotos). Its fees, its conditions, its terms and its other photos, most of the
 * room a page takes, serve only while the lot is shown.
 */
export function lightDetail(d: LotDetail, id: number, listed: string | null): LotDetail {
  const shown = new Set(eaPhotos(id, listed, d.photos).map((p) => mediaOf(p.url)));
  return {
    ...d,
    photos: d.photos.filter((p) => shown.has(mediaOf(p.url))),
    conditions: [],
    fees: { admin: [], loading: null, possession: null, latePerDay: null },
    terms: null,
    light: true,
  };
}

export interface RepairPrices {
  /** Tyres older than this, from their date of manufacture, are replaced. */
  tyreLifeYears: number;
  /** Each repair's; `other`: one the technical inspection does not ask for, not counted in a car's costs. */
  prices: Record<RepairOp, RepairPrice & { other?: true }>;
  /** Inspected cars the typical repairs of lots without a report come from. */
  inspected: number;
  /** The cars whose photos were looked at; absent when none were. */
  seen?: number;
}

/** The inspection reports, what the cars' photos show, and what inspected cars need, for the lots without a report. */
export interface RepairBook {
  reports: Map<number, Report>;
  /** What was seen in the photos of a car (sight.ts), by its key on the site: an Emirates Auction lot's number, or `mh-<id>` and so on. */
  sights: { get(key: string): Sight | undefined };
  typical: TypicalRepairs;
  /** How often what an inspector could not try needs work, by the cars where it was tried. */
  untried: Untried;
  inspected: number;
  /** What a car whose damage is not known yet is counted with, at each house that declares its cars' (withDamage): the cars of the house
   *  whose damage is known, and what they need. */
  unread: Partial<Record<House, { cars: number; typical: TypicalRepairs }>>;
}

/** The usual repairs are worked out again once this share more cars were inspected: each report would else move by a few
 *  dirhams the cost of a thousand cars that have none. */
const SETTLED = 0.03;

/**
 * The repair book from the reports read and the lots they belong to; `before`: the one it replaces. The typical repairs come
 * from the cars a resale value applies to only: a wreck sold for parts says nothing of what a running car needs.
 */
export function repairBookOf(reports: Map<number, Report>, reported: LotRow[], before?: RepairBook): RepairBook {
  const cars = reported.flatMap((l) => {
    const report = reports.get(l.id);
    if (!report) return [];
    const d = detailOf(l);
    const car = { make: l.make, model: l.model, body: d?.bodyType ?? null, year: l.year };
    if (!isCar({ body: car.body, title: l.title, make: l.make, model: l.model })) return [];
    const { risks } = readFindings(report);
    const lot = { make: l.make, model: l.model, year: l.year, km: l.odometer_km, specs: null, title: l.title, flags: JSON.parse(l.flags) as string[], notes: d?.notes ?? [], defects: d?.defects ?? [], risks };
    return notComparable(lot) ? [] : [{ report, car, noKey: hasNoKey(d) }];
  });
  if (before && Math.abs(cars.length - before.inspected) <= before.inspected * SETTLED) return { ...before, reports };
  const untried = untriedOf(cars.map((c) => readFindings(c.report)));
  const samples = cars.map(({ report, car, noKey }) => sampleOf(report, car, untried, noKey));
  return { reports, sights: before?.sights ?? new Map(), typical: typicalRepairs(samples), untried, inspected: samples.length, unread: {} };
}

/** The damage a house declares is told by the cars seen these last days; and what they need, worked out again once this share more of
 *  them are known: during a sale one is read every minute, and each would move a little the amounts of hundreds of others. */
const KNOWN_DAYS = 90;
const KNOWN_MOVED = 0.1;

/**
 * The book with the damage the cars of Al Qaryah, Copart, PLC Auction and Gulf Cars Auction are known to have. Their lists do not say it, or
 * not always: a car whose own page or sheet was not read yet, or whose house says that it does not know, is counted with those of its house
 * (repairsWithout). Copart's total losses are left out: what such a car takes is told by its value. Worked out again when the typical
 * repairs are. `before`: the book it replaces.
 */
export function withDamage(book: RepairBook, store: Pick<Store, 'aqShownCars' | 'cpShownCars' | 'plShownCars' | 'gcShownCars'>, now: number, before?: RepairBook): RepairBook {
  const from = new Date(now - KNOWN_DAYS * DAY_MS).toISOString();
  const unread: RepairBook['unread'] = {};
  const read = (house: House, cars: { make: string | null; model: string | null; body: string | null; damage: string[] | null }[]) => {
    const said = new Map<string, HouseDamage>();
    let known = 0;
    for (const { make, model, body, damage } of cars) {
      if (!damage || !isCar({ body, title: [make, model].filter(Boolean).join(' '), make, model })) continue;
      const key = damage.join('\n').toUpperCase();
      const same = said.get(key);
      if (same) same.cars += 1;
      else said.set(key, { damage, cars: 1 });
      known += 1;
    }
    const was = before?.typical === book.typical ? before.unread[house] : undefined;
    if (was && Math.abs(known - was.cars) <= was.cars * KNOWN_MOVED) unread[house] = was;
    else if (known >= TYPICAL_MIN) unread[house] = { cars: known, typical: houseRepairs([...said.values()], book.typical) };
  };
  read('aq', store.aqShownCars(from).map((c) => ({ ...c, damage: c.damage && aqTold(c).damage })));
  read('cp', store.cpShownCars(from).filter((c) => !isTotalled(c) && !CP_PARTS.test(c.note ?? '')));
  read('pl', store.plShownCars(from));
  read('gc', store.gcShownCars(from));
  return { ...book, unread };
}

const TABLE = Object.fromEntries(
  Object.entries(PRICES).map(([op, p]) => [op, OTHERS.has(op as RepairOp) ? { ...p, other: true as const } : p]),
) as RepairPrices['prices'];
export const repairPricesOf = (book: RepairBook): RepairPrices => ({ tyreLifeYears: TYRE_LIFE_YEARS, prices: TABLE, inspected: book.inspected });

const NO_BOOK: RepairBook = { reports: new Map(), sights: new Map(), typical: () => null, untried: {}, inspected: 0, unread: {} };

/** Its photos tell what is wrong with a car whose house has not said it, or not yet: they show a hit, or the car all around. */
const tells = (s: Sight | null | undefined): boolean => !!s && (s.hits.length > 0 || showsAll(s));

/** Its page says that the car is sold without a key. */
const hasNoKey = (d: Pick<LotDetail, 'keys'> | null): boolean => /\bno\s+keys?\b/i.test(d?.keys ?? '');

/**
 * The repairs of a car without a report: what is known of it (`declared`: the damage its house declares, a missing key), and
 * what inspected cars of its age usually need besides. A car hit all over takes at least what a total loss does. `value`: what
 * it is worth once repaired. `unread`: its house, when that one declares its cars' damage and this car's is not known yet: it is then
 * counted as the others of the house are. `sight`: what its photos show, which tells of some of those usual needs.
 */
function repairsWithout(
  declared: Pick<Declared, 'repairs' | 'heavy' | 'wreck' | 'drives' | 'hard'>,
  year: number | null,
  book: RepairBook,
  now: Date,
  value: number | null,
  sight: Sight | null = null,
  unread: House | null = null,
): Repairs | null {
  // No price covers its damage: nothing is counted, and the site says why.
  if (declared.heavy.length) {
    const { other: _, ...rest } = declared.repairs;
    return { ...rest, cost: 0, low: 0, high: 0, lines: [] };
  }
  const house = unread ? book.unread[unread]?.typical : undefined;
  const besides = (own: Repairs) => withUsual(own, house ?? book.typical, { year }, now.getUTCFullYear(), declared.drives, sight);
  const all = besides(declared.repairs);
  if (declared.wreck) return totalLoss(all ?? declared.repairs, value);
  if (!all) return null;
  const hard = declared.hard ? besides(declared.hard)?.cost : undefined;
  return { ...all, ...(unread ? { unread: house ? ('house' as const) : ('age' as const) } : {}), ...(hard !== undefined ? { ifHard: hard } : {}) };
}

/** The value of a car whose damage is not known yet: never a firm one. */
const unsure = (r: ResaleValue): ResaleValue => (r.conf === null ? r : { ...r, conf: 'low' });

/** The lot as the site reads it, without its photo; null when it is not a car (motorbikes, buses, trucks, machines, boats). */
export function lotView(l: LotRow, index: ListingIndex, book: RepairBook = NO_BOOK, now = new Date()): Omit<SnapshotLot, 'photo'> | null {
  const d = detailOf(l);
  if (!isCar({ body: d?.bodyType ?? null, title: l.title, make: l.make, model: l.model, seats: d?.seats })) return null;
  const report = book.reports.get(l.id);
  const car = { make: l.make, model: l.model, body: d?.bodyType ?? null, year: l.year };
  // A lot whose page links no report, or one not read yet, gets the repairs of inspected cars like it.
  const noKey = hasNoKey(d);
  const sight = book.sights.get(String(l.id)) ?? null;
  const shown = damageRepairs([], [], car, { noKey, sight });
  const repairs = report ? repairsOf(report, car, book.untried, noKey, sight) : repairsWithout(shown, l.year, book, now, null, sight);
  const flags = [...new Set([...(JSON.parse(l.flags) as string[]), ...hitFlags([], shown)])];
  const notes = d?.notes ?? [];
  const defects = [...(d?.defects ?? []), ...shown.heavy];
  const features = d?.options ?? [];
  const specs = specsOf(l.specs, notes, features);
  const yard = d?.yard?.name ?? null;
  return {
    id: l.id,
    house: 'ea',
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

/**
 * AED: what a lot's buyers offer for it so far, before its sale or in its hall. Null while nobody bid, as far as that is known: its price
 * is then the one its house starts at, or the one its seller asks.
 */
export function offerOf({ house, price, bids, sale, tender }: Pick<SnapshotLot, 'house' | 'price' | 'bids' | 'sale' | 'tender'>): number | null {
  if (!sale) return tender || bids > 0 ? price : null;
  const seen = { bid: sale.bid ?? null, start: sale.start, green: sale.green ?? null };
  return Math.max(sale.prebid ?? 0, isUnbid(house, seen) ? 0 : (seen.bid ?? 0)) || null;
}

/** A lot's view once its buyers had their say (compare.ts outbid): the same one when they leave its value as it is. */
export function heard<T extends Pick<SnapshotLot, 'house' | 'price' | 'bids' | 'sale' | 'tender' | 'resale'>>(view: T): T {
  const resale = outbid(view.resale, offerOf(view));
  return resale === view.resale ? view : { ...view, resale };
}

// ---------------------------------------------------------------- Marhaba

/** Marhaba's terms (its site): no buyer's commission published, 5 % VAT on the price; storage from the 11th day, 25 AED a day. */
export const MH_FEES: Fees = { admin: [], loading: null, possession: null, latePerDay: 25 };
/** A refundable deposit of 4,000 AED (the red paddle) to bid on up to four cars, or up to 100,000 AED in all. */
export const MH_DEPOSIT = { percent: 0, min: 4000, max: 4000 };
/** "To be Sold As Is Where Is", as Emirates Auction words the same condition (Marhaba's terms say "as is, where is"). */
const AS_IS = 'To be Sold As Is Where Is';
/** The house alone delivers the car, as Emirates Auction words it. */
const OWN_RECOVERY = 'The vehicle will be delivered by the company recovery only according to the set prices.';
/** The car's page says a buyer's fee applies; Marhaba does not publish its amount. */
export const BUYER_FEE = 'Buyer fee applies (amount not published)';
const KM_PER_MILE = 1.609344;
const positive = (n: number | null) => (n !== null && n > 0 ? n : null);

/** Words that are words, not codes, among those of three letters or less. */
const SHORT_WORDS = new Set(['KIA', 'FIT', 'VAN', 'CAB', 'BUS', 'ONE', 'NEW', 'FE', 'DE', 'LA', 'ST', 'OF', 'AND', 'GAS', 'RED', 'TAN', 'ABU']);
/** Makes written their own way. */
const MAKES: Record<string, string> = { 'MERCEDES-BENZ': 'Mercedes-Benz', MERCEDES: 'Mercedes-Benz', 'ROLLS ROYCE': 'Rolls-Royce', 'ROLLS-ROYCE': 'Rolls-Royce', MINI: 'Mini', RAM: 'Ram' };

/**
 * Words as people write them: "LAND CRUISER" → "Land Cruiser". Codes keep their capitals: words with a digit, of two
 * letters, or of three that are not words ("RX 450H", "GMC", "GLE"); "GT-LINE" → "GT-Line".
 */
export function nameCase(s: string | null): string | null {
  if (!s) return null;
  const upper = s.trim().toUpperCase();
  if (MAKES[upper]) return MAKES[upper] ?? null;
  const part = (w: string) => {
    if (!w) return w;
    if (/\d/.test(w) || (w.length <= 3 && !SHORT_WORDS.has(w))) return w;
    return w[0] + w.slice(1).toLowerCase();
  };
  return upper
    .split(/(\s+|-|\/)/)
    .map((w) => (/^(\s+|-|\/)$/.test(w) ? w : part(w)))
    .join('');
}

/** GCC, US, or another import, from the specs Marhaba writes (AMERICAN, CANADIAN, GCC…). */
export function mhSpecs(spec: string | null): Specs {
  if (!spec) return null;
  if (/\bgcc\b/i.test(spec)) return 'gcc';
  if (/americ|\busa?\b|united states/i.test(spec)) return 'us';
  return 'imported';
}

const ORIGINS: [RegExp, string][] = [
  [/americ|\busa?\b/i, 'USA'],
  [/canad/i, 'Canada'],
  [/japan/i, 'Japan'],
  [/korea/i, 'Korea'],
  [/europ/i, 'Europe'],
  [/chin/i, 'China'],
];
const originOf = (spec: string | null) => (!spec || /\bgcc\b/i.test(spec) ? null : (ORIGINS.find(([re]) => re.test(spec))?.[1] ?? nameCase(spec)));

/** The cars known by a source: compare.ts carKey. */
interface Names {
  has(key: string): boolean;
}

/** Words that make a model another vehicle: a "Patrol Pickup" is no Patrol (an SUV), a "Hiace Cargo" no Hiace bus. */
const BODY_WORDS = /^(pick-?up|pick|up|cab|chassis|van|cargo|bus|truck)$/i;
/** Models that are pickups whatever follows: a "Navara Pickup" is a Navara. */
const PICKUPS = /^(hilux|navara|ranger|d-?max|l200|triton|tacoma|tundra|frontier|wingle|silverado|sierra|f-?150|amarok|bt-?50|colorado|canyon|gladiator|ram)$/i;

/**
 * The model resale sites know: a "K5 GT-Line" is valued as a K5 when only K5s are for sale, or when an average price is
 * known for the K5 only; when neither knows it, as the republished ads name it. A word that names another vehicle is kept (a
 * "Patrol Pickup" is not valued as a Patrol), unless the model is a pickup by itself. The year tells a car known under
 * another name from a given year (compare.ts carKey: a Rogue from 2014 is an X-Trail).
 */
export function modelFor(
  index: { exact: Names; averages?: Names; republished?: Names },
  make: string | null,
  model: string | null,
  year: number | null = null,
): string | null {
  if (!make || !model) return model;
  const words = model.split(/\s+/);
  const among = (known: (k: string) => boolean | undefined): string | null => {
    for (let n = words.length; n >= 1; n--) {
      const m = words.slice(0, n).join(' ');
      if (words.slice(n).some((w) => BODY_WORDS.test(w)) && !PICKUPS.test(m)) break;
      const k = carKey(make, m, year);
      if (k && known(k)) return m;
    }
    return null;
  };
  return among((k) => index.exact.has(k) || index.averages?.has(k)) ?? among((k) => index.republished?.has(k)) ?? model;
}

/** The second damage most of Marhaba's cars declare, in its words, and what says that it is the main one already. */
const MH_LIGHT_DAMAGE = 'Minor Dent/Scratches';
const LIGHT = /\bminor\b|\bdents?\b|\bscratch/i;
/** What its declared damage, or its photos, say of a car: that it had an accident, and that it was hit all over. */
const hitFlags = (damage: string[], { wreck, hit }: Pick<Declared, 'wreck' | 'hit'>, old = false): string[] =>
  hit || damage.some((d) => COLLISION.test(d) || (old && REPAIRED.test(d))) ? ['accident', ...(wreck ? ['wreck'] : [])] : [];

/** What a house calls a vehicle, as the site names it, and whether it is a car, the only kind the site shows. */
function called(c: { make: string | null; model: string | null; year: number | null; body: string | null }) {
  const make = nameCase(c.make);
  const model = nameCase(c.model);
  const title = [c.year, make, model].filter((x) => x !== null && x !== '').join(' ');
  const body = bodyOf({ body: nameCase(c.body), title, make, model });
  return { make, model, title, body, isOne: isCar({ body, title, make, model }) };
}

/** Vehicles in words for the log: their name and their body, counted. */
function namesOf(all: { make: string | null; model: string | null; body: string | null }[]): string {
  const its = new Map<string, number>();
  for (const c of all) {
    const what = `${[c.make, c.model].filter(Boolean).join(' ').slice(0, 40)} (${(c.body ?? 'no body').toLowerCase().slice(0, 30)})`;
    its.set(what, (its.get(what) ?? 0) + 1);
  }
  return [...its].map(([what, n]) => `${n} ${what}`).join('; ');
}

/** A Marhaba car's own facts, as the site shows them, and what the damage it declares, or its photos show (`sight`), needs; null when it
 *  is not a car. */
export function mhFacts(c: MhCar, sight: Sight | null = null) {
  const { make, model, title, body, isOne } = called(c);
  if (!isOne) return null;
  // The lists give a car's main damage alone. Most pages declare a second one, light dents nearly always: a car known by the
  // lists only counts them too, as not declared, and its repairs come far closer to what its page would say.
  const usual = c.listed && c.damage.length === 1 && !LIGHT.test(c.damage[0]!) ? [MH_LIGHT_DAMAGE] : [];
  const declared = damageRepairs(c.damage, c.tags, { make, model, body }, { usual, noKey: c.keys === false, sight });
  return {
    make,
    model,
    year: c.year,
    body,
    title,
    km: c.odometer && c.odometer > 0 && c.unit ? Math.round(c.unit === 'mi' ? c.odometer * KM_PER_MILE : c.odometer) : null,
    specs: mhSpecs(c.spec),
    flags: hitFlags(c.damage, declared),
    declared,
  };
}

/** What the site leaves out of Marhaba's sales to come, being no car (mhFacts), in words for the log. */
export function mhNoCars(store: Pick<Store, 'mhCars'>, now: number): string[] {
  const sales = new Map<number, MhCar[]>();
  for (const c of store.mhCars(dubaiDay(new Date(now)))) if (c.saleId !== null && !called(c).isOne) sales.set(c.saleId, [...(sales.get(c.saleId) ?? []), c]);
  return [...sales].map(([id, its]) => `of those in sale ${id} here, the site leaves out what is no car: ${namesOf(its)}`);
}

/** The same of the other houses that sell in a hall and of those whose cars the extension sends, of what is on offer there. */
export function noCars(store: Pick<Store, 'aqShownCars' | 'cpShownCars' | 'plShownCars' | 'gcShownCars'>, now: number): string[] {
  const from = new Date(now).toISOString();
  return [
    { house: AQ_NAME, all: store.aqShownCars(from) },
    { house: CP_NAME, all: store.cpShownCars(from).map((c) => ({ ...c, ...cpNameOf(c) })) },
    { house: PL_NAME, all: store.plShownCars(from) },
    { house: GC_NAME, all: store.gcShownCars(from) },
  ].flatMap(({ house, all }) => {
    const out = all.filter((c) => !called(c).isOne);
    return out.length ? [`${house}: ${namesOf(out)}`] : [];
  });
}

/**
 * A Marhaba car as the site reads it, without its photo; null when it is not a car, or its sale is not known. Its price
 * is its starting bid, or the highest bid placed online before the sale; its end is the start of its sale. Its repairs
 * come from the damage Marhaba declares, and from what inspected cars of its age need besides; damage no price covers makes it
 * not comparable with running cars. `after`: what the
 * house says of it once its turn is over.
 */
export function mhLotView(
  c: MhCar & { readAt?: string },
  sale: MhSale | null,
  index: ListingIndex,
  book: RepairBook = NO_BOOK,
  now = new Date(),
  passes: HallPass[] = [],
  after: Pick<HallSale, 'left' | 'kept'> = {},
): Omit<SnapshotLot, 'photo'> | null {
  const sight = book.sights.get(`mh-${c.id}`) ?? null;
  const facts = mhFacts(c, sight);
  if (!facts) return null;
  const { make, model, body, title, km, specs, flags, declared } = facts;
  // A car Marhaba has not placed in a sale yet has no time to show: it comes once it is in one.
  if (!sale) return null;
  const at = sale.startsAt ?? (c.saleTime ? dubaiAt(c.saleDay, c.saleTime) : null);
  if (!at) return null;
  const run = sale.runs[String(c.id)];
  const yard = nameCase(run?.yard ?? null);
  const price = Math.max(c.startBid ?? 0, c.prebid ?? 0);
  const { heavy } = declared;
  const resale = resaleValue(
    { make, model: modelFor(index, make, model, c.year), year: c.year, km, specs: specs === 'us' ? 'imported' : specs, title, flags, notes: [], defects: heavy, risks: declared.repairs.risks },
    index,
  );
  return {
    id: c.id,
    house: 'mh',
    title,
    make,
    model,
    year: c.year,
    km,
    specs,
    flags,
    body,
    fuel: nameCase(c.fuel),
    gearbox: nameCase(c.gearbox),
    color: nameCase(c.color),
    keys: c.keys === true ? 'Yes' : c.keys === false ? 'No Keys' : null,
    doors: null,
    seats: null,
    origin: originOf(c.spec),
    notes: [],
    defects: heavy,
    features: [],
    conditions: c.buyerFee ? [AS_IS, BUYER_FEE] : [AS_IS],
    price: price > 0 ? price : null,
    bids: 0,
    step: c.step && c.step > 0 ? c.step : null,
    endsAt: at,
    yard,
    // Its cars wait in its yards of Sharjah; those that stand in Oman are left out (store.ts mhShownCars).
    city: 'sharjah',
    fees: MH_FEES,
    vat: true,
    deposit: MH_DEPOSIT,
    photos: c.photos.length,
    url: c.url,
    report: null,
    // Known by Marhaba's lists alone: its page is not read (marhaba.ts listed).
    detailsAt: c.listed ? null : (c.readAt ?? null),
    resale,
    repairs: repairsWithout(declared, c.year, book, now, resale.value, sight),
    sale: {
      id: sale.id,
      at,
      endsAt: sale.endsAt,
      branch: sale.branch,
      run: run?.run ?? null,
      cars: sale.total,
      start: positive(c.startBid),
      prebid: positive(c.prebid),
      ...(passes.length ? { passes } : {}),
      ...after,
    },
    declared: { damage: c.damage, state: c.tags },
  };
}

/**
 * The earlier sales a Marhaba car was in and came back from, the earliest first: when each began (its sale's start, else noon
 * in Dubai on its day), the car's starting price in it, whether it was sold there, and what was seen of it in its hall. Not those held
 * in Oman, priced in rials; nor those that were not held: taken off, or put on another day.
 */
export function mhPassesOf(c: Pick<MhCar, 'id' | 'saleDay'>, runs: Map<number, MhRun[]>, sales: Map<number, MhSale>, seen: SeenInHall): HallPass[] {
  const held = (r: MhRun) => {
    const sale = r.saleId === null ? undefined : sales.get(r.saleId);
    return !sale || (!sale.abroad && !sale.off && (sale.startsAt === null || dubaiDay(new Date(sale.startsAt)) === r.saleDay));
  };
  return (runs.get(c.id) ?? [])
    .filter((r) => c.saleDay !== null && r.saleDay < c.saleDay && held(r))
    .map((r) => ({
      at: (r.saleId !== null ? sales.get(r.saleId)?.startsAt : null) ?? (dubaiAt(r.saleDay, '12:00') as string),
      start: positive(r.startBid),
      ...(r.sold && { sold: r.sold }),
      ...bidsSeen(seen.get(`${r.saleId}-${c.id}`)),
    }));
}

/** How long a car stays on the site after its sale when nothing says what became of it. */
export const MH_AFTER_DAYS = 30;
const DAY_MS = 86_400_000;

/** What was seen of a house's cars in its halls lately (store.ts hallCars), by sale and car: "1874-12345". */
export type SeenInHall = Map<string, HallCar>;
export const hallSeen = (store: Pick<Store, 'hallCars'>, house: House, now: number, days = MH_AFTER_DAYS): SeenInHall =>
  new Map(store.hallCars(house, new Date(now - (days + 2) * DAY_MS).toISOString()).map((c) => [`${c.sale}-${c.car}`, c]));

/** How far the bids on a car went in the hall, and the light there, as far as anybody saw them. */
export const bidsSeen = (seen: Pick<HallCar, 'bid' | 'green' | 'greenBid'> | undefined): Pick<HallSale, 'bid' | 'green' | 'greenBid'> => ({
  ...(seen?.bid ? { bid: seen.bid } : {}),
  ...(seen && seen.green !== null ? { green: seen.green } : {}),
  ...(seen?.greenBid ? { greenBid: seen.greenBid } : {}),
});

/** A car's sale with what was seen of the car there (server/src/halls.ts): its run number on the block, whatever the run list
 *  said before, its lane, when it came up, since when its turn is over, the last bid on it, and the hall's light. The number its
 *  house gives it is none once it proved wrong, until the house gives another one. */
export const saleSeen = (
  { up: _, done: __, bid: ___, green: ____, greenBid: _____, given: ______, ...sale }: HallSale,
  seen: Pick<HallCar, 'run' | 'up' | 'done' | 'bid' | 'green' | 'greenBid' | 'lane' | 'given'>,
): HallSale => {
  const wrong = seen.run === null && !!seen.given && (sale.run === null || sale.run === seen.given);
  return {
    ...sale,
    run: wrong ? null : (seen.run ?? sale.run),
    ...(wrong ? { given: seen.given! } : {}),
    ...(seen.lane ? { lane: seen.lane } : {}),
    ...(seen.up ? { up: seen.up } : {}),
    ...(seen.done ? { done: seen.done } : {}),
    ...bidsSeen(seen),
  };
};

/** A car's sale, seen to end in its hall at that time (UTC), or not (null). */
export const saleEnded = ({ over: _, ...sale }: HallSale, over: string | null): HallSale => ({ ...sale, ...(over ? { over } : {}) });

/** UTC ms: when a car's sale in the hall is over: as seen there, else when it surely is (mhSaleOver). While its cars still come up,
 *  that is put off (../../server/src/halls.ts). */
export const hallOverAt = (sale: Pick<HallSale, 'at' | 'endsAt' | 'over'>): number => (sale.over ? Date.parse(sale.over) : mhSaleOver(sale, sale.at));
/** The same for the live sale of any house, whatever was seen of its end: Copart's, online only, are shorter. */
export const plannedOver = (house: House | undefined, sale: Pick<HallSale, 'at' | 'endsAt'>): number => (house === 'cp' ? cpOverAt(sale.at) : mhSaleOver(sale, sale.at));
/** And as it was seen there. */
export const saleOverAt = (house: House | undefined, sale: Pick<HallSale, 'at' | 'endsAt' | 'over'>): number =>
  sale.over ? Date.parse(sale.over) : plannedOver(house, sale);

/** The cars of a house, each with what was seen of it in the hall of its sale, and of that sale's end (store.ts hallEnds). */
function withSeen<T extends { view: Omit<SnapshotLot, 'photo'> }>(cars: T[], seen: SeenInHall, ends: Map<number, string>): T[] {
  if (!seen.size && !ends.size) return cars;
  return cars.map((c) => {
    const { sale, id } = c.view;
    if (!sale) return c;
    const s = seen.get(`${sale.id}-${id}`);
    const over = ends.get(sale.id) ?? null;
    return s || over ? { ...c, view: { ...c.view, sale: saleEnded(s ? saleSeen(sale, s) : sale, over) } } : c;
  });
}

/** What Marhaba's cars are read from (store.ts). */
type MhStore = Pick<Store, 'mhShownCars' | 'mhSales' | 'mhRuns' | 'hallCars' | 'hallEnds'>;
/** A Marhaba car with its sale, its earlier ones, and what is known of it once its turn there is over. */
export interface MhAtSale {
  car: MhShownCar;
  sale: MhSale | null;
  passes: HallPass[];
  /** UTC: when its sale starts. */
  at: string;
  /** UTC ms: when its turn is over: as seen in the hall, else with its sale. */
  over: number;
  /** What the house shows of it since: it left its site or its lists, as the cars sold do, or it was still there long after. */
  after: Pick<HallSale, 'left' | 'kept'>;
}
/** A reading of Marhaba's lists that misses so many cars of a sale at once, and more than this share of them, says nothing of each:
 *  the house took the whole sale off its lists. */
const MASS_LEAST = 5;
const MASS_SHARE = 0.5;

/**
 * Marhaba's cars of the sales of the last `days` days, of those under way and of those to come. A car put in a later sale is
 * in that one. A car gone from Marhaba's site before its sale began was withdrawn: it is left out, while one that left since
 * stays among the others of its sale; so is a car of a sale held in Oman, priced in rials, or of one Marhaba has taken off. A car that
 * stands in Oman is in none of them, even in a sale of the UAE (store.ts mhShownCars).
 * `listed`: with the run numbers of the sales' run lists.
 */
export function mhAtSales(store: MhStore, now: number, days: number, listed = false): { cars: MhAtSale[]; seen: SeenInHall; ends: Map<number, string> } {
  const cars = store.mhShownCars(dubaiDay(new Date(now - (days + 1) * DAY_MS)));
  // Each sale's run numbers: its page's first ones, and the rest from its run list, matched with the cars of that sale.
  const sales = new Map<number, MhSale>(
    store.mhSales().map((s) => {
      if (!listed || !s.runRows.length) return [s.id, s];
      const rows = runsOf(s.runRows, cars.filter((c) => c.saleId === s.id));
      const fromList = Object.fromEntries([...rows].map(([id, run]) => [String(id), { run, yard: null }]));
      return [s.id, { ...s, runs: { ...fromList, ...s.runs } }];
    }),
  );
  const runs = store.mhRuns();
  const seen = hallSeen(store, 'mh', now, days);
  const ends = store.hallEnds('mh');
  const found = cars.flatMap((car): MhAtSale[] => {
    const sale = car.saleId === null ? null : (sales.get(car.saleId) ?? null);
    if (sale?.abroad || sale?.off) return [];
    // As mhLotView counts it: the sale's start, else the car's own day and time.
    const at = sale ? (sale.startsAt ?? (car.saleTime ? dubaiAt(car.saleDay, car.saleTime) : null)) : null;
    if (!at) return [];
    if (car.goneAt && car.goneAt < at) return [];
    const end = hallOverAt({ at, endsAt: sale?.endsAt ?? null, over: ends.get(car.saleId ?? 0) });
    if (now - end > days * DAY_MS) return [];
    const done = seen.get(`${car.saleId}-${car.id}`)?.done;
    const over = done ? Date.parse(done) : end;
    const left = now < over ? null : ([car.goneAt, car.leftAt].filter((x): x is string => x !== null).sort()[0] ?? null);
    const kept = car.listedAt !== null && Date.parse(car.listedAt) >= over + KEPT_MS;
    return [{ car, sale, passes: mhPassesOf(car, runs, sales, seen), at, over, after: kept ? { kept } : left ? { left } : {} }];
  });
  // The cars of a sale that left at the same reading.
  const together = new Map<string, number>();
  const key = (c: MhAtSale) => `${c.car.saleId} ${c.after.left}`;
  for (const c of found) if (c.after.left) together.set(key(c), (together.get(key(c)) ?? 0) + 1);
  const whole = (c: MhAtSale) => {
    const n = together.get(key(c)) ?? 0;
    return n >= MASS_LEAST && n > (c.sale?.total ?? found.filter((x) => x.car.saleId === c.car.saleId).length) * MASS_SHARE;
  };
  return { cars: found.map((c) => (c.after.left && whole(c) ? { ...c, after: {} } : c)), seen, ends };
}

/**
 * Marhaba's cars the site shows at `now`, as lots without their photo. A car stays until its sale is over (seen to end in its
 * hall, else past its announced end while it may run on: mhSaleOver), the cars coming up one after another until then, and
 * MH_AFTER_DAYS more, unless it is put in a later sale: the site then says what became of it, as far as its hall and
 * Marhaba's lists tell (outcome.ts). `among`: only these.
 */
export function mhShownLots(
  store: MhStore,
  index: ListingIndex,
  book: RepairBook | undefined,
  now: number,
  among?: Set<number>,
): { car: MhShownCar; view: Omit<SnapshotLot, 'photo'> }[] {
  const { cars, seen, ends } = mhAtSales(store, now, MH_AFTER_DAYS, true);
  const shown = cars.flatMap(({ car, sale, passes, after }) => {
    const view = among && !among.has(car.id) ? null : mhLotView(car, sale, index, book, new Date(now), passes, after);
    return view ? [{ car, view }] : [];
  });
  return withSeen(shown, seen, ends);
}

/** A house's live sales to come and under way at `now`, in the UAE, with the number of their cars the site shows. One of which only the hour
 *  is known, neither its country, its place nor any car, is not told: it may be held anywhere. */
export function hallSalesOf(sales: MhSale[], lots: Pick<SnapshotLot, 'sale'>[], at: string | null, now: number, name = MH_NAME, overAt = hallOverAt): HallSales {
  const notOver = (s: Pick<HallSale, 'at' | 'endsAt' | 'over'>) => overAt(s) > now;
  const shown = new Map<number, number>();
  const ends = new Map<number, string>();
  for (const { sale: s } of lots) {
    if (!s) continue;
    shown.set(s.id, (shown.get(s.id) ?? 0) + 1);
    if (s.over) ends.set(s.id, s.over);
  }
  const today = dubaiAt(dubaiDay(new Date(now)), '00:00') as string;
  return {
    name,
    at,
    cars: lots.filter((l) => l.sale && notOver(l.sale)).length,
    sales: sales
      .filter((s) => !s.abroad && !s.off && s.startsAt && !(s.abroad === null && !s.branch && !s.total && !shown.has(s.id)) && (today <= s.startsAt || notOver({ at: s.startsAt, endsAt: s.endsAt, over: ends.get(s.id) })))
      .map((s) => ({ id: s.id, at: s.startsAt as string, endsAt: s.endsAt, branch: s.branch, cars: s.total, shown: shown.get(s.id) ?? 0 })),
  };
}

/** Marhaba's sales to come and under way at `now`: those that have their number, then those its calendar shows until then. */
export function mhSalesOf(store: Pick<Store, 'mhSales' | 'lastMhPullAt' | 'meta'>, lots: Pick<SnapshotLot, 'sale'>[], now: number): HallSales {
  const sales = store.mhSales();
  const said = hallSalesOf(sales, lots, store.lastMhPullAt(), now);
  return { ...said, sales: [...said.sales, ...plannedOf(planIn(store), sales, now)] };
}

// ---------------------------------------------------------------- Al Qaryah

/**
 * Al Qaryah's terms (its site): no commission published for the buyer, 5 % VAT on the price; storage from the sixth day, 35
 * AED a day in one version of its terms and 50 in another: the higher one is kept.
 */
export const AQ_FEES: Fees = { admin: [], loading: null, possession: null, latePerDay: 50 };
/** Its terms name "document fees" the buyer pays, without their amount. */
export const DOC_FEE = 'Document fees apply (amount not published)';
/** Where the start of a sale stands when it is not known (HallSale undated): the car then stays on sale. */
const UNDATED_MS = 30 * 86_400_000;
/** A sale of Al Qaryah by its day in Dubai: it holds one a day at most, and gives them no number. 20261223. */
export const aqSaleId = (at: string): number => Number(dubaiDay(new Date(at)).replaceAll('-', ''));
/** UTC ms: when its sale that starts then is over, `ends` as its hall says (store.ts hallEnds). */
export const aqOverAt = (at: string, ends: Map<number, string>): number => hallOverAt({ at, endsAt: null, over: ends.get(aqSaleId(at)) });

/** A car of Al Qaryah's own facts, as the site shows them, and what the damage its page declares (a card tells none), or its photo shows
 *  (`sight`), needs; null when it is not a car. `told`: what the page says, each word as what it is. */
export function aqFacts(c: AqCar, sight: Sight | null = null) {
  const { make, model, title, body, isOne } = called(c);
  if (!isOne) return null;
  const told = aqTold(c);
  const declared = damageRepairs(told.damage, c.state, { make, model, body }, { noKey: c.keys === false, sight });
  return {
    make,
    model,
    year: c.year,
    body,
    title,
    km: c.odometer && c.unit ? Math.round(c.unit === 'mi' ? c.odometer * KM_PER_MILE : c.odometer) : null,
    specs: told.specs,
    // Damage repaired already ("REPAIRED IN UAE") is no repair to count, but the car's history all the same.
    flags: [...hitFlags(told.damage, declared, true), ...(told.wrong ? ['wrong_odometer'] : [])],
    declared,
    told,
  };
}

/**
 * A car of Al Qaryah as the extension read it, valued as Marhaba's are; null when it is not a car. Its price is its starting
 * price, or the highest bid placed online before the sale. Its page declares the damage, which gives its repairs with what
 * inspected cars of its age need besides; read on a card only, it is counted as the cars of the house whose page was read are.
 *
 * Few of its pages say where a car comes from ("KOREAN SPECS"), and all give the meter in miles, as an imported car's is. Where
 * nothing else is said, Raynlens takes their word: the car is valued as an imported one, which sells for less, but not shown as
 * one (its `specs` stay unknown). Where the page is wrong, the value errs on the low side.
 */
export function aqLotView(
  c: AqCar & { pageAt?: string | null },
  index: ListingIndex,
  book: RepairBook = NO_BOOK,
  now = new Date(),
  passes: HallPass[] = [],
): Omit<SnapshotLot, 'photo'> | null {
  const sight = book.sights.get(`aq-${c.lot}`) ?? null;
  const facts = aqFacts(c, sight);
  if (!facts) return null;
  const { make, model, body, title, km, specs, flags, declared, told } = facts;
  const valuedAs = specs === 'us' ? 'imported' : (specs ?? (c.unit === 'mi' ? 'imported' : null));
  const price = Math.max(c.start ?? 0, c.prebid ?? 0);
  const at = c.sale?.at ?? new Date(now.getTime() + UNDATED_MS).toISOString();
  const place = c.sale?.place ?? null;
  const { heavy } = declared;
  const unread = c.damage === null && !tells(sight);
  const value = resaleValue(
    { make, model: modelFor(index, make, model, c.year), year: c.year, km, specs: valuedAs, title, flags, notes: [], defects: heavy, risks: declared.repairs.risks },
    index,
    now,
  );
  const resale = unread ? unsure(value) : value;
  return {
    id: c.lot,
    house: 'aq',
    title,
    make,
    model,
    year: c.year,
    km,
    specs,
    flags,
    body,
    fuel: nameCase(c.fuel),
    gearbox: nameCase(c.gearbox),
    color: nameCase(c.color),
    keys: c.keys === true ? 'Yes' : c.keys === false ? 'No Keys' : null,
    doors: null,
    seats: null,
    origin: null,
    notes: [],
    defects: heavy,
    features: [],
    conditions: [AS_IS, DOC_FEE],
    price: price > 0 ? price : null,
    bids: 0,
    step: null,
    endsAt: at,
    yard: place,
    // Both of its yards are there: Industrial Area 2 and Al Sajaa.
    city: 'sharjah',
    fees: AQ_FEES,
    vat: true,
    deposit: null,
    photos: c.photos,
    url: c.url ?? AQ_LIST,
    report: null,
    detailsAt: c.damage ? (c.pageAt ?? now.toISOString()) : null,
    resale,
    repairs: repairsWithout(declared, c.year, book, now, resale.value, sight, unread ? 'aq' : null),
    sale: {
      id: c.sale ? aqSaleId(at) : 0,
      at,
      endsAt: null,
      branch: place,
      run: c.run,
      ...(c.lane ? { lane: c.lane } : {}),
      cars: null,
      start: c.start,
      prebid: c.prebid,
      ...(passes.length ? { passes } : {}),
      ...(c.sale ? {} : { undated: true as const }),
    },
    declared: { damage: told.damage, state: told.state },
  };
}

/** The earlier sales a car of Al Qaryah was in, and came back from not sold, the earliest first, with what was seen of it there. */
export const aqPassesOf = (c: AqCar, runs: Map<number, AqRun[]>, seen: SeenInHall): HallPass[] =>
  (runs.get(c.lot) ?? []).filter((r) => c.sale !== null && r.at < c.sale.at).map((r) => ({ ...r, ...bidsSeen(seen.get(`${aqSaleId(r.at)}-${c.lot}`)) }));

/** So many pages of cars with several photos, at least, tell whether they give the addresses of more than one. */
const PAGES_TRIED = 5;
/** Tells a car of Al Qaryah whose page is worth reading once more: it was before the addresses of its photos were taken there (AqCar.views). None
 *  is when the pages read since mostly give the address of a single one. */
function toReread(cars: AqCar[]): (c: AqCar) => boolean {
  const tried = cars.filter((c) => c.views && c.photos > 1);
  const several = tried.filter((c) => c.views!.length > 1);
  return tried.length < PAGES_TRIED || several.length * 2 >= tried.length ? (c) => c.damage !== null && c.photos > 1 && !c.views : () => false;
}

/**
 * The cars of Al Qaryah the site shows at `now`, as lots without their photo: those whose sale is known, from the first
 * page that says it until MH_AFTER_DAYS after that sale, as Marhaba's are. Nothing says which were sold. `among`: only
 * these lots.
 */
export function aqShownLots(
  store: Pick<Store, 'aqShownCars' | 'aqRuns' | 'hallCars' | 'hallEnds'>,
  index: ListingIndex,
  book: RepairBook,
  now: number,
  among?: Set<number>,
): { car: AqKept; view: Omit<SnapshotLot, 'photo'> }[] {
  const runs = store.aqRuns();
  const seen = hallSeen(store, 'aq', now);
  const cars = store.aqShownCars(new Date(now - (MH_AFTER_DAYS + 1) * DAY_MS).toISOString());
  const again = toReread(cars);
  const shown = cars.flatMap((c) => {
    if (!c.sale || (among && !among.has(c.lot)) || now - mhSaleOver(null, c.sale.at) > MH_AFTER_DAYS * DAY_MS) return [];
    const view = aqLotView(c, index, book, new Date(now), aqPassesOf(c, runs, seen));
    return view ? [{ car: c, view: again(c) && now < mhSaleOver(null, c.sale.at) ? { ...view, reread: true as const } : view }] : [];
  });
  return withSeen(shown, seen, store.hallEnds('aq'));
}

/**
 * Al Qaryah's sales to come and under way at `now`: those of the cars read, whose pages say when they start, then those its
 * calendar announces (`days`) and none of whose cars is known yet. Undefined before the first of either.
 */
export function aqSalesOf(lots: Pick<SnapshotLot, 'sale'>[], at: string | null, now: number, days: AqDay[] = []): HallSales | undefined {
  if (!at && !days.length) return undefined;
  const sales = new Map<number, MhSale>();
  const add = (id: number, startsAt: string | null, branch: string | null) => sales.set(id, { id, startsAt, endsAt: null, branch, total: null, runs: {} });
  for (const { sale } of lots) if (sale && !sales.has(sale.id)) add(sale.id, sale.at, sale.branch);
  const usual = new Set<number>();
  for (const { day, place, time } of days) {
    const id = Number(day.replaceAll('-', ''));
    if (sales.has(id)) continue;
    add(id, dubaiAt(day, time ?? AQ_HOUR), place);
    if (!time) usual.add(id);
  }
  const all = hallSalesOf([...sales.values()].sort((a, b) => a.id - b.id), lots, at, now, AQ_NAME);
  return { ...all, sales: all.sales.map((s) => (usual.has(s.id) ? { ...s, usual: true as const } : s)) };
}

// ---------------------------------------------------------------- Al Wataneya

/**
 * Al Wataneya's terms (its site): an administrative fee on top of the price, before 5 % VAT (200 AED a motorbike, 750 a
 * light vehicle, 1,000 a heavy one or a bus), 5 % VAT on the price unless the vehicle's page says "No tax", and 100 AED a
 * day paid late (the price is due within 48 hours).
 */
export const AW_LIGHT_FEE = 750;
export const awFees = (buyerFee: number | null): Fees => ({
  admin: [{ min: 0, max: null, fee: buyerFee ?? AW_LIGHT_FEE, percent: null }],
  loading: null,
  possession: null,
  latePerDay: 100,
});
/** The deposit to bid: 5,000 AED up to 100,000; 7,500 up to 150,000; 10,000 up to 200,000; 50,000 above. */
export const AW_DEPOSIT = {
  percent: 0,
  min: 5000,
  max: 50_000,
  tiers: [
    { upTo: 100_000, deposit: 5000 },
    { upTo: 150_000, deposit: 7500 },
    { upTo: 200_000, deposit: 10_000 },
    { upTo: null, deposit: 50_000 },
  ],
};
/** Every award waits for Al Wataneya's approval, as Emirates Auction words that condition. */
const APPROVAL = "Conditional on provider's approval";

/** An Al Wataneya vehicle's own facts, as the site shows them; null when it is not a car (isAwCar). */
export function awFacts({ listed: l, data: d, report }: Pick<AwShownCar, 'listed' | 'data' | 'report'>) {
  if (!isAwCar(l, d)) return null;
  const make = nameCase(l.make);
  const model = nameCase(l.model);
  return {
    make,
    model,
    year: l.year,
    body: awBody(nameCase(d?.body ?? null)),
    title: [l.year, make, model].filter((x) => x !== null && x !== '').join(' '),
    km: d?.km ?? l.km ?? report?.km ?? null,
    // GCC or imported, when its report says; Al Wataneya's own field is most often empty.
    specs: (report?.gcc === true || /\bgcc\b/i.test(d?.spec ?? '') ? 'gcc' : report?.gcc === false ? 'imported' : null) as 'gcc' | 'imported' | null,
  };
}

/**
 * An Al Wataneya vehicle as the site reads it, without its photo; null when it is not a car. Its price is its highest
 * bid (its last one once its close is read), null before the first: the lowest bid its sale accepts is nobody's, and
 * stays in "tender". Its repairs come from its Tasjeel report when Al Wataneya published one, else typical of inspected
 * cars like it.
 */
export function awLotView(c: AwShownCar, index: ListingIndex, book: RepairBook = NO_BOOK, now = new Date()): Omit<SnapshotLot, 'photo'> | null {
  const { listed: l, data: d, report } = c;
  const facts = awFacts(c);
  if (!facts) return null;
  const { make, model, body, title, km, specs } = facts;
  const sight = book.sights.get(`aw-${l.lot}`) ?? null;
  const shown = damageRepairs([], [], facts, { sight });
  const repairs = report ? repairsOf(report, facts, book.untried, false, sight) : repairsWithout(shown, l.year, book, now, null, sight);
  const flags = hitFlags([], shown);
  const yard = l.yard;
  const closed = c.status === 'closed' || (l.endsAt !== null && Date.parse(l.endsAt) <= now.getTime());
  const bid = awBidOf(c);
  return {
    id: l.lot,
    house: 'aw',
    title,
    make,
    model,
    year: l.year,
    km,
    specs,
    flags,
    body,
    fuel: nameCase(d?.fuel ?? null),
    gearbox: nameCase(d?.gearbox ?? null),
    color: nameCase(d?.color ?? null),
    keys: null,
    doors: d?.doors ? String(d.doors) : null,
    seats: null,
    origin: null,
    notes: [],
    defects: shown.heavy,
    features: [],
    conditions: [AS_IS, APPROVAL],
    price: bid.amount,
    bids: bid.count,
    step: null,
    endsAt: l.endsAt,
    yard,
    city: cityOf(yard),
    fees: awFees(d?.buyerFee ?? null),
    vat: d?.vat ?? true,
    deposit: AW_DEPOSIT,
    photos: d?.photos.length ?? (l.photo ? 1 : 0),
    url: awPageOf(l),
    report: report && d?.report ? d.report : null,
    detailsAt: c.dataAt,
    resale: resaleValue(
      { make, model: modelFor(index, make, model, l.year), year: l.year, km, specs, title, flags, notes: [], defects: shown.heavy, risks: repairs?.risks ?? [] },
      index,
    ),
    repairs,
    ...(closed ? { status: 'closed' as const } : {}),
    tender: {
      opens: l.startsAt,
      upcoming: l.upcoming,
      min: l.minBid,
      government: d?.government ?? false,
      bidAt: bid.at,
      ...(c.status === 'closed' && c.closedAt ? { left: c.closedAt } : {}),
    },
  };
}

/** How long a vehicle stays on the site after its offers closed: Al Wataneya approves the highest offer in 4 to 21 working days. */
export const AW_AFTER_DAYS = 30;

/**
 * Al Wataneya's cars the site shows at `now`, as lots without their photo: those on offer, and for AW_AFTER_DAYS after
 * their close those that were not withdrawn before it. `among`: only these.
 */
export function awShownLots(
  store: Pick<Store, 'awShownCars'>,
  index: ListingIndex,
  book: RepairBook,
  now: number,
  among?: Set<number>,
): { car: AwShownCar; view: Omit<SnapshotLot, 'photo'> }[] {
  return store.awShownCars(new Date(now - AW_AFTER_DAYS * DAY_MS).toISOString()).flatMap((c) => {
    const view = among && !among.has(c.listed.lot) ? null : awLotView(c, index, book, new Date(now));
    return view ? [{ car: c, view }] : [];
  });
}

/** Al Wataneya's sales at `now`: its vehicles on offer, and the closing times to come with the cars shown. PLC Auction's too. */
export function tenderSalesOf(lots: Pick<SnapshotLot, 'endsAt' | 'status'>[], open: number, at: string | null, now: number, name = AW_NAME): TenderSales {
  const closes = new Map<string, number>();
  for (const l of lots) if (l.endsAt && Date.parse(l.endsAt) > now) closes.set(l.endsAt, (closes.get(l.endsAt) ?? 0) + 1);
  return {
    name,
    at,
    open,
    cars: lots.filter((l) => l.endsAt && Date.parse(l.endsAt) > now).length,
    closes: [...closes].sort(([a], [b]) => a.localeCompare(b)).map(([at, cars]) => ({ at, cars })),
  };
}

// ---------------------------------------------------------------- Copart

/**
 * A car of Copart as the extension read it, valued as the other houses' are; null when it is not a car. Its price is the best bid
 * placed online before its sale, none before the first. The damage it is declared with gives its repairs, with what inspected
 * cars of its age need besides. A car sold as a total loss (copart.ts isTotalled) took a hard hit, takes more than what shows
 * (repairs.ts totalLoss), and its value is never a firm one. The cars of one sale stand in several yards: the place is the car's,
 * not the sale's. `seen`: what was seen of its earlier turns, when somebody followed those sales.
 */
export function cpLotView(
  c: CpCar & { bidAt?: string | null; pageAt?: string | null },
  index: ListingIndex,
  book: RepairBook = NO_BOOK,
  now = new Date(),
  seen: SeenInHall = new Map(),
): Omit<SnapshotLot, 'photo'> | null {
  const { make, model, title, body, isOne } = called({ ...c, ...cpNameOf(c) });
  if (!isOne) return null;
  const parts = CP_PARTS.test(c.note ?? '');
  const lost = !parts && isTotalled(c);
  const sight = book.sights.get(`cp-${c.lot}`) ?? null;
  const said = damageRepairs(c.damage ?? [], c.state, { make, model, body }, { severe: lost, noKey: c.keys === false, sight });
  const totalled = lost && !said.heavy.length;
  const flags = parts ? ['salvage'] : totalled ? ['totalled'] : hitFlags(c.damage ?? [], said, true);
  const notes = c.note ? [c.note] : [];
  // A total loss is told by its value, and a car sold for its parts is not compared with running ones.
  const unread = c.damage === null && !lost && !parts && !tells(sight);
  const value = resaleValue(
    { make, model: modelFor(index, make, model, c.year), year: c.year, km: c.km, specs: null, title, flags, notes, defects: said.heavy, risks: said.repairs.risks },
    index,
    now,
  );
  const resale = unread ? unsure(value) : value;
  const place = nameCase(c.place);
  const at = c.at ?? new Date(now.getTime() + UNDATED_MS).toISOString();
  return {
    id: c.lot,
    house: 'cp',
    title,
    make,
    model,
    year: c.year,
    km: c.km,
    specs: null,
    flags,
    body,
    fuel: null,
    gearbox: null,
    color: nameCase(c.color),
    keys: c.keys === true ? 'Yes' : c.keys === false ? 'No Keys' : null,
    doors: null,
    seats: null,
    origin: null,
    notes,
    defects: said.heavy,
    features: [],
    conditions: c.delivered ? [AS_IS, OWN_RECOVERY] : [AS_IS],
    price: c.bid || null,
    bids: 0,
    step: null,
    endsAt: at,
    yard: place,
    city: cityOf(place),
    fees: cpFeesOf(c),
    vat: c.vat ?? true,
    deposit: null,
    photos: c.photos,
    url: cpPageOf(c.lot),
    report: null,
    detailsAt: c.page ? (c.pageAt ?? now.toISOString()) : null,
    resale,
    repairs: repairsWithout({ ...said, wreck: totalled || said.wreck }, c.year, book, now, resale.value, sight, unread ? 'cp' : null),
    sale: {
      id: c.at ? cpSaleId(at) : 0,
      at,
      endsAt: null,
      branch: null,
      run: c.run,
      ...(c.lane ? { lane: c.lane } : {}),
      cars: null,
      start: null,
      prebid: c.bid || null,
      ...(c.bidAt ? { bidAt: c.bidAt } : {}),
      ...(c.before?.length ? { passes: c.before.map((at) => ({ at, start: null, ...bidsSeen(seen.get(`${cpSaleId(at)}-${c.lot}`)) })) } : {}),
      ...(c.at ? {} : { undated: true as const }),
    },
    declared: { damage: c.damage ?? [], state: c.state },
  };
}

/** How long a car stays on the site after its sale: nothing says which were sold. */
export const CP_AFTER_DAYS = 30;
type CpStore = Pick<Store, 'cpShownCars' | 'cpDays' | 'hallCars' | 'hallEnds'>;
const cpSince = (now: number) => new Date(now - CP_AFTER_DAYS * DAY_MS).toISOString();

/** What is known of its sales, beside the cars it is given with. */
export interface CpSales {
  /** Those that were not held (copart.ts cpNotHeld). */
  off: Set<number>;
  /** Those its calendar announces, or announced, but for these. */
  days: CpKnownDay[];
}
/** Its sales of those days and to come, by its calendar and by all the cars kept. */
export function cpSalesAt(store: CpStore, now: number, cars = store.cpShownCars(cpSince(now))): CpSales {
  const followed = new Set([...hallSeen(store, 'cp', now).values()].map((c) => c.sale));
  const ends = store.hallEnds('cp');
  const days = store.cpDays(cpSince(now));
  const off = cpNotHeld(cars, (sale) => followed.has(sale) || ends.has(sale), days);
  return { off, days: days.filter((d) => d.seenAt && !off.has(cpSaleId(d.at))) };
}
/** A car as its sales stand: without the earlier ones that were not held; and at the hour the calendar gives its sale since the car was read
 *  there, when it has a single one that day. */
export function cpHeld<C extends CpCar & { datedAt: string }>(c: C, { off, days }: CpSales): C {
  const its = c.at ? days.filter((d) => cpSaleId(d.at) === cpSaleId(c.at!)) : [];
  const at = its.length === 1 && its[0]!.seenAt! > c.datedAt ? its[0]!.at : c.at;
  return { ...c, at, ...(c.before && { before: c.before.filter((b) => !off.has(cpSaleId(b))) }) };
}

/** The cars of Copart the site shows at `now`, as lots without their photo: those whose sale is known, up to CP_AFTER_DAYS after it,
 *  each with what was seen of it in its live sale. One left in a sale that was not held waits for a page that says its next one.
 *  `among`: only these lots. */
export function cpShownLots(store: CpStore, index: ListingIndex, book: RepairBook, now: number, among?: Set<number>): { car: CpKept; view: Omit<SnapshotLot, 'photo'> }[] {
  const seen = hallSeen(store, 'cp', now);
  const cars = store.cpShownCars(cpSince(now));
  const sales = cpSalesAt(store, now, cars);
  const shown = cars.flatMap((c) => {
    if ((among && !among.has(c.lot)) || !c.at || sales.off.has(cpSaleId(c.at))) return [];
    const view = cpLotView(cpHeld(c, sales), index, book, new Date(now), seen);
    return view ? [{ car: c, view }] : [];
  });
  return withSeen(shown, seen, store.hallEnds('cp'));
}

/** Copart's sales to come and under way at `now`: those of the cars read, and those its calendar announces (`days`), with the place it names and
 *  its yard; one known by its cars alone has neither. Undefined before the first. */
export function cpSalesOf(lots: Pick<SnapshotLot, 'sale'>[], at: string | null, now: number, days: CpKnownDay[] = []): HallSales | undefined {
  if (!at && !days.length) return undefined;
  const sales = new Map<number, MhSale>();
  const add = (id: number, startsAt: string, branch: string | null) => sales.set(id, { id, startsAt, endsAt: null, branch, total: null, runs: {} });
  for (const { sale: s } of lots) if (s && !sales.has(s.id)) add(s.id, s.at, null);
  // Two that day are one here: the first to start names it.
  const said = new Map<number, CpKnownDay>();
  for (const d of days) if (!said.has(cpSaleId(d.at))) said.set(cpSaleId(d.at), d);
  for (const [id, d] of said) add(id, sales.get(id)?.startsAt ?? d.at, d.place);
  const all = hallSalesOf([...sales.values()].sort((a, b) => a.id - b.id), lots, at, now, CP_NAME, (s) => saleOverAt('cp', s));
  return { ...all, sales: all.sales.map((s) => ({ ...s, ...(said.get(s.id)?.yard && { yard: said.get(s.id)!.yard! }) })) };
}

// ---------------------------------------------------------------- Gulf Cars Auction

/**
 * Gulf Cars Auction's terms (its site): 5 % VAT on the price of a car to be registered in the UAE; storage from the sixth day, 25 AED a day.
 * The commissions it publishes are its sellers': of a buyer's fee, it says nothing.
 */
export const GC_FEES: Fees = { admin: [], loading: null, possession: null, latePerDay: 25 };
export const NO_FEE = 'No buyer fee published (to be confirmed with the house)';
/** A refundable deposit of 4,000 AED to bid online, up to 100,000 AED. */
export const GC_DEPOSIT = { percent: 0, min: 4000, max: 4000 };

/** A car of Gulf Cars Auction's own facts, as the site shows them, and what the damage it is declared with, or its photos show (`sight`),
 *  needs; null when it is not a car. */
export function gcFacts(c: GcKept, sight: Sight | null = null) {
  const { make, model, title, body, isOne } = called(c);
  if (!isOne) return null;
  const declared = damageRepairs(c.damage ?? [], c.state, { make, model, body }, { noKey: c.keys === false, sight });
  return {
    make,
    model,
    year: c.year,
    body,
    title,
    km: c.odometer === null ? null : Math.round(c.unit === 'mi' ? c.odometer * KM_PER_MILE : c.odometer),
    flags: [...hitFlags(c.damage ?? [], declared, true), ...(c.wrong ? ['wrong_odometer'] : [])],
    declared,
  };
}

/**
 * A car of Gulf Cars Auction, valued as Marhaba's are; null when it is not a car. Its price is its starting price, and its end the start of
 * its sale. The damage it is declared with gives its repairs, with what inspected cars of its age need besides.
 *
 * Its house does not say where a car comes from. Those whose meter reads in miles were made for North America: they are valued as imported
 * ones, which sell for less, as Al Qaryah's are, and not shown as such (their `specs` stay unknown).
 */
export function gcLotView(c: GcKept, index: ListingIndex, book: RepairBook = NO_BOOK, now = new Date(), passes: HallPass[] = []): Omit<SnapshotLot, 'photo'> | null {
  const sight = book.sights.get(`gc-${c.id}`) ?? null;
  const facts = gcFacts(c, sight);
  if (!facts) return null;
  const { make, model, title, body, km, flags, declared } = facts;
  const { heavy } = declared;
  const value = resaleValue(
    { make, model: modelFor(index, make, model, c.year), year: c.year, km, specs: c.unit === 'mi' ? 'imported' : null, title, flags, notes: [], defects: heavy, risks: declared.repairs.risks },
    index,
    now,
  );
  // The house says that it does not know its damage.
  const untold = c.damage === null && !tells(sight);
  const resale = untold ? unsure(value) : value;
  const { sale } = c;
  return {
    id: c.id,
    house: 'gc',
    title,
    make,
    model,
    year: c.year,
    km,
    specs: null,
    flags,
    body,
    fuel: nameCase(c.fuel),
    gearbox: nameCase(c.gearbox),
    color: nameCase(c.color),
    keys: c.keys === true ? 'Yes' : c.keys === false ? 'No Keys' : null,
    doors: null,
    seats: null,
    origin: null,
    notes: [],
    defects: heavy,
    features: [],
    conditions: [AS_IS, NO_FEE],
    price: c.start,
    bids: 0,
    step: null,
    endsAt: sale.startsAt,
    yard: sale.branch,
    // Its yard is in Al Sajaa.
    city: cityOf(sale.branch) ?? 'sharjah',
    fees: GC_FEES,
    vat: true,
    deposit: GC_DEPOSIT,
    photos: c.photos,
    url: c.goneAt ? GC_LIST : gcPageOf(c.lot),
    report: null,
    detailsAt: c.changedAt,
    resale,
    repairs: repairsWithout(declared, c.year, book, now, resale.value, sight, untold ? 'gc' : null),
    sale: {
      id: sale.id,
      at: sale.startsAt,
      endsAt: null,
      branch: sale.branch,
      run: c.run,
      cars: sale.total,
      start: c.start,
      prebid: null,
      ...(passes.length ? { passes } : {}),
      ...(c.goneAt ? { done: c.goneAt, ...(c.withdrawn ? { withdrawn: true as const } : gcSince(c)) } : {}),
    },
    declared: { damage: c.damage ?? [], state: c.state },
    ref: c.lot,
  };
}

/** What its house did since with a car of Gulf Cars Auction that had its turn (gulf.ts readOffered). */
export function gcSince(c: GcKept): Pick<HallSale, 'left' | 'kept' | 'back'> {
  if (isKept(c)) return { kept: true };
  // One never offered again left with its turn.
  if (c.leftAt) return { left: c.listedAt ? c.leftAt : c.goneAt! };
  return c.listedAt ? { back: true } : {};
}

/** Its page there goes with a car of Gulf Cars Auction, the moment its turn is over: its link then leads to all the cars of its house. */
export const gcLinked = <L extends Pick<SnapshotLot, 'house' | 'url' | 'sale' | 'ref'>>(l: L): L =>
  l.house === 'gc' && l.ref ? { ...l, url: l.sale?.done ? GC_LIST : gcPageOf(l.ref) } : l;

/**
 * The cars of Gulf Cars Auction the site shows at `now`, as lots without their photo: those of the sales it announces, until MH_AFTER_DAYS after
 * their sale, as Marhaba's are, each with what was seen of it in its hall. One withdrawn before its sale began was never for sale there: it is
 * left out. `among`: only these.
 */
export function gcShownLots(
  store: Pick<Store, 'gcShownCars' | 'hallCars' | 'hallEnds'>,
  index: ListingIndex,
  book: RepairBook | undefined,
  now: number,
  among?: Set<number>,
): { car: GcKept; view: Omit<SnapshotLot, 'photo'> }[] {
  const seen = hallSeen(store, 'gc', now);
  const shown = store.gcShownCars(new Date(now - (MH_AFTER_DAYS + 1) * DAY_MS).toISOString()).flatMap((c) => {
    const { startsAt } = c.sale;
    if ((among && !among.has(c.id)) || (c.withdrawn && c.goneAt! < startsAt) || now - mhSaleOver(null, startsAt) > MH_AFTER_DAYS * DAY_MS) return [];
    const passes = c.before.map(({ sale, at, start }) => ({ at, start, ...bidsSeen(seen.get(`${sale}-${c.id}`)) }));
    const view = gcLotView(c, index, book, new Date(now), passes);
    return view ? [{ car: c, view }] : [];
  });
  return withSeen(shown, seen, store.hallEnds('gc')).map(({ car, view }) => {
    const sale = view.sale!;
    return { car, view: gcLinked({ ...view, sale: car.goneAt && !sale.done ? { ...sale, done: car.goneAt } : sale }) };
  });
}

/** Gulf Cars Auction's sales to come and under way at `now`, as its calendar announces them, whether their cars are known yet or not; undefined
 *  before it was read. */
export function gcSalesOf(store: Pick<Store, 'gcSales' | 'lastGcAt'>, lots: Pick<SnapshotLot, 'sale'>[], now: number): HallSales | undefined {
  const at = store.lastGcAt();
  if (!at) return undefined;
  const sales = store.gcSales().flatMap(({ id, startsAt, branch, total, off }): MhSale[] => (off ? [] : [{ id, startsAt, endsAt: null, branch, total, runs: {} }]));
  return hallSalesOf(sales, lots, at, now, GC_NAME, (s) => saleOverAt('gc', s));
}

// ---------------------------------------------------------------- PLC Auction

/**
 * PLC Auction's terms (its site): 500 US dollars a car, whatever its price, on top of what the house that sells it charges,
 * which its pages do not say. 5 % VAT is counted on the price, as at the houses it buys from.
 */
export const PL_FEES: Fees = { admin: [], loading: null, possession: null, latePerDay: null, agent: PL_FEE };
export const SALE_FEE = "The selling house's own fee applies (amount not published)";

/**
 * A car of PLC Auction as the extension read it, valued as the other houses' are; null when it is not a car. Its price is its
 * bid, in dirhams (null before the first), or for a dealer's car the price it is sold at. The damage it is declared with
 * gives its repairs, with what inspected cars of its age need besides.
 */
export function plLotView(
  c: PlCar & { bidAt?: string | null; pageAt?: string | null },
  index: ListingIndex,
  book: RepairBook = NO_BOOK,
  now = new Date(),
): Omit<SnapshotLot, 'photo'> | null {
  const { make, model, title, body, isOne } = called(c);
  if (!isOne) return null;
  const km = c.km || null;
  const sight = book.sights.get(`pl-${plId(c)}`) ?? null;
  const declared = damageRepairs(c.damage ?? [], c.state, { make, model, body }, { noKey: c.keys === false, sight });
  const { heavy } = declared;
  const flags = hitFlags(c.damage ?? [], declared, true);
  const auction = plAuction(c);
  // A dealer's car without a word of damage is a used car as any other.
  const unread = c.damage === null && auction && !tells(sight);
  const value = resaleValue(
    { make, model: modelFor(index, make, model, c.year), year: c.year, km, specs: null, title, flags, notes: [], defects: heavy, risks: declared.repairs.risks },
    index,
    now,
  );
  const resale = unread ? unsure(value) : value;
  const usd = auction ? c.bid : c.price;
  const closed = c.over || (auction && c.endsAt !== null && Date.parse(c.endsAt) <= now.getTime());
  return {
    id: plId(c),
    house: 'pl',
    title,
    make,
    model,
    year: c.year,
    km,
    specs: null,
    flags,
    body,
    fuel: nameCase(c.fuel),
    gearbox: nameCase(c.gearbox),
    color: nameCase(c.color),
    keys: c.keys === true ? 'Yes' : c.keys === false ? 'No Keys' : null,
    doors: null,
    seats: null,
    origin: null,
    notes: [],
    defects: heavy,
    features: [],
    conditions: auction ? [AS_IS, SALE_FEE] : [AS_IS],
    price: usd ? aedOf(usd) : null,
    bids: 0,
    step: null,
    endsAt: auction ? c.endsAt : null,
    yard: c.place,
    city: cityOf(c.place),
    fees: PL_FEES,
    vat: true,
    deposit: null,
    photos: c.photos,
    url: c.url ?? PL_LIST,
    report: null,
    detailsAt: c.page ? (c.pageAt ?? now.toISOString()) : null,
    resale,
    repairs: repairsWithout(declared, c.year, book, now, resale.value, sight, unread ? 'pl' : null),
    ...(closed ? { status: 'closed' as const } : {}),
    ...(auction ? { tender: { opens: null, upcoming: false, min: null, government: false, bidAt: c.bidAt ?? null } } : { fixed: true as const }),
    declared: { damage: c.damage ?? [], state: c.state },
    ref: plRef(c),
    ...(c.house ? { from: c.house } : {}),
  };
}

/** How long a car stays on the site after its auction ended. */
export const PL_AFTER_DAYS = 30;

const HOUSE_NAMES: Record<House, string> = { ea: 'Emirates Auction', mh: MH_NAME, aw: AW_NAME, aq: AQ_NAME, pl: PL_NAME, cp: CP_NAME, gc: GC_NAME };
/** Kilometres two houses may be apart for one car: each rounds a mileage read in miles its own way. */
const SAME_KM = 2;
/** Under this many, a mileage is no sure sign of one car. */
const FEW_KM = 1_000;
/** A make as every house writes it: "MERCEDES BENZ" and "Mercedes" are one, and a Range Rover is a Land Rover. */
const makeSign = (make: string | null) => (make ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^rangerover$/, 'landrover').slice(0, 4);

/**
 * The lot another house has of this car of PLC Auction, null when none has it. PLC Auction bids for its customers at the sales
 * of other houses, and gives their cars numbers of its own, but for Copart's, which keep theirs: the make, the year and the mileage
 * tell the car, which no two cars of the houses share. Of two such lots, the one still for sale, else the last.
 */
export function plOwnLot<L extends Omit<SnapshotLot, 'photo'>>(c: Pick<PlCar, 'make' | 'year' | 'km'> & Partial<Pick<PlCar, 'from' | 'ref'>>, lots: Iterable<L>): L | null {
  const { year, km } = c;
  const make = makeSign(c.make);
  const copart = c.from === PL_COPART ? Number(c.ref) : null;
  const told = !!make && year !== null && km !== null && km >= FEW_KM;
  if (!told && !copart) return null;
  const own: L[] = [];
  for (const l of lots) {
    if (l.house === 'cp' && l.id === copart) return l;
    if (told && l.house !== 'pl' && l.year === year && l.km !== null && Math.abs(l.km - km) <= SAME_KM && makeSign(l.make) === make) own.push(l);
  }
  const over = (l: L) => Number(l.status === 'closed');
  return own.sort((x, y) => over(x) - over(y) || (y.endsAt ?? '').localeCompare(x.endsAt ?? ''))[0] ?? null;
}

/**
 * The cars of PLC Auction the site shows at `now`, as lots without their photo: those whose end is known, up to PL_AFTER_DAYS
 * after it, but for those another house has in `others`: the site shows a car once, at the house that sells it. `among`: only
 * these, by their number on the site.
 */
export function plShownLots(
  store: Pick<Store, 'plShownCars'>,
  index: ListingIndex,
  book: RepairBook,
  now: number,
  others: Iterable<Omit<SnapshotLot, 'photo'>>,
  among?: Set<number>,
): { car: PlKept; view: Omit<SnapshotLot, 'photo'> }[] {
  const theirs = [...others];
  return store.plShownCars(new Date(now - PL_AFTER_DAYS * DAY_MS).toISOString()).flatMap((c) => {
    if ((among && !among.has(plId(c))) || plOwnLot(c, theirs)) return [];
    const view = plLotView(c, index, book, new Date(now));
    return view ? [{ car: c, view }] : [];
  });
}

/** PLC Auction's sales at `now`: its cars on the site, and their closing times to come; undefined before the first is read. */
export function plSalesOf(lots: Pick<SnapshotLot, 'endsAt' | 'status'>[], at: string | null, now: number): TenderSales | undefined {
  return at ? tenderSalesOf(lots, lots.filter((l) => l.status !== 'closed').length, at, now, PL_NAME) : undefined;
}

/**
 * A car PLC Auction sells for Emirates Auction, whose lot the site has (`own`): everything that is known of it there, sold by
 * PLC Auction, whose fee comes on top. For the extension: on the site, the car stays Emirates Auction's.
 */
export function plOfEa(c: PlCar, own: SnapshotLot): SnapshotLot {
  return {
    ...own,
    id: plId(c),
    house: 'pl',
    price: c.bid !== null && c.bid > 0 ? aedOf(c.bid) : own.price,
    fees: { ...(own.fees ?? PL_FEES), agent: PL_FEE },
    deposit: null,
    url: c.url ?? PL_LIST,
    ref: plRef(c),
    from: c.house ?? undefined,
    same: String(own.id),
  };
}

/**
 * A car PLC Auction sells for a house that sells in its hall, or by offers, and whose lot the site has (`own`, plOwnLot):
 * PLC Auction's auction and fee, for the car as that house describes it. Its page does not say all of it: that the car was
 * made for another market, above all, which its value depends on. For the extension, as plOfEa.
 */
export function plOfOwn(l: SnapshotLot, own: SnapshotLot): SnapshotLot {
  const { km, specs, flags, body, fuel, gearbox, color, keys, doors, seats, origin, notes, defects, features, yard, city, resale, repairs } = own;
  return {
    ...l,
    ...{ km, specs, flags, body, fuel, gearbox, color, keys, doors, seats, origin, notes, defects, features, yard, city, resale, repairs },
    detailsAt: l.detailsAt ?? own.detailsAt,
    recent: own.recent,
    declared: own.declared ?? l.declared,
    from: HOUSE_NAMES[own.house],
    same: own.house === 'ea' ? String(own.id) : `${own.house}-${own.id}`,
  };
}
