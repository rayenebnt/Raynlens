import { useState, type FormEvent, type ReactNode } from 'react';
import { afterSale, ALL_CARS, basisOf, hasAnalysis, isOpen, isValued, openUntil, type Car, type Valued } from '../lib/data';
import { marginAt, profitAt } from '../lib/money';
import { dealsOf, totalOf } from '../lib/gain';
import { ALERTS_HREF, cx, isPro, SALE_HREF, useApp } from '../lib/app';
import { useEvery } from '../lib/time';
import { Icon } from '../components/bits';
import { Locked, useLocked } from '../components/lock';
import { Roll, useFx } from '../components/fx';
import { CarRow } from './list/model';

// The watchlist: every followed car with its bid, its max bid and the time left, closing first.
// Max bids stay blurred for the cars whose analysis is not open, as everywhere else.

const HOUR = 3_600_000;
const byEnd = (a: Car, b: Car) => a.endsAt - b.endsAt;

export function Watchlist() {
  const { t, watched } = useApp();
  const now = useEvery(15_000);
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
              {t('wl.title')}
            </h1>
            <p className="cal__lead">{t('wl.lead')}</p>
          </div>
        </div>
      </section>

      <div className="wrap wlbody">
        <PlanNote />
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
  const { t, f, canSee, wins } = useApp();
  const { on } = useFx();
  if (!on) return null;
  const seen = cars.filter((c) => canSee(c.id));
  const deals = dealsOf(seen, now);
  const hidden = dealsOf(
    cars.filter((c) => !canSee(c.id)),
    now,
  ).length;
  const won = seen.filter((c): c is Valued => isValued(c) && wins[c.id] !== undefined);
  const wonSum = won.reduce((s, c) => s + profitAt(basisOf(c), c.resale, wins[c.id]), 0);
  // Kept: the last bid seen went above the max. A live sale's final price is called in the hall: Raynlens does not see it.
  const kept = seen.filter((c): c is Valued => isValued(c) && !c.hall && !isOpen(c, now) && wins[c.id] === undefined && c.bid > c.maxBid);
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
              <small>{t('pf.wonD', { n: won.length })}</small>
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
 * The state of a followed car, under its row: still a deal, above the max (stop), and once closed the result: won at the
 * price the person gives, or gone above the max. Nothing for a locked analysis.
 */
function RowFx({ car }: { car: Car }) {
  const { t, f, wins, setWin, say } = useApp();
  const { on } = useFx();
  const locked = useLocked();
  const [form, setForm] = useState(false);
  const [price, setPrice] = useState('');
  if (!on || locked || !isValued(car)) return null;
  const closed = !isOpen(car, Date.now());
  const won = wins[car.id];

  const save = (e: FormEvent) => {
    e.preventDefault();
    const paid = Number(price.replace(/[^\d]/g, ''));
    if (!paid || paid >= 100_000_000) return;
    setWin(car.id, paid);
    setForm(false);
    const profit = profitAt(basisOf(car), car.resale, paid);
    // Won at or under the max bid: the discipline paid. Above it, the figures say so plainly.
    if (paid <= car.maxBid && profit > 0) say(t('pf.wonUnder', { aed: f.aed(profit, true) }));
    else say(t('pf.wonOver', { pct: f.pct(marginAt(basisOf(car), car.resale, paid)) }));
  };

  let line: ReactNode = null;
  if (!closed) {
    if (car.bid > car.maxBid)
      line = (
        <p className="wfx is-stop">
          <Icon name="stop" size={16} />
          <span>{car.maxBid > 0 ? t('pf.over', { aed: f.aed(car.bid - car.maxBid) }) : t('pf.overNone')}</span>
        </p>
      );
  } else if (won !== undefined) {
    const profit = profitAt(basisOf(car), car.resale, won);
    line = (
      <div className={cx('wfx', won <= car.maxBid && profit > 0 ? 'is-won' : 'is-wonOver')}>
        <Icon name="trophy" size={16} />
        <span>
          {t('pf.wonAt', { aed: f.aed(won) })}{' '}
          <b className="num">
            <Roll value={profit} format={(n) => f.aed(n, true)} />
          </b>{' '}
          {t('pf.est')}
        </span>
        <button type="button" className="btn btn--text btn--sm" onClick={() => setWin(car.id, null)}>
          {t('pf.undo')}
        </button>
      </div>
    );
  } else if (form) {
    line = (
      <form className="wfx is-form" onSubmit={save}>
        <label className="wfx__field">
          <span>{t('pf.price')}</span>
          <input
            className="input num"
            inputMode="numeric"
            autoComplete="off"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-describedby={`wfx-${car.id}`}
            autoFocus
          />
        </label>
        <span className="wfx__hint" id={`wfx-${car.id}`}>
          {t('pf.priceHint', { max: f.aed(car.maxBid) })}
        </span>
        <button type="submit" className="btn btn--pri btn--sm">
          {t('pf.save')}
        </button>
        <button type="button" className="btn btn--text btn--sm" onClick={() => setForm(false)}>
          {t('pf.cancel')}
        </button>
      </form>
    );
  } else {
    // A live sale over: its last price is not known here, only that the sale ended, and whether the car left Marhaba's lists.
    const over = !car.hall && car.bid > car.maxBid;
    line = (
      <div className={cx('wfx', over && 'is-kept')}>
        {over && <Icon name="saved" size={16} />}
        <span>
          {car.hall
            ? afterSale(car.hall, Date.now()) === 'left'
              ? t('h.leftOn', { day: f.day(car.hall.left!) })
              : t('h.pending')
            : over
              ? t('pf.keptRow', { aed: f.aed(car.bid), over: f.aed(car.bid - car.maxBid) })
              : t('pf.closedAt', { aed: f.aed(car.bid) })}
        </span>
        <button
          type="button"
          className="btn btn--line btn--sm"
          onClick={() => {
            setPrice(car.hall ? '' : String(car.bid));
            setForm(true);
          }}
        >
          <Icon name="trophy" size={16} />
          {t('pf.iWon')}
        </button>
      </div>
    );
  }
  return line;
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

/** A Pro's reminder for this car: on or off. */
function AlertBell({ car }: { car: Car }) {
  const { t, alerts, toggleCarAlert, account } = useApp();
  const on = isPro(account.plan) && alerts.cars.includes(car.id);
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
