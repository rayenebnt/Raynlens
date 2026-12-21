// A live sale of Marhaba, followed in the side panel: its cars in their run order, each with its max bid and what it
// costs in all; the car selling now marked; the reader's own cars counted down. With Marhaba's live room open, the mark
// and the amount follow the room on their own (Block): the room's run number and the car it names, matched to the sale
// and to the car Raynlens has at that number. Else the reader moves the mark, a tap on the car selling or a car at a
// time. It is kept per sale, so that the panel can be closed and opened again.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { cx, useApp } from '../../lib/app';
import { fitsCriteria, hasCriteria } from '../../lib/criteria';
import { ALL_CARS, basisOf, carAt, fixesOf, hallOver, heavyOf, isValued, repairsSay, type Car, type Hall } from '../../lib/data';
import { spellingsOf } from '../../lib/makes';
import { outlayAt, profitAt } from '../../lib/money';
import { useEvery } from '../../lib/time';
import { Icon, VerdictTag } from '../../components/bits';
import { Hide, Locked, Tpl } from '../../components/lock';
import { heavyWords } from '../../screens/car/parts';
import { RepairList } from '../../screens/car/sum';
import type { Block, Room } from '../messages';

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
  cars: number;
}

/** The Marhaba sales under way at `now` (past their announced end too, while they may run on) or starting within
 *  `within` ms, soonest first: number, start, end, and cars (as the sale's page counts them, else those Raynlens has). */
function salesAround(now: number, within: number): Around[] {
  const sales = new Map<number, Around & { had: number }>();
  for (const c of ALL_CARS) {
    const h = c.hall;
    if (!h || hallOver(h) <= now || h.at > now + within) continue;
    const s = sales.get(h.id) ?? { id: h.id, at: h.at, endsAt: h.endsAt, cars: h.cars ?? 0, had: 0 };
    s.had += 1;
    sales.set(h.id, s);
  }
  return [...sales.values()].map(({ had, ...s }) => ({ ...s, cars: s.cars || had })).sort((a, b) => a.at - b.at);
}

/** How far ahead the panel offers to follow a sale. */
const SOON_MS = 6 * 3_600_000;

// ---------------------------------------------------------------- Marhaba's live room

/** Letters and digits only, in capitals: "Mercedes-Benz" and "MERCEDES BENZ" alike. */
const bare = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** The car a room names is this one: the same year, and its make (as Marhaba may write it) and model in the room's name. */
export function isRoomCar(c: Car, name: string | null, year: number | null): boolean {
  const n = bare(name);
  const makes = spellingsOf(c.make).map((m) => m.toUpperCase());
  const model = bare(c.model);
  return !!n && year !== null && c.year === year && makes.some((m) => !!m && n.includes(m)) && (!model || n.includes(model));
}

/** How long before its announced start a sale's room may open. */
const ROOM_EARLY_MS = 3_600_000;

/**
 * The sale a room is selling, and the car on its block when Raynlens has it: among Marhaba's sales under way, the one
 * with the car the room names, at the room's run number, else the only car of the sale of that name and year (a sale
 * whose run list Raynlens has not read yet, or whose order changed). For a car Raynlens does not have, the one sale under
 * way of the room's branch (or of a branch not known): only if there is one. Never a room in another currency than the
 * dirham. A translated page's names are not the room's: its branch is not compared.
 */
export function saleOfRoom(room: Room, now: number, translated = false): { sale: number; car: Car | null } | null {
  if (room.aed === false || room.run === null) return null;
  const sales = salesAround(now, ROOM_EARLY_MS);
  const named = sales.flatMap((s) => {
    const alike = carsOfSale(s.id).filter((c) => isRoomCar(c, room.name, room.year));
    const car = alike.find((c) => runOf(c) === room.run) ?? (alike.length === 1 ? alike[0] : undefined);
    return car ? [{ sale: s.id, car }] : [];
  });
  if (named.length) return named.length === 1 ? named[0]! : null;
  const branch = translated ? '' : bare(room.branch);
  const here = sales.filter((s) => {
    const b = bare(carsOfSale(s.id)[0]?.hall?.branch);
    return !branch || !b || b === branch;
  });
  return here.length === 1 ? { sale: here[0]!.id, car: null } : null;
}

/** What the live room open beside the panel says of a sale: the car on its block and the amount ('on'); nothing to trust
 *  while the browser translates the page ('translated'); no car on its block ('empty'). */
export type RoomState = 'on' | 'translated' | 'empty';
export interface RoomView {
  sale: number;
  block: Block | null;
  state: RoomState;
}

/** Each sale of the live room open beside the panel, as Raynlens follows it. */
export function roomViews(page: { rooms: Room[]; translated: boolean }, now: number): RoomView[] {
  const out: RoomView[] = [];
  for (const room of page.rooms) {
    const hit = saleOfRoom(room, now, page.translated);
    if (!hit || out.some((v) => v.sale === hit.sale)) continue;
    const block: Block = { id: hit.car?.id ?? null, run: room.run, amount: room.amount, name: hit.car ? null : room.name, year: room.year };
    out.push(page.translated ? { sale: hit.sale, block: null, state: 'translated' } : { sale: hit.sale, block, state: 'on' });
  }
  // No car on any block: the room between two cars, or before its first; the one sale under way, if only one.
  if (!page.rooms.length) {
    const live = salesAround(now, ROOM_EARLY_MS);
    if (live.length === 1) out.push({ sale: live[0]!.id, block: null, state: page.translated ? 'translated' : 'empty' });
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

/** The car the page says is selling: by its id; else by its run number, unless the page names a car Raynlens does not
 *  have (then none: never another car of the same number). */
function carOfBlock(cars: Car[], block: Block | null): Car | null {
  if (!block) return null;
  if (block.id) return cars.find((c) => c.id === block.id) ?? null;
  if (block.name) return null;
  return block.run !== null ? (cars.find((c) => runOf(c) === block.run) ?? null) : null;
}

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
  room?: RoomState;
  sees: Sees;
  onClose?: () => void;
}) {
  const { t, f, watched, criteria } = useApp();
  const now = useEvery(30_000);
  const cars = carsOfSale(sale);
  // « Mes critères » (none for a visitor): a tab of the run order once there are some.
  const withCrit = hasCriteria(criteria);
  const [manual, setManual] = useState<string | null>(() => readMarks()[sale] ?? null);
  const [show, setShow] = useState<Show>('all');
  const [typed, setTyped] = useState<{ id: string; amount: number } | null>(null);
  useEffect(() => setManual(readMarks()[sale] ?? null), [sale]);

  const auto = carOfBlock(cars, block);
  // A car the room shows that Raynlens does not have: its run number marks the order, without figures.
  const other = !auto && block?.name && block.run !== null ? block : null;
  const current = auto ?? (other ? null : (cars.find((c) => c.id === manual) ?? null));
  // The room's run number first: the page says where the sale is, whatever the run list read before it.
  const nowRun = auto ? (block?.run ?? runOf(auto)) : current ? runOf(current) : (other?.run ?? null);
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
  const anchor = current ?? (nowRun !== null ? cars.find((c) => (runOf(c) ?? 0) > nowRun) : undefined);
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
  const good = cars.filter((c) => c.band === 'good');
  const mine = cars.filter((c) => watched.has(c.id));
  const fit = withCrit ? cars.filter((c) => fitsCriteria(c, criteria)) : [];
  // Criteria cleared while their tab is open: back to every car.
  const shown: Show = show === 'crit' && !withCrit ? 'all' : show;
  const rows = shown === 'good' ? good : shown === 'mine' ? mine : shown === 'crit' ? fit : cars;
  const noRun = cars.filter((c) => runOf(c) === null).length;

  return (
    <section className="xs" aria-labelledby="page-title">
      <header className="xs-hd">
        <div className="xs-hd__t">
          <h1 className="xp-h" id="page-title" tabIndex={-1}>
            {t('x.sTitle')}
          </h1>
          <p className="xp-sub num">
            {state === 'live' && now < hall.endsAt ? (
              <span className="xp-live">
                <i className="xp-dot" aria-hidden="true" />
                {t('x.sLive', { start: f.time(hall.at), end: f.time(hall.endsAt) })}
              </span>
            ) : state === 'live' ? (
              // Past its announced end: it may still be running, or be over. No live mark.
              t('h.saleRunsOn', { time: f.time(hall.endsAt) })
            ) : state === 'soon' ? (
              t('x.sSoon', { day: f.day(hall.at), time: f.time(hall.at) })
            ) : (
              t('x.sOver', { day: f.day(hall.endsAt), time: f.time(hall.endsAt) })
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
      {room === 'translated' && (
        <p className="xs-how is-warn" role="note">
          {t('x.sTranslated')}
        </p>
      )}
      <Mine cars={cars} current={current} nowRun={nowRun} />

      {other ? (
        <Elsewhere block={other} />
      ) : current ? (
        <Selling
          car={current}
          run={auto ? (block?.run ?? null) : null}
          amount={auto ? (block?.amount ?? null) : typed?.id === current.id ? typed.amount : null}
          onType={auto ? undefined : (amount) => setTyped(amount === null ? null : { id: current.id, amount })}
          sees={sees}
          auto={!!auto}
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
      {room !== 'translated' && <p className="xs-how">{t(auto || other ? 'x.sAuto' : room === 'empty' ? 'x.sRoomWait' : 'x.sManual')}</p>}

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
              <Row key={c.id} car={c} current={c.id === current?.id} past={isPast(c, nowRun)} sees={sees} onPick={() => move(c.id)} />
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

/** Come up before the car selling now (`now`, its run number). */
const isPast = (c: Car, now: number | null) => {
  const run = runOf(c);
  return run !== null && now !== null && run < now;
};

/** The reader's own cars of the sale: the next one, counted from the car selling now (`nowRun`, its run number, whether
 *  Raynlens has the car or not). */
function Mine({ cars, current, nowRun }: { cars: Car[]; current: Car | null; nowRun: number | null }) {
  const { t, watched } = useApp();
  const mine = cars.filter((c) => watched.has(c.id));
  const now = nowRun;
  if (!mine.length) return <p className="xs-mine">{t('x.sMineNone')}</p>;
  const selling = current && watched.has(current.id) ? current : null;
  const ahead = mine.filter((c) => {
    const run = runOf(c);
    return run !== null && c !== selling && (now === null || run > now);
  });
  const next = ahead[0];
  const noRun = mine.filter((c) => runOf(c) === null).length;
  let text: string;
  if (selling) text = t('x.sMineNow', { run: runOf(selling) ?? '–', name: selling.name });
  else if (!next) text = t(noRun === mine.length ? 'x.sMineNoRunAll' : 'x.sMineDone');
  else if (now === null) text = t('x.sNextAt', { run: runOf(next) ?? '–', name: next.name });
  else {
    const n = (runOf(next) ?? 0) - now;
    text = n === 1 ? t('x.sNextAfter', { run: runOf(next) ?? '–', name: next.name }) : t('x.sNextIn', { n, run: runOf(next) ?? '–', name: next.name });
  }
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

const round500 = (x: number) => Math.round(x / 500) * 500;

/** The prices of the ladder: the price before the sale (else half the max bid), two steps between, the max bid; rounded
 *  to 500 AED. Above the max bid, the price before the sale alone. */
function ladderOf(before: number, max: number): number[] {
  const from = before > 0 ? before : round500(max / 2);
  if (from >= max) return [from];
  const mids = [1, 2].map((k) => round500(from + ((max - from) * k) / 3)).filter((x) => x > from && x < max);
  return [...new Set([from, ...mids, max])];
}

/** The car selling now: its max bid, what it costs in all at it, where to stop; at the amount bid, as the page says it or
 *  as the reader types it (`onType`, when the page does not say). */
function Selling({
  car,
  run: shownRun,
  amount,
  onType,
  sees,
  auto,
}: {
  car: Car;
  /** The run number the room shows, when it does. */
  run?: number | null;
  amount: number | null;
  onType?: (amount: number | null) => void;
  sees: Sees;
  auto: boolean;
}) {
  const { t, f } = useApp();
  // Its value at the amount bid: a car with no price before the sale gets it at the first amount (carAt). The ladder
  // still starts at its price before the sale, else at half its max bid.
  const v = amount !== null && amount > 0 ? carAt(car, amount) : car;
  const valued = isValued(v);
  const locked = valued && !sees(car.id);
  const basis = basisOf(car);
  const approx = car.repairs?.basis === 'typical' ? '\u2248\u00a0' : '';
  const total = (price: number) => approx + f.aed(outlayAt(basis, price).total);
  // Locked, a profit shows without its sign: typed amounts would otherwise find the max bid where the sign turns.
  const gain = (price: number) => {
    const profit = v.resale === null ? 0 : profitAt(basis, v.resale, price);
    return locked ? f.aed(Math.abs(profit)) : f.aed(profit, true);
  };
  const run = shownRun ?? runOf(car);
  // Above the max bid: a plain red stop, unless the figures are locked (it would give the max away).
  const over = valued && !locked && amount !== null && amount > v.maxBid;
  return (
    <Locked on={locked}>
      <article className={cx('xs-sell', over && 'is-over')} aria-labelledby="xs-sell-t" aria-live={auto ? 'polite' : undefined}>
        <p className="xs-sell__k lbl">{t('x.sBlock')}</p>
        <header className="xs-sell__hd">
          <span className="xs-sell__run num">{run ?? '–'}</span>
          <div className="xs-sell__name">
            <h2 id="xs-sell-t">{car.name}</h2>
            <p className="num">{[car.year, car.km !== null ? f.km(car.km) : null].filter((x) => x !== null).join(' · ')}</p>
          </div>
          {/* Its verdict at the amount bid; locked, at the price before the sale: verdicts at typed amounts would trace the max. */}
          <VerdictTag car={amount !== null && !locked ? carAt(car, amount) : car} max={false} />
        </header>
        {onType && <Amount car={car} amount={amount} onType={onType} />}
        {over && (
          <p className="stopline" role="alert">
            <Icon name="stop" size={20} />
            <span>{t('fx.stop', { max: f.aed(v.maxBid) })}</span>
          </p>
        )}
        {amount !== null && (
          <dl className="xs-now">
            <div>
              <dt className="lbl">{t('x.sNow')}</dt>
              <dd className="num">{f.aed(amount)}</dd>
            </div>
            <div>
              <dt className="lbl">{t('tc.title')}</dt>
              <dd className="num">
                <Hide>{total(amount)}</Hide>
              </dd>
            </div>
            {valued && (
              <div>
                <dt className="lbl">{t('v.profit')}</dt>
                <dd className={cx('num', !locked && (profitAt(basis, v.resale, amount) >= 0 ? 'is-pos' : 'is-neg'))}>
                  <Hide>{gain(amount)}</Hide>
                </dd>
              </div>
            )}
          </dl>
        )}
        {valued ? (
          <>
            <dl className="xs-max">
              <div>
                <dt className="lbl">{t('v.maxBid')}</dt>
                <dd className="num">
                  <Hide>{f.aed(v.maxBid)}</Hide>
                </dd>
              </div>
              <div>
                <dt className="lbl">{t('x.sTotal')}</dt>
                <dd className="num">
                  <Hide>{total(v.maxBid)}</Hide>
                </dd>
              </div>
            </dl>
            <LiveRepairs car={car} />
            <table className="xs-lad">
              <caption className="lbl">{t('x.sLadder')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('x.sAt')}</th>
                  <th scope="col">{t('x.sAllIn')}</th>
                  <th scope="col">{t('v.profit')}</th>
                </tr>
              </thead>
              <tbody>
                {ladderOf(car.bid, v.maxBid).map((price) => {
                  const profit = profitAt(basis, v.resale, price);
                  return (
                    <tr key={price} className={cx(price === v.maxBid && 'is-max', !locked && amount !== null && amount >= price && 'is-reached')}>
                      <th scope="row" className="num">
                        <Hide>{f.aed(price)}</Hide>
                      </th>
                      <td className="num">
                        <Hide>{total(price)}</Hide>
                      </td>
                      <td className={cx('num', !locked && (profit >= 0 ? 'is-pos' : 'is-neg'))}>
                        <Hide>{gain(price)}</Hide>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="xs-stopat">
              <Icon name="stop" size={16} />
              <span>
                <Tpl text={t('x.sStop', { aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(v.maxBid)}</Hide> }} />
              </span>
            </p>
          </>
        ) : (
          <>
            {/* A car waiting for its first price has a value: it is not "no value". */}
            <p className="xs-sell__none">{t(car.later ? 'x.sNoPrice' : 'x.sNoMax')}</p>
            <LiveRepairs car={car} />
          </>
        )}
      </article>
    </Locked>
  );
}

/**
 * The repairs of the car selling, as its total cost counts them: what they come to, where they come from (the damage the
 * house declares, the inspection report, or inspected cars like it), then each one, as the box on a car's page lists them.
 * Heavy damage that no repair price covers is named, and left out of the total, as on the car's page.
 */
function LiveRepairs({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const heavy = heavyOf(car).length > 0;
  const r = heavy ? null : car.repairs;
  const n = r ? fixesOf(r) : 0;
  return (
    <section className="xs-rep" aria-labelledby="xs-rep-t">
      <h3 className="xs-rep__hd">
        <span className="lbl" id="xs-rep-t">
          {t('fee.repairs')}
        </span>
        <b className="num">{r ? <Hide>{(r.basis === 'typical' ? '≈\u00a0' : '') + f.aed(r.cost)}</Hide> : '—'}</b>
      </h3>
      <p className="xs-rep__how">
        {heavy ? (
          t('tc.repDamageHeavy', { words: heavyWords(car, lang) })
        ) : r ? (
          <Tpl
            text={t(repairsSay(r.basis, n, r.lines.length), { n, low: '{low}', high: '{high}' })}
            parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
          />
        ) : (
          t('fee.repairsNA')
        )}
      </p>
      {r && <RepairList lines={r.lines} box />}
    </section>
  );
}

/** On the room's block, a car Raynlens does not have: its run number, its name and year as the room writes them, the
 *  amount bid; no max bid, no total cost, no stop. */
function Elsewhere({ block }: { block: Block }) {
  const { t, f } = useApp();
  return (
    <article className="xs-sell" aria-labelledby="xs-sell-t" aria-live="polite">
      <p className="xs-sell__k lbl">{t('x.sBlock')}</p>
      <header className="xs-sell__hd">
        <span className="xs-sell__run num">{block.run ?? '–'}</span>
        <div className="xs-sell__name">
          <h2 id="xs-sell-t">{readable(block.name ?? '')}</h2>
          {block.year != null && <p className="num">{block.year}</p>}
        </div>
      </header>
      {block.amount !== null && (
        <dl className="xs-now">
          <div>
            <dt className="lbl">{t('x.sNow')}</dt>
            <dd className="num">{f.aed(block.amount)}</dd>
          </div>
        </dl>
      )}
      <p className="xs-sell__none">{t('x.sGhost')}</p>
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
      <Locked on={isValued(car) && !sees(car.id)}>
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

/** On a Marhaba page while a sale is under way or about to start (that of `hall`, given a car's): the way to follow it
 *  in the panel. */
export function SaleEntry({ hall }: { hall?: Hall }) {
  const { t, f } = useApp();
  const follow = useContext(FollowSale);
  const now = useEvery(60_000);
  const sale = salesAround(now, SOON_MS).find((s) => !hall || s.id === hall.id);
  if (!sale) return null;
  const live = sale.at <= now;
  return (
    <section className="xs-go" aria-labelledby="xs-go-t">
      <h2 className="xs-go__t" id="xs-go-t">
        {live && now < sale.endsAt ? (
          <span className="xp-live">
            <i className="xp-dot" aria-hidden="true" />
            {t('x.sGoLive')}
          </span>
        ) : live ? (
          t('h.saleRunsOn', { time: f.time(sale.endsAt) })
        ) : (
          t('x.sGoSoon', { time: f.time(sale.at) })
        )}
      </h2>
      <p>{t('x.sGoText', { n: sale.cars })}</p>
      <button type="button" className="btn btn--pri btn--sm" onClick={() => follow(sale.id)}>
        {t('x.sFollow')}
      </button>
    </section>
  );
}
