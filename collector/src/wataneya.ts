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
//                      every day; those of a car, the only kind the site shows, every hour while it is on offer
//                      (awDataDue), every ten minutes in its last three hours, then every five in the last half hour
//                      (awBidDue), and in the last minutes before its close and just after it (awCloseDue), as its last
//                      bid is given nowhere else
//   its report         a Tasjeel inspection, when Al Wataneya published one rather than its generic certificate: read
//                      once (awreport.ts)
//
// Only the vehicles' own facts are read, field by field (readListed, readData): never the owner, the chassis number, the
// documents or the bidders, nor the other vehicles the page suggests. Of the bids, only the highest amount and how many
// there were: never who made them. Of a report, only its condition table and
// three of its fields (awreport.ts). Nothing is kept as it came. Requests go one at a time, two seconds apart (config.ts).
import { AW_REPORT_READER_VERSION, readTasjeel } from './awreport.ts';
import { config } from './config.ts';
import { getBytes, getText, Refused } from './http.ts';
import type { RequestOptions } from './http.ts';
import { isCar } from './normalize.ts';
import type { AwDue, AwShownCar, Store } from './store.ts';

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
  /** UTC: when its bids close, as its own data say: later than the lists said when a late bid moved it. */
  closesAt?: string | null;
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
    closesAt: awTime(meta.bid_close_date),
  };
}

/** The buyer's fee says the kind of vehicle: a light one pays more than a motorbike's and less than a bus's. */
const lightFee = (fee: number | null) => fee === null || (fee > 200 && fee < 1000);
/** "Light" is Al Wataneya's class of the vehicle (light, heavy), not its body. */
export const awBody = (body: string | null) => (body && !/^light$/i.test(body) ? body : null);
/** The bodies that only a car has: its fee may be that of a bus by mistake. */
const CAR_BODY = /^(?:suv|sedan|saloon|hatch ?back|coupe|crossover|convertible|(?:station )?wagon)$/i;
/** Of Al Wataneya's vehicles, the cars, the only ones the site shows: no motorbike, bus, truck or tanker, by its names, body or fee. */
export const isAwCar = (l: Pick<AwListed, 'make' | 'model'>, d: Pick<AwData, 'body' | 'buyerFee'> | null) =>
  isCar({ body: awBody(d?.body ?? null), title: [l.make, l.model].filter(Boolean).join(' '), make: l.make, model: l.model }) &&
  (lightFee(d?.buyerFee ?? null) || CAR_BODY.test(d?.body?.trim() ?? ''));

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
  /** Requests that failed, for a vehicle's data or its report, why the last one did, and whether the reading ended there: the site was not answering. */
  failed: number;
  error: string | null;
  stopped: boolean;
  /** Vehicles on offer whose data gave a highest bid. */
  withBid: number;
  /** Every page of every list was read: the vehicles they no longer show are closed or withdrawn. */
  complete: boolean;
}

/** On which side of its close a car is read: in its last minutes, or once closed. */
export type AwSide = 'before' | 'after';

/** What a reading of the closes found (readAwCloses). */
export interface AwCloses {
  /** Cars whose bid was read in the last minutes before their close, and those whose answer told none: they come round again while there is time. */
  before: number;
  mute: number;
  /** Cars asked for after their close. */
  after: number;
  /** Of those asked for after it: the ones whose last bid is now known, and the ones known to have had none. */
  bids: number;
  noBids: number;
  /** Answers after the close that held no vehicle, and that gave no amount, or less than was known. */
  empty: number;
  silent: number;
  /** Closed cars not asked for: the site had dropped the bids of those asked for just before them. */
  spared: number;
  /** What the first answer that told nothing looked like, before a close or after it. */
  shape: string | null;
  /** Cars whose own data say that they close later than known. */
  moved: number;
  /** Requests that failed, on each side of the closes; `stopped`: why one was given up, the site not answering there. */
  failed: Record<AwSide, number>;
  stopped: string | null;
  /** Whether the last request of each side failed: its next reading waits. One that failed while others answered delays nothing. */
  down: Record<AwSide, boolean>;
}

export interface AwOptions {
  now?: () => Date;
  /** The data of a vehicle whose offers are not open yet, or that is no car, are read again after this many hours. */
  maxAgeH?: number;
  /** The data of a car on offer are read again after this many minutes; its bid more often in its last three hours (readAwBids). */
  bidEveryMin?: number;
  /** Vehicles whose data are read at most. */
  limit?: number;
  say?: (msg: string) => void;
  stopping?: () => boolean;
  /** Called before each vehicle: the closes due come first (readAwCloses), as they cannot wait. */
  between?: () => Promise<void>;
}

/** How much sooner than its time a vehicle's data are read: readings come every half hour, and one just short of the hour would wait for the next. */
const AW_EARLY_MS = 10 * 60_000;

/**
 * Whether a vehicle's data are due at `now`: never read; a car on offer read more than `bidEveryMin` ago, for its highest
 * bid; read more than `maxAgeH` ago when its offers are not open yet, for new photos or a report, or when it is no car, as
 * the site does not show it. Never once its offers closed.
 */
export function awDataDue(k: Omit<AwDue, 'lot' | 'objectId' | 'auctionId'>, now: number, bidEveryMin: number, maxAgeH: number): boolean {
  const ends = k.endsAt === null ? Number.NaN : Date.parse(k.endsAt);
  if (!(ends > now)) return false;
  if (k.dataAt === null) return true;
  const every = k.upcoming || !isAwCar(k, k) ? maxAgeH * 3_600_000 : bidEveryMin * 60_000;
  return now - Date.parse(k.dataAt) >= every - Math.min(AW_EARLY_MS, every / 3);
}

/** A vehicle that comes back does so days later: two closes further apart than this are two sales. */
const AW_SAME_SALE_MS = 24 * 3_600_000;

/**
 * An Al Wataneya vehicle's highest bid, the amount only: the higher of what its lists, its own data and the reading of
 * its close last gave (a highest bid only rises), and when that was read. `count`: how many bids, 0 when not known. Its
 * data answer with the highest bid alone, whatever the number made, so "one bid" says nothing: only more than one does.
 */
export function awBidOf(c: Pick<AwShownCar, 'listed' | 'data' | 'seenAt' | 'dataAt' | 'result'>): { amount: number | null; count: number; at: string | null } {
  const { listed: l, result } = c;
  // Data read for an earlier sale say nothing of the one it came back in.
  const sameSale = !c.data?.closesAt || !l.endsAt || Math.abs(Date.parse(l.endsAt) - Date.parse(c.data.closesAt)) < AW_SAME_SALE_MS;
  const data = sameSale ? c.data : null;
  const said = Math.max(l.bids, data?.bids ?? 0);
  const count = said > 1 ? said : 0;
  // Data read before the highest bid was kept say nothing of it.
  const known = [
    ...(result?.readAt ? [{ amount: result.bid, at: result.readAt }] : []),
    ...(data?.highBid !== undefined ? [{ amount: data.highBid, at: c.dataAt }] : []),
    ...(l.highBid !== null ? [{ amount: l.highBid, at: c.seenAt }] : []),
  ];
  // The first with the highest amount: its close's reading when it says as much.
  const best = known.reduce<(typeof known)[number] | null>((a, b) => (a === null || (b.amount ?? 0) > (a.amount ?? 0) ? b : a), null);
  return { amount: best?.amount ?? null, count, at: best?.at ?? null };
}

/** A bid read this close before a car's close is kept as how its sale ended, until one read after the close replaces it. */
export const AW_LAST_MINUTES_MS = 10 * 60_000;
/** What reading one vehicle takes: two seconds between requests, and the answer. */
const AW_READ_MS = 3_000;
/** A car is asked for this long after its close, up to so many times, this far apart, and never past two days. */
const AW_AFTER_MS = 60_000;
export const AW_AFTER_TRIES = 3;
const AW_AGAIN_MS = 10 * 60_000;
export const AW_AFTER_MAX_MS = 48 * 3_600_000;

/** A car near its close or past it, to tell whether that close is to be read. */
export interface AwClose {
  lot: number;
  objectId: string;
  auctionId: string;
  /** UTC: when its bids close, or closed. */
  endsAt: string;
  /** When its data were last read, and the highest bid known (AED). */
  dataAt: string | null;
  known: number | null;
  /** Its last bid is known: read after the close. */
  told: boolean;
  /** The readings after the close that told nothing, and when the last one was. */
  tries: number;
  triedAt: string | null;
}

/**
 * Whether a car's close is to be read at `now`. Before it: in its last minutes, as late as reading the `cars` that close
 * with it allows, unless it was read since these minutes began. After it: until its last bid is told, a few times at most.
 */
export function awCloseDue(k: Pick<AwClose, 'endsAt' | 'dataAt' | 'told' | 'tries' | 'triedAt'>, cars: number, now: number): AwSide | null {
  const ends = Date.parse(k.endsAt);
  if (now < ends) {
    const from = ends - Math.min(AW_LAST_MINUTES_MS, cars * AW_READ_MS + 60_000);
    return now >= from && !(k.dataAt !== null && Date.parse(k.dataAt) >= from) ? 'before' : null;
  }
  if (k.told || k.tries >= AW_AFTER_TRIES || now >= ends + AW_AFTER_MAX_MS) return null;
  // The cars of a close come round again together, each about as long after its own last try.
  const again = k.triedAt === null ? 0 : Date.parse(k.triedAt) + AW_AGAIN_MS * 0.9;
  return now >= Math.max(ends + AW_AFTER_MS + k.tries * AW_AGAIN_MS, again) ? 'after' : null;
}

/** The cars that close, or closed, between two times. */
const closing = (store: Pick<Store, 'awClosing'>, from: number, to: number): AwClose[] =>
  store
    .awClosing(new Date(from).toISOString(), new Date(to).toISOString())
    .filter((c) => isAwCar(c.listed, c.data))
    .map((c): AwClose => ({
      lot: c.listed.lot,
      objectId: c.listed.objectId,
      auctionId: c.listed.auctionId,
      endsAt: c.endsAt,
      dataAt: c.dataAt,
      known: awBidOf(c).amount,
      told: c.result?.after ?? false,
      tries: c.result?.tries ?? 0,
      triedAt: c.result?.triedAt ?? null,
    }));

/** A car's last three hours, and its last half hour: how often its highest bid is then read again. */
export const AW_LAST_HOURS_MS = 3 * 3_600_000;
const AW_LAST_HOURS_EVERY_MS = 10 * 60_000;
const AW_LAST_HALF_HOUR_MS = 30 * 60_000;
const AW_LAST_HALF_HOUR_EVERY_MS = 5 * 60_000;

/**
 * Whether the highest bid of a car on offer is to be read again at `now`, so that it follows the sale: every ten minutes in
 * its last three hours, every five in its last half hour; less often when so many `cars` close in these three hours that
 * reading them all would take more than half of the time. `asked`: when it was last asked for, whatever the answer told.
 */
export function awBidDue(k: Pick<AwClose, 'endsAt' | 'dataAt'>, cars: number, now: number, asked = 0): boolean {
  const left = Date.parse(k.endsAt) - now;
  if (!(left > 0 && left <= AW_LAST_HOURS_MS)) return false;
  const every = Math.max(left <= AW_LAST_HALF_HOUR_MS ? AW_LAST_HALF_HOUR_EVERY_MS : AW_LAST_HOURS_EVERY_MS, 2 * cars * AW_READ_MS);
  return now - Math.max(asked, k.dataAt === null ? 0 : Date.parse(k.dataAt)) >= every;
}

/** The cars whose highest bid is to be read again at `now`: those that close first, first. */
export function awBidsDue(store: Pick<Store, 'awClosing'>, now: number, asked: ReadonlyMap<number, number> = new Map()): AwClose[] {
  const cars = closing(store, now, now + AW_LAST_HOURS_MS);
  return cars.filter((k) => awBidDue(k, cars.length, now, asked.get(k.lot)));
}

/** The cars whose close is to be read at `now`: those about to close first, as they cannot wait, then those that closed. */
export function awClosesDue(store: Pick<Store, 'awClosing'>, now: number): { car: AwClose; when: AwSide }[] {
  const cars = closing(store, now - AW_AFTER_MAX_MS, now + AW_LAST_MINUTES_MS);
  const together = new Map<string, number>();
  for (const k of cars) together.set(k.endsAt, (together.get(k.endsAt) ?? 0) + 1);
  return cars
    .flatMap((car) => {
      const when = awCloseDue(car, together.get(car.endsAt) ?? 1, now);
      return when ? [{ car, when }] : [];
    })
    .sort((a, b) => Number(a.when === 'after') - Number(b.when === 'after') || a.car.endsAt.localeCompare(b.car.endsAt) || a.car.lot - b.car.lot);
}

/**
 * What an answer near or after a close tells of the highest bid: its amount, null for no bid at all; undefined when it
 * tells nothing: no vehicle, no amount, or less than the bid already known, as a highest bid only rises.
 */
export function awToldBid(data: Pick<AwData, 'highBid'> | null, known: number | null): number | null | undefined {
  if (data?.highBid === undefined) return undefined;
  return known !== null && (data.highBid ?? 0) < known ? undefined : data.highBid;
}

/** A late bid moves a close by minutes: further than this, the two times say something else. */
const AW_MOVED_MAX_MS = 3 * 3_600_000;

/**
 * The close a vehicle's data give at `now`, when it is later than the one known: a late bid moved it. Only looked at in
 * the last minutes before the known close, and after it: before that, the lists tell.
 */
export function awMovedClose(data: Pick<AwData, 'closesAt'>, endsAt: string | null, now: number): string | null {
  if (!data.closesAt || !endsAt) return null;
  const known = Date.parse(endsAt);
  const by = Date.parse(data.closesAt) - known;
  return by > 0 && by < AW_MOVED_MAX_MS && known - now <= AW_LAST_MINUTES_MS ? data.closesAt : null;
}

/**
 * What an answer that tells no last bid looks like, for the log: its parts, its three facts of the sale, and the names of the
 * fields it fills, in case the bid went to another one; never what these hold, nothing about anyone.
 */
export function awShape(answer: unknown): string {
  if (!isObj(answer)) return 'no JSON';
  const rep = parse(answer.reponce);
  if (!isObj(rep)) return `an answer without a vehicle (${typeof answer.reponce})`;
  const list = Array.isArray(rep.meta_data) ? rep.meta_data : [];
  const meta = list.find(isObj);
  if (!meta) return `${list.length} vehicles`;
  const fact = (k: string) => (k in meta ? JSON.stringify(num(meta[k]) ?? awTime(meta[k])) : 'missing');
  const bids = parse(answer.bids);
  const filled = Object.keys(meta).filter((k) => /^\w{1,40}$/.test(k) && meta[k] !== null && meta[k] !== '');
  return (
    `a vehicle, highest bid ${fact('max_bid_amount')}, bids ${fact('no_of_bids')}, close ${fact('bid_close_date')}, ` +
    `${isObj(bids) && Array.isArray(bids.records) ? bids.records.length : 'no'} bids listed, filled: ${filled.join(' ')}`
  );
}

/** How long a request is worth waiting for: the closes due wait behind it, so the site not answering must not hold them back for minutes. */
type Patience = Pick<RequestOptions, 'retries' | 'timeoutMs'>;
const LISTS: Patience = { retries: 2, timeoutMs: 20_000 };
/** A vehicle that does not answer is left for the next reading after one more try. */
const VEHICLE: Patience = { retries: 1, timeoutMs: 20_000 };
/** In its last minutes each second counts: the others first, then it comes round again. */
const LAST_MINUTES: Patience = { retries: 0, timeoutMs: 10_000 };

/** Reads every list: the vehicles on offer now and those to come. */
async function readLists(stopping: () => boolean): Promise<{ cars: AwListed[]; pages: number; complete: boolean }> {
  const cars = new Map<number, AwListed>();
  let pages = 0;
  let complete = true;
  for (const p of AW_PAGES) {
    const url = AW_BASE + p.path;
    const page = await getText(url, LISTS);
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
          ...LISTS,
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

type AwIds = Pick<AwDue, 'objectId' | 'auctionId'>;
/** Where the last reading asked for the vehicles' data (store.meta). */
const DATA_FROM = 'aw_data_from';

/** Where a vehicle's page says the vehicles' data are read from; null when it does not. */
async function dataResourceOf(store: Store, k: AwIds, patience: Patience): Promise<string | null> {
  const html = await getText(awPageOf(k), patience);
  const from = html.data ? readDataResource(html.data) : null;
  if (from) store.setMeta(DATA_FROM, from);
  return from;
}

/** Asks for a vehicle's data: the answer as it came, for readData. */
async function askData(from: string, k: AwIds, patience: Patience): Promise<unknown> {
  const answer = await getText(from, {
    method: 'POST',
    form: `object_id=${encodeURIComponent(k.objectId)}&auctionid=${encodeURIComponent(k.auctionId)}`,
    headers: { Referer: awPageOf(k), Accept: 'application/json' },
    ...patience,
  });
  return parse(answer.data);
}

/**
 * Keeps a vehicle's data, asked for at `at`: its close when a late bid moved it, and its bid as how its sale ended when it
 * is about to close, until a reading after the close says it.
 */
function keepData(store: Store, k: Pick<AwDue, 'lot' | 'endsAt'>, data: AwData, at: string): void {
  store.saveAwData(k.lot, data, at);
  const later = awMovedClose(data, k.endsAt, Date.parse(at));
  if (later && k.endsAt) store.moveAwClose(k.lot, k.endsAt, later, at);
  const ends = later ?? k.endsAt;
  const left = ends ? Date.parse(ends) - Date.parse(at) : Number.NaN;
  if (ends && left > 0 && left <= AW_LAST_MINUTES_MS && data.highBid !== undefined) store.saveAwResult(k.lot, ends, data.highBid, at, false);
}

/** After so many failures in a row on one side of the closes, that side is left for the next reading: the site is not answering there. */
const AW_FAILS = 3;
/** After so many closed cars in a row whose bid the site dropped, the others are not asked for: they count as told nothing. */
const AW_DROPPED = 5;
/** The same for an ordinary reading, which ends there: the next one comes half an hour later. */
const AW_READ_FAILS = 5;

/**
 * Reads the closes due, until none is (awClosesDue): each car's highest bid in its last minutes, then its last bid once
 * closed, the amount only. Al Wataneya publishes no result, and still has to approve that bid. At the closes seen, it
 * emptied the bids of its cars and dated their close a minute later: the bid of the last minutes then stays, and a few cars
 * are asked for, not all, in case it no longer does. A car whose request fails
 * is left for the next reading; one that fails after its close while others answer counts as told nothing. A site that
 * no longer answers for its closed cars does not hold back those about to close: each side stops, and waits, on its own.
 * `skip`: the sides left out this time.
 */
export async function readAwCloses(store: Store, o: Pick<AwOptions, 'now' | 'stopping'> & { skip?: AwSide[] } = {}): Promise<AwCloses> {
  const now = o.now ?? (() => new Date());
  const res: AwCloses = { before: 0, mute: 0, after: 0, bids: 0, noBids: 0, empty: 0, silent: 0, spared: 0, shape: null, moved: 0, failed: { before: 0, after: 0 }, stopped: null, down: { before: false, after: false } };
  const off = new Set<AwSide>(o.skip);
  /** Asked for in this reading: a car is not asked for twice on the same side of its close. */
  const asked = new Set<string>();
  const keyOf = (x: { car: AwClose; when: string }) => `${x.when} ${x.car.lot} ${x.car.endsAt}`;
  const next = () => awClosesDue(store, now().getTime()).find((x) => !off.has(x.when) && !asked.has(keyOf(x)));
  // The page of a closed vehicle may no longer say where its data are read from: first, where the last reading asked.
  let from = store.meta(DATA_FROM);
  let sure = false;
  const row: Record<AwSide, number> = { before: 0, after: 0 };
  let missed: AwClose[] = [];
  /** Closed cars in a row whose bid was known, and that the site answered without it. */
  let dropped = 0;
  /** The cars answered without a bid after their close, and when. */
  const none: { car: AwClose; at: string }[] = [];
  const settle = () => {
    // When the site drops the amounts of closed cars, an answer without one does not say that a car had no bid.
    const dropped = res.silent > 0 && res.bids === 0;
    for (const { car, at } of none.splice(0)) {
      if (dropped) store.awNotTold(car.lot, car.endsAt, at);
      else store.saveAwResult(car.lot, car.endsAt, null, at, true);
      if (dropped) res.silent += 1;
      else res.noBids += 1;
    }
    return res;
  };
  for (let due = next(); due && !(o.stopping?.() ?? false); due = next()) {
    const { car, when } = due;
    asked.add(keyOf(due));
    const at = now().toISOString();
    if (when === 'after' && dropped >= AW_DROPPED) {
      store.awNotTold(car.lot, car.endsAt, at);
      res.spared += 1;
      continue;
    }
    const patience = when === 'before' ? LAST_MINUTES : VEHICLE;
    let answer: unknown = null;
    try {
      if (from) answer = await askData(from, car, patience);
      if (!sure && !readData(answer)) {
        // No vehicle in the first answer: that address may be an old one. The car's page gives it, or that of a vehicle on offer.
        const open = store.awDue().find((k) => k.lot !== car.lot && k.endsAt !== null && k.endsAt > at);
        const fresh = (await dataResourceOf(store, car, patience)) ?? (open ? await dataResourceOf(store, open, patience) : null);
        if (fresh && fresh !== from) answer = await askData(fresh, car, patience);
        from = fresh ?? from;
        if (!from) throw new Error("no vehicle page names where the vehicles' data are read from");
      }
    } catch (err) {
      if (err instanceof Refused) {
        settle();
        throw err;
      }
      res.failed[when] += 1;
      if (when === 'after') missed.push(car);
      if (++row[when] >= AW_FAILS || !from) {
        off.add(when);
        res.stopped = (err as Error).message;
      }
      continue;
    }
    sure = true;
    row[when] = 0;
    for (const m of missed) store.awNotTold(m.lot, m.endsAt, at);
    missed = [];
    const data = readData(answer);
    const bid = awToldBid(data, car.known);
    // Once a car is closed, the site dates its close again as it empties its bid: only an answer that still gives the
    // amount says that a late bid moved the close.
    const later = data && (when === 'before' || typeof bid === 'number') ? awMovedClose(data, car.endsAt, Date.parse(at)) : null;
    if (when === 'after') dropped = data && bid === undefined && car.known !== null ? dropped + 1 : 0;
    if (bid === undefined) res.shape ??= awShape(answer);
    if (when === 'after') res.after += 1;
    else if (bid === undefined) res.mute += 1;
    else res.before += 1;
    if (when === 'before' || later) {
      // Still on offer: its data as at any other reading, but never an answer that lost its bid.
      if (data && bid !== undefined) keepData(store, car, data, at);
      else if (later) store.moveAwClose(car.lot, car.endsAt, later, at);
      if (later) res.moved += 1;
    } else if (bid === undefined) {
      store.awNotTold(car.lot, car.endsAt, at);
      if (data) res.silent += 1;
      else res.empty += 1;
    } else if (bid === null) {
      none.push({ car, at });
    } else {
      store.saveAwResult(car.lot, car.endsAt, bid, at, true);
      res.bids += 1;
    }
  }
  // The last ones asked for failed, after others answered: told nothing either.
  if (sure && !off.has('after')) for (const m of missed) store.awNotTold(m.lot, m.endsAt, now().toISOString());
  res.down = { before: row.before > 0, after: row.after > 0 };
  return settle();
}

/**
 * The cars whose data were read in the last minutes before their close, and whose sale has no bid kept: that bid is kept as
 * how it ended. The first closes read (December 2026) lost it, the site having dated them again. How many were.
 */
export function awKeepLastBids(store: Pick<Store, 'awShownCars' | 'saveAwResult'>, now: Date): number {
  let kept = 0;
  for (const { listed, data, dataAt, result } of store.awShownCars(new Date(now.getTime() - 14 * 24 * 3_600_000).toISOString())) {
    if (!data?.highBid || !data.closesAt || !dataAt || !listed.endsAt || result?.after || (result?.bid ?? null) !== null) continue;
    const left = Date.parse(data.closesAt) - Date.parse(dataAt);
    const sameSale = Math.abs(Date.parse(listed.endsAt) - Date.parse(data.closesAt)) < AW_SAME_SALE_MS;
    if (Date.parse(listed.endsAt) > now.getTime() || left <= 0 || left > AW_LAST_MINUTES_MS || !sameSale) continue;
    store.saveAwResult(listed.lot, listed.endsAt, data.highBid, dataAt, false);
    kept += 1;
  }
  return kept;
}

/** What a reading of the bids found (readAwBids). */
export interface AwBids {
  /** Cars read, those among them whose highest bid went up, and those whose answer told none. */
  read: number;
  up: number;
  mute: number;
  /** Requests that failed, and why the reading was given up, the site not answering. */
  failed: number;
  stopped: string | null;
}

/**
 * Reads again the highest bids that are due (awBidsDue), until none is: the amount only, never who made it. Between two
 * readings of the lists, so that a sale's bids are followed on the site in its last hours. The closes due come first, before
 * each car (`between`). `asked`: when each car was last asked for, kept by the caller from one reading to the next: one that
 * fails or tells nothing waits for its turn, as any other. `onUp`: called at each bid that went up.
 */
export async function readAwBids(
  store: Store,
  o: Pick<AwOptions, 'now' | 'stopping' | 'between' | 'say'> & { asked?: Map<number, number>; onUp?: () => void } = {},
): Promise<AwBids> {
  const now = o.now ?? (() => new Date());
  const stopping = o.stopping ?? (() => false);
  const asked = o.asked ?? new Map<number, number>();
  const res: AwBids = { read: 0, up: 0, mute: 0, failed: 0, stopped: null };
  const reports = { reports: 0 };
  let from = store.meta(DATA_FROM);
  let sure = false;
  let row = 0;
  const next = () => awBidsDue(store, now().getTime(), asked)[0];
  for (let car = next(); car && !stopping(); car = next()) {
    await o.between?.();
    if (stopping()) break;
    // Its close came meanwhile, or was just read with those due.
    if (Date.parse(car.endsAt) <= now().getTime() || store.awDataAtOf(car.lot) !== car.dataAt) continue;
    const at = now().toISOString();
    asked.set(car.lot, Date.parse(at));
    let answer: unknown = null;
    try {
      if (from) answer = await askData(from, car, VEHICLE);
      if (!sure && !readData(answer)) {
        // No vehicle in the first answer: that address may be an old one. The car's page gives it.
        const fresh = await dataResourceOf(store, car, VEHICLE);
        if (fresh && fresh !== from) answer = await askData(fresh, car, VEHICLE);
        from = fresh ?? from;
      }
    } catch (err) {
      if (err instanceof Refused) throw err;
      res.failed += 1;
      if (++row < AW_FAILS) continue;
      res.stopped = (err as Error).message;
      break;
    }
    sure = true;
    row = 0;
    res.read += 1;
    const data = readData(answer);
    const bid = awToldBid(data, car.known);
    // Never an answer that lost the bid it had.
    if (!data || bid === undefined) {
      res.mute += 1;
      continue;
    }
    keepData(store, car, data, at);
    if ((bid ?? 0) > (car.known ?? 0)) {
      res.up += 1;
      o.onUp?.();
    }
    await keepReport(store, car.lot, data, reports, () => now().toISOString(), o.say ?? (() => undefined)).catch((err: unknown) => {
      if (err instanceof Refused) throw err;
    });
  }
  return res;
}

/** Reads a vehicle's report, when its data name one that was not read yet. */
async function keepReport(store: Store, lot: number, data: AwData, res: Pick<AwPull, 'reports'>, iso: () => string, say: (msg: string) => void): Promise<void> {
  if (!data.report) return;
  const kept = store.awReportOf(lot);
  if (kept && kept.url === data.report && kept.reader >= AW_REPORT_READER_VERSION) return;
  if (data.generic) {
    store.saveAwReport(lot, data.report, null, 'generic', AW_REPORT_READER_VERSION, iso());
    return;
  }
  const pdf = await getBytes(data.report, { retries: 1 });
  const report = pdf.data ? await readTasjeel(pdf.data).catch(() => null) : null;
  store.saveAwReport(lot, data.report, report, pdf.data ? (report ? 'read' : 'none') : 'missing', AW_REPORT_READER_VERSION, iso());
  res.reports += 1;
  if (report) say(`wataneya: report of lot ${lot} read, ${report.items.length} remarks`);
}

/**
 * Reads Al Wataneya once: every list, then the data of the vehicles on offer that are new, changed or due, and the report
 * of each one that has one not read yet. The vehicles that close first come first, and the closes due before each one
 * (AwOptions.between). A vehicle whose request fails is left for the next reading, as are all the others when the site
 * does not answer several times in a row.
 */
export async function pullWataneya(store: Store, o: AwOptions = {}): Promise<AwPull> {
  const now = o.now ?? (() => new Date());
  const say = o.say ?? (() => undefined);
  const stopping = o.stopping ?? (() => false);
  const maxAgeH = o.maxAgeH ?? config.awMaxAgeH;
  const bidEveryMin = o.bidEveryMin ?? config.awBidEveryMin;
  const iso = () => now().toISOString();
  const res: AwPull = { pages: 0, listed: 0, added: 0, changed: 0, closed: 0, withdrawn: 0, read: 0, reports: 0, open: 0, left: 0, failed: 0, error: null, stopped: false, withBid: 0, complete: false };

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
  let unnamed = 0;
  let skipped = 0;
  /** Vehicles that did not answer, one after the other; and reports that did not. */
  let row = 0;
  let lost = 0;
  const failed = (err: unknown) => {
    if (err instanceof Refused) throw err;
    res.failed += 1;
    res.error = (err as Error).message;
  };
  for (const k of due) {
    if (stopping() || res.read >= limit) break;
    await o.between?.();
    if (stopping()) break;
    // A reading takes minutes: this vehicle may have closed since it began, or been read with the closes.
    if (Date.parse(k.endsAt ?? '') <= now().getTime() || store.awDataAtOf(k.lot) !== k.dataAt) {
      skipped += 1;
      continue;
    }
    let at = iso();
    let answer: unknown = null;
    try {
      resource ??= await dataResourceOf(store, k, VEHICLE);
      at = iso();
      if (resource) answer = await askData(resource, k, VEHICLE);
    } catch (err) {
      failed(err);
      res.stopped = ++row >= AW_READ_FAILS;
      if (res.stopped) break;
      continue;
    }
    row = 0;
    if (!resource) {
      if (++unnamed < 3) continue;
      throw new Error("no vehicle page names where the vehicles' data are read from");
    }
    res.read += 1;
    const data = readData(answer);
    if (!data) continue;
    keepData(store, k, data, at);
    try {
      // Another server keeps the reports: when it does not answer, they wait for the next reading, and the bids do not.
      if (lost < AW_FAILS) await keepReport(store, k.lot, data, res, iso, say);
    } catch (err) {
      failed(err);
      lost += 1;
    }
    if (res.read % 50 === 0) say(`wataneya: ${res.read} of ${due.length} vehicles read`);
  }
  res.left = Math.max(0, due.length - skipped - res.read);
  res.open = store.awOpenCount(iso());
  res.withBid = store.awWithBid(iso());
  return res;
}
