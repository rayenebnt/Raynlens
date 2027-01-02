import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { AQ_UNDER_WAY_MS, aqDayOf, aqOnBlock, aqSameCar, aqSeenAgain, aqStartOf, type AqCalendar, type AqCar, type AqDay, type AqRoom, type AqSale } from './alqaryah.ts';
import { cpOlder, cpSaleId, cpSeenAgain, type CpCalendar, type CpCar, type CpKnownDay, type CpRead } from './copart.ts';
import { GC_FEWEST, type GcCar, type GcSale } from './gulf.ts';
import { plBidRead, plId, plSeenAgain, type PlCar } from './plc.ts';
import { sighted, soldOnSite, type ResaleListing } from './resale.ts';
import { HISTORY_DAYS } from './compare.ts';
import type { BidUpdate, LotCore, LotDetail } from './normalize.ts';
import type { AwReport } from './awreport.ts';
import { dubaiAt, dubaiDay, type MhCar, type MhPull, type MhSale } from './marhaba.ts';
import type { MhRunRow } from './mhrun.ts';
import type { MhTurns } from './mhturns.ts';
import type { Cell, Report } from './report.ts';
import { eaViews, someOf } from './sight.ts';
import type { Sight } from './sight.ts';
import type { RawDetail, RawListItem } from './types.ts';
import type { AwData, AwListed, AwPull } from './wataneya.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- One row per lot, as it stands now.
CREATE TABLE IF NOT EXISTS lots (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'open',  -- open; closed: ended, final_price is its last price; withdrawn: gone before its end
  title TEXT NOT NULL,
  year INTEGER,
  make TEXT,
  model TEXT,
  trim TEXT,
  vin TEXT,
  odometer_km INTEGER,
  specs TEXT,                           -- gcc, imported or null
  flags TEXT NOT NULL DEFAULT '[]',     -- JSON: salvage, insurance_cancelled, wrong_odometer, accident
  price INTEGER,                        -- current bid, AED
  bids INTEGER NOT NULL DEFAULT 0,
  min_increment INTEGER,
  ends_at TEXT,                         -- UTC
  approved INTEGER,                     -- as the live channel sends it; its meaning is not documented
  url TEXT NOT NULL,
  image TEXT,
  detail TEXT,                          -- LotDetail, JSON
  list_raw TEXT,                        -- the list item as the site sent it
  detail_raw BLOB,                      -- the page data as the site sent it, gzip
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  detail_at TEXT,                       -- null: details to read (new lot, or its description changed)
  last_bid_at TEXT,
  closed_at TEXT,
  final_price INTEGER
);
CREATE INDEX IF NOT EXISTS lots_status ON lots(status, ends_at);

-- Every change the site made to a lot, field by field (bids are in their own table).
CREATE TABLE IF NOT EXISTS changes (
  lot_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  source TEXT NOT NULL,                 -- list, detail or live
  field TEXT NOT NULL,
  old TEXT,
  new TEXT
);
CREATE INDEX IF NOT EXISTS changes_lot ON changes(lot_id, at);

-- Every bid seen on the live channel. Nothing about the bidder is kept.
CREATE TABLE IF NOT EXISTS bids (
  lot_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  price INTEGER,
  bids INTEGER,
  ends_at TEXT,
  approved INTEGER
);
CREATE INDEX IF NOT EXISTS bids_lot ON bids(lot_id, at);

-- Used cars for sale on resale sites, as they stand now.
CREATE TABLE IF NOT EXISTS resale (
  source TEXT NOT NULL,                 -- cars24
  id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'listed', -- listed; gone: no longer on the site (sold or taken down)
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER,
  variant TEXT,
  fuel TEXT,
  km INTEGER,
  price INTEGER,                        -- asking price, AED
  price_before INTEGER,                 -- crossed-out price, when the site shows a reduction
  specs TEXT,
  city TEXT,
  site_status TEXT,
  url TEXT NOT NULL,
  image TEXT,
  raw TEXT,                             -- the listing as the site sent it
  posted_at TEXT,                       -- when the ad was published, for a site that says so
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  gone_at TEXT,
  PRIMARY KEY (source, id)
);

-- Every price a resale listing showed: price cuts, and how long cars take to sell.
CREATE TABLE IF NOT EXISTS resale_prices (source TEXT NOT NULL, id TEXT NOT NULL, at TEXT NOT NULL, price INTEGER);
CREATE INDEX IF NOT EXISTS resale_prices_id ON resale_prices(source, id, at);

-- Every status a resale listing showed, as the site writes it (Cars24: AVAILABLE, RESERVED, COMING_SOON): when a buyer
-- reserved it, and a reservation that fell through.
CREATE TABLE IF NOT EXISTS resale_statuses (source TEXT NOT NULL, id TEXT NOT NULL, at TEXT NOT NULL, status TEXT);
CREATE INDEX IF NOT EXISTS resale_statuses_id ON resale_statuses(source, id, at);

-- Every reading of a resale site.
CREATE TABLE IF NOT EXISTS resale_pulls (
  source TEXT NOT NULL,
  at TEXT NOT NULL,
  total INTEGER NOT NULL,
  added INTEGER NOT NULL,
  repriced INTEGER NOT NULL,
  gone INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  complete INTEGER NOT NULL DEFAULT 1   -- 0: the reading stopped early, and marked no listing gone
);

-- The inspection report of a lot (report.ts): its condition table only, read once from the PDF its page links to.
CREATE TABLE IF NOT EXISTS reports (
  lot_id INTEGER PRIMARY KEY,
  url TEXT NOT NULL,
  status TEXT NOT NULL,                 -- read; unknown: not a certificate the reader knows; missing: the link leads nowhere
  inspected_at TEXT,                    -- the day of the inspection
  items TEXT,                           -- ReportItem[], JSON
  cells BLOB,                           -- the table's cells, gzip: read again when the reader learns more
  reader INTEGER NOT NULL,
  read_at TEXT NOT NULL
);

-- Every reading of the full list.
CREATE TABLE IF NOT EXISTS pulls (
  at TEXT NOT NULL,
  total INTEGER NOT NULL,
  added INTEGER NOT NULL,
  changed INTEGER NOT NULL,
  moved INTEGER NOT NULL,
  closed INTEGER NOT NULL,
  withdrawn INTEGER NOT NULL,
  ms INTEGER NOT NULL
);

-- Marhaba Auctions (marhaba.ts): its live sales, and its cars, their own facts only (no VIN, nothing about anyone).
CREATE TABLE IF NOT EXISTS mh_sales (
  id INTEGER PRIMARY KEY,
  starts_at TEXT,                       -- UTC
  ends_at TEXT,
  branch TEXT,
  total INTEGER,                        -- cars the sale page counts
  runs TEXT NOT NULL DEFAULT '{}',      -- JSON: run order and yard of the first cars, by car
  first_seen_at TEXT NOT NULL,
  read_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mh_cars (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER,
  sale_day TEXT,                        -- Dubai day of its sale
  sold INTEGER NOT NULL DEFAULT 0,
  car TEXT NOT NULL,                    -- MhCar, JSON
  lastmod TEXT,                         -- the sitemap's date of the page when it was read
  first_seen_at TEXT NOT NULL,
  read_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  gone_at TEXT                          -- no longer on the site
);
CREATE INDEX IF NOT EXISTS mh_cars_day ON mh_cars(sale_day);
CREATE TABLE IF NOT EXISTS mh_pulls (
  at TEXT NOT NULL,
  sales INTEGER NOT NULL,
  listed INTEGER NOT NULL,
  read INTEGER NOT NULL,
  added INTEGER NOT NULL,
  changed INTEGER NOT NULL,
  gone INTEGER NOT NULL,
  upcoming INTEGER NOT NULL,
  ms INTEGER NOT NULL
);
-- The cars Marhaba's lists show (/vehicles, about 75 pages): the cars on offer, and the day of their sale. What else the
-- lists say of a car is kept in mh_cars, until its page is read (marhaba.ts, fileListed).
CREATE TABLE IF NOT EXISTS mh_list (
  id INTEGER PRIMARY KEY,
  permalink TEXT NOT NULL,
  sale_day TEXT,                        -- Dubai day of its sale, as the list gives it
  first_seen_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,                -- the last reading of the lists that showed it
  left_at TEXT                          -- the first full reading that no longer showed it
);
CREATE TABLE IF NOT EXISTS mh_list_reads (
  at TEXT NOT NULL,
  pages INTEGER NOT NULL,
  cars INTEGER NOT NULL,
  complete INTEGER NOT NULL,            -- 1 when every page was read
  ms INTEGER NOT NULL
);
-- The cars of a sale under way that waited for their turn, by the last whole reading of those lists (mhturns.ts).
CREATE TABLE IF NOT EXISTS mh_turns (
  sale INTEGER PRIMARY KEY,
  at TEXT NOT NULL,                     -- UTC: that reading
  waiting TEXT NOT NULL,                -- JSON: [car id, …]
  most INTEGER NOT NULL,                -- the most that waited at once
  turned INTEGER NOT NULL,              -- 1 once that word was seen to follow the turns of the cars
  moved_at TEXT NOT NULL                -- UTC: the last reading that showed others waiting than the one before
);
-- Al Wataneya Auctions (wataneya.ts): its vehicles, their own facts only (no chassis number, nothing about anyone).
CREATE TABLE IF NOT EXISTS aw_cars (
  lot INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'open',  -- open; closed: gone from the lists after its close; withdrawn: gone before it
  ends_at TEXT,                         -- UTC: when offers close
  listed TEXT NOT NULL,                 -- AwListed, JSON: as the lists show it
  data TEXT,                            -- AwData, JSON: its own data
  first_seen_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,                -- the last reading of the lists that showed it
  changed_at TEXT NOT NULL,
  data_at TEXT,                         -- null: its data to read (new, or the lists show a change)
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS aw_cars_status ON aw_cars(status, ends_at);
-- A vehicle's report (awreport.ts): the condition table of a Tasjeel report, read once; or what the link held instead.
CREATE TABLE IF NOT EXISTS aw_reports (
  lot INTEGER PRIMARY KEY,
  url TEXT NOT NULL,
  status TEXT NOT NULL,                 -- read; generic: a generic certificate (not read); none: no condition table; missing
  report TEXT,                          -- AwReport, JSON
  reader INTEGER NOT NULL,
  read_at TEXT NOT NULL
);
-- How each sale of a vehicle ended (wataneya.ts readAwCloses): its highest bid, the amount only. A vehicle that comes back
-- in a later sale has a row for each.
CREATE TABLE IF NOT EXISTS aw_results (
  lot INTEGER NOT NULL,
  ends_at TEXT NOT NULL,                -- UTC: when that sale closed
  bid INTEGER,                          -- AED; null: none
  read_at TEXT,                         -- UTC; null: not read, only asked for
  after INTEGER NOT NULL DEFAULT 0,     -- 1: read after the close, its last bid; 0: in the last minutes before it
  tries INTEGER NOT NULL DEFAULT 0,     -- readings after the close that told nothing
  tried_at TEXT,
  PRIMARY KEY (lot, ends_at)
);
CREATE TABLE IF NOT EXISTS aw_pulls (
  at TEXT NOT NULL,
  pages INTEGER NOT NULL,
  listed INTEGER NOT NULL,
  added INTEGER NOT NULL,
  changed INTEGER NOT NULL,
  closed INTEGER NOT NULL,
  withdrawn INTEGER NOT NULL,
  read INTEGER NOT NULL,
  reports INTEGER NOT NULL,
  complete INTEGER NOT NULL,
  ms INTEGER NOT NULL
);
-- Each sale a car was put in, by day, with its starting bid and pre-bid as last read before that sale.
CREATE TABLE IF NOT EXISTS mh_runs (
  car_id INTEGER NOT NULL,
  sale_day TEXT NOT NULL,
  sale_id INTEGER,
  start_bid REAL,
  prebid REAL,
  first_seen_at TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (car_id, sale_day)
);
-- Al Qaryah Auctions (alqaryah.ts): its cars as the extension read them on the pages opened there, their own facts only
-- (no VIN, nothing about anyone).
CREATE TABLE IF NOT EXISTS aq_cars (
  lot INTEGER PRIMARY KEY,
  sale_at TEXT,                         -- UTC: when its sale starts; null: not known
  car TEXT NOT NULL,                    -- AqCar, JSON
  first_seen_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  page_at TEXT                          -- the last time its own page was read
);
CREATE INDEX IF NOT EXISTS aq_cars_sale ON aq_cars(sale_at);
-- Each sale one of them was in, by its start, with its starting price as last read before that sale.
CREATE TABLE IF NOT EXISTS aq_runs (
  lot INTEGER NOT NULL,
  sale_at TEXT NOT NULL,
  start_bid INTEGER,
  PRIMARY KEY (lot, sale_at)
);
-- The sales its calendar announces (AqDay), one a day at most, as the extension last read it.
CREATE TABLE IF NOT EXISTS aq_days (
  day TEXT PRIMARY KEY,                 -- in the Emirates: YYYY-MM-DD
  place TEXT,
  time TEXT,                            -- HH:MM there; null: the calendar gives the day alone
  seen_at TEXT NOT NULL
);
-- PLC Auction (plc.ts): its cars at auction in the Emirates as the extension read them on the pages opened there, their own
-- facts only (no VIN, nothing about anyone).
CREATE TABLE IF NOT EXISTS pl_cars (
  id INTEGER PRIMARY KEY,               -- its number on the site (plId)
  ends_at TEXT,                         -- UTC: when its auction ends; null: not known
  car TEXT NOT NULL,                    -- PlCar, JSON
  first_seen_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  bid_at TEXT,                          -- the last time its bid was read
  page_at TEXT                          -- the last time its own page was read
);
CREATE INDEX IF NOT EXISTS pl_cars_end ON pl_cars(ends_at);
-- Copart (copart.ts): its cars in the Emirates as the extension read them on the pages opened there, their own facts only (no
-- VIN, nothing about anyone).
CREATE TABLE IF NOT EXISTS cp_cars (
  lot INTEGER PRIMARY KEY,
  sale_at TEXT,                         -- UTC: when its sale starts; null: not known
  car TEXT NOT NULL,                    -- CpCar, JSON
  first_seen_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  bid_at TEXT,                          -- the last time its bid was read
  page_at TEXT                          -- the last time its own page was read
);
CREATE INDEX IF NOT EXISTS cp_cars_sale ON cp_cars(sale_at);
-- The sales in the Emirates its calendar announces (CpKnownDay), as the extension last read it; and those of its cars it did not have.
CREATE TABLE IF NOT EXISTS cp_days (
  at TEXT PRIMARY KEY,                  -- UTC: when it starts
  place TEXT,
  yard INTEGER,                         -- the house's number of that place
  seen_at TEXT,                         -- UTC: when the calendar was last seen to have it; null: never
  off_at TEXT                           -- UTC: when it was last seen not to have it any more; null: not since
);
-- Gulf Cars Auction (gulf.ts): the sales its calendar announces.
CREATE TABLE IF NOT EXISTS gc_sales (
  id INTEGER PRIMARY KEY,               -- the house's number of it
  starts_at TEXT NOT NULL,              -- UTC
  branch TEXT,
  total INTEGER,                        -- the cars put in it, by the calendar
  first_seen_at TEXT NOT NULL,
  off_at TEXT,                          -- UTC: since when the calendar no longer has it; null: it does
  read_at TEXT                          -- UTC: when all its cars were last read; null: not since the calendar changed it
);
-- The cars of these sales, their own facts only (no VIN, no seller, nothing about anyone).
CREATE TABLE IF NOT EXISTS gc_cars (
  id INTEGER PRIMARY KEY,               -- the house's number of it
  sale INTEGER NOT NULL,                -- the sale it is in, or was in last
  car TEXT NOT NULL,                    -- GcCar, JSON, with the sales it came back from
  first_seen_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  gone_at TEXT,                         -- UTC: since when that sale's list no longer has it
  withdrawn INTEGER NOT NULL DEFAULT 0, -- 1: it left the list long before its turn; 2: a little before it, called early
  listed_at TEXT,                       -- UTC: when the house was last seen to offer it after its turn; null: not since
  left_at TEXT                          -- UTC: since when it no longer does, that sale being closed
);
CREATE INDEX IF NOT EXISTS gc_cars_sale ON gc_cars(sale);
-- What was seen of each car while its sale was held in the hall (../server/src/halls.ts): its run number on the block, when
-- it came up, since when its turn is over, the highest bid seen on it, the amount only, and the hall's light: green, the
-- highest bid wins. Nothing about anyone.
CREATE TABLE IF NOT EXISTS hall_cars (
  house TEXT NOT NULL,
  sale INTEGER NOT NULL,
  car INTEGER NOT NULL,
  run INTEGER,                          -- null: not seen on the block
  up TEXT,                              -- UTC
  done TEXT,                            -- UTC; null while it is on the block, or still to come
  bid INTEGER,                          -- AED: the last bid seen there; null when none was
  green INTEGER,                        -- 1: the hall's light was green; 0: it was not; null when nobody saw it
  green_bid INTEGER,                    -- AED: the highest bid as it turned green; null when that was not seen
  lane TEXT,                            -- the lane whose block it was on ("a"); null where the sale names none, or not seen there
  given INTEGER,                        -- the run number its house gives it, when it proved not to be its place; else null
  at TEXT NOT NULL,                     -- UTC: when one of these last changed
  PRIMARY KEY (house, sale, car)
);
CREATE INDEX IF NOT EXISTS hall_cars_at ON hall_cars(house, at);
-- The sales seen to end in the hall, or taken as over, before the end their house announced (../server/src/halls.ts).
-- Those seen to go on close to the end they were given, or past it: under way until then.
CREATE TABLE IF NOT EXISTS hall_ends (
  house TEXT NOT NULL,
  sale INTEGER NOT NULL,
  over TEXT NOT NULL,                   -- UTC
  PRIMARY KEY (house, sale)
);
-- The number of the live room of a sale, in the address of its page: a link with it leads straight to Al Qaryah's.
CREATE TABLE IF NOT EXISTS hall_rooms (
  house TEXT NOT NULL,
  sale INTEGER NOT NULL,
  room TEXT NOT NULL,
  PRIMARY KEY (house, sale)
);
-- What was seen in the photos of a car (sight.ts), by its key on the site ("681234", "mh-12345").
CREATE TABLE IF NOT EXISTS sights (
  car TEXT PRIMARY KEY,
  of TEXT NOT NULL,                     -- the photos asked for then, each by a short hash of its address, apart by spaces
  version INTEGER NOT NULL,             -- that of the instructions (sight.ts SIGHT_VERSION)
  sight TEXT,                           -- Sight, JSON; null: nothing could be told from them
  doubt INTEGER NOT NULL DEFAULT 0,     -- 1: seen burnt or stripped of its parts, once: looked at again before it is believed
  tries INTEGER NOT NULL DEFAULT 0,     -- how many times nothing could be told
  at TEXT NOT NULL                      -- UTC
);
-- The cars sent to be looked at together, for half the price, whose answers are still to come (../server/src/looker.ts).
CREATE TABLE IF NOT EXISTS sight_batches (
  id TEXT PRIMARY KEY,
  cars TEXT NOT NULL,                   -- JSON: each car's key and the photos sent, in the order of the answers' numbers
  at TEXT NOT NULL                      -- UTC
);
`;

/** What was seen in the photos of a car, and which ones (the table `sights`). */
export interface Sighting {
  of: string[];
  version: number;
  sight: Sight | null;
  doubt: boolean;
  tries: number;
  at: string;
}
/** A car sent to be looked at: its key on the site, the photos asked for (`of`), how many could be had (`photos`) and whether they are sharp. */
export interface SentToSee {
  car: string;
  of: string[];
  photos: number;
  sharp: boolean;
  /** For the second look. */
  again?: boolean;
}

export interface LotRow {
  id: number;
  status: string;
  title: string;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string | null;
  vin: string | null;
  odometer_km: number | null;
  specs: string | null;
  flags: string;
  price: number | null;
  bids: number;
  min_increment: number | null;
  ends_at: string | null;
  approved: number | null;
  url: string;
  image: string | null;
  detail: string | null;
  first_seen_at: string;
  last_seen_at: string;
  changed_at: string;
  detail_at: string | null;
  last_bid_at: string | null;
  closed_at: string | null;
  final_price: number | null;
}

/** A bid as recorded: the lot's price, its number of bids and its end right after it (UTC). */
export interface BidRow {
  lot_id: number;
  at: string;
  price: number | null;
  bids: number | null;
  ends_at: string | null;
}

/** A lot's end as a reading of the lists moved it (UTC). */
export interface EndChange {
  lot_id: number;
  at: string;
  old: string | null;
  new: string | null;
}

export interface ResalePull {
  total: number;
  added: number;
  /** Listings whose price changed. */
  repriced: number;
  /** Listings no longer on the site. */
  gone: number;
  /** False when the reading stopped early: it marked no listing gone. */
  complete: boolean;
}

interface ResaleRow {
  source: string;
  id: string;
  status: string;
  make: string;
  model: string;
  year: number | null;
  variant: string | null;
  fuel: string | null;
  km: number | null;
  price: number | null;
  price_before: number | null;
  specs: string | null;
  city: string | null;
  site_status: string | null;
  url: string;
  image: string | null;
  posted_at: string | null;
  last_seen_at: string;
  changed_at: string;
  gone_at: string | null;
}

/**
 * Resale rows as the rest of the collector reads them; a listing that left the site carries the moment it was found gone,
 * and the last moment it was still there: it left in between.
 */
function toListings(rows: ResaleRow[]): ResaleListing[] {
  return rows.map((r) => ({
    source: r.source as ResaleListing['source'],
    id: r.id,
    make: r.make,
    model: r.model,
    year: r.year,
    variant: r.variant,
    fuel: r.fuel,
    km: r.km,
    price: r.price,
    priceBefore: r.price_before,
    specs: r.specs as ResaleListing['specs'],
    city: r.city,
    siteStatus: r.site_status,
    url: r.url,
    image: r.image,
    ...(r.posted_at ? { posted: r.posted_at } : {}),
    ...(r.status === 'gone' ? { goneAt: r.gone_at } : {}),
    ...(r.status === 'gone' || sighted(r) ? { seenAt: r.last_seen_at } : {}),
  }));
}

export interface PullResult {
  total: number;
  /** New lots. */
  added: number;
  /** Lots whose description changed (title, year, odometer, specs, flags, end, photo). */
  changed: number;
  /** Lots whose price or number of bids moved since the last reading. */
  moved: number;
  closed: number;
  withdrawn: number;
}

/** List fields compared from one reading to the next. Those marked `describes` send the lot back for a new reading of its details. */
const LIST_FIELDS: { col: keyof LotRow; get: (c: LotCore) => string | number | null; describes: boolean; bid?: boolean }[] = [
  { col: 'title', get: (c) => c.title, describes: true },
  { col: 'year', get: (c) => c.year, describes: true },
  { col: 'odometer_km', get: (c) => c.odometerKm, describes: true },
  { col: 'specs', get: (c) => c.specs, describes: true },
  { col: 'flags', get: (c) => JSON.stringify(c.flags), describes: true },
  { col: 'image', get: (c) => c.image, describes: true },
  { col: 'ends_at', get: (c) => c.endsAt, describes: false },
  { col: 'min_increment', get: (c) => c.minIncrement, describes: false },
  { col: 'price', get: (c) => c.price, describes: false, bid: true },
  { col: 'bids', get: (c) => c.bids, describes: false, bid: true },
];

/** Detail fields whose changes are written down (photos are compared by their number; terms through the fees read in them). */
const DETAIL_FIELDS: (keyof LotDetail)[] = [
  'make', 'model', 'trim', 'vin', 'bodyType', 'fuel', 'transmission', 'exteriorColor', 'interiorColor', 'doors', 'seats', 'keys', 'origin',
  'notes', 'options', 'defects', 'conditions', 'otherHighlights', 'otherSpecs', 'vat', 'depositPercent', 'depositMin', 'depositMax', 'yard',
  'inspectionReport', 'fees',
];

/** A lot's columns, without what the site sent as it was (list_raw, detail_raw): those are read only to read them again. */
const LOT_COLUMNS = `id, status, title, year, make, model, trim, vin, odometer_km, specs, flags, price, bids, min_increment, ends_at, approved,
  url, image, detail, first_seen_at, last_seen_at, changed_at, detail_at, last_bid_at, closed_at, final_price`;

/** How often a car's own page confirmed the sale a list had given it, or not: { right, wrong } (keepAqCars). */
const AQ_LISTS = 'aq.lists';
/** The page of a car stays open while it is looked at, and is read again and again: noted once an hour. */
const AQ_PAGE_MS = 3_600_000;
/** The earlier sales of a car of Gulf Cars Auction kept, at most; and when its calendar was last read. */
const GC_BEFORE = 8;
/** Its hall may call a car before its place, among its last ones above all: one gone while fewer than so many others were to come before it is
 *  taken as having had its turn. */
const GC_EARLY = 10;
const GC_READ = 'gc.read';
/** When Copart's calendar was last read whole, and how close to its hour it was seen to have a sale: at first, a day. */
const CP_CALENDAR = 'cp.calendar';
const CP_NEAR_MS = 86_400_000;
/** What it said of a sale is kept as long as the site shows its cars, and more. */
const CP_DAYS_MS = 40 * 86_400_000;
/** When all the cars it offers were last read. */
const GC_OFFERED = 'gc.offered';

const text = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v));

/** What the store knows of a Marhaba car, to tell which pages to read again. */
export interface MhKnown {
  lastmod: string | null;
  readAt: string;
  saleId: number | null;
  saleDay: string | null;
  saleTime: string | null;
  sold: boolean;
  gone: boolean;
  /** Known by the lists alone, its page never read. */
  listed: boolean;
  /** Sold in an earlier sale, and on sale again: its page is never opened again (MhCar again). */
  again: boolean;
  /** What put it in its sale, and when, when its page did not (MhCar filed). */
  filed: MhCar['filed'] | null;
  /** It stands in Marhaba's yard in Oman (MhCar oman). */
  oman: boolean;
  /** One photo of it at most, or no mileage, or no body: Marhaba is still filling in its page. */
  bare: boolean;
}

/** A car as Marhaba's lists showed it at their last reading. */
export interface MhOnList {
  permalink: string;
  saleDay: string | null;
  seenAt: string;
}

/** A sale a Marhaba car was put in. */
export interface MhRun {
  saleDay: string;
  saleId: number | null;
  startBid: number | null;
  prebid: number | null;
  /** It was sold there, by its page; and put back on sale since (marhaba.ts soldThere). */
  sold?: true;
}

/** A Marhaba car as the site may show it: when its page was read, left the site, and when it left Marhaba's lists; and when
 *  they last showed it. */
export type MhShownCar = MhCar & { readAt: string; goneAt: string | null; leftAt: string | null; listedAt: string | null };
/**
 * What was seen of a car while its sale was held in the hall: its run number on the block and when it came up (null when it
 * was not seen there), and since when its turn is over: sold, not sold or withdrawn, nothing says which. Null while it is on
 * the block or still to come. UTC. `bid`: the last bid seen on it there (AED), the amount only; null when none was.
 */
export interface HallCar {
  sale: number;
  car: number;
  run: number | null;
  up: string | null;
  done: string | null;
  bid: number | null;
  /** The hall's light, green or not, null when nobody saw it; and the highest bid as it turned green, null when not seen. */
  green: boolean | null;
  greenBid: number | null;
  /** Of a sale on several lanes at once, the one whose block it was on ("a"). Null when the sale names none, or nobody saw it. */
  lane: string | null;
  /** The run number its house gives it, when it proved not to be its place (view.ts HallSale.given). */
  given?: number | null;
}

/** A sale as kept: as its page gave it last, and its run list's path and rows when one was read. */
export type MhSaleKept = MhSale & { readAt: string; runList: string | null; runRows: MhRunRow[] };

/** A sale of Gulf Cars Auction as kept: since when its calendar no longer has it, and when all its cars were last read, null when that was
 *  before the calendar changed it (UTC). `few`: it has too few cars to be a real one (gulf.ts GC_FEWEST). `off`: it is not shown, being such a
 *  one, or taken off: the calendar no longer has it and none of its cars had its turn. */
export type GcSaleKept = GcSale & { offAt: string | null; readAt: string | null; off: boolean; few: boolean };
/** An earlier sale of one of its cars, which came back from it. */
export interface GcRun {
  sale: number;
  at: string;
  start: number | null;
}
/** A car of one of its sales as kept: the sale it is in, the earlier ones, and since when that sale's list no longer has it (UTC): its turn is
 *  over, or it was `withdrawn` before it. */
export type GcKept = GcCar & { sale: GcSaleKept; before: GcRun[]; changedAt: string; goneAt: string | null; withdrawn: boolean } & GcSince;
/** What its house did with it once its turn was over (UTC): when it was last seen to offer it again, and since when it no longer does. */
export interface GcSince {
  listedAt: string | null;
  leftAt: string | null;
}
/** A car that had its turn in the hall of one of its sales, since `goneAt` (UTC). */
export type GcPast = { id: number; lot: string; sale: number; goneAt: string } & GcSince;
/** What a reading of the cars of one of its sales changed: how many are new, are not what they were, had their turn, were withdrawn. */
export type GcChanges = Record<'added' | 'changed' | 'over' | 'withdrawn', number>;

/** A car of Al Qaryah as kept: its facts, and when its own page was last read. */
export type AqKept = AqCar & { pageAt: string | null };
/** A sale one of them was in. */
export interface AqRun {
  at: string;
  start: number | null;
}

/** A car of PLC Auction as kept: its facts, when its bid was last read, and when its own page was. */
export type PlKept = PlCar & { bidAt: string | null; pageAt: string | null };
/** The same for a car of Copart. */
export type CpKept = CpCar & { bidAt: string | null; pageAt: string | null; datedAt: string };

/** An Al Wataneya vehicle on offer, to tell whether its data are due. */
export interface AwDue {
  lot: number;
  objectId: string;
  auctionId: string;
  endsAt: string | null;
  dataAt: string | null;
  /** In the "upcoming" tab: no bid can come yet. */
  upcoming: boolean;
  /** What tells a car, the only kind the site shows (wataneya.ts isAwCar), from its list and its data. */
  make: string | null;
  model: string | null;
  body: string | null;
  buyerFee: number | null;
}

/** An Al Wataneya vehicle as the site may show it: as listed, its data and report, and whether its offers closed. */
export interface AwShownCar {
  listed: AwListed;
  data: AwData | null;
  report: AwReport | null;
  status: 'open' | 'closed';
  /** When its lists last showed it. */
  seenAt: string;
  /** When its data were read. */
  dataAt: string | null;
  /** When it left the lists after its close. */
  closedAt: string | null;
  /** How this sale ended, once read. */
  result: AwResult | null;
}

/** How an Al Wataneya vehicle's sale ended: its highest bid, the amount only. Al Wataneya still has to approve it. */
export interface AwResult {
  /** AED; null when it had none. */
  bid: number | null;
  /** When it was read; null when it never was, only asked for. */
  readAt: string | null;
  /** Read after the close: its last bid. Else in the last minutes before it: its last bid is that much or more. */
  after: boolean;
  /** The readings after the close that told nothing, and when the last one was. */
  tries: number;
  triedAt: string | null;
}

/** An Al Wataneya vehicle's sale that ended with a bid (awEnded). */
export type AwEnded = Pick<AwShownCar, 'listed' | 'data' | 'report'> & { endsAt: string; bid: number; after: boolean };

export type Store = ReturnType<typeof openStore>;

/** An Al Wataneya vehicle that leaves the lists this shortly before its close was not withdrawn: the lists drop it a little early. */
const AW_LEFT_EARLY_MS = 10 * 60_000;
/** Two closes of an Al Wataneya vehicle closer than this are one sale's: a late bid moves it by minutes; it comes back days later. */
export const AW_SAME_CLOSE_MS = 3 * 3_600_000;
/** What awShownOf reads: an Al Wataneya vehicle, its report, and how its present sale ended. */
const AW_SHOWN = `c.listed, c.data, c.status, c.ends_at, c.seen_at, c.data_at, c.closed_at, r.report,
  s.bid AS end_bid, s.read_at AS end_read_at, s.after AS end_after, s.tries AS end_tries, s.tried_at AS end_tried_at FROM aw_cars c
  LEFT JOIN aw_reports r ON r.lot = c.lot AND r.status = 'read' LEFT JOIN aw_results s ON s.lot = c.lot AND s.ends_at = c.ends_at`;
interface AwShownRow {
  listed: string;
  data: string | null;
  status: string;
  ends_at: string;
  seen_at: string;
  data_at: string | null;
  closed_at: string | null;
  report: string | null;
  end_bid: number | null;
  end_read_at: string | null;
  end_after: number | null;
  end_tries: number | null;
  end_tried_at: string | null;
}
const awShownOf = (r: AwShownRow): AwShownCar => ({
  listed: JSON.parse(r.listed) as AwListed,
  data: r.data ? (JSON.parse(r.data) as AwData) : null,
  report: r.report ? (JSON.parse(r.report) as AwReport) : null,
  status: r.status === 'closed' ? 'closed' : 'open',
  seenAt: r.seen_at,
  dataAt: r.data_at,
  closedAt: r.closed_at,
  result: r.end_tries === null ? null : { bid: r.end_bid, readAt: r.end_read_at, after: r.end_after === 1, tries: r.end_tries, triedAt: r.end_tried_at },
});

export function openStore(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // The journal gives its room back to the disk once written into the database, but for the last 16 MB.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA journal_size_limit = 16777216;');
  db.exec(SCHEMA);
  // Columns added to a table after its first version.
  const addColumn = (table: string, column: string, type: string) => {
    const has = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === column);
    if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };
  addColumn('mh_pulls', 'held', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('resale_pulls', 'complete', 'INTEGER NOT NULL DEFAULT 1');
  addColumn('resale', 'posted_at', 'TEXT');
  addColumn('mh_pulls', 'rerun', 'INTEGER NOT NULL DEFAULT 0');
  // A sale's run list (mhrun.ts): the PDF's path on Marhaba's file server, its rows (run number and the car's facts, no
  // VIN) as JSON, and when it was read.
  addColumn('mh_sales', 'run_list', 'TEXT');
  addColumn('mh_sales', 'run_rows', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('mh_sales', 'run_list_at', 'TEXT');
  // Where a sale is held (1: in Oman, its prices in rials), as its page says; and the currency its run list is priced in.
  addColumn('mh_sales', 'abroad', 'INTEGER');
  addColumn('mh_sales', 'run_list_currency', 'TEXT');
  // Since when Marhaba has taken the sale off (mhoff.ts).
  addColumn('mh_sales', 'off_at', 'TEXT');
  addColumn('hall_cars', 'bid', 'INTEGER');
  addColumn('hall_cars', 'green', 'INTEGER');
  addColumn('hall_cars', 'green_bid', 'INTEGER');
  addColumn('hall_cars', 'lane', 'TEXT');
  addColumn('hall_cars', 'given', 'INTEGER');
  addColumn('mh_runs', 'sold', 'INTEGER');
  // When the sale of a car of Copart was last read: a page may show the car and not say it. Before that was kept: when the car was.
  addColumn('cp_cars', 'dated_at', 'TEXT');
  // Its last move to the sale of another day, for those read before their moves were kept.
  db.exec(`UPDATE cp_cars SET car = json_set(car, '$.moved', json_array(json_object('from', json_extract(car, '$.before[#-1]'), 'at', changed_at)))
    WHERE json_extract(car, '$.before[#-1]') IS NOT NULL AND json_extract(car, '$.moved') IS NULL`);
  addColumn('gc_cars', 'listed_at', 'TEXT');
  addColumn('gc_cars', 'left_at', 'TEXT');
  // The cars said withdrawn before GC_EARLY was looked at.
  db.exec(`UPDATE gc_cars SET withdrawn = 2 WHERE withdrawn = 1 AND gone_at >= (SELECT starts_at FROM gc_sales s WHERE s.id = sale) AND ${GC_EARLY} >
    (SELECT COUNT(*) FROM gc_cars x WHERE x.sale = gc_cars.sale AND json_extract(x.car, '$.run') < json_extract(gc_cars.car, '$.run') AND (x.gone_at IS NULL OR x.gone_at > gc_cars.gone_at))`);
  // Each Marhaba car's sale as its page gave it last, for the cars read before their passes were kept.
  db.exec(`INSERT OR IGNORE INTO mh_runs (car_id, sale_day, sale_id, start_bid, prebid, first_seen_at, read_at)
    SELECT id, sale_day, sale_id, json_extract(car, '$.startBid'), json_extract(car, '$.prebid'), first_seen_at, read_at
    FROM mh_cars WHERE sale_day IS NOT NULL`);
  // The sales from before that was kept: in Oman when the bids of most of their cars go up by 50, the step in rials (500 in
  // dirhams). Those whose page was never read, known by their cars only, are noted too: the prices their cars had are not
  // told as dirhams.
  const inRials = (least: number) => `SELECT r.sale_id FROM mh_runs r JOIN mh_cars c ON c.id = r.car_id WHERE r.sale_id > 0
    GROUP BY r.sale_id HAVING COUNT(*) >= ${least} AND AVG(COALESCE(json_extract(c.car, '$.step'), 0) = 50) > 0.5`;
  db.exec(`UPDATE mh_sales SET abroad = 1 WHERE abroad IS NULL AND run_list_currency IS NULL AND run_rows = '[]' AND id IN (${inRials(5)});
    INSERT OR IGNORE INTO mh_sales (id, abroad, first_seen_at, read_at)
    SELECT sale_id, 1, MIN(first_seen_at), MAX(read_at) FROM mh_runs WHERE sale_id IN (${inRials(1)}) GROUP BY sale_id`);
  // Whether a Marhaba car stands in its yard in Oman (1): the site leaves it out. Of those from before that was kept, the step of the bids
  // tells it, or the yard the page of a sale named.
  addColumn('mh_cars', 'oman', 'INTEGER');
  db.exec(`UPDATE mh_cars SET oman = 1 WHERE oman IS NULL AND (json_extract(car, '$.step') = 50
    OR id IN (SELECT CAST(y.key AS INTEGER) FROM mh_sales, json_each(mh_sales.runs) y WHERE json_extract(y.value, '$.yard') LIKE '%oman%'))`);

  // Values compare with cars for sale in the UAE only. A short trial read CarSwitch's Saudi site (December 2026): its
  // listings go, with their prices, statuses and readings, so that none ever counts as a car of the UAE.
  for (const table of ['resale', 'resale_prices', 'resale_statuses', 'resale_pulls']) {
    db.exec(`DELETE FROM ${table} WHERE source = 'carswitch_ksa'`);
  }

  // The status of each resale listing read before their statuses were kept: as it was when it was last seen.
  db.exec(`INSERT INTO resale_statuses (source, id, at, status)
    SELECT r.source, r.id, r.last_seen_at, r.site_status FROM resale r
    WHERE NOT EXISTS (SELECT 1 FROM resale_statuses s WHERE s.source = r.source AND s.id = r.id)`);

  /** The reports read, as last given (reports()). */
  let reportsKept = new Map<number, { version: string; report: Report }>();

  const q = {
    getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
    setMeta: db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
    getLot: db.prepare(`SELECT ${LOT_COLUMNS} FROM lots WHERE id = ?`),
    insertLot: db.prepare(`INSERT INTO lots (id, status, title, year, odometer_km, specs, flags, price, bids, min_increment, ends_at, url, image,
      list_raw, first_seen_at, last_seen_at, changed_at) VALUES (?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    change: db.prepare('INSERT INTO changes (lot_id, at, source, field, old, new) VALUES (?, ?, ?, ?, ?, ?)'),
    openIds: db.prepare(`SELECT id, ends_at, price FROM lots WHERE status = 'open'`),
    close: db.prepare('UPDATE lots SET status = ?, closed_at = ?, final_price = ?, changed_at = ? WHERE id = ?'),
    due: db.prepare(`SELECT id FROM lots WHERE status = 'open' AND (detail_at IS NULL OR detail_at < ?)
      ORDER BY detail_at IS NOT NULL, ends_at LIMIT ?`),
    saveDetail: db.prepare(`UPDATE lots SET make = ?, model = ?, trim = ?, vin = ?, detail = ?, detail_raw = ?, detail_at = ? WHERE id = ?`),
    keptPages: db.prepare('SELECT id, detail_raw FROM lots WHERE detail_raw IS NOT NULL'),
    rereadDetail: db.prepare('UPDATE lots SET make = ?, model = ?, trim = ?, vin = ?, detail = ? WHERE id = ?'),
    heavyLots: db.prepare(`SELECT id, image, detail FROM lots WHERE status IN ('closed', 'withdrawn') AND closed_at < ?
      AND (list_raw IS NOT NULL OR detail_raw IS NOT NULL) LIMIT ?`),
    lightenLot: db.prepare('UPDATE lots SET detail = ?, detail_raw = NULL, list_raw = NULL, detail_at = NULL WHERE id = ?'),
    detailSeen: db.prepare('UPDATE lots SET detail_at = ? WHERE id = ?'),
    bid: db.prepare('INSERT INTO bids (lot_id, at, price, bids, ends_at, approved) VALUES (?, ?, ?, ?, ?, ?)'),
    applyBid: db.prepare(`UPDATE lots SET price = coalesce(?, price), bids = coalesce(?, bids), ends_at = coalesce(?, ends_at),
      approved = coalesce(?, approved), last_bid_at = ?, changed_at = ?,
      status = 'open', closed_at = NULL, final_price = NULL WHERE id = ?`),
    pull: db.prepare('INSERT INTO pulls (at, total, added, changed, moved, closed, withdrawn, ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    getResale: db.prepare('SELECT * FROM resale WHERE source = ? AND id = ?'),
    insertResale: db.prepare(`INSERT INTO resale (source, id, status, make, model, year, variant, fuel, km, price, price_before, specs, city,
      site_status, url, image, raw, posted_at, first_seen_at, last_seen_at, changed_at)
      VALUES (?, ?, 'listed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateResale: db.prepare(`UPDATE resale SET status = 'listed', gone_at = NULL, make = ?, model = ?, year = ?, variant = ?, fuel = ?, km = ?,
      price = ?, price_before = ?, specs = ?, city = ?, site_status = ?, url = ?, image = ?, raw = ?, posted_at = ?, last_seen_at = ?, changed_at = ?
      WHERE source = ? AND id = ?`),
    resalePrice: db.prepare('INSERT INTO resale_prices (source, id, at, price) VALUES (?, ?, ?, ?)'),
    resaleStatus: db.prepare('INSERT INTO resale_statuses (source, id, at, status) VALUES (?, ?, ?, ?)'),
    listedIds: db.prepare(`SELECT id, last_seen_at FROM resale WHERE source = ? AND status = 'listed'`),
    lastResalePullOf: db.prepare('SELECT max(at) AS at FROM resale_pulls WHERE source = ? AND complete = 1'),
    resaleGone: db.prepare(`UPDATE resale SET status = 'gone', gone_at = ?, changed_at = ? WHERE source = ? AND id = ?`),
    resaleSold: db.prepare(`UPDATE resale SET status = 'gone', gone_at = ?, changed_at = ?, site_status = ? WHERE source = ? AND id = ?`),
    resalePull: db.prepare('INSERT INTO resale_pulls (source, at, total, added, repriced, gone, ms, complete) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    // Open lots whose page links to a report not read yet (or another one than the one read).
    reportsDue: db.prepare(`SELECT l.id, json_extract(l.detail, '$.inspectionReport') AS url FROM lots l LEFT JOIN reports r ON r.lot_id = l.id
      WHERE l.status = 'open' AND json_extract(l.detail, '$.inspectionReport') IS NOT NULL
        AND (r.lot_id IS NULL OR r.url <> json_extract(l.detail, '$.inspectionReport'))
      ORDER BY l.ends_at LIMIT ?`),
    saveReport: db.prepare(`INSERT INTO reports (lot_id, url, status, inspected_at, items, cells, reader, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(lot_id) DO UPDATE SET url = excluded.url, status = excluded.status, inspected_at = excluded.inspected_at,
        items = excluded.items, cells = excluded.cells, reader = excluded.reader, read_at = excluded.read_at`),
    keptReports: db.prepare('SELECT lot_id, cells FROM reports WHERE cells IS NOT NULL AND reader < ?'),
    rereadReport: db.prepare('UPDATE reports SET status = ?, inspected_at = ?, items = ?, reader = ? WHERE lot_id = ?'),
    reportVersions: db.prepare(`SELECT lot_id, read_at || ' ' || reader AS version FROM reports WHERE status = 'read'`),
    report: db.prepare('SELECT inspected_at, items FROM reports WHERE lot_id = ?'),
    saveMhSale: db.prepare(`INSERT INTO mh_sales (id, starts_at, ends_at, branch, total, runs, abroad, first_seen_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET starts_at = excluded.starts_at, ends_at = excluded.ends_at, branch = excluded.branch, total = excluded.total,
        runs = excluded.runs, abroad = COALESCE(excluded.abroad, abroad), read_at = excluded.read_at`),
    saveMhPlace: db.prepare('UPDATE mh_sales SET branch = ? WHERE id = ? AND branch IS NULL'),
    mhDays: db.prepare('SELECT id, starts_at FROM mh_sales WHERE starts_at IS NOT NULL AND off_at IS NULL AND abroad IS NOT 1 ORDER BY id'),
    // One whose run list gave its currency is held where that says.
    saveMhAbroad: db.prepare('UPDATE mh_sales SET abroad = ?1 WHERE id = ?2 AND abroad IS NOT ?1 AND run_list_currency IS NULL'),
    mhPriced: db.prepare(`SELECT COUNT(*) AS cars, COALESCE(SUM(COALESCE(json_extract(car, '$.step'), 0) = 50), 0) AS rials FROM mh_cars WHERE sale_id = ? AND sale_day = ?`),
    saveMhOff: db.prepare('UPDATE mh_sales SET off_at = ?1 WHERE id = ?2 AND (off_at IS NULL) = (?1 IS NOT NULL)'),
    mhHeld: db.prepare(`SELECT 1 FROM hall_cars WHERE house = 'mh' AND sale = ?1 AND up IS NOT NULL UNION ALL SELECT 1 FROM mh_turns WHERE sale = ?1 AND turned = 1
      UNION ALL SELECT 1 FROM hall_ends WHERE house = 'mh' AND sale = ?1 UNION ALL SELECT 1 FROM mh_cars WHERE sale_id = ?1 AND sale_day = ?2 AND sold = 1 LIMIT 1`),
    copyMhSale: db.prepare(`INSERT OR REPLACE INTO mh_sales (id, starts_at, ends_at, branch, total, runs, abroad, first_seen_at, read_at, run_list, run_rows, run_list_at, run_list_currency)
      SELECT ?, starts_at, ends_at, branch, total, runs, abroad, first_seen_at, read_at, run_list, run_rows, run_list_at, run_list_currency FROM mh_sales WHERE id = ?`),
    freeMhSale: db.prepare(`UPDATE mh_sales SET run_list = NULL, run_rows = '[]', run_list_at = NULL, run_list_currency = NULL WHERE id = ?`),
    mhCarsOfDay: db.prepare('SELECT id, car FROM mh_cars WHERE sale_id = ? AND sale_day = ?'),
    mhCarUnder: db.prepare('UPDATE mh_cars SET sale_id = ?, car = ? WHERE id = ?'),
    mhRunsUnder: db.prepare('UPDATE mh_runs SET sale_id = ? WHERE sale_id = ? AND sale_day = ?'),
    dropMhRuns: db.prepare('DELETE FROM mh_runs WHERE sale_id = ? AND sale_day = ?'),
    mhSeenUnder: [
      `UPDATE hall_cars SET sale = ? WHERE house = 'mh' AND sale = ?`, `UPDATE hall_ends SET sale = ? WHERE house = 'mh' AND sale = ?`,
      `UPDATE hall_rooms SET sale = ? WHERE house = 'mh' AND sale = ?`, 'UPDATE mh_turns SET sale = ? WHERE sale = ?',
    ].map((sql) => db.prepare(sql)),
    dropMhSeen: [
      `DELETE FROM hall_cars WHERE house = 'mh' AND sale = ?`, `DELETE FROM hall_ends WHERE house = 'mh' AND sale = ?`, `DELETE FROM hall_rooms WHERE house = 'mh' AND sale = ?`,
      'DELETE FROM mh_turns WHERE sale = ?',
    ].map((sql) => db.prepare(sql)),
    mhSales: db.prepare('SELECT id, starts_at, ends_at, branch, total, runs, abroad, off_at, read_at, run_list, run_rows, run_list_currency FROM mh_sales ORDER BY starts_at, id'),
    saveMhRunList: db.prepare('UPDATE mh_sales SET run_list = ?, run_rows = ?, run_list_currency = ?, run_list_at = ? WHERE id = ?'),
    mhKnown: db.prepare(
      `SELECT id, lastmod, read_at, sale_id, sale_day, json_extract(car, '$.saleTime') AS sale_time, sold, gone_at, json_extract(car, '$.listed') AS listed,
        json_extract(car, '$.again') AS again, json_extract(car, '$.filed.by') AS filed_by, json_extract(car, '$.filed.at') AS filed_at, oman,
        json_extract(car, '$.photos[1]') IS NULL OR json_extract(car, '$.odometer') IS NULL OR json_extract(car, '$.body') IS NULL AS bare FROM mh_cars`,
    ),
    saveMhOman: db.prepare('UPDATE mh_cars SET oman = ?1 WHERE id = ?2 AND oman IS NOT ?1'),
    mhInOman: db.prepare('SELECT 1 FROM mh_cars WHERE id = ? AND oman = 1'),
    getMhCar: db.prepare('SELECT car, changed_at, gone_at FROM mh_cars WHERE id = ?'),
    insertMhCar: db.prepare(`INSERT INTO mh_cars (id, sale_id, sale_day, sold, car, lastmod, first_seen_at, read_at, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateMhCar: db.prepare(`UPDATE mh_cars SET sale_id = ?, sale_day = ?, sold = ?, car = ?, lastmod = ?, read_at = ?, changed_at = ?, gone_at = NULL WHERE id = ?`),
    fileMhCar: db.prepare('UPDATE mh_cars SET sale_id = ?, sale_day = ?, sold = ?, car = ?, read_at = COALESCE(?, read_at), changed_at = ?, gone_at = NULL WHERE id = ?'),
    mhCarGone: db.prepare('UPDATE mh_cars SET gone_at = ?, changed_at = ? WHERE id = ? AND gone_at IS NULL'),
    mhCars: db.prepare(`SELECT car, read_at FROM mh_cars WHERE gone_at IS NULL AND sold = 0 AND oman IS NOT 1 AND sale_day >= ? ORDER BY sale_day, id`),
    mhShownCars: db.prepare(
      `SELECT c.car, c.read_at, c.gone_at, l.left_at, l.seen_at FROM mh_cars c LEFT JOIN mh_list l ON l.id = c.id WHERE c.sold = 0 AND c.oman IS NOT 1 AND c.sale_day >= ? ORDER BY c.sale_day, c.id`,
    ),
    mhPull: db.prepare('INSERT INTO mh_pulls (at, sales, listed, read, added, changed, gone, upcoming, held, rerun, ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    mhList: db.prepare('SELECT id, permalink, sale_day, seen_at FROM mh_list WHERE left_at IS NULL'),
    mhListOne: db.prepare('SELECT sale_day, left_at FROM mh_list WHERE id = ?'),
    insertMhList: db.prepare('INSERT INTO mh_list (id, permalink, sale_day, first_seen_at, seen_at) VALUES (?, ?, ?, ?, ?)'),
    updateMhList: db.prepare('UPDATE mh_list SET permalink = ?, sale_day = ?, seen_at = ?, left_at = NULL WHERE id = ?'),
    mhListLeft: db.prepare('UPDATE mh_list SET left_at = ? WHERE left_at IS NULL AND seen_at < ?'),
    mhListRead: db.prepare('INSERT INTO mh_list_reads (at, pages, cars, complete, ms) VALUES (?, ?, ?, ?, ?)'),
    lastMhListRead: db.prepare('SELECT at FROM mh_list_reads ORDER BY at DESC LIMIT 1'),
    mhTurns: db.prepare('SELECT sale, at, waiting, most, turned, moved_at FROM mh_turns'),
    saveMhTurns: db.prepare('INSERT OR REPLACE INTO mh_turns (sale, at, waiting, most, turned, moved_at) VALUES (?, ?, ?, ?, ?, ?)'),
    dropMhTurns: db.prepare('DELETE FROM mh_turns WHERE at < ?'),
    saveMhRun: db.prepare(`INSERT INTO mh_runs (car_id, sale_day, sale_id, start_bid, prebid, first_seen_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(car_id, sale_day) DO UPDATE SET sale_id = excluded.sale_id, start_bid = excluded.start_bid, prebid = excluded.prebid, read_at = excluded.read_at`),
    dropMhRun: db.prepare('DELETE FROM mh_runs WHERE car_id = ? AND sale_day = ?'),
    mhRuns: db.prepare('SELECT car_id, sale_day, sale_id, start_bid, prebid, sold FROM mh_runs ORDER BY car_id, sale_day'),
    mhSoldThere: db.prepare('UPDATE mh_runs SET sold = 1 WHERE car_id = ? AND sale_day = ?'),
    lastMhPull: db.prepare('SELECT at FROM mh_pulls ORDER BY at DESC LIMIT 1'),
    sights: db.prepare('SELECT car, of, version, sight, doubt, tries, at FROM sights'),
    saveSight: db.prepare('INSERT OR REPLACE INTO sights (car, of, version, sight, doubt, tries, at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    dropSights: db.prepare('DELETE FROM sights WHERE at < ?'),
    sightBatches: db.prepare('SELECT id, cars, at FROM sight_batches ORDER BY at'),
    saveSightBatch: db.prepare('INSERT OR REPLACE INTO sight_batches (id, cars, at) VALUES (?, ?, ?)'),
    dropSightBatch: db.prepare('DELETE FROM sight_batches WHERE id = ?'),
    mhPhotos: db.prepare(`SELECT json_extract(car, '$.photos') AS photos FROM mh_cars WHERE id = ?`),
    awPhotos: db.prepare(`SELECT json_extract(data, '$.photos') AS photos FROM aw_cars WHERE lot = ?`),
    mhPhoto: db.prepare(`SELECT json_extract(car, '$.photos[0]') AS photo FROM mh_cars WHERE id = ?`),
    getAwCar: db.prepare('SELECT listed, status, changed_at FROM aw_cars WHERE lot = ?'),
    insertAwCar: db.prepare(`INSERT INTO aw_cars (lot, status, ends_at, listed, first_seen_at, seen_at, changed_at) VALUES (?, 'open', ?, ?, ?, ?, ?)`),
    updateAwCar: db.prepare(`UPDATE aw_cars SET status = 'open', ends_at = ?, listed = ?, seen_at = ?, changed_at = ?, closed_at = NULL,
      data_at = CASE WHEN ? THEN NULL ELSE data_at END WHERE lot = ?`),
    awLeft: db.prepare(`SELECT lot, ends_at FROM aw_cars WHERE status = 'open' AND seen_at < ?`),
    awClose: db.prepare('UPDATE aw_cars SET status = ?, closed_at = ?, changed_at = ? WHERE lot = ?'),
    awDue: db.prepare(`SELECT lot, json_extract(listed, '$.objectId') AS object_id, json_extract(listed, '$.auctionId') AS auction_id, ends_at, data_at,
      json_extract(listed, '$.upcoming') AS upcoming, json_extract(listed, '$.make') AS make, json_extract(listed, '$.model') AS model,
      json_extract(data, '$.body') AS body, json_extract(data, '$.buyerFee') AS buyer_fee FROM aw_cars WHERE status = 'open'`),
    awWithBid: db.prepare(`SELECT COUNT(*) AS n FROM aw_cars WHERE status = 'open' AND ends_at > ? AND json_extract(data, '$.highBid') > 0`),
    saveAwData: db.prepare('UPDATE aw_cars SET data = ?, data_at = ? WHERE lot = ?'),
    awReportOf: db.prepare('SELECT url, status, reader FROM aw_reports WHERE lot = ?'),
    saveAwReport: db.prepare(`INSERT INTO aw_reports (lot, url, status, report, reader, read_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(lot) DO UPDATE SET url = excluded.url, status = excluded.status, report = excluded.report, reader = excluded.reader,
        read_at = excluded.read_at`),
    awOpen: db.prepare(`SELECT count(*) AS n FROM aw_cars WHERE status = 'open' AND ends_at > ?`),
    awShown: db.prepare(`SELECT ${AW_SHOWN} WHERE c.status <> 'withdrawn' AND c.ends_at >= ? ORDER BY c.ends_at, c.lot`),
    awClosing: db.prepare(`SELECT ${AW_SHOWN} WHERE c.status <> 'withdrawn' AND c.ends_at > ? AND c.ends_at <= ? AND coalesce(s.after, 0) = 0
      ORDER BY c.ends_at, c.lot`),
    awDataAt: db.prepare('SELECT data_at FROM aw_cars WHERE lot = ?'),
    moveAwClose: db.prepare(`UPDATE aw_cars SET ends_at = @to, listed = json_set(listed, '$.endsAt', @to), changed_at = @at WHERE lot = @lot AND ends_at = @from`),
    moveAwResult: db.prepare('UPDATE OR IGNORE aw_results SET ends_at = ? WHERE lot = ? AND ends_at = ?'),
    dropAwResult: db.prepare('DELETE FROM aw_results WHERE lot = ? AND ends_at = ?'),
    saveAwResult: db.prepare(`INSERT INTO aw_results (lot, ends_at, bid, read_at, after) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(lot, ends_at) DO UPDATE SET bid = excluded.bid, read_at = excluded.read_at, after = excluded.after
        WHERE excluded.after >= aw_results.after`),
    awNotTold: db.prepare(`INSERT INTO aw_results (lot, ends_at, tries, tried_at) VALUES (?, ?, 1, ?)
      ON CONFLICT(lot, ends_at) DO UPDATE SET tries = tries + 1, tried_at = excluded.tried_at`),
    awEnded: db.prepare(`SELECT s.ends_at, s.bid, s.after, c.listed, c.data, r.report FROM aw_results s JOIN aw_cars c ON c.lot = s.lot
      LEFT JOIN aw_reports r ON r.lot = s.lot AND r.status = 'read'
      WHERE s.bid IS NOT NULL AND s.ends_at >= ? AND s.ends_at <= ? AND c.status <> 'withdrawn' ORDER BY s.ends_at, s.lot`),
    awPull: db.prepare(`INSERT INTO aw_pulls (at, pages, listed, added, changed, closed, withdrawn, read, reports, complete, ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    lastAwPull: db.prepare('SELECT at FROM aw_pulls ORDER BY at DESC LIMIT 1'),
    awPhoto: db.prepare(`SELECT coalesce(json_extract(listed, '$.photo'), json_extract(data, '$.photos[0]')) AS photo FROM aw_cars WHERE lot = ?`),
    getAqCar: db.prepare('SELECT car, first_seen_at, changed_at, page_at FROM aq_cars WHERE lot = ?'),
    saveAqCar: db.prepare(`INSERT INTO aq_cars (lot, sale_at, car, first_seen_at, seen_at, changed_at, page_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(lot) DO UPDATE SET sale_at = excluded.sale_at, car = excluded.car, first_seen_at = excluded.first_seen_at,
        seen_at = excluded.seen_at, changed_at = excluded.changed_at, page_at = excluded.page_at`),
    aqShown: db.prepare('SELECT car, page_at FROM aq_cars WHERE sale_at >= ? ORDER BY sale_at, lot'),
    lastAqSeen: db.prepare('SELECT max(seen_at) AS at FROM aq_cars'),
    aqSeen: db.prepare(`SELECT lot, seen_at AS at, json_extract(car, '$.run') AS run FROM aq_cars WHERE sale_at = ?`),
    aqPhoto: db.prepare(`SELECT json_extract(car, '$.photo') AS photo FROM aq_cars WHERE lot = ?`),
    saveAqRun: db.prepare('INSERT INTO aq_runs (lot, sale_at, start_bid) VALUES (?, ?, ?) ON CONFLICT(lot, sale_at) DO UPDATE SET start_bid = excluded.start_bid'),
    dropAqRun: db.prepare('DELETE FROM aq_runs WHERE lot = ? AND sale_at >= ?'),
    dropAqRuns: db.prepare('DELETE FROM aq_runs WHERE lot = ?'),
    aqRuns: db.prepare('SELECT lot, sale_at, start_bid FROM aq_runs ORDER BY lot, sale_at'),
    aqDays: db.prepare('SELECT day, place, time FROM aq_days WHERE day >= ? ORDER BY day'),
    aqDay: db.prepare('SELECT place, time FROM aq_days WHERE day = ?'),
    aqDates: db.prepare('SELECT DISTINCT sale_at AS at FROM aq_cars WHERE sale_at >= ?'),
    aqStarts: db.prepare("SELECT sale_at AS at, max(json_extract(car, '$.sale.read')) AS read FROM aq_cars WHERE sale_at >= ? AND sale_at < ? GROUP BY sale_at"),
    moveAqCars: db.prepare('UPDATE aq_cars SET sale_at = ?1, car = json_patch(car, ?2) WHERE sale_at >= ?3 AND sale_at < ?4 AND sale_at <> ?1'),
    moveAqRuns: db.prepare('UPDATE OR REPLACE aq_runs SET sale_at = ?1 WHERE sale_at >= ?2 AND sale_at < ?3 AND sale_at <> ?1'),
    saveAqDay: db.prepare('INSERT OR REPLACE INTO aq_days (day, place, time, seen_at) VALUES (?, ?, ?, ?)'),
    dropAqDay: db.prepare('DELETE FROM aq_days WHERE day = ?'),
    dropAqDays: db.prepare('DELETE FROM aq_days WHERE day < ?'),
    getPlCar: db.prepare('SELECT car, first_seen_at, changed_at, bid_at, page_at FROM pl_cars WHERE id = ?'),
    savePlCar: db.prepare(`INSERT INTO pl_cars (id, ends_at, car, first_seen_at, seen_at, changed_at, bid_at, page_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET ends_at = excluded.ends_at, car = excluded.car, seen_at = excluded.seen_at,
        changed_at = excluded.changed_at, bid_at = excluded.bid_at, page_at = excluded.page_at`),
    plShown: db.prepare('SELECT car, bid_at, page_at FROM pl_cars WHERE ends_at >= ? ORDER BY ends_at, id'),
    lastPlSeen: db.prepare('SELECT max(seen_at) AS at FROM pl_cars'),
    getCpCar: db.prepare('SELECT car, first_seen_at, changed_at, bid_at, page_at, COALESCE(dated_at, seen_at) AS dated_at FROM cp_cars WHERE lot = ?'),
    saveCpCar: db.prepare(`INSERT INTO cp_cars (lot, sale_at, car, first_seen_at, seen_at, changed_at, bid_at, page_at, dated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(lot) DO UPDATE SET sale_at = excluded.sale_at, car = excluded.car, seen_at = excluded.seen_at,
        changed_at = excluded.changed_at, bid_at = excluded.bid_at, page_at = excluded.page_at, dated_at = excluded.dated_at`),
    cpShown: db.prepare('SELECT car, bid_at, page_at, COALESCE(dated_at, seen_at) AS dated_at FROM cp_cars WHERE sale_at >= ? ORDER BY sale_at, lot'),
    lastCpSeen: db.prepare('SELECT max(seen_at) AS at FROM cp_cars'),
    cpDays: db.prepare('SELECT at, place, yard, seen_at AS seenAt, off_at AS offAt FROM cp_days WHERE at >= ? ORDER BY at'),
    saveCpDay: db.prepare('INSERT OR REPLACE INTO cp_days (at, place, yard, seen_at, off_at) VALUES (?, ?, ?, ?, ?)'),
    dropCpDay: db.prepare('DELETE FROM cp_days WHERE at = ?'),
    dropCpDays: db.prepare('DELETE FROM cp_days WHERE at < ?'),
    cpSaleHours: db.prepare('SELECT DISTINCT sale_at AS at FROM cp_cars WHERE sale_at >= ? AND sale_at < ?'),
    gcSales: db.prepare(`SELECT id, starts_at AS startsAt, branch, total, off_at AS offAt, read_at AS readAt,
        off_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM gc_cars c WHERE c.sale = s.id AND c.gone_at IS NOT NULL AND c.withdrawn != 1) AS off,
        (SELECT COUNT(*) FROM gc_cars c WHERE c.sale = s.id) AS known
      FROM gc_sales s ORDER BY starts_at, id`),
    saveGcSale: db.prepare(`INSERT INTO gc_sales (id, starts_at, branch, total, first_seen_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET starts_at = excluded.starts_at, branch = excluded.branch, total = excluded.total, off_at = NULL, read_at = NULL`),
    offGcSale: db.prepare('UPDATE gc_sales SET off_at = ?, read_at = NULL WHERE id = ?'),
    readGcSale: db.prepare('UPDATE gc_sales SET read_at = ? WHERE id = ?'),
    getGcCar: db.prepare('SELECT sale, car, first_seen_at, gone_at, withdrawn FROM gc_cars WHERE id = ?'),
    saveGcCar: db.prepare(`INSERT INTO gc_cars (id, sale, car, first_seen_at, changed_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET sale = excluded.sale, car = excluded.car, changed_at = excluded.changed_at, gone_at = NULL, withdrawn = 0,
        listed_at = NULL, left_at = NULL`),
    gcIn: db.prepare('SELECT id, car, gone_at, withdrawn FROM gc_cars WHERE sale = ?'),
    goneGcCar: db.prepare('UPDATE gc_cars SET gone_at = ?, withdrawn = ? WHERE id = ?'),
    gcReached: db.prepare("SELECT max(json_extract(car, '$.run')) AS run FROM gc_cars WHERE sale = ? AND gone_at IS NOT NULL AND withdrawn = 0"),
    gcFrom: db.prepare('SELECT c.sale, c.car, c.changed_at, c.gone_at, c.withdrawn, c.listed_at, c.left_at FROM gc_cars c JOIN gc_sales s ON s.id = c.sale WHERE s.starts_at >= ? ORDER BY s.starts_at, c.id'),
    gcPast: db.prepare(`SELECT id, json_extract(car, '$.lot') AS lot, sale, gone_at AS goneAt, listed_at AS listedAt, left_at AS leftAt FROM gc_cars c
      WHERE gone_at >= ? AND withdrawn != 1 AND NOT EXISTS (SELECT 1 FROM gc_cars x WHERE x.sale = c.sale AND x.gone_at IS NULL) ORDER BY id`),
    gcOffered: db.prepare('UPDATE gc_cars SET listed_at = ?, left_at = NULL WHERE id = ?'),
    gcLeft: db.prepare('UPDATE gc_cars SET left_at = ? WHERE id = ?'),
    gcCar: db.prepare('SELECT car FROM gc_cars WHERE id = ?'),
    saveHallCar: db.prepare('INSERT OR REPLACE INTO hall_cars (house, sale, car, run, up, done, bid, green, green_bid, lane, given, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    hallCars: db.prepare('SELECT sale, car, run, up, done, bid, green, green_bid AS greenBid, lane, given FROM hall_cars WHERE house = ? AND at >= ? ORDER BY sale, car'),
    saveHallEnd: db.prepare('INSERT OR REPLACE INTO hall_ends (house, sale, over) VALUES (?, ?, ?)'),
    dropHallEnd: db.prepare('DELETE FROM hall_ends WHERE house = ? AND sale = ?'),
    hallEnds: db.prepare('SELECT sale, over FROM hall_ends WHERE house = ?'),
    saveHallRoom: db.prepare('INSERT OR REPLACE INTO hall_rooms (house, sale, room) VALUES (?, ?, ?)'),
    dropHallRoom: db.prepare('DELETE FROM hall_rooms WHERE house = ? AND sale = ?'),
    hallRooms: db.prepare('SELECT sale, room FROM hall_rooms WHERE house = ?'),
  };

  // Update statements differ by the fields that changed: keep each one once prepared.
  const prepared = new Map<string, ReturnType<typeof db.prepare>>();
  /** What was kept of how a vehicle's sale ends follows its close, dated anew; what the new date already holds stays. */
  const moveAwResult = (lot: number, from: string, to: string) => {
    q.moveAwResult.run(to, lot, from);
    q.dropAwResult.run(lot, from);
  };
  const stmt = (sql: string) => {
    let s = prepared.get(sql);
    if (!s) prepared.set(sql, (s = db.prepare(sql)));
    return s;
  };

  function tx<T>(work: () => T): T {
    db.exec('BEGIN');
    try {
      const out = work();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const getLot = (id: number) => q.getLot.get(id) as unknown as LotRow | undefined;

  /** The sales the calendar of Gulf Cars Auction announced so far, the first one first. One whose cars were many once stays a real one. */
  const gcSales = (): GcSaleKept[] =>
    (q.gcSales.all() as unknown as (Omit<GcSaleKept, 'off' | 'few'> & { off: number; known: number })[]).map(({ known, ...s }) => {
      const few = Math.max(s.total ?? GC_FEWEST, known) < GC_FEWEST;
      return { ...s, off: s.off === 1 || few, few };
    });

  const aqLists = (): { right: number; wrong: number } => {
    const row = q.getMeta.get(AQ_LISTS) as { value: string } | undefined;
    return row ? (JSON.parse(row.value) as { right: number; wrong: number }) : { right: 0, wrong: 0 };
  };

  /** When the sale of Al Qaryah of that day in the Emirates starts, by the cars kept and by what pages say now (alqaryah.ts aqStartOf). `move`: the
   *  cars kept are put at that hour, all of them. */
  const aqStart = (day: string, said: AqSale[], move: boolean) => {
    const from = dubaiAt(day, '00:00')!;
    const to = new Date(Date.parse(from) + 86_400_000).toISOString();
    const kept = (q.aqStarts.all(from, to) as { at: string; read: number | null }[]).map(({ at, read }) => ({ at, ...(read !== null && { read }) }));
    const start = aqStartOf(day, [...kept, ...said], (q.aqDay.get(day) as { time: string | null } | undefined)?.time);
    if (move && kept.some((k) => k.at !== start.at)) {
      q.moveAqCars.run(start.at, JSON.stringify({ sale: start }), from, to);
      q.moveAqRuns.run(start.at, from, to);
    }
    return start;
  };
  /** These cars, each with the hour its sale starts at. */
  const aqOnTime = (cars: AqCar[], move = false): AqCar[] => {
    const dayOf = (sale: AqSale) => dubaiDay(new Date(sale.at));
    const sales = cars.flatMap((c) => c.sale ?? []);
    const starts = new Map([...new Set(sales.map(dayOf))].map((day) => [day, aqStart(day, sales.filter((s) => dayOf(s) === day), move)]));
    return cars.map((c) => (c.sale ? { ...c, sale: { ...c.sale, ...starts.get(dayOf(c.sale)) } } : c));
  };

  /** A car of Al Qaryah as a page shows it now, with what is known of it (`car`): what was kept under its number (`before`), if it is the
   *  same car (`was`). */
  const aqWith = (seen: AqCar, at: string) => {
    const row = q.getAqCar.get(seen.lot) as { car: string; first_seen_at: string; changed_at: string; page_at: string | null } | undefined;
    const before = row ? (JSON.parse(row.car) as AqCar) : null;
    if (seen.room && !before) {
      const { room: _, ...car } = seen;
      return { row, before, was: null, car: car as AqCar };
    }
    // Another car under the same number: nothing of the one before is its own.
    const was = before && (seen.room || aqSameCar(before, seen)) ? before : null;
    return { row, before, was, car: !was ? seen : seen.room ? aqOnBlock(was, seen) : aqSeenAgain(was, seen, Date.parse(at)) };
  };

  /** The same for one of PLC Auction, with when the bid known on it was read. */
  const plWith = (seen: PlCar, at: string) => {
    const id = plId(seen);
    const row = q.getPlCar.get(id) as { car: string; first_seen_at: string; changed_at: string; bid_at: string | null; page_at: string | null } | undefined;
    const was = row ? (JSON.parse(row.car) as PlCar) : null;
    const read = plBidRead({ ...seen, endsAt: seen.endsAt ?? was?.endsAt ?? null }, at);
    const now: PlCar = read ? seen : { ...seen, bid: null };
    return { id, row, car: was ? plSeenAgain(was, now, at) : now, bidAt: read ? at : (row?.bid_at ?? null) };
  };

  /** The same for one of Copart, and when its sale was last read: what a page left open says of it was true as it opened (`readAt`). */
  const cpWith = ({ readAt, ...shown }: CpRead, at: string) => {
    const row = q.getCpCar.get(shown.lot) as
      | { car: string; first_seen_at: string; changed_at: string; bid_at: string | null; page_at: string | null; dated_at: string }
      | undefined;
    const was = row ? (JSON.parse(row.car) as CpCar) : null;
    const on = readAt ?? at;
    const seen = was && on < row!.dated_at ? cpOlder(was, shown) : shown;
    const car = was ? cpSeenAgain(was, seen, on) : seen;
    const bidAt = car.bid === null ? null : seen.bid === car.bid ? at : (row?.bid_at ?? null);
    return { row, car, bidAt, datedAt: row && (!seen.at || on < row.dated_at) ? row.dated_at : on };
  };

  return {
    db,

    meta(key: string): string | null {
      const row = q.getMeta.get(key) as { value: string } | undefined;
      return row ? row.value : null;
    },

    setMeta(key: string, value: string) {
      q.setMeta.run(key, value);
    },

    getLot,

    /**
     * Applies a full reading of the list: adds new lots, writes down what changed,
     * and settles the lots that left the list (closed if their end has passed, withdrawn otherwise).
     */
    applyList(items: { core: LotCore; raw: RawListItem }[], now: string): PullResult {
      return tx(() => {
        const res: PullResult = { total: items.length, added: 0, changed: 0, moved: 0, closed: 0, withdrawn: 0 };
        const seen = new Set<number>();
        for (const { core, raw } of items) {
          seen.add(core.id);
          const old = getLot(core.id);
          if (!old) {
            q.insertLot.run(core.id, core.title, core.year, core.odometerKm, core.specs, JSON.stringify(core.flags), core.price, core.bids,
              core.minIncrement, core.endsAt, core.url, core.image, JSON.stringify(raw), now, now, now);
            res.added += 1;
            continue;
          }
          const sets: string[] = ['last_seen_at = ?', 'list_raw = ?'];
          const vals: (string | number | null)[] = [now, JSON.stringify(raw)];
          let described = false;
          let moved = false;
          // Fewer bids than we know means the list is older than the live channel: keep the live price, bids and end.
          const behindLive = core.bids < old.bids;
          for (const f of LIST_FIELDS) {
            if (behindLive && (f.bid || f.col === 'ends_at')) continue;
            const next = f.get(core);
            const prev = old[f.col] as string | number | null;
            if (prev === next) continue;
            sets.push(`${f.col} = ?`);
            vals.push(next);
            if (f.bid) moved = true;
            else {
              described = true;
              q.change.run(core.id, now, 'list', f.col, text(prev), text(next));
            }
            if (f.describes) sets.push('detail_at = NULL');
          }
          if (old.status !== 'open') {
            sets.push(`status = 'open'`, 'closed_at = NULL', 'final_price = NULL');
            q.change.run(core.id, now, 'list', 'status', old.status, 'open');
            described = true;
          }
          if (described || moved) {
            sets.push('changed_at = ?');
            vals.push(now);
          }
          if (described) res.changed += 1;
          if (moved) res.moved += 1;
          stmt(`UPDATE lots SET ${[...new Set(sets)].join(', ')} WHERE id = ?`).run(...vals, core.id);
        }
        const open = q.openIds.all() as unknown as { id: number; ends_at: string | null; price: number | null }[];
        const missing = open.filter((l) => !seen.has(l.id));
        // A list much shorter than what we follow is more likely a hiccup of the site than lots leaving: settle nothing then.
        if (items.length >= open.length * 0.5) {
          for (const l of missing) {
            const ended = l.ends_at !== null && l.ends_at <= now;
            const status = ended ? 'closed' : 'withdrawn';
            q.close.run(status, now, ended ? l.price : null, now, l.id);
            q.change.run(l.id, now, 'list', 'status', 'open', status);
            if (ended) res.closed += 1;
            else res.withdrawn += 1;
          }
        }
        return res;
      });
    },

    logPull(at: string, res: PullResult, ms: number) {
      q.pull.run(at, res.total, res.added, res.changed, res.moved, res.closed, res.withdrawn, ms);
    },

    /** Lots whose details are missing or older than `maxAgeH`: new lots first, then the oldest readings. */
    detailsDue(now: string, maxAgeH: number, limit: number): number[] {
      const cutoff = new Date(new Date(now).getTime() - maxAgeH * 3_600_000).toISOString();
      return (q.due.all(cutoff, limit) as unknown as { id: number }[]).map((r) => r.id);
    },

    /** Saves a reading of a lot's page and writes down what changed in its description. Returns the changed fields. */
    saveDetail(id: number, detail: LotDetail, raw: RawDetail, now: string): string[] {
      return tx(() => {
        const old = getLot(id);
        if (!old) return [];
        const before = old.detail ? (JSON.parse(old.detail) as LotDetail) : null;
        const changed: string[] = [];
        // One cut down while the lot was gone (lighten) is not what the page said then: nothing tells what changed.
        if (before && !before.light) {
          for (const f of DETAIL_FIELDS) {
            const a = text(before[f]);
            const b = text(detail[f]);
            if (a !== b) {
              changed.push(f);
              q.change.run(id, now, 'detail', f, a, b);
            }
          }
          if (before.photos.length !== detail.photos.length) {
            changed.push('photos');
            q.change.run(id, now, 'detail', 'photos', String(before.photos.length), String(detail.photos.length));
          }
        }
        const rawLight = { ...raw, Data: { ...raw.Data, SimilarVehicles: undefined } };
        q.saveDetail.run(detail.make, detail.model, detail.trim, detail.vin, JSON.stringify(detail), gzipSync(JSON.stringify(rawLight)), now, id);
        if (changed.length) stmt('UPDATE lots SET changed_at = ? WHERE id = ?').run(now, id);
        return changed;
      });
    },

    /**
     * Reads the kept pages again with `read`, once the reader has learned to read more: the site is not asked again.
     * Nothing is written down as a change, since the site changed nothing. Returns the number of pages read again.
     */
    rereadDetails(read: (raw: RawDetail) => LotDetail): number {
      const pages = q.keptPages.all() as unknown as { id: number; detail_raw: Uint8Array }[];
      return tx(() => {
        for (const p of pages) {
          const d = read(JSON.parse(gunzipSync(p.detail_raw).toString('utf8')) as RawDetail);
          q.rereadDetail.run(d.make, d.model, d.trim, d.vin, JSON.stringify(d), p.id);
        }
        return pages.length;
      });
    },

    /**
     * Lightens the lots gone since before a moment, closed or withdrawn, `limit` at most: what the site sent of them as it was
     * goes, and `light` cuts what their page said to what is still read of it (view.ts lightDetail). One that comes back has its
     * page read again at once. How many were.
     */
    lighten(before: string, light: (detail: LotDetail, id: number, image: string | null) => LotDetail, limit = 200): number {
      const lots = q.heavyLots.all(before, limit) as unknown as Pick<LotRow, 'id' | 'image' | 'detail'>[];
      return tx(() => {
        for (const l of lots) q.lightenLot.run(l.detail ? JSON.stringify(light(JSON.parse(l.detail) as LotDetail, l.id, l.image)) : null, l.id);
        return lots.length;
      });
    },

    /** The room the database takes, and how much of it is free for what comes, in bytes. */
    space(): { size: number; free: number } {
      const one = (name: string) => Object.values(db.prepare(`PRAGMA ${name}`).get() ?? {})[0] as number;
      const page = one('page_size');
      return { size: one('page_count') * page, free: one('freelist_count') * page };
    },

    /** Writes the database anew without its free room. While it does, the disk needs as much room again as the new one takes. */
    compact() {
      db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
    },

    /** Lots whose report is to be read: their id and the report's link. */
    reportsDue(limit: number): { id: number; url: string }[] {
      return q.reportsDue.all(limit) as unknown as { id: number; url: string }[];
    },

    /** Keeps what was read of a lot's report: its table, or why there is none (unknown format, missing file). */
    saveReport(id: number, url: string, read: { report: Report; table: Cell[] } | null, status: 'read' | 'unknown' | 'missing', reader: number, now: string) {
      q.saveReport.run(
        id,
        url,
        status,
        read?.report.inspectedAt ?? null,
        read ? JSON.stringify(read.report.items) : null,
        read ? gzipSync(JSON.stringify(read.table)) : null,
        reader,
        now,
      );
    },

    /** Reads the kept report tables again with a newer reader, without asking the site. Returns how many. */
    rereadReports(read: (cells: Cell[]) => { report: Report } | null, reader: number): number {
      const kept = q.keptReports.all(reader) as unknown as { lot_id: number; cells: Uint8Array }[];
      return tx(() => {
        for (const k of kept) {
          const r = read(JSON.parse(gunzipSync(k.cells).toString('utf8')) as Cell[]);
          q.rereadReport.run(r ? 'read' : 'unknown', r?.report.inspectedAt ?? null, r ? JSON.stringify(r.report.items) : null, reader, k.lot_id);
        }
        return kept.length;
      });
    },

    /** Every report read, by lot. One is the same object from a call to the next, until it is read again: what its remarks
     *  say (repair-rules.ts readFindings) is then looked for once. */
    reports(): Map<number, Report> {
      const before = reportsKept;
      reportsKept = new Map();
      for (const { lot_id: id, version } of q.reportVersions.all() as unknown as { lot_id: number; version: string }[]) {
        let kept = before.get(id);
        if (kept?.version !== version) {
          const r = q.report.get(id) as unknown as { inspected_at: string | null; items: string };
          kept = { version, report: { inspectedAt: r.inspected_at, items: JSON.parse(r.items) as Report['items'] } };
        }
        reportsKept.set(id, kept);
      }
      return new Map([...reportsKept].map(([id, k]) => [id, k.report]));
    },

    /** The page of the lot could not be read (gone): note the attempt so that it is not asked again at once. */
    detailMissing(id: number, now: string) {
      q.detailSeen.run(now, id);
    },

    /** Applies a bid from the live channel. Returns false when the lot is not known yet. */
    applyBid(b: BidUpdate, now: string): boolean {
      return tx(() => {
        const known = getLot(b.id);
        if (!known) return false;
        q.bid.run(b.id, now, b.price, b.bids, b.endsAt, b.approved);
        q.applyBid.run(b.price, b.bids, b.endsAt, b.approved, now, now, b.id);
        if (known.status !== 'open') q.change.run(b.id, now, 'live', 'status', known.status, 'open');
        if (b.endsAt && known.ends_at && b.endsAt !== known.ends_at) q.change.run(b.id, now, 'live', 'ends_at', known.ends_at, b.endsAt);
        return true;
      });
    },

    /**
     * Applies a reading of a resale site: adds new listings, writes down price changes, and marks the listings that left
     * the market as gone: marked sold by the site (soldOnSite), or missing from this reading, or from this one and the one
     * before (`missesToGo` 2) on a site whose pages move while they are read. A reading that is not `complete` (it
     * stopped early) marks none gone for being missing, and the next reading does not count it.
     */
    applyResale(source: string, items: { listing: ResaleListing; raw: unknown }[], now: string, missesToGo = 1, complete = true): ResalePull {
      return tx(() => {
        const res: ResalePull = { total: items.length, added: 0, repriced: 0, gone: 0, complete };
        const seen = new Set<string>();
        for (const { listing: l, raw } of items) {
          seen.add(l.id);
          const old = q.getResale.get(source, l.id) as unknown as ResaleRow | undefined;
          const fields = [l.make, l.model, l.year, l.variant, l.fuel, l.km, l.price, l.priceBefore, l.specs, l.city, l.siteStatus, l.url, l.image, JSON.stringify(raw), l.posted ?? null] as const;
          // Still in the site's search, but marked sold (soldOnSite): gone from the market, from the first reading that showed it so.
          const sold = soldOnSite(l);
          if (!old) {
            q.insertResale.run(source, l.id, ...fields, now, now, now);
            q.resalePrice.run(source, l.id, now, l.price);
            q.resaleStatus.run(source, l.id, now, l.siteStatus);
            res.added += 1;
            if (sold) q.resaleGone.run(now, now, source, l.id);
            continue;
          }
          const repriced = old.price !== l.price;
          const changed = repriced || old.status !== 'listed' || old.km !== l.km || old.site_status !== l.siteStatus;
          if (sold) {
            // It left the market at this reading, last seen for sale at the one before: its fields stay as they were then.
            if (old.status !== 'gone') {
              q.resaleSold.run(now, now, l.siteStatus, source, l.id);
              res.gone += 1;
            }
            if (old.site_status !== l.siteStatus) q.resaleStatus.run(source, l.id, now, l.siteStatus);
            continue;
          }
          q.updateResale.run(...fields, now, changed ? now : old.changed_at, source, l.id);
          if (repriced) {
            q.resalePrice.run(source, l.id, now, l.price);
            res.repriced += 1;
          }
          if (old.site_status !== l.siteStatus) q.resaleStatus.run(source, l.id, now, l.siteStatus);
        }
        const listed = q.listedIds.all(source) as unknown as { id: string; last_seen_at: string }[];
        const before = (q.lastResalePullOf.get(source) as { at: string | null } | undefined)?.at ?? null;
        // As for the auction list: a much shorter reading is more likely a hiccup than cars leaving.
        if (complete && items.length >= listed.length * 0.5) {
          for (const { id, last_seen_at: seenAt } of listed) {
            if (seen.has(id)) continue;
            // Seen in the reading before: it may only have moved between two pages.
            if (missesToGo > 1 && (before === null || seenAt >= before)) continue;
            q.resaleGone.run(now, now, source, id);
            res.gone += 1;
          }
        }
        return res;
      });
    },

    logResalePull(source: string, at: string, res: ResalePull, ms: number) {
      q.resalePull.run(source, at, res.total, res.added, res.repriced, res.gone, ms, res.complete ? 1 : 0);
    },

    /** The numbers of a resale site's listings held, whatever became of them. */
    resaleIds(source: string): Set<string> {
      return new Set((stmt('SELECT id FROM resale WHERE source = ?').all(source) as { id: string }[]).map((r) => r.id));
    },

    /**
     * Marks the listings of a site as gone when they are not among those it still has; how many. When more than half of them
     * would go at once, none does: the list is more likely cut short.
     */
    resaleLeft(source: string, still: { has(id: string): boolean }, now: string): number {
      const listed = q.listedIds.all(source) as unknown as { id: string }[];
      const left = listed.filter(({ id }) => !still.has(id));
      if (left.length > listed.length * 0.5) return 0;
      tx(() => {
        for (const { id } of left) q.resaleGone.run(now, now, source, id);
      });
      return left.length;
    },

    /** Resale listings, as the collector keeps them. */
    resaleListings(status = 'listed'): ResaleListing[] {
      return toListings(stmt('SELECT * FROM resale WHERE status = ? ORDER BY source, id').all(status) as unknown as ResaleRow[]);
    },

    /**
     * The listings a resale value compares with: those on the sites, and those that left them in the last days (sold or
     * taken down): their asking price was real, and the history makes the values firmer with time. Of a site that only the
     * visitors of the extension see (sighted), those seen in the last days.
     */
    valueListings(days = HISTORY_DAYS, now = new Date()): ResaleListing[] {
      const since = new Date(now.getTime() - days * 86_400_000).toISOString();
      const rows = stmt(`SELECT * FROM resale WHERE status = 'listed' OR (status = 'gone' AND gone_at >= ?) ORDER BY source, id`).all(since) as unknown as ResaleRow[];
      return toListings(rows.filter((r) => !sighted(r) || r.last_seen_at >= since));
    },

    /** Lots closed since a moment, the last closed first. */
    closedSince(at: string): LotRow[] {
      return stmt(`SELECT ${LOT_COLUMNS} FROM lots WHERE status = 'closed' AND closed_at >= ? ORDER BY ends_at, id`).all(at) as unknown as LotRow[];
    },

    /** Lots that closed between two moments (their end, UTC), the first closed first. */
    closedBetween(from: string, to: string): LotRow[] {
      return stmt(`SELECT ${LOT_COLUMNS} FROM lots WHERE status = 'closed' AND ends_at >= ? AND ends_at < ? ORDER BY ends_at, id`).all(
        from,
        to,
      ) as unknown as LotRow[];
    },

    /** How many bids the live channel or the lists recorded between two moments. */
    bidCount(from: string, to: string): number {
      return (stmt('SELECT count(*) AS n FROM bids WHERE at >= ? AND at <= ?').get(from, to) as { n: number }).n;
    },

    /** The bids recorded for these lots up to a moment, the earliest first: each lot's price, bids and end as they moved. */
    bidsOf(ids: number[], until: string): BidRow[] {
      return stmt(
        'SELECT lot_id, at, price, bids, ends_at FROM bids WHERE lot_id IN (SELECT value FROM json_each(?)) AND at <= ? ORDER BY at, rowid',
      ).all(JSON.stringify(ids), until) as unknown as BidRow[];
    },

    /** The ends the lists gave these lots up to a moment, the earliest first (the live channel's are in their bids). */
    endChangesOf(ids: number[], until: string): EndChange[] {
      return stmt(
        `SELECT lot_id, at, old, new FROM changes WHERE field = 'ends_at' AND lot_id IN (SELECT value FROM json_each(?)) AND at <= ? ORDER BY at, rowid`,
      ).all(JSON.stringify(ids), until) as unknown as EndChange[];
    },

    /** When the list was last read in full, or null before the first reading. */
    lastPullAt(): string | null {
      const row = stmt('SELECT max(at) AS at FROM pulls').get() as { at: string | null } | undefined;
      return row?.at ?? null;
    },

    /** When a resale site was last read in full, or null before the first reading. */
    lastResalePullAt(): string | null {
      const row = stmt('SELECT max(at) AS at FROM resale_pulls').get() as { at: string | null } | undefined;
      return row?.at ?? null;
    },

    /** When the last full reading of one resale site began (its end, less how long it took), or null if none was full. */
    lastFullResalePullStart(source: string): number | null {
      const row = stmt('SELECT at, ms FROM resale_pulls WHERE source = ? AND complete = 1 ORDER BY at DESC LIMIT 1').get(source) as
        | { at: string; ms: number }
        | undefined;
      return row ? Date.parse(row.at) - row.ms : null;
    },

    /** Every lot whose inspection report was read, open or not: what inspected cars need tells about those without a report. */
    reportedLots(): LotRow[] {
      return stmt(`SELECT ${LOT_COLUMNS} FROM lots WHERE id IN (SELECT lot_id FROM reports WHERE status = 'read') ORDER BY id`).all() as unknown as LotRow[];
    },

    lots(status = 'open'): LotRow[] {
      return stmt(`SELECT ${LOT_COLUMNS} FROM lots WHERE status = ? ORDER BY ends_at, id`).all(status) as unknown as LotRow[];
    },

    summary(now: string) {
      const one = (sql: string, ...args: (string | number)[]) => Object.values(stmt(sql).get(...args) ?? {})[0] as number;
      const hourAgo = new Date(new Date(now).getTime() - 3_600_000).toISOString();
      const lastPull = stmt('SELECT * FROM pulls ORDER BY at DESC LIMIT 1').get() as Record<string, unknown> | undefined;
      return {
        open: one(`SELECT count(*) FROM lots WHERE status = 'open'`),
        withDetails: one(`SELECT count(*) FROM lots WHERE status = 'open' AND detail IS NOT NULL`),
        closed: one(`SELECT count(*) FROM lots WHERE status = 'closed'`),
        withdrawn: one(`SELECT count(*) FROM lots WHERE status = 'withdrawn'`),
        bidsLastHour: one('SELECT count(*) FROM bids WHERE at >= ?', hourAgo),
        bidsTotal: one('SELECT count(*) FROM bids'),
        changesTotal: one('SELECT count(*) FROM changes'),
        resaleListed: one(`SELECT count(*) FROM resale WHERE status = 'listed'`),
        resaleGone: one(`SELECT count(*) FROM resale WHERE status = 'gone'`),
        lastPull: lastPull ?? null,
      };
    },

    // ---------------------------------------------------------------- Marhaba Auctions

    saveMhSale(s: MhSale, now: string): void {
      q.saveMhSale.run(s.id, s.startsAt, s.endsAt, s.branch, s.total, JSON.stringify(s.runs), s.abroad == null ? null : Number(s.abroad), now, now);
    },

    /** Whether a sale of Marhaba is held in another country. True when that is news. */
    saveMhAbroad(sale: number, abroad: boolean): boolean {
      return Number(q.saveMhAbroad.run(Number(abroad), sale).changes) > 0;
    },

    /** How many cars are known in a sale of Marhaba on that day, and how many of them are priced in rials: their bids go up by 50. */
    mhPriced(sale: number, day: string | null): { cars: number; rials: number } {
      return q.mhPriced.get(sale, day) as { cars: number; rials: number };
    },

    /** Where a sale of Marhaba takes place, when its page does not say it. True when that is news. */
    saveMhPlace(sale: number, place: string): boolean {
      return Number(q.saveMhPlace.run(place.slice(0, 80), sale).changes) > 0;
    },

    /**
     * Marhaba gives the number of a sale to another day than the one it was announced for, now past. When it was held that day (cars of it
     * were seen to come up, or one was sold), all that is known of it stays, its cars of that day included, under the number `as`. Else it was put
     * off: what was noted of that day is forgotten, and it is no pass for its cars. True when it was held.
     */
    mhDayMoved(id: number, day: string, as: number): boolean {
      return tx(() => {
        const held = this.mhWent(id, day);
        if (held) {
          q.copyMhSale.run(as, id);
          for (const r of q.mhCarsOfDay.all(id, day) as { id: number; car: string }[]) q.mhCarUnder.run(as, JSON.stringify({ ...(JSON.parse(r.car) as MhCar), saleId: as }), r.id);
          q.mhRunsUnder.run(as, id, day);
          for (const seen of q.mhSeenUnder) seen.run(as, id);
        } else {
          q.dropMhRuns.run(id, day);
          for (const seen of q.dropMhSeen) seen.run(id);
        }
        q.freeMhSale.run(id);
        return held;
      });
    },

    /** Whether something was seen of a sale in its hall, or by the lists, on that day. */
    mhWent(id: number, day: string): boolean {
      return q.mhHeld.get(id, day) !== undefined;
    },

    /** Marhaba has taken a sale off since `at`, or holds it after all (null). True when that is news. */
    saveMhOff(id: number, at: string | null): boolean {
      return Number(q.saveMhOff.run(at, id).changes) > 0;
    },

    /** The sales Marhaba holds, each with its hour, in one text: another one means that a sale was added, put on another day or taken off. */
    mhDays(): string {
      return (q.mhDays.all() as { id: number; starts_at: string }[]).map((r) => `${r.id} ${r.starts_at}`).join(', ');
    },

    /** Every sale read, the soonest first, with its run list when one was read. */
    mhSales(): MhSaleKept[] {
      type Row = {
        id: number;
        starts_at: string | null;
        ends_at: string | null;
        branch: string | null;
        total: number | null;
        runs: string;
        abroad: number | null;
        off_at: string | null;
        read_at: string;
        run_list: string | null;
        run_rows: string;
        run_list_currency: string | null;
      };
      return (q.mhSales.all() as Row[]).map((r) => ({
        id: r.id,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        branch: r.branch,
        total: r.total,
        runs: JSON.parse(r.runs) as MhSale['runs'],
        // The run list's currency is the sale's own; without one, as its page says.
        abroad: r.run_list_currency ? r.run_list_currency !== 'AED' : r.abroad === null ? null : r.abroad === 1,
        off: r.off_at,
        readAt: r.read_at,
        runList: r.run_list,
        runRows: JSON.parse(r.run_rows) as MhRunRow[],
      }));
    },

    /** Keeps a sale's run list: where it is, its rows and their currency (none when it was not the sale's). */
    saveMhRunList(saleId: number, path: string, rows: MhRunRow[], currency: string | null, at: string): void {
      q.saveMhRunList.run(path, JSON.stringify(rows), currency, at, saleId);
    },

    mhKnown(): Map<number, MhKnown> {
      const rows = q.mhKnown.all() as {
        id: number;
        lastmod: string | null;
        read_at: string;
        sale_id: number | null;
        sale_day: string | null;
        sale_time: string | null;
        sold: number;
        gone_at: string | null;
        listed: number | null;
        again: number | null;
        filed_by: 'lists' | 'room' | null;
        oman: number | null;
        filed_at: string | null;
        bare: number;
      }[];
      return new Map(
        rows.map((r) => [
          r.id,
          {
            lastmod: r.lastmod,
            readAt: r.read_at,
            saleId: r.sale_id,
            saleDay: r.sale_day,
            saleTime: r.sale_time,
            sold: r.sold === 1,
            gone: r.gone_at !== null,
            listed: r.listed === 1,
            again: r.again === 1,
            filed: r.filed_by && r.filed_at ? { by: r.filed_by, at: r.filed_at } : null,
            oman: r.oman === 1,
            bare: r.bare === 1,
          },
        ]),
      );
    },

    /** A car as it is kept. */
    mhCar(id: number): MhCar | null {
      const row = q.getMhCar.get(id) as { car: string } | undefined;
      return row ? (JSON.parse(row.car) as MhCar) : null;
    },

    /** Keeps whether a car stands in Oman. Returns whether that is news. */
    saveMhOman(id: number, oman: boolean): boolean {
      return Number(q.saveMhOman.run(Number(oman), id).changes) > 0;
    },

    /** Whether a car of Marhaba stands in its yard in Oman: the site does not have it. */
    mhInOman(id: number): boolean {
      return q.mhInOman.get(id) !== undefined;
    },

    /** Keeps a car as its page gives it now, and its sale among its passes: 'added', 'changed', or 'same' when nothing changed. */
    saveMhCar({ oman, ...c }: MhCar, lastmod: string | null, now: string): 'added' | 'changed' | 'same' {
      const json = JSON.stringify(c);
      const row = q.getMhCar.get(c.id) as { car: string; changed_at: string } | undefined;
      if (c.saleDay) q.saveMhRun.run(c.id, c.saleDay, c.saleId, c.startBid, c.prebid, now, now);
      if (!row) {
        q.insertMhCar.run(c.id, c.saleId, c.saleDay, c.sold ? 1 : 0, json, lastmod, now, now, now);
        if (typeof oman === 'boolean') this.saveMhOman(c.id, oman);
        return 'added';
      }
      const changed = row.car !== json;
      q.updateMhCar.run(c.saleId, c.saleDay, c.sold ? 1 : 0, json, lastmod, now, changed ? now : row.changed_at, c.id);
      const moved = typeof oman === 'boolean' && this.saveMhOman(c.id, oman);
      return changed || moved ? 'changed' : 'same';
    },

    /**
     * Keeps a car as Marhaba's lists or its live room place it (marhaba.ts, fileListed and mhInRoom), and its sale among its
     * passes. What is known of its page does not change: the day it last changed, and when it was read; for a car the lists
     * alone know, when they were.
     */
    fileMhCar({ oman, ...c }: MhCar, now: string): 'added' | 'changed' | 'same' {
      const json = JSON.stringify(c);
      const row = q.getMhCar.get(c.id) as { car: string; gone_at: string | null } | undefined;
      if (c.saleDay) q.saveMhRun.run(c.id, c.saleDay, c.saleId, c.startBid, c.prebid, now, now);
      if (!row) {
        q.insertMhCar.run(c.id, c.saleId, c.saleDay, c.sold ? 1 : 0, json, null, now, now, now);
        if (typeof oman === 'boolean') this.saveMhOman(c.id, oman);
        return 'added';
      }
      const moved = typeof oman === 'boolean' && this.saveMhOman(c.id, oman);
      if (row.car === json && row.gone_at === null) return moved ? 'changed' : 'same';
      q.fileMhCar.run(c.saleId, c.saleDay, c.sold ? 1 : 0, json, c.listed ? now : null, now, c.id);
      return 'changed';
    },

    /** Forgets a sale a car was put in and taken out of before it began: it was not a pass. */
    dropMhRun(id: number, saleDay: string): void {
      q.dropMhRun.run(id, saleDay);
    },

    /** A car back on sale was sold at its sale of that day. */
    mhSoldThere(id: number, saleDay: string): void {
      q.mhSoldThere.run(id, saleDay);
    },

    /** Every car's sales, the earliest first. */
    mhRuns(): Map<number, MhRun[]> {
      const out = new Map<number, MhRun[]>();
      for (const r of q.mhRuns.all() as {
        car_id: number;
        sale_day: string;
        sale_id: number | null;
        start_bid: number | null;
        prebid: number | null;
        sold: number | null;
      }[]) {
        const runs = out.get(r.car_id) ?? [];
        runs.push({ saleDay: r.sale_day, saleId: r.sale_id, startBid: r.start_bid, prebid: r.prebid, ...(r.sold === 1 && { sold: true as const }) });
        out.set(r.car_id, runs);
      }
      return out;
    },

    /** The cars Marhaba's lists showed at their last reading. */
    mhList(): Map<number, MhOnList> {
      const rows = q.mhList.all() as { id: number; permalink: string; sale_day: string | null; seen_at: string }[];
      return new Map(rows.map((r) => [r.id, { permalink: r.permalink, saleDay: r.sale_day, seenAt: r.seen_at }]));
    },

    /**
     * Keeps a reading of Marhaba's lists. When it is complete, the cars it no longer shows are marked as having left them.
     * Gives the cars new to the lists, those whose day changed, and those that left.
     */
    saveMhList(cars: { id: number; permalink: string; saleDay: string | null }[], at: string, complete: boolean): { added: number; moved: number; left: number } {
      let added = 0;
      let moved = 0;
      let left = 0;
      tx(() => {
        for (const c of cars) {
          const row = q.mhListOne.get(c.id) as { sale_day: string | null; left_at: string | null } | undefined;
          if (!row) {
            q.insertMhList.run(c.id, c.permalink, c.saleDay, at, at);
            added += 1;
            continue;
          }
          if (row.left_at !== null) added += 1;
          else if (row.sale_day !== c.saleDay) moved += 1;
          q.updateMhList.run(c.permalink, c.saleDay, at, c.id);
        }
        if (complete) left = Number(q.mhListLeft.run(at, at).changes);
      });
      return { added, moved, left };
    },

    logMhListRead(at: string, pages: number, cars: number, complete: boolean, ms: number): void {
      q.mhListRead.run(at, pages, cars, complete ? 1 : 0, ms);
    },

    lastMhListReadAt(): string | null {
      return (q.lastMhListRead.get() as { at: string } | undefined)?.at ?? null;
    },

    /** The cars that waited for their turn in the sales under way, by sale, as Marhaba's lists last said (mhturns.ts). */
    mhTurns(): Map<number, MhTurns> {
      const rows = q.mhTurns.all() as { sale: number; at: string; waiting: string; most: number; turned: number; moved_at: string }[];
      return new Map(
        rows.map((r) => [r.sale, { sale: r.sale, at: r.at, waiting: JSON.parse(r.waiting) as number[], most: r.most, turned: r.turned === 1, movedAt: r.moved_at }]),
      );
    },

    /** Keeps those of a sale; those of the sales of the days before are forgotten. */
    saveMhTurns(t: MhTurns): void {
      q.dropMhTurns.run(new Date(Date.parse(t.at) - 3 * 86_400_000).toISOString());
      q.saveMhTurns.run(t.sale, t.at, JSON.stringify(t.waiting), t.most, t.turned ? 1 : 0, t.movedAt);
    },

    mhCarGone(id: number, now: string): void {
      q.mhCarGone.run(now, now, id);
    },

    /** The cars to be sold on this Dubai day or later, not sold and still on the site, with when their page was read. Not those that stand in Oman. */
    mhCars(fromDay: string): (MhCar & { readAt: string })[] {
      return (q.mhCars.all(fromDay) as { car: string; read_at: string }[]).map((r) => ({ ...(JSON.parse(r.car) as MhCar), readAt: r.read_at }));
    },

    /**
     * The cars of sales on this Dubai day or later, not known as sold, gone from the site or not: with when their page
     * was read, when it left the site, when the car left Marhaba's lists, and when they last showed it. The site's choice
     * among them is mhShown's; those that stand in Oman are not among them.
     */
    mhShownCars(fromDay: string): MhShownCar[] {
      type Row = { car: string; read_at: string; gone_at: string | null; left_at: string | null; seen_at: string | null };
      return (q.mhShownCars.all(fromDay) as Row[]).map((r) => ({
        ...(JSON.parse(r.car) as MhCar),
        readAt: r.read_at,
        goneAt: r.gone_at,
        leftAt: r.left_at,
        listedAt: r.seen_at,
      }));
    },

    logMhPull(at: string, r: MhPull, ms: number): void {
      q.mhPull.run(at, r.sales, r.listed, r.read, r.added, r.changed, r.gone, r.upcoming, r.held, r.rerun, ms);
    },

    /** The address of a Marhaba car's main photo. */
    mhPhotoOf(id: number): string | null {
      return (q.mhPhoto.get(id) as { photo: string | null } | undefined)?.photo ?? null;
    },

    lastMhPullAt(): string | null {
      return (q.lastMhPull.get() as { at: string } | undefined)?.at ?? null;
    },

    // ---------------------------------------------------------------- Al Wataneya Auctions

    /**
     * Keeps a reading of Al Wataneya's lists. A vehicle whose description changed (not its bids) has its data read again.
     * One already closed that the site dates again, a minute or so later, keeps the close known. When every page was read,
     * the vehicles the lists no longer show are closed (their close is past) or withdrawn.
     */
    saveAwList(cars: AwListed[], at: string, complete: boolean): { added: number; changed: number; closed: number; withdrawn: number } {
      let added = 0;
      let changed = 0;
      let closed = 0;
      let withdrawn = 0;
      /** What, when it changes, sends a vehicle back for its data. */
      const describes = (c: AwListed) =>
        JSON.stringify([c.auctionId, c.objectId, c.title, c.make, c.model, c.year, c.km, c.yard, c.endsAt, c.photo, c.upcoming]);
      tx(() => {
        for (const said of cars) {
          const row = q.getAwCar.get(said.lot) as { listed: string; status: string; changed_at: string } | undefined;
          if (!row) {
            q.insertAwCar.run(said.lot, said.endsAt, JSON.stringify(said), at, at, at);
            added += 1;
            continue;
          }
          const before = JSON.parse(row.listed) as AwListed;
          const by = Date.parse(said.endsAt ?? '') - Date.parse(before.endsAt ?? '');
          const sameSale = Math.abs(by) > 0 && Math.abs(by) < AW_SAME_CLOSE_MS;
          const over = sameSale && (before.endsAt ?? '') <= at && (said.endsAt ?? '') <= at;
          const c = over ? { ...said, endsAt: before.endsAt } : said;
          if (sameSale && !over) moveAwResult(c.lot, before.endsAt ?? '', c.endsAt ?? '');
          const json = JSON.stringify(c);
          const described = describes(before) !== describes(c) || row.status !== 'open';
          if (described) changed += 1;
          q.updateAwCar.run(c.endsAt, json, at, json !== row.listed || row.status !== 'open' ? at : row.changed_at, described ? 1 : 0, c.lot);
        }
        if (complete) {
          const soon = new Date(Date.parse(at) + AW_LEFT_EARLY_MS).toISOString();
          for (const r of q.awLeft.all(at) as { lot: number; ends_at: string | null }[]) {
            const over = r.ends_at !== null && r.ends_at <= soon;
            q.awClose.run(over ? 'closed' : 'withdrawn', at, at, r.lot);
            if (over) closed += 1;
            else withdrawn += 1;
          }
        }
      });
      return { added, changed, closed, withdrawn };
    },

    /** The vehicles on offer, with when their data were read. */
    awDue(): AwDue[] {
      type Row = { lot: number; object_id: string; auction_id: string; ends_at: string | null; data_at: string | null; upcoming: number | null;
        make: string | null; model: string | null; body: string | null; buyer_fee: number | null };
      return (q.awDue.all() as Row[]).map((r) => ({
        lot: r.lot,
        objectId: r.object_id,
        auctionId: r.auction_id,
        endsAt: r.ends_at,
        dataAt: r.data_at,
        upcoming: r.upcoming === 1,
        make: r.make,
        model: r.model,
        body: r.body,
        buyerFee: r.buyer_fee,
      }));
    },

    /** The vehicles on offer at `at` whose data, last read, gave a highest bid. */
    awWithBid(at: string): number {
      return (q.awWithBid.get(at) as { n: number }).n;
    },

    saveAwData(lot: number, data: AwData, at: string): void {
      q.saveAwData.run(JSON.stringify(data), at, lot);
    },

    awReportOf(lot: number): { url: string; status: string; reader: number } | null {
      return (q.awReportOf.get(lot) as { url: string; status: string; reader: number } | undefined) ?? null;
    },

    saveAwReport(lot: number, url: string, report: AwReport | null, status: 'read' | 'generic' | 'none' | 'missing', reader: number, at: string): void {
      q.saveAwReport.run(lot, url, status, report ? JSON.stringify(report) : null, reader, at);
    },

    /** Vehicles whose offers are still open at this moment. */
    awOpenCount(at: string): number {
      return (q.awOpen.get(at) as { n: number }).n;
    },

    /**
     * The vehicles whose offers close at this moment or later, or closed then: on offer, or closed and not withdrawn,
     * with their data and report. The site's choice among them is awShownLots'.
     */
    awShownCars(from: string): AwShownCar[] {
      return (q.awShown.all(from) as unknown as AwShownRow[]).map(awShownOf);
    },

    /** The vehicles whose bids close after `from` and by `to` (UTC), and closed ones, whose last bid is not known yet. */
    awClosing(from: string, to: string): (AwShownCar & { endsAt: string })[] {
      return (q.awClosing.all(from, to) as unknown as AwShownRow[]).map((r) => ({ ...awShownOf(r), endsAt: r.ends_at }));
    },

    /** When a vehicle's data were last read. */
    awDataAtOf(lot: number): string | null {
      return (q.awDataAt.get(lot) as { data_at: string | null } | undefined)?.data_at ?? null;
    },

    /** A late bid moved a vehicle's close: the bid kept with the earlier one goes with it, until a later one replaces it. */
    moveAwClose(lot: number, from: string, to: string, at: string): void {
      tx(() => {
        q.moveAwClose.run({ to, at, lot, from });
        moveAwResult(lot, from, to);
      });
    },

    /** Keeps how a vehicle's sale ended, as read before its close or after it; a reading before it never replaces one after. */
    saveAwResult(lot: number, endsAt: string, bid: number | null, at: string, after: boolean): void {
      q.saveAwResult.run(lot, endsAt, bid, at, after ? 1 : 0);
    },

    /** A reading after a vehicle's close told nothing of its last bid. */
    awNotTold(lot: number, endsAt: string, at: string): void {
      q.awNotTold.run(lot, endsAt, at);
    },

    /** The sales that ended with a bid from `from` to `to` (UTC), with their vehicle; those withdrawn left out. */
    awEnded(from: string, to: string): AwEnded[] {
      type Row = { ends_at: string; bid: number; after: number; listed: string; data: string | null; report: string | null };
      return (q.awEnded.all(from, to) as Row[]).map((r) => ({
        listed: JSON.parse(r.listed) as AwListed,
        data: r.data ? (JSON.parse(r.data) as AwData) : null,
        report: r.report ? (JSON.parse(r.report) as AwReport) : null,
        endsAt: r.ends_at,
        bid: r.bid,
        after: r.after === 1,
      }));
    },

    logAwPull(at: string, r: AwPull, ms: number): void {
      q.awPull.run(at, r.pages, r.listed, r.added, r.changed, r.closed, r.withdrawn, r.read, r.reports, r.complete ? 1 : 0, ms);
    },

    lastAwPullAt(): string | null {
      return (q.lastAwPull.get() as { at: string } | undefined)?.at ?? null;
    },

    /** The address of an Al Wataneya vehicle's main photo. */
    awPhotoOf(lot: number): string | null {
      return (q.awPhoto.get(lot) as { photo: string | null } | undefined)?.photo ?? null;
    },

    // ---------------------------------------------------------------- Al Qaryah Auctions

    /**
     * Keeps the cars of Al Qaryah the extension read on a page, each with what was known of it (alqaryah.ts aqSeenAgain), and
     * the sales it was in: one it was taken out of before it began does not count. All the cars of a day's sale have its hour
     * (aqStart). Gives them back as they stand now.
     *
     * A list dates its cars by the page it is on. Whenever a car's own page then says its sale, the list was right or not:
     * both are counted (AQ_LISTS), for aqShownCars to tell whether the lists can be believed.
     */
    keepAqCars(cars: AqCar[], at: string): AqKept[] {
      const now = Date.parse(at);
      return tx(() => {
        const lists = aqLists();
        const checked = lists.right + lists.wrong;
        const kept = aqOnTime(cars, true).map((seen): AqKept => {
          const { row, before, was, car } = aqWith(seen, at);
          // In the live room, a car the store does not have: its sale is not told, it is not kept.
          if (seen.room && !before) return { ...car, pageAt: null };
          if (before && !was) q.dropAqRuns.run(seen.lot);
          if (was?.sale && !was.sale.own && was.sale.at > at && seen.sale?.own) lists[was.sale.at === seen.sale.at ? 'right' : 'wrong'] += 1;
          const json = JSON.stringify(car);
          const same = was !== null && row?.car === json;
          // Its page read again with nothing new: the hour of the last reading is near enough.
          const pageAt = !seen.damage ? (was ? (row?.page_at ?? null) : null) : same && row.page_at && now - Date.parse(row.page_at) < AQ_PAGE_MS ? row.page_at : at;
          q.saveAqCar.run(car.lot, car.sale?.at ?? null, json, was && row ? row.first_seen_at : at, at, same ? row.changed_at : at, pageAt);
          if (car.sale) {
            if (was?.sale && was.sale.at !== car.sale.at) q.dropAqRun.run(car.lot, at);
            if (car.sale.at > at || !was?.sale) q.saveAqRun.run(car.lot, car.sale.at, car.start);
          }
          return { ...car, pageAt };
        });
        if (lists.right + lists.wrong > checked) q.setMeta.run(AQ_LISTS, JSON.stringify(lists));
        return kept;
      });
    },

    /**
     * These cars of Al Qaryah, read on a page: when it is a list that does not say when the sale it shows is (alqaryah.ts AqListed), with that
     * sale, as far as it is found out (aqDayOf), and the number of its live room.
     */
    aqListed(cars: AqCar[], at: string): { cars: AqCar[]; room: AqRoom | null } {
      const list = cars.find((c) => c.list)?.list;
      if (!list) return { cars, room: null };
      const from = dubaiDay(new Date(Date.parse(at) - AQ_UNDER_WAY_MS));
      const own = cars.flatMap(({ lot }) => {
        const row = q.getAqCar.get(lot) as { car: string } | undefined;
        const sale = row && (JSON.parse(row.car) as AqCar).sale;
        return sale?.own && sale.at > at ? [dubaiDay(new Date(sale.at))] : [];
      });
      const rooms = new Map((q.hallRooms.all('aq') as { sale: number; room: string }[]).map((r) => [String(r.sale).replace(/^(\d{4})(\d\d)/, '$1-$2-'), r.room]));
      const day = aqDayOf(list, { own, rooms, days: q.aqDays.all(from) as unknown as AqDay[] }, Date.parse(at));
      const start = day && aqStart(day, [], false).at;
      const isOn = day && start && Date.parse(start) + AQ_UNDER_WAY_MS > Date.parse(at);
      const sale: AqSale | null = isOn ? { at: start, place: (q.aqDay.get(day) as { place: string | null } | undefined)?.place ?? null, own: false } : null;
      return { cars: cars.map(({ list: its, ...c }) => (its && sale ? { ...c, sale } : c)), room: isOn ? { day, room: list.room } : null };
    },

    /** These cars as they would stand, each with what is known of it: nothing is kept. */
    knownAqCars(cars: AqCar[], at: string): AqKept[] {
      return aqOnTime(cars).map((seen) => {
        const { row, was, car } = aqWith(seen, at);
        return { ...car, pageAt: seen.damage ? at : was ? (row?.page_at ?? null) : null };
      });
    },

    /** Puts the cars of Al Qaryah's sales, from this day in the Emirates on, at the hour of their sale: those kept before all of them had the same
     *  may have a later one. The lists found wrong by such an hour were not: they are counted anew. */
    settleAqSales(from: string): void {
      tx(() => {
        const were = (q.aqDates.all(dubaiAt(from, '00:00')) as { at: string }[]).map(({ at }) => at);
        const starts = new Set([...new Set(were.map((at) => dubaiDay(new Date(at))))].map((day) => aqStart(day, [], true).at));
        if (were.some((at) => !starts.has(at))) q.setMeta.run(AQ_LISTS, JSON.stringify({ right: 0, wrong: 0 }));
      });
    },

    /**
     * The cars of Al Qaryah whose sale starts at this moment or later, or started then. Those dated by a list alone are left
     * out once the lists were found wrong more than a few times: their sale is then not known.
     */
    aqShownCars(from: string): AqKept[] {
      const { right, wrong } = aqLists();
      const believed = wrong < 2 || wrong * 5 < right;
      return (q.aqShown.all(from) as { car: string; page_at: string | null }[])
        .map((r) => ({ ...(JSON.parse(r.car) as AqCar), pageAt: r.page_at }))
        .filter((c) => believed || c.sale?.own);
    },

    /** Every car's sales, the earliest first. */
    aqRuns(): Map<number, AqRun[]> {
      const out = new Map<number, AqRun[]>();
      for (const r of q.aqRuns.all() as { lot: number; sale_at: string; start_bid: number | null }[]) {
        const runs = out.get(r.lot) ?? [];
        runs.push({ at: r.sale_at, start: r.start_bid });
        out.set(r.lot, runs);
      }
      return out;
    },

    /** The address of the main photo of a car of Al Qaryah. */
    aqPhotoOf(lot: number): string | null {
      return (q.aqPhoto.get(lot) as { photo: string | null } | undefined)?.photo ?? null;
    },

    /** When a car of Al Qaryah was last read. */
    lastAqSeenAt(): string | null {
      return (q.lastAqSeen.get() as { at: string | null }).at;
    },

    /** When each car of its sale that starts then was last read, on whichever page of its site, and the run number the last one to
     *  say it gave: by their lot numbers. */
    aqSeen(sale: string): Map<number, { at: string; run: number | null }> {
      return new Map((q.aqSeen.all(sale) as unknown as { lot: number; at: string; run: number | null }[]).map(({ lot, ...r }) => [lot, r]));
    },

    /**
     * Keeps the sales the calendar of Al Qaryah announces: from its first day to its last, a sale it does not give any more is
     * called off. An hour known is not lost when the calendar comes back without it. Says whether anything changed.
     */
    keepAqDays(calendar: AqCalendar, at: string): boolean {
      return tx(() => {
        q.dropAqDays.run(calendar.from);
        const known = new Map((q.aqDays.all(calendar.from) as unknown as AqDay[]).map((d) => [d.day, d]));
        let changed = false;
        for (const { day, place, time } of calendar.sales) {
          const was = known.get(day);
          known.delete(day);
          const hour = time ?? (was?.place === place ? was.time : null);
          if (!was || was.place !== place || was.time !== hour) changed = true;
          q.saveAqDay.run(day, place, hour, at);
        }
        for (const day of known.keys()) {
          if (day > calendar.to) continue;
          q.dropAqDay.run(day);
          changed = true;
        }
        return changed;
      });
    },

    /** The sales its calendar announces, from a day in the Emirates. */
    aqDays(from: string): AqDay[] {
      return (q.aqDays.all(from) as unknown as AqDay[]).map((d) => ({ ...d }));
    },

    // ---------------------------------------------------------------- PLC Auction

    /**
     * Keeps the cars of PLC Auction the extension read on a page, each with what was known of it (plc.ts plSeenAgain). Its
     * number there names one car for good. Gives them back as they stand now.
     */
    keepPlCars(cars: PlCar[], at: string): PlKept[] {
      const now = Date.parse(at);
      return tx(() =>
        cars.map((seen): PlKept => {
          const { id, row, car, bidAt } = plWith(seen, at);
          const json = JSON.stringify(car);
          const same = row?.car === json;
          const pageAt = !seen.page ? (row?.page_at ?? null) : same && row?.page_at && now - Date.parse(row.page_at) < AQ_PAGE_MS ? row.page_at : at;
          q.savePlCar.run(id, car.endsAt, json, row?.first_seen_at ?? at, at, same && row ? row.changed_at : at, bidAt, pageAt);
          return { ...car, bidAt, pageAt };
        }),
      );
    },

    /** These cars as they would stand, each with what is known of it: nothing is kept. */
    knownPlCars(cars: PlCar[], at: string): PlKept[] {
      return cars.map((seen) => {
        const { row, car, bidAt } = plWith(seen, at);
        return { ...car, bidAt, pageAt: seen.page ? at : (row?.page_at ?? null) };
      });
    },

    /** The cars of PLC Auction whose auction ends at this moment or later, or ended then: the soonest first. */
    plShownCars(from: string): PlKept[] {
      return (q.plShown.all(from) as { car: string; bid_at: string | null; page_at: string | null }[]).map((r) => ({
        ...(JSON.parse(r.car) as PlCar),
        bidAt: r.bid_at,
        pageAt: r.page_at,
      }));
    },

    /** When a car of PLC Auction was last read. */
    lastPlSeenAt(): string | null {
      return (q.lastPlSeen.get() as { at: string | null }).at;
    },

    // ---------------------------------------------------------------- Copart

    /** Keeps the cars of Copart the extension read on a page, each with what was known of it (copart.ts cpSeenAgain): its number
     *  there names one car for good. Gives them back as they stand now. */
    keepCpCars(cars: CpRead[], at: string): CpKept[] {
      const now = Date.parse(at);
      return tx(() =>
        cars.map((seen): CpKept => {
          const { row, car, bidAt, datedAt } = cpWith(seen, at);
          const json = JSON.stringify(car);
          const same = row?.car === json;
          const pageAt = !seen.page ? (row?.page_at ?? null) : same && row?.page_at && now - Date.parse(row.page_at) < AQ_PAGE_MS ? row.page_at : at;
          q.saveCpCar.run(car.lot, car.at, json, row?.first_seen_at ?? at, at, same && row ? row.changed_at : at, bidAt, pageAt, datedAt);
          return { ...car, bidAt, pageAt, datedAt };
        }),
      );
    },

    /** These cars as they would stand, each with what is known of it: nothing is kept. */
    knownCpCars(cars: CpRead[], at: string): CpKept[] {
      return cars.map((seen) => {
        const { row, car, bidAt, datedAt } = cpWith(seen, at);
        return { ...car, bidAt, pageAt: seen.page ? at : (row?.page_at ?? null), datedAt };
      });
    },

    /** The cars of Copart whose sale starts at this moment or later: the soonest first. */
    cpShownCars(from: string): CpKept[] {
      return (q.cpShown.all(from) as { car: string; bid_at: string | null; page_at: string | null; dated_at: string }[]).map((r) => ({
        ...(JSON.parse(r.car) as CpCar),
        bidAt: r.bid_at,
        pageAt: r.page_at,
        datedAt: r.dated_at,
      }));
    },

    /** When a car of Copart was last read. */
    lastCpSeenAt(): string | null {
      return (q.lastCpSeen.get() as { at: string | null }).at;
    },

    /**
     * Keeps the sales its calendar announces. A sale to come that a page showing whole days does not have, be it known by its cars alone, is
     * called off (copart.ts cpNotHeld); but one so close that the calendar may have dropped it already, as nobody knows how long before their
     * hour it does: a day, until it is seen to have one closer than that. A page read before the last one says nothing.
     */
    keepCpDays({ readAt, from, to, sales, unsure }: CpCalendar): void {
      tx(() => {
        const last = JSON.parse((q.getMeta.get(CP_CALENDAR) as { value: string } | undefined)?.value ?? 'null') as { at: string; near: number } | null;
        if (last && readAt < last.at) return;
        const read = Date.parse(readAt);
        const known = new Map((q.cpDays.all('') as unknown as CpKnownDay[]).map((d) => [d.at, d]));
        for (const { at, place, yard } of sales) {
          const seen = known.get(at)?.seenAt;
          q.saveCpDay.run(at, place, yard, seen && seen > readAt ? seen : readAt, null);
        }
        q.dropCpDays.run(new Date(read - CP_DAYS_MS).toISOString());
        if (!from || !to) return;
        const near = Math.min(last?.near ?? CP_NEAR_MS, ...sales.map((s) => Date.parse(s.at) - read).filter((ms) => ms > 0));
        q.setMeta.run(CP_CALENDAR, JSON.stringify({ at: readAt, near }));
        const [given, days, asked] = [new Set(sales.map((s) => s.at)), new Set(sales.map((s) => cpSaleId(s.at))), new Set(unsure.map(cpSaleId))];
        for (const at of new Set([...known.keys(), ...(q.cpSaleHours.all(from, to) as { at: string }[]).map((r) => r.at)])) {
          if (at <= readAt || at < from || at >= to || given.has(at)) continue;
          const was = known.get(at);
          // Its day has one still, at another hour.
          if (days.has(cpSaleId(at))) q.dropCpDay.run(at);
          else if (Date.parse(at) - read >= near && !asked.has(cpSaleId(at))) q.saveCpDay.run(at, was?.place ?? null, was?.yard ?? null, was?.seenAt ?? null, readAt);
        }
      });
    },

    /** What its calendar said of the sales that start at this moment or later. */
    cpDays(from: string): CpKnownDay[] {
      return (q.cpDays.all(from) as unknown as CpKnownDay[]).map((d) => ({ ...d }));
    },

    // ---------------------------------------------------------------- Gulf Cars Auction

    gcSales,

    /** Keeps the sales its calendar announces now (UTC `at`). Gives back what changed, in words for the log. */
    keepGcSales(sales: GcSale[], at: string): string[] {
      return tx(() => {
        const said: string[] = [];
        const was = new Map(gcSales().map((s) => [s.id, s]));
        for (const s of sales) {
          const k = was.get(s.id);
          was.delete(s.id);
          if (k && !k.offAt && k.startsAt === s.startsAt && k.branch === s.branch && k.total === s.total) continue;
          q.saveGcSale.run(s.id, s.startsAt, s.branch, s.total, at);
          const few = gcSales().some((x) => x.id === s.id && x.few) ? ', too few for a real one: left out' : '';
          said.push(`sale ${s.id} ${!k ? 'announced' : k.offAt ? 'announced again' : k.startsAt !== s.startsAt ? `moved from ${k.startsAt}` : 'changed'}: ${s.startsAt}, ${s.total ?? '?'} cars${few}`);
        }
        for (const k of was.values()) {
          if (k.offAt) continue;
          q.offGcSale.run(at, k.id);
          said.push(`sale ${k.id} of ${k.startsAt} no longer announced`);
        }
        q.setMeta.run(GC_READ, at);
        return said;
      });
    },

    /**
     * Keeps all the cars a sale's list has now (UTC `at`). `upTo`: the furthest run number its hall has come to, when it is followed. A car the
     * list no longer has had its turn, unless its number is well after that one (GC_EARLY), or the sale has not begun: it was withdrawn. One that
     * comes back from an earlier sale keeps it among those it was in.
     */
    keepGcCars(sale: number, cars: GcCar[], at: string, upTo: number | null = null): GcChanges {
      return tx(() => {
        const res = { added: 0, changed: 0, over: 0, withdrawn: 0 };
        const sales = new Map(gcSales().map((s) => [s.id, s]));
        const startsAt = sales.get(sale)?.startsAt ?? at;
        for (const c of cars) {
          const row = q.getGcCar.get(c.id) as { sale: number; car: string; first_seen_at: string; gone_at: string | null; withdrawn: number } | undefined;
          const was = row && (JSON.parse(row.car) as GcCar & { before?: GcRun[] });
          const from = row && row.sale !== sale ? sales.get(row.sale) : undefined;
          const held = from && !from.off && row!.withdrawn !== 1 && from.startsAt <= at && from.startsAt < startsAt;
          const before = [...(was?.before ?? []), ...(held ? [{ sale: from.id, at: from.startsAt, start: was?.start ?? null }] : [])].slice(-GC_BEFORE);
          const json = JSON.stringify({ ...c, ...(before.length ? { before } : {}) });
          if (row?.sale === sale && row.car === json && !row.gone_at) continue;
          q.saveGcCar.run(c.id, sale, json, row?.first_seen_at ?? at, at);
          res[row ? 'changed' : 'added'] += 1;
        }
        const here = new Set(cars.map((c) => c.id));
        const kept = (q.gcIn.all(sale) as { id: number; car: string; gone_at: string | null; withdrawn: number }[]).map((r) => ({ ...r, run: (JSON.parse(r.car) as GcCar).run }));
        // The hall may have called back a car it had left aside: those that had their turn before it tell how far it had come.
        const reached = upTo === null ? Infinity : Math.max(upTo, ...kept.flatMap((r) => (r.gone_at && !r.withdrawn ? (r.run ?? []) : [])));
        const toCome = kept.flatMap((r) => (!r.gone_at && r.run !== null && r.run > reached ? r.run : []));
        for (const { id, run, gone_at } of kept) {
          if (gone_at || here.has(id)) continue;
          const isAhead = (run ?? 0) > reached;
          const withdrawn = at < startsAt || (isAhead && toCome.filter((n) => n < run!).length >= GC_EARLY);
          q.goneGcCar.run(at, withdrawn ? 1 : isAhead ? 2 : 0, id);
          res[withdrawn ? 'withdrawn' : 'over'] += 1;
        }
        q.readGcSale.run(at, sale);
        return res;
      });
    },

    /** The furthest run number whose car had its turn in a sale, those called early aside; 0 when none had. */
    gcReached(sale: number): number {
      return (q.gcReached.get(sale) as { run: number | null }).run ?? 0;
    },

    /** The cars of its sales that start at this moment or later, but for those not shown; the soonest first. */
    gcShownCars(from: string): GcKept[] {
      const sales = new Map(gcSales().map((s) => [s.id, s]));
      type Row = { sale: number; car: string; changed_at: string; gone_at: string | null; withdrawn: number; listed_at: string | null; left_at: string | null };
      return (q.gcFrom.all(from) as Row[]).flatMap((r): GcKept[] => {
        const sale = sales.get(r.sale)!;
        const car = JSON.parse(r.car) as GcCar & { before?: GcRun[] };
        if (sale.off) return [];
        return [{ ...car, sale, before: car.before ?? [], changedAt: r.changed_at, goneAt: r.gone_at, withdrawn: r.withdrawn === 1, listedAt: r.listed_at, leftAt: r.left_at }];
      });
    },

    /** The cars whose turn was over at this moment or later (UTC), of the sales that have none left to come; but for those not shown. */
    gcPast(from: string): GcPast[] {
      const off = new Set(gcSales().flatMap((s) => (s.off ? s.id : [])));
      return (q.gcPast.all(from) as unknown as GcPast[]).filter((c) => !off.has(c.sale));
    },
    /** Such a car is offered again at that moment, or is no longer since then; and all those the house offers were read then. */
    gcOffered: (id: number, at: string): void => void q.gcOffered.run(at, id),
    gcLeft: (id: number, at: string): void => void q.gcLeft.run(at, id),
    gcOfferedRead: (at: string): void => void q.setMeta.run(GC_OFFERED, at),
    lastGcOfferedAt: (): string | null => (q.getMeta.get(GC_OFFERED) as { value: string } | undefined)?.value ?? null,

    /** Its sales, but for those not shown, with the hour and the number of cars of each: one added, moved or removed changes it. */
    gcDays(): string {
      return gcSales().flatMap((s) => (s.off ? [] : [`${s.id} ${s.startsAt} ${s.total}`])).join(', ');
    },

    /** The address of a car's first photo, on the server of its house's photos. */
    gcPhotoOf(id: number): string | null {
      const row = q.gcCar.get(id) as { car: string } | undefined;
      return row ? (JSON.parse(row.car) as GcCar).photo : null;
    },

    /** When its calendar was last read. */
    lastGcAt(): string | null {
      return (q.getMeta.get(GC_READ) as { value: string } | undefined)?.value ?? null;
    },

    // ---------------------------------------------------------------- what the photos show

    /**
     * The addresses of the photos of a car to look at (sight.ts), on its house's own server, Emirates Auction's with [w] and [h] to fill in
     * (normalize.ts photoAt). None for the cars whose photos the extension sends, nor before the car's page was read.
     */
    photosToSee(house: string, id: number): string[] {
      const list = (row: unknown) => JSON.parse((row as { photos: string | null } | undefined)?.photos ?? '[]') as string[];
      if (house === 'ea') {
        const { detail } = (q.getLot.get(id) as unknown as LotRow | undefined) ?? { detail: null };
        return detail ? eaViews((JSON.parse(detail) as LotDetail).photos) : [];
      }
      if (house === 'mh') return someOf(list(q.mhPhotos.get(id)));
      if (house === 'aw') return someOf(list(q.awPhotos.get(id)));
      const row = house === 'gc' ? q.gcCar.get(id) : house === 'aq' ? q.getAqCar.get(id) : undefined;
      const { views, photo } = JSON.parse((row as { car: string } | undefined)?.car ?? '{}') as Partial<Pick<GcCar | AqCar, 'views' | 'photo'>>;
      return views?.length ? someOf(views) : photo ? [photo] : [];
    },

    /** What was seen of each car, by its key on the site, and when. */
    sightings(): Map<string, Sighting> {
      type Row = { car: string; of: string; version: number; sight: string | null; doubt: number; tries: number; at: string };
      return new Map(
        (q.sights.all() as Row[]).map((r) => [
          r.car,
          { of: r.of ? r.of.split(' ') : [], version: r.version, sight: r.sight === null ? null : (JSON.parse(r.sight) as Sight), doubt: r.doubt === 1, tries: r.tries, at: r.at },
        ]),
      );
    },

    /** The same, of the cars of which something could be told: what the repairs are worked out with (repairs.ts). */
    sights(): Map<string, Sight> {
      return new Map([...this.sightings()].flatMap(([car, { sight }]) => (sight ? [[car, sight] as const] : [])));
    },

    saveSighting: (car: string, s: Sighting): void =>
      void q.saveSight.run(car, s.of.join(' '), s.version, s.sight && JSON.stringify(s.sight), Number(s.doubt), s.tries, s.at),
    /** Those of cars looked at before that time: long gone from the site. */
    dropSightings: (before: string): number => Number(q.dropSights.run(before).changes),

    /** The cars sent together to be looked at, whose answers are still to come, the first sent first. */
    sightBatches(): { id: string; cars: SentToSee[]; at: string }[] {
      return (q.sightBatches.all() as { id: string; cars: string; at: string }[]).map((r) => ({ ...r, cars: JSON.parse(r.cars) as SentToSee[] }));
    },
    saveSightBatch: (id: string, cars: SentToSee[], at: string): void => void q.saveSightBatch.run(id, JSON.stringify(cars), at),
    dropSightBatch: (id: string): void => void q.dropSightBatch.run(id),

    // ---------------------------------------------------------------- the sales in the hall

    /** What is seen now of cars of a house's sales in the hall: each takes the place of what was known of it in that sale. */
    saveHallCars(house: string, cars: HallCar[], at: string): void {
      db.exec('BEGIN');
      try {
        for (const c of cars) q.saveHallCar.run(house, c.sale, c.car, c.run, c.up, c.done, c.bid, c.green === null ? null : Number(c.green), c.greenBid, c.lane, c.given ?? null, at);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    /** What was seen of a house's cars in its sales in the hall, for those whose place there changed since then. */
    hallCars(house: string, since: string): HallCar[] {
      const rows = q.hallCars.all(house, since) as unknown as (Omit<HallCar, 'green'> & { green: number | null })[];
      return rows.map((r) => ({ ...r, green: r.green === null ? null : r.green === 1 }));
    },

    /** A house's sale was seen to end in its hall, at that time (UTC), or goes on until then at least; null: as its house says. */
    saveHallEnd(house: string, sale: number, over: string | null): void {
      if (over === null) q.dropHallEnd.run(house, sale);
      else q.saveHallEnd.run(house, sale, over);
    },

    /** When each of a house's sales was seen to end in its hall (UTC), or until when it goes on at least, by sale. */
    hallEnds(house: string): Map<number, string> {
      return new Map((q.hallEnds.all(house) as unknown as { sale: number; over: string }[]).map((r) => [r.sale, r.over]));
    },

    /** The number of the live room of a sale, in the address of its page; null: it is not known after all. */
    saveHallRoom(house: string, sale: number, room: string | null): void {
      if (room === null) q.dropHallRoom.run(house, sale);
      else q.saveHallRoom.run(house, sale, room);
    },

    /** The numbers of a house's rooms, by sale. */
    hallRooms(house: string): Map<number, string> {
      return new Map((q.hallRooms.all(house) as unknown as { sale: number; room: string }[]).map((r) => [r.sale, r.room]));
    },

    close() {
      db.close();
    },
  };
}
