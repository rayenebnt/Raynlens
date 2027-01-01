// A car's analysis from one lot of the collected data: its costs, resale value, max bid, profit, score and verdict.
// Nothing here reads the data themselves: the site applies it to every lot (lib/data.ts), and the browser extension
// to the lot open on Emirates Auction, at the bid its page shows.
//
// A car (Car) is what a light lot says (lib/light.ts): all that the lists and its verdict need. What its page and its live
// card show besides, its details (CarDetails), comes with a whole lot; from a light one, when a page asks for it
// (lib/details.ts).

import {
  bandAt,
  costsAt,
  depositFor,
  marginAt,
  maxBidFor,
  profitAt,
  scoreOf,
  STANDARD_DEPOSIT,
  STANDARD_FEES,
  TARGET_MARGIN,
  type CostBasis,
  type DepositRule,
} from './money.ts';
import { lightOf, type LightLot, type LightRepairs, type LightValue } from './light.ts';
import { byPages } from './lot.ts';
import type { AverageUsed, City, Comparable, Confidence, Fees, ForecastUsed, House, NoValue, PastSales, PhotoSheets, PhotoSpot, Pub, RecentSales, Repairs, SnapshotLot, ValueNote } from './lot.ts';
import { carName, makeModel } from './makes.ts';
import { asksSeller, hasNoBid, isOpening, isUnbid, outcomeOf, type Result } from './outcome.ts';
import { isHeavySeen } from './repair-ops.ts';

export type { House } from './lot.ts';
export { isOpening, isSold, type Outcome, type OutcomeWhy, type Result } from './outcome.ts';

export type Conf = Confidence;
/** GCC, imported from the US, imported from elsewhere, or not said by the site. */
export type Specs = 'GCC' | 'US' | 'IMPORT' | 'NA';
export type SpecGroup = Specs;
/** 'none': no resale value, so no score. */
export type Band = 'good' | 'fair' | 'risky' | 'none';
export type Comp = Comparable;

/** A lot's main photo: a part of a sheet of photos, in pixels (lib/snapshot.ts). */
export interface Photo {
  sheet: string;
  sheetWidth: number;
  sheetHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** An earlier sale of a car: when it began (ms), the car's starting price in it, and as in Hall, the last bid seen on it in the
 *  hall there, its light, and the bid as it turned green. Null when nobody saw them. */
export interface HallTurn extends Pick<Hall, 'bid' | 'green' | 'greenBid'> {
  at: number;
  start: number | null;
  /** Its house said it was sold there, and put it back on sale since. */
  sold?: true;
}

/**
 * A live sale: the cars come up one after another, in their run order, from its start, in the hall and online at the same time
 * (Marhaba, Al Qaryah, Gulf Cars Auction), or online alone (Copart; lib/house.ts inHall tells which). Times in ms.
 */
export interface Hall {
  id: number;
  at: number;
  /** When the sale ends: as its page says (`endSaid`), else HALL_HOURS after its start (ONLINE_HOURS at Copart), which is never shown. */
  endsAt: number;
  endSaid: boolean;
  /** "Sharjah Al Sajaa Branch", when the sale page says. */
  branch: string | null;
  /** The car's place in the run order, when the sale page shows it. */
  run: number | null;
  /** The lane of the sale it goes to ("a", "b"), at a house that sells on several at once (Al Qaryah, Copart); null when none is known. */
  lane: string | null;
  /** Cars in the sale. */
  cars: number | null;
  /** The starting price the house sets, and the highest bid placed online before the sale (AED). */
  start: number | null;
  prebid: number | null;
  /** When that bid was last read, at a house whose cars are read on their pages alone (Copart): it may have risen since. */
  prebidAt: number | null;
  /** The earlier sales the car was in and came back from, the earliest first. */
  passes: HallTurn[];
  /** Once its turn or its sale is over: since when its house (Marhaba, Gulf Cars Auction) no longer offers the car, most likely sold
   *  (outcome.ts). Null while it still does. */
  left: number | null;
  /** Its house still offered it days after its turn. */
  kept: boolean;
  /** Its house offers it again since its turn (Gulf Cars Auction). */
  back?: true;
  /** Its house took it off the sale before its turn (Gulf Cars Auction): `done` is then when that was seen. */
  withdrawn?: true;
  /** The start is not known (Al Qaryah: a car read on its card, in a list): `at` is then some weeks away, never shown. */
  undated: boolean;
  /** When the car came up on the block, and since when its turn is over, as seen in the live room (lib/lot.ts); else null. */
  up: number | null;
  done: number | null;
  /**
   * The highest bid on it in the hall: now, while it is on the block; the last one seen there, once its turn is over or when
   * nobody follows the hall any more. Null when nobody saw one. Once there is one, it is the car's price (Car.bid).
   */
  bid: number | null;
  /** The hall's light for it (lib/lot.ts): green, the highest bid wins; false, the seller has yet to accept it; null when
   *  nobody saw it. And the bid as it turned green (AED), when that was seen. */
  green: boolean | null;
  greenBid: number | null;
  /** When the sale was seen to end in its hall, or until when it was seen to go on at least; null otherwise. */
  over: number | null;
}

/** How long a live sale lasts when its page does not say: Marhaba's evening sales run past midnight. */
export const HALL_HOURS = 8;
/** Copart's, online alone: with the time it may run on (HALL_OVERRUN_MS), as long as the collector keeps it (collector/src/copart.ts CP_HOURS). */
export const ONLINE_HOURS = 3;

/**
 * An online sale whose bids are read now and then. Al Wataneya's: the vehicles closing together, each one's page showing its
 * highest bid; the vehicle goes to the highest bid once Al Wataneya approves it (in 4 to 21 working days), the results sent
 * to the bidders only. PLC Auction's: each car closes at its own time, its bid read when its page is opened. Times in ms.
 */
export interface Tender {
  opens: number | null;
  /** Bids are not open yet. */
  upcoming: boolean;
  /** The lowest bid the sale accepts, when it sets one (AED). */
  min: number | null;
  government: boolean;
  /** When its highest bid, the car's price, was last read; null when it never was. */
  bidAt: number | null;
  /** Once its bids closed: when the vehicle left Al Wataneya's lists. Null while it is listed. */
  left: number | null;
}
/** How long Al Wataneya takes to approve the highest bid, in working days. */
export const TENDER_DAYS = { min: 4, max: 21 };

/**
 * When a car whose end is not known closes: far away, never to be shown (hasEnd). In the extension only, for a car of PLC
 * Auction seen in a list that does not say it, or sold at a fixed price. When its page says it is over, long ago (0).
 */
const NO_END = Date.UTC(2100, 0, 1);
export const hasEnd = (c: Pick<Car, 'endsAt'>) => c.endsAt > 0 && c.endsAt < NO_END;

export interface Car {
  /** Unique across the houses: the lot number for Emirates Auction, mh-<number> for Marhaba, aw-<lot> for Al Wataneya,
   *  aq-<lot> for Al Qaryah, pl-<number> for PLC Auction. */
  id: string;
  house: House;
  /** The car's number at its house. */
  num: string;
  /** Its live sale (Marhaba, Al Qaryah); null for an online lot, which closes on its own (Emirates Auction). */
  hall: Hall | null;
  /** Its sale at Al Wataneya or PLC Auction. Null for any other house. */
  tender: Tender | null;
  /** PLC Auction: its name there ("41-12345678"), the house that sells it, and the key of that house's lot on the site. */
  ref: string | null;
  from: string | null;
  same: string | null;
  /** Sold at a fixed price, without an auction (PLC Auction, in the extension): its bid is that price. */
  fixed: boolean;
  /** Emirates Auction, once closed: it has been for sale again since, under another number. */
  again: boolean;
  /** The damage and the state the house declares, as written (Marhaba, Al Qaryah, PLC Auction). */
  declared: { damage: string[]; state: string[] } | null;
  /** Make and model: "Toyota Land Cruiser". */
  name: string;
  /** As the site writes it: "2008 Toyota Land Cruiser". */
  title: string;
  make: string;
  model: string;
  year: number | null;
  km: number | null;
  specs: Specs;
  keys: string | null;
  /** From the list: salvage, insurance_cancelled, wrong_odometer, accident. */
  flags: string[];
  notes: string[];
  defects: string[];
  conditions: string[];
  /** Current bid; for a car of a live sale, its price before the sale (starting price or online pre-bid). */
  bid: number;
  bids: number;
  step: number;
  /** The house gives the step (else 100 AED is assumed, for the max bid). */
  stepKnown: boolean;
  /** When the lot closes; for a car of a live sale, when its sale starts. */
  endsAt: number;
  /** Its main photo, beside the page. */
  photo: Photo | null;
  /** Photos on the lot's page. */
  photos: number;
  /** Its page at its house; null when a light lot leaves it to the details (Al Wataneya). */
  url: string | null;
  /** It comes with an inspection report. */
  reported: boolean;
  yard: string | null;
  city: City | null;
  fees: Fees;
  vat: boolean;
  depositRule: DepositRule;
  /** The lot's page was read: its fees, VAT and deposit are its own, not the standard ones. */
  detailed: boolean;
  /** What it needs repaired, priced: from its inspection report, else typical of inspected cars like it; null: not known. */
  repairs: LightRepairs | null;
  resale: number | null;
  /** How many comparables its value rests on (CarDetails.comps), for everyone. */
  compsTotal: number;
  /** With fewer than two of them: the average price of its model, that the value rests on too. */
  average: AverageUsed | null;
  /** Its value, and so its max bid, is a forecast from the closest cars of its model (lib/lot.ts). */
  forecast: ForecastUsed | null;
  conf: Conf | null;
  valueNotes: ValueNote[];
  /** How much less an imported car of its make and age is worth, in hundredths (lib/lot.ts); null without a value. */
  less: number | null;
  none: NoValue | null;
  /** Costs on top of the current bid. */
  costs: number;
  /** At the current bid. */
  profit: number | null;
  margin: number | null;
  maxBid: number | null;
  score: number | null;
  band: Band;
  /**
   * A car of a live sale with no price yet (none 'no_price'), or an Al Wataneya vehicle with no bid yet (none 'no_bid'):
   * its value, kept for its first price, on its page or in the sale room, which gives it its verdict (carAt); until then,
   * the highest bid to make. Null for any other car.
   */
  later: Later | null;
  /** Analysed at its max bid, having no price yet (atMaxBid): its figures are those of that bid. */
  atMax?: true;
  /** Without a resale value, how high to bid all the same: what identical cars end their auction at. Null for any other car. */
  usual: Usual | null;
  /**
   * From the server, to a viewer without a paid plan: what anyone may know of the analysis (lib/lot.ts). With `hidden`,
   * the car's figures are stand-ins (standIn): only their length shows, blurred, and its verdict, its confidence and
   * whether its bid is early come from here. Its `rank` orders the lists, its `deal` the counters. Null otherwise.
   */
  pub: Pub | null;
  /** Its details, when it was made from a whole lot; from a light one, null: a page asks for them (lib/details.ts). */
  details: CarDetails | null;
}

/** What a car's page and its live card show of it, that neither the lists nor its verdict need. */
export interface CarDetails {
  url: string;
  /** The address of its inspection report. */
  report: string | null;
  body: string | null;
  fuel: string | null;
  gearbox: string | null;
  color: string | null;
  doors: string | null;
  seats: string | null;
  origin: string | null;
  features: string[];
  /** Its repairs one by one, and their range. */
  repairs: Repairs | null;
  /** The range of its resale value. */
  low: number | null;
  high: number | null;
  /** The comparables its value rests on: the identical cars, or for a forecast, the closest ones. Left out by the server for a
   *  viewer without a plan (Pub.hidden). */
  comps: Comp[];
  /** More ads of its model would give it a value, or a surer one: that model, as the sites of the UAE name it. */
  wants: string | null;
  /** The resale listings like it that left their site lately. Null when none did, or for a car that does not run. */
  recent: RecentSales | null;
  /** The cars like it that went through an auction lately, sold or not. Null likewise. */
  past: PastSales | null;
}

/** The value of a car that waits for a price: a car of a live sale, or an Al Wataneya vehicle with no bid yet. */
export type Later = Pick<Valued, 'resale' | 'conf' | 'maxBid'>;

/**
 * How high to bid for a car without a resale value, from its house's and the other houses' last bids on identical cars, or
 * on others of its model (collector/src/recent.ts): none is for sale to know what it resells for, so no profit and no
 * verdict.
 */
export interface Usual {
  maxBid: number;
  /** The different cars it rests on. */
  count: number;
  /** They are the closest of its model, not identical ones: other years or mileages. */
  near: boolean;
  /** The server left the amount out (no paid plan): `maxBid` is a stand-in, never shown. */
  hidden: boolean;
}

/** A car with a resale value, and so a max bid and a score. */
export interface Valued extends Car {
  resale: number;
  conf: Conf;
  none: null;
  profit: number;
  margin: number;
  maxBid: number;
  score: number;
  band: Exclude<Band, 'none'>;
}

export const isValued = (c: Car): c is Valued => c.resale !== null;

const HOUR = 3_600_000;
/**
 * How long a live sale may run past the end its page announces: the cars come up at the auctioneer's pace, and an
 * evening sale of 150 cars can end later than planned. Until then the site and the extension keep it under way and say
 * that it may run on, unless it was seen to end in its hall (Hall.over): Marhaba does not say when a sale ended.
 */
export const HALL_OVERRUN_MS = 2 * HOUR;
/** When a live sale is over: as seen in its hall, else when it surely is, its announced end and the time it may run past it. */
export const hallOver = (h: Pick<Hall, 'endsAt' | 'over'>) => h.over ?? h.endsAt + HALL_OVERRUN_MS;
/** A live sale past its announced end, which may still be running. */
export const runsOn = (h: Pick<Hall, 'endsAt' | 'over'>, now: number) => now >= h.endsAt && now < hallOver(h);

/** The key of a lot across the houses: two houses can use the same number. */
export const keyOf = (l: Pick<SnapshotLot, 'id' | 'house'>) => (!l.house || l.house === 'ea' ? String(l.id) : `${l.house}-${l.id}`);
/** To sort cars by key or by name, their numbers as numbers: made once, where localeCompare makes a comparer at each call. */
export const compareText = new Intl.Collator('en', { numeric: true }).compare;
/** A car with no price to judge yet, its value known: an Al Wataneya vehicle with no bid, a car of Marhaba with neither a
 *  starting price nor an online bid. It gets the highest bid to make, rather than a verdict on a price; and « risky » at once when
 *  no bid is worth making (bandBefore). */
export const isNoBid = (c: Pick<Car, 'none' | 'later'>): c is Car & { none: 'no_bid' | 'no_price'; later: Later } =>
  c.later !== null && (c.none === 'no_bid' || c.none === 'no_price');
/** A car without a resale value whose max bid comes from the last bids on identical cars: no profit, no verdict. */
export const isUsual = (c: Pick<Car, 'usual'>): c is Car & { usual: Usual } => c.usual !== null;
/** The car has a paid analysis to open: a verdict at its price, or the highest bid to make (no price yet, or no resale value). */
export const hasAnalysis = (c: Car) => isValued(c) || isNoBid(c) || isUsual(c);
/** The bid not to go above, for a car with a price to hold against it: its max bid, whatever it rests on. Null without one. */
export const stopAt = (c: Car): number | null => (isValued(c) ? c.maxBid : isUsual(c) ? c.usual.maxBid : null);
/** The highest bid to make for a car with an analysis (hasAnalysis), with no price yet too. Null for any other. */
export const maxBidOf = (c: Car): number | null => stopAt(c) ?? (isNoBid(c) ? c.later.maxBid : null);
/** What a list gives in place of the max bid of a car that cannot have one, without a resale value: its repairs, which are
 *  known all the same. Null for any other car, and for one whose heavy damage no repair price covers. */
export const repairsAlone = (c: Car): Car['repairs'] => (hasAnalysis(c) || heavyOf(c).length ? null : c.repairs);
/** That bid is one more or less: a forecast; that of a car of Al Qaryah, PLC Auction or Copart known from its card alone, as its page
 *  declares its damage: the repairs of other cars are counted until it is opened; or that of a car sold as a total loss, whose repairs
 *  are a rule of thumb. */
export const isAbout = (c: Pick<Car, 'forecast' | 'house' | 'repairs'>): boolean =>
  !!c.forecast || !!c.repairs?.totalled || !!c.repairs?.unread || (byPages(c.house) && c.repairs?.basis === 'typical');
/** The server left the car's figures out: whatever the plan says here, there is nothing to show. */
export const figuresOut = (c: Pick<Car, 'pub' | 'usual'>) => c.pub?.hidden === true || c.usual?.hidden === true;
/**
 * What a car is held against a budget at, everywhere (the lists, « Mes critères », the alerts, the extension): its max bid,
 * the most to pay for it; its bid once that is higher, or when no max bid is known. At a first bid every car is cheap.
 */
export const mostOf = (c: Car): number => Math.max(c.bid, figuresOut(c) ? 0 : (maxBidOf(c) ?? 0));
/**
 * Al Wataneya: a car whose highest bid Raynlens has not read yet. Nothing can be said of its bids, not even that there
 * are none. At its max bid (atMaxBid), its price is the max, not a bid.
 */
export const bidUnread = (c: Pick<Car, 'tender' | 'bid' | 'atMax'>) =>
  !!c.tender && c.tender.bidAt === null && (c.atMax === true || !(c.bid > 0));
/** Until when the car can still be bought: its lot's close; in a live sale, its turn when it was seen to be over, else the end
 *  of the sale, which may run on. */
export const openUntil = (c: Pick<Car, 'hall' | 'endsAt'>) => (c.hall ? (c.hall.done ?? hallOver(c.hall)) : c.endsAt);
export const isOpen = (c: Pick<Car, 'hall' | 'endsAt'>, now: number) => openUntil(c) > now;
/** A car of a live sale whose sale has started and is not surely over, its turn neither: it comes up at some point of the sale. */
export const isSelling = (c: Pick<Car, 'hall' | 'endsAt'>, now: number) => !!c.hall && c.hall.at <= now && isOpen(c, now);

/**
 * How long a lot or a live sale's car stays in the sale's lists once over: Emirates Auction's closed lots with their
 * last bid, Marhaba's cars with their sale over. The server keeps Emirates Auction's closed lots as long; it keeps
 * Marhaba's cars up to 30 days after their sale, for the watchlist and their pages.
 */
export const CLOSED_LISTED_MS = 48 * HOUR;
/** In the sale's lists at that moment: open, or over for less than two days. */
export const isListed = (c: Pick<Car, 'hall' | 'endsAt'>, at: number) => openUntil(c) + CLOSED_LISTED_MS > at;
/**
 * A car of a live sale once its sale is surely over: its result still to come, or it left Marhaba's lists. Before that, the
 * time the sale may run past its announced end included, null, unless its own turn was seen to be over ('past').
 */
export const afterSale = (h: Hall, now: number): 'pending' | 'left' | 'past' | null =>
  now < hallOver(h) ? (h.done !== null ? 'past' : null) : h.left !== null ? 'left' : 'pending';

function hallOf(l: LightLot): Hall | null {
  const s = l.sale;
  if (!s) return null;
  const at = Date.parse(s.at);
  return {
    id: s.id,
    at,
    endsAt: s.endsAt ? Date.parse(s.endsAt) : at + (l.house === 'cp' ? ONLINE_HOURS : HALL_HOURS) * HOUR,
    endSaid: !!s.endsAt,
    branch: s.branch,
    run: s.run,
    lane: s.lane ?? null,
    cars: s.cars,
    start: s.start ?? null,
    prebid: s.prebid ?? null,
    prebidAt: s.bidAt ? Date.parse(s.bidAt) : null,
    passes: (s.passes ?? []).map((p) => ({ at: Date.parse(p.at), start: p.start, bid: p.bid ?? null, green: p.green ?? null, greenBid: p.greenBid ?? null, ...(p.sold && { sold: p.sold }) })),
    left: s.left ? Date.parse(s.left) : null,
    kept: s.kept === true,
    ...(s.back && { back: s.back }),
    ...(s.withdrawn && { withdrawn: s.withdrawn }),
    undated: s.undated === true,
    up: s.up ? Date.parse(s.up) : null,
    done: s.done ? Date.parse(s.done) : null,
    bid: s.bid ?? null,
    green: s.green ?? null,
    greenBid: s.greenBid ?? null,
    over: s.over ? Date.parse(s.over) : null,
  };
}

/** What became of a car once its turn in the hall, its lot or its bids are over (outcome.ts): sold, not sold, or waiting for its
 *  seller. Null before that, and when nothing tells. */
export function resultOf(
  c: Pick<Car, 'house' | 'hall' | 'tender' | 'endsAt' | 'bid' | 'bids' | 'atMax' | 'fixed' | 'conditions' | 'detailed' | 'again'>,
  now: number,
): Result | null {
  const { house, hall: h, tender } = c;
  if (h) return afterSale(h, now) ? turnResult(house, h, h.done ?? hallOver(h), now) : null;
  if (c.fixed || now < c.endsAt) return null;
  // Read before the close only, no bid does not mean that none came.
  if (tender) {
    const bid = !c.atMax && c.bid > 0;
    return outcomeOf({ house, over: c.endsAt, bid, none: !bid && tender.bidAt !== null && tender.bidAt >= c.endsAt }, now);
  }
  return outcomeOf({ house, over: c.endsAt, bid: c.bids > 0, none: !c.bids, firm: c.detailed && !asksSeller(c.conditions), again: c.again }, now);
}
/** The same for a turn in the hall, over since `over` (ms), by what its room showed of it, and its house's lists since. */
export const turnResult = (
  house: House,
  h: Pick<Hall, 'bid' | 'green' | 'start'> & Partial<Pick<Hall, 'left' | 'kept' | 'back' | 'withdrawn'>>,
  over: number,
  now: number,
): Result | null =>
  outcomeOf(
    { house, over, bid: h.bid !== null, none: hasNoBid(house, h), green: h.green, left: !!h.left, kept: h.kept === true, back: h.back, withdrawn: h.withdrawn },
    now,
  );
/** Not sold, and that is sure: nobody bid online, or it is for sale again. A room followed now and then may have missed a bid. */
export function isUnsold(c: Parameters<typeof resultOf>[0], now: number): boolean {
  const r = resultOf(c, now);
  return r?.is === 'unsold' && !(c.hall && r.why === 'noBid');
}
/** The last bid seen on such a car (AED); null when nobody bid, as far as its room or its page tells, and when nobody saw it. */
export function lastBidOf(c: Pick<Car, 'house' | 'hall' | 'bid' | 'bids' | 'tender' | 'atMax'>): number | null {
  const h = c.hall;
  if (h) return isUnbid(c.house, h) ? null : h.bid;
  return !c.atMax && c.bid > 0 && (c.tender || c.bids > 0) ? c.bid : null;
}

/**
 * How far a car went in the hall at an earlier sale, as its room showed it:
 *   green  the light was green: the seller took the bid it turned green at; or the car was sold there
 *   more   the bids stopped at the last one seen, with no green light seen
 *   none   nobody bid
 * Null when nobody saw it there, or when what was seen says none of these: Al Qaryah's rooms do not tell a bid at the starting
 * price from that price; and a seller of Copart without a minimum expects nothing.
 */
export type HallTurnEnd = 'green' | 'more' | 'none';
export function turnOf(house: House, p: HallTurn): HallTurnEnd | null {
  if (p.bid === null) return null;
  if (house === 'cp') return p.green === false ? 'more' : null;
  if (p.green) return 'green';
  // Sold there: somebody bid, after the price it was opened at when that is all that was seen.
  if (p.sold) return isOpening(house, p.bid, p.start) ? null : 'green';
  if (isOpening(house, p.bid, p.start)) return 'none';
  return house === 'aq' && p.start !== null && p.bid <= p.start ? null : 'more';
}

/**
 * What the seller of a car back in a sale expects for it, as far as the halls of its earlier sales showed (turnOf): the amount
 * the light turned green at the last time; else the highest one that was not enough since then: probably more than it. Null
 * when nobody saw it there, or nobody bid. The seller's minimum itself is never told by the houses.
 */
export interface Expects {
  is: 'green' | 'more';
  /** AED. */
  aed: number;
}
export function expectsOf(c: Pick<Car, 'house' | 'hall'>): Expects | null {
  let more: Expects | null = null;
  for (const p of [...(c.hall?.passes ?? [])].reverse()) {
    const is = turnOf(c.house, p);
    if (is === 'green') return more ?? { is, aed: p.greenBid ?? p.bid! };
    if (is === 'more' && p.bid! > (more?.aed ?? 0)) more = { is, aed: p.bid! };
  }
  return more;
}
/** The same while it helps: the car can still be bought, its light is not green, and the bids in the hall are not there yet. */
export const expectsNow = (c: Pick<Car, 'house' | 'hall' | 'endsAt'>, now: number, bid = c.hall?.bid ?? null): Expects | null => {
  const e = c.hall && !c.hall.green && isOpen(c, now) ? expectsOf(c) : null;
  return e && (bid ?? 0) < e.aed ? e : null;
};

/** A lot's price: the highest bid on it in the hall once one was seen, else as its house gives it. */
const priceOf = (l: Pick<SnapshotLot, 'sale' | 'price'>): number | null => l.sale?.bid ?? l.price;
function tenderOf(l: LightLot): Tender | null {
  const s = l.tender;
  if (!s) return null;
  return {
    opens: s.opens ? Date.parse(s.opens) : null,
    upcoming: s.upcoming,
    min: s.min,
    government: s.government,
    bidAt: s.bidAt ? Date.parse(s.bidAt) : null,
    left: s.left ? Date.parse(s.left) : null,
  };
}
export const basisOf = (c: Car): CostBasis => ({ fees: c.fees, vat: c.vat, city: c.city, repairs: c.repairs?.cost ?? null });
/** The deposit to bid up to this price. */
export const depositAt = (c: Car, price: number) => depositFor(c.depositRule, price);
/** The price the deposit is worked out for: the max bid, or the next bid when there is no max bid. */
export const depositPrice = (c: Car) => (isValued(c) && c.maxBid > 0 ? c.maxBid : isUsual(c) && c.usual.maxBid > 0 ? c.usual.maxBid : c.bid + c.step);

const SPECS: Record<string, Specs> = { gcc: 'GCC', us: 'US', imported: 'IMPORT' };

export function photoOf(spot: PhotoSpot, sheets: PhotoSheets): Photo {
  return { ...spot, sheetWidth: sheets.width, sheetHeight: sheets.height, width: sheets.photoWidth, height: sheets.photoHeight };
}

/** What a price left out by the server is drawn with: about what the bid suggests, so that the blurred figures have the
 *  length of real ones. */
const standInPrice = (bid: number | null) => Math.round((Math.max(bid ?? 0, 20_000) * 1.3) / 500) * 500;
/** And the range of such a value. */
const standInRange = (v: number) => ({ low: Math.round(v * 0.92), high: Math.round(v * 1.08) });

/** A lot's number as its house writes it. PLC Auction names a car by the house that sells it and its lot number there
 *  ("41-12345678"), or by a long series of letters and figures: its end tells it. Gulf Cars Auction's have both, and are given whole. */
function numOf(l: LightLot): string {
  if (l.house === 'gc' && l.ref) return l.ref;
  const own = l.ref?.slice(l.ref.indexOf('-') + 1);
  return !own ? String(l.id) : /^\d{1,12}$/.test(own) ? own : `…${own.slice(-6)}`;
}

/** The max bid of a lot without a resale value, in steps of its bids; null when no identical cars say it. */
function usualOf(l: LightLot, step: number): Usual | null {
  const u = l.usual;
  if (!u || l.resale.none !== 'not_enough') return null;
  const maxBid = u.price === null ? standInPrice(priceOf(l)) : Math.floor(u.price / step) * step;
  return maxBid > 0 ? { maxBid, count: u.count, near: u.near === true, hidden: u.price === null } : null;
}

/** A lot of the collected data as a car, analysed at its current bid, with its details. */
export const carOf = (l: SnapshotLot, sheets: PhotoSheets): Car => ({ ...carFrom(lightOf(l), sheets), url: l.url, details: detailsOf(l) });

/** The details of a car. */
export function detailsOf(l: SnapshotLot): CarDetails {
  const { value, low, high, comps, wants } = l.resale;
  return {
    url: l.url,
    report: l.report,
    body: l.body,
    fuel: l.fuel,
    gearbox: l.gearbox,
    color: l.color,
    doors: l.doors,
    seats: l.seats,
    origin: l.origin,
    features: l.features,
    repairs: l.repairs ?? null,
    ...(l.pub?.hidden ? { ...standInRange(standInPrice(priceOf(l))), comps: [] } : { low: low ?? value, high: high ?? value, comps }),
    wants: wants ? makeModel(l.make ?? '', wants).model : null,
    recent: l.recent ?? null,
    past: l.past ?? null,
  };
}

/** A light lot as a car, the same as carOf's but for its details. */
export function carFrom(l: LightLot, sheets: PhotoSheets): Car {
  const fees = l.fees ?? STANDARD_FEES;
  const vat = l.vat ?? true;
  const depositRule: DepositRule = l.deposit
    ? {
        percent: l.deposit.percent,
        min: l.deposit.min ?? STANDARD_DEPOSIT.min,
        max: l.deposit.max ?? STANDARD_DEPOSIT.max,
        ...(l.deposit.tiers?.length ? { tiers: l.deposit.tiers } : {}),
      }
    : STANDARD_DEPOSIT;
  const price = priceOf(l);
  const bid = price ?? 0;
  const step = l.step ?? 100;
  const repairs = l.repairs ?? null;
  const basis: CostBasis = { fees, vat, city: l.city, repairs: repairs?.cost ?? null };
  const pub = l.pub ?? null;
  const r = pub?.hidden ? standIn(l, pub) : l.resale;
  // One name per make for every house (lib/makes.ts).
  const mm = makeModel(l.make ?? '', l.model ?? '');
  const name = carName(mm.make, mm.model) || l.title.replace(/^\d{4}\s+/, '');
  const hall = hallOf(l);
  const tender = tenderOf(l);
  // A car of a live sale with no price yet, or an Al Wataneya vehicle with no bid yet: a score at a price of nothing would
  // say nothing. The value waits for the first price, and gives the highest bid to make.
  const unpriced = (hall !== null || tender !== null || l.fixed === true) && price === null;
  const car: Car = {
    id: keyOf(l),
    house: l.house ?? 'ea',
    num: numOf(l),
    hall,
    tender,
    ref: l.ref ?? null,
    from: l.from ?? null,
    same: l.same ?? null,
    fixed: l.fixed === true,
    again: l.again === true,
    declared: l.declared ?? null,
    name,
    title: l.title,
    make: mm.make,
    model: mm.model,
    year: l.year,
    km: l.km,
    specs: (l.specs && SPECS[l.specs]) || 'NA',
    keys: l.keys,
    flags: l.flags,
    notes: l.notes,
    defects: l.defects,
    conditions: l.conditions,
    bid,
    bids: l.bids,
    step,
    stepKnown: l.step !== null && l.step !== undefined,
    endsAt: l.endsAt ? Date.parse(l.endsAt) : l.house === 'pl' && l.status !== 'closed' ? NO_END : 0,
    photo: l.photo ? photoOf(l.photo, sheets) : null,
    photos: l.photos,
    url: l.url,
    reported: l.reported,
    yard: l.yard,
    city: l.city,
    fees,
    vat,
    depositRule,
    detailed: l.detailed,
    repairs,
    resale: null,
    compsTotal: r.count,
    average: r.average ?? null,
    forecast: r.forecast ?? null,
    conf: null,
    valueNotes: r.notes,
    less: r.less ?? null,
    none: unpriced && r.value !== null ? (tender ? 'no_bid' : 'no_price') : r.outbid ? 'outbid' : (r.none ?? 'not_enough'),
    costs: 0,
    profit: null,
    margin: null,
    maxBid: null,
    score: null,
    band: 'none',
    later: null,
    usual: usualOf(l, step),
    pub,
    details: null,
  };
  if (r.value === null || r.conf === null) return priced(car, bid, l.bids);
  const value: Later = {
    resale: r.value,
    conf: r.conf,
    maxBid: maxBidFor(basis, r.value, step),
  };
  // A car with no price yet keeps its value for its first price, and gives the highest bid to make.
  if (unpriced) return priced({ ...car, later: value, band: bandBefore(value) }, bid, l.bids);
  return priced({ ...car, ...value, none: null }, bid, l.bids);
}

/** The figures that move with the bid: costs, and for a car with a resale value its profit, margin, score and band. */
function priced(c: Car, bid: number, bids: number): Car {
  const basis = basisOf(c);
  const out: Car = { ...c, bid, bids, costs: costsAt(basis, bid) };
  if (c.resale === null || c.conf === null) return withPub(out);
  const margin = marginAt(basis, c.resale, bid);
  const score = scoreOf(margin, c.conf);
  return withPub({ ...out, profit: profitAt(basis, c.resale, bid), margin, score, band: bandAt(score, bid, c.maxBid ?? 0) });
}

/** Scores in a list from the server are places, the best first, turned into numbers that sort the same way. */
const RANKED = 1_000_000;

/**
 * A car as the server says it to a viewer without a paid plan: its place in the lists for its score, and without its
 * figures, its verdict too. A stand-in value gives its figures their length, nothing else.
 */
export function withPub(c: Car): Car {
  const p = c.pub;
  if (!p) return c;
  const score = c.score === null ? null : p.rank === null ? c.score : RANKED - p.rank;
  return p.hidden ? { ...c, score, band: c.resale === null && c.later === null ? 'none' : p.band } : { ...c, score };
}

/**
 * The value a car without its figures is drawn with: about what its bid suggests, so that the blurred figures have the
 * length of real ones. Nothing is read from it: the verdict, the confidence and the early bid are the server's.
 */
function standIn(l: LightLot, p: Pub): LightValue {
  const v = standInPrice(priceOf(l));
  const average = l.resale.average && { average: { ...l.resale.average, price: v, adjusted: v } };
  return { ...l.resale, value: v, conf: p.conf ?? 'medium', none: null, ...average };
}

/**
 * The same car at another bid: the live bid of its page on Emirates Auction. Its max bid does not move with the bid. A
 * car of a live sale with no price yet gets its value and its verdict at its first price: the starting price its page
 * shows, or the amount bid in the sale room.
 */
export const carAt = (c: Car, bid: number, bids = c.bids): Car => (bid === c.bid && bids === c.bids ? c : priced(atPrice(c, bid), bid, bids));

/**
 * A car with no price yet (isNoBid), analysed at the highest bid to make (none worth making: at no price): its costs, and
 * the profit that bid leaves. Its verdict is that bid, not a score: there is no price to judge yet.
 */
export const atMaxBid = (c: Car & { later: Later }): Valued =>
  priced({ ...c, ...c.later, none: null, atMax: true }, Math.max(0, c.later.maxBid), c.bids) as Valued;

/** The verdict before any price: none to give yet, unless no bid would leave the margin, however low: its first price will change nothing. */
const bandBefore = (later: Later): Band => (later.maxBid > 0 ? 'none' : 'risky');

/** A car whose value waits for a price: valued at one, without a verdict again at none. */
function atPrice(c: Car, bid: number): Car {
  if (!c.later) return c;
  if (bid > 0) return { ...c, ...c.later, none: null };
  const none = c.tender ? 'no_bid' : 'no_price';
  return { ...c, resale: null, conf: null, maxBid: null, none, profit: null, margin: null, score: null, band: bandBefore(c.later) };
}

/**
 * Bids rise most in the last hours: below half the max bid, the bid says little of the price the car will reach, and a
 * profit at that bid would be the best case of an opening bid. The site then shows no profit for it, only the max bid.
 */
export const isEarlyBid = (bid: number, maxBid: number) => maxBid > 0 && bid < maxBid * 0.5;
export const isEarly = (c: Car) => (c.pub?.hidden ? c.pub.early && isValued(c) : !c.fixed && isValued(c) && isEarlyBid(c.bid, c.maxBid));

/** The same for a car whose max bid comes from identical cars at auction (isUsual): its costs are counted at that bid. A
 *  fixed price is the one to pay, once known. */
export const isUsualEarly = (c: Car): c is Car & { usual: Usual } => !(c.fixed && c.bid > 0) && isUsual(c) && isEarlyBid(c.bid, c.usual.maxBid);
/** The bid has gone past that max bid. Not said when the server left the amount out. */
export const isPastUsual = (c: Car) => isUsual(c) && !c.usual.hidden && c.bid > c.usual.maxBid;

/** Within one verdict, the cars whose bid has already climbed come first. */
export const byEarly = (a: Car, b: Car) => Number(isEarly(a)) - Number(isEarly(b));

/** The repairs of a car in two groups: those it needs to pass the technical inspection of the Emirates, which its costs count,
 *  and the others, told apart. */
export const repairGroups = <T extends { other?: true }>(lines: T[]) => ({ test: lines.filter((l) => !l.other), others: lines.filter((l) => l.other) });

/** What the repairs come to is one more or less (« ≈ »): no inspector saw the car. */
export const isRough = (r: Pick<Repairs, 'basis' | 'totalled'> | null | undefined): boolean => !!r && (r.basis !== 'report' || !!r.totalled);

/** Among the repairs counted, those a report is sure of: neither one it may need, nor what goes with the others. */
export const fixesOf = (r: Repairs) => repairGroups(r.lines).test.filter((l) => l.odds === undefined && l.said.length > 0).length;

/** The whole repair of the car: what is counted in its costs, and the others. */
export const wholeOf = (r: Pick<Repairs, 'cost' | 'low' | 'high' | 'other'>) => ({
  cost: r.cost + (r.other?.cost ?? 0),
  low: r.low + (r.other?.low ?? 0),
  high: r.high + (r.other?.high ?? 0),
});

/** A car of PLC Auction that Emirates Auction sells: its key on the site is that lot's number alone (keyOf). */
const ofEa = (c: Pick<Car, 'same'>) => c.same !== null && /^\d+$/.test(c.same);
/** The house gives no inspection report: its page declares the car's damage and state itself (Marhaba, Al Qaryah, Copart, Gulf Cars
 *  Auction; PLC Auction but for the cars of Emirates Auction, which come with what their own lot page says). */
export const declares = (c: Pick<Car, 'house' | 'same'>) =>
  c.house === 'mh' || c.house === 'aq' || c.house === 'cp' || c.house === 'gc' || (c.house === 'pl' && !ofEa(c));
/** The damage such a house declares that no repair price covers ("All Over", a fire, a frame), kept as the car's defects; or, at any house,
 *  that which its photos alone show. */
export const heavyOf = (c: Pick<Car, 'house' | 'defects' | 'same'>) => {
  const declared = declares(c) ? c.defects.filter((d) => !isHeavySeen(d)) : [];
  return declared.length ? declared : c.defects.filter(isHeavySeen);
};
/** What is said of it, with its words: in place of the cost of the repairs, in place of where they come from, in place of a value, and among
 *  the points to watch. */
const HEAVY = {
  cost: ['tc.repDamageHeavy', 'tc.repSeenHeavy'],
  from: ['rp.damageHeavy', 'rp.seenHeavy'],
  value: ['nv.heavyMh', 'nv.seenHeavy'],
  watch: ['w.heavy.d', 'w.heavy.seen'],
} as const;
export const heavySay = <On extends keyof typeof HEAVY>(on: On, heavy: string[]): (typeof HEAVY)[On][number] => HEAVY[on][heavy.some(isHeavySeen) ? 1 : 0];

/**
 * Why a car is counted at the usual mileage for its age: its house says its meter is wrong, or gives a mileage that cannot
 * be true (a typing error); it is sold without a key, its meter not read; or no mileage is given (or 0 km).
 */
export type KmWhy = 'wrong' | 'odd' | 'keys' | 'none';
export function kmWhyOf(c: Pick<Car, 'km' | 'keys' | 'flags'>): KmWhy {
  if (c.flags.includes('wrong_odometer')) return 'wrong';
  if (c.km) return 'odd';
  return c.keys !== null && /no keys/i.test(c.keys) ? 'keys' : 'none';
}

/** The sentence that says where the repairs counted come from; of an inspected car, how many are sure. */
export function repairsSay(r: Repairs) {
  if (r.totalled) return r.totalled === 'half' ? 'tc.repHalf' : 'tc.repLeast';
  if (r.unread) return r.unread === 'house' ? 'tc.repUnread' : 'tc.repUnreadAge';
  if (r.basis !== 'report') return r.basis === 'damage' ? (r.seen ? 'tc.repSeen' : 'tc.repDamage') : 'tc.repTypical';
  const fixes = fixesOf(r);
  const { test, others } = repairGroups(r.lines);
  if (!test.length) return others.length ? 'tc.repTest0' : 'tc.repNone';
  if (!fixes) return 'tc.repCheck';
  return fixes === 1 ? 'tc.repOne' : 'tc.rep';
}

const CONF_RANK: Record<Conf, number> = { high: 3, medium: 2, low: 1 };

/**
 * The car whose analysis everyone can open, as an example: a car with a photo and a read page, still for sale,
 * at a price it is worth, which has already climbed (so its profit is not the best case of an opening bid),
 * whose value rests on the most comparables, closing as late as possible so the example stays open.
 */
export function sampleOf(cars: Car[], now = Date.now()): string {
  const rank = (c: Valued) => (!isOpen(c, now) ? 3 : c.band === 'risky' ? 2 : isEarly(c) ? 1 : 0);
  return (
    cars
      .filter(isValued)
      .filter((c) => c.house === 'ea' && c.photo && c.detailed && c.maxBid > 0)
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          Number(b.band === 'good') - Number(a.band === 'good') ||
          CONF_RANK[b.conf] - CONF_RANK[a.conf] ||
          b.compsTotal - a.compsTotal ||
          b.endsAt - a.endsAt,
      )[0]?.id ??
    cars[0]?.id ??
    ''
  );
}

// ---------------------------------------------------------------- what the verdict says

export type Advice = 'over' | 'loss' | 'good' | 'thin' | 'unsure' | 'early';
/** What the verdict tells a buyer: from a car, or from the few figures the extension keeps of it (extension/lite.ts). */
export function adviceOf(c: Pick<Valued, 'maxBid' | 'bid' | 'band' | 'conf' | 'margin'> & { fixed?: boolean }): Advice {
  if (c.maxBid <= 0) return 'loss';
  if (c.bid > c.maxBid) return 'over';
  // A wide margin on a few comparables: the value itself is the doubt.
  if (c.band !== 'good' && c.conf === 'low' && c.margin >= TARGET_MARGIN) return 'unsure';
  // A fixed price, however low, is the price: no bid will raise it.
  if (!c.fixed && isEarlyBid(c.bid, c.maxBid)) return 'early';
  return c.band === 'good' ? 'good' : 'thin';
}

/** The verdict's sentence, on the site and in the extension: what to do now, without the three figures said under it. */
export type SayKey =
  | 'say.good'
  | 'say.thin'
  | 'say.atMax'
  | 'say.over'
  | 'say.early'
  | 'say.unsure'
  | 'say.goodHall'
  | 'say.thinHall'
  | 'say.overHall'
  | 'say.earlyHall'
  | 'say.earlyBlock'
  | 'say.goodOnline'
  | 'say.thinOnline'
  | 'say.overOnline'
  | 'say.earlyOnline'
  | 'say.ended'
  | 'say.endedHall'
  | 'say.endedOnline'
  | 'pl.say.good'
  | 'pl.say.thin'
  | 'pl.say.atMax'
  | 'pl.say.over'
  | 'pl.say.unsure'
  | 'pl.say.ended'
  | 'adv.loss'
  | 'adv.lossRep'
  | 'adv.lossTyp';

/** What a car of a live sale is judged at: its price before the sale, whose bidding is still to come, its starting price ('before') or
 *  the best bid placed online ('online'); or a bid in the hall ('block'). */
export type Judged = 'before' | 'online' | 'block';
export const judgedIn = (h: Pick<Hall, 'bid' | 'prebid' | 'start'> | null): Judged | null =>
  h === null ? null : h.bid !== null ? 'block' : h.prebid !== null && h.prebid >= (h.start ?? 0) ? 'online' : 'before';
/** Above what a car usually goes for at auction (isPastUsual): its fixed price, or what it is judged at. */
export const usOverKey = (fixed: boolean | undefined, at: Judged | null) =>
  fixed ? 'pl.usOver' : at === 'before' ? 'us.overHall' : at === 'online' ? 'us.overOnline' : 'us.over';
/** The sentences of an advice, by what the car is judged at. A bid of an online sale, or of the hall, is a current one. */
const SAY = {
  good: { before: 'say.goodHall', online: 'say.goodOnline', block: 'say.good', none: 'say.good' },
  thin: { before: 'say.thinHall', online: 'say.thinOnline', block: 'say.thin', none: 'say.thin' },
  over: { before: 'say.overHall', online: 'say.overOnline', block: 'say.over', none: 'say.over' },
  early: { before: 'say.earlyHall', online: 'say.earlyOnline', block: 'say.earlyBlock', none: 'say.early' },
  ended: { before: 'say.endedHall', online: 'say.endedOnline', block: 'say.ended', none: 'say.ended' },
} as const satisfies Record<string, Record<Judged | 'none', SayKey>>;

/**
 * The sentence for an advice, and the amount it says: the room left before the max bid, or how far above it the price
 * already is. A car of a live sale (`hall`, see judgedIn) is judged before it at its starting price, or the best online bid: the
 * bidding is still to come, at the sale; then at the bid in the hall, which climbs in moments, not over hours. Once it is over (`over`),
 * nothing is left to do: the verdict was that of the last price seen. A car sold without an auction (`fixed`, PLC Auction):
 * its price is to take or to leave.
 */
export function sayOf(
  advice: Advice,
  bid: number,
  maxBid: number,
  hall: Judged | null,
  repairs: Repairs['basis'] | null,
  over = false,
  fixed = false,
): { key: SayKey; aed: number; stop: boolean } {
  const at = hall ?? 'none';
  if (over) return { key: fixed ? 'pl.say.ended' : SAY.ended[at], aed: 0, stop: false };
  const room = maxBid - bid;
  switch (advice) {
    case 'loss':
      return { key: repairs === 'report' ? 'adv.lossRep' : repairs ? 'adv.lossTyp' : 'adv.loss', aed: 0, stop: false };
    case 'over':
      return { key: fixed ? 'pl.say.over' : SAY.over[at], aed: -room, stop: true };
    case 'unsure':
      return { key: fixed ? 'pl.say.unsure' : 'say.unsure', aed: 0, stop: false };
    case 'early':
      return { key: SAY.early[at], aed: 0, stop: false };
    default:
      if (room <= 0) return { key: fixed ? 'pl.say.atMax' : 'say.atMax', aed: 0, stop: false };
      if (fixed) return { key: advice === 'good' ? 'pl.say.good' : 'pl.say.thin', aed: room, stop: false };
      return { key: SAY[advice][at], aed: room, stop: false };
  }
}

/** Said by the verdict on the car page and in the side panel: not repeated among the attention points. */
export const SAID_ABOVE: ReadonlySet<WatchKey> = new Set(['over', 'early', 'conf']);

/**
 * What it takes to win the car, by the rule of its house, while it can be bid on:
 *   ea      the highest bid at the close, once the seller accepts it; eaSure: this lot's page asks for no such approval
 *   hall    the highest bid once the hall's light is green; before that, the seller can refuse it (Marhaba, Al Qaryah)
 *   aw      the highest bid once Al Wataneya approves it
 *   cp      the highest bid once it reaches the seller's minimum; under it, the seller decides after the sale (Copart)
 * Null for PLC Auction, whose cars each follow the house that sells them.
 */
export type WinKey = 'ea' | 'eaSure' | 'hall' | 'aw' | 'cp';
export function winKeyOf(c: Pick<Car, 'house' | 'conditions' | 'detailed'>): WinKey | null {
  if (c.house === 'ea') return c.detailed && !asksSeller(c.conditions) ? 'eaSure' : 'ea';
  return c.house === 'pl' ? null : c.house === 'aw' || c.house === 'cp' ? c.house : 'hall';
}

/** The attention points of a car, most serious first. */
export type WatchKey =
  | 'over'
  | 'scrap'
  | 'totalled'
  | 'wreck'
  | 'heavy'
  | 'noDocs'
  | 'export'
  | 'noEngine'
  | 'noStart'
  | 'flood'
  | 'chassis'
  | 'notWorking'
  | 'insurance'
  | 'odometer'
  | 'accident'
  | 'seenHard'
  | 'seenNone'
  | 'hit'
  | 'repaired'
  | 'us'
  | 'import'
  | 'asImport'
  | 'origin'
  | 'noKeys'
  | 'noReport'
  | 'unread'
  | 'kmUnknown'
  | 'km'
  | 'approval'
  | 'recovery'
  | 'buyerFee'
  | 'early'
  | 'conf';
export interface Watch {
  key: WatchKey;
  level: 'risky' | 'fair';
}

/** A car Marhaba put in its sale too late for its page to be read: its lists alone say what it is, and its main damage. */
export const byListAlone = (car: Pick<Car, 'house' | 'detailed'>): boolean => car.house === 'mh' && !car.detailed;

/**
 * Its house says where a car was hit, not how hard, and a light hit is counted (lib/lot.ts Repairs ifHard): what a hard one would take,
 * and the most to bid then: null for a car without a value, 0 when no bid leaves the margin. Null when nothing is left unsaid.
 */
export function ifHardHit(c: Car): { repairs: number; maxBid: number | null } | null {
  const repairs = c.repairs?.ifHard;
  if (repairs === undefined || heavyOf(c).length) return null;
  const value = c.resale ?? c.later?.resale ?? null;
  return { repairs, maxBid: value === null ? null : maxBidFor({ ...basisOf(c), repairs }, value, c.step) };
}

export function watchOuts(c: Car): Watch[] {
  const out: Watch[] = [];
  const said = (re: RegExp) => [c.title, ...c.notes, ...c.defects].some((x) => re.test(x));
  const hit = ifHardHit(c) !== null;
  // What its photos show, unless it says more already: sold as a total loss, hit all over, or burnt.
  const seen = c.flags.includes('totalled') || c.flags.includes('wreck') || heavyOf(c).length ? undefined : c.repairs?.seen;
  const seenHard = !!seen?.hits.some((h) => h.force === 'hard');
  const seenNone = !!seen?.intact?.length;
  if (isValued(c) && !c.pub?.hidden && c.bid > c.maxBid) out.push({ key: 'over', level: 'risky' });
  if (c.flags.includes('salvage') || said(/\bscrap\b|\bsalvage\b/i)) out.push({ key: 'scrap', level: 'risky' });
  if (c.flags.includes('totalled')) out.push({ key: 'totalled', level: 'risky' });
  // Hit all over, rolled over or bent, as its house declares it.
  if (c.flags.includes('wreck')) out.push({ key: 'wreck', level: 'risky' });
  else if (heavyOf(c).length) out.push({ key: 'heavy', level: 'risky' });
  if (said(/without (documents|papers)/i)) out.push({ key: 'noDocs', level: 'risky' });
  // Al Qaryah writes it among the damage: no UAE plate for it, whatever it is worth here.
  if (c.declared?.state.some((x) => /\bexport only\b/i.test(x))) out.push({ key: 'export', level: 'risky' });
  const risks = c.repairs?.risks ?? [];
  if (said(/\bno engine\b/i) || risks.includes('no_engine')) out.push({ key: 'noEngine', level: 'risky' });
  else if (risks.includes('no_start')) out.push({ key: 'noStart', level: 'risky' });
  if (risks.includes('flood')) out.push({ key: 'flood', level: 'risky' });
  // The first reason for a car to fail the technical inspection: its price is counted, but only a body shop can tell it. A car hit
  // all over says so already.
  if (risks.includes('chassis') && !c.flags.includes('wreck')) out.push({ key: 'chassis', level: 'risky' });
  if (seenHard) out.push({ key: 'seenHard', level: 'risky' });
  if (c.defects.some((d) => /not working/i.test(d))) out.push({ key: 'notWorking', level: 'risky' });
  if (c.flags.includes('insurance_cancelled')) out.push({ key: 'insurance', level: 'fair' });
  if (c.flags.includes('wrong_odometer')) out.push({ key: 'odometer', level: 'fair' });
  // Damage its house declares as repaired already: said so, rather than an accident.
  if (c.declared?.damage.some((x) => /\brepaired\b/i.test(x) && !/\bnot\b|\bto\s+be\b/i.test(x))) out.push({ key: 'repaired', level: 'fair' });
  else if (c.flags.includes('accident') && !c.flags.includes('wreck') && !hit && !seenHard && !seenNone) out.push({ key: 'accident', level: 'fair' });
  // A hit its house declares, and its photos do not show.
  if (seenNone) out.push({ key: 'seenNone', level: 'fair' });
  // Where it was hit is declared, not how hard: its photos tell, when they show the place.
  if (hit) out.push({ key: 'hit', level: 'fair' });
  if (c.specs === 'US') out.push({ key: 'us', level: 'risky' });
  if (c.specs === 'IMPORT') out.push({ key: 'import', level: 'fair' });
  // Al Qaryah and Gulf Cars Auction do not say where a car comes from: its meter in miles has it valued as an imported one.
  if (c.specs === 'NA' && c.valueNotes.includes('imported')) out.push({ key: 'asImport', level: 'fair' });
  // Nor do PLC Auction, which sells for other houses, and Gulf Cars Auction, with a meter in kilometres: the car counts as one made for
  // the region, though many are imported.
  else if ((c.house === 'pl' || c.house === 'gc') && c.specs === 'NA') out.push({ key: 'origin', level: 'fair' });
  if (c.keys && /no keys/i.test(c.keys)) out.push({ key: 'noKeys', level: 'fair' });
  // Without a report, the repairs are no inspector's: the car itself is to be seen before bidding, all the more when its house declares
  // damage nobody read yet. A car sold as a total loss, or whose damage no price covers, says more; so does one whose hit is hard, or not
  // to be seen, or of a force nobody knows, unless only the main damage of it is known.
  if (c.repairs?.unread) out.push({ key: 'unread', level: 'fair' });
  else if (((!hit && !seenHard && !seenNone) || byListAlone(c)) && c.repairs?.basis !== 'report' && !c.flags.includes('totalled') && !heavyOf(c).length)
    out.push({ key: 'noReport', level: 'fair' });
  if (c.km === null) out.push({ key: 'kmUnknown', level: 'fair' });
  else if (c.km > 150_000) out.push({ key: 'km', level: 'fair' });
  if (asksSeller(c.conditions)) out.push({ key: 'approval', level: 'fair' });
  if (c.conditions.some((x) => /company recovery/i.test(x))) out.push({ key: 'recovery', level: 'fair' });
  // A fee whose amount is not published, or a house that does not say whether it has one.
  if (c.conditions.some((x) => /buyer fee applies|no buyer fee published/i.test(x))) out.push({ key: 'buyerFee', level: 'fair' });
  if (isEarly(c)) out.push({ key: 'early', level: 'fair' });
  if (c.conf === 'low') out.push({ key: 'conf', level: 'fair' });
  return out;
}

/** What is in the car's favour, to balance the attention points. */
export type CheckKey = 'gcc' | 'report' | 'keys' | 'runs' | 'sound' | 'clean';
export function checks(c: Car): CheckKey[] {
  const out: CheckKey[] = [];
  if (c.specs === 'GCC') out.push('gcc');
  if (c.reported) out.push('report');
  if (c.keys && (Number(c.keys) > 0 || /^yes$/i.test(c.keys))) out.push('keys');
  // The house's own word, not an inspection: it says the car starts and drives.
  if (c.declared?.state.some((x) => /run\s*(?:&|and)\s*drive/i.test(x)) && !c.declared.state.some((x) => /no start/i.test(x))) out.push('runs');
  const r = c.repairs;
  // Its photos show it all around, and nothing of a hit, a scratch at most. A hit its house declares all the same is one to watch.
  if (r?.seen?.around && !r.seen.hits.length && !r.seen.intact?.length && !heavyOf(c).length) out.push('sound');
  // Many lots list nothing even when damaged: "nothing reported" only counts with an inspection report that finds nothing
  // to repair.
  if (c.detailed && r?.basis === 'report' && r.nothing && !r.risks.length && !c.flags.length && !c.notes.length && !c.defects.length)
    out.push('clean');
  return out;
}
