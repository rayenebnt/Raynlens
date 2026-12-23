import { kmWhyOf, type Car, type KmWhy } from './car';
import type { Fmt, T } from './i18n';
import { FORECAST_YEARS, RESALE_NAMES, type ForecastUsed, type ResaleSource } from './lot';

// How a forecast is said, on the site and in the extension (texts in i18n-forecast.ts): what it rests on, what is taken off
// it to be safe, and at what mileage the car is counted when its own is not known.

/** What a forecast rests on: the `n` closest cars of the model, saying which are ads of some months ago, its average price,
 *  or both. `{src}` stays, for the credit to take its place. */
function whatOf(fc: ForecastUsed, n: number, average: boolean, t: T): string {
  const old = fc.old ?? 0;
  const cars = t(fc.series ? 'fc.series' : !old ? 'fc.cars' : old < n ? 'fc.carsMix' : 'fc.carsOld', { n, old });
  return !average ? cars : t(n ? 'fc.both' : 'fc.avg', { cars, src: '{src}' });
}

/** « Forecast from the 4 cars of this model…, less 10% to be safe. » */
export const fcFrom = (fc: ForecastUsed, n: number, average: boolean, t: T, f: Fmt) =>
  t('fc.from', { what: whatOf(fc, n, average, t), pct: f.share(fc.cut) });

/** The sites whose asking prices a value rests on, as a sentence names them: those its compared cars come from. When the
 *  server leaves these cars out (a viewer without a plan): the used-car sites of the UAE. */
export const sitesOf = (car: Pick<Car, 'comps'>, t: T, f: Fmt) => {
  const sites = (Object.keys(RESALE_NAMES) as ResaleSource[]).filter((s) => car.comps.some((c) => c.source === s));
  return sites.length ? f.list(sites.map((s) => RESALE_NAMES[s])) : t('b.sites');
};

/** « Sold without a key…: counted at 122,000 km… »; empty when the car's own mileage counts. */
export const fcKm = (fc: ForecastUsed, why: KmWhy, house: string, t: T, f: Fmt) =>
  fc.km === undefined ? '' : t(`fc.km.${why}`, { km: f.km(fc.km), house });

/** The same in a few words, under the value: « forecast, 4 close listings · sold without a key ». */
export function fcHint(car: Pick<Car, 'compsTotal' | 'km' | 'keys' | 'flags'> & { average: unknown }, fc: ForecastUsed, t: T): string {
  const said = t(!car.average ? 'fc.hint' : car.compsTotal ? 'fc.hintBoth' : 'fc.hintAvg', { n: car.compsTotal });
  return fc.km === undefined ? said : `${said} · ${t(`fc.hintKm.${kmWhyOf(car)}`)}`;
}

/** The years a car's model is looked for: none of them for sale, there is no forecast. */
export const forecastYears = (year: number) => ({
  y1: year - FORECAST_YEARS,
  y2: Math.max(year, Math.min(year + FORECAST_YEARS, new Date().getFullYear())),
});
