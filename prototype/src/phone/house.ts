// The iPhone's script on a page of Al Qaryah, PLC Auction, Copart, Marhaba or Gulf Cars Auction. The cars the page shows are read as the
// extension reads them (../extension/look.ts) and sent to the Raynlens site with the team's code: those new to it, and those that changed; then
// the photos it lacks (pictures.ts). In the live room of a sale, what happens on its blocks goes too (live.ts). At Marhaba and at Gulf Cars
// Auction, it is that alone: the server reads their cars by itself. The bar (bar.ts) says how it goes. As in the extension, nothing is clicked
// nor opened in the reader's place, and nothing of the reader's own is read nor sent.

import { AQ_CARS, aqRoomOf, isAqList, isAqRoom, isAqUrl, MOST_CARS } from '../extension/aq';
import { roomsIn } from '../extension/aq-days';
import { hasAqRoom, isAqTranslated, readAqRooms, readAqSheets } from '../extension/aq-room';
import { cardsOf, groupsOf, isSettled, passStrip } from '../extension/aq-strip';
import { aheadIn, calendarOn, readCalendar, toSend } from '../extension/calendars';
import type { PhotoHouse } from '../extension/copy';
import { CP_CARS, CP_FRAME, CP_MOST, cpListOf, cpListsOf, isCpJoin, isCpLive, isCpPhoto, withCpList, type CpLists } from '../extension/cp';
import { readCpCars, readCpLive, type CpLiveCar } from '../extension/cp-room';
import { gcSaleOf, isGcSignIn, isGcUrl } from '../extension/gc';
import { gcRooms, isGcOver, isGcTranslated } from '../extension/gc-room';
import { aqData, aqLooks, cpLooks, plLooks } from '../extension/look';
import { isMhRoom, isMhUrl, mhRoomOf } from '../extension/mh';
import { isMhTranslated, mhEndSaid, mhRooms } from '../extension/mh-room';
import { isPlPhoto, isPlUrl, PL_MOST, plRef } from '../extension/pl';
import { wayTo } from '../extension/way';
import { REPAIRS_PARAM } from '../lib/repair-ops';
import { awake, isAwake, onAwake } from './awake';
import { createBar } from './bar';
import { keep, kept } from './gm';
import { follow, frameSaid, keepOn, leaveWord, lightAgain, withScreen, type FrameSaid, type Live, type LiveSays } from './live';
import { sendPhoto, type Went } from './pictures';
import { code, gone, isLong, letGo, out, readCode, restNow, team, tell } from './tell';
import { PHONE_VERSION, SITE } from './version';
import { words, type Words } from './words';

type House = 'aq' | 'pl' | 'cp' | 'mh' | 'gc';

/** A car as the page shows it. */
interface Car {
  /** Its lot number; at PLC Auction, its name there (plRef). */
  name: string;
  seen: object;
  /** The same as text: what the site took of it does not go twice. */
  facts: string;
  /** Where the page shows its photo from. */
  photo: string | null;
  /** It is the small one of a list. */
  small: boolean;
}
interface Page {
  /** The page's own car first; each once. */
  cars: Car[];
  /** Copart's: the lots of all its rows, how many the whole list counts, where its other pages are picked, and whether it is in a language not read. */
  lots: number[];
  total: number | null;
  foot: Element | null;
  unread: boolean;
  /** The live sale it shows. */
  live: Live | null;
}

/** What the site said of a car. */
interface OnSite {
  /** The facts it took. */
  facts: string;
  /** Its number there; null when it is no car. */
  id: number | null;
  on: boolean;
  /** Its sale has no date yet: the site has nowhere to show it. */
  undated: boolean;
  /** The site has no photo of it, or a smaller one. */
  lacks: boolean;
}
interface Answer {
  lots?: { id: number; ref?: string; undated?: true }[];
  site?: number[];
  /** Al Qaryah's: those it has a photo of. The other two houses': those it wants one of. */
  photos?: number[];
  wants?: number[];
}

/** As many cars as the server takes at once. */
const AT_ONCE = 150;
/** The page is looked at a moment after it opened, then after each change, no more often than this. */
const FIRST_MS = 800;
const LOOK_MS = 600;
/** A live sale's sooner; and this often while nothing changes. */
const LIVE_MS = 250;
const TICK_MS = 5_000;
/** The cars to come of Copart's live sale are read this often while the site lacks some of them; else for their bids, which move until their
 *  turn (../extension/cp-live.ts). */
const LACKS_MS = 5_000;
const COMING_MS = 60_000;
/** What its frame has to say is looked at this often; past so long without a word, the script is not allowed there. */
const FRAME_LOOK_MS = 2_000;
const FRAME_MS = 12_000;
/** What only moves, a bid or a photo that came, goes no more often than this. */
const MOVES_MS = { aq: 3_000, pl: 5_000, cp: 5_000, mh: 5_000, gc: 5_000 } as const;
/** A list that shows no car in so long shows none Raynlens can read. */
const NONE_MS = 8_000;
/** A calendar that reads the same for so long is all there. */
const STEADY_MS = 1_500;

let house: House = 'aq';
let look: () => Page;
let page: Page;
/** The address of the page looked at, and since when, ms. */
let here = '';
let since = 0;
/** Another sale may have been picked in Al Qaryah's list (../extension/look.ts). */
let picked = false;
const site = new Map<string, OnSite>();
let my: Words;
let bar: ReturnType<typeof createBar>;
/** This page stands in a frame of another. */
const framed = window.top !== window.self;

// ---------------------------------------------------------------- reading the page

const pageOf = (cars: Omit<Car, 'facts'>[], rest: Partial<Page> = {}): Page => {
  const names = new Set<string>();
  const each = cars.filter(({ name }) => !names.has(name) && names.add(name));
  return { lots: [], total: null, foot: null, unread: false, live: null, ...rest, cars: each.map((c) => ({ ...c, facts: JSON.stringify(c.seen) })) };
};

/** The photos of Al Qaryah's cards, each with its car: the site loads them as they come into view. */
let images = new Map<HTMLImageElement, string>();

/** The browser translates the page, as Chrome's does; Safari's leaves no such mark. */
const isTranslated = (): boolean => /\btranslated-(?:ltr|rtl)\b/.test(document.documentElement.className);

/** What most live rooms are. */
const ROOM = { empty: false, abroad: false, ended: null, room: null } as const;

const LOOKS: Record<House, () => () => Page> = {
  aq() {
    const read = aqLooks(
      () => picked,
      (lot) => !!site.get(String(lot))?.lacks,
      // This script is the team's alone.
      () => true,
    );
    return () => {
      const inRoom = isAqRoom(location.href) || hasAqRoom(document);
      const { car, cards, bare } = read();
      // On the house's list, a card shows the photo its data name: none will come for a car without one.
      const shown = isAqList(location.href) ? cards.filter((c) => !bare.has(c.seen.lot)) : cards;
      images = new Map(shown.map((c) => [c.photo, String(c.seen.lot)]));
      // The sheets of the cars on the blocks, which say their damage: before what a card says of them.
      const all = [...(car ? [car] : []), ...(inRoom ? readAqSheets(document) : []), ...cards.map((c) => c.seen)].slice(0, MOST_CARS);
      const translated = isTranslated() || isAqTranslated(document);
      return pageOf(
        all.map((seen) => ({ name: String(seen.lot), seen, photo: seen.photo, small: false })),
        { live: inRoom ? { ...ROOM, house: 'aq', rooms: readAqRooms(document), translated, room: aqRoomOf(location.href), since } : null },
      );
    };
  },
  pl() {
    const read = plLooks();
    return () => {
      const { car, picture, cards } = read();
      const all = [...(car ? [{ seen: car, picture }] : []), ...cards].slice(0, PL_MOST);
      return pageOf(all.map(({ seen, picture: at }) => ({ name: plRef(seen), seen, photo: isPlPhoto(at) ? at : null, small: false })));
    };
  },
  cp() {
    if (isCpLive(location.href)) return cpLiveLooks();
    const read = cpLooks();
    return () => {
      const { car, picture, cards, lots, total, foot, unread } = read();
      const all = [...(car ? [{ seen: car, picture }] : []), ...cards].slice(0, CP_MOST);
      return pageOf(
        all.map(({ seen, picture: at }) => ({ name: String(seen.lot), seen, photo: isCpPhoto(at) ? at : null, small: seen !== car })),
        { lots, total, foot, unread },
      );
    };
  },
  mh() {
    const read = mhRooms();
    return () => {
      if (!isMhRoom(location.href)) return pageOf([]);
      const rooms = read();
      const translated = isTranslated() || isMhTranslated(document);
      const abroad = rooms.length > 0 && rooms.every((r) => r.aed === false);
      return pageOf([], { live: { ...ROOM, house: 'mh', rooms, translated, abroad, ended: rooms.length ? null : mhEndSaid(), room: mhRoomOf(location.href), since } });
    };
  },
  gc() {
    const read = gcRooms();
    return () => {
      const sale = gcSaleOf(location.href);
      if (sale === null) return pageOf([]);
      asked = String(sale);
      const translated = isTranslated() || isGcTranslated(document);
      return pageOf([], { live: { ...ROOM, house: 'gc', rooms: read(), translated, ended: isGcOver(document) ? 'room' : null, room: asked, since } });
    };
  },
};

/** The sale whose room was asked for at Gulf Cars Auction, which sends who is not signed in to its sign-in page, then to its first one: the bar
 *  gives the way back. */
let asked: string | null = null;
/** The address this page was opened at: it may have been left before the script was there. */
const openedAt = (): string | undefined => performance.getEntriesByType('navigation')[0]?.name;

/** Copart's live page: the cars on the blocks at each look, those to come now and then. */
function cpLiveLooks(): () => Page {
  let coming: CpLiveCar[] = [];
  let listed = 0;
  return () => {
    const now = Date.now();
    const { lanes, abroad, translated, rooms } = readCpLive(document);
    const lacks = rooms.some((r) => r.next.some((lot) => !site.has(String(lot))));
    if (now - listed >= (lacks ? LACKS_MS : COMING_MS)) {
      listed = now;
      coming = readCpCars(document, false);
    }
    const on = readCpCars(document, true);
    return pageOf(
      [...on, ...coming].map((c) => ({ name: String(c.seen.lot), seen: c.seen, photo: isCpPhoto(c.picture) ? c.picture : null, small: !on.includes(c) })),
      { live: { ...ROOM, house: 'cp', rooms, translated, abroad, empty: !lanes, since } },
    );
  };
}

/** The page is one of those the Raynlens site sends the team to: a list of cars in the Emirates. */
const isList = (): boolean =>
  house === 'aq' ? isAqList(location.href) : house === 'cp' ? cpListOf(location.href) !== null : house === 'pl' && /\/from-ae(?:\/|$)/.test(location.pathname);

// ---------------------------------------------------------------- telling the site

/** Nothing that can wait is sent before this, ms. */
let next = 0;

/** Tells the site this of the page's cars or sales: what only moves waits after it, and all of it once it did not get there. */
async function send<Answered extends object>(path: string, body: unknown): Promise<Answered | null> {
  const said = await tell<Answered>(path, body);
  next = Date.now() + (restNow() || MOVES_MS[house]);
  return said;
}

const hall = follow(soon);

let asking = false;
/** Sends the cars the site has not taken as they are now. */
async function sendCars(): Promise<void> {
  const due = page.cars.filter((c) => site.get(c.name)?.facts !== c.facts);
  if (!due.length || !code || asking || out === 'old') return;
  // A car new to the page goes at once.
  const wait = out || due.every((c) => site.has(c.name)) ? next - Date.now() : 0;
  if (wait > 0) return soon(wait);
  const some = due.slice(0, AT_ONCE);
  asking = true;
  const said = await send<Answer>(`estimate?${REPAIRS_PARAM}&brief`, { ...(house === 'aq' ? {} : { house }), ...(house === 'cp' && { now: Date.now() }), cars: some.map((c) => c.seen) });
  asking = false;
  if (said) {
    // Now that it has them, it may know the sale under way.
    if (hall.lost()) hall.anew();
    const lots = new Map((said.lots ?? []).map((l) => [l.ref ?? String(l.id), l]));
    for (const { name, facts } of some) {
      const lot = lots.get(name);
      const id = lot?.id ?? null;
      site.set(name, {
        facts,
        id,
        on: id !== null && !lot?.undated && !!said.site?.includes(id),
        undated: !!lot?.undated,
        lacks: id !== null && (said.photos ? !said.photos.includes(id) : !!said.wants?.includes(id)),
      });
    }
  }
  soon(0);
}

/** The numbers of Al Qaryah's live rooms, which its lists give before each sale: told once. */
let rooms: ReturnType<typeof roomsIn> | null = null;
async function sendRooms(): Promise<void> {
  rooms ??= roomsIn(aqData());
  if (!rooms.length || !code || out) return;
  const told = rooms;
  rooms = [];
  const heard = await send('sales', { rooms: told });
  // It takes none of them: they are left at that.
  if (!heard && out !== 'old') rooms = told;
  letGo();
}

/** The calendar of the page, as last read: since when it says so, when the page first showed it, how many of its sales are ahead, and what the
 *  site made of it. */
let calendar: { says: string; since: number; shown: number; ahead: number; state: 'new' | 'sent' | 'kept' | 'unread' } | null = null;
/** The page came with the first one it shows. */
let isFirst = true;
async function sendCalendar(of: 'aq' | 'cp'): Promise<void> {
  const now = Date.now();
  const read = readCalendar(of, document, now);
  const says = JSON.stringify(read?.calendar);
  if (!read) calendar = null;
  else if (calendar?.says !== says) {
    // Yesterday's sale, still on the page, goes too: it may run past midnight.
    calendar = { says, since: now, shown: isFirst ? since : now, ahead: aheadIn(read, now), state: 'new' };
    isFirst = false;
  }
  const mine = calendar;
  if (!read || mine?.state !== 'new' || !code) return;
  const wait = Math.max(mine.since + STEADY_MS, out ? next : 0) - now;
  if (wait > 0) return soon(wait);
  mine.state = 'sent';
  const said = await send('sales', toSend(read, mine.shown));
  mine.state = said ? 'kept' : out === 'old' ? 'unread' : 'new';
  letGo();
  soon(0);
}

// ---------------------------------------------------------------- the photos

/** Those on their way, by the car's number on the site, in their order; and those tried on this page. */
const queue = new Map<number, string>();
const tried = new Set<string>();
/** So many did not get there, and why the last one; or the house refuses them all for now. */
let missed = 0;
let lastWent: Went | '' = '';
let shut = false;
let copying = false;
/** How many times the page went out of sight: Safari drops its requests then. */
let hides = 0;

function queuePhotos(): void {
  if (house !== 'cp' && house !== 'pl') return;
  for (const { name, photo, small } of page.cars) {
    const at = site.get(name);
    const once = small ? `${name} small` : name;
    if (!at?.id || !at.lacks || !photo || tried.has(once)) continue;
    tried.add(once);
    queue.set(at.id, photo);
  }
  if (queue.size && !copying) void copyPhotos(house);
}

async function copyPhotos(of: PhotoHouse): Promise<void> {
  copying = true;
  void awake(true, 'photos');
  while (code) {
    const [first] = queue;
    if (!first) break;
    const [id, url] = first;
    const seen = hides;
    const went = await sendPhoto(of, id, url, team());
    if (went !== 'kept' && went !== 'shut' && hides !== seen) continue;
    queue.delete(id);
    if (went === 'kept') {
      for (const at of site.values()) if (at.id === id) at.lacks = false;
    } else if (went === 'shut') {
      shut = true;
      queue.clear();
    } else [missed, lastWent] = [missed + 1, went];
    draw();
  }
  copying = false;
  void awake(false, 'photos');
  draw();
}

/** Going through Al Qaryah's cars, for the site to load the photos of those Raynlens lacks: from the reader's tap to theirs, or to the end. */
let run: { stop: boolean } | null = null;
const isWanted = (img: HTMLImageElement): boolean => {
  const name = images.get(img);
  return name !== undefined && site.get(name)?.lacks !== false;
};

async function addPhotos(): Promise<void> {
  if (run) return;
  const mine = (run = { stop: false });
  const from = location.href;
  void awake(true, 'photos');
  draw();
  await passStrip({ groups: isAqList(from) ? cardsOf : groupsOf, wanted: isWanted, step: draw, stopped: () => mine.stop, left: () => location.href !== from });
  run = null;
  // The last ones go now, without waiting for others.
  if (!out) next = 0;
  void awake(false, 'photos');
  soon(0);
}

// ---------------------------------------------------------------- how much of Copart's list was read

let lists: CpLists = {};
/** The most lots each list was seen to count: a search among them counts fewer. */
const totals = new Map<string, number>();

function keepList(): void {
  const name = house === 'cp' ? cpListOf(location.href) : null;
  if (!name) return;
  totals.set(name, Math.max(totals.get(name) ?? 0, page.total ?? 0));
  // Those the site has not taken yet are still to read.
  if (!code || !page.cars.every((c) => site.has(c.name))) return;
  const all = withCpList(lists, name, page.lots);
  if (all === lists) return;
  lists = all;
  void keep('lists', lists);
}

// ---------------------------------------------------------------- the bar

const inSight = (e: Element): boolean => {
  const { top, bottom } = e.getBoundingClientRect();
  const { offsetTop, height } = window.visualViewport ?? { offsetTop: 0, height: window.innerHeight };
  return top < offsetTop + height && bottom > offsetTop;
};

/** What the frame of Copart's live page last had to say, in the page around it; and since when that frame is there, ms. */
let frame: FrameSaid | null = null;
let frameAt: number | null = null;

function saysNow(): LiveSays | null {
  const { say } = my;
  const { cars, foot } = page;
  const onRaynlens = { text: say('ip.open'), to: `${SITE}#iphone` };
  if (out === 'old') return { text: say('ip.old'), more: say('ip.oldD'), go: onRaynlens };
  if (!code)
    return cars.length || calendar || page.live?.rooms.length ? { text: say(gone ? 'ip.gone' : 'ip.noCode'), more: say(gone ? 'ip.goneD' : 'ip.noCodeD'), go: onRaynlens } : null;
  if (page.unread || page.live?.translated) return { text: say('ip.en'), more: say('ip.enD') };
  if (out) return { text: say(out === 'wait' ? 'ip.wait' : 'ip.down'), more: say(isLong() ? 'ip.allow' : 'ip.again'), ...(page.live && { stay: true }) };
  if (page.live) return hall.says(my, house === 'aq' ? AQ_CARS : house === 'cp' ? CP_CARS : null);
  // Their cars are the server's to read.
  if (house === 'mh') return null;
  if (house === 'gc') {
    const to = asked;
    if (to === null) return null;
    if (isGcSignIn(location.href)) return { text: say('ip.sign'), more: say('ip.signD') };
    return { text: say('ip.away'), go: { text: say('ip.back'), to: () => location.assign(wayTo('gc', to, null)) } };
  }
  if (house === 'cp' && isCpJoin(location.href)) {
    if (frame) return frame.says;
    return frameAt !== null && Date.now() - frameAt >= FRAME_MS ? { text: say('ip.frame'), more: say('ip.frameD') } : null;
  }
  if (calendarOn(location.href)) {
    if (calendar?.state === 'kept') return { text: say('ip.cal', { n: calendar.ahead }), good: true };
    if (calendar?.state === 'unread' || (!calendar && Date.now() >= since + NONE_MS)) return { text: say('ip.calNo') };
    return calendar && { text: say('ip.send') };
  }
  if (!cars.length && !page.lots.length) return isList() && Date.now() >= since + NONE_MS ? { text: say('ip.none'), more: say('ip.noneD') } : null;
  if (cars.some((c) => !site.has(c.name))) return { text: say('ip.send') };

  // The cars of the page, as the site has them.
  const known = cars.flatMap((c) => site.get(c.name) ?? []).filter((s) => s.id !== null);
  const on = known.filter((s) => s.on).length;
  const all = known.length;
  const some = { text: say(on === all ? 'ip.all' : 'ip.some', { n: on, all }), good: on === all, more: on === all ? '' : say(`ip.rest.${house}`, { n: all - on }) };
  if (house === 'aq') {
    // A photo the page shows by now, which the site has not taken yet.
    const coming = cars.filter((c) => c.photo && site.get(c.name)?.lacks && site.get(c.name)?.facts !== c.facts).length;
    const have = cars.filter((c) => !site.get(c.name)?.lacks).length + coming;
    if (run) return { text: say('ip.ph', { n: have, all: cars.length }), more: say('ip.keep'), go: { text: say('ip.stop'), to: () => void (run && (run.stop = true)) } };
    const undated = known.filter((s) => s.undated).length;
    if (undated) return { text: say('ip.undated', { n: undated }), more: say('ip.undatedD') };
    if (have < cars.length) {
      const said = { n: have, all: cars.length };
      if ([...images.keys()].some((img) => isWanted(img) && !isSettled(img))) return { ...some, good: false, more: say('ip.ph', said), go: { text: say('ip.add'), to: () => void addPhotos() } };
      // All those the house shows are there.
      if (cars.every((c) => !c.photo || !site.get(c.name)?.lacks)) return { ...some, more: say('ip.phNone', said) };
      return { ...some, good: false, more: say('ip.ph', said) };
    }
    if (coming) return { text: say('ip.send'), more: say('ip.keep') };
    return all ? some : null;
  }
  const photos = queue.size ? say('ip.left', { n: queue.size }) : shut ? say('ip.shut') : missed ? say('ip.missed', { n: missed, why: lastWent }) : '';
  const rest = { more: photos || some.more, good: some.good && !photos };
  const list = house === 'cp' ? cpListOf(location.href) : null;
  const total = totals.get(list ?? '') ?? 0;
  if (!list || !total) return all ? { ...some, ...rest } : null;
  const read = lists[list]?.length ?? 0;
  if (read >= total) return { text: say('ip.whole', { n: total }), ...rest, good: !photos };
  const down = foot && !inSight(foot) ? { go: { text: say('ip.foot'), to: () => foot.scrollIntoView({ block: 'center', behavior: 'smooth' }) } } : {};
  return { text: say('ip.part', { n: read, all: total }), more: say('ip.next'), ...down };
}

/** In a frame, the page around draws it (live.ts). */
function draw(): void {
  const says = saysNow();
  if (framed) leaveWord(says);
  else bar.says(withScreen(says, my, draw));
}
/** A live sale is on this screen, here or in Copart's frame. */
const isLive = (): boolean => !framed && !!(page.live ?? frame?.says?.stay);

// ---------------------------------------------------------------- following the page

let timer = 0;
let due = Infinity;
/** The page is looked at again in so long, or before. */
function soon(ms: number): void {
  const at = Date.now() + ms;
  if (at >= due) return;
  window.clearTimeout(timer);
  due = at;
  timer = window.setTimeout(() => {
    due = Infinity;
    try {
      pass();
    } catch (e) {
      failed(e);
    }
  }, ms);
}

/** Something of the page, or of the phone, is not as expected: said on the bar, there being no other place to see it. */
function failed(e: unknown): void {
  const says = { text: my.say('ip.error'), more: `${PHONE_VERSION} \u00b7 ${String(e).slice(0, 140)}` };
  if (framed) leaveWord(says);
  else bar.says(says);
}

function pass(): void {
  if (document.hidden) return;
  if (location.href !== here) {
    here = location.href;
    since = Date.now();
    calendar = null;
    isFirst = true;
    bar.again();
  }
  page = look();
  if (page.live) {
    hall.look(page.live, (lot) => site.has(String(lot)));
    soon(TICK_MS);
  }
  if (house === 'cp' && isCpJoin(here)) void hearFrame();
  else if (!page.live) void awake(false, 'live');
  if (!page.cars.length && Date.now() < since + NONE_MS) soon(since + NONE_MS - Date.now());
  void sendCars();
  if (house === 'aq') void sendRooms();
  const dates = calendarOn(here);
  if (dates) void sendCalendar(dates);
  keepList();
  queuePhotos();
  draw();
}

/** The page around Copart's live one: what the frame has to say. */
async function hearFrame(): Promise<void> {
  soon(FRAME_LOOK_MS);
  frameAt = document.querySelector(CP_FRAME) ? (frameAt ?? Date.now()) : null;
  frame = frameAt === null ? null : await frameSaid();
  // A tap in the frame is one of the reader's too, which only Safari sees from here.
  if (isLive() && !isAwake() && navigator.userActivation?.isActive) await keepOn();
  draw();
}

export async function onHouse(): Promise<void> {
  house = isAqUrl(location.href) ? 'aq' : isPlUrl(location.href) ? 'pl' : isMhUrl(location.href) ? 'mh' : isGcUrl(location.href) ? 'gc' : 'cp';
  asked = gcSaleOf(openedAt())?.toString() ?? null;
  look = LOOKS[house]();
  page = pageOf([]);
  my = await words();
  bar = createBar(my.lang, my.say('ip.hide'));
  onAwake(() => draw());
  try {
    await readCode();
    lists = cpListsOf(await kept('lists'));
  } catch (e) {
    return failed(e);
  }

  new MutationObserver(() => soon(page.live ? LIVE_MS : LOOK_MS)).observe(document.documentElement, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    // What Copart lays over a lane is there from the start, hidden.
    attributeFilter: ['src', 'hidden'],
  });
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || bar.owns(e.target)) return;
      picked = true;
      if (copying) void awake(true, 'photos');
      if (isLive()) void keepOn().then(draw);
    },
    true,
  );
  document.addEventListener('change', (e) => void (picked ||= e.isTrusted), true);
  // The button that goes down to a list's foot leaves once it is in sight.
  let moved = 0;
  window.addEventListener('scroll', () => void (moved ||= window.setTimeout(() => ((moved = 0), draw()), 250)), { passive: true });
  // The page comes back in sight, or the network does: the code may have been typed meanwhile, or a sale given its date by the page of one
  // of its cars; and what waited goes.
  const back = () => {
    if (document.hidden) return void (hides += 1);
    next = 0;
    lightAgain();
    hall.anew();
    for (const at of site.values()) if (at.undated) at.facts = '';
    void readCode().then(() => soon(0));
  };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('online', back);
  soon(FIRST_MS);
}
