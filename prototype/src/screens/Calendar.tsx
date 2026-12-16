import { useState } from 'react';
import { CARS, type City } from '../lib/data';
import { cx, SALE_HREF, useApp } from '../lib/app';
import { dayAt, dubaiMidnight, dubaiWeekday, SALES, type Sale } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandIcon, Countdown, Icon } from '../components/bits';

// Screen 2: the upcoming sales, by week. Today's sale opens its cars; the others can be followed with a reminder.

const CITIES: City[] = ['dubai', 'abudhabi', 'sharjah'];
type Week = 'thisWeek' | 'nextWeek' | 'later';

/** Reminders set while the prototype is open. */
const reminders = new Set<string>();

export function Calendar() {
  const { t, f } = useApp();
  const now = useEvery(60_000);
  const today = dubaiMidnight(now);
  const left = 6 - dubaiWeekday(now); // days left in this week, Monday to Sunday
  const [city, setCity] = useState<City | null>(null);

  const shown = SALES.filter((s) => !city || s.city === city);
  const weekOf = (s: Sale): Week => (s.day <= left ? 'thisWeek' : s.day <= left + 7 ? 'nextWeek' : 'later');
  const weeks = (['thisWeek', 'nextWeek', 'later'] as Week[])
    .map((w) => ({ w, sales: shown.filter((s) => weekOf(s) === w) }))
    .filter((g) => g.sales.length);
  const cars = SALES.reduce((n, s) => n + s.cars, 0);
  const good = SALES.reduce((n, s) => n + (s.good ?? 0), 0);
  const byCity = (c: City) => SALES.filter((s) => s.city === c).length;

  return (
    <main id="main" className="cal">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">Emirates Auction</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('cal.title')}
            </h1>
            <p className="cal__lead">{t('cal.lead')}</p>
          </div>
          <dl className="stats">
            <div>
              <dt className="lbl">{t('cal.sales')}</dt>
              <dd className="num">{SALES.length}</dd>
            </div>
            <div>
              <dt className="lbl">{t('cal.cars')}</dt>
              <dd className="num">{f.num(cars)}</dd>
            </div>
            <div className="is-good">
              <dt className="lbl">{t('stat.good')}</dt>
              <dd className="num">
                <BandIcon band="good" size={10} /> {good}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="wrap calbody">
        <div className="chips calf" role="group" aria-label={t('cal.city')}>
          <button type="button" className="chip" aria-pressed={!city} onClick={() => setCity(null)}>
            {t('cal.allCities')}
            <small className="num">{SALES.length}</small>
          </button>
          {CITIES.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={city === c} onClick={() => setCity(city === c ? null : c)}>
              {t(`city.${c}`)}
              <small className="num">{byCity(c)}</small>
            </button>
          ))}
        </div>

        {weeks.length ? (
          weeks.map(({ w, sales }) => (
            <section key={w} className="calg" aria-labelledby={`calg-${w}`}>
              <h2 className="calg__t" id={`calg-${w}`}>
                {t(`cal.${w}`)}
                <span className="sec__n num">{sales.length}</span>
              </h2>
              <ul className="sales">
                {sales.map((s) => (
                  <SaleItem key={s.id} sale={s} today={today} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="pk__none">{t('cal.none')}</p>
        )}
        <p className="calnote">{t('cal.note')}</p>
      </div>
    </main>
  );
}

function SaleItem({ sale, today }: { sale: Sale; today: number }) {
  const { t, f, say } = useApp();
  const [on, setOn] = useState(reminders.has(sale.id));
  const at = dayAt(today, sale.day);
  const d = f.dayParts(at);
  const when = sale.day === 0 ? t('cal.today') : sale.day === 1 ? t('cal.tomorrow') : null;

  const toggle = () => {
    if (on) reminders.delete(sale.id);
    else reminders.add(sale.id);
    setOn(!on);
    say(on ? t('cal.remindOff') : t('cal.remindOn', { date: f.day(at) }));
  };

  return (
    <li className={cx('sl', sale.live && 'is-live')}>
      <div className="sl__date" aria-hidden="true">
        <span className="sl__wd">{d.wd}</span>
        <span className="sl__d num">{d.d}</span>
        <span className="sl__m">{d.m}</span>
      </div>
      <div className="sl__main">
        <h3 className="sl__name">
          {t(`kind.${sale.kind}`)}
          {sale.live && <span className="live">{t('sale.live')}</span>}
        </h3>
        <p className="sl__meta">
          <span className="sr">{f.day(at)} · </span>
          {when && <b>{when} · </b>}
          <span>Emirates Auction</span>
          <span aria-hidden="true"> · </span>
          <span>{t('d.yard', { city: t(`city.${sale.city}`) })}</span>
        </p>
      </div>
      <div className="sl__facts">
        <p className="sl__time num">
          {sale.live ? (
            <>
              <span className="sl__k">{t('cal.closesIn')}</span>
              <NextClose />
            </>
          ) : (
            t('cal.closesFrom', { time: sale.time })
          )}
        </p>
        <p className="sl__cars num">{t('cal.carsN', { n: f.num(sale.cars) })}</p>
        <p className={cx('sl__score num', sale.good != null && 'is-good')}>
          {sale.good != null ? (
            <>
              <BandIcon band="good" />
              {t('cal.goodN', { n: sale.good })}
            </>
          ) : (
            t('cal.catalogue', { date: f.day(dayAt(today, sale.catalogue)) })
          )}
        </p>
      </div>
      <div className="sl__act">
        {sale.live ? (
          <a className="btn btn--pri btn--sm" href={SALE_HREF}>
            {t('cal.see', { n: f.num(sale.cars) })}
            <Icon name="right" size={16} />
          </a>
        ) : (
          <button
            type="button"
            className={cx('btn btn--line btn--sm', on && 'is-on')}
            aria-pressed={on}
            aria-label={t('cal.remindAria', { date: f.day(at) })}
            onClick={toggle}
          >
            <Icon name="bell" size={16} filled={on} />
            {on ? t('cal.reminded') : t('cal.remind')}
          </button>
        )}
      </div>
    </li>
  );
}

function NextClose() {
  const now = useNow();
  const next = CARS.reduce((m, c) => (c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}
