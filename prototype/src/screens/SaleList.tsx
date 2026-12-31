import { CARS, DATA_AT, hallOver, isOpen, SOURCES, type Car, type House } from '../lib/data';
import { useLive } from '../lib/live';
import { CALENDAR_HREF, cx, useApp } from '../lib/app';
import type { Key } from '../lib/i18n';
import { houseName, inHall, inTurn, whenRead } from '../lib/house';
import { dayIdOf, isLiveSale, noonOf, saleOn } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { Countdown, HallTime, WayTags } from '../components/bits';
import { ListSheets, useListModel, type ListUi, type SaleScope } from './list/model';
import { ListPicks } from './list/ListPicks';
import { GainTape } from './Gain';
import { HallBoards, useMayBeOver } from './HallRun';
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
      {theSale && inTurn(theSale.house) && <HallBoards sale={theSale} wait />}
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
  const now = useEvery(15_000);
  const inSale = (c: Car) => (sale ? c.house === sale.house && dayIdOf(c.endsAt) === sale.day : !one || c.house === one);
  const all = CARS.filter(inSale);
  const cars = all.filter((c) => isOpen(c, now));
  // A sale that is over: its day, and how many cars it had while they are still listed.
  const ended = sale !== null && !cars.length && (all.length > 0 || sale.day < dayIdOf(now));
  const theSale = sale && saleOn(sale.house, sale.day);
  // A sale's date, as the sales page gives it: in the path on a computer, above the title on a phone.
  const date = sale && f.day(noonOf(sale.day));
  const say = (all: Key, each: Record<House, Key>) => t(one ? each[one] : all);
  // A sale: "Live" while it is being played, as on the sales page (a live sale under way, lots closing today). The
  // whole list: the bids on Emirates Auction, and the page with them; with the server, only while the page follows the
  // sale. Marhaba's and Al Qaryah's bids are called in the hall: Raynlens follows its cars, not its bids (HallRun.tsx); Al
  // Wataneya shows each vehicle's highest bid on its own page only, which Raynlens reads every hour. The pill keeps its room
  // when it hides, and the data line the room of its longest texts (LiveRoom): the head does not move when the connection
  // state changes.
  const mayBeOver = useMayBeOver(theSale);
  const live = sale ? !!theSale && isLiveSale(theSale, now) && !mayBeOver : (state === 'file' || state === 'live') && (!one || one === 'ea');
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
            <span className="lbl">{sale ? `${houseName(sale.house, t)} · ${date}` : say('sale.kickerAll', { ea: 'sale.kicker', mh: 'sale.kickerMh', aw: 'sale.kickerAw', aq: 'sale.kickerAq', pl: 'sale.kickerPl', cp: 'sale.kickerCp', gc: 'sale.kickerGc' })}</span>
            <span className={cx('live', !live && 'is-off')}>{t('sale.live')}</span>
          </p>
          <h1 id="page-title" tabIndex={-1}>
            {say('sale.nameAll', { ea: 'sale.name', mh: 'sale.nameMh', aw: 'sale.nameAw', aq: 'sale.nameMh', pl: 'sale.nameAw', cp: 'sale.nameAw', gc: 'sale.nameMh' })}
          </h1>
          {/* One house: how its bids are made, plainly (online; or in person in the hall, and online). */}
          {one && (
            <WayTags hall={inHall(one)} className="shead__ways" />
          )}
          <p className="shead__meta d-only">
            {say('sale.metaAll', { ea: 'sale.meta', mh: 'sale.metaMh', aw: 'sale.metaAw', aq: 'sale.metaAq', pl: 'sale.metaPl', cp: 'sale.metaCp', gc: 'sale.metaGc' })}
            <span className={cx('live', !live && 'is-off')}>{t('sale.live')}</span>
          </p>
          {/* A sale that is over: nothing arrives for it any more. */}
          {!ended && (
            <p className={cx('shead__data', state === 'lost' && 'is-lost')}>
              <span>
                <DataLine house={one} cars={cars} />
              </span>
              {state !== 'file' && <LiveRoom />}
            </p>
          )}
        </div>
        {/* How many cars, and when the next one closes: the count by verdict is the groups' own, below. */}
        <dl className="stats">
          {(!ended || all.length > 0) && (
            <div>
              <dt className="lbl">{t(ended ? 'stat.inSale' : 'stat.cars')}</dt>
              <dd className="num">{f.num(ended ? all.length : cars.length)}</dd>
            </div>
          )}
          {ended ? (
            <div className="stats__next">
              <dt className="lbl">{t('stat.ended')}</dt>
              <dd className="num">{date}</dd>
            </div>
          ) : (
            <div className="stats__next">
              {/* A live sale: when it starts, or that it is under way; every sale of such a house: the next one. */}
              <dt className="lbl">{t(inTurn(one) ? (sale ? 'stat.saleStart' : 'stat.nextSale') : 'stat.next')}</dt>
              <dd>{inTurn(one) ? <NextSale cars={cars} /> : <NextClose cars={cars} />}</dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  );
}

/**
 * How fresh the figures are: the moment of the file, or the page live with the server (lib/live.ts). Emirates Auction's
 * bids come as they are made; Al Wataneya's are read every hour, the cars of Marhaba and Gulf Cars Auction every half hour, and those of
 * Al Qaryah, PLC Auction and Copart when one of their pages is opened with the extension, which their own lists say in place of Emirates
 * Auction's line.
 */
function DataLine({ house, cars }: { house: House | null; cars: Car[] }) {
  const { t, f } = useApp();
  const now = useEvery(60_000);
  const { state, lastBidAt } = useLive();
  if (state === 'file')
    return (
      <>
        <span>{t('data.at', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</span> <span className="d-only">{t('data.still')}</span>
      </>
    );
  if (state === 'live' || (state === 'paused' && house && house !== 'ea')) {
    const line = (): string => {
      if (house === 'aw') {
        const read = Math.max(0, ...cars.map((c) => c.tender?.bidAt ?? 0));
        return read ? t('data.aw', { when: whenRead(read, now, t, f) }) : t('data.awWait');
      }
      if (house === 'mh') return t('data.mh');
      if (house === 'gc') return t('data.gc');
      if (house === 'aq') return SOURCES.alqaryah?.at ? t('data.aq', { when: whenRead(Date.parse(SOURCES.alqaryah.at), now, t, f) }) : t('data.aqWait');
      if (house === 'pl') return SOURCES.plc?.at ? t('data.pl', { when: whenRead(Date.parse(SOURCES.plc.at), now, t, f) }) : t('data.plWait');
      if (house === 'cp') return SOURCES.copart?.at ? t('data.cp', { when: whenRead(Date.parse(SOURCES.copart.at), now, t, f) }) : t('data.cpWait');
      return lastBidAt ? t('data.live', { time: f.time(lastBidAt) }) : t('data.liveWait');
    };
    return (
      <>
        <span>{line()}</span> {/* Copart's cars change when their pages are read again, not by themselves; and the bids of Gulf Cars Auction
            show on its site alone. */}
        {house !== 'cp' && house !== 'gc' && <span className="d-only">{t('data.liveNote')}</span>}
      </>
    );
  }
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

/** The next lot to close online. A live sale's cars do not close one by one on a clock: they are left out. */
function NextClose({ cars }: { cars: Car[] }) {
  const now = useNow();
  const next = cars.reduce((m, c) => (!c.hall && c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}

/** The live sale under way, or the next one to start. */
function NextSale({ cars }: { cars: Car[] }) {
  const now = useNow();
  const next = cars.reduce<Car | null>((m, c) => (c.hall && hallOver(c.hall) > now && (!m || c.hall.at < m.hall!.at) ? c : m), null);
  return next ? <HallTime house={next.house} hall={next.hall!} /> : <span className="cd cd--closed">—</span>;
}
