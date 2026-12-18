// What a car costs on top of its price, and how high to bid. The rules are simple on purpose, so a buyer can check them.
// Fees, VAT and deposit come from the lot's own terms on Emirates Auction; transfer, insurance and transport are
// estimates; repairs come from the lot's inspection report, priced from published UAE prices (collector/src/repairs.ts).
// Selling the car again costs too, and a buyer pays less than the asking price: both are estimates from published UAE
// prices, with their sources on the method page (screens/Method.tsx).

import type { City, Confidence, Fees } from './snapshot';

/** Margin kept when the max bid is computed: profit / (price + costs). */
export const TARGET_MARGIN = 0.1;
export const VAT_RATE = 0.05;
/** Ownership transfer in the buyer's name, which the lot terms leave to the buyer: registration, test and plates. An estimate. */
export const TRANSFER = 850;
/** Third-party insurance for a year, the least the car needs to be registered in the buyer's name. An estimate. */
export const INSURANCE = 630;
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

/**
 * What a buyer of a used car gets off its asking price: about 8%, from the listings of a UAE used-car site. The resale
 * value is a median of asking prices, so the car is expected to sell for this much less.
 */
export const NEGOTIATION = 0.08;
/** The buyer's discount on a resale value, AED. */
export const discountOf = (resale: number) => Math.round(resale * NEGOTIATION);

/** Selling the car again to a private buyer: estimates. */
export const SELLING = {
  /** Interior cleaning and polishing, VAT included: a saloon or a smaller car, a larger one (SUV, pick-up, van). */
  prep: { car: 529, large: 599 },
  /** An ad on dubizzle, for 30 days. */
  listing: 599,
  /** The RTA test the car passes before its transfer to its next owner. */
  test: 200,
  /** The seller's share of that transfer: about 50 AED, and the Knowledge and Innovation fees. The buyer pays the rest. */
  seller: 70,
} as const;

/**
 * A larger car, whose preparation costs more: an SUV, a pick-up, a van. Emirates Auction calls its SUVs station wagons
 * (a Patrol, a Land Cruiser), as UAE registrations do.
 */
export const isLarge = (body: string | null) => !!body && /suv|4x4|cross|pick|van|bus|truck|station|wagon/i.test(body);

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

/** Deposit paid online: this share of the highest bid you want to place, within these bounds. */
export interface DepositRule {
  percent: number;
  min: number;
  max: number;
}
export const STANDARD_DEPOSIT: DepositRule = { percent: 20, min: 3000, max: 200000 };

export const depositFor = (r: DepositRule, price: number) => Math.min(r.max, Math.max(r.min, Math.round((r.percent / 100) * price)));

/** What the costs depend on. */
export interface CostBasis {
  fees: Fees;
  /** 5% VAT on the final price, as most lot terms say. */
  vat: boolean;
  city: City | null;
  /** Repairs counted, AED: from the inspection report, or typical of inspected cars like it. Null: not known. */
  repairs: number | null;
  /** A larger car (isLarge): its preparation for resale costs more. */
  large: boolean;
}

export type CostKey =
  | 'admin'
  | 'vat'
  | 'loading'
  | 'possession'
  | 'transfer'
  | 'insurance'
  | 'transport'
  | 'repairs'
  | 'prep'
  | 'listing'
  | 'test'
  | 'seller';
export interface CostLine {
  key: CostKey;
  amount: number;
  /** An estimate, not a figure from the lot's terms. */
  estimate: boolean;
}

/** The administrative fee of the price's tier, before VAT. */
export function adminFee(fees: Fees, price: number): number {
  const p = Math.round(price);
  const tier = fees.admin.find((x) => p >= x.min && (x.max === null || p <= x.max)) ?? fees.admin[fees.admin.length - 1];
  if (!tier) return 0;
  return tier.fee ?? Math.round(((tier.percent ?? 0) / 100) * p);
}

export function costLines(b: CostBasis, price: number): CostLine[] {
  // A house that publishes no buyer's fee (Marhaba) has no line for it: the page says so beside the costs.
  const lines: CostLine[] = b.fees.admin.length
    ? [{ key: 'admin', amount: Math.round(adminFee(b.fees, price) * (1 + VAT_RATE)), estimate: false }]
    : [];
  if (b.vat) lines.push({ key: 'vat', amount: Math.round(price * VAT_RATE), estimate: false });
  if (b.fees.loading) lines.push({ key: 'loading', amount: b.fees.loading, estimate: false });
  if (b.fees.possession) lines.push({ key: 'possession', amount: b.fees.possession, estimate: false });
  lines.push({ key: 'transfer', amount: TRANSFER, estimate: true });
  lines.push({ key: 'insurance', amount: INSURANCE, estimate: true });
  lines.push({ key: 'transport', amount: b.city ? TRANSPORT[b.city] : TRANSPORT_UNKNOWN, estimate: true });
  if (b.repairs !== null) lines.push({ key: 'repairs', amount: b.repairs, estimate: true });
  // Then selling it again.
  lines.push({ key: 'prep', amount: b.large ? SELLING.prep.large : SELLING.prep.car, estimate: true });
  lines.push({ key: 'listing', amount: SELLING.listing, estimate: true });
  lines.push({ key: 'test', amount: SELLING.test, estimate: true });
  lines.push({ key: 'seller', amount: SELLING.seller, estimate: true });
  return lines;
}

export const costsAt = (b: CostBasis, price: number) => costLines(b, price).reduce((s, x) => s + x.amount, 0);

/**
 * What a buyer pays in all at a price, until the car is sold again: the price, the lot's fees and VAT, transfer,
 * insurance and transport, the repairs, and the costs of selling it.
 */
export interface Outlay {
  price: number;
  /** The lot's own fees and VAT: administrative fee, VAT on the price, loading, possession. */
  sale: number;
  /** Transfer, insurance and transport: estimates. */
  road: number;
  /** Null: not known, and so not in the total. */
  repairs: number | null;
  /** Selling it again: preparation, the ad, the RTA test and the seller's fees. Estimates. */
  selling: number;
  total: number;
}

/** The costs of each part of the outlay, in the order of the lines. */
export const COST_GROUPS = {
  sale: ['admin', 'vat', 'loading', 'possession'],
  road: ['transfer', 'insurance', 'transport'],
  selling: ['prep', 'listing', 'test', 'seller'],
} as const satisfies Record<string, readonly CostKey[]>;

export function outlayAt(b: CostBasis, price: number): Outlay {
  const lines = costLines(b, price);
  const sum = (keys: readonly CostKey[]) => lines.reduce((s, x) => s + (keys.includes(x.key) ? x.amount : 0), 0);
  const sale = sum(COST_GROUPS.sale);
  const road = sum(COST_GROUPS.road);
  const selling = sum(COST_GROUPS.selling);
  return { price, sale, road, repairs: b.repairs, selling, total: price + sale + road + (b.repairs ?? 0) + selling };
}
/** What the car is sold for, less everything paid for it: its resale value less the buyer's discount, the price and the costs. */
export const profitAt = (b: CostBasis, resale: number, price: number) => resale - discountOf(resale) - price - costsAt(b, price);
/** The profit, as a share of everything paid. */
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
export const bandOf = (score: number): Band => (score >= 70 ? 'good' : score >= 45 ? 'fair' : 'risky');
