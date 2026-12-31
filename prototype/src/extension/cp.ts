// Copart in the Emirates as the extension sees it: its addresses, and the few words its pages write in a way of their own. The
// Raynlens server does not read this site: as at Al Qaryah (aq.ts), the extension reads the facts of the cars on the page its
// visitor has open (cp-read.ts), and sends them to the server, which says what they are worth; and it follows the live sales on
// theirs (cp-room.ts). The same site sells in Oman and Bahrain: those cars are left alone.

export const CP_ORIGIN = 'https://www.copartmea.com';
const ORIGINS = [CP_ORIGIN, 'https://copartmea.com'];
/** The pages the extension works on (manifest.json says the same). */
export const CP_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its sales, each leading to the list of its cars. */
export const CP_CARS = `${CP_ORIGIN}/salesListResult`;
/** What its own « Join Auction » opens: the sales under way, for its members. */
export const CP_JOIN = `${CP_ORIGIN}/auctionDashboard`;
/** Its calendar of the sales to come, which it shows to everyone (cp-days.ts). */
export const CP_CALENDAR = `${CP_ORIGIN}/auctionCalendar`;
/** The page that shows those sales, in a frame of that one: the same address whatever the lanes in it (cp-room.ts). */
const LIVE = 'https://g2auction.copartmea.com';
export const isCpLive = (url: string | null | undefined): boolean => !!url && (url === LIVE || url.startsWith(`${LIVE}/`));
export const CP_LIVE_PAGES = `${LIVE}/*`;
/** That frame, in the page around it. */
export const CP_FRAME = `iframe[src^="${LIVE}/"]`;
/** Whether a yard is in the Emirates, by the number its live sales bear: Dubai's and Abu Dhabi's are (470 to 472), Oman's and Bahrain's not
 *  (475, 480). Null for another one. */
export const isUaeYard = (yard: string): boolean | null => (/^47[0-2]$/.test(yard) ? true : /^4(?:75|80)$/.test(yard) ? false : null);
/** The cities of the Emirates, in the names of its yards. */
export const IN_UAE = /dubai|sharjah|sajaa|abu\s*dhabi|kizad|al\s+ain|ajman|umm\s+al|ras\s+al|fujairah/i;

/** The address of a photo at its own photo server, whatever its shape: the extension takes no photo of its pages from anywhere else. */
export const isCpPhoto = (url: unknown): url is string =>
  typeof url === 'string' && url.length <= 500 && url.startsWith('https://cs.copart.com/') && !/\s|\.(?:svg|gif)(?:[?#]|$)/i.test(url);

export const isCpUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

/** What comes after the site's name, in any language of its own: /lot/12345678/2020-toyota-corolla-dubai. */
const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname;
  } catch {
    return '';
  }
};

/** The same, on one lane of a sale: by the number of its yard, and the letter of the lane, its first one when none is named. */
export const cpRoom = (yard: string, lane: string | null): string => `${CP_JOIN}?auctionDetails=${yard}-${(lane ?? 'a').toUpperCase()}`;

/** It is the page of the sales under way, whichever is picked there. */
export const isCpJoin = (url: string | null | undefined): boolean => isCpUrl(url) && /^\/(?:[a-z]{2}\/)?auctionDashboard\/?$/i.test(pathOf(url));

/** It is the calendar, in English or Arabic. */
export const isCpCalendar = (url: string | null | undefined): boolean => isCpUrl(url) && /^\/(?:[a-z]{2}\/)?auctionCalendar\/?$/i.test(pathOf(url));

/** The list of a sale's lots an address opens, by the day of the sale and its yard: 2027-01-18/470 for /saleListResult/470/2027-01-18; null
 *  for any other page. */
export function cpListOf(url: string | null | undefined): string | null {
  const [, yard, day] = (isCpUrl(url) && /^\/(?:[a-z]{2}\/)?saleListResult\/(\d+)\/(20\d\d-\d\d-\d\d)(?:\/|$)/i.exec(pathOf(url))) || [];
  return yard && day ? `${day}/${yard}` : null;
}

/** The number of the car whose page an address opens, or null. */
export function cpLotOf(url: string | null | undefined): number | null {
  const lot = isCpUrl(url) ? /^\/(?:[a-z]{2}\/)?lot\/(\d{4,9})(?:\/|$)/i.exec(pathOf(url))?.[1] : null;
  return lot ? Number(lot) : null;
}

/** The address asks for the site in Arabic. */
export const isCpArabic = (url: string | null | undefined): boolean => isCpUrl(url) && /^\/ar(?:\/|$)/i.test(pathOf(url));

/** The key of a car of Copart: cp-<its lot number>. */
export const cpKey = (lot: number): string => `cp-${lot}`;
export const isCpKey = (id: string): boolean => /^cp-\d+$/.test(id);
/** The most cars of a page sent: a sale's whole list, should the reader have it on one page. The server is asked of them a group at a time
 *  (estimates.ts). */
export const CP_MOST = 900;

// ---------------------------------------------------------------- how much of a sale's list was read

/** The lots of the pages of each list opened with the team's code (cpListOf), what is no car among them. */
export type CpLists = Record<string, number[]>;
/** As many lists are kept, those of the latest days. */
const LISTS = 6;

/** The same, as the storage gives them. */
export const cpListsOf = (v: unknown): CpLists =>
  Object.fromEntries(
    Object.entries(v && typeof v === 'object' ? v : {}).flatMap(([list, lots]) =>
      /^20\d\d-\d\d-\d\d\/\d+$/.test(list) && Array.isArray(lots) ? [[list, lots.filter((n): n is number => Number.isSafeInteger(n))]] : [],
    ),
  );

/** With those of one more page; the very same object when it shows no other. */
export function withCpList(lists: CpLists, list: string, lots: number[]): CpLists {
  const had = new Set(lists[list]);
  const all = new Set([...had, ...lots]);
  if (all.size === had.size) return lists;
  const kept: CpLists = { ...lists, [list]: [...all] };
  const last = Object.keys(kept).sort().slice(-LISTS);
  return Object.fromEntries(last.map((name) => [name, kept[name] ?? []]));
}

/** The yard whose cars a sale sells, by the day in its key ("cp-202701180", collector/src/copart.ts cpSaleId): that of the list of that day
 *  opened in this browser, the longest one; without any, Dubai's (470), or on a Tuesday the one that sells for the courts and the banks (472). */
export function cpYardOf(sale: string, lists: CpLists): string {
  const [, y, m, d] = /^cp-(\d{4})(\d\d)(\d\d)\d$/.exec(sale) ?? [];
  const day = `${y}-${m}-${d}`;
  const read = Object.entries(lists).flatMap(([list, lots]) => {
    const [on, yard = ''] = list.split('/');
    return on === day && isUaeYard(yard) ? [{ yard, lots: lots.length }] : [];
  });
  const [most] = read.sort((a, b) => b.lots - a.lots);
  return most?.yard ?? (new Date(`${day}T00:00:00Z`).getUTCDay() === 2 ? '472' : '470');
}

// ---------------------------------------------------------------- the words of its pages

/** What it sells in the Emirates: M, salvage vehicles; Q, used vehicles. */
export type CpCategory = 'M' | 'Q';
/** A category by its letter. 'other': one of Oman or Bahrain; null: no category. */
const lettered = (letter: string | undefined): CpCategory | 'other' | null =>
  !letter ? null : /^m$/i.test(letter) ? 'M' : /^q$/i.test(letter) ? 'Q' : 'other';
/** « Category M » in its lists, « SALVAGE VEHICLE » on a car's page. */
export const categoryOf = (text: string): CpCategory | 'other' | null =>
  lettered(/^category\s*:?\s+([a-z])$/i.exec(text)?.[1]) ?? (/^salvage\s+vehicles?$/i.test(text) ? 'M' : /^used\s+vehicles?$/i.test(text) ? 'Q' : null);
/** « M-SALVAGE VEHICLE », in its live sales. */
export const liveCategoryOf = (text: string): CpCategory | 'other' | null => lettered(/^([a-z])\s*-\s*(?:\S.*\s)?vehicles?$/i.exec(text)?.[1]);

/** « 12,000 », « 9,000.00 » after the sign of its currency: a whole number; null for anything else. */
export function wholeIn(text: string): number | null {
  const n = /(?:^|[^\d.,])(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.exec(text.trim())?.[1];
  return n ? Number(n.replaceAll(',', '')) : null;
}

/** « Yes », « Keys available », « There are keys available for this lot. »: whether it comes with its key. */
export const keysOf = (text: string): boolean | null =>
  /^(?:yes|(?:there\s+are\s+)?keys?\s+(?:are\s+)?available\b.*)$/i.test(text)
    ? true
    : /^(?:no|(?:there\s+are\s+)?no\s+keys?\b.*|keys?\s+(?:are\s+)?(?:not\s+available|missing|unavailable)\b.*)$/i.test(text)
      ? false
      : null;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** « Mon. Jan 18, 2027 05:00 PM GMT+4 », in the time of its visitor's own computer: UTC. Null without its offset. */
export function whenOf(text: string): string | null {
  const m = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d\d),?\s+(\d{1,2}):(\d\d)\s*([ap])\.?m\.?\s+(?:GMT|UTC)(?:\s*([+-])(\d{1,2})(?::?(\d\d))?)?/i.exec(text);
  const month = MONTHS.indexOf(m?.[1]?.toLowerCase() ?? '');
  if (!m || month < 0) return null;
  const hour = (Number(m[4]) % 12) + (/p/i.test(m[6] ?? '') ? 12 : 0);
  const ahead = (Number(m[8] ?? 0) * 60 + Number(m[9] ?? 0)) * (m[7] === '-' ? -1 : 1);
  return new Date(Date.UTC(Number(m[3]), month, Number(m[2]), hour, Number(m[5]) - ahead)).toISOString();
}

const MIN = 60_000;
/** Its sales start on the hour, or half past. */
const MARK = 30 * MIN;
/** How far from one a countdown may lead: it gives whole minutes, and is read a moment after it was drawn. */
const NEAR = 2 * MIN;
/**
 * « 1D 3H 20min », as it showed at `at` (ms): UTC, when the sale starts. Null when that is no hour a sale starts at: the page
 * had stopped counting.
 */
export function countedOf(text: string, at: number): string | null {
  const m = /(\d{1,3})\s*D\s+(\d{1,2})\s*H\s+(\d{1,2})\s*min/i.exec(text);
  if (!m) return null;
  const start = at + ((Number(m[1]) * 24 + Number(m[2])) * 60 + Number(m[3])) * MIN;
  const mark = Math.round(start / MARK) * MARK;
  return Math.abs(start - mark) <= NEAR ? new Date(mark).toISOString() : null;
}
