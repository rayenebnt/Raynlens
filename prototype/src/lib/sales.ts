import { BAND_COUNT, CARS, type City } from './data';

// The sale calendar: today's live sale (the 142 sample cars) and the next three weeks.
// Dates follow the day the prototype is opened, so the calendar never looks stale. Sample data.

export type SaleKind = 'online' | 'gov' | 'bank' | 'salvage' | 'premium';

export interface Sale {
  id: string;
  /** Days from today. */
  day: number;
  kind: SaleKind;
  city: City;
  /** Lots start closing at this time, UAE. */
  time: string;
  cars: number;
  /** Good deals found, once the catalogue is out. */
  good: number | null;
  /** Days from today when the catalogue comes out (and the scores with it). */
  catalogue: number;
  live: boolean;
}

const DAY = 86_400_000;
const DUBAI = 4 * 3_600_000; // UTC+4 all year

/** Midnight in Dubai, as a timestamp. */
export const dubaiMidnight = (ms: number) => Math.floor((ms + DUBAI) / DAY) * DAY - DUBAI;
/** 0 for Monday … 6 for Sunday, in Dubai. */
export const dubaiWeekday = (ms: number) => (new Date(ms + DUBAI).getUTCDay() + 6) % 7;
export const dayAt = (today: number, day: number) => today + day * DAY + 12 * 3_600_000;

// day, kind, location, closing time, cars, good deals (null: catalogue not out yet)
const NEXT: [number, SaleKind, City, string, number, number | null][] = [
  [1, 'gov', 'abudhabi', '18:00', 64, 9],
  [3, 'online', 'dubai', '19:00', 156, 41],
  [5, 'salvage', 'sharjah', '17:00', 48, null],
  [6, 'bank', 'dubai', '18:30', 73, null],
  [8, 'online', 'dubai', '19:00', 138, null],
  [10, 'premium', 'dubai', '20:00', 32, null],
  [13, 'gov', 'sharjah', '18:00', 57, null],
  [15, 'online', 'abudhabi', '19:00', 121, null],
  [17, 'online', 'dubai', '19:00', 149, null],
];

/** Catalogues come out three days before the sale. */
const CATALOGUE_LEAD = 3;

export const SALES: Sale[] = [
  { id: 'live', day: 0, kind: 'online', city: 'dubai', time: '', cars: CARS.length, good: BAND_COUNT.good, catalogue: -3, live: true },
  ...NEXT.map(([day, kind, city, time, cars, good]) => ({
    id: `s${day}`,
    day,
    kind,
    city,
    time,
    cars,
    good: day - CATALOGUE_LEAD <= 0 ? good : null,
    catalogue: day - CATALOGUE_LEAD,
    live: false,
  })),
];
