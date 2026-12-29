// The beginner's guide: each house's rules a first-time buyer needs, from the terms the house publishes. The sentences
// are in i18n-guide.ts; the figures are here, so each one is written once and formatted in the reader's language.

import type { House } from './snapshot';
import { AED_PER_USD, STANDARD_DEPOSIT, TRANSFER, VAT_RATE } from './money';
import { TENDER_DAYS } from './car';

/** When the terms below were read: on the houses' own sites; Al Qaryah's and PLC Auction's in what a web search shows of them
 *  (GUIDE_SEARCHED). */
export const GUIDE_READ: Record<House, string> = { ea: '2026-12-20', mh: '2026-12-20', aw: '2026-12-20', aq: '2026-12-23', pl: '2026-12-23', cp: '2026-12-27', gc: '2026-12-29' };
export const GUIDE_SEARCHED: ReadonlySet<House> = new Set(['aq', 'pl']);

/** The page where each house publishes its terms. */
export const GUIDE_TERMS: Record<House, string> = {
  ea: 'https://www.emiratesauction.com/terms-and-conditions',
  mh: 'https://marhabaauctions.com/terms',
  aw: 'https://alwataneya.ae/seller-buyer/term',
  aq: 'https://alqaryahauction.com/terms-and-conditions',
  pl: 'https://plc.auction/terms',
  cp: 'https://www.copartmea.com/member-fees',
  gc: 'https://www.gulfcarauction.com/faqs',
};

/** Emirates Auction's terms: deposit by transfer or card, payment after the seller's approval, late days. */
export const EA_RULES = {
  /** Share of the highest bid planned, with the lowest deposit its lot pages ask. */
  depositShare: STANDARD_DEPOSIT.percent / 100,
  depositMin: STANDARD_DEPOSIT.min,
  /** The terms' own example: 20,000 AED to bid up to 100,000 AED. */
  exampleMax: 100_000,
  /** The seller approves the result, if possible within this many working days. */
  approveDays: 2,
  /** The price is due within this many hours of the seller's approval. */
  payHours: 48,
  /** Paid late, or collected late: per day. */
  latePerDay: 105,
  /** Not paid at all: the sale is cancelled, the deposit kept and this share of the price fined. */
  fine: 0.3,
};

/** Marhaba's terms: the hall's red paddle, the online deposit, 7 days to pay, 3 days to collect (online buyer terms). */
export const MH_RULES = {
  hallDeposit: 4000,
  hallCars: 4,
  hallMax: 100_000,
  /** Its FAQ: 5,000 AED lets you bid up to 70,000 AED online. */
  onlineDeposit: 5000,
  onlineMax: 70_000,
  payDays: 7,
  latePerDay: 100,
  /** Late fees run for this many days at most; then the deposit is lost. */
  lateDays: 3,
  collectDays: 3,
  storagePerDay: 25,
  tow: 50,
};

/** Al Qaryah's terms: part of the price the day the car is won, the rest and the pick-up within days of the sale. */
export const AQ_RULES = {
  downShare: 0.2,
  payDays: 5,
  collectDays: 5,
  /** Per day, once those are past: 35 AED in one version of its terms, 50 in another. */
  storagePerDay: 50,
};

/** PLC Auction's terms: its commission for each car, in AED (500 US dollars), and the working days to pay its invoice. */
export const PL_RULES = { fee: Math.round(500 * AED_PER_USD), payDays: 3 };

/** Copart's terms in the Emirates (its member fees page): a year's membership and a fixed deposit, and the highest bid they open;
 *  the working days to pay, that of the sale included, and what a late payment costs, by car; the days after which a car still not
 *  paid is put on sale again, and what is then due, a share of the price with a lowest amount; the days its yard keeps the car for
 *  free, then what one costs at first. */
export const CP_RULES = {
  membership: 630,
  deposit: 2000,
  bidsTo: 30_000,
  payDays: 3,
  late: 790,
  lostDays: 7,
  fine: 0.2,
  fineMin: 2100,
  freeDays: 4,
  storagePerDay: 157.5,
};

/** Gulf Cars Auction's terms (its questions and answers, and its buyers' obligations): the deposit to bid online, and the highest bid it
 *  opens; the share of the price paid as soon as the car is won, and the days to pay the rest; then those of grace, before the sale can be
 *  cancelled; the days to collect the car. Its storage costs so much a day, during the days of grace and once those to collect are past. */
export const GC_RULES = {
  deposit: 4000,
  bidsTo: 100_000,
  downShare: 0.2,
  payDays: 3,
  graceDays: 3,
  collectDays: 5,
  storagePerDay: 25,
};

/** Al Wataneya's terms: deposit by band of offer, its fee for a car, 48 hours to pay, pick-up and papers. */
export const AW_RULES = {
  tiers: [
    { upTo: 100_000, deposit: 5000 },
    { upTo: 150_000, deposit: 7500 },
    { upTo: 200_000, deposit: 10_000 },
    { upTo: null, deposit: 50_000 },
  ] as { upTo: number | null; deposit: number }[],
  /** Before VAT, for a light vehicle. */
  fee: 750,
  payHours: 48,
  latePerDay: 100,
  /** Not paid at all: the deposit is kept and this share of the price fined. */
  fine: 0.2,
  /** Approval of the highest offer, in working days. */
  approve: TENDER_DAYS,
  /** A car not collected within this many days pays parking, per day (a light vehicle). */
  collectDays: 7,
  parkPerDay: 100,
  /** The sale papers come within this many working days of payment; the transfer is due this many days after. */
  docsDays: 25,
  transferDays: 7,
};

/** The days to pay, from the sale, at the houses that count in days; Emirates Auction and Al Wataneya count in hours. */
export const PAY_DAYS: Partial<Record<House, number>> = {
  mh: MH_RULES.payDays,
  aq: AQ_RULES.payDays,
  pl: PL_RULES.payDays,
  cp: CP_RULES.payDays,
  gc: GC_RULES.payDays,
};

/** For every house: VAT on the price, and our estimate of the transfer into the buyer's name. */
export const GUIDE_VAT = VAT_RATE;
export const GUIDE_TRANSFER = TRANSFER;

export type GuideStep = 'account' | 'check' | 'bid' | 'pay' | 'collect';
export const GUIDE_STEPS: { key: GuideStep; phase: 'before' | 'during' | 'after' }[] = [
  { key: 'account', phase: 'before' },
  { key: 'check', phase: 'before' },
  { key: 'bid', phase: 'during' },
  { key: 'pay', phase: 'after' },
  { key: 'collect', phase: 'after' },
];
