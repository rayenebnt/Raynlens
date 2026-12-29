import { mostOf } from './car';
import type { Car, City, House } from './data';
import { makeName } from './makes';

// What a person looks for, kept with their account: the car lists open with it. In the prototype it is kept in the
// browser, like the account itself; with real accounts it will follow the person from one device to another.

export interface Criteria {
  /** The most to pay for a car, its max bid (lib/car.ts mostOf). */
  budgetMax: number | null;
  /** The emirates where the cars wait; none: anywhere. A car whose place is not given stays in the list. */
  cities: City[];
  /** The auction houses; none: every house. */
  houses: House[];
  makes: string[];
  /** The oldest model year. */
  yearMin: number | null;
  kmMax: number | null;
  /** GCC specs only. */
  gccOnly: boolean;
}

export const NO_CRITERIA: Criteria = { budgetMax: null, cities: [], houses: [], makes: [], yearMin: null, kmMax: null, gccOnly: false };

export const hasCriteria = (c: Criteria): boolean =>
  c.budgetMax != null || c.cities.length > 0 || c.houses.length > 0 || c.makes.length > 0 || c.yearMin != null || c.kmMax != null || c.gccOnly;

/** What the criteria look at in a car: a car of the site, or the extension's short form of one (extension/lite.ts). */
export type CriteriaCar = Pick<Car, 'house' | 'city' | 'make' | 'year' | 'km' | 'specs'>;

/** A criterion a car misses, named by its field. */
export type Miss = 'budgetMax' | 'cities' | 'houses' | 'makes' | 'yearMin' | 'kmMax' | 'gccOnly';

/**
 * The criteria a car misses, in the order the criteria are shown (MineSummary): the rule of the car lists with the
 * criteria in force (withCriteria in screens/list/model.tsx). The budget is held against `most` (lib/car.ts mostOf); a car
 * whose place is not given meets any place, one whose mileage is not given no mileage.
 */
export function missedOf(car: CriteriaCar, c: Criteria, most: number): Miss[] {
  const out: Miss[] = [];
  if (c.budgetMax != null && most > c.budgetMax) out.push('budgetMax');
  if (c.cities.length && car.city !== null && !c.cities.includes(car.city)) out.push('cities');
  if (c.houses.length && !c.houses.includes(car.house)) out.push('houses');
  if (c.makes.length && !c.makes.includes(car.make)) out.push('makes');
  if (c.yearMin != null && (car.year === null || car.year < c.yearMin)) out.push('yearMin');
  if (c.kmMax != null && (car.km === null || car.km > c.kmMax)) out.push('kmMax');
  if (c.gccOnly && car.specs !== 'GCC') out.push('gccOnly');
  return out;
}

/** Whether a car meets the criteria. */
export const fitsCriteria = (car: Car, c: Criteria): boolean => missedOf(car, c, mostOf(car)).length === 0;

export const CITY_IDS: City[] = ['dubai', 'abudhabi', 'sharjah', 'alain', 'ajman', 'uaq', 'rak', 'fujairah'];
const HOUSE_IDS: House[] = ['ea', 'mh', 'aw', 'aq', 'pl', 'cp', 'gc'];

const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
export const listOf = <V extends string>(v: unknown, known: readonly V[]): V[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is V => known.includes(x as V)))] : [];

/** Saved criteria, checked field by field: the browser may hold an older shape, or a make as one house writes it. */
export function parseCriteria(v: unknown): Criteria {
  const c = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Criteria, unknown>>;
  const makes = Array.isArray(c.makes)
    ? [...new Set(c.makes.filter((m): m is string => typeof m === 'string' && m.length > 0 && m.length <= 40).map(makeName))].slice(0, 30)
    : [];
  return {
    budgetMax: whole(c.budgetMax, 1, 100_000_000),
    cities: listOf(c.cities, CITY_IDS),
    houses: listOf(c.houses, HOUSE_IDS),
    makes,
    yearMin: whole(c.yearMin, 1950, 2100),
    kmMax: whole(c.kmMax, 1, 10_000_000),
    gccOnly: c.gccOnly === true,
  };
}
