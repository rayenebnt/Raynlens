import { maxBidOf, type AuctionResult, type Car, type Departure } from '../../lib/data';
import { useApp } from '../../lib/app';
import { useDetails } from '../../lib/details';
import type { Fmt, Lang } from '../../lib/i18n';
import { houseShort } from '../../lib/house';
import { dayIdOf } from '../../lib/sales';
import { Hide, Tpl } from '../../components/lock';
import { RESALE_NAMES } from '../../lib/snapshot';
import { sameAs } from '../../lib/same';

// How cars identical to this one sold lately (collector/src/recent.ts): the same model, built at most a year apart, in
// the same band of mileage; or, when the car's max bid comes from others of its model, those. In the words each source allows: a car whose auction ended, on Emirates Auction or Al
// Wataneya, gives its last bid, not a confirmed sale (the seller still has to approve it), and "at least" that much when it
// was read just before the close; a listing that left a resale site (Cars24, CarSwitch) was sold or taken down, most likely
// sold when a buyer had reserved it. Everyone sees them, the visitor included: only the car's own max bid stays for the paid
// analysis, the one that comes from these results too (lib/car.ts Usual).

/** The Dubai day of a moment, as a short date: "19 Dec". */
const dayOf = (iso: string, f: Fmt) => f.date(dayIdOf(Date.parse(iso)));
/** A range of prices with its currency once: AED 31,000–36,500 · 31 000–36 500 AED. */
const aedRange = (low: number, high: number, f: Fmt, lang: Lang) => {
  if (low === high) return f.aed(low);
  const r = `${f.num(low)}–${f.num(high)}`;
  return lang === 'en' ? `AED ${r}` : lang === 'fr' ? `${r} AED` : `${r} درهم`;
};

export function RecentSales({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const { d } = useDetails(car);
  // A car with no make, model or year, or one that does not run, has no identical car.
  if (car.none === 'unknown_car' || car.none === 'not_comparable') return null;
  const r = d?.recent;
  const max = maxBidOf(car);
  // The closest of its model at auction, of other years or mileages, that its max bid rests on (lib/car.ts Usual).
  const near = r?.usual?.near ?? [];
  const nResults = near.length ? 0 : (r?.resultsAll ?? 0);
  const nGone = r?.departuresAll ?? 0;
  // Nothing sold yet, at auction or on a resale site: nothing to show.
  if (!nResults && !nGone && !near.length) return null;
  return (
    <section className="sec rsales" aria-labelledby="rs-title">
      <div className="sec__head">
        <h2 className="sec__title" id="rs-title">
          {t('rs.title')}
        </h2>
      </div>
      {(nResults > 0 || nGone > 0) && <p className="rsales__sub">{t('rs.sub', sameAs(car, t, f))}</p>}

      {near.length > 0 && (
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('rs.auction')}</h3>
          </div>
          <p className="blk__how">
            {t('us.near', { n: near.length })}
            {max !== null && max > 0 && (
              <>
                {' '}
                <Tpl text={t('rs.yourMax')} parts={{ aed: <b className="num"><Hide>{f.aed(max)}</Hide></b> }} />
              </>
            )}
          </p>
          <ResultsTable rows={near} caption={t('us.near', { n: near.length })} />
          <p className="blk__src muted">
            {t('rs.auctionHow')}
            {near.some((x) => x.atLeast) && ` ${t('rs.leastHow')}`}
          </p>
        </div>
      )}

      {nResults > 0 && (
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('rs.auction')}</h3>
            {r && r.low !== null && r.high !== null && <b className="blk__v num">{aedRange(r.low, r.high, f, lang)}</b>}
          </div>
          <p className="blk__how">
            {nResults === 1 ? t('rs.auctionOne') : t('rs.auctionSum', { n: nResults })}
            {max !== null && max > 0 && (
              <>
                {' '}
                <Tpl text={t('rs.yourMax')} parts={{ aed: <b className="num"><Hide>{f.aed(max)}</Hide></b> }} />
              </>
            )}
          </p>
          {r && r.results.length > 0 && <ResultsTable rows={r.results} />}
          <p className="blk__src muted">
            {t('rs.auctionHow')}
            {r?.results.some((x) => x.atLeast) && ` ${t('rs.leastHow')}`}
            {car.house === 'mh' && ` ${t('rs.mhNone')}`}
          </p>
        </div>
      )}

      {nGone > 0 && (
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('rs.resale')}</h3>
          </div>
          <p className="blk__how">
            {t('rs.goneSum', { n: nGone })}
            {r && r.reservedAll > 0 && ` ${t('rs.reservedSum', { r: r.reservedAll })}`}
            {r && (r.soldAll ?? 0) > 0 && ` ${t('rs.soldSum', { s: r.soldAll ?? 0 })}`}
          </p>
          {r && r.departures.length > 0 && <DeparturesTable rows={r.departures} />}
          <p className="blk__src muted">{t('rs.resaleHow')}</p>
        </div>
      )}
    </section>
  );
}

function ResultsTable({ rows, caption }: { rows: AuctionResult[]; caption?: string }) {
  const { t, f } = useApp();
  return (
    <table className="tbl tbl--sales">
      <caption className="sr">{caption ?? t('rs.auctionCap')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('rs.thDate')}</th>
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
            <td className="c-date num">{dayOf(x.at, f)}</td>
            <td className="c-year num">
              {x.year}
              {x.model && <small className="rsales__tag">{x.model}</small>}
              {(x.specs === 'us' || x.specs === 'imported') && <small className="rsales__tag">{t('rs.import')}</small>}
              {x.accident && <small className="rsales__tag">{t('rs.accident')}</small>}
            </td>
            <td className="c-km num">{x.km !== null ? f.km(x.km) : '—'}</td>
            <td className="c-days">
              {houseShort(x.house ?? 'ea', t)}
              {x.bids > 0 && <small className="rsales__site num">{t('rs.bids', { n: x.bids })}</small>}
            </td>
            <td className="c-price num ta-e">
              {x.atLeast && <small className="rsales__least">{t('rs.least')}</small>}
              {f.aed(x.price)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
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
