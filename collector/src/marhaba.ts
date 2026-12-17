// Marhaba Auctions (marhabaauctions.com): live car sales, in the hall at Al Sajaa (Sharjah) and online at the same time,
// read with Marhaba's written agreement.
//
//   its sitemaps      the sales to come, and the page of every car with the day it last changed
//   a sale's page     its day and time, its branch when it says, how many cars it has, the run order of the first ones
//   a car's page      the car: make, model, year, mileage, specs, declared damage, starting bid, photos, and its sale
//
// Only the cars' own facts are read. A car's page also holds its VIN and, once the car is sold, the buyer's and the
// seller's data: none of it is read, kept, written in the log or shown. Each car is copied field by field from the list
// below (readCar); the pages themselves are never kept. The site's /api/ is not used (its robots.txt keeps robots out
// of it), nor the pages of sold cars. Requests go one at a time, two seconds apart (config.ts).
import { config } from './config.ts';
import { getText } from './http.ts';
import type { Store } from './store.ts';

export const MH_BASE = 'https://marhabaauctions.com';
export const MH_NAME = 'Marhaba Auctions';

/** The only photo addresses kept: the car photos on Marhaba's photo server. */
const PHOTO = /^https:\/\/api\.marhabaauctions\.com\/[\w.-]+\.(?:jpe?g|png|webp)$/i;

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

/** A sale's page: when it is, where, how many cars, and the order of the first ones. */
export function readSale(id: number, html: string): MhSale {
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
  const items = valueOf(data, 'initialData');
  if (Array.isArray(items)) {
    for (const it of items) {
      if (!isObj(it)) continue;
      const car = idOf(it.permalink);
      if (car !== null) runs[String(car)] = { run: num(it.orderNo), yard: str(it.warehouse_name) };
    }
  }
  return { id, startsAt, endsAt, branch, total: total ? Number(total[1]) : null, runs };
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
}

export interface MhOptions {
  now?: () => Date;
  /** A car met for the first time is read when its page changed this many days ago at most. */
  recentDays?: number;
  /** The page of a car still to be sold is read again after this many hours. */
  maxAgeH?: number;
  /** Car pages read at most. */
  limit?: number;
  say?: (msg: string) => void;
  stopping?: () => boolean;
}

/** Today in Dubai: "2026-12-18". */
export const dubaiDay = (d: Date) => new Date(d.getTime() + 4 * 3_600_000).toISOString().slice(0, 10);

/**
 * Reads Marhaba once: its sales to come, then the pages of the cars that are new or changed, and of those to be sold
 * that were read some hours ago (the sitemaps give the day of a change, not the hour). Cars of the sales' first rows
 * come first, then the newest pages (the sitemaps give them no date yet), then those changed most recently.
 */
export async function pullMarhaba(store: Store, o: MhOptions = {}): Promise<MhPull> {
  const now = o.now ?? (() => new Date());
  const say = o.say ?? (() => undefined);
  const stopping = o.stopping ?? (() => false);
  const recentDays = o.recentDays ?? config.mhRecentDays;
  const maxAgeMs = (o.maxAgeH ?? config.mhMaxAgeH) * 3_600_000;
  const iso = () => now().toISOString();
  const res: MhPull = { sales: 0, listed: 0, read: 0, added: 0, changed: 0, gone: 0, upcoming: 0, left: 0 };

  const index = await getText(`${MH_BASE}/sitemap.xml`);
  const maps = readSitemap(index.data ?? '').map((x) => x.url);
  const saleMap = maps.find((u) => /\/sitemap-auctions\.xml$/.test(u));
  const carMaps = maps.filter((u) => /\/sitemap-vehicles-\d+\.xml$/.test(u));
  if (!saleMap || !carMaps.length) throw new Error('the sitemap index names no sale or car sitemap');

  // The sales, and the first cars of each in their run order.
  const first = new Set<number>();
  const saleIds = readSitemap((await getText(saleMap)).data ?? '').flatMap((x) => {
    const m = /\/auctions\/live\/(\d+)$/.exec(x.url);
    return m ? [Number(m[1])] : [];
  });
  const today = dubaiDay(now());
  for (const id of saleIds) {
    if (stopping()) return res;
    const page = await getText(`${MH_BASE}/auctions/live/${id}`);
    if (!page.data) continue;
    const sale = readSale(id, page.data);
    store.saveMhSale(sale, iso());
    res.sales += 1;
    if (!sale.startsAt || dubaiDay(new Date(sale.startsAt)) >= today) for (const car of Object.keys(sale.runs)) first.add(Number(car));
  }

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
  const since = dubaiDay(new Date(now().getTime() - recentDays * 86_400_000));
  const due = [...listed.entries()]
    .filter(([id, x]) => {
      const k = known.get(id);
      const changed = (x.lastmod ?? '').slice(0, 10);
      // The newest pages have no date in the sitemap yet: they are read too.
      if (!k) return first.has(id) || x.lastmod === null || changed >= since;
      if (x.lastmod && x.lastmod !== k.lastmod) return true;
      const toSell = !k.sold && !k.gone && (k.saleDay === null || k.saleDay >= today);
      return toSell && now().getTime() - Date.parse(k.readAt) > maxAgeMs;
    })
    .sort(([a, x], [b, y]) => Number(first.has(b)) - Number(first.has(a)) || (y.lastmod ?? '9').localeCompare(x.lastmod ?? '9') || b - a);

  const limit = o.limit ?? Number.POSITIVE_INFINITY;
  for (const [id, x] of due) {
    if (stopping() || res.read >= limit) break;
    const page = await getText(x.url);
    res.read += 1;
    if (!page.data) {
      if (known.has(id) && !known.get(id)?.gone) {
        store.mhCarGone(id, iso());
        res.gone += 1;
      }
      continue;
    }
    const car = readCar(page.data, x.permalink);
    if (!car) continue;
    const saved = store.saveMhCar(car, x.lastmod, iso());
    if (saved === 'added') res.added += 1;
    else if (saved === 'changed') res.changed += 1;
    if (res.read % 100 === 0) say(`marhaba: ${res.read} of ${due.length} car pages read`);
  }
  res.left = Math.max(0, due.length - res.read);
  res.upcoming = store.mhCars(today).length;
  return res;
}
