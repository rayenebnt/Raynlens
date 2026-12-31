import { useRef, useState } from 'react';
import { cx, lotHref, useApp } from '../lib/app';
import { atMaxBid, CAR_BY_ID, expectsNow, hallOver, hasAnalysis, isNoBid, isUsual, isValued, maxBidOf, photoAt, turnResult, type Car, type Hall, type House } from '../lib/data';
import { useAhead } from '../lib/details';
import {
  blockId,
  everyOf,
  hallNow,
  isAside,
  isShut,
  isToStart,
  lanesNow,
  otherName,
  pauseNow,
  placeOf,
  reachedBy,
  resultNow,
  runAhead,
  saleLanes,
  stillSince,
  useHalls,
  type HallNow,
  type HallOther,
  type HallPause,
  type Halls,
} from '../lib/halls';
import { branchText, hallName, houseShort, liveKey, nobodyKey, OUTCOME_BAND, priceKey, untoldKey } from '../lib/house';
import { hasNoBid, tellsBids } from '../lib/outcome';
import { carsOfSale, hallsOn, type DayHall, type Sale } from '../lib/sales';
import { useEvery, useNow } from '../lib/time';
import { BandChip, BandIcon, BidNow, Icon, More, OutcomeIcon, SpecsTag } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { HouseIcon, HouseLink } from '../components/HouseLink';
import { JoinHall } from '../components/JoinHall';
import { Locked } from '../components/lock';
import { isMany, LanePicks, type LanePick } from './HallLanes';
import { HallLight } from './HallLight';
import { minutesOf, PauseNote, ResumeIn } from './HallPause';
import { PriceAmount } from './list/model';
import { LiveBand, LiveDetail, LiveGauge, LivePay, LiveTiles, MiniVerdict, useFlip } from './Run';

// A live sale, car by car, at the same time as its hall, or as its page at Copart, which holds its own online (lib/hall-now.ts):
// the car on the block, large, as the live board shows the lot closing (Run.tsx), its bid as it goes there, whether that bid
// wins it (HallLight.tsx), what it costs in all and the profit it leaves at it; the one that came up just before, with the last
// bid seen on it and what became of it (lib/outcome.ts); then the next three; then those that came up before, folded. Before a
// bid is seen, the card counts at the max bid. During a pause, when the sale resumes takes the place of the time on the block. As long as
// nobody has bid on its first car, whose room may be open for an hour by then, the board says that the sale is about to start. On
// the sales page, for each sale that is followed; on a sale's page, a line in its place says when it is not. Either way, a button
// leads to the live room itself, on the house's site (components/JoinHall.tsx).
//
// A car the site does not have shows as the others, by what its room shows of it, its photo, its name, its bid and its light: it
// only has no forecast.
//
// Al Qaryah sells on two lanes at the same time: each has its board, side by side, with the cars of that lane. Where there is no
// room for both, a small card for each (HallLanes.tsx), and the board of the one the reader picks; so it goes at every width with more
// lanes than two: Copart has up to five. A line says it of the lanes nobody follows, and of one that is over: it has no board any more,
// only its last cars, folded, and the last one left has the whole width.
//
// Marhaba may hold two sales at the same time, each in its own hall: a line says so, then each has its board, which bears the name of the
// place. One line is enough for a sale whose hall is not followed while another one is, or whose room its house has not opened yet.

const NEXT_ROWS = 3;
/** The last one, in sight, and those before it. */
const DONE_ROWS = 6;

interface Session {
  hall: Hall;
  cars: Car[];
  /** Where it stands, on each lane a room was seen of: one at a house that has no others. */
  lanes: readonly HallNow[];
  /** Its hour has come, but its house has not opened its room. */
  shut: boolean;
}

/** A house's live sales under way that day, the first to start first; before its time, one that already goes. */
function sessionsOf(sale: Sale, halls: Halls, now: number): Session[] {
  const out = new Map<number, Session>();
  for (const c of carsOfSale(sale)) {
    if (!c.hall) continue;
    const s = out.get(c.hall.id) ?? { hall: c.hall, cars: [], lanes: lanesNow(sale.house, c.hall, halls), shut: isShut(sale.house, c.hall.id) };
    s.cars.push(c);
    out.set(c.hall.id, s);
  }
  return [...out.values()]
    .filter((s) => now < hallOver(s.hall) && (s.hall.at <= now || s.lanes.some((l) => !l.lost)))
    .sort((a, b) => a.hall.at - b.hall.at || a.hall.id - b.hall.id);
}

/** The run number on each block of the live sales of that day that are followed now, none when none is; `hall`: the name of the hall of
 *  each when there are several; `before`: nobody has bid there yet. And the pause they are in. */
export function useRunNow(sale: Sale): { runs: { key: string; hall: string | null; lane: string | null; run: number; before: boolean }[]; pause: HallPause | null } {
  const { t, f } = useApp();
  const halls = useHalls();
  const now = useEvery(5_000);
  const sessions = sessionsOf(sale, halls, now);
  const states = sessions.flatMap((s) => s.lanes);
  const on = states.filter((s) => !s.lost);
  const pauses = states.map((s) => pauseNow(s, now));
  const several = new Set(on.map((s) => s.sale)).size > 1;
  return {
    runs: sessions.flatMap(({ hall, lanes }) =>
      lanes.flatMap((l) =>
        l.lost ? [] : [{ key: `${hall.id}-${l.lane ?? ''}`, hall: several ? hallName(hall, t, f.time) : null, lane: l.lane ?? null, run: l.run, before: isToStart(l, halls) }],
      ),
    ),
    // One lane may go on while the other rests.
    pause: on.some((s) => !pauseNow(s, now)) ? null : (pauses.find(Boolean) ?? null),
  };
}

/** The live sale under way that may be over: past its time, and nobody follows it to tell. The last of the day's; null: none is. */
export function useMayBeOver(sale: Sale | null | undefined): DayHall | null {
  const halls = useHalls();
  const now = useEvery(15_000);
  if (!sale?.hall) return null;
  const on = hallsOn(sale, now);
  const followed = sessionsOf(sale, halls, now).some((s) => s.lanes.some((l) => !l.lost));
  return !followed && on.every((h) => now >= h.endsAt) ? (on.at(-1) ?? null) : null;
}

/** A house's live sales under way that day, and what sells in each now: one block for each lane somebody follows, none when nobody
 *  does; `before`: nobody has bid there yet. For the home page (HomeLive.tsx). */
export function useBlocksNow(sale: Sale): { hall: Hall; cars: Car[]; blocks: { state: HallNow; before: boolean }[] }[] {
  const halls = useHalls();
  const now = useEvery(5_000);
  return sessionsOf(sale, halls, now).map(({ hall, cars, lanes }) => ({
    hall,
    cars,
    blocks: lanes.flatMap((state) => (state.lost ? [] : [{ state, before: isToStart(state, halls) }])),
  }));
}

/** The boards of a house's live sales that day. `wait`: a line for a sale under way when none of that day is followed. */
export function HallBoards({ sale, wait = false }: { sale: Sale; wait?: boolean }) {
  const { t } = useApp();
  const halls = useHalls();
  const now = useEvery(20_000);
  const sessions = sessionsOf(sale, halls, now);
  // A board for each hall that is followed; when none is, for each where a car was seen.
  const goes = sessions.filter((s) => s.lanes.some((l) => !l.lost || pauseNow(l, now)));
  const boards = goes.length ? goes : sessions.filter((s) => s.lanes.length > 0);
  const rest = sessions.filter((s) => !boards.includes(s));
  if (!boards.length && !(wait && rest.length)) return null;
  const inner = boards.length ? (
    <>
      {boards.length > 1 && <p className="rboards__t">{t('hb.several', { house: houseShort(sale.house, t), n: boards.length })}</p>}
      {boards.map((s) => (
        <SessionBoards key={s.hall.id} house={sale.house} session={s} among={sessions.length > 1} />
      ))}
      {rest.map((s) => (
        <HallRest key={s.hall.id} session={s} />
      ))}
    </>
  ) : (
    // One line is enough, however many of the day's sales wait.
    <HallWait house={sale.house} session={rest.find((s) => !s.shut) ?? rest[0]!} />
  );
  return wait ? <div className="wrap rboard-wrap rboards">{inner}</div> : inner;
}

/** A sale under way: its board, or one for each of its lanes. `among`: its house has several that day at the same time. */
function SessionBoards({ house, session: { hall, cars, lanes: seen }, among }: { house: House; session: Session; among: boolean }) {
  const { t, f, canSee } = useApp();
  const halls = useHalls();
  const now = useEvery(5_000);
  const [picked, setPicked] = useState<string | null>(null);
  const over = seen.filter((l) => l.ended);
  const lanes = seen.filter((l) => !l.ended);
  // Those nobody has followed yet, by their letters.
  const others = saleLanes(house, hall, cars, halls).flatMap(({ lane }) => (lane === null || seen.some((l) => l.lane === lane) ? [] : [lane.toUpperCase()]));
  if (seen.length + others.length < 2) return <HallBoard house={house} hall={hall} cars={cars} state={seen[0]!} among={among} join />;
  const itsOf = (l: HallNow) => cars.filter((c) => hallNow(c, halls) === l);
  const cards = lanes.map((l): LanePick => {
    const id = blockId(l);
    const car = id === null ? null : (CAR_BY_ID.get(id) ?? null);
    return {
      lane: l.lane ?? '',
      run: l.run,
      car,
      name: otherName(l) && [l.year, otherName(l)].filter(Boolean).join(' '),
      amount: car ? (car.hall?.bid ?? null) : l.bid,
      locked: !!car && !canSee(car.id),
      state: pauseNow(l, now) ? 'paused' : l.lost ? 'last' : 'now',
    };
  });
  // The lane the reader picked, else the first one that sells.
  const on = (cards.find((c) => c.lane === picked) ?? cards.find((c) => c.state !== 'last') ?? cards[0])?.lane;
  return (
    <div className={cx('rlanes', lanes.length > 1 && 'is-several', isMany(lanes) && 'is-many')}>
      <JoinHall house={house} sale={hall.id} cars={cars} main={lanes.every((l) => l.lost)} />
      {lanes.length > 1 && <LanePicks lanes={cards} on={on} onPick={setPicked} />}
      {lanes.map((l) => (
        <HallBoard key={l.lane ?? ''} house={house} hall={hall} cars={itsOf(l)} state={l} beside={(l.lane ?? '') === on ? 'on' : 'off'} />
      ))}
      {others.length > 0 && (
        <p className="rwait">
          <Icon name="clock" size={18} />
          <span>
            <b>{t('hb.laneWait', { n: others.length, lane: f.list(others) })}</b> {t('hb.laneWaitD', { n: others.length })}
          </span>
        </p>
      )}
      {over.map((l) => (
        <LaneOver key={l.lane ?? ''} house={house} state={l} cars={itsOf(l)} />
      ))}
    </div>
  );
}

/** A lane that is over, while its sale goes on: when its last car came up, and the last ones, folded. */
function LaneOver({ house, state, cars }: { house: House; state: HallNow; cars: Car[] }) {
  const { t, f } = useApp();
  const passed = passedOf(state, cars, useHalls());
  const bids = passed.some((c) => c.bid !== null);
  return (
    <div className="rwait">
      <Icon name="check" size={18} />
      <div className="rwait__in">
        <p>
          <b>{t('hb.laneOver', { lane: (state.lane ?? '').toUpperCase() })}</b> {t('hb.laneOverD', { time: f.time(Date.parse(state.since)) })}
        </p>
        {passed.length > 0 && (
          <More label={t('hb.doneShow')} hide={t('hb.doneHide')} className="rdone">
            <ol className="rrows rrows--done">
              {passed.map((c) => (
                <HallRow key={c.key} k={c.key} car={c.car} other={c.other} house={house} run={c.run} when={f.time(c.at)} passed bids={bids} />
              ))}
            </ol>
          </More>
        )}
      </div>
    </div>
  );
}

/** Nothing says where the sale stands: the order is the planned one. Or its room is not open: it has not begun. */
function HallWait({ house, session: { hall, cars, shut } }: { house: House; session: Session }) {
  const { t, f } = useApp();
  return (
    <div className="rwait">
      <Icon name="clock" size={18} />
      <div className="rwait__in">
        <p>
          <b>{t(shut ? 'hb.shut' : 'hb.wait')}</b> {shut ? t('hb.shutD', { time: f.time(hall.at) }) : t('hb.waitD')}
        </p>
        {!shut && <JoinHall house={house} sale={hall.id} cars={cars} main />}
      </div>
    </div>
  );
}

/** The same in one line, under the boards of the halls that are followed. */
function HallRest({ session: { hall, shut } }: { session: Session }) {
  const { t, f } = useApp();
  return (
    <p className="rwait">
      <Icon name="clock" size={18} />
      <span>
        <b>{t(hall.branch ? 'hb.restT' : 'hb.restNo', { hall: hallName(hall, t, f.time), time: f.time(hall.at) })}</b> {t(shut ? 'hb.shut' : 'hb.restOff')}
      </span>
    </p>
  );
}

interface Coming {
  key: string;
  car: Car | null;
  run: number | null;
  /** So many cars after the one on the block. */
  n: number;
}

/** The next cars: as the live room lists them, but those the site leaves out; else in the planned run order. */
function comingOf(state: HallNow, cars: Car[]): Coming[] {
  if (state.next.length)
    return state.next
      .map((num, i) => {
        const key = `${state.house}-${num}`;
        const car = CAR_BY_ID.get(key) ?? null;
        return { key, car, run: runAhead(state, i, car?.hall?.run ?? null), n: i + 1 };
      })
      .filter(({ n }) => !isAside(state, n))
      .slice(0, NEXT_ROWS);
  const from = reachedBy(state);
  return cars
    .flatMap((car) => (car.hall?.run && car.hall.run > from && car.hall.done === null ? [{ key: car.id, car, run: car.hall.run, n: car.hall.run - from }] : []))
    .sort((a, b) => a.n - b.n)
    .slice(0, NEXT_ROWS);
}

/** A car that came up: one of the site's, or what its room showed of it. */
interface Passed {
  key: string;
  car: Car | null;
  other: HallOther | null;
  run: number | null;
  at: number;
  bid: number | null;
}

/** Those that came up, as far as they were seen on the block, the last one first. */
function passedOf(state: HallNow, cars: Car[], halls: Halls): Passed[] {
  const its = cars.flatMap((car): Passed[] => {
    const h = car.hall;
    return h?.up != null && placeOf(car, halls)?.is === 'past' ? [{ key: car.id, car, other: null, run: h.run, at: h.up, bid: h.bid }] : [];
  });
  const others = (state.gone ?? [])
    .map((o): Passed => ({ key: `${o.run}-${o.since}`, car: null, other: o, run: o.run, at: Date.parse(o.since), bid: o.bid }))
    // The site has it since: its turn went to it.
    .filter((o) => !its.some((x) => x.at === o.at));
  return [...its, ...others].sort((a, b) => b.at - a.at).slice(0, DONE_ROWS);
}

/** `cars`: those of its lane; `beside`: the sale has other lanes, each with its board, and this one is that of the lane picked or
 *  not; `among`: its house has other sales at the same time, each in its hall; `join`: the way to the live room, on the board of a sale that
 *  has only one. */
function HallBoard({
  house,
  hall,
  cars,
  state,
  beside,
  among = false,
  join = false,
}: {
  house: House;
  hall: Hall;
  cars: Car[];
  state: HallNow;
  beside?: 'on' | 'off';
  among?: boolean;
  join?: boolean;
}) {
  const { t, f } = useApp();
  const halls = useHalls();
  const pause = pauseNow(state, useEvery(5_000));
  const before = !pause && isToStart(state, halls);
  const still = before ? null : stillSince(state);
  const id = blockId(state);
  const car = id === null ? null : (CAR_BY_ID.get(id) ?? null);
  const next = comingOf(state, cars);
  const passed = passedOf(state, cars, halls);
  const bids = passed.some((c) => c.bid !== null);
  // With nobody in its room any more, the large card is that of the last car seen: no other one just came up.
  const just = state.lost ? null : (passed[0] ?? null);
  const older = just ? passed.slice(1) : passed;
  const row = (c: Passed) => <HallRow key={c.key} k={c.key} car={c.car} other={c.other} house={house} run={c.run} when={f.time(c.at)} passed bids={bids} />;
  const justRef = useRef<HTMLOListElement>(null);
  const nextRef = useRef<HTMLOListElement>(null);
  const doneRef = useRef<HTMLOListElement>(null);
  useFlip(justRef, -10);
  useFlip(nextRef, 10);
  useFlip(doneRef, -10);
  useAhead(next.flatMap((c) => c.car ?? []));
  const key = `hb-${house}-${hall.id}${state.lane ? `-${state.lane}` : ''}`;
  const branch = branchText(hall.branch, t);
  const total = hall.cars !== null && hall.cars >= state.run ? hall.cars : null;
  const title = t(liveKey(house, 'hb.board'), { house: houseShort(house, t), day: f.day(hall.at) });
  const lane = state.lane ? t('hb.lane', { lane: state.lane.toUpperCase() }) : null;
  // What tells it from the board beside it comes first.
  const name = beside && lane ? lane : among ? (branch ?? hallName(hall, t, f.time)) : null;
  return (
    <section className={cx('rboard', beside === 'on' && 'is-on')} aria-labelledby={`${key}-t`}>
      <header className="rboard__head">
        <div className="rboard__title">
          <p className={cx('rstate', pause || before || still ? 'is-pause' : state.lost ? 'is-replay' : 'is-live')}>
            {pause || before || still ? <Icon name={before ? 'clock' : 'pause'} size={14} /> : <span className={state.lost ? 'rstate__rec' : 'live'} aria-hidden="true" />}
            {still ? t('hb.still', { time: f.time(still) }) : t(pause ? 'hb.paused' : before ? 'hb.before' : state.lost ? 'hb.lost' : 'run.live')}
          </p>
          <h3 className="rboard__t" id={`${key}-t`}>
            {name ?? title}
          </h3>
          <p className="rboard__house">
            {name && `${title} · `}
            {t(before ? 'hb.due' : 'hb.from', { time: f.time(hall.at) })}
            {branch && branch !== name && ` · ${branch}`}
            {!beside && lane && ` · ${lane}`}
          </p>
        </div>
        <p className="rboard__clock num">{total !== null ? t('hb.placeOf', { n: state.run, total }) : t('hb.place', { n: state.run })}</p>
      </header>
      {join && <JoinHall house={house} sale={hall.id} cars={cars} main={state.lost} />}
      {pause && <PauseNote pause={pause} />}
      {/* Above the card: seen without scrolling. */}
      {just && (
        <section className="rlist" aria-labelledby={`${key}-just`}>
          <h4 className="rlist__t lbl" id={`${key}-just`}>
            {t('oc.just')}
          </h4>
          <ol className="rrows rrows--just" ref={justRef}>
            {row(just)}
          </ol>
        </section>
      )}
      {car ? (
        <BlockCard key={car.id} id={key} car={car} state={state} pause={pause} before={before} />
      ) : (
        <OtherCard key={`${state.run} ${state.since}`} id={key} state={state} pause={pause} before={before} />
      )}
      {(before || still || (state.lost && !pause)) && (
        <p className="rwait is-in">
          <Icon name="clock" size={18} />
          <span>{t(before ? (tellsBids(house, car ? (car.hall?.green ?? null) : (state.green ?? null)) ? 'hb.beforeNote' : 'hb.beforeNotePast') : still ? 'hb.stillNote' : 'hb.lostNote')}</span>
        </p>
      )}
      {next.length > 0 && (
        <section className="rlist" aria-labelledby={`${key}-next`}>
          <h4 className="rlist__t lbl" id={`${key}-next`}>
            {t('run.then')}
          </h4>
          <ol className="rrows rrows--next" ref={nextRef}>
            {next.map((c) => (
              <HallRow key={c.key} k={c.key} car={c.car} house={house} run={c.run} when={state.lost ? t('hb.place', { n: c.run ?? '–' }) : t('hb.in', { n: c.n })} />
            ))}
          </ol>
        </section>
      )}
      {older.length > 0 && (
        <More label={t('hb.doneShow')} hide={t('hb.doneHide')} className="rdone">
          <ol className="rrows rrows--done" ref={doneRef}>
            {older.map(row)}
          </ol>
          <p className="rlist__note">{t(bids ? 'hb.doneBids' : 'hb.doneNote')}</p>
        </More>
      )}
    </section>
  );
}

/** Where a sale stands: in a pause; or before its first bid (lib/hall-now.ts isBefore). */
interface Rest {
  pause: HallPause | null;
  before: boolean;
}

/** What the card says above the car's name: on the block now, or the last car seen there; read out at each new car. */
function Kicker({ state, pause, before, name }: Rest & { state: HallNow; name: string }) {
  const { t, f } = useApp();
  const words = state.lost ? t('hb.last', { time: f.time(Date.parse(state.since)) }) : t(pause ? 'hb.paused' : before ? 'hb.first' : 'hb.now');
  return (
    <p className="rnow__k" role="status">
      <span className="rnow__dot" aria-hidden="true" />
      {words}
      <span className="sr">: {name}</span>
    </p>
  );
}

/** Since when it is on the block; during a pause, when the sale resumes. */
function Since({ state, pause, before }: Rest & { state: HallNow }) {
  const { t } = useApp();
  const now = useNow();
  if (pause) return <ResumeIn pause={pause} />;
  if (state.lost || before) return null;
  const ms = now - Date.parse(state.since);
  return (
    <div className="rnow__fig rnow__fig--end">
      <p className="lbl">{t('hb.since')}</p>
      <p className="rnow__cd num">
        <time dateTime={`PT${Math.max(0, Math.floor(ms / 1000))}S`}>{minutesOf(ms)}</time>
      </p>
    </div>
  );
}

/** What its bid is: the opening price while nobody bids; else followed as the sale goes, or read every so many seconds; or the last seen.
 *  A house that shows its bids to its own bidders alone (Gulf Cars Auction): where they are. `price`: the car's price before the sale, if any. */
function BidNote({ state, before, bid, start, price, green }: { state: HallNow; before: boolean; bid: number | null; start: number | null; price: number | null; green: boolean | null }) {
  const { t } = useApp();
  const { house } = state;
  const every = everyOf(state);
  const none = hasNoBid(house, { bid, start, green });
  if (bid === null && !none) return t(tellsBids(house, green) ? liveKey(house, 'hb.inHall') : 'hb.bidsThere', { house: houseShort(house, t) });
  if (before || none) return t(nobodyKey(bid ?? price, state.lost));
  return state.lost ? t('hb.lastNote') : every === null ? t('hb.bidNote') : t('hb.everyNote', { n: every });
}

/** How the card stands out: the car on the block, the one of a pause, or the last one seen. */
const cardClass = (state: HallNow, { pause, before }: Rest) => (pause || before ? 'is-paused' : state.lost ? 'is-closed' : 'is-now');

/** The car on the block: its figures at the bid of the sale; at its max bid while no bid was seen. */
function BlockCard({ id, car, state, pause, before }: Rest & { id: string; car: Car; state: HallNow }) {
  const { t, f, canSee } = useApp();
  const bid = car.hall?.bid ?? null;
  const shown = isNoBid(car) ? atMaxBid(car) : car;
  const max = maxBidOf(car);
  return (
    <Locked on={hasAnalysis(car) && !canSee(car.id)}>
      <article className={cx('rnow', cardClass(state, { pause, before }))} aria-labelledby={`${id}-now`}>
        <div className="rnow__car">
          <div className="rnow__img">
            <CarPhoto car={car} hero />
          </div>
          <Kicker state={state} pause={pause} before={before} name={car.title} />
          <h4 className="rnow__name" id={`${id}-now`}>
            {car.name}
            {car.year !== null && <span className="rnow__yr num"> {car.year}</span>}
          </h4>
          <p className="rnow__specs">
            {car.km !== null && <span className="num">{f.km(car.km)}</span>}
            <SpecsTag specs={car.specs} />
            <span className="num">{t('h.run', { n: state.run })}</span>
          </p>
          <LiveBand car={car} />
          <p className="rnow__links">
            <a className="rnow__see" href={lotHref(car.id)}>
              {t('run.see')}
              <Icon name="right" size={16} />
            </a>
            <HouseLink car={car} className="rnow__see" />
          </p>
        </div>
        <div className="rnow__main">
          <div className="rnow__top">
            <div className="rnow__fig">
              <p className="lbl">{t(priceKey(car))}</p>
              <p className="rnow__bid num">{bid !== null ? <BidNow amount={bid} /> : <PriceAmount car={car} />}</p>
              <p className="rnow__n">
                <BidNote state={state} before={before} bid={bid} start={car.hall?.start ?? null} price={car.bid || null} green={car.hall?.green ?? null} />
              </p>
            </div>
            <Since state={state} pause={pause} before={before} />
          </div>
          {!state.lost && <HallLight house={car.house} green={car.hall?.green ?? null} at={car.hall?.greenBid ?? null} last={expectsNow(car, Date.now())} />}
          {(bid !== null || (max !== null && max > 0)) && <LivePay car={shown} atMax={bid === null} />}
          {bid !== null && (isValued(car) || isUsual(car)) && <LiveGauge car={car} closed={state.lost} />}
          <LiveTiles car={shown} />
        </div>
        <LiveDetail car={car} />
      </article>
    </Locked>
  );
}

/** On the block, a car the site does not have: the same card, by what its room shows of it, without a forecast. One it leaves out says why,
 *  and nothing else. */
function OtherCard({ id, state, pause, before }: Rest & { id: string; state: HallNow }) {
  const { t } = useApp();
  const { run, year, bid, lost } = state;
  const aside = isAside(state);
  const known = aside ? t('hb.aside') : otherName(state);
  const name = known ?? t('hb.car', { n: run });
  return (
    <article className={cx('rnow', aside && 'is-bare', cardClass(state, { pause, before }))} aria-labelledby={`${id}-now`}>
      <div className="rnow__car">
        {!aside && (
          <div className="rnow__img">
            <CarPhoto car={{ photo: photoAt(state.photo) }} hero />
          </div>
        )}
        <Kicker state={state} pause={pause} before={before} name={name} />
        <h4 className="rnow__name" id={`${id}-now`}>
          {name}
          {year !== null && <span className="rnow__yr num"> {year}</span>}
        </h4>
        {known && (
          <p className="rnow__specs">
            <span className="num">{t('h.run', { n: run })}</span>
          </p>
        )}
        {!aside && <BandChip band="none" />}
      </div>
      <div className="rnow__main">
        <div className="rnow__top">
          <div className="rnow__fig">
            {aside ? (
              <p className="rnow__n">{t('hb.asideNote')}</p>
            ) : (
              <>
                <p className="lbl">{t(lost ? 'hb.lastBid' : liveKey(state.house, 'hb.bid'))}</p>
                <p className="rnow__bid num">{bid !== null ? <BidNow amount={bid} /> : <b className="muted">—</b>}</p>
                <p className="rnow__n">
                  <BidNote state={state} before={before} bid={bid} start={null} price={null} green={state.green ?? null} />
                </p>
              </>
            )}
          </div>
          <Since state={state} pause={pause} before={before} />
        </div>
        {!lost && !aside && <HallLight house={state.house} green={state.green ?? null} />}
      </div>
    </article>
  );
}

/** A car to come (in so many cars) or that came up (at what time), with its verdict, or what became of it as soon as something tells
 *  it, and its max bid. One the site does not have, by what its room showed of it once it came up (`other`): it has no forecast.
 *  `bids`: the last bid seen on each has its column, as on the board of an online sale. */
function HallRow({
  k,
  car: c,
  other: o = null,
  house,
  run,
  when,
  passed = false,
  bids = false,
}: {
  k: string;
  car: Car | null;
  other?: HallOther | null;
  house: House;
  run: number | null;
  when: string;
  passed?: boolean;
  bids?: boolean;
}) {
  const { t, f, canSee } = useApp();
  const now = Date.now();
  const end = c ? resultNow(c, now) : o && turnResult(house, { bid: o.bid, green: o.green ?? null, start: null }, Date.parse(o.since), now);
  // With nobody bidding, the amount seen is the price it was opened at.
  const noBid = end?.why === 'noBid';
  const bid = noBid ? null : ((c ? c.hall?.bid : o?.bid) ?? null);
  return (
    <Locked on={!!c && hasAnalysis(c) && !canSee(c.id)}>
      <li className={cx('rrow has-out', !bids && 'rrow--hall', passed && 'is-closed')} data-k={k}>
        <span className="rrow__when num">{when}</span>
        <span className="rrow__img">
          <CarPhoto car={c ?? { photo: photoAt(o?.photo) }} />
        </span>
        <span className="rrow__name">
          {c ? (
            <a href={lotHref(c.id)}>
              {c.name}
              {c.year !== null && <span className="rrow__yr num"> {c.year}</span>}
            </a>
          ) : (
            <>
              {(o && otherName(o)) ?? t('hb.car', { n: run ?? '–' })}
              {o && o.year !== null && <span className="rrow__yr num"> {o.year}</span>}
            </>
          )}
        </span>
        <span className="rrow__figs">
          {bids && (
            <span className={cx('rrow__bid num', noBid && 'is-none')}>
              {bid !== null && <span className="sr">{t('hb.lastBid')} </span>}
              {bid !== null ? f.aed(bid) : noBid ? t('oc.noBid') : '—'}
            </span>
          )}
          {c ? (
            <MiniVerdict car={isNoBid(c) ? atMaxBid(c) : c} unknown={!c.bid} words end={end?.is ?? (passed ? (untoldKey(c, now) === 'oc.later' ? 'later' : 'unknown') : null)} />
          ) : (
            <span className={cx('rmv', `is-${end ? OUTCOME_BAND[end.is] : 'none'}`)}>
              {end ? <OutcomeIcon is={end.is} /> : !passed && <BandIcon band="none" />}
              {(end || passed) && <span>{t(end ? `oc.${end.is}` : 'oc.unknown')}</span>}
              {(end || passed) && <span className="rmv__dot">·</span>}
              <span>{t('band.none')}</span>
            </span>
          )}
        </span>
        {c && <HouseIcon car={c} />}
      </li>
    </Locked>
  );
}
