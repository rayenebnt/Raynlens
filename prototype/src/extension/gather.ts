// The one button that gathers the ads of dubizzle and YallaMotor for all the auctions' cars that wait for some: what it does,
// without the browser (the worker opens the pages: gatherer.ts). The Raynlens server lists the pages to open, each a model and
// a year, those that serve the most cars first (server/src/ads.ts wantedPages). Once the reader asks for it, each site gets a
// tab of its own, aside, where its pages come one after the other, PACE_MS apart at least, and are read as those the reader
// opens (ads-page.ts). A page opened on a site is left for last on the other: its cars may need no more by then.
//
// Nothing is clicked on the pages. A site that refuses one, or asks for a check, is left alone at once, for hours.

import { marketPages } from '../lib/market.ts';
import type { AdSite, AdsPage } from './ads.ts';

/** A model and a year whose ads would serve this many of the auctions' cars (server/src/ads.ts WantedPage). */
export interface GatherPage {
  make: string;
  model: string;
  year: number;
  cars: number;
}

/** What the server says is left to gather: the auctions' cars that wait for ads, and the pages to open for them. */
export interface ToGather {
  cars: number;
  pages: GatherPage[];
}

export const SITES: readonly AdSite[] = ['dubizzle', 'yallamotor'];

/** Between two pages of a site, at least. */
export const PACE_MS = 8_000;
/** A page that says nothing for this long is given up; when the Raynlens server is the one that does not answer, it is waited
 *  for longer. */
export const LATE_MS = 45_000;
export const DOWN_MS = 4 * 60_000;
/** Pages in a row that do not come, or that show no car, before the site is left. */
const LATE_MOST = 3;
const EMPTY_MOST = 12;
/** The pages of a site in one go; the reader may ask for more. */
export const PAGES_MOST = 400;
/** A page opened is not opened again for this long: its ads hardly change in the meantime. */
export const AGAIN_MS = 3 * 86_400_000;
/** A site that refused a page after it gave some is left alone for this long. */
export const REST_MS = 6 * 3_600_000;
/** The server's list is asked again this often: the ads gathered meanwhile serve cars, whose pages go. */
export const LIST_MS = 150_000;

/** Why a site is over: no page is left to open there (`done`); the reader stopped it, closed its tab or turned the reading off
 *  (`stopped`); it refused a page, or asked for a check (`refused`); its pages no longer come (`late`), or show no car
 *  (`empty`); the Raynlens server does not answer (`server`). */
export type SiteEnd = 'done' | 'stopped' | 'refused' | 'late' | 'empty' | 'server';

export interface SiteRun {
  /** The browser's number of its tab; null before it opens, and once it is closed. */
  tab: number | null;
  /** The address asked for, until its page is read or given up; null between two pages. A site over before its page was read
   *  keeps it: it is still to be opened. */
  page: string | null;
  /** When it was asked for. */
  at: number;
  /** The document last read in the tab (ads.ts AdsPage.doc): what it says after that is of a page gone by. */
  doc: string;
  /** The Raynlens server has not answered for this page yet. */
  down: boolean;
  /** Pages read, and their ads that are new to Raynlens. */
  pages: number;
  ads: number;
  /** Pages in a row that did not come, and that showed no car. */
  late: number;
  empty: number;
  end: SiteEnd | null;
}

export interface Gathering {
  /** When the reader asked for it, and when it was over; null while it goes on. */
  from: number;
  over: number | null;
  /** The auctions' cars that waited for ads as it began, and those that do now. */
  waited: number;
  cars: number;
  /** What the server last listed, and when; never: 0. */
  pages: GatherPage[];
  listed: number;
  /** The browser's window the tabs open in: the panel's. */
  window?: number;
  sites: Record<AdSite, SiteRun>;
}

/** When each page was last opened, by its address. */
export type Gathered = Record<string, number>;
/** The sites left alone after a refusal, and until when. */
export type Resting = Partial<Record<AdSite, number>>;

/** Where the ads of a page to open are on a site: dubizzle gives one year a page, YallaMotor the years beside it too, as the
 *  comparison takes them. */
export const addressOn = (site: AdSite, { make, model, year }: GatherPage): string =>
  site === 'dubizzle' ? marketPages(make, model, year, year).dubizzle : marketPages(make, model, year - 1, year + 1).yallamotor;

export const otherOf = (site: AdSite): AdSite => (site === 'dubizzle' ? 'yallamotor' : 'dubizzle');

/** What the extension keeps of the pages it opened, those of long ago left out. */
export const lately = (kept: unknown, now: number): Gathered =>
  Object.fromEntries(Object.entries(kept && typeof kept === 'object' ? (kept as Gathered) : {}).filter(([, at]) => typeof at === 'number' && now - at < AGAIN_MS && at <= now));

/** A site left alone still, and until when; null when it may be opened. The computer's clock may have been put back since. */
export const restOf = (kept: unknown, site: AdSite, now: number): number | null => {
  const until = kept && typeof kept === 'object' ? (kept as Resting)[site] : null;
  return typeof until === 'number' && until > now && until - now <= REST_MS + 60_000 ? until : null;
};

const none: SiteRun = { tab: null, page: null, at: 0, doc: '', down: false, pages: 0, ads: 0, late: 0, empty: 0, end: null };

/** The reader asks for all the ads: on both sites, but one that is left alone. They take turns, so that their pages do not load
 *  at the same time. `list`: null when the server does not answer. */
export function begin(list: ToGather | null, rest: unknown, now: number): Gathering {
  const site = (s: AdSite): SiteRun => ({ ...none, end: list === null ? 'server' : restOf(rest, s, now) !== null ? 'refused' : null });
  const { cars, pages } = list ?? { cars: 0, pages: [] };
  const dubizzle = site('dubizzle');
  const yallamotor = { ...site('yallamotor'), at: dubizzle.end ? 0 : now - PACE_MS / 2 };
  return overAt({ from: now, over: null, waited: cars, cars, pages, listed: list ? now : 0, sites: { dubizzle, yallamotor } }, now);
}

/** Over once both sites are. */
export const overAt = (g: Gathering, now: number): Gathering => (g.over === null && SITES.every((s) => g.sites[s].end) ? { ...g, over: now } : g);

/** The next page to open on a site: the first that neither site opened lately, then the first the other alone did; null when
 *  none is left. */
export function nextOn(site: AdSite, pages: GatherPage[], opened: Gathered): GatherPage | null {
  let second: GatherPage | null = null;
  for (const page of pages) {
    if (addressOn(site, page) in opened) continue;
    if (!(addressOn(otherOf(site), page) in opened)) return page;
    second ??= page;
  }
  return second;
}

/** What the page of a site's tab says of itself (ads-page.ts): read, the next one may come. */
export function heard(site: SiteRun, news: AdsPage): SiteRun {
  if (site.end || site.page === null || news.doc === site.doc || news.state === 'reading') return site;
  if (news.state === 'down') return site.down ? site : { ...site, down: true };
  if (news.state === 'off') return { ...site, end: 'stopped' };
  if (news.state === 'refused') return { ...site, end: 'refused' };
  const empty = news.taken ? 0 : site.empty + 1;
  return {
    ...site, page: null, doc: news.doc, down: false, late: 0, empty,
    pages: site.pages + 1, ads: site.ads + news.fresh, end: empty >= EMPTY_MOST ? 'empty' : null,
  };
}

/** A page waited for too long is given up, and its site too after a few in a row. */
export function waited(site: SiteRun, now: number): SiteRun {
  if (site.end || site.page === null || now - site.at < (site.down ? DOWN_MS : LATE_MS)) return site;
  if (site.down) return { ...site, end: 'server' };
  const late = site.late + 1;
  return { ...site, page: null, late, end: late >= LATE_MOST ? 'late' : null };
}

/** When a site is to be looked at next, should its page say nothing meanwhile; null once it is over. */
export const nextLookAt = (site: SiteRun): number | null =>
  site.end ? null : site.at + (site.page === null ? PACE_MS : site.down ? DOWN_MS : LATE_MS);

/** Of the pages opened on one site, the share whose cars still wait once the values followed, and that the other opens too: a
 *  guess, for the time left alone. */
const TWICE = 0.4;
/** The values followed the ads of a page, and the list the values, after this long. */
const FOLLOWED_MS = 5 * 60_000;

/**
 * About how many pages are left to open on these sites, and how long that takes, in minutes: one at least, none when there is
 * nothing left. `pace`: how long a page takes, once a few were opened.
 */
export function leftOn(sites: readonly AdSite[], pages: GatherPage[], opened: Gathered, now: number, pace = PACE_MS): { pages: number; minutes: number } {
  let n = 0;
  for (const page of pages) {
    const here = sites.filter((s) => !(addressOn(s, page) in opened)).length;
    const at = Math.max(...SITES.map((s) => opened[addressOn(s, page)] ?? 0));
    if (here) n += at ? (now - at < FOLLOWED_MS ? TWICE : 1) : here === 2 ? 1 + TWICE : 1;
  }
  return { pages: Math.max(Math.round(n), n ? 1 : 0), minutes: n ? Math.max(1, Math.round((n * Math.max(pace, PACE_MS)) / sites.length / 60_000)) : 0 };
}

/** The sites it still goes through, and how long a page takes there. */
export function paceOf(g: Gathering, now: number): { sites: AdSite[]; pace: number } {
  const sites = SITES.filter((s) => !g.sites[s].end);
  const most = Math.max(0, ...sites.map((s) => g.sites[s].pages));
  return { sites, pace: most >= 5 ? (now - g.from) / most : PACE_MS };
}

/** Pages read and new ads, on both sites. */
export const totalOf = (g: Gathering): { pages: number; ads: number } => ({
  pages: SITES.reduce((n, s) => n + g.sites[s].pages, 0),
  ads: SITES.reduce((n, s) => n + g.sites[s].ads, 0),
});

/** What the server answers, as it may be used: a page with a make, a model and a year; null when it is no such list. */
export function listOf(answer: unknown): ToGather | null {
  const { cars, pages } = (answer && typeof answer === 'object' ? answer : {}) as { cars?: unknown; pages?: unknown };
  if (typeof cars !== 'number' || !Array.isArray(pages)) return null;
  const good = (p: unknown): p is GatherPage => {
    const { make, model, year, cars: n } = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    return typeof make === 'string' && !!make && typeof model === 'string' && !!model && Number.isInteger(year) && typeof n === 'number';
  };
  return { cars, pages: pages.filter(good) };
}
