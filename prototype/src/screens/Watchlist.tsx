import { CARS, isValued, type Car } from '../lib/data';
import { ALERTS_HREF, cx, isPro, lotHref, SALE_HREF, useApp } from '../lib/app';
import { useEvery } from '../lib/time';
import { BandIcon, BidAmount, Countdown, Icon, ScoreBadge } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Hide, Locked, useLocked } from '../components/lock';
import { RoomMeter } from './list/ListPicks';
import { CarMeta } from './list/model';

// The watchlist: every followed car with its bid, its max bid and the time left, closing first.
// Max bids stay blurred for the cars whose analysis is not open, as everywhere else.

const HOUR = 3_600_000;
const byEnd = (a: Car, b: Car) => a.endsAt - b.endsAt;

export function Watchlist() {
  const { t, watched } = useApp();
  const now = useEvery(15_000);
  const cars = CARS.filter((c) => watched.has(c.id));
  const soon = cars.filter((c) => c.endsAt > now && c.endsAt - now <= HOUR).sort(byEnd);
  const later = cars.filter((c) => c.endsAt - now > HOUR).sort(byEnd);
  const closed = cars.filter((c) => c.endsAt <= now).sort((a, b) => b.endsAt - a.endsAt);
  const good = cars.filter((c) => c.band === 'good').length;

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
          {cars.length > 0 && (
            <dl className="stats">
              <div>
                <dt className="lbl">{t('wl.followed')}</dt>
                <dd className="num">{cars.length}</dd>
              </div>
              <div>
                <dt className="lbl">{t('wl.hour')}</dt>
                <dd className="num">{soon.length}</dd>
              </div>
              <div className="is-good">
                <dt className="lbl">{t('stat.good')}</dt>
                <dd className="num">
                  <BandIcon band="good" size={10} /> {good}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      <div className="wrap wlbody">
        <PlanNote />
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

function Group({ id, title, cars }: { id: string; title: string; cars: Car[] }) {
  const { t } = useApp();
  if (!cars.length) return null;
  return (
    <section className="wlg" aria-labelledby={id}>
      <h2 className="wlg__t" id={id}>
        {title}
        <span className="sec__n num">{cars.length}</span>
      </h2>
      <div className="wlist">
        <div className="whead d-only" aria-hidden="true">
          <span />
          <span>{t('wl.car')}</span>
          <span>{t('v.score')}</span>
          <span className="whead__nums">
            <span>{t('car.currentBid')}</span>
            <span>{t('v.maxBid')}</span>
            <span>{t('car.endsIn')}</span>
          </span>
          <span />
        </div>
        <ul>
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
    <Locked on={isValued(car) && !canSee(car.id)}>
      <RowBody car={car} />
    </Locked>
  );
}

function RowBody({ car }: { car: Car }) {
  const { t, f, toggleWatch, alerts, toggleCarAlert, account } = useApp();
  const locked = useLocked();
  const alertOn = isPro(account.plan) && alerts.cars.includes(car.id);
  return (
    <li className={cx('wrow', locked && 'is-locked')}>
      <div className="wrow__img">
        <CarPhoto car={car} />
      </div>
      <div className="wrow__main">
        <h3 className="wrow__name">
          <a className="stretch" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="wrow__meta num">
          <CarMeta car={car} /> · {t('list.lot', { id: car.id })}
        </p>
      </div>
      <div className="wrow__room">
        {isValued(car) ? <RoomMeter car={car} /> : <p className="meter__t muted">{t('nv.title')}</p>}
      </div>
      <div className="wrow__score">
        <ScoreBadge car={car} />
      </div>
      <dl className="wrow__nums">
        <div>
          <dt className="lbl">{t('car.currentBid')}</dt>
          <dd className="num">
            <BidAmount car={car} />
            <small>{t('list.bids', { n: car.bids })}</small>
          </dd>
        </div>
        <div>
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd className="num">
            <b>{isValued(car) ? <Hide>{f.aed(car.maxBid)}</Hide> : '—'}</b>
            {locked && <Icon name="lock" size={14} className="wrow__lock" />}
          </dd>
        </div>
        <div>
          <dt className="lbl">{t('car.endsIn')}</dt>
          <dd>
            <Countdown endsAt={car.endsAt} />
          </dd>
        </div>
      </dl>
      <div className="wrow__acts">
        <button
          type="button"
          className={cx('ib', alertOn && 'is-on')}
          aria-pressed={alertOn}
          aria-label={alertOn ? t('wl.alertOn', { name: car.name }) : t('wl.alertSet', { name: car.name })}
          onClick={() => toggleCarAlert(car.id)}
        >
          <Icon name="bell" filled={alertOn} size={20} />
        </button>
        <button type="button" className="ib is-on" aria-label={t('watch.off', { name: car.name })} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled size={20} />
        </button>
      </div>
    </li>
  );
}
