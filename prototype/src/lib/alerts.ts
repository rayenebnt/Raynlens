import { CARS, isValued, SAMPLE_LOT, type Band, type Car } from './data';
import { dubaiMidnight } from './sales';

// Alerts, a Pro feature. Saved searches send a message when a matching car is listed;
// reminders follow the cars on the watchlist until the hammer falls. Simulated: nothing is sent.

export type MinBand = 'good' | 'fair' | 'any';
export type Before = 0 | 10 | 30 | 60;
export type Channel = 'app' | 'email' | 'whatsapp';
export const CHANNELS: Channel[] = ['app', 'email', 'whatsapp'];

export interface AlertRule {
  id: string;
  make: string | null;
  model: string | null;
  yearFrom: number | null;
  kmMax: number | null;
  /** Highest max bid. */
  budget: number | null;
  gccOnly: boolean;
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
    { id: 'a1', make: 'Toyota', model: 'Land Cruiser', yearFrom: 2008, kmMax: null, budget: null, gccOnly: true, band: 'fair', channels: ['app', 'whatsapp'], on: true },
    { id: 'a2', make: 'Nissan', model: null, yearFrom: null, kmMax: null, budget: null, gccOnly: true, band: 'good', channels: ['app', 'email'], on: true },
    { id: 'a3', make: null, model: null, yearFrom: null, kmMax: null, budget: 20000, gccOnly: false, band: 'good', channels: ['app'], on: false },
  ],
  reminders: { before: 30, near: true, over: true, final: true, channels: ['app', 'email'] },
  cars: SAMPLE_LOT ? [SAMPLE_LOT] : [],
};

export const NEW_RULE: Omit<AlertRule, 'id'> = {
  make: null,
  model: null,
  yearFrom: null,
  kmMax: null,
  budget: null,
  gccOnly: true,
  band: 'fair',
  channels: ['app'],
  on: true,
};

export const MAKES = [...new Set(CARS.flatMap((c) => (c.make ? [c.make] : [])))].sort();
export const modelsOf = (make: string) => [...new Set(CARS.filter((c) => c.make === make && c.model).map((c) => c.model))].sort();
export const YEARS = [2005, 2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022, 2024];
export const KMS = [50000, 100000, 150000, 200000];
export const BUDGETS = [10000, 20000, 30000, 50000, 80000, 120000];
export const BEFORE: Before[] = [0, 10, 30, 60];

const RANK: Record<Band, number> = { good: 2, fair: 1, risky: 0, none: -1 };

export function matches(r: Omit<AlertRule, 'id'>, c: Car): boolean {
  if (r.make && c.make !== r.make) return false;
  if (r.model && c.model !== r.model) return false;
  if (r.yearFrom && (c.year === null || c.year < r.yearFrom)) return false;
  if (r.kmMax && (c.km === null || c.km > r.kmMax)) return false;
  if (r.budget && (!isValued(c) || c.maxBid > r.budget)) return false;
  if (r.gccOnly && c.specs !== 'GCC') return false;
  if (r.band !== 'any' && RANK[c.band] < RANK[r.band]) return false;
  return true;
}

/** The cars of today's sale that a search finds, best score first. */
export const matchesOf = (r: Omit<AlertRule, 'id'>) => CARS.filter((c) => matches(r, c)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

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
export function feedOf(state: AlertsState, watched: ReadonlySet<string>, now: number): FeedItem[] {
  const out: FeedItem[] = [];
  const { reminders: r } = state;
  let near = 0;
  for (const car of CARS) {
    if (!watched.has(car.id)) continue;
    const left = car.endsAt - now;
    if (r.before && left > 0 && left <= r.before * MIN) {
      out.push({ id: `close-${car.id}`, at: car.endsAt - r.before * MIN, kind: 'close', car });
    }
    if (!isValued(car)) continue;
    if (r.over && car.bid > car.maxBid) out.push({ id: `over-${car.id}`, at: now - 41 * MIN, kind: 'over', car });
    else if ((r.near || state.cars.includes(car.id)) && car.bid >= car.maxBid * 0.9) {
      out.push({ id: `near-${car.id}`, at: now - (12 + 9 * near++) * MIN, kind: 'near', car });
    }
  }
  const catalogue = dubaiMidnight(now) - 3 * 86_400_000 + 9 * 3_600_000;
  state.rules
    .filter((rule) => rule.on)
    .forEach((rule, i) => {
      matchesOf(rule)
        .filter(isValued)
        .slice(0, 2)
        .forEach((car, j) => out.push({ id: `match-${rule.id}-${car.id}`, at: catalogue + (i * 2 + j) * MIN, kind: 'match', car, rule }));
    });
  return out.sort((a, b) => b.at - a.at).slice(0, 8);
}
