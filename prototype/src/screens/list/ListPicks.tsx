import { useState } from 'react';
import { byEarly, isEarly, isValued, type Band, type Car, type Valued } from '../../lib/data';
import { cx, isPaid, lotHref, PRICING_HREF, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { BandIcon, BidAmount, Countdown, Icon, ScoreBadge } from '../../components/bits';
import { CarPhoto } from '../../components/CarPhoto';
import { Hide, Locked, Tpl, useLocked } from '../../components/lock';
import { BANDS, CarMeta, CarRow, EmptyList, MobileControls, QuickBar, RepAmount, TagList, type ListModel } from './model';

// Raynlens sorts the sale: the best deals, what closes within the hour, then every car by verdict.
// Scores are free for everyone; max bids and profits stay blurred until the car's analysis is open.

const HOUR = 3600_000;

export function ListPicks({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const open = m.shown.filter((c) => c.endsAt > now);
  const valued = open.filter(isValued);
  // Without a likely hammer price yet, the best picks are the good deals whose bid has already climbed, then those
  // closest to their close: their bid is nearest the final price.
  const top = valued
    .filter((c) => c.band === 'good')
    .sort((a, b) => byEarly(a, b) || a.endsAt - b.endsAt || b.score - a.score)
    .slice(0, 3);
  const soon = valued
    .filter((c) => c.band !== 'risky' && c.endsAt - now <= HOUR)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 6);
  const next = open.reduce((min, c) => Math.min(min, c.endsAt), Infinity);

  return (
    <div className="wrap lpicks">
      <QuickBar m={m} sort={false} bands={false} />
      <div className="ltags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />
      <Upsell />

      {!m.shown.length ? (
        <EmptyList m={m} />
      ) : (
        <>
          <section className="pk" aria-labelledby="pk-top">
            <header className="pk__head">
              <h2 className="pk__t" id="pk-top">
                {t('pk.top')}
              </h2>
              <p className="pk__sub">{t('pk.topSub')}</p>
            </header>
            {top.length ? (
              <ul className="picks">
                {top.map((c) => (
                  <PickCard key={c.id} car={c} />
                ))}
              </ul>
            ) : (
              <p className="pk__none">{t('pk.topNone')}</p>
            )}
          </section>

          <section className="pk" aria-labelledby="pk-soon">
            <header className="pk__head">
              <h2 className="pk__t" id="pk-soon">
                {t('pk.soon')}
                {soon.length > 0 && <span className="sec__n num">{soon.length}</span>}
              </h2>
              <p className="pk__sub">{t('pk.soonSub')}</p>
            </header>
            {soon.length ? (
              <ul className="soon">
                {soon.map((c) => (
                  <SoonRow key={c.id} car={c} />
                ))}
              </ul>
            ) : (
              <p className="pk__none">{Number.isFinite(next) ? t('pk.soonNone', { time: f.time(next) }) : t('pk.soonDone')}</p>
            )}
          </section>

          <section className="pk" aria-labelledby="pk-all">
            <header className="pk__head">
              <h2 className="pk__t" id="pk-all">
                {t('pk.all')}
              </h2>
            </header>
            {BANDS.map((b) => (
              <Group
                key={b}
                band={b}
                cars={m.shown.filter((c) => c.band === b).sort((x, y) => byEarly(x, y) || (y.score ?? 0) - (x.score ?? 0) || x.endsAt - y.endsAt)}
              />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function PickCard({ car }: { car: Valued }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <PickBody car={car} />
    </Locked>
  );
}

function PickBody({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  return (
    <li className={cx('pick', locked && 'is-locked')}>
      <div className="pick__img">
        <CarPhoto car={car} />
      </div>
      <div className="pick__body">
        <div className="pick__head">
          <div className="pick__title">
            <h3 className="pick__name">
              <a className="stretch" href={lotHref(car.id)}>
                {car.name}
              </a>
            </h3>
            <p className="pick__meta num">
              <CarMeta car={car} /> · {t('list.lot', { id: car.id })}
            </p>
          </div>
          <ScoreBadge car={car} />
        </div>
        <p className="pick__bid num">
          <Tpl text={t('pk.bidUpTo')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          {locked && <Icon name="lock" size={16} className="pick__lock" />}
        </p>
        {isEarly(car) ? (
          <p className="pick__profit is-early">{t('pk.early')}</p>
        ) : (
          <p className="pick__profit num">
            <Tpl
              text={t('pk.profit')}
              parts={{ aed: <Hide>{f.aed(car.profit)}</Hide>, pct: <Hide>{f.pct(car.margin).replace(/^\+/, '')}</Hide> }}
            />
          </p>
        )}
        {car.repairs && (
          <p className="pick__rep num">
            {t(car.repairs.basis === 'typical' ? 'rep.typical' : 'fee.repairs')} <RepAmount car={car} />
          </p>
        )}
        <p className="pick__live num">
          <span>
            {t('car.currentBid')} <BidAmount car={car} />
          </span>
          <span className="pick__cd">
            <Icon name="clock" size={14} />
            <Countdown endsAt={car.endsAt} />
          </span>
        </p>
      </div>
    </li>
  );
}

function SoonRow({ car }: { car: Valued }) {
  const { t, canSee } = useApp();
  return (
    <li className="srow">
      <Countdown endsAt={car.endsAt} className="srow__cd" />
      <div className="srow__main">
        <h3 className="srow__name">
          <a className="stretch" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="srow__meta num">
          <CarMeta car={car} /> · {t('list.bids', { n: car.bids })} · <BidAmount car={car} as="span" />
          {car.repairs && (
            <span className="srow__rep">
              <span className="sr">{t('fee.repairs')}: </span>
              <Locked on={!canSee(car.id)}>
                <RepAmount car={car} />
              </Locked>
            </span>
          )}
        </p>
        <Locked on={!canSee(car.id)}>
          <RoomMeter car={car} />
        </Locked>
      </div>
      <ScoreBadge car={car} />
    </li>
  );
}

const FIRST = 6;
/** More rows at a time: a group can hold a thousand cars. */
const MORE = 30;

function Group({ band, cars }: { band: Band; cars: Car[] }) {
  const { t } = useApp();
  const [open, setOpen] = useState(band !== 'risky');
  const [shown, setShown] = useState(FIRST);
  const rows = cars.slice(0, shown);
  const left = cars.length - rows.length;
  const id = `grp-${band}`;
  return (
    <section className={cx('grp', `is-${band}`)} aria-labelledby={`${id}-h`}>
      <h3 className="grp__h" id={`${id}-h`}>
        <button type="button" className="grp__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className={cx('grp__icon', `is-${band}`)}>
            <BandIcon band={band} size={10} />
          </span>
          <span className="grp__t">{t(`stat.${band}`)}</span>
          <span className="sec__n num">{cars.length}</span>
          <span className="grp__d">{t(`pk.g.${band}`)}</span>
          <Icon name="down" size={18} className={cx('grp__chev', open && 'up')} />
        </button>
      </h3>
      <div id={id} hidden={!open}>
        {cars.length ? (
          <div className="results grp__list">
            <ul className="list">
              {rows.map((c) => (
                <LockedRow key={c.id} car={c} />
              ))}
            </ul>
          </div>
        ) : (
          <p className="pk__none">{t('pk.groupNone')}</p>
        )}
        {cars.length > FIRST && (
          <button
            type="button"
            className="btn btn--text btn--sm more"
            aria-expanded={!left}
            onClick={() => setShown(left ? shown + MORE : FIRST)}
          >
            {left ? t('b.more', { n: Math.min(MORE, left) }) : t('b.less')}
            <Icon name="down" size={16} className={cx(!left && 'up')} />
          </button>
        )}
      </div>
    </section>
  );
}

function LockedRow({ car }: { car: Car }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <CarRow car={car} />
    </Locked>
  );
}

/** How much of the max bid the current bid already uses. Locked: an empty bar and a hidden amount. */
export function RoomMeter({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const used = car.bid / Math.max(1, car.maxBid);
  const room = car.maxBid - car.bid;
  const tone = locked ? 'is-locked' : room < 0 ? 'is-over' : used >= 0.92 ? 'is-near' : '';
  return (
    <div className={cx('meter', tone)}>
      {locked ? (
        <div className="meter__bar" aria-hidden="true" />
      ) : (
        <div
          className="meter__bar"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(1, used) * 100)}
          aria-label={t('c.meter', { pct: f.pct(used).replace(/^\+/, '') })}
        >
          <i style={{ width: `${Math.min(1, used) * 100}%` }} />
        </div>
      )}
      <p className="meter__t num">
        {locked ? (
          <>
            <Icon name="lock" size={12} />
            <Tpl text={t('c.room')} parts={{ aed: <Hide>{f.aed(Math.abs(room) || car.step)}</Hide> }} />
          </>
        ) : room > 0 ? (
          t('c.room', { aed: f.aed(room) })
        ) : room === 0 ? (
          t('c.atMax')
        ) : (
          t('c.over', { aed: f.aed(-room) })
        )}
      </p>
    </div>
  );
}

/** For visitors and free accounts: what the scores show, and what the analysis adds. */
function Upsell() {
  const { t, account, open } = useApp();
  if (isPaid(account.plan)) return null;
  const visitor = account.plan === 'visitor';
  return (
    <aside className="upsell">
      <Icon name="lock" size={18} className="upsell__ic" />
      <p className="upsell__t">{t(visitor ? 'up.visitor' : 'up.free')}</p>
      {visitor ? (
        <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'signup' })}>
          {t('nav.signup')}
        </button>
      ) : (
        <a className="btn btn--line btn--sm" href={PRICING_HREF}>
          {t('acc.seePlans')}
        </a>
      )}
    </aside>
  );
}
