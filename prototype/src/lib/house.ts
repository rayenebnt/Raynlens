// The auction houses a car comes from: Emirates Auction, whose lots close online one by one; Marhaba, whose cars come up
// one after another in a live sale, in the hall at Al Sajaa (Sharjah) and online at the same time; Al Wataneya, whose
// vehicles are sold online, closing together, each showing its highest bid; and Al Qaryah, whose live sales go as
// Marhaba's, in one of its two halls in Sharjah and online.
// Each house has a neutral marker: two letters, no colour and no logo of its own.

import { bidUnread, hallOver, isUsual, type Car, type House } from './car';
import type { Fmt, T } from './i18n';

export const HOUSES: House[] = ['ea', 'mh', 'aw', 'aq'];
export const HOUSE_MARK: Record<House, string> = { ea: 'EA', mh: 'MH', aw: 'AW', aq: 'AQ' };
export const houseName = (h: House, t: T) => t(`h.${h}`);
/** The name as a filter or a tag gives it: "Marhaba". */
export const houseShort = (h: House, t: T) => t(h === 'ea' ? 'h.ea' : `h.${h}Short`);

/** The houses whose cars come up one after another in a live sale, in the hall and online. The others sell online. */
export const inHall = (h: House | null) => h === 'mh' || h === 'aq';
/** The houses that give no inspection report: their pages declare the car's damage and state themselves. */
export const declares = (h: House) => h === 'mh' || h === 'aq';
/** Al Qaryah's list of cars: the address of a car whose own page is not known (its card was seen in a list). */
const AQ_LIST = 'https://alqaryahauction.com/vehicle';
export const listOnly = (c: Pick<Car, 'house' | 'url'>) => c.house === 'aq' && c.url === AQ_LIST;
/** A live sale over: what its house lets know of a car's result. Marhaba takes it off its lists; Al Qaryah's say nothing. */
export const pendingKey = (h: House) => (h === 'aq' ? 'h.pendingAq' : 'h.pending');

/** When an Al Wataneya bid was read, in words: "at 15:05", with the day once that is not today. */
export const whenRead = (ms: number, now: number, t: T, f: Pick<Fmt, 'day' | 'time'>): string =>
  f.day(ms) === f.day(now) ? t('t.at', { time: f.time(ms) }) : t('t.on', { day: f.day(ms), time: f.time(ms) });

/**
 * The word for a car with no price to judge (lib/car.ts isNoBid): no price yet at Marhaba, or none seen once its sale is
 * over; on Al Wataneya its bid not read, no bid yet, or none seen once its bids are closed.
 */
export const noBidKey = (c: Pick<Car, 'hall' | 'tender' | 'bid' | 'atMax' | 'endsAt'>) => {
  if (c.hall) return Date.now() >= hallOver(c.hall) ? 'bandShort.noPrice' : 'band.noPrice';
  return bidUnread(c) ? 'band.unread' : Date.now() >= c.endsAt ? 'bandShort.noBid' : 'band.noBid';
};

/**
 * A band's name for one car: a car with a resale value but no price yet is "no price yet" (on Al Wataneya, "no bid yet"),
 * not "no resale value"; one whose max bid comes from other auctions, "profit unknown".
 */
export function bandName(c: Pick<Car, 'band' | 'none' | 'hall' | 'tender' | 'bid' | 'atMax' | 'endsAt' | 'usual'>, t: T): string {
  if (c.band !== 'none') return t(`band.${c.band}`);
  if (c.none === 'no_bid' || c.none === 'no_price') return t(noBidKey(c));
  return t(isUsual(c) ? 'us.band' : 'band.none');
}

/** A band's short name where cars are counted or filtered: "no score" holds the cars with no value and those with no price. */
export const bandShortCount = (b: Car['band'], t: T) => (b === 'none' ? t('stat.none') : t(`bandShort.${b}`));

/** An Al Wataneya car whose highest bid was read once its sale was over: how that sale ended is known. */
export const endRead = (c: Pick<Car, 'tender' | 'endsAt'>) => !!c.tender && c.tender.bidAt !== null && c.tender.bidAt >= c.endsAt && Date.now() >= c.endsAt;
/** The same, with no bid at all: nobody won it. */
export const endedNoBid = (c: Pick<Car, 'bid' | 'tender' | 'endsAt'>) => !c.bid && endRead(c);

/**
 * What a car's price is: its current bid online (on Al Wataneya, the highest bid, or none yet while its sale is open, and
 * its last one when read after the close); before a live sale, its starting price or a bid placed online.
 */
export function priceKey(
  c: Pick<Car, 'hall' | 'bid' | 'tender' | 'endsAt'>,
): 'list.bids' | 'h.start' | 'h.prebid' | 'h.noStart' | 't.high' | 't.last' | 't.noBid' {
  if (c.tender) {
    if (c.bid > 0 && endRead(c)) return 't.last';
    return c.bid > 0 || c.tender.bidAt === null || Date.now() >= c.endsAt ? 't.high' : 't.noBid';
  }
  if (!c.hall) return 'list.bids';
  if (!c.bid) return 'h.noStart';
  return c.hall.prebid !== null && c.hall.prebid >= (c.hall.start ?? 0) ? 'h.prebid' : 'h.start';
}

/**
 * The car's number as a buyer finds it at its house: the lot number on Emirates Auction, Al Wataneya and Al Qaryah; on
 * Marhaba, its place in the run order when the sale page gives it, else the number of its listing.
 */
export function lotText(c: Pick<Car, 'house' | 'num' | 'hall'>, t: T): string {
  if (c.house !== 'mh') return t('list.lot', { id: c.num });
  return c.hall?.run ? t('h.run', { n: c.hall.run }) : t('h.ref', { id: c.num });
}

/** "2nd time in a sale": a car offered for the nth time, back after earlier sales that did not sell it. */
export const againText = (n: number, t: T) => (n === 2 ? t('h.again2') : n === 3 ? t('h.again3') : t('h.againN', { n }));

/** Where a live sale takes place: in the reader's language for a branch Raynlens knows, else as the house writes it. */
export function branchText(branch: string | null, t: T): string | null {
  if (!branch) return null;
  if (/saj+a'?a/i.test(branch)) return t('h.sajaa');
  // Al Qaryah's other yard, in Industrial Area 2: "ACA - Ind 2".
  if (/\bind(?:ustrial)?\b(?:\s*area)?\s*(?:no\.?\s*)?2\b/i.test(branch)) return t('h.ind2');
  return branch.replace(/\s+branch$/i, '');
}
