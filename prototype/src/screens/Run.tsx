import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { calendarHref, cx, lotHref, useApp, type Route } from '../lib/app';
import {
  basisOf,
  byListAlone,
  hasAnalysis,
  heavyOf,
  heavySay,
  isEarly,
  isNoBid,
  isPastUsual,
  isUsual,
  isUsualEarly,
  isValued,
  maxBidOf,
  repairsAlone,
  resultOf,
  stopAt,
  type Car,
  type CarDetails,
  type Outcome,
  type Usual,
  type Valued,
} from '../lib/data';
import { useAhead, useDetails } from '../lib/details';
import { isStill } from '../lib/fx';
import { outlayAt, TARGET_MARGIN } from '../lib/money';
import { noonOf } from '../lib/sales';
import { isFresh, isPushed, setRunPaused, useRun, useRunPaused, type Run, type RunLot } from '../lib/run';
import { approx, BandChip, BandIcon, Icon, More, Out, OutcomeChip, OutcomeIcon, RepairsAlone, SpecsTag } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { HouseIcon, HouseLink } from '../components/HouseLink';
import { Hide, Locked, Tpl, useLocked } from '../components/lock';
import { AVERAGE_CREDIT, basisText, CREDIT_KEYS } from '../components/average';
import { importedAmong, InLine, lessOf, listingOf, MoreButton, useMore } from './car/parts';
import { HitForce, NotKnown, othersOf, RepairParts, SeenIn } from './car/repairs';
import { heavyWords } from './car/words';
import { houseShort, OUTCOME_BAND } from '../lib/house';

// The sale being played, lot by lot (lib/run.ts), shown two ways that go together:
//   the band under the top bar, on every page but those where the board is: the next lots to close pass by, each at its
//   bid, with its time left; a click on it opens the board;
//   the board, on the sales page and on the page of the sale played live: the lot closing now, large, with what it costs
//   in all at its bid and the profit it leaves, its repairs and the cars it is compared with; the one that closed just before,
//   with its last bid and what became of it (lib/outcome.ts); then the next three; then those closed before, folded. The
//   extension's side panel shows the same board beside Emirates Auction, and the large card's parts for the car on the block of
//   a hall.
// On a phone, the band takes the place of the profit strip (fx.css): never two strips one over the other (run.css).
// Live from the server during an Emirates Auction sale; without it, the replay of the last sale recorded, said so. A sale
// in the hall has its own board, made of the same parts (HallRun.tsx).

/** The sale's clock, to the second, in Dubai. */
const SECONDS = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' });
const saleClock = (ms: number) => SECONDS.format(new Date(ms));

/** 4:05 or 1:02:10: the time left before a lot closes. */
function leftText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// ---------------------------------------------------------------- the figures of a lot, shared by A and B

/** The time left: red in the last minute, amber in the last five. */
function Left({ lot, at, className }: { lot: RunLot; at: number; className?: string }) {
  const ms = lot.car.endsAt - at;
  const tone = ms < 60_000 ? 'cd--urgent' : ms < 300_000 ? 'cd--soon' : '';
  return (
    <time className={cx('cd num', tone, className)} dateTime={`PT${Math.max(0, Math.floor(ms / 1000))}S`}>
      {leftText(ms)}
    </time>
  );
}

/** The bid: lit a moment when it moves; a dash while its price is not known. */
function Bid({ lot, at, className }: { lot: RunLot; at: number; className?: string }) {
  const { t, f } = useApp();
  if (lot.unknown)
    return (
      <span className={cx(className, 'is-unknown')} title={t('run.noPrice')}>
        <span aria-hidden="true">—</span>
        <span className="sr">{t('run.noPrice')}</span>
      </span>
    );
  // A new element at each new price, so that the light starts again.
  return (
    <b key={lot.car.bid} className={cx(className, 'num', isFresh(lot, at) && 'fresh')}>
      {f.aed(lot.car.bid)}
    </b>
  );
}

/** How much the last bid added, while it is lit. */
function Up({ lot, at }: { lot: RunLot; at: number }) {
  const { f } = useApp();
  if (lot.unknown || lot.prev === null || !isFresh(lot, at)) return null;
  const d = lot.car.bid - lot.prev;
  if (d <= 0) return null;
  return (
    <span key={lot.movedAt} className="rup num">
      {f.signed(d)}
    </span>
  );
}

/** A late bid pushed the close back: said a few seconds, in full or in short (+3 min). */
function Pushed({ lot, at, short = false }: { lot: RunLot; at: number; short?: boolean }) {
  const { t } = useApp();
  if (lot.closed || !isPushed(lot, at)) return null;
  const n = Math.max(1, Math.round(lot.pushedBy / 60_000));
  if (!short) return <span className="rpush">{t('run.pushedBy', { n })}</span>;
  return (
    <span className="rpush rpush--short" title={t('run.pushedBy', { n })}>
      <span aria-hidden="true">{t('run.pushedShort', { n })}</span>
      <span className="sr">{t('run.pushedBy', { n })}</span>
    </span>
  );
}

/**
 * The verdict in short: the band at this bid and the max bid; nothing to judge without a resale value, only the max bid
 * when it comes from other auctions, red once the bid is above it, or else what its repairs cost. With `words`, the band and the
 * lack of a value are said in words too (the boards' rows); the band under the top bar keeps the signs alone. `unknown`: its
 * price is not known. With `words`, once the car's turn in the hall or its lot is over, what became of it in place of the verdict,
 * as soon as something tells it (lib/outcome.ts); `at`: the sale's clock, null when nothing can be told; `end`: what became of it
 * when the row knows it by itself, or that nothing tells it, or not yet.
 */
export function MiniVerdict({
  car: c,
  unknown = false,
  words = false,
  at = Date.now(),
  end = null,
}: {
  car: Car;
  unknown?: boolean;
  words?: boolean;
  at?: number | null;
  end?: Outcome | 'unknown' | 'later' | null;
}) {
  const { t, f } = useApp();
  const locked = useLocked();
  const is = end ?? (words && at !== null ? resultOf(c, at)?.is : null);
  if (is) {
    const max = maxBidOf(c) ?? 0;
    return (
      <span className={cx('rmv num', `is-${is === 'unknown' || is === 'later' ? 'none' : OUTCOME_BAND[is]}`)}>
        {is !== 'unknown' && is !== 'later' && <OutcomeIcon is={is} />}
        <span>{t(`oc.${is}`)}</span>
        {(max > 0 || repairsAlone(c)) && <span className="rmv__dot">·</span>}
        {max > 0 ? <Hide>{t('run.max', { aed: approx(c) + f.aed(max) })}</Hide> : <RepairsAlone car={c} />}
      </span>
    );
  }
  if (isUsual(c)) {
    const past = !unknown && !locked && isPastUsual(c);
    return (
      <span className={cx('rmv num', past ? 'is-risky' : 'is-none')}>
        <BandIcon band={past ? 'risky' : 'none'} />
        {words && <span>{t('us.band')}</span>}
        {words && <span className="rmv__dot">·</span>}
        <Hide>{t('run.max', { aed: f.aed(c.usual.maxBid) })}</Hide>
      </span>
    );
  }
  if (!isValued(c))
    return (
      <span className="rmv is-none">
        <BandIcon band="none" />
        <span className={words ? undefined : 'sr'}>{t('band.none')}</span>
        {words && repairsAlone(c) && <span className="rmv__dot">·</span>}
        <RepairsAlone car={c} />
      </span>
    );
  // Its price not known, the verdict waits for it, unless no bid would leave a margin.
  const lost = c.band === 'risky' && (c.atMax === true || c.maxBid <= 0);
  const band = unknown && !lost ? null : c.bid > c.maxBid ? 'risky' : c.band;
  return (
    <span className={cx('rmv num', band && `is-${band}`)}>
      {band && <BandIcon band={band} />}
      {words && band && <span>{t(`band.${band}`)}</span>}
      {words && band && c.maxBid > 0 && <span className="rmv__dot">·</span>}
      {c.maxBid > 0 && <Hide>{t('run.max', { aed: approx(c) + f.aed(c.maxBid) })}</Hide>}
    </span>
  );
}

/** Live or replay, and of which sale. */
function State({ run, id }: { run: Run; id?: string }) {
  const { t } = useApp();
  const live = run.source === 'live';
  return (
    <p className={cx('rstate', live ? 'is-live' : 'is-replay')} id={id}>
      <span className={live ? 'live' : 'rstate__rec'} aria-hidden="true" />
      {t(live ? 'run.live' : 'run.replay')}
    </p>
  );
}

function House({ run }: { run: Run }) {
  const { t, f } = useApp();
  return <>{run.source === 'live' ? t('run.house') : t('run.saleOf', { day: f.day(noonOf(run.day)) })}</>;
}

function PauseButton({ className }: { className?: string }) {
  const { t } = useApp();
  const stopped = useRunPaused();
  return (
    <button type="button" className={cx('ib rpause', className)} aria-label={t(stopped ? 'run.play' : 'run.pause')} onClick={() => setRunPaused(!stopped)}>
      <Icon name={stopped ? 'play' : 'pause'} size={18} />
    </button>
  );
}

// ---------------------------------------------------------------- A: the band under the top bar

/** Pixels a second: slow enough to read a lot as it passes. */
const SPEED = 36;
/** The next lots to close that pass by, again and again; then the last ones closed, a while, three at most. */
const ROTATION = 12;
const RECENT_MS = 120_000;
const RECENT_MAX = 3;

/** Where the board shows (RunBoard): the online part of the sales page, unless it is on another house's sales, and the page of the sale
 *  played live. The band stays off them. */
const boardShows = (run: Run, route: Route) =>
  (route.name === 'calendar' && route.way === 'online' && (route.house ?? 'ea') === 'ea') ||
  (route.name === 'sale' && route.house === 'ea' && run.source === 'live' && route.day === run.day);

/** Set when the band opens the board: the sales page then brings its board into view. */
let boardAsked = false;
const askBoard = () => {
  boardAsked = true;
};

export function RunBand({ route }: { route: Route }) {
  const run = useRun();
  if (!run || boardShows(run, route)) return null;
  return <Band run={run} />;
}

function Band({ run }: { run: Run }) {
  const { t } = useApp();
  const stopped = useRunPaused();
  const [over, setOver] = useState(false);
  const still = isStill();
  // What passes: the last lots closed (two minutes at most), then the next ones to close.
  const recent = run.closed
    .slice(0, RECENT_MAX)
    .filter((l) => run.at - l.car.endsAt < RECENT_MS)
    .reverse();
  const rotation = [...recent, ...run.open.slice(0, ROTATION)];
  const lots = new Map<string, RunLot>();
  for (const l of run.open) lots.set(l.car.id, l);
  for (const l of run.closed) lots.set(l.car.id, l);
  const live = run.source === 'live';
  // The sale is over and its last closes have passed: nothing left to show.
  if (!rotation.length) return null;
  // A click anywhere on the band opens the board; from the keyboard, its link does. The pause button and the link do
  // their own work. The band takes the focus a click gives (tabIndex -1, out of the tab order), as a link would: the
  // board's title then takes it without a focus ring, which stays for whoever came by the keyboard.
  const open = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('a, button')) return;
    askBoard();
    window.location.hash = calendarHref('online');
  };
  return (
    <section className={cx('rband', !live && 'is-replay')} aria-labelledby="rband-k">
      <div className="rband__in" onClick={open} tabIndex={-1}>
        <div className="rband__k">
          <State run={run} id="rband-k" />
          <p className="rband__what">
            <span className="rband__house">
              <House run={run} />
            </span>
            <time className="rband__clock num" aria-label={t('run.clock')}>
              {saleClock(run.at)}
            </time>
          </p>
        </div>
        <div className="rband__run" onMouseEnter={() => setOver(true)} onMouseLeave={() => setOver(false)}>
          {still ? (
            <ul className="rband__list" aria-label={t('run.list')}>
              {rotation.map((l) => (
                <Tick key={l.car.id} lot={l} at={run.at} />
              ))}
            </ul>
          ) : (
            <Conveyor ids={rotation.map((l) => l.car.id)} lots={lots} at={run.at} moving={!stopped && !over} />
          )}
        </div>
        <a className="rband__go" href={calendarHref('online')} onClick={askBoard}>
          <span className="rband__got">{t('run.toBoard')}</span>
          <Icon name="right" size={18} />
        </a>
        <PauseButton className="rband__pause" />
      </div>
    </section>
  );
}

interface Item {
  key: number;
  id: string;
}

/**
 * The lots pass by at a steady pace, from the end of the band to its start. When one has gone past the start, it leaves
 * and the next of the rotation comes in at the end: the band never jumps, whatever closes meanwhile.
 */
function Conveyor({ ids, lots, at, moving }: { ids: string[]; lots: Map<string, RunLot>; at: number; moving: boolean }) {
  const { t, lang } = useApp();
  const rtl = lang === 'ar';
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  // offset: how far the track went (px); leaving: the item that left, its width still in the offset until it is gone.
  const s = useRef({ offset: 0, leaving: -1, width: 0, seq: 0, last: null as string | null });
  const rotation = useRef(ids);
  rotation.current = ids;

  const next = (): Item | null => {
    const r = rotation.current;
    if (!r.length) return null;
    const i = s.current.last === null ? -1 : r.indexOf(s.current.last);
    const id = r[(i + 1) % r.length]!;
    s.current.last = id;
    return { key: s.current.seq++, id };
  };
  const paint = () => {
    const el = track.current;
    if (el) el.style.transform = `translate3d(${rtl ? s.current.offset : -s.current.offset}px, 0, 0)`;
  };

  // After each drawing: once the item that left is gone, its width leaves the offset; then the band is filled.
  useLayoutEffect(() => {
    const st = s.current;
    const el = track.current;
    const b = box.current;
    if (!el || !b) return;
    if (st.leaving >= 0 && (el.firstElementChild as HTMLElement | null)?.dataset.k !== String(st.leaving)) {
      st.offset -= st.width;
      st.leaving = -1;
    }
    paint();
    const need = b.clientWidth + 480 - el.getBoundingClientRect().width;
    // At most 40 lots on the band: enough for the widest screen, and no endless filling if one has no width.
    if (need > 0 && el.children.length < 40) {
      const more: Item[] = [];
      for (let n = Math.ceil(need / 240); n > 0; n--) {
        const it = next();
        if (it) more.push(it);
      }
      if (more.length) setItems((xs) => [...xs, ...more]);
    }
  });

  useEffect(() => {
    if (!moving) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const st = s.current;
      st.offset += (SPEED * Math.min(100, now - last)) / 1000;
      last = now;
      const first = track.current?.firstElementChild as HTMLElement | null;
      if (first && st.leaving < 0) {
        const w = first.getBoundingClientRect().width;
        if (st.offset >= w) {
          st.leaving = Number(first.dataset.k);
          st.width = w;
          const it = next();
          setItems((xs) => (it ? [...xs.slice(1), it] : xs.slice(1)));
        }
      }
      paint();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, rtl]);

  return (
    <div className="rband__box" ref={box}>
      <ul className="rband__track" ref={track} aria-label={t('run.list')}>
        {items.map((it) => {
          const lot = lots.get(it.id);
          return lot ? <Tick key={it.key} k={it.key} lot={lot} at={at} /> : <li key={it.key} data-k={it.key} className="rtick is-gone" />;
        })}
      </ul>
    </div>
  );
}

/** A lot passing by. Not a link of its own: the whole band opens the board, where each lot opens its analysis. */
function Tick({ lot, at, k }: { lot: RunLot; at: number; k?: number }) {
  const { t, f, canSee } = useApp();
  const c = lot.car;
  const body = (
    <>
      <span className="rtick__img">
        <CarPhoto car={c} />
      </span>
      <span className="rtick__text">
        <span className="rtick__name">
          {c.name}
          {c.year !== null && <span className="rtick__yr num"> {c.year}</span>}
        </span>
        <span className="rtick__line">
          {lot.closed ? (
            <>
              <span className="rtick__done">{t('run.closed')}</span>
              {!lot.unknown && <span className="num">{t('run.lastBid', { aed: f.aed(c.bid) })}</span>}
            </>
          ) : (
            <>
              <Bid lot={lot} at={at} className="rtick__bid" />
              <Up lot={lot} at={at} />
              <Left lot={lot} at={at} className="rtick__cd" />
              <Pushed lot={lot} at={at} short />
            </>
          )}
        </span>
      </span>
      {!lot.closed && <MiniVerdict car={c} unknown={lot.unknown} />}
    </>
  );
  return (
    <Locked on={!canSee(c.id)}>
      <li className={cx('rtick', lot.closed && 'is-closed', !lot.closed && c.endsAt - at < 60_000 && 'is-last')} data-k={k}>
        <div className="rtick__a">{body}</div>
      </li>
    </Locked>
  );
}

// ---------------------------------------------------------------- B: the board of the closes

/** How long the lot that just closed stays in the large card, said closed, before the next one takes its place. */
const HAMMER_MS = 3_000;
/** How long it then stays in sight above that card, with what became of it: said to have just finished. The panel's hall too. */
export const JUST_MS = 15 * 60_000;
const NEXT_ROWS = 3;
const DONE_ROWS = 5;

/** In the extension's side panel: the figures its plan opens, and no photos (the house's page beside shows them); a car's own
 *  page opens there, in place of that page. */
export interface InPanel {
  sees: (id: string) => boolean;
  go: (car: Car) => void;
}

/**
 * On the sales page; on a sale's page (`day`), only for that sale while it is played live. In the extension's side panel
 * (`panel`), only while a sale is played live (or a moment of the replay asked in its address, for a look).
 */
export function RunBoard({ day, panel }: { day?: string; panel?: InPanel }) {
  const run = useRun(!panel);
  if (!run) return null;
  if (day && (run.source !== 'live' || run.day !== day)) return null;
  return day ? (
    <div className="wrap rboard-wrap">
      <Board run={run} />
    </div>
  ) : (
    <Board run={run} panel={panel} />
  );
}

function Board({ run, panel }: { run: Run; panel?: InPanel }) {
  const { t, f } = useApp();
  const live = run.source === 'live';
  // The panel's own titles start a level higher: the board is the first thing in it.
  const H = panel ? 'h2' : 'h3';
  const H2 = panel ? 'h3' : 'h4';
  const last = run.closed[0];
  const hammer = last && run.at - last.car.endsAt < HAMMER_MS ? last : null;
  const now = hammer ?? run.open[0] ?? null;
  const next = run.open.slice(hammer ? 0 : 1, (hammer ? 0 : 1) + NEXT_ROWS);
  const closed = run.closed.slice(hammer ? 1 : 0);
  const just = closed[0] && run.at - closed[0].car.endsAt < JUST_MS ? closed[0] : null;
  const done = closed.slice(just ? 1 : 0, (just ? 1 : 0) + DONE_ROWS);
  const justRef = useRef<HTMLOListElement>(null);
  const nextRef = useRef<HTMLOListElement>(null);
  const doneRef = useRef<HTMLOListElement>(null);
  const box = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useFlip(justRef, -10);
  useFlip(nextRef, 10);
  useFlip(doneRef, -10);
  useAhead(next.map((l) => l.car));
  // Opened from the band: once the new page is drawn at its top, the board comes into view and takes the focus.
  useEffect(() => {
    if (!boardAsked) return;
    boardAsked = false;
    box.current?.scrollIntoView({ block: 'start', behavior: isStill() ? 'auto' : 'smooth' });
    title.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className={cx('rboard', !live && 'is-replay')} aria-labelledby="rboard-t" ref={box}>
      <header className="rboard__head">
        <div className="rboard__title">
          <State run={run} />
          <H className="rboard__t" id="rboard-t" tabIndex={-1} ref={title}>
            {t('run.board', { day: f.day(noonOf(run.day)) })}
          </H>
          <p className="rboard__house">{t('run.house')}</p>
        </div>
        <div className="rboard__meta">
          <time className="rboard__clock num" aria-label={t('run.clock')}>
            {saleClock(run.at)}
          </time>
          <PauseButton />
        </div>
      </header>
      {now ? (
        <>
          {/* Above the card: seen without scrolling. */}
          {just && (
            <section className="rlist" aria-labelledby="rjust-t">
              <H2 className="rlist__t lbl" id="rjust-t">
                {t('oc.just')}
              </H2>
              <ol className="rrows rrows--just" ref={justRef}>
                <Row key={just.car.id} lot={just} at={run.at} live={live} panel={panel} />
              </ol>
            </section>
          )}
          <NowCard key={now.car.id} lot={now} at={run.at} live={live} panel={panel} H={H2} />
          {next.length > 0 && (
            <section className="rlist" aria-labelledby="rnext-t">
              <H2 className="rlist__t lbl" id="rnext-t">
                {t('run.then')}
              </H2>
              <ol className="rrows rrows--next" ref={nextRef}>
                {next.map((l) => (
                  <Row key={l.car.id} lot={l} at={run.at} live={live} panel={panel} />
                ))}
              </ol>
            </section>
          )}
          {done.length > 0 && (
            <More label={t('run.doneShow')} hide={t('run.doneHide')} className="rdone">
              <ol className="rrows rrows--done" ref={doneRef}>
                {done.map((l) => (
                  <Row key={l.car.id} lot={l} at={run.at} live={live} panel={panel} />
                ))}
              </ol>
              <p className="rlist__note">{t('run.doneNote')}</p>
            </More>
          )}
        </>
      ) : (
        <p className="rboard__none">{t('run.none')}</p>
      )}
    </section>
  );
}

/**
 * The lot closing now, large. On one side, the car and its verdict; on the other, its bid and the time left, then what it
 * costs in all at that price and the profit it leaves, where the bid stands against the max bid, and the three figures
 * the verdict rests on: resale value, max bid, repairs. Under them, its repairs one by one and the cars it is compared
 * with. While the bid is far below the max bid, the cost and the profit are those of the max bid, said so (lib/car.ts
 * isEarly). The few seconds it stays there once closed, what became of it in place of its verdict.
 */
function NowCard({ lot, at, live, panel, H }: { lot: RunLot; at: number; live: boolean; panel?: InPanel; H: 'h3' | 'h4' }) {
  const { t, f, canSee } = useApp();
  const c = lot.car;
  const left = c.endsAt - at;
  const kicker = lot.closed ? t('run.closed') : left <= 60_000 ? t('run.now') : t('run.nextOne');
  const is = lot.closed && !lot.unknown ? resultOf(c, at)?.is : null;
  return (
    <Locked on={hasAnalysis(c) && !(panel?.sees ?? canSee)(c.id)}>
      <article
        className={cx('rnow', lot.closed ? 'is-closed' : left <= 60_000 ? 'is-now' : 'is-next', !lot.closed && left < 10_000 && 'is-last', panel && 'is-bare')}
        aria-labelledby="rnow-t"
      >
        <div className="rnow__car">
          {!panel && (
            <div className="rnow__img">
              <CarPhoto car={c} hero />
            </div>
          )}
          <p className="rnow__k">
            <span className="rnow__dot" aria-hidden="true" />
            {kicker}
          </p>
          <H className="rnow__name" id="rnow-t">
            {c.name}
            {c.year !== null && <span className="rnow__yr num"> {c.year}</span>}
          </H>
          <p className="rnow__specs">
            {c.km !== null && <span className="num">{f.km(c.km)}</span>}
            <SpecsTag specs={c.specs} />
            <span className="num">{t('car.lot', { id: c.num })}</span>
          </p>
          {is ? <OutcomeChip is={is} /> : <LiveBand car={c} unknown={lot.unknown} />}
          {live && (
            <p className="rnow__links">
              {!panel && (
                <a className="rnow__see" href={lotHref(c.id)}>
                  {t('run.see')}
                  <Icon name="right" size={16} />
                </a>
              )}
              <HouseLink car={c} onGo={panel?.go} className="rnow__see" />
            </p>
          )}
        </div>
        <div className="rnow__main">
          <div className="rnow__top">
            <div className="rnow__fig">
              <p className="lbl">{lot.closed ? t('run.lastBidT') : t('run.bid')}</p>
              <p className="rnow__bid">
                <Bid lot={lot} at={at} />
                <Up lot={lot} at={at} />
              </p>
              <p className="rnow__n num">{t('run.bids', { n: c.bids })}</p>
            </div>
            <div className="rnow__fig rnow__fig--end">
              <p className="lbl">{lot.closed ? t('run.closed') : t('run.closesIn')}</p>
              <p className="rnow__cd">{lot.closed ? <span className="num">{f.time(c.endsAt)}</span> : <Left lot={lot} at={at} />}</p>
              <Pushed lot={lot} at={at} />
            </div>
          </div>
          {!lot.unknown && <LivePay car={c} />}
          {!lot.unknown && (isValued(c) || isUsual(c)) && <LiveGauge car={c} closed={lot.closed} />}
          <LiveTiles car={c} />
        </div>
        <LiveDetail car={c} />
      </article>
    </Locked>
  );
}

// ---------------------------------------------------------------- the large card's parts, shared with the side panel

/**
 * The verdict at this bid, in words; above the max bid, said so, unless the figures are locked (it would give the max bid
 * away). None while the car has no price: its max bid stands in the card, and a word in the verdict's place would read as a missing
 * forecast; unless no bid would leave a margin. No verdict either without a resale value: a car with a max bid from other auctions
 * says that its profit is unknown.
 */
export function LiveBand({ car: c, unknown = false }: { car: Car; unknown?: boolean }) {
  const { t } = useApp();
  const locked = useLocked();
  if (isNoBid(c)) return c.band === 'risky' ? <BandChip band="risky" /> : null;
  if (isUsual(c)) return !unknown && !locked && isPastUsual(c) ? <BandChip band="risky" label={t('run.over')} /> : <BandChip band="none" label={t('us.band')} />;
  if (!isValued(c)) return <BandChip band="none" />;
  if (unknown) return null;
  return c.bid > c.maxBid && !locked ? <BandChip band="risky" label={t('run.over')} /> : <BandChip band={c.band} />;
}

/**
 * What the car costs in all at this price (the bid, the house's fees and VAT, transfer and transport, the repairs), and
 * the profit it leaves at its resale value: red at a loss, amber under the target margin. No profit without a value.
 * At the max bid while the bid is far below it, or with no amount bid yet (`atMax`). Locked, at the bid however far below
 * the max bid, and the profit without its sign or colour: amounts typed in the side panel would otherwise find the max
 * bid where the words or the sign turn.
 */
export function LivePay({ car: c, atMax = false }: { car: Car; atMax?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const v = isValued(c) ? c : null;
  const max = stopAt(c);
  // Locked, at the bid always: the words would otherwise change where a typed amount crosses half the max bid.
  const early = max !== null && (atMax || (!locked && (isEarly(c) || isUsualEarly(c))));
  const o = outlayAt(basisOf(c), early ? max : c.bid);
  const profit = v ? v.resale - o.total : null;
  const tone = profit === null ? 'is-none' : locked ? null : profit < 0 ? 'is-neg' : profit / Math.max(1, o.total) < TARGET_MARGIN ? 'is-thin' : 'is-pos';
  const repairs = heavyOf(c).length ? null : c.repairs;
  return (
    <div className="rnow__pay">
      <div>
        <p className="lbl">{t(early ? 'run.costMax' : 'run.cost')}</p>
        <p className="rnow__cost num">
          <Hide>{f.aed(o.total)}</Hide>
        </p>
        <p className="rnow__sub">{t(repairs ? 'run.costSub' : 'run.costSubNoRep', { fees: t(c.vat ? 'run.fees' : 'run.feesNoVat') })}</p>
      </div>
      <div>
        <p className="lbl">{t(early ? 'run.profitMax' : 'run.profit')}</p>
        <p className={cx('rnow__profit num', tone)}>{profit === null ? '—' : <Hide>{locked ? f.aed(Math.abs(profit)) : f.aed(profit, true)}</Hide>}</p>
      </div>
    </div>
  );
}

/** Without a resale value, the end of the bar: this much above the max bid, about where it stands for the other cars. */
const PAST_MAX = 1.3;

/**
 * Where the bid stands, from nothing to the resale value, the max bid marked: green well under it, amber in its last
 * tenth, red past it. Said in words above the bar. Locked, neither the bar nor the words say where the bid stands (it
 * would give the max bid away): the bar shows no real place, the words only name the max bid.
 */
export function LiveGauge({ car: c, closed = false }: { car: Valued | (Car & { usual: Usual }); closed?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const max = stopAt(c) ?? 0;
  const end = c.resale ?? max * PAST_MAX;
  const room = max - c.bid;
  const tone = room < 0 ? 'risky' : c.bid > max * 0.9 ? 'fair' : 'good';
  const say = locked ? 'run.maxIs' : room > 0 ? (closed ? 'run.under' : 'run.room') : room < 0 ? 'run.past' : 'run.atMax';
  const share = (n: number) => `${(Math.min(1, Math.max(0, n / end)) * 100).toFixed(1)}%`;
  return (
    <div className={cx('rgauge', locked ? 'is-locked' : `is-${tone}`)}>
      <p className="rgauge__say num">
        <Tpl text={t(say, { aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(locked ? max : Math.abs(room))}</Hide> }} />
      </p>
      <div className="rgauge__bar" aria-hidden="true">
        <span className="rgauge__fill" style={{ width: locked ? '55%' : share(c.bid) }} />
        <span className="rgauge__max" style={{ insetInlineStart: locked ? '70%' : share(max) }} />
      </div>
    </div>
  );
}

/** What the repairs counted come from, in a few words. */
const repairsFrom = (c: Car, r: NonNullable<Car['repairs']>) =>
  r.totalled
    ? r.totalled === 'half'
      ? 'tc.repHalf'
      : 'tc.repLeast'
    : r.unread
      ? 'run.rep.unread'
      : (`run.rep.${r.basis !== 'damage' ? r.basis : byListAlone(c) ? 'listed' : r.seen ? 'seen' : 'damage'}` as const);

/**
 * The three figures the verdict rests on, each said in a few words: resale value, max bid, repairs. Heavy damage that no
 * repair price covers (Marhaba) is named in place of the repairs, as on the car's page.
 */
export function LiveTiles({ car: c }: { car: Car }) {
  const { t, f, lang } = useApp();
  const v = isValued(c) ? c : null;
  const max = stopAt(c);
  const heavy = heavyOf(c).length > 0;
  const r = heavy ? null : c.repairs;
  return (
    <div className="rtiles">
      <div className="rtile is-resale">
        <p className="lbl">{t('b.resale')}</p>
        <p className={cx('rtile__v num', !v && 'is-none')}>{v ? <Hide>{f.aed(v.resale)}</Hide> : '—'}</p>
        <p className="rtile__s">
          {v ? basisText(v, t) : t(`run.why.${c.none ?? 'not_enough'}`)}
        </p>
      </div>
      <div className="rtile is-max">
        <p className="lbl">{t(c.forecast ? 'fc.max' : 'v.maxBid')}</p>
        <p className={cx('rtile__v num', max === null && 'is-none')}>{max !== null ? <Hide>{f.aed(max)}</Hide> : '—'}</p>
        <p className="rtile__s">{v ? t('run.maxSub', { pct: f.share(TARGET_MARGIN) }) : t(max !== null ? 'us.hint' : 'run.noResale')}</p>
      </div>
      <div className="rtile is-rep">
        <p className="lbl">{t('fee.repairs')}</p>
        <p className={cx('rtile__v num', !r && 'is-none')}>{r ? <Hide>{`${r.cost > 0 ? '≈ ' : ''}${f.aed(r.cost)}`}</Hide> : '—'}</p>
        <p className="rtile__s">
          {heavy ? t(heavySay('cost', heavyOf(c)), { words: heavyWords(c, lang), house: houseShort(c.house, t) }) : r ? t(repairsFrom(c, r), { house: houseShort(c.house, t) }) : t('fee.repairsNA')}
        </p>
        {r?.other ? (
          <p className="rtile__s">
            <Tpl text={t('run.repOthers', { aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(r.other)}</Hide> }} />
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** What the figures rest on, under the card: the repairs by part of the car, and the cars it is compared with; side by side where
 *  there is room for both (run.css). */
export function LiveDetail({ car }: { car: Car }) {
  const { d } = useDetails(car);
  if (!d) return null;
  return (
    <div className="rnow__more" key={car.id}>
      <LiveRepairs car={car} d={d} />
      <LiveComps car={car} d={d} />
    </div>
  );
}

/**
 * The repairs counted in the cost, by part of the car: those the vehicle test asks for; under them the others, not counted. A car
 * without a report nor declared damage gets the repairs inspected cars of its age needed, each for how often they did; one whose damage is
 * not known yet, a line that says so, and what is counted; nothing to repair, said too.
 */
function LiveRepairs({ car: c, d }: { car: Car; d: CarDetails }) {
  const { t, f } = useApp();
  const r = heavyOf(c).length ? null : d.repairs;
  if (!r) return null;
  // Nothing known of this very car, but what cars of its age need.
  const typical = r.basis === 'typical' && !r.lines.length && !r.unread;
  if (typical && !r.usual?.length) return null;
  const none = r.basis === 'report' && !r.lines.some((l) => !l.other);
  return (
    <div className="rreps">
      <p className="lbl">{t(r.totalled ? 'rp.title' : 'run.reps')}</p>
      {typical && !r.totalled && <p className="rreps__how">{t('run.usualHow', { n: r.of ?? 0 })}</p>}
      {r.unread && <NotKnown car={c} r={r} />}
      <SeenIn r={r} />
      <HitForce car={c} className="rreps__how" />
      {none ? (
        <p className="rreps__how">{t(r.other ? 'tc.repTest0' : 'rp.howNone', { date: r.inspectedAt ? f.long(Date.parse(r.inspectedAt)) : '—' })}</p>
      ) : (
        <RepairParts r={r} />
      )}
      {othersOf(r) > 0 && (
        <>
          <p className="lbl rreps__oth">{t('rp.others')}</p>
          <RepairParts r={r} others />
        </>
      )}
    </div>
  );
}

/** The compared cars shown at once in the live card: a forecast rests on the four closest. */
const COMPS_SHOWN = 4;

/**
 * The cars for sale its resale value comes from, the closest first: their year and mileage, where each is for sale, the
 * price asked and that price brought to this car's year and mileage. Each opens its listing. Above them, what an adjusted
 * price counts with: first that a car that is imported, or counted as such, is worth less, which is most of the difference and
 * reads as the mileage's otherwise. When the average price of the model counts, its credit.
 */
function LiveComps({ car, d }: { car: Car; d: CarDetails }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const c = isValued(car) ? car : null;
  const more = useMore(c ? d.comps.length : 0, COMPS_SHOWN);
  const id = `live-comps-${car.id}`;
  if (!c) return null;
  const title = t(!c.compsTotal ? 'av.srcT' : c.forecast ? 'fc.compsCap' : 'b.compsCap');
  if (locked)
    return c.compsTotal ? (
      <div className="rreps rcomps">
        <p className="lbl">{title}</p>
        <p className="lockline">
          <Icon name="lock" size={16} />
          {t(c.forecast ? 'fc.lockComps' : 'lock.comps', { n: c.compsTotal })}
        </p>
      </div>
    ) : null;
  const rows = d.comps.slice(0, more.rows);
  if (!rows.length && !c.average) return null;
  const isImported = c.valueNotes.includes('imported');
  return (
    <div className="rreps rcomps">
      <p className="lbl">{title}</p>
      {rows.length > 0 && (
        <p className="rreps__how">
          {isImported && (
            <>
              <b>{t(c.specs === 'NA' ? 'run.compsAsImp' : 'run.compsImp', { less: lessOf(c, f) })}</b>{' '}
            </>
          )}
          {t(isImported ? 'run.compsHowImp' : 'run.compsHow')}
          {!c.forecast && ` ${t('run.compsKm')}`}
          {importedAmong(c, rows) && ` ${t('b.compImpHow', { less: lessOf(c, f) })}`}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="rreps__list" id={id}>
          {rows.map((x) => {
            const names = [x.model, x.variant].filter((n): n is string => !!n);
            return (
              <li key={`${x.source}-${x.id}`} className={cx(x.gone && 'is-gone')}>
                <span>
                  <Out className="rcomps__link" href={x.url}>
                    <b className="num">
                      <bdi>{x.year}</bdi> · <bdi>{f.km(x.km)}</bdi>
                    </b>
                  </Out>
                  <small>
                    <InLine of={[...names, ...listingOf(x, t, f)]} />
                  </small>
                </span>
                <span className="rcomps__price num">
                  <b>{f.aed(x.price)}</b>
                  {x.adjusted !== x.price && <small>{t('run.adj', { aed: f.aed(x.adjusted) })}</small>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <MoreButton more={more} controls={id} />
      {c.average && (
        <p className="rreps__how">
          <Tpl text={t('av.foot', CREDIT_KEYS)} parts={AVERAGE_CREDIT} />
        </p>
      )}
    </div>
  );
}

function Row({ lot, at, live, panel }: { lot: RunLot; at: number; live: boolean; panel?: InPanel }) {
  const { t, f, canSee } = useApp();
  const c = lot.car;
  // Without a bid, the amount would be the price it started at.
  const noBid = lot.closed && !lot.unknown && resultOf(c, at)?.why === 'noBid';
  const name = (
    <>
      {c.name}
      {c.year !== null && <span className="rrow__yr num"> {c.year}</span>}
    </>
  );
  return (
    <Locked on={hasAnalysis(c) && !(panel?.sees ?? canSee)(c.id)}>
      <li className={cx('rrow', lot.closed && 'is-closed', panel && 'is-bare', live && 'has-out')} data-k={c.id}>
        <span className="rrow__when">
          {lot.closed ? <span className="num">{f.time(c.endsAt)}</span> : <Left lot={lot} at={at} />}
          <Pushed lot={lot} at={at} short />
        </span>
        {!panel && (
          <span className="rrow__img">
            <CarPhoto car={c} />
          </span>
        )}
        <span className="rrow__name">{live ? <a href={lotHref(c.id)}>{name}</a> : name}</span>
        <span className="rrow__figs">
          <span className={cx('rrow__bid', noBid && 'is-none')}>
            {lot.closed && !lot.unknown && !noBid && <span className="sr">{t('run.lastBidT')} </span>}
            {noBid ? t('oc.noBid') : <Bid lot={lot} at={at} />}
          </span>
          <MiniVerdict car={c} unknown={lot.unknown} at={lot.unknown ? null : at} words />
        </span>
        {live && <HouseIcon car={c} onGo={panel?.go} />}
      </li>
    </Locked>
  );
}

/**
 * The rows glide to their new place when the order changes (a close, a late bid), and a new one comes in from the side
 * given (px: from below, positive; from above, negative). Nothing moves for whoever asked for less motion, nor in a list
 * out of sight (folded): it shows where it is once opened.
 */
export function useFlip(list: RefObject<HTMLOListElement | null>, from: number) {
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || el.closest('details:not([open])') || !el.getClientRects().length) {
      tops.current.clear();
      return;
    }
    const seen = new Map<string, number>();
    const first = tops.current.size === 0;
    for (const li of Array.from(el.children) as HTMLElement[]) {
      const k = li.dataset.k;
      if (!k) continue;
      const top = li.offsetTop;
      seen.set(k, top);
      if (isStill() || first) continue;
      const was = tops.current.get(k);
      if (was === undefined) li.animate([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'ease-out' });
      else if (was !== top) li.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    tops.current = seen;
  });
}
