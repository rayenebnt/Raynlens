import type { Car, Departure } from '../../lib/data';
import { useApp } from '../../lib/app';
import { useDetails } from '../../lib/details';
import type { Fmt } from '../../lib/i18n';
import { dayIdOf } from '../../lib/sales';
import { RESALE_NAMES } from '../../lib/snapshot';
import { sameAs } from '../../lib/same';

// How cars identical to this one left the resale sites lately (collector/src/recent.ts): the same model, built at most a year
// apart, in the same band of mileage. In the words each site allows: a listing that left Cars24 or CarSwitch was sold or taken
// down, most likely sold when a buyer had reserved it. Everyone sees them, the visitor included. Those that went through an
// auction are beside (past.tsx).

/** The Dubai day of a moment, as a short date: "19 Dec". */
export const dayOf = (iso: string, f: Fmt) => f.date(dayIdOf(Date.parse(iso)));

export function RecentSales({ car }: { car: Car }) {
  const { t, f } = useApp();
  const { d } = useDetails(car);
  // A car with no make, model or year, or one that does not run, has no identical car.
  if (car.none === 'unknown_car' || car.none === 'not_comparable') return null;
  const r = d?.recent;
  if (!r?.departuresAll) return null;
  return (
    <section className="sec rsales" aria-labelledby="rs-title">
      <div className="sec__head">
        <h2 className="sec__title" id="rs-title">
          {t('rs.title')}
        </h2>
      </div>
      <p className="rsales__sub">{t('rs.sub', sameAs(car, t, f))}</p>
      <div className="blk">
        <p className="blk__how">
          {t('rs.goneSum', { n: r.departuresAll })}
          {r.reservedAll > 0 && ` ${t('rs.reservedSum', { r: r.reservedAll })}`}
          {(r.soldAll ?? 0) > 0 && ` ${t('rs.soldSum', { s: r.soldAll ?? 0 })}`}
        </p>
        {r.departures.length > 0 && <DeparturesTable rows={r.departures} />}
        <p className="blk__src muted">{t('rs.resaleHow')}</p>
      </div>
    </section>
  );
}

function DeparturesTable({ rows }: { rows: Departure[] }) {
  const { t, f } = useApp();
  return (
    <table className="tbl tbl--sales">
      <caption className="sr">{t('rs.resaleCap')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('rs.thDate')}</th>
          <th scope="col">{t('th.year')}</th>
          <th scope="col">{t('th.km')}</th>
          <th scope="col">{t('rs.thStatus')}</th>
          <th scope="col" className="ta-e">
            {t('rs.thPrice')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((x) => {
          // It left between the last time it was seen and the reading that found it gone: both days when they differ.
          const seen = dayOf(x.seen, f);
          const gone = dayOf(x.gone, f);
          return (
            <tr key={`${x.source}-${x.id}`}>
              <td className="c-date num">{seen === gone ? gone : `${seen} – ${gone}`}</td>
              <td className="c-year num">
                {x.year}
                {x.model && <small className="rsales__tag">{x.model}</small>}
              </td>
              <td className="c-km num">{x.km !== null ? f.km(x.km) : '—'}</td>
              <td className="c-days">
                <span className={x.reserved || x.sold ? 'rsales__st is-reserved' : 'rsales__st'}>
                  {t(x.sold ? 'rs.sold' : x.reserved ? 'rs.reserved' : 'rs.gone')}
                </span>
                <small className="rsales__site">{RESALE_NAMES[x.source]}</small>
              </td>
              <td className="c-price num ta-e">{f.aed(x.price)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
