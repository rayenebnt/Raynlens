// The iPhone's script on a page of Al Qaryah, PLC Auction or Copart. The cars the page shows are read as the extension reads them
// (../extension/look.ts) and sent to the Raynlens site with the team's code: those new to it, and those that changed; then the photos it lacks
// (pictures.ts). The bar (bar.ts) says how it goes. As in the extension, nothing is clicked nor opened in the reader's place, and nothing of
// the reader's own is read nor sent.

import { isAqCalendar, isAqList, isAqRoom, isAqUrl, MOST_CARS } from '../extension/aq';
import { readAqCalendar } from '../extension/aq-calendar';
import { roomsIn } from '../extension/aq-days';
import { cardsOf, groupsOf, isSettled, passStrip } from '../extension/aq-strip';
import type { PhotoHouse } from '../extension/copy';
import { CP_MOST, cpListOf, cpListsOf, isCpPhoto, withCpList, type CpLists } from '../extension/cp';
import { devCodeOf } from '../extension/keep';
import { aqData, aqLooks, cpLooks, plLooks } from '../extension/look';
import { isPlPhoto, isPlUrl, PL_MOST, plRef } from '../extension/pl';
import { browserLang, LANGS, type Lang } from '../lib/lang';
import { REPAIRS_PARAM } from '../lib/repair-ops';
import { awake } from './awake';
import { createBar, type Says } from './bar';
import { ask, drop, keep, kept } from './gm';
import { sendPhoto, type Went } from './pictures';
import { PHONE_VERSION, SITE } from './version';
import { sayIn, type Say } from './words';

type House = 'aq' | 'pl' | 'cp';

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
  /** Why it took nothing. */
  error?: string;
}

/** As many cars as the server takes at once. */
const AT_ONCE = 150;
/** The page is looked at a moment after it opened, then after each change, no more often than this. */
const FIRST_MS = 800;
const LOOK_MS = 600;
/** What only moves, a bid or a photo that came, goes no more often than this. */
const MOVES_MS = { aq: 3_000, pl: 5_000, cp: 5_000 } as const;
/** Before another try: the server did not answer, or asked for a rest. */
const DOWN_MS = 30_000;
const WAIT_MS = 5 * 60_000;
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
/** The team's code; and whether the server refused the last one. */
let code = '';
let gone = false;
const site = new Map<string, OnSite>();
let say: Say;
let bar: ReturnType<typeof createBar>;

// ---------------------------------------------------------------- reading the page

const pageOf = (cars: Omit<Car, 'facts'>[], rest: Partial<Page> = {}): Page => {
  const names = new Set<string>();
  const each = cars.filter(({ name }) => !names.has(name) && names.add(name));
  return { lots: [], total: null, foot: null, unread: false, ...rest, cars: each.map((c) => ({ ...c, facts: JSON.stringify(c.seen) })) };
};

/** The photos of Al Qaryah's cards, each with its car: the site loads them as they come into view. */
let images = new Map<HTMLImageElement, string>();

const LOOKS: Record<House, () => () => Page> = {
  aq() {
    const read = aqLooks(() => picked);
    return () => {
      // The live room is the extension's to follow.
      if (isAqRoom(location.href)) return pageOf([]);
      const { car, cards } = read();
      images = new Map(cards.map((c) => [c.photo, String(c.seen.lot)]));
      const all = [...(car ? [car] : []), ...cards.map((c) => c.seen)].slice(0, MOST_CARS);
      return pageOf(all.map((seen) => ({ name: String(seen.lot), seen, photo: seen.photo, small: false })));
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
};

/** The page is one of those the Raynlens site sends the team to: a list of cars in the Emirates. */
const isList = (): boolean =>
  house === 'aq' ? isAqList(location.href) : house === 'cp' ? cpListOf(location.href) !== null : /\/from-ae(?:\/|$)/.test(location.pathname);

// ---------------------------------------------------------------- telling the site

const team = () => ({ 'X-Raynlens-Dev': code });

async function readCode(): Promise<void> {
  code = devCodeOf(await kept('dev'));
  gone = !code && !!(await kept('gone'));
}

/** Why the site has not what was sent: no answer, too many requests, or it does not know this version of the script any more. */
let out: 'down' | 'wait' | 'old' | null = null;
/** So many times in a row without an answer. */
let downs = 0;
/** Nothing that can wait is sent before this, ms. */
let next = 0;

/** Sends the site this, with the code; what it says, or null with why in `out`. */
async function tell(path: string, body: unknown): Promise<Answer | null> {
  const sent = code;
  const res = await ask(`${SITE}api/${path}`, { data: JSON.stringify(body), headers: { ...team(), 'Content-Type': 'application/json' } });
  const status = res?.status ?? 0;
  let word: Answer | null = null;
  try {
    word = JSON.parse(res?.text ?? 'null') as Answer | null;
  } catch {
    // Not the site's own word: a page of the network the phone is on, which can turn a request down too.
  }
  const said = status === 200 ? word : null;
  const no = said ? undefined : word?.error;
  if (no === 'key' || no === 'dev') {
    if (devCodeOf(await kept('dev')) === sent) {
      await keep('gone', sent);
      await drop('dev');
    }
    await readCode();
    return null;
  }
  out = said ? null : status === 429 ? 'wait' : no && status < 500 ? 'old' : 'down';
  downs = out === 'down' ? downs + 1 : 0;
  next = Date.now() + (out === 'wait' ? WAIT_MS : out ? DOWN_MS : MOVES_MS[house]);
  return said;
}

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
  const said = await tell(`estimate?${REPAIRS_PARAM}&brief`, { ...(house === 'aq' ? {} : { house }), cars: some.map((c) => c.seen) });
  asking = false;
  if (said) {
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
  const heard = await tell('sales', { rooms: told });
  // It takes none of them: they are left at that.
  if (out === 'old') out = null;
  else if (!heard) rooms = told;
}

/** Al Qaryah's calendar, as last read: since when it says so, how many of its sales are ahead, and what the site made of it. */
let calendar: { says: string; since: number; ahead: number; state: 'new' | 'sent' | 'kept' | 'unread' } | null = null;
async function sendCalendar(): Promise<void> {
  const now = Date.now();
  const read = readAqCalendar(document, now);
  const says = JSON.stringify(read);
  if (!read) calendar = null;
  else if (calendar?.says !== says) {
    // Yesterday's sale, still on the page, goes too: it may run past midnight.
    const ahead = read.sales.filter((s) => Date.parse(`${s.day}T23:59:59+04:00`) > now).length;
    calendar = { says, since: now, ahead, state: 'new' };
  }
  const mine = calendar;
  if (mine?.state !== 'new' || !code) return;
  const wait = Math.max(mine.since + STEADY_MS, out ? next : 0) - now;
  if (wait > 0) return soon(wait);
  mine.state = 'sent';
  const said = await tell('sales', read);
  mine.state = said ? 'kept' : out === 'old' ? 'unread' : 'new';
  // It could not make it out: the script is not at fault.
  if (out === 'old') out = null;
  soon(0);
}

// ---------------------------------------------------------------- the photos

/** Those on their way, by the car's number on the site, in their order; and those tried on this page. */
const queue = new Map<number, string>();
const tried = new Set<string>();
/** So many did not get there, and why the last one; or the house refuses them all for now. */
let missed = 0;
let why: Went | '' = '';
let shut = false;
let copying = false;
/** How many times the page went out of sight: Safari drops its requests then. */
let hides = 0;

function queuePhotos(): void {
  if (house === 'aq') return;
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
  void awake(true);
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
    } else [missed, why] = [missed + 1, went];
    draw();
  }
  copying = false;
  void awake(false);
  draw();
}

/** Going through Al Qaryah's cars, for the site to load the photos of those Raynlens lacks: from the reader's tap to theirs, or to the end. */
let run: { stop: boolean } | null = null;
const isWanted = (img: HTMLImageElement): boolean => site.get(images.get(img) ?? '')?.lacks !== false;

async function addPhotos(): Promise<void> {
  if (run) return;
  const mine = (run = { stop: false });
  const from = location.href;
  void awake(true);
  draw();
  await passStrip({ groups: isAqList(from) ? cardsOf : groupsOf, wanted: isWanted, step: draw, stopped: () => mine.stop, left: () => location.href !== from });
  run = null;
  // The last ones go now, without waiting for others.
  if (!out) next = 0;
  void awake(false);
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

function saysNow(): Says | null {
  const { cars, foot } = page;
  const onRaynlens = { text: say('ip.open'), to: `${SITE}#iphone` };
  if (out === 'old') return { text: say('ip.old'), more: say('ip.oldD'), go: onRaynlens };
  if (!code) return cars.length || calendar ? { text: say(gone ? 'ip.gone' : 'ip.noCode'), more: say(gone ? 'ip.goneD' : 'ip.noCodeD'), go: onRaynlens } : null;
  if (page.unread) return { text: say('ip.en'), more: say('ip.enD') };
  if (out) return { text: say(out === 'wait' ? 'ip.wait' : 'ip.down'), more: say(downs > 1 ? 'ip.allow' : 'ip.again') };
  if (isAqCalendar(location.href)) {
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
      const more = [...images.keys()].some((img) => isWanted(img) && !isSettled(img));
      return { ...some, good: false, more: say('ip.ph', { n: have, all: cars.length }), ...(more ? { go: { text: say('ip.add'), to: () => void addPhotos() } } : {}) };
    }
    if (coming) return { text: say('ip.send'), more: say('ip.keep') };
    return all ? some : null;
  }
  const photos = queue.size ? say('ip.left', { n: queue.size }) : shut ? say('ip.shut') : missed ? say('ip.missed', { n: missed, why }) : '';
  const rest = { more: photos || some.more, good: some.good && !photos };
  const list = house === 'cp' ? cpListOf(location.href) : null;
  const total = totals.get(list ?? '') ?? 0;
  if (!list || !total) return all ? { ...some, ...rest } : null;
  const read = lists[list]?.length ?? 0;
  if (read >= total) return { text: say('ip.whole', { n: total }), ...rest, good: !photos };
  const down = foot && !inSight(foot) ? { go: { text: say('ip.foot'), to: () => foot.scrollIntoView({ block: 'center', behavior: 'smooth' }) } } : {};
  return { text: say('ip.part', { n: read, all: total }), more: say('ip.next'), ...down };
}

const draw = (): void => bar.says(saysNow());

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
const failed = (e: unknown): void => bar.says({ text: say('ip.error'), more: `${PHONE_VERSION} \u00b7 ${String(e).slice(0, 140)}` });

function pass(): void {
  if (document.hidden) return;
  if (location.href !== here) {
    here = location.href;
    since = Date.now();
    calendar = null;
    bar.again();
  }
  page = look();
  if (!page.cars.length && Date.now() < since + NONE_MS) soon(since + NONE_MS - Date.now());
  void sendCars();
  if (house === 'aq') {
    void sendRooms();
    if (isAqCalendar(here)) void sendCalendar();
  }
  keepList();
  queuePhotos();
  draw();
}

export async function onHouse(): Promise<void> {
  house = isAqUrl(location.href) ? 'aq' : isPlUrl(location.href) ? 'pl' : 'cp';
  look = LOOKS[house]();
  page = pageOf([]);
  const chosen = (await kept('lang').catch(() => null)) as Lang;
  const lang = LANGS.includes(chosen) ? chosen : browserLang();
  say = sayIn(lang);
  bar = createBar(lang, say('ip.hide'));
  try {
    await readCode();
    lists = cpListsOf(await kept('lists'));
  } catch (e) {
    return failed(e);
  }

  new MutationObserver(() => soon(LOOK_MS)).observe(document.documentElement, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src'],
  });
  document.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || bar.owns(e.target)) return;
      picked = true;
      if (copying) void awake(true);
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
    for (const at of site.values()) if (at.undated) at.facts = '';
    void readCode().then(() => soon(0));
  };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('online', back);
  soon(FIRST_MS);
}
