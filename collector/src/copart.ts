/**
 * Copart UAE (copartmea.com): online live sales, the cars coming up one after another. Damaged cars, mostly from insurers, on
 * Mondays, and used cars, mostly from banks and courts, on Tuesdays. The same site sells in Oman and Bahrain: Raynlens keeps to
 * the cars of the United Arab Emirates. Its pages let no program in, and Raynlens does not read them: as at Al Qaryah
 * (alqaryah.ts), the browser extension reads the facts of the cars on the page its visitor has open there, and asks the
 * Raynlens server what they are worth. This is what it sends: checked here, field by field, and valued as the cars of the
 * other houses are (view.ts cpLotView). Those someone of the team sends are kept (store.ts keepCpCars): once the day of its sale
 * is known, a car joins those of the site.
 *
 * Its live sales go on several lanes at once. The page of one names it, and lists every car still to come on it, but gives no date: the
 * sale of the cars read there is the one under way (cpLiveAt). Where each lane stands is followed as a hall's is (../../server/src/halls.ts).
 *
 * It adds, moves and calls off its sales without a word: its calendar has those to come, which the extension reads too (CpCalendar), and the
 * cars of a sale it moved are found in another one (cpNotHeld).
 *
 * Facts of the cars only (sent.ts): never a chassis number, nor anything of the visitor's account.
 */
import { laneIn } from '../../prototype/src/lib/block.ts';
import { dubaiAt, dubaiDay } from './marhaba.ts';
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
  /** Its place in the order of the sale ("Item#"), which the lists give once Copart has set it: null until then. */
  run: number | null;
  /** The lane of its sale it comes up on ("a"), which the page of the live sale alone says: null until then. */
  lane: string | null;
  photos: number;
  /** Copart alone delivers it, at its own rates: its page says so. */
  delivered: boolean;
  /** Read on its own page, which says more than its row in a list. */
  page: boolean;
  /** UTC: when the earlier sales it was seen in started, and it came back from, the earliest first. */
  before?: string[];
  /** Each time it was read in the sale of another day (CpMove), the first first. */
  moved?: CpMove[];
}
/** A car put in the sale of another day: when the one it was in was to start (`from`), and when it was read in the other (`at`). UTC. */
export interface CpMove {
  from: string;
  at: string;
}
/** The same as a page shows it, and since when that page has said its sale (UTC): one left open says what was true then. Those of an older
 *  extension do not say it. */
export type CpRead = CpCar & { readAt?: string };
/** The same as the extension sends it. `live`: read on the page of its live sale, which gives no date (`at` is null). */
export type CpSent = CpRead & { live?: true };

/** A sale further away than this, or over for longer, was misread. */
const SOON_MS = 90 * 86_400_000;
const AGO_MS = 2 * 86_400_000;
/** A page is not told to be open for longer than this. */
const OPEN_MS = 30 * 86_400_000;

const saleAt = (v: unknown, now: number): string | null => {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return at > now - AGO_MS && at < now + SOON_MS ? new Date(at).toISOString() : null;
};
/** UTC: when a page showed what it is sent with, by the hours of its browser, whose clock may be wrong: of that reading (`read`), and as it
 *  was sent (`sent`), ms. Undefined when they are not said. */
const readAtOf = (read: unknown, sent: unknown, now: number): string | undefined => {
  const age = typeof read === 'number' && typeof sent === 'number' ? sent - read : NaN;
  return Number.isNaN(age) ? undefined : new Date(now - Math.min(Math.max(age, 0), OPEN_MS)).toISOString();
};

/** "Front End Damage": its lists say "damage" after each, its cars' pages do not. */
const damageOf = (d: string) => d.replace(/\s+damages?$/i, '');
/** "No Damage": said among the damage, as "None" is. */
const UNHURT = /^(?:not|no|without)(?:\s+(?:visible|declared))?(?:\s+damaged?s?)?$/i;

/**
 * Copart keeps ten signs of a model's name ("LAND CRUIS"), and writes some makes in four letters, nearly always the first four ("TESL").
 * The whole names, for those sold in the Emirates: without them such a car finds no other like it, or is taken for another one (a
 * "MONTERO SP" is no Montero). A "RANGE ROVE" stays as it is: it may be any of the four Range Rovers, which sell at very different prices.
 */
const LONG_MODELS = [
  'Bronco Sport', 'Continental', 'Cooper Clubman', 'Cooper Countryman', 'Corolla Cross', 'Eclipse Cross', 'Flying Spur', 'Grand Caravan',
  'Grand Carnival', 'Grand Cherokee', 'Grand Highlander', 'Grand Starex', 'Grand Vitara', 'Grand Wagoneer', 'Granturismo', 'Innova Hycross',
  'Land Cruiser', 'Montero Sport', 'Pajero Mini', 'Pajero Sport', 'Patrol Safari', 'Quattroporte', 'Rogue Sport', 'Town & Country',
  'Trailblazer', 'Urban Cruiser', 'Xpander Cross', 'Yaris Cross',
];
const SHORT_MAKES = [
  'Avatr', 'Bestune', 'Changan', 'Chery', 'Deepal', 'Dongfeng', 'Exeed', 'Forthing', 'Foton', 'Geely', 'Genesis', 'Great Wall', 'Haval',
  'Ineos', 'Jaecoo', 'Jetour', 'Kaiyi', 'Lucid', 'Maxus', 'Omoda', 'Polestar', 'Rabdan', 'Range Rover', 'Rivian', 'Skywell', 'Soueast',
  'Tesla', 'Xpeng', 'Zeekr',
];
const WHOLE_MODEL = new Map(LONG_MODELS.map((m) => [m.slice(0, 10).trimEnd().toUpperCase(), m]));
const WHOLE_MAKE = new Map([['HNGQ', 'Hongqi'], ...SHORT_MAKES.map((m): [string, string] => [m.slice(0, 4).toUpperCase(), m])]);

/** The make and the model of one of its cars, whole; the model does not say the make again ("RABD RABDAN ONE"). */
export function cpNameOf(c: Pick<CpCar, 'make' | 'model'>): { make: string; model: string } {
  const make = WHOLE_MAKE.get(c.make.toUpperCase()) ?? c.make;
  const model = WHOLE_MODEL.get(c.model.toUpperCase()) ?? c.model;
  const again = make !== c.make && model.toUpperCase().startsWith(`${make.toUpperCase()} `);
  return { make, model: again ? model.slice(make.length + 1) : model };
}

/** One car the extension sent; null when it is not one, or not of the Emirates: its category says so. `sent`: the hour of its browser as it
 *  sent it, ms. */
export function cpCarOf(v: unknown, now: number, sent?: unknown): CpSent | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const lot = whole(o.lot, 1_000, 999_999_999);
  const name = words(o.name, 80);
  const named = name ? nameOf(name) : null;
  const category = o.category === 'M' || o.category === 'Q' ? o.category : null;
  if (lot === null || !named || !category) return null;
  const at = o.live === true ? null : saleAt(o.at, now);
  const readAt = at ? readAtOf(o.read, sent, now) : undefined;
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
    at,
    place: words(o.place, 60),
    run: whole(o.run, 1, 5_000),
    lane: laneIn(words(o.lane, 12)),
    photos: whole(o.photos, 0, 500) ?? 0,
    delivered: o.delivered === true,
    page: o.page === true,
    ...(readAt && { readAt }),
    ...(o.live === true ? { live: true as const } : {}),
  };
}

/** The cars of a request: null when it is not one ({ house: 'cp', now, cars: […] }, CP_MAX_CARS at most). What is no car of the
 *  Emirates is left out. */
export function cpCarsOf(data: unknown, now = Date.now()): CpSent[] | null {
  const { cars, now: sent } = (data ?? {}) as { cars?: unknown; now?: unknown };
  if (!Array.isArray(cars) || !cars.length || cars.length > CP_MAX_CARS) return null;
  const seen = new Map<number, CpSent>();
  for (const v of cars) {
    const car = cpCarOf(v, now, sent);
    if (car) seen.set(car.lot, car);
  }
  return [...seen.values()];
}

/** A car's own page there. */
export const cpPageOf = (lot: number): string => `https://www.copartmea.com/lot/${lot}`;
/**
 * A sale of Copart by its day in Dubai, of which it holds one at most in the Emirates: 202701180. The zero after the day tells it from a
 * sale of Al Qaryah, numbered by its day too (view.ts aqSaleId): the extension's panel finds the cars of a sale by its number alone.
 */
export const cpSaleId = (at: string): number => Number(`${dubaiDay(new Date(at)).replaceAll('-', '')}0`);
/**
 * How long a sale lasts at most, from its start: Copart does not say when one ends. The site says from two hours before that it
 * may be over (prototype/src/lib/car.ts ONLINE_HOURS). Followed live, it is over once its last cars have come up (../../server/src/halls.ts).
 */
export const CP_HOURS = 5;
/** UTC ms: when its sale that starts then is over. */
export const cpOverAt = (at: string): number => Date.parse(at) + CP_HOURS * 3_600_000;

/** When its sales start in the Emirates, by the day of the week there (0: Sunday): salvage vehicles on Mondays, used ones on Tuesdays. */
const USUAL: Partial<Record<number, string>> = { 1: '17:00', 2: '19:00' };
const HALF_HOUR = 30 * 60_000;
/**
 * UTC: when the sale under way at `now` (ms) started, which its live page does not say: by the starts of the sales the site knows, the one
 * under way or the day's; else at the usual hour of that day; else, on any other day, about now.
 */
export function cpLiveAt(starts: Iterable<string>, now: number): string {
  const today = cpSaleId(new Date(now).toISOString());
  const known = [...starts].filter((at) => cpOverAt(at) > now && (Date.parse(at) <= now || cpSaleId(at) === today)).sort()[0];
  if (known) return known;
  const day = dubaiDay(new Date(now));
  const hour = USUAL[new Date(`${day}T12:00:00Z`).getUTCDay()];
  const usual = hour ? dubaiAt(day, hour) : null;
  return usual && cpOverAt(usual) > now ? usual : new Date(Math.floor(now / HALF_HOUR) * HALF_HOUR).toISOString();
}

/** A car whose last known sale began less than this long ago, or is to come, was read in that one: the page of a live sale may have been
 *  left open since. */
const SAME_SALE_MS = 3 * 86_400_000;
/**
 * A car read on the page of a live sale, as one read elsewhere: with the start of the sale under way (`live`, UTC: cpLiveAt), unless the
 * site has the car in one lately begun or to come (`known`, UTC): it is then in that one still.
 */
export function cpDated({ live: read, ...car }: CpSent, live: string, known: string | null, now: number): CpRead {
  return !read || (known !== null && Date.parse(known) > now - SAME_SALE_MS) ? car : { ...car, at: live };
}
/** The earlier sales of a car kept, and its moves from one to another, at most. */
const BEFORE = 8;

/**
 * What is known of a car seen again at `now` (UTC). Its row in a list says less than its own page: what the page said stays, with
 * the bid, the sale and the checks seen last. In one sale the bids only go up: a lower one is that of a page opened earlier. Put
 * in the sale of another day, its bids and its place in the order start anew; and it was in the one before, once that had begun.
 */
export function cpSeenAgain(was: CpCar, seen: CpCar, now: string): CpCar {
  const [most, less] = seen.page || !was.page ? [seen, was] : [was, seen];
  const moved = seen.at !== null && was.at !== null && cpSaleId(seen.at) !== cpSaleId(was.at);
  const before = [...new Set([...(was.before ?? []), ...(moved && was.at! <= now && was.at! < seen.at! ? [was.at!] : [])])].slice(-BEFORE);
  const moves = [...(was.moved ?? []), ...(moved ? [{ from: was.at!, at: now }] : [])].slice(-BEFORE);
  return {
    ...most,
    year: most.year ?? less.year,
    km: most.km ?? less.km,
    category: seen.category,
    note: most.note ?? less.note,
    body: most.body ?? less.body,
    color: most.color ?? less.color,
    keys: most.keys ?? less.keys,
    damage: most.damage ?? less.damage,
    state: seen.state.length ? seen.state : was.state,
    vat: most.vat ?? less.vat,
    bid: moved || was.bid === null ? seen.bid : Math.max(was.bid, seen.bid ?? 0),
    at: seen.at ?? was.at,
    place: most.place ?? less.place,
    run: seen.run ?? (moved ? null : was.run),
    lane: seen.lane ?? (moved ? null : (was.lane ?? null)),
    photos: Math.max(most.photos, less.photos),
    delivered: most.delivered || less.delivered,
    page: seen.page || was.page,
    ...(before.length ? { before } : {}),
    ...(moves.length ? { moved: moves } : {}),
  };
}

/** What a page that has been open since before the car was last read (`was`) says of it: nothing of its sale, which may have changed since;
 *  nor, when that is of another day, of its bid and its place in the order. */
export function cpOlder(was: CpCar, seen: CpCar): CpCar {
  if (!seen.at || !was.at || seen.at === was.at) return seen;
  return { ...seen, at: null, ...(cpSaleId(seen.at) !== cpSaleId(was.at) && { bid: null, run: null, lane: null }) };
}

/** A sale its calendar announces in the Emirates: when it starts (UTC), where, as Copart names it ("DUBAI INDUSTRIAL CITY - Dubai"), and the
 *  number it gives that yard, which its live page goes by; null when it is not known. */
export interface CpDay {
  at: string;
  place: string;
  yard: number | null;
}
/**
 * Its calendar, as a page open at someone of the team showed it (`readAt`, UTC). From `from` to `to` (UTC) it had all its sales to come;
 * null for a page that may not have shown them all. `unsure`: when those start whose place Raynlens does not know, in the Emirates or not.
 */
export interface CpCalendar {
  readAt: string;
  from: string | null;
  to: string | null;
  sales: CpDay[];
  unsure: string[];
}
/** Of its calendar, at most. */
const DAYS_MOST = 100;
/** Its sales start on a quarter of an hour, between these hours of the day in the Emirates: any other was misread. */
const FIRST_HOUR = 7;
const LAST_HOUR = 22;
const isItsHour = (at: string): boolean => {
  const hour = (new Date(at).getUTCHours() + 4) % 24;
  return Date.parse(at) % (15 * 60_000) === 0 && hour >= FIRST_HOUR && hour <= LAST_HOUR;
};

/** The calendar a request holds ({ house: 'cp', now, read, from, to, sales, unsure }), checked: null when it is not one, or announces no sale in
 *  the Emirates, where it holds some every week. */
export function cpCalendarOf(data: unknown, now = Date.now()): CpCalendar | null {
  const o = (data ?? {}) as Record<string, unknown>;
  const readAt = readAtOf(o.read, o.now, now);
  const [given, unsure] = [o.sales, o.unsure ?? []];
  if (o.house !== 'cp' || !readAt || !Array.isArray(given) || !Array.isArray(unsure) || given.length + unsure.length > DAYS_MOST) return null;
  const sales = new Map<string, CpDay>();
  for (const s of given as (Record<string, unknown> | null)[]) {
    const at = saleAt(s?.at, now);
    // Over, or too far ahead.
    if (!at) continue;
    const place = words(s!.place, 60);
    if (!isItsHour(at) || !place) return null;
    const yard = whole(s!.yard, 1, 99_999);
    // Two that start together are one here (cpSaleId), at its main yard: the first of its numbers.
    const beside = sales.get(at);
    if (!beside || (yard ?? Infinity) < (beside.yard ?? Infinity)) sales.set(at, { at, place, yard });
  }
  if (!sales.size) return null;
  const [from, to] = [o.from, o.to].map((v) => (typeof v === 'string' ? Date.parse(v) : NaN)) as [number, number];
  const isWhole = from < to && from <= now && to > now;
  return {
    readAt,
    from: isWhole ? new Date(from).toISOString() : null,
    to: isWhole ? new Date(Math.min(to, now + SOON_MS)).toISOString() : null,
    sales: [...sales.values()].sort((a, b) => a.at.localeCompare(b.at)),
    unsure: unsure.flatMap((v) => saleAt(v, now) ?? []),
  };
}

/** What is kept of its calendar (store.ts cpDays): the sales it announced, each with when it was last seen there, and when it was last seen to
 *  have it no more (UTC). Those known by their cars alone are there once it did not have them (`seenAt` and `place` are null). */
export interface CpKnownDay extends Pick<CpDay, 'at' | 'yard'> {
  place: string | null;
  seenAt: string | null;
  offAt: string | null;
}
/** What it last said of the sale of that day (cpSaleId): whether it has one, and when that was read; null when it never said. */
export function cpSaid(sale: number, days: Iterable<CpKnownDay>): { is: boolean; on: string } | null {
  let said: { is: boolean; on: string } | null = null;
  for (const { at, seenAt, offAt } of days) {
    if (cpSaleId(at) !== sale) continue;
    for (const [is, on] of [[true, seenAt], [false, offAt]] as const) if (on && on > (said?.on ?? '')) said = { is, on };
  }
  return said;
}

/** Copart moved a whole sale, or called it off, when at least this many of its cars were put in others, and this share of those known. */
const OFF_LEAST = 5;
const OFF_SHARE = 0.75;
/**
 * The sales that were not held (cpSaleId): by its calendar (`days`), once it no longer has one that was to come; and by all the cars kept:
 * Copart says nothing when it puts a sale on another day, but gives nearly all its cars that day. Once a sale is held, those that did not
 * sell come back in the next ones, never so many. `held`: somebody followed that sale live. One of its cars read on its live page says that
 * it stands; so does what was read of it since and before its hour, its calendar with it or a car in it. `datedAt`: when a car's sale was
 * last read (UTC).
 */
export function cpNotHeld(
  cars: (Pick<CpCar, 'at' | 'lane' | 'moved'> & { datedAt: string })[],
  held: (sale: number) => boolean,
  days: readonly CpKnownDay[] = [],
): Set<number> {
  const sales = new Map<number, { left: string[]; stay: { at: string; lane: string | null; datedAt: string }[] }>();
  const of = (sale: number) => sales.get(sale) ?? sales.set(sale, { left: [], stay: [] }).get(sale)!;
  for (const { at, lane, moved, datedAt } of cars) {
    const is = at && cpSaleId(at);
    if (is) of(is).stay.push({ at, lane, datedAt });
    for (const [sale, on] of new Map(moved?.map((m) => [cpSaleId(m.from), m.at]))) if (sale !== is) of(sale).left.push(on);
  }
  for (const { at } of days) of(cpSaleId(at));
  const off = [...sales].filter(([sale, { left, stay }]) => {
    if (held(sale) || stay.some((c) => c.lane)) return false;
    const said = cpSaid(sale, days);
    const moved = left.length >= OFF_LEAST && left.length >= (left.length + stay.length) * OFF_SHARE ? left.sort()[left.length >> 1]! : '';
    // Since when it is known not to be held.
    const since = said && !said.is && said.on > moved ? said.on : moved;
    return since !== '' && !(said?.is && said.on > since) && !stay.some((c) => c.datedAt > since && c.datedAt < c.at);
  });
  return new Set(off.map(([sale]) => sale));
}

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
