import { afterChange, CARS, hallOver, isNoBid, isOpen, ONLINE_HOURS, SOURCES, type Car, type City, type Hall, type House } from './data';
import { dubaiMidnight, dubaiWeekday } from './dubai';
import { isShut } from './hall-now';
import { inHall } from './house';
import { saleKeyOf, type HallSales } from './lot';

// The sale calendar, from the collected lots (again after each change): each house's days apart. On Emirates Auction,
// the days lots close online; on Marhaba, Al Qaryah and Gulf Cars Auction, the days of a live sale in the hall; on Copart, those of
// its live sales online; on Al Wataneya, the days its vehicles close. Each groups its cars: how many, where they are and when the first one closes
// or the sale starts; then the good deals still to be had among them (and those with no bid yet worth one).

/** A live sale, in a hall or online alone (Copart): its number, when it starts, where it takes place, when it should end, and when it
 *  is surely over. */
export interface DayHall extends Pick<Hall, 'id' | 'at' | 'endsAt' | 'endSaid' | 'branch'> {
  until: number;
}

export interface Sale {
  /** The house and the day: one sale. */
  key: string;
  house: House;
  /** The day in Dubai, yyyy-mm-dd. */
  id: string;
  /** Midnight of that day in Dubai. */
  at: number;
  /** When its first lot closes, and its last. A live sale: when it starts, and when it is surely over (hallOver). */
  first: number;
  last: number;
  /** A live sale, its cars one after another: the first of the day, with its place. Null for lots that each close at their time. */
  hall: DayHall | null;
  /** Every one of that day, the first first: a house may hold two, at the same time, each in its own hall. */
  halls: readonly DayHall[];
  /** Its house says its day alone: `first` is the hour it usually starts. */
  usual?: true;
  /** Its house's calendar shows it ahead of time (Marhaba): none of its halls has its number yet, nor any car said to be in it. */
  planned?: true;
  /** None: the house announces the sale, and Raynlens has none of its cars yet (ANNOUNCED). */
  cars: number;
  /** Cars with a resale value. */
  valued: number;
  /** The emirates of its yards, most lots first (the site does not give every yard). */
  cities: City[];
}

/** How bids are made in a sale: on the spot, in its hall (its house takes them online too), or online alone. */
export type Way = 'hall' | 'online';
export const WAYS: readonly Way[] = ['hall', 'online'];
export const wayOf = (s: Pick<Sale, 'house'>): Way => (inHall(s.house) ? 'hall' : 'online');

const DAY = 86_400_000;
const DUBAI = 4 * 3_600_000; // UTC+4 all year

export { dubaiMidnight, dubaiWeekday };
export const dayAt = (today: number, day: number) => today + day * DAY + 12 * 3_600_000;
/** The day in Dubai of a moment, yyyy-mm-dd. */
export const dayIdOf = (ms: number) => new Date(ms + DUBAI).toISOString().slice(0, 10);
/** Noon in Dubai on a day, to show its date. */
export const noonOf = (id: string) => Date.parse(`${id}T12:00:00+04:00`);

function saleOf(key: string, cars: Car[]): Sale {
  const byCity = new Map<City, number>();
  for (const c of cars) if (c.city) byCity.set(c.city, (byCity.get(c.city) ?? 0) + 1);
  const id = dayIdOf(cars[0].endsAt);
  const byHall = new Map<number, DayHall>();
  for (const { hall: h } of cars) if (h && !byHall.has(h.id)) byHall.set(h.id, { id: h.id, at: h.at, endsAt: h.endsAt, endSaid: h.endSaid, branch: h.branch, until: hallOver(h) });
  const halls = byHour([...byHall.values()]);
  const hall = halls[0] ?? null;
  const ends = cars.map((c) => c.endsAt);
  return {
    key,
    house: cars[0].house,
    id,
    at: dubaiMidnight(noonOf(id)),
    first: hall ? hall.at : Math.min(...ends),
    last: hall ? Math.max(...halls.map((h) => h.until)) : Math.max(...ends),
    hall,
    halls,
    cars: cars.length,
    valued: cars.filter((c) => c.resale !== null).length,
    cities: [...byCity].sort((a, b) => b[1] - a[1]).map(([c]) => c),
  };
}

/** The halls of a day, the first to start first. */
const byHour = (halls: DayHall[]) => halls.sort((a, b) => a.at - b.at || a.id - b.id);

/** A live sale its house announces, before Raynlens has any of its cars. One that has no number yet cannot be followed: it is to come until its
 *  hour, no longer. */
function announcedOf(house: House, s: HallSales['sales'][number]): Sale {
  const first = Date.parse(s.at);
  const id = dayIdOf(first);
  const at = dubaiMidnight(noonOf(id));
  // With no car to follow, nothing tells when it is over: as its house says, else with its day; online, hours later, as one with cars.
  const ends = s.endsAt ? Date.parse(s.endsAt) : 0;
  const online = inHall(house) ? null : first + ONLINE_HOURS * 3_600_000;
  const last = s.planned ? first : online ? hallOver({ endsAt: online, over: null }) : Math.max(at + DAY, ends);
  const hall = { id: s.id, at: first, endsAt: ends || online || last, endSaid: ends > 0, branch: s.branch, until: last };
  return { key: `${house}-${id}`, house, id, at, first, last, hall, halls: [hall], ...(s.usual && { usual: true }), ...(s.planned && { planned: true }), cars: 0, valued: 0, cities: [] };
}

/** Two sales a house announces for the same day, each in its hall: one line for both. */
function both({ planned, ...a }: Sale, b: Sale): Sale {
  const halls = byHour([...a.halls, ...b.halls]);
  return { ...a, first: Math.min(a.first, b.first), last: Math.max(a.last, b.last), hall: halls[0]!, halls, ...(planned && b.planned && { planned }) };
}

const byKey = new Map<string, Car[]>();
const inOrder = (a: Sale, b: Sale) => a.at - b.at || a.first - b.first;
/** Every sale of the collected lots, first first: by day, then by first close or start. */
export const SALES: Sale[] = [];
/** The live sales announced by their house and none of whose cars is in the data yet: Al Qaryah's and Copart's calendars give them days ahead,
 *  Marhaba's a month. Only the sales page shows them. */
export const ANNOUNCED: Sale[] = [];

function group(): void {
  byKey.clear();
  for (const c of CARS) {
    // A live sale's cars carry its start as their end: they are sold that day, one by one.
    const key = saleKeyOf(c.house, c.endsAt);
    const sale = byKey.get(key);
    if (sale) sale.push(c);
    else byKey.set(key, [c]);
  }
  SALES.splice(0, SALES.length, ...[...byKey].map(([key, cars]) => saleOf(key, cars)).sort(inOrder));
  const announced = new Map<string, Sale>();
  for (const [house, said] of [['mh', SOURCES.marhaba], ['aq', SOURCES.alqaryah], ['gc', SOURCES.gulf], ['cp', SOURCES.copart]] as const) {
    for (const s of said?.sales ?? []) {
      // One of Copart's known by its cars alone goes with them.
      if (house === 'cp' && !s.branch) continue;
      const sale = announcedOf(house, s);
      const its = SALES.find((x) => x.key === sale.key);
      const before = announced.get(sale.key);
      // In another hall that day than the one whose cars are here: named with it until its hour, as nothing tells here how it goes on then.
      if (its) its.halls = its.halls.some((h) => h.id === s.id) ? its.halls : byHour([...its.halls, { ...sale.hall!, until: sale.first }]);
      else announced.set(sale.key, before ? both(before, sale) : sale);
    }
  }
  ANNOUNCED.splice(0, ANNOUNCED.length, ...announced.values());
}
group();
afterChange(group);

/** The cars of a sale. */
export const carsOfSale = (s: Sale) => byKey.get(s.key) ?? [];

/** The good deals of a sale that can still be had: while it goes on, not those that are closed or had their turn. */
export const goodIn = (s: Sale, now: number) => carsOfSale(s).filter((c) => c.band === 'good' && isOpen(c, now)).length;

/**
 * How many cars of a sale have no price yet, and so no verdict, but are worth a bid (lib/car.ts isNoBid) and can still
 * be bought. In a live sale, a few cars without a starting price say nothing of the others: counted when none has one (a bid
 * in the hall, once the sale goes, is not one).
 */
export function toBid(s: Sale, now: number): number {
  const cars = carsOfSale(s);
  if (s.hall && cars.some((c) => c.bid > 0 && c.hall?.bid == null)) return 0;
  return cars.filter((c) => isNoBid(c) && c.later.maxBid > 0 && isOpen(c, now)).length;
}

/** One house's sale on one day (yyyy-mm-dd in Dubai), while its cars are in the data. */
export const saleOn = (house: House, day: string): Sale | null => SALES.find((s) => s.key === `${house}-${day}`) ?? null;

/** The sales with a lot still to close, or a live sale not over, from a moment. */
export const openSales = (now: number) => SALES.filter((s) => s.last > now);
/** The same, and those their house announces before Raynlens has their cars: what the sales page lists. */
export const calendarSales = (now: number) => [...SALES, ...ANNOUNCED].filter((s) => s.last > now).sort(inOrder);

/** The live sales of a day that go on: each from its hour until it is surely over, but not while its house has not opened its room. */
export const hallsOn = (s: Pick<Sale, 'house' | 'halls'>, now: number): DayHall[] => s.halls.filter((h) => now >= h.at && now < h.until && !isShut(s.house, h.id));

/**
 * A sale being played now: a live sale while it goes on, in one of its halls (hallsOn) or online; lots that close today, until
 * the last one closes. Every other open sale is still to come.
 */
export const isLiveSale = (s: Sale, now: number) => s.last > now && (s.hall ? hallsOn(s, now).length > 0 : s.id === dayIdOf(now));

/** The part of the sales page to open first: the one where something goes on, the halls' before the other; else that of the
 *  next sale. */
export function wayNow(now: number): Way {
  const sales = calendarSales(now);
  const live = sales.filter((s) => isLiveSale(s, now));
  if (live.length) return live.some((s) => inHall(s.house)) ? 'hall' : 'online';
  return sales.length ? wayOf(sales[0]!) : 'hall';
}

/** The open sales of the first day that has one, every house's: what "today's sale" or "the next sale" counts. */
export function firstDay(now: number): { id: string; cars: number; good: number } | null {
  const open = openSales(now);
  if (!open.length) return null;
  const day = open.filter((s) => s.id === open[0].id);
  return { id: open[0].id, cars: day.reduce((n, s) => n + s.cars, 0), good: day.reduce((n, s) => n + goodIn(s, now), 0) };
}
