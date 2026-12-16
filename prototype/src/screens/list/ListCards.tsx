import type { Car } from '../../lib/data';
import { cx, lotHref, useApp } from '../../lib/app';
import { Countdown, Icon, ScoreBadge, SpecsTag } from '../../components/bits';
import { CarArt } from '../../components/CarArt';
import { EmptyList, MobileControls, QuickBar, TagList, type ListModel } from './model';

// B · one card per car: the picture, three key figures and how close the bid is to the max bid.

export function ListCards({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  return (
    <section className="wrap lcards" aria-labelledby="results-title">
      <h2 className="sr" id="results-title">
        {t('list.label')}
      </h2>
      <QuickBar m={m} />
      <div className="lcards__tags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} />
      {m.shown.length ? (
        <ul className="cards">
          {m.shown.map((c) => (
            <CarCard key={c.id} car={c} />
          ))}
        </ul>
      ) : (
        <EmptyList m={m} />
      )}
      {m.shown.length > 0 && <p className="lend num">{t('list.end', { n: f.num(m.shown.length) })}</p>}
    </section>
  );
}

function CarCard({ car }: { car: Car }) {
  const { t, f, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  return (
    <li className={cx('card', `is-${car.band}`)}>
      <div className="card__img">
        <CarArt car={car} />
        <span className="card__spec">
          <SpecsTag specs={car.specs} />
        </span>
        <span className="card__cd">
          <Icon name="clock" size={14} />
          <Countdown endsAt={car.endsAt} />
        </span>
      </div>
      <div className="card__body">
        <div className="card__head">
          <div className="card__title">
            <h3 className="card__name">
              <a className="card__link" href={lotHref(car.id)}>
                {car.name}
              </a>
            </h3>
            <p className="card__meta num">
              {car.year} · {f.km(car.km)} · {t('list.lot', { id: car.id })}
            </p>
          </div>
          <ScoreBadge car={car} />
        </div>
        <dl className="card__nums">
          <div>
            <dt className="lbl">{t('c.bid')}</dt>
            <dd className="num">{f.aed(car.bid)}</dd>
          </div>
          <div>
            <dt className="lbl">{t('c.max')}</dt>
            <dd className="num">{f.aed(car.maxBid)}</dd>
          </div>
          <div>
            <dt className="lbl">{t('c.profit')}</dt>
            <dd className={cx('num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>{f.aed(car.profit, true)}</dd>
          </div>
        </dl>
        <RoomMeter car={car} />
      </div>
      <button
        type="button"
        className={cx('card__watch', on && 'is-on')}
        aria-pressed={on}
        aria-label={t(on ? 'watch.off' : 'watch.on', { name: car.name })}
        onClick={() => toggleWatch(car.id)}
      >
        <Icon name="star" filled={on} size={18} />
      </button>
    </li>
  );
}

/** How much of the max bid the current bid already uses. */
export function RoomMeter({ car }: { car: Car }) {
  const { t, f } = useApp();
  const used = car.bid / Math.max(1, car.maxBid);
  const room = car.maxBid - car.bid;
  const tone = room < 0 ? 'is-over' : used >= 0.92 ? 'is-near' : '';
  return (
    <div className={cx('meter', tone)}>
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
      <p className="meter__t num">
        {room > 0 ? t('c.room', { aed: f.aed(room) }) : room === 0 ? t('c.atMax') : t('c.over', { aed: f.aed(-room) })}
      </p>
    </div>
  );
}
