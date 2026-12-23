// Marhaba Auctions (marhabaauctions.com): live car sales, in the hall at Al Sajaa (Sharjah) and online at the same time,
// read with Marhaba's written agreement.
//
//   its sitemaps      the sales, and the page of every car with the day it last changed
//   a sale's page     its day and time, its branch when it says, how many cars it has, the run order of the first ones:
//                     the sales the sitemap names, and those of today or later the cars' pages name before it does
//   its join page     the run list of each sale of today or later, a PDF on its file server: the order all its cars
//                     come up in (mhrun.ts), read again when the link changes
//   its car lists     /vehicles, about 70 pages, every two hours: the cars on offer, and the day of their sale
//   a car's page      the car: make, model, year, mileage, specs, declared damage, starting bid, photos, and its sale
//
// Only the cars' own facts are read. A car's page also holds its VIN and, once the car is sold, the buyer's and the
// seller's data: none of it is read, kept, written in the log or shown. Each car is copied field by field (readCar),
// and of the lists only each car's address and sale day (readList); the pages themselves are never kept.
//
// A car's page is opened only while its sale has not begun, by what is known freshest of it (its page as last read,
// the lists, the first rows of its sale): never once its sale has begun or is over, sold or not. A car that comes back
// in a later sale is read again once the lists show it there, before that sale begins; its earlier sale is kept as a
// pass. A car put back on sale may still carry an earlier sale's records on its page (1 page of 283 on 18 December
// 2026): nothing can tell before the page is opened, they are not read, and a page found sold is never opened again.
// The site's /api/ is not used (its robots.txt keeps robots out of it). Requests go one at a time, two seconds apart
// (config.ts).
import { config } from './config.ts';
import { getBytes, getText } from './http.ts';
import { readJoin, readRunList, runListUrl, type MhRunList } from './mhrun.ts';
import type { MhKnown, Store } from './store.ts';

export const MH_BASE = 'https://marhabaauctions.com';
export const MH_NAME = 'Marhaba Auctions';

/** The only photo addresses kept: the car photos on Marhaba's photo server. */
const PHOTO = /^https:\/\/api\.marhabaauctions\.com\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
/** How long a sale runs, at most (view.ts MH_SALE_HOURS and MH_OVERRUN_HOURS). */
const RUNNING_MS = 10 * 3_600_000;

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
  /** The run order of the cars the page shows first (twelve at most), and the yard each stands in, by car. */
  runs: Record<string, { run: number | null; yard: string | null }>;
  /** Held in Oman, its prices in rials: Raynlens leaves it aside. Null when nothing says where. */
  abroad?: boolean | null;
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
  /** 1: cars and SUVs. */
  type: number | null;
  photos: string[];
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
/** "Fri, 18 Dec 2026 | 06:45 PM - 02:00 AM (UAE) | Sharjah Al Sajaa Branch": the end and the branch are not always there. */
const WHEN = new RegExp(
  `\\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})${SEP}(\\d{1,2}):(\\d{2}) ?([AP]M)` +
    `(?:${SEP}-${SEP}(\\d{1,2}):(\\d{2}) ?([AP]M))?${SEP}\\(UAE\\)(?:${SEP}([A-Za-z][A-Za-z .'-]{2,50}?Branch)\\b)?`,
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

/** A sale's page: when it is, where, how many cars, and the order of the first ones; and whether its live room is open
 *  (`live`: a car it shows is in the live auction), when the page shows the room's state rather than the sale's. */
export function readSale(id: number, html: string): MhSale & { live: boolean } {
  const w = WHEN.exec(wordsOf(html));
  let startsAt: string | null = null;
  let endsAt: string | null = null;
  let branch: string | null = null;
  if (w) {
    const [, dd, mon, yyyy, h1, m1, p1, h2, m2, p2, br] = w;
    const day = `${yyyy}-${pad(MONTHS.indexOf(mon ?? '') + 1)}-${pad(Number(dd))}`;
    startsAt = dubaiAt(day, `${pad(hour24(h1 ?? '0', p1 ?? 'AM'))}:${m1}`);
    if (h2 && m2 && p2 && startsAt) {
      endsAt = dubaiAt(day, `${pad(hour24(h2, p2))}:${m2}`);
      // "06:45 PM - 02:00 AM": the end is on the next day.
      if (endsAt && endsAt <= startsAt) endsAt = new Date(Date.parse(endsAt) + 86_400_000).toISOString();
    }
    branch = br ? br.trim() : null;
  }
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

/**
 * What a sale's page read at `at` leaves of the sale, given what was read before. Once the sale has begun, or its live
 * room is open, the page shows the room's state, not the sale's: no cars or a few, the time the room opened, no end. So
 * the time, the count and the run order read before stay; the page's are taken only before then, or when it puts the
 * sale back to later (postponed).
 */
export function keptSale(read: MhSale & { live?: boolean }, before: MhSale | undefined, at: number): MhSale {
  const { live, ...sale } = read;
  if (!before) return sale;
  const begun = before.startsAt !== null && Date.parse(before.startsAt) <= at;
  const open = !!live || (sale.total === 0 && !!before.total);
  const postponed = !open && sale.startsAt !== null && Date.parse(sale.startsAt) > at;
  if (!(begun || open) || postponed) return sale;
  return {
    ...sale,
    startsAt: before.startsAt ?? sale.startsAt,
    endsAt: before.endsAt ?? sale.endsAt,
    branch: sale.branch ?? before.branch,
    total: before.total ?? sale.total,
    runs: Object.keys(before.runs).length ? before.runs : sale.runs,
    abroad: before.abroad ?? sale.abroad,
  };
}

/** The titles of a list of tags ([{ title: "RUN & DRIVE" }]). */
const titles = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap((t) => (isObj(t) && str(t.title) ? [str(t.title) as string] : [])) : []);
const unique = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => x !== null))];

/**
 * A car's page: the car's own facts only, copied one by one. Its data hold several objects for the car (the page, its
 * related cars); the one read is the largest whose address is the page's. Null when the page holds no car.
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
  const unit = str(main.odometer_type);
  const images = [main.featured_image, ...(Array.isArray(main.other_images) ? main.other_images : [])];
  const status = str(main.vehicle_auction_status);
  return {
    id,
    permalink,
    url: `${MH_BASE}/vehicles/${permalink}`,
    lot: str(main.lot_no),
    saleId: num(main.auction_index),
    saleDay: str(sale.auction_date) ?? str(main.auction_date),
    saleTime: str(sale.auction_time),
    year: num(main.year),
    make: str(main.make_title),
    model: str(main.model_title),
    engine: str(main.engine_type),
    gearbox: str(main.transmission),
    fuel: str(main.fuel),
    drive: str(main.drive_type),
    body: str(main.body_type),
    cylinders: str(main.cylinders),
    color: str(main.exterior_color),
    interior: str(main.interior_color),
    odometer: num(main.odometer),
    unit: unit && /^mi/i.test(unit) ? 'mi' : unit && /^k/i.test(unit) ? 'km' : null,
    spec: str(main.specification),
    damage: unique([str(main.primary_damage), str(main.secondary_damage)]),
    tags: unique([...titles(main.tagsarr), str(main.highlights1_title), str(main.highlights2_title)]),
    keys: yesNo(main.keytext),
    testDrive: yesNo(main.test_drive),
    warranty: yesNo(main.warranty),
    startBid: num(main.bid_starting),
    step: num(main.bid_increment),
    prebid: num(main.latest_prebid),
    buyerFee: num(main.apply_buyerfee) === 1,
    status,
    // Whether it is sold, from flags and from the length of its sale records only: what they hold is not read.
    sold:
      main.isSold === true ||
      num(main.isSold) === 1 ||
      /^sold\b/i.test(str(main.soldLabel) ?? '') ||
      /^sold\b/i.test(status ?? '') ||
      (Array.isArray(main.sold) && main.sold.length > 0),
    type: num(main.vehicle_type),
    photos: unique(images.map((u) => (typeof u === 'string' && PHOTO.test(u) ? u : null))),
  };
}

/** A car of Marhaba's lists: its number, its address, and the day of its sale. Nothing else of the lists is read. */
export interface MhListed {
  id: number;
  permalink: string;
  /** Dubai day of its sale, as the list gives it; null when the car is in no sale yet. */
  saleDay: string | null;
}

/** A page of Marhaba's car lists (/vehicles): its cars, and the number of the last page. */
export function readList(html: string): { cars: MhListed[]; lastPage: number } {
  const data = dataOf(html);
  const cars = new Map<number, MhListed>();
  for (const m of data.matchAll(/\{"_id":"/g)) {
    const o = jsonAt(data, m.index);
    if (!isObj(o) || typeof o.permalink !== 'string' || !/^[a-z0-9-]+$/i.test(o.permalink)) continue;
    const id = idOf(o.permalink);
    if (id === null || cars.has(id)) continue;
    const day = typeof o.auction_date === 'string' && /^\d{4}-\d\d-\d\d/.test(o.auction_date) ? o.auction_date.slice(0, 10) : null;
    cars.set(id, { id, permalink: o.permalink, saleDay: day });
  }
  const pages = [...html.matchAll(/href="\/vehicles\/page\/(\d+)"/g)].map((m) => Number(m[1]));
  return { cars: [...cars.values()], lastPage: Math.max(1, ...pages) };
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
  /** Car pages in the sitemaps. */
  listed: number;
  /** Car pages read. */
  read: number;
  added: number;
  changed: number;
  /** Cars no longer in the sitemaps, or whose page is gone. */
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
  /** Car pages that turned out, once read, to be of a sale already begun: none, unless the site moved a car to a sale under way. */
  late: number;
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
  /** Car pages read at most. */
  limit?: number;
  say?: (msg: string) => void;
  stopping?: () => boolean;
}

/** Today in Dubai: "2026-12-18". */
export const dubaiDay = (d: Date) => new Date(d.getTime() + 4 * 3_600_000).toISOString().slice(0, 10);

/** Reads Marhaba's car lists, page after page, until the last one: the cars on offer, and the day of their sale. */
async function readLists(maxPages: number, stopping: () => boolean): Promise<{ cars: MhListed[]; pages: number; complete: boolean }> {
  const cars = new Map<number, MhListed>();
  let last = 1;
  let pages = 0;
  for (let n = 1; n <= Math.min(last, maxPages); n++) {
    if (stopping()) return { cars: [...cars.values()], pages, complete: false };
    const page = await getText(n === 1 ? `${MH_BASE}/vehicles` : `${MH_BASE}/vehicles/page/${n}`);
    pages += 1;
    if (!page.data) return { cars: [...cars.values()], pages, complete: false };
    const list = readList(page.data);
    // An empty page past the first: the lists grew shorter while they were read.
    if (!list.cars.length) return { cars: [...cars.values()], pages, complete: n > 1 };
    last = Math.max(last, list.lastPage);
    for (const c of list.cars) cars.set(c.id, c);
  }
  return { cars: [...cars.values()], pages, complete: last <= maxPages };
}

/**
 * Reads Marhaba once: its sales, its car lists when they are due, then the pages of the cars whose sale has not begun
 * and that are new, changed, moved to another day, or read some hours ago (the sitemaps give the day of a change, not
 * its hour). Cars of the sales' first rows come first, then the newest pages, then those changed most recently.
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
    runListsLinked: 0,
    runLists: 0,
  };

  const index = await getText(`${MH_BASE}/sitemap.xml`);
  const maps = readSitemap(index.data ?? '').map((x) => x.url);
  const saleMap = maps.find((u) => /\/sitemap-auctions\.xml$/.test(u));
  const carMaps = maps.filter((u) => /\/sitemap-vehicles-\d+\.xml$/.test(u));
  if (!saleMap || !carMaps.length) throw new Error('the sitemap index names no sale or car sitemap');

  // The sales, and the first cars of those not begun, with when each begins. A sale over for a day is not read again.
  const firstRows = new Map<number, number>();
  const saleIds = readSitemap((await getText(saleMap)).data ?? '').flatMap((x) => {
    const m = /\/auctions\/live\/(\d+)$/.exec(x.url);
    return m ? [Number(m[1])] : [];
  });
  const readBefore = new Map(store.mhSales().map((s) => [s.id, s]));
  const salesRead = new Set<number>();
  const readSalePage = async (id: number) => {
    salesRead.add(id);
    const kept = readBefore.get(id);
    if (kept?.startsAt && Date.parse(kept.startsAt) < now().getTime() - 86_400_000) return;
    const page = await getText(`${MH_BASE}/auctions/live/${id}`);
    if (!page.data) return;
    const sale = keptSale(readSale(id, page.data), kept, now().getTime());
    store.saveMhSale(sale, iso());
    res.sales += 1;
    const begins = sale.startsAt ? Date.parse(sale.startsAt) : null;
    if (begins !== null && begins > now().getTime()) for (const car of Object.keys(sale.runs)) firstRows.set(Number(car), begins);
  };
  /** The sales of today or later that the cars' pages name and this reading has not read: the sitemap can name a sale a
   * day after its cars do. */
  const namedSales = () => {
    const today = dubaiDay(now());
    const ids = new Set<number>();
    for (const k of store.mhKnown().values()) if (!k.gone && k.saleId && k.saleDay && k.saleDay >= today && !salesRead.has(k.saleId)) ids.add(k.saleId);
    return [...ids].sort((a, b) => a - b);
  };
  for (const id of saleIds) {
    if (stopping()) return res;
    await readSalePage(id);
  }
  for (const id of namedSales()) {
    if (stopping()) return res;
    await readSalePage(id);
  }

  // The run lists the join page links, for the sales read: each read once, and again when its link changes or when it
  // gave no rows (a list not filled yet, or one of another day). A list whose title names another day than its sale's
  // is kept without its rows.
  const runLists = readJoin((await getText(`${MH_BASE}/auctions/live/join`)).data ?? '');
  res.runListsLinked = runLists.size;
  const kept = new Map(store.mhSales().map((s) => [s.id, s]));
  // The page drops a sale's link once the sale begins: a list that gave no rows is read again from where it was, while the
  // sale runs, in case this version of Raynlens can read it.
  for (const s of kept.values()) {
    const begun = s.startsAt ? now().getTime() - Date.parse(s.startsAt) : -1;
    if (s.runList && !s.runRows.length && !s.abroad && begun >= 0 && begun < RUNNING_MS && !runLists.has(s.id)) runLists.set(s.id, s.runList);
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

  // The car lists, every two hours: the cars on offer, and the day of their sale.
  const lastList = store.lastMhListReadAt();
  if (!lastList || now().getTime() - Date.parse(lastList) >= listEveryMs) {
    const t0 = Date.now();
    const at = iso();
    const got = await readLists(config.mhListMaxPages, stopping);
    if (got.cars.length) {
      const saved = store.saveMhList(got.cars, at, got.complete);
      res.listLeft = saved.left;
    }
    store.logMhListRead(at, got.pages, got.cars.length, got.complete, Date.now() - t0);
    res.listPages = got.pages;
    res.listCars = got.cars.length;
    say(`marhaba: car lists read, ${got.pages} pages, ${got.cars.length} cars${got.complete ? '' : ' (not to the end)'}`);
  }
  if (stopping()) return res;
  const onList = store.mhList();

  // The car pages, with the day each last changed.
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

  const known = store.mhKnown();
  const at = iso();
  for (const [id, k] of known) {
    if (!k.gone && !listed.has(id)) {
      store.mhCarGone(id, at);
      res.gone += 1;
    }
  }

  // When a car's sale begins, by what is known freshest of it.
  const sales = store.mhSales();
  const saleStart = new Map(sales.flatMap((s) => (s.startsAt ? [[s.id, Date.parse(s.startsAt)] as const] : [])));
  /** When a day's first sale begins; for a day without a sale read, midnight in Dubai, so that it counts as begun all day. */
  const dayStart = (day: string): number => {
    const starts = sales.flatMap((s) => (s.startsAt && dubaiDay(new Date(s.startsAt)) === day ? [Date.parse(s.startsAt)] : []));
    return starts.length ? Math.min(...starts) : Date.parse(dubaiAt(day, '00:00') ?? '');
  };
  /** When the sale its page gave, as last read, begins. */
  const pageStart = (k: Pick<MhKnown, 'saleId' | 'saleDay' | 'saleTime'>): number | null => {
    const s = k.saleId !== null ? saleStart.get(k.saleId) : undefined;
    if (s !== undefined) return s;
    const t = dubaiAt(k.saleDay, k.saleTime);
    return t ? Date.parse(t) : null;
  };
  const startOf = (id: number): number | null => {
    const first = firstRows.get(id);
    if (first !== undefined) return first;
    const k = known.get(id);
    const l = onList.get(id);
    if (k && (!l || Date.parse(k.readAt) >= Date.parse(l.seenAt))) return pageStart(k);
    return l?.saleDay ? dayStart(l.saleDay) : null;
  };
  /** Its sale has not begun: its page may be read. Never a sold car. */
  const open = (id: number) => {
    if (known.get(id)?.sold) return false;
    const s = startOf(id);
    return s !== null && !Number.isNaN(s) && s > now().getTime();
  };

  const due = [...listed.entries()]
    .filter(([id, x]) => {
      const k = known.get(id);
      const changed = k !== undefined && x.lastmod !== null && x.lastmod !== k.lastmod;
      if (!open(id)) {
        if (changed) res.held += 1;
        return false;
      }
      if (!k || changed) return true;
      const l = onList.get(id);
      if (l && l.saleDay !== k.saleDay && Date.parse(l.seenAt) > Date.parse(k.readAt)) return true;
      return now().getTime() - Date.parse(k.readAt) > maxAgeMs;
    })
    .sort(([a, x], [b, y]) => Number(firstRows.has(b)) - Number(firstRows.has(a)) || (y.lastmod ?? '9').localeCompare(x.lastmod ?? '9') || b - a);

  const limit = o.limit ?? Number.POSITIVE_INFINITY;
  for (const [id, x] of due) {
    if (stopping() || res.read >= limit) break;
    // Its sale may have begun while the others were read.
    if (!open(id)) continue;
    const page = await getText(x.url);
    res.read += 1;
    const before = known.get(id);
    if (!page.data) {
      if (before && !before.gone) {
        store.mhCarGone(id, iso());
        res.gone += 1;
      }
      continue;
    }
    const car = readCar(page.data, x.permalink);
    if (!car) continue;
    const own = pageStart(car);
    if (own !== null && own <= now().getTime()) {
      res.late += 1;
      say(`marhaba: car ${id} turned out to be in a sale already begun (${car.saleDay ?? '?'}); its page is not read again`);
    }
    // Moved to another day: a pass when the earlier sale had begun, else a change of plan.
    if (before?.saleDay && car.saleDay && before.saleDay !== car.saleDay) {
      const was = pageStart(before);
      if (was !== null && was <= now().getTime()) res.rerun += 1;
      else store.dropMhRun(id, before.saleDay);
    }
    const saved = store.saveMhCar(car, x.lastmod, iso());
    if (saved === 'added') res.added += 1;
    else if (saved === 'changed') res.changed += 1;
    if (res.read % 100 === 0) say(`marhaba: ${res.read} of ${due.length} car pages read`);
  }
  res.left = Math.max(0, due.length - res.read);
  // The sales the pages just read name for the first time.
  for (const id of namedSales()) {
    if (stopping()) break;
    await readSalePage(id);
  }
  res.upcoming = store.mhCars(dubaiDay(now())).length;
  return res;
}
