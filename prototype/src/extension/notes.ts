/// <reference types="chrome" />
// What the extension's two alerts of the sales in the hall share in the browser (reminder.ts: a sale starts; passer.ts: a car
// followed is about to come up): their looks at the server, their notifications, and what a click on one opens.

import { AQ_AUCTIONS, isAqUrl } from './aq';
import { ROOMS_KEY } from './keep';
import { isMhUrl, MH_ROOM } from './mh';
import type { HallHouse } from './remind';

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

/** The way to a house's live room: Marhaba's own; at Al Qaryah, whose room has no address known in advance, the page of its
 *  auctions, whose menu leads there. */
export const WAY: Record<HallHouse, string> = { mh: MH_ROOM, aq: AQ_AUCTIONS };
const IS_ON: Record<HallHouse, (url: string | undefined) => boolean> = { mh: isMhUrl, aq: isAqUrl };

/** The tab that last followed each block, and when: by its house, and its lane ("mh", "aq-b"). */
type Rooms = Record<string, { tab: number; at: number }>;
const roomKey = (house: HallHouse, lane: string | null) => (lane === null ? house : `${house}-${lane}`);
/** A tab silent for longer may show another page of the house by now. */
const ROOM_MS = 30 * 60_000;
/** The same tab is written down again after this long. */
const AGAIN_MS = 60_000;

async function readRooms(): Promise<Rooms> {
  const { [ROOMS_KEY]: rooms } = await chrome.storage.session.get(ROOMS_KEY);
  return (rooms ?? {}) as Rooms;
}

/** This tab follows these lanes of a house's hall now. */
export async function keepRoom(house: HallHouse, lanes: (string | null)[], tab: number): Promise<void> {
  const rooms = await readRooms();
  const at = Date.now();
  const news = lanes.map((lane) => roomKey(house, lane)).filter((key) => rooms[key]?.tab !== tab || at - rooms[key].at >= AGAIN_MS);
  if (news.length) await chrome.storage.session.set({ [ROOMS_KEY]: { ...rooms, ...Object.fromEntries(news.map((key) => [key, { tab, at }])) } });
}

/** The reader's tab that follows this block, or any block of the house when no lane is named, the last one heard of; null without
 *  one. */
export async function roomTab(house: HallHouse, lane: string | null): Promise<chrome.tabs.Tab | null> {
  const rooms = await readRooms();
  const its = lane === null ? Object.keys(rooms).filter((key) => key === house || key.startsWith(`${house}-`)) : [roomKey(house, lane)];
  const room = its.flatMap((key) => rooms[key] ?? []).sort((a, b) => b.at - a.at)[0];
  if (!room || Date.now() - room.at >= ROOM_MS) return null;
  const tab = await chrome.tabs.get(room.tab).catch(() => null);
  return tab && IS_ON[house](tab.url) ? tab : null;
}

/** Shows a block's live room: in the tab that follows it, else on its house's site, in a new one. */
export async function openRoom(house: HallHouse, lane: string | null): Promise<void> {
  const tab = await roomTab(house, lane);
  if (tab?.id === undefined) return openTab(WAY[house]);
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}
