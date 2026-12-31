// Copart's auction calendar, without the browser: what the texts of its page mean. The page is a table of weeks. Each opens with a row of its
// seven days, with their dates; under it, a row for every hour at which something starts, and there, under each day, the yards that sell then,
// each a link to the list of its cars. It shows the sales to come alone, those of Oman and Bahrain among them, which are left out.
//
// Its hours are those of its visitor's own clock, whose short name heads their column: « Auction time (CET) ». A sale is only as sure as they
// are, and a sale missing here leaves the Raynlens site, for everyone: so nothing is said of a page whose days are not those of whole weeks, one
// after the other, but the sales it names with their start; and what it names that cannot be placed is told as such (`unsure`). Only the team's
// browsers tell of it (dev.ts). The page itself is read in cp-calendar.ts, and the server checks the whole again
// (collector/src/copart.ts cpCalendarOf).

import { IN_UAE, isUaeYard } from './cp.ts';

/** A sale the calendar announces: when it starts (UTC), its yard as the site names it, and its number, when the page gives it. */
export interface CpDay {
  at: string;
  place: string;
  yard: number | null;
}

/** What the calendar announces. From its first day to the end of its last one (UTC), a sale that is not listed is not held; both are left out
 *  when the page does not show its days, or a sale whose hour could not be told: others may be missing. */
export interface CpCalendar {
  house: 'cp';
  from?: string;
  to?: string;
  sales: CpDay[];
  /** When those it names in a way Raynlens does not know start: nothing is known of the sales of these days. */
  unsure: string[];
}

/** The same, as it is sent, with the clock of the browser: now, and when its page showed it first. */
export type CpCalendarSent = CpCalendar & { now: number; read: number };

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;
/** The Emirates' clock, all year. */
const DUBAI_MS = 4 * 60 * MIN_MS;

// ---------------------------------------------------------------- its days

/** A day by its figures, counted from the first of January 1970; null when there is none. */
function dayOf(y: number, m: number, d: number): number | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.getTime() / DAY_MS : null;
}

/** The day a text gives, « Monday 18/01/2027 », read both ways its figures can be: the day first, then the month first. Null without a date. */
export function datesIn(text: string): [number | null, number | null] | null {
  const iso = /(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(text);
  if (iso) {
    const day = dayOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return [day, day];
  }
  const [, a, b, y] = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)(?!\d)/.exec(text) ?? [];
  return y ? [dayOf(Number(y), Number(b), Number(a)), dayOf(Number(y), Number(a), Number(b))] : null;
}

/** The first of the seven days a row of texts gives, when they follow each other, read one way or the other; null otherwise. */
export function weekOf(row: string[]): number | null {
  const read = row.map(datesIn);
  for (const way of [0, 1] as const) {
    const first = read[0]?.[way] ?? null;
    if (row.length === 7 && first !== null && read.every((dates, i) => dates?.[way] === first + i)) return first;
  }
  return null;
}

// ---------------------------------------------------------------- its hours

/** The hour a text is, and nothing else: « 02:00 PM », in minutes since midnight. */
export function hourOf(text: string): number | null {
  const [, h, m, half] = /^(\d{1,2}):([0-5]\d)(?::00)?\s*([ap])?\.?(?:m\.?)?$/i.exec(text) ?? [];
  if (!h || Number(h) > (half ? 12 : 23)) return null;
  return (half ? (Number(h) % 12) + (/p/i.test(half) ? 12 : 0) : Number(h)) * 60 + Number(m);
}

/** The clocks of its visitors, by the short names browsers give them: minutes ahead of UTC. */
const CLOCKS: Record<string, number> = {
  GMT: 0, UTC: 0, WET: 0, WEST: 60, BST: 60, CET: 60, CEST: 120, EET: 120, EEST: 180, MSK: 180, AST: 180, GST: 240, PKT: 300, IST: 330,
};
/** The clock the head of the hours names between brackets, in minutes ahead of UTC; null for one that is not known. */
export function clockOf(name: string): number | null {
  const text = name.trim().toUpperCase();
  const [, sign, h, m = '0'] = /^(?:GMT|UTC)?\s*([+\u2212-])\s*(\d{1,2})(?::?(\d\d))?$/.exec(text) ?? [];
  return h ? (sign === '+' ? 1 : -1) * (Number(h) * 60 + Number(m)) : (CLOCKS[text] ?? null);
}

/** An hour of a day by the clock the page names, ms: this browser's own when it is the same, or one that is not known, and it then follows its
 *  summer time; else so far ahead of UTC all along. */
export function instantOf(day: number, minutes: number, clock: number | null, now: number): number {
  if (clock !== null && clock !== -new Date(now).getTimezoneOffset()) return day * DAY_MS + (minutes - clock) * MIN_MS;
  const date = new Date(day * DAY_MS);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, minutes).getTime();
}

/** Its sales start on a quarter of an hour, between seven in the morning and ten at night in the Emirates: any other hour was misread. */
export function isItsHour(at: number): boolean {
  const minutes = ((at + DUBAI_MS) % DAY_MS) / MIN_MS;
  return minutes % 15 === 0 && minutes >= 7 * 60 && minutes <= 22 * 60;
}

// ---------------------------------------------------------------- its sales

/** What the address of a sale's list says of it: its yard, and when it starts. « /saleListResult/470/2027-01-18?…&saleDate=1800277200000 » */
export function linkOf(url: string): { yard: string; at: number | null } | null {
  const yard = /(?:^|\/)saleListResult\/(\d{3})(?:\/|$)/i.exec(url)?.[1];
  const at = Number(/[?&]saleDate=(\d{12,13})(?!\d)/i.exec(url)?.[1] ?? NaN);
  return yard ? { yard, at: isItsHour(at) ? at : null } : null;
}

/** Its yards in the Emirates that have a name of their own there. */
const YARDS = [
  { yard: '470', name: 'DUBAI INDUSTRIAL CITY - Dubai', is: /\bdubai\s+industrial\s+city\b/i },
  { yard: '471', name: 'KIZAD - Abu Dhabi', is: /\bkizad\b/i },
  { yard: '472', name: 'Bank Repo Court Vehicles', is: /\b(?:bank|court)\b.*\bvehicles?\b/i },
];
const ABROAD = /\b(?:oman|bahrain|halban|muscat|saar|manama)\b/i;

/** Where a sale takes place, by the name the page gives its yard and by its number, if any: 'abroad', out of the Emirates; null when neither
 *  tells. A name in another language, as a browser that translates the page leaves it, is not kept. */
export function yardOf(name: string, number: string | null): Pick<CpDay, 'place' | 'yard'> | 'abroad' | null {
  const here = number === null ? null : isUaeYard(number);
  if (here === false || (here === null && ABROAD.test(name))) return 'abroad';
  const known = YARDS.find((y) => (number === null ? y.is.test(name) : y.yard === number));
  const own = known ? known.is.test(name) : IN_UAE.test(name);
  const place = own ? name.slice(0, 60) : known?.name;
  return place ? { place, yard: number !== null ? Number(number) : known ? Number(known.yard) : null } : null;
}

/** A sale as the page names it: its yard, by its name and its number, and when it starts (ms), null when nothing tells. */
export interface Named {
  name: string;
  yard: string | null;
  at: number | null;
}

/** The sales of a page; `span`: the days it shows, all of them (ms). Null when it announces none in the Emirates whose start is known: it is
 *  not drawn yet, or written in a way Raynlens does not know. */
export function calendarOf(named: Named[], span: { from: number; to: number } | null): CpCalendar | null {
  const iso = (ms: number) => new Date(ms).toISOString();
  const sales = new Map<string, CpDay>();
  const unsure = new Set<string>();
  let whole = true;
  for (const { name, yard, at } of named) {
    const where = yardOf(name, yard);
    if (where === 'abroad') continue;
    if (at === null || !isItsHour(at)) whole = false;
    else if (!where) unsure.add(iso(at));
    else sales.set(`${at} ${where.place}`, { at: iso(at), ...where });
  }
  if (!sales.size) return null;
  const all = [...sales.values()].sort((a, b) => a.at.localeCompare(b.at));
  return { house: 'cp', ...(span && whole && { from: iso(span.from), to: iso(span.to) }), sales: all, unsure: [...unsure].sort() };
}
