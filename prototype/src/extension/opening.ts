// The automatic opening of the live rooms, for the team (dev.ts): as a sale of Marhaba, Al Qaryah or Gulf Cars Auction starts, this browser
// opens its live room by itself, in a tab aside, and the Raynlens site follows the hall with nobody at the computer (hall.ts). Al Qaryah takes a page
// more: the list of the cars of a sale, opened a little before it, which gives the site those cars and the number of the room, then a few
// times while it goes on, for their order changes; and now and then its calendar, for the sales to come. Copart, which sells online alone, takes a
// page for each of the lanes of its sale. The panel turns it on, house by house.
//
// Copart adds its sales, puts them on another day and calls them off without a word: its calendar says it to whoever opens it, signed in or not. It is
// opened once a day, and once more in the last hour before a sale, for the pages of one that is not held any more not to open for nothing.
//
// These are the pages the reader would open, with the reader's own accounts, few and far between. Nothing is clicked there. A house that
// turns a page down is left alone until its next sale; one that asks to sign in is the reader's to answer: they are told, once. A room
// somebody of the team has open, in whatever browser, is not opened a second time.
//
// The server follows Marhaba's halls by itself too, some seconds behind, once their rooms are open (server/src/halls.ts opened): a room
// opened here follows them to the second, but nothing is wrong without it, and nothing is then told of it. It follows Gulf Cars Auction's as
// well, by the list of their cars to come, but without their bids, which the room alone shows, to who is signed in there: the reader is told when
// that one does not show.
//
// Nothing says how many lanes a sale of Copart's has: they go by letters, from A on. Once one shows, the page of the next is opened, a minute
// after at least, until one shows nothing: that one is closed, and tried once more later. Nothing says either whether the site lets one account
// follow several lanes in as many tabs. Should a page cut the one before, or show the same lane whatever its letter, the reader is told to add
// the others themselves, in one tab. And while they follow a sale of Copart's in a tab of their own, nothing of it opens by itself: they may be
// bidding there.
//
// Here, without the browser: what to open, load again and close now, what to tell the reader, and when to look again. The rest is the
// worker's (opener.ts).

import type { Lang } from '../lib/lang.ts';
import { gcRoomOf } from './gc.ts';
import type { HallAhead } from './passing.ts';
import { LIVE_HOUSES, LOOK_MS as IDLE_MS, saleKey, underWay, wordsIn, type LiveHouse, type LiveSaleAhead, type Note } from './remind.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The houses whose rooms open by themselves. */
export type Auto = Readonly<Record<LiveHouse, boolean>>;
export const NO_AUTO: Auto = { mh: false, aq: false, gc: false, cp: false };
export function autoOf(kept: unknown): Auto {
  const { mh, aq, gc, cp } = (kept ?? {}) as Record<string, unknown>;
  return { mh: mh === true, aq: aq === true, gc: gc === true, cp: cp === true };
}
/** Those of one house at least. */
export const isAuto = (auto: Auto): boolean => LIVE_HOUSES.some((house) => auto[house]);

/** The house of a sale, by its key. */
export const houseOf = (sale: string): LiveHouse => LIVE_HOUSES.find((house) => sale.startsWith(`${house}-`)) ?? 'mh';

/** The room of a sale ("aq-20270114"), on one of its lanes; null: the only one, or the first (way.ts). */
export interface Room {
  sale: string;
  lane: string | null;
}
const FIRST = 'a';
const laneOf = ({ lane }: Pick<Room, 'lane'>) => lane ?? FIRST;
const roomOn = (r: Room) => `${r.sale}/${laneOf(r)}`;
export const isSame = (a: Room, b: Room) => roomOn(a) === roomOn(b);

/** A page to open: the live room of a sale; the list of its cars; or the calendar, of no sale (''). */
export interface Page extends Room {
  purpose: 'room' | 'list' | 'calendar';
  house: LiveHouse;
}

/** A tab opened for one (times in ms). */
export interface OwnTab extends Page {
  tab: number;
  /** When it was opened, and last loaded. */
  at: number;
  loaded: number;
  /** How many times it was loaded again, since its room last moved and in all. */
  again: number;
  times: number;
  /** When the server last took what its room shows; of another page, when it was last read. Null until then. */
  heard: number | null;
  /** What its room showed then: the car, and its bid. */
  shows: string;
  /** The page says that its own has not started, or is over: no sale is live ('all'), or it shows others that are ('own'). Null: neither. */
  quiet: 'all' | 'own' | null;
  /** Of Copart's: its page has its lane, with a car on its block yet or not; and when it first had one. */
  stands: boolean;
  shown: number | null;
  /** When the reader last had it before their eyes, since it was last loaded; null: they have not. */
  looked: number | null;
}

export const tabFor = (page: Page, tab: number, now: number): OwnTab => ({ ...page, tab, at: now, loaded: now, again: 0, times: 0, heard: null, shows: '', quiet: null, stands: false, shown: null, looked: null });
/** The same, loaded again. */
export const loadedAgain = (t: OwnTab, now: number): OwnTab => ({ ...t, loaded: now, again: t.again + 1, times: t.times + 1, quiet: null, stands: false, looked: null });
/** The same, now that its page of Copart's says which lanes it has, a car on their block yet or not. */
export function withLanes(t: OwnTab, lanes: readonly string[], now: number): OwnTab {
  const stands = lanes.includes(laneOf(t));
  return { ...t, stands, shown: t.shown ?? (lanes.length ? now : null), quiet: stands ? null : lanes.length ? 'own' : t.quiet };
}

/** What a page shows of a room: the car on its block, and its bid. */
export interface Shown extends Room {
  shows: string;
}

/** The time of its last news is written again after this long: a hall says something every second. */
const NEWS_MS = 10_000;

/**
 * The tabs, now that the server took what one of them shows. A page may show other rooms than its own: Marhaba's, every sale under way as
 * it was loaded; Al Qaryah's, all the lanes. When its own is not among them, it becomes the tab of one that is and has none, and its own
 * gets another (planOf). One that a tab of the reader's follows (`theirs`) needs none. The same tabs when nothing is to be kept of it.
 */
export function heardIn(tabs: OwnTab[], tab: number, rooms: Shown[], now: number, theirs: readonly Room[] = []): OwnTab[] {
  const was = tabs.find((t) => t.tab === tab && t.purpose === 'room');
  // Without any room, the server knows none of the cars it shows.
  if (!was || !rooms.length) return tabs;
  const own = rooms.find((r) => isSame(r, was));
  const others = [...tabs.filter((t) => t.purpose === 'room'), ...theirs];
  const room = own ?? rooms.find((r) => !others.some((o) => isSame(r, o)));
  const kept = (is: OwnTab) => tabs.map((t) => (t === was ? is : t));
  if (!room) return was.quiet === 'own' ? tabs : kept({ ...was, quiet: 'own' });
  const moved = !own || room.shows !== was.shows;
  if (!moved && was.quiet === null && was.heard !== null && now - was.heard < NEWS_MS) return tabs;
  return kept({ ...was, sale: room.sale, lane: room.lane, heard: now, shown: was.shown ?? now, shows: room.shows, quiet: null, ...(moved && { again: 0 }) });
}

/** What is wrong with a sale: its house leads elsewhere, to sign in; its room shows no car; the house turns it down; its address is not
 *  known; the reader closed its tab, and nobody follows it any more; the site has none of its cars; or, at Copart, some of its lanes do not
 *  open by themselves. */
export type Wrong = 'away' | 'empty' | 'refused' | 'unknown' | 'closed' | 'cars' | 'lanes';

/** What was opened, kept from one look to the next. */
export interface Opened {
  tabs: OwnTab[];
  /** The sales of which the reader closed the tab, and when (ms): no other is opened, until they ask for it or somebody follows them again. */
  left: Record<string, number>;
  /** What the reader was told is wrong, by sale. */
  wrong: Record<string, Wrong>;
  /** Of each sale of Copart's, when a tab was opened for each of its lanes (ms). */
  tried: Record<string, Record<string, number[]>>;
}
export const NOTHING_OPENED: Opened = { tabs: [], left: {}, wrong: {}, tried: {} };
/** The same, with this page now open in that tab. */
export function openedWith(opened: Opened, page: Page, tab: number, now: number): Opened {
  const tabs = [...opened.tabs, tabFor(page, tab, now)];
  if (page.house !== 'cp') return { ...opened, tabs };
  const its = opened.tried[page.sale] ?? {};
  return { ...opened, tabs, tried: { ...opened.tried, [page.sale]: { ...its, [laneOf(page)]: [...(its[laneOf(page)] ?? []), now] } } };
}

type ByHouse = Partial<Record<LiveHouse, number>>;
/** When the other pages were opened (ms): the list of the cars of each sale of Al Qaryah's, and the calendar of each house; and when a house that is
 *  then left alone (RESTS) last turned a page down. */
export interface Visits {
  lists: Record<string, number[]>;
  calendar: ByHouse;
  refused: ByHouse;
}
export function visitsOf(kept: unknown, now: number): Visits {
  const { lists, calendar, refused } = (kept ?? {}) as Partial<Record<keyof Visits, unknown>>;
  const lately = Object.entries((lists ?? {}) as Visits['lists']).filter(([, at]) => Array.isArray(at) && now - (at.at(-1) ?? 0) < 48 * HOUR);
  // A time alone: as kept when Al Qaryah was the only one.
  const byHouse = (at: unknown): ByHouse => (typeof at === 'number' ? { aq: at } : ((at ?? {}) as ByHouse));
  return { lists: Object.fromEntries(lately), calendar: byHouse(calendar), refused: byHouse(refused) };
}
export function visited(v: Visits, page: Page, now: number): Visits {
  if (page.purpose === 'room') return v;
  if (page.purpose === 'calendar') return { ...v, calendar: { ...v.calendar, [page.house]: now } };
  return { ...v, lists: { ...v.lists, [page.sale]: [...(v.lists[page.sale] ?? []), now] } };
}
/** Until when the list of Al Qaryah's cars, opened for a sale, may still be read there. */
export const listUntil = ({ lists }: Visits, now: number): number => Math.max(0, ...Object.values(lists).flat().filter((at) => at <= now)) + UNREAD_MS;

/** Where one of its tabs is: at its page, on its way, elsewhere, or turned down by the house. */
export type Spot = 'there' | 'loading' | 'away' | 'refused';
export interface Seen {
  spot: Spot;
  /** The reader has it before their eyes: it is left as it is. */
  front: boolean;
}

export interface Situation {
  now: number;
  auto: Auto;
  /** The sales, the first to start first; `known`: as the server lists them now, else as last listed. */
  sales: LiveSaleAhead[];
  known: boolean;
  /** The halls under way, as the server says it now (GET /api/passing); null when it did not. */
  halls: HallAhead<LiveHouse>[] | null;
  opened: Opened;
  /** Where its tabs are, by their number; one that is gone is not there. */
  seen: ReadonlyMap<number, Seen>;
  /** The houses of which the reader has a room open in a tab of theirs; and the sales one of these tabs follows now. */
  theirs: ReadonlySet<LiveHouse>;
  within: ReadonlySet<string>;
  visits: Visits;
}

/** The reader closed one of its tabs: a room is then theirs to open again. */
export function closedIn(opened: Opened, tab: number, now: number): Opened {
  const gone = opened.tabs.find((t) => t.tab === tab);
  if (!gone) return opened;
  return { ...opened, tabs: opened.tabs.filter((t) => t !== gone), ...(gone.purpose === 'room' && { left: { ...opened.left, [gone.sale]: now } }) };
}

export interface Warning {
  house: LiveHouse;
  sale: string;
  why: Wrong;
}

export interface Plan {
  open: Page[];
  /** The tabs to load again; those to close; and those to leave to the reader, who went elsewhere with them. */
  load: number[];
  close: number[];
  leave: number[];
  warn: Warning[];
  /** The sales with which nothing is wrong any more; and those whose tab the reader had closed, but that somebody follows again. */
  fine: string[];
  resumed: string[];
  /** When to look again (ms); null when there is nothing to look for. */
  next: number | null;
  /** A sale is under way, or to come within the day: the computer is not to fall asleep by itself. */
  awake: boolean;
}

/** A page has this long to lead where it leads, after it was loaded. */
const SETTLE_MS = 20_000;
/** A room with nothing of its sale to show for this long, since it was opened, is told. */
const EMPTY_MS = 15 * MIN;
/** The reader's own tab of the same house has this long to follow the hall before another one is opened. */
const THEIRS_MS = 4 * MIN;
/** What a page shows is known this long after it was loaded: a room it leaves out then takes a tab of its own. */
const SHOWS_MS = MIN;
/** A room open says where its hall stands every half minute, even while nothing moves (hall.ts): silent for longer, it is not heard. */
export const HEARD_MS = 90_000;
const isHeard = (t: OwnTab, now: number) => t.heard !== null && t.heard > t.loaded && now - t.heard < HEARD_MS;
/** The server knows within this long that a tab was closed (server/src/halls.ts NEWS_MS): of a hall it still says followed after that,
 *  somebody else says where it stands. */
const GONE_MS = 150_000;
/** The tab of a sale that is over is closed once its room has been silent for this long. */
const SILENT_MS = 5 * MIN;
/** Another page is closed a little after it was last read, or once it has had this long to be. */
const READ_MS = 5_000;
const UNREAD_MS = 90_000;

/**
 * How long a room is left as it is, with nobody in it for the server, before its page is loaded again: longer and longer, by how many
 * times it was since the hall last moved there. Marhaba's page does not refresh itself: a sale that starts late, as they often do,
 * shows there only once it is loaded again. The others' do: once it stopped, the page would stay so. One of Copart's that has its lane is
 * where it should be: its first car is late.
 */
function waitOf({ house, again, stands, heard }: OwnTab): number {
  if (house === 'mh') return (again < 5 ? 2 : again < 20 ? 3 : again < 32 ? 10 : 30) * MIN;
  if (stands && heard === null) return EMPTY_MS;
  return ([4, 6, 10, 20][again] ?? 30) * MIN;
}
/** When a page whose house asks to sign in is loaded again (ms): seldom, until the reader has been there; then a little after they came away
 *  from it, for them to have the time to fetch a password or a code elsewhere. */
const SIGNED_MS = 3 * MIN;
const awayUntil = (t: OwnTab): number => (t.looked === null ? t.loaded + Math.min(5 * 2 ** t.again, 60) * MIN : t.looked + SIGNED_MS);

/** The list of the cars of a sale is opened once in the last hour before it. Sooner, on the day itself, when the site has none of them;
 *  again, later on, while it lacks them or the number of the room: this far apart, so many times in all. */
const LIST_MS = HOUR;
const EARLY_MS = 20 * HOUR;
const EARLY_APART_MS = 5 * HOUR;
const LATE_MS = 3 * HOUR;
const LATE_APART_MS = 10 * MIN;
const LATE_MOST = 4;
/** And this long after the sale starts, while it goes on: the house still changes the order of its cars then, and says the lane of each. By an
 *  older list, the site would not have the cars that come up: once so many in a row are unknown to it, the list is opened again, this long
 *  after the last time at least. So many times during a sale, in all. */
const DURING_MS = [20 * MIN, 2 * HOUR, 4 * HOUR, 6 * HOUR];
const UNKNOWN_CARS = 2;
const UNKNOWN_APART_MS = 30 * MIN;
const DURING_MOST = 8;
/** When it is next to be opened (ms), by when it was; Infinity: no more. `unknown`: the cars that come up are not those the site has;
 *  `busy`: a sale of its house goes on, and is the one the page shows. */
function listAt(s: LiveSaleAhead, opened: readonly number[], now: number, unknown: boolean, busy: boolean): number {
  const lacks = !s.cars || !s.room;
  const last = opened.at(-1) ?? -Infinity;
  const set = DURING_MS.map((ms) => s.at + ms).find((at) => last < at) ?? Infinity;
  const during = opened.filter((at) => at >= s.at).length >= DURING_MOST ? Infinity : unknown ? Math.min(set, last + UNKNOWN_APART_MS) : set;
  if (now >= s.at && (!lacks || now >= s.at + LATE_MS)) return during;
  const hour = s.at - LIST_MS;
  const late = opened.filter((at) => at >= hour).length;
  if (late) return lacks && late < LATE_MOST ? last + LATE_APART_MS : during;
  return s.cars || busy ? hour : Math.min(hour, Math.max(s.at - EARLY_MS, last + EARLY_APART_MS));
}
/** Without its cars, the site can follow nothing of a sale: the reader is told this long before it. */
const CARS_MS = 30 * MIN;
const lacksCars = (s: LiveSaleAhead, now: number): boolean => s.house === 'aq' && !s.cars && now >= s.at - CARS_MS && now < s.at + LATE_MS;
/** Al Qaryah's calendar, when the last sale known is this near; once a day at most. */
const AHEAD_MS = 48 * HOUR;
const DAILY_MS = 20 * HOUR;
/** Copart's, once a day whatever is known; and in the last hour before a sale, unless it was so lately. */
const LAST_MS = HOUR;
const LATELY_MS = 3 * HOUR;
/** These houses, whose sites close their doors to programs, turned one of their pages down: none is opened for this long. */
export const RESTS: readonly LiveHouse[] = ['aq', 'cp'];
const REST_MS = 12 * HOUR;

/** The lanes a sale of Copart's may have. */
const LANES = [...'abcdefgh'];
/** The page opened for one has this long to show it. */
const TRIAL_MS = 3 * MIN;
/** None has shown for this long since the sale started: the first may be over already, and another may go on. */
const NONE_MS = 5 * MIN;
/** The same one is tried again this long after. */
const TRY_MS = 20 * MIN;
/** A lane heard for the last time before a page had been there for this long, or since around the time it was loaded, was cut by it. */
const CUT_MS = 20_000;
const CUT_AFTER_MS = 60_000;

const lastOf = (lanes: ReadonlySet<string>): number => Math.max(-1, ...[...lanes].map((lane) => LANES.indexOf(lane)));
/**
 * The lane of a sale of Copart's to look for now, null for none: the one after the last known, then those left out before it; while none is
 * known, one of the first three. Twice for one after the last while its cars say that it has `more`; else once, for the site may not have all
 * its cars. `known`: its lanes that show, or are over; `open`: those that have a tab; `tried`: when each was opened.
 */
export function laneToTry(known: ReadonlySet<string>, open: ReadonlySet<string>, tried: Readonly<Record<string, readonly number[]>>, more: boolean, now: number): string | null {
  const last = lastOf(known);
  const after = LANES.slice(last + 1, last < 0 ? 3 : last + 2);
  const lane = [...after, ...LANES.slice(0, last + 1)].find((l) => {
    const at = tried[l] ?? [];
    return !known.has(l) && !open.has(l) && at.length < (after.includes(l) && more ? 2 : 1) && now - (at.at(-1) ?? -Infinity) >= TRY_MS;
  });
  return lane ?? null;
}

/** A look while a sale is under way, or a tab open; another page is read sooner. */
const LOOK_MS = MIN;
const SOON_MS = 30_000;
/** A sale starts for the server at its own clock's hour. */
const LAG_MS = 2_000;
/** One whose hour has come but that the server does not list yet is looked for again as often, for this long. */
const STARTS_MS = 10 * MIN;
/** The computer is kept from falling asleep from this long before a sale: asleep, it would open nothing. */
const AWAKE_MS = 12 * HOUR;

export function planOf({ now, auto, sales, known, halls, opened, seen, theirs, within, visits }: Situation): Plan {
  const plan: Plan = { open: [], load: [], close: [], leave: [], warn: [], fine: [], resumed: [], next: null, awake: false };
  const tabs = opened.tabs.filter((t) => seen.has(t.tab));
  if (!isAuto(auto) && !tabs.length) return plan;
  const mine = sales.filter((s) => auto[s.house]);
  const rooms = tabs.filter((t) => t.purpose === 'room');
  const going = (halls ?? []).filter((h) => auto[h.house]);
  const on = underWay(mine, now);
  // Those nobody is in. The server follows some by itself: a room open here is better, but nothing is wrong there; except at Gulf Cars
  // Auction, whose bids it then does not have.
  const nobody = going.flatMap((h) => ((h.empty ?? h.alone) === null ? [] : [{ ...h, since: (h.empty ?? h.alone)! }]));
  const misses = (h: HallAhead<LiveHouse>) => h.empty !== null || h.house === 'gc';
  const isLost = (sale: string) => nobody.some((h) => h.sale === sale && misses(h));
  const rests = (house: LiveHouse) => now - (visits.refused[house] ?? -Infinity) < REST_MS;
  const busy = on.some((s) => s.house === 'aq');
  const listOf = (s: LiveSaleAhead) => {
    if (s.house !== 'aq' || (s.at <= now && !on.includes(s))) return Infinity;
    const unknown = going.some((h) => h.sale === saleKey(s) && h.unknown >= UNKNOWN_CARS);
    return listAt(s, visits.lists[saleKey(s)] ?? [], now, unknown, busy);
  };
  /** One of its other pages is open: one at a time. */
  const reads = tabs.some((t) => t.purpose !== 'room');
  const warn = (house: LiveHouse, sale: string, why: Wrong) => {
    if (!(sale in opened.wrong) && !plan.warn.some((w) => w.sale === sale)) plan.warn.push({ house, sale, why });
  };
  /** Another page of that house was just loaded, or is about to be: it may show what this one would. */
  const isBusy = (house: LiveHouse) => plan.open.some((p) => p.house === house) || rooms.some((t) => t.house === house && (now - t.loaded < SHOWS_MS || plan.load.includes(t.tab)));
  /** The sales of Copart's some lanes of which its pages do not show. */
  const stuck = new Set<string>();

  for (const h of nobody) {
    const wrong = (why: Wrong) => (misses(h) ? warn(h.house, h.sale, why) : undefined);
    if (h.house === 'cp' && within.has(h.sale)) continue;
    const own = rooms.find((t) => isSame(t, h));
    if (own) {
      const { spot, front } = seen.get(own.tab)!;
      // Before the reader's eyes, it is theirs; but the page that says no sale is live does not refresh itself, and they may have gone. One heard
      // a moment ago goes on: the server has only started again since.
      if (spot === 'loading' || (front && own.quiet !== 'all') || isHeard(own, now)) continue;
      const loaded = now - own.loaded;
      if (spot === 'refused') wrong('refused');
      else if (spot === 'away' && loaded >= SETTLE_MS) wrong('away');
      else if (spot === 'there' && own.heard === null && own.quiet === null && !own.stands && loaded >= SHOWS_MS && now - own.at >= EMPTY_MS) wrong('empty');
      if (h.house === 'cp') {
        // Another lane, loaded again, cut this one: they would go on so, one after the other.
        if (rooms.some((t) => t !== own && t.sale === h.sale && t.times > 0 && isHeard(t, now) && h.since > t.loaded - CUT_MS && h.since < t.loaded + CUT_AFTER_MS)) {
          stuck.add(h.sale);
          wrong('lanes');
          continue;
        }
        if (rests('cp') || isBusy('cp')) continue;
      }
      if (spot !== 'refused' && now >= (spot === 'away' ? awayUntil(own) : own.loaded + waitOf(own))) plan.load.push(own.tab);
      continue;
    }
    if (h.sale in opened.left) {
      wrong('closed');
      continue;
    }
    if (isBusy(h.house)) continue;
    // A page of Copart's shows its own lane alone.
    const other = h.house === 'cp' ? undefined : rooms.find((t) => t.sale === h.sale);
    if (other ? !isHeard(other, now) : theirs.has(h.house) && now - h.since < THEIRS_MS) continue;
    if (rests(h.house)) wrong('refused');
    else if (h.house === 'mh' || h.house === 'cp' || gcRoomOf(h.sale) || mine.find((s) => saleKey(s) === h.sale)?.room) plan.open.push({ purpose: 'room', house: h.house, sale: h.sale, lane: h.lane });
    else if (now - h.since >= EMPTY_MS) wrong('unknown');
  }

  // The other lanes of a sale of Copart's, once one of its own tabs is there.
  for (const s of halls ? on : []) {
    const sale = saleKey(s);
    const its = rooms.filter((t) => t.sale === sale);
    if (s.house !== 'cp' || !its.length || sale in opened.left || within.has(sale)) continue;
    const goes = going.filter((h) => h.sale === sale);
    const shows = (t: OwnTab) => t.heard !== null || t.stands;
    const known = new Set([...(s.lanes ?? []), ...goes.flatMap((h) => h.lane ?? []), ...its.filter(shows).map(laneOf)]);
    const open = new Set(its.map(laneOf));
    const all = opened.tried[sale] ?? {};
    // A page opened before any lane showed says nothing of its own: the sale may have started late.
    const first = Math.min(...its.map((t) => t.shown ?? Infinity));
    const tried = first === Infinity ? all : Object.fromEntries(Object.entries(all).map(([lane, at]) => [lane, at.filter((ms) => ms >= first)]));
    // The next one showed nothing, and yet its cars say that it has more, with all the lanes known here: those that came up before anybody was
    // there would say the same.
    const next = known.size ? LANES[lastOf(known) + 1] : undefined;
    const lacks = s.more && [...known].every((lane) => s.lanes?.includes(lane)) && (all[FIRST]?.[0] ?? Infinity) - s.at < STARTS_MS;
    if (next && lacks && (tried[next]?.length ?? 0) > (open.has(next) ? 1 : 0)) {
      stuck.add(sale);
      warn('cp', sale, 'lanes');
    }
    // One at a time: the page opened last shows its lane, and has cut none of the others.
    const newest = Math.max(...its.map((t) => t.loaded));
    const waits = its.some((t) => {
      if (seen.get(t.tab)!.spot !== 'there' || (!shows(t) && now - t.loaded < TRIAL_MS)) return true;
      return t.loaded !== newest && t.heard !== null && goes.some((h) => isSame(h, t)) && t.heard < newest + CUT_MS;
    });
    if (waits || rests('cp') || isBusy('cp') || (stuck.has(sale) && isLost(sale)) || (!known.size && now - s.at < NONE_MS)) continue;
    const lane = laneToTry(known, open, tried, s.more ?? false, now);
    if (lane !== null) plan.open.push({ purpose: 'room', house: 'cp', sale, lane });
  }

  plan.resumed = Object.entries(opened.left).flatMap(([sale, at]) => (now - at >= GONE_MS && going.some((h) => h.sale === sale) && !nobody.some((h) => h.sale === sale) ? [sale] : []));
  const lacking = mine.filter((s) => lacksCars(s, now));
  if (known && !reads) for (const s of lacking) if (rests('aq') || listOf(s) > now) warn(s.house, saleKey(s), 'cars');
  if (halls && known) {
    const still = (sale: string, why: Wrong) => (why === 'cars' ? lacking.some((s) => saleKey(s) === sale) : why === 'lanes' ? stuck.has(sale) : isLost(sale));
    plan.fine = Object.entries(opened.wrong).flatMap(([sale, why]) => (still(sale, why) ? [] : [sale]));
  }

  /** How long a room that nobody misses may stay silent before its tab is closed. One of Copart's that was never heard is on trial while the sale
   *  goes on; but its lane, once it stands there, may wait for its first car. */
  const patienceOf = (t: OwnTab): number => {
    if (t.house !== 'cp' || t.heard !== null || !on.some((s) => saleKey(s) === t.sale)) return SILENT_MS;
    return t.stands ? Infinity : t.quiet === 'own' ? SHOWS_MS : TRIAL_MS;
  };
  for (const t of tabs) {
    const { spot, front } = seen.get(t.tab)!;
    if (front) continue;
    // A page of Copart's is there for its lane alone: followed by somebody else, that one does not need it either.
    const needs = (h: HallAhead<LiveHouse>) => (t.house === 'cp' ? isSame(h, t) && h.empty !== null : h.sale === t.sale);
    const over =
      t.purpose === 'room'
        ? !!halls && !halls.some(needs) && now - Math.max(t.heard ?? 0, t.loaded) >= patienceOf(t)
        : spot === 'refused' || now - t.loaded >= UNREAD_MS || (t.heard !== null && now - t.heard >= READ_MS);
    if (over) (spot === 'away' && t.looked !== null ? plan.leave : plan.close).push(t.tab);
  }

  /** Its calendar was not opened for this long. */
  const unseen = (house: LiveHouse, ms: number) => now - (visits.calendar[house] ?? -Infinity) >= ms;
  let other: Page | null = null;
  if (auto.aq && !rests('aq')) {
    const due = mine.find((s) => listOf(s) <= now);
    const last = mine.filter((s) => s.house === 'aq').at(-1);
    if (due) other = { purpose: 'list', house: 'aq', sale: saleKey(due), lane: null };
    else if ((last?.at ?? 0) - now < AHEAD_MS && unseen('aq', DAILY_MS)) other = { purpose: 'calendar', house: 'aq', sale: '', lane: null };
  }
  // Not beside a live page of Copart's: the reader may be bidding there.
  if (!other && auto.cp && !rests('cp') && !theirs.has('cp') && !rooms.some((t) => t.house === 'cp') && !on.some((s) => s.house === 'cp')) {
    const isNear = mine.some((s) => s.house === 'cp' && s.at > now && s.at - now <= LAST_MS);
    if (unseen('cp', isNear ? LATELY_MS : DAILY_MS)) other = { purpose: 'calendar', house: 'cp', sale: '', lane: null };
  }
  if (other && known && !reads) plan.open.push(other);

  const starts = on.some((s) => (halls === null || now - s.at < STARTS_MS) && !going.some((h) => h.sale === saleKey(s)));
  const apart = reads || plan.open.some((p) => p.purpose !== 'room') ? SOON_MS : going.length || tabs.length || plan.open.length || starts ? LOOK_MS : IDLE_MS;
  const ahead = mine.flatMap((s) => [s.at + LAG_MS, listOf(s)]).filter((at) => at > now);
  plan.next = Math.min(now + apart, ...ahead);
  plan.awake = on.length > 0 || mine.some((s) => s.at > now && s.at - now <= AWAKE_MS);
  return plan;
}

/** For the panel: the sale whose room opens next; and the rooms open that still wait for theirs to begin, not one more lane of a sale that
 *  has begun. */
export function toOpen(auto: Auto, sales: LiveSaleAhead[], now: number): LiveSaleAhead | null {
  return sales.find((s) => auto[s.house] && s.at > now) ?? null;
}
export const waiting = ({ tabs, wrong }: Opened): OwnTab[] =>
  tabs.filter((t) => t.purpose === 'room' && t.heard === null && !(t.sale in wrong) && !(t.house === 'cp' && tabs.some((o) => o.sale === t.sale && o.heard !== null)));

/** The notification of what is wrong, in the reader's language. */
export function noteOfWrong({ house, why }: Pick<Warning, 'house' | 'why'>, lang: Lang): Note {
  const t = wordsIn(lang);
  const name = t(`h.${house}Short`);
  if (why === 'cars') return { title: t('op.carsT', { house: name }), message: t('op.cars'), button: t('rm.openSite') };
  if (why === 'lanes') return { title: t('op.lanesT', { house: name }), message: t('op.lanes'), button: t('op.see') };
  // Copart sells online alone, on several lanes: no hall there.
  const online = house === 'cp';
  if (why === 'closed') {
    const message = t(online ? 'op.closedCp' : house === 'gc' ? 'op.closedGc' : 'op.closed');
    return { title: t(online ? 'op.closedCpT' : 'op.closedT', { house: name }), message, button: t(online ? 'op.reopenCp' : 'op.reopen') };
  }
  const message = online && (why === 'refused' || why === 'unknown') ? t('op.refusedCp') : t(`op.${why}`);
  return { title: t(online ? 'op.cpT' : 'op.t', { house: name }), message, button: t(why === 'unknown' ? 'rm.openSite' : 'op.see') };
}
