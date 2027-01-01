// The few figures the content script needs for each lot, to mark the cars of an Emirates Auction or a Marhaba page at the
// price the page shows now (on Al Wataneya, the highest bid; with none yet, at the max bid). The worker makes them from the
// collected data, or for Al Qaryah, PLC Auction and Copart from the server's estimates, with the site's own rules
// (lib/car.ts, lib/money.ts).

import {
  adviceOf,
  bidUnread,
  carOf,
  declares,
  hasEnd,
  heavyOf,
  isEarlyBid,
  isUnsold,
  keyOf,
  kmWhyOf,
  openUntil,
  resultOf,
  sampleOf,
  type Advice,
  type Band,
  type Car,
  type Conf,
  type Hall,
  type KmWhy,
  type Result,
  type Usual,
} from '../lib/car';
import { awObjOf } from './aw';
import type { Out } from '../lib/late';
import { bandAt, marginAt, profitAt, scoreOf, type CostBasis } from '../lib/money';
import type { ForecastUsed, NoValue, Repairs, Snapshot, SnapshotLot } from '../lib/snapshot';

/** Why a value is of low confidence, as the site says it: a car sold as a total loss, a forecast, an average price, few
 *  identical cars, its mileage, the findings of the inspection or of the house (Marhaba, Al Qaryah, Copart). */
export type LowWhy = 'totalled' | 'wreck' | 'forecast' | 'average' | 'few' | 'km' | 'report' | 'declared' | 'other';

export interface LiteLot {
  /** Make and model. */
  name: string;
  /** The bid when the data were collected, AED: used when the page shows none. */
  bid: number;
  bids: number;
  /** Resale value, AED; null when Raynlens has none for this car. */
  resale: number | null;
  conf: Conf | null;
  /** How many identical cars for sale the value rests on; for a forecast, how many of the closest. */
  comps: number;
  /** With fewer than two of them, the value rests on the average price of the model, to credit (lib/lot.ts AVERAGES). */
  avg?: true;
  /** The value, and so the max bid, is a forecast from the closest cars of the model (lib/lot.ts). */
  fc?: ForecastUsed;
  /** For a value of low confidence: why. */
  why?: LowWhy;
  maxBid: number | null;
  /** Without a resale value: the max bid that comes from identical cars at auction, or others of the model (lib/car.ts
   *  Usual), and its profit unknown. Its `hidden` amount only stands in, as with `pub`. */
  usual?: Usual;
  /** Why there is no resale value. */
  none: NoValue | null;
  /** For a forecast that counts the car at the usual mileage for its age: why (no key, a wrong meter…). */
  kmWhy?: KmWhy;
  /** What « Mes critères » look at (lib/criteria.ts), with the house of the page and the place of the lot's basis. The
   *  year also names the cars looked for, when none is for sale. */
  make: string;
  year: number | null;
  km: number | null;
  /** Made to GCC specs. */
  gcc?: true;
  /** Its fees, VAT and yard: an index in Lite.bases (most lots share Emirates Auction's standard terms). */
  basis: number;
  /** Repairs counted, AED: what it takes to pass the vehicle test, from its inspection report ('report'), the damage its house
   *  declares ('damage') or typical of inspected cars like it ('typical'). */
  repairs: number | null;
  repairsFrom: Repairs['basis'] | null;
  /** Its other repairs, AED, which are not counted; absent when it has none. */
  others?: number;
  /** Its damage is not known yet: its repairs are those of an average car. */
  guess?: true;
  /** The damage its house declares that no repair price covers, in its words: those repairs are not all of them. */
  heavy?: string[];
  /** Sold as a total loss: what its repairs count, half of its value or what its declared damage takes (lib/lot.ts Repairs). */
  totalled?: 'half' | 'least';
  /** Marhaba, Al Qaryah, Copart: a car of a live sale, its starting price and the highest bid placed online before it (AED, null
   *  when none). `online`: its sale is held online, its page shows that bid and there is no starting price (Copart). `placed`: its page
   *  shows that bid in place of the starting price, once there is one (Gulf Cars Auction). `ahead`: its hall is under way and has not
   *  come to it yet. */
  hall?: { start: number | null; prebid: number | null; bid?: number; greenBid?: number; left?: number; online?: true; placed?: true; ahead?: true };
  /** Al Wataneya, PLC Auction: its price is its highest bid. With none yet, no price to rate: it is marked at its max bid,
   *  the highest bid to make. */
  aw?: true;
  /** PLC Auction: sold at a fixed price, its bid here. Marked at its max price when that is not known. */
  fixed?: true;
  /** Al Wataneya: Raynlens has not read its highest bid yet. Unless its page shows it, nothing can be said of its bids,
   *  not even that there are none. */
  unread?: true;
  /** From when the car can have been won, as the site's car page asks it (screens/Bought.tsx, canWin): its lot or its
   *  bids close, or its live sale starts. */
  ends: number;
  /** Nobody won it, and that is sure: its bids closed without any, or it is for sale again. */
  unsold?: true;
  /** What became of it, once its sale is over, and what tells it (lib/outcome.ts); absent when nothing does. */
  result?: Result;
  /** A car the Raynlens site leaves out: of PLC Auction, Emirates Auction's or Copart's own, there under that house, one at a fixed
   *  price or one whose end is not known; of Copart, one whose page does not say when it is sold. It cannot be noted won, nor
   *  followed. */
  apart?: true;
  /** A car of a page that the Raynlens site does not have, or not yet: nobody of the team read it. It cannot be noted won. */
  off?: true;
  /** All but Emirates Auction: when its sale is over (the live sale, 2 h past its announced end; the bids' close). The
   *  verdict then says so. Not for Emirates Auction: the page of a closed lot leads elsewhere. */
  over?: number;
  /**
   * The figures are left out (the server's data for an account without a subscription, lib/lot.ts Pub): the verdict is
   * the server's, at the bid it last saw. The figures here only stand in, never shown.
   */
  pub?: { band: Band; early: boolean };
}

export interface Lite {
  /** When the data were collected. */
  at: string;
  /** The server does not give them now: why, and whether these are its last ones (lib/late.ts). */
  out?: Out;
  /** The example whose figures everyone sees; '' when it is not among these cars. */
  sample: string;
  /** Without the repairs, which each lot has its own. */
  bases: Omit<CostBasis, 'repairs'>[];
  lots: Record<string, LiteLot>;
  /** Al Wataneya's id of each of its vehicles (its pages' ?obj=…), lower case: the key of the car in `lots`. */
  aw: Record<string, string>;
  /** Gulf Cars Auction's lot number of each of its cars (its pages' /all-vehicle/…), in capitals: the key of the car in `lots`. Not there
   *  in a copy that an older version kept. */
  gc?: Record<string, string>;
  /** Al Qaryah: of the cars asked for, those the Raynlens site has a photo of, by key; left out when the server does not say. */
  pics?: string[];
  /** Al Qaryah, on the page of a car that opened by itself (carpager.ts): how many of these pages were read, and how many are left. */
  reading?: { read: number; left: number };
  /** PLC Auction: the key of each of the cars asked for, by its name there ("41-12345678"). */
  refs?: Record<string, string>;
}

/** As the site explains a value of low confidence (screens/car/parts.tsx, watchText). */
const lowWhy = ({ valueNotes: notes, ...c }: Pick<Car, 'valueNotes' | 'house' | 'same'>): LowWhy =>
  notes.includes('totalled')
    ? 'totalled'
    : notes.includes('wreck')
      ? 'wreck'
      : notes.includes('flood') || notes.includes('no_start')
        ? declares(c)
          ? 'declared'
          : 'report'
        : notes.includes('closest')
          ? 'forecast'
          : notes.includes('average')
            ? 'average'
            : notes.includes('few')
              ? 'few'
              : notes.includes('high_km')
                ? 'km'
                : 'other';

/** No data to show: the server does not answer, or no longer takes this version of the extension. */
export const noLots = (out: Exclude<Out, 'old'>): Lite => ({ at: new Date().toISOString(), out, sample: '', bases: [], lots: {}, aw: {} });

/** The estimates of the cars of a page come without a photo sheet, and none of them is the example. `off`: those the Raynlens site
 *  does not have, by key. */
export const NO_SHEETS = { width: 0, height: 0, photoWidth: 0, photoHeight: 0 };
export function liteOfLots(lots: SnapshotLot[], at = new Date(), off: string[] = []): Lite {
  const refs = Object.fromEntries(lots.flatMap((l) => (l.house === 'pl' && l.ref ? [[l.ref, keyOf(l)]] : [])));
  const lite = liteOf({ at: at.toISOString(), lots, photoSheets: NO_SHEETS });
  for (const key of off) if (lite.lots[key]) lite.lots[key].off = true;
  return { ...lite, sample: '', refs };
}

/** A hall is taken to be where its last car came up for this long: it may be at its break. */
const LATELY_MS = 30 * 60_000;
const hallKey = (c: Car, h: Hall) => `${c.house}-${h.id}-${h.lane ?? ''}`;
/** The furthest place each hall under way has come to, by the cars seen on its block. */
function reachedIn(cars: Car[], now: number): Map<string, number> {
  const reached = new Map<string, number>();
  for (const c of cars) {
    if (!c.hall || c.hall.up === null || c.hall.run === null || now - c.hall.up > LATELY_MS) continue;
    const key = hallKey(c, c.hall);
    reached.set(key, Math.max(reached.get(key) ?? 0, c.hall.run));
  }
  return reached;
}

export function liteOf(snap: Pick<Snapshot, 'at' | 'lots' | 'photoSheets'>): Lite {
  const cars = snap.lots.map((l) => carOf(l, snap.photoSheets));
  const bases: Omit<CostBasis, 'repairs'>[] = [];
  const index = new Map<string, number>();
  const lots: Record<string, LiteLot> = {};
  const aw: Record<string, string> = {};
  const gc: Record<string, string> = {};
  const now = Date.now();
  const reached = reachedIn(cars, now);
  const isAhead = (c: Car, h: Hall) => h.up === null && h.done === null && h.run !== null && h.run > (reached.get(hallKey(c, h)) ?? Infinity);
  for (const c of cars) {
    if (c.house === 'aw') {
      const obj = awObjOf(c.url);
      if (obj) aw[obj] = c.id;
    }
    if (c.house === 'gc') gc[c.num.toUpperCase()] = c.id;
    const basis: Omit<CostBasis, 'repairs'> = { fees: c.fees, vat: c.vat, city: c.city };
    const key = JSON.stringify(basis);
    let i = index.get(key);
    if (i === undefined) {
      i = bases.push(basis) - 1;
      index.set(key, i);
    }
    const result = resultOf(c, now);
    lots[c.id] = {
      name: c.name,
      bid: c.bid,
      bids: c.bids,
      // A car with no price yet carries the value kept for its first one: markAt gives its max bid, and rates it at the
      // price its page shows.
      resale: c.resale ?? c.later?.resale ?? null,
      conf: c.conf ?? c.later?.conf ?? null,
      comps: c.compsTotal,
      ...(c.average ? { avg: true as const } : {}),
      ...(c.forecast ? { fc: c.forecast } : {}),
      ...((c.conf ?? c.later?.conf) === 'low' ? { why: lowWhy(c) } : {}),
      maxBid: c.maxBid ?? c.later?.maxBid ?? null,
      ...(c.usual ? { usual: c.usual } : {}),
      none: c.none,
      ...(c.forecast?.km !== undefined ? { kmWhy: kmWhyOf(c) } : {}),
      make: c.make,
      year: c.year,
      km: c.km,
      ...(c.specs === 'GCC' ? { gcc: true as const } : {}),
      basis: i,
      repairs: c.repairs?.cost ?? null,
      repairsFrom: c.repairs?.basis ?? null,
      ...(c.repairs?.other && !heavyOf(c).length ? { others: c.repairs.other } : {}),
      ...(c.repairs?.unread ? { guess: true as const } : {}),
      ...(heavyOf(c).length ? { heavy: heavyOf(c) } : {}),
      ...(c.repairs?.totalled ? { totalled: c.repairs.totalled } : {}),
      ...(c.hall
        ? {
            hall: {
              ...hallIn(c.hall),
              ...(c.house === 'cp' ? { online: true as const } : c.house === 'gc' ? { placed: true as const } : {}),
              ...(isAhead(c, c.hall) ? { ahead: true as const } : {}),
            },
          }
        : {}),
      ...(c.tender ? { aw: true as const } : {}),
      ...(c.fixed ? { fixed: true as const } : {}),
      ...(bidUnread(c) ? { unread: true as const } : {}),
      ends: c.hall ? c.hall.at : c.endsAt,
      ...(isUnsold(c, now) ? { unsold: true as const } : {}),
      ...(result && c.house !== 'ea' ? { result } : {}),
      ...((c.house === 'cp' && c.hall?.undated) || (c.house === 'pl' && (c.same || c.fixed || !hasEnd(c))) ? { apart: true as const } : {}),
      ...(c.house !== 'ea' ? { over: openUntil(c) } : {}),
      ...(c.pub?.hidden ? { pub: { band: c.pub.band, early: c.pub.early } } : {}),
    };
  }
  return { at: snap.at, sample: sampleOf(cars), bases, lots, aw, gc };
}

const hallIn = ({ start, prebid, bid, greenBid, left }: Hall): NonNullable<LiteLot['hall']> => ({
  start,
  prebid,
  ...(bid !== null ? { bid } : {}),
  ...(greenBid !== null ? { greenBid } : {}),
  ...(left !== null ? { left } : {}),
});

/** A lot's verdict at a bid. */
export type Mark =
  | { band: 'none'; bid: number; noBid?: undefined }
  | {
      band: Exclude<Band, 'none'>;
      bid: number;
      score: number;
      resale: number;
      conf: Conf;
      maxBid: number;
      profit: number;
      margin: number;
      advice: Advice;
      /** The bid is still far below the max bid: no profit to promise yet. */
      early: boolean;
      /** No price yet (Marhaba without a starting price, Al Wataneya without a bid, a fixed price not read): the verdict is
       *  the max bid, at which `bid` is; its score means nothing to show. Not for a car no bid is worth: it is risky at any price. */
      noBid?: true;
      /** With noBid: its highest bid is unknown, read neither by Raynlens nor on the page. */
      unread?: true;
    };

/**
 * The price of a car of a live sale: the last bid seen in the hall, once there is one; before the sale, the starting price
 * the page shows (else the one collected), or the highest bid placed online when it is higher (at Copart and Gulf Cars Auction, the
 * page shows that bid). 0 when there is none yet.
 */
export const hallPrice = (lot: LiteLot, start: number | null) => lot.hall?.bid ?? Math.max(start ?? lot.hall?.start ?? 0, lot.hall?.prebid ?? 0);

/** What that price is. */
export function hallPriceIs(lot: LiteLot, start: number | null): 'last' | 'prebid' | 'start' {
  if (lot.hall?.bid !== undefined) return 'last';
  if (lot.hall?.online || (lot.hall?.placed && (start ?? 0) > (lot.hall.start ?? Infinity))) return 'prebid';
  const prebid = lot.hall?.prebid ?? 0;
  return prebid > 0 && prebid >= (start ?? lot.hall?.start ?? 0) ? 'prebid' : 'start';
}

/**
 * The price to mark a car at: the bid its page shows (else the one collected; on Al Wataneya, the highest bid, 0 with none
 * yet); for a live sale, its price before it, then the last bid seen in the hall.
 */
export const priceOn = (lot: LiteLot, onPage: number | null) => (lot.hall ? hallPrice(lot, onPage) : (onPage ?? lot.bid));

/** A car that can be without a price yet: of a live sale, of Al Wataneya, or sold at a fixed price, which could not be read. */
export const isUnpriced = (lot: LiteLot, price: number) => (!!lot.hall || !!lot.aw || !!lot.fixed) && price <= 0;

/** A lot's verdict at the price its page shows, else the one collected. */
export const markOn = (lite: Lite, lot: LiteLot, onPage: number | null) => markAt(lite, lot, priceOn(lot, onPage), !!lot.unread && onPage === null);

/**
 * A lot's verdict at a price; a car of Marhaba or Al Wataneya with no price yet (0), at its max bid (noBid), or « risky » at once when
 * no bid would leave the margin, as on the site (lib/car.ts bandBefore); `unread`: an Al Wataneya vehicle whose highest bid is unknown.
 */
export function markAt(lite: Lite, lot: LiteLot, price: number, unread = false): Mark {
  const terms = lite.bases[lot.basis];
  if (lot.resale === null || lot.conf === null || lot.maxBid === null || !terms) return { band: 'none', bid: price };
  // Without its figures: the server's verdict.
  if (lot.pub?.band === 'none') return { band: 'none', bid: price };
  const worth = lot.pub ? lot.pub.band !== 'risky' : lot.maxBid > 0;
  const noBid = isUnpriced(lot, price) && worth;
  const bid = noBid ? Math.max(0, lot.maxBid) : price;
  const basis: CostBasis = { ...terms, repairs: lot.repairs };
  const margin = marginAt(basis, lot.resale, bid);
  const score = scoreOf(margin, lot.conf);
  const maxBid = lot.maxBid;
  const band = lot.pub ? (lot.pub.band as Exclude<Band, 'none'>) : bandAt(score, bid, maxBid);
  return {
    band,
    bid,
    score,
    resale: lot.resale,
    conf: lot.conf,
    maxBid,
    profit: profitAt(basis, lot.resale, bid),
    margin,
    advice: adviceOf({ maxBid, bid, band, conf: lot.conf, margin, fixed: lot.fixed }),
    early: lot.pub ? lot.pub.early : !noBid && !lot.fixed && isEarlyBid(bid, maxBid),
    ...(noBid ? { noBid: true as const, ...(unread ? { unread: true as const } : {}) } : {}),
  };
}
