// The auction houses a car comes from: Emirates Auction, whose lots close online one by one; Marhaba, whose cars come up
// one after another in a live sale, in the hall at Al Sajaa (Sharjah) and online at the same time; Al Wataneya, whose
// vehicles are sold online, closing together, each showing its highest bid; Al Qaryah, whose live sales go as
// Marhaba's, in one of its two halls in Sharjah and online; and PLC Auction, which bids online for its buyers at the
// auctions of other houses (Copart…), each car closing at its own time.
// Each house has a neutral marker: two letters, no colour and no logo of its own.

import { bidUnread, isOpen, isUsual, type Car, type Hall, type House } from './car';
import { placeOf } from './hall-now';
import type { Fmt, T } from './i18n';

export const HOUSES: House[] = ['ea', 'mh', 'aw', 'aq', 'pl'];
export const HOUSE_MARK: Record<House, string> = { ea: 'EA', mh: 'MH', aw: 'AW', aq: 'AQ', pl: 'PL' };
export const houseName = (h: House, t: T) => t(`h.${h}`);
/** The name as a filter or a tag gives it: "Marhaba". */
export const houseShort = (h: House, t: T) => t(h === 'ea' ? 'h.ea' : `h.${h}Short`);

/** The houses whose cars come up one after another in a live sale, in the hall and online. The others sell online. */
export const inHall = (h: House | null) => h === 'mh' || h === 'aq';
/** The houses whose cars Raynlens knows from the pages opened there with the extension: a car seen in a list only has not
 *  given its damage yet. */
export const byPages = (h: House) => h === 'aq' || h === 'pl';
/** The lists of those houses: the address of a car whose own page is not known (its card was seen in a list), or cannot be
 *  given (PLC Auction names it by the chassis number). */
const LISTS: Partial<Record<House, string>> = {
  aq: 'https://alqaryahauction.com/vehicle',
  pl: 'https://plc.auction/auction/from-ae/sale-type-auction',
};
export const listOnly = (c: Pick<Car, 'house' | 'url'>) => c.url === LISTS[c.house];
/** A live sale over: what its house lets know of a car's result. Marhaba takes it off its lists; Al Qaryah's say nothing. */
export const pendingKey = (h: House) => (h === 'aq' ? 'h.pendingAq' : 'h.pending');
/** The same for an online sale read now and then: Al Wataneya approves the highest bid, then takes the vehicle off its lists;
 *  PLC Auction's say nothing. */
export const closedKey = (c: Pick<Car, 'house' | 'tender'>) => (c.house === 'pl' ? 'h.pendingAq' : c.tender?.left ? 't.left' : 't.review');

/** When a bid of Al Wataneya or PLC Auction was read, in words: "at 15:05", with the day once that is not today. */
export const whenRead = (ms: number, now: number, t: T, f: Pick<Fmt, 'day' | 'time'>): string =>
  f.day(ms) === f.day(now) ? t('t.at', { time: f.time(ms) }) : t('t.on', { day: f.day(ms), time: f.time(ms) });

/**
 * The word for a car with no price to judge (lib/car.ts isNoBid): no price yet at Marhaba, or none seen once its sale is
 * over; on Al Wataneya and PLC Auction its bid not read, no bid yet, or none seen once its bids are closed; the price of a
 * car sold without an auction, not read.
 */
export const noBidKey = (c: Pick<Car, 'hall' | 'tender' | 'bid' | 'atMax' | 'endsAt' | 'fixed'>) => {
  if (c.fixed) return 'pl.noPrice';
  if (c.hall) return isOpen(c, Date.now()) ? 'band.noPrice' : 'bandShort.noPrice';
  return bidUnread(c) ? 'band.unread' : Date.now() >= c.endsAt ? 'bandShort.noBid' : 'band.noBid';
};

/**
 * A band's name for one car: a car with a resale value but no price yet is "no price yet" (in an online sale, "no bid yet"),
 * not "no resale value"; one whose max bid comes from other auctions, "profit unknown".
 */
export function bandName(c: Pick<Car, 'band' | 'none' | 'hall' | 'tender' | 'bid' | 'atMax' | 'endsAt' | 'usual' | 'fixed'>, t: T): string {
  if (c.band !== 'none') return t(`band.${c.band}`);
  if (c.none === 'no_bid' || c.none === 'no_price') return t(noBidKey(c));
  return t(isUsual(c) ? 'us.band' : 'band.none');
}

/** A band's short name where cars are counted or filtered: "no score" holds the cars with no value and those with no price. */
export const bandShortCount = (b: Car['band'], t: T) => (b === 'none' ? t('stat.none') : t(`bandShort.${b}`));

/** A car of Al Wataneya or PLC Auction whose highest bid was read once its sale was over: how that sale ended is known. */
export const endRead = (c: Pick<Car, 'tender' | 'endsAt'>) => !!c.tender && c.tender.bidAt !== null && c.tender.bidAt >= c.endsAt && Date.now() >= c.endsAt;
/** The same, with no bid at all: nobody won it. */
export const endedNoBid = (c: Pick<Car, 'bid' | 'tender' | 'endsAt'>) => !c.bid && endRead(c);

/**
 * What the price of a car of a live sale is: the highest bid in the hall while it is on the block, the last one seen there
 * once its turn is over or when nobody follows the hall any more, a bid placed online before the sale, or its starting price.
 */
export type HallPrice = 'bid' | 'last' | 'prebid' | 'start';
export function hallPriceOf(c: Pick<Car, 'id' | 'house' | 'hall'>): HallPrice {
  const h = c.hall;
  if (h && h.bid !== null) return placeOf(c)?.is === 'now' ? 'bid' : 'last';
  return h && h.prebid !== null && h.prebid >= (h.start ?? 0) ? 'prebid' : 'start';
}
const HALL_PRICE = { bid: 'hb.bid', last: 'hb.lastBid', prebid: 'h.prebid', start: 'h.start' } as const satisfies Record<HallPrice, string>;

/**
 * What a car's price is: its current bid online (on Al Wataneya and PLC Auction, the highest bid, or none yet while its sale
 * is open, and its last one when read after the close); in a live sale, see hallPriceOf.
 */
export function priceKey(
  c: Pick<Car, 'id' | 'house' | 'hall' | 'bid' | 'tender' | 'endsAt'>,
): 'list.bids' | (typeof HALL_PRICE)[HallPrice] | 'h.noStart' | 't.high' | 't.last' | 't.noBid' {
  if (c.tender) {
    if (c.bid > 0 && endRead(c)) return 't.last';
    return c.bid > 0 || c.tender.bidAt === null || Date.now() >= c.endsAt ? 't.high' : 't.noBid';
  }
  if (!c.hall) return 'list.bids';
  return c.bid ? HALL_PRICE[hallPriceOf(c)] : 'h.noStart';
}

/**
 * The car's number as a buyer finds it at its house: the lot number on Emirates Auction, Al Wataneya, Al Qaryah and PLC
 * Auction; on Marhaba, its place in the run order when the sale page gives it, else the number of its listing.
 */
export function lotText(c: Pick<Car, 'house' | 'num' | 'hall'>, t: T): string {
  if (c.house !== 'mh') return t('list.lot', { id: c.num });
  return c.hall?.run ? t('h.run', { n: c.hall.run }) : t('h.ref', { id: c.num });
}

/** "2nd time in a sale": a car offered for the nth time, back after earlier sales that did not sell it. */
export const againText = (n: number, t: T) => (n === 2 ? t('h.again2') : n === 3 ? t('h.again3') : t('h.againN', { n }));

/** A sale in the hall past its end: the one its house announces, or eight hours on when it gives none (HALL_HOURS). */
export const pastEndText = (h: Pick<Hall, 'endsAt' | 'endSaid'>, t: T, f: Pick<Fmt, 'time'>): string =>
  h.endSaid ? t('h.saleRunsOn', { time: f.time(h.endsAt) }) : t('h.mayEndNote');

/** Where a live sale takes place: in the reader's language for a branch Raynlens knows, else as the house writes it. */
export function branchText(branch: string | null, t: T): string | null {
  if (!branch) return null;
  if (/saj+a'?a/i.test(branch)) return t('h.sajaa');
  // Al Qaryah's other yard, in Industrial Area 2: "ACA - Ind 2".
  if (/\bind(?:ustrial)?\b(?:\s*area)?\s*(?:no\.?\s*)?2\b/i.test(branch)) return t('h.ind2');
  return branch.replace(/\s+branch$/i, '');
}
