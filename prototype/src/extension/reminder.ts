/// <reference types="chrome" />
// The reminder of the sales in the hall (remind.ts), in the browser. The worker asks the Raynlens server for the sales to
// come, every quarter of an hour and as each one starts: the same question from everyone, which says nothing of the reader. A
// sale that starts shows a notification; a click on it opens its house's site, which never opens by itself. It goes once the
// extension follows that hall in one of the reader's tabs. The panel turns the reminder off.

import { readLang, REMIND_OFF_KEY, SALES_KEY, TOLD_KEY } from './keep';
import { clearNotes, keepRoom, oneByOne, openTab, showNote, WAY } from './notes';
import { dueOf, isOn, LOOK_MS, nextLook, nextSale, noteOf, saleKey, salesOf, toldWith, type HallHouse, type HallSaleAhead, type Told } from './remind';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

const ALARM = 'rl.remind';
/** A notification's name: this, then its sale's key ("rl.sale.mh-901"), or "rl.sale.mh-sample" for the panel's example. */
const NOTE = 'rl.sale.';
const SAMPLE = 'sample';
const houseOf = (note: string): HallHouse | null => (note.startsWith(`${NOTE}mh-`) ? 'mh' : note.startsWith(`${NOTE}aq-`) ? 'aq' : null);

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
  await showNote(`${NOTE}${sample ? `${sale.house}-${SAMPLE}` : saleKey(sale)}`, { title, message, buttons: [button] }, sample);
}

/** Takes away the sales' notifications that `gone` names. */
const untell = (gone: (note: string) => boolean) => clearNotes((id) => houseOf(id) !== null && !id.endsWith(`-${SAMPLE}`) && gone(id));
/** Those of a house's sales: its hall is followed, or another notification says more (passer.ts). */
export const forgetSales = (house: HallHouse) => untell((id) => houseOf(id) === house);

/** One look at the sales. Also asked for once a calendar has announced new ones. */
export const remind = oneByOne(async () => {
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
});

/** The reader goes to the sale: its house's site opens in a new tab, in front. */
async function go(note: string): Promise<void> {
  const house = houseOf(note);
  if (!house) return;
  void chrome.notifications.clear(note);
  await openTab(WAY[house]);
}

/** This tab follows a sale of this house, these lanes of it, in its live room: no need to be told of it any more, and the alert of
 *  the cars followed leads to it. The browser leaves the tab alone: put to sleep to save memory, it would stop following the hall. */
export function followed(house: HallHouse, lanes: (string | null)[], tabId: number): void {
  void forgetSales(house).catch(() => {});
  void keepRoom(house, lanes, tabId).catch(() => {});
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
