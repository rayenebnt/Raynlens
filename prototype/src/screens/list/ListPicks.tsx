import { useState } from 'react';
import type { Band, Car } from '../../lib/data';
import { cx, lotHref, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { BandIcon, Countdown, Icon, ScoreBadge } from '../../components/bits';
import { CarArt } from '../../components/CarArt';
import { BANDS, CarRow, EmptyList, MobileControls, QuickBar, TagList, type ListModel } from './model';
import { RoomMeter } from './ListCards';

// C · Raynlens sorts the sale: the best deals, what closes within the hour, then every car by verdict.

const HOUR = 3600_000;

export function ListPicks({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const open = m.shown.filter((c) => c.endsAt > now);
  const top = open
    .filter((c) => c.band === 'good')
    .sort((a, b) => b.score - a.score || a.endsAt - b.endsAt)
    .slice(0, 3);
  const soon = open
    .filter((c) => c.band !== 'risky' && c.endsAt - now <= HOUR)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 6);
  const next = open.reduce((min, c) => Math.min(min, c.endsAt), Infinity);

  return (
    <div className="wrap lpicks">
      <QuickBar m={m} sort={false} bands={false} />
      <div className="lcards__tags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />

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
              <Group key={b} band={b} cars={m.shown.filter((c) => c.band === b).sort((x, y) => y.score - x.score)} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function PickCard({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <li className="pick">
      <div className="pick__img">
        <CarArt car={car} />
      </div>
      <div className="pick__body">
        <div className="pick__head">
          <div className="pick__title">
            <h3 className="pick__name">
              <a className="card__link" href={lotHref(car.id)}>
                {car.name}
              </a>
            </h3>
            <p className="pick__meta num">
              {car.year} · {f.km(car.km)} · {t('list.lot', { id: car.id })}
            </p>
          </div>
          <ScoreBadge car={car} />
        </div>
        <p className="pick__bid num">{t('pk.bidUpTo', { aed: f.aed(car.maxBid) })}</p>
        <p className="pick__profit num">{t('pk.profit', { aed: f.aed(car.profit), pct: f.pct(car.margin).replace(/^\+/, '') })}</p>
        <p className="pick__live num">
          <span>
            {t('car.currentBid')} <b>{f.aed(car.bid)}</b>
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

function SoonRow({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <li className="srow">
      <Countdown endsAt={car.endsAt} className="srow__cd" />
      <div className="srow__main">
        <h3 className="srow__name">
          <a className="card__link" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="srow__meta num">
          {car.year} · {f.km(car.km)} · {t('list.bids', { n: car.bids })} · {f.aed(car.bid)}
        </p>
        <RoomMeter car={car} />
      </div>
      <ScoreBadge car={car} />
    </li>
  );
}

const FIRST = 6;

function Group({ band, cars }: { band: Band; cars: Car[] }) {
  const { t } = useApp();
  const [open, setOpen] = useState(band !== 'risky');
  const [all, setAll] = useState(false);
  const rows = all ? cars : cars.slice(0, FIRST);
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
                <CarRow key={c.id} car={c} />
              ))}
            </ul>
          </div>
        ) : (
          <p className="pk__none">{t('pk.groupNone')}</p>
        )}
        {cars.length > FIRST && (
          <button type="button" className="btn btn--text btn--sm more" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t('b.less') : t('b.more', { n: cars.length - FIRST })}
            <Icon name="down" size={16} className={cx(all && 'up')} />
          </button>
        )}
      </div>
    </section>
  );
}
