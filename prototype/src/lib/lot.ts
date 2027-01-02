// The shape of the collected data, as the collector writes it (collector/src/view.ts): the lots, their resale values,
// repairs and recent sales. Pure types and constants, without the browser: the Raynlens server reads them too, with
// the analysis of lib/car.ts (which is why these files import each other with their .ts extension).

import type { Outcome } from './outcome.ts';
import type { CarClass, RepairFamily, RepairOp } from './repair-ops.ts';

export type City = 'dubai' | 'sharjah' | 'abudhabi' | 'alain' | 'ajman' | 'uaq' | 'rak' | 'fujairah';

/**
 * The auction houses: Emirates Auction (online, each lot closing at its own time), Marhaba (live sales, in the hall and
 * online), Al Wataneya (online, its vehicles closing together on a day), Al Qaryah (live sales, in the hall and online),
 * PLC Auction (online, each car closing at its own time: it bids for its customers at other houses), Copart (online live
 * sales, the cars coming up one after another), Gulf Cars Auction (live sales, in the hall and online). The cars of Al Qaryah, of
 * PLC Auction and of Copart are read on their pages opened with the extension (extension/aq.ts, extension/pl.ts, extension/cp.ts),
 * and the server keeps them for the site; it reads the others itself.
 */
export type House = 'ea' | 'mh' | 'aw' | 'aq' | 'pl' | 'cp' | 'gc';
/** The houses whose cars Raynlens knows from the pages opened there with the extension: a car seen in a list only has not
 *  given all its damage yet. */
export const byPages = (h: House) => h === 'aq' || h === 'pl' || h === 'cp';
/** What a version of the site or of the extension that knows these seven houses adds to the address it reads the cars at: from one that says
 *  fewer, the server leaves out those of the last to come (server/src/older.ts). */
export const HOUSES_PARAM = 'houses=7';

/** An earlier sale of a car: when it began, the car's starting price in it, and what its hall showed of the car there when somebody
 *  followed it: the last bid seen and the light, as in HallSale. */
export interface HallPass extends Pick<HallSale, 'bid' | 'green' | 'greenBid'> {
  at: string;
  start: number | null;
  /** Its house said it was sold there (Marhaba); it put it back on sale since. */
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
  /** Al Qaryah and Copart sell on several lanes at once: the one the car goes to ("a", "b"), when it is known. */
  lane?: string;
  /**
   * The run number its house gives it, when it proved not to be its place (server/src/halls.ts): another car came up at it, or the
   * hall was past it while the house still had the car to come. `run` is then null, until it comes up.
   */
  given?: number;
  /** Cars in the sale. */
  cars: number | null;
  /** AED: the starting price the house sets, and the highest bid placed online before the sale; null when none. */
  start: number | null;
  prebid: number | null;
  /** UTC: when that bid was last read, at a house whose cars come from the pages opened there (Copart). */
  bidAt?: string;
  /** The earlier sales the car was in and came back from, not sold, the earliest first. */
  passes?: HallPass[];
  /**
   * UTC: since when its house (Marhaba, Gulf Cars Auction) no longer offers the car, once its turn, or its sale, was over: most likely sold
   * (lib/outcome.ts). Absent before that, while it still does, and when it was `kept`.
   */
  left?: string;
  /** Its house still offered it days after its turn (outcome.ts KEPT_MS): it was not sold there. */
  kept?: true;
  /** Gulf Cars Auction offers it again since its turn, for less long than that. */
  back?: true;
  /** Al Qaryah, in the extension: its card in a list gives no date. `at` then holds one some weeks away, never to be shown. */
  undated?: true;
  /** UTC: when the car came up on the block, as seen in the house's live room (lib/hall-now.ts). Absent when nobody saw it there. */
  up?: string;
  /**
   * AED: the highest bid on the car in the hall, as seen there: now, while it is on the block; the last one seen, once its turn
   * is over (nothing says that it is the price it went for). Never who made it. Absent when nobody saw one.
   */
  bid?: number;
  /**
   * The hall's light for it, as its room showed it to everyone. True, green: the highest bid wins (the seller's minimum is
   * reached, or there is none). False: the seller has yet to accept that bid. Absent when nobody saw it.
   */
  green?: boolean;
  /** AED: the highest bid as the light turned green. Absent when that was not seen. */
  greenBid?: number;
  /**
   * UTC: since when its turn in the sale is over, as seen there: the hall went on to the next car, or the room no longer lists
   * it (sold, not sold or withdrawn: nothing says which). Absent while it is on the block or still to come, and when nobody
   * saw it. Gulf Cars Auction: since when its house no longer lists it.
   */
  done?: string;
  /** Its house took it off the sale before its turn (Gulf Cars Auction): `done` is then when that was seen. */
  withdrawn?: true;
  /** UTC: when the sale was seen to end in its hall, its last car having come up; or, its cars still coming up close to its end or
   *  past it, until when it goes on at least. Absent otherwise. */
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
  /** UTC: when its highest bid (the lot's price) was last read; null or absent when it never was. */
  bidAt?: string | null;
  /** UTC: when the vehicle left Al Wataneya's lists after its close. Absent while it is listed. */
  left?: string;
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

/**
 * The live sales of a house (Marhaba, Al Qaryah, Copart, Gulf Cars Auction), to come and under way. `cars`: in the sale, as its page
 * says (those of Marhaba and Gulf Cars Auction alone do); `shown`: those Raynlens shows; `usual`: its house's calendar gives its day
 * alone, `at` is then the hour it usually starts; `planned`: one Marhaba's calendar shows ahead of time, without a number (`id` is not
 * its own) nor a car yet.
 */
export interface HallSales {
  name: string;
  /** When the house was last read. */
  at: string | null;
  /** Its cars on the site whose sale is not over. */
  cars: number;
  /** `yard`: at Copart, the house's number of the place its calendar gives. */
  sales: { id: number; at: string; endsAt: string | null; branch: string | null; cars: number | null; shown: number; usual?: true; planned?: true; yard?: number }[];
}

export interface FeeTier {
  /** Sale prices from min to max (AED, both included); max null means "and above". */
  min: number;
  max: number | null;
  /** AED, a share of the price in percent, or one on top of the other. */
  fee: number | null;
  percent: number | null;
}

export interface Fees {
  /** Administrative fee by sale price, before VAT. */
  admin: FeeTier[];
  loading: number | null;
  possession: number | null;
  latePerDay: number | null;
  /** What the company that bids for the buyer charges for the car (PLC Auction), on top of the fees above. */
  agent?: number;
}

export type Confidence = 'high' | 'medium' | 'low';
/**
 * A value compares a car with identical cars for sale: the same make and model, built at most a year apart
 * (IDENTICAL_YEARS), in the same band of mileage (identicalTo); with fewer than two, with the average price of its model
 * and year, when it is known (AverageUsed); else, or without a mileage to trust, it is a forecast from the closest cars of
 * the model for sale (ForecastUsed). odd_km: it has hardly been driven for its age, so that no car for sale is like it.
 * not_enough: not one car of the model close enough, FORECAST_YEARS around its year at most, nor an average price. The site's own
 * reasons: outbid, such a car that had a forecast, until its buyers bid beyond it (ResaleValue.outbid); and for a car whose value
 * waits for a price to judge, and gives the highest bid to make until then: no_price, a car of a live sale with neither a starting
 * price nor an online bid yet; no_bid, an Al Wataneya vehicle with no bid yet.
 */
export type NoValue = 'unknown_car' | 'not_comparable' | 'odd_km' | 'not_enough' | 'outbid' | 'no_price' | 'no_bid';
export type ValueNote = 'imported' | 'condition' | 'few' | 'average' | 'closest' | 'no_km' | 'high_km' | 'flood' | 'no_start' | 'totalled' | 'wreck';

/** Bands of mileage 50,000 km wide, then a single one from 200,000 km (collector/src/compare.ts). */
export const KM_BAND = 50_000;
export const KM_TOP = 200_000;
export const IDENTICAL_YEARS = 1;
/** A forecast looks for the closest cars this many years around the lot's. */
export const FORECAST_YEARS = 7;
/** The cars identical to one built in `year` with `km` on the clock: their years and their band of mileage (k2 null: no end). */
export function identicalTo(year: number, km: number) {
  const k1 = Math.floor(Math.min(km, KM_TOP) / KM_BAND) * KM_BAND;
  return { y1: year - IDENTICAL_YEARS, y2: year + IDENTICAL_YEARS, k1, k2: k1 === KM_TOP ? null : k1 + KM_BAND };
}

/**
 * The used-car sites whose asking prices the values compare with. The ads of dubizzle and YallaMotor are those of the pages
 * people open there with the extension, by hand or all in one click. ok.com republishes ads of other sites, some months after:
 * they only fill in a forecast, for a model with too few cars for sale on the others.
 */
export type ResaleSource = 'cars24' | 'carswitch' | 'dubizzle' | 'yallamotor' | 'okcom';
export const RESALE_NAMES: Record<ResaleSource, string> = {
  cars24: 'Cars24',
  carswitch: 'CarSwitch',
  dubizzle: 'dubizzle',
  yallamotor: 'YallaMotor',
  okcom: 'ok.com',
};

export interface Comparable {
  source: ResaleSource;
  id: string;
  year: number;
  km: number;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year and mileage. */
  adjusted: number;
  url: string;
  /** No longer on the site: sold, or taken down; `sold` when the site marked it sold (CarSwitch). */
  gone?: true;
  sold?: true;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gives it. */
  model?: string;
  /** An ad of some months ago (ok.com): the day it was published. `adjusted` brings its price to today's too. */
  posted?: string;
  /** An ad read by the extension (dubizzle, YallaMotor): the day it was last seen for sale. */
  seen?: string;
  /** Not made for the Gulf: it sells for less, and `adjusted` brings its price to that of a car that is. */
  imported?: true;
}

/**
 * The average price of a car's model, that its value rests on for want of two identical cars for sale. Its licence (CC BY
 * 4.0) asks for the credit: the publisher's name with a link to the page of its study, wherever the price counts.
 */
export const AVERAGES = {
  name: 'GCC Car Deals',
  url: 'https://gcccardeals.com/en-ae/insights/gulf-car-prices',
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
};
export interface AverageUsed {
  /** AED: for a car built in the lot's year. Null, as `adjusted`: left out by the server (Pub.hidden). */
  price: number | null;
  /** The year it is published for: the lot's own, or when it has none, the years just before and after. */
  years: number[];
  /** The mileage it stands at: the usual one of a car of that age. */
  km: number;
  /** The cars for sale it rests on: this many at least. */
  cars: number;
  /** The day it was taken (2026-11-20). */
  day: string;
  /** The price brought to the lot's mileage and specs. */
  adjusted: number | null;
}

/**
 * What a forecast counts with (collector/src/compare.ts): the middle of the prices of the closest cars of the model for
 * sale, four at most, whatever their mileage and FORECAST_YEARS around the lot's year, each brought to the lot; with fewer
 * than two, the average price of the model too. Its confidence is always low.
 */
export interface ForecastUsed {
  /** The share taken off that price, to be safe: 0.1, or 0.2 when the lot's mileage is not known. */
  cut: number;
  /** The mileage the lot is counted at when its own is not known, or cannot be true: the usual one for its age. */
  km?: number;
  /** No car of its model is for sale: the closest are of its series, with another engine (a C 200 for a C 280). */
  series?: true;
  /** Two prices only, more than twice apart: the lower one counts, not their middle. */
  lower?: true;
  /** How many of its cars are ads of some months ago (Comparable.posted). */
  old?: number;
}

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  /** The identical cars found; for a forecast, the closest cars it rests on. */
  count: number;
  conf: Confidence | null;
  none: NoValue | null;
  /** There was one, a forecast: its buyers bid beyond all its range, and it is no longer given. */
  outbid?: true;
  notes: ValueNote[];
  comps: Comparable[];
  /** With fewer than two of them: the average price that stands in. */
  average?: AverageUsed;
  /** The value is a forecast. */
  forecast?: ForecastUsed;
  /** How much less than the same car made for the Gulf an imported one of its make and age is asked for, in hundredths, as the ads
   *  tell it: what its value counts with when it is imported, or counted as imported. */
  less?: number;
  /** More ads of its model would serve this car: that model, as the sites of the UAE name it. */
  wants?: string;
}

/** A car like this one whose auction is over (collector/src/recent.ts): on Emirates Auction, at Al Wataneya, or in the hall of
 *  Marhaba, Al Qaryah or Gulf Cars Auction when somebody followed it. */
export interface AuctionResult {
  /** Absent for Emirates Auction's. */
  house?: 'aw' | 'mh' | 'aq' | 'gc';
  id: number;
  year: number;
  km: number | null;
  specs: 'gcc' | 'us' | 'imported' | null;
  accident?: true;
  /** AED: the last bid on it; null when there was none. */
  price: number | null;
  /** AED: without a bid, the price it started at. */
  start?: number;
  /** Read a few minutes before its close only: its last bid is that much or more. */
  atLeast?: true;
  /** 0 without any, and when not known. */
  bids: number;
  /** UTC: when it closed, or its sale in the hall started. */
  at: string;
  /** What became of it (lib/outcome.ts). Absent when nothing tells. */
  is?: Outcome;
  /** The same car under another name (an X-Trail beside a Rogue): the name the lot had. */
  model?: string;
}

/** The cars like a lot that went through an auction lately, each car once, at its latest result. */
export interface PastSales {
  /** The lot's own car, on sale before under another number, or at another house. */
  own?: AuctionResult;
  /** The cars identical to it (its model, a year apart at most, the same band of mileage), closest first, five at most. */
  same: AuctionResult[];
  /** How many there are in all; those sold, or most likely so, and those not; the lowest and highest last bids of the sold ones (AED). */
  all: number;
  sold: number;
  unsold: number;
  low: number | null;
  high: number | null;
  /** To make up five: the closest of its model, of other years or mileages. */
  near: AuctionResult[];
}

/** A resale listing like the car that left the site: sold, or taken down; most likely sold when a buyer had reserved it. */
export interface Departure {
  source: ResaleSource;
  id: string;
  year: number;
  km: number | null;
  variant: string | null;
  /** AED: its last asking price. */
  price: number;
  reserved?: true;
  /** The site marked it sold (CarSwitch). */
  sold?: true;
  /** UTC: the last time it was on the site, and when it was found gone. */
  seen: string;
  gone: string;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gave it. */
  model?: string;
}

/**
 * What cars identical to a lot end their auction at: the middle of their last bids, each brought to the lot's year and
 * mileage, and how many different cars it rests on (two at least). `price` null: left out by the server, for a viewer
 * without a paid plan (it gives the max bid).
 */
export interface UsualPrice {
  price: number | null;
  count: number;
  /** For want of two identical ones, the closest of the model it rests on, of other years or mileages. */
  near?: AuctionResult[];
}

/** The resale listings identical to a lot that left their site lately: the closest (four at most), how many in all; and its usual
 *  price at auction. */
export interface RecentSales {
  departures: Departure[];
  departuresAll: number;
  reservedAll: number;
  soldAll?: number;
  /** For a lot without a resale value, no car of its model being for sale: how high to bid, from the results. */
  usual?: UsualPrice;
}

export type { CarClass, RepairFamily, RepairOp } from './repair-ops.ts';
export type RepairRisk = 'flood' | 'no_start' | 'no_engine' | 'chassis';

/** One repair: from a remark of the inspection report or the damage the house declares, priced for the car's class
 *  (collector/src/repairs.ts). */
export interface RepairLine {
  op: RepairOp;
  /** fix: something to repair. check: a part nobody could try, or a sign that has several causes. */
  kind: 'fix' | 'check';
  /** Units: tyres, pairs, panels; a range when nothing says how many. */
  qty: [number, number];
  /** AED, this car, all units. */
  low: number;
  high: number;
  /** What is counted. */
  cost: number;
  /** When the repair is not sure: how likely it is (0 to 1), and what it comes to when it is needed. `cost` is that share of it. */
  odds?: number;
  full?: number;
  /** The report's items or the house's words it comes from; empty for what goes with other repairs (a garage's own look, the
   *  alignment of the wheels). */
  said: Said[];
  /** The car can pass the technical inspection of the Emirates without it: told, not counted in its costs. */
  other?: true;
}

/** An item of the inspection report and the inspector's words, in English as written. */
export interface Said {
  code: string;
  item: string;
  words: string;
  /** Seen in its photos (code 'photo'): the part, "airbags", or the hit it goes with ("front:hard"). */
  see?: string;
}

/** An end or a side of a car, where a hit is. */
export type Place = 'front' | 'rear' | 'side' | 'roof';
/** A hit the photos of a car show; `n`: on how many sides, for the sides. */
export interface SeenHit {
  place: Place;
  force: 'light' | 'hard';
  n?: number;
}
/** What the photos of a car show of its body (collector/src/sight.ts). */
export interface Seen {
  /** How many were looked at. */
  photos: number;
  hits: SeenHit[];
  /** They show the car all around. */
  around?: true;
  /** Airbags that went off. */
  airbags?: number;
  /** No hit, but parts that are scratched, broken or missing all the same. */
  marks?: true;
  /** What its house declares of the hits they show, in its words. */
  declared?: string[];
  /** The places its house declares hit and they show intact: no longer counted. */
  intact?: Place[];
  /** Those it declares hit and they do not show, or from one corner only: counted as declared. */
  unseen?: Place[];
}

export interface NotedLine extends Said {
  /** wear: normal for a used car. past: an old repair. Neither is counted. */
  why: 'wear' | 'past';
}

export interface Repairs {
  /**
   * report: from the lot's inspection report. typical: no report, what inspected cars of its age needed on average, at the prices of
   * its class; or the cars of its house (`unread`). damage: no report, the damage its house declares and what cars of its age usually
   * need besides. In all three, a key when its house sells it without one.
   */
  basis: 'report' | 'typical' | 'damage';
  class: CarClass;
  inspectedAt: string | null;
  /** What is counted in the car's costs: the repairs it needs to pass the technical inspection of the Emirates. */
  cost: number;
  low: number;
  high: number;
  /** The other repairs (paint, dents, air conditioning, seats…), not counted; absent when there are none. */
  other?: { cost: number; low: number; high: number };
  /** Its house says where the car was hit, not how hard, and a light hit is counted: what would be were it a hard one, AED. Absent when
   *  nothing is left unsaid. */
  ifHard?: number;
  /** Its photos were looked at, and show its body. */
  seen?: Seen;
  /** One by one, those counted first. Without a report, those known of this very car: its declared damage, what its photos show, its
   *  missing key. */
  lines: RepairLine[];
  noted: NotedLine[];
  risks: RepairRisk[];
  /** Its house declares the damage of its cars, but this one's is not known yet: only its card was read. house: it is counted as the
   *  cars of the house whose damage is known are, `of` and `usual` being theirs. age: too few of them are known, and what is usual at its
   *  age is counted alone. */
  unread?: 'house' | 'age';
  /** Without a report: the inspected cars the usual repairs come from. */
  of?: number;
  /** Without a report: what those cars needed most often, the most frequent first; those counted, then the others. */
  usual?: UsualRepair[];
  /** The parts of the car all the rarer repairs are of, which `usual` leaves out: those that weigh the most first. */
  rarer?: { counted: RepairFamily[]; others: RepairFamily[] };
  /** Without a report, with `lines`: what they come to, and what the usual repairs add to them; counted, and the others. */
  parts?: { own: { cost: number; other: number }; usual: { cost: number; other: number } };
  /** A car sold as a total loss (Copart) or hit all over: what is counted is half of its value, or, when that comes to more or
   *  its value is not known, all it is known to need, at least (collector/src/repairs.ts totalLoss). */
  totalled?: 'half' | 'least';
}

/** A repair inspected cars of an age often need: the part of them that needed it (0 to 1), and what it comes to. */
export interface UsualRepair {
  op: RepairOp;
  share: number;
  cost: number;
  /** One of those not counted. */
  other?: true;
}

export interface PriceSource {
  title: string;
  url: string;
  date: string;
  quote: string;
}

/** A repair's price for each class of car, AED: what a cheap garage asks, what one usually pays, what a dear one asks. */
export type RepairPrice = Record<CarClass, readonly [low: number, typical: number, high: number]> & {
  unit: 'tyre' | 'rim' | 'pair' | 'unit' | 'panel' | 'job' | 'seat' | 'side' | 'door';
  /** The classes UAE garages publish a price for ("ABC"); the others are worked out from them. */
  published: string;
  sources: PriceSource[];
};

/** The price table the repairs come from, with its sources: the method page shows it. */
export interface RepairPrices {
  tyreLifeYears: number;
  /** `other`: a repair the technical inspection does not ask for, not counted in a car's costs. */
  prices: Record<RepairOp, RepairPrice & { other?: true }>;
  inspected: number;
  /** The cars whose photos were looked at; absent when none were. */
  seen?: number;
}

/** Where a lot's photo is: its sheet, a JPEG of several photos side by side, and the photo's top left corner in it (pixels). */
export interface PhotoSpot {
  sheet: string;
  x: number;
  y: number;
}

/** The sheets' size, and the size of each photo in them (pixels). */
export interface PhotoSheets {
  width: number;
  height: number;
  photoWidth: number;
  photoHeight: number;
}

export interface SnapshotLot {
  /** The lot's number at its house: two houses can use the same number. */
  id: number;
  /** Absent from files written before Marhaba: Emirates Auction. */
  house?: House;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: 'gcc' | 'us' | 'imported' | null;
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
  deposit: { percent: number; min: number | null; max: number | null; tiers?: DepositTier[] } | null;
  photos: number;
  /** Its main photo, in one of the sheets. */
  photo: PhotoSpot | null;
  url: string;
  report: string | null;
  detailsAt: string | null;
  resale: ResaleValue;
  /** What the car needs repaired, priced: from its inspection report, else typical of inspected cars like it. */
  repairs: Repairs | null;
  /**
   * From the server: closed once the lot has ended, its price then being its last bid; for a Marhaba car, once its sale
   * is over, its result not known. Absent from the file.
   */
  status?: 'open' | 'closed';
  /** Marhaba, Al Qaryah, Copart, Gulf Cars Auction: the live sale the car goes to. Its `endsAt` is the sale's start. */
  sale?: HallSale;
  /** Marhaba, Al Qaryah, PLC Auction, Copart, Gulf Cars Auction: the damage and the state the house declares, as written ("Front End",
   *  "RUN & DRIVE"). */
  declared?: { damage: string[]; state: string[] };
  /** Al Wataneya, PLC Auction: its sale. Its `endsAt` is when bids close; its price is its highest bid, null before the first. */
  tender?: Tender;
  /** PLC Auction, Gulf Cars Auction: the house's own name for the car ("41-12345678"). `from`, PLC Auction: the house that sells it
   *  ("Copart"). */
  ref?: string;
  from?: string;
  /** PLC Auction, in the extension: the car is on the site as another house's lot, under this key. */
  same?: string;
  /** PLC Auction, in the extension: sold at a fixed price, which is its price here. No auction. */
  fixed?: true;
  /** Emirates Auction, once closed: the car has been for sale again since, under another number. Its seller did not let it go. */
  again?: true;
  /** Al Qaryah: its page was read before the addresses of its photos were taken there; the extension reads it once more (../extension/unread.ts). */
  reread?: true;
  /** The resale listings like it that left their site lately, and its usual price at auction; absent without any, or when it is no
   *  running car. */
  recent?: RecentSales;
  /** The cars like it that went through an auction lately, sold or not. From the server, with the lot's details only. */
  past?: PastSales;
  /**
   * From the server, to a viewer without a paid plan: what anyone may know of the car's analysis. With `hidden`, the
   * figures themselves are left out (no resale value, no comparable listing): the site shows them blurred.
   */
  pub?: Pub;
}

/**
 * What anyone may know of a car's analysis, without its figures: the server works it out with the site's own rules
 * (lib/car.ts) and sends it to the viewers without a paid plan, in place of the resale value.
 */
export interface Pub {
  /** The verdict at the current bid. */
  band: 'good' | 'fair' | 'risky' | 'none';
  /** How sure the value is (null: no value). */
  conf: Confidence | null;
  /** The bid is still below half the max bid (lib/car.ts isEarly). */
  early: boolean;
  /** The car's place among the cars with a verdict, the best first: the order of the lists. Null: no verdict. */
  rank: number | null;
  /** Its place among the good deals still open, the largest profit first (lib/deals.ts); null: not one of them. */
  deal: number | null;
  /** The figures are left out. */
  hidden?: true;
}

/** A deposit by the highest bid it allows: Al Wataneya's 5,000 AED to bid up to 100,000, and so on. */
export interface DepositTier {
  upTo: number | null;
  deposit: number;
}

/** From the server: the number of the last change the lots include, to follow the next ones (lib/live.ts). */
export interface LiveCursor {
  run: string;
  seq: number;
  since: string;
}

export interface Snapshot {
  at: string;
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
  repairPrices: RepairPrices;
  /** The recent sales the lots are compared with, in all: cars whose auction is over, and listings gone (some reserved before). */
  recentTotals?: { results: number; departures: number; reserved: number; sold?: number };
  live?: LiveCursor;
  /** From the server: the car whose whole analysis everyone sees, as an example (lib/car.ts sampleOf). */
  sample?: string;
  /**
   * From the server, to a viewer without a paid plan (whose lots come without figures): what the good deals still open
   * leave in all if each one goes at its max bid (lib/deals.ts), the figure of the site's counters.
   */
  teaser?: Teaser;
}

/**
 * The figures of the site's counters that a viewer without a paid plan cannot add up, their lots carrying no figures: the
 * profit the good deals still open leave if each one goes at its max bid (AED, to the thousand below). A total comes
 * only when it holds at least three deals whose figures are hidden: none can be worked out from it.
 */
export interface Teaser {
  /** Every sale's. */
  grab: number | null;
  /** Each sale's (saleKeyOf). */
  sales: Record<string, number>;
}

/** The sale a car belongs to: its house and its day in Dubai (lib/sales.ts groups the cars so; the server's counters too). */
export const saleKeyOf = (house: House, endsAt: number) => `${house}-${new Date(endsAt + 4 * 3_600_000).toISOString().slice(0, 10)}`;
