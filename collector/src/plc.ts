/**
 * PLC Auction (plc.auction): a company that bids for its customers at the auctions of other houses, and sells dealers' cars
 * at a fixed price, in several countries. Raynlens keeps to the cars of the United Arab Emirates. Its site lets no program
 * in, and Raynlens does not read it: as at Al Qaryah (alqaryah.ts), the browser extension reads the facts of the cars on the
 * page its visitor has open there, and asks the Raynlens server what they are worth. This is what it sends: checked here,
 * field by field, and valued as the cars of the other houses are (view.ts plLotView). A car at auction that no other house
 * of the site has is kept too when someone of the team sends it (store.ts keepPlCars): once the end of its auction is known, it
 * joins the cars of the site.
 *
 * Facts of the cars only (sent.ts). Its pages name each car by its chassis number, even in their addresses: that number is
 * neither sent, nor kept, nor shown.
 */
import { createHash } from 'node:crypto';
import { nameOf, whole, words, wordsOf } from './sent.ts';

export const PL_NAME = 'PLC Auction';
/** Its cars at auction in the Emirates: where a car is found when the address of its own page cannot be given. */
export const PL_LIST = 'https://plc.auction/auction/from-ae/sale-type-auction';
/** Cars asked for at once, at most. */
export const PL_MAX_CARS = 150;

/** AED for one US dollar, the currency of its prices: the rate the dirham is held at since 1997. */
export const AED_PER_USD = 3.6725;
/** AED, to the nearest 10, for an amount in US dollars. */
export const aedOf = (usd: number): number => Math.round((usd * AED_PER_USD) / 10) * 10;
/** AED: what it charges for each car it buys for a customer, 500 US dollars whatever the price (its FAQ). */
export const PL_FEE = Math.round(500 * AED_PER_USD);

/** Where it has a car from, by the number its addresses give. A car of Emirates Auction keeps its lot number there. */
export const PL_COPART = 41;
export const PL_EA = 44;
export const PL_MARHABA = 45;
export const PL_KHALEEJ = 48;
/** Dealers' cars, always at a fixed price. */
const DEALERS: ReadonlySet<number> = new Set([42, 43]);
/** The country the page says a car is in, by its flag or its place (pl-read.ts): only the Emirates'. The number of where it
 *  comes from does not say it for all of them (52, PLC Auction's own cars, are in several countries). */
const UAE = 'AE';

/** A car of PLC Auction as its page, or its card in a list, shows it. */
export interface PlCar {
  /** Where PLC Auction has it from, by its own number, and the car's number there: 41 and "12345678". */
  from: number;
  ref: string;
  year: number | null;
  make: string;
  model: string;
  km: number | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  /** Sold with its key; null when the page does not say. */
  keys: boolean | null;
  /** The damage it is declared with ("Front End"), empty when it is said to have none; null when it is not known. */
  damage: string[] | null;
  /** The state it declares: "Run & Drive". */
  state: string[];
  /** US dollars: the current bid, 0 when there is none yet; null when it is not known. */
  bid: number | null;
  /** US dollars: the price of a car sold without an auction; of one at auction, the price it can be bought at now. */
  price: number | null;
  /** UTC: when its auction ends. */
  endsAt: string | null;
  /** Its page says the auction is over: the bid is the last one. */
  over: boolean;
  /** The house that sells it: "Copart". */
  house: string | null;
  /** Where it is: "Dubai". */
  place: string | null;
  photos: number;
  /** Read on its own page, which says more than its card in a list. */
  page: boolean;
  /** The address of that page, when it holds no chassis number. */
  url: string | null;
}

/** The car's name at PLC Auction: "41-12345678". */
export const plRef = (c: Pick<PlCar, 'from' | 'ref'>): string => `${c.from}-${c.ref}`;
/** It is sold at auction; else at a fixed price: a dealer's car, or one with a price and neither a bid nor an end
 *  (pl.ts isFixed in the extension says the same). */
export const plAuction = (c: Pick<PlCar, 'from' | 'bid' | 'price' | 'endsAt'>): boolean =>
  !DEALERS.has(c.from) && (c.price === null || c.bid !== null || c.endsAt !== null);
/** Raynlens keeps it: at auction, and no other house of the site has it. Said to be over, it may show its price alone: it is
 *  kept too, for the auction it was seen at before. */
export const plKeeps = (c: Pick<PlCar, 'from' | 'bid' | 'price' | 'endsAt' | 'over'>): boolean =>
  c.from !== PL_EA && !DEALERS.has(c.from) && (c.over || plAuction(c));

/**
 * The car's number on the site, whose keys hold a number (server feed.ts keyOf): that of the lot, after the number of where it
 * comes from; made from its name when that is no number.
 */
export function plId(c: Pick<PlCar, 'from' | 'ref'>): number {
  if (/^\d{1,9}$/.test(c.ref)) return c.from * 1e9 + Number(c.ref);
  return 1e12 + parseInt(createHash('sha256').update(plRef(c)).digest('hex').slice(0, 12), 16);
}

const REF = /^(?:\d{4,9}|[0-9a-f]{24}|[0-9a-f]{32})$/;
/** A car's own page there, in any language: /auction/lot/<make>-<model>-<year>-<chassis number>-<where from>-<number>. */
const PAGE = /^https:\/\/plc\.auction\/(?:[a-z]{2}\/)?auction\/lot\/(?:([a-z0-9-]{1,120})-)?(\d{2})-([0-9a-f]{4,32})$/;
/** A word of an address that is a chassis number, or a piece of one: long, with figures. */
const CHASSIS = /^(?=.*\d.*\d.*\d)[a-z0-9]{7,}$/;
/** Copart shows the first eleven characters of a chassis number only, those every car of a model, a year and a plant shares. */
const SHARED = 11;
/** An auction that ends further away than this, or ended longer ago, has no end yet, or its page was misread: the site writes
 *  a day of another year until it knows (pl-read.ts says the same). */
const SOON_MS = 90 * 86_400_000;
const AGO_MS = 30 * 86_400_000;

const pageOf = (v: unknown, from: number, ref: string): string | null => {
  const [url, name = '', f, r] = (typeof v === 'string' && PAGE.exec(v)) || [];
  if (!url || Number(f) !== from || r !== ref) return null;
  return name.split('-').some((w) => CHASSIS.test(w) && !(from === PL_COPART && w.length === SHARED)) ? null : url;
};

const endOf = (v: unknown, now: number): string | null => {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return at > now - AGO_MS && at < now + SOON_MS ? new Date(at).toISOString() : null;
};

const HOUSES: Readonly<Record<number, string>> = { [PL_COPART]: 'Copart', [PL_EA]: 'Emirates Auction', [PL_MARHABA]: 'Marhaba Auctions', [PL_KHALEEJ]: 'Khaleej Auction' };

/** Makes its site misspells. */
const SPELLED: Readonly<Record<string, string>> = { INFINITY: 'Infiniti' };

/** "Not Damaged": its pages say so among the damage. */
const UNHURT = /^(?:not|no|without)\s+(?:visible\s+)?damaged?s?$/i;

/** When an auction ended: one that is over ended by now, whatever end was announced for it (bought at once, taken back). */
const endedBy = (end: string | null, over: boolean, at: string) => (over && end !== null && end > at ? at : end);

/** One car the extension sent; null when it is not one, or not of the Emirates. */
export function plCarOf(v: unknown, now: number): PlCar | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const from = whole(o.from, 1, 99);
  const ref = typeof o.ref === 'string' && REF.test(o.ref) ? o.ref : null;
  const name = words(o.name, 80);
  const named = name ? nameOf(name) : null;
  if (o.country !== UAE || from === null || ref === null || !named) return null;
  return {
    from,
    ref,
    ...named,
    make: SPELLED[named.make.toUpperCase()] ?? named.make,
    km: whole(o.km, 0, 2_000_000),
    fuel: words(o.fuel, 30),
    body: words(o.body, 30),
    gearbox: words(o.gearbox, 30),
    color: words(o.color, 30),
    keys: typeof o.keys === 'boolean' ? o.keys : null,
    damage: Array.isArray(o.damage) ? wordsOf(o.damage, 120).filter((d) => !UNHURT.test(d)) : null,
    state: wordsOf(o.state, 40),
    bid: whole(o.bid, 0, 5_000_000),
    price: whole(o.price, 1, 5_000_000),
    endsAt: endedBy(endOf(o.endsAt, now), o.over === true, new Date(now).toISOString()),
    over: o.over === true,
    house: HOUSES[from] ?? words(o.house, 40),
    place: words(o.place, 60),
    photos: whole(o.photos, 0, 500) ?? 0,
    page: o.page === true,
    url: pageOf(o.url, from, ref),
  };
}

/** The cars of a request: null when it is not one ({ house: 'pl', cars: […] }, PL_MAX_CARS at most). What is no car of the
 *  Emirates is left out. */
export function plCarsOf(data: unknown, now = Date.now()): PlCar[] | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars) || !cars.length || cars.length > PL_MAX_CARS) return null;
  const seen = new Map<string, PlCar>();
  for (const v of cars) {
    const car = plCarOf(v, now);
    if (car) seen.set(plRef(car), car);
  }
  return [...seen.values()];
}

/** The car's bid, as seen at `at`, is worth keeping: a page left open past the end of the auction shows an old one. */
export const plBidRead = (c: Pick<PlCar, 'bid' | 'endsAt' | 'over'>, at: string): boolean => c.bid !== null && (c.over || c.endsAt === null || at < c.endsAt);

/**
 * What is known of a car seen again at `at`. Its card says less than its own page: what the page said stays, with the bid,
 * the end and the state seen last. Said to be over twice, its auction ended by the first time.
 */
export function plSeenAgain(was: PlCar, seen: PlCar, at: string): PlCar {
  const most = seen.page || !was.page ? seen : was;
  const less = most === seen ? was : seen;
  const over = seen.over || (was.over && seen.endsAt === null);
  const end = over && was.over && was.endsAt !== null && (seen.endsAt === null || seen.endsAt > was.endsAt) ? was.endsAt : (seen.endsAt ?? was.endsAt);
  return {
    ...most,
    year: most.year ?? less.year,
    km: most.km ?? less.km,
    fuel: most.fuel ?? less.fuel,
    body: most.body ?? less.body,
    gearbox: most.gearbox ?? less.gearbox,
    color: most.color ?? less.color,
    keys: most.keys ?? less.keys,
    damage: most.damage ?? less.damage,
    state: seen.state.length ? seen.state : was.state,
    bid: seen.bid ?? was.bid,
    price: seen.price ?? was.price,
    endsAt: endedBy(end, over, at),
    over,
    house: most.house ?? less.house,
    place: most.place ?? less.place,
    photos: Math.max(seen.photos, was.photos),
    page: seen.page || was.page,
    url: seen.url ?? was.url,
  };
}
