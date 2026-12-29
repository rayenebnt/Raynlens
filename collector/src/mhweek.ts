// The sales Marhaba holds every week. Its calendar (/auctions/calendar) shows one nearly every day, a month ahead. Its data name the next few alone,
// those that have their number already (marhaba.ts readCalendar): the page draws the others by itself, each yard on its days of the week and at its
// hour, until they have theirs. It is sent with the month under way already drawn: that is what is read here, as anyone sees it. The days after
// that month, which it does not show yet, are taken to be as the last ones it drew of the same days of the week.
import { dubaiAt, dubaiDay, inOman, wordsOf } from './marhaba.ts';
import type { MhSaleKept, Store } from './store.ts';
import type { HallSales } from './view.ts';

/** A sale the calendar draws on a day: its hour in Dubai ("17:30"), its yard, and whether it has its number. */
export interface DrawnSale {
  time: string;
  place: string;
  numbered: boolean;
}
export interface DrawnDay {
  /** In Dubai, yyyy-mm-dd. */
  day: string;
  /** Those held in the UAE. */
  sales: DrawnSale[];
}

/** An hour and a yard. */
type Usual = [time: string, place: string];
/** What the days of a week have, Sunday first. */
type Week = Usual[][];
/** The sales to come its calendar shows without a number, by their day; and what each day of the week had when it was last drawn. */
export interface MhPlan {
  days: [day: string, ...Usual][];
  week: Week;
  /** The day (Dubai) the calendar was last read as it draws them. */
  read: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COLUMN = new RegExp(`>\\s*(${WEEKDAYS.join('|')})\\s*<`, 'g');
const MONTH = new RegExp(`>\\s*(${MONTHS.join('|')})\\s+(20\\d\\d)\\s*<`, 'g');
/** The seven names stand close together, over the days. */
const HEAD_LONG = 4_000;
/** A month is drawn by whole weeks: four at least. */
const LEAST_DAYS = 28;

const DAY = 86_400_000;
const noon = (day: string) => Date.parse(`${day}T12:00:00.000Z`);
const dayAfter = (day: string, n: number) => new Date(noon(day) + n * DAY).toISOString().slice(0, 10);
const weekdayOf = (day: string) => new Date(noon(day)).getUTCDay();

/** "5:30 PM" as "17:30". */
function hourIn(words: string): string | null {
  const m = /\b(\d{1,2}):(\d\d)\s*([AP])M\b/i.exec(words);
  if (!m || Number(m[1]) > 12 || Number(m[2]) > 59) return null;
  return `${String((Number(m[1]) % 12) + (/p/i.test(m[3]!) ? 12 : 0)).padStart(2, '0')}:${m[2]}`;
}

/** The sales drawn in a day's box, each a link: to its own page once it has its number. Those of the UAE: one whose yard does not say which
 *  country it is in is left out. */
function salesIn(box: string): DrawnSale[] {
  return [...box.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].flatMap(([, tag = '', inside = '']) => {
    const time = hourIn(wordsOf(inside));
    const title = /\btitle="([^"]+)"/.exec(inside)?.[1];
    const place = title && wordsOf(title).split(/\s+[\u2014\u2013-]\s+/).join(', ').trim().slice(0, 80);
    return time && place && inOman(place) === false ? [{ time, place, numbered: /\bhref="[^"]*\/\d+\/?(?:[?#][^"]*)?"/.test(tag) }] : [];
  });
}

/** The month its calendar draws, day by day, the first and the last weeks whole; null when it is not drawn as we know it. */
export function readMonth(html: string): DrawnDay[] | null {
  const page = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const names = [...page.matchAll(COLUMN)];
  const head = names.findIndex((n, i) => new Set(names.slice(i, i + 7).map((m) => m[1])).size === 7 && names[i + 6]!.index - n.index < HEAD_LONG);
  const month = head < 0 ? undefined : [...page.slice(0, names[head]!.index).matchAll(MONTH)].at(-1);
  if (!month) return null;
  const first = `${month[2]}-${String(MONTHS.indexOf(month[1]!) + 1).padStart(2, '0')}-01`;
  const from = dayAfter(first, -((weekdayOf(first) - WEEKDAYS.indexOf(names[head]![1]!) + 7) % 7));
  const grid = page.slice(names[head + 6]!.index).split(/<\/main>|<footer\b/i)[0]!;
  const boxes = [...grid.matchAll(/<div\b[^>]*>\s*(\d{1,2})\s*<\/div>/g)];
  const days: DrawnDay[] = [];
  for (const [i, box] of boxes.entries()) {
    const day = dayAfter(from, i);
    // Each box bears the day its place says: past the last one, or in a page made otherwise, it does not.
    if (Number(box[1]) !== Number(day.slice(8))) break;
    days.push({ day, sales: salesIn(grid.slice(box.index, boxes[i + 1]?.index)) });
  }
  return days.length >= LEAST_DAYS ? days : null;
}

/** So many days ahead its calendar shows its sales. */
const AHEAD = 30;
/** What a day of the week last had is trusted so many days without a calendar drawn as we know it. */
const TRUSTED = 14;

const MAIN = 'Main Branch, Ind. Area 2, Sharjah';
const SAJAA = 'Al Sajaa, Sharjah';
const HARAJ = 'Souq Al Haraj, Sharjah';
/** Its week as it publishes it, for a day of the week its calendar was not seen to draw yet: in the last days of a month, it draws a few alone. */
const WEEK: Week = [
  [['17:30', MAIN], ['18:45', SAJAA]],
  [['17:00', HARAJ]],
  [['17:30', MAIN], ['19:00', SAJAA]],
  [['17:00', HARAJ]],
  [['17:30', MAIN]],
  [['18:45', SAJAA]],
  [['17:00', HARAJ]],
];

/**
 * The sales to come without a number, a month ahead, by the calendar as it is drawn at `now` (null: not as we know it), given what was known
 * before. A day it draws has what it draws; one after them, what that day of the week last had. Null as long as it was never read.
 */
export function planAfter(before: MhPlan | null, drawn: DrawnDay[] | null, now: number, week: Week = WEEK): MhPlan | null {
  const today = dubaiDay(new Date(now));
  const ahead = (drawn ?? []).filter((d) => d.day >= today);
  // It draws no sale past thirty days, by its own clock, a day late at times: after the last one it draws, its days say nothing.
  const said = ahead.slice(0, ahead.findLastIndex((d) => d.sales.length > 0) + 1);
  // With days to come and not one sale in them, it is not drawn: those are not days without a sale.
  const known = drawn !== null && (said.length > 0 || !ahead.some((d) => d.day > today));
  if (!known && (!before || noon(today) - noon(before.read) > TRUSTED * DAY)) return before;
  const usual = [...(before?.week ?? week)];
  const none = new Set<number>();
  const seen = new Map<string, Usual[]>();
  for (const { day, sales } of said) {
    const its = sales.flatMap((s): Usual[] => (s.numbered ? [] : [[s.time, s.place]]));
    seen.set(day, its);
    // A day one of whose sales has its number is no longer as usual; one without any may be a holiday: two in a row are not.
    const w = weekdayOf(day);
    if (day <= today || its.length < sales.length) continue;
    if (its.length || none.has(w)) usual[w] = its;
    if (its.length) none.delete(w);
    else none.add(w);
  }
  const days = Array.from({ length: AHEAD + 1 }, (_, i) => dayAfter(today, i));
  return {
    days: days.flatMap((day) => (seen.get(day) ?? (day > today ? usual[weekdayOf(day)]! : [])).map((s): MhPlan['days'][number] => [day, ...s])),
    week: usual,
    read: known ? today : before!.read,
  };
}

/** Where the store keeps it (store.ts meta). */
export const MH_PLAN = 'mh-plan';
export function planIn(store: Pick<Store, 'meta'>): MhPlan | null {
  const kept = store.meta(MH_PLAN);
  return kept ? (JSON.parse(kept) as MhPlan) : null;
}

const YARDS: [RegExp, string][] = [
  [/saj+a/i, 'sajaa'],
  [/haraj/i, 'haraj'],
  [/main branch|\bind(?:ustrial)?\b\.?(?:\s*area)?[\s-]*2\b/i, 'main'],
];
/** A yard, however it is written: the calendar gives its name, a sale's page its address. */
const yardOf = (place: string) => YARDS.find(([is]) => is.test(place))?.[1] ?? place.toLowerCase();
/** A sale whose place is not known is the one planned that day at about its hour. */
const ABOUT = 3_600_000;

/** The sales planned that are still to begin at `now`, but for those that have taken their number since (`sales`: those known by it). */
export function plannedOf(plan: MhPlan | null, sales: Pick<MhSaleKept, 'startsAt' | 'branch' | 'abroad' | 'off'>[], now: number): HallSales['sales'] {
  const held = sales.filter((s) => s.startsAt && !s.abroad && !s.off);
  return (plan?.days ?? []).flatMap(([day, time, place], i, all) => {
    const at = dubaiAt(day, time);
    if (!at || Date.parse(at) <= now) return [];
    const taken = held.some((s) => dubaiDay(new Date(s.startsAt!)) === day && (s.branch ? yardOf(s.branch) === yardOf(place) : Math.abs(Date.parse(s.startsAt!) - Date.parse(at)) <= ABOUT));
    // A number of its own, that no sale of Marhaba's can have: its day, then its place among that day's.
    const id = Number(`${day.replaceAll('-', '')}${i - all.findIndex((d) => d[0] === day)}`);
    return taken ? [] : [{ id, at, endsAt: null, branch: place, cars: null, shown: 0, planned: true as const }];
  });
}
