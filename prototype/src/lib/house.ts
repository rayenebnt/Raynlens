// The auction houses a car comes from: Emirates Auction, whose lots close online one by one; Marhaba, whose cars come up
// one after another in a live sale, in one of its halls in Sharjah and online at the same time; Al Wataneya, whose
// vehicles are sold online, closing together, each showing its highest bid; Al Qaryah, whose live sales go as
// Marhaba's, in one of its two halls in Sharjah and online; PLC Auction, which bids online for its buyers at the
// auctions of other houses, each car closing at its own time; Copart, whose cars come up one after another in live
// sales held online; and Gulf Cars Auction, whose live sales go as Marhaba's, in its hall in Sharjah and online.
// Each house has a neutral marker: two letters, no colour and no logo of its own.

import { bidUnread, hallOver, isOpen, isUsual, TENDER_DAYS, type Car, type Hall, type House, type Outcome, type Result } from './car';
import { placeOf } from './hall-now';
import type { Fmt, Key, T } from './i18n';
import { LISTS } from './light';
import type { CostKey } from './money';

export { branchText, hallName } from './branch';
export { byPages } from './lot';

/** The houses, in the order the site gives them. */
export const HOUSES: House[] = ['ea', 'mh', 'aw', 'aq', 'pl', 'cp', 'gc'];
export const HOUSE_MARK: Record<House, string> = { ea: 'EA', mh: 'MH', aw: 'AW', aq: 'AQ', pl: 'PL', cp: 'CP', gc: 'GC' };
export const houseName = (h: House, t: T) => t(`h.${h}`);
/** The name as a filter or a tag gives it: "Marhaba". */
export const houseShort = (h: House, t: T) => t(h === 'ea' ? 'h.ea' : `h.${h}Short`);

/** The houses whose cars come up one after another in a live sale, in the hall and online. The others sell online. */
export const inHall = (h: House | null) => h === 'mh' || h === 'aq' || h === 'gc';
/** The same, with the one whose live sales are held online alone (Copart): a sale of theirs has a start, its cars no close of their own. */
export const inTurn = (h: House | null) => inHall(h) || h === 'cp';
/** The texts that speak of a hall have a second one, for a live sale held online: the same key, then « On ». */
type SaidOf = { [K in Key]: `${K}On` extends Key ? K : never }[Key];
export const liveKey = <K extends SaidOf>(h: House, key: K): K | `${K}On` => (inHall(h) ? key : `${key}On`);
/** What says when a live sale is: in the hall, or online (Copart's). */
export const saleLabel = (h: House) => (inHall(h) ? 'h.saleLbl' : 'h.saleLblOnline');
/** A car whose own page has no address to give, or is gone: its link opens the list of its house (lib/light.ts LISTS). */
export const listOnly = (c: Pick<Car, 'house' | 'url'>) => c.url !== null && c.url === (LISTS as Partial<Record<House, string>>)[c.house];

/** What a house calls its own fees, where the usual words are not its own. */
const OWN_FEES = { admin: 'fee.cpAdmin', loading: 'fee.cpLot', possession: 'fee.cpTitle' } as const;
export const ownFee = (h: House, k: CostKey): (typeof OWN_FEES)[keyof typeof OWN_FEES] | null =>
  h === 'cp' && (k === 'admin' || k === 'loading' || k === 'possession') ? OWN_FEES[k] : null;

/** The colour of what became of a car (lib/outcome.ts): green once sold, or most likely so; amber while its seller has yet to say;
 *  grey when it was not: red stands for a risk, and there is none left to take. */
export const OUTCOME_BAND = { sold: 'good', likely: 'good', waiting: 'fair', unlikely: 'none', unsold: 'none' } as const satisfies Record<Outcome, Car['band']>;
/** Gulf Cars Auction shows what became of its cars minutes after their sale (outcome.ts): until then, and a little longer, it is to come. */
const TOLD_MS = 3 * 3_600_000;
/** The word for a car whose turn is over, while nothing tells what became of it. */
export const untoldKey = (c: { house: House; hall: Pick<Hall, 'endsAt' | 'over'> | null }, now: number): 'oc.later' | 'oc.unknown' =>
  c.house === 'gc' && c.hall && now < hallOver(c.hall) + TOLD_MS ? 'oc.later' : 'oc.unknown';
/** What says so, in a sentence. */
export function whyText(c: { house: House; hall: Pick<Hall, 'greenBid' | 'left'> | null }, { why }: Result, t: T, f: Pick<Fmt, 'day' | 'aed'>): string {
  const house = houseShort(c.house, t);
  const at = c.hall?.greenBid ?? null;
  const left = c.hall?.left ?? null;
  if (why === 'light') return at !== null ? t('oc.why.lightAt', { aed: f.aed(at) }) : t('oc.why.light');
  if (why === 'left') return left !== null ? t('oc.why.left', { house, day: f.day(left) }) : t('oc.why.away');
  if (why === 'seller') return t(c.house === 'ea' ? 'oc.why.sellerEa' : 'oc.why.seller');
  if (why === 'approval') return t('oc.why.approval', { min: TENDER_DAYS.min, max: TENDER_DAYS.max });
  return why === 'back' || why === 'kept' || why === 'withdrawn' ? t(`oc.why.${why}`, { house }) : t(`oc.why.${why}`);
}

/** When a bid of Al Wataneya, PLC Auction or Copart was read, in words: "at 15:05", with the day once that is not today. */
export const whenRead = (ms: number, now: number, t: T, f: Pick<Fmt, 'day' | 'time'>): string =>
  f.day(ms) === f.day(now) ? t('t.at', { time: f.time(ms) }) : t('t.on', { day: f.day(ms), time: f.time(ms) });

/**
 * What is missing for a car with no price to judge (lib/car.ts isNoBid): a first bid, or one that Raynlens did not see once its
 * sale is over; on Al Wataneya, its bid not read; the price of a car sold without an auction, not read. It speaks of the bids, never
 * of a price: « no price yet » was read as « no estimate », though its max bid is known.
 */
export const noBidKey = (c: Pick<Car, 'hall' | 'tender' | 'bid' | 'atMax' | 'endsAt' | 'fixed'>) => {
  if (c.fixed) return 'pl.noPrice';
  if (bidUnread(c)) return 'band.unread';
  return isOpen(c, Date.now()) ? 'band.noBid' : c.hall ? 'band.unseen' : 'bandShort.noBid';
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

/** A band's short name where cars are counted or filtered: "no verdict" holds the cars with no value and those with no price. */
export const bandShortCount = (b: Car['band'], t: T) => (b === 'none' ? t('f.noBand') : t(`bandShort.${b}`));

/** A car of Al Wataneya or PLC Auction whose highest bid was read once its sale was over: it is its last one. */
export const endRead = (c: Pick<Car, 'tender' | 'endsAt'>) => !!c.tender && c.tender.bidAt !== null && c.tender.bidAt >= c.endsAt && Date.now() >= c.endsAt;

/**
 * What the price of a car of a live sale is: the highest bid of the sale while it is on the block, the last one seen there
 * once its turn is over or when nobody follows the sale any more, a bid placed online before it, or its starting price.
 */
export type HallPrice = 'bid' | 'last' | 'prebid' | 'start';
export function hallPriceOf(c: Pick<Car, 'id' | 'house' | 'hall'>): HallPrice {
  const h = c.hall;
  if (h && h.bid !== null) return placeOf(c)?.is === 'now' ? 'bid' : 'last';
  return h && (!inHall(c.house) || (h.prebid !== null && h.prebid >= (h.start ?? 0))) ? 'prebid' : 'start';
}
const HALL_PRICE = { bid: 'hb.bid', last: 'hb.lastBid', prebid: 'h.prebid', start: 'h.start' } as const satisfies Record<HallPrice, string>;

/**
 * What a car's price is: its current bid online (on Al Wataneya and PLC Auction, the highest bid, or none yet while its sale
 * is open, and its last one when read after the close); in a live sale, see hallPriceOf. Copart's has no starting price: with no
 * bid yet, none was placed online.
 */
export function priceKey(
  c: Pick<Car, 'id' | 'house' | 'hall' | 'bid' | 'tender' | 'endsAt'>,
): 'list.bids' | (typeof HALL_PRICE)[HallPrice] | 'hb.bidOn' | 'h.noStart' | 't.high' | 't.last' | 't.noBid' {
  if (c.tender) {
    if (c.bid > 0 && endRead(c)) return 't.last';
    return c.bid > 0 || c.tender.bidAt === null || Date.now() >= c.endsAt ? 't.high' : 't.noBid';
  }
  if (!c.hall) return 'list.bids';
  if (!c.bid && inHall(c.house)) return 'h.noStart';
  const is = hallPriceOf(c);
  return is === 'bid' ? liveKey(c.house, 'hb.bid') : HALL_PRICE[is];
}
/** What is said of a car on the block that nobody has bid on (`last`: once its hall is no longer followed): the amount shown is the opening price,
 *  or there is none, its house having set no starting price. */
export const nobodyKey = (amount: number | null, last: boolean) =>
  amount === null ? (last ? 'hb.nobodyLast' : 'hb.nobodyYet') : last ? 'hb.noBidLast' : 'hb.noBidYet';
/** It is the bid of the live sale, as it goes. */
export const isLivePrice = (key: ReturnType<typeof priceKey>) => key === 'hb.bid' || key === 'hb.bidOn';

/**
 * The car's number as a buyer finds it at its house: the lot number on Emirates Auction, Al Wataneya, Al Qaryah and PLC
 * Auction; on Marhaba and Gulf Cars Auction, its place in the run order when the sale's list gives it, else the number of its listing.
 */
export function lotText(c: Pick<Car, 'house' | 'num' | 'hall'>, t: T): string {
  if (c.house !== 'mh' && c.house !== 'gc') return t('list.lot', { id: c.num });
  return c.hall?.run ? t('h.run', { n: c.hall.run }) : t('h.ref', { id: c.num });
}

/** "2nd time in a sale": a car offered for the nth time, back after earlier sales that did not sell it. */
export const againText = (n: number, t: T) => (n === 2 ? t('h.again2') : n === 3 ? t('h.again3') : t('h.againN', { n }));

/** A sale in the hall past its end: the one its house announces, or eight hours on when it gives none (HALL_HOURS). */
export const pastEndText = (h: Pick<Hall, 'endsAt' | 'endSaid'>, t: T, f: Pick<Fmt, 'time'>): string =>
  h.endSaid ? t('h.saleRunsOn', { time: f.time(h.endsAt) }) : t('h.mayEndNote');
