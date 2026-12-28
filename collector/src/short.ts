import { carKey, indexListings } from './compare.ts';
import { keptAverages } from './gccdeals.ts';
import type { ShortCar } from './okcom.ts';
import { republished } from './resale.ts';
import type { Store } from './store.ts';
import { aqShownLots, awShownLots, cpShownLots, lotView, mhShownLots, modelFor, plShownLots, repairBookOf, saleOverAt, withDamage } from './view.ts';
import type { SnapshotLot } from './view.ts';

/** From so many years between a car and the closest one for sale, republished ads closer to it make its forecast better. */
const YEARS_AWAY = 4;

/** No car of the model for sale, or a forecast that rests on a single price, on cars of another engine, or on cars far in age. */
function short({ year, resale: r }: Pick<SnapshotLot, 'year' | 'resale'>): boolean {
  if (!r.forecast) return r.none === 'not_enough';
  const prices = r.count + (r.average ? 1 : 0);
  const years = [...r.comps.map((c) => c.year), ...(r.average?.years ?? [])];
  return prices < 2 || !!r.forecast.series || !!r.forecast.lower || years.every((y) => Math.abs(y - (year ?? y)) >= YEARS_AWAY);
}

/**
 * The cars to come that lack cars for sale to compare with, the soonest to be sold first: those of every house that the
 * site shows, by the name under which `known` has ads of them (compare.ts carKey), found as for their value (view.ts). The
 * republished ads held already do not count: a car keeps its place until all those worth reading for it are read.
 */
export function carsShort(
  store: Pick<
    Store,
    'lots' | 'valueListings' | 'meta' | 'reports' | 'reportedLots' | 'mhShownCars' | 'hallCars' | 'hallEnds' | 'mhSales' | 'mhRuns' | 'awShownCars' | 'aqShownCars' | 'aqRuns' | 'plShownCars' | 'cpShownCars'
  >,
  known: { has(key: string): boolean },
  now = new Date(),
): ShortCar[] {
  const at = now.getTime();
  const index = indexListings(store.valueListings().filter((l) => !republished(l)), keptAverages(store), now);
  const book = withDamage(repairBookOf(store.reports(), store.reportedLots()), store, at);
  const own = [
    ...store.lots('open').flatMap((l) => lotView(l, index, book, now) ?? []),
    ...[...mhShownLots(store, index, book, at), ...awShownLots(store, index, book, at), ...aqShownLots(store, index, book, at), ...cpShownLots(store, index, book, at)].map(
      ({ view }) => view,
    ),
  ];
  const lots = [...own, ...plShownLots(store, index, book, at, own).map(({ view }) => view)].filter(
    (l) => l.status !== 'closed' && !(l.sale && saleOverAt(l.house, l.sale) <= at),
  );
  return lots
    .filter(short)
    .sort((a, b) => (a.endsAt ?? '').localeCompare(b.endsAt ?? ''))
    .flatMap((l) => {
      const key = carKey(l.make, l.house === 'ea' ? l.model : modelFor({ exact: known }, l.make, l.model, l.year), l.year);
      return key && l.year !== null && known.has(key) ? [{ key, year: l.year }] : [];
    });
}
