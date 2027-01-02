/**
 * Gulf Cars Auction (gulfcarauction.com): live sales of used, damaged and insurers' cars, held in its yard of Al Sajaa, Sharjah, and online
 * at the same time, several evenings a week. Its site is open to programs (its robots file closes nothing), and all its public pages show
 * comes from one service, which is asked a few questions, slowly, one at a time (config.ts gapByHost):
 *
 *   its calendar: the sales it announces, each with its day, its hour and how many cars it has. It names the next ones as it publishes them.
 *   the cars of each: their own facts, their photos, their starting price and their place in the order of the sale.
 *   while a sale runs, whether the car on the block is still in it. The house takes a car off its site as soon as its turn is over, sold or
 *   not: the order of the hall is known without being in its live room, which asks for an account. The bids placed there and the hall's
 *   light are not in the public answers: the site does not have them.
 *   after a sale, which of its cars the house offers again. It puts them back among all its cars once the sale is closed, all but those sold
 *   there, and takes one off later when it is sold after all (readOffered).
 *
 * Facts of the cars only. The same answers hold a car's chassis number, its seller, the house's own notes on it and what is the visitor's
 * own: none of these is ever read, kept nor written in the log (carOf takes named fields, one by one). Nothing that asks for an account is
 * called, and no bid is placed.
 */
import { KEPT_MS } from '../../prototype/src/lib/outcome.ts';
import { getJson, getStatus } from './http.ts';
import { dubaiAt, mhSaleOver } from './marhaba.ts';
import { whole, words } from './sent.ts';
import { someOf } from './sight.ts';
import type { GcChanges, GcSaleKept, Store } from './store.ts';

export const GC_NAME = 'Gulf Cars Auction';
const SITE = 'https://www.gulfcarauction.com';
/** All its cars: where one of them is looked for once its own page is gone. */
export const GC_LIST = `${SITE}/all-vehicle`;
/** A car's own page there, by the house's reference of it. The page goes with the car, as soon as its turn is over. */
export const gcPageOf = (lot: string): string => `${GC_LIST}/${lot}`;
const API = 'https://backend.gulfcarauction.com/api/v1';

/** A sale its calendar announces. */
export interface GcSale {
  /** The number the house gives it. */
  id: number;
  /** UTC. */
  startsAt: string;
  /** "Al Sajaa, Sharjah". */
  branch: string | null;
  /** The cars put in it, those that have come up since included. */
  total: number | null;
}

/** Its house tries its own site now and then with a sale of a few made-up cars, bids on them included, and its calendar announces it as any
 *  other. A real one is announced with more than a hundred: one of fewer than so many is left out, for as long as it has no more. */
export const GC_FEWEST = 10;

/** A car of one of its sales. */
export interface GcCar {
  /** Its number, for good. */
  id: number;
  /** The house's reference of it, which its page is named by. */
  lot: string;
  year: number | null;
  make: string;
  model: string | null;
  /** What its meter reads, and in which unit: the cars made for North America read in miles. */
  odometer: number | null;
  unit: 'mi' | 'km' | null;
  /** The house says that its meter does not tell its true mileage. */
  wrong: boolean;
  body: string | null;
  color: string | null;
  fuel: string | null;
  gearbox: string | null;
  /** Sold with its key; null when the house does not say. */
  keys: boolean | null;
  /** The damage it is declared with ("Front End"), empty when the house declares none; null when it says that it does not know. */
  damage: string[] | null;
  /** How the house says it is: "Run & Drive", "Ready", "No Damage Records". */
  state: string[];
  /** Its place in the order of its sale. */
  run: number | null;
  /** AED: its starting price. */
  start: number | null;
  /** Its first photo, on the server of the house's photos, and how many it has. */
  photo: string | null;
  photos: number;
  /** Those to look at for its damage (sight.ts); absent from a car read before they were kept. */
  views?: string[];
}

/** A car of a sale still to come up: all that is needed to follow the hall. */
export interface GcTurn {
  id: number;
  lot: string;
  run: number;
  /** "TOYOTA CAMRY", as its house writes it, and its year. */
  name: string;
  year: number | null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Its hours, as it writes them: "31/01/2027 05:30 pm", in Dubai. */
const WHEN = /^(\d\d)\/(\d\d)\/(\d{4})\s+(\d{1,2}):(\d\d)\s*([ap])m$/i;
function whenOf(v: unknown): string | null {
  const [, day, month, year, hour, minutes, half] = WHEN.exec(typeof v === 'string' ? v.trim() : '') ?? [];
  if (!half) return null;
  return dubaiAt(`${year}-${month}-${day}`, `${(Number(hour) % 12) + (half.toLowerCase() === 'p' ? 12 : 0)}:${minutes}`);
}

/** A place out of the Emirates: Raynlens keeps to the cars that stand there. */
const ABROAD = /\b(?:oman|muscat|seeb|barka|sohar|salalah|nizwa|bahrain|manama|saudi|riyadh|jeddah|dammam|qatar|doha|kuwait|iraq)\b/i;

/**
 * The sales its calendar announces in the Emirates, the soonest first: by day, a list of sales (an empty list when it announces none). Null
 * when the answer is not one we know.
 */
export function readSales(answer: unknown): GcSale[] | null {
  const days = Array.isArray(answer) ? (answer.length ? null : []) : isObj(answer) ? Object.values(answer) : null;
  if (!days?.every(Array.isArray)) return null;
  const all = days.flat().filter(isObj);
  const sales = all.flatMap((o): GcSale[] => {
    const id = whole(o.id, 1, 99_999_999);
    const startsAt = whenOf(o.auction_at);
    if (id === null || !startsAt || [o.auction_yard_name, o.location_name].some((x) => typeof x === 'string' && ABROAD.test(x))) return [];
    return [{ id, startsAt, branch: words(o.auction_yard_name, 60), total: whole(o.total_vehicles, 0, 5_000) }];
  });
  // Days with sales none of which can be read: the page has changed.
  if (all.length && !all.some((o) => whenOf(o.auction_at))) return null;
  return sales.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id - b.id);
}

/** "12,345 Mi". Its pages write 0 or 1 for a meter that was not read. */
const METER = /^\s*([\d,\s]+)(?:\.\d+)?\s*(mi|km)/i;
function meterOf(v: unknown): Pick<GcCar, 'odometer' | 'unit'> {
  const [, figures, unit] = METER.exec(typeof v === 'string' ? v : '') ?? [];
  const odometer = whole(figures ? Number(figures.replace(/[,\s]/g, '')) : null, 2, 2_000_000);
  return { odometer, unit: odometer !== null && unit ? (unit.toLowerCase() as 'mi' | 'km') : null };
}

/** What it writes among the damage of a car it declares none of; and what it writes when it does not know. */
const UNHURT = /^(?:as\s+is|ready|clean\s+title|no\s+(?:visible\s+)?damages?(?:\s+(?:records?|history))?)$/i;
const UNTOLD = /^(?:un\s*known|no\s+info(?:rmation)?|not\s+(?:known|specified))$/i;
/** Every car is sold as is, where is: said of one, it tells nothing more. */
const AS_IS = /^as\s+is$/i;

/** The damage a car is declared with, and how it is said to be. */
function conditionOf(o: Obj): Pick<GcCar, 'damage' | 'state'> {
  const said = [...new Set([o.primary_damage, o.secondary_damage].flatMap((x) => words(x, 40) ?? []))].filter((x) => !UNTOLD.test(x));
  const damage = said.filter((x) => !UNHURT.test(x));
  const drives = words(o.highlight, 40);
  return {
    damage: said.length ? damage : null,
    state: [...(drives && !UNTOLD.test(drives) ? [drives] : []), ...(damage.length ? [] : said.filter((x) => !AS_IS.test(x)))],
  };
}

/** Its photos are the files of one folder: its documents are in others, and are never taken for a photo. */
const PHOTO = /^https:\/\/gca-storage\.s3\.ap-south-1\.amazonaws\.com\/uploads\/vehicles\/[\w./%-]+\.(?:jpe?g|png|webp)$/i;
/** Its references: capitals, then figures mostly. A chassis number is longer. */
const LOT = /^[A-Z]{2}[A-Z\d]{3,12}$/i;
/** Petrol is "gas" on the papers of some imported cars. */
const FUELS: Record<string, string> = { gas: 'Petrol', gasoline: 'Petrol', 'hybrid engine': 'Hybrid' };

/** One car of a list; null when it has no number, no reference, without which nothing leads to it, or no make. */
export function carOf(o: Obj): GcCar | null {
  const id = whole(o.id, 1, 999_999_999);
  const lot = typeof o.lot_number === 'string' && LOT.test(o.lot_number.trim()) ? o.lot_number.trim() : null;
  const make = words(o.make, 40);
  if (id === null || !lot || !make) return null;
  const photos = (Array.isArray(o.vehicle_images) ? o.vehicle_images : []).filter(isObj).flatMap((i) => (typeof i.url === 'string' && PHOTO.test(i.url) ? [i.url] : []));
  const fuel = words(o.fuel_type, 30);
  return {
    id,
    lot,
    year: whole(Number(o.year), 1950, 2100),
    make,
    model: words(o.model, 60),
    ...meterOf(o.odometer),
    wrong: /^not\s+actual$/i.test(String(o.mileage_type).trim()),
    body: words(o.body_style, 30),
    color: words(o.color, 30),
    fuel: fuel && (FUELS[fuel.toLowerCase()] ?? fuel),
    gearbox: words(o.transmission, 30),
    keys: o.keys === 'Yes' ? true : o.keys === 'No' ? false : null,
    ...conditionOf(o),
    run: whole(o.item_number, 1, 5_000),
    start: whole(o.start_bid_amount, 1, 50_000_000),
    photo: photos[0] ?? null,
    photos: photos.length,
    views: someOf(photos),
  };
}

/** One page of a list of cars: its cars, how many the whole list has, and its pages. */
interface Page<T> {
  cars: T[];
  total: number;
  pages: number;
}
/** Null when it is not one we know. `one`: what is read of each car, null when it is none. */
function pageOf<T>(answer: unknown, one: (o: Obj) => T | null): Page<T> | null {
  if (!isObj(answer) || !Array.isArray(answer.data) || !isObj(answer.meta)) return null;
  const total = whole(answer.meta.total, 0, 100_000);
  const pages = whole(answer.meta.last_page, 1, 1_000);
  const rows = answer.data.filter(isObj);
  const cars = rows.flatMap((o) => one(o) ?? []);
  // Rows none of which is a car: the page has changed.
  return total === null || pages === null || (rows.length > 0 && !cars.length) ? null : { cars, total, pages };
}
export const readCars = (answer: unknown): Page<GcCar> | null => pageOf(answer, carOf);
/** Of each car, its number alone. */
const readNumbers = (answer: unknown) =>
  pageOf(answer, (o) => {
    const id = whole(o.id, 1, 999_999_999);
    return id === null ? null : { id };
  });

/** Cars asked for at once: its service gives this many at most. */
const PAGE = 100;
/** Its lists have no order of their own: one page after the other, asked for in that of the cars' numbers, none is given twice nor left out. */
const listOf = (path: string, page: number) => `${API}/lot/${path}?page=${page}&limit=${PAGE}&order_by_column=id&order_by=ASC`;
/** A hundred cars take it four to five seconds. */
const LIST_MS = 45_000;
/** A list that changes while it is read is read again, this many times in all. */
const TRIES = 3;

/** All the cars a list has now. Null while its pages do not fit together, a car having left between two of them. `ends`: that list may be gone,
 *  and has then no car. */
async function askList<T extends { id: number }>(path: string, read: (answer: unknown) => Page<T> | null, stopping: () => boolean, ends = false): Promise<T[] | null> {
  for (let n = 0; n < TRIES && !stopping(); n += 1) {
    const cars = new Map<number, T>();
    let total: number | null = null;
    let page = 1;
    for (let pages = 1; page <= pages && !stopping(); page += 1) {
      const { data } = await getJson(listOf(path, page), { retries: 1, timeoutMs: LIST_MS });
      const got = read(data);
      if (!got) {
        if (data === null && ends) return [];
        throw new Error('a list of its cars is not one we know');
      }
      if (total !== null && got.total !== total) break;
      ({ total, pages } = got);
      for (const c of got.cars) cars.set(c.id, c);
      if (page === pages) return [...cars.values()];
    }
  }
  return null;
}

/** All the cars a sale's list has now; none once the sale is over, its list being gone with it. */
export const askCars = (sale: number, stopping: () => boolean = () => false): Promise<GcCar[] | null> => askList(`in-auction-vehicles/${sale}`, readCars, stopping, true);
/** The numbers of all the cars it offers now, in a sale or not. */
export const askOffered = async (stopping: () => boolean = () => false): Promise<Set<number> | null> => {
  const cars = await askList('search/vehicles', readNumbers, stopping);
  return cars && new Set(cars.map((c) => c.id));
};

/** The sales it announces now. */
async function askSales(): Promise<GcSale[]> {
  const sales = readSales((await getJson(`${API}/auctions/calendar`, { retries: 1 })).data);
  if (!sales) throw new Error('its calendar is not one we know');
  return sales;
}

/** Whether a car is on its site: its page is gone as soon as its turn is over, and is there again once the car is offered again. Only that is
 *  asked for, not what the page says. */
async function isThere(lot: string): Promise<boolean> {
  return (await getStatus(`${API}/lot-details/${lot}`, { retries: 1, timeoutMs: 15_000 })) !== 404;
}

const MINUTE = 60_000;
/** A sale may begin a little before its hour. */
const EARLY_MS = 2 * MINUTE;
/** The sales whose hall may be going on now, by the hour announced for each: `over`, those known to be over. */
export const underWay = (sales: GcSaleKept[], now: number, over: (sale: number) => boolean = () => false): GcSaleKept[] =>
  sales.filter((s) => !s.off && now >= Date.parse(s.startsAt) - EARLY_MS && now < mhSaleOver(null, s.startsAt) && !over(s.id));

/** The cars of a sale to come are all asked for this often, and as soon as the calendar changes it. */
const AGAIN_MS = 30 * MINUTE;
/** A sale that began before that is no longer looked at. */
const OLD_MS = 48 * 60 * MINUTE;

/** The house closes a sale a few minutes after its last car: its cars are looked for among all those it offers from then on. */
const CLOSED_MS = 5 * MINUTE;
/** As often until what became of each one is known, for so long at most; then this often, for some of those offered again leave days later, sold
 *  after all. */
const CLOSES_MS = 6 * 60 * MINUTE;
const OFFERED_MS = 120 * MINUTE;
/** A car still offered KEPT_MS after its turn was not sold there: past that, one is no longer looked for. */
const LOOKED_MS = KEPT_MS + 24 * 60 * MINUTE;
export const isKept = ({ goneAt, listedAt }: { goneAt: string | null; listedAt: string | null }): boolean =>
  goneAt !== null && listedAt !== null && Date.parse(listedAt) >= Date.parse(goneAt) + KEPT_MS;

/** What became of the cars that had their turn in its sales, by all those it offers now: how many it offers again, no longer offers, and still
 *  offers days later (isKept), that were not known to be so before. */
export type GcOffered = Record<'back' | 'left' | 'kept', number>;

/** What it asks its house. */
export interface GcOfferedAsks {
  there: (lot: string) => Promise<boolean>;
  offered: (stopping: () => boolean) => Promise<Set<number> | null>;
}

/**
 * Looks for the cars of the sales held lately among all those the house offers, when that is due; null otherwise, and when they could not be read.
 * The first reading that shows cars of a sale again tells that the house has closed it: from the next one on, those that are not there have left.
 * The page of each of these is asked for too, as the list may have missed it.
 */
export async function readOffered(
  store: Pick<Store, 'gcPast' | 'gcOffered' | 'gcLeft' | 'gcOfferedRead' | 'lastGcOfferedAt'>,
  { stopping = () => false, now = Date.now, ask = { there: isThere, offered: askOffered } }: { stopping?: () => boolean; now?: () => number; ask?: GcOfferedAsks } = {},
): Promise<GcOffered | null> {
  const t = now();
  const past = store.gcPast(new Date(t - LOOKED_MS).toISOString());
  const since = t - (Date.parse(store.lastGcOfferedAt() ?? '') || 0);
  const sales = new Map<number, { over: number; closed: boolean; unsure: boolean; looks: boolean }>();
  for (const c of past) {
    const s = sales.get(c.sale) ?? { over: 0, closed: false, unsure: false, looks: false };
    s.over = Math.max(s.over, Date.parse(c.goneAt));
    s.closed ||= c.listedAt !== null;
    s.unsure ||= c.listedAt === null && c.leftAt === null;
    s.looks ||= c.leftAt === null && !isKept(c);
    sales.set(c.sale, s);
  }
  const isDue = ({ over, unsure, looks }: { over: number; unsure: boolean; looks: boolean }) =>
    looks && t - over >= CLOSED_MS && since >= (unsure && t - over < CLOSES_MS ? CLOSED_MS : OFFERED_MS);
  if (![...sales.values()].some(isDue)) return null;
  const all = await ask.offered(stopping);
  // It always offers some.
  if (!all?.size) return null;
  const at = new Date(now()).toISOString();
  const res = { back: 0, left: 0, kept: 0 };
  for (const c of past) {
    if (stopping()) return null;
    if (isKept(c)) continue;
    const isHere = all.has(c.id);
    // Not known to be closed yet, or known to have left.
    if (!isHere && (c.leftAt || !sales.get(c.sale)!.closed)) continue;
    if (isHere || (await ask.there(c.lot))) {
      store.gcOffered(c.id, at);
      if (!c.listedAt || c.leftAt) res.back += 1;
      if (isKept({ ...c, listedAt: at })) res.kept += 1;
    } else {
      store.gcLeft(c.id, at);
      res.left += 1;
    }
  }
  store.gcOfferedRead(at);
  return res;
}

/** What a reading of its calendar and of its sales' cars changed. */
export interface GcPull {
  /** In words for the log; empty when nothing did. */
  news: string[];
  /** The sales announced, and how many cars were read. */
  sales: number;
  read: number;
}
/** In words, what changed among the cars of a sale. */
export const wordsOf = (sale: number, { added, changed, over, withdrawn }: GcChanges): string[] =>
  added + changed + over + withdrawn ? [`sale ${sale}: ${added} new cars · ${changed} changed · ${over} had their turn · ${withdrawn} withdrawn`] : [];

/**
 * Reads its calendar, then the cars of each sale to come that is new, changed or due. Those of a sale under way are read as its hall is
 * followed (`followed`), and one last time once the calendar no longer has it: with none left, it is over.
 */
export async function pullGulf(store: Store, { followed = () => false, stopping = () => false, now = Date.now }: { followed?: (sale: number) => boolean; stopping?: () => boolean; now?: () => number } = {}): Promise<GcPull> {
  const at = () => new Date(now()).toISOString();
  const announced = await askSales();
  const news = store.keepGcSales(announced, at());
  let read = 0;
  for (const { id, startsAt, offAt, readAt, few } of store.gcSales()) {
    const start = Date.parse(startsAt);
    if (stopping() || now() - start > OLD_MS || followed(id) || (offAt !== null && offAt < startsAt) || few) continue;
    if (readAt !== null && (offAt !== null || start <= now() || now() - Date.parse(readAt) < AGAIN_MS)) continue;
    const cars = await askCars(id, stopping);
    if (!cars) continue;
    read += cars.length;
    news.push(...wordsOf(id, store.keepGcCars(id, cars, at())));
  }
  return { news, sales: announced.length, read };
}

/** The cars of a sale that have a place in its order, in that order. */
export const turnsOf = (cars: Iterable<Pick<GcCar, 'id' | 'lot' | 'run' | 'make' | 'model' | 'year'>>): GcTurn[] =>
  [...cars]
    .flatMap(({ id, lot, run, make, model, year }) => (run === null ? [] : [{ id, lot, run, name: model === null ? make : `${make} ${model}`, year }]))
    .sort((a, b) => a.run - b.run || a.id - b.id);

// ---------------------------------------------------------------- the hall

/** Where a sale under way stands. */
export interface GcHall {
  sale: number;
  /** The cars still in it, the one on the block first, then in their order. */
  left: GcTurn[];
  /** When the first of them was found to be the first, and when all of them were last asked for (ms). */
  since: number;
  readAt: number;
  /** How many of those right after it are gone since, while it stays. */
  past: number;
  /** The last ones to leave the block, and when (ms); a car the hall went back to is among them while it is there. */
  went: (GcTurn & { at: number })[];
  /** Those the hall went past, though they are still in the sale. */
  aside: number[];
  /** Since when it has no car at all (ms); null while it has some. */
  none: number | null;
}

/** All the cars of a sale under way are asked for again this often: some are withdrawn from the middle of it, others added. */
const WHOLE_MS = 5 * MINUTE;
/** A car's turn takes one to three minutes. Past that, whether the next one is still there is asked too: the hall may have left the first one
 *  aside, and gone on. */
const LONG_MS = 3 * MINUTE;
/** So many cars right after the first one that are gone while it stays: it was left aside. */
const PASSED = 2;
/** Cars found gone at one look, at most: past it, all are asked for. */
const AT_ONCE = 4;
/** The hall may go back to a car it has just gone past: whether the last ones to leave the block (WENT) are there again is asked for this long.
 *  One that is put back later is to be sold again after others, at an hour nothing tells. */
const BACK_MS = 1.5 * MINUTE;
const WENT = 2;
/** A sale is over once it has had no car for this long, at each look; and the cars of one that gives them no place yet are asked for this often. */
const NONE_MS = MINUTE;
/** Not in its first minutes: a list may come late. */
const SHORTEST_MS = 20 * MINUTE;

/** The sale that began at `startsAt` is over: its list has no car left. */
export const isOver = ({ none }: Pick<GcHall, 'none'>, startsAt: string, now: number): boolean => none !== null && now - none >= NONE_MS && now - Date.parse(startsAt) >= SHORTEST_MS;

/** What the look at a hall asks its house. */
export interface GcAsks {
  there: (lot: string) => Promise<boolean>;
  cars: (sale: number) => Promise<GcCar[] | null>;
}
const ASKS: GcAsks = { there: isThere, cars: askCars };

/**
 * Looks at a sale under way: whether the car on its block is still in it, and those after it when it is not; all its cars, at first, every
 * WHOLE_MS, and when none is left. `was`: what the look before found; `from`: without it, the furthest run number the hall is known to have come
 * to. Gives the cars too when they were asked for; null when nothing is known yet.
 */
export async function lookAt(sale: number, was: GcHall | null, from = 0, now: () => number = Date.now, ask = ASKS): Promise<{ hall: GcHall; cars: GcCar[] | null } | null> {
  let { left, since, readAt, past, went, aside, none }: Omit<GcHall, 'sale'> = was ?? { left: [], since: now(), readAt: 0, past: 0, went: [], aside: [], none: null };
  const known = new Map<string, boolean>();
  const isIn = async ({ lot }: GcTurn) => {
    const is = known.get(lot) ?? (await ask.there(lot));
    known.set(lot, is);
    return is;
  };
  const leaves = (t: GcTurn) => (went = [...went.filter((w) => w.id !== t.id), { ...t, at: now() }].slice(-WENT));
  const goOn = (to: GcTurn[]) => {
    if (to[0]?.id !== left[0]?.id) [since, past] = [now(), 0];
    left = to;
  };
  // One the hall goes back to at once is on the block again, before those after it.
  went = went.filter((t) => now() - t.at < BACK_MS);
  const back = new Map<number, GcTurn>();
  for (const { at: _, ...t } of went) if (await isIn(t)) back.set(t.id, t);
  if (back.size) {
    went = went.map((t) => (back.has(t.id) ? { ...t, at: now() } : t));
    goOn([...[...back.values()].sort((a, b) => a.run - b.run), ...left.filter((t) => !back.has(t.id) && known.get(t.lot) !== false)]);
    none = null;
  }
  let all = now() - readAt >= (left.length ? WHOLE_MS : none === null ? NONE_MS : 0);
  for (let n = 0; !all; n += 1) {
    const [first, next] = left;
    if (!first) all = !!was?.left.length;
    if (!first) break;
    if (n === AT_ONCE) all = true;
    else if (await isIn(first)) {
      all = next !== undefined && now() - since > LONG_MS && !(await isIn(next));
      break;
    } else {
      leaves(first);
      goOn(left.slice(1));
    }
  }
  const cars = all ? await ask.cars(sale) : null;
  if (cars) {
    const turns = turnsOf(cars);
    const still = new Set(turns.map((t) => t.id));
    let [first] = left;
    const at = first?.run ?? from;
    if (first && still.has(first.id)) {
      const after = left.slice(1);
      const n = after.findIndex((t) => still.has(t.id));
      past += n < 0 ? after.length : n;
      if (past >= PASSED) {
        const { id } = first;
        aside = [...aside, id];
        went = went.filter((t) => t.id !== id);
        first = undefined;
      }
    } else if (first) {
      leaves(first);
      first = undefined;
    }
    aside = aside.filter((id) => still.has(id));
    // Those left aside may be called at the end. One added, or put back, with a number the hall is past comes after the others too.
    const rest = turns.filter((t) => t.id !== first?.id && !aside.includes(t.id));
    const to = [...(first ? [first] : []), ...rest.filter((t) => t.run > at), ...rest.filter((t) => t.run <= at)];
    goOn(to.length ? to : turns);
    readAt = now();
    none = cars.length ? null : (none ?? readAt);
  } else if (!was) return null;
  return { hall: { sale, left, since, readAt, past, went, aside, none }, cars };
}
