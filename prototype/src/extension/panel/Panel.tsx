/// <reference types="chrome" />
import { useEffect, useRef } from 'react';
import { AppProvider, cx, isPro, SAMPLE_LOT, useApp } from '../../lib/app';
import { atOffer, byEarly, CAR_BY_ID, carAt, DATA_AT, hasAnalysis, isEarly, isSealed, isValued, VALUED, type Band, type Car } from '../../lib/data';
import { useNow } from '../../lib/time';
import { startLive, useLive } from '../../lib/live';
import { Countdown, Icon, LangToggle, Logo, ScoreBadge } from '../../components/bits';
import { Hide, Locked, LockSr, useLocked } from '../../components/lock';
import { DemoBar, Dialogs } from '../../components/account';
import { ToastView } from '../../components/chrome';
import { CarMeta } from '../../screens/list/model';
import { AlertButton, Breakdown, Costs, Details, LiveBox, NoValue, OfferVerdict, Verdict, WatchOuts } from '../../screens/car/parts';
import { hasSum, Sum } from '../../screens/car/sum';
import { UnlockAs } from '../../screens/car/Unlock';
import { houseName, lotText } from '../../lib/house';
import { EA_MOTORS, lotUrl } from '../ea';
import { MH_CARS } from '../mh';
import { AW_CARS } from '../aw';
import { carPageOf } from '../site';
import { writeState } from '../state';
import { usePage, type Here } from './usePage';
import { FollowSale, roomViews, SaleEntry, SaleView, useFollowed, type Sees } from './SaleView';

// The side panel beside Emirates Auction or Marhaba Auctions: on a car's page, the full analysis at the price the page
// shows now; on a list, its cars by verdict; elsewhere on the site, the best deals of that house; on another site, the
// way to both.

/** The Raynlens site, for what the panel does not show (plans, method): the prototype's address for now. */
const SITE_URL = 'https://claude.ai/artifact/WWgLXVmk4C91HT4uNRfqnr';

export function PanelApp() {
  // With a Raynlens server, the panel's lots follow the sale as the site's do (lib/live.ts).
  useEffect(() => startLive(), []);
  return (
    <AppProvider>
      <Panel />
    </AppProvider>
  );
}

function Panel() {
  const { t, f, lang, account, fx } = useApp();
  const { state } = useLive();
  const here = usePage();
  const hereRef = useRef(here);
  hereRef.current = here;
  // A live sale followed from any page of the house: it stays in the panel until it is closed or the sale is over.
  const [followed, follow] = useFollowed();
  // Marhaba's live room open beside the panel: its sale is followed on its own, unless the reader closed it.
  const closed = useRef<number | null>(null);
  const roomSale = here.page?.kind === 'room' ? (roomViews(here.page, Date.now())[0]?.sale ?? null) : null;
  useEffect(() => {
    if (followed === null && roomSale !== null && closed.current !== roomSale) follow(roomSale);
  }, [roomSale, followed]); // eslint-disable-line react-hooks/exhaustive-deps
  const unfollow = () => {
    closed.current = followed;
    follow(null);
  };

  // The marks on the auction houses' pages follow the panel's language, plan and effects.
  useEffect(() => {
    void writeState({ lang, plan: account.plan, freeCar: account.freeCar, fx });
  }, [lang, account.plan, account.freeCar, fx]);

  // The analysis links to the site's pages (#…): another car opens in the tab beside, the rest on the Raynlens site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!link) return;
      e.preventDefault();
      const href = link.getAttribute('href') ?? '#';
      const key = /^#lot-((?:mh-|aw-)?\d+)$/.exec(href)?.[1];
      const car = key ? CAR_BY_ID.get(key) : undefined;
      if (car) hereRef.current.go(carPageOf(car, hereRef.current.arabic));
      else if (key && /^\d+$/.test(key)) hereRef.current.go(lotUrl(key, hereRef.current.arabic));
      else hereRef.current.open(href.length > 1 ? `${SITE_URL}${href}` : SITE_URL);
    };
    // A page set by the app itself (the first steps after signing up): the panel stays on the car.
    const onHash = () => {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('hashchange', onHash);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  return (
    <div className="xp">
      <header className="xp-top">
        <span className="xp-brand">
          <Logo size={26} />
          <b lang="en">RAYNLENS</b>
        </span>
        <LangToggle />
      </header>
      <DemoBar />
      <main id="main" className="xp-main">
        <Access />
        <UnlockAs.Provider value={lockNote}>
          <LockSr.Provider value="x.lockSr">
            <FollowSale.Provider value={follow}>
              <View here={here} followed={followed} onUnfollow={unfollow} />
            </FollowSale.Provider>
          </LockSr.Provider>
        </UnlockAs.Provider>
      </main>
      <footer className="xp-foot">
        <p className="num">{state === 'live' ? t('x.dataLive') : t('x.dataAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</p>
        <p>{t('x.legal')}</p>
      </footer>
      <Dialogs />
      <ToastView />
    </div>
  );
}

// ---------------------------------------------------------------- what the plan opens

/** The figures show in the extension with a subscription (Pro or Merchant), and for the example and the free analysis's car.
 *  The passes open the analyses on the site, not here. */
function useSees(): Sees {
  const { account } = useApp();
  return (id: string) => isPro(account.plan) || id === SAMPLE_LOT || id === account.freeCar;
}

/** Without a subscription: the scores and verdicts show; the figures come with Pro and Merchant, through the site. */
function Access() {
  const { t, account, open } = useApp();
  if (isPro(account.plan)) return null;
  const visitor = account.plan === 'visitor';
  return (
    <section className="xp-acc" aria-labelledby="xp-acc-t">
      <span className="xp-acc__ic">
        <Icon name="lock" size={18} />
      </span>
      <div className="xp-acc__body">
        <h2 className="xp-acc__t" id="xp-acc-t">
          {t(visitor ? 'x.connT' : 'x.subT')}
        </h2>
        <p className="xp-acc__d">{t(visitor ? 'x.connD' : account.plan === 'free' ? 'x.subFree' : 'x.subPass')}</p>
        <div className="xp-acc__do">
          {visitor ? (
            <>
              <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'login' })}>
                {t('nav.login')}
              </button>
              <a className="btn btn--line btn--sm" href="#pricing">
                {t('pro.plans')}
              </a>
            </>
          ) : (
            <a className="btn btn--pri btn--sm" href="#pricing">
              {t('x.subBtn')}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/** In a closed analysis, in place of the site's offers: what opens it (the card above says how). */
function LockNote() {
  const { t } = useApp();
  return <p className="advice">{t('x.lockLead')}</p>;
}
const lockNote = () => <LockNote />;

function View({ here, followed, onUnfollow }: { here: Here; followed: number | null; onUnfollow(): void }) {
  const { t } = useApp();
  const sees = useSees();
  const p = here.page;
  // Marhaba's live room: each sale it shows, the car on its block and the amount bid.
  const rooms = p?.kind === 'room' ? roomViews(p, Date.now()) : [];
  // A sale's page or its live room, or a sale followed from another page: the sale in its run order, the car selling
  // marked.
  if (followed !== null) {
    const room = rooms.find((r) => r.sale === followed);
    const block = p?.kind === 'sale' && p.sale === followed ? p.block : (room?.block ?? null);
    return <SaleView sale={followed} block={block} room={room?.state} sees={sees} onClose={onUnfollow} />;
  }
  if (!p) return <p className="xp-wait">{t('x.wait')}</p>;
  if (!here.house) return <OffSite here={here} />;
  if (p.kind === 'sale') return <SaleView sale={p.sale} block={p.block} sees={sees} />;
  if (p.kind === 'room') {
    const room = rooms[0];
    return room ? <SaleView sale={room.sale} block={room.block} room={room.state} sees={sees} /> : <ListView here={here} lots={p.lots} />;
  }
  if (p.kind === 'lot') return <LotView here={here} id={p.id} bid={p.bid} bids={p.bids} />;
  if (p.kind === 'list') return <ListView here={here} lots={p.lots} />;
  return <BestView here={here} />;
}

// ---------------------------------------------------------------- a lot's page

function LotView({ here, id, bid, bids }: { here: Here; id: string; bid: number | null; bids: number | null }) {
  const { t } = useApp();
  const sees = useSees();
  const base = CAR_BY_ID.get(id);
  if (!base) {
    return (
      <>
        <Unknown />
        <BestView here={here} />
      </>
    );
  }
  // A car of a live sale (Marhaba): its price before the sale, the starting price on its page or the online pre-bid.
  const price = base.hall ? Math.max(bid ?? base.hall.start ?? 0, base.hall.prebid ?? 0) : (bid ?? base.bid);
  const car = carAt(base, price, bids ?? base.bids);
  const valued = isValued(car);
  // Sealed offers (Al Wataneya): the verdict is the highest offer to make, and the costs are counted at it.
  const offer = isSealed(car) ? atOffer(car) : null;
  const locked = hasAnalysis(car) && !sees(id);
  // The verdict and its three figures, as on the site; then the sum, line by line, from the resale value to the profit,
  // where there is one to make (not without a resale value, nor for a car of a live sale with no price yet).
  const summed = valued && hasSum(car);
  return (
    <>
      {car.hall && <SaleEntry hall={car.hall} />}
      <Locked on={locked}>
        <article className={cx('car xp-car', locked && 'car--locked')} aria-labelledby="page-title">
          <header className="ctitle">
            <h1 id="page-title" tabIndex={-1}>
              {car.name}
            </h1>
            <p className="ctitle__meta num">
              <CarMeta car={car} />
              <span aria-hidden="true">·</span>
              <span>{lotText(car, t)}</span>
            </p>
          </header>
          {car.hall || car.tender ? <LiveBox car={car} /> : <LiveNow car={car} live={bid !== null} />}
          {valued ? <Verdict car={car} sum={summed} /> : offer ? <OfferVerdict car={offer} /> : <NoValue car={car} />}
          {summed && <Sum car={car} />}
          <Alert car={car} />
          <WatchOuts car={car} />
          {valued ? <Breakdown car={car} math={!summed} /> : offer ? <Breakdown car={offer} offer /> : <Costs car={car} />}
          <Details car={car} />
        </article>
      </Locked>
    </>
  );
}

/** The bid as the page shows it now, and the time left. */
function LiveNow({ car, live }: { car: Car; live: boolean }) {
  const { t, f } = useApp();
  const { state } = useLive();
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t('car.currentBid')}</dt>
        <dd>
          <b className="num">{f.aed(car.bid)}</b>
          <small className="num">
            {live ? (
              <span className="xp-live">
                <i className="xp-dot" aria-hidden="true" />
                {t('x.livePage')}
              </span>
            ) : state === 'live' ? (
              t('car.seenLive')
            ) : (
              t('car.seenAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })
            )}
          </small>
          <small className="num">{t('car.bidSteps', { n: car.bids, aed: f.aed(car.step) })}</small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t('car.endsIn')}</dt>
        <dd>
          <Countdown endsAt={car.endsAt} className="livebox__cd" />
          <small className="num">{t('car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}</small>
        </dd>
      </div>
    </dl>
  );
}

/** The bid alert of this car, for an open analysis (Pro sets it; other plans see it comes with Pro). */
function Alert({ car }: { car: Car }) {
  const locked = useLocked();
  if (locked || !isValued(car)) return null;
  return (
    <div className="xp-acts">
      <AlertButton car={car} />
    </div>
  );
}

function Unknown() {
  const { t, f } = useApp();
  const { state } = useLive();
  return (
    <section className="xp-note">
      <h1 className="xp-h">{t('x.unknownTitle')}</h1>
      <p>{state === 'file' ? t('x.unknown', { date: f.day(DATA_AT), time: f.time(DATA_AT) }) : t('x.unknownLive')}</p>
    </section>
  );
}

// ---------------------------------------------------------------- lists of cars

const RANK: Record<Band, number> = { good: 0, fair: 1, risky: 2, none: 3 };
/** By verdict; within one, the cars whose bid has already climbed, then the highest score. */
const byVerdict = (a: Car, b: Car) => RANK[a.band] - RANK[b.band] || byEarly(a, b) || (b.score ?? -1) - (a.score ?? -1);

function ListView({ here, lots }: { here: Here; lots: { id: string; bid: number | null }[] }) {
  const { t } = useApp();
  const cars = lots
    .flatMap(({ id, bid }) => {
      const c = CAR_BY_ID.get(id);
      return c ? [carAt(c, bid ?? c.bid)] : [];
    })
    .sort(byVerdict);
  const good = cars.filter((c) => c.band === 'good').length;
  return (
    <>
      {here.house === 'mh' && <SaleEntry />}
      <section className="xp-sec" aria-labelledby="page-title">
        <h1 className="xp-h" id="page-title" tabIndex={-1}>
          {t('x.listTitle')}
        </h1>
        <p className="xp-sub">{cars.length ? t('x.listSub', { n: cars.length, good }) : t('x.listNone')}</p>
        {cars.length > 0 && <Rows here={here} cars={cars} />}
      </section>
    </>
  );
}

/** Elsewhere on a house's site: its good deals still to be had, soonest first. */
function BestView({ here }: { here: Here }) {
  const { t } = useApp();
  const now = useNow();
  const house = here.house ?? 'ea';
  const best = VALUED.filter((c) => c.house === house && c.band === 'good' && !isEarly(c) && c.endsAt > now)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 12);
  return (
    <>
      {house === 'mh' && <SaleEntry />}
      <section className="xp-sec" aria-labelledby="best-title">
        <h2 className="xp-h" id="best-title">
          {t('pk.top')}
        </h2>
        <p className="xp-sub">{best.length ? t('x.bestSub', { house: houseName(house, t) }) : t('pk.topNone')}</p>
        {best.length > 0 && <Rows here={here} cars={best} />}
      </section>
    </>
  );
}

function Rows({ here, cars }: { here: Here; cars: Car[] }) {
  return (
    <ul className="xrows">
      {cars.map((c) => (
        <Row key={c.id} car={c} onOpen={() => here.go(carPageOf(c, here.arabic))} />
      ))}
    </ul>
  );
}

function Row({ car, onOpen }: { car: Car; onOpen(): void }) {
  const { t, f } = useApp();
  const sees = useSees();
  return (
    <li>
      <Locked on={hasAnalysis(car) && !sees(car.id)}>
        <button type="button" className="xrow" onClick={onOpen}>
          <ScoreBadge car={car} />
          <span className="xrow__main">
            <b className="xrow__name">{car.name}</b>
            <span className="xrow__meta num">
              <CarMeta car={car} />
            </span>
          </span>
          <span className="xrow__fig num">
            <b>{car.tender?.sealed ? '—' : f.aed(car.bid)}</b>
            <small>
              {isSealed(car) && car.later.maxBid > 0 ? (
                <>
                  {t('x.max')} <Hide>{f.aedK(car.later.maxBid)}</Hide>
                </>
              ) : car.maxBid ? (
                <>
                  {t('x.max')} <Hide>{f.aedK(car.maxBid)}</Hide>
                </>
              ) : (
                '—'
              )}
            </small>
          </span>
        </button>
      </Locked>
    </li>
  );
}

// ---------------------------------------------------------------- another site

function OffSite({ here }: { here: Here }) {
  const { t } = useApp();
  return (
    <section className="xp-off" aria-labelledby="page-title">
      <Logo size={44} />
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {t('x.offTitle')}
      </h1>
      <p>{t('x.offText')}</p>
      <button type="button" className="btn btn--pri" onClick={() => here.open(EA_MOTORS)}>
        {t('x.offGo')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(MH_CARS)}>
        {t('x.offGoMh')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(AW_CARS)}>
        {t('t.offGoAw')}
      </button>
    </section>
  );
}
