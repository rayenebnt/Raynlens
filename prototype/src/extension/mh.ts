// Marhaba Auctions as the extension sees it: its address, and how a car's page is named. The extension reads there the
// address of the page and the starting price it shows, nothing else; it never shows Marhaba's lot number.

export const MH_ORIGIN = 'https://marhabaauctions.com';
const ORIGINS = [MH_ORIGIN, 'https://www.marhabaauctions.com'];
/** The pages the extension works on (manifest.json says the same). */
export const MH_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars on offer. */
export const MH_CARS = `${MH_ORIGIN}/vehicles`;
/** Its sales to come, a month ahead. */
export const MH_CALENDAR = `${MH_ORIGIN}/auctions/calendar`;
/** The live room of its sale under way; with several at the same time, the page to pick one. */
export const MH_ROOM = `${MH_ORIGIN}/auctions/live/join`;

/** The links to its cars' pages. */
export const MH_LINK = 'a[href*="/vehicles/"]';

/** What the Raynlens site has of what a page of Marhaba shows, which it reads by itself: as its server says it (server/src/web.ts, marhabaShown). */
export interface MhSite {
  /** The cars the page shows, how many of them the site has, and how many are new to it. */
  all: number;
  on: number;
  fresh: number;
  /** The sales the page leads to that the site has, to come or under way: when each starts (ms), how many of its cars the site has, and how many
   *  the house announces; and how many sales are new to it. */
  sales: { at: number; cars: number; total: number }[];
  freshSales: number;
  /** The site is reading Marhaba at this moment; when it last did (ms), null when it does not say. */
  reading: boolean;
  readAt: number | null;
}

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** The server's answer for a page that shows `all` cars; null when it is nothing of the kind. */
export function mhSiteOf(answer: unknown, all: number): MhSite | null {
  const a = (answer ?? {}) as { on?: unknown; sales?: unknown; news?: { cars?: unknown; sales?: unknown }; reading?: unknown; readAt?: unknown };
  const on = count(a.on);
  if (on === null || !Array.isArray(a.sales)) return null;
  const sales = (a.sales as { at?: unknown; cars?: unknown; total?: unknown }[]).flatMap((s) => {
    const at = Date.parse(String(s?.at));
    const cars = count(s?.cars) ?? 0;
    return Number.isNaN(at) ? [] : [{ at, cars, total: Math.max(cars, count(s.total) ?? 0) }];
  });
  const readAt = Date.parse(String(a.readAt));
  return {
    all,
    on,
    fresh: count(a.news?.cars) ?? 0,
    sales: sales.sort((x, y) => x.at - y.at),
    freshSales: count(a.news?.sales) ?? 0,
    reading: a.reading === true,
    readAt: Number.isNaN(readAt) ? null : readAt,
  };
}

export const isMhUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

/** A car's page: /vehicles/<its name>-<its number>, as "/vehicles/2020-mitsubishi-pajero-67777". */
const CAR_PATH = /^\/vehicles\/([a-z0-9-]*?-(\d+))\/?$/i;

/** The key of the car a Marhaba address opens (mh-<its number>, as on the Raynlens site), or null. */
export function mhLotIdOf(url: string | null | undefined): string | null {
  if (!isMhUrl(url)) return null;
  try {
    const n = CAR_PATH.exec(new URL(url).pathname)?.[2];
    return n ? `mh-${n}` : null;
  } catch {
    return null;
  }
}

/** A sale's page: /auctions/live/<its number>, in English or Arabic. */
const SALE_PATH = /^(?:\/ar)?\/auctions\/live\/(\d+)\/?$/i;

/** The number of the sale a Marhaba address opens, or null. */
export function mhSaleIdOf(url: string | null | undefined): number | null {
  if (!isMhUrl(url)) return null;
  try {
    const n = SALE_PATH.exec(new URL(url).pathname)?.[1];
    return n ? Number(n) : null;
  } catch {
    return null;
  }
}

/** The lists of cars and the pages of the sales, in English or Arabic. */
const OPEN_PATH = /^(?:\/ar)?\/(?:vehicles|auctions(?:\/.*)?)\/?$/i;
/** What an address says of a list narrowed to the reader's own cars. */
const OWN_LIST = /(?:^|[?&=_-])(?:my|mine|fav\w*|wish\w*|watch\w*|bids|won)(?:$|[&=_-])/i;

/** Whether an address opens a page that shows everyone the same: a list of cars, or a sale; neither the page of one car, which would tell
 *  which one the reader looks at, nor anything that is theirs on that site. */
export function isMhForAll(url: string | null | undefined): boolean {
  if (!isMhUrl(url)) return false;
  try {
    const { pathname, search } = new URL(url);
    return OPEN_PATH.test(pathname) && !OWN_LIST.test(search);
  } catch {
    return false;
  }
}

/** Marhaba's live room: /auctions/live/join, and the room it leads to, /auctions/live/join/<the room's own id>, in
 *  English or Arabic. Its page shows each sale under way: the car on the block and the highest bid. */
const ROOM_PATH = /^(?:\/ar)?\/auctions\/live\/join(?:\/([0-9a-f]{8,40}))?\/?$/i;

/** What an address says of the live room it opens: its number, null on the page that leads to the rooms. Null for another page. */
function roomOf(url: string | null | undefined): { id: string | null } | null {
  if (!isMhUrl(url)) return null;
  try {
    const m = ROOM_PATH.exec(new URL(url).pathname);
    return m && { id: m[1] ?? null };
  } catch {
    return null;
  }
}
export const isMhRoom = (url: string | null | undefined): boolean => roomOf(url) !== null;

/** The number of the room an address opens; null when it gives none. */
export function mhRoomOf(url: string | null | undefined): string | null {
  const id = roomOf(url)?.id ?? null;
  return id !== null && /^[0-9a-f]{24}$/.test(id) ? id : null;
}
