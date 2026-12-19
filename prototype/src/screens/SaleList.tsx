import { CARS, DATA_AT, hallOver, isOpen, isSealed, type Car, type House } from '../lib/data';
import { useLive } from '../lib/live';
import { CALENDAR_HREF, cx, useApp } from '../lib/app';
import type { Key } from '../lib/i18n';
import { houseName } from '../lib/house';
import { dayIdOf, isLiveSale, noonOf, saleOn } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandIcon, Countdown, HallTime, WayTags } from '../components/bits';
import { countBy, ListSheets, useListModel, type ListUi, type SaleScope } from './list/model';
import { ListPicks } from './list/ListPicks';
import { GainTape } from './Gain';
import { RunBoard } from './Run';

export { START_UI, type ListUi, type SaleScope } from './list/model';

// ---------------------------------------------------------------- screen 3: the cars of one sale, or every car

/**
 * `sale`: one house's sale on one day, opened from the sales page; only its cars, and no other house to pick. Without
 * it, every car at auction, with the house filter.
 */
export function SaleList({ ui, setUi, sale }: { ui: ListUi; setUi(ui: ListUi): void; sale: SaleScope | null }) {
  const m = useListModel(ui, setUi, sale);
  const theSale = sale && saleOn(sale.house, sale.day);
  return (
    <main id="main" className="sale">
      {sale ? theSale && <GainTape scope={theSale} /> : <GainTape scope="all" />}
      <SaleHead houses={m.ui.filters.houses} sale={sale} />
      {sale?.house === 'ea' && <RunBoard day={sale.day} />}
      <ListPicks m={m} />
      <ListSheets m={m} />
    </main>
  );
}

// ---------------------------------------------------------------- sale header

/** The head: one sale's cars; or every house's, or one house's when the filter keeps one. */
export function SaleHead({ houses, sale }: { houses: House[]; sale: SaleScope | null }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const one = sale ? sale.house : houses.length === 1 ? houses[0] : null;
  // What can still be bought: the lots that closed and the live sales that are over stay in the list a while, not here.
  const now = useEvery(60_000);
  const inSale = (c: Car) => (sale ? c.house === sale.house && dayIdOf(c.endsAt) === sale.day : !one || c.house === one);
  const cars = CARS.filter((c) => inSale(c) && isOpen(c, now));
  const theSale = sale && saleOn(sale.house, sale.day);
  // A sale's date, as the sales page gives it: in the path on a computer, above the title on a phone.
  const date = sale && f.day(noonOf(sale.day));
  // Sealed offers have a max offer and no score: counted apart from the cars without a value.
  const offers = cars.filter(isSealed).length;
  const bands = countBy(
    cars.filter((c) => !isSealed(c)),
    (c) => c.band,
  );
  const say = (all: Key, ea: Key, mh: Key, aw: Key) => t(one === 'mh' ? mh : one === 'aw' ? aw : one === 'ea' ? ea : all);
  // A sale: "Live" while it is being played, as on the sales page (a sale in the hall under way, lots or offers closing
  // today). The whole list: the bids on Emirates Auction, and the page with them; with the server, only while the page
  // follows the sale. Marhaba's bids are called in the hall, which Raynlens does not follow; Al Wataneya's offers stay
  // hidden. The pill keeps its room when it hides, and the data line the room of its longest texts (LiveRoom): the head
  // does not move when the connection state changes.
  const live = sale ? !!theSale && isLiveSale(theSale, now) : (state === 'file' || state === 'live') && one !== 'mh' && one !== 'aw';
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
            {sale ? (
              <>
                <span className="lbl">{houseName(sale.house, t)}</span>
                <span className="lbl" aria-hidden="true">
                  /
                </span>
                <span className="lbl" aria-current="page">
                  {date}
                </span>
              </>
            ) : (
              <span className="lbl" aria-current="page">
                {one ? houseName(one, t) : t('h.allHouses')}
              </span>
            )}
          </nav>
          <p className="kicker m-only">
            <span className="lbl">{sale ? `${houseName(sale.house, t)} · ${date}` : say('sale.kickerAll', 'sale.kicker', 'sale.kickerMh', 'sale.kickerAw')}</span>
            <span className={cx('live', !live && 'is-off')}>{t('sale.live')}</span>
          </p>
          <h1 id="page-title" tabIndex={-1}>
            {say('sale.nameAll', 'sale.name', 'sale.nameMh', 'sale.nameAw')}
          </h1>
          {/* One house: how its bids are made, plainly (online; or in person in the hall, and online). */}
          {one && (
            <WayTags hall={one === 'mh'} sealed={one === 'aw' && (theSale ? theSale.tender : cars.some(isSealed))} className="shead__ways" />
          )}
          <p className="shead__meta d-only">
            {say('sale.metaAll', 'sale.meta', 'sale.metaMh', 'sale.metaAw')}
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
            <dd className="num">{f.num(cars.length)}</dd>
          </div>
          {one === 'aw' ? (
            <div>
              <dt className="lbl">{t('t.statOffers')}</dt>
              <dd className="num">{f.num(offers)}</dd>
            </div>
          ) : (
            <>
              <div className="is-good">
                <dt className="lbl">{t('stat.good')}</dt>
                <dd className="num">
                  <BandIcon band="good" size={10} /> {f.num(bands.good ?? 0)}
                </dd>
              </div>
              <div className="is-fair d-only">
                <dt className="lbl">{t('stat.fair')}</dt>
                <dd className="num">
                  <BandIcon band="fair" size={10} /> {f.num(bands.fair ?? 0)}
                </dd>
              </div>
              <div className="is-risky d-only">
                <dt className="lbl">{t('stat.risky')}</dt>
                <dd className="num">
                  <BandIcon band="risky" size={10} /> {f.num(bands.risky ?? 0)}
                </dd>
              </div>
            </>
          )}
          <div className="is-none d-only">
            <dt className="lbl">{t('stat.none')}</dt>
            <dd className="num">
              <BandIcon band="none" size={10} /> {f.num(bands.none ?? 0)}
            </dd>
          </div>
          <div className="stats__next">
            {/* A sale in the hall: when it starts, or that it is under way; Marhaba's every sale: the next one. */}
            <dt className="lbl">{t(one === 'mh' ? (sale ? 'stat.saleStart' : 'stat.nextSale') : 'stat.next')}</dt>
            <dd>{one === 'mh' ? <NextSale cars={cars} /> : <NextClose cars={cars} />}</dd>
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

/**
 * The next lot to close online, or the next sealed offers to close. A live sale's cars do not close one by one on a clock:
 * they are left out.
 */
function NextClose({ cars }: { cars: Car[] }) {
  const now = useNow();
  const next = cars.reduce((m, c) => (!c.hall && c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}

/** The live sale under way, or the next one to start. */
function NextSale({ cars }: { cars: Car[] }) {
  const now = useNow();
  const hall = cars.reduce<Car['hall']>((m, c) => (c.hall && hallOver(c.hall) > now && (!m || c.hall.at < m.at) ? c.hall : m), null);
  return hall ? <HallTime hall={hall} /> : <span className="cd cd--closed">—</span>;
}
