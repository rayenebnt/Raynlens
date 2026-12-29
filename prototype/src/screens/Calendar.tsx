import { useEffect, useRef, useState } from 'react';
import { DATA_AT } from '../lib/data';
import { useLive } from '../lib/live';
import { calendarHref, cx, useApp } from '../lib/app';
import { HOUSES, houseShort, inTurn } from '../lib/house';
import type { House } from '../lib/snapshot';
import { calendarSales, dubaiMidnight, dubaiWeekday, isLiveSale, WAYS, wayOf, type Sale, type Way } from '../lib/sales';
import { useEvery } from '../lib/time';
import { HouseMark, Icon } from '../components/bits';
import { GainTape } from './Gain';
import { HallBoards } from './HallRun';
import { RunBoard } from './Run';
import { NoLive, SaleItem } from './SaleItem';

// Screen 2: the sales, from the collected lots, in two parts the reader picks between: those in person, in a hall (Marhaba, Al
// Qaryah, Gulf Cars Auction), and those online (Emirates Auction, Al Wataneya, PLC Auction, Copart); in each, those of every house, or of one. First
// what is being played now: the live sales under way, in their hall or online, and the lots that close today; under them, the live
// boards, car by car (HallRun.tsx) or lot by lot (Run.tsx). Then those to come, by week. A sale moves from one to the other by the
// clock. A sale in the hall its house has announced shows before Raynlens has any of its cars: its day and its place, and the way to
// the house's own site.

type Week = 'thisWeek' | 'nextWeek' | 'later';
const DAY = 86_400_000;
/** Of the sales after next week, so many show at first: a house may announce a month of them. */
const LATER = 6;

export function Calendar({ way, house }: { way: Way; house?: House }) {
  const { t, f } = useApp();
  const live = useLive();
  const now = useEvery(15_000);
  const today = dubaiMidnight(now);
  const left = 6 - dubaiWeekday(now); // days left in this week, Monday to Sunday
  const all = calendarSales(now);
  const sales = all.filter((s) => wayOf(s) === way && s.house === (house ?? s.house));
  const onNow = sales.filter((s) => isLiveSale(s, now));
  const coming = sales.filter((s) => !isLiveSale(s, now));
  // Gulf Cars Auction announces a sale shortly before it: until then, the days it usually sells on.
  const usual = way === 'hall' && (house ?? 'gc') === 'gc' && !coming.some((s) => s.house === 'gc');
  const dayOf = (s: Sale) => Math.round((s.at - today) / DAY);
  const weekOf = (s: Sale): Week => (dayOf(s) <= left ? 'thisWeek' : dayOf(s) <= left + 7 ? 'nextWeek' : 'later');
  const weeks = (['thisWeek', 'nextWeek', 'later'] as Week[])
    .map((w) => ({ w, sales: coming.filter((s) => weekOf(s) === w) }))
    .filter((g) => g.sales.length);

  return (
    <main id="main" className="cal">
      <GainTape scope="all" />
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in cal__head">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('sale.kickerAll')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('cal.title')}
            </h1>
            <p className="cal__lead">{t('cal.lead')}</p>
          </div>
          <WayTabs way={way} sales={all} now={now} />
          <HouseTabs way={way} house={house} sales={all} />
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
            <p className="calsec__d">{t(way === 'hall' ? 'cal.liveHallD' : 'cal.liveOnlineD')}</p>
          </header>
          {/* First every sale under way, with the way to join it or to its cars; then what happens in each, live. */}
          {onNow.length ? (
            <ul className="sales">
              {onNow.map((s) => (
                <SaleItem key={s.key} sale={s} day={dayOf(s)} now={now} live level={3} />
              ))}
            </ul>
          ) : (
            <NoLive next={coming[0]} day={coming[0] ? dayOf(coming[0]) : -1} />
          )}
          {/* A sale whose cars come up one by one first: it moves by the second. */}
          {onNow.map((s) => inTurn(s.house) && s.cars > 0 && <HallBoards key={s.key} sale={s} />)}
          {way === 'online' && (house ?? 'ea') === 'ea' && <RunBoard />}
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
              <WeekSales key={w} week={w} sales={sales} dayOf={dayOf} now={now} />
            ))
          ) : (
            !(usual && house) && <p className="calsec__none">{t('cal.none')}</p>
          )}
          {usual && <p className="calsec__none">{t('cal.gcUsual')}</p>}
        </section>
        <p className="calnote">{live.state === 'file' ? t('cal.note', { date: f.long(DATA_AT) }) : t('cal.live')}</p>
      </div>
    </main>
  );
}

/** The sales to come of a week; of all the weeks after the next one, the first ones, then the others when asked for. */
function WeekSales({ week, sales, dayOf, now }: { week: Week; sales: Sale[]; dayOf: (s: Sale) => number; now: number }) {
  const { t } = useApp();
  const [all, setAll] = useState(false);
  // A few more than that are not worth a button.
  const folds = week === 'later' && sales.length > LATER + 2;
  const shown = folds && !all ? sales.slice(0, LATER) : sales;
  return (
    <div className="calg">
      <h3 className="calg__t" id={`calg-${week}`}>
        {t(`cal.${week}`)}
        <span className="sec__n num">{sales.length}</span>
      </h3>
      <ul className="sales" aria-labelledby={`calg-${week}`}>
        {shown.map((s) => (
          <SaleItem key={s.key} sale={s} day={dayOf(s)} now={now} live={false} level={4} />
        ))}
      </ul>
      {folds && (
        <button type="button" className="btn btn--text btn--sm more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t('b.less') : t('b.more', { n: sales.length - LATER })}
          <Icon name="down" size={16} className={cx(all && 'up')} />
        </button>
      )}
    </div>
  );
}

/** Under them, the houses that have sales that way: all of them, or one, with how many it has. Nothing to pick when a single one has. */
function HouseTabs({ way, house, sales }: { way: Way; house?: House; sales: Sale[] }) {
  const { t, f } = useApp();
  const its = sales.filter((s) => wayOf(s) === way);
  const count = (h: House) => its.filter((s) => s.house === h).length;
  const houses = HOUSES.filter((h) => h === house || count(h) > 0);
  // A row that scrolls on a phone: the one chosen comes to its middle, once more when the font has come.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const middle = (el: Element) => el.getBoundingClientRect().left + el.clientWidth / 2;
    const show = () => {
      const on = row.current?.querySelector('[aria-current]');
      if (row.current && on) row.current.scrollLeft += middle(on) - middle(row.current);
    };
    show();
    void document.fonts.ready.then(show);
  }, [house]);
  if (!house && houses.length < 2) return null;
  return (
    <nav className="hfilter hfilter--m" aria-label={t('h.label')} ref={row}>
      <a className="hchip" href={calendarHref(way)} aria-current={house ? undefined : 'true'}>
        {t('h.all')}
        <span className="n num">{f.num(its.length)}</span>
      </a>
      {houses.map((h) => (
        <a key={h} className="hchip" href={calendarHref(h)} aria-current={h === house ? 'true' : undefined}>
          <HouseMark house={h} said={false} />
          {houseShort(h, t)}
          <span className="n num">{f.num(count(h))}</span>
        </a>
      ))}
    </nav>
  );
}

/** The two ways to bid, each a part of the page: what it means, how many sales it has, and how many go on now. */
function WayTabs({ way, sales, now }: { way: Way; sales: Sale[]; now: number }) {
  const { t } = useApp();
  return (
    <nav className="wtabs" aria-label={t('way.key')}>
      {WAYS.map((w) => {
        const its = sales.filter((s) => wayOf(s) === w);
        const live = its.filter((s) => isLiveSale(s, now)).length;
        return (
          <a key={w} className={cx('wtabs__i', w === way && 'is-on')} href={calendarHref(w)} aria-current={w === way ? 'page' : undefined}>
            <span className="wtabs__ic">
              <Icon name={w === 'hall' ? 'pin' : 'online'} size={20} />
            </span>
            <span className="wtabs__t">{t(`way.${w}`)}</span>
            <span className="wtabs__d">{t(`way.${w}D`)}</span>
            <span className={cx('wtabs__n num', live > 0 && 'is-live')}>{live > 0 ? t('way.liveN', { n: live }) : t('way.salesN', { n: its.length })}</span>
          </a>
        );
      })}
    </nav>
  );
}
