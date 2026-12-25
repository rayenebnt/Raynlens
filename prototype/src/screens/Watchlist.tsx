import { afterSale, ALL_CARS, basisOf, hasAnalysis, isOpen, isValued, openUntil, stopAt, type Car, type Valued } from '../lib/data';
import { profitAt } from '../lib/money';
import { dealsOf, totalOf } from '../lib/gain';
import { ALERTS_HREF, BOUGHT_HREF, COMPARE_HREF, cx, isPro, SALE_HREF, useApp, WATCHLIST_HREF } from '../lib/app';
import { gainOf, nextOf, remindersOf, stepsOf } from '../lib/buys';
import { rankOf, useHalls } from '../lib/halls';
import { closedKey, pendingKey } from '../lib/house';
import { useEvery } from '../lib/time';
import { Icon } from '../components/bits';
import { Locked, useLocked } from '../components/lock';
import { Roll, useFx } from '../components/fx';
import { CarRow } from './list/model';
import { BoughtList, wonDialog } from './Bought';
import { gainText, statusText, stepTitle } from '../lib/buy-words';

// The watchlist: every followed car with its bid, its max bid and the time left, closing first.
// Max bids stay blurred for the cars whose analysis is not open, as everywhere else.
// Its second tab, « Achetées » (#bought), holds the cars won and their deadlines (Bought.tsx).

const HOUR = 3_600_000;
/** The soonest to close first; in a sale in the hall that is followed, in its order from the car on the block. */
const byEnd = (a: Car, b: Car) => a.endsAt - b.endsAt || (rankOf(a) < rankOf(b) ? -1 : rankOf(b) < rankOf(a) ? 1 : 0);

export function Watchlist({ tab }: { tab?: 'bought' }) {
  const { t, watched, buys } = useApp();
  const now = useEvery(15_000);
  useHalls();
  const bought = tab === 'bought';
  const due = remindersOf(buys, now).length;
  // Marhaba's cars stay after their sale, up to 30 days, with what became of them (car.ts afterSale).
  const cars = ALL_CARS.filter((c) => watched.has(c.id));
  // A live sale's car is soon from an hour before the sale starts until it ends; its end time is the start.
  const open = cars.filter((c) => isOpen(c, now));
  const soon = open.filter((c) => c.endsAt - now <= HOUR).sort(byEnd);
  const later = open.filter((c) => c.endsAt - now > HOUR).sort(byEnd);
  const closed = cars.filter((c) => !isOpen(c, now)).sort((a, b) => openUntil(b) - openUntil(a));

  return (
    <main id="main" className="wl">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <h1 id="page-title" tabIndex={-1}>
              {t(bought ? 'by.title' : 'wl.title')}
            </h1>
            <p className="cal__lead">{t(bought ? 'by.lead' : 'wl.lead')}</p>
          </div>
          <nav className="seg wltabs" aria-label={t('by.tabs')}>
            <a href={WATCHLIST_HREF} aria-current={bought ? undefined : 'page'}>
              {t('by.tabWatch')}
              <span className="wltabs__n num">{cars.length}</span>
            </a>
            <a
              href={BOUGHT_HREF}
              aria-current={bought ? 'page' : undefined}
              aria-label={due ? t('by.navDue', { label: t('by.tabBought'), n: due }) : undefined}
            >
              {t('by.tabBought')}
              <span className="wltabs__n num">{Object.keys(buys).length}</span>
              {due > 0 && (
                <span className="navbadge is-due num" aria-hidden="true">
                  {due}
                </span>
              )}
            </a>
          </nav>
        </div>
      </section>

      {bought ? (
        <div className="wrap wlbody">
          <BoughtList />
        </div>
      ) : (
        <div className="wrap wlbody">
          <PlanNote />
          {cars.length >= 2 && (
            <div className="wlnote">
              <Icon name="compare" size={18} />
              <p>{t('cmp.wlNote')}</p>
              <a className="btn btn--line btn--sm" href={COMPARE_HREF}>
                {t('cmp.add')}
              </a>
            </div>
          )}
          {cars.length > 0 && <Portfolio cars={cars} now={now} />}
          {!cars.length ? (
            <div className="wlempty">
              <span className="wlempty__ic" aria-hidden="true">
                <Icon name="star" size={26} />
              </span>
              <h2 className="wlempty__t">{t('wl.emptyT')}</h2>
              <p className="wlempty__d">{t('wl.emptyD')}</p>
              <a className="btn btn--pri" href={SALE_HREF}>
                {t('wl.emptyCta')}
                <Icon name="right" size={16} />
              </a>
            </div>
          ) : (
            <>
              <Group id="wl-soon" title={t('wl.soon')} cars={soon} />
              <Group id="wl-later" title={t('wl.later')} cars={later} />
              <Group id="wl-closed" title={t('wl.closed')} cars={closed} />
            </>
          )}
        </div>
      )}
    </main>
  );
}

/** What the plan adds to the list: an account to keep it, or Pro reminders. */
function PlanNote() {
  const { t, account, open, alerts } = useApp();
  const before = alerts.reminders.before;
  const beforeText = before === 60 ? t('al.before60') : t('al.beforeN', { n: before });
  if (account.plan === 'visitor') {
    return (
      <div className="wlnote">
        <Icon name="phone" size={18} />
        <p>{t('wl.visitor')}</p>
        <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'signup' })}>
          {t('nav.signup')}
        </button>
      </div>
    );
  }
  if (!isPro(account.plan)) {
    return (
      <div className="wlnote">
        <Icon name="bell" size={18} />
        <p>{t('wl.member')}</p>
        <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'pro', feature: 'alerts' })}>
          {t('wl.seePro')}
        </button>
      </div>
    );
  }
  return (
    <div className="wlnote">
      <Icon name="bell" size={18} />
      <p>{before ? t('wl.pro', { before: beforeText }) : t('wl.proOff')}</p>
      <a className="btn btn--text btn--sm" href={ALERTS_HREF}>
        {t('wl.edit')}
        <Icon name="right" size={16} />
      </a>
    </div>
  );
}

// ---------------------------------------------------------------- the portfolio (with the effects on)

/**
 * The followed cars as a portfolio: the profit still in play at the max bids, the cars the person says they won, and
 * what not chasing a car above its max kept. Real figures only: the max bids of the open analyses, the prices the person
 * gives, the last bids of the closed lots. The cars whose analysis is locked stay out of the sums.
 */
function Portfolio({ cars, now }: { cars: Car[]; now: number }) {
  const { t, f, canSee, buys } = useApp();
  const { on } = useFx();
  if (!on) return null;
  const seen = cars.filter((c) => canSee(c.id));
  const deals = dealsOf(seen, now);
  const hidden = dealsOf(
    cars.filter((c) => !canSee(c.id)),
    now,
  ).length;
  const won = seen.filter((c): c is Valued => isValued(c) && buys[c.id] !== undefined);
  // A car resold counts with its real gain.
  const wonSum = won.reduce((s, c) => s + (gainOf(buys[c.id]) ?? profitAt(basisOf(c), c.resale, buys[c.id].price)), 0);
  const resold = won.some((c) => buys[c.id].sold);
  // Kept: the last bid seen went above the max. Not for a live sale: the last bid seen in the hall may not be the final one.
  const kept = seen.filter((c): c is Valued => isValued(c) && !c.hall && !isOpen(c, now) && buys[c.id] === undefined && c.bid > c.maxBid);
  const keptSum = kept.reduce((s, c) => s + (c.bid - c.maxBid), 0);
  if (!deals.length && !won.length && !kept.length) return null;
  return (
    <section className="pf" aria-labelledby="pf-t">
      <h2 className="sr" id="pf-t">
        {t('pf.t')}
      </h2>
      <dl className="pf__tiles">
        <div className="pf__tile is-play">
          <dt className="lbl">{t('pf.play')}</dt>
          <dd>
            <b className="num">
              <Roll value={totalOf(deals)} format={(n) => f.aed(n, true)} />
            </b>
            <small>
              {t('pf.playD', { n: deals.length })}
              {hidden > 0 && ` ${t('pf.hidden', { n: hidden })}`}
            </small>
          </dd>
        </div>
        {won.length > 0 && (
          <div className={cx('pf__tile is-won', wonSum < 0 && 'is-neg')}>
            <dt className="lbl">{t('pf.won')}</dt>
            <dd>
              <b className="num">
                <Roll value={wonSum} format={(n) => f.aed(n, true)} />
              </b>
              <small>{t(resold ? 'rs.wonD' : 'pf.wonD', { n: won.length })}</small>
            </dd>
          </div>
        )}
        {kept.length > 0 && (
          <div className="pf__tile is-kept">
            <dt className="lbl">{t('pf.kept')}</dt>
            <dd>
              <b className="num">
                <Roll value={keptSum} format={(n) => f.aed(n)} />
              </b>
              <small>{t('pf.keptD', { n: kept.length })}</small>
            </dd>
          </div>
        )}
      </dl>
      <p className="pf__note">{t('pf.note')}</p>
    </section>
  );
}

/**
 * The state of a followed car, under its row. Resold: its price and the real gain. Bought: the price and the next step
 * (« Mes achats »). Closed: the last bid seen, or what became of a live sale's car or an Al Wataneya vehicle, and « I won it ».
 * With the effects on, an open car above its max says stop, a car gone above it says the money kept, and a car bought its
 * estimated profit. The paid figures stay out of a locked analysis; the real gain is the person's own.
 */
function RowFx({ car }: { car: Car }) {
  const { t, f, buys, open, account } = useApp();
  const { on } = useFx();
  const locked = useLocked();
  const now = useEvery(30_000);
  const paid = on && !locked && isValued(car) ? car : null;
  const buy = buys[car.id];
  const gain = buy ? gainOf(buy) : null;

  if (buy?.sold && gain !== null)
    return (
      <div className={cx('wfx is-sold', gain < 0 && 'is-neg')}>
        <Icon name="trophy" size={16} />
        <span>
          {t('rs.soldAt', { aed: f.aed(buy.sold.price) })}
          {' · '}
          <b className="num">{gainText(gain, t, f)}</b>
        </span>
        <a className="btn btn--text btn--sm" href={BOUGHT_HREF}>
          {t('by.title')}
          <Icon name="right" size={16} />
        </a>
      </div>
    );

  if (buy) {
    const profit = paid ? profitAt(basisOf(paid), paid.resale, buy.price) : null;
    const next = nextOf(stepsOf(buy), now);
    const late = next?.state === 'late';
    // A deadline within a day, or passed, is said on the row itself.
    const status = next && (late || next.state === 'soon') ? statusText(buy.car.house, next.step, next.state, now, t, f) : null;
    return (
      <div className={cx('wfx', profit !== null ? (buy.price <= paid!.maxBid && profit > 0 ? 'is-won' : 'is-wonOver') : 'is-bought', late && 'is-late')}>
        <Icon name="trophy" size={16} />
        <span>
          {t('by.boughtAt', { aed: f.aed(buy.price) })}
          {profit !== null && (
            <>
              {' · '}
              <b className="num">
                <Roll value={profit} format={(n) => f.aed(n, true)} />
              </b>{' '}
              {t('pf.est')}
            </>
          )}
          {' · '}
          {next ? t('by.nextStep', { step: stepTitle(next.step, buy, t, f) }) : t('by.allDone')}
          {status && (
            <>
              {' '}
              <span className={cx('wfx__s num', `is-${next!.state}`)}>{status}</span>
            </>
          )}
        </span>
        <a className="btn btn--text btn--sm" href={BOUGHT_HREF}>
          {t('by.title')}
          <Icon name="right" size={16} />
        </a>
      </div>
    );
  }

  if (isOpen(car, now)) {
    const max = on && !locked ? stopAt(car) : null;
    if (max === null || car.bid <= max) return null;
    return (
      <p className="wfx is-stop">
        <Icon name="stop" size={16} />
        <span>{max > 0 ? t('pf.over', { aed: f.aed(car.bid - max) }) : t('pf.overNone')}</span>
      </p>
    );
  }

  // Over: a live sale's last price is not known here, only that the sale, or the car's turn in it, ended and, at Marhaba,
  // whether the car left its lists;
  // Al Wataneya publishes no result, only whether the vehicle left its lists; PLC Auction's is not known.
  const kept = !!paid && !car.hall && car.bid > paid.maxBid;
  const after = car.hall && afterSale(car.hall, now);
  const text = car.hall
    ? after === 'left'
      ? t('h.leftOn', { day: f.day(car.hall.left!) })
      : t(after === 'past' ? 'hb.past' : pendingKey(car.house))
    : car.tender
      ? t(closedKey(car))
      : kept
        ? t('pf.keptRow', { aed: f.aed(car.bid), over: f.aed(car.bid - paid!.maxBid) })
        : t('pf.closedAt', { aed: f.aed(car.bid) });
  return (
    <div className={cx('wfx', kept && 'is-kept')}>
      {kept && <Icon name="saved" size={16} />}
      <span>{text}</span>
      <button type="button" className="btn btn--line btn--sm" onClick={() => open(wonDialog(car.id, account.plan === 'visitor'))}>
        <Icon name="trophy" size={16} />
        {t('by.iWon')}
      </button>
    </div>
  );
}

function Group({ id, title, cars }: { id: string; title: string; cars: Car[] }) {
  if (!cars.length) return null;
  return (
    <section className="wlg" aria-labelledby={id}>
      <h2 className="wlg__t" id={id}>
        {title}
        <span className="sec__n num">{cars.length}</span>
      </h2>
      <div className="results has-acts">
        <ul className="list list--whole">
          {cars.map((c) => (
            <Row key={c.id} car={c} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function Row({ car }: { car: Car }) {
  const { canSee } = useApp();
  return (
    <Locked on={hasAnalysis(car) && !canSee(car.id)}>
      <CarRow car={car} acts={<AlertBell car={car} />} below={<RowFx car={car} />} />
    </Locked>
  );
}

/** A Pro's reminder for this car: on or off; none once its sale is over. */
function AlertBell({ car }: { car: Car }) {
  const { t, alerts, toggleCarAlert, account } = useApp();
  const now = useEvery(15_000);
  const on = isPro(account.plan) && alerts.cars.includes(car.id);
  if (!isOpen(car, now)) return null;
  return (
    <button
      type="button"
      className={cx('row__watch', on && 'is-on')}
      aria-pressed={on}
      aria-label={on ? t('wl.alertOn', { name: car.name }) : t('wl.alertSet', { name: car.name })}
      onClick={() => toggleCarAlert(car.id)}
    >
      <Icon name="bell" filled={on} size={18} />
    </button>
  );
}
