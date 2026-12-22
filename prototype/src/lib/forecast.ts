import { kmWhyOf, type Car, type KmWhy } from './car';
import type { Fmt, T } from './i18n';
import { FORECAST_YEARS, type ForecastUsed } from './lot';

// How a forecast is said, on the site and in the extension (texts in i18n-forecast.ts): what it rests on, what is taken off
// it to be safe, and at what mileage the car is counted when its own is not known.

/** The key of what a forecast rests on: `n` closest cars for sale, the average price of the model, or both. */
const whatKey = (fc: ForecastUsed, n: number, average: boolean) => (fc.series ? 'fc.series' : !average ? 'fc.cars' : n ? 'fc.both' : 'fc.avg');

/** « Forecast from the 4 cars of this model…, less 10% to be safe. »: `{src}` stays, for the credit to take its place. */
export const fcFrom = (fc: ForecastUsed, n: number, average: boolean, t: T, f: Fmt) =>
  t('fc.from', { what: t(whatKey(fc, n, average), { n, src: '{src}' }), pct: f.share(fc.cut) });

/** « Sold without a key…: counted at 122,000 km… »; empty when the car's own mileage counts. */
export const fcKm = (fc: ForecastUsed, why: KmWhy, house: string, t: T, f: Fmt) =>
  fc.km === undefined ? '' : t(`fc.km.${why}`, { km: f.km(fc.km), house });

/** The same in a few words, under the value: « forecast, 4 close listings · sold without a key ». */
export function fcHint(car: Pick<Car, 'compsTotal' | 'km' | 'keys' | 'flags'> & { average: unknown }, fc: ForecastUsed, t: T): string {
  const said = car.average ? t(car.compsTotal ? 'fc.hintBoth' : 'fc.hintAvg') : t('fc.hint', { n: car.compsTotal });
  return fc.km === undefined ? said : `${said} · ${t(`fc.hintKm.${kmWhyOf(car)}`)}`;
}

/** The years a car's model is looked for: none of them for sale, there is no forecast. */
export const forecastYears = (year: number) => ({
  y1: year - FORECAST_YEARS,
  y2: Math.max(year, Math.min(year + FORECAST_YEARS, new Date().getFullYear())),
});
