// A live sale (in the hall at Marhaba, Al Qaryah and Gulf Cars Auction, online at Copart), followed in the side panel: its cars in their run order, each
// with its max bid and what it costs in all; the car selling now marked; the reader's own cars counted down. With the house's live
// room open, the mark and the amount follow the room on their own (Block): the car on its block, matched to the one Raynlens has, or
// to none (lib/block.ts). With the room open at someone else's only, both follow it all the same,
// through the Raynlens server (lib/hall-now.ts). Else the reader moves the mark, a tap on the car selling or a car at a time,
// and types the amount. The mark is kept per sale, so that the panel can be closed and opened again.
//
// The room of Gulf Cars Auction gives the places of its cars in the order, not their numbers: the car on its block is then the one of that place
// (atPlace). Until somebody bids it shows the price the car was opened at, which is said as such.
//
// A room may open long before its sale: Al Qaryah's does, hours ahead, with the first car of each lane waiting on its block. The
// panel then says when the sale starts, and what the first cars are worth.
//
// Al Qaryah sells on two lanes at the same time, Copart on up to five: a small card for each says what sells there and at how much;
// the reader taps the one whose car, order and figures show whole under them. Their own cars are counted on whichever lane each goes
// to. Of a sale of Copart whose cars Raynlens does not have yet, those on the blocks show all the same, at what they are worth by the
// facts its page gives (LiveAlone).

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { cx, useApp } from '../../lib/app';
import { carOnBlock, inLane, isNamed, laneIn, lanesAt, type Lane } from '../../lib/block';
import { fitsCriteria, hasCriteria } from '../../lib/criteria';
import { ALL_CARS, atMaxBid, carAt, expectsNow, hallOver, hasAnalysis, isNoBid, isOpening, isUsual, isValued, lastBidOf, resultOf, stopAt, turnResult, type Car } from '../../lib/data';
import { allRooms } from '../../lib/hall-now';
import { blockId, isShut, lanesNow, otherName, pauseNow, useHalls, type HallNow, type HallPause, type Halls } from '../../lib/halls';
import { houseShort, nobodyKey, pastEndText, untoldKey } from '../../lib/house';
import type { Fmt, T } from '../../lib/i18n';
import { hasNoBid } from '../../lib/outcome';
import type { House } from '../../lib/snapshot';
import { useEvery } from '../../lib/time';
import { BandChip, BidNow, Countdown, Icon, SpecsTag, VerdictTag } from '../../components/bits';
import { HouseLink } from '../../components/HouseLink';
import { JoinHall } from '../../components/JoinHall';
import { Locked } from '../../components/lock';
import { LanePicks, type LanePick } from '../../screens/HallLanes';
import { HallLight } from '../../screens/HallLight';
import { PauseNote } from '../../screens/HallPause';
import { JUST_MS, LiveBand, LiveDetail, LiveGauge, LivePay, LiveTiles } from '../../screens/Run';
import { aqRoomOf } from '../aq';
import { gcSaleOf } from '../gc';
import type { Block } from '../messages';
import { openRoom } from '../notes';
import type { LiveHouse } from '../remind';
import type { Room } from '../room';
import { useCarBy } from './pageCars';

/** Whether the figures of a car show to the reader (their plan, the example, the free analysis's car). */
export type Sees = (id: string) => boolean;

/** A car's own page opens in a new tab: the one beside the panel may be the live room. */
const openPage = (car: Car) => void (car.url && chrome.tabs.create({ url: car.url }));

/** Starts following a sale in the panel, whatever page is open beside it. */
export const FollowSale = createContext<(sale: number) => void>(() => undefined);

const runOf = (c: Car) => c.hall?.run ?? null;

/** The cars of a sale in their run order; those without a run number after, by name. */
export function carsOfSale(sale: number): Car[] {
  return ALL_CARS.filter((c) => c.hall?.id === sale).sort(
    (a, b) => (runOf(a) ?? Number.MAX_SAFE_INTEGER) - (runOf(b) ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name),
  );
}

interface Around {
  id: number;
  at: number;
  endsAt: number;
  endSaid: boolean;
  cars: number;
}

/** A house's live sales under way at `now` (past their announced end too, while they may run on) or starting within `within` ms,
 *  soonest first: number, start, end, and cars (as the sale's page counts them, else those Raynlens has). */
function salesAround(house: House, now: number, within: number): Around[] {
  const sales = new Map<number, Around & { had: number }>();
  for (const c of ALL_CARS) {
    const h = c.house === house ? c.hall : null;
    if (!h || h.undated || hallOver(h) <= now || h.at > now + within) continue;
    const s = sales.get(h.id) ?? { id: h.id, at: h.at, endsAt: h.endsAt, endSaid: h.endSaid, cars: h.cars ?? 0, had: 0 };
    s.had += 1;
    sales.set(h.id, s);
  }
  return [...sales.values()].map(({ had, ...s }) => ({ ...s, cars: s.cars || had })).sort((a, b) => a.at - b.at);
}

/** How far ahead the panel offers to follow a sale. */
const SOON_MS = 6 * 3_600_000;

// ---------------------------------------------------------------- a house's live room

/** Letters and digits only, in capitals: "Mercedes-Benz" and "MERCEDES BENZ" alike. */
const bare = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** A car's number at its house. */
const numberOf = (c: Car) => Number(c.id.slice(c.house.length + 1));

/** The only one of a list; undefined with none or several. */
const only = <X,>(list: X[]): X | undefined => (list.length === 1 ? list[0] : undefined);

/** The car Gulf Cars Auction's room shows, by its place in the sale: the one of that place, when it has the year and the make the room gives; else the only
 *  one of that name whose turn is not over (server/src/halls.ts numbered). */
const atPlace = (cars: Car[], { run, name, year }: Room): Car | undefined =>
  cars.find((c) => runOf(c) === run && isNamed(c, name, year, false)) ?? only(cars.filter((c) => c.hall?.done == null && isNamed(c, name, year)));

/** The cars of a sale that a room lists to come, by their keys: it gives their numbers at the house, or their places. */
const listedIn = (house: House, room: Room, cars: Car[]): string[] =>
  house === 'gc' ? room.next.flatMap((run) => cars.find((c) => runOf(c) === run)?.id ?? []) : room.next.map((n) => `${house}-${n}`);

/** A sale goes as one under way from this long before its announced start: the first cars may come up early. */
const ROOM_EARLY_MS = 3_600_000;
/** How long before it its room may open, at its first car. */
const ROOM_AHEAD_MS = 24 * 3_600_000;

/**
 * The sale a room is selling, and the car on its block when Raynlens has it (lib/block.ts), by the same rule as the server's
 * (server/src/halls.ts), which may know the car's number from another reader's room (`halls`). Among the house's sales under
 * way (`near`): the one with the car of the room's own number; else the one of the cars the room lists next; else the one with
 * the car it names. For a car Raynlens does not have, the one sale under way of the room's branch (or of a branch not known):
 * only if there is one. By each of these signs, else one of its sales to come (`far`), the soonest: its room is open ahead of it.
 * Never a room in another currency than the dirham. A translated page's names are not the room's: its branch is not compared.
 *
 * A car's name alone, at another number than its own, may be that of a car Raynlens does not have: when the room shows a photo,
 * which tells them apart, the server says which it is, a moment later.
 */
export function saleOfRoom(house: House, room: Room, near: Around[], far: Around[], translated: boolean, halls: Halls): { sale: number; car: Car | null } | null {
  const { run } = room;
  if (room.aed === false || run === null) return null;
  const read = (s: Around) => {
    const cars = carsOfSale(s.id);
    const told = laneNow(lanesNow(house, s, halls), laneIn(room.lane));
    const isTold = told?.run === run;
    if (isTold && told.id === null && room.lot === null) return { sale: s.id, cars, car: null };
    const placed = house === 'gc' && !isTold ? atPlace(cars, room) : undefined;
    const car = carOnBlock(
      house,
      cars,
      (c) => {
        const id = numberOf(c);
        const { make, model, year } = c;
        // The car the server last saw on the block came up at that place, whether its own data say so yet or not.
        return told?.id === id
          ? { id, make, model, year, run: told.run, up: true, done: c.hall?.done != null }
          : { id, make, model, year, run: runOf(c), up: c.hall?.up != null, done: c.hall?.done != null };
      },
      { ...room, run, lot: room.lot ?? (isTold ? told.id : placed ? numberOf(placed) : null) },
    );
    const isGuess = !!car && !isTold && room.photo !== null && runOf(car) !== run && numberOf(car) !== room.lot;
    return { sale: s.id, cars, car: isGuess ? null : car };
  };
  const sales = near.map(read);
  const ahead = far.map(read);
  const listed = (s: (typeof sales)[number]) => {
    const next = new Set(listedIn(house, room, s.cars));
    return s.cars.some((c) => next.has(c.id));
  };
  const sure = (of: typeof sales) => of.find((s) => s.car && numberOf(s.car) === room.lot) ?? only(of.filter(listed));
  const its = sure(sales) ?? sure(ahead);
  if (its) return its;
  const named = sales.filter((s) => s.car);
  if (named.length) return only(named) ?? null;
  const first = ahead.find((s) => s.car);
  if (first) return first;
  const branch = translated ? '' : bare(room.branch);
  const here = (of: typeof sales) =>
    of.filter((s) => {
      const b = bare(s.cars[0]?.hall?.branch);
      return !branch || !b || b === branch;
    });
  const mine = here(sales);
  const one = mine.length ? only(mine) : here(ahead)[0];
  return one ? { sale: one.sale, car: null } : null;
}

/** Where a lane of a sale stands, among those the server follows; a sale or a room that names no lane has one. */
const laneNow = (here: readonly HallNow[], lane: string | null): HallNow | null =>
  here.find((l) => (l.lane ?? null) === lane) ?? (here.length === 1 && (lane === null || !here[0]!.lane) ? here[0]! : null);

/** What the live room open beside the panel says of a sale: the car on its block and the amount ('on'); nothing to trust
 *  while the browser translates the page ('translated'); no car on its block ('empty'). */
export type RoomState = 'on' | 'translated' | 'empty';
export interface RoomView {
  sale: number;
  /** Which of the sale's lanes the block is of ("a"); null at a house that names none. */
  lane: string | null;
  block: Block | null;
  state: RoomState;
  pause: HallPause | null;
  /** Its sale is not to start before a while: it shows as long as its room is the page beside the panel, and no longer. */
  ahead: boolean;
}

/** Each sale of the live room open beside the panel, and each lane it shows of it, as Raynlens follows it; `halls`: what the server
 *  says of each. */
export function roomViews(house: House, page: { url: string; rooms: Room[]; translated: boolean }, now: number, halls: Halls): RoomView[] {
  const out: RoomView[] = [];
  const around = salesAround(house, now, ROOM_AHEAD_MS);
  const isAhead = (s: Around) => s.at > now + ROOM_EARLY_MS;
  // Al Qaryah's room has its number in its address: the sale it is of, once Raynlens knows it, however early it opens. Gulf Cars Auction's has
  // that of its sale: that one, or none.
  const number = house === 'aq' ? aqRoomOf(page.url) : null;
  const named = house === 'gc' ? gcSaleOf(page.url) : null;
  const own = around.filter((s) => (named !== null ? s.id === named : number !== null && allRooms()[`${house}-${s.id}`] === number));
  const isOwn = own.length > 0 || named !== null;
  const near = isOwn ? own : around.filter((s) => !isAhead(s));
  const far = isOwn ? [] : around.filter(isAhead);
  const aheadOf = (sale: number) => around.some((s) => s.id === sale && isAhead(s));
  for (const room of page.rooms) {
    const hit = saleOfRoom(house, room, near, far, page.translated, halls);
    const lane = laneIn(room.lane);
    if (!hit || out.some((v) => v.sale === hit.sale && v.lane === lane)) continue;
    // Gulf Cars Auction's room lists the first ones to come; the server knows those after them.
    const told = house === 'gc' ? laneNow(lanesNow(house, { id: hit.sale }, halls), lane) : null;
    const next = [...new Set([...listedIn(house, room, carsOfSale(hit.sale)), ...(told?.run === room.run ? told.next.map((n) => `${house}-${n}`) : [])])];
    const block: Block = { id: hit.car?.id ?? null, run: room.run, amount: room.amount, green: room.green, name: hit.car ? null : (room.name ?? ''), year: room.year, next };
    const at = { sale: hit.sale, lane, ahead: aheadOf(hit.sale) };
    out.push(page.translated ? { ...at, block: null, state: 'translated', pause: null } : { ...at, block, state: 'on', pause: room.pause ?? null });
  }
  // No car on any block: the room between two cars, or before its first; the one sale under way, if only one, else the next one.
  if (!page.rooms.length) {
    const one = near.length ? only(near) : far[0];
    if (one) out.push({ sale: one.id, lane: null, block: null, state: page.translated ? 'translated' : 'empty', pause: null, ahead: isAhead(one) });
  }
  return out;
}

/** A name as the room writes it, in capitals, made easier to read: "SUZUKI SWIFT" → "Suzuki Swift"; short words and
 *  those with digits stay as written ("BMW", "CLA 250"). */
const readable = (name: string) => name.replace(/\p{L}{4,}/gu, (w) => (w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));

// ---------------------------------------------------------------- the sale followed, kept until it is over

const FOLLOW_KEY = 'raynlens.follow';

/** The sale followed in the panel, kept across openings of the panel, and dropped once the sale is surely over. */
export function useFollowed(): [number | null, (sale: number | null) => void] {
  const now = useEvery(60_000);
  const [sale, setSale] = useState<number | null>(() => {
    const id = Number(localStorage.getItem(FOLLOW_KEY));
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const set = (id: number | null) => {
    setSale(id);
    try {
      if (id === null) localStorage.removeItem(FOLLOW_KEY);
      else localStorage.setItem(FOLLOW_KEY, String(id));
    } catch {
      // Storage refused: the sale stays followed as long as the panel is open.
    }
  };
  const hall = sale === null ? undefined : ALL_CARS.find((c) => c.hall?.id === sale)?.hall;
  const over = sale !== null && (!hall || hallOver(hall) <= now);
  useEffect(() => {
    if (over) set(null);
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  return [over ? null : sale, set];
}

// ---------------------------------------------------------------- the mark, kept per sale and lane

const MARK_KEY = 'raynlens.block';

type Marks = Record<string, string | null>;
const markKey = (sale: number, lane: string | null) => `${sale}${lane ?? ''}`;

function readMarks(): Marks {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MARK_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? (saved as Marks) : {};
  } catch {
    return {};
  }
}

function writeMark(key: string, id: string | null) {
  const marks = readMarks();
  if (id === null) delete marks[key];
  else marks[key] = id;
  try {
    localStorage.setItem(MARK_KEY, JSON.stringify(marks));
  } catch {
    // Storage full or refused: the mark lasts as long as the panel.
  }
}

/** The car selling, as the room says it; null when Raynlens does not have it: never another car of the same number or name. */
const carOfBlock = (cars: Car[], block: Block | null): Car | null => (block?.id ? (cars.find((c) => c.id === block.id) ?? null) : null);

/** The car on the block as the Raynlens server says it, from the room someone else has open: its amount comes with the car
 *  itself (Hall.bid), but for a car Raynlens does not have. Null while nobody follows the hall. */
const blockTold = (h: HallNow | null): Block | null =>
  h && !h.lost
    ? { id: blockId(h), run: h.run, amount: h.bid, green: h.green, name: h.id === null ? (otherName(h) ?? '') : null, year: h.year, next: h.next.map((n) => `${h.house}-${n}`) }
    : null;

// ---------------------------------------------------------------- the view

/** Where a lane of the sale stands, or the whole sale at a house that has one: the car on its block, as the room beside the panel
 *  says it, else someone else's, else as the reader marked it. */
interface Stand {
  lane: string | null;
  /** The cars that go to it, in their run order. */
  cars: Car[];
  /** Its live room open beside the panel, and what it says of the block. */
  room: Pick<RoomView, 'state' | 'pause'> | null;
  block: Block | null;
  /** The block as the first of the two rooms says it. */
  from: Block | null;
  pause: HallPause | null;
  /** The car a room says; a car it shows that Raynlens does not have, whose run number marks the order, without figures; the car
   *  selling, said or marked by the reader. */
  auto: Car | null;
  other: Block | null;
  current: Car | null;
  /** The amount on its own: from the room beside the panel, else from the one open at someone else's; and the hall's light. */
  told: number | null;
  green: boolean | null;
  follows: boolean;
  nowRun: number | null;
  standing: Standing;
}

function standOf(lane: string | null, cars: Car[], view: RoomView | null, block: Block | null, at: HallNow | null, mark: string | null | undefined, now: number): Stand {
  const room = view && { state: view.state, pause: view.pause };
  const from = block ?? blockTold(at);
  const auto = carOfBlock(cars, from);
  const other = from && !auto && from.run !== null ? from : null;
  const current = auto ?? (other ? null : (cars.find((c) => c.id === mark) ?? null));
  const told = auto ? (block ? block.amount : (auto.hall?.bid ?? null)) : null;
  const green = auto ? (block?.green ?? auto.hall?.green ?? null) : null;
  // The room's run number first: the page says where the sale is, whatever the run list read before it.
  const nowRun = auto ? (from?.run ?? runOf(auto)) : current ? runOf(current) : (other?.run ?? null);
  return {
    lane,
    cars,
    room,
    block,
    from,
    pause: room?.state === 'on' ? room.pause : pauseNow(at, now),
    auto,
    other,
    current,
    told,
    green,
    // That nobody has bid yet is told too (Gulf Cars Auction).
    follows: !!auto && (!!block || told !== null || hasNoBid(auto.house, { bid: null, start: auto.hall?.start ?? null, green })),
    nowRun,
    standing: standingOf(from, current, nowRun),
  };
}

/** The run order: every car, the good deals, the reader's followed cars, the cars that meet their criteria. */
type Show = 'all' | 'good' | 'mine' | 'crit';

export function SaleView({
  sale,
  rooms = [],
  block: shown = null,
  asking = false,
  sees,
  onClose,
}: {
  sale: number;
  /** The live room open beside the panel, for this sale: one for each lane it shows. */
  rooms?: RoomView[];
  /** The car on the block as the sale's own page says it. */
  block?: Block | null;
  /** The page beside the panel has not answered yet: it may be the sale's live room. */
  asking?: boolean;
  sees: Sees;
  onClose?: () => void;
}) {
  const { t, f, watched, criteria } = useApp();
  const halls = useHalls();
  const all = carsOfSale(sale);
  // As it starts, the panel goes from the time left to the car selling at once.
  const now = useEvery(Math.abs((all[0]?.hall?.at ?? 0) - Date.now()) < 60_000 ? 1_000 : 30_000);
  // « Mes critères » (none for a visitor): a tab of the run order once there are some.
  const withCrit = hasCriteria(criteria);
  const [marks, setMarks] = useState(readMarks);
  const [show, setShow] = useState<Show>('all');
  const [typed, setTyped] = useState<{ id: string; amount: number } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  // The lanes of the sale, by its cars, the room beside the panel and the ones open at someone else's; none at a house that has one.
  const told = all[0]?.hall ? lanesNow(all[0].house, all[0].hall, halls) : [];
  const lanes: Lane[] = lanesAt(
    all[0]?.house ?? 'mh',
    all.map((c) => c.hall!),
    [...told.map((l) => ({ lane: l.lane ?? null, run: l.run })), ...rooms.flatMap((r) => (r.block?.run != null ? [{ lane: r.lane, run: r.block.run }] : []))],
  );
  const several = lanes.length > 1;
  // Those that are over (HallNow.ended), unless the room beside the panel shows another car there: nothing is on their block any more.
  const ended = told.filter((l) => {
    const run = rooms.find((r) => r.lane === l.lane)?.block?.run ?? null;
    return several && l.ended && (run === null || run === l.run);
  });
  const stands = several
    ? lanes.map((l) => {
        const its = all.filter((c) => inLane(c.hall!, l));
        if (laneNow(ended, l.lane)) return standOf(l.lane, its, null, null, null, null, now);
        const view = rooms.find((r) => r.lane === l.lane) ?? null;
        return standOf(l.lane, its, view, view?.block ?? null, laneNow(told, l.lane), marks[markKey(sale, l.lane)], now);
      })
    : [standOf(null, all, rooms[0] ?? null, shown ?? rooms[0]?.block ?? null, told[0] ?? null, marks[markKey(sale, null)], now)];
  // The cars whose lane is not known yet: their place is on neither.
  const loose = several ? all.filter((c) => !lanes.some((l) => inLane(c.hall!, l))) : [];
  const open = stands.filter((x) => !laneNow(ended, x.lane));
  // The lane the reader picked; else the first one that sells, in the room beside the panel before any other.
  const stand = open.find((x) => picked !== null && x.lane === picked) ?? open.find((x) => x.block) ?? open.find((x) => x.from) ?? open[0] ?? stands[0]!;
  const { cars, room, block, from, pause, auto, other, current, green, follows, nowRun, standing } = stand;
  const at = current ? cars.indexOf(current) : -1;
  const move = (id: string | null, lane = stand.lane) => {
    const key = markKey(sale, lane);
    setMarks((m) => ({ ...m, [key]: id }));
    writeMark(key, id);
  };
  // The room's car is kept as the mark: should the room close, the reader goes on from it.
  const autos = stands.map((x) => x.auto?.id ?? '').join(' ');
  useEffect(() => {
    for (const x of stands) if (x.auto) move(x.auto.id, x.lane);
  }, [autos]); // eslint-disable-line react-hooks/exhaustive-deps

  // The run order scrolls on its own, the car selling near its top (the one before it in sight): the panel itself stays
  // on the car selling.
  const listRef = useRef<HTMLOListElement>(null);
  const ordered = nowRun === null ? cars : [...cars].sort((a, b) => standing.rank(a) - standing.rank(b));
  const anchor = current ?? (nowRun !== null ? ordered.find((c) => standing.ahead(c) !== null) : undefined);
  useEffect(() => {
    const list = listRef.current;
    const row = anchor ? list?.querySelector<HTMLElement>(`#xs-${CSS.escape(anchor.id)}`) : null;
    if (list && row) list.scrollTop = Math.max(0, row.offsetTop - 56);
  }, [anchor?.id, stand.lane, show, withCrit]); // eslint-disable-line react-hooks/exhaustive-deps

  const hall = all[0]?.hall;
  if (!hall) {
    return (
      <section className="xp-note" aria-labelledby="page-title">
        <h1 className="xp-h" id="page-title" tabIndex={-1}>
          {t('x.sTitle')}
        </h1>
        <p>{t('x.sNone')}</p>
        {onClose && (
          <button type="button" className="btn btn--line btn--sm" onClick={onClose}>
            {t('x.sClose')}
          </button>
        )}
      </section>
    );
  }

  const state = now < hall.at ? 'soon' : now < hallOver(hall) ? 'live' : 'over';
  // Its room is open, and its sale has not started.
  const waits = state === 'soon' && rooms.length > 0;
  // Its hour has come, but its house has not opened its room.
  const closed = state === 'live' && isShut(all[0]!.house, sale) && !stands.some((x) => x.from || x.block);
  // Criteria cleared while their tab is open: back to every car.
  const tab: Show = show === 'crit' && !withCrit ? 'all' : show;
  const inTab = (c: Car, of: Show) => (of === 'good' ? c.band === 'good' : of === 'mine' ? watched.has(c.id) : of === 'crit' ? withCrit && fitsCriteria(c, criteria) : true);
  const count = (of: Show) => ordered.filter((c) => inTab(c, of)).length + loose.filter((c) => inTab(c, of)).length;
  const rows = ordered.filter((c) => inTab(c, tab));
  const aside = loose.filter((c) => inTab(c, tab));
  const noRun = cars.filter(standing.unknown).length;
  const just = justPast(cars, standing, now);
  const house = all[0]!.house;

  return (
    <section className="xs" aria-labelledby="page-title">
      <header className="xs-hd">
        <div className="xs-hd__t">
          <h1 className="xp-h" id="page-title" tabIndex={-1}>
            {t('x.sTitle')}
          </h1>
          <p className="xp-sub num">
            {closed ? (
              t('cal.shut', { time: f.time(hall.at) })
            ) : state === 'live' && (now < hall.endsAt || stands.some((x) => x.from)) ? (
              <span className="xp-live">
                <i className="xp-dot" aria-hidden="true" />
                {hall.endSaid && now < hall.endsAt ? t('x.sLive', { start: f.time(hall.at), end: f.time(hall.endsAt) }) : t('hb.from', { time: f.time(hall.at) })}
              </span>
            ) : state === 'live' ? (
              // Past its end, with nobody in its room: it may still be running, or be over. No live mark.
              pastEndText(hall, t, f)
            ) : state === 'soon' ? (
              t('x.sSoon', { day: f.day(hall.at), time: f.time(hall.at) })
            ) : hall.endSaid ? (
              t('x.sOver', { day: f.day(hall.endsAt), time: f.time(hall.endsAt) })
            ) : (
              t('h.over')
            )}
            <span aria-hidden="true"> · </span>
            {t('x.sMeta', { n: hall.cars ?? all.length })}
          </p>
        </div>
        {onClose && (
          <button type="button" className="xs-close" onClick={onClose} aria-label={t('x.sClose')} title={t('x.sClose')}>
            <Icon name="close" size={18} />
          </button>
        )}
      </header>

      {/* The page may no longer follow the sale: said first, before anything read from it. */}
      {room?.state === 'translated' && (
        <p className="xs-how is-warn" role="note">
          {t('x.sTranslated')}
        </p>
      )}
      {waits && room?.state !== 'translated' && (
        <section className="xs-soon" aria-labelledby="xs-soon-t">
          <h2 className="lbl" id="xs-soon-t">
            {t('h.startsIn')}
          </h2>
          <Countdown endsAt={hall.at} />
          <p>{t(rooms.some((r) => r.block) ? 'x.sWaits' : 'x.sWaitsNone', { time: f.time(hall.at) })}</p>
        </section>
      )}
      {closed && <p className="xs-how">{t('hb.shutD', { time: f.time(hall.at) })}</p>}
      <Mine stands={stands} loose={loose} />
      {ended.map(({ lane, since }) => (
        <p key={lane} className="xs-how">
          {t('hb.laneOver', { lane: lane!.toUpperCase() })} {t('hb.laneOverD', { time: f.time(Date.parse(since)) })}
        </p>
      ))}
      {open.length > 1 && <LanePicks lanes={open.map((x) => pickOf(x, sees, waits))} on={stand.lane!} onPick={setPicked} />}
      {pause && <PauseNote pause={pause} />}

      {just && <Just car={just} />}
      {house === 'aq' && room?.state === 'on' && auto?.repairs?.unread && <SheetHint key={auto.id} />}
      {other ? (
        <Elsewhere block={other} house={house} paused={!!pause} waits={waits} />
      ) : current ? (
        <Selling
          car={current}
          run={auto ? (from?.run ?? null) : null}
          amount={follows ? stand.told : typed?.id === current.id ? typed.amount : null}
          onType={follows ? undefined : (amount) => setTyped(amount === null ? null : { id: current.id, amount })}
          green={green}
          sees={sees}
          auto={!!auto}
          paused={!!pause}
          waits={waits}
        />
      ) : waits || closed ? null : (
        <div className="xs-pick">
          <p>{t('x.sPick')}</p>
          {cars[0] && (
            <button type="button" className="btn btn--line btn--sm" onClick={() => move(cars[0]!.id)}>
              {t('x.sStart', { n: runOf(cars[0]) ?? 1 })}
            </button>
          )}
        </div>
      )}
      {current && !auto && (
        <div className="xs-nav">
          <button type="button" className="btn btn--line btn--sm" disabled={at <= 0} onClick={() => move(cars[at - 1]?.id ?? null)}>
            <Icon name="left" size={16} className="xs-flip" />
            {t('x.sPrev')}
          </button>
          <button type="button" className="btn btn--pri btn--sm" disabled={at >= cars.length - 1} onClick={() => move(cars[at + 1]?.id ?? null)}>
            {t('x.sNext')}
            <Icon name="right" size={16} className="xs-flip" />
          </button>
        </div>
      )}
      {/* No room beside the panel: the way to it, or to the reader's tab that has it. */}
      {state === 'live' && !closed && !rooms.length && !asking && <Join house={house} sale={sale} />}
      {!waits && !closed && (room?.state !== 'translated' || from) && (
        <p className="xs-how">
          {t(auto || other ? (block || follows || other?.amount != null ? 'x.sAuto' : 'x.sHall') : room?.state === 'empty' ? 'x.sRoomWait' : 'x.sManual', { house: houseShort(house, t) })}
        </p>
      )}

      <section className="xs-order" aria-labelledby="xs-order-t">
        <h2 className="xs-h" id="xs-order-t">
          {t('x.sOrder')}
          {stand.lane !== null && ` · ${t('hb.lane', { lane: stand.lane.toUpperCase() })}`}
        </h2>
        <div className={cx('seg xs-seg', withCrit && 'is-4')} role="group" aria-label={t('x.sOrder')}>
          {(
            [
              ['all', t('x.sAll')],
              ['good', t('x.sGood')],
              ['mine', t('x.sStarred')],
              ...(withCrit ? ([['crit', t('mine.title')]] as const) : []),
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setShow(key)}>
              {label} <span className="num">{count(key)}</span>
            </button>
          ))}
        </div>
        {rows.length || aside.length ? (
          <ol className="xs-rows" ref={listRef}>
            {rows.map((c) => (
              <Row key={c.id} car={c} current={c.id === current?.id} past={standing.past(c)} sees={sees} onPick={() => move(c.id)} />
            ))}
            {aside.length > 0 && <li className="xs-aside">{t('hb.laneNone')}</li>}
            {aside.map((c) => (
              <Row key={c.id} car={c} current={false} past={c.hall?.done != null} sees={sees} />
            ))}
          </ol>
        ) : (
          <p className="xp-sub">{t(tab === 'mine' ? 'x.sMineNone' : tab === 'crit' ? 'xc.saleNone' : 'pk.topNone')}</p>
        )}
        {noRun > 0 && tab === 'all' && <p className="xp-sub">{t('x.sNoRun', { n: noRun })}</p>}
      </section>
    </section>
  );
}

/** The live page open beside the panel, of a sale Raynlens has no car of: the car on each of its blocks all the same, as that page shows
 *  it, at what the server says it is worth (pageCars.ts). */
export function LiveAlone({ house, rooms, sees }: { house: House; rooms: Room[]; sees: Sees }) {
  const { t } = useApp();
  const carBy = useCarBy();
  const [picked, setPicked] = useState<string | null>(null);
  const now = Date.now();
  const stands = rooms.map((r) => {
    const car = r.lot === null ? null : (carBy(`${house}-${r.lot}`) ?? null);
    const lane = laneIn(r.lane);
    const block: Block = { id: car?.id ?? null, run: r.run, amount: r.amount, green: r.green, name: r.name, year: r.year };
    const view: RoomView = { sale: 0, lane, block, state: 'on', pause: r.pause ?? null, ahead: false };
    return standOf(lane, car ? [car] : [], view, block, null, null, now);
  });
  const stand = stands.find((x) => picked !== null && x.lane === picked) ?? stands[0]!;
  const { auto, other, block, pause } = stand;
  return (
    <section className="xs" aria-labelledby="page-title">
      <header className="xs-hd">
        <div className="xs-hd__t">
          <h1 className="xp-h" id="page-title" tabIndex={-1}>
            {t('x.sTitle')}
          </h1>
          <p className="xp-sub">
            <span className="xp-live">
              <i className="xp-dot" aria-hidden="true" />
              {t('x.sGoLive', { house: houseShort(house, t) })}
            </span>
          </p>
        </div>
      </header>
      {stands.length > 1 && <LanePicks lanes={stands.map((x) => pickOf(x, sees, false))} on={stand.lane ?? ''} onPick={setPicked} />}
      {pause && <PauseNote pause={pause} />}
      {other && <Elsewhere block={other} house={house} paused={!!pause} waits={false} />}
      {auto && <Selling car={auto} run={block?.run ?? null} amount={stand.told} green={block?.green ?? null} sees={sees} auto paused={!!pause} waits={false} />}
      <p className="xs-how">{t('x.sAuto')}</p>
    </section>
  );
}

/** The last of these cars seen on the block before the one there now, for as long as it can be said to have just come up. */
const justPast = (cars: Car[], standing: Standing, now: number): Car | null =>
  cars
    .filter((c) => standing.past(c) && c.hall?.up != null && now - (c.hall.done ?? c.hall.up) < JUST_MS)
    .reduce<Car | null>((last, c) => (last && last.hall!.up! >= c.hall!.up! ? last : c), null);

/** What became of a car once another one is on the block, a few seconds before the server has settled its turn too. */
const endOf = (car: Car, now = Date.now()) => resultOf(car, now) ?? (car.hall?.up != null ? turnResult(car.house, car.hall, car.hall.up, now) : null);

/** The last bid seen on a car whose turn is over, or that nobody bid; null when nobody saw it. */
function lastText(car: Car, t: T, f: Fmt): string | null {
  const bid = lastBidOf(car);
  return bid !== null ? f.aed(bid) : endOf(car)?.why === 'noBid' ? t('oc.noBid') : null;
}

/** Above the car on the block, the one that came up just before it: the last bid seen on it, and what became of it (lib/outcome.ts). */
function Just({ car }: { car: Car }) {
  const { t, f } = useApp();
  const is = endOf(car)?.is;
  return (
    <section className="xs-just" aria-labelledby="xs-just-t">
      <h2 className="lbl" id="xs-just-t">
        {t('oc.just')}
      </h2>
      <p className="xs-just__c num">
        <b>{car.name}</b> {[car.year, lastText(car, t, f)].filter((x) => x !== null).join(' · ')}
      </p>
      {is ? <VerdictTag car={car} end={is} max={false} /> : <small>{t(untoldKey(car, Date.now()))}</small>}
    </section>
  );
}

/** How long a car's sheet takes to be read and counted, when its room has it open. */
const SHEET_MS = 6_000;

/** Beside Al Qaryah's room, for a car on the block whose damage nobody has read: its sheet, which says it, is in the page only while its
 *  tab is open there. The reader opens it: the extension clicks nothing on a house's page. */
function SheetHint() {
  const { t } = useApp();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), SHEET_MS);
    return () => clearTimeout(id);
  }, []);
  return late ? (
    <p className="xs-how is-warn" role="note">
      {t('x.sSheet')}
    </p>
  ) : null;
}

/** Where the cars of a sale stand from the car on its block. */
interface Standing {
  /** How many cars until this one; null when it is not to come, or its place is not known. */
  ahead(c: Car): number | null;
  /** It came up already, or was withdrawn. */
  past(c: Car): boolean;
  /** Neither: its place is not known. */
  unknown(c: Car): boolean;
  /** Its place in the list: those past, the one on the block, those to come, then the others. */
  rank(c: Car): number;
}

/** By the room's own list of the cars to come when it is known, which leaves out those withdrawn; else by the run numbers,
 *  from the one on the block (`nowRun`). */
function standingOf(from: Block | null, current: Car | null, nowRun: number | null): Standing {
  const nth = new Map(from?.next?.map((id, i) => [id, i + 1]));
  const ahead = (c: Car): number | null => {
    const n = nth.get(c.id);
    const run = runOf(c);
    if (c.id === current?.id) return null;
    return n ?? (run !== null && nowRun !== null && run > nowRun && c.hall?.done == null ? run - nowRun : null);
  };
  const past = (c: Car): boolean => {
    const run = runOf(c);
    return c.id !== current?.id && ahead(c) === null && ((run !== null && nowRun !== null && run < nowRun) || c.hall?.done != null);
  };
  return {
    ahead,
    past,
    unknown: (c) => c.id !== current?.id && runOf(c) === null && ahead(c) === null && !past(c),
    rank: (c) => (c.id === current?.id ? 0 : past(c) ? (runOf(c) ?? 0) - 1e6 : (ahead(c) ?? 1e6)),
  };
}

/** What a lane's small card says. */
function pickOf({ lane, from, pause, other, current, told, follows, nowRun }: Stand, sees: Sees, waits: boolean): LanePick {
  const amount = follows ? told : (other?.amount ?? null);
  return {
    lane: lane!,
    run: nowRun,
    car: current && amount !== null && amount > 0 ? carAt(current, amount) : current,
    name: other?.name ? [other.year, readable(other.name)].filter(Boolean).join(' ') : null,
    amount,
    locked: !!current && !sees(current.id),
    state: waits ? 'soon' : pause ? 'paused' : from ? 'now' : 'last',
  };
}

/** The reader's own cars of the sale: the next one, counted from the car selling now on the lane it goes to (`nowRun`, that car's
 *  run number, whether Raynlens has it or not). */
function Mine({ stands, loose }: { stands: Stand[]; loose: Car[] }) {
  const { t, watched } = useApp();
  const own = stands.map((x) => ({ ...x, mine: x.cars.filter((c) => watched.has(c.id)).sort((a, b) => x.standing.rank(a) - x.standing.rank(b)) }));
  const aside = loose.filter((c) => watched.has(c.id));
  const count = own.reduce((n, x) => n + x.mine.length, 0) + aside.length;
  if (!count) return <p className="xs-mine">{t('x.sMineNone')}</p>;
  const on = own.find((x) => x.current && watched.has(x.current.id));
  // The soonest one of any lane; else, where nothing says how far a lane is, the first by its run number.
  const soon = own
    .flatMap((x) => {
      const car = x.nowRun === null ? undefined : x.mine.find((c) => x.standing.ahead(c) !== null);
      return car ? [{ car, n: x.standing.ahead(car)!, run: runOf(car) ?? x.nowRun! + x.standing.ahead(car)! }] : [];
    })
    .sort((a, b) => a.n - b.n)[0];
  const later = [...own.flatMap((x) => (x.nowRun === null ? x.mine.filter((c) => !x.standing.past(c)) : [])), ...aside.filter((c) => c.hall?.done == null)]
    .filter((c) => runOf(c) !== null)
    .sort((a, b) => runOf(a)! - runOf(b)!)[0];
  const noRun = own.reduce((n, x) => n + x.mine.filter(x.standing.unknown).length, 0);
  let text: string;
  if (on) text = t('x.sMineNow', { run: runOf(on.current!) ?? on.nowRun ?? '–', name: on.current!.name });
  else if (soon) text = t(soon.n === 1 ? 'x.sNextAfter' : 'x.sNextIn', { n: soon.n, run: soon.run, name: soon.car.name });
  else if (later) text = t('x.sNextAt', { run: runOf(later) ?? '–', name: later.name });
  else text = t(noRun === count ? 'x.sMineNoRunAll' : 'x.sMineDone');
  return (
    <p className={cx('xs-mine', (on || soon || later) && 'is-on')} role="status">
      <Icon name="star" size={16} filled />
      <span>
        {text}
        {noRun > 0 && noRun < count && <small> {t('x.sMineNoRun', { n: noRun })}</small>}
      </span>
    </p>
  );
}

/**
 * The car selling now, as the site's live card shows the lot closing (screens/Run.tsx): its verdict at the amount bid; the
 * amount, as the room says it or as the reader types it (`onType`, when no room says it); whether that bid wins the car
 * (`green`: the hall's light, null when it is not known); what the car costs in all
 * at it and the profit it leaves; where the amount stands against the max bid; the three figures the verdict rests on;
 * its repairs one by one; the cars for sale it is compared with. With no amount yet, the cost and the profit at the max
 * bid. Locked, nothing moves with a typed amount but the amount itself: the verdict is the one before the sale, and no
 * figure turns at the max bid.
 */
function Selling({
  car,
  run: shownRun,
  amount,
  onType,
  green,
  sees,
  auto,
  paused,
  waits,
}: {
  car: Car;
  /** The run number the room shows, when it does. */
  run?: number | null;
  amount: number | null;
  onType?: (amount: number | null) => void;
  green: boolean | null;
  sees: Sees;
  auto: boolean;
  /** The hall takes a break. */
  paused: boolean;
  /** It is on the block, but its sale has not started. */
  waits: boolean;
}) {
  const { t, f } = useApp();
  // Its value at the amount bid: a car with no price before the sale gets it at the first amount (carAt), and until then
  // shows the highest bid to make.
  const v = amount !== null && amount > 0 ? carAt(car, amount) : isNoBid(car) ? atMaxBid(car) : car;
  const max = stopAt(v);
  const locked = hasAnalysis(car) && !sees(car.id);
  const run = shownRun ?? runOf(car);
  const over = max !== null && !locked && amount !== null && amount > max;
  // Nobody has bid: the amount, or where the room gives none, the price the car is known to open at.
  const start = car.hall?.start ?? null;
  const unbid = hasNoBid(car.house, { bid: amount, start, green });
  const shown = amount ?? (unbid ? start : null);
  return (
    <Locked on={locked}>
      <article className={cx('rnow is-bare xs-sell', paused && 'is-paused', over && 'is-over')} aria-labelledby="xs-sell-t" aria-live={auto ? 'polite' : undefined}>
        <div className="rnow__car">
          <p className="rnow__k">
            <span className="rnow__dot" aria-hidden="true" />
            {t(waits ? 'x.sFirst' : paused ? 'hb.paused' : 'x.sBlock')}
          </p>
          <div className="xs-sell__hd">
            <span className="xs-sell__run num">{run ?? '–'}</span>
            <h2 className="rnow__name" id="xs-sell-t">
              {car.name}
              {car.year !== null && <span className="rnow__yr num"> {car.year}</span>}
            </h2>
          </div>
          {(car.km !== null || car.specs) && (
            <p className="rnow__specs">
              {car.km !== null && <span className="num">{f.km(car.km)}</span>}
              <SpecsTag specs={car.specs} />
            </p>
          )}
          {/* Locked, the verdict before the sale: verdicts at typed amounts would trace the max bid. */}
          <LiveBand car={amount !== null && !locked ? v : car} />
          <HouseLink car={car} onGo={openPage} className="rnow__see" />
        </div>
        <div className="rnow__main">
          {onType ? (
            <Amount car={car} amount={amount} onType={onType} />
          ) : (
            (shown !== null || unbid) && (
              <div className="rnow__fig">
                <p className="lbl">{t(amount !== null ? 'x.sNow' : shown !== null ? 'h.start' : 'h.noStart')}</p>
                <p className="rnow__bid num">{shown !== null ? <BidNow key={car.id} amount={shown} /> : <b className="muted">—</b>}</p>
                {unbid && <p className="rnow__n">{t(nobodyKey(shown, false))}</p>}
              </div>
            )
          )}
          {!waits && <HallLight house={car.house} green={green} at={car.hall?.greenBid ?? null} last={green ? null : expectsNow(car, Date.now(), amount)} />}
          {(amount !== null || max !== null) && <LivePay car={v} atMax={amount === null} />}
          {(isValued(v) || isUsual(v)) && amount !== null && <LiveGauge car={v} />}
          <LiveTiles car={v} />
        </div>
        <LiveDetail car={car} />
      </article>
    </Locked>
  );
}

/** On the room's block, a car Raynlens does not have: its run number, its name and year as the room writes them, the
 *  amount bid, the light; it has no forecast. */
function Elsewhere({ block, house, paused, waits }: { block: Block; house: House; paused: boolean; waits: boolean }) {
  const { t } = useApp();
  return (
    <article className={cx('rnow is-bare xs-sell', paused && 'is-paused')} aria-labelledby="xs-sell-t" aria-live="polite">
      <div className="rnow__car">
        <p className="rnow__k">
          <span className="rnow__dot" aria-hidden="true" />
          {t(waits ? 'x.sFirst' : paused ? 'hb.paused' : 'x.sBlock')}
        </p>
        <div className="xs-sell__hd">
          <span className="xs-sell__run num">{block.run ?? '–'}</span>
          <h2 className="rnow__name" id="xs-sell-t">
            {readable(block.name || t('hb.car', { n: block.run ?? '–' }))}
            {block.year != null && <span className="rnow__yr num"> {block.year}</span>}
          </h2>
        </div>
        <BandChip band="none" />
      </div>
      <div className="rnow__main">
        {block.amount !== null && (
          <div className="rnow__fig">
            <p className="lbl">{t('x.sNow')}</p>
            <p className="rnow__bid num">
              <BidNow key={block.run} amount={block.amount} />
            </p>
            {isOpening(house, block.amount, null) && <p className="rnow__n">{t('hb.noBidYet')}</p>}
          </div>
        )}
        {!waits && <HallLight house={house} green={block.green ?? null} />}
      </div>
    </article>
  );
}

/** The bid as the reader hears or sees it, typed or raised a step at a time. */
function Amount({ car, amount, onType }: { car: Car; amount: number | null; onType: (amount: number | null) => void }) {
  const { t, f } = useApp();
  const from = amount ?? car.bid;
  // The currency as the language writes it beside an amount: AED, درهم.
  const unit = f.aed(0).replace(/[0-9]/g, '').trim();
  return (
    <div className="xs-amt">
      <label className="lbl" htmlFor="xs-amt">
        {t('x.sNow')}
      </label>
      <div className="xs-amt__row">
        <button
          type="button"
          className="btn btn--line btn--sm"
          disabled={amount === null || amount <= 0}
          onClick={() => onType(Math.max(0, from - car.step))}
          aria-label={t('x.sDown', { aed: f.aed(car.step) })}
        >
          <Icon name="minus" size={16} />
        </button>
        <span className="xs-amt__box">
          <input
            id="xs-amt"
            className="xs-amt__in num"
            inputMode="numeric"
            autoComplete="off"
            placeholder={f.num(car.bid)}
            value={amount === null ? '' : f.num(amount)}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              onType(digits ? Number(digits) : null);
            }}
            aria-describedby="xs-amt-d"
          />
          <span className="xs-amt__unit" aria-hidden="true">
            {unit}
          </span>
        </span>
        <button type="button" className="btn btn--line btn--sm" onClick={() => onType(from + car.step)} aria-label={t('x.sUp', { aed: f.aed(car.step) })}>
          <Icon name="plus" size={16} />
        </button>
        {amount !== null && (
          <button type="button" className="xs-amt__x" onClick={() => onType(null)} aria-label={t('x.sClear')} title={t('x.sClear')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
      <p className="xs-amt__d" id="xs-amt-d">
        {t('x.sAmountHint')}
      </p>
    </div>
  );
}

/** Without `onPick`, a car whose lane is not known yet: the mark of no lane can go to it. */
function Row({ car, current, past, sees, onPick }: { car: Car; current: boolean; past: boolean; sees: Sees; onPick?(): void }) {
  const { t, f, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  const run = runOf(car);
  return (
    <li id={`xs-${car.id}`} className={cx('xs-row', current && 'is-cur', past && 'is-past')}>
      <Locked on={hasAnalysis(car) && !sees(car.id)}>
        <button type="button" className="xs-row__pick" onClick={onPick} disabled={!onPick} aria-current={current ? 'true' : undefined}>
          <span className="xs-row__run num">{run ?? '–'}</span>
          <span className="xs-row__main">
            <b>{car.name}</b>
            <small className="num">
              {[car.year, past ? (lastText(car, t, f) ?? t('x.sPast')) : null, current ? t('x.sBlock') : null].filter((x) => x !== null).join(' · ')}
            </small>
          </span>
          <VerdictTag car={car} end={past ? endOf(car)?.is : null} />
        </button>
      </Locked>
      <button
        type="button"
        className={cx('xs-row__star', on && 'is-on')}
        aria-pressed={on}
        aria-label={t(on ? 'x.sUnstar' : 'x.sStar', { name: car.name })}
        onClick={() => toggleWatch(car.id)}
      >
        <Icon name="star" size={18} filled={on} />
      </button>
    </li>
  );
}

/** The way to the live room of a house's sale under way: the reader's tab that has it open, else a new one. */
function Join({ house, sale, car, main }: { house: House; sale: number; car?: Car; main?: boolean }) {
  return <JoinHall house={house} sale={sale} cars={carsOfSale(sale)} car={car} main={main} onGo={(lane) => void openRoom(house as LiveHouse, `${house}-${sale}`, lane)} />;
}

/** On a page of a house of live sales, while one is under way or about to start (that of `car`, when given): the way to follow it
 *  in the panel, and once it is under way, first of all the way to its live room. */
export function SaleEntry({ house, car }: { house: House; car?: Car }) {
  const { t, f } = useApp();
  const follow = useContext(FollowSale);
  useHalls();
  const now = useEvery(15_000);
  const sale = salesAround(house, now, SOON_MS).find((s) => !car?.hall || s.id === car.hall.id);
  if (!sale) return null;
  // Its hour may have come, but not the opening of its room.
  const closed = sale.at <= now && isShut(house, sale.id);
  const live = sale.at <= now && !closed;
  return (
    <section className="xs-go" aria-labelledby="xs-go-t">
      <h2 className="xs-go__t" id="xs-go-t">
        {live && now < sale.endsAt ? (
          <span className="xp-live">
            <i className="xp-dot" aria-hidden="true" />
            {t('x.sGoLive', { house: houseShort(house, t) })}
          </span>
        ) : live ? (
          pastEndText(sale, t, f)
        ) : closed ? (
          t('x.sGoShut', { house: houseShort(house, t), time: f.time(sale.at) })
        ) : (
          t('x.sGoSoon', { house: houseShort(house, t), time: f.time(sale.at) })
        )}
      </h2>
      {live && <Join house={house} sale={sale.id} car={car} main />}
      <p>{t('x.sGoText', { n: sale.cars })}</p>
      <button type="button" className={cx('btn btn--sm', live ? 'btn--line' : 'btn--pri')} onClick={() => follow(sale.id)}>
        {t('x.sFollow')}
      </button>
    </section>
  );
}
