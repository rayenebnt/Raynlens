// The few figures the content script needs for each lot, to mark the cars of an Emirates Auction or a Marhaba page at the
// price the page shows now, and those of Al Wataneya at the highest offer to make. The worker makes them from the
// collected data with the site's own rules (lib/car.ts, lib/money.ts).

import { adviceOf, carOf, fixesOf, isEarlyBid, sampleOf, type Advice, type Band, type Conf } from '../lib/car';
import { awObjOf } from './aw';
import { bandOf, marginAt, profitAt, scoreOf, type CostBasis } from '../lib/money';
import type { NoValue, RepairOp, Repairs, Snapshot } from '../lib/snapshot';

/** One repair, for the box: what, counted or to check, how many (fewest, most), its range and what is counted, AED. */
export type LiteRepair = [op: RepairOp, kind: 'fix' | 'check', fewest: number, most: number, low: number, high: number, counted: number];

export interface LiteLot {
  /** Make and model. */
  name: string;
  /** The bid when the data were collected, AED: used when the page shows none. */
  bid: number;
  bids: number;
  /** Resale value, AED; null when Raynlens has none for this car. */
  resale: number | null;
  conf: Conf | null;
  /** How many identical cars for sale the value rests on (with none 'not_enough': the one there is, or none). */
  comps: number;
  maxBid: number | null;
  /** Why there is no resale value. */
  none: NoValue | null;
  /** With none 'not_enough': the car's year and mileage, which name the identical cars looked for. */
  same?: [number, number];
  /** Its fees, VAT and yard: an index in Lite.bases (most lots share Emirates Auction's standard terms). */
  basis: number;
  /** Repairs counted, AED: from its inspection report ('report') or typical of inspected cars like it ('typical'). */
  repairs: number | null;
  repairsFrom: Repairs['basis'] | null;
  /** Their range, AED, and for the total cost's sentence: the repairs the report is sure of, out of its lines. */
  repairsRange: { low: number; high: number; fixes: number; lines: number } | null;
  /** Each repair counted or to check, as the report gives them: the dearest first. */
  repairLines?: LiteRepair[];
  /** Marhaba: a car of a live sale, its starting price and the highest bid placed online before it (AED, null when none). */
  hall?: { start: number | null; prebid: number | null };
  /** Al Wataneya: sold by sealed offers. No price to rate: it is marked at its max bid, the highest offer to make. */
  sealed?: true;
}

export interface Lite {
  /** When the data were collected. */
  at: string;
  /** The example whose figures everyone sees. */
  sample: string;
  /** Without the repairs, which each lot has its own. */
  bases: Omit<CostBasis, 'repairs'>[];
  lots: Record<string, LiteLot>;
  /** Al Wataneya's id of each of its vehicles (its pages' ?obj=…), lower case: the key of the car in `lots`. */
  aw: Record<string, string>;
}

export function liteOf(snap: Snapshot): Lite {
  const cars = snap.lots.map((l) => carOf(l, snap.photoSheets));
  const bases: Omit<CostBasis, 'repairs'>[] = [];
  const index = new Map<string, number>();
  const lots: Record<string, LiteLot> = {};
  const aw: Record<string, string> = {};
  for (const c of cars) {
    if (c.house === 'aw') {
      const obj = awObjOf(c.url);
      if (obj) aw[obj] = c.id;
    }
    const basis: Omit<CostBasis, 'repairs'> = { fees: c.fees, vat: c.vat, city: c.city };
    const key = JSON.stringify(basis);
    let i = index.get(key);
    if (i === undefined) {
      i = bases.push(basis) - 1;
      index.set(key, i);
    }
    lots[c.id] = {
      name: c.name,
      bid: c.bid,
      bids: c.bids,
      // A car of a live sale with no price yet carries the value kept for its first price: markAt rates it at the
      // starting price its page shows.
      resale: c.resale ?? c.later?.resale ?? null,
      conf: c.conf ?? c.later?.conf ?? null,
      comps: c.compsTotal,
      maxBid: c.maxBid ?? c.later?.maxBid ?? null,
      none: c.none,
      ...(c.none === 'not_enough' && c.year !== null && c.km !== null ? { same: [c.year, c.km] as [number, number] } : {}),
      basis: i,
      repairs: c.repairs?.cost ?? null,
      repairsFrom: c.repairs?.basis ?? null,
      repairsRange: c.repairs ? { low: c.repairs.low, high: c.repairs.high, fixes: fixesOf(c.repairs), lines: c.repairs.lines.length } : null,
      ...(c.repairs?.lines.length
        ? { repairLines: c.repairs.lines.map((l): LiteRepair => [l.op, l.kind, l.qty[0], l.qty[1], l.low, l.high, l.cost]) }
        : {}),
      ...(c.hall ? { hall: { start: c.hall.start, prebid: c.hall.prebid } } : {}),
      ...(c.tender?.sealed ? { sealed: true as const } : {}),
    };
  }
  return { at: snap.at, sample: sampleOf(cars), bases, lots, aw };
}

/** A lot's verdict at a bid. */
export type Mark =
  | { band: 'none'; bid: number; sealed?: undefined }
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
      /** Sealed offers: the verdict is the max offer, at which `bid` is; its score means nothing to show. */
      sealed?: true;
    };

/**
 * The price of a car of a live sale, before it: the starting price the page shows (else the one collected), or the
 * highest bid placed online when it is higher. 0 when there is none yet.
 */
export const hallPrice = (lot: LiteLot, start: number | null) => Math.max(start ?? lot.hall?.start ?? 0, lot.hall?.prebid ?? 0);

/** That price is the online pre-bid, not the starting price. */
export const atPrebid = (lot: LiteLot, start: number | null) => (lot.hall?.prebid ?? 0) > 0 && (lot.hall?.prebid ?? 0) >= (start ?? lot.hall?.start ?? 0);

/** The price to mark a car at: the bid its page shows (else the one collected); for a live sale, its price before it. */
export const priceOn = (lot: LiteLot, onPage: number | null) =>
  lot.sealed ? Math.max(0, lot.maxBid ?? 0) : lot.hall ? hallPrice(lot, onPage) : (onPage ?? lot.bid);

export function markAt(lite: Lite, lot: LiteLot, bid: number): Mark {
  const terms = lite.bases[lot.basis];
  if (lot.resale === null || lot.conf === null || lot.maxBid === null || !terms) return { band: 'none', bid };
  // A car of a live sale without a price yet: no verdict until it has one.
  if (lot.hall && bid <= 0) return { band: 'none', bid };
  const basis: CostBasis = { ...terms, repairs: lot.repairs };
  const margin = marginAt(basis, lot.resale, bid);
  const score = scoreOf(margin, lot.conf);
  const band = bandOf(score);
  const maxBid = lot.maxBid;
  return {
    band,
    bid,
    score,
    resale: lot.resale,
    conf: lot.conf,
    maxBid,
    profit: profitAt(basis, lot.resale, bid),
    margin,
    advice: adviceOf({ maxBid, bid, band, conf: lot.conf, margin }),
    early: !lot.sealed && isEarlyBid(bid, maxBid),
    ...(lot.sealed ? { sealed: true as const } : {}),
  };
}
