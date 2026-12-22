// Al Wataneya Auctions (alwataneya.ae), Emirates Transport's auction house in Musaffah: government and fleet vehicles,
// sold online in timed auctions that close together ("silent auctions": no auctioneer; each vehicle's page shows its
// highest bid). Read with Al Wataneya's agreement.
//
//   its auction pages  /seller-buyer/all-auction/silent-auctions and /vehicles: each gives where its lists are read
//                      from (its <base href>, and the resources of its "current" and "upcoming" tabs), afresh each time
//   their lists        the vehicles on offer, 100 a page: make, model, year, mileage, yard, closing time, lot number,
//                      main photo, and the minimum and highest bids when the auction shows them
//   a vehicle's data   its own facts (body, fuel, cylinders, doors, colour), the buyer's fee and VAT, its photos, the
//                      link of its report, and its highest bid: read once, again when the lists show a change, then
//                      every hour while it is on offer and every half hour in its last three hours (awDataDue)
//   its report         a Tasjeel inspection, when Al Wataneya published one rather than its generic certificate: read
//                      once (awreport.ts)
//
// Only the vehicles' own facts are read, field by field (readListed, readData): never the owner, the chassis number, the
// documents or the bidders, nor the other vehicles the page suggests. Of the bids, only the highest amount and how many
// there were: never who made them. Of a report, only its condition table and
// three of its fields (awreport.ts). Nothing is kept as it came. Requests go one at a time, two seconds apart (config.ts).
import { AW_REPORT_READER_VERSION, readTasjeel } from './awreport.ts';
import { config } from './config.ts';
import { getBytes, getText } from './http.ts';
import type { AwDue, Store } from './store.ts';

export const AW_BASE = 'https://alwataneya.ae';
export const AW_NAME = 'Al Wataneya Auctions';

/** The auction pages: its "silent auctions", and its vehicles' other online auctions. */
export const AW_PAGES: readonly { path: string }[] = [{ path: '/seller-buyer/all-auction/silent-auctions' }, { path: '/seller-buyer/all-auction/vehicles' }];
const DETAILS = `${AW_BASE}/seller-buyer/vehicle-details`;
/** A vehicle's page on Al Wataneya's site. */
export const awPageOf = (k: { objectId: string; auctionId: string }) =>
  `${DETAILS}?obj=${encodeURIComponent(k.objectId)}&auction_id=${encodeURIComponent(k.auctionId)}`;
/** Vehicles asked for in one page of a list, and pages read at most in one list. */
const PAGE_SIZE = 100;
const MAX_PAGES = 30;
/** The only photo and report addresses kept: files on Al Wataneya's file server. */
const FILE = /^https:\/\/prod-hcltx\.et\.ae\/dx\/api\/dam\/v1\/[\w/-]+\?binary=true$/;
/** The names of the generic certificates Al Wataneya attaches to most vehicles instead of a report: those are not read. */
const GENERIC = /test certificate|as it is|test report/i;
/** The ids Al Wataneya gives a vehicle and its auction. */
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A resource of the portal, as its pages name it: "p0/IZ7_…=CZ6_…=NJcurrent-auctions=/". */
const RESOURCE = /^p0\/[\w=!.-]+\/?$/;

/** A vehicle as Al Wataneya's lists show it. */
export interface AwListed {
  /** Its lot number ("Lot No"): 111559. */
  lot: number;
  objectId: string;
  auctionId: string;
  /** In the "upcoming" tab: bids are not open yet. */
  upcoming: boolean;
  title: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  /** "Mussafah Yard", "Juwaizaa Sharjah". */
  yard: string | null;
  /** UTC, ISO 8601: when bids close. */
  endsAt: string | null;
  /** UTC: when bids opened, or open. */
  startsAt: string | null;
  /** AED: the lowest bid the sale accepts, when it sets one; the highest bid, when the list shows it (its own auctions do, its silent ones not). */
  minBid: number | null;
  highBid: number | null;
  bids: number;
  /** Its main photo. */
  photo: string | null;
}

/** What a vehicle's own data add. */
export interface AwData {
  /** "Government Vehicle". */
  government: boolean;
  /** "Light", "Pick Up", "Commercial", "Motorcycle", "Other". */
  body: string | null;
  fuel: string | null;
  gearbox: string | null;
  cylinders: number | null;
  doors: number | null;
  color: string | null;
  spec: string | null;
  km: number | null;
  /** AED, before VAT: the administrative fee the buyer pays on top of the price (750 a light vehicle). */
  buyerFee: number | null;
  /** VAT is added to the price. */
  vat: boolean | null;
  /** Its photos, the one the site shows first first. */
  photos: string[];
  /** The link of its report, or of the generic certificate standing in for one. */
  report: string | null;
  /** The document at that link is a generic certificate, by its name: it is not read. */
  generic: boolean;
  /** AED: its highest bid when it has one, the amount only: never who made it. Missing when unknown: in data read before
   *  it was kept, or when the answer gives no amount. */
  highBid?: number | null;
  /** How many bids it had, when Al Wataneya says. */
  bids?: number | null;
}

// ---------------------------------------------------------------- reading the answers

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const str = (v: unknown): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  return t && !/^(n\/?a|-+|\.+|null|undefined|none|unknown|0)$/i.test(t) ? t : null;
};
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(/[,\s]/g, '')) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const positive = (n: number | null) => (n !== null && n > 0 ? n : null);
/** An amount bid, in AED: none above ten million, which no car of these sales comes near. */
const bidOf = (v: unknown) => {
  const n = positive(num(v));
  return n !== null && n < 10_000_000 ? n : null;
};
const parse = (text: unknown): unknown => {
  if (typeof text !== 'string') return text;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * A time Al Wataneya gives ("2026-12-22 17:00:00.0"), in UTC: its pages count down to it as a time in UTC (a vehicle that
 * closes at "17:00:00" shows its timer running out at 21:00 in the UAE).
 */
export function awTime(v: unknown): string | null {
  const m = typeof v === 'string' ? /^(\d{4}-\d\d-\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(v.trim()) : null;
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A mileage ("142718", "142718 KM"), in km; null when it is 0 or not a distance. */
export function awKm(v: unknown, unit: unknown = null): number | null {
  const m = typeof v === 'string' || typeof v === 'number' ? /^\s*(\d[\d,]*)\s*(km|kms|miles?|mi)?\s*$/i.exec(String(v)) : null;
  if (!m) return null;
  const n = Number((m[1] ?? '').replace(/,/g, ''));
  const miles = /^mi/i.test(m[2] ?? '') || (typeof unit === 'string' && /^mi/i.test(unit.trim()));
  const km = miles ? Math.round(n * 1.609344) : n;
  return km > 0 && km < 2_000_000 ? km : null;
}

/** Where an auction page's lists are read from: its <base href>, and the resource of each of its tabs. */
export function readTabs(html: string): { base: string; current: string | null; upcoming: string | null } | null {
  const base = /<base\s+href="(https:\/\/alwataneya\.ae\/[^"]+\/)"/i.exec(html)?.[1];
  const tabs = parse(/tabToResourceUrl\s*=\s*(\{[^}]*\})/.exec(html)?.[1] ?? '');
  if (!base || !isObj(tabs)) return null;
  const tab = (k: string) => (typeof tabs[k] === 'string' && RESOURCE.test(tabs[k] as string) ? (tabs[k] as string) : null);
  return { base, current: tab('current-auctions-tab'), upcoming: tab('upcoming-auctions-tab') };
}

/** Where a vehicle's data are read from: the details page's <base href> and the resource its script asks. */
export function readDataResource(html: string): string | null {
  const base = /<base\s+href="(https:\/\/alwataneya\.ae\/[^"]+\/)"/i.exec(html)?.[1];
  const res = /["'](p0\/[\w=!.-]+=NJaccessToken-refereshToken-without=\/)["']/.exec(html)?.[1];
  return base && res && RESOURCE.test(res) ? base + res : null;
}

/** A page of a list: its vehicles as they came, and its number of pages. */
export function readListPage(text: string | null): { records: unknown[]; pages: number } | null {
  const outer = parse(text);
  if (!isObj(outer)) return null;
  const inner = parse(outer.response);
  if (!isObj(inner) || !Array.isArray(inner.records)) return null;
  const first = inner.records.find(isObj);
  return { records: inner.records, pages: Math.max(1, num(first?.total_pages) ?? 1) };
}

/** A vehicle of a list, its own facts copied one by one; null when it has no lot number or ids. */
export function readListed(r: unknown, upcoming: boolean): AwListed | null {
  if (!isObj(r)) return null;
  const lot = num(r.ID);
  const objectId = typeof r.object_id === 'string' && GUID.test(r.object_id) ? r.object_id : null;
  const auctionId = typeof r.auction_id === 'string' && GUID.test(r.auction_id) ? r.auction_id : null;
  if (lot === null || lot <= 0 || !Number.isInteger(lot) || !objectId || !auctionId) return null;
  const year = num(r.year);
  return {
    lot,
    objectId,
    auctionId,
    upcoming,
    title: str(r.title),
    make: str(r.category_name),
    model: str(r.sub_category_name),
    year: year !== null && year >= 1950 && year <= 2035 ? year : null,
    km: awKm(r.milage),
    yard: str(r.location),
    endsAt: awTime(r.time_remaining),
    startsAt: awTime(r.auction_started_on),
    minBid: positive(num(r.min_bid_amount)),
    highBid: positive(num(r.max_bid_amount)),
    bids: Math.max(0, num(r.bids) ?? 0),
    photo: typeof r.thumbnail_url === 'string' && FILE.test(r.thumbnail_url.trim()) ? r.thumbnail_url.trim() : null,
  };
}

/** A vehicle's data, its own facts copied one by one; null when the answer holds none. */
export function readData(answer: unknown): AwData | null {
  if (!isObj(answer)) return null;
  const rep = parse(answer.reponce);
  if (!isObj(rep)) return null;
  const meta = Array.isArray(rep.meta_data) ? rep.meta_data[0] : null;
  if (!isObj(meta)) return null;
  const files = Array.isArray(rep.fleet_images) ? rep.fleet_images.filter(isObj) : [];
  const flagged = (f: Obj) => String(f.thumbnail_image) === 'true';
  const photos = files
    .filter((f) => f.category === 'Images' && typeof f.file_url === 'string' && FILE.test(f.file_url))
    .sort((a, b) => Number(flagged(b)) - Number(flagged(a)))
    .map((f) => f.file_url as string);
  const report = typeof answer.tecreport === 'string' && FILE.test(answer.tecreport.trim()) ? answer.tecreport.trim() : null;
  // Of the documents, only the name of the report's, and only to tell a generic certificate.
  const doc = report ? files.find((f) => f.category === 'Documents' && f.file_url === report) : undefined;
  const tax = str(meta.tax_added);
  const cylinders = num(meta.no_of_cylinders);
  const doors = num(meta.no_of_doors);
  // Of the bids, their amounts only: never who made them.
  const bidList = parse(answer.bids);
  const amounts = (isObj(bidList) && Array.isArray(bidList.records) ? bidList.records : [])
    .filter(isObj)
    .map((b) => bidOf(b.bid_amount ?? b.amount))
    .filter((n): n is number => n !== null);
  const highBid = Math.max(bidOf(meta.max_bid_amount) ?? 0, ...amounts);
  const count = num(meta.no_of_bids);
  // Unknown, not none, when the answer says nothing of bids, or counts bids without giving their amount.
  const unknown = (!('max_bid_amount' in meta) && !isObj(bidList)) || (highBid <= 0 && count !== null && count > 0);
  return {
    government: /\bgovernment\b/i.test(str(meta.vehicle) ?? ''),
    body: str(meta.body_type),
    fuel: str(meta.fuel_type),
    gearbox: str(meta.transmission_type),
    cylinders: cylinders !== null && cylinders > 0 && cylinders <= 16 ? cylinders : null,
    doors: doors !== null && doors > 0 && doors <= 6 ? doors : null,
    color: str(meta.colors),
    spec: str(meta.general_specification),
    km: awKm(meta.milage, meta.mileage_type),
    buyerFee: positive(num(meta.buyer_expense)),
    vat: tax === null ? null : /\bno tax\b/i.test(tax) ? false : /\bvat\b/i.test(tax) ? true : null,
    photos: [...new Set(photos)],
    report,
    generic: !!doc && typeof doc.file_name === 'string' && GENERIC.test(doc.file_name),
    ...(unknown ? {} : { highBid: highBid > 0 ? highBid : null }),
    bids: count !== null && Number.isInteger(count) && count >= 0 ? Math.max(count, amounts.length) : amounts.length || null,
  };
}

// ---------------------------------------------------------------- the reading

export interface AwPull {
  /** Pages and list pages read. */
  pages: number;
  /** Vehicles the lists show. */
  listed: number;
  added: number;
  /** Vehicles whose description changed in the lists. */
  changed: number;
  /** Vehicles gone from the lists after their close, and before it. */
  closed: number;
  withdrawn: number;
  /** Vehicles whose data were read. */
  read: number;
  /** Reports read: Tasjeel reports, and documents found to be none. */
  reports: number;
  /** Vehicles on offer, offers not closed. */
  open: number;
  /** Vehicles whose data are left for the next reading. */
  left: number;
  /** Vehicles on offer whose data gave a highest bid. */
  withBid: number;
  /** Every page of every list was read: the vehicles they no longer show are closed or withdrawn. */
  complete: boolean;
}

export interface AwOptions {
  now?: () => Date;
  /** The data of a vehicle whose offers are not open yet are read again after this many hours. */
  maxAgeH?: number;
  /** The data of a vehicle on offer are read again after this many minutes; half as long in its last three hours. */
  bidEveryMin?: number;
  /** Vehicles whose data are read at most. */
  limit?: number;
  say?: (msg: string) => void;
  stopping?: () => boolean;
}

/** A vehicle's last three hours, when its data are read twice as often. */
export const AW_LAST_HOURS_MS = 3 * 3_600_000;
/** How much sooner than its time a vehicle's data are read: readings come every half hour, and one just short of the hour would wait for the next. */
const AW_EARLY_MS = 10 * 60_000;

/**
 * Whether a vehicle's data are due at `now`: never read; on offer and read more than `bidEveryMin` ago (half that in its
 * last three hours), for its highest bid; offers not open yet and read more than `maxAgeH` ago, for new photos or a report.
 * Never once its offers closed.
 */
export function awDataDue(k: Pick<AwDue, 'endsAt' | 'dataAt' | 'upcoming'>, now: number, bidEveryMin: number, maxAgeH: number): boolean {
  const ends = k.endsAt === null ? Number.NaN : Date.parse(k.endsAt);
  if (!(ends > now)) return false;
  if (k.dataAt === null) return true;
  const every = k.upcoming ? maxAgeH * 3_600_000 : bidEveryMin * 60_000 * (ends - now <= AW_LAST_HOURS_MS ? 0.5 : 1);
  return now - Date.parse(k.dataAt) >= every - Math.min(AW_EARLY_MS, every / 3);
}

/** Reads every list: the vehicles on offer now and those to come. */
async function readLists(stopping: () => boolean): Promise<{ cars: AwListed[]; pages: number; complete: boolean }> {
  const cars = new Map<number, AwListed>();
  let pages = 0;
  let complete = true;
  for (const p of AW_PAGES) {
    const url = AW_BASE + p.path;
    const page = await getText(url);
    pages += 1;
    const tabs = page.data ? readTabs(page.data) : null;
    if (!tabs?.current || !tabs.upcoming) complete = false;
    if (!tabs) continue;
    for (const [tab, upcoming] of [
      [tabs.current, false],
      [tabs.upcoming, true],
    ] as const) {
      if (!tab) continue;
      let last = 1;
      for (let n = 1; n <= Math.min(last, MAX_PAGES); n++) {
        if (stopping()) return { cars: [...cars.values()], pages, complete: false };
        const res = await getText(tabs.base + tab, {
          method: 'POST',
          form: `&page=${n}&pageSize=${PAGE_SIZE}`,
          headers: { Referer: url, Accept: 'application/json' },
        });
        pages += 1;
        const list = readListPage(res.data);
        if (!list) {
          complete = false;
          break;
        }
        last = list.pages;
        if (n === MAX_PAGES && last > MAX_PAGES) complete = false;
        for (const r of list.records) {
          const car = readListed(r, upcoming);
          // A vehicle in both tabs, or on both pages, is the one on offer now.
          if (car && !(cars.get(car.lot)?.upcoming === false && upcoming)) cars.set(car.lot, car);
        }
        if (!list.records.length) break;
      }
    }
  }
  return { cars: [...cars.values()], pages, complete };
}

/**
 * Reads Al Wataneya once: every list, then the data of the vehicles on offer that are new, changed or due, and the report
 * of each one that has one not read yet. The vehicles that close first come first.
 */
export async function pullWataneya(store: Store, o: AwOptions = {}): Promise<AwPull> {
  const now = o.now ?? (() => new Date());
  const say = o.say ?? (() => undefined);
  const stopping = o.stopping ?? (() => false);
  const maxAgeH = o.maxAgeH ?? config.awMaxAgeH;
  const bidEveryMin = o.bidEveryMin ?? config.awBidEveryMin;
  const iso = () => now().toISOString();
  const res: AwPull = { pages: 0, listed: 0, added: 0, changed: 0, closed: 0, withdrawn: 0, read: 0, reports: 0, open: 0, left: 0, withBid: 0, complete: false };

  const lists = await readLists(stopping);
  res.pages = lists.pages;
  res.listed = lists.cars.length;
  res.complete = lists.complete;
  if (stopping()) return res;
  // Lists that answer with no vehicle at all, every page read: nothing on offer (between two sales). Lists that did not
  // answer say nothing: the vehicles kept stay as they were.
  const saved = store.saveAwList(lists.cars, iso(), lists.complete);
  Object.assign(res, saved);

  const t = now().getTime();
  const due = store
    .awDue()
    .filter((k) => awDataDue(k, t, bidEveryMin, maxAgeH))
    .sort((a, b) => Number(a.dataAt !== null) - Number(b.dataAt !== null) || (a.endsAt ?? '').localeCompare(b.endsAt ?? '') || a.lot - b.lot);
  const limit = o.limit ?? Number.POSITIVE_INFINITY;
  // Where the data are read from, from the first vehicle page that names it (one page each reading).
  let resource: string | null = null;
  let tries = 0;
  for (const k of due) {
    if (stopping() || res.read >= limit) break;
    const page = awPageOf(k);
    if (!resource) {
      if (++tries > 3) throw new Error("no vehicle page names where the vehicles' data are read from");
      const html = await getText(page);
      resource = html.data ? readDataResource(html.data) : null;
      if (!resource) continue;
    }
    const answer = await getText(resource, {
      method: 'POST',
      form: `object_id=${encodeURIComponent(k.objectId)}&auctionid=${encodeURIComponent(k.auctionId)}`,
      headers: { Referer: page, Accept: 'application/json' },
    });
    res.read += 1;
    const data = readData(parse(answer.data));
    if (!data) continue;
    store.saveAwData(k.lot, data, iso());
    if (data.report) {
      const kept = store.awReportOf(k.lot);
      if (!kept || kept.url !== data.report || kept.reader < AW_REPORT_READER_VERSION) {
        if (data.generic) store.saveAwReport(k.lot, data.report, null, 'generic', AW_REPORT_READER_VERSION, iso());
        else {
          const pdf = await getBytes(data.report);
          const report = pdf.data ? await readTasjeel(pdf.data).catch(() => null) : null;
          store.saveAwReport(k.lot, data.report, report, pdf.data ? (report ? 'read' : 'none') : 'missing', AW_REPORT_READER_VERSION, iso());
          res.reports += 1;
          if (report) say(`wataneya: report of lot ${k.lot} read, ${report.items.length} remarks`);
        }
      }
    }
    if (res.read % 50 === 0) say(`wataneya: ${res.read} of ${due.length} vehicles read`);
  }
  res.left = Math.max(0, due.length - res.read);
  res.open = store.awOpenCount(iso());
  res.withBid = store.awWithBid(iso());
  return res;
}
