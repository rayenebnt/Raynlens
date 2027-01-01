/// <reference types="chrome" />
// The extension's service worker. It opens the side panel from the toolbar button, hands the content script the compact
// data of the lots (Emirates Auction's, Marhaba's, Al Wataneya's and Gulf Cars Auction's), and marks the toolbar button with the open lot's
// verdict. The data come from the Raynlens server when the extension was built for one (RAYNLENS_SERVER), its last ones for
// a day while it does not answer (lib/late.ts); without a server, from those the extension carries. On the pages of Al
// Qaryah, PLC Auction and Copart, the server is sent the facts of the cars they show, and says what they are worth (aq-store.ts,
// pl-store.ts, cp-store.ts). As a sale in the hall starts, a notification leads to its live room (reminder.ts); another one says
// when a car the reader follows is about to come up there: the server says which cars are, the same to everyone, and the reader's
// are looked for in its answer here (passer.ts). That is all in anyone's browser.
//
// What feeds the Raynlens site is sent from its team's browsers only, with their code (dev.ts). The server then keeps the cars of Al
// Qaryah, PLC Auction and Copart it is sent, with their photos (Al Qaryah's by their addresses, all those a car's own page gives; the others' as
// small copies, photos.ts). Al Qaryah's list loads its photos one screen at a time: they are looked up by the car's lot number in the data the list came with,
// and nothing else is read there of a car (aq-days.ts photosIn); in anyone's browser, that number alone is, to know whether the cars shown are
// those the page came with (saleOfCards). In a house's live room, it is told which car is on the block, its photo, the highest bid on it, whether
// the hall's light is green, the next ones, the sale's pauses, its end and the number of the room, for its site to follow the hall and
// lead there (hall.ts); in Copart's live sales online, the same of each of their lanes (cp-live.ts); in Gulf Cars Auction's room, which
// it shows to who has an account there, the same but the photo, the cars by their places in the sale. On Marhaba's lists of cars and on the
// pages of its sales, those that show everyone the same, it is told the numbers of the cars and of the sales they show: it reads that
// house by itself, says which of them the site has, and reads at once those that are new (mh.ts); not on the page of one car, nor on
// what is the reader's own there. On the calendars of Al Qaryah and Copart, it is sent the sales they announce, their day, their hour and their
// yard, for its site to show them before it has any of their cars (calendars.ts), and on Al Qaryah's lists of cars the number of each sale's live
// room, with its day, or with the title of the sale shown when the page does not give that day (aq-days.ts). Copart puts its sales on other
// days, and a page of Al Qaryah left open counts the time to its sale more and more slowly: since when a page has shown Copart's calendar, or a
// car in its sale, or was sure of the hour of Al Qaryah's, goes with them, for one left open since before to change nothing (look.ts). On
// dubizzle and YallaMotor, it is sent what the ads of the open page say of their cars (ads.ts), to compare the auctions' cars with them; once
// the reader asks for those missing in one click, the pages open one after the other in tabs of their own (gatherer.ts). And once they ask for
// it, the live rooms of Marhaba, Al Qaryah and Gulf Cars Auction, and the pages of Copart's live sales, one for each lane, open by themselves
// as their sales start, and now and then the calendars of Al Qaryah and Copart, and Al Qaryah's list of cars (opener.ts); so do the pages of
// Al Qaryah's cars still to be read, one after the other, for what is wrong with each (carpager.ts).
//
// Nothing about the reader leaves the browser: neither which lots of the sale they look at, nor the cars they follow, nor anything
// a site's page says of them.

import { EA_PAGES } from './ea';
import { MH_PAGES, mhSiteOf, type MhSite } from './mh';
import { AW_PAGES } from './aw';
import { AQ_PAGES, aqKey, isAqUrl } from './aq';
import { isPlUrl, PL_PAGES } from './pl';
import { CP_PAGES, isCpUrl } from './cp';
import { GC_PAGES } from './gc';
import { AD_PAGES, type AdSeen, type AdsTaken } from './ads';
import * as aqStore from './aq-store';
import * as plStore from './pl-store';
import * as cpStore from './cp-store';
import { sendPhotos } from './photos';
import type { AqRoom } from './aq-days';
import type { AqSeen } from './aq-read';
import type { CalendarSent } from './calendars';
import type { EndSaid, HallBlock } from './hall';
import type { Estimated } from './estimates';
import { liteOf, liteOfLots, markOn, noLots, type Lite } from './lite';
import { askOf, ASK_KEY, isMessage, type CalendarPage, type HallBid, type PageInfo } from './messages';
import { accountNow } from './account-now';
import { devHeaders, feedsHalls, heard, openDevAgain } from './dev';
import { readDev, readSession } from './keep';
import type { LiveHouse } from './remind';
import { followed, remind, startReminder } from './reminder';
import { startPasser } from './passer';
import { carsHeard, readPages, startPager } from './carpager';
import { gather, gathered, startGatherer } from './gatherer';
import { lanesShown, pageRead, reopen, roomHeard, roomQuiet, startOpener } from './opener';
import { laneIn } from '../lib/block';
import { keyOf, type Band } from '../lib/car';
import { isKept } from '../lib/late';
import { EXTENSION_SERVER, keyHeaders, NeedKey, readServer, type Snapshot } from '../lib/snapshot';

// The toolbar button opens the panel beside the page.
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

startReminder();
startPasser();
startGatherer();
startOpener();
startPager();

chrome.runtime.onInstalled.addListener(() => {
  // The pages already open are read now, without a reload: the auction houses', those of dubizzle and YallaMotor, and Raynlens's.
  void runOn([EA_PAGES, ...MH_PAGES, ...AW_PAGES, ...AQ_PAGES, ...PL_PAGES, ...CP_PAGES, ...GC_PAGES], 'content.js');
  // Copart's live sales stand in a frame of its page.
  void runOn(CP_PAGES, 'cp-live.js', true);
  void runOn(AD_PAGES, 'ads-page.js');
  if (EXTENSION_SERVER) void runOn([`${new URL(EXTENSION_SERVER).origin}/*`], 'raynlens-page.js');
});

async function runOn(pages: string[], file: string, allFrames = false) {
  for (const { id } of await chrome.tabs.query({ url: pages })) {
    if (id !== undefined) void chrome.scripting.executeScript({ target: { tabId: id, allFrames }, files: [file] }).catch(() => {});
  }
}

/** The server's lots are read again at most this often; the bids of an open page come from the page itself. */
const FRESH_MS = 60_000;
/** Sooner while it does not answer. */
const DOWN_MS = 20_000;

/**
 * The lots, as the server gives them to the account logged in from the side panel (`token`), or to a visitor. While it does
 * not answer: the last ones it gave, to this worker (`last`) or in the browser's copy, and that they are (Lite.out).
 */
async function readLots(token: string, last: Promise<Lite> | null): Promise<Lite> {
  if (!EXTENSION_SERVER) return liteOf((await (await fetch(chrome.runtime.getURL('data/lots.json'))).json()) as Snapshot);
  const headers = { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  try {
    const { snap, old } = await readServer(headers, !last);
    if (old) return await keepLast({ ...liteOf(snap), out: 'old' }, token);
    return liteOf(token ? await withAccount(snap, headers) : snap);
  } catch (err) {
    if (err instanceof NeedKey) return noLots('key');
    const had = (await last?.catch(() => null)) ?? null;
    const lots = had && (!had.out || had.out === 'old') ? had : await lastKept(token);
    return lots && isKept(Date.parse(lots.at), Date.now()) ? keepLast({ ...lots, out: 'old' }, token) : noLots('none');
  }
}

/** The last lots of a server that stopped answering, for this worker's next start: the browser puts it to sleep meanwhile,
 *  and may have thrown its own copy of the answer away (readServer). */
const LAST_KEY = 'rl.last';
let keptAt = '';
async function keepLast(lots: Lite, token: string): Promise<Lite> {
  if (keptAt !== lots.at) {
    keptAt = lots.at;
    await chrome.storage.session.set({ [LAST_KEY]: { token, lots } }).catch(() => {});
  }
  return lots;
}
async function lastKept(token: string): Promise<Lite | null> {
  const v = ((await chrome.storage.session.get(LAST_KEY).catch(() => ({}))) as Record<string, { token: string; lots: Lite } | undefined>)[LAST_KEY];
  return v?.token === token ? v.lots : null;
}

/** With an account: the car of its free analysis comes whole, and the marks follow the plan the server knows (accountNow). */
async function withAccount(snap: Snapshot, headers: Record<string, string>): Promise<Snapshot> {
  const open = (await accountNow(headers))?.lot;
  return open ? { ...snap, lots: snap.lots.map((l) => (keyOf(l) === keyOf(open) ? open : l)) } : snap;
}

let lite: { until: number; token: string; data: Promise<Lite> } | null = null;
/**
 * The compact data of the lots: from the server when there is one, read again after a minute (sooner when it did not answer)
 * or for another account; else those carried.
 */
async function getLite(): Promise<Lite> {
  const token = EXTENSION_SERVER ? await readSession().catch(() => '') : '';
  const kept = lite?.token === token ? lite : null;
  if (kept && (!EXTENSION_SERVER || Date.now() < kept.until)) return kept.data;
  const mine = { until: Date.now() + FRESH_MS, token, data: readLots(token, kept?.data ?? null) };
  lite = mine;
  const soon = (d?: Lite) => {
    if (!d || d.out) mine.until = Date.now() + DOWN_MS;
  };
  mine.data.then(soon, () => soon());
  return mine.data;
}

/** Sends the server what a page says, for its site; null without the team's code. */
async function feed(path: string, said: unknown): Promise<Response | null> {
  const code = await readDev();
  if (!EXTENSION_SERVER || !code) return null;
  const res = await fetch(`${EXTENSION_SERVER}${path}`, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    headers: { ...keyHeaders(), ...devHeaders(code), 'Content-Type': 'application/json' },
    body: JSON.stringify(said),
    signal: AbortSignal.timeout(10_000),
  });
  return heard(res, code);
}

/** What the server says of a live sale it was told of: of how many it took it, and which hall each block is, null for one of a sale it
 *  does not have. */
interface HallTaken {
  taken: number;
  halls?: ({ sale: number; lane: string | null } | null)[];
}
/** Tells it; null when it did not hear. */
async function hallTold(said: { house: LiveHouse; page: string; room?: string; blocks: HallBlock[]; ended?: EndSaid }): Promise<HallTaken | null> {
  const res = await feed('api/hall', said);
  return res?.ok ? { taken: 0, ...((await res.json().catch(() => ({}))) as Partial<HallTaken>) } : null;
}

/** A live room is open: which car is on each of its blocks, and its highest bid. The server is told of it from the team's browsers,
 *  true once it heard; elsewhere it stays here. A room of a sale the site has is followed from now on. */
async function tellHall(house: LiveHouse, page: string, room: string | undefined, blocks: HallBlock[], tabId: number): Promise<boolean> {
  const said = (await feedsHalls()) ? await hallTold({ house, page, room, blocks }) : { taken: blocks.length };
  if (said?.taken) followed(house, blocks.map((b) => laneIn(b.lane)), tabId);
  if (said?.halls) roomHeard(tabId, said.halls.flatMap((h, i) => (h && blocks[i] ? [{ sale: `${house}-${h.sale}`, lane: h.lane, shows: `${blocks[i].run}:${blocks[i].bid ?? ''}` }] : [])));
  return said !== null;
}

/** A sale of Marhaba's is over, as its page says: the same way, true once the server took it. The sales are then listed without it. */
async function tellEnd(page: string, room: string | undefined, ended: EndSaid): Promise<boolean> {
  if (!(await feedsHalls())) return true;
  const said = await hallTold({ house: 'mh', page, room, blocks: [], ended });
  if (said?.taken) void remind();
  return !!said?.taken;
}

/** Gives the server the sales the calendar of Al Qaryah or of Copart announces; says what became of them. */
async function tellCalendar(calendar: CalendarSent): Promise<CalendarPage['state']> {
  const res = await feed('api/sales', calendar);
  if (res?.ok) void remind();
  return res?.ok ? 'kept' : res?.status === 401 ? 'key' : res?.status === 400 ? 'unread' : 'down';
}

/** Gives it the numbers of the live rooms of Al Qaryah's sales; true once it heard. */
/** What a page of Al Qaryah's says of its cars, for the pages still to be read (carpager.ts): `e`, what the server answered for them. */
const carsSaid = (cars: AqSeen[], { off }: Estimated) => {
  const missing = new Set(off);
  return cars.map(({ lot, url, damage, sale }) => ({ url, damage, undated: !sale && missing.has(aqKey(lot)) }));
};
const tellRooms = async (rooms: AqRoom[]): Promise<boolean> => !!(await feed('api/sales', { rooms }))?.ok;

/** Tells it which cars and which sales a page of Marhaba shows; what the site has of them, or null when it does not say. */
async function mhOnSite(cars: number[], sales: number[]): Promise<MhSite | null> {
  const res = await feed('api/marhaba', { cars, sales });
  return res?.ok ? mhSiteOf(await res.json(), cars.length) : null;
}

/** Gives the server the ads of a page of dubizzle or YallaMotor; what it says of them, or null when it does not answer. */
async function tellAds(ads: AdSeen[]): Promise<AdsTaken | null> {
  const res = await feed('api/listings', { ads });
  return res?.ok ? ((await res.json()) as AdsTaken) : null;
}

/** The last bids seen in the halls, by car, from the server; null when it does not answer. The same question whatever the page
 *  that asks: which car it is of stays here. */
async function hallBids(): Promise<Record<string, HallBid> | null> {
  if (!EXTENSION_SERVER) return null;
  const res = await fetch(`${EXTENSION_SERVER}api/hall`, {
    cache: 'no-store',
    credentials: 'omit',
    headers: keyHeaders(),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok ? ((await res.json()) as { cars: Record<string, HallBid> }).cars : null;
}

chrome.runtime.onMessage.addListener((msg: unknown, sender, reply) => {
  if (!isMessage(msg)) return false;
  const tabId = sender.tab?.id;
  if (msg.type === 'rl:lite') {
    getLite().then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:estimate' && Array.isArray(msg.cars)) {
    const found: Promise<Estimated | null> =
      msg.house === 'pl' ? plStore.estimated(msg.cars) : msg.house === 'cp' ? cpStore.estimated(msg.cars) : aqStore.estimated(msg.cars, msg.again === true);
    found.then(
      async (e) => {
        if (e && !e.out && !msg.house && tabId !== undefined) pageRead(tabId);
        const reading = e && !msg.house && tabId !== undefined ? await carsHeard({ tab: tabId, url: sender.url, cars: carsSaid(msg.cars, e), out: !!e.out }).catch(() => null) : null;
        if (e && !e.out && msg.house === 'cp' && msg.list) void cpStore.noteCpList(msg.list.name, msg.list.lots);
        reply(e && { ...liteOfLots(e.lots, new Date(e.at), e.off), ...(e.pics ? { pics: e.pics } : {}), ...(e.out ? { out: e.out } : {}), ...(reading ? { reading } : {}) });
        if (!msg.house || !e?.wants.length) return;
        const shown = msg.photos ?? {};
        // The car's own page shows its large photo; a list, small ones.
        const own = msg.house === 'cp' ? msg.cars.find((c) => c.page)?.lot : undefined;
        const wanted = e.wants.map((l) => ({ id: l.id, url: shown[(msg.house === 'pl' ? l.ref : null) ?? String(l.id)] ?? '', listed: msg.house === 'cp' && l.id !== own }));
        sendPhotos(msg.house, wanted.filter((p) => p.url));
      },
      () => reply(null),
    );
    return true;
  }
  if (msg.type === 'rl:hall' && tabId !== undefined && Array.isArray(msg.blocks)) {
    tellHall(msg.house, msg.page, msg.room, msg.blocks, tabId).then(reply, () => reply(false));
    return true;
  }
  if (msg.type === 'rl:hall-end') {
    if (msg.ended === 'all' && tabId !== undefined) roomQuiet(tabId);
    tellEnd(msg.page, msg.room, msg.ended).then(reply, () => reply(false));
    return true;
  }
  if (msg.type === 'rl:rooms' && Array.isArray(msg.rooms)) {
    tellRooms(msg.rooms).then(reply, () => reply(false));
    return true;
  }
  if (msg.type === 'rl:calendar' && Array.isArray(msg.calendar?.sales)) {
    tellCalendar(msg.calendar).then(
      (state) => {
        if (state === 'kept' && tabId !== undefined) pageRead(tabId);
        reply(state);
      },
      () => reply('down'),
    );
    return true;
  }
  if (msg.type === 'rl:marhaba' && Array.isArray(msg.cars) && Array.isArray(msg.sales)) {
    mhOnSite(msg.cars, msg.sales).then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:ads' && Array.isArray(msg.ads)) {
    tellAds(msg.ads).then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:team' && msg.team && EXTENSION_SERVER && sender.url?.startsWith(EXTENSION_SERVER)) {
    openDevAgain(msg.team).then(reply, () => reply('down'));
    return true;
  }
  if (msg.type === 'rl:hall-bids') {
    hallBids().then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:wake' && tabId !== undefined) {
    // Under the half minute after which the browser puts an idle worker to sleep.
    setTimeout(() => reply(true), Math.min(Math.max(0, Number(msg.ms) || 0), 25_000));
    return true;
  }
  if (msg.type === 'rl:open-panel' && tabId !== undefined) {
    // What the panel shows as it opens (the form of a car won, « Mes achats »): left in the session, which it reads. Kept
    // a little while should the panel not open now: opened by hand, it shows it then.
    const ask = askOf({ ...msg.ask, at: Date.now() });
    if (ask) void chrome.storage.session.set({ [ASK_KEY]: ask }).catch(() => {});
    // Called at once, while the click that asked for it still counts as the reader's.
    try {
      chrome.sidePanel.open({ tabId }).then(
        () => reply(true),
        () => reply(false),
      );
    } catch {
      reply(false);
    }
    return true;
  }
  if (msg.type === 'rl:lanes' && Array.isArray(msg.lanes) && tabId !== undefined) lanesShown(tabId, msg.lanes);
  if (msg.type === 'rl:reopen' && typeof msg.sale === 'string') reopen(msg.sale);
  if (msg.type === 'rl:pages') readPages(msg.on === true);
  if (msg.type === 'rl:gather') gather(msg.on === true, msg.all === true, typeof msg.window === 'number' ? msg.window : undefined);
  if (msg.type === 'rl:page' && msg.page && tabId !== undefined) {
    if (msg.page.kind === 'ads') gathered(tabId, msg.page);
    void showOnButton(tabId, msg.page);
  }
  return false;
});

const COLOR: Record<Band, string> = { good: '#45e0a0', fair: '#f08c2b', risky: '#e5484d', none: '#8e9bb0' };

/** The verdict's shape, as everywhere in Raynlens: ▲ a good deal, ◆ fair, ▼ risky. */
const SHAPE: Record<Exclude<Band, 'none'>, string> = { good: '\u25b2', fair: '\u25c6', risky: '\u25bc' };

/** What the server already said of the cars of a page of Al Qaryah, PLC Auction or Copart. */
const knownOf = async (page: PageInfo, store: typeof aqStore | typeof plStore | typeof cpStore): Promise<Lite> =>
  liteOfLots(await store.known(page.kind === 'lot' ? [page.id] : 'lots' in page ? page.lots.map((l) => l.id) : []));

/** On a lot's page, its verdict on the toolbar button, by its shape and colour; on a list, a sale's page or its live room,
 *  how many good deals it shows. */
async function showOnButton(tabId: number, page: PageInfo) {
  const store = isAqUrl(page.url) ? aqStore : isPlUrl(page.url) ? plStore : isCpUrl(page.url) ? cpStore : null;
  const data = page.kind === 'ads' ? null : await (store ? knownOf(page, store) : getLite()).catch(() => null);
  let text = '';
  let band: Band = 'none';
  if (data && page.kind === 'lot') {
    const lot = data.lots[page.id];
    if (lot) {
      const mark = markOn(data, lot, page.bid);
      // No price yet: none to judge, the max bid is the verdict, in the panel.
      text = mark.band === 'none' || mark.noBid ? '–' : SHAPE[mark.band];
      band = mark.noBid ? 'none' : mark.band;
    }
  } else if (data && (page.kind === 'list' || page.kind === 'sale' || page.kind === 'room')) {
    const good = page.lots.filter(({ id, bid }) => {
      const lot = data.lots[id];
      const mark = lot ? markOn(data, lot, bid) : null;
      return mark !== null && mark.band === 'good' && !mark.noBid;
    }).length;
    if (good) {
      text = String(good);
      band = 'good';
    }
  }
  await chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  await chrome.action.setBadgeBackgroundColor({ tabId, color: COLOR[band] }).catch(() => {});
  await chrome.action.setBadgeTextColor({ tabId, color: '#0a0f16' }).catch(() => {});
}
