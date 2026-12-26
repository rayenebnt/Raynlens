import { useState } from 'react';
import { isPro, lotHref, useApp, type Route } from '../lib/app';
import { CAR_BY_ID } from '../lib/data';
import { rankOf, SOON_CARS, useHalls } from '../lib/halls';
import { CarTime, Icon, VerdictTag } from './bits';

/**
 * At the foot of every page: the car followed that is about to come up in its hall, the nearest one, with its place there, live, and
 * its max bid; a click shows its analysis. It goes once the car's turn is over, or when the reader closes it: the next one takes its
 * place. A reminder of the alerts page (lib/alerts.ts Reminders.passing); the extension says it with the site closed too
 * (extension/passer.ts).
 */
export function PassStrip({ route }: { route: Route }) {
  const { t, account, alerts, watched } = useApp();
  const halls = useHalls();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const cars =
    isPro(account.plan) && alerts.reminders.passing
      ? [...watched].flatMap((id) => {
          const car = CAR_BY_ID.get(id);
          const n = car && !closed.has(id) && !(route.name === 'lot' && route.id === id) ? rankOf(car, halls) : Infinity;
          return car && n <= SOON_CARS ? [{ car, n }] : [];
        })
      : [];
  const car = cars.sort((a, b) => a.n - b.n)[0]?.car;
  return (
    <div className="pstrip" aria-live="polite">
      {car && (
        <div key={car.id} className="pstrip__in">
          <a className="pstrip__a" href={lotHref(car.id)}>
            <CarTime car={car} />
            <b className="pstrip__name">{car.name}</b>
            <span className="num">{car.year}</span>
            <VerdictTag car={car} />
          </a>
          <button type="button" className="ib" aria-label={t('f.close')} onClick={() => setClosed(new Set(closed).add(car.id))}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
