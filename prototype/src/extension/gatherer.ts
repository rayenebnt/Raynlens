/// <reference types="chrome" />
// The one button that gathers the ads of dubizzle and YallaMotor (gather.ts), in the browser, for the team (dev.ts). Once the
// reader asks for it in the panel, the worker asks the Raynlens server for the pages to open, the same list for everyone, and
// opens them in two tabs aside, one for each site, where the reader sees them go by. The next page of a site comes when the one
// before is read (ads-page.ts), never sooner than its pace. The button stops it, and so does closing its tabs, or the category.
// Where it stands is kept in the browser's session, for the panel to show it and for the worker, which the browser puts to sleep,
// to go on from there.

import { devHeaders } from './dev';
import { ADS_OFF_KEY, DEV_KEY, GATHERED_KEY, GATHERING_KEY, PACES_KEY, readDev, RESTING_KEY } from './keep';
import {
  addressOn, begin, heard, lately, LIST_MS, listOf, MISSED_MS, nextLookAt, nextOn, overAt, PAGES_MOST, readOf, REST_MS, SITES, slower, waited,
  type Gathered, type Gathering, type Paces, type Resting, type SiteEnd, type SiteRun, type ToGather,
} from './gather';
import { adPageOf, type AdSite, type AdsPage } from './ads';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** It wakes a worker put to sleep, should a page say nothing. */
const ALARM = 'rl.gather';
/** A list this fresh is not asked again, should it hold nothing more for a site. */
const LISTED_MS = 20_000;

async function readList(): Promise<ToGather | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/wanted`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...keyHeaders(), ...devHeaders(await readDev()) },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? listOf(await res.json()) : null;
  } catch {
    return null;
  }
}

const now = async (): Promise<Gathering | null> => ((await chrome.storage.session.get(GATHERING_KEY))[GATHERING_KEY] as Gathering | undefined) ?? null;
const keep = (g: Gathering) => chrome.storage.session.set({ [GATHERING_KEY]: g });
const put = (g: Gathering, site: AdSite, run: SiteRun): Gathering => ({ ...g, sites: { ...g.sites, [site]: run } });

/** One thing at a time: what a page says, a tab closed and the clock each read where it stands, then write it. */
let last: Promise<void> = Promise.resolve();
const inTurn = (f: () => Promise<void>): Promise<void> => (last = last.then(f).catch(() => {}));

let timer: ReturnType<typeof setTimeout> | undefined;

/** Goes on from there: gives up a page that does not come, opens the next one of each site when its time has come, closes the
 *  tab of a site that is over, and says when to look again. */
async function go(g: Gathering): Promise<void> {
  const local = await chrome.storage.local.get([GATHERED_KEY, RESTING_KEY, PACES_KEY]);
  const opened = lately(local[GATHERED_KEY], Date.now());
  const rest: Resting = { ...(local[RESTING_KEY] as Resting | undefined) };
  const paces: Paces = { ...(local[PACES_KEY] as Paces | undefined) };
  const tabs: number[] = [];
  if (g.over === null && Date.now() - g.listed > LIST_MS) g = await listed(g);
  for (const site of SITES) {
    const { page: asked } = g.sites[site];
    let run = waited(g.sites[site], Date.now());
    // It did not come: it may be opened again another time.
    if (asked !== null && run.page === null) opened[asked] = { until: Date.now() + MISSED_MS };
    if (!run.end && run.page === null) {
      // What the ads of the other site already serve may be off the list by now, and the cars of a new sale on it.
      if (!nextOn(site, g, opened, Date.now()) && Date.now() - g.listed > LISTED_MS) g = await listed(g);
      const page = run.pages < PAGES_MOST ? nextOn(site, g, opened, Date.now()) : null;
      if (!page) run = { ...run, end: 'done' };
      else if (run.at + run.pace <= Date.now()) run = await open(run, addressOn(site, page), g, opened);
    }
    if (run.end) {
      // Its last page was not read: it is still to be opened.
      if (run.page) delete opened[run.page];
      if (run.tab !== null) {
        tabs.push(run.tab);
        if (run.end === 'refused' && run.pages) {
          rest[site] = Date.now() + REST_MS;
          paces[site] = slower(run.pace);
        }
      }
      run = { ...run, tab: null, page: null };
    }
    g = put(g, site, run);
  }
  g = overAt(g, Date.now());
  await chrome.storage.local.set({ [GATHERED_KEY]: opened, [RESTING_KEY]: rest, [PACES_KEY]: paces });
  await keep(g);
  for (const tab of tabs) await chrome.tabs.remove(tab).catch(() => {});
  await watch(g);
}

/** The list as it is now; the one before when the server does not answer. */
async function listed(g: Gathering): Promise<Gathering> {
  const list = await readList();
  return { ...g, ...(list ?? {}), listed: Date.now() };
}

/** Opens a page in the site's tab, a new one at first, aside, without a sound. */
async function open(run: SiteRun, url: string, g: Gathering, opened: Gathered): Promise<SiteRun> {
  let at = Date.now();
  let tab = run.tab;
  try {
    tab ??= (await chrome.tabs.create({ url: 'about:blank', active: false, ...(g.window === undefined ? {} : { windowId: g.window }) })).id ?? null;
    if (tab === null) return { ...run, end: 'stopped' };
    at = Date.now();
    await chrome.tabs.update(tab, { url, autoDiscardable: false, muted: true });
  } catch {
    return { ...run, tab, end: 'stopped' };
  }
  opened[url] = at;
  return { ...run, tab, page: url, at, down: false };
}

/** Looks again when the next page is due, or when one has not come; once it is over, a last time, for the cars its last ads
 *  served. */
async function watch(g: Gathering): Promise<void> {
  clearTimeout(timer);
  if (g.over !== null) {
    await chrome.alarms.create(ALARM, { when: Date.now() + LIST_MS });
    return;
  }
  await chrome.alarms.create(ALARM, { periodInMinutes: 0.5 });
  const next = Math.min(...SITES.map((s) => nextLookAt(g.sites[s]) ?? Infinity));
  timer = setTimeout(() => void inTurn(look), Math.min(Math.max(next - Date.now(), 0), 25_000));
}

async function look(): Promise<void> {
  const g = await now();
  if (!g) return void (await chrome.alarms.clear(ALARM));
  if (g.over === null) return go(g);
  // Over: the cars that still wait, now that the values followed.
  await keep(await listed(g));
}

/** Both sites over at once, for the same reason, and their tabs closed. */
async function end(why: SiteEnd): Promise<void> {
  const g = await now();
  if (!g || g.over !== null) return;
  await go(SITES.reduce((of, s) => (of.sites[s].end ? of : put(of, s, { ...of.sites[s], end: why })), g));
}

/** The panel's button: the ads that matter first, or all of them, in tabs of this window; or stop. */
export function gather(on: boolean, all: boolean, window?: number): void {
  void inTurn(async () => {
    if (!on) return end('stopped');
    const g = await now();
    if (g?.over === null || !(await readDev())) return;
    const [list, local] = await Promise.all([readList(), chrome.storage.local.get([RESTING_KEY, PACES_KEY, ADS_OFF_KEY])]);
    if (local[ADS_OFF_KEY] === true) return;
    await go({ ...begin(list, { rest: local[RESTING_KEY], paces: local[PACES_KEY], all }, Date.now()), ...(window === undefined ? {} : { window }) });
  });
}

/** What a page of the two sites says of itself, in whatever tab. A list the reader opened there is not opened again either. */
export function gathered(tabId: number, news: AdsPage): void {
  void inTurn(async () => {
    const g = await now();
    const site = g?.over === null ? SITES.find((s) => g.sites[s].tab === tabId) : undefined;
    const was = g && site ? g.sites[site] : null;
    const run = was && heard(was, news);
    // The page asked for may have led to another: what is read is kept under the address asked for.
    const url = was && run !== was ? was.page : adPageOf(news.url) === 'list' ? news.url : null;
    const read = readOf(news, Date.now());
    if (url && read !== null) {
      const opened = lately((await chrome.storage.local.get(GATHERED_KEY))[GATHERED_KEY], Date.now());
      await chrome.storage.local.set({ [GATHERED_KEY]: { ...opened, [url]: read } });
    }
    if (g && site && run && run !== was) await go(put(g, site, run));
  });
}

/** In the worker, as it starts. */
export function startGatherer(): void {
  if (!EXTENSION_SERVER) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void inTurn(look);
  });
  // The reader closes one of its tabs: that site is over.
  chrome.tabs.onRemoved.addListener((id) => {
    void inTurn(async () => {
      const g = await now();
      const site = g?.over === null ? SITES.find((s) => g.sites[s].tab === id) : undefined;
      if (g && site) await go(put(g, site, { ...g.sites[site], tab: null, end: 'stopped' }));
    });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const closed = DEV_KEY in changes && !changes[DEV_KEY]!.newValue;
    if (closed || changes[ADS_OFF_KEY]?.newValue === true) void inTurn(() => end('stopped'));
  });
}
