// The automatic opening of the live rooms, for the team (dev.ts): as a sale of Marhaba, Al Qaryah or Gulf Cars Auction starts, this browser
// opens its live room by itself, in a tab aside, and the Raynlens site follows the hall with nobody at the computer (hall.ts). Al Qaryah takes a page
// more: the list of the cars of a sale, opened a little before it, which gives the site those cars and the number of the room, then a few
// times while it goes on, for their order changes; and now and then its calendar, for the sales to come. The panel turns it on, house by
// house.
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
// Here, without the browser: what to open, load again and close now, what to tell the reader, and when to look again. The rest is the
// worker's (opener.ts).

import type { Lang } from '../lib/lang.ts';
import { gcRoomOf } from './gc.ts';
import type { HallAhead } from './passing.ts';
import { HALL_HOUSES, LOOK_MS as IDLE_MS, saleKey, underWay, wordsIn, type HallHouse, type HallSaleAhead, type Note } from './remind.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The houses whose rooms open by themselves. */
export type Auto = Readonly<Record<HallHouse, boolean>>;
export const NO_AUTO: Auto = { mh: false, aq: false, gc: false };
export function autoOf(kept: unknown): Auto {
  const { mh, aq, gc } = (kept ?? {}) as Record<string, unknown>;
  return { mh: mh === true, aq: aq === true, gc: gc === true };
}
/** Those of one house at least. */
export const isAuto = (auto: Auto): boolean => HALL_HOUSES.some((house) => auto[house]);

/** The house of a sale, by its key. */
export const houseOf = (sale: string): HallHouse => HALL_HOUSES.find((house) => sale.startsWith(`${house}-`)) ?? 'mh';

/** The room of a sale ("aq-20270114"), on one of its lanes; null: the only one, or the first (way.ts). */
export interface Room {
  sale: string;
  lane: string | null;
}
const FIRST = 'a';
const roomOn = ({ sale, lane }: Room) => `${sale}/${lane ?? FIRST}`;
const isSame = (a: Room, b: Room) => roomOn(a) === roomOn(b);

/** A page to open: the live room of a sale; the list of its cars; or the calendar, of no sale (''). */
export interface Page extends Room {
  purpose: 'room' | 'list' | 'calendar';
  house: HallHouse;
}

/** A tab opened for one (times in ms). */
export interface OwnTab extends Page {
  tab: number;
  /** When it was opened, and last loaded. */
  at: number;
  loaded: number;
  /** How many times it was loaded again since its room last moved. */
  again: number;
  /** When the server last took what its room shows; of another page, when it was last read. Null until then. */
  heard: number | null;
  /** What its room showed then: the car, and its bid. */
  shows: string;
  /** The page says that its own has not started, or is over: no sale is live ('all'), or it shows others that are ('own'). Null: neither. */
  quiet: 'all' | 'own' | null;
  /** When the reader last had it before their eyes, since it was last loaded; null: they have not. */
  looked: number | null;
}

export const tabFor = (page: Page, tab: number, now: number): OwnTab => ({ ...page, tab, at: now, loaded: now, again: 0, heard: null, shows: '', quiet: null, looked: null });
/** The same, loaded again. */
export const loadedAgain = (t: OwnTab, now: number): OwnTab => ({ ...t, loaded: now, again: t.again + 1, quiet: null, looked: null });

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
  return kept({ ...was, sale: room.sale, lane: room.lane, heard: now, shows: room.shows, quiet: null, ...(moved && { again: 0 }) });
}

/** What is wrong with a sale: its house leads elsewhere, to sign in; its room shows no car; the house turns it down; its address is not
 *  known; the reader closed its tab, and nobody follows it any more; or the site has none of its cars. */
export type Wrong = 'away' | 'empty' | 'refused' | 'unknown' | 'closed' | 'cars';

/** What was opened, kept from one look to the next. */
export interface Opened {
  tabs: OwnTab[];
  /** The sales of which the reader closed the tab, and when (ms): no other is opened, until they ask for it or somebody follows them again. */
  left: Record<string, number>;
  /** What the reader was told is wrong, by sale. */
  wrong: Record<string, Wrong>;
}
export const NOTHING_OPENED: Opened = { tabs: [], left: {}, wrong: {} };

/** When the other pages of Al Qaryah were opened (ms): the list of the cars of each sale, and the calendar; and when it last turned one
 *  down. */
export interface Visits {
  lists: Record<string, number[]>;
  calendar: number | null;
  refused: number | null;
}
export function visitsOf(kept: unknown, now: number): Visits {
  const { lists, calendar, refused } = (kept ?? {}) as Partial<Visits>;
  const lately = Object.entries(lists ?? {}).filter(([, at]) => Array.isArray(at) && now - (at.at(-1) ?? 0) < 48 * HOUR);
  return { lists: Object.fromEntries(lately), calendar: calendar ?? null, refused: refused ?? null };
}
export function visited(v: Visits, page: Page, now: number): Visits {
  if (page.purpose === 'room') return v;
  return page.purpose === 'calendar' ? { ...v, calendar: now } : { ...v, lists: { ...v.lists, [page.sale]: [...(v.lists[page.sale] ?? []), now] } };
}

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
  sales: HallSaleAhead[];
  known: boolean;
  /** The halls under way, as the server says it now (GET /api/passing); null when it did not. */
  halls: HallAhead[] | null;
  opened: Opened;
  /** Where its tabs are, by their number; one that is gone is not there. */
  seen: ReadonlyMap<number, Seen>;
  /** The houses of which the reader has a room open in a tab of theirs. */
  theirs: ReadonlySet<HallHouse>;
  visits: Visits;
}

/** The reader closed one of its tabs: a room is then theirs to open again. */
export function closedIn(opened: Opened, tab: number, now: number): Opened {
  const gone = opened.tabs.find((t) => t.tab === tab);
  if (!gone) return opened;
  return { ...opened, tabs: opened.tabs.filter((t) => t !== gone), ...(gone.purpose === 'room' && { left: { ...opened.left, [gone.sale]: now } }) };
}

export interface Warning {
  house: HallHouse;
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
 * shows there only once it is loaded again. The others' do: once it stopped, the page would stay so.
 */
function waitOf(house: HallHouse, again: number): number {
  if (house === 'mh') return (again < 5 ? 2 : again < 20 ? 3 : again < 32 ? 10 : 30) * MIN;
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
function listAt(s: HallSaleAhead, opened: readonly number[], now: number, unknown: boolean, busy: boolean): number {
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
const lacksCars = (s: HallSaleAhead, now: number): boolean => s.house === 'aq' && !s.cars && now >= s.at - CARS_MS && now < s.at + LATE_MS;
/** The calendar, when the last sale known is this near; once a day at most. */
const AHEAD_MS = 48 * HOUR;
const DAILY_MS = 20 * HOUR;
/** Al Qaryah turned one of its pages down: none is opened for this long. */
const REST_MS = 12 * HOUR;

/** A look while a sale is under way, or a tab open; another page is read sooner. */
const LOOK_MS = MIN;
const SOON_MS = 30_000;
/** A sale starts for the server at its own clock's hour. */
const LAG_MS = 2_000;
/** One whose hour has come but that the server does not list yet is looked for again as often, for this long. */
const STARTS_MS = 10 * MIN;
/** The computer is kept from falling asleep from this long before a sale: asleep, it would open nothing. */
const AWAKE_MS = 12 * HOUR;

export function planOf({ now, auto, sales, known, halls, opened, seen, theirs, visits }: Situation): Plan {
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
  const misses = (h: HallAhead) => h.empty !== null || h.house === 'gc';
  const isLost = (sale: string) => nobody.some((h) => h.sale === sale && misses(h));
  const rests = visits.refused !== null && now - visits.refused < REST_MS;
  const busy = on.some((s) => s.house === 'aq');
  const listOf = (s: HallSaleAhead) => {
    if (s.house !== 'aq' || (s.at <= now && !on.includes(s))) return Infinity;
    const unknown = going.some((h) => h.sale === saleKey(s) && h.unknown >= UNKNOWN_CARS);
    return listAt(s, visits.lists[saleKey(s)] ?? [], now, unknown, busy);
  };
  /** One of its other pages is open: one at a time. */
  const reads = tabs.some((t) => t.purpose !== 'room');
  const warn = (house: HallHouse, sale: string, why: Wrong) => {
    if (!(sale in opened.wrong) && !plan.warn.some((w) => w.sale === sale)) plan.warn.push({ house, sale, why });
  };

  for (const h of nobody) {
    const wrong = (why: Wrong) => (misses(h) ? warn(h.house, h.sale, why) : undefined);
    const own = rooms.find((t) => isSame(t, h));
    if (own) {
      const { spot, front } = seen.get(own.tab)!;
      // Before the reader's eyes, it is theirs; but the page that says no sale is live does not refresh itself, and they may have gone.
      if (spot === 'loading' || (front && own.quiet !== 'all')) continue;
      const loaded = now - own.loaded;
      if (spot === 'refused') wrong('refused');
      else if (spot === 'away' && loaded >= SETTLE_MS) wrong('away');
      else if (spot === 'there' && own.heard === null && own.quiet === null && loaded >= SHOWS_MS && now - own.at >= EMPTY_MS) wrong('empty');
      if (spot !== 'refused' && now >= (spot === 'away' ? awayUntil(own) : own.loaded + waitOf(h.house, own.again))) plan.load.push(own.tab);
      continue;
    }
    if (h.sale in opened.left) {
      wrong('closed');
      continue;
    }
    // Another page of that house, just loaded, may show it as well.
    if (plan.open.some((p) => p.house === h.house) || rooms.some((t) => t.house === h.house && (now - t.loaded < SHOWS_MS || plan.load.includes(t.tab)))) continue;
    const other = rooms.find((t) => t.sale === h.sale);
    if (other ? !isHeard(other, now) : theirs.has(h.house) && now - h.since < THEIRS_MS) continue;
    if (h.house === 'aq' && rests) wrong('refused');
    else if (h.house === 'mh' || gcRoomOf(h.sale) || mine.find((s) => saleKey(s) === h.sale)?.room) plan.open.push({ purpose: 'room', house: h.house, sale: h.sale, lane: h.lane });
    else if (now - h.since >= EMPTY_MS) wrong('unknown');
  }
  plan.resumed = Object.entries(opened.left).flatMap(([sale, at]) => (now - at >= GONE_MS && going.some((h) => h.sale === sale) && !nobody.some((h) => h.sale === sale) ? [sale] : []));
  const lacking = mine.filter((s) => lacksCars(s, now));
  if (known && !reads) for (const s of lacking) if (rests || listOf(s) > now) warn(s.house, saleKey(s), 'cars');
  if (halls && known) {
    const still = (sale: string, why: Wrong) => (why === 'cars' ? lacking.some((s) => saleKey(s) === sale) : isLost(sale));
    plan.fine = Object.entries(opened.wrong).flatMap(([sale, why]) => (still(sale, why) ? [] : [sale]));
  }

  for (const t of tabs) {
    const { spot, front } = seen.get(t.tab)!;
    if (front) continue;
    const over =
      t.purpose === 'room'
        ? !!halls && !halls.some((h) => h.sale === t.sale) && now - Math.max(t.heard ?? 0, t.loaded) >= SILENT_MS
        : spot === 'refused' || now - t.loaded >= UNREAD_MS || (t.heard !== null && now - t.heard >= READ_MS);
    if (over) (spot === 'away' && t.looked !== null ? plan.leave : plan.close).push(t.tab);
  }

  if (auto.aq && known && !rests && !reads) {
    const due = mine.find((s) => listOf(s) <= now);
    const last = mine.filter((s) => s.house === 'aq').at(-1);
    if (due) plan.open.push({ purpose: 'list', house: 'aq', sale: saleKey(due), lane: null });
    else if ((last?.at ?? 0) - now < AHEAD_MS && now - (visits.calendar ?? -Infinity) >= DAILY_MS) plan.open.push({ purpose: 'calendar', house: 'aq', sale: '', lane: null });
  }

  const starts = on.some((s) => (halls === null || now - s.at < STARTS_MS) && !going.some((h) => h.sale === saleKey(s)));
  const apart = reads || plan.open.some((p) => p.purpose !== 'room') ? SOON_MS : going.length || tabs.length || plan.open.length || starts ? LOOK_MS : IDLE_MS;
  const ahead = mine.flatMap((s) => [s.at + LAG_MS, listOf(s)]).filter((at) => at > now);
  plan.next = Math.min(now + apart, ...ahead);
  plan.awake = on.length > 0 || mine.some((s) => s.at > now && s.at - now <= AWAKE_MS);
  return plan;
}

/** For the panel: the sale whose room opens next; and the rooms open that still wait for theirs to begin. */
export function toOpen(auto: Auto, sales: HallSaleAhead[], now: number): HallSaleAhead | null {
  return sales.find((s) => auto[s.house] && s.at > now) ?? null;
}
export const waiting = (opened: Opened): OwnTab[] => opened.tabs.filter((t) => t.purpose === 'room' && t.heard === null && !(t.sale in opened.wrong));

/** The notification of what is wrong, in the reader's language. */
export function noteOfWrong({ house, why }: Pick<Warning, 'house' | 'why'>, lang: Lang): Note {
  const t = wordsIn(lang);
  const name = t(`h.${house}Short`);
  if (why === 'cars') return { title: t('op.carsT', { house: name }), message: t('op.cars'), button: t('rm.openSite') };
  if (why === 'closed') return { title: t('op.closedT', { house: name }), message: t(house === 'gc' ? 'op.closedGc' : 'op.closed'), button: t('op.reopen') };
  return { title: t('op.t', { house: name }), message: t(`op.${why}`), button: t(why === 'unknown' ? 'rm.openSite' : 'op.see') };
}
