// The pages of Al Qaryah's cars, one after the other. Its lists do not say what is wrong with a car: only the car's own page does. What the
// extension does about it, without the browser (the worker opens the pages: carpager.ts). The cars of the Raynlens site tell which pages are
// still to be read, those of the cars that come up first at the head (unread.ts). They come in one tab, aside, slowly, and are read there as
// those the reader opens (content.ts); the tab is closed once none is left. The address of a page that the site does not know is on the card
// of its car, in the list of the cars (aq-read.ts): when nothing else is left, that list is opened too, a few times a day at most, unless it
// is open for a sale already (opener.ts). The site has none of the cars of a list whose sale it cannot date: the page of one of them, which
// says it for them all, is opened before any other.
//
// For the team alone (dev.ts), once it asked in the panel for Al Qaryah's pages to open by themselves (opening.ts Auto). Nothing is clicked
// on the pages. When the house turns one down, no other is opened for half a day; when the reader stops it, or closes its tab, it waits too.

import { AQ_CARS, aqPageOf, isAqList } from './aq.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Between two pages, at least. */
export const PACE_MS = 10_000;
/** Once a page is read: what it loads last may still change what it says. A list may show the cars of an old sale first (aq-days.ts
 *  saleOfCards), and sends its photos last: what it says is settled, and it is left, once it has said nothing else for this long. */
const READ_MS = 2_000;
const LIST_READ_MS = 10_000;
/** A page that says nothing for this long is given up; when the Raynlens server is the one that does not answer, it is waited for longer. */
export const LATE_MS = 45_000;
export const DOWN_MS = 4 * MIN;
/** Given up so many times in a row, it is not opened again for this long. */
const LATE_AGAIN_MS = [HOUR, 4 * HOUR, DAY] as const;
/** So many pages in a row that say nothing: none is opened for an hour. */
const LATE_MOST = 5;
/** A page read is not opened again for this long, should it still be among those to read: it has no photo yet, or says nothing of the car's state. */
const AGAIN_MS = DAY;
/** And the list, for the addresses still missing. */
const LIST_AGAIN_MS = 6 * HOUR;
/** Of the cars of a list whose sale is not known, the pages kept: the first one may not say it. */
const UNDATED_MOST = 3;
/** The site's cars are asked for again this often while pages open, and while none is left. */
const ASK_MS = 150_000;
const IDLE_MS = 10 * MIN;
/** None is opened for this long once the house turned one down, once the reader stopped it, once they closed its tab, and once pages no longer
 *  come: twice as long each time in a row, for a house may turn them down without a word. */
export const REST_MS = { refused: 12 * HOUR, stopped: 12 * HOUR, closed: HOUR, late: HOUR } as const;
const REST_MOST_MS = 12 * HOUR;
export type Why = keyof typeof REST_MS;

/** What is still to be read, by the cars of the site (unread.ts). */
export interface Unread {
  /** The addresses of the pages, the first to open first. */
  pages: string[];
  /** How many more cars have a page whose address is not known. */
  lost: number;
  /** When the site said so. */
  at: number;
}

/** What is in the tab. */
export interface Page {
  /** A car's page by its id; '' for the list of the cars. */
  id: string;
  /** When it was asked for, and when it was read. */
  at: number;
  read: number | null;
  /** Until then: it showed its car, but not what is wrong with it; or the Raynlens server does not answer for it. */
  said: 'bare' | 'down' | null;
}

/** Where it stands, kept in the browser's session. */
export interface Reading {
  unread: Unread | null;
  /** The pages of some cars of the last list read that the site does not have, for it does not know when their sale is; and since when the
   *  list says these. */
  undated: string[];
  undatedAt: number;
  /** The browser's number of its tab; null while it has none. */
  tab: number | null;
  page: Page | null;
  /** The reader had that tab before their eyes: where it goes then is for them to say. */
  seen: boolean;
  /** Pages read since it opened, and how many in a row said nothing. */
  read: number;
  late: number;
}
export const NOT_READING: Reading = { unread: null, undated: [], undatedAt: 0, tab: null, page: null, seen: false, read: 0, late: 0 };

/** What is taken from a page, counted by the versions of this extension that take more: the pages an earlier one read may open again. */
const READS = 2;
/** What the browser keeps of it from one day to the next. */
export interface Kept {
  reads: number;
  /** Until when a page is not opened again, by its id; and how many times in a row it said nothing. */
  shut: Record<string, { until: number; late: number }>;
  /** None is opened until then, and why; and how many times in a row it was because pages no longer came. */
  rest: { until: number; why: Why } | null;
  stalls: number;
  /** When the list was last opened. */
  listAt: number;
  /** The address in its tab: a browser that opens its tabs again as it starts opens that one too. */
  open: string | null;
}

/** As the browser's storage gives it: what no longer serves left out. Its clock may have been put back since. */
export function keptOf(v: unknown, now: number): Kept {
  const { reads, shut, rest, stalls, listAt, open } = (v && typeof v === 'object' ? v : {}) as Partial<Kept>;
  const pages = Object.entries(shut && typeof shut === 'object' ? shut : {}).filter(
    ([, s]) => typeof s?.until === 'number' && s.until - now <= DAY && now - s.until < DAY && (reads === READS || s.late > 0),
  );
  return {
    reads: READS,
    shut: Object.fromEntries(pages.map(([id, { until, late }]) => [id, { until, late: late || 0 }])),
    rest: rest && rest.why in REST_MS && rest.until > now && rest.until - now <= REST_MOST_MS ? rest : null,
    stalls: stalls || 0,
    listAt: typeof listAt === 'number' && listAt <= now ? listAt : 0,
    open: typeof open === 'string' && aqPageOf(open) ? open : null,
  };
}

const isShut = (k: Kept, id: string, now: number): boolean => (k.shut[id]?.until ?? 0) > now;
/** Those of the pages listed that are still to be opened. */
const toOpen = ({ unread, undated, page }: Reading, k: Kept, now: number): string[] =>
  [...new Set([...undated, ...(unread?.pages ?? [])])].filter((url) => {
    const { id } = aqPageOf(url)!;
    return !isShut(k, id, now) && id !== page?.id;
  });

/** How many pages were read, and how many are left: for the page being read, and the panel. */
export function countOf(r: Reading, k: Kept, now: number): { read: number; left: number } {
  const under = r.page?.id && r.page.read === null ? 1 : 0;
  return { read: r.read, left: toOpen(r, k, now).length + under };
}

/**
 * What to do now. What is in the tab is waited for, until then; or it said nothing for too long (`late`). Then the server is to be asked what
 * is left (`ask`), for no page opens while it does not answer: nobody would keep what it says. Then the next page opens, by its address, and
 * its id ('' for the list). Or nothing is left, until the server is to be asked again. `listed`: until when the list, opened for a sale
 * (opening.ts listUntil), may still give the addresses that are missing.
 */
export type Step = { wait: number } | 'late' | 'ask' | { open: string; id: string } | { over: number };
export function stepOf(r: Reading, k: Kept, now: number, listed = 0): Step {
  const { page, unread } = r;
  if (page) {
    const until =
      page.read === null ? page.at + (page.said === 'down' ? DOWN_MS : LATE_MS)
      : page.id ? Math.max(page.at + PACE_MS, page.read + READ_MS)
      : Math.min(page.read, page.at + LATE_MS) + LIST_READ_MS;
    if (now < until) return { wait: until };
    if (page.read === null) return 'late';
  }
  const again = (unread?.at ?? 0) + (r.tab === null && !toOpen(r, k, now).length ? IDLE_MS : ASK_MS);
  if (!unread || now >= again || unread.at > now) return 'ask';
  const [next] = toOpen(r, k, now);
  const settled = r.undatedAt + LIST_READ_MS;
  if (next && r.undated.includes(next) && r.undatedAt <= now && now < settled) return { wait: settled };
  if (next) return { open: next, id: aqPageOf(next)!.id };
  if (!unread.lost || now - k.listAt < LIST_AGAIN_MS) return { over: unread.at + IDLE_MS };
  return now < listed ? { wait: listed } : { open: AQ_CARS, id: '' };
}

/** That page is now in the tab. */
export const openedIn = (r: Reading, tab: number, id: string, now: number): Reading => ({ ...r, tab, page: { id, at: now, read: null, said: null }, ...(tab === r.tab ? {} : { seen: false, read: 0 }) });
export const keptOpen = (k: Kept, url: string, id: string, now: number): Kept => (id ? { ...k, open: url } : { ...k, open: null, listAt: now });

const shutFor = (k: Kept, id: string, ms: number, late: number, now: number): Kept => ({ ...k, shut: { ...k.shut, [id]: { until: now + ms, late } } });

/** What a page says of its cars (aq-read.ts): only a car's own page knows what is wrong with it. */
export interface Said {
  /** The browser's number of its tab, and its address. */
  tab: number;
  url: string | undefined;
  /** `undated`: nothing says when the sale of that car is, and the site does not have it. */
  cars: readonly { url: string | null; damage: readonly string[] | null; undated?: boolean }[];
  /** The Raynlens server did not take it: it does not answer. */
  out: boolean;
}

/** The server is to be asked again what is left, before another page opens. */
const askAgain = ({ unread }: Reading): Pick<Reading, 'unread'> => ({ unread: unread && { ...unread, at: 0 } });

/** A page said what its cars are. The one in its tab says it again when something changes there, and what the page before said may still come.
 *  A list in any tab says which cars the site has no sale for: its last word is the right one. And it gives the addresses that were missing. */
export function heardIn(r: Reading, k: Kept, { tab, url, cars, out }: Said, now: number): { r: Reading; k: Kept } {
  const { page } = r;
  const isList = isAqList(url) && !out;
  const undated = isList ? cars.flatMap((c) => (c.undated && aqPageOf(c.url) ? [c.url!] : [])).slice(0, UNDATED_MOST) : r.undated;
  if (undated.join() !== r.undated.join()) r = { ...r, undated, undatedAt: now };
  if (!page || tab !== r.tab || (page.id ? aqPageOf(url)?.id !== page.id : !isAqList(url))) return { r: isList && r.unread?.lost ? { ...r, ...askAgain(r) } : r, k };
  const says = (over: Partial<Page>, more: Partial<Reading> = {}) => ({ ...r, ...more, page: { ...page, ...over } });
  if (out) return { r: page.read === null && !page.said ? says({ said: 'down' }) : r, k };
  // The addresses it gave are known to the server now.
  if (!page.id) return { r: says({ read: now }, { late: 0, ...askAgain(r) }), k: { ...k, stalls: 0 } };
  if (page.read !== null) return { r, k };
  if (!cars.some((c) => c.damage)) return { r: cars.some((c) => aqPageOf(c.url)?.id === page.id) ? says({ said: 'bare' }) : r, k };
  // It may have said the sale of all those around it: the site has them now.
  const dates = r.undated.some((its) => aqPageOf(its)?.id === page.id);
  return { r: says({ read: now }, { read: r.read + 1, late: 0, ...(dates ? askAgain(r) : {}) }), k: { ...shutFor(k, page.id, AGAIN_MS, 0, now), stalls: 0 } };
}

/** None is opened for a while. */
export function restFor(k: Kept, why: Why, now: number): Kept {
  const ms = why === 'late' ? Math.min(REST_MS.late * 2 ** k.stalls, REST_MOST_MS) : REST_MS[why];
  return { ...k, rest: { until: now + ms, why }, stalls: k.stalls + (why === 'late' ? 1 : 0) };
}

/**
 * The page in the tab is given up. One that showed its car has nothing more to say. Nothing is held against one the Raynlens server did not
 * answer for. Any other is left for a while, longer each time; and all of them, after a few in a row.
 */
export function lateIn(r: Reading, k: Kept, now: number): { r: Reading; k: Kept } {
  const { page } = r;
  if (!page) return { r, k };
  const gone = { ...r, page: null };
  if (page.said === 'down') return { r: gone, k };
  if (page.said === 'bare') return { r: { ...gone, read: r.read + 1, late: 0 }, k: shutFor(k, page.id, AGAIN_MS, 0, now) };
  const times = (k.shut[page.id]?.late ?? 0) + 1;
  const left = page.id ? shutFor(k, page.id, LATE_AGAIN_MS[Math.min(times, LATE_AGAIN_MS.length) - 1]!, times, now) : k;
  const late = r.late + 1;
  return late < LATE_MOST ? { r: { ...gone, late }, k: left } : { r: { ...gone, late: 0 }, k: restFor(left, 'late', now) };
}

/** Until when none is opened, and why; null when they may. The house may have turned down another page that opened by itself: `refused`, when. */
export function restOf(k: Kept, refused: number | undefined, now: number): Kept['rest'] {
  const until = (refused ?? -Infinity) + REST_MS.refused;
  const house = until > now && until - now <= REST_MS.refused ? { until, why: 'refused' as const } : null;
  return house && (k.rest?.why !== 'refused' || k.rest.until < until) ? house : k.rest;
}

/** The reader asks for it again: what they stopped goes on, and so does what no longer came; the list may open again at once. A house that
 *  turned a page down is left alone. */
export const resumed = (k: Kept): Kept => (k.rest?.why === 'refused' ? k : { ...k, rest: null, listAt: 0 });
