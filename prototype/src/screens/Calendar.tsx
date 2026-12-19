import { DATA_AT } from '../lib/data';
import { useLive } from '../lib/live';
import { cx, saleDayHref, useApp } from '../lib/app';
import { branchText, houseName } from '../lib/house';
import { carsOfSale, dubaiMidnight, dubaiWeekday, noonOf, openSales, type Sale } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandIcon, Countdown, HouseMark, Icon } from '../components/bits';
import { dealsOf } from '../lib/gain';
import { useFx } from '../components/fx';
import { GainTape, TotalOf } from './Gain';

// Screen 2: the sales to come, by week, from the collected lots: the days lots close on Emirates Auction, and Marhaba's
// live sales. Each opens its cars.

type Week = 'thisWeek' | 'nextWeek' | 'later';
const DAY = 86_400_000;

export function Calendar() {
  const { t, f } = useApp();
  const live = useLive();
  const now = useEvery(60_000);
  const today = dubaiMidnight(now);
  const left = 6 - dubaiWeekday(now); // days left in this week, Monday to Sunday
  const sales = openSales(now);
  const days = new Set(sales.map((s) => s.id)).size;
  const dayOf = (s: Sale) => Math.round((s.at - today) / DAY);
  const weekOf = (s: Sale): Week => (dayOf(s) <= left ? 'thisWeek' : dayOf(s) <= left + 7 ? 'nextWeek' : 'later');
  const weeks = (['thisWeek', 'nextWeek', 'later'] as Week[])
    .map((w) => ({ w, sales: sales.filter((s) => weekOf(s) === w) }))
    .filter((g) => g.sales.length);
  const cars = sales.reduce((n, s) => n + s.cars, 0);
  const good = sales.reduce((n, s) => n + s.good, 0);

  return (
    <main id="main" className="cal">
      <GainTape scope="all" />
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('sale.kickerAll')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('cal.title')}
            </h1>
            <p className="cal__lead">{t('cal.lead')}</p>
          </div>
          <dl className="stats">
            <div>
              <dt className="lbl">{t('cal.sales')}</dt>
              <dd className="num">{days}</dd>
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
        {weeks.length ? (
          weeks.map(({ w, sales }) => (
            <section key={w} className="calg" aria-labelledby={`calg-${w}`}>
              <h2 className="calg__t" id={`calg-${w}`}>
                {t(`cal.${w}`)}
                <span className="sec__n num">{sales.length}</span>
              </h2>
              <ul className="sales">
                {sales.map((s) => (
                  <SaleItem key={s.key} sale={s} day={dayOf(s)} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="pk__none">{t('cal.none')}</p>
        )}
        <p className="calnote">{live.state === 'file' ? t('cal.note', { date: f.long(DATA_AT) }) : t('cal.live')}</p>
      </div>
    </main>
  );
}

function SaleItem({ sale, day }: { sale: Sale; day: number }) {
  const { t, f } = useApp();
  const now = useNow();
  const at = noonOf(sale.id);
  const d = f.dayParts(at);
  const live = day === 0;
  const when = live ? t('cal.today') : day === 1 ? t('cal.tomorrow') : null;
  const hall = sale.hall;
  // A live sale: its branch, as the house names it; online lots: the emirates of their yards.
  const branch = hall && branchText(hall.branch, t);
  const where = branch ? [branch] : sale.cities.slice(0, 3).map((c) => t(`city.${c}`));
  const on = !!hall && now >= hall.at;
  // Sealed offers: nothing to follow live, and no deal to rate before an offer.
  const tender = sale.tender;

  return (
    <li className={cx('sl', live && 'is-live')}>
      <div className="sl__date" aria-hidden="true">
        <span className="sl__wd">{d.wd}</span>
        <span className="sl__d num">{d.d}</span>
        <span className="sl__m">{d.m}</span>
      </div>
      <div className="sl__main">
        <h3 className="sl__name">
          <HouseMark house={sale.house} said={false} />
          {t(hall ? 'h.mhWhat' : tender ? 't.way' : 'kind.online')}
          {(hall ? on : live && !tender) && <span className="live">{t('sale.live')}</span>}
        </h3>
        <p className="sl__meta">
          <span className="sr">{f.day(at)} · </span>
          {when && <b>{when} · </b>}
          <span>{houseName(sale.house, t)}</span>
          {where.length > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span>{where.join(', ')}</span>
            </>
          )}
        </p>
      </div>
      <div className="sl__facts">
        <p className="sl__time num">
          {hall ? (
            on ? (
              <span className="cd cd--now">{t('cal.now')}</span>
            ) : (
              t('cal.startsAt', { time: f.time(hall.at) })
            )
          ) : live ? (
            <>
              <span className="sl__k">{t('cal.closesIn')}</span>
              <NextClose sale={sale} />
            </>
          ) : (
            t('cal.closesFrom', { time: f.time(sale.first) })
          )}
        </p>
        <p className="sl__cars num">{t('cal.carsN', { n: f.num(sale.cars) })}</p>
        {tender ? (
          <p className="sl__score num">{t('t.calOffers', { n: sale.offers })}</p>
        ) : (
          <p className={cx('sl__score num', sale.good > 0 && 'is-good')}>
            {sale.good > 0 && <BandIcon band="good" />}
            {t('cal.goodN', { n: sale.good })}
          </p>
        )}
        <DayGain sale={sale} />
      </div>
      <div className="sl__act">
        <a className={cx('btn btn--sm', live ? 'btn--pri' : 'btn--line')} href={saleDayHref(sale.id, sale.house)}>
          {t('cal.see', { n: f.num(sale.cars) })}
          <Icon name="right" size={16} />
        </a>
      </div>
    </li>
  );
}

/** What the day's good deals still open leave at their max bids (lib/gain.ts), with the effects on. */
function DayGain({ sale }: { sale: Sale }) {
  const { t, f } = useApp();
  const { on } = useFx();
  if (!on) return null;
  const deals = dealsOf(carsOfSale(sale), Date.now());
  if (!deals.length) return null;
  return (
    <p className="sl__gain num">
      <TotalOf deals={deals} format={(n) => f.aed(n, true)} strict />
      <span>{t('gain.day')}</span>
    </p>
  );
}

/** The next lot of the day to close. */
function NextClose({ sale }: { sale: Sale }) {
  const now = useNow();
  const next = carsOfSale(sale).reduce((m, c) => (c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}
