/// <reference types="chrome" />
// What the extension's two alerts of the sales in the hall (reminder.ts: a sale starts; passer.ts: a car followed is about to come up) and
// the rooms that open by themselves (opener.ts) share in the browser: their looks at the server, their notifications, and what a click
// on one opens.

import { isAqUrl } from './aq';
import { isCpUrl } from './cp';
import { gcRoomOf, isGcUrl } from './gc';
import { readSession, ROOMS_KEY, SALES_KEY } from './keep';
import { isMhUrl } from './mh';
import { aheadOf, type Ahead } from './passing';
import { saleKey, salesOf, type HallHouse } from './remind';
import { wayTo } from './way';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** `look`, once at a time; asked for meanwhile, once more after it. */
export function oneByOne(look: () => Promise<void>): () => Promise<void> {
  let looking = false;
  let again = false;
  return async function run() {
    again = looking;
    if (looking) return;
    looking = true;
    await look().catch(() => {});
    looking = false;
    if (again) await run();
  };
}

/** The sales in the hall as the server lists them now; null when it does not answer. */
export async function readSales(ms = 10_000): Promise<unknown[] | null> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/sales`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: keyHeaders(),
      signal: AbortSignal.timeout(ms),
    });
    const { sales } = res.ok ? ((await res.json()) as { sales?: unknown }) : {};
    return Array.isArray(sales) ? sales : null;
  } catch {
    return null;
  }
}

/** The halls under way, as the server says it now: the cars about to come up, with their max bids when the account's plan shows them, and
 *  the rooms nobody has open. Null when it does not answer. */
export async function readHalls(): Promise<Ahead | null> {
  try {
    const token = await readSession();
    const res = await fetch(`${EXTENSION_SERVER}api/passing`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? aheadOf(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Shows a notification; anew when it is there already, as some systems change the text of one without a word. It waits for the
 *  reader, who may be away from the screen; an example goes by itself (`brief`). */
export async function showNote(id: string, note: { title: string; message: string; buttons: string[] }, brief = false): Promise<void> {
  await chrome.notifications.clear(id);
  await chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/128.png'),
    title: note.title,
    message: note.message,
    buttons: note.buttons.map((title) => ({ title })),
    requireInteraction: !brief,
  });
}

/** Takes away the notifications that `gone` names. */
export async function clearNotes(gone: (id: string) => boolean): Promise<void> {
  const shown = Object.keys(await chrome.notifications.getAll());
  await Promise.all(shown.filter(gone).map((id) => chrome.notifications.clear(id)));
}

/** A new tab, in front. */
export async function openTab(url: string): Promise<void> {
  const tab = await chrome.tabs.create({ url }).catch(() => null);
  // The browser may have no window open.
  if (tab?.windowId === undefined) await chrome.windows.create({ url, focused: true });
  else await chrome.windows.update(tab.windowId, { focused: true });
}

/** The houses whose live sales the reader's tabs follow: those that sell in a hall, and Copart, which sells online car after car. */
export type LiveHouse = HallHouse | 'cp';
const IS_ON: Record<LiveHouse, (url: string | undefined) => boolean> = { mh: isMhUrl, aq: isAqUrl, cp: isCpUrl, gc: isGcUrl };

/** The tab that last followed each block, and when: by its house, and its lane ("mh", "aq-b"). */
type Rooms = Record<string, { tab: number; at: number }>;
const roomKey = (house: LiveHouse, lane: string | null) => (lane === null ? house : `${house}-${lane}`);
/** A tab silent for longer may show another page of the house by now. */
const ROOM_MS = 30 * 60_000;
/** The same tab is written down again after this long. */
const AGAIN_MS = 60_000;

async function readRooms(): Promise<Rooms> {
  const { [ROOMS_KEY]: rooms } = await chrome.storage.session.get(ROOMS_KEY);
  return (rooms ?? {}) as Rooms;
}

/** This tab follows these lanes of a house's live sale now. */
export async function keepRoom(house: LiveHouse, lanes: (string | null)[], tab: number): Promise<void> {
  const rooms = await readRooms();
  const at = Date.now();
  const news = lanes.map((lane) => roomKey(house, lane)).filter((key) => rooms[key]?.tab !== tab || at - rooms[key].at >= AGAIN_MS);
  if (news.length) await chrome.storage.session.set({ [ROOMS_KEY]: { ...rooms, ...Object.fromEntries(news.map((key) => [key, { tab, at }])) } });
}

/** The reader's tab that follows this block, or any block of the house when no lane is named, the last one heard of; null without
 *  one. */
export async function roomTab(house: LiveHouse, lane: string | null): Promise<chrome.tabs.Tab | null> {
  const rooms = await readRooms();
  const its = lane === null ? Object.keys(rooms).filter((key) => key === house || key.startsWith(`${house}-`)) : [roomKey(house, lane)];
  const room = its.flatMap((key) => rooms[key] ?? []).sort((a, b) => b.at - a.at)[0];
  if (!room || Date.now() - room.at >= ROOM_MS) return null;
  const tab = await chrome.tabs.get(room.tab).catch(() => null);
  return tab && IS_ON[house](tab.url) ? tab : null;
}

/** A room open says which car is on the block now and then, even while nothing moves (hall.ts): silent for longer, it is closed. */
const NOW_MS = 3 * 60_000;

/** The blocks this browser's tabs follow at this moment. */
export async function roomsNow(): Promise<{ house: LiveHouse; lane: string | null }[]> {
  const rooms = await readRooms();
  const heard = Object.keys(rooms).filter((key) => Date.now() - rooms[key]!.at < NOW_MS);
  const open = await Promise.all(
    heard.sort().map(async (key) => {
      const [house, lane] = key.split('-') as [LiveHouse, string?];
      return (await roomTab(house, lane ?? null)) ? [{ house, lane: lane ?? null }] : [];
    }),
  );
  return open.flat();
}

/** So long to answer a reader's click, at most. */
const CLICK_MS = 3_000;

/** The number of the live room of a sale of Al Qaryah ("aq-20270114"), as last listed, else as the server says it now: null when it is
 *  not known. That of one of Gulf Cars Auction's is the sale's own. Of a sale of Marhaba's or Copart's, there is none to know (way.ts). */
export async function roomOf(sale: string): Promise<string | null> {
  if (!sale.startsWith('aq-')) return gcRoomOf(sale);
  const among = (sales: unknown) => salesOf(sales).find((s) => saleKey(s) === sale)?.room ?? null;
  const { [SALES_KEY]: kept } = await chrome.storage.local.get(SALES_KEY);
  return among(kept) ?? among(await readSales(CLICK_MS));
}

/** Shows the live room of a sale, on the lane named: in the tab that follows it, else on its house's site, in a new one. */
export async function openRoom(house: LiveHouse, sale: string, lane: string | null): Promise<void> {
  const tab = await roomTab(house, lane);
  if (tab?.id === undefined) return openTab(wayTo(house, await roomOf(sale), lane));
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}
