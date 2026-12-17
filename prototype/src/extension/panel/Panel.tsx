/// <reference types="chrome" />
import { useEffect, useRef } from 'react';
import { AppProvider, cx, useApp } from '../../lib/app';
import { byEarly, CAR_BY_ID, carAt, DATA_AT, isEarly, isValued, VALUED, type Band, type Car } from '../../lib/data';
import { useNow } from '../../lib/time';
import { Countdown, LangToggle, Logo, ScoreBadge } from '../../components/bits';
import { Hide, Locked, useLocked } from '../../components/lock';
import { DemoBar, Dialogs } from '../../components/account';
import { ToastView } from '../../components/chrome';
import { CarMeta } from '../../screens/list/model';
import { AlertButton, Breakdown, Costs, Details, NoValue, Verdict, WatchOuts } from '../../screens/car/parts';
import { EA_MOTORS, lotUrl } from '../ea';
import { writeState } from '../state';
import { usePage, type Here } from './usePage';

// The side panel beside Emirates Auction: on a lot's page, the full analysis at the bid the page shows now; on a list, its
// cars by verdict; elsewhere on the site, the best deals of the sale; on another site, the way to Emirates Auction.

/** The Raynlens site, for what the panel does not show (plans, method): the prototype's address for now. */
const SITE_URL = 'https://claude.ai/artifact/WWgLXVmk4C91HT4uNRfqnr';

export function PanelApp() {
  return (
    <AppProvider>
      <Panel />
    </AppProvider>
  );
}

function Panel() {
  const { t, f, lang, account } = useApp();
  const here = usePage();
  const hereRef = useRef(here);
  hereRef.current = here;

  // The marks on Emirates Auction follow the panel's language and plan.
  useEffect(() => {
    void writeState({ lang, plan: account.plan, freeCar: account.freeCar });
  }, [lang, account.plan, account.freeCar]);

  // The analysis links to the site's pages (#…): another car opens in the tab beside, the rest on the Raynlens site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!link) return;
      e.preventDefault();
      const href = link.getAttribute('href') ?? '#';
      const lot = /^#lot-(\d+)$/.exec(href)?.[1];
      if (lot) hereRef.current.go(lotUrl(lot, hereRef.current.arabic));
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
        <View here={here} />
      </main>
      <footer className="xp-foot">
        <p className="num">{t('x.dataAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</p>
        <p>{t('x.legal')}</p>
      </footer>
      <Dialogs />
      <ToastView />
    </div>
  );
}

function View({ here }: { here: Here }) {
  const { t } = useApp();
  const p = here.page;
  if (!p) return <p className="xp-wait">{t('x.wait')}</p>;
  if (!here.onEa) return <OffSite here={here} />;
  if (p.kind === 'lot') return <LotView here={here} id={p.id} bid={p.bid} bids={p.bids} />;
  if (p.kind === 'list') return <ListView here={here} lots={p.lots} />;
  return <BestView here={here} />;
}

// ---------------------------------------------------------------- a lot's page

function LotView({ here, id, bid, bids }: { here: Here; id: string; bid: number | null; bids: number | null }) {
  const { t, canSee } = useApp();
  const base = CAR_BY_ID.get(id);
  if (!base) {
    return (
      <>
        <Unknown />
        <BestView here={here} />
      </>
    );
  }
  const car = carAt(base, bid ?? base.bid, bids ?? base.bids);
  const valued = isValued(car);
  const locked = valued && !canSee(id);
  return (
    <Locked on={locked}>
      <article className={cx('car xp-car', locked && 'car--locked')} aria-labelledby="page-title">
        <header className="ctitle">
          <h1 id="page-title" tabIndex={-1}>
            {car.name}
          </h1>
          <p className="ctitle__meta num">
            <CarMeta car={car} />
            <span aria-hidden="true">·</span>
            <span>{t('car.lot', { id: car.id })}</span>
          </p>
        </header>
        <LiveNow car={car} live={bid !== null} />
        {valued ? <Verdict car={car} /> : <NoValue car={car} />}
        <Alert car={car} />
        <WatchOuts car={car} />
        {valued ? <Breakdown car={car} /> : <Costs car={car} />}
        <Details car={car} />
      </article>
    </Locked>
  );
}

/** The bid as the page shows it now, and the time left. */
function LiveNow({ car, live }: { car: Car; live: boolean }) {
  const { t, f } = useApp();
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
  return (
    <section className="xp-note">
      <h1 className="xp-h">{t('x.unknownTitle')}</h1>
      <p>{t('x.unknown', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</p>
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
    <section className="xp-sec" aria-labelledby="page-title">
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {t('x.listTitle')}
      </h1>
      <p className="xp-sub">{cars.length ? t('x.listSub', { n: cars.length, good }) : t('x.listNone')}</p>
      {cars.length > 0 && <Rows here={here} cars={cars} />}
    </section>
  );
}

/** Elsewhere on Emirates Auction: the good deals of the sale still open, soonest first. */
function BestView({ here }: { here: Here }) {
  const { t } = useApp();
  const now = useNow();
  const best = VALUED.filter((c) => c.band === 'good' && !isEarly(c) && c.endsAt > now)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 12);
  return (
    <section className="xp-sec" aria-labelledby="best-title">
      <h2 className="xp-h" id="best-title">
        {t('pk.top')}
      </h2>
      <p className="xp-sub">{best.length ? t('x.bestSub') : t('pk.topNone')}</p>
      {best.length > 0 && <Rows here={here} cars={best} />}
    </section>
  );
}

function Rows({ here, cars }: { here: Here; cars: Car[] }) {
  return (
    <ul className="xrows">
      {cars.map((c) => (
        <Row key={c.id} car={c} onOpen={() => here.go(lotUrl(c.id, here.arabic))} />
      ))}
    </ul>
  );
}

function Row({ car, onOpen }: { car: Car; onOpen(): void }) {
  const { t, f, canSee } = useApp();
  return (
    <li>
      <Locked on={isValued(car) && !canSee(car.id)}>
        <button type="button" className="xrow" onClick={onOpen}>
          <ScoreBadge car={car} />
          <span className="xrow__main">
            <b className="xrow__name">{car.name}</b>
            <span className="xrow__meta num">
              <CarMeta car={car} />
            </span>
          </span>
          <span className="xrow__fig num">
            <b>{f.aed(car.bid)}</b>
            <small>
              {car.maxBid ? (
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
    </section>
  );
}
