// Marhaba Auctions (marhabaauctions.com): live car sales, in the hall at Al Sajaa (Sharjah) and online at the same time,
// read with Marhaba's written agreement.
//
//   its sitemaps      the sales, and the page of every car with the day it last changed
//   a sale's page     its day and time, its branch when it says, how many cars it has, and the first ones in the order they come
//                     up: the sales the sitemap names, and those to come its join page or the cars' pages name before it does.
//                     Before the sale, all its cars, asked for part by part through the page's own filters (mhparts.ts): when it
//                     has more of them than before, every few hours, and once more just before it starts (wholeDue)
//   its join page     the sales to come, each on a card with its day, its hours and its place (readCards); and the run list of
//                     each, a PDF on its file server: the order all its cars come up in (mhrun.ts), read again when the link
//                     changes
//   its calendar      the same sales, by their data (readCalendar): it keeps those its join page loses for a while, and tells which
//                     country each is held in (heldAbroad). The hour it shows beside one may be the usual hour of the place; its
//                     data hold the sale's own, as its other pages say it. It also draws, a month ahead, the sales Marhaba holds
//                     every week, which have no number yet: those are read apart (mhweek.ts)
//   its car lists     /vehicles, about 75 pages, every two hours, once more just before a sale and while it runs (listsDue), and
//                     when a sale to come whose page could not be read whole has more cars than before (mhGrown): the cars on
//                     offer, the day of their sale, what the list shows of each, and whether it still waits for its turn there.
//                     The sale is over once none does (mhturns.ts); between two readings, the pages where some did are looked
//                     at again (stillWaiting). They may miss cars for hours that the page of their sale shows
//   a car's page      the car: make, model, year, mileage, specs, declared damage, starting bid, photos, and its sale
//
// Only the cars' own facts are read. A car's page also holds its VIN and, once the car is sold, the buyer's and the
// seller's data; the lists hold the VIN and the price the seller keeps secret: none of it is read, kept, written in the
// log or shown. Each car is copied field by field (factsOf); the pages themselves are never kept.
//
// A car's page is opened only while its sale has not begun, by what is known freshest of it (its page as last read,
// the lists, the first rows of its sale): never once its sale has begun or is over, sold or not. A car that comes back
// in a later sale is read again once the lists show it there, before that sale begins; its earlier sale is kept as a
// pass. A car put back on sale may still carry an earlier sale's records on its page (1 page of 283 on 18 December
// 2026): nothing can tell before the page is opened, they are not read, and a page found sold is never opened again.
// Such a car, sold once and on sale again, is in its new sale by the lists' word alone from then on (`again`): it keeps what
// its page said of the car itself, with the price the lists give.
//
// Marhaba puts a sale off by giving it another day, and may give an old number to a new sale: a sale over for a day is
// read again as soon as its join page or a car's page puts that number on a day to come (keepSale).
//
// Marhaba puts cars in a sale until its last hour, and after. Each car the lists show is put at once in the sale of its
// day (fileListed), by what the list says of it, until its page is read; one whose sale has begun stays known by the lists
// alone (`listed`: one damage, one photo). The live room, when somebody follows it, lists the cars to come: those of
// another sale are put in this one (mhInRoom). Where its live rooms stand, with nobody in them, is read apart (mhrooms.ts).
// The site's /api/ is not used (its robots.txt keeps robots out of it). Requests go one at a time, two seconds apart
// (config.ts).
import { config } from './config.ts';
import { getBytes, getText } from './http.ts';
import { allCars, partQuery, type Shown } from './mhparts.ts';
import { readJoin, readRunList, runListUrl, type MhRunList } from './mhrun.ts';
import { STILL_MS, stillOn, turnsAfter, waitsBy, type MhTurns } from './mhturns.ts';
import type { MhKnown, MhOnList, MhSaleKept, Store } from './store.ts';

export const MH_BASE = 'https://marhabaauctions.com';
export const MH_NAME = 'Marhaba Auctions';

/** The only photo addresses kept: the car photos on Marhaba's photo server. The lists give their file name only. */
const PHOTOS = 'https://api.marhabaauctions.com/';
const PHOTO = /^https:\/\/api\.marhabaauctions\.com\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
const PHOTO_FILE = /^[\w-][\w.-]*\.(?:jpe?g|png|webp)$/i;
/** The photos its live room shows of a car, from either of its picture servers. What stands under uploads/public/ is none: the page
 *  shows it in place of a photo. */
const PHOTO_SHOWN = /^https:\/\/(?:api|cdn)\.marhabaauctions\.com\/(?!uploads\/public\/)(?:[\w-]+\/){0,6}([\w-][\w.-]*\.(?:jpe?g|png|webp))$/i;
/** The address Raynlens keeps such a photo by: that of the same file among the cars' photos. Null when it is none. */
export function mhPhotoIn(url: string): string | null {
  const file = PHOTO_SHOWN.exec(url)?.[1];
  return file ? PHOTOS + file : null;
}
/** The step of the bids in a sale in the UAE, in dirhams (50 rials in Oman). */
const STEP = 500;

/** How long a live sale lasts when its page does not say: Marhaba's evening sales run past midnight (the site's HALL_HOURS). */
export const MH_SALE_HOURS = 8;
/**
 * How long a sale may run past the end its page announces (the site's HALL_OVERRUN_MS): the cars come up at the
 * auctioneer's pace, and an evening sale of 150 cars can end later than planned. Marhaba does not say when it ended: that is known
 * by its cars, once none waits for its turn (mhturns.ts), or from its live room (../../server/src/halls.ts); else, by this.
 */
export const MH_OVERRUN_HOURS = 2;
/** UTC: when a sale ends, as its page says, else MH_SALE_HOURS after its start. */
export const mhSaleEnd = (sale: Pick<MhSale, 'endsAt'> | null, at: string): string =>
  sale?.endsAt ?? new Date(Date.parse(at) + MH_SALE_HOURS * 3_600_000).toISOString();
/** UTC ms: when a sale is surely over: its end (mhSaleEnd), and the time it may run past it. */
export const mhSaleOver = (sale: Pick<MhSale, 'endsAt'> | null, at: string): number =>
  Date.parse(mhSaleEnd(sale, at)) + MH_OVERRUN_HOURS * 3_600_000;

/** The lists are read once more this long before each sale starts, for the cars put in it on its last day: a reading takes some
 *  three minutes, and the new cars' pages, a few more, may still be opened then. */
const BEFORE_MS = 25 * 60_000;
/** While a sale runs, they are read again after this long: Marhaba still puts cars in it. */
const DURING_MS = 25 * 60_000;
/** The pages of the cars of a sale that begins within this long are read first. */
const SOON_MS = 3_600_000;
/** A car Marhaba has just added has no photo yet, nor its mileage: its page is read again after so long, and sooner as its sale draws near. */
const BARE_MS = 50 * 60_000;
const BARE_SOON_MS = 20 * 60_000;
/** Pages of the lists that come empty one after another before their end, and stop the reading. */
const EMPTY_MOST = 3;
/** The sales a reading of the lists follows (followTurns) start within this long: their cars wait from a little before. */
const ROOM_OPENS_MS = 3_600_000;
/** A page that turned out to be of a sale already begun, though the lists put the car in a later one, is not opened again for
 *  this long: the lists were ahead of it, or wrong. */
const LATE_AGAIN_MS = 12 * 3_600_000;

export interface MhSale {
  id: number;
  /** UTC, ISO 8601: when the sale starts. */
  startsAt: string | null;
  /** UTC: when it ends, when the page says. */
  endsAt: string | null;
  /** "Sharjah Al Sajaa Branch", when the page says. */
  branch: string | null;
  /** Cars the sale page counts. */
  total: number | null;
  /** The run number of its cars, and the yard each stands in, by car: the first twelve, or all once its page was read whole. */
  runs: Record<string, { run: number | null; yard: string | null }>;
  /** Held in Oman, its prices in rials: Raynlens leaves it aside. Null when nothing says where. */
  abroad?: boolean | null;
  /** UTC: since when Marhaba has taken it off (mhoff.ts); null, or none, when it has not. It is not held: its cars are on sale nowhere until
   *  they are put in another one. */
  off?: string | null;
}

export interface MhCar {
  /** The number that ends the car's address ("2006-toyota-corolla-92183"). */
  id: number;
  permalink: string;
  url: string;
  lot: string | null;
  saleId: number | null;
  /** Dubai day and time of the car's sale, as its page gives them: "2026-12-18", "18:45". */
  saleDay: string | null;
  saleTime: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  engine: string | null;
  gearbox: string | null;
  fuel: string | null;
  drive: string | null;
  body: string | null;
  cylinders: string | null;
  color: string | null;
  interior: string | null;
  odometer: number | null;
  /** The odometer's unit; null when the page says something else (exempt, not actual). */
  unit: 'mi' | 'km' | null;
  /** As written: AMERICAN, CANADIAN, GCC… */
  spec: string | null;
  /** The damage the house declares, the main one first: "Front End", "Minor Dent/Scratches". */
  damage: string[];
  /** The state the house declares: "RUN & DRIVE", "NO START". */
  tags: string[];
  keys: boolean | null;
  testDrive: boolean | null;
  warranty: boolean | null;
  startBid: number | null;
  step: number | null;
  /** The highest bid placed online before the sale. */
  prebid: number | null;
  /** A buyer's fee applies to this car; its amount is not published. */
  buyerFee: boolean;
  /** "Listed-Ready"… */
  status: string | null;
  sold: boolean;
  /** Marhaba's own number for what is sold: 1 for nearly all, motorbikes included, and 4 for some cars, most of them back after a sale. It does not
   *  tell a car: its body and its name do (normalize.ts isCar). */
  type: number | null;
  photos: string[];
  /** Known by the lists alone, its page never read: one damage and one photo at most, its keys and gearbox not known. */
  listed?: true;
  /** Sold in an earlier sale, and on sale again: its page holds the records of that sale, and is never opened again. */
  again?: true;
  /** What put it in its sale when its page did not, and when (UTC): the lists, or the live room, which showed it to come. */
  filed?: { by: 'lists' | 'room'; at: string };
  /** It stands in Marhaba's yard in Oman (standsInOman): the site leaves it out, whatever the sale it is in. Null, or left out, when nothing says
   *  where it stands. The store keeps it apart from the rest (MhKnown oman), as the lists say it of the cars whose page is known too. */
  oman?: boolean | null;
}

// ---------------------------------------------------------------- reading the pages

/** The page's data: Next.js sends it in pieces of text, self.__next_f.push([1,"…"]). */
export function dataOf(html: string): string {
  let out = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out += JSON.parse(m[1] ?? '""') as string;
    } catch {
      // A piece that is not text.
    }
  }
  return out;
}

/** The JSON object or array that starts at `start`, read to its matching end; null when there is none, or it does not parse. */
export function jsonAt(text: string, start: number): unknown {
  const open = text[start];
  if (open !== '{' && open !== '[') return null;
  let depth = 0;
  let inString = false;
  for (let k = start; k < text.length; k++) {
    const c = text[k];
    if (inString) {
      if (c === '\\') k++;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, k + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** The object or array after the first `"key":` of the text. */
export function valueOf(text: string, key: string): unknown {
  const at = text.indexOf(`"${key}":`);
  return at < 0 ? null : jsonAt(text, at + key.length + 3);
}

/** The page's words, each piece of text apart: "Thu, 17 Dec 2026 | 05:00 PM (UAE) | Make | …". */
export function wordsOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' | ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*\|\s*)+/g, ' | ');
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const str = (v: unknown): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  return t && !/^(n\/?a|-+|null|undefined|none|0)$/i.test(t) ? t : null;
};
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(/[,\s]/g, '')) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const yesNo = (v: unknown): boolean | null => {
  const t = str(v);
  if (t === null) return null;
  if (/^(yes|y|true|1)$/i.test(t)) return true;
  if (/^(no|n|false)$/i.test(t)) return false;
  return null;
};

/** The car's number at the end of its address: "2006-toyota-corolla-92183" → 92183. */
export const idOf = (permalink: unknown): number | null => {
  const m = typeof permalink === 'string' ? /-(\d+)$/.exec(permalink) : null;
  return m ? Number(m[1]) : null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEP = '[ |]*';
/** "Fri, 18 Dec 2026 | 06:45 PM - 02:00 AM (UAE) | Sharjah Al Sajaa Branch": the end and the branch are not always there. The word before the
 *  date is any: on the day itself, Marhaba writes "Today, 18 Dec 2026". */
const WHEN = new RegExp(
  `(?:\\b[A-Z][a-z]{2,8},? )?\\b(\\d{1,2}) (${MONTHS.join('|')})[a-z]* (\\d{4})${SEP}(\\d{1,2}):(\\d{2}) ?([AP]M)` +
    `(?:${SEP}[-–]${SEP}(\\d{1,2}):(\\d{2}) ?([AP]M))?${SEP}\\(UAE\\)(?:${SEP}([A-Za-z][A-Za-z .'-]{2,50}?Branch)\\b)?`,
);

const pad = (n: number) => String(n).padStart(2, '0');
const hour24 = (h: string, ampm: string) => (Number(h) % 12) + (ampm.toUpperCase() === 'PM' ? 12 : 0);

/** A Dubai day and time ("2026-12-18", "18:45") in UTC, ISO 8601. */
export function dubaiAt(day: string | null, time: string | null): string | null {
  if (!day || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  const t = time && /^\d{1,2}:\d\d$/.test(time) ? time.padStart(5, '0') : '00:00';
  const d = new Date(`${day}T${t}:00+04:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Whether a row of a sale's page is of a car sold in Oman, as Marhaba's own pages tell it: by its market or its currency, else
 *  by the step of its bids (50 in rials, 500 in dirhams). Null when the row says none of them. */
function soldAbroad(row: Obj): boolean | null {
  const market = str(row.market_region)?.toLowerCase();
  const currency = str(row.display_currency)?.toUpperCase();
  if (market === 'oman' || currency === 'OMR') return true;
  if (market || currency) return false;
  const step = num(row.bid_increment);
  return step === 50 ? true : step === 500 ? false : null;
}

/** Where Marhaba's pages name the yard of a car, as their own script looks for it. */
const YARDS = ['warehouse_name', 'warehouse_title', 'dubai_warehouse_name'] as const;

/**
 * Whether a car stands in Oman, as Marhaba's own pages tell it: by its market, its currency or its yard, or by the step of its bids: 50 for
 * the cars of that yard, even in a sale in the UAE, whose others go up by 500. One of them is enough. Null when none tells.
 */
function standsInOman(row: Obj): boolean | null {
  const step = num(row.bid_increment);
  const signs = [soldAbroad(row), step === 50 ? true : step === 500 ? false : null, ...YARDS.map((k) => inOman(str(row[k])))];
  return signs.includes(true) || (signs.includes(false) ? false : null);
}

/** When and where a sale is, by the words of a page (WHEN). */
function whenIn(w: RegExpMatchArray | null): Pick<MhSale, 'startsAt' | 'endsAt' | 'branch'> {
  if (!w) return { startsAt: null, endsAt: null, branch: null };
  const [, dd, mon, yyyy, h1, m1, p1, h2, m2, p2, br] = w;
  const day = `${yyyy}-${pad(MONTHS.indexOf(mon ?? '') + 1)}-${pad(Number(dd))}`;
  const startsAt = dubaiAt(day, `${pad(hour24(h1 ?? '0', p1 ?? 'AM'))}:${m1}`);
  let endsAt = h2 && m2 && p2 && startsAt ? dubaiAt(day, `${pad(hour24(h2, p2))}:${m2}`) : null;
  // "06:45 PM - 02:00 AM": the end is on the next day.
  if (endsAt && startsAt && endsAt <= startsAt) endsAt = new Date(Date.parse(endsAt) + 86_400_000).toISOString();
  return { startsAt, endsAt, branch: br ? br.trim() : null };
}

/** A sale's page: when it is, where, how many cars, and the order of the first ones; and whether its live room is open
 *  (`live`: a car it shows is in the live auction), when the page shows the room's state rather than the sale's. */
export function readSale(id: number, html: string): MhSale & { live: boolean } {
  const { startsAt, endsAt, branch } = whenIn(WHEN.exec(wordsOf(html)));
  const data = dataOf(html);
  const total = /"totalCount":(\d+)/.exec(data);
  const runs: MhSale['runs'] = {};
  let live = false;
  const places: boolean[] = [];
  const items = valueOf(data, 'initialData');
  if (Array.isArray(items)) {
    for (const it of items) {
      if (!isObj(it)) continue;
      const car = idOf(it.permalink);
      if (car !== null) runs[String(car)] = { run: num(it.orderNo), yard: str(it.warehouse_name) };
      if (String(it.is_in_live) === '1') live = true;
      const place = car === null ? null : soldAbroad(it);
      if (place !== null) places.push(place);
    }
  }
  // By most of its cars: a sale in the UAE may hold a few that wait in Marhaba's yard in Oman.
  const abroad = places.length ? places.filter(Boolean).length * 2 > places.length : null;
  return { id, startsAt, endsAt, branch, total: total ? Number(total[1]) : null, runs, abroad, live };
}

/** The run numbers known of a sale, once its page has shown its first cars again: one it gives to another car now is not its own any more. */
function runsKept(before: MhSale['runs'], read: MhSale['runs']): MhSale['runs'] {
  const given = new Set(Object.values(read).map((r) => r.run));
  return { ...Object.fromEntries(Object.entries(before).filter(([id, r]) => id in read || r.run === null || !given.has(r.run))), ...read };
}

/** The Dubai day a sale starts on; null when nothing says when. */
const dayOf = (sale: Pick<MhSale, 'startsAt'> | undefined): string | null => (sale?.startsAt ? dubaiDay(new Date(sale.startsAt)) : null);

/**
 * What a sale's page read at `at` leaves of the sale, given what was read before. Once the sale has begun, or its live
 * room is open, the page shows the room's state, not the sale's: no cars or a few, the time the room opened, no end. So
 * the time, the count and the run order read before stay; the page's are taken only before then, or when it puts the
 * sale back to later; on a later day, whatever it shows of a room. A page without a day, or of an earlier one that is over,
 * leaves what is known as well. The end and the place stay when a page of the same day does not say them.
 */
export function keptSale(read: MhSale & { live?: boolean }, before: MhSale | undefined, at: number): MhSale {
  const { live, ...sale } = read;
  if (!before) return sale;
  const [was, is] = [dayOf(before) ?? '', dayOf(sale) ?? ''];
  const begun = before.startsAt !== null && Date.parse(before.startsAt) <= at;
  const open = !!live || (sale.total === 0 && !!before.total);
  const toCome = sale.startsAt !== null && Date.parse(sale.startsAt) > at;
  // Not begun: the page's time, whatever it is, but for a day gone by.
  if (toCome ? !open || is > was : !begun && !open && is !== '' && is >= was)
    return is === was ? { ...sale, endsAt: sale.endsAt ?? before.endsAt, branch: sale.branch ?? before.branch, runs: runsKept(before.runs, sale.runs) } : sale;
  return {
    ...sale,
    startsAt: before.startsAt ?? sale.startsAt,
    endsAt: before.endsAt ?? (is === was || !was ? sale.endsAt : null),
    branch: sale.branch ?? before.branch,
    total: before.total ?? sale.total,
    runs: Object.keys(before.runs).length ? before.runs : sale.runs,
    abroad: before.abroad ?? sale.abroad,
  };
}

/** A sale to come as Marhaba's join page shows it while no live room is open: on a card, with the way to its cars. */
export interface MhCard {
  id: number;
  /** UTC. Null when the card gives no day we can read: the sale's own page does. */
  startsAt: string | null;
  endsAt: string | null;
  /** Where it takes place, as written. */
  place: string | null;
  /** "120 Vehicles". */
  total: number | null;
}

const SALE_LINK = /<a\b[^>]*?\bhref="(?:https:\/\/(?:www\.)?marhabaauctions\.com)?(?:\/[a-z]{2})?\/auctions\/live\/(\d+)\/?(?:[?#][^"]*)?"[^>]*>/gi;
const VEHICLES = /(\d[\d,]*)[ |]*Vehicles?\b/gi;
/** What a place is written with: an emirate or a country, an industrial area, a branch. */
const PLACE = /\b(?:Dubai|Sharjah|Ajman|Abu Dhabi|Al Ain|Umm Al|Ras Al|Fujairah|U\.?A\.?E|Oman|Muscat|Industrial|Branch)\b/i;

/** The country a place is in, by the last name in it that tells one: "Dubai Street, Muscat, Oman" is in Oman. */
const COUNTRY = /\b(?:(Oman|Muscat|Seeb|Barka|Sohar|Salalah|Nizwa)|Dubai|Sharjah|Ajman|Abu Dhabi|Al Ain|Umm Al|Ras Al|Fujairah|U\.?A\.?E)\b/gi;
/** Whether a place is in Oman; null when its words do not say. */
export const inOman = (place: string | null): boolean | null => {
  const last = [...(place ?? '').matchAll(COUNTRY)].at(-1);
  return last ? last[1] !== undefined : null;
};

/** What the join page says, the number of each sale where the way to its cars stands. */
const cardWords = (html: string): string => wordsOf(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(SALE_LINK, ' §$1§ '));

/** What it writes around that way, for the log: the site's menus fill the rest. */
export function besideCard(html: string, id: number): string {
  const words = cardWords(html).replace(/[ |]*\|[ |]*/g, ' | ');
  const at = words.indexOf(`§${id}§`);
  return at < 0 ? '' : words.slice(Math.max(0, at - 300), at + 300).trim();
}

/**
 * The sales to come on the join page, by the links to their cars. Each card gives the number of cars, the day and hours, the place, before
 * its link or after a first one: the first thing the page shows says which.
 */
export function readCards(html: string): MhCard[] {
  const words = cardWords(html);
  const links = [...words.matchAll(/§(\d+)§/g)].map((m) => ({ at: m.index, id: Number(m[1]) }));
  const cards = new Map<number, MhCard>(links.map(({ id }) => [id, { id, startsAt: null, endsAt: null, place: null, total: null }]));
  const dates = [...words.matchAll(new RegExp(WHEN, 'g'))];
  const linkFirst = links.length > 0 && links[0]!.at < (dates[0]?.index ?? Number.POSITIVE_INFINITY);
  let from = 0;
  for (const [i, w] of dates.entries()) {
    const next = dates[i + 1]?.index ?? words.length;
    const link = linkFirst ? links.findLast((l) => l.at < w.index) : links.find((l) => l.at > w.index);
    const card = link && cards.get(link.id);
    if (card && card.startsAt === null) {
      const { startsAt, endsAt, branch } = whenIn(w);
      // What follows it on the same card: the next link, or the next one's date, ends it.
      const after = (words.slice(w.index + w[0].length, next).split('§')[0] ?? '').split('|').map((t) => t.trim());
      const place = branch ?? after.find((t) => t.length > 8 && PLACE.test(t))?.slice(0, 80) ?? null;
      const count = [...words.slice(from, w.index).matchAll(VEHICLES)].at(-1)?.[1];
      cards.set(card.id, { ...card, startsAt, endsAt, place, total: count ? Number(count.replaceAll(',', '')) : null });
    }
    from = w.index + w[0].length;
  }
  return [...cards.values()];
}

/** A sale as Marhaba's calendar gives it. */
export interface MhOnCalendar extends Omit<MhCard, 'id'> {
  /** Null while it has none: nothing leads to its cars yet. */
  id: number | null;
  /** Held in another country; null when it does not say in which. */
  abroad: boolean | null;
  /** What else its data say of it, for the log, when it is not as the others. */
  note: string;
}

/** The sales of Marhaba's calendar, by its data. Only these fields are read: its number, its day and hours, its place, how many cars, its
 *  country, whether it is shown. Null when the page has no calendar we know. */
export function readCalendar(html: string): MhOnCalendar[] | null {
  const all = valueOf(dataOf(html), 'initialAuctions');
  if (!Array.isArray(all)) return null;
  const time = (day: unknown, hour: unknown) => (/^\d{1,2}:\d\d/.test(str(hour) ?? '') ? dubaiAt(str(day)?.slice(0, 10) ?? null, str(hour)!.slice(0, 5).replace(/:$/, '')) : null);
  return all.filter(isObj).map((a) => {
    const startsAt = time(a.auction_date, a.auction_time);
    const endsAt = time(a.auction_end_date ?? a.auction_date, a.auction_end_time);
    const country = str(a.country) ?? '';
    const id = num(a.new_index);
    // The same day and hour once more, in one piece: what it says otherwise is for the log.
    const again = str(a.auction_datetime)?.slice(0, 16) ?? '';
    return {
      id: id && Number.isInteger(id) && id > 0 ? id : null,
      startsAt,
      endsAt: startsAt && endsAt && endsAt > startsAt ? endsAt : null,
      place: PLACE.test(str(a.location_id) ?? '') ? str(a.location_id)!.slice(0, 80) : null,
      total: num(a.totalvehicles) || null,
      abroad: country ? !/^(?:u\.?a\.?e\.?|ae|united arab emirates)$/i.test(country) : null,
      note: [a.show_in_list === false && 'not shown', num(a.status) !== 1 && `status ${num(a.status)}`, country && !/^uae$/i.test(country) && `in ${country.slice(0, 20)}`, again && again !== `${str(a.auction_date)?.slice(0, 10)} ${str(a.auction_time)?.slice(0, 5)}` && `also ${again}`]
        .filter(Boolean)
        .join(', '),
    };
  });
}

/** What of a calendar counts as announced at `at` (ms): the sales of the UAE it shows, with their number, still to begin. */
export const calendarCards = (all: MhOnCalendar[], at: number): MhCard[] =>
  all.flatMap(({ id, abroad, note, ...c }) => (id !== null && !abroad && !note.includes('not shown') && c.startsAt && Date.parse(c.startsAt) > at ? [{ id, ...c }] : []));

/** Whether a calendar has sales of the month of that day (UTC): it then says, too, which ones it lacks. */
export const calendarHas = (all: MhOnCalendar[], day: string): boolean => {
  const month = (utc: string) => dubaiDay(new Date(utc)).slice(0, 7);
  return all.some((s) => s.startsAt !== null && month(s.startsAt) === month(day));
};

/** Whether nothing is sold in Oman on a day, as the calendar shows that month: a car that waits there is then for the sale in the UAE. */
const onlyHere = (all: MhOnCalendar[] | undefined, day: string): boolean =>
  !!all && calendarHas(all, `${day}T12:00:00.000Z`) && !all.some((s) => s.abroad && dayOf(s) === day);

/** A sale as the calendar puts it on its own day, when that is still to come: a sale's own page may keep the hour it was first given. */
export function asCalendar(sale: MhSale, card: MhCard | undefined, at: number): MhSale {
  if (!card?.startsAt || sale.startsAt === card.startsAt || Date.parse(card.startsAt) <= at || dayOf(sale) !== dayOf(card)) return sale;
  return { ...sale, startsAt: card.startsAt, endsAt: card.endsAt ?? sale.endsAt, total: sale.total ?? card.total };
}

/** A sale as its card on the join page completes it: its end, its place, its count when nothing else says them; its day, when what is known of
 *  it is over, or says none. Null when the card adds nothing. */
export function withCard(sale: MhSale | undefined, card: MhCard, at: number): MhSale | null {
  if (!card.startsAt || Date.parse(card.startsAt) <= at) return null;
  const { startsAt, endsAt, place: branch, total } = card;
  if (!sale?.startsAt || (Date.parse(sale.startsAt) <= at && dayOf(sale) !== dayOf(card)))
    return { id: card.id, startsAt, endsAt, branch, total, runs: {}, abroad: sale?.abroad ?? null };
  const lacks = (sale.endsAt === null && endsAt !== null) || (sale.branch === null && branch !== null) || (sale.total === null && total !== null);
  return lacks && dayOf(sale) === dayOf(card) ? { ...sale, endsAt: sale.endsAt ?? endsAt, branch: sale.branch ?? branch, total: sale.total ?? total } : null;
}

/** The sales Marhaba announces that are not as the store knows them at `at` (ms): new, on another day or at another hour. */
export function cardsNew(cards: MhCard[], sales: Pick<MhSale, 'id' | 'startsAt' | 'abroad'>[], at: number): MhCard[] {
  const known = new Map(sales.map((s) => [s.id, s]));
  return cards.filter((c) => {
    const s = known.get(c.id);
    // One held abroad is left aside, whatever its hour. One whose card gives no day is to come all the same.
    if (s?.abroad && (!c.startsAt || !s.startsAt || dayOf(s) === dayOf(c))) return false;
    return !s?.startsAt || (c.startsAt ? s.startsAt !== c.startsAt : Date.parse(s.startsAt) + 86_400_000 < at);
  });
}

/** So many cars whose pages say the same day, at least, date a sale whose own page does not. */
const CARS_SAY = 3;
/** Marhaba's own numbers are far under this: above, it is a sale held under a number it has given to another day since. */
const OWN_MOST = 100_000_000;
/** The number such a sale is kept under: its own, then its day. */
const heldAs = (id: number, day: string): number => Number(`${id}${day.replaceAll('-', '')}`);

/** So many cars known in a sale, at least, tell where it is held better than the few its page shows. */
const CARS_TELL = 5;
/** Whether a sale is held in another country: as the calendar says, for that day; else as its place does; else as its page does, by the cars it
 *  shows. Those are twelve at most, and may nearly all wait in Marhaba's yard in Oman for a sale in the UAE: they do not count against most of
 *  the cars known in it. */
export function heldAbroad(store: Store, sale: MhSale, calendar: MhOnCalendar[]): boolean | null {
  const day = dayOf(sale);
  const said = calendar.find((c) => c.id === sale.id && dayOf(c) === day)?.abroad ?? inOman(sale.branch);
  if (said !== null || !sale.abroad) return said ?? sale.abroad ?? null;
  const { cars, rials } = store.mhPriced(sale.id, day);
  return cars < CARS_TELL || rials * 2 > cars;
}

/** The sales known here that the calendar holds in another country than was thought, that day: kept as it says. Those that change sides. */
export function countriesBy(store: Store, calendar: MhOnCalendar[]): { id: number; abroad: boolean }[] {
  return store.mhSales().flatMap((s) => {
    const abroad = calendar.find((c) => c.id === s.id && dayOf(c) === dayOf(s))?.abroad ?? null;
    return abroad !== null && store.saveMhAbroad(s.id, abroad) && (abroad || s.abroad) ? [{ id: s.id, abroad }] : [];
  });
}

/** Keeps a sale as read at `at`. True when that is news: one that was not known, or that is on another day or at another hour. */
function keepSale(store: Store, sale: MhSale, before: MhSaleKept | undefined, at: string, say: (msg: string) => void): boolean {
  const [was, is] = [dayOf(before), dayOf(sale)];
  const news = is !== null && was !== is;
  // Its day has passed, and it has another one.
  const held = news && was !== null && Date.parse(before!.startsAt!) <= Date.parse(at) && store.mhDayMoved(sale.id, was, heldAs(sale.id, was));
  store.saveMhSale(sale, at);
  // It was off: it is held on that day.
  if (news && before?.off) store.saveMhOff(sale.id, null);
  if (before && sale.abroad != null && (sale.abroad || before.abroad) && sale.abroad !== before.abroad) say(`marhaba: sale ${sale.id} is held ${sale.abroad ? 'abroad' : 'in the UAE after all'}`);
  if (news) say(`marhaba: sale ${sale.id} is on ${is} (${sale.startsAt!.slice(11, 16)} UTC, ${sale.total ?? '?'} cars${sale.abroad ? ', held abroad' : ''})${was === null ? '' : `, no more on ${was}, ${held ? 'when it was held' : 'when it was not held'}`}`);
  const later = !news && is !== null && before!.startsAt !== sale.startsAt;
  if (later) say(`marhaba: sale ${sale.id} begins at ${sale.startsAt!.slice(11, 16)} UTC, no more at ${before!.startsAt!.slice(11, 16)}`);
  return news || later;
}

/** What is said of a sale whose page does not exist, or not any more. */
export const NO_PAGE = 'it has none';
/** What the page of a sale shows, in a few words, for the log: its day as written, how many cars, its titles. */
function saleSays(html: string): string {
  const [words, data] = [wordsOf(html), dataOf(html)];
  const items = valueOf(data, 'initialData');
  const titles = [...html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => wordsOf(m[2] ?? '').replace(/[ |]+/g, ' ').replace(/\b(?=\w*\d)[A-Z0-9]{8,}\b/gi, '…').trim().slice(0, 50));
  return `${WHEN.exec(words)?.[0].replace(/[ |]+/g, ' ') ?? 'no day'}, ${/"totalCount":(\d+)/.exec(data)?.[1] ?? '?'} cars, ${Array.isArray(items) ? items.length : 'none'} shown, titles: ${titles.filter(Boolean).slice(0, 6).join(' / ') || 'none'}`;
}

/** The titles of a list of tags ([{ title: "RUN & DRIVE" }]). */
const titles = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap((t) => (isObj(t) && str(t.title) ? [str(t.title) as string] : [])) : []);
const unique = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => x !== null))];

/** A car's own facts, copied one by one from what a page or a list holds of it, and nothing else of it; without its sale. */
function factsOf(o: Obj, id: number, permalink: string): MhCar {
  const unit = str(o.odometer_type);
  const images = [o.featured_image, ...(Array.isArray(o.other_images) ? o.other_images : [])];
  const status = str(o.vehicle_auction_status) ?? str(o.v_status);
  return {
    id,
    permalink,
    url: `${MH_BASE}/vehicles/${permalink}`,
    lot: str(o.lot_no),
    saleId: null,
    saleDay: null,
    saleTime: null,
    year: num(o.year),
    make: str(o.make_title),
    model: str(o.model_title),
    engine: str(o.engine_type),
    gearbox: str(o.transmission),
    fuel: str(o.fuel),
    drive: str(o.drive_type),
    body: str(o.body_type),
    cylinders: str(o.cylinders),
    color: str(o.exterior_color),
    interior: str(o.interior_color),
    odometer: num(o.odometer),
    unit: unit && /^mi/i.test(unit) ? 'mi' : unit && /^k/i.test(unit) ? 'km' : null,
    spec: str(o.specification),
    damage: unique([str(o.primary_damage), str(o.secondary_damage)]),
    tags: unique([...titles(o.tagsarr), str(o.highlights1_title), str(o.highlights2_title)]),
    keys: yesNo(o.keytext),
    testDrive: yesNo(o.test_drive),
    warranty: yesNo(o.warranty),
    startBid: num(o.bid_starting),
    step: num(o.bid_increment),
    prebid: num(o.latest_prebid),
    buyerFee: num(o.apply_buyerfee) === 1,
    status,
    // Whether it is sold, from flags and from the length of its sale records only: what they hold is not read.
    sold:
      o.isSold === true ||
      num(o.isSold) === 1 ||
      /^sold\b/i.test(str(o.soldLabel) ?? '') ||
      /^sold\b/i.test(status ?? '') ||
      (Array.isArray(o.sold) && o.sold.length > 0),
    type: num(o.vehicle_type),
    photos: unique(images.map((u) => (typeof u === 'string' && PHOTO.test(u) ? u : null))),
    oman: standsInOman(o),
  };
}

/**
 * A car's page: the car's own facts only (factsOf). Its data hold several objects for the car (the page, its related cars);
 * the one read is the largest whose address is the page's. Null when the page holds no car.
 */
export function readCar(html: string, permalink: string): MhCar | null {
  const data = dataOf(html);
  let main: Obj | null = null;
  let size = 0;
  for (const m of data.matchAll(/\{"_id":"/g)) {
    const o = jsonAt(data, m.index);
    if (!isObj(o) || o.permalink !== permalink) continue;
    const n = Object.keys(o).length;
    if (n > size) {
      main = o;
      size = n;
    }
  }
  const id = idOf(permalink);
  if (!main || id === null) return null;
  const details = valueOf(data, 'auctionDetails');
  const sale = isObj(details) ? details : {};
  return {
    ...factsOf(main, id, permalink),
    saleId: num(main.auction_index),
    saleDay: str(sale.auction_date) ?? str(main.auction_date),
    saleTime: str(sale.auction_time),
  };
}

/** A car of Marhaba's lists: its number, its address, the day of its sale, and its own facts as the list shows them. */
export interface MhListed {
  id: number;
  permalink: string;
  /** Dubai day of its sale, as the list gives it; null when the car is in no sale yet. */
  saleDay: string | null;
  /** Its own facts, without its sale's number, which the lists do not give. */
  car: MhCar;
  /** It is in Oman: for sale there, its price in rials, or waiting there for a sale in the UAE (onlyHere). Null when the list does not say. */
  abroad: boolean | null;
  /** It waits for its turn in the sale it is in (mhturns.ts). */
  waits: boolean;
  /** What the list says of its place there, for the log: "Participating 1/1", "Listed-Ready 0/0". */
  state: string;
}

/** A car as the lists show it, and the page of its sale; null when it is none. */
function listedOf(o: unknown): MhListed | null {
  if (!isObj(o) || typeof o.permalink !== 'string' || !/^[a-z0-9-]+$/i.test(o.permalink)) return null;
  const id = idOf(o.permalink);
  if (id === null) return null;
  const saleDay = typeof o.auction_date === 'string' && /^\d{4}-\d\d-\d\d/.test(o.auction_date) ? o.auction_date.slice(0, 10) : null;
  const facts = factsOf(o, id, o.permalink);
  const file = str(o.featured_image);
  const photos = facts.photos.length || !file || !PHOTO_FILE.test(file) ? facts.photos : [PHOTOS + file];
  const said = [str(o.v_status), str(o.vehicle_auction_status)];
  return {
    id,
    permalink: o.permalink,
    saleDay,
    car: { ...facts, saleDay, step: facts.step ?? num(o.display_bid_increment) ?? STEP, photos, listed: true },
    abroad: soldAbroad(o),
    waits: said.some(waitsBy),
    state: `${said.find((x) => x !== null) ?? '?'} ${num(o.vehicle_status) ?? '?'}/${num(o.is_in_live) ?? '?'}`.slice(0, 40),
  };
}

/** A page of Marhaba's car lists (/vehicles): its cars, and the number of the last page. */
export function readList(html: string): { cars: MhListed[]; lastPage: number } {
  const data = dataOf(html);
  const cars = new Map<number, MhListed>();
  for (const m of data.matchAll(/\{"_id":"/g)) {
    const car = listedOf(jsonAt(data, m.index));
    if (car && !cars.has(car.id)) cars.set(car.id, car);
  }
  const pages = [...html.matchAll(/href="\/vehicles\/page\/(\d+)"/g)].map((m) => Number(m[1]));
  return { cars: [...cars.values()], lastPage: Math.max(1, ...pages) };
}

/** A car a sale's page shows: as the lists do, with its run number and its yard. */
interface MhInSale extends MhListed {
  run: number | null;
  yard: string | null;
}

/** The cars a sale's page shows, asked for a part of them or not: the first twelve, and how many there are. Null when it says nothing of them. */
export function readSaleCars(html: string): Shown<MhInSale> | null {
  const data = dataOf(html);
  const total = /"totalCount":(\d+)/.exec(data);
  const items = valueOf(data, 'initialData');
  if (!total || !Array.isArray(items)) return null;
  const cars = items.flatMap((o: unknown): MhInSale[] => {
    const car = listedOf(o);
    return car && isObj(o) ? [{ ...car, run: num(o.orderNo), yard: str(o.warehouse_name) }] : [];
  });
  return { total: Number(total[1]), rows: items.length, cars };
}

/** The addresses of a sitemap, with the day each page last changed. */
export function readSitemap(xml: string): { url: string; lastmod: string | null }[] {
  return [...xml.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/g)].flatMap((m) => {
    const body = m[1] ?? '';
    const url = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(body)?.[1];
    const lastmod = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/.exec(body)?.[1] ?? null;
    return url ? [{ url: url.replace(/&amp;/g, '&'), lastmod }] : [];
  });
}

// ---------------------------------------------------------------- the reading

export interface MhPull {
  /** Sale pages read. */
  sales: number;
  /** Sales that were not known, or that are on another day. */
  moved: number;
  /** Car pages in the sitemaps. */
  listed: number;
  /** Car pages read. */
  read: number;
  added: number;
  changed: number;
  /** Cars neither the sitemaps nor the lists show any more, or whose page is gone. */
  gone: number;
  /** Cars to be sold today or later, not sold yet. */
  upcoming: number;
  /** Pages left for the next reading (a limit, or the end of the collection). */
  left: number;
  /** Pages of the car lists read (none when they were read less than two hours ago). */
  listPages: number;
  /** Cars the lists show, when they were read. */
  listCars: number;
  /** Cars that left the lists since their last full reading. */
  listLeft: number;
  /** Car pages changed since they were read, left alone: the car's sale has begun or is over, or the car is sold. */
  held: number;
  /** Cars read again in a later sale after an earlier one: the earlier one is kept as a pass. */
  rerun: number;
  /** Car pages that turned out, once read, to be of a sale already begun: none, unless the lists say another sale than the page. */
  late: number;
  /** Cars put in a sale by the lists alone: new to Raynlens, or moved there once their page could not be opened any more. */
  filed: number;
  /** Cars of the lists in no sale for now: several are held on their day, and nothing says which one is theirs. */
  unsure: number;
  /** Run lists the join page links, and those read (new, or their link changed). */
  runListsLinked: number;
  runLists: number;
}

export interface MhOptions {
  now?: () => Date;
  /** The page of a car still to be sold is read again after this many hours. */
  maxAgeH?: number;
  /** The car lists are read again after this many hours. */
  listEveryH?: number;
  /** The car lists are read again whatever the time of the last reading. */
  lists?: boolean;
  /** Nothing but the car lists is read. */
  listsOnly?: boolean;
  /** Car pages read at most. */
  limit?: number;
  /** Sales whose own page is to be read, whatever is known of them: something says that they are to come. */
  sales?: number[];
  /** The sales of its calendar, as last read. */
  calendar?: MhOnCalendar[];
  /** Sales are new or on another day, or the lists were read and changed the cars of the sales: the pages, read next, take minutes. */
  onFiled?: () => void;
  /** What a whole reading of the lists says of a sale (mhturns.ts turnsAfter): it is over since then (UTC), or cars had their turn after that. */
  onTurns?: (sale: number, says: 'over' | 'on', since: string) => void;
  /** Filled with the page of the lists each car stands on, by their last whole reading (stillWaiting). */
  where?: Map<number, number>;
  /** What the page of each sale last showed, for the log, when it gave no day to come; NO_PAGE when it was gone. */
  told?: Map<number, string>;
  say?: (msg: string) => void;
  stopping?: () => boolean;
}

/** Today in Dubai: "2026-12-18". */
export const dubaiDay = (d: Date) => new Date(d.getTime() + 4 * 3_600_000).toISOString().slice(0, 10);

/**
 * Whether the car lists are to be read again at `now` (ms), last read at `last`: after `everyMs`; and around each sale in the
 * UAE, once just before it starts, then again and again while it runs, as Marhaba goes on putting cars in it, and to know when it is
 * over: past the end announced too, as long as cars come up. Once more a little after it was seen to end, in case it goes on, then for a
 * while if cars still wait there. `turns`, `ends`: what is known of that, by sale (store.ts mhTurns, hallEnds).
 */
export function listsDue(
  last: string | null,
  sales: Pick<MhSale, 'id' | 'startsAt' | 'endsAt' | 'abroad' | 'off'>[],
  now: number,
  everyMs = Number.POSITIVE_INFINITY,
  { turns, ends }: { turns?: Map<number, MhTurns>; ends?: Map<number, string> } = {},
): boolean {
  const read = last ? Date.parse(last) : 0;
  if (now - read >= everyMs) return true;
  return sales.some((s) => {
    if (!s.startsAt || s.abroad || s.off) return false;
    const starts = Date.parse(s.startsAt);
    if (now < starts) return now >= starts - BEFORE_MS && read < starts - BEFORE_MS;
    const seen = turns?.get(s.id);
    const over = Date.parse(ends?.get(s.id) ?? '');
    if (over <= now)
      return !!seen && now < over + STILL_MS && now - Math.max(read, over) >= DURING_MS && (read < over + DURING_MS || seen.waiting.length > 0);
    return (now < Date.parse(mhSaleEnd(s, s.startsAt)) || stillOn(seen, now)) && now - read >= DURING_MS;
  });
}

/** The last time all the cars of a sale were asked for on its page (mhparts.ts). */
interface MhWhole {
  /** The way it was read (WHOLE_RULES). */
  rules: number;
  at: string;
  /** The day of the sale then: a number is given again to another one. */
  day: string;
  /** How many cars it was announced with. */
  total: number | null;
  /** All the cars its page can show were found, and are believed to be those of the sale. */
  whole: boolean;
  /** Its page showed none that time, or its live room: the rest is what it gave before. */
  none?: true;
  /** The cars that were said to be in it, by the lists or by their own pages, and that its page did not show among all the others. */
  out: number[];
}
const WHOLES = 'mh-wholes';
/** Raised when the way these pages are read changes: they are read again at once. */
const WHOLE_RULES = 3;
const wholes = (store: Pick<Store, 'meta'>): Record<string, MhWhole> => JSON.parse(store.meta(WHOLES) ?? '{}') as Record<string, MhWhole>;
/** That of a sale, among them, if it is still on the same day. */
const wholeOf = (all: Record<string, MhWhole>, s: Pick<MhSale, 'id' | 'startsAt'>): MhWhole | null =>
  all[s.id]?.day === dayOf(s) && all[s.id]!.rules === WHOLE_RULES ? all[s.id]! : null;
/** The sales of the UAE not over whose page has been asked for all their cars (they are in `runs`), the one asked last at the end. */
function askedWhole(store: Pick<Store, 'meta'>, sales: Iterable<MhSaleKept>, now: number): { sale: MhSaleKept; toCome: boolean; last: MhWhole }[] {
  const all = wholes(store);
  return [...sales]
    .flatMap((sale) => {
      const last = sale.startsAt && !sale.abroad && !sale.off && mhSaleOver(sale, sale.startsAt) > now ? wholeOf(all, sale) : null;
      return last ? [{ sale, toCome: Date.parse(sale.startsAt!) > now, last }] : [];
    })
    .sort((a, b) => a.last.at.localeCompare(b.last.at));
}
/** The sale to come each car is in by the page of that sale, which gave all its cars. */
const placedIn = (store: Pick<Store, 'meta'>, sales: Iterable<MhSaleKept>, now: number): Map<number, MhSaleKept> =>
  new Map(askedWhole(store, sales, now).flatMap((x) => (x.toCome && x.last.whole ? Object.keys(x.sale.runs).map((car) => [Number(car), x.sale] as const) : [])));
/** So long after, they are asked for again, though it is announced with as many: some may have changed, or come up in another order. Sooner
 *  when some were not found. */
const WHOLE_MS = 3 * 3_600_000;
const PARTLY_MS = 3_600_000;
/** Cars that may leave a sale between two readings of its page: so many, or this share of them. More at once are not believed. */
const LEFT_LEAST = 10;
const LEFT_SHARE = 0.3;
/** Its first car comes up an hour or two after the hour a sale is announced for: until so long after it, its page may still show its cars. */
const OPENS_MS = 3 * 3_600_000;
/** The cars of the sales of so long give the names of the bodies, makes and models its filters may take. */
const NAMES_MS = 60 * 86_400_000;

/**
 * The sales of the UAE to come whose page is to be read whole at `now` (ms), the next one first: never read so, or some hours ago; announced
 * with another number of cars than then, `before` (`more`: with more of them), but not soon after; and once more just before they start.
 */
export function wholeDue(store: Pick<Store, 'mhSales' | 'meta'>, now: number): { id: number; startsAt: string; total: number | null; before: number | null; more: boolean }[] {
  const then = wholes(store);
  return store
    .mhSales()
    .flatMap(({ id, startsAt, abroad, off, total }) => {
      if (!startsAt || abroad || off || Date.parse(startsAt) <= now) return [];
      const last = wholeOf(then, { id, startsAt });
      const [read, soon] = [last ? Date.parse(last.at) : 0, Date.parse(startsAt) - BEFORE_MS];
      const more = (total ?? 0) > (last?.total ?? 0) && now - read >= DURING_MS;
      const due = more || now - read >= (last?.total !== total || last.none ? DURING_MS : last.whole ? WHOLE_MS : PARTLY_MS) || (now >= soon && read < soon);
      return due ? [{ id, startsAt, total, before: last?.total ?? null, more }] : [];
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/**
 * The sales of the UAE whose hour has come, and where nobody has seen a car come up yet: as long as the page of one still shows its cars, not its
 * live room, their house may change their order. It is read whole again at each reading then.
 */
function wholeLate(store: Pick<Store, 'mhSales' | 'meta' | 'hallCars'>, now: number): number[] {
  const up = new Set(store.hallCars('mh', new Date(now - 86_400_000).toISOString()).flatMap((c) => (c.up ? [c.sale] : [])));
  const then = wholes(store);
  return store.mhSales().flatMap((s) => {
    const begun = s.startsAt && !s.abroad && !s.off ? now - Date.parse(s.startsAt) : -1;
    const last = wholeOf(then, s);
    return begun >= 0 && begun < OPENS_MS && !up.has(s.id) && now - (last ? Date.parse(last.at) : 0) >= DURING_MS ? [s.id] : [];
  });
}

/** How many cars each sale was announced with, when the lists were last read whole. */
const LISTS_TOTALS = 'mh-list-totals';

/**
 * The sales of the UAE to come that Marhaba announces with more cars than it did when its lists were last read whole (`before`): it goes on
 * adding some on the very day, and its lists name them, sooner or later. None soon after a reading, nor one whose own page gave all its cars.
 */
export function mhGrown(store: Pick<Store, 'mhSales' | 'meta' | 'lastMhListReadAt'>, now: number): { id: number; total: number; before: number | null }[] {
  if (now - (Date.parse(store.lastMhListReadAt() ?? '') || 0) < DURING_MS) return [];
  const then = JSON.parse(store.meta(LISTS_TOTALS) ?? '{}') as Record<string, number>;
  const own = wholes(store);
  return store
    .mhSales()
    .filter((s) => s.startsAt && !s.abroad && !s.off && Date.parse(s.startsAt) > now && (s.total ?? 0) > (then[s.id] ?? 0) && !wholeOf(own, s)?.whole)
    .map((s) => ({ id: s.id, total: s.total!, before: then[s.id] ?? null }));
}

const saleUrl = (id: number) => `${MH_BASE}/auctions/live/${id}`;
const listUrl = (page: number) => (page === 1 ? `${MH_BASE}/vehicles` : `${MH_BASE}/vehicles/page/${page}`);

/** A reading of the car lists. */
interface MhLists {
  cars: MhListed[];
  /** The page each stands on. */
  where: Map<number, number>;
  /** Pages read; some came without any car (`holes`). */
  pages: number;
  holes: boolean;
  /** Every page was read, to the last one. */
  complete: boolean;
}

/** Reads Marhaba's car lists, page after page, until the last one: the cars on offer, and the day of their sale. */
async function readLists(maxPages: number, stopping: () => boolean): Promise<MhLists> {
  const cars = new Map<number, MhListed>();
  const where = new Map<number, number>();
  let last = 1;
  let pages = 0;
  let empty = 0;
  let holes = false;
  let complete = true;
  const got = (whole: boolean) => ({ cars: [...cars.values()], where, pages, holes, complete: whole });
  for (let n = 1; n <= Math.min(last, maxPages); n++) {
    if (stopping()) return got(false);
    const page = await getText(listUrl(n));
    pages += 1;
    if (!page.data) return got(false);
    const list = readList(page.data);
    last = Math.max(last, list.lastPage);
    if (list.cars.length) {
      for (const c of list.cars) {
        cars.set(c.id, c);
        where.set(c.id, n);
      }
      empty = 0;
      continue;
    }
    holes = true;
    // The last pages are empty when the lists grew shorter while they were read. Any other came empty by mistake: the next
    // ones are read all the same, and the cars it should show do not count as having left the lists.
    if (n >= last - 1 && n > 1) continue;
    complete = false;
    empty += 1;
    if (empty === EMPTY_MOST) break;
  }
  return got(complete && last <= maxPages);
}

/**
 * Whether one of these cars still waits for its turn, by the pages of the lists they stood on (`where`), those that had the most of them
 * first: the first one that waits is enough. Null when a page did not come, or when nobody knows where they stood.
 */
export async function stillWaiting(cars: number[], where: Map<number, number>, stopping: () => boolean = () => false): Promise<boolean | null> {
  const those = new Set(cars);
  const pages = new Map<number, number>();
  for (const id of cars) {
    const page = where.get(id);
    if (page !== undefined) pages.set(page, (pages.get(page) ?? 0) + 1);
  }
  if (!pages.size) return null;
  for (const [n] of [...pages].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (stopping()) return null;
    const page = await getText(listUrl(n));
    const shown = page.data ? readList(page.data).cars : [];
    if (!shown.length) return null;
    if (shown.some((c) => c.waits && those.has(c.id))) return true;
  }
  return false;
}

/** UTC ms: when the sale a car is in begins: that sale's start, else the car's own day and time. Those win when they are of another day and
 *  were read since: the sale's own page has not been read again yet. */
function begins(k: Pick<MhKnown, 'saleId' | 'saleDay' | 'saleTime' | 'readAt'>, sales: Map<number, MhSaleKept>): number | null {
  const sale = k.saleId === null ? undefined : sales.get(k.saleId);
  const own = dubaiAt(k.saleDay, k.saleTime);
  const at = sale?.startsAt && !(own && k.saleDay !== dayOf(sale) && k.readAt > sale.readAt) ? sale.startsAt : own;
  return at ? Date.parse(at) : null;
}
/** Its page, as last read, was of a sale already begun, against what the lists said: they are not taken at their word for a while. */
function pageWins(k: MhKnown, sales: Map<number, MhSaleKept>, now: number): boolean {
  if (k.filed) return false;
  const read = Date.parse(k.readAt);
  const at = begins(k, sales);
  return at !== null && at <= read && now - read < LATE_AGAIN_MS;
}
/** Its live room showed it to come, and that sale is not over: nothing else says better where the car is. */
const roomHolds = (k: MhKnown, sales: Map<number, MhSale>, now: number): boolean => {
  const sale = k.filed?.by === 'room' && k.saleId !== null ? sales.get(k.saleId) : undefined;
  return !!sale?.startsAt && now < mhSaleOver(sale, sale.startsAt);
};
/** A car leaves the sale it was in for another day's: a pass when that sale had begun, else a change of plan, forgotten.
 *  True for a pass. */
function leaveSale(store: Store, id: number, was: MhKnown | undefined, day: string | null, sales: Map<number, MhSaleKept>, now: number): boolean {
  if (!was?.saleDay || !day || was.saleDay === day) return false;
  const at = begins(was, sales);
  if (at !== null && at <= now) return true;
  store.dropMhRun(id, was.saleDay);
  return false;
}

/** A car sold comes back on sale: it was sold at the sale it was in, when its page said so once that sale had begun. Read before, its
 *  page spoke of an earlier one, not known here. */
function soldThere(store: Store, id: number, was: MhKnown, sales: Map<number, MhSaleKept>): void {
  const at = was.sold && was.saleDay ? begins(was, sales) : null;
  if (at !== null && at <= Date.parse(was.readAt)) store.mhSoldThere(id, was.saleDay as string);
}

const nothing = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && !v.length);
/** What a row says of a car, and what was known of it where the row says nothing: the pages do not show the same of it. */
function filled(row: MhCar, known: MhCar | null): MhCar {
  return known ? { ...row, ...Object.fromEntries(Object.entries(known).filter(([k, v]) => !nothing(v) && nothing(row[k as keyof MhCar]))) } : row;
}
/** The facts of a car that a list, or the page of its sale, may show before its own page does. */
const FACTS = ['photos', 'body', 'spec', 'engine', 'cylinders', 'gearbox', 'drive', 'fuel', 'color', 'damage', 'tags'] as const;
/** What the page of a car says of it; when Marhaba is still filling it in (MhKnown bare), completed by what a row says, or said before. */
function completed(page: MhCar, by: MhCar | null): MhCar {
  if (!by || (page.photos.length > 1 && page.odometer !== null && page.body !== null)) return page;
  const more = Object.fromEntries(FACTS.filter((k) => nothing(page[k]) && !nothing(by[k])).map((k) => [k, by[k]]));
  return { ...page, ...more, ...(page.odometer === null && by.odometer !== null && { odometer: by.odometer, unit: by.unit }) };
}

/** How cars are put in their sale (fileListed). */
interface MhFiling {
  calendar?: MhOnCalendar[];
  /** The sale whose own page shows them: they are in that one, whatever the lists or their pages say. */
  sale?: number;
  /** Their pages have just been read, or are not to be: none is waited for. */
  last?: boolean;
}

/**
 * Puts the cars the lists show in their sale: the one held in the UAE on their day. A car new to Raynlens, or known by the
 * lists alone, by what the list says of it; one whose page is known, only once its new sale has begun, as that page may not be
 * opened any more: it keeps what its page said, but the price. The others wait for their page, read next. A car sold before is back
 * on sale once the lists show it, unsold, in a sale yet to begin or in a later one than its own: by their word alone, its page being
 * shut. They alone say, too, that it is sold again ahead of that sale.
 *
 * A car that stands in Oman, which the site leaves out (MhCar oman), is known here all the same: in the sale held in the UAE when the calendar has
 * none in Oman that day, for its hall will show it; else in no sale, nor at any price, for its page not to be opened.
 *
 * Those the page of a sale shows (`sale`) are put in that one in the same way. Once it gave all its cars, it is believed over the lists, which may
 * lag behind it for hours: a car it showed stays in that sale until its page is read again, and one it did not show is not put back in it.
 */
function fileListed(store: Store, cars: MhListed[], at: string, res: Pick<MhPull, 'filed' | 'unsure' | 'rerun'>, { calendar, sale: own, last = false }: MhFiling = {}): boolean {
  const now = Date.parse(at);
  const sales = new Map(store.mhSales().map((s) => [s.id, s]));
  const sure = own === undefined ? null : (sales.get(own) ?? null);
  const read = wholes(store);
  const placed = placedIn(store, sales.values(), now);
  const known = store.mhKnown();
  const byDay = new Map<string, MhSale[]>();
  for (const s of sales.values()) {
    if (!s.startsAt || s.off) continue;
    const day = dubaiDay(new Date(s.startsAt));
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }
  let changed = false;
  for (const l of cars) {
    const k = known.get(l.id);
    // They say where each car stands: the word of its page may be older.
    if (k && typeof l.car.oman === 'boolean' && store.saveMhOman(l.id, l.car.oman)) changed = true;
    if (!l.saleDay) continue;
    const held = sure ? [sure] : (byDay.get(l.saleDay) ?? []);
    const here = held.filter((s) => !s.abroad);
    // On a day with a sale in Oman too, only a car said to be sold in the UAE is.
    if (!here.length || (!sure && ((l.abroad !== false && here.length < held.length) || (l.abroad && !onlyHere(calendar, l.saleDay))))) {
      if (!k && l.car.oman) store.fileMhCar({ ...l.car, saleDay: null, startBid: null, prebid: null, filed: { by: 'lists', at } }, at);
      continue;
    }
    const its = sure ? undefined : placed.get(l.id);
    if (its && dayOf(its) !== l.saleDay) continue;
    const sale = here.length === 1 ? here[0]! : (here.find((s) => s.id === its?.id) ?? null);
    if (!sure && sale && wholeOf(read, sale)?.out.includes(l.id)) continue;
    const from = Math.min(...here.map((s) => Date.parse(s.startsAt!)));
    if (Math.max(...here.map((s) => mhSaleOver(s, s.startsAt!))) <= now) continue;
    const same = k?.saleDay === l.saleDay && (!sure || k.saleId === sure.id);
    if (l.car.sold) {
      const was = k?.again && !k.sold && from > now ? store.mhCar(l.id) : null;
      if (was && store.fileMhCar({ ...was, sold: true }, at) !== 'same') changed = true;
      continue;
    }
    if (k?.sold && from <= now && l.saleDay <= (k.saleDay ?? l.saleDay)) continue;
    const again = !!k?.sold || !!k?.again;
    if (k && !same && roomHolds(k, sales, now)) continue;
    let car: MhCar;
    if (!k || k.listed || again) {
      // Several sales that day: in the one the room put it in, else in none for now.
      const stays = same && !k?.sold;
      const saleId = k && stays && (roomHolds(k, sales, now) || !sale) ? k.saleId : (sale?.id ?? null);
      if (saleId === null) res.unsure += 1;
      const page = again && k && !k.listed ? store.mhCar(l.id) : null;
      const { startBid, step, prebid, status } = l.car;
      car = {
        ...(page ? { ...page, saleDay: l.saleDay, saleTime: null, startBid, step, prebid, status } : k?.listed && same ? filled(l.car, store.mhCar(l.id)) : l.car),
        saleId,
        filed: k?.filed && stays && k.saleId === saleId ? k.filed : { by: 'lists', at },
        ...(again && { sold: false, again: true as const }),
      };
    } else {
      const page = store.mhCar(l.id);
      if (!page) continue;
      if (same && !k.gone) {
        // Its page was not filled in yet when it was read.
        if (k.bare && store.fileMhCar(completed(page, l.car), at) !== 'same') changed = true;
        continue;
      }
      if (!sale || (from > now && !last) || (!sure && pageWins(k, sales, now))) continue;
      const { startBid, step, prebid, status } = l.car;
      car = { ...page, saleId: sale.id, saleDay: l.saleDay, saleTime: null, startBid, step, prebid, status, filed: { by: 'lists', at } };
    }
    if (leaveSale(store, l.id, k, car.saleDay, sales, now)) res.rerun += 1;
    if (k?.sold) soldThere(store, l.id, k, sales);
    const saved = store.fileMhCar(car, at);
    if (saved === 'same') continue;
    changed = true;
    if (car.saleId !== null && (saved === 'added' || k?.saleId !== car.saleId || k.sold)) res.filed += 1;
  }
  return changed;
}

/**
 * What a whole reading of the lists says of the sales under way, or about to start: which of their cars wait for their turn, and whether the
 * sale is over (mhturns.ts). A car nothing places in one of the sales of its day counts in each. One that waited, and that is nowhere now,
 * waits still when a page came empty: that may be its own.
 */
function followTurns(store: Store, { cars, holes }: MhLists, at: string, o: MhOptions): void {
  const t = Date.parse(at);
  const shown = new Set(cars.map((l) => l.id));
  const known = store.mhKnown();
  const before = store.mhTurns();
  const ends = store.hallEnds('mh');
  const read = wholes(store);
  for (const s of store.mhSales()) {
    if (!s.startsAt || s.abroad || t < Date.parse(s.startsAt) - ROOM_OPENS_MS) continue;
    if (t > Math.max(mhSaleOver(s, s.startsAt), Date.parse(ends.get(s.id) ?? '') || 0)) continue;
    const day = dubaiDay(new Date(s.startsAt));
    const out = new Set(wholeOf(read, s)?.out);
    const its = cars.filter((l) => {
      if (l.saleDay !== day || out.has(l.id) || (l.abroad && !onlyHere(o.calendar, day))) return false;
      const k = known.get(l.id);
      // One that is off has none but those known to be in it: the others are another's.
      return k?.saleDay === day && k.saleId !== null ? k.saleId === s.id : !s.off;
    });
    const states = new Map<string, number>();
    for (const l of its) states.set(l.state, (states.get(l.state) ?? 0) + 1);
    const said = [...states].sort((a, b) => b[1] - a[1]).slice(0, 6);
    o.say?.(`marhaba: sale ${s.id}, by the lists: ${its.filter((l) => l.waits).length} of ${its.length} cars wait for their turn (${said.map(([state, n]) => `${state}: ${n}`).join(', ')})`);
    const was = before.get(s.id);
    const hidden = holes ? (was?.waiting ?? []).flatMap((id) => (shown.has(id) ? [] : [{ id, waits: true }])) : [];
    const after = turnsAfter(was, s, [...its, ...hidden], at);
    if (!after) continue;
    store.saveMhTurns(after.turns);
    if (after.turns.waiting.length && store.saveMhOff(s.id, null)) {
      o.say?.(`marhaba: sale ${s.id} is on after all: its cars wait for their turn`);
      o.onFiled?.();
    }
    if (after.says) o.onTurns?.(s.id, after.says, after.since);
  }
}

/** The rules that put the cars of the lists in their sales (fileListed): raised when they change, the lists are read again at the next pull
 *  rather than two hours later. */
const LIST_RULES = '3';
const LISTS_BY = 'mh-list-rules';

/** Reads the car lists: puts their cars in their sales, and says which of those sales are over. Gives the cars they show. */
async function pullLists(store: Store, o: MhOptions, res: MhPull, at: string): Promise<MhListed[]> {
  const t0 = Date.now();
  const totals = store.mhSales().filter((s) => s.total && s.startsAt && s.startsAt > at);
  const got = await readLists(config.mhListMaxPages, o.stopping ?? (() => false));
  if (got.cars.length) {
    const saved = store.saveMhList(got.cars, at, got.complete);
    res.listLeft = saved.left;
    if (fileListed(store, got.cars, at, res, { calendar: o.calendar })) o.onFiled?.();
  }
  // One cut short as the collector stops is none: they are read again once it is back.
  if (got.complete || !o.stopping?.()) store.logMhListRead(at, got.pages, got.cars.length, got.complete, Date.now() - t0);
  res.listPages = got.pages;
  res.listCars = got.cars.length;
  // Those the lists say are sold, though their day is still to come: how they say it, in the house's words. And those that stand in Oman, by day.
  const [sold, far] = [new Map<string, number>(), new Map<string, number>()];
  for (const l of got.cars) {
    if (!l.saleDay || l.saleDay < dubaiDay(new Date(at))) continue;
    if (l.car.sold) sold.set(l.state, (sold.get(l.state) ?? 0) + 1);
    if (l.car.oman) far.set(l.saleDay, (far.get(l.saleDay) ?? 0) + 1);
  }
  const counts = (of: Map<string, number>) => [...of].map(([what, n]) => `${what}: ${n}`).join(', ');
  o.say?.(`marhaba: car lists read, ${got.pages} pages, ${got.cars.length} cars${got.complete ? '' : ' (not to the end)'}${sold.size ? `; said to be sold, their sale to come or of the day (${counts(sold)})` : ''}${far.size ? `; in Oman, left out of the site, for the sales of these days (${counts(far)})` : ''}`);
  // Only the whole lists say that no car waits any more.
  if (!got.complete) return got.cars;
  store.setMeta(LISTS_BY, LIST_RULES);
  store.setMeta(LISTS_TOTALS, JSON.stringify(Object.fromEntries(totals.map((s) => [s.id, s.total]))));
  if (o.where) {
    o.where.clear();
    for (const [id, page] of got.where) o.where.set(id, page);
  }
  followTurns(store, got, at, o);
  return got.cars;
}

/**
 * Reads all the cars of a sale to come on its own page (mhparts.ts), which shows `first` at first: puts them in it, each with its run number,
 * and takes out of it those it does not show any more. `keep` keeps the sale. Gives its cars; null when that page shows none, or its live room,
 * and when the collector stops, or the sale is put off, meanwhile.
 */
async function pullWhole(store: Store, sale: MhSaleKept, first: Shown<MhInSale> | undefined, o: MhOptions, res: MhPull, keep: (sale: MhSale) => void): Promise<MhListed[] | null> {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const { id, startsAt } = sale;
  const day = dayOf(sale)!;
  const from = now().getTime();
  /** Notes what that reading gave, among the others not too old. */
  const note = (said: Omit<MhWhole, 'rules' | 'at' | 'day'>) => {
    const others = Object.entries(wholes(store)).filter(([, w]) => from - Date.parse(w.at) < NAMES_MS);
    store.setMeta(WHOLES, JSON.stringify({ ...Object.fromEntries(others), [id]: { rules: WHOLE_RULES, at: iso(), day, ...said } satisfies MhWhole }));
  };
  if (!first?.cars.length) {
    const before = wholeOf(wholes(store), sale);
    note({ total: sale.total, whole: before?.whole ?? false, none: true, out: before?.out ?? [] });
    return null;
  }
  let opened = false;
  const house = store.mhCars(dubaiDay(new Date(from - NAMES_MS)));
  const got = await allCars(
    first,
    { here: house.filter((c) => c.saleId === id), all: house, year: now().getUTCFullYear() },
    async (part) => {
      const page = await getText(part ? `${saleUrl(id)}?${partQuery(part)}` : saleUrl(id));
      if (page.data && readSale(id, page.data).live) opened = true;
      return page.data && !opened ? readSaleCars(page.data) : null;
    },
    // Once its hall is open, its page shows its room, not its cars.
    { stopping: () => !!o.stopping?.() || opened },
  );
  // One cut short is none: it is begun again once the collector is back. Nor does it say anything of a sale put off, or taken off, meanwhile.
  const kept = store.mhSales().find((s) => s.id === id);
  if (o.stopping?.() || opened || !kept || kept.off || dayOf(kept) !== day) return null;
  // Its hour has come: it says in which order they come up, but may show those left to sell alone. None is taken out of the sale then.
  const late = now().getTime() >= Date.parse(startsAt!);

  const cars = got.cars.map((c): MhListed & Pick<MhInSale, 'run'> => ({ ...c, saleDay: day, car: { ...c.car, saleDay: day } }));
  const those = new Set(cars.map((c) => c.id));
  const known = store.mhKnown();
  const here = [...known].flatMap(([car, k]) => (k.saleId === id && k.saleDay === day ? [car] : []));
  const waiting = here.filter((car) => !known.get(car)!.gone && !known.get(car)!.sold);
  // A page that lacks a good part of them at once does not show the sale as it is.
  const doubt = got.whole && waiting.filter((car) => !those.has(car)).length > Math.max(LEFT_LEAST, waiting.length * LEFT_SHARE);
  const sure = got.whole && !doubt;
  const runs = Object.fromEntries(got.cars.map((c) => [String(c.id), { run: c.run, yard: c.yard }]));
  keep({ ...kept, runs: sure ? runs : runsKept(kept.runs, runs) });

  const onDay = [...store.mhList()].flatMap(([car, l]) => (l.saleDay === day ? [car] : []));
  const out = (sure && !late ? [...new Set([...here, ...onDay])] : (wholeOf(wholes(store), sale)?.out ?? [])).filter((car) => !those.has(car));
  // As many as when its page was asked: more announced meanwhile are asked for next.
  note({ total: sale.total, whole: sure, out });

  let changed = fileListed(store, cars, iso(), res, { calendar: o.calendar, sale: id });
  // Those that have left it are in no sale, until something says otherwise.
  const left = waiting.filter((car) => out.includes(car));
  for (const car of left) {
    store.fileMhCar({ ...store.mhCar(car)!, saleId: null, saleDay: null, saleTime: null, filed: { by: 'lists', at: iso() } }, iso());
    store.dropMhRun(car, day);
    changed = true;
  }
  if (changed) o.onFiled?.();
  const [fresh, elsewhere, unnumbered] = [cars.filter((c) => !known.has(c.id)), cars.filter((c) => known.has(c.id) && known.get(c.id)!.saleId !== id), cars.filter((c) => c.run === null)];
  o.say?.(
    `marhaba: the cars of sale ${id}, by its own page: ${cars.length} of ${first.total}, on ${got.pages} more pages (${Math.round((now().getTime() - from) / 1000)} s); ` +
      `${fresh.length} not known here, ${elsewhere.length} known elsewhere; ${late ? 'its hour has come: none is taken out of it' : `${left.length} have left it`}` +
      (doubt ? `; WARNING it lacks too many of the ${waiting.length} known here at once: they stay` : '') +
      (unnumbered.length ? `; without a run number: ${unnumbered.length}` : '') +
      (!got.whole ? `; not found: ${got.lacks.slice(0, 12).join(' // ') || '?'}` : cars.length < first.total ? '; the others have left it meanwhile' : ''),
  );
  return cars;
}

/**
 * The live room of a sale shows these cars to come: puts in it those known in another one, or in none. A car leaves its price
 * behind, that of another day. Gives how many were put there, and the numbers of the cars Raynlens does not know at all, which
 * Marhaba has just added: its lists may show them.
 */
export function mhInRoom(store: Store, saleId: number, cars: number[], at: string): { filed: number; unknown: number[] } {
  const now = Date.parse(at);
  const sales = new Map(store.mhSales().map((s) => [s.id, s]));
  const sale = sales.get(saleId);
  const unknown: number[] = [];
  let filed = 0;
  if (!sale?.startsAt || sale.abroad) return { filed, unknown };
  const day = dubaiDay(new Date(sale.startsAt));
  const known = store.mhKnown();
  for (const id of cars) {
    const k = known.get(id);
    if (!k) {
      unknown.push(id);
      continue;
    }
    if (k.saleId === saleId && !k.gone && !k.sold) continue;
    const car = store.mhCar(id);
    if (!car) continue;
    leaveSale(store, id, k, day, sales, now);
    if (k.sold) soldThere(store, id, k, sales);
    const price = car.saleDay === day ? {} : { startBid: null, step: STEP, prebid: null };
    store.fileMhCar({ ...car, saleId, saleDay: day, saleTime: null, ...price, filed: { by: 'room', at }, ...(k.sold && { sold: false, again: true as const }) }, at);
    filed += 1;
  }
  return { filed, unknown };
}

/** What a page of Marhaba shows, open in the browser of someone of the team: the numbers of its cars, and of its sales. */
export interface MhOnPage {
  cars: number[];
  sales: number[];
}

/** So many of each at most, on a page: its lists show their cars a few at a time, and those of a long page add up. */
const ON_PAGE_CARS = 600;
const ON_PAGE_SALES = 60;

/** The same as the extension sends it, once checked; null when it is nothing of the kind. */
export function mhOnPageOf(data: unknown): MhOnPage | null {
  const said = (data ?? {}) as { cars?: unknown; sales?: unknown };
  const numbers = (v: unknown, most: number): number[] | null =>
    Array.isArray(v) && v.length <= most && v.every((n) => Number.isInteger(n) && n > 0 && n < 100_000_000) ? [...new Set(v as number[])] : null;
  const cars = numbers(said.cars, ON_PAGE_CARS);
  const sales = numbers(said.sales, ON_PAGE_SALES);
  return cars && sales && cars.length + sales.length ? { cars, sales } : null;
}

/** What of it is new here: the cars that neither its lists, at their last reading, nor a page read since have shown, and the sales never
 *  read; but not those whose number comes before the first one known here, over long ago. */
export function mhNews(store: Store, { cars, sales }: MhOnPage): MhOnPage {
  const list = store.mhList();
  const known = store.mhKnown();
  const kept = new Set(store.mhSales().map((s) => s.id));
  const first = kept.size ? Math.min(...kept) : 0;
  return { cars: cars.filter((id) => !list.has(id) && (known.get(id)?.gone ?? true)), sales: sales.filter((id) => id > first && !kept.has(id)) };
}

/** A sale to come with this many cars announced at least, and less than this share of them known here, lacks some. */
const SHORT_FROM = 10;
const SHORT_SHARE = 0.5;

/** The sales to come of the UAE that lack cars here: how many Marhaba announces, and how many are in it here. */
export function mhShort(store: Store, now: number): { id: number; total: number; here: number }[] {
  const to = store.mhSales().filter((s) => s.startsAt && !s.abroad && !s.off && (s.total ?? 0) >= SHORT_FROM && Date.parse(s.startsAt) > now);
  if (!to.length) return [];
  const its = new Map<number, number>();
  for (const c of store.mhCars(dubaiDay(new Date(now)))) if (c.saleId !== null) its.set(c.saleId, (its.get(c.saleId) ?? 0) + 1);
  return to.flatMap((s) => ((its.get(s.id) ?? 0) < s.total! * SHORT_SHARE ? [{ id: s.id, total: s.total!, here: its.get(s.id) ?? 0 }] : []));
}

/**
 * What the sales to come of the UAE lack here, in words for the log: how many cars Marhaba announces, how many of them are in the
 * sale here, those that stand in Oman and that the site leaves out, how many its lists show on its day, and what keeps the others of
 * those out of it. Counts alone.
 */
export function mhLacks(store: Store, now: number): string[] {
  const to = store.mhSales().filter((s) => s.startsAt && !s.abroad && !s.off && (s.total ?? 0) >= SHORT_FROM && Date.parse(s.startsAt) > now);
  if (!to.length) return [];
  const known = store.mhKnown();
  const list = [...store.mhList()];
  return to.flatMap((s) => {
    const day = dayOf(s);
    const its = (k: MhKnown | undefined) => !!k && k.saleId === s.id && k.saleDay === day && !k.gone && !k.sold;
    const inIt = [...known.values()].filter(its);
    const here = inIt.length;
    const far = inIt.filter((k) => k.oman).length;
    if (here >= s.total! && !far) return [];
    const those = list.filter(([, l]) => l.saleDay === day).map(([id]) => known.get(id));
    const out = new Map<string, number>();
    for (const k of those) if (!its(k)) for (const why of [!k ? 'not known here' : k.sold ? (k.saleDay === day ? 'sold, by their page of that day' : 'sold in another sale') : k.gone ? 'its page gone' : 'in no sale, or another']) out.set(why, (out.get(why) ?? 0) + 1);
    return [`sale ${s.id} is announced with ${s.total} cars, and ${here} are in it here${far ? `, ${far} of them in Oman, left out of the site` : ''}; the lists show ${those.length} on its day${out.size ? `, some left out: ${[...out].map(([why, n]) => `${n} ${why}`).join(', ')}` : ''}`];
  });
}

/**
 * Reads Marhaba once: its sales, its car lists when they are due (listsDue), which put their cars in their sales; then the
 * pages of the cars whose sale has not begun and that are new, changed, moved to another day, known by the lists alone, or
 * read some hours ago (the sitemaps give the day of a change, not its hour). The cars of a sale about to begin come first,
 * then those of the sales' first rows, then the newest pages, then those changed most recently.
 */
export async function pullMarhaba(store: Store, o: MhOptions = {}): Promise<MhPull> {
  const now = o.now ?? (() => new Date());
  const say = o.say ?? (() => undefined);
  const stopping = o.stopping ?? (() => false);
  const maxAgeMs = (o.maxAgeH ?? config.mhMaxAgeH) * 3_600_000;
  const listEveryMs = (o.listEveryH ?? config.mhListEveryH) * 3_600_000;
  const iso = () => now().toISOString();
  const res: MhPull = {
    sales: 0,
    moved: 0,
    listed: 0,
    read: 0,
    added: 0,
    changed: 0,
    gone: 0,
    upcoming: 0,
    left: 0,
    listPages: 0,
    listCars: 0,
    listLeft: 0,
    held: 0,
    rerun: 0,
    late: 0,
    filed: 0,
    unsure: 0,
    runListsLinked: 0,
    runLists: 0,
  };
  if (o.listsOnly) {
    await pullLists(store, o, res, iso());
    return res;
  }

  const index = await getText(`${MH_BASE}/sitemap.xml`);
  const maps = readSitemap(index.data ?? '').map((x) => x.url);
  const saleMap = maps.find((u) => /\/sitemap-auctions\.xml$/.test(u));
  const carMaps = maps.filter((u) => /\/sitemap-vehicles-\d+\.xml$/.test(u));
  if (!saleMap || !carMaps.length) throw new Error('the sitemap index names no sale or car sitemap');

  // The sales, and the first cars of those not begun, with when each begins. A sale over for a day is not read again, unless something says
  // that it is to come (`toCome`).
  const firstRows = new Map<number, number>();
  const saleIds = readSitemap((await getText(saleMap)).data ?? '').flatMap((x) => {
    const m = /\/auctions\/live\/(\d+)$/.exec(x.url);
    return m ? [Number(m[1])] : [];
  });
  const saleOf = (id: number) => store.mhSales().find((s) => s.id === id);
  const salesRead = new Set<number>();
  /** The first cars each of those pages shows. */
  const fronts = new Map<number, Shown<MhInSale>>();
  const calendar = o.calendar ?? [];
  const announced = calendarCards(calendar, now().getTime());
  /** Keeps a sale as read now. The site hears at once of those that are new, or at another time (moved). */
  const keep = (read: MhSale) => {
    const before = saleOf(read.id);
    const sale = { ...read, abroad: heldAbroad(store, read, calendar) };
    if (keepSale(store, sale, before, iso(), say)) res.moved += 1;
    const begins = sale.startsAt ? Date.parse(sale.startsAt) : null;
    if (begins !== null && begins > now().getTime()) for (const car of Object.keys(sale.runs)) firstRows.set(Number(car), begins);
  };
  const readSalePage = async (id: number, toCome = false) => {
    const kept = saleOf(id);
    if (!toCome && kept?.startsAt && Date.parse(kept.startsAt) < now().getTime() - 86_400_000) return;
    salesRead.add(id);
    const page = await getText(saleUrl(id));
    const read = page.data ? readSale(id, page.data) : null;
    const front = page.data ? readSaleCars(page.data) : null;
    // Once its live room is open, it shows the room's cars, not the sale's.
    if (front && !read?.live) fronts.set(id, front);
    if (read?.startsAt && Date.parse(read.startsAt) > now().getTime()) o.told?.delete(id);
    else {
      const says = page.data ? saleSays(page.data) : NO_PAGE;
      if (o.told?.get(id) !== says) say(`marhaba: the page of sale ${id} gives no day to come: ${says}`);
      o.told?.set(id, says);
    }
    if (!read) return;
    keep(asCalendar(keptSale(read, kept, now().getTime()), announced.find((c) => c.id === id), now().getTime()));
    res.sales += 1;
  };
  /** The sales of today or later that the cars' pages name and this reading has not read: the sitemap can name a sale a
   * day after its cars do, and they say first that it is put off. */
  const namedSales = () => {
    const today = dubaiDay(now());
    const ids = new Set<number>();
    for (const k of store.mhKnown().values())
      if (!k.gone && k.saleId && k.saleId < OWN_MOST && k.saleDay && k.saleDay >= today && !salesRead.has(k.saleId)) ids.add(k.saleId);
    return [...ids].sort((a, b) => a - b);
  };
  /** A sale over, or without a day, whose own page says no better while its cars' pages put it on a day to come without any other sale: that
   *  one, as most of them say. */
  const datedByCars = () => {
    const t = now().getTime();
    const days = new Set(store.mhSales().flatMap((s) => (s.off ? [] : [dayOf(s)])));
    const starts = new Map<number, Map<string, number>>();
    for (const k of store.mhKnown().values()) {
      const at = k.gone || k.sold || k.listed || !k.saleId || !k.saleTime ? null : dubaiAt(k.saleDay, k.saleTime);
      if (!at || Date.parse(at) <= t || !k.saleId) continue;
      const those = starts.get(k.saleId) ?? starts.set(k.saleId, new Map()).get(k.saleId)!;
      those.set(at, (those.get(at) ?? 0) + 1);
    }
    for (const s of store.mhSales()) {
      const [startsAt, cars] = [...(starts.get(s.id) ?? [])].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [null, 0];
      if (startsAt === null || cars < CARS_SAY || days.has(dayOf({ startsAt })) || (s.startsAt && Date.parse(s.startsAt) > t)) continue;
      keep({ id: s.id, startsAt, endsAt: null, branch: null, total: null, runs: {}, abroad: s.abroad ?? null });
    }
  };
  for (const id of saleIds) {
    if (stopping()) return res;
    await readSalePage(id);
  }
  for (const id of new Set([...(o.sales ?? []).filter((x) => !salesRead.has(x)), ...namedSales()])) {
    if (stopping()) return res;
    await readSalePage(id, true);
  }
  // Those its calendar and its join page announce, which say more of a sale than its own page, sometimes.
  const join = (await getText(`${MH_BASE}/auctions/live/join`)).data ?? '';
  for (const card of [...announced, ...readCards(join)]) {
    if (stopping()) return res;
    if (!salesRead.has(card.id)) await readSalePage(card.id, true);
    const whole = withCard(saleOf(card.id), card, now().getTime());
    if (whole) keep(whole);
  }
  datedByCars();
  if (res.moved) o.onFiled?.();

  // The run lists that page links, for the sales read: each read once, and again when its link changes or when it
  // gave no rows (a list not filled yet, or one of another day). A list whose title names another day than its sale's
  // is kept without its rows.
  const runLists = readJoin(join);
  res.runListsLinked = runLists.size;
  const kept = new Map(store.mhSales().map((s) => [s.id, s]));
  // The page drops a sale's link once the sale begins: a list that gave no rows is read again from where it was, while the
  // sale runs, in case this version of Raynlens can read it.
  for (const s of kept.values()) {
    const t = now().getTime();
    const running = s.startsAt !== null && Date.parse(s.startsAt) <= t && t < mhSaleOver(s, s.startsAt);
    if (s.runList && !s.runRows.length && !s.abroad && running && !runLists.has(s.id)) runLists.set(s.id, s.runList);
  }
  for (const [saleId, path] of runLists) {
    if (stopping()) return res;
    const sale = kept.get(saleId);
    if (!sale?.startsAt || (sale.runList === path && (sale.runRows.length > 0 || sale.abroad))) continue;
    const pdf = await getBytes(runListUrl(path));
    if (!pdf.data) continue;
    // A file that does not read as a run list gives no rows.
    const list: MhRunList = await readRunList(pdf.data).catch((err: unknown) => ({ day: null, currency: null, rows: [], shape: [`not read: ${(err as Error).message}`] }));
    const [, month, day] = dubaiDay(new Date(sale.startsAt)).split('-').map(Number);
    const sameDay = !list.day || (list.day.month === month && list.day.day === day);
    const currency = sameDay ? list.currency : null;
    store.saveMhRunList(saleId, path, sameDay ? list.rows : [], currency, iso());
    res.runLists += 1;
    say(`marhaba: run list of sale ${saleId}, ${!sameDay ? 'of another day, left aside' : currency && currency !== 'AED' ? `in ${currency}: held abroad, left aside` : `${list.rows.length} cars`}`);
    if (list.shape.length) say(`marhaba: that list is written in a way that is not known: ${list.shape.join(' // ')}`);
  }

  // The car lists, when they are due: the cars on offer, the day of their sale, and which of them wait for their turn there.
  const seen = { turns: store.mhTurns(), ends: store.hallEnds('mh') };
  const again = o.lists || res.moved || store.meta(LISTS_BY) !== LIST_RULES || listsDue(store.lastMhListReadAt(), store.mhSales(), now().getTime(), listEveryMs, seen);
  let shown = again ? await pullLists(store, o, res, iso()) : [];
  if (stopping()) return res;

  // All the cars of the sales to come, by their own pages, when they are due: what these say wins over the lists, which may miss cars for hours.
  const inSale = new Map<number, MhListed[]>();
  // Those whose hour has come too, as long as their pages just showed their cars.
  const late = wholeLate(store, now().getTime()).filter((id) => fronts.get(id)?.cars.length);
  for (const id of [...wholeDue(store, now().getTime()).map((s) => s.id), ...late]) {
    const sale = saleOf(id);
    const cars = sale && (await pullWhole(store, sale, fronts.get(id), o, res, keep));
    if (stopping()) return res;
    if (cars) inSale.set(id, cars);
  }
  // One that has more cars than before, and whose page did not give them all: the lists may show them.
  if (!again && mhGrown(store, now().getTime()).length) shown = await pullLists(store, o, res, iso());
  if (stopping()) return res;
  // What shows each car on sale: the page of its sale too, though neither the lists nor the sitemaps may name it yet. Once that sale has begun,
  // or when its page did not give all its cars, the lists say better where a car is.
  const onList = store.mhList();
  for (const { sale, toCome, last } of askedWhole(store, store.mhSales(), now().getTime()))
    for (const id of Object.keys(sale.runs).map(Number)) {
      const permalink = onList.get(id)?.permalink ?? store.mhCar(id)?.permalink;
      if (permalink && !(onList.has(id) && !(toCome && last.whole))) onList.set(id, { permalink, saleDay: dayOf(sale), seenAt: last.at });
    }
  for (const l of [...inSale.values()].flat()) onList.set(l.id, { permalink: l.permalink, saleDay: l.saleDay, seenAt: iso() });
  /** The day each car the lists, or the page of its sale, just showed is on sale. */
  const onSale = new Map([...shown, ...[...inSale.values()].flat()].flatMap((l) => (l.car.sold ? [] : [[l.id, l.saleDay] as const])));

  // The car pages, with the day each last changed: those of the sitemaps, renewed once a day, and those the lists alone name.
  const listed = new Map<number, { url: string; permalink: string; lastmod: string | null }>();
  for (const map of carMaps) {
    if (stopping()) return res;
    for (const x of readSitemap((await getText(map)).data ?? '')) {
      const m = /\/vehicles\/([^/?#]+)$/.exec(x.url);
      const id = m ? idOf(m[1]) : null;
      if (m?.[1] && id !== null) listed.set(id, { url: x.url, permalink: m[1], lastmod: x.lastmod });
    }
  }
  res.listed = listed.size;
  for (const [id, { permalink }] of onList) if (!listed.has(id)) listed.set(id, { url: `${MH_BASE}/vehicles/${permalink}`, permalink, lastmod: null });

  const known = store.mhKnown();
  const at = iso();
  for (const [id, k] of known) {
    if (!k.gone && !listed.has(id)) {
      store.mhCarGone(id, at);
      res.gone += 1;
    }
  }

  // When a car's sale begins, by what is known freshest of it.
  const sales = new Map(store.mhSales().map((x) => [x.id, x]));
  /** When a day's first sale begins; for a day without a sale read, midnight in Dubai, so that it counts as begun all day. */
  const dayStart = (day: string): number => {
    const starts = [...sales.values()].flatMap((x) => (x.startsAt && !x.off && dubaiDay(new Date(x.startsAt)) === day ? [Date.parse(x.startsAt)] : []));
    return starts.length ? Math.min(...starts) : Date.parse(dubaiAt(day, '00:00') ?? '');
  };
  /** The lists say something newer of the car's sale than its page, or than what put it in its sale. */
  const newer = (k: MhKnown, l: MhOnList) => {
    const t = now().getTime();
    return Date.parse(l.seenAt) > Date.parse(k.filed?.at ?? k.readAt) && !pageWins(k, sales, t) && !roomHolds(k, sales, t);
  };
  const startOf = (id: number): number | null => {
    const k = known.get(id);
    const first = firstRows.get(id);
    if (first !== undefined && !(k && roomHolds(k, sales, now().getTime()))) return first;
    const l = onList.get(id);
    // One the lists alone know, in no sale yet: as begun once the first of its day has.
    if (k && (!l || l.saleDay === k.saleDay || !newer(k, l))) return k.listed && k.saleId === null && k.saleDay ? dayStart(k.saleDay) : begins(k, sales);
    return l?.saleDay ? dayStart(l.saleDay) : null;
  };
  /** Its sale has not begun: its page may be read. Never that of a car sold, even before; nor that of a car in Oman, of no use here. */
  const open = (id: number) => {
    const k = known.get(id);
    if (k?.sold || k?.again || k?.oman) return false;
    const s = startOf(id);
    return s !== null && !Number.isNaN(s) && s > now().getTime();
  };

  /** Its sale is about to begin: its page may not be opened after that. */
  const soon = (id: number) => (startOf(id) ?? Number.POSITIVE_INFINITY) - now().getTime() < SOON_MS;

  const due = [...listed.entries()]
    .filter(([id, x]) => {
      const k = known.get(id);
      const changed = k !== undefined && x.lastmod !== null && x.lastmod !== k.lastmod;
      if (!open(id)) {
        if (changed) res.held += 1;
        return false;
      }
      if (!k || k.listed || changed) return true;
      const l = onList.get(id);
      if (l && l.saleDay !== k.saleDay && newer(k, l)) return true;
      return now().getTime() - Date.parse(k.readAt) > (k.bare ? Math.min(maxAgeMs, soon(id) ? BARE_SOON_MS : BARE_MS) : maxAgeMs);
    })
    .sort(
      ([a, x], [b, y]) =>
        Number(soon(b)) - Number(soon(a)) ||
        Number(firstRows.has(b)) - Number(firstRows.has(a)) ||
        (y.lastmod ?? '9').localeCompare(x.lastmod ?? '9') ||
        b - a,
    );

  const limit = o.limit ?? Number.POSITIVE_INFINITY;
  const [whole, placed] = [wholes(store), placedIn(store, sales.values(), now().getTime())];
  /** Pages of cars sold in an earlier sale, which the lists just read show on sale again. */
  let back = 0;
  for (const [id, x] of due) {
    if (stopping() || res.read >= limit) break;
    // Its sale may have begun while the others were read.
    if (!open(id)) continue;
    const page = await getText(x.url);
    res.read += 1;
    const before = known.get(id);
    if (!page.data) {
      // One the lists alone know stays while they show it: its page may not be there yet.
      if (before && !before.gone && !before.listed) {
        store.mhCarGone(id, iso());
        res.gone += 1;
      }
      continue;
    }
    let read = readCar(page.data, x.permalink);
    if (!read) continue;
    read = completed(read, before ? store.mhCar(id) : null);
    let own = begins({ ...read, readAt: iso() }, sales);
    const [named, its] = [read.saleId === null ? undefined : sales.get(read.saleId), placed.get(id)];
    if (named && read.saleDay === dayOf(named) && wholeOf(whole, named)?.out.includes(id)) {
      // The page of that sale, which gave all its cars, does not show it any more: it has left it.
      read = { ...read, saleId: null, saleDay: null, saleTime: null };
      own = null;
    }
    if (its && before?.saleId === its.id && !read.sold && (own === null || own <= now().getTime())) {
      // The page of a sale to come shows it, and its own still says nothing of it: it stays there, at the price it has there.
      const { saleId, saleDay, startBid, step, prebid, status, filed } = store.mhCar(id)!;
      read = { ...read, saleId, saleDay, saleTime: null, startBid, step, prebid, status, filed: filed ?? { by: 'lists', at: iso() } };
      own = begins({ ...read, readAt: iso() }, sales);
    }
    // Sold, and on sale the same day to come by the lists just read: what makes it sold is of an earlier sale.
    const car: MhCar = read.sold && own !== null && own > now().getTime() && onSale.get(id) === read.saleDay ? { ...read, sold: false, again: true } : read;
    if (own !== null && own <= now().getTime()) {
      res.late += 1;
      say(`marhaba: car ${id} turned out to be in a sale already begun (${car.saleDay ?? '?'}); its page is left alone for now`);
    }
    if (car.sold && (onSale.get(id) ?? '') > (car.saleDay ?? '')) back += 1;
    if (leaveSale(store, id, before, car.saleDay, sales, now().getTime())) {
      res.rerun += 1;
      // Its page said nothing of the kind when read for that sale.
      if (car.again && before?.saleDay && !before.listed && !before.filed) store.mhSoldThere(id, before.saleDay);
    }
    const saved = store.saveMhCar(car, x.lastmod, iso());
    if (saved === 'added' || before?.listed) res.added += 1;
    else if (saved === 'changed') res.changed += 1;
    if (res.read % 100 === 0) say(`marhaba: ${res.read} of ${due.length} car pages read`);
  }
  res.left = Math.max(0, due.length - res.read);
  // The sales the pages just read name for the first time, or put on another day: the cars the lists show there are put in them.
  const before = res.moved;
  for (const id of namedSales()) {
    if (stopping()) break;
    await readSalePage(id, true);
  }
  datedByCars();
  if (res.moved > before || back) fileListed(store, shown, iso(), res, { calendar });
  for (const [sale, cars] of inSale) fileListed(store, cars, iso(), res, { calendar, sale, last: true });
  res.upcoming = store.mhCars(dubaiDay(now())).length;
  return res;
}
