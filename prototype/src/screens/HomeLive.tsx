import type { ReactNode } from 'react';
import { CALENDAR_HREF, calendarHref, cx, lotHref, saleDayHref, useApp } from '../lib/app';
import { atMaxBid, CAR_BY_ID, hasAnalysis, isNoBid, photoAt } from '../lib/data';
import { blockId, isAside, otherName, pauseNow, type HallNow } from '../lib/halls';
import { hallName, houseName, inHall, pastEndText } from '../lib/house';
import { calendarSales, carsOfSale, dubaiMidnight, isLiveSale, wayOf, type Sale } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandIcon, BidNow, Countdown, HouseMark, Icon, WayTags } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { HouseLink } from '../components/HouseLink';
import { JoinHall } from '../components/JoinHall';
import { Locked } from '../components/lock';
import { pauseShort } from './HallPause';
import { useBlocksNow } from './HallRun';
import { PriceAmount, priceLabel } from './list/model';
import { MiniVerdict } from './Run';
import { NoLive, nextToClose } from './SaleItem';

// The sales under way, first thing on the home page: a card for each, those in a hall before those online. It shows the car
// selling now, the one on the block of a live sale (on each lane of one that has two; of more, the first two, and how many others go)
// or the next one to close, with its bid and its verdict; then the way to follow the sale here, car by car, and the way to the real
// sale, at its house. Of a live sale nobody follows, since when it goes on and its cars. When nothing is under way, a line says which
// sale comes next.

const DAY = 86_400_000;
/** The cars of a live sale that show at once in its card. */
const BLOCKS = 2;

export function HomeLive() {
  const { t } = useApp();
  const now = useEvery(15_000);
  const sales = calendarSales(now);
  const live = sales.filter((s) => isLiveSale(s, now)).sort((a, b) => Number(inHall(b.house)) - Number(inHall(a.house)));
  const next = sales.find((s) => !isLiveSale(s, now));
  return (
    <section className={cx('hlive', !live.length && 'is-none')} aria-labelledby="hlive-t">
      <div className="wrap hlive__in">
        <header className="hlive__head">
          <h2 className="hlive__t" id="hlive-t">
            <span className={cx('calsec__dot', live.length > 0 && 'is-on')} aria-hidden="true" />
            {t('hl.t')}
            {live.length > 0 && <span className="sec__n num">{live.length}</span>}
          </h2>
          <a className="btn btn--text btn--sm" href={CALENDAR_HREF}>
            {t('hl.all')}
            <Icon name="right" size={16} />
          </a>
        </header>
        {live.length ? (
          <ul className="hlive__list">
            {live.map((s) => (s.hall ? <HallCard key={s.key} sale={s} /> : <OnlineCard key={s.key} sale={s} />))}
          </ul>
        ) : (
          <NoLive next={next} day={next ? Math.round((next.at - dubaiMidnight(now)) / DAY) : -1} />
        )}
      </div>
    </section>
  );
}

function Card({ sale, children, acts }: { sale: Sale; children: ReactNode; acts: ReactNode }) {
  const { t } = useApp();
  return (
    <li className="hcard">
      <div className="hcard__in">
        <div className="hcard__hd">
          <h3 className="hcard__t">
            <HouseMark house={sale.house} said={false} />
            {houseName(sale.house, t)}
          </h3>
          <WayTags hall={inHall(sale.house)} />
        </div>
        <div className="hcard__cars">{children}</div>
        <div className="hcard__act">{acts}</div>
      </div>
    </li>
  );
}

/** A car being sold: its photo, what is said over its name, its bid and its verdict. With its page here, all of it leads there. */
function Now({ photo, kicker, name, year, price, verdict, href }: { photo: ReactNode; kicker: ReactNode; name: string; year: number | null; price: ReactNode; verdict: ReactNode; href?: string }) {
  const body = (
    <>
      <span className="hnow__img">{photo}</span>
      <span className="hnow__txt">
        <span className="hnow__k num">{kicker}</span>
        <span className="hnow__name">
          {name}
          {year !== null && <span className="hnow__yr num"> {year}</span>}
        </span>
        <span className="hnow__line">
          <span className="hnow__bid num">{price}</span>
          {verdict}
        </span>
      </span>
    </>
  );
  return href ? (
    <a className="hnow" href={href}>
      {body}
    </a>
  ) : (
    <div className="hnow">{body}</div>
  );
}

/** The car on a block of a live sale, as the site has it, or as its room shows it (HallRun.tsx). `before`: nobody has bid there yet; `hall`: the
 *  name of that hall, when its house sells in several at the same time. */
function Block({ state, before, total, hall }: { state: HallNow; before: boolean; total: number | null; hall: string | null }) {
  const { t, f, canSee } = useApp();
  const pause = pauseNow(state, useEvery(5_000));
  const id = blockId(state);
  const car = id === null ? null : (CAR_BY_ID.get(id) ?? null);
  const lane = state.lane?.toUpperCase();
  const place = lane ? t('hb.laneRun', { lane, n: state.run }) : total !== null && total >= state.run ? t('hb.placeOf', { n: state.run, total }) : t('hb.place', { n: state.run });
  const kicker = [hall, before && !pause && lane && t('hb.lane', { lane }), pause ? pauseShort(pause, Date.now(), t, f) : before ? t('hb.before') : place].filter(Boolean).join(' · ');
  const bid = car ? (car.hall?.bid ?? null) : state.bid;
  // Before the room's first bid is read, the price it opens at, which says so.
  const price =
    bid !== null ? (
      <BidNow amount={bid} />
    ) : car?.bid ? (
      <>
        <PriceAmount car={car} as="span" /> <small>{priceLabel(car, t)}</small>
      </>
    ) : (
      '—'
    );
  if (!car)
    return (
      <Now
        photo={<CarPhoto car={{ photo: photoAt(state.photo) }} />}
        kicker={kicker}
        name={isAside(state) ? t('hb.aside') : (otherName(state) ?? t('hb.car', { n: state.run }))}
        year={state.year}
        price={price}
        verdict={
          <span className="rmv is-none">
            {!isAside(state) && <BandIcon band="none" />}
            {t(isAside(state) ? 'hb.asideShort' : 'band.none')}
          </span>
        }
      />
    );
  return (
    <Locked on={hasAnalysis(car) && !canSee(car.id)}>
      <Now photo={<CarPhoto car={car} />} kicker={kicker} name={car.name} year={car.year} price={price} verdict={<MiniVerdict car={isNoBid(car) ? atMaxBid(car) : car} unknown={!car.bid} words />} href={lotHref(car.id)} />
    </Locked>
  );
}

/** A live sale: what sells there now, when somebody follows it; else since when it goes on, or that it may be over, and its cars. */
function HallCard({ sale }: { sale: Sale }) {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const sessions = useBlocksNow(sale);
  const several = sessions.filter((s) => s.blocks.length).length > 1;
  const blocks = sessions.flatMap(({ hall, blocks }) => blocks.map((b) => ({ ...b, total: hall.cars, hall: several ? hallName(hall, t, f.time) : null })));
  // The first of the day's sales that goes on: the one its button leads into.
  const first = sessions.find((s) => s.blocks.length) ?? sessions[0];
  const hall = first?.hall ?? sale.hall!;
  // Where it is followed here, car by car: a hall with the others under way, a sale online on its own page.
  const goes = blocks.length > 0 || !sale.cars;
  const inRun = inHall(sale.house) || !sale.cars ? calendarHref(wayOf(sale)) : saleDayHref(sale.id, sale.house);
  const more = blocks.length - BLOCKS;
  return (
    <Card
      sale={sale}
      acts={
        <>
          <a className="btn btn--pri btn--sm" href={goes ? inRun : saleDayHref(sale.id, sale.house)}>
            {goes ? t('hl.follow') : t('cal.see', { n: f.num(sale.cars) })}
            <Icon name="right" size={16} />
          </a>
          <JoinHall house={sale.house} sale={hall.id} cars={first?.cars ?? carsOfSale(sale)} all={several} />
        </>
      }
    >
      {blocks.slice(0, BLOCKS).map((b) => (
        <Block key={`${b.state.sale}-${b.state.lane ?? ''}`} {...b} />
      ))}
      {more > 0 && <p className="hcard__more num">{t('hl.more', { n: more })}</p>}
      {!blocks.length && (
        <p className="hcard__wait num">
          <b>{now >= hall.endsAt ? pastEndText(hall, t, f) : t('hl.since', { time: f.time(sale.first) })}</b>
          {sale.cars > 0 && <span>{t('cal.carsN', { n: sale.cars })}</span>}
        </p>
      )}
    </Card>
  );
}

/** A sale online: the next car to close. */
function OnlineCard({ sale }: { sale: Sale }) {
  const { t, f, canSee } = useApp();
  const now = useNow();
  const car = nextToClose(sale, now);
  // Emirates Auction's lots close one by one, on the live board; the other houses' cars are in their list.
  const board = sale.house === 'ea';
  return (
    <Card
      sale={sale}
      acts={
        <>
          <a className="btn btn--pri btn--sm" href={board ? calendarHref('online') : saleDayHref(sale.id, sale.house)}>
            {board ? t('hl.follow') : t('cal.see', { n: f.num(sale.cars) })}
            <Icon name="right" size={16} />
          </a>
          {car && <HouseLink car={car} className="btn btn--line btn--sm" />}
        </>
      }
    >
      {car && (
        <Locked on={hasAnalysis(car) && !canSee(car.id)}>
          <Now
            photo={<CarPhoto car={car} />}
            kicker={
              <>
                {t('run.closesIn')} <Countdown endsAt={car.endsAt} />
              </>
            }
            name={car.name}
            year={car.year}
            price={<PriceAmount car={car} as="span" />}
            verdict={<MiniVerdict car={isNoBid(car) ? atMaxBid(car) : car} unknown={!car.bid && isNoBid(car)} words />}
            href={lotHref(car.id)}
          />
        </Locked>
      )}
    </Card>
  );
}
