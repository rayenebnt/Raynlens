import { useState } from 'react';
import { CARS, type Car } from '../lib/data';
import { useLive } from '../lib/live';
import { cx, lotHref, saleDayHref, useApp } from '../lib/app';
import { carsOfSale, noonOf, openSales, type Sale } from '../lib/sales';
import { dealsOf, totalOf, type Deal } from '../lib/gain';
import { useEvery } from '../lib/time';
import { Countdown, Icon, ScoreBadge } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Hide, Locked, useLocked } from '../components/lock';
import { Roll, RollHide, useFx } from '../components/fx';

// What the good deals still open leave, if each one goes at its max bid (lib/gain.ts): a tape under the top bar with the
// total and the deals going by, and on the home page the podium of the next sale with three of them. Real figures
// only: they move with the live bids and the closings. Without effects (the prototype switch), none of it shows.

/** The next sale that still has at least `min` good deals, and its deals. */
function useNextDeals(min = 1): { sale: Sale | null; deals: Deal[] } {
  useLive();
  const now = useEvery(20_000);
  for (const sale of openSales(now)) {
    const deals = dealsOf(carsOfSale(sale), now);
    if (deals.length >= min) return { sale, deals };
  }
  return { sale: null, deals: [] };
}

/** Every good deal still open. */
function useAllDeals(cars: readonly Car[]): Deal[] {
  useLive();
  const now = useEvery(20_000);
  return dealsOf(cars, now);
}

// ---------------------------------------------------------------- the tape

/** The total up for grabs and the deals going by: the next sale on the home page, every open sale elsewhere. */
export function GainTape({ scope }: { scope: 'next' | 'all' }) {
  const { level } = useFx();
  if (level === 'off') return null;
  return scope === 'next' ? <NextTape /> : <AllTape />;
}

function NextTape() {
  const { t, f } = useApp();
  const { sale, deals } = useNextDeals();
  if (!sale) return null;
  return <Tape deals={deals} title={t('gain.sale', { day: f.day(noonOf(sale.id)) })} href={saleDayHref(sale.id)} />;
}

function AllTape() {
  const { t } = useApp();
  const deals = useAllDeals(CARS);
  if (!deals.length) return null;
  return <Tape deals={deals} title={t('gain.all')} />;
}

function Tape({ deals, title, href }: { deals: Deal[]; title: string; href?: string }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const { moving, jackpot } = useFx();
  const [paused, setPaused] = useState(false);
  const live = state === 'file' || state === 'live';
  const shown = deals.slice(0, 14);
  // The tape goes round: a second copy follows the first, unseen by screen readers and out of the keyboard's way.
  const go = moving && !paused;
  return (
    <aside className={cx('tape', jackpot && 'is-jackpot')} aria-labelledby="tape-k">
      <div className="wrap tape__in">
        <div className="tape__sum">
          <p className="tape__k" id="tape-k">
            <span className={cx('live', !live && 'is-off')} aria-hidden="true" />
            <span className="tape__kt">{t('gain.k')}</span>
            <span className="sr">{title}</span>
          </p>
          <p className="tape__v num">
            <Roll value={totalOf(deals)} format={(n) => f.aed(n)} />
          </p>
          <p className="tape__d">
            {href ? (
              <a href={href} className="tape__link">
                {title}
              </a>
            ) : (
              <span aria-hidden="true">{title}</span>
            )}
            <span className="tape__n num">{t('gain.n', { n: deals.length })}</span>
          </p>
        </div>
        <div className={cx('tape__run', go && 'is-moving')} style={{ ['--tape' as string]: `${shown.length * 5.5}s` }}>
          <div className="tape__track">
            <ul className="tape__list" aria-label={t('gain.list')}>
              {shown.map((d) => (
                <TapeItem key={d.car.id} deal={d} />
              ))}
            </ul>
            {go && (
              <ul className="tape__list" aria-hidden="true">
                {shown.map((d) => (
                  <TapeItem key={d.car.id} deal={d} copy />
                ))}
              </ul>
            )}
          </div>
        </div>
        {moving && (
          <button
            type="button"
            className="tape__pause"
            aria-pressed={paused}
            aria-label={t('gain.pause')}
            title={t('gain.pause')}
            onClick={() => setPaused(!paused)}
          >
            <Icon name={paused ? 'play' : 'pause'} size={16} />
          </button>
        )}
      </div>
    </aside>
  );
}

function TapeItem({ deal, copy }: { deal: Deal; copy?: boolean }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(deal.car.id)}>
      <TapeBody deal={deal} copy={copy} />
    </Locked>
  );
}

function TapeBody({ deal, copy }: { deal: Deal; copy?: boolean }) {
  const { t, f } = useApp();
  const { car } = deal;
  return (
    <li className="tick">
      <a className="tick__a" href={lotHref(car.id)} tabIndex={copy ? -1 : undefined}>
        <span className="tick__sc num">{car.score}</span>
        <span className="tick__name">{car.name}</span>
        <span className="tick__p num">
          <Hide>{f.aed(deal.profit, true)}</Hide>
          <span className="sr">{t('gain.atMax')}</span>
        </span>
        <Countdown endsAt={car.endsAt} className="tick__cd" />
      </a>
    </li>
  );
}

// ---------------------------------------------------------------- the podium (home page)

// The next sale with three good deals still open: late in the day, today's last one or two leave the podium to the next
// sale, which the title names.

export function Podium() {
  const { t, f, account, open } = useApp();
  const { level, jackpot } = useFx();
  const { sale, deals } = useNextDeals(3);
  if (level === 'off' || !sale) return null;
  const visitor = account.plan === 'visitor';
  return (
    <section className={cx('podium', jackpot && 'is-jackpot')} aria-labelledby="pod-t">
      <div className="wrap">
        <header className="podium__head">
          <div>
            <h2 className="home__t" id="pod-t">
              {t('gain.podium', { day: f.day(noonOf(sale.id)) })}
            </h2>
            <p className="home__lead">{t('gain.podiumD')}</p>
          </div>
          {visitor ? (
            <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'signup' })}>
              {t('gain.unlock')}
            </button>
          ) : (
            <a className="btn btn--line" href={saleDayHref(sale.id)}>
              {t('gain.cta', { n: deals.length })}
              <Icon name="right" size={16} />
            </a>
          )}
        </header>
        <ol className="pods">
          {deals.slice(0, 3).map((d, i) => (
            <Pod key={d.car.id} deal={d} rank={i + 1} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Pod({ deal, rank }: { deal: Deal; rank: number }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(deal.car.id)}>
      <PodBody deal={deal} rank={rank} />
    </Locked>
  );
}

function PodBody({ deal, rank }: { deal: Deal; rank: number }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const { car } = deal;
  return (
    <li className={cx('pod', `is-${rank}`, locked && 'is-locked')}>
      <span className="pod__rank num">
        <span aria-hidden="true">{rank}</span>
        <span className="sr">{t('gain.rank', { n: rank })}</span>
      </span>
      <div className="pod__img">
        <CarPhoto car={car} />
      </div>
      <div className="pod__body">
        <div className="pod__head">
          <h3 className="pod__name">
            <a className="stretch" href={lotHref(car.id)}>
              {car.name}
            </a>
          </h3>
          <ScoreBadge car={car} />
        </div>
        <p className="pod__profit num">
          <RollHide value={deal.profit} format={(n) => f.aed(n, true)} />
          {locked && <Icon name="lock" size={16} className="pod__lock" />}
        </p>
        <p className="pod__d">
          <span>{t('gain.atMax')}</span>
          <Countdown endsAt={car.endsAt} />
        </p>
      </div>
    </li>
  );
}
