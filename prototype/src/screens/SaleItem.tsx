import { MH_CALENDAR } from '../extension/mh';
import type { Car } from '../lib/data';
import { cx, saleDayHref, useApp } from '../lib/app';
import { branchText, houseName, houseShort, inHall } from '../lib/house';
import { carsOfSale, goodIn, hallsOn, noonOf, toBid, type Sale } from '../lib/sales';
import { useNow } from '../lib/time';
import { BandIcon, Countdown, HouseMark, Icon, WayTags } from '../components/bits';
import { dealsOf } from '../lib/gain';
import { useFx } from '../components/fx';
import { HOUSE_CARS } from '../components/HouseLink';
import { JoinHall } from '../components/JoinHall';
import { TotalOf } from './Gain';
import { isMany } from './HallLanes';
import { pauseShort } from './HallPause';
import { useMayBeOver, useRunNow } from './HallRun';

// One sale, in a line of the sales page (Calendar.tsx), and the parts of it the home page shows of those under way (HomeLive.tsx).

/** No sale being played now: says so, and which one comes next, and when: today or tomorrow by name, else its weekday; or that its hour has
 *  come, and not yet the opening of its hall. */
export function NoLive({ next, day }: { next?: Sale; day: number }) {
  const { t, f, lang } = useApp();
  const now = useNow();
  if (!next) return <p className="calsec__none">{t('cal.liveNone')}</p>;
  const house = houseName(next.house, t);
  const near = day === 0 ? t('cal.today') : day === 1 ? t('cal.tomorrow') : null;
  return (
    <p className="calsec__none">
      {t('cal.liveNone')}{' '}
      {next.hall && next.first <= now
        ? t('cal.liveShut', { house, time: f.time(next.first) })
        : near
          ? t('cal.liveNextAt', { house, day: near.toLocaleLowerCase(lang), time: f.time(next.first) })
          : t('cal.liveNext', { house, when: f.wdTime(next.first) })}
    </p>
  );
}

/**
 * One sale: its day, its house, how bids are made (online, or in person in the hall), when it starts or closes, its
 * good deals, and the way to its cars, which says how many; or, with none of its cars here yet, to its house's cars, or to its calendar for one
 * whose cars it has not said. Under
 * way, the way to the real sale too: its live room, or its house's own list for lots that each close at their time.
 * `level`: the rank of its title under the part's and the week's.
 */
export function SaleItem({ sale, day, now, live, level }: { sale: Sale; day: number; now: number; live: boolean; level: 3 | 4 }) {
  const { t, f } = useApp();
  const at = noonOf(sale.id);
  const d = f.dayParts(at);
  const Name = level === 3 ? 'h3' : 'h4';
  const when = day === 0 ? t('cal.today') : day === 1 ? t('cal.tomorrow') : null;
  // A live sale, or each hall of a day's sale on the spot: under way, those that go on; else those still to come.
  const halls = live ? hallsOn(sale, now) : sale.halls.filter((h) => now < h.until);
  const hall = halls[0] ?? sale.hall;
  // Their places, as the house names them; online: the emirates of the cars' yards.
  const places = [...new Set(halls.flatMap((h) => branchText(h.branch, t) ?? []))];
  const where = places.length ? places : sale.cities.slice(0, 3).map((c) => t(`city.${c}`));
  const starts = [...new Set(halls.map((h) => f.time(h.at)))];
  // Under way in one hall, the next one that day.
  const then = live ? sale.halls.find((h) => h.at > now) : undefined;
  const there = then && branchText(then.branch, t);
  const good = goodIn(sale, now);
  const worth = good === 0 ? toBid(sale, now) : 0;
  const usual = sale.usual && <span className="sl__k">{live ? t('cal.usualAt', { time: f.time(sale.first) }) : t('cal.usual')}</span>;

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
          {live && <LiveTag sale={sale} />}
        </Name>
        <WayTags hall={inHall(sale.house)} className="sl__ways" />
        <p className="sl__meta">
          <span className="sr">{f.day(at)} · </span>
          {when && <b>{when}</b>}
          {when && where.length > 0 && <span aria-hidden="true"> · </span>}
          {where.length > 0 && <span>{f.list(where)}</span>}
          {then && <span> · {there ? t('cal.then', { place: there, time: f.time(then.at) }) : t('cal.thenAt', { time: f.time(then.at) })}</span>}
        </p>
      </div>
      <div className="sl__facts">
        <p className="sl__time num">
          {hall ? (
            <>
              {live ? <SellingNow sale={sale} /> : <span>{hall.at <= now ? t('cal.shut', { time: f.time(hall.at) }) : t('cal.startsAt', { time: f.list(starts) })}</span>}
              {usual}
            </>
          ) : live ? (
            <>
              <span className="sl__k">{t('cal.closesIn')}</span>
              <NextClose sale={sale} />
            </>
          ) : (
            t('cal.closesFrom', { time: f.time(sale.first) })
          )}
        </p>
        {!sale.cars ? (
          <p className="sl__score">{t(sale.planned ? 'cal.notSaid' : 'cal.noCars')}</p>
        ) : worth > 0 ? (
          // No price yet (Al Wataneya before the first bids, a live sale before its starting prices): no deal to rate, but
          // the cars worth a bid.
          <p className="sl__score num">{t('t.calNoBid', { n: worth })}</p>
        ) : (
          <p className={cx('sl__score num', good > 0 && 'is-good')}>
            {good > 0 && <BandIcon band="good" />}
            {t('cal.goodN', { n: good })}
          </p>
        )}
        <DayGain sale={sale} />
      </div>
      <div className={cx('sl__act', live && 'is-two')}>
        {live && hall && <JoinHall house={sale.house} sale={hall.id} cars={carsOfSale(sale)} all={halls.length > 1} main />}
        {sale.cars ? (
          <a className={cx('btn btn--sm', live && !hall ? 'btn--pri' : 'btn--line')} href={saleDayHref(sale.id, sale.house)}>
            {t('cal.see', { n: f.num(sale.cars) })}
            <Icon name="right" size={16} />
          </a>
        ) : (
          <a className="btn btn--sm btn--line" href={sale.planned ? MH_CALENDAR : HOUSE_CARS[sale.house]} target="_blank" rel="noopener noreferrer">
            {t('cal.seeAt', { house: houseShort(sale.house, t) })}
            <Icon name="out" size={16} />
          </a>
        )}
        {live && !hall && (
          <a className="btn btn--sm btn--line" href={HOUSE_CARS[sale.house]} target="_blank" rel="noopener noreferrer">
            {t('cal.goAt', { house: houseShort(sale.house, t) })}
            <Icon name="out" size={16} />
          </a>
        )}
      </div>
    </li>
  );
}

/** "Live", beside the name of a sale under way: not once it may be over (SellingNow says so). */
function LiveTag({ sale }: { sale: Sale }) {
  const { t } = useApp();
  return useMayBeOver(sale) ? null : <span className="live">{t('sale.live')}</span>;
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
      <TotalOf deals={deals} format={(n) => f.aed(n, true)} strict scope={sale} />
      <span>{t('gain.day')}</span>
    </p>
  );
}

/** A live sale under way: the car on its block, by its place, when it is followed, on each lane of a sale that has two, and in each
 *  hall of a house that has several; how many go, of more lanes; or its pause, or that nobody has bid yet. When nobody follows it, that it
 *  may be over, once its time is past. */
export function SellingNow({ sale }: { sale: Sale }) {
  const { t, f } = useApp();
  const { runs, pause } = useRunNow(sale);
  const last = useMayBeOver(sale);
  if (pause) return <span className="cd cd--soon num">{pauseShort(pause, Date.now(), t, f)}</span>;
  if (runs.length && runs.every((r) => r.before)) return <span className="cd cd--soon">{t('hb.before')}</span>;
  if (isMany(runs) && runs.every((r) => r.hall === null)) return <span className="cd cd--now num">{t('hb.lanesNow', { n: runs.length })}</span>;
  if (runs.length > 1)
    return (
      <span className="sl__lanes">
        {runs.map(({ key, hall, lane, run }) => (
          <span key={key} className="cd cd--now num">
            {hall !== null ? t('hb.hallRun', { hall, n: run }) : t('hb.laneRun', { lane: (lane ?? '').toUpperCase(), n: run })}
          </span>
        ))}
      </span>
    );
  if (last) return <span className="cd cd--soon">{t(last.endSaid ? 'h.runsOn' : 'h.mayEnd')}</span>;
  return <span className="cd cd--now">{runs.length ? t('hb.runNow', { n: runs[0]!.run }) : t('cal.now')}</span>;
}

/** The car of an online sale that closes next, if any is left. */
export const nextToClose = (sale: Sale, now: number): Car | null =>
  carsOfSale(sale).reduce<Car | null>((m, c) => (c.endsAt > now && (!m || c.endsAt < m.endsAt) ? c : m), null);

/** The next lot of the day to close. */
function NextClose({ sale }: { sale: Sale }) {
  const next = nextToClose(sale, useNow());
  return next ? <Countdown endsAt={next.endsAt} /> : <span className="cd cd--closed">—</span>;
}
