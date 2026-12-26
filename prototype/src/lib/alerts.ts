import { CARS, isOpen, isValued, mostOf, SAMPLE_LOT, stopAt, type Band, type Car, type City } from './data';
import { CITY_IDS, fitsCriteria, hasCriteria, listOf, type Criteria } from './criteria';
import { makeModel } from './makes';
import { dubaiMidnight } from './sales';

// Alerts, a Pro feature. Saved searches send a message when a matching car is listed; one of them can follow
// « Mes critères » (lib/criteria.ts). Reminders follow the cars on the watchlist until the hammer falls.
// Simulated, but for the turn of a car in the hall (Reminders.passing): nothing is sent.

export type MinBand = 'good' | 'fair' | 'any';
export type Before = 0 | 10 | 30 | 60;
export type Channel = 'app' | 'email' | 'whatsapp';
export const CHANNELS: Channel[] = ['app', 'email', 'whatsapp'];

export interface AlertRule {
  id: string;
  /**
   * The alert on « Mes critères »: it finds the cars the saved criteria keep, and follows them when they change.
   * Make, model, year, km, budget, GCC and place below are not used then; the verdict and the channels are.
   */
  mine: boolean;
  make: string | null;
  model: string | null;
  yearFrom: number | null;
  kmMax: number | null;
  /** The most to pay, as in the lists (lib/car.ts mostOf). */
  budget: number | null;
  gccOnly: boolean;
  /** The emirates where the car waits; none: anywhere. A car whose place is not given matches, as in the lists. */
  cities: City[];
  band: MinBand;
  channels: Channel[];
  on: boolean;
}

export interface Reminders {
  /** Minutes before a followed car closes; 0 for none. */
  before: Before;
  /** When the bid reaches 90% of the max bid. */
  near: boolean;
  /** When the bid passes the max bid. */
  over: boolean;
  /** The final price, once the hammer falls. */
  final: boolean;
  /** As its turn in the hall comes near: a line at the foot of the page (components/PassStrip.tsx), and with the extension a
   *  notification (extension/passer.ts). This one is real. */
  passing: boolean;
  channels: Channel[];
}

export interface AlertsState {
  rules: AlertRule[];
  reminders: Reminders;
  /** Cars with a bid alert of their own, set from their analysis. */
  cars: string[];
}

/** Sample alerts of a Pro account, so the screen is not empty on a first visit. */
export const DEFAULT_ALERTS: AlertsState = {
  rules: [
    { id: 'a1', mine: false, make: 'Toyota', model: 'Land Cruiser', yearFrom: 2008, kmMax: null, budget: null, gccOnly: true, cities: ['dubai'], band: 'fair', channels: ['app', 'whatsapp'], on: true },
    { id: 'a2', mine: false, make: 'Nissan', model: null, yearFrom: null, kmMax: null, budget: null, gccOnly: true, cities: [], band: 'good', channels: ['app', 'email'], on: true },
    { id: 'a3', mine: false, make: null, model: null, yearFrom: null, kmMax: null, budget: 20000, gccOnly: false, cities: [], band: 'good', channels: ['app'], on: false },
  ],
  reminders: { before: 30, near: true, over: true, final: true, passing: true, channels: ['app', 'email'] },
  cars: SAMPLE_LOT ? [SAMPLE_LOT] : [],
};

export const NEW_RULE: Omit<AlertRule, 'id'> = {
  mine: false,
  make: null,
  model: null,
  yearFrom: null,
  kmMax: null,
  budget: null,
  gccOnly: true,
  cities: [],
  band: 'fair',
  channels: ['app'],
  on: true,
};

/** The alert on « Mes critères », as its button makes it: every car that meets them, by notification and e-mail. */
export const MINE_RULE: AlertRule = { ...NEW_RULE, id: 'mine', mine: true, gccOnly: false, band: 'any', channels: ['app', 'email'] };

/** The alerts with the one on « Mes critères » on: made if there is none, turned back on if paused. */
export const withMineOn = (a: AlertsState): AlertsState => ({
  ...a,
  rules: a.rules.some((r) => r.mine) ? a.rules.map((r) => (r.mine ? { ...r, on: true } : r)) : [MINE_RULE, ...a.rules],
});

/**
 * Saved rules, made whole: those saved before the place came have none, one alert at most follows the criteria, and a
 * make saved as one house writes it takes the name of today (lib/makes.ts).
 */
export function parseRules(v: unknown): AlertRule[] | null {
  if (!Array.isArray(v)) return null;
  let mine = false;
  return v.flatMap((x): AlertRule[] => {
    if (!x || typeof x !== 'object' || typeof (x as AlertRule).id !== 'string') return [];
    const r = x as Partial<AlertRule> & { id: string };
    if (r.mine === true && mine) return [];
    mine ||= r.mine === true;
    const channels = listOf(r.channels, CHANNELS);
    const named = typeof r.make === 'string' && r.make ? makeModel(r.make, typeof r.model === 'string' ? r.model : '') : null;
    // A rule on every model of a make keeps every model.
    const car = named ? { make: named.make, model: typeof r.model === 'string' && r.model ? named.model : null } : {};
    return [{ ...NEW_RULE, ...r, ...car, mine: r.mine === true, cities: listOf(r.cities, CITY_IDS), channels: channels.length ? channels : ['app'] }];
  });
}

export const MAKES = [...new Set(CARS.flatMap((c) => (c.make ? [c.make] : [])))].sort();
export const modelsOf = (make: string) => [...new Set(CARS.filter((c) => c.make === make && c.model).map((c) => c.model))].sort();
export const YEARS = [2005, 2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022, 2024];
export const KMS = [50000, 100000, 150000, 200000];
export const BUDGETS = [10000, 20000, 30000, 50000, 80000, 120000];
export const BEFORE: Before[] = [0, 10, 30, 60];

const RANK: Record<Band, number> = { good: 2, fair: 1, risky: 0, none: -1 };

/** Whether a search finds a car. The alert on « Mes critères » reads the criteria saved (`mine`); with none, it finds nothing. */
export function matches(r: Omit<AlertRule, 'id'>, c: Car, mine: Criteria): boolean {
  if (r.mine) {
    if (!hasCriteria(mine) || !fitsCriteria(c, mine)) return false;
  } else {
    if (r.make && c.make !== r.make) return false;
    if (r.model && c.model !== r.model) return false;
    if (r.yearFrom && (c.year === null || c.year < r.yearFrom)) return false;
    if (r.kmMax && (c.km === null || c.km > r.kmMax)) return false;
    if (r.budget && mostOf(c) > r.budget) return false;
    if (r.gccOnly && c.specs !== 'GCC') return false;
    if (r.cities.length && c.city !== null && !r.cities.includes(c.city)) return false;
  }
  if (r.band !== 'any' && RANK[c.band] < RANK[r.band]) return false;
  return true;
}

/** The cars of today's sale that a search finds, best score first: those still on sale, not those whose sale is over. */
export const matchesOf = (r: Omit<AlertRule, 'id'>, mine: Criteria, now = Date.now()) =>
  CARS.filter((c) => isOpen(c, now) && matches(r, c, mine)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

// ---------------------------------------------------------------- what was sent lately (simulated)

export type FeedKind = 'close' | 'near' | 'over' | 'match';
export interface FeedItem {
  id: string;
  at: number;
  kind: FeedKind;
  car: Car;
  rule?: AlertRule;
}

const MIN = 60_000;

/**
 * The latest messages, built from the sample sale: reminders on the followed cars,
 * and the matches of each active search when today's catalogue came out (three days ago, 09:00 UAE).
 */
export function feedOf(state: AlertsState, watched: ReadonlySet<string>, now: number, mine: Criteria): FeedItem[] {
  const out: FeedItem[] = [];
  const { reminders: r } = state;
  let near = 0;
  for (const car of CARS) {
    if (!watched.has(car.id)) continue;
    const left = car.endsAt - now;
    if (r.before && left > 0 && left <= r.before * MIN) {
      out.push({ id: `close-${car.id}`, at: car.endsAt - r.before * MIN, kind: 'close', car });
    }
    const max = stopAt(car);
    if (max === null) continue;
    if (r.over && car.bid > max) out.push({ id: `over-${car.id}`, at: now - 41 * MIN, kind: 'over', car });
    else if ((r.near || state.cars.includes(car.id)) && car.bid >= max * 0.9) {
      out.push({ id: `near-${car.id}`, at: now - (12 + 9 * near++) * MIN, kind: 'near', car });
    }
  }
  const catalogue = dubaiMidnight(now) - 3 * 86_400_000 + 9 * 3_600_000;
  // The alert on « Mes critères » last: its messages come first among the matches, and stay when the oldest are cut.
  const searches = [...state.rules.filter((rule) => rule.on && !rule.mine), ...state.rules.filter((rule) => rule.on && rule.mine)];
  searches.forEach((rule, i) => {
    matchesOf(rule, mine, now)
      .filter(isValued)
      .slice(0, 2)
      .forEach((car, j) => out.push({ id: `match-${rule.id}-${car.id}`, at: catalogue + (i * 2 + j) * MIN, kind: 'match', car, rule }));
  });
  return out.sort((a, b) => b.at - a.at).slice(0, 8);
}
