// The cars of the sale, from the collected data (lib/snapshot.ts): the open lots of Emirates Auction, with their resale
// value from the cars for sale on Cars24. Prices, bids and end times are those of the moment the data were collected.

import { snapshot } from './snapshot';
import { carOf, isValued, sampleOf, type Band, type Car, type SpecGroup, type Specs, type Valued } from './car';

export type { City, NoValue, ValueNote } from './snapshot';
export * from './car';

const SNAP = snapshot();

/** When the data were collected. */
export const DATA_AT = Date.parse(SNAP.at);
export const SOURCES = { auction: SNAP.auction, resale: SNAP.resale };
/** The year the data were collected, to tell a car's age. */
export const DATA_YEAR = new Date(DATA_AT).getUTCFullYear();
/** The collector has recorded the closing prices since this day: the likely price will come from them. */
export const RECORDING_SINCE = Date.parse('2026-12-16T00:00:00+04:00');

export const CARS: Car[] = SNAP.lots.map((l) => carOf(l, SNAP.photoSheets));
export const CAR_BY_ID: ReadonlyMap<string, Car> = new Map(CARS.map((c) => [c.id, c]));
export const VALUED: Valued[] = CARS.filter(isValued);

export const BAND_COUNT: Record<Band, number> = CARS.reduce(
  (acc, c) => ({ ...acc, [c.band]: acc[c.band] + 1 }),
  { good: 0, fair: 0, risky: 0, none: 0 } as Record<Band, number>,
);

export const YEARS = [...new Set(CARS.flatMap((c) => (c.year === null ? [] : [c.year])))].sort((a, b) => a - b);
export const specGroup = (s: Specs): SpecGroup => s;

/** The car whose analysis everyone can open, as an example (lib/car.ts). */
export const SAMPLE_LOT: string = sampleOf(CARS);

/** The cars a first visit already follows, so the watchlist shows what it does: one of each band, open as long as possible. */
export const SAMPLE_WATCH: string[] = (() => {
  const pick = (band: Band) =>
    CARS.filter((c) => c.band === band && c.photo && c.id !== SAMPLE_LOT).sort((a, b) => b.endsAt - a.endsAt)[0]?.id;
  return [SAMPLE_LOT, pick('good'), pick('fair'), pick('risky'), pick('none')].filter((id): id is string => !!id);
})();

