import { CARS, TEASER, type Car } from '../lib/data';
import { useLive } from '../lib/live';
import { cx, lotHref, saleDayHref, useApp } from '../lib/app';
import { carsOfSale, noonOf, openSales, type Sale } from '../lib/sales';
import { dealsOf, totalOf, type Deal } from '../lib/gain';
import { useEvery } from '../lib/time';
import { CarTime, HouseMark, Icon } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Hide, Locked, LockSr, Tpl, useLocked } from '../components/lock';
import { RollHide, useFx } from '../components/fx';

// What the good deals still open leave, if each one goes at its max bid (lib/gain.ts): a tape under the top bar with the
// total and the best deals side by side, and on the home page the podium of the next sale with three of them. Real
// figures only: they change with the live bids and the closings. Without effects (the prototype switch), none of it
// shows.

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

/**
 * A total of good deals as this person may see it. Exact, unless it would give away a figure their plan hides: with a
 * single locked deal in it, the total less the deals they see is that deal's profit, so it shows hidden like that
 * profit. `strict` hides it as soon as one deal is locked: the calendar's day totals, which the tape above adds up.
 *
 * With real accounts, the server sends a viewer without a paid plan the lots without their figures: their total cannot
 * be added up here. The server's own total of the `scope` (every sale's, or one sale's) stands in, rounded to the
 * thousand, when enough deals make it up that none can be worked out (lib/lot.ts, Teaser); else it shows hidden.
 */
export function TotalOf({
  deals,
  format,
  strict = false,
  scope = 'all',
}: {
  deals: readonly Deal[];
  format: (n: number) => string;
  strict?: boolean;
  scope?: Sale | 'all';
}) {
  const { canSee } = useApp();
  const locked = deals.filter((d) => !canSee(d.car.id)).length;
  const blind = deals.some((d) => d.car.pub?.hidden);
  if (blind) {
    const told = TEASER ? (scope === 'all' ? TEASER.grab : (TEASER.sales[scope.key] ?? null)) : null;
    return (
      <LockSr.Provider value="gain.lockSr">
        <Locked on={told === null}>
          <RollHide value={told ?? totalOf(deals)} format={format} />
        </Locked>
      </LockSr.Provider>
    );
  }
  return (
    <LockSr.Provider value="gain.lockSr">
      <Locked on={strict ? locked > 0 : locked === 1}>
        <RollHide value={totalOf(deals)} format={format} />
      </Locked>
    </LockSr.Provider>
  );
}

// ---------------------------------------------------------------- the tape

/**
 * The total up for grabs and the best deals: the next sale on the home page, a sale's own on its page, every open sale
 * elsewhere.
 */
export function GainTape({ scope }: { scope: 'next' | 'all' | Sale }) {
  const { on } = useFx();
  if (!on) return null;
  return scope === 'next' ? <NextTape /> : scope === 'all' ? <AllTape /> : <SaleTape sale={scope} />;
}

/** On a sale's page: its deals only. */
function SaleTape({ sale }: { sale: Sale }) {
  const { t, f } = useApp();
  const deals = useAllDeals(carsOfSale(sale));
  if (!deals.length) return null;
  return <Tape deals={deals} scope={sale} title={t('gain.sale', { day: f.day(noonOf(sale.id)) })} />;
}

function NextTape() {
  const { t, f } = useApp();
  const { sale, deals } = useNextDeals();
  if (!sale) return null;
  return <Tape deals={deals} scope={sale} title={t('gain.sale', { day: f.day(noonOf(sale.id)) })} href={saleDayHref(sale.id, sale.house)} />;
}

function AllTape() {
  const { t } = useApp();
  const deals = useAllDeals(CARS);
  if (!deals.length) return null;
  return <Tape deals={deals} title={t('gain.all')} />;
}

function Tape({ deals, title, href, scope = 'all' }: { deals: Deal[]; title: string; href?: string; scope?: Sale | 'all' }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const live = state === 'file' || state === 'live';
  // The best deals stand still, side by side: the person scrolls them sideways, nothing runs by itself.
  const shown = deals.slice(0, 14);
  return (
    <aside className="tape" aria-labelledby="tape-k">
      <div className="wrap tape__in">
        <div className="tape__sum">
          <p className="tape__k" id="tape-k">
            <span className={cx('live', !live && 'is-off')} aria-hidden="true" />
            <span className="tape__kt">{t('gain.k')}</span>
            <span className="sr">{title}</span>
          </p>
          <p className="tape__v num">
            <TotalOf deals={deals} format={(n) => f.aed(n)} scope={scope} />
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
        <div className="tape__run">
          <ul className="tape__list" aria-label={t('gain.list')}>
            {shown.map((d) => (
              <TapeItem key={d.car.id} deal={d} />
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function TapeItem({ deal }: { deal: Deal }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(deal.car.id)}>
      <TapeBody deal={deal} />
    </Locked>
  );
}

function TapeBody({ deal }: { deal: Deal }) {
  const { t, f } = useApp();
  const { car } = deal;
  return (
    <li className="tick">
      <a className="tick__a" href={lotHref(car.id)}>
        <span className="tick__name">
          <HouseMark house={car.house} />
          {car.name}
        </span>
        <span className="tick__p num">
          <Hide>{f.aed(deal.profit, true)}</Hide>
          <span className="sr">{t('gain.atMax')}</span>
        </span>
        <CarTime car={car} className="tick__cd" />
      </a>
    </li>
  );
}

// ---------------------------------------------------------------- the podium (home page)

// The next sale with three good deals still open: late in the day, today's last one or two leave the podium to the next
// sale, which the title names.

export function Podium() {
  const { t, f, account, open } = useApp();
  const { on } = useFx();
  const { sale, deals } = useNextDeals(3);
  if (!on || !sale) return null;
  const visitor = account.plan === 'visitor';
  return (
    <section className="podium" aria-labelledby="pod-t">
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
            <a className="btn btn--line" href={saleDayHref(sale.id, sale.house)}>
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
            <HouseMark house={car.house} />
            <a className="stretch" href={lotHref(car.id)}>
              {car.name}
            </a>
          </h3>
        </div>
        <p className="pod__profit num">
          <RollHide value={deal.profit} format={(n) => f.aed(n, true)} />
          {locked && <Icon name="lock" size={16} className="pod__lock" />}
        </p>
        <p className="pod__d">
          <span>
            <Tpl text={t('gain.atMaxOf')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          </span>
          <CarTime car={car} />
        </p>
      </div>
    </li>
  );
}
