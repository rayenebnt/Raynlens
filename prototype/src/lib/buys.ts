// « Mes achats »: the cars the person won, the price they paid, and what follows the sale (pay, collect, papers,
// transfer), with each house's deadlines from the terms the guide quotes (guide.ts), then the resale and the real gain.
// Saved in the browser with the account; nothing is sent to the house. The reminders a day before each deadline are
// simulated (messages page).

import { basisOf, type Car, type House, type Photo } from './car';
import { outlayAt, TRANSFER, TRANSPORT_UNKNOWN } from './money';
import { AQ_RULES, AW_RULES, CP_RULES, EA_RULES, GC_RULES, MH_RULES, PL_RULES } from './guide';
import { dubaiMidnight, dubaiWeekday } from './dubai';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type StepKey = 'pay' | 'collect' | 'papers' | 'transfer';
const STEP_KEYS: StepKey[] = ['pay', 'collect', 'papers', 'transfer'];

/** The car as it was when bought: the purchase stays once the car leaves the house's lists. */
export interface BuyCar {
  house: House;
  num: string;
  name: string;
  year: number | null;
  url: string;
  photo: Photo | null;
}

/** The car resold, as the person notes it. */
export interface Resale {
  /** The resale price, AED. */
  price: number;
  /** The day it was resold: noon of that day in Dubai. */
  at: number;
  /** What the car cost after the purchase, AED: transfer, transport, repairs, anything else. Raynlens's estimate unless changed. */
  costs: number;
}

/** A car the person won. */
export interface Buy {
  car: BuyCar;
  /** The final price, AED. */
  price: number;
  /** The house's fees and VAT at that price (AED), paid with it. */
  fees: number;
  /** When the house said it was won: the seller's approval (Emirates Auction), the sale (Marhaba, Al Qaryah, Copart, Gulf Cars
   *  Auction), the result (Al Wataneya), the invoice (PLC Auction). */
  at: number;
  /** When each step was done, as the person marked it. */
  done: Partial<Record<StepKey, number>>;
  /** Once resold: the price, the day and the costs after the purchase. */
  sold?: Resale;
}
export type Buys = Readonly<Record<string, Buy>>;

/** The steps after the sale at each house, and the step each one waits for. Al Wataneya hands over the papers itself. */
/** A step another one can wait for: the transfer comes last. */
export type Before = Exclude<StepKey, 'transfer'>;
const PLAN: Record<House, [StepKey, Before | null][]> = {
  ea: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
  mh: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
  aw: [
    ['pay', null],
    ['collect', 'pay'],
    ['papers', 'pay'],
    ['transfer', 'papers'],
  ],
  aq: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
  pl: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
  cp: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
  gc: [
    ['pay', null],
    ['collect', 'pay'],
    ['transfer', 'collect'],
  ],
};

/** A car won at this price: its essentials, and the house's fees and VAT at that price. */
export function buyOf(car: Car, price: number, at: number, done: Buy['done'] = {}): Buy {
  return {
    car: { house: car.house, num: car.num, name: car.name, year: car.year, url: car.url ?? '', photo: car.photo },
    price: Math.round(price),
    fees: outlayAt(basisOf(car), Math.round(price)).sale,
    at,
    done,
  };
}

/** The real gain of a car resold: its resale price, less what was paid to the house and the costs after the purchase. */
export const gainOf = (b: Buy): number | null => (b.sold ? b.sold.price - b.price - b.fees - b.sold.costs : null);

/** What Raynlens counts after the purchase at this price: transfer and transport, and the repairs when known. */
export function afterOf(car: Car | undefined, price: number): number {
  if (!car) return TRANSFER + TRANSPORT_UNKNOWN;
  const o = outlayAt(basisOf(car), price);
  return o.road + (o.repairs ?? 0);
}

/** A car can be noted resold once it is collected. */
export const canResell = (b: Buy) => b.done.collect !== undefined;

/** A step to do again, and the steps that wait for it, in order. */
export function undoFrom(house: House, key: StepKey): StepKey[] {
  const out: StepKey[] = [key];
  for (const [k, needs] of PLAN[house]) if (needs && out.includes(needs) && !out.includes(k)) out.push(k);
  return out;
}

export interface Step {
  key: StepKey;
  /** The step it waits for: it can be done once that one is. */
  needs: Before | null;
  /** Due before this moment, once known. */
  due: number | null;
  /** The deadline is a time (48 hours after the result), not the end of a day. */
  timed: boolean;
  /** When it was marked done. */
  done: number | null;
}

/**
 * Where a step stands: done; waiting for an earlier step; late; due within a day (the reminder is sent); due later;
 * or to do with no deadline in the house's terms.
 */
export type StepState = 'done' | 'wait' | 'late' | 'soon' | 'later' | 'free';

/** The end of the day `days` days after the day of `ms`, in Dubai. */
const endOfDay = (ms: number, days: number) => dubaiMidnight(ms) + (days + 1) * DAY;

/**
 * Marhaba takes no payment and hands over no car on a Friday (its terms): a deadline whose last day is a Friday ends on
 * the Thursday.
 */
export const notFriday = (due: number) => (dubaiWeekday(due - 1) === 4 ? due - DAY : due);

/** The end of the `n`-th working day (Monday to Friday) after the day of `ms`, in Dubai. Public holidays are not counted. */
export function afterWorkingDays(ms: number, n: number): number {
  let day = dubaiMidnight(ms);
  for (let left = n; left > 0; ) {
    day += DAY;
    if (dubaiWeekday(day) < 5) left--;
  }
  return day + DAY;
}

/** A step's deadline, by its house's terms, from the result and the steps already done. */
function dueOf(house: House, key: StepKey, b: Pick<Buy, 'at' | 'done'>): { due: number | null; timed: boolean } {
  const paid = b.done.pay ?? null;
  switch (key) {
    case 'pay':
      if (house === 'mh') return { due: notFriday(endOfDay(b.at, MH_RULES.payDays)), timed: false };
      if (house === 'aq') return { due: endOfDay(b.at, AQ_RULES.payDays), timed: false };
      if (house === 'pl') return { due: afterWorkingDays(b.at, PL_RULES.payDays), timed: false };
      // The day of the sale is the first one.
      if (house === 'cp') return { due: afterWorkingDays(b.at, CP_RULES.payDays - 1), timed: false };
      if (house === 'gc') return { due: endOfDay(b.at, GC_RULES.payDays), timed: false };
      return { due: b.at + (house === 'ea' ? EA_RULES.payHours : AW_RULES.payHours) * HOUR, timed: true };
    case 'collect':
      // Emirates Auction gives the collection time on each lot page, PLC Auction agrees on it with the buyer: no date here.
      if (paid === null || house === 'ea' || house === 'pl') return { due: null, timed: false };
      // Al Qaryah, Copart and Gulf Cars Auction count it from the sale, as the payment.
      if (house === 'aq') return { due: endOfDay(b.at, AQ_RULES.collectDays), timed: false };
      if (house === 'cp') return { due: endOfDay(b.at, CP_RULES.freeDays), timed: false };
      if (house === 'gc') return { due: endOfDay(b.at, GC_RULES.collectDays), timed: false };
      if (house === 'mh') return { due: notFriday(endOfDay(paid, MH_RULES.collectDays)), timed: false };
      return { due: endOfDay(paid, AW_RULES.collectDays), timed: false };
    case 'papers':
      return { due: paid === null ? null : afterWorkingDays(paid, AW_RULES.docsDays), timed: false };
    case 'transfer': {
      const papers = b.done.papers ?? null;
      return { due: house === 'aw' && papers !== null ? endOfDay(papers, AW_RULES.transferDays) : null, timed: false };
    }
  }
}

export function stepsOf(b: Pick<Buy, 'car' | 'at' | 'done'>): Step[] {
  return PLAN[b.car.house].map(([key, needs]) => ({ key, needs, ...dueOf(b.car.house, key, b), done: b.done[key] ?? null }));
}

export function stateOf(s: Step, steps: Step[], now: number): StepState {
  if (s.done !== null) return 'done';
  if (s.needs && steps.find((x) => x.key === s.needs)?.done == null) return 'wait';
  if (s.due === null) return 'free';
  if (now >= s.due) return 'late';
  return s.due - now <= DAY ? 'soon' : 'later';
}

/** The first step still to do, in order; null once all are done. */
export function nextOf(steps: Step[], now: number): { step: Step; state: StepState } | null {
  for (const s of steps) {
    const state = stateOf(s, steps, now);
    if (state !== 'done' && state !== 'wait') return { step: s, state };
  }
  return null;
}

/** The steps to act on now: due within a day, or late. Each is a reminder (the menu counts them). */
export function remindersOf(buys: Buys, now: number): { id: string; step: Step; state: 'soon' | 'late' }[] {
  const out: { id: string; step: Step; state: 'soon' | 'late' }[] = [];
  for (const [id, b] of Object.entries(buys)) {
    // A car resold needs nothing more: what is left undone is no longer the buyer's to do.
    if (b.sold) continue;
    const steps = stepsOf(b);
    for (const s of steps) {
      const state = stateOf(s, steps, now);
      // Al Wataneya's papers are the house's to send: a late one is not the buyer's to act on before it comes.
      if ((state === 'soon' || state === 'late') && s.key !== 'papers') out.push({ id, step: s, state });
    }
  }
  return out.sort((a, b) => (a.step.due ?? 0) - (b.step.due ?? 0));
}

/** Whole days past a deadline: the first late day counts as one. */
export const lateDays = (due: number, now: number) => Math.max(1, Math.ceil((now - due) / DAY));

/**
 * What a late step costs so far, by the house's terms: null when they set no fee for it, when it is not known (PLC Auction),
 * or when they give several amounts (Al Qaryah's storage, Copart's). `lost`: past Marhaba's three late days, the deposit is lost; past
 * those of grace at Gulf Cars Auction, the sale can be cancelled.
 */
export function lateCost(house: House, key: StepKey, days: number): { aed: number; lost: boolean } | null {
  if (house === 'aq' || house === 'pl') return null;
  if (house === 'cp') return key === 'pay' ? { aed: CP_RULES.late, lost: false } : null;
  if (house === 'gc') return key === 'pay' || key === 'collect' ? { aed: days * GC_RULES.storagePerDay, lost: key === 'pay' && days > GC_RULES.graceDays } : null;
  if (key === 'pay') {
    if (house === 'ea') return { aed: days * EA_RULES.latePerDay, lost: false };
    if (house === 'aw') return { aed: days * AW_RULES.latePerDay, lost: false };
    return { aed: Math.min(days, MH_RULES.lateDays) * MH_RULES.latePerDay, lost: days > MH_RULES.lateDays };
  }
  if (key === 'collect' && house === 'mh') return { aed: MH_RULES.tow + days * MH_RULES.storagePerDay, lost: false };
  if (key === 'collect' && house === 'aw') return { aed: days * AW_RULES.parkPerDay, lost: false };
  return null;
}

/** Whether a deadline falls today or tomorrow in Dubai: for an end-of-day deadline, its last day. */
export function dayOfDue(s: Pick<Step, 'due' | 'timed'>, now: number): 'today' | 'tomorrow' | null {
  if (s.due === null) return null;
  const day = dubaiMidnight(s.timed ? s.due : s.due - 1);
  const today = dubaiMidnight(now);
  return day === today ? 'today' : day === today + DAY ? 'tomorrow' : null;
}

/** The moment the result came, as a datetime-local field writes it, in Dubai time (yyyy-mm-ddThh:mm). */
export const toField = (ms: number) => new Date(ms + 4 * HOUR).toISOString().slice(0, 16);
/** A datetime-local value read as Dubai time; NaN when it is not one. */
export const fromField = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? Date.parse(`${v}:00+04:00`) : NaN);

/** A day as a date field writes it, in Dubai (yyyy-mm-dd). */
export const toDay = (ms: number) => new Date(ms + 4 * HOUR).toISOString().slice(0, 10);
/** A date value read as noon of that day in Dubai; NaN when it is not one. */
export const fromDay = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T12:00:00+04:00`) : NaN);

const HOUSES: House[] = ['ea', 'mh', 'aw', 'aq', 'pl', 'cp', 'gc'];
const AMOUNT = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 100_000_000;

/** A saved resale, checked: null when it is not one. */
function parseResale(v: unknown): Resale | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Partial<Resale>;
  if (!AMOUNT(r.price) || r.price <= 0 || !AMOUNT(r.costs) || typeof r.at !== 'number' || !Number.isFinite(r.at)) return null;
  return { price: Math.round(r.price), at: r.at, costs: Math.round(r.costs) };
}

/** Saved purchases, checked field by field (the browser may hold an older shape, or none). */
export function parseBuys(v: unknown): Buys {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, Buy> = {};
  for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
    if (!x || typeof x !== 'object') continue;
    const b = x as Partial<Buy>;
    const c = b.car as Partial<BuyCar> | undefined;
    if (!c || !HOUSES.includes(c.house as House) || typeof c.name !== 'string' || typeof c.num !== 'string') continue;
    if (typeof b.price !== 'number' || !(b.price > 0 && b.price < 100_000_000)) continue;
    if (typeof b.at !== 'number' || !Number.isFinite(b.at)) continue;
    const done: Partial<Record<StepKey, number>> = {};
    for (const k of STEP_KEYS) {
      const d = (b.done as Record<string, unknown> | undefined)?.[k];
      if (typeof d === 'number' && Number.isFinite(d)) done[k] = d;
    }
    const sold = parseResale(b.sold);
    out[id] = {
      car: {
        house: c.house as House,
        num: c.num.slice(0, 40),
        name: c.name.slice(0, 120),
        year: typeof c.year === 'number' ? c.year : null,
        url: typeof c.url === 'string' && /^https:\/\//.test(c.url) ? c.url : '',
        photo: c.photo && typeof c.photo === 'object' && typeof (c.photo as Photo).sheet === 'string' ? (c.photo as Photo) : null,
      },
      price: Math.round(b.price),
      fees: typeof b.fees === 'number' && b.fees >= 0 ? Math.round(b.fees) : 0,
      at: b.at,
      done,
      ...(sold ? { sold } : {}),
    };
  }
  return out;
}
