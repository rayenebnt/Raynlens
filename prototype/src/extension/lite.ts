// The few figures the content script needs for each lot, to mark the cars of an Emirates Auction page at the bid the page
// shows now. The worker makes them from the collected data with the site's own rules (lib/car.ts, lib/money.ts).

import { adviceOf, carOf, fixesOf, isEarlyBid, sampleOf, type Advice, type Band, type Conf } from '../lib/car';
import { bandOf, marginAt, profitAt, scoreOf, type CostBasis } from '../lib/money';
import type { NoValue, Repairs, Snapshot } from '../lib/snapshot';

export interface LiteLot {
  /** Make and model. */
  name: string;
  /** The bid when the data were collected, AED: used when the page shows none. */
  bid: number;
  bids: number;
  /** Resale value, AED; null when Raynlens has none for this car. */
  resale: number | null;
  conf: Conf | null;
  /** How many cars for sale the value rests on. */
  comps: number;
  maxBid: number | null;
  /** Why there is no resale value. */
  none: NoValue | null;
  /** With none 'too_far': the car's year, and the year of the closest car of this model for sale. */
  far?: [number, number];
  /** Its fees, VAT and yard: an index in Lite.bases (most lots share Emirates Auction's standard terms). */
  basis: number;
  /** Repairs counted, AED: from its inspection report ('report') or typical of inspected cars like it ('typical'). */
  repairs: number | null;
  repairsFrom: Repairs['basis'] | null;
  /** Their range, AED, and for the total cost's sentence: the repairs the report is sure of, out of its lines. */
  repairsRange: { low: number; high: number; fixes: number; lines: number } | null;
}

export interface Lite {
  /** When the data were collected. */
  at: string;
  /** The example whose figures everyone sees. */
  sample: string;
  /** Without the repairs, which each lot has its own. */
  bases: Omit<CostBasis, 'repairs'>[];
  lots: Record<string, LiteLot>;
}

export function liteOf(snap: Snapshot): Lite {
  // The extension marks Emirates Auction's pages: Marhaba's cars have no place in it.
  const cars = snap.lots.filter((l) => (l.house ?? 'ea') === 'ea').map((l) => carOf(l, snap.photoSheets));
  const bases: Omit<CostBasis, 'repairs'>[] = [];
  const index = new Map<string, number>();
  const lots: Record<string, LiteLot> = {};
  for (const c of cars) {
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
      resale: c.resale,
      conf: c.conf,
      comps: c.compsTotal,
      maxBid: c.maxBid,
      none: c.none,
      ...(c.none === 'too_far' && c.year !== null && c.nearest !== null ? { far: [c.year, c.nearest] as [number, number] } : {}),
      basis: i,
      repairs: c.repairs?.cost ?? null,
      repairsFrom: c.repairs?.basis ?? null,
      repairsRange: c.repairs ? { low: c.repairs.low, high: c.repairs.high, fixes: fixesOf(c.repairs), lines: c.repairs.lines.length } : null,
    };
  }
  return { at: snap.at, sample: sampleOf(cars), bases, lots };
}

/** A lot's verdict at a bid. */
export type Mark =
  | { band: 'none'; bid: number }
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
    };

export function markAt(lite: Lite, lot: LiteLot, bid: number): Mark {
  const terms = lite.bases[lot.basis];
  if (lot.resale === null || lot.conf === null || lot.maxBid === null || !terms) return { band: 'none', bid };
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
    early: isEarlyBid(bid, maxBid),
  };
}
