// The days of Al Qaryah's auction calendar, and the yard whose sale each announces. Its page writes the number of each day
// from today on, in columns headed with the days of the week, and under it the yard that sells; neither the month nor, on its
// face, the hour. The days are known only where their numbers run as the real calendar's do, each on its day of the week.
// Otherwise nothing is said of the page: a wrong day would show on the Raynlens site for everyone. Only the team's browsers tell of it
// (dev.ts).
//
// Here, without the browser: which days the numbers are, and what the cells mean. The page itself is read in aq-calendar.ts,
// and the Raynlens server checks the whole again (collector/src/alqaryah.ts aqCalendarOf). Here too, what the lists of its cars name in
// the data they come with: the live room of the sale of a day (roomsIn), and the sale the listed cars go to (saleListed).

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

/** The part of the data a list of cars carries for its own script that names the sales, never the cars after it, with their chassis
 *  numbers; '' when they are written another way. */
function salesPart(data: string): string {
  const from = data.indexOf('"auctionsList"');
  const to = data.indexOf('"inventoryList"', from);
  return from < 0 || to < 0 ? '' : data.slice(from, to);
}

/** Where the list that opens a text ends in it: 0 when it does not. */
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

/** The sale the cars a page lists as it comes in go to, by those data: when it starts (UTC), and its yard. Null when they are written
 *  another way, or do not give its hour yet. */
export function saleListed(data: string): { at: string; place: string | null } | null {
  const { sales, listed } = salesIn(data);
  const sale = listed && sales.find((s) => s._id === listed);
  if (!sale) return null;
  const [date, time, yard] = [sale.auctionDate, sale.auctionTime, sale.branchName].map((v) => (typeof v === 'string' ? v : '')) as [string, string, string];
  const day = /^\d{4}-\d\d-\d\dT/.exec(date)?.[0];
  const hour = hourIn(time) ?? hourIn(date);
  const at = day && hour ? Date.parse(`${day}${hour}:00Z`) : NaN;
  return Number.isNaN(at) ? null : { at: new Date(at - DUBAI_MS).toISOString(), place: yardIn(yard) };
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
const todayOf = (now: number) => Math.floor((now + DUBAI_MS) / DAY_MS);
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
  const today = todayOf(now);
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
  const today = todayOf(now);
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
