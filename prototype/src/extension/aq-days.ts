// The days of Al Qaryah's auction calendar, and the yard whose sale each announces. Its page writes the number of each day
// from today on, in columns headed with the days of the week, and under it the yard that sells; neither the month nor, on its
// face, the hour. The days are known only where their numbers run as the real calendar's do, each on its day of the week.
// Otherwise nothing is said of the page: a wrong day would show on the Raynlens site for everyone. Only the team's browsers tell of it
// (dev.ts).
//
// Here, without the browser: which days the numbers are, and what the cells mean. The page itself is read in aq-calendar.ts,
// and the Raynlens server checks the whole again (collector/src/alqaryah.ts aqCalendarOf). Here too, what the lists of its cars name in
// the data they come with (cameWith): the live room of the sale of a day (roomsIn), their photos (photosIn), and the sale of the cards shown,
// as long as they are its own (saleOfCards); and the hour of a sale, out of the time left that the page of a car counts (countOf, hourOf).

import { isAqPhoto } from './aq.ts';

/** A sale the calendar announces: its day in the Emirates ("2027-01-04"), its yard, and its hour ("17:15") when the page
 *  gives it. */
export interface AqDay {
  day: string;
  place: string;
  time: string | null;
}

/** What the calendar announces from one day to another, both included: a day in between that is not listed has no sale. */
export interface AqCalendar {
  from: string;
  to: string;
  sales: AqDay[];
}

/** The number of the live room of a sale, which its address holds (aq.ts aqRoom), by the sale's day in the Emirates. */
export interface AqRoom {
  day: string;
  room: string;
}

/** A sale as a list of cars names the one it shows, in its choice of sales: by its number, which is that of its live room, and the title the
 *  house typed for it, "Onsite & Online Auction (Friday)". Neither says when it is. */
export interface AqListed {
  room: string;
  title: string;
}

/** The part of the data a list of cars carries for its own script that names the sales, never the cars after it, with their chassis
 *  numbers; '' when they are written another way. */
function salesPart(data: string): string {
  const from = data.indexOf('"auctionsList"');
  const to = data.indexOf('"inventoryList"', from);
  return from < 0 || to < 0 ? '' : data.slice(from, to);
}

/** Where the list, or the object, that opens a text ends in it: 0 when it does not. */
function listEnd(text: string): number {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '[' || c === '{') depth++;
    else if ((c === ']' || c === '}') && --depth === 0) return i + 1;
  }
  return 0;
}

/** The sales those data name, as they are written there: the number of each ("_id"), its title, typed by hand ("… Auction (Friday)"), its day
 *  ("auctionDate"), its hour, which is that of the Emirates, and its yard; and the number of the one whose cars are listed. */
function salesIn(data: string): { sales: Record<string, unknown>[]; listed: string | null } {
  const text = salesPart(data).replace(/^"auctionsList":/, '');
  const end = text.startsWith('[') ? listEnd(text) : 0;
  try {
    const sales = (JSON.parse(text.slice(0, end) || '[]') as unknown[]).filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null);
    return { sales, listed: /"selectedAuctionId":"([0-9a-f]{24})"/.exec(text.slice(end))?.[1] ?? null };
  } catch {
    return { sales: [], listed: null };
  }
}

/**
 * The live rooms of the sales whose cars a page lists, by those data. The house has one sale a day: should they name several for a day, the
 * one whose cars are listed is meant, else those their title calls auctions.
 */
export function roomsIn(data: string): AqRoom[] {
  const { sales, listed } = salesIn(data);
  const rooms = sales.flatMap(({ _id: room, title, auctionDate }) => {
    const day = /^(\d{4}-\d\d-\d\d)T/.exec(String(auctionDate))?.[1];
    if (!day || typeof room !== 'string' || !/^[0-9a-f]{24}$/.test(room)) return [];
    return [{ day, room, sure: room === listed ? 2 : /auction/i.test(String(title)) ? 1 : 0 }];
  });
  return rooms.filter((r) => !rooms.some((o) => o.day === r.day && o.sure > r.sure)).map(({ day, room }) => ({ day, room }));
}

/** When a sale starts (UTC), and its yard. */
type Dated = { at: string; place: string | null };
/** The same of one of those sales. Null when it is written another way, or does not give its hour yet. */
function datedIn(sale: Record<string, unknown>): Dated | null {
  const [date, time, yard] = [sale.auctionDate, sale.auctionTime, sale.branchName].map((v) => (typeof v === 'string' ? v : '')) as [string, string, string];
  const day = /^\d{4}-\d\d-\d\dT/.exec(date)?.[0];
  const hour = hourIn(time) ?? hourIn(date);
  const at = day && hour ? Date.parse(`${day}${hour}:00Z`) : NaN;
  return Number.isNaN(at) ? null : { at: new Date(at - DUBAI_MS).toISOString(), place: yardIn(yard) };
}

/** What those data say of each car, one text after another: they hold its chassis number too. What is looked for there is taken by its name, and
 *  nothing else is read. */
function* carsIn(data: string): Generator<string> {
  const from = data.indexOf('"inventoryList":[');
  let rest = from < 0 ? '' : data.slice(from + '"inventoryList":['.length);
  while (rest.startsWith('{')) {
    const end = listEnd(rest);
    if (!end) return;
    yield rest.slice(0, end);
    rest = rest.slice(end + 1);
  }
}
/** The lot number of a car; 0 when it does not say. */
const lotIn = (car: string): number => Number(/"lotNo":(\d{1,8})[,}]/.exec(car)?.[1] ?? 0);
/** The text it gives under that name, whose slashes and signs may be written as codes. */
function textIn(car: string, name: 'singleImages'): string | null {
  const said = new RegExp(`"${name}":"((?:[^"\\\\]|\\\\u[\\da-f]{4}|\\\\/)*)"`, 'i').exec(car)?.[1];
  return said === undefined ? null : (JSON.parse(`"${said}"`) as string);
}

/** What a list of cars came with: the sales its data name, by their number, the one whose cars they give, and the lots of these. */
export interface AqCame {
  sales: ReadonlyMap<string, Dated | null>;
  listed: string | null;
  lots: ReadonlySet<number>;
}
export function cameWith(data: string): AqCame {
  const { sales, listed } = salesIn(data);
  return {
    sales: new Map(sales.flatMap((s) => (typeof s._id === 'string' ? [[s._id, datedIn(s)] as const] : []))),
    listed,
    lots: new Set([...carsIn(data)].map(lotIn)),
  };
}

/** A sale begun this long ago is over. */
const OVER_MS = 12 * 3_600_000;
export const isOver = (sale: { at: string }, now: number): boolean => Date.parse(sale.at) + OVER_MS <= now;

/**
 * The sale of the cards a list shows. The house gives the same page out for days: its data, and its first cards, may be those of a sale long
 * over, until the site's script puts the cars of now there, and their sale in its choice of sales (`shown`). So its data date the cards that
 * are all its own. Any other cards are of the sale shown: dated by those data when they name that one too; else by the server, which finds out
 * from what the page says of it (`list`, collector/src/alqaryah.ts aqDayOf). Nothing is said while the page is changing: of its own cards under
 * another sale, nor of other cards under one that those data know to be over.
 */
export function saleOfCards({ sales, listed, lots }: AqCame, cards: readonly number[], shown: AqListed | null, now: number): { sale: Dated | null; list: AqListed | null } {
  const dated = (room: string | null) => (room !== null && sales.get(room)) || null;
  if (cards.every((lot) => lots.has(lot))) return { sale: !shown || shown.room === listed ? dated(listed) : null, list: null };
  const sale = shown && dated(shown.room);
  return sale ? { sale: isOver(sale, now) ? null : sale, list: null } : { sale: null, list: shown };
}

/** Where the house's pages show a photo from, whatever store its file lies in. */
const SHOWN_FROM = 'https://d38ysq0a2r9nxs.cloudfront.net/fit-in/1200x675/';

/**
 * The photos those data name, by the lot number of their car, as the house's pages show them: a list comes with those of all its cars, and
 * loads them one screen at a time. Null for a car the house has no photo of yet: it names a picture of its own site. A car whose photo is
 * written another way is left out.
 */
export function photosIn(data: string): Map<number, string | null> {
  const photos = new Map<number, string | null>();
  for (const car of carsIn(data)) {
    const lot = lotIn(car);
    const url = textIn(car, 'singleImages');
    if (!lot || url === null || !/^[!-~]*$/.test(url)) continue;
    const file = /\/(assets\/[^?#]+)$/.exec(url)?.[1];
    if (!isAqPhoto(url)) photos.set(lot, null);
    else if (file) photos.set(lot, SHOWN_FROM + file);
  }
  return photos;
}

/** When a sale starts (UTC), as a page says it, and since when that page is sure of it, ms: left out when that hour may have come late. */
export interface AqHour {
  at: string;
  read?: number;
}

/** The time left that the page of a car counts down to its sale, as last looked at. */
export interface AqCount extends AqHour {
  lot: number;
  /** What it said, ms, and when it was looked at. */
  left: number;
  looked: number;
}

/** A count that moved by so much more or less than the time gone by was set anew. */
const SET_MS = 60_000;

/**
 * The count of a car's page, looked at once more. The site sets it by the clock as the page opens, then takes a second off it every second:
 * in a tab left behind another, or on a computer put to sleep, it runs late, and the hour it leads to comes later and later. That hour is
 * then the one it led to as it began, for as long as it goes on: it went down, by no more than the time gone by. Set anew, it begins again.
 * It is sure of its hour when it began since a look, or the page's opening, a moment ago (`near`).
 */
export function countOf(was: AqCount | null, seen: Omit<AqCount, 'read'>, near: boolean): AqCount {
  const fell = was?.lot === seen.lot ? was.left - seen.left : NaN;
  if (was && fell >= -SET_MS && fell <= seen.looked - was.looked + SET_MS) return { ...was, left: seen.left, looked: seen.looked };
  return near ? { ...seen, read: seen.looked } : seen;
}

/** The same hour said again so soon is as it was first told: the cars of the sale are not sent anew for it. */
const AGAIN_MS = 10 * 60_000;

/** Of two hours said of a car's sale, the one to go by. The house holds one sale a day: of the same day, it is the last one a page was sure
 *  of. */
export function hourOf(was: AqHour, seen: AqHour): AqHour {
  if (was.read === undefined || dayAt(Date.parse(was.at)) !== dayAt(Date.parse(seen.at))) return seen;
  return (seen.read ?? 0) <= was.read + (seen.at === was.at ? AGAIN_MS : 0) ? was : seen;
}

const DAY_MS = 86_400_000;
/** The Emirates' clock, all year. */
const DUBAI_MS = 4 * 3_600_000;
/** Two weeks at least: fewer numbers in a row could be those of anything. */
const FEWEST_DAYS = 14;
/** How far back a page of a past month is still known for what it is, and how far ahead sales are read: a little less than
 *  the server takes. */
const BACK_DAYS = 62;
const AHEAD_DAYS = 80;
/** A calendar begins today, or with the month, or with the next sale: a later one is another month's. */
const BEGINS_DAYS = 7;

// The days, counted from the first of January 1970, as a clock in the Emirates has them.
const dayAt = (ms: number) => Math.floor((ms + DUBAI_MS) / DAY_MS);
const dateOf = (day: number) => new Date(day * DAY_MS);

/** Which of these numbers are a calendar's days: the longest run of real days, one after the other, in the page's order. Each
 *  comes with the day of the week it stands under (0: Sunday); other numbers may stand between two of them. */
export function runOf<M extends { n: number; weekday: number }>(marks: M[], now: number): { mark: M; day: number }[] {
  interface Link {
    mark: M;
    day: number;
    before: Link | undefined;
    length: number;
  }
  const today = dayAt(now);
  /** The run that ends on each day. */
  const ends = new Map<number, Link>();
  let best: Link | undefined;
  for (const mark of marks) {
    for (let day = today - BACK_DAYS; day <= today + AHEAD_DAYS; day++) {
      const date = dateOf(day);
      if (date.getUTCDate() !== mark.n || date.getUTCDay() !== mark.weekday) continue;
      const before = ends.get(day - 1);
      const link: Link = { mark, day, before, length: (before?.length ?? 0) + 1 };
      ends.set(day, link);
      if (link.length > (best?.length ?? 0)) best = link;
    }
  }
  const run: { mark: M; day: number }[] = [];
  for (let link = best; link; link = link.before) run.unshift({ mark: link.mark, day: link.day });
  return run;
}

/** The yard a line names, as the house writes it: "ACA - Al Sajaa", "ACA - Ind 2", or one Raynlens does not know yet. In
 *  Arabic, or in a page the browser translated, the two it knows. */
export function yardIn(line: string): string | null {
  if (/saj+a'?a|[صس]جعة/i.test(line)) return 'ACA - Al Sajaa';
  if (/\bind\w*\b(?:\W+area)?\W*(?:no\W*)?2\b|الصناعية/i.test(line)) return 'ACA - Ind 2';
  // Without the hour that may follow it.
  const [, name] = /\bACA\s*[-\u2013\u2014:]\s*(\p{L}[\p{L}\d' ]{1,38})/u.exec(line.replace(/\d{1,2}:\d\d.*/, '')) ?? [];
  return name ? `ACA - ${name.trim()}` : null;
}

/** The hour a sale starts, as "17:15", from "17:15:00" or "5:15 PM". Midnight is an hour the site has not filled. */
export function hourIn(text: string): string | null {
  const [, h, m, half] = /(?<![\d:])(\d{1,2}):([0-5]\d)(?::[0-5]\d)?(?![\d:])\s*(am|pm)?/i.exec(text) ?? [];
  if (!h) return null;
  const hour = half ? (Number(h) % 12) + (/^p/i.test(half) ? 12 : 0) : Number(h);
  const time = `${String(hour).padStart(2, '0')}:${m}`;
  return hour < 24 && time !== '00:00' ? time : null;
}

/** The sales a run of days announces, by what is written under each; null when it is not that of the days to come, or
 *  announces none: the site has not filled its calendar yet, or writes it in a way Raynlens does not know. */
export function calendarOf(days: { day: number; lines: string[] }[], now: number): AqCalendar | null {
  const today = dayAt(now);
  const [first, last] = [days[0]?.day ?? 0, days.at(-1)?.day ?? 0];
  if (days.length < FEWEST_DAYS || last < today || first > today + BEGINS_DAYS) return null;
  const from = Math.max(first, today - 1);
  const named = (day: number) => dateOf(day).toISOString().slice(0, 10);
  const sales = days.flatMap(({ day, lines }): AqDay[] => {
    const place = day < from ? null : lines.map(yardIn).find((yard) => yard !== null);
    return place ? [{ day: named(day), place, time: hourIn(lines.join('\n')) }] : [];
  });
  return sales.length ? { from: named(from), to: named(last), sales } : null;
}
