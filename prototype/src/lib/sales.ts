import { afterChange, CARS, type Car, type City } from './data';

// The sale calendar: the days on which lots close on Emirates Auction, from the collected lots (again after each change).
// Each day groups its cars: how many, the good deals among them, where they are and when the first one closes.

export interface Sale {
  /** The day in Dubai, yyyy-mm-dd. */
  id: string;
  /** Midnight of that day in Dubai. */
  at: number;
  /** When its first lot closes, and its last. */
  first: number;
  last: number;
  cars: number;
  /** Cars with a resale value, and the good deals among them. */
  valued: number;
  good: number;
  /** The emirates of its yards, most lots first (the site does not give every yard). */
  cities: City[];
}

const DAY = 86_400_000;
const DUBAI = 4 * 3_600_000; // UTC+4 all year

/** Midnight in Dubai, as a timestamp. */
export const dubaiMidnight = (ms: number) => Math.floor((ms + DUBAI) / DAY) * DAY - DUBAI;
/** 0 for Monday … 6 for Sunday, in Dubai. */
export const dubaiWeekday = (ms: number) => (new Date(ms + DUBAI).getUTCDay() + 6) % 7;
export const dayAt = (today: number, day: number) => today + day * DAY + 12 * 3_600_000;
/** The day in Dubai of a moment, yyyy-mm-dd. */
export const dayIdOf = (ms: number) => new Date(ms + DUBAI).toISOString().slice(0, 10);
/** Noon in Dubai on a day, to show its date. */
export const noonOf = (id: string) => Date.parse(`${id}T12:00:00+04:00`);

function saleOf(id: string, cars: Car[]): Sale {
  const byCity = new Map<City, number>();
  for (const c of cars) if (c.city) byCity.set(c.city, (byCity.get(c.city) ?? 0) + 1);
  const ends = cars.map((c) => c.endsAt);
  return {
    id,
    at: dubaiMidnight(noonOf(id)),
    first: Math.min(...ends),
    last: Math.max(...ends),
    cars: cars.length,
    valued: cars.filter((c) => c.resale !== null).length,
    good: cars.filter((c) => c.band === 'good').length,
    cities: [...byCity].sort((a, b) => b[1] - a[1]).map(([c]) => c),
  };
}

const byDay = new Map<string, Car[]>();
/** Every closing day of the collected lots, first first. */
export const SALES: Sale[] = [];

function group(): void {
  byDay.clear();
  for (const c of CARS) {
    const id = dayIdOf(c.endsAt);
    const day = byDay.get(id);
    if (day) day.push(c);
    else byDay.set(id, [c]);
  }
  SALES.splice(0, SALES.length, ...[...byDay].map(([id, cars]) => saleOf(id, cars)).sort((a, b) => a.at - b.at));
}
group();
afterChange(group);

/** The cars closing on a day. */
export const carsOfSale = (s: Sale) => byDay.get(s.id) ?? [];

/** The days with a lot still to close, from a moment. */
export const openSales = (now: number) => SALES.filter((s) => s.last > now);
