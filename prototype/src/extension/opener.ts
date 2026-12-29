/// <reference types="chrome" />
// The automatic opening of the live rooms (opening.ts), in the browser of the team (dev.ts). At each look, the worker asks the Raynlens
// server which sales are under way and which of their rooms nobody has open, sees where the tabs it opened are, and does what the plan
// says: opens a page in a tab aside, without a sound, loads one again, closes one that has served; tells the reader what is wrong, once;
// and keeps the computer from falling asleep before a sale and during it. What was opened is kept in the browser's session, for a worker
// that the browser puts to sleep to go on from there, and for the panel to show where it stands.

import { AQ_CALENDAR, AQ_CARS, AQ_PAGES, isAqCalendar, isAqList, isAqRoom } from './aq';
import { feedsHalls } from './dev';
import { GC_PAGES, gcRoomOf, isGcRoom } from './gc';
import { AUTO_KEY, DEV_KEY, HALLS_OFF_KEY, OPENED_KEY, readLang, SALES_KEY, VISITS_KEY } from './keep';
import { isMhRoom, MH_PAGES } from './mh';
import { clearNotes, openRoom, openTab, readHalls, readSales, roomOf, showNote } from './notes';
import {
  autoOf, closedIn, HEARD_MS, heardIn, houseOf, isAuto, loadedAgain, NO_AUTO, noteOfWrong, NOTHING_OPENED, planOf, tabFor, visited, visitsOf,
  type Auto, type Opened, type OwnTab, type Page, type Seen, type Shown, type Spot, type Warning, type Wrong,
} from './opening';
import { HALL_HOUSES as HOUSES, saleKey, salesOf, type HallHouse } from './remind';
import { wayTo } from './way';
import { EXTENSION_SERVER } from '../lib/snapshot';

const ALARM = 'rl.open';
/** A notification's name: this, then its sale's key ("rl.open.mh-1874"). */
const NOTE = 'rl.open.';
/** Whatever happens to a look, there is another one after this long. */
const AGAIN_MS = 60_000;
/** A page still on its way after this long is taken as it is. */
const LOADING_MS = 60_000;

/** The houses whose rooms open by themselves now: none without the team's code, nor while the halls are not sent. */
export async function autoNow(): Promise<Auto> {
  if (!(await feedsHalls())) return NO_AUTO;
  return autoOf((await chrome.storage.local.get(AUTO_KEY))[AUTO_KEY]);
}

const read = async (): Promise<Opened> => ({ ...NOTHING_OPENED, ...((await chrome.storage.session.get(OPENED_KEY))[OPENED_KEY] as Opened | undefined) });
const keep = (opened: Opened) => chrome.storage.session.set({ [OPENED_KEY]: opened });

/** One thing at a time: a look, what a page says and a tab closed each read what was opened, then write it. */
let last: Promise<void> = Promise.resolve();
const inTurn = (f: () => Promise<void>): Promise<void> => (last = last.then(f).catch(() => {}));

// ---------------------------------------------------------------- the pages, where they are

const PAGES: Record<HallHouse, string[]> = { mh: MH_PAGES, aq: AQ_PAGES, gc: GC_PAGES };
const IS_ROOM: Record<HallHouse, (url: string | undefined) => boolean> = { mh: isMhRoom, aq: isAqRoom, gc: isGcRoom };
const isAt = ({ purpose, house }: Page, url: string | undefined): boolean => (purpose === 'room' ? IS_ROOM[house] : purpose === 'list' ? isAqList : isAqCalendar)(url);

const addressOf = ({ purpose, house, lane }: Page, room: string | null): string => (purpose === 'room' ? wayTo(house, room, lane) : purpose === 'list' ? AQ_CARS : AQ_CALENDAR);

/** How the house answered for the page in a tab (HTTP); 0 when it cannot be told. */
async function answerIn(tabId: number): Promise<number> {
  const said = await chrome.scripting
    .executeScript({ target: { tabId }, func: () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.responseStatus ?? 0 })
    .catch(() => []);
  return said[0]?.result ?? 0;
}

/** Where one of its tabs is; null once it is gone. */
async function seeTab(t: OwnTab, now: number): Promise<Seen | null> {
  const tab = await chrome.tabs.get(t.tab).catch(() => null);
  if (!tab) return null;
  const front = tab.active && !!(await chrome.windows.get(tab.windowId).catch(() => null))?.focused;
  const spotOf = async (): Promise<Spot> => {
    if (tab.status === 'loading' && now - t.loaded < LOADING_MS) return 'loading';
    if ([401, 403, 429].includes(await answerIn(t.tab))) return 'refused';
    return isAt(t, tab.url) ? 'there' : 'away';
  };
  return { spot: await spotOf(), front };
}

/** The houses of which another tab than these has a room open, awake. */
async function roomsOfReader(own: OwnTab[]): Promise<Set<HallHouse>> {
  const houses: HallHouse[] = [];
  for (const house of HOUSES) {
    const tabs = await chrome.tabs.query({ url: PAGES[house] }).catch(() => []);
    if (tabs.some((tab) => IS_ROOM[house](tab.url) && !tab.discarded && tab.status !== 'unloaded' && !own.some((t) => t.tab === tab.id))) houses.push(house);
  }
  return new Set(houses);
}

// ---------------------------------------------------------------- what the plan says

/** The pages of these houses it may open are drawn even in a tab nobody looks at (draw.ts), from their next load on. */
const DRAW = 'rl-draw';
const DRAWN: Record<HallHouse, string[]> = { mh: ['auctions/live/join*'], aq: ['auction-join*', 'vehicle', 'auction-calender'], gc: ['auction-list*'] };
async function drawing(auto: Auto): Promise<void> {
  const matches = HOUSES.filter((house) => auto[house]).flatMap((house) => PAGES[house].flatMap((all) => DRAWN[house].flatMap((page) => ['', 'ar/'].map((lang) => all.replace('*', lang + page)))));
  const [now] = await chrome.scripting.getRegisteredContentScripts({ ids: [DRAW] });
  if (matches.join() === (now?.matches ?? []).join()) return;
  if (now) await chrome.scripting.unregisterContentScripts({ ids: [DRAW] });
  if (matches.length) await chrome.scripting.registerContentScripts([{ id: DRAW, matches, js: ['draw.js'], runAt: 'document_start', world: 'MAIN', persistAcrossSessions: false }]);
}

/** Opens a page in a tab aside, without a sound, or in `front` of the reader; its number, null when the browser does not. */
async function openPage(url: string, front = false): Promise<number | null> {
  // The browser may have no window open: one is made, out of the way.
  const tab =
    (await chrome.tabs.create({ url: 'about:blank', active: front }).catch(() => null)) ??
    (await chrome.windows.create({ url: 'about:blank', ...(front ? { focused: true } : { state: 'minimized' as const }) }).catch(() => null))?.tabs?.[0];
  if (tab?.id === undefined) return null;
  await chrome.tabs.update(tab.id, { url, autoDiscardable: false, muted: !front });
  if (front) await chrome.windows.update(tab.windowId, { focused: true });
  return tab.id;
}

const tellWrong = async (w: Warning): Promise<void> => {
  const { button, ...note } = noteOfWrong(w, await readLang());
  await showNote(`${NOTE}${w.sale}`, { ...note, buttons: [button] });
};

async function look(): Promise<void> {
  const [auto, was] = await Promise.all([autoNow(), read()]);
  await drawing(auto);
  if (!isAuto(auto) && !was.tabs.length) return stop(was);
  await chrome.alarms.create(ALARM, { when: Date.now() + AGAIN_MS });

  const local = await chrome.storage.local.get([SALES_KEY, VISITS_KEY]);
  const [listed, ahead] = await Promise.all([readSales(), readHalls()]);
  if (listed) await chrome.storage.local.set({ [SALES_KEY]: listed });
  const now = Date.now();
  const sales = salesOf(listed ?? local[SALES_KEY]);
  let visits = visitsOf(local[VISITS_KEY], now);
  const where = await Promise.all(was.tabs.map(async (t) => [t, await seeTab(t, now)] as const));
  const seen = new Map(where.flatMap(([t, s]) => (s ? [[t.tab, s] as const] : [])));
  let opened: Opened = { ...was, tabs: was.tabs.map((t) => (seen.get(t.tab)?.front ? { ...t, looked: now } : t)) };
  if (where.some(([t, s]) => t.house === 'aq' && s?.spot === 'refused')) visits = { ...visits, refused: now };

  const plan = planOf({ now, auto, sales, known: listed !== null, halls: ahead?.halls ?? null, opened, seen, theirs: await roomsOfReader(was.tabs), visits });
  if (plan.next !== null) await chrome.alarms.create(ALARM, { when: plan.next });
  if (plan.awake) chrome.power.requestKeepAwake('system');
  else chrome.power.releaseKeepAwake();

  // Written before anything is done: a worker stopped half-way does not begin again.
  for (const page of plan.open) visits = visited(visits, page, now);
  await chrome.storage.local.set({ [VISITS_KEY]: visits });
  const done = [...plan.close, ...plan.leave];
  opened = {
    ...opened,
    tabs: opened.tabs.filter((t) => seen.has(t.tab) && !done.includes(t.tab)).map((t) => (plan.load.includes(t.tab) ? loadedAgain(t, now) : t)),
    left: Object.fromEntries(Object.entries(opened.left).filter(([sale]) => !plan.resumed.includes(sale) && (!listed || sales.some((s) => saleKey(s) === sale)))),
    wrong: { ...Object.fromEntries(Object.entries(opened.wrong).filter(([sale]) => !plan.fine.includes(sale))), ...Object.fromEntries(plan.warn.map((w): [string, Wrong] => [w.sale, w.why])) },
  };
  await keep(opened);

  const roomFor = (sale: string) => gcRoomOf(sale) ?? sales.find((s) => saleKey(s) === sale)?.room ?? null;
  for (const id of plan.close) await chrome.tabs.remove(id).catch(() => {});
  for (const id of plan.load) {
    const page = opened.tabs.find((t) => t.tab === id)!;
    await chrome.tabs.update(id, { url: addressOf(page, roomFor(page.sale)) }).catch(() => {});
  }
  for (const page of plan.open) {
    const tab = await openPage(addressOf(page, roomFor(page.sale)));
    if (tab === null) continue;
    opened = { ...opened, tabs: [...opened.tabs, tabFor(page, tab, now)] };
    await keep(opened);
  }
  await clearNotes((id) => id.startsWith(NOTE) && !(id.slice(NOTE.length) in opened.wrong));
  for (const w of plan.warn) await tellWrong(w);
}

/** Nothing opens by itself any more. */
async function stop(was: Opened): Promise<void> {
  await chrome.alarms.clear(ALARM);
  chrome.power.releaseKeepAwake();
  if (Object.keys({ ...was.left, ...was.wrong }).length) await keep(NOTHING_OPENED);
  await clearNotes((id) => id.startsWith(NOTE));
}

const lookSoon = () => void inTurn(look);

// ---------------------------------------------------------------- what the pages say

/** What a tab's page says, when it is one of its own. */
const change = (tabId: number, news: (opened: Opened) => Opened) =>
  void inTurn(async () => {
    const was = await read();
    if (!was.tabs.some((t) => t.tab === tabId)) return;
    const is = news(was);
    if (is !== was) await keep(is);
  });
const changeTab = (tabId: number, news: (t: OwnTab) => OwnTab) =>
  change(tabId, (o) => ({ ...o, tabs: o.tabs.map((t) => (t.tab === tabId ? news(t) : t)) }));

/** What each tab showed last, and when: those of the reader among them. Started again, the worker hears of them all within half a minute. */
const heard = new Map<number, { rooms: Shown[]; at: number }>();
/** The server took what the room in this tab shows: of these sales. */
export function roomHeard(tabId: number, rooms: Shown[]): void {
  const now = Date.now();
  heard.set(tabId, { rooms, at: now });
  change(tabId, (o) => {
    const theirs = [...heard].flatMap(([tab, h]) => (now - h.at < HEARD_MS && !o.tabs.some((t) => t.tab === tab) ? h.rooms : []));
    const tabs = heardIn(o.tabs, tabId, rooms, now, theirs);
    return tabs === o.tabs ? o : { ...o, tabs };
  });
}
/** The page of a room says that no sale is live. */
export const roomQuiet = (tabId: number): void => changeTab(tabId, (t) => ({ ...t, quiet: 'all' }));
/** A page of Al Qaryah was read: the list of a sale, or the calendar. */
export const pageRead = (tabId: number): void => changeTab(tabId, (t) => (t.purpose === 'room' ? t : { ...t, heard: Date.now() }));

// ---------------------------------------------------------------- the reader

/** The tab the reader now has before their eyes, when it is one of its own: its sound is theirs to hear. */
const lookedAt = () =>
  void inTurn(async () => {
    const { tabs } = await read();
    if (!tabs.length || !(await chrome.windows.getLastFocused()).focused) return;
    const [front] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (front?.id === undefined || !tabs.some((t) => t.tab === front.id)) return;
    await chrome.tabs.update(front.id, { muted: false });
    changeTab(front.id, (t) => ({ ...t, looked: Date.now() }));
  });

/** The room of a sale whose tab the reader had closed, open again at their click: in front of them, and one of its own again. */
export const reopen = (sale: string): void =>
  void inTurn(async () => {
    const { tabs, left, wrong } = await read();
    // Asked for twice, or followed again meanwhile.
    if (wrong[sale] !== 'closed') return seeSale(sale);
    const page: Page = { purpose: 'room', house: houseOf(sale), sale, lane: null };
    const tab = await openPage(addressOf(page, await roomOf(sale)), true);
    if (tab === null) return;
    const others = <V>(of: Record<string, V>) => Object.fromEntries(Object.entries(of).filter(([key]) => key !== sale));
    await keep({ tabs: [...tabs, tabFor(page, tab, Date.now())], left: others(left), wrong: others(wrong) });
    await clearNotes((id) => id === `${NOTE}${sale}`);
  });

/** At the reader's click on what is wrong with a sale: its tab, in front; else the page to open themselves. */
export async function seeSale(sale: string): Promise<void> {
  const { tabs, wrong } = await read();
  if (wrong[sale] === 'cars') return openTab(AQ_CARS);
  const own = tabs.find((t) => t.purpose === 'room' && t.sale === sale);
  const tab = own && (await chrome.tabs.update(own.tab, { active: true, muted: false }).catch(() => null));
  if (!tab) return openRoom(houseOf(sale), sale, null);
  await chrome.windows.update(tab.windowId, { focused: true });
}
async function go(note: string): Promise<void> {
  if (!note.startsWith(NOTE)) return;
  void chrome.notifications.clear(note);
  const sale = note.slice(NOTE.length);
  if ((await read()).wrong[sale] === 'closed') return reopen(sale);
  await seeSale(sale);
}

/** In the worker, as it starts. */
export function startOpener(): void {
  if (!EXTENSION_SERVER) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) lookSoon();
  });
  chrome.runtime.onStartup.addListener(lookSoon);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && [AUTO_KEY, DEV_KEY, HALLS_OFF_KEY].some((key) => key in changes)) lookSoon();
  });
  // One the plan closes is no longer among them by then.
  chrome.tabs.onRemoved.addListener((id) => {
    heard.delete(id);
    change(id, (o) => closedIn(o, id, Date.now()));
  });
  chrome.tabs.onActivated.addListener(lookedAt);
  chrome.windows.onFocusChanged.addListener(lookedAt);
  chrome.notifications.onClicked.addListener((id) => void go(id).catch(() => {}));
  chrome.notifications.onButtonClicked.addListener((id) => void go(id).catch(() => {}));
  // A browser can lose its alarms as it closes.
  void chrome.alarms.get(ALARM).then((alarm) => {
    if (!alarm) lookSoon();
  });
}
