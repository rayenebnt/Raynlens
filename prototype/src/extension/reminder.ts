/// <reference types="chrome" />
// The reminder of the sales in the hall (remind.ts), in the browser. The worker asks the Raynlens server for the sales to
// come, every quarter of an hour and as each one starts: the same question from everyone, which says nothing of the reader. A
// sale that starts shows a notification; a click on it opens its house's site, which never opens by itself. It goes once the
// extension follows that hall in one of the reader's tabs. The panel turns the reminder off.

import { AQ_ORIGIN } from './aq';
import { readLang, REMIND_OFF_KEY, SALES_KEY, TOLD_KEY } from './keep';
import { MH_ORIGIN } from './mh';
import { dueOf, isOn, LOOK_MS, nextLook, nextSale, noteOf, saleKey, salesOf, toldWith, type HallHouse, type HallSaleAhead, type Told } from './remind';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

const ALARM = 'rl.remind';
/** A notification's name: this, then its sale's key ("rl.sale.mh-901"), or "rl.sale.mh-sample" for the panel's example. */
const NOTE = 'rl.sale.';
const SAMPLE = 'sample';
const houseOf = (note: string): HallHouse | null => (note.startsWith(`${NOTE}mh-`) ? 'mh' : note.startsWith(`${NOTE}aq-`) ? 'aq' : null);

/** What a click opens: Marhaba's way to its live room; at Al Qaryah, whose room has no address known in advance, the page of
 *  its auctions, whose menu leads there. */
const WAY: Record<HallHouse, string> = { mh: `${MH_ORIGIN}/auctions/live/join`, aq: `${AQ_ORIGIN}/auctions` };

/** The sales as the server lists them now; null when it does not answer. */
async function readSales(): Promise<unknown[] | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/sales`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: keyHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    const { sales } = res.ok ? ((await res.json()) as { sales?: unknown }) : {};
    return Array.isArray(sales) ? sales : null;
  } catch {
    return null;
  }
}

async function tell(sale: HallSaleAhead, sample = false): Promise<void> {
  const { title, message, button } = noteOf(sale, await readLang(), Date.now(), sample);
  await chrome.notifications.create(`${NOTE}${sample ? `${sale.house}-${SAMPLE}` : saleKey(sale)}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/128.png'),
    title,
    message,
    buttons: [{ title: button }],
    // It waits for the reader, who may be away from the screen; the example goes by itself.
    requireInteraction: !sample,
  });
}

/** Takes away the sales' notifications that `gone` names. */
async function untell(gone: (note: string) => boolean): Promise<void> {
  const shown = Object.keys(await chrome.notifications.getAll());
  await Promise.all(shown.filter((id) => houseOf(id) && !id.endsWith(`-${SAMPLE}`) && gone(id)).map((id) => chrome.notifications.clear(id)));
}

async function look(): Promise<void> {
  const kept = await chrome.storage.local.get([REMIND_OFF_KEY, SALES_KEY, TOLD_KEY]);
  if (kept[REMIND_OFF_KEY] === true) {
    await chrome.alarms.clear(ALARM);
    return untell(() => true);
  }
  // Whatever happens below, there is a next time.
  await chrome.alarms.create(ALARM, { when: Date.now() + LOOK_MS });
  const read = await readSales();
  if (read) await chrome.storage.local.set({ [SALES_KEY]: read });
  const sales = salesOf(read ?? kept[SALES_KEY]);
  const now = Date.now();
  await chrome.alarms.create(ALARM, { when: nextLook(sales, now) });
  const told = (kept[TOLD_KEY] ?? {}) as Told;
  const due = dueOf(sales, told, now);
  if (due.length) await chrome.storage.local.set({ [TOLD_KEY]: toldWith(told, due, now) });
  for (const sale of due) await tell(sale);
  // A sale over, called off, or started too long ago: its notification goes.
  const on = new Set(sales.filter((s) => isOn(s, now)).map((s) => `${NOTE}${saleKey(s)}`));
  await untell((id) => !on.has(id));
}

let looking = false;
let again = false;
/** One look at a time; asked for meanwhile, one more after it. Also asked for once a calendar has announced new sales. */
export async function remind(): Promise<void> {
  again = looking;
  if (looking) return;
  looking = true;
  await look().catch(() => {});
  looking = false;
  if (again) await remind();
}

/** The reader goes to the sale: its house's site opens in a new tab, in front. */
async function go(note: string): Promise<void> {
  const house = houseOf(note);
  if (!house) return;
  void chrome.notifications.clear(note);
  const tab = await chrome.tabs.create({ url: WAY[house] }).catch(() => null);
  // The browser may have no window open.
  if (tab?.windowId === undefined) await chrome.windows.create({ url: WAY[house], focused: true });
  else await chrome.windows.update(tab.windowId, { focused: true });
}

/** This tab follows a sale of this house in its live room: no need to be told of it any more. The browser leaves the tab
 *  alone: put to sleep to save memory, it would stop following the hall. */
export function followed(house: HallHouse, tabId: number): void {
  void untell((id) => houseOf(id) === house).catch(() => {});
  void chrome.tabs.update(tabId, { autoDiscardable: false }).catch(() => {});
}

/** The panel's example: the next sale's notification, as it will show, or a made-up one. */
export async function showSample(sales: HallSaleAhead[]): Promise<void> {
  const next = nextSale(sales, Date.now()) ?? { house: 'mh', id: 1, endsAt: null, branch: 'Al Sajaa', cars: 120 };
  await tell({ ...next, at: Date.now() }, true);
}

/** In the worker, as it starts. */
export function startReminder(): void {
  if (!EXTENSION_SERVER) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void remind();
  });
  // The browser opens: a sale may have started meanwhile.
  chrome.runtime.onStartup.addListener(() => void remind());
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && REMIND_OFF_KEY in changes) void remind();
  });
  chrome.notifications.onClicked.addListener((id) => void go(id).catch(() => {}));
  chrome.notifications.onButtonClicked.addListener((id) => void go(id).catch(() => {}));
  // Just installed; and a browser can lose its alarms as it closes.
  void chrome.alarms.get(ALARM).then((alarm) => {
    if (!alarm) void remind();
  });
}
