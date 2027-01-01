/**
 * Al Qaryah Auctions (alqaryahauction.com): live sales in Sharjah, in the hall and online. Its site lets no program in, and
 * Raynlens does not read it. The browser extension reads the facts of the cars on the page its visitor has open there, and
 * asks the Raynlens server what they are worth. This is what it sends: checked here, field by field, and valued as the cars
 * of the other houses are (view.ts aqLotView). Sent by someone of the team, with their code, a car is kept too (store.ts
 * keepAqCars): once its sale is known, it joins the cars of the site. Their extension also sends the sales its calendar announces,
 * when they open it (AqCalendar): the site shows them before it has any of their cars.
 *
 * Facts of the cars only (sent.ts).
 */

import { dubaiAt, dubaiDay } from './marhaba.ts';
import type { Specs } from './normalize.ts';
import { nameOf, whole, words, wordsOf } from './sent.ts';

export const AQ_NAME = 'Al Qaryah Auctions';
const AQ_ORIGIN = 'https://alqaryahauction.com';
/** Its cars on offer: where a car is found when its own page is not known. */
export const AQ_LIST = `${AQ_ORIGIN}/vehicle`;
/** Cars asked for at once, at most: one of its pages shows a whole sale, 120 cars or so. */
export const AQ_MAX_CARS = 150;
/** A lane of its sales, which go on at the same time: "a", "b" (../../prototype/src/lib/block.ts laneIn). */
const AQ_LANE = /^(?:[a-z]|\d{1,2})$/;

/** The sale a car goes to. */
export interface AqSale {
  /** UTC: when it starts. */
  at: string;
  /** When the page that says so was opened (ms); left out when that hour may have come late (aqStartOf). */
  read?: number;
  /** Where: "ACA - Ind 2". */
  place: string | null;
  /** The car's own page says so. Else the page of another car does, or the site's list, which show it among the cars of its sale. */
  own: boolean;
}

/** How the site's list names the sale whose cars it shows, without its date: its number, that of its live room, and the title its house typed. */
export interface AqListed {
  room: string;
  title: string | null;
}

/** A car of Al Qaryah as its page, or its card in a list, shows it. */
export interface AqCar {
  /** Its lot number. */
  lot: number;
  year: number | null;
  /** As the page writes them: "LAND ROVER", "Range Rover Velar". */
  make: string;
  model: string;
  /** What its meter shows, and in what. */
  odometer: number | null;
  unit: 'mi' | 'km' | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  /** Sold with its key; null when the page does not say. */
  keys: boolean | null;
  /** The damage and the remarks its page declares ("Front End", "REPAIRED IN UAE"); null when they are not known: a card does not show them. */
  damage: string[] | null;
  /** The state it declares: "Run and Drive". */
  state: string[];
  /** AED: the starting price, and the highest bid placed online before the sale. */
  start: number | null;
  prebid: number | null;
  /** Its sale, when it is known. */
  sale: AqSale | null;
  /** The one the list with its card shows, when it does not say when that is: never kept (store.ts aqListed). */
  list?: AqListed;
  /** Its place in the run order ("Sequence No"), and the lane of the sale that has it ("a"), when its page says so. */
  run: number | null;
  lane: string | null;
  photos: number;
  /** The address of its main photo, on the house's picture server. */
  photo: string | null;
  /** Its own page, when it is known. */
  url: string | null;
  /** The addresses of its photos, as far as its own page gives them; absent while it was only read before they were taken there. */
  views?: string[];
  /** Read in the live room, while it was on the block (aqOnBlock): never kept. */
  room?: true;
}

/** A car's own page there, in English or Arabic: /vehicle-details/<make>/<model>/<year>-<its id>. */
const PAGE = /^https:\/\/(?:www\.)?alqaryahauction\.com\/(?:ar\/)?vehicle-details\/[^?#\s"'<>]{1,160}-[0-9a-f]{24}$/i;
/** A sale further away than this, or longer ago, is a page misread. */
const SOON_MS = 90 * 86_400_000;
const AGO_MS = 2 * 86_400_000;
/** A sale begun this long ago is over, for a list and for the page of another car: the house gives out pages of days before, with their cars. */
export const AQ_UNDER_WAY_MS = 12 * 3_600_000;

/** Its picture server. */
export const AQ_PHOTOS = 'd38ysq0a2r9nxs.cloudfront.net';
/**
 * A photo there. It holds each one at any size: the size and the other settings are part of the address, before the photo's
 * own path. Most are named without a file type ("…-myFile-…"), some end in .jpeg; what they are shows once downloaded. The
 * picture its site shows in place of a photo ("default-…") is none.
 */
const PHOTO = new RegExp(
  `^https://${AQ_PHOTOS.replaceAll('.', '\\.')}/(?!.*(?:/\\.\\.?/|%2[ef]))` +
    '(?:(?:(?:adaptive-|full-)?fit-in|smart|-?\\d{0,4}x-?\\d{0,4}|filters:[\\w:(),.%-]{1,120})/)*' +
    "((?:[\\w.%()+~-]{1,80}/){0,8}(?!default)(?:[\\w.%()+~-]{1,160}\\.(?:jpe?g|png|webp)|[\\w%()+~-]{12,160}))$",
  'i',
);
/** What tells a photo from another, whatever the size asked: its own path. */
export const aqPhotoPath = (url: string): string => PHOTO.exec(url)?.[1] ?? url;
/** The address of a photo there, as it is; null when it is none. */
export const aqPhotoIn = (url: string): string | null => (PHOTO.test(url) ? url : null);

/** The most photos of a car kept. */
const MOST_VIEWS = 30;
/** A chassis number: 17 letters and figures. */
const CHASSIS = /(?<![a-z0-9])(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{17}(?![a-z0-9])/i;
/** The photos a car's own page gives, each once, at whatever size; null when it was not read there. */
function viewsIn(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const views = new Map<string, string>();
  for (const url of v.slice(0, MOST_VIEWS) as unknown[]) {
    if (typeof url === 'string' && PHOTO.test(url) && !CHASSIS.test(url) && !views.has(aqPhotoPath(url))) views.set(aqPhotoPath(url), url);
  }
  return [...views.values()];
}
/** Those of a car seen again. Its page loads the ones it shows small as they come into view: when it gives fewer than were known, these stay,
 *  after its own. */
function viewsNow(was: AqCar, seen: AqCar): string[] | undefined {
  if (!was.views || !seen.views || seen.views.length >= was.views.length) return seen.views ?? was.views;
  const own = new Set(seen.views.map(aqPhotoPath));
  return [...seen.views, ...was.views.filter((url) => !own.has(aqPhotoPath(url)))].slice(0, MOST_VIEWS);
}

/**
 * The shape of the first photo address of a request that is not taken, to be told of it: its figures all alike, and no word
 * that could be a chassis number. Null when all are taken.
 */
export function aqPhotoOdd(data: unknown): string | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars)) return null;
  for (const v of cars.slice(0, AQ_MAX_CARS)) {
    const photo = (v as { photo?: unknown } | null)?.photo;
    if (typeof photo === 'string' && photo && !PHOTO.test(photo))
      return photo
        .slice(0, 200)
        .replace(/[^\x21-\x7e]/g, '?')
        .replace(/(?<![a-z0-9])(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{8,}(?![a-z0-9])/gi, 'x')
        .replace(/\d/g, '9');
  }
  return null;
}

/** The sale as the extension sends it; null when it gives no date a sale can have. */
function saleIn(v: unknown, now: number): AqSale | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const at = typeof o.at === 'string' ? Date.parse(o.at) : NaN;
  const own = o.own === true;
  if (!(at > now - (own ? AGO_MS : AQ_UNDER_WAY_MS) && at < now + SOON_MS)) return null;
  const read = whole(o.read, 1, now + AGO_MS);
  return { at: new Date(at).toISOString(), ...(read !== null && { read: Math.min(read, now) }), place: words(o.place, 60), own };
}

/** The number of a live room, or of a sale. */
const ROOM = /^[0-9a-f]{24}$/;
function listIn(v: unknown): AqListed | null {
  const { room, title } = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return typeof room === 'string' && ROOM.test(room) ? { room, title: words(title, 80) } : null;
}

/** What its page says of a car's condition, each word as what it is (aqTold). */
export interface AqTold {
  /** The damage, as the page words it; NOT_SAID alone when its house does not know it. */
  damage: string[];
  /** Its state, and what else the page says of the car, in words of ours. */
  state: string[];
  /** Where the car was made for, when the page says so. */
  specs: Specs;
  /** Its meter does not show its true mileage. */
  wrong: boolean;
}
const NOT_SAID = 'Not specified';
/** "Unkown", as its pages spell it: in place of the damage, or of the state. */
const UNTOLD = /^\W*un\s*k\w{0,2}ow\w?\W*$/i;
/**
 * Two rows of its pages are for the damage and one for the remarks, and its people write there whatever they have to say of the car: its
 * papers ("HAYAZA"), where it was made for ("KOREAN SPECS"), a clean record, that its meter is wrong. None of it is damage.
 */
const BESIDE: { re: RegExp; said?: string; specs?: Specs; wrong?: true }[] = [
  { re: /\bh[aie]?y\w{0,2}z\w{0,2}\b/gi, said: 'Possession certificate (hayaza)' },
  { re: /\bgcc\b(?:\s+spec\w*)?/gi, specs: 'gcc' },
  { re: /\b(?:americ\w*|usa?)\s+spec\w*/gi, said: 'American specs', specs: 'us' },
  { re: /\bkor\w*\s+spec\w*/gi, said: 'Korean specs', specs: 'imported' },
  { re: /\bcanad\w*\s+spec\w*/gi, said: 'Canadian specs', specs: 'imported' },
  { re: /\bjapan\w*\s+spec\w*/gi, said: 'Japanese specs', specs: 'imported' },
  { re: /\beurop\w*\s+spec\w*/gi, said: 'European specs', specs: 'imported' },
  { re: /\bchin\w*\s+spec\w*/gi, said: 'Chinese specs', specs: 'imported' },
  { re: /\bclean\s+title\b/gi, said: 'Clean title' },
  { re: /\b(?:non?|not)[-\s]*acc?ident\w*/gi, said: 'No accident' },
  { re: /\brta\s+(?:test\s+)?pass\w*|\bpass\w*\s+(?:the\s+)?rta\b(?:\s+test\b)?/gi, said: 'RTA test passed' },
  { re: /\b(?:only\s+)?for\s+export\b(?:\s+only\b)?|\bexport\s+only\b/gi, said: 'Export only' },
  { re: /\belectric\s+(?:car|vehicle)\b/gi, said: 'Electric car' },
  { re: /\bhydrogen\b(?:\s+(?:gas|car|vehicle)\b)?/gi, said: 'Hydrogen car' },
  { re: /\b(?:mileage|odometer|km)\s+(?:is\s+)?not\s+(?:actual|correct|true|real|original)\b|\bnot\s+actual\b(?:\s+(?:mileage|km)\b)?/gi, wrong: true },
  // Every car is sold as it is: said of one, it tells nothing more.
  { re: /\bas\s+(?:it\s+)?is\b/gi },
];
/** The brackets and the joining words around what such a phrase says besides: "HAYAZA (Engine Issue)". */
const AROUND = /^(?:[\s()[\]:;,.&/+–—-]|(?:and|with)\b)+|(?:[\s()[\]:;,.&/+–—-]|\b(?:and|with))+$/gi;

export function aqTold(c: Pick<AqCar, 'damage' | 'state'>): AqTold {
  const damage = new Set<string>();
  const state = new Set(c.state.filter((x) => !UNTOLD.test(x)));
  let specs: Specs = null;
  let wrong = false;
  for (const phrase of c.damage ?? []) {
    if (UNTOLD.test(phrase)) continue;
    let left = phrase;
    for (const b of BESIDE) {
      const rest = left.replace(b.re, ' ');
      if (rest === left) continue;
      left = rest;
      if (b.said) state.add(b.said);
      specs = b.specs ?? specs;
      wrong ||= b.wrong === true;
    }
    if (left !== phrase) left = left.replace(AROUND, '').replace(/\s+/g, ' ');
    if (left) damage.add(left);
  }
  const untold = !damage.size && (c.damage ?? []).some((x) => UNTOLD.test(x));
  return { damage: untold ? [NOT_SAID] : [...damage], state: [...state], specs, wrong };
}

/** One car the extension sent; null when it is not one. */
export function aqCarOf(v: unknown, now: number): AqCar | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const lot = whole(o.lot, 1, 99_999_999);
  const name = words(o.name, 80);
  const named = name ? nameOf(name) : null;
  if (lot === null || !named) return null;
  const odometer = whole(o.odometer, 0, 2_000_000);
  const sale = saleIn(o.sale, now);
  const list = listIn(o.list);
  const views = viewsIn(o.views);
  return {
    lot,
    ...named,
    odometer,
    unit: odometer !== null && (o.unit === 'mi' || o.unit === 'km') ? o.unit : null,
    fuel: words(o.fuel, 30),
    body: words(o.body, 30),
    gearbox: words(o.gearbox, 30),
    color: words(o.color, 30),
    keys: typeof o.keys === 'boolean' ? o.keys : null,
    damage: Array.isArray(o.damage) ? wordsOf(o.damage, 120) : null,
    state: wordsOf(o.state, 40),
    start: whole(o.start, 1, 50_000_000),
    prebid: whole(o.prebid, 1, 50_000_000),
    sale,
    run: whole(o.run, 1, 9_999),
    lane: typeof o.lane === 'string' && AQ_LANE.test(o.lane) ? o.lane : null,
    photos: whole(o.photos, 0, 500) ?? 0,
    photo: typeof o.photo === 'string' && PHOTO.test(o.photo) ? o.photo : null,
    url: typeof o.url === 'string' && PAGE.test(o.url) ? o.url : null,
    ...(views ? { views } : {}),
    ...(list ? { list } : {}),
    ...(o.room === true ? { room: true as const } : {}),
  };
}

/** The cars of a request: null when it is not one ({ cars: […] }, AQ_MAX_CARS at most). What is not a car is left out. */
export function aqCarsOf(data: unknown, now = Date.now()): AqCar[] | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars) || !cars.length || cars.length > AQ_MAX_CARS) return null;
  const seen = new Map<number, AqCar>();
  for (const v of cars) {
    const car = aqCarOf(v, now);
    if (car) seen.set(car.lot, car);
  }
  return [...seen.values()];
}

// ---------------------------------------------------------------- its calendar

/** A sale its calendar announces: one a day. */
export interface AqDay {
  /** Its day in the Emirates: "2027-01-08". */
  day: string;
  /** Its yard: "ACA - Al Sajaa". */
  place: string | null;
  /** Its hour there, "17:15"; null when the calendar gives the day alone. */
  time: string | null;
}

/** Its calendar, as the extension reads it on the page its visitor has open: every sale announced from a day to another. */
export interface AqCalendar {
  from: string;
  to: string;
  sales: AqDay[];
}

/** The hour its sales start at, in both yards, whenever its pages have said one: what a day of its calendar alone is taken for. */
export const AQ_HOUR = '17:15';
/**
 * When its sale of a day starts, by what its pages say of it: it holds one a day. A car's page counts down to it, and that count falls behind
 * once the browser slows the page down, in a tab left in the background, or while the computer sleeps: the hour worked out from it comes later
 * and later, by hours in one night. So a page that is sure of the hour is believed (`read`), the last one opened; without one, the earliest hour
 * said, and none later than the one expected: the calendar's (`time`), else the usual one.
 */
export function aqStartOf(day: string, said: Pick<AqSale, 'at' | 'read'>[], time: string | null = null): Pick<AqSale, 'at' | 'read'> {
  const [sure] = said.filter((s) => s.read !== undefined).sort((a, b) => b.read! - a.read!);
  if (sure) return { at: sure.at, read: sure.read! };
  return { at: [dubaiAt(day, time ?? AQ_HOUR)!, ...said.map((s) => s.at)].sort()[0]! };
}

/** A day there is, "2027-01-14". */
const dayIn = (v: unknown): string | null => {
  const at = typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v) : NaN;
  return !Number.isNaN(at) && new Date(at).toISOString().startsWith(v as string) ? (v as string) : null;
};

/** The calendar the extension sent; null when it is not one, or tells of days too far from now. */
export function aqCalendarOf(data: unknown, now = Date.now()): AqCalendar | null {
  const o = (data ?? {}) as Record<string, unknown>;
  const [from, to] = [dayIn(o.from), dayIn(o.to)];
  if (!from || !to || from > to || from < dubaiDay(new Date(now - 86_400_000)) || to > dubaiDay(new Date(now + SOON_MS))) return null;
  if (!Array.isArray(o.sales) || o.sales.length > 100) return null;
  const sales = new Map<string, AqDay>();
  for (const v of o.sales as unknown[]) {
    const s = (v ?? {}) as Record<string, unknown>;
    const day = dayIn(s.day);
    if (!day || day < from || day > to || sales.has(day)) continue;
    sales.set(day, { day, place: words(s.place, 60), time: typeof s.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time) ? s.time : null });
  }
  return { from, to, sales: [...sales.values()].sort((a, b) => a.day.localeCompare(b.day)) };
}

/** The number of a sale's live room, which is in the address of its page, by the sale's day in the Emirates. */
export interface AqRoom {
  day: string;
  room: string;
}

/** The rooms of its sales, as the extension reads them on a list of its cars; null when these are none. A day with two of them gives
 *  none: which one is its sale's is not known. */
export function aqRoomsOf(data: unknown, now = Date.now()): AqRoom[] | null {
  const { rooms } = (data ?? {}) as { rooms?: unknown };
  if (!Array.isArray(rooms) || rooms.length > 100) return null;
  const [from, to] = [dubaiDay(new Date(now - 86_400_000)), dubaiDay(new Date(now + SOON_MS))];
  const days = new Map<string, Set<string>>();
  for (const v of rooms as unknown[]) {
    const s = (v ?? {}) as Record<string, unknown>;
    const day = dayIn(s.day);
    if (day && day >= from && day <= to && typeof s.room === 'string' && ROOM.test(s.room)) days.set(day, (days.get(day) ?? new Set()).add(s.room));
  }
  return [...days].flatMap(([day, those]) => (those.size === 1 ? [{ day, room: [...those][0]! }] : []));
}

/** The days of the week from Sunday on, as its titles name them, typed by hand: "(Friday)", "Wendesday", "الجمعة". Not when it could be another
 *  one of them: "Thuesday". */
const WEEK = (
  [['su(?!t)', 'احد'], ['mo', 'اثنين'], ['tu(?!r)', 'ثلاثاء'], ['we[dn]', 'اربعاء'], ['th(?!ue)', 'خميس'], ['f', 'جمعه'], ['sa(?!n)', 'سبت']] as const
).map(([en, ar]) => new RegExp(`\\b${en}[a-z]{1,8}day\\b|ال${ar}`, 'i'));
/** Its list shows the cars of the next sale: one of the same day of the week further ahead than this is not it. */
const LISTED_DAYS = 3;
/** So many of its cars, at least, tell the day of a sale by their own pages. */
const LISTED_PAGES = 3;
/**
 * The day in the Emirates of the sale a list shows without its date. First the one that the own pages of its cars gave, for more than half of those
 * whose sale is still to come (`own`, a day for each). Else the day of the sale whose room has that number (`rooms`, by day). Else the day of the
 * week in its title: the next one, today's included, unless its calendar, known further than that, has no sale then (`days`). Each of them from
 * the first day whose sale may still go on. Null when none tells.
 */
export function aqDayOf({ room, title }: AqListed, { own, rooms, days }: { own: string[]; rooms: Map<string, string>; days: AqDay[] }, now: number): string | null {
  const from = now - AQ_UNDER_WAY_MS;
  const most = [...new Set(own)].map((day) => ({ day, of: own.filter((d) => d === day).length })).find(({ of }) => of >= LISTED_PAGES && of * 2 > own.length);
  if (most) return most.day;
  const known = [...rooms].find(([day, its]) => its === room && day >= dubaiDay(new Date(from)));
  if (known) return known[0];
  const named = (title ?? '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
  const said = WEEK.flatMap((name, i) => (name.test(named) ? [i] : []));
  const next = Array.from({ length: LISTED_DAYS + 1 }, (_, i) => dubaiDay(new Date(from + i * 86_400_000))).find((day) => said.length === 1 && new Date(day).getUTCDay() === said[0]);
  return next && (days.some((d) => d.day === next) || !days.some((d) => d.day > next)) ? next : null;
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/**
 * The same car seen twice under a number. Its own page may word its name longer than its card does ("Cherokee Latitude",
 * "Cherokee"), and its meter may have been corrected: with the year, either the name or the meter is enough.
 */
export function aqSameCar(a: AqCar, b: AqCar): boolean {
  if (a.year !== null && b.year !== null && a.year !== b.year) return false;
  if (a.odometer && a.odometer === b.odometer) return true;
  const [x, y] = [flat(a.make + a.model), flat(b.make + b.model)];
  return x.startsWith(y) || y.startsWith(x);
}

/** Of the sale known and the one just read, the car's: its own page has the last word, until that sale has begun. */
function saleNow(was: AqSale | null, read: AqSale | null, now: number): AqSale | null {
  if (!was || !read) return read ?? was;
  // Its yard is known from elsewhere.
  const seen = read.place === null && dubaiDay(new Date(read.at)) === dubaiDay(new Date(was.at)) ? { ...read, place: was.place } : read;
  // Said again: nothing new, but by the first page to be sure of its hour.
  if (seen.at === was.at && seen.place === was.place && seen.own === was.own && (seen.read === undefined || was.read !== undefined)) return was;
  if (seen.own) return seen;
  const begun = Date.parse(was.at) <= now;
  // Its page gave a sale that has begun, and a later one lists it: it is back. Dated by a list alone, it goes to the sale another one gives it, but
  // to none begun already while its own is to come: the house gives out lists of days before.
  return (was.own ? begun && seen.at > was.at : begun || Date.parse(seen.at) > now) ? seen : was;
}

/**
 * A car on the block of the live room, whose sheet there says its damage. It is known by its number alone: that sheet
 * completes what is known of the car; its name, its sale, its place in the run order and its prices stay as they were.
 */
export function aqOnBlock(was: AqCar, seen: AqCar): AqCar {
  const meter = seen.odometer !== null ? seen : was;
  return {
    ...was,
    odometer: meter.odometer,
    unit: meter.unit,
    fuel: seen.fuel ?? was.fuel,
    body: seen.body ?? was.body,
    gearbox: seen.gearbox ?? was.gearbox,
    color: seen.color ?? was.color,
    keys: seen.keys ?? was.keys,
    damage: seen.damage ?? was.damage,
    state: seen.state.length ? seen.state : was.state,
  };
}

/**
 * What is known of a car seen again. Its card says less than its own page: what the page said stays, with the price and the
 * state seen last. In another sale, its run number and its online bid start anew. Another car under the same number takes its place.
 */
export function aqSeenAgain(was: AqCar, seen: AqCar, now: number): AqCar {
  if (!aqSameCar(was, seen)) return seen;
  const most = seen.damage !== null || was.damage === null ? seen : was;
  const less = most === seen ? was : seen;
  const sale = saleNow(was.sale, seen.sale, now);
  const moved = sale !== null && was.sale !== null && sale.at !== was.sale.at;
  // The meter as it was read last.
  const meter = seen.odometer !== null ? seen : was;
  const views = viewsNow(was, seen);
  return {
    ...most,
    year: most.year ?? less.year,
    odometer: meter.odometer,
    unit: meter.unit,
    fuel: most.fuel ?? less.fuel,
    body: most.body ?? less.body,
    gearbox: most.gearbox ?? less.gearbox,
    color: most.color ?? less.color,
    keys: most.keys ?? less.keys,
    state: seen.state.length ? seen.state : was.state,
    start: seen.start ?? (moved ? null : was.start),
    prebid: seen.prebid ?? (moved ? null : was.prebid),
    sale,
    run: seen.run ?? (moved ? null : was.run),
    // The lane goes with the place it was read with.
    lane: seen.lane ?? (moved || (seen.run !== null && seen.run !== was.run) ? null : (was.lane ?? null)),
    photos: Math.max(seen.photos, was.photos),
    photo: seen.photo ?? was.photo,
    url: seen.url ?? was.url,
    ...(views ? { views } : {}),
  };
}
