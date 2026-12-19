import { DATA_AT } from '../lib/data';
import { useLive } from '../lib/live';
import { cx, saleDayHref, useApp } from '../lib/app';
import { branchText, houseName } from '../lib/house';
import { carsOfSale, dubaiMidnight, dubaiWeekday, isLiveSale, noonOf, openSales, type Sale } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandIcon, Countdown, HouseMark, Icon, WayTags } from '../components/bits';
import { dealsOf } from '../lib/gain';
import { useFx } from '../components/fx';
import { GainTape, TotalOf } from './Gain';
import { RunBoard } from './Run';

// Screen 2: the sales, from the collected lots. First those being played now: a Marhaba sale under way in its hall, the
// Emirates Auction lots and the Al Wataneya offers that close today. Then those to come, by week. Each says plainly
// whether bids are made online or in person, in the hall, and opens its cars. A sale moves from one part to the other by
// the clock.

type Week = 'thisWeek' | 'nextWeek' | 'later';
const DAY = 86_400_000;

export function Calendar() {
  const { t, f } = useApp();
  const live = useLive();
  const now = useEvery(60_000);
  const today = dubaiMidnight(now);
  const left = 6 - dubaiWeekday(now); // days left in this week, Monday to Sunday
  const sales = openSales(now);
  const onNow = sales.filter((s) => isLiveSale(s, now));
  const coming = sales.filter((s) => !isLiveSale(s, now));
  const dayOf = (s: Sale) => Math.round((s.at - today) / DAY);
  const weekOf = (s: Sale): Week => (dayOf(s) <= left ? 'thisWeek' : dayOf(s) <= left + 7 ? 'nextWeek' : 'later');
  const weeks = (['thisWeek', 'nextWeek', 'later'] as Week[])
    .map((w) => ({ w, sales: coming.filter((s) => weekOf(s) === w) }))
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
            <WayKey />
          </div>
          <dl className="stats">
            <div className={cx('stats__live', onNow.length > 0 && 'is-on')}>
              <dt className="lbl">{t('cal.liveT')}</dt>
              <dd className="num">{onNow.length}</dd>
            </div>
            <div>
              <dt className="lbl">{t('cal.upT')}</dt>
              <dd className="num">{coming.length}</dd>
            </div>
            <div className="d-only">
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
        <section className="calsec calsec--live" aria-labelledby="cal-live">
          <header className="calsec__head">
            <h2 className="calsec__t" id="cal-live">
              <span className={cx('calsec__dot', onNow.length > 0 && 'is-on')} aria-hidden="true" />
              {t('cal.liveT')}
              <span className="sec__n num">{onNow.length}</span>
            </h2>
            <p className="calsec__d">{t('cal.liveD')}</p>
          </header>
          <RunBoard />
          {onNow.length ? (
            <ul className="sales">
              {onNow.map((s) => (
                <SaleItem key={s.key} sale={s} day={dayOf(s)} live level={3} />
              ))}
            </ul>
          ) : (
            <NoLive next={coming[0]} day={coming[0] ? dayOf(coming[0]) : -1} />
          )}
        </section>

        <section className="calsec" aria-labelledby="cal-up">
          <header className="calsec__head">
            <h2 className="calsec__t" id="cal-up">
              {t('cal.upT')}
              <span className="sec__n num">{coming.length}</span>
            </h2>
            <p className="calsec__d">{t('cal.upD')}</p>
          </header>
          {weeks.length ? (
            weeks.map(({ w, sales }) => (
              <div key={w} className="calg">
                <h3 className="calg__t" id={`calg-${w}`}>
                  {t(`cal.${w}`)}
                  <span className="sec__n num">{sales.length}</span>
                </h3>
                <ul className="sales" aria-labelledby={`calg-${w}`}>
                  {sales.map((s) => (
                    <SaleItem key={s.key} sale={s} day={dayOf(s)} live={false} level={4} />
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className="calsec__none">{t('cal.none')}</p>
          )}
        </section>
        <p className="calnote">{live.state === 'file' ? t('cal.note', { date: f.long(DATA_AT) }) : t('cal.live')}</p>
      </div>
    </main>
  );
}

/** What the two ways of bidding mean, once, above the sales. */
function WayKey() {
  const { t } = useApp();
  return (
    <dl className="waykey" aria-label={t('way.key')}>
      <div>
        <dt className="way way--online">
          <Icon name="online" size={14} />
          {t('way.online')}
        </dt>
        <dd>{t('way.onlineD')}</dd>
      </div>
      <div>
        <dt className="way way--hall">
          <Icon name="pin" size={14} />
          {t('way.hall')}
        </dt>
        <dd>{t('way.hallD')}</dd>
      </div>
    </dl>
  );
}

/** No sale being played now: says so, and which one comes next, and when: today or tomorrow by name, else its weekday. */
function NoLive({ next, day }: { next?: Sale; day: number }) {
  const { t, f, lang } = useApp();
  if (!next) return <p className="calsec__none">{t('cal.liveNone')}</p>;
  const house = houseName(next.house, t);
  const near = day === 0 ? t('cal.today') : day === 1 ? t('cal.tomorrow') : null;
  return (
    <p className="calsec__none">
      {t('cal.liveNone')}{' '}
      {near
        ? t('cal.liveNextAt', { house, day: near.toLocaleLowerCase(lang), time: f.time(next.first) })
        : t('cal.liveNext', { house, when: f.wdTime(next.first) })}
    </p>
  );
}

/**
 * One sale: its day, its house, how bids are made (online, or in person in the hall), when it starts or closes, its
 * cars and good deals, and the way to them. `level`: the rank of its title under the part's and the week's.
 */
function SaleItem({ sale, day, live, level }: { sale: Sale; day: number; live: boolean; level: 3 | 4 }) {
  const { t, f } = useApp();
  const at = noonOf(sale.id);
  const d = f.dayParts(at);
  const Name = level === 3 ? 'h3' : 'h4';
  const when = day === 0 ? t('cal.today') : day === 1 ? t('cal.tomorrow') : null;
  const hall = sale.hall;
  // A sale in the hall: its branch, as the house names it; online lots: the emirates of their yards.
  const branch = hall && branchText(hall.branch, t);
  const where = branch ? [branch] : sale.cities.slice(0, 3).map((c) => t(`city.${c}`));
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
        <Name className="sl__name">
          <HouseMark house={sale.house} said={false} />
          {houseName(sale.house, t)}
          {live && <span className="live">{t('sale.live')}</span>}
        </Name>
        <WayTags hall={!!hall} sealed={tender} className="sl__ways" />
        <p className="sl__meta">
          <span className="sr">{f.day(at)} · </span>
          {when && <b>{when}</b>}
          {when && where.length > 0 && <span aria-hidden="true"> · </span>}
          {where.length > 0 && <span>{where.join(', ')}</span>}
        </p>
      </div>
      <div className="sl__facts">
        <p className="sl__time num">
          {hall ? (
            live ? (
              <span className="cd cd--now">{t('cal.now')}</span>
            ) : (
              t('cal.startsAt', { time: f.time(hall.at) })
            )
          ) : live ? (
            <>
              <span className="sl__k">{t(tender ? 'cal.offersCloseIn' : 'cal.closesIn')}</span>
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
