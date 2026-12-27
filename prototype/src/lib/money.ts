// What a car costs on top of its price, and how high to bid. The rules are simple on purpose, so a buyer can check them.
// Fees, VAT and deposit come from the lot's own terms on Emirates Auction; transfer and transport are estimates; repairs
// come from the lot's inspection report, priced from published UAE prices (collector/src/repairs.ts).

import type { City, Confidence, DepositTier, Fees } from './lot.ts';

/** Margin kept when the max bid is computed: profit / (price + costs). */
export const TARGET_MARGIN = 0.1;
export const VAT_RATE = 0.05;
/** Ownership transfer in the buyer's name, which the lot terms leave to the buyer: registration, test and plates. An estimate. */
export const TRANSFER = 850;
/** Bringing the car from its yard to Dubai with a recovery truck. Estimates. */
export const TRANSPORT: Record<City, number> = {
  dubai: 450,
  sharjah: 600,
  ajman: 650,
  uaq: 750,
  abudhabi: 900,
  alain: 1000,
  rak: 1000,
  fujairah: 1000,
};
/** When the lot page does not name the yard. */
export const TRANSPORT_UNKNOWN = 700;

/** AED for one US dollar: the rate the dirham is held at since 1997. PLC Auction's prices and bids are in dollars. */
export const AED_PER_USD = 3.6725;
/** US dollars, to the 10 below, for an amount in AED: a max bid is never rounded up. */
export const usdOf = (aed: number): number => Math.floor(aed / AED_PER_USD / 10) * 10;
/** AED, to the nearest 10, for an amount in US dollars: as the server counts PLC Auction's bids (collector/src/plc.ts). */
export const aedOf = (usd: number): number => Math.round((usd * AED_PER_USD) / 10) * 10;

/** Emirates Auction's standard terms, for a lot whose page is not read yet: every lot read so far uses them. */
export const STANDARD_FEES: Fees = {
  admin: [
    { min: 0, max: 500, fee: 200, percent: null },
    { min: 501, max: 1000, fee: 350, percent: null },
    { min: 1001, max: 5000, fee: 700, percent: null },
    { min: 5001, max: 10000, fee: 750, percent: null },
    { min: 10001, max: 20000, fee: 900, percent: null },
    { min: 20001, max: 40000, fee: 1050, percent: null },
    { min: 40001, max: 60000, fee: 1300, percent: null },
    { min: 60001, max: 100000, fee: 1450, percent: null },
    { min: 100001, max: 150000, fee: 1500, percent: null },
    { min: 150001, max: null, fee: null, percent: 1 },
  ],
  loading: 100,
  possession: null,
  latePerDay: null,
};

/**
 * Deposit paid online: this share of the highest bid you want to place, within these bounds; or, with `tiers` (Al
 * Wataneya), the deposit of the first tier the bid fits in.
 */
export interface DepositRule {
  percent: number;
  min: number;
  max: number;
  tiers?: DepositTier[];
}
export const STANDARD_DEPOSIT: DepositRule = { percent: 20, min: 3000, max: 200000 };

export function depositFor(r: DepositRule, price: number): number {
  const tier = r.tiers?.find((x) => x.upTo === null || price <= x.upTo) ?? r.tiers?.at(-1);
  if (tier) return tier.deposit;
  return Math.min(r.max, Math.max(r.min, Math.round((r.percent / 100) * price)));
}

/** What the costs depend on. */
export interface CostBasis {
  fees: Fees;
  /** 5% VAT on the final price, as most lot terms say. */
  vat: boolean;
  city: City | null;
  /** Repairs counted, AED: from the inspection report, or typical of inspected cars like it. Null: not known. */
  repairs: number | null;
}

export type CostKey = 'admin' | 'agent' | 'vat' | 'loading' | 'possession' | 'transfer' | 'transport' | 'repairs';
export interface CostLine {
  key: CostKey;
  amount: number;
  /** An estimate, not a figure from the lot's terms. */
  estimate: boolean;
}

/** The administrative fee of the price's tier, before VAT: an amount, a share of the price, or both (Copart). */
export function adminFee(fees: Fees, price: number): number {
  const p = Math.round(price);
  const tier = fees.admin.find((x) => p >= x.min && (x.max === null || p <= x.max)) ?? fees.admin[fees.admin.length - 1];
  return tier ? (tier.fee ?? 0) + Math.round(((tier.percent ?? 0) / 100) * p) : 0;
}

export function costLines(b: CostBasis, price: number): CostLine[] {
  // A house that publishes no buyer's fee (Marhaba) has no line for it: the page says so beside the costs.
  const lines: CostLine[] = b.fees.admin.length
    ? [{ key: 'admin', amount: Math.round(adminFee(b.fees, price) * (1 + VAT_RATE)), estimate: false }]
    : [];
  // What the company that bids for the buyer charges (PLC Auction).
  if (b.fees.agent) lines.push({ key: 'agent', amount: b.fees.agent, estimate: false });
  if (b.vat) lines.push({ key: 'vat', amount: Math.round(price * VAT_RATE), estimate: false });
  if (b.fees.loading) lines.push({ key: 'loading', amount: b.fees.loading, estimate: false });
  if (b.fees.possession) lines.push({ key: 'possession', amount: b.fees.possession, estimate: false });
  lines.push({ key: 'transfer', amount: TRANSFER, estimate: true });
  lines.push({ key: 'transport', amount: b.city ? TRANSPORT[b.city] : TRANSPORT_UNKNOWN, estimate: true });
  if (b.repairs !== null) lines.push({ key: 'repairs', amount: b.repairs, estimate: true });
  return lines;
}

export const costsAt = (b: CostBasis, price: number) => costLines(b, price).reduce((s, x) => s + x.amount, 0);

/** What a buyer pays in all at a price: the price, the lot's fees and VAT, transfer and transport, and the repairs. */
export interface Outlay {
  price: number;
  /** The lot's own fees and VAT: administrative fee, commission of the company that bids, VAT on the price, loading, possession. */
  sale: number;
  /** Transfer and transport: estimates. */
  road: number;
  /** Null: not known, and so not in the total. */
  repairs: number | null;
  total: number;
}

const SALE: ReadonlySet<CostKey> = new Set(['admin', 'agent', 'vat', 'loading', 'possession']);
const ROAD: ReadonlySet<CostKey> = new Set(['transfer', 'transport']);

export function outlayAt(b: CostBasis, price: number): Outlay {
  const lines = costLines(b, price);
  const sum = (keys: ReadonlySet<CostKey>) => lines.reduce((s, x) => s + (keys.has(x.key) ? x.amount : 0), 0);
  const sale = sum(SALE);
  const road = sum(ROAD);
  return { price, sale, road, repairs: b.repairs, total: price + sale + road + (b.repairs ?? 0) };
}
export const profitAt = (b: CostBasis, resale: number, price: number) => resale - price - costsAt(b, price);
export const marginAt = (b: CostBasis, resale: number, price: number) => profitAt(b, resale, price) / (price + costsAt(b, price));

/**
 * Highest price, in bid steps, that still leaves this margin after costs; 0 when even a price of 0 does not.
 * The margin falls as the price rises (costs only grow with it), so a binary search finds it.
 */
export function maxBidFor(b: CostBasis, resale: number, step: number, margin = TARGET_MARGIN): number {
  const ok = (steps: number) => marginAt(b, resale, steps * step) >= margin;
  if (!ok(0)) return 0;
  let lo = 0;
  let hi = Math.ceil(resale / step);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo * step;
}

// ---------------------------------------------------------------- the score

export type Band = 'good' | 'fair' | 'risky';
const CONF_ADJ: Record<Confidence, number> = { high: 1, medium: -3, low: -8 };

/** 40 points, 3 more per point of margin, a little less when the resale value is uncertain; never a good deal on a few comparables. */
export function scoreOf(margin: number, conf: Confidence): number {
  const score = Math.min(97, Math.max(3, Math.round(40 + 300 * margin + CONF_ADJ[conf])));
  return conf === 'low' ? Math.min(score, 69) : score;
}
const bandOf = (score: number): Band => (score >= 70 ? 'good' : score >= 45 ? 'fair' : 'risky');
/** The verdict at a price: past the max bid, however little, the car leaves less than the margin it is bought for: risky. */
export const bandAt = (score: number, price: number, maxBid: number): Band => (maxBid <= 0 || price > maxBid ? 'risky' : bandOf(score));
