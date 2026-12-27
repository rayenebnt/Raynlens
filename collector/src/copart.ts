/**
 * Copart UAE (copartmea.com): online live sales, the cars coming up one after another. Damaged cars, mostly from insurers, on
 * Mondays, and used cars, mostly from banks and courts, on Tuesdays. The same site sells in Oman and Bahrain: Raynlens keeps to
 * the cars of the United Arab Emirates. Its pages let no program in, and Raynlens does not read them: as at Al Qaryah
 * (alqaryah.ts), the browser extension reads the facts of the cars on the page its visitor has open there, and asks the
 * Raynlens server what they are worth. This is what it sends: checked here, field by field, and valued as the cars of the
 * other houses are (view.ts cpLotView). Nothing of it is kept.
 *
 * Facts of the cars only (sent.ts): never a chassis number, nor anything of the visitor's account.
 */
import { dubaiDay } from './marhaba.ts';
import type { Fees, FeeTier } from './normalize.ts';
import { nameOf, whole, words, wordsOf } from './sent.ts';

export const CP_NAME = 'Copart';
/** Its sales: where a car is found when its own page is not known. */
export const CP_LIST = 'https://www.copartmea.com/salesListResult';
/** Cars asked for at once, at most. */
export const CP_MAX_CARS = 150;

/** What it sells in the Emirates, by the letter its lists give (its glossary): M, salvage vehicles; Q, used vehicles. The other
 *  letters are Oman's and Bahrain's. */
export type CpCategory = 'M' | 'Q';

/** A car of Copart as its page, or its row in a list, shows it. */
export interface CpCar {
  lot: number;
  year: number | null;
  make: string;
  model: string;
  km: number | null;
  category: CpCategory;
  /** "INSURANCE FULL TITLE-DUBAI", "COURT-BANK VEHICLE". */
  note: string | null;
  body: string | null;
  color: string | null;
  /** Sold with its key; null when the page does not say. */
  keys: boolean | null;
  /** The damage it is declared with ("Front End"), empty when it is said to have none; null when it is not known. */
  damage: string[] | null;
  /** What Copart checked on it: "Run and Drive". */
  state: string[];
  /** 5 % VAT on its price: its page says so when it applies; null when only its row in a list was seen. */
  vat: boolean | null;
  /** AED: the best bid placed online before the sale, 0 when there is none yet; null when it is not known. */
  bid: number | null;
  /** UTC: when its sale starts, and the yard it stands in. */
  at: string | null;
  place: string | null;
  photos: number;
  /** Copart alone delivers it, at its own rates: its page says so. */
  delivered: boolean;
  /** Read on its own page, which says more than its row in a list. */
  page: boolean;
}

/** A sale further away than this, or over for longer, was misread. */
const SOON_MS = 90 * 86_400_000;
const AGO_MS = 2 * 86_400_000;

const saleAt = (v: unknown, now: number): string | null => {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return at > now - AGO_MS && at < now + SOON_MS ? new Date(at).toISOString() : null;
};

/** "Front End Damage": its lists say "damage" after each, its cars' pages do not. */
const damageOf = (d: string) => d.replace(/\s+damages?$/i, '');
/** "No Damage": said among the damage, as "None" is. */
const UNHURT = /^(?:not|no|without)(?:\s+(?:visible|declared))?(?:\s+damaged?s?)?$/i;

/** One car the extension sent; null when it is not one, or not of the Emirates: its category says so. */
export function cpCarOf(v: unknown, now: number): CpCar | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const lot = whole(o.lot, 1_000, 999_999_999);
  const name = words(o.name, 80);
  const named = name ? nameOf(name) : null;
  const category = o.category === 'M' || o.category === 'Q' ? o.category : null;
  if (lot === null || !named || !category) return null;
  return {
    lot,
    ...named,
    // Its pages write 0 or 1 for a meter that was not read.
    km: whole(o.km, 2, 2_000_000),
    category,
    note: words(o.note, 60),
    body: words(o.body, 30),
    color: words(o.color, 30),
    keys: typeof o.keys === 'boolean' ? o.keys : null,
    damage: Array.isArray(o.damage) ? wordsOf(o.damage, 60).map(damageOf).filter((d) => !UNHURT.test(d)) : null,
    state: wordsOf(o.state, 40),
    vat: typeof o.vat === 'boolean' ? o.vat : null,
    bid: whole(o.bid, 0, 5_000_000),
    at: saleAt(o.at, now),
    place: words(o.place, 60),
    photos: whole(o.photos, 0, 500) ?? 0,
    delivered: o.delivered === true,
    page: o.page === true,
  };
}

/** The cars of a request: null when it is not one ({ house: 'cp', cars: […] }, CP_MAX_CARS at most). What is no car of the
 *  Emirates is left out. */
export function cpCarsOf(data: unknown, now = Date.now()): CpCar[] | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars) || !cars.length || cars.length > CP_MAX_CARS) return null;
  const seen = new Map<number, CpCar>();
  for (const v of cars) {
    const car = cpCarOf(v, now);
    if (car) seen.set(car.lot, car);
  }
  return [...seen.values()];
}

/** A car's own page there. */
export const cpPageOf = (lot: number): string => `https://www.copartmea.com/lot/${lot}`;
/** A sale of Copart by its day in Dubai: it holds one a day at most in the Emirates. 20270118. */
export const cpSaleId = (at: string): number => Number(dubaiDay(new Date(at)).replaceAll('-', ''));

/**
 * The car was given up by its insurer, or is sold in the state of one that was: a total loss. Not one a bank or a court sells,
 * which can be sold among them.
 */
export const isTotalled = (c: Pick<CpCar, 'category' | 'note'>): boolean => c.category === 'M' && !/\b(?:court|bank|repo\w*)\b/i.test(c.note ?? '');
/** It is not to be put back on the road in the Emirates: sold for its parts, or to leave the country. */
export const CP_PARTS = /\bscrap|\bparts?\s+only|\bexport\s+only|\bno\s+title/i;
/** Its papers go with the car, for a fee. */
const TITLE = /\bfull\s+title/i;

/**
 * What Copart charges the buyer in the Emirates, VAT included, by the final price (its member fees page, read on 27 December
 * 2026). Its fee depends on how many cars the member buys a year and on how they pay: this is that of a member who buys fewer
 * than 18 a year from one yard and pays by bank transfer. From 50,000 AED, a share of the price, before VAT.
 */
const BUYER: readonly (readonly [from: number, fee: number])[] = [
  [0, 240.35], [1_000, 303.6], [1_500, 344.99], [1_750, 358.8], [2_000, 386.4], [2_250, 400.2], [3_500, 427.81], [4_000, 441.59], [4_500, 469.2],
  [5_000, 634.79], [6_000, 662.4], [6_500, 703.8], [7_000, 717.61], [7_500, 731.39], [8_500, 745.2], [9_000, 786.6], [10_000, 977.5], [12_000, 1_049.95],
  [12_500, 1_121.25], [15_000, 1_265], [17_500, 1_380], [20_000, 1_523.74], [22_500, 1_624.94], [25_000, 1_725], [30_000, 1_983.75], [37_500, 2_242.5],
];
const SHARE_FROM = 50_000;
const SHARE = 5.83;
/** And for a bid placed online. */
const ONLINE: readonly (readonly [from: number, fee: number])[] = [[0, 70], [1_000, 85], [10_000, 150], [30_000, 195], [SHARE_FROM, 250]];
/** Taking the car out of the yard, and its papers when it comes with a full title. */
const RETRIEVAL = 350;
const TITLE_FEE = 210;

/** The costs count VAT on an administrative fee (prototype/src/lib/money.ts costLines): the amount before it, to the fils. */
const beforeVat = (aed: number) => Math.round((aed / 1.05) * 100) / 100;
const online = (price: number) => ONLINE.findLast(([from]) => price >= from)![1];
const ADMIN: FeeTier[] = [
  ...BUYER.map(([from, fee], i) => ({ min: from, max: (BUYER[i + 1]?.[0] ?? SHARE_FROM) - 1, fee: beforeVat(fee + online(from)), percent: null })),
  { min: SHARE_FROM, max: null, fee: beforeVat(online(SHARE_FROM)), percent: SHARE },
];
const FEES: Fees = { admin: ADMIN, loading: RETRIEVAL, possession: null, latePerDay: null };
const FEES_TITLE: Fees = { ...FEES, possession: TITLE_FEE };

/**
 * What its buyer pays Copart on top of the price. A list does not say whether a car comes with its papers: those of the cars
 * insurers gave up do, so that the bid it leads to is the one of the car's own page.
 */
export const cpFeesOf = (c: Pick<CpCar, 'category' | 'note' | 'page'>): Fees =>
  (c.page || c.note !== null ? TITLE.test(c.note ?? '') : c.category === 'M') ? FEES_TITLE : FEES;
