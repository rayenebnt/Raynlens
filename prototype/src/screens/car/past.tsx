import { isUsual, maxBidOf, type AuctionResult, type Car } from '../../lib/data';
import { cx, useApp } from '../../lib/app';
import { useDetails } from '../../lib/details';
import { houseShort, OUTCOME_BAND } from '../../lib/house';
import { sameAs } from '../../lib/same';
import { OutcomeIcon } from '../../components/bits';
import { Hide, Tpl } from '../../components/lock';
import { dayOf } from './recent';

// The cars like this one that already went through an auction (collector/src/recent.ts pastSales): on Emirates Auction, at Al
// Wataneya, or in a hall of Marhaba or Al Qaryah that somebody followed. Each with what became of it, sold or not, as far as
// anything tells (lib/outcome.ts), and its last bid. First this very car, when it was on sale before; then the identical ones: the
// same model, built at most a year apart, in the same band of mileage; then, to make up five, the closest others of its model.
// Everyone sees them, the visitor included: only the car's own max bid stays for the paid analysis.

export function PastAuctions({ car }: { car: Car }) {
  const { t, f } = useApp();
  const { d } = useDetails(car);
  // A car with no make, model or year, or one that does not run, is compared with no other.
  if (!d || car.none === 'unknown_car' || car.none === 'not_comparable') return null;
  const p = d.past;
  const max = maxBidOf(car);
  const yourMax = max !== null && max > 0 && <Tpl text={t('rs.yourMax')} parts={{ aed: <b className="num"><Hide>{f.aed(max)}</Hide></b> }} />;
  const open = p ? p.all - p.sold - p.unsold : 0;
  const rows = p ? [...(p.own ? [p.own] : []), ...p.same, ...p.near] : [];
  return (
    <section className="sec rsales" aria-labelledby="ps-title">
      <div className="sec__head">
        <h2 className="sec__title" id="ps-title">
          {t('oc.sim.t')}
        </h2>
      </div>
      {!p && <p className="blk__how">{t('oc.sim.none')}</p>}

      {p?.own && (
        <div className="blk">
          <h3 className="lbl">{t('oc.sim.own')}</h3>
          <Results rows={[p.own]} caption={t('oc.sim.own')} />
        </div>
      )}

      {p && p.same.length > 0 && (
        <div className="blk">
          <h3 className="lbl">{t('oc.sim.same')}</h3>
          <p className="blk__how">{t('oc.sim.who', sameAs(car, t, f))}</p>
          {p.all > 1 && (
            <ul className="osum num">
              {p.sold > 0 && (
                <li className="is-good">
                  <OutcomeIcon is="sold" />
                  {t('oc.sim.nSold', { n: p.sold })}
                </li>
              )}
              {p.unsold > 0 && (
                <li>
                  <OutcomeIcon is="unsold" />
                  {t('oc.sim.nUnsold', { n: p.unsold })}
                </li>
              )}
              {open > 0 && <li>{t('oc.sim.nOpen', { n: open })}</li>}
            </ul>
          )}
          {((p.all > 1 && p.low !== null && p.high !== null) || yourMax) && (
            <p className="blk__how num">
              {p.all > 1 && p.low !== null && p.high !== null && (
                <b className="osum__r">{p.low === p.high ? t('oc.sim.at', { aed: f.aed(p.low) }) : t('oc.sim.range', { low: f.aed(p.low), high: f.aed(p.high) })}</b>
              )}{' '}
              {yourMax}
            </p>
          )}
          <Results rows={p.same} caption={t('oc.sim.cap')} />
        </div>
      )}

      {p && p.near.length > 0 && (
        <div className="blk">
          <h3 className="lbl">{t('oc.sim.near')}</h3>
          {/* The max bid of a car without a resale value may rest on them (lib/car.ts Usual). */}
          {!p.same.length && isUsual(car) && yourMax && <p className="blk__how num">{yourMax}</p>}
          <Results rows={p.near} caption={t('oc.sim.near')} />
        </div>
      )}

      {p && (
        <p className="blk__src muted">
          {t('oc.sim.note')}
          {rows.some((x) => x.atLeast) && ` ${t('rs.leastHow')}`}
        </p>
      )}
    </section>
  );
}

function Results({ rows, caption }: { rows: AuctionResult[]; caption: string }) {
  const { t, f } = useApp();
  return (
    <table className="tbl tbl--past">
      <caption className="sr">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t('oc.sim.thResult')}</th>
          <th scope="col">{t('th.year')}</th>
          <th scope="col">{t('th.km')}</th>
          <th scope="col">{t('h.lbl')}</th>
          <th scope="col" className="ta-e">
            {t('rs.thLast')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((x) => (
          <tr key={`${x.house ?? 'ea'}-${x.id}-${x.at}`}>
            <td className="c-out">
              <span className={cx('ores', x.is && `is-${OUTCOME_BAND[x.is]}`)}>
                {x.is && <OutcomeIcon is={x.is} />}
                {t(x.is ? `oc.${x.is}` : 'oc.unknown')}
              </span>
            </td>
            <td className="c-year num">
              {x.year}
              {x.model && <small className="rsales__tag">{x.model}</small>}
              {(x.specs === 'us' || x.specs === 'imported') && <small className="rsales__tag">{t('rs.import')}</small>}
              {x.accident && <small className="rsales__tag">{t('rs.accident')}</small>}
            </td>
            <td className="c-km num">{x.km !== null ? f.km(x.km) : '—'}</td>
            <td className="c-days">
              {houseShort(x.house ?? 'ea', t)}
              <small className="rsales__site num">{dayOf(x.at, f)}</small>
            </td>
            <td className="c-price num ta-e">
              {x.price !== null ? (
                <>
                  {x.atLeast && <small className="rsales__least">{t('rs.least')}</small>}
                  {f.aed(x.price)}
                </>
              ) : (
                <span className="ores">{t('oc.noBid')}</span>
              )}
              {x.price === null && x.start !== undefined && <small className="rsales__site">{t('oc.sim.start', { aed: f.aed(x.start) })}</small>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
