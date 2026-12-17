import { BAND_COUNT, CARS, DATA_AT } from '../lib/data';
import { useLive } from '../lib/live';
import { CALENDAR_HREF, cx, useApp } from '../lib/app';
import { useNow } from '../lib/time';
import { BandIcon, Countdown } from '../components/bits';
import { ListSheets, useListModel, type ListUi } from './list/model';
import { ListPicks } from './list/ListPicks';
import { GainTape } from './Gain';

export { START_UI, type ListUi } from './list/model';

// ---------------------------------------------------------------- screen 3: the cars of one sale

export function SaleList({ ui, setUi }: { ui: ListUi; setUi(ui: ListUi): void }) {
  const m = useListModel(ui, setUi);
  return (
    <main id="main" className="sale">
      <GainTape scope="all" />
      <SaleHead />
      <ListPicks m={m} />
      <ListSheets m={m} />
    </main>
  );
}

// ---------------------------------------------------------------- sale header

export function SaleHead() {
  const { t, f } = useApp();
  const { state } = useLive();
  // Live: the sale on Emirates Auction, and the page with it. With the server, only while the page follows the sale.
  // The pill keeps its room when it hides, and the data line the room of its longest texts (LiveRoom): the head does not
  // move when the connection state changes.
  const live = state === 'file' || state === 'live';
  return (
    <section className="shead" aria-labelledby="page-title">
      <div className="wrap shead__in">
        <div className="shead__title">
          <nav className="crumbs d-only" aria-label="Breadcrumb">
            <a className="lbl" href={CALENDAR_HREF}>
              {t('sale.crumb')}
            </a>
            <span className="lbl" aria-hidden="true">
              /
            </span>
            <span className="lbl" aria-current="page">
              {t('house')}
            </span>
          </nav>
          <p className="kicker m-only">
            <span className="lbl">{t('sale.kicker')}</span>
            <span className={cx('live', !live && 'is-off')}>{t('sale.live')}</span>
          </p>
          <h1 id="page-title" tabIndex={-1}>
            {t('sale.name')}
          </h1>
          <p className="shead__meta d-only">
            {t('sale.meta')}
            <span className={cx('live', !live && 'is-off')}>{t('sale.live')}</span>
          </p>
          <p className={cx('shead__data', state === 'lost' && 'is-lost')}>
            <span>
              <DataLine />
            </span>
            {state !== 'file' && <LiveRoom />}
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
          <div className="is-none d-only">
            <dt className="lbl">{t('stat.none')}</dt>
            <dd className="num">
              <BandIcon band="none" size={10} /> {f.num(BAND_COUNT.none)}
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

/** How fresh the figures are: the moment of the file, or the page live with the server (lib/live.ts). */
function DataLine() {
  const { t, f } = useApp();
  const { state, lastBidAt } = useLive();
  if (state === 'file')
    return (
      <>
        <span>{t('data.at', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</span> <span className="d-only">{t('data.still')}</span>
      </>
    );
  if (state === 'live')
    return (
      <>
        <span>{lastBidAt ? t('data.live', { time: f.time(lastBidAt) }) : t('data.liveWait')}</span>{' '}
        <span className="d-only">{t('data.liveNote')}</span>
      </>
    );
  if (state === 'connecting') return <span>{t('data.connecting')}</span>;
  if (state === 'paused') return <span>{t('data.paused', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</span>;
  return <span>{t('data.lost', { time: f.time(Math.max(DATA_AT, lastBidAt ?? 0)) })}</span>;
}

// Unseen, under the data line: its longest texts (live on a computer, paused on a phone) hold their room in every state.
function LiveRoom() {
  const { t, f } = useApp();
  const time = f.time(DATA_AT);
  return (
    <>
      <span className="shead__room" aria-hidden="true">
        <span>{t('data.live', { time })}</span> <span className="d-only">{t('data.liveNote')}</span>
      </span>
      <span className="shead__room" aria-hidden="true">
        {t('data.paused', { date: f.day(DATA_AT), time })}
      </span>
    </>
  );
}

function NextClose() {
  const now = useNow();
  const next = CARS.reduce((m, c) => (c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}
