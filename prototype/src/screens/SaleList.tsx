import type { V } from '../lib/app';
import { BAND_COUNT, CARS } from '../lib/data';
import { cx, useApp } from '../lib/app';
import { useNow } from '../lib/time';
import { BandIcon, Countdown } from '../components/bits';
import {
  CarRow,
  EmptyList,
  FilterPanel,
  ListSheets,
  MobileControls,
  NO_FILTERS,
  SortSeg,
  TagList,
  useListModel,
  type ListModel,
  type ListUi,
} from './list/model';
import { ListCards } from './list/ListCards';
import { ListPicks } from './list/ListPicks';
import { ListMap } from './list/ListMap';

export { START_UI, type ListUi } from './list/model';

// ---------------------------------------------------------------- the screen: one header, four proposals for the cars

export function SaleList({ ui, setUi, v }: { ui: ListUi; setUi(ui: ListUi): void; v: V }) {
  const m = useListModel(ui, setUi);
  return (
    <main id="main" className={cx('sale', `sale--${v}`)}>
      <SaleHead />
      {v === 'a' && <TableView m={m} />}
      {v === 'b' && <ListCards m={m} />}
      {v === 'c' && <ListPicks m={m} />}
      {v === 'd' && <ListMap m={m} />}
      <ListSheets m={m} />
    </main>
  );
}

// ---------------------------------------------------------------- A · the table

function TableView({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const { shown } = m;
  return (
    <div className="wrap sbody">
      <aside className="side d-only" aria-labelledby="fp-d-title">
        <div className="fpanel">
          <div className="fpanel__head">
            <h2 className="lbl" id="fp-d-title">
              {t('f.title')}
            </h2>
            {m.tags.length > 0 && (
              <button type="button" className="link num" onClick={() => m.setFilters(NO_FILTERS)}>
                {t('f.reset')}
              </button>
            )}
          </div>
          <FilterPanel idp="fp-d" filters={m.ui.filters} q={m.ui.q} setFilters={m.setFilters} />
        </div>
      </aside>

      <section className="results" aria-labelledby="results-title">
        <h2 className="sr" id="results-title">
          {t('list.label')}
        </h2>

        <MobileControls m={m} />

        {/* desktop toolbar */}
        <div className="tbar d-only">
          <p className="tbar__count" aria-live="polite">
            <b className="num">{m.countText}</b>
          </p>
          <TagList m={m} />
          <SortSeg m={m} />
        </div>

        <div className="lhead" aria-hidden="true">
          <span className="lbl m-only">{t('col.photo')}</span>
          <span className="lbl m-only">{t('col.carM')}</span>
          <span className="lbl m-only ta-e">{t('col.score')}</span>
          <span className="d-only" />
          <span className="lbl d-only">{t('col.car')}</span>
          <span className="lbl d-only ta-e">{t('col.bid')}</span>
          <span className="lbl d-only ta-e">{t('col.time')}</span>
          <span className="lbl d-only ta-e">{t('col.max')}</span>
          <span className="lbl d-only ta-c">{t('col.score')}</span>
          <span className="d-only" />
        </div>

        {shown.length ? (
          <ul className="list">
            {shown.map((c) => (
              <CarRow key={c.id} car={c} />
            ))}
          </ul>
        ) : (
          <EmptyList m={m} />
        )}
        {shown.length > 0 && <p className="lend num">{t('list.end', { n: f.num(shown.length) })}</p>}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- sale header

export function SaleHead() {
  const { t, f, soon } = useApp();
  return (
    <section className="shead" aria-labelledby="page-title">
      <div className="wrap shead__in">
        <div className="shead__title">
          <nav className="crumbs d-only" aria-label="Breadcrumb">
            <button type="button" className="lbl" onClick={soon}>
              {t('sale.crumb')}
            </button>
            <span className="lbl" aria-hidden="true">
              /
            </span>
            <span className="lbl" aria-current="page">
              Emirates Auction
            </span>
          </nav>
          <p className="kicker m-only">
            <span className="lbl">{t('sale.kicker')}</span>
            <span className="live">{t('sale.live')}</span>
          </p>
          <h1 id="page-title" tabIndex={-1}>
            {t('sale.name')}
          </h1>
          <p className="shead__meta d-only">
            {t('sale.meta')}
            <span className="live">{t('sale.live')}</span>
          </p>
        </div>
        <dl className="stats">
          <div>
            <dt className="lbl">{t('stat.cars')}</dt>
            <dd className="num">{f.num(CARS.length)}</dd>
          </div>
          <div className="is-good">
            <dt className="lbl">{t('stat.good')}</dt>
            <dd className="num">
              <BandIcon band="good" size={10} /> {BAND_COUNT.good}
            </dd>
          </div>
          <div className="is-fair d-only">
            <dt className="lbl">{t('stat.fair')}</dt>
            <dd className="num">
              <BandIcon band="fair" size={10} /> {BAND_COUNT.fair}
            </dd>
          </div>
          <div className="is-risky d-only">
            <dt className="lbl">{t('stat.risky')}</dt>
            <dd className="num">
              <BandIcon band="risky" size={10} /> {BAND_COUNT.risky}
            </dd>
          </div>
          <div className="stats__next">
            <dt className="lbl">{t('stat.next')}</dt>
            <dd>
              <NextClose />
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function NextClose() {
  const now = useNow();
  const next = CARS.reduce((m, c) => (c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}
