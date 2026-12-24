// A sale in the hall (Marhaba's, Al Qaryah's), followed in the side panel: its cars in their run order, each with its max
// bid and what it costs in all; the car selling now marked; the reader's own cars counted down. With the house's live room
// open, the mark and the amount follow the room on their own (Block): the car on its block, matched to the one Raynlens has, or
// to none (lib/block.ts). With the room open at someone else's only, both follow it all the same,
// through the Raynlens server (lib/hall-now.ts). Else the reader moves the mark, a tap on the car selling or a car at a time,
// and types the amount. The mark is kept per sale, so that the panel can be closed and opened again.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { cx, useApp } from '../../lib/app';
import { carOnBlock } from '../../lib/block';
import { fitsCriteria, hasCriteria } from '../../lib/criteria';
import { ALL_CARS, atMaxBid, carAt, expectsNow, hallOver, hasAnalysis, isNoBid, isOpening, isUsual, isValued, stopAt, type Car, type Hall } from '../../lib/data';
import { blockId, hallNow, pauseNow, useHalls, type HallNow, type HallPause } from '../../lib/halls';
import { houseShort, pastEndText } from '../../lib/house';
import type { House } from '../../lib/snapshot';
import { useEvery } from '../../lib/time';
import { BidNow, Icon, SpecsTag, VerdictTag } from '../../components/bits';
import { Locked } from '../../components/lock';
import { HallLight } from '../../screens/HallLight';
import { PauseNote } from '../../screens/HallPause';
import { LiveBand, LiveDetail, LiveGauge, LivePay, LiveTiles } from '../../screens/Run';
import type { Block } from '../messages';
import type { Room } from '../room';

/** Whether the figures of a car show to the reader (their plan, the example, the free analysis's car). */
export type Sees = (id: string) => boolean;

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

/** A house's sales in the hall under way at `now` (past their announced end too, while they may run on) or starting within
 *  `within` ms, soonest first: number, start, end, and cars (as the sale's page counts them, else those Raynlens has). */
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

/** How long before its announced start a sale's room may open. */
const ROOM_EARLY_MS = 3_600_000;

/**
 * The sale a room is selling, and the car on its block when Raynlens has it (lib/block.ts), by the same rule as the server's
 * (server/src/halls.ts), which may know the car's number from another reader's room (`halls`). Among the house's sales under
 * way: the one with the car of the room's own number; else the one of the cars the room lists next; else the one with the car
 * it names. For a car Raynlens does not have, the one sale under way of the room's branch (or of a branch not known): only if
 * there is one. Never a room in another currency than the dirham. A translated page's names are not the room's: its branch is
 * not compared.
 */
export function saleOfRoom(house: House, room: Room, now: number, translated: boolean, halls: ReadonlyMap<string, HallNow>): { sale: number; car: Car | null } | null {
  const { run } = room;
  if (room.aed === false || run === null) return null;
  const sales = salesAround(house, now, ROOM_EARLY_MS).map((s) => {
    const cars = carsOfSale(s.id);
    const told = hallNow(house, s, halls);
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
      { ...room, run, lot: room.lot ?? (told?.run === run ? told.id : null) },
    );
    return { sale: s.id, cars, car };
  });
  const next = new Set(room.next.map((n) => `${house}-${n}`));
  const its = sales.find((s) => s.car && numberOf(s.car) === room.lot) ?? only(sales.filter((s) => s.cars.some((c) => next.has(c.id))));
  if (its) return its;
  const named = sales.filter((s) => s.car);
  if (named.length) return only(named) ?? null;
  const branch = translated ? '' : bare(room.branch);
  const here = only(
    sales.filter((s) => {
      const b = bare(s.cars[0]?.hall?.branch);
      return !branch || !b || b === branch;
    }),
  );
  return here ? { sale: here.sale, car: null } : null;
}

/** What the live room open beside the panel says of a sale: the car on its block and the amount ('on'); nothing to trust
 *  while the browser translates the page ('translated'); no car on its block ('empty'). */
export type RoomState = 'on' | 'translated' | 'empty';
export interface RoomView {
  sale: number;
  block: Block | null;
  state: RoomState;
  pause: HallPause | null;
}

/** Each sale of the live room open beside the panel, as Raynlens follows it; `halls`: what the server says of each. */
export function roomViews(house: House, page: { rooms: Room[]; translated: boolean }, now: number, halls: ReadonlyMap<string, HallNow>): RoomView[] {
  const out: RoomView[] = [];
  for (const room of page.rooms) {
    const hit = saleOfRoom(house, room, now, page.translated, halls);
    if (!hit || out.some((v) => v.sale === hit.sale)) continue;
    const next = room.next.map((n) => `${house}-${n}`);
    const block: Block = { id: hit.car?.id ?? null, run: room.run, amount: room.amount, green: room.green, name: hit.car ? null : (room.name ?? ''), year: room.year, next };
    out.push(page.translated ? { sale: hit.sale, block: null, state: 'translated', pause: null } : { sale: hit.sale, block, state: 'on', pause: room.pause ?? null });
  }
  // No car on any block: the room between two cars, or before its first; the one sale under way, if only one.
  if (!page.rooms.length) {
    const live = salesAround(house, now, ROOM_EARLY_MS);
    if (live.length === 1) out.push({ sale: live[0]!.id, block: null, state: page.translated ? 'translated' : 'empty', pause: null });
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

// ---------------------------------------------------------------- the mark, kept per sale

const MARK_KEY = 'raynlens.block';

function readMarks(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MARK_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? (saved as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeMark(sale: number, id: string | null) {
  const marks = readMarks();
  if (id === null) delete marks[sale];
  else marks[sale] = id;
  try {
    localStorage.setItem(MARK_KEY, JSON.stringify(marks));
  } catch {
    // Storage full or refused: the mark lasts as long as the panel.
  }
}

/** The car selling, as the room says it; null when Raynlens does not have it: never another car of the same number or name. */
const carOfBlock = (cars: Car[], block: Block | null): Car | null => (block?.id ? (cars.find((c) => c.id === block.id) ?? null) : null);

/** The car on the block as the Raynlens server says it, from the room someone else has open: its amount comes with the car
 *  itself (Hall.bid), but for a car Raynlens does not have, of which it gives the make at most. Null while nobody follows the
 *  hall. */
const blockTold = (h: HallNow | null): Block | null =>
  h && !h.lost
    ? { id: blockId(h), run: h.run, amount: h.bid, green: h.green, name: h.id === null ? (h.make ?? '') : null, year: h.year, next: h.next.map((n) => `${h.house}-${n}`) }
    : null;

// ---------------------------------------------------------------- the view

/** The run order: every car, the good deals, the reader's followed cars, the cars that meet their criteria. */
type Show = 'all' | 'good' | 'mine' | 'crit';

export function SaleView({
  sale,
  block,
  room,
  sees,
  onClose,
}: {
  sale: number;
  block: Block | null;
  /** The live room open beside the panel, for this sale. */
  room?: Pick<RoomView, 'state' | 'pause'>;
  sees: Sees;
  onClose?: () => void;
}) {
  const { t, f, watched, criteria } = useApp();
  const now = useEvery(30_000);
  const halls = useHalls();
  const cars = carsOfSale(sale);
  // « Mes critères » (none for a visitor): a tab of the run order once there are some.
  const withCrit = hasCriteria(criteria);
  const [manual, setManual] = useState<string | null>(() => readMarks()[sale] ?? null);
  const [show, setShow] = useState<Show>('all');
  const [typed, setTyped] = useState<{ id: string; amount: number } | null>(null);
  useEffect(() => setManual(readMarks()[sale] ?? null), [sale]);

  // The room open beside the panel first; else the one open at someone else's.
  const hallAt = cars[0]?.hall ? hallNow(cars[0].house, cars[0].hall, halls) : null;
  const from = block ?? blockTold(hallAt);
  const pause = room?.state === 'on' ? room.pause : pauseNow(hallAt, now);
  const auto = carOfBlock(cars, from);
  // A car the room shows that Raynlens does not have: its run number marks the order, without figures.
  const other = from && !auto && from.run !== null ? from : null;
  const current = auto ?? (other ? null : (cars.find((c) => c.id === manual) ?? null));
  // The amount on its own: from the room beside the panel, else from the one open at someone else's.
  const told = auto ? (block ? block.amount : (auto.hall?.bid ?? null)) : null;
  const follows = !!auto && (!!block || told !== null);
  // The room's run number first: the page says where the sale is, whatever the run list read before it.
  const nowRun = auto ? (from?.run ?? runOf(auto)) : current ? runOf(current) : (other?.run ?? null);
  const standing = standingOf(from, current, nowRun);
  const at = current ? cars.indexOf(current) : -1;
  const move = (id: string | null) => {
    setManual(id);
    writeMark(sale, id);
  };
  // The room's car is kept as the mark: should the room close, the reader goes on from it.
  useEffect(() => {
    if (auto) move(auto.id);
  }, [auto?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The run order scrolls on its own, the car selling near its top (the one before it in sight): the panel itself stays
  // on the car selling.
  const listRef = useRef<HTMLOListElement>(null);
  const ordered = nowRun === null ? cars : [...cars].sort((a, b) => standing.rank(a) - standing.rank(b));
  const anchor = current ?? (nowRun !== null ? ordered.find((c) => standing.ahead(c) !== null) : undefined);
  useEffect(() => {
    const list = listRef.current;
    const row = anchor ? list?.querySelector<HTMLElement>(`#xs-${CSS.escape(anchor.id)}`) : null;
    if (list && row) list.scrollTop = Math.max(0, row.offsetTop - 56);
  }, [anchor?.id, show, withCrit]); // eslint-disable-line react-hooks/exhaustive-deps

  const hall = cars[0]?.hall;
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
  const good = ordered.filter((c) => c.band === 'good');
  const mine = ordered.filter((c) => watched.has(c.id));
  const fit = withCrit ? ordered.filter((c) => fitsCriteria(c, criteria)) : [];
  // Criteria cleared while their tab is open: back to every car.
  const shown: Show = show === 'crit' && !withCrit ? 'all' : show;
  const rows = shown === 'good' ? good : shown === 'mine' ? mine : shown === 'crit' ? fit : ordered;
  const noRun = cars.filter(standing.unknown).length;

  return (
    <section className="xs" aria-labelledby="page-title">
      <header className="xs-hd">
        <div className="xs-hd__t">
          <h1 className="xp-h" id="page-title" tabIndex={-1}>
            {t('x.sTitle')}
          </h1>
          <p className="xp-sub num">
            {state === 'live' && (now < hall.endsAt || from) ? (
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
            {t('x.sMeta', { n: hall.cars ?? cars.length })}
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
      {pause && <PauseNote pause={pause} />}
      <Mine cars={ordered} current={current} nowRun={nowRun} standing={standing} />

      {other ? (
        <Elsewhere block={other} paused={!!pause} />
      ) : current ? (
        <Selling
          car={current}
          run={auto ? (from?.run ?? null) : null}
          amount={follows ? told : typed?.id === current.id ? typed.amount : null}
          onType={follows ? undefined : (amount) => setTyped(amount === null ? null : { id: current.id, amount })}
          green={auto ? (block?.green ?? auto.hall?.green ?? null) : null}
          sees={sees}
          auto={!!auto}
          paused={!!pause}
        />
      ) : (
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
      {(room?.state !== 'translated' || from) && (
        <p className="xs-how">
          {t(auto || other ? (block || follows || other?.amount != null ? 'x.sAuto' : 'x.sHall') : room?.state === 'empty' ? 'x.sRoomWait' : 'x.sManual', { house: houseShort(cars[0]!.house, t) })}
        </p>
      )}

      <section className="xs-order" aria-labelledby="xs-order-t">
        <h2 className="xs-h" id="xs-order-t">
          {t('x.sOrder')}
        </h2>
        <div className={cx('seg xs-seg', withCrit && 'is-4')} role="group" aria-label={t('x.sOrder')}>
          {(
            [
              ['all', t('x.sAll'), cars.length],
              ['good', t('x.sGood'), good.length],
              ['mine', t('x.sStarred'), mine.length],
              ...(withCrit ? ([['crit', t('mine.title'), fit.length]] as const) : []),
            ] as const
          ).map(([key, label, n]) => (
            <button key={key} type="button" aria-pressed={shown === key} onClick={() => setShow(key)}>
              {label} <span className="num">{n}</span>
            </button>
          ))}
        </div>
        {rows.length ? (
          <ol className="xs-rows" ref={listRef}>
            {rows.map((c) => (
              <Row key={c.id} car={c} current={c.id === current?.id} past={standing.past(c)} sees={sees} onPick={() => move(c.id)} />
            ))}
          </ol>
        ) : (
          <p className="xp-sub">{t(shown === 'mine' ? 'x.sMineNone' : shown === 'crit' ? 'xc.saleNone' : 'pk.topNone')}</p>
        )}
        {noRun > 0 && shown === 'all' && <p className="xp-sub">{t('x.sNoRun', { n: noRun })}</p>}
      </section>
    </section>
  );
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

/** The reader's own cars of the sale: the next one, counted from the car selling now (`nowRun`, its run number, whether
 *  Raynlens has the car or not). */
function Mine({ cars, current, nowRun, standing }: { cars: Car[]; current: Car | null; nowRun: number | null; standing: Standing }) {
  const { t, watched } = useApp();
  const mine = cars.filter((c) => watched.has(c.id));
  const now = nowRun;
  if (!mine.length) return <p className="xs-mine">{t('x.sMineNone')}</p>;
  const selling = current && watched.has(current.id) ? current : null;
  const next = mine.find((c) => c !== selling && (now === null ? runOf(c) !== null && !standing.past(c) : standing.ahead(c) !== null));
  const n = next && standing.ahead(next);
  const run = next && (runOf(next) ?? (n && now !== null ? now + n : '–'));
  const noRun = mine.filter(standing.unknown).length;
  let text: string;
  if (selling) text = t('x.sMineNow', { run: runOf(selling) ?? now ?? '–', name: selling.name });
  else if (!next) text = t(noRun === mine.length ? 'x.sMineNoRunAll' : 'x.sMineDone');
  else if (!n) text = t('x.sNextAt', { run: run ?? '–', name: next.name });
  else text = t(n === 1 ? 'x.sNextAfter' : 'x.sNextIn', { n, run: run ?? '–', name: next.name });
  return (
    <p className={cx('xs-mine', (selling || next) && 'is-on')} role="status">
      <Icon name="star" size={16} filled />
      <span>
        {text}
        {noRun > 0 && noRun < mine.length && <small> {t('x.sMineNoRun', { n: noRun })}</small>}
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
}) {
  const { t, f } = useApp();
  // Its value at the amount bid: a car with no price before the sale gets it at the first amount (carAt), and until then
  // shows the highest bid to make.
  const v = amount !== null && amount > 0 ? carAt(car, amount) : isNoBid(car) ? atMaxBid(car) : car;
  const max = stopAt(v);
  const locked = !sees(car.id);
  const run = shownRun ?? runOf(car);
  const over = max !== null && !locked && amount !== null && amount > max;
  return (
    <Locked on={locked}>
      <article className={cx('rnow is-bare xs-sell', paused && 'is-paused', over && 'is-over')} aria-labelledby="xs-sell-t" aria-live={auto ? 'polite' : undefined}>
        <div className="rnow__car">
          <p className="rnow__k">
            <span className="rnow__dot" aria-hidden="true" />
            {t(paused ? 'hb.paused' : 'x.sBlock')}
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
        </div>
        <div className="rnow__main">
          {onType ? (
            <Amount car={car} amount={amount} onType={onType} />
          ) : (
            amount !== null && (
              <div className="rnow__fig">
                <p className="lbl">{t('x.sNow')}</p>
                <p className="rnow__bid num">
                  <BidNow key={car.id} amount={amount} />
                </p>
                {isOpening(car.house, amount) && <p className="rnow__n">{t('hb.noBidYet')}</p>}
              </div>
            )
          )}
          <HallLight green={green} at={car.hall?.greenBid ?? null} last={green ? null : expectsNow(car, Date.now(), amount)} />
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
 *  amount bid; no max bid, no total cost. */
function Elsewhere({ block, paused }: { block: Block; paused: boolean }) {
  const { t } = useApp();
  return (
    <article className={cx('rnow is-bare xs-sell', paused && 'is-paused')} aria-labelledby="xs-sell-t" aria-live="polite">
      <div className="rnow__car">
        <p className="rnow__k">
          <span className="rnow__dot" aria-hidden="true" />
          {t(paused ? 'hb.paused' : 'x.sBlock')}
        </p>
        <div className="xs-sell__hd">
          <span className="xs-sell__run num">{block.run ?? '–'}</span>
          <h2 className="rnow__name" id="xs-sell-t">
            {readable(block.name || t('hb.car', { n: block.run ?? '–' }))}
            {block.year != null && <span className="rnow__yr num"> {block.year}</span>}
          </h2>
        </div>
      </div>
      <div className="rnow__main">
        {block.amount !== null && (
          <div className="rnow__fig">
            <p className="lbl">{t('x.sNow')}</p>
            <p className="rnow__bid num">
              <BidNow key={block.run} amount={block.amount} />
            </p>
          </div>
        )}
        <HallLight green={block.green ?? null} />
        <p className="xs-sell__none">{t('x.sGhost')}</p>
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

function Row({ car, current, past, sees, onPick }: { car: Car; current: boolean; past: boolean; sees: Sees; onPick(): void }) {
  const { t, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  const run = runOf(car);
  return (
    <li id={`xs-${car.id}`} className={cx('xs-row', current && 'is-cur', past && 'is-past')}>
      <Locked on={hasAnalysis(car) && !sees(car.id)}>
        <button type="button" className="xs-row__pick" onClick={onPick} aria-current={current ? 'true' : undefined}>
          <span className="xs-row__run num">{run ?? '–'}</span>
          <span className="xs-row__main">
            <b>{car.name}</b>
            <small className="num">
              {[car.year, past ? t('x.sPast') : null, current ? t('x.sBlock') : null].filter((x) => x !== null).join(' · ')}
            </small>
          </span>
          <VerdictTag car={car} />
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

/** On a page of a house that sells in its hall, while a sale is under way or about to start (that of `hall`, given a car's):
 *  the way to follow it in the panel. */
export function SaleEntry({ house, hall }: { house: House; hall?: Hall }) {
  const { t, f } = useApp();
  const follow = useContext(FollowSale);
  const now = useEvery(60_000);
  const sale = salesAround(house, now, SOON_MS).find((s) => !hall || s.id === hall.id);
  if (!sale) return null;
  const live = sale.at <= now;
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
        ) : (
          t('x.sGoSoon', { house: houseShort(house, t), time: f.time(sale.at) })
        )}
      </h2>
      <p>{t('x.sGoText', { n: sale.cars })}</p>
      <button type="button" className="btn btn--pri btn--sm" onClick={() => follow(sale.id)}>
        {t('x.sFollow')}
      </button>
    </section>
  );
}
