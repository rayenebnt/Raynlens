/// <reference types="chrome" />
// On the page of Copart's live sales, which stands in a frame of its site: the car on the block of each lane, the bid on it and the cars to
// come (cp-room.ts), for the side panel, which follows the sale by itself, and for the worker, which tells the Raynlens server of it from the
// team's browsers only (background.ts tellHall); and which lanes it has, for the pages this browser opens by itself (opener.ts). The facts of the cars go the way those of Copart's other pages do (content.ts askWorth): the
// server says what those on the blocks are worth, and is given all of them by the team, with the address of their photo, for its site to have
// the whole sale in its order.
//
// It only reads: it draws nothing there, clicks nothing, and looks at nothing of the visitor (cp-room.ts). In the page around the frame,
// content.ts leaves the word to this script.

import { CP_JOIN, cpKey, isCpLive } from './cp';
import type { CpSeen } from './cp-read';
import { readCpCars, readCpLive } from './cp-room';
import { hallTeller } from './hall';
import { devIn, HALLS_OFF_KEY, readDev } from './keep';
import type { Lite } from './lite';
import { isMessage, type Message, type PageInfo } from './messages';
import { alive, token } from './own';
import type { Room } from './room';
import { EXTENSION_SERVER } from '../lib/snapshot';

/** The team's code is in this browser: the sale feeds the Raynlens site (dev.ts). Only whether it is there matters here. */
let team = false;

// ---------------------------------------------------------------- the cars

/** The cars the server was given, by their lot number, with what it was told of each. */
const given = new Map<number, string>();
/** One question at a time; after no answer, the next one waits. */
let asking = false;
let notBefore = 0;
const RETRY_MS = 30_000;
/** The cars to come are read this often while the server lacks some of them, a group at a time; else for their bids, which move until their
 *  turn. */
let listed = 0;
const GROUP = 150;
const GROUP_MS = 5_000;
const MOVES_MS = 60_000;

/** Gives the server the cars it does not have as the page shows them: those on the blocks at once; from the team, those to come too. */
function giveCars(rooms: Room[], now: number) {
  if (!EXTENSION_SERVER || asking) return;
  if (now < notBefore) return lookAgain(notBefore - now);
  const lacks = rooms.some((r) => r.next.some((lot) => !given.has(lot)));
  const all = team && now - listed >= (lacks ? GROUP_MS : MOVES_MS);
  if (all) listed = now;
  const news = new Map<number, { seen: CpSeen; facts: string; picture: string | null }>();
  for (const { seen, picture } of readCpCars(document, !all)) {
    const facts = JSON.stringify(seen);
    if (!news.has(seen.lot) && given.get(seen.lot) !== facts) news.set(seen.lot, { seen, facts, picture });
  }
  const some = [...news].slice(0, GROUP);
  if (!some.length) return;
  const photos = Object.fromEntries(some.flatMap(([lot, { picture }]) => (picture && team ? [[String(lot), picture]] : [])));
  const ask: Message = { type: 'rl:estimate', house: 'cp', cars: some.map(([, c]) => c.seen), photos };
  asking = true;
  void (chrome.runtime.sendMessage(ask).catch(() => null) as Promise<Lite | null>).then((d) => {
    asking = false;
    if (!d || d.out) notBefore = Date.now() + RETRY_MS;
    else for (const [lot, { facts }] of some) given.set(lot, facts);
    // The toolbar button and the side panel hear of the page again: they now know its cars.
    sent = '';
    if (alive()) scan();
  });
}

// ---------------------------------------------------------------- the blocks

const teller = hallTeller();
/** The site shows a car once the server has it: the block waits for that, this long at most. */
const GIVEN_MS = 10_000;
/** Since when each lane shows its car. */
const since = new Map<string, { lot: number | null; at: number }>();

/** The lanes to tell of now. */
function readyOf(rooms: Room[], now: number): Room[] {
  return rooms.filter(({ lane, lot }) => {
    const was = since.get(lane ?? '');
    const at = was && was.lot === lot ? was.at : now;
    since.set(lane ?? '', { lot, at });
    if (!team || lot === null || given.has(lot) || now - at >= GIVEN_MS) return true;
    lookAgain(at + GIVEN_MS - now);
    return false;
  });
}

/** The car on each block and its bid, for the worker: as content.ts tells it of a hall. */
function tellSale(rooms: Room[]) {
  if (!EXTENSION_SERVER) return;
  const { tell, again } = teller.look(rooms);
  if (again !== null) lookAgain(again);
  if (!tell) return;
  const news: Message = { type: 'rl:hall', house: 'cp', page: token, blocks: tell };
  const missed = () => lookAgain(teller.missed() + 50);
  try {
    void (chrome.runtime.sendMessage(news) as Promise<unknown>).then((heard) => (heard === true ? teller.heard() : missed()), missed);
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

// ---------------------------------------------------------------- the page

/** What it shows, as the panel and the toolbar button last heard of it. Its address is that of the page around: its own says nothing. */
let page: PageInfo | null = null;
let sent = '';
let looked = 0;
let pending = 0;
let againAt = 0;

/** Looks at the page again in this long, unless it is to be sooner already: by the worker's timers in a tab that is not in view, whose own the
 *  browser holds back (content.ts). */
function lookAgain(ms: number) {
  const now = Date.now();
  if (againAt > now && againAt <= now + ms) return;
  const at = now + ms;
  againAt = at;
  const due = () => {
    if (againAt !== at) return;
    againAt = 0;
    scan();
  };
  const here = () => void window.setTimeout(due, Math.max(0, at - Date.now()));
  if (!document.hidden) return here();
  const wake: Message = { type: 'rl:wake', ms };
  try {
    void (chrome.runtime.sendMessage(wake) as Promise<unknown>).then(due, here);
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

/** The lanes it has, as the worker last heard of them: a tab it opened for one that never shows is closed (opener.ts). */
let has = '';
function tellLanes(letters: string[]) {
  const is = letters.join('');
  if (!team || is === has) return;
  has = is;
  const news: Message = { type: 'rl:lanes', lanes: letters };
  try {
    chrome.runtime.sendMessage(news).catch(() => (has = ''));
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

function scan() {
  const now = (looked = Date.now());
  if (!alive()) return stop();
  const { lanes, abroad, letters, translated, rooms } = readCpLive(document);
  tellLanes(letters);
  if (!translated) {
    giveCars(rooms, now);
    tellSale(readyOf(rooms, now));
  }
  // Before its visitor joins a lane, it shows none: the page around it is then what it is.
  if (!lanes && !page) return;
  const lots = rooms.flatMap((r) => (r.lot === null ? [] : [{ id: cpKey(r.lot), bid: r.amount }]));
  page = !lanes ? { kind: 'other', url: CP_JOIN } : abroad ? { kind: 'other', url: CP_JOIN, abroad: true } : { kind: 'room', url: CP_JOIN, rooms, translated, lots };
  const says = JSON.stringify(page);
  if (says === sent) return;
  sent = says;
  const news: Message = { type: 'rl:page', page };
  try {
    chrome.runtime.sendMessage(news).catch(() => {});
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

const schedule = () => {
  pending ||= window.setTimeout(() => {
    pending = 0;
    scan();
  }, 250);
};

/** The page moves: soon; in a tab that is not in view, at once, or a second after the last look. */
const observer = new MutationObserver(() => {
  if (!document.hidden) return schedule();
  const ago = Date.now() - looked;
  if (ago >= 1_000) scan();
  else lookAgain(1_000 - ago);
});
/** Time passing alone: a change that was missed, cars that wait for their group. */
let tick = 0;

function onStorage(changes: Record<string, chrome.storage.StorageChange>, area: string) {
  if (area !== 'local') return;
  const is = devIn(changes);
  if (is === null && !(HALLS_OFF_KEY in changes)) return;
  // The code was typed in the panel, or taken away: the cars are now kept for the site, or no longer.
  if (is !== null && is !== team) {
    team = is;
    given.clear();
    listed = notBefore = 0;
  }
  teller.anew();
  schedule();
}

function onMessage(msg: unknown, _sender: chrome.runtime.MessageSender, reply: (r: unknown) => void) {
  // The side panel asks what the page shows.
  if (isMessage(msg) && msg.type === 'rl:page' && !msg.page && page) reply(page);
  return false;
}

function stop() {
  observer.disconnect();
  document.removeEventListener('visibilitychange', schedule);
  window.clearInterval(tick);
  window.clearTimeout(pending);
  try {
    chrome.storage.onChanged.removeListener(onStorage);
    chrome.runtime.onMessage.removeListener(onMessage);
  } catch {
    // The extension is gone: nothing to remove.
  }
}

async function start() {
  team = (await readDev()) !== '';
  if (!alive()) return;
  chrome.storage.onChanged.addListener(onStorage);
  chrome.runtime.onMessage.addListener(onMessage);
  // What the page lays over a lane is there from the start, hidden.
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', schedule);
  tick = window.setInterval(schedule, GROUP_MS);
  scan();
}

if (isCpLive(location.href)) void start();
