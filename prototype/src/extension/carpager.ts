/// <reference types="chrome" />
// The pages of Al Qaryah's cars, opened one after the other, in the browser of the team (dev.ts): carpages.ts says which one, and when. The
// worker asks the Raynlens server for its cars, as the site does, sees which pages are still to be read (unread.ts), and opens them in one tab
// aside, without a sound, where the reader sees them go by, and may stop them. Where it stands is kept in the browser's session, for the panel to show it, and for a
// worker that the browser puts to sleep to go on from there.

import { aqPageOf, isAqList } from './aq';
import { countOf, heardIn, keptOf, keptOpen, lateIn, NOT_READING, openedIn, restFor, restOf, resumed, stepOf, type Kept, type Reading, type Said, type Unread } from './carpages';
import { devHeaders } from './dev';
import { AUTO_KEY, DEV_KEY, HALLS_OFF_KEY, PAGES_KEY, readDev, READING_KEY, VISITS_KEY } from './keep';
import { answerIn, autoNow, isFront, isNo, openPage, settled } from './opener';
import { listUntil, visitsOf } from './opening';
import { unreadIn } from './unread';
import { HOUSES_PARAM } from '../lib/lot';
import { REPAIRS_PARAM } from '../lib/repair-ops';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

const ALARM = 'rl.pages';
/** The Raynlens server does not answer, or the browser opens nothing: tried again this long after. */
const TRY_MS = 30_000;
/** The alarm of a worker put to sleep comes this long after at least; a page due sooner is opened by the clock of a worker still awake. */
const ALARM_MS = 30_000;
/** Its tab is gone: the browser says who closed it within this long. */
const CLOSED_MS = 1_000;
/** What opens for the sales is waited for this long at most. */
const SETTLED_MS = 5_000;

async function ask(): Promise<Unread | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/lots?light=1&${REPAIRS_PARAM}&${HOUSES_PARAM}`, {
      cache: 'no-cache',
      credentials: 'omit',
      headers: { ...keyHeaders(), ...devHeaders(await readDev()) },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? unreadIn(await res.json(), Date.now()) : null;
  } catch {
    return null;
  }
}

interface State {
  r: Reading;
  k: Kept;
}
const reading = async (): Promise<Reading> => ({ ...NOT_READING, ...((await chrome.storage.session.get(READING_KEY))[READING_KEY] as Reading | undefined) });
const read = async (): Promise<State> => ({ r: await reading(), k: keptOf((await chrome.storage.local.get(PAGES_KEY))[PAGES_KEY], Date.now()) });
const keep = ({ r, k }: State) => Promise.all([chrome.storage.session.set({ [READING_KEY]: r }), chrome.storage.local.set({ [PAGES_KEY]: k })]);

/** One thing at a time: a look, what a page says and a tab closed each read where it stands, then write it. */
let last: Promise<void> = Promise.resolve();
const inTurn = (f: () => Promise<void>): Promise<void> => (last = last.then(f).catch(() => {}));

let timer: ReturnType<typeof setTimeout> | undefined;
async function watch(next: number): Promise<void> {
  clearTimeout(timer);
  await chrome.alarms.create(ALARM, { when: Math.max(next, Date.now() + ALARM_MS) });
  if (next < Date.now() + ALARM_MS) timer = setTimeout(lookSoon, Math.max(next - Date.now(), 0));
}

/** Its tab, as it is now; null once it is gone. `theirs`: the reader went elsewhere with it. */
async function tabOf({ r, k }: State): Promise<{ id: number; front: boolean; theirs: boolean } | null> {
  const tab = r.tab === null ? null : await chrome.tabs.get(r.tab).catch(() => null);
  if (!tab || r.tab === null) return null;
  const front = await isFront(tab);
  const there = k.open ? aqPageOf(tab.pendingUrl ?? tab.url)?.id === aqPageOf(k.open)?.id : isAqList(tab.pendingUrl ?? tab.url);
  return { id: r.tab, front, theirs: (front || r.seen) && !there };
}

/** A tab the browser opened again as it started, or that another version of the extension left there: it serves again. */
async function tabLeft({ r, k }: State): Promise<number | null> {
  if (r.tab !== null || !k.open) return null;
  const tabs = await chrome.tabs.query({ url: k.open }).catch(() => []);
  return tabs.find((t) => !t.active)?.id ?? null;
}

/** The tab last found gone before the browser said so. */
let missing: number | null = null;

/** What opened by itself for the sales (opener.ts), which looks at the same moments as this does: once its look is over. */
async function visits(): Promise<ReturnType<typeof visitsOf>> {
  await Promise.race([settled(), new Promise((done) => setTimeout(done, SETTLED_MS))]);
  return visitsOf((await chrome.storage.local.get(VISITS_KEY))[VISITS_KEY], Date.now());
}

/** Goes on from there, as far as it can now. */
async function go(s: State): Promise<void> {
  const left = await tabLeft(s);
  if (left !== null) s = { ...s, r: { ...s.r, tab: left, page: null } };
  const tab = await tabOf(s);
  if (!tab && s.r.tab !== null) {
    // No other opens before it is known whether the reader closed that one (onRemoved, below).
    if (missing !== s.r.tab) {
      missing = s.r.tab;
      await keep(s);
      return watch(Date.now() + CLOSED_MS);
    }
    s = { ...s, r: { ...s.r, tab: null, page: null } };
  }
  if (tab?.front) s = { ...s, r: { ...s.r, seen: true } };
  /** Its tab has served: closed, unless the reader looks at it. */
  const over = async (next: number) => {
    await keep({ r: { ...NOT_READING, unread: s.r.unread }, k: { ...s.k, open: null } });
    if (tab && !tab.front && !tab.theirs) await chrome.tabs.remove(tab.id).catch(() => {});
    await watch(next);
  };
  for (;;) {
    // It may have changed while the server was asked.
    const its = await visits();
    const now = Date.now();
    const rest = restOf(s.k, its.refused.aq, now);
    if (rest) return over(rest.until);
    const step = stepOf(s.r, s.k, now, listUntil(its, now));
    if (step === 'late') {
      // No page opens after one that was turned down.
      s = tab && !tab.theirs && isNo(await answerIn(tab.id)) ? { r: { ...s.r, page: null }, k: restFor(s.k, 'refused', now) } : lateIn(s.r, s.k, now);
      continue;
    }
    if (step === 'ask') {
      const unread = await ask();
      if (!unread) {
        await keep(s);
        return watch(Date.now() + TRY_MS);
      }
      s = { ...s, r: { ...s.r, unread } };
      continue;
    }
    if ('over' in step) return over(step.over);
    if ('wait' in step) {
      await keep(s);
      return watch(step.wait);
    }
    const url = step.open;
    const id = tab && !tab.theirs ? ((await chrome.tabs.update(tab.id, { url }).catch(() => null))?.id ?? null) : await openPage(url);
    // The reader has just closed it, which is about to be heard of; or the browser opens nothing.
    if (id === null) {
      await keep(s);
      return watch(now + TRY_MS);
    }
    s = { r: openedIn(s.r, id, step.id, Date.now()), k: keptOpen(s.k, url, step.id, now) };
    await keep(s);
    return watch((stepOf(s.r, s.k, now) as { wait: number }).wait);
  }
}

async function look(): Promise<void> {
  const s = await read();
  if ((await autoNow()).aq) return go(s);
  // No longer asked for, or not yet.
  await chrome.alarms.clear(ALARM);
  clearTimeout(timer);
  const tab = await tabOf(s);
  if (s.r.unread || s.r.tab !== null || s.k.open || s.k.rest) await keep({ r: NOT_READING, k: { ...resumed(s.k), open: null } });
  if (tab && !tab.front && !tab.theirs) await chrome.tabs.remove(tab.id).catch(() => {});
}
const lookSoon = () => void inTurn(look);

/** What a page of Al Qaryah's says of its cars, in whatever tab. For the one opened here, how many were read and how many are left, which it
 *  shows its reader; null for any other, of which only a list matters (heardIn). */
export async function carsHeard(said: Said): Promise<{ read: number; left: number } | null> {
  const isHere = (await reading()).tab === said.tab;
  if (!isHere && !isAqList(said.url)) return null;
  let count: ReturnType<typeof countOf> | null = null;
  await inTurn(async () => {
    const was = await read();
    const is = heardIn(was.r, was.k, said, Date.now());
    if (isHere) count = countOf(is.r, is.k, Date.now());
    if (is.r === was.r) return;
    await keep(is);
    if ((await autoNow()).aq) await go(is);
  });
  return count;
}

/** The reader's buttons, in the panel and on the page being read: go on, or stop. */
export const readPages = (on: boolean): void =>
  void inTurn(async () => {
    const { r, k } = await read();
    const now = Date.now();
    await keep(on ? { r: { ...r, unread: null }, k: resumed(k) } : { r, k: restFor(k, 'stopped', now) });
    await look();
  });

/** In the worker, as it starts. */
export function startPager(): void {
  if (!EXTENSION_SERVER) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) lookSoon();
  });
  chrome.runtime.onStartup.addListener(lookSoon);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && [AUTO_KEY, DEV_KEY, HALLS_OFF_KEY].some((key) => key in changes)) lookSoon();
  });
  // The reader closes its tab. One closed with its window says nothing of it: the browser may be closing.
  chrome.tabs.onRemoved.addListener((id, { isWindowClosing }) => {
    void inTurn(async () => {
      const { r, k } = await read();
      if (r.tab !== id) return;
      const gone = { ...k, open: isWindowClosing ? k.open : null };
      await keep({ r: { ...r, tab: null, page: null }, k: isWindowClosing ? gone : restFor(gone, 'closed', Date.now()) });
      if (!isWindowClosing) await look();
    });
  });
  // A browser can lose its alarms as it closes.
  void chrome.alarms.get(ALARM).then((alarm) => {
    if (!alarm) lookSoon();
  });
}
