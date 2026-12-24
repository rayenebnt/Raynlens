// The one button that gathers the ads of dubizzle and YallaMotor for the auctions' cars that wait for some: what it does,
// without the browser (the worker opens the pages: gatherer.ts). The Raynlens server lists the pages to open, each a model and
// a year (server/src/ads.ts wantedPages): those that matter first, for the cars with no price at all and for the next sales;
// the others apart, `later`. Once the reader asks for it, each site gets a tab of its own, aside, where its pages come one
// after the other, at its own pace, and are read as those the reader opens (ads-page.ts). The sites share the pages that
// matter: each is opened once, on whichever is free. Then the reader may go on with the rest (`all`): the pages one site had
// too little for, on the other; and those for `later`, once each too. A page that a site does not have, or that shows no car
// there, is remembered: it is not opened again for days.
//
// Nothing is clicked on the pages. A site that refuses one, or asks for a check, is left alone at once, for hours; the next
// time, its pages come half as often.

import { marketPages } from '../lib/market.ts';
import { noneOf, type AdSite, type AdsPage } from './ads.ts';

/** A model and a year whose ads would serve this many of the auctions' cars (server/src/ads.ts WantedPage). */
export interface GatherPage {
  make: string;
  model: string;
  year: number;
  cars: number;
}

/** What the server says is left to gather: the auctions' cars that wait for ads, the pages that matter first, the others. */
export interface ToGather {
  cars: number;
  pages: GatherPage[];
  later: GatherPage[];
}

export const SITES: readonly AdSite[] = ['dubizzle', 'yallamotor'];

/** Between two pages of a site, at least. dubizzle gets far fewer: it refused them after forty in five minutes. */
export const PACE_MS: Readonly<Record<AdSite, number>> = { dubizzle: 30_000, yallamotor: 8_000 };
/** A site that refused a page gets the next ones half as often, this far apart at most. */
export const PACE_MOST_MS = 60_000;
/** A page that says nothing for this long is given up; when the Raynlens server is the one that does not answer, it is waited
 *  for longer. */
export const LATE_MS = 45_000;
export const DOWN_MS = 4 * 60_000;
/** Pages in a row that do not come, or that show no car, before the site is left: YallaMotor's stall now and then, and the
 *  models never seen for sale come one after the other, at the end of the list. */
const LATE_MOST = 5;
const EMPTY_MOST = 40;
/** The pages of a site in one go; the reader may ask for more. */
export const PAGES_MOST = 400;
/** A page opened is not opened again for this long: its ads hardly change in the meantime. One the site does not have is left
 *  for longer; one that did not come may be opened the next time the reader asks, this long after. */
export const AGAIN_MS = 3 * 86_400_000;
export const NO_PAGE_MS = 14 * 86_400_000;
export const MISSED_MS = 30 * 60_000;
/** A site that refused a page after it gave some is left alone for this long. */
export const REST_MS = 6 * 3_600_000;
/** The server's list is asked again this often: the ads gathered meanwhile serve cars, whose pages go. */
export const LIST_MS = 150_000;

/** Why a site is over: no page is left to open there (`done`); the reader stopped it, closed its tab or turned the reading off
 *  (`stopped`); it refused a page, or asked for a check (`refused`); its pages no longer come (`late`), or show no car
 *  (`empty`); the Raynlens server does not answer (`server`). */
export type SiteEnd = 'done' | 'stopped' | 'refused' | 'late' | 'empty' | 'server';

export interface SiteRun {
  /** Between two of its pages, at least. */
  pace: number;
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
  /** The reader goes on with the rest: not only the pages that matter first. */
  all: boolean;
  /** The auctions' cars that waited for ads as it began, and those that do now. */
  waited: number;
  cars: number;
  /** What the server last listed, and when; never: 0. */
  pages: GatherPage[];
  later: GatherPage[];
  listed: number;
  /** The browser's window the tabs open in: the panel's. */
  window?: number;
  sites: Record<AdSite, SiteRun>;
}

/** The pages opened lately, by their address: when, for one whose ads Raynlens has; for one that gave nothing, how long that
 *  site is not asked for it again: the other may have what it lacks. */
export type Gathered = Record<string, number | { until: number }>;
/** The sites left alone after a refusal, and until when. */
export type Resting = Partial<Record<AdSite, number>>;
/** How far apart their pages come since. */
export type Paces = Partial<Record<AdSite, number>>;

/** Where the ads of a page to open are on a site: dubizzle gives one year a page, YallaMotor the years beside it too, as the
 *  comparison takes them. */
export const addressOn = (site: AdSite, { make, model, year }: GatherPage): string =>
  site === 'dubizzle' ? marketPages(make, model, year, year).dubizzle : marketPages(make, model, year - 1, year + 1).yallamotor;

export const otherOf = (site: AdSite): AdSite => (site === 'dubizzle' ? 'yallamotor' : 'dubizzle');

/** What the extension keeps of the pages it opened, those that may be opened again left out. */
export const lately = (kept: unknown, now: number): Gathered =>
  Object.fromEntries(
    Object.entries(kept && typeof kept === 'object' ? (kept as Gathered) : {}).filter(([, was]) => {
      if (typeof was === 'number') return was <= now && now - was < AGAIN_MS;
      const until = was && typeof was === 'object' ? was.until : null;
      return typeof until === 'number' && until > now && until - now <= NO_PAGE_MS;
    }),
  );

/** What to keep of a page now that it is read; null while it is not, or when the site did not give it. */
export function readOf(news: AdsPage, now: number): Gathered[string] | null {
  if (news.state === 'missing') return { until: now + NO_PAGE_MS };
  if (news.state !== 'done' && news.state !== 'none') return null;
  return noneOf(news) ? { until: now + AGAIN_MS } : now;
}

/** A site left alone still, and until when; null when it may be opened. The computer's clock may have been put back since. */
export const restOf = (kept: unknown, site: AdSite, now: number): number | null => {
  const until = kept && typeof kept === 'object' ? (kept as Resting)[site] : null;
  return typeof until === 'number' && until > now && until - now <= REST_MS + 60_000 ? until : null;
};

/** How far apart the pages of a site come, for one that never refused any too. */
export const paceFor = (kept: unknown, site: AdSite): number => {
  const since = kept && typeof kept === 'object' ? (kept as Paces)[site] : null;
  return typeof since === 'number' ? Math.min(Math.max(since, PACE_MS[site]), PACE_MOST_MS) : PACE_MS[site];
};

/** And once it has refused one. */
export const slower = (pace: number): number => Math.min(pace * 2, PACE_MOST_MS);

const none = { tab: null, page: null, at: 0, doc: '', down: false, pages: 0, ads: 0, late: 0, empty: 0, end: null };

/** The reader asks for the ads: on both sites, but one that is left alone. They take turns, so that their first pages do not
 *  load at the same time. `list`: null when the server does not answer; `rest`, `paces`: what the browser keeps of the sites
 *  that refused a page. */
export function begin(list: ToGather | null, { rest, paces, all = false }: { rest?: unknown; paces?: unknown; all?: boolean }, now: number): Gathering {
  const site = (s: AdSite): SiteRun => ({ ...none, pace: paceFor(paces, s), end: list === null ? 'server' : restOf(rest, s, now) !== null ? 'refused' : null });
  const { cars, pages, later } = list ?? { cars: 0, pages: [], later: [] };
  const dubizzle = site('dubizzle');
  const second = site('yallamotor');
  const yallamotor = { ...second, at: dubizzle.end ? 0 : now - second.pace / 2 };
  return overAt({ from: now, over: null, all, waited: cars, cars, pages, later, listed: list ? now : 0, sites: { dubizzle, yallamotor } }, now);
}

/** Over once both sites are. */
export const overAt = (g: Gathering, now: number): Gathering => (g.over === null && SITES.every((s) => g.sites[s].end) ? { ...g, over: now } : g);

/** The values followed the ads of a page, and the list the values, after this long. */
const FOLLOWED_MS = 5 * 60_000;

type Listed = Pick<Gathering, 'pages' | 'later' | 'all'>;

/** Neither site opened it lately. */
const isFresh = (p: GatherPage, opened: Gathered) => SITES.every((s) => !(addressOn(s, p) in opened));

/** The other site opened it, this one did not: whether its cars wait all the same is known once the values followed (`sure`),
 *  at once when it gave nothing there. Null when it is not so. */
function otherHad(site: AdSite, p: GatherPage, opened: Gathered, now: number): { sure: boolean } | null {
  const there = opened[addressOn(otherOf(site), p)];
  if (there === undefined || addressOn(site, p) in opened) return null;
  return { sure: typeof there !== 'number' || now - there >= FOLLOWED_MS };
}

/** The next page to open on a site: the first that matters and that neither opened lately. When the reader goes on with the
 *  rest: then the first the other had too little for, or nothing; then those for later that neither opened. Null when none is
 *  left. */
export function nextOn(site: AdSite, { pages, later, all }: Listed, opened: Gathered, now: number): GatherPage | null {
  const fresh = (p: GatherPage) => isFresh(p, opened);
  return pages.find(fresh) ?? (all ? (pages.find((p) => otherHad(site, p, opened, now)?.sure) ?? later.find(fresh)) : null) ?? null;
}

/** What the page of a site's tab says of itself (ads-page.ts): read, the next one may come. */
export function heard(site: SiteRun, news: AdsPage): SiteRun {
  if (site.end || site.page === null || news.doc === site.doc || news.state === 'reading') return site;
  if (news.state === 'down') return site.down ? site : { ...site, down: true };
  if (news.state === 'off') return { ...site, end: 'stopped' };
  if (news.state === 'refused') return { ...site, end: 'refused' };
  const empty = noneOf(news) ? site.empty + 1 : 0;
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
  site.end ? null : site.at + (site.page === null ? site.pace : site.down ? DOWN_MS : LATE_MS);

/** Of the pages opened on one site, the share whose cars still wait once the values followed: a guess, for the time left
 *  alone. */
const TWICE = 0.4;

/** The sites it goes through, each with how long its pages take. */
export type Going = readonly { site: AdSite; pace: number }[];

/**
 * About how many pages are left to open on these sites, and how long that takes, in minutes: one at least, none when there is
 * nothing left. The sites go on side by side, each at its pace, as nextOn has them.
 */
export function leftOn(going: Going, { pages, later, all }: Listed, opened: Gathered, now: number): { pages: number; minutes: number } {
  const fresh = (p: GatherPage) => isFresh(p, opened);
  let first = pages.filter(fresh).length;
  let last = all ? later.filter(fresh).length : 0;
  const again: Record<AdSite, number> = { dubizzle: 0, yallamotor: 0 };
  if (all) {
    for (const p of pages) {
      for (const s of SITES) {
        const had = otherHad(s, p, opened, now);
        if (had) again[s] += had.sure ? 1 : TWICE;
      }
    }
  }
  const at = new Map(going.map(({ site }) => [site, 0]));
  let n = 0;
  let end = 0;
  while (at.size) {
    const { site, pace } = going.filter((g) => at.has(g.site)).reduce((a, b) => (at.get(b.site)! < at.get(a.site)! ? b : a));
    if (first) {
      first -= 1;
      if (all) again[otherOf(site)] += TWICE;
    } else if (again[site] >= 1) again[site] -= 1;
    else if (last) last -= 1;
    else {
      at.delete(site);
      continue;
    }
    n += 1;
    at.set(site, at.get(site)! + pace);
    end = Math.max(end, at.get(site)!);
  }
  return { pages: n, minutes: n ? Math.max(1, Math.round(end / 60_000)) : 0 };
}

/** The sites it still goes through, and how long their pages really take, once a few came. */
export const goingOn = (g: Gathering, now: number): Going =>
  SITES.filter((s) => !g.sites[s].end).map((s) => ({ site: s, pace: Math.max(g.sites[s].pace, g.sites[s].pages >= 5 ? (now - g.from) / g.sites[s].pages : 0) }));

/** Pages read and new ads, on both sites. */
export const totalOf = (g: Gathering): { pages: number; ads: number } => ({
  pages: SITES.reduce((n, s) => n + g.sites[s].pages, 0),
  ads: SITES.reduce((n, s) => n + g.sites[s].ads, 0),
});

/** What the server answers, as it may be used: a page with a make, a model and a year; null when it is no such list. */
export function listOf(answer: unknown): ToGather | null {
  const { cars, pages, later } = (answer && typeof answer === 'object' ? answer : {}) as { cars?: unknown; pages?: unknown; later?: unknown };
  if (typeof cars !== 'number' || !Array.isArray(pages)) return null;
  const good = (p: unknown): p is GatherPage => {
    const { make, model, year, cars: n } = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    return typeof make === 'string' && !!make && typeof model === 'string' && !!model && Number.isInteger(year) && typeof n === 'number';
  };
  return { cars, pages: pages.filter(good), later: Array.isArray(later) ? later.filter(good) : [] };
}
