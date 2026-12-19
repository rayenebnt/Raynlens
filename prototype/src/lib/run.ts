// The sale being played, lot by lot: what closes next, what just closed, each lot at its current bid. Live, from the
// Raynlens server, when it serves the page and an Emirates Auction sale is under way (lib/live.ts keeps its bids and
// ends current). Without the server, a replay: the Emirates Auction sale the collector last followed, from its bids and
// ends as they were recorded (data/tape.json, written with the snapshot), at their own pace, labelled as such.
//
// Only Emirates Auction publishes its bids as they come. Marhaba sells in its hall, and its live room needs an account;
// Al Wataneya's offers stay sealed until the close.

import { useRef, useSyncExternalStore } from 'react';
import { load, save } from './app';
import { carAt, carOf, type Car } from './car';
import { useLive } from './live';
import { carsOfSale, isLiveSale, SALES } from './sales';
import { snapshot, type SnapshotLot } from './snapshot';
import { useNow } from './time';

// ---------------------------------------------------------------- what the page shows

export interface RunLot {
  /** The lot at its bid now. Its end is on the sale's clock (Run.at). */
  car: Car;
  closed: boolean;
  /** Its price is not known yet: in the replay, no bid of it was recorded so far (it was set before the recording). */
  unknown: boolean;
  /** When its bid last moved, on the sale's clock (ms), and the bid before (null: its first price seen). */
  movedAt: number | null;
  prev: number | null;
  /** When a late bid last pushed its end back, on the sale's clock (ms), and by how long (ms). */
  pushedAt: number | null;
  pushedBy: number;
}

export interface Run {
  /** Live from the server, or the replay of a recorded sale. */
  source: 'live' | 'replay';
  /** The sale's day in Dubai, yyyy-mm-dd. */
  day: string;
  /** The sale's clock (ms): now, live; in the replay, the moment of the recorded sale. */
  at: number;
  /** Still open, the soonest to close first. */
  open: RunLot[];
  /** Closed, the last one first. */
  closed: RunLot[];
}

/** How long a bid that moved stays lit, and a pushed end stays marked. */
export const FRESH_MS = 2_500;
export const PUSHED_MS = 8_000;

export const isFresh = (l: RunLot, at: number) => l.movedAt !== null && at - l.movedAt < FRESH_MS;
export const isPushed = (l: RunLot, at: number) => l.pushedAt !== null && at - l.pushedAt < PUSHED_MS;

const byEnd = (a: RunLot, b: RunLot) => a.car.endsAt - b.car.endsAt || a.car.id.localeCompare(b.car.id, 'en', { numeric: true });

// ---------------------------------------------------------------- live, from the server

interface Seen {
  bid: number;
  end: number;
  movedAt: number | null;
  prev: number | null;
  pushedAt: number | null;
  pushedBy: number;
}
/** Each lot as the page last saw it, to tell when its bid moved and its end was pushed back. */
const seen = new Map<string, Seen>();

function follow(c: Car, now: number): RunLot {
  let s = seen.get(c.id);
  if (!s) seen.set(c.id, (s = { bid: c.bid, end: c.endsAt, movedAt: null, prev: null, pushedAt: null, pushedBy: 0 }));
  if (c.bid !== s.bid) {
    s.prev = s.bid;
    s.bid = c.bid;
    s.movedAt = now;
  }
  if (c.endsAt > s.end) {
    s.pushedAt = now;
    s.pushedBy = c.endsAt - s.end;
  }
  s.end = c.endsAt;
  return { car: c, closed: c.endsAt <= now, unknown: false, movedAt: s.movedAt, prev: s.prev, pushedAt: s.pushedAt, pushedBy: s.pushedBy };
}

/** Today's Emirates Auction sale, while it is played: its lots, open and closed. */
function liveRun(now: number): Run | null {
  const sale = SALES.find((s) => s.house === 'ea' && isLiveSale(s, now));
  if (!sale) return null;
  const lots = carsOfSale(sale).map((c) => follow(c, now));
  return {
    source: 'live',
    day: sale.id,
    at: now,
    open: lots.filter((l) => !l.closed).sort(byEnd),
    closed: lots.filter((l) => l.closed).sort((a, b) => byEnd(b, a)),
  };
}

// ---------------------------------------------------------------- the replay of a recorded sale

/** One change of a lot: seconds after the recording's start, the lot (its place in `lots`), price, bids, end (seconds). */
type TapeEvent = [t: number, lot: number, price: number | null, bids: number, endsAt: number | null];

/** data/tape.json: the lots as they stood at the recording's start, then every change, in order. */
interface Tape {
  day: string;
  from: string;
  to: string;
  lots: SnapshotLot[];
  events: TapeEvent[];
}

/** The busy part of the sale: 20 lots closing within 10 minutes. The replay plays it, from a little before, in a loop. */
const BUSY_LOTS = 20;
const BUSY_S = 600;
const BEFORE_S = 180;
const AFTER_S = 60;

class Replay {
  readonly day: string;
  private readonly from: number;
  private readonly start: number;
  private readonly end: number;
  private readonly lots: SnapshotLot[];
  private readonly base: Car[];
  private readonly events: TapeEvent[];
  private price: (number | null)[] = [];
  private bids: number[] = [];
  private ends: number[] = [];
  private moved: (number | null)[] = [];
  private prev: (number | null)[] = [];
  private pushed: (number | null)[] = [];
  private pushedBy: number[] = [];
  /** The next change to play. */
  private k = 0;
  /** Where the replay stands, in seconds after the recording's start. */
  private t: number;
  /** The page's clock (ms) when this loop was at `start`. */
  private wall0: number;
  private pausedAt: number | null = null;
  run: Run;

  constructor(tape: Tape, wall: number, at: number | null) {
    this.day = tape.day;
    this.from = Date.parse(tape.from);
    this.lots = tape.lots;
    this.events = tape.events;
    const sheets = snapshot().photoSheets;
    this.base = tape.lots.map((l) => carOf(l, sheets));

    // Where the busy part starts and ends, from each lot's last end.
    const last = tape.lots.map((l) => this.endOf(l));
    for (const e of tape.events) if (e[4] !== null) last[e[1]] = e[4];
    const closes = last.filter(Number.isFinite).sort((a, b) => a - b);
    const n = closes.length;
    let start = 0;
    let end = closes[n - 1] ?? 0;
    const i = closes.findIndex((c, i) => i + BUSY_LOTS <= n && closes[i + BUSY_LOTS - 1]! - c <= BUSY_S);
    if (i >= 0) {
      let j = n - 1;
      while (j >= BUSY_LOTS - 1 && closes[j]! - closes[j - BUSY_LOTS + 1]! > BUSY_S) j--;
      start = Math.max(0, closes[i]! - BEFORE_S);
      end = closes[j]! + AFTER_S;
    }
    if (at !== null && at >= 0 && at < end - 60) start = at;
    this.start = start;
    this.end = Math.max(end, start + 60);

    this.wall0 = wall;
    this.t = start;
    this.reset();
    this.apply(start);
    this.run = this.build();
  }

  private endOf(l: SnapshotLot): number {
    return l.endsAt ? (Date.parse(l.endsAt) - this.from) / 1000 : Infinity;
  }

  /** Back to the lots as they stood at the recording's start. */
  private reset(): void {
    this.price = this.lots.map((l) => l.price);
    this.bids = this.lots.map((l) => l.bids);
    this.ends = this.lots.map((l) => this.endOf(l));
    this.moved = this.lots.map(() => null);
    this.prev = this.lots.map(() => null);
    this.pushed = this.lots.map(() => null);
    this.pushedBy = this.lots.map(() => 0);
    this.k = 0;
  }

  /** Plays the changes up to `t`. */
  private apply(t: number): void {
    const ev = this.events;
    while (this.k < ev.length && ev[this.k]![0] <= t) {
      const [at, i, price, bids, end] = ev[this.k++]!;
      const was = this.price[i] ?? null;
      if (price !== null && price !== was) {
        this.prev[i] = was;
        this.moved[i] = at;
        this.price[i] = price;
      }
      this.bids[i] = bids;
      if (end !== null) {
        const before = this.ends[i]!;
        if (end > before) {
          this.pushed[i] = at;
          this.pushedBy[i] = end - before;
        }
        this.ends[i] = end;
      }
    }
  }

  private build(): Run {
    const ms = (s: number | null) => (s === null ? null : this.from + s * 1000);
    const open: RunLot[] = [];
    const closed: RunLot[] = [];
    this.base.forEach((b, i) => {
      const price = this.price[i] ?? null;
      const end = this.ends[i]!;
      const car = { ...carAt(b, price ?? 0, this.bids[i]!), endsAt: this.from + end * 1000 };
      const lot: RunLot = {
        car,
        closed: end <= this.t,
        unknown: price === null,
        movedAt: ms(this.moved[i] ?? null),
        prev: this.prev[i] ?? null,
        pushedAt: ms(this.pushed[i] ?? null),
        pushedBy: this.pushedBy[i]! * 1000,
      };
      (lot.closed ? closed : open).push(lot);
    });
    open.sort(byEnd);
    closed.sort((a, b) => byEnd(b, a));
    return { source: 'replay', day: this.day, at: this.from + this.t * 1000, open, closed };
  }

  /** The replay at the page's clock: it runs at the sale's own pace, and starts the busy part again at its end. */
  tick(wall: number): void {
    if (this.pausedAt !== null) return;
    let t = this.start + (wall - this.wall0) / 1000;
    if (t >= this.end) {
      const span = this.end - this.start;
      this.wall0 += Math.floor((t - this.start) / span) * span * 1000;
      t = this.start + (wall - this.wall0) / 1000;
      this.reset();
    }
    this.apply(t);
    this.t = t;
    this.run = this.build();
  }

  pause(wall: number): void {
    if (this.pausedAt === null) this.pausedAt = wall;
  }

  resume(wall: number): void {
    if (this.pausedAt === null) return;
    this.wall0 += wall - this.pausedAt;
    this.pausedAt = null;
  }
}

/** A start asked in the address, for a look at one moment of the sale: ?runAt=20:20 (Dubai time). */
function atAsked(tape: Tape): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('runAt') ?? '');
  if (!m) return null;
  const at = Date.parse(`${tape.day}T${m[1]!.padStart(2, '0')}:${m[2]}:00+04:00`);
  return Number.isFinite(at) ? (at - Date.parse(tape.from)) / 1000 : null;
}

let replay: Replay | null = null;
let loading = false;
let paused = false;
const listeners = new Set<() => void>();
let timer: number | undefined;

const emit = () => {
  for (const l of listeners) l();
};

/** The recorded sale, read once, when a part of the page first shows it. */
function loadTape(): void {
  if (loading) return;
  loading = true;
  fetch('./data/tape.json', { cache: 'no-cache' })
    .then((res) => (res.ok ? (res.json() as Promise<Tape>) : null))
    .then((tape) => {
      if (!tape?.lots?.length) return;
      replay = new Replay(tape, Date.now(), atAsked(tape));
      if (paused) replay.pause(Date.now());
      emit();
    })
    .catch(() => {
      /* no recorded sale beside the page: nothing to replay */
    });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (timer === undefined)
    timer = window.setInterval(() => {
      if (!replay || paused) return;
      replay.tick(Date.now());
      emit();
    }, 1000);
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

const subscribeReplay = (cb: () => void) => {
  loadTape();
  return subscribe(cb);
};
const nothing = () => () => {};

// ---------------------------------------------------------------- the hooks

/**
 * The sale being played: live from the server during an Emirates Auction sale; without the server, the replay of the
 * sale last recorded. Null: no sale to show (the server serves the page, and no Emirates Auction sale is under way).
 */
export function useRun(): Run | null {
  const { state } = useLive();
  const now = useNow();
  const replaying = state === 'file';
  const replayed = useSyncExternalStore(replaying ? subscribeReplay : nothing, () => (replaying ? (replay?.run ?? null) : null));
  const stopped = useRunPaused();
  const last = useRef<Run | null>(null);
  const run = replaying ? replayed : liveRun(now);
  // Paused: the page keeps what it showed (the replay itself stops).
  if (stopped && last.current) return last.current;
  last.current = run;
  return run;
}

/** Whether the person paused the sale's display. */
export function useRunPaused(): boolean {
  return useSyncExternalStore(subscribe, () => paused);
}

export function setRunPaused(on: boolean): void {
  paused = on;
  if (replay) {
    if (on) replay.pause(Date.now());
    else replay.resume(Date.now());
  }
  emit();
}

// ---------------------------------------------------------------- the two proposals (temporary)

/** Which way the site shows the sale for now: A, a band that scrolls under the top bar; B, a board of the closes. */
export type RunPick = 'a' | 'b';
const PICK_KEY = 'raynlens.run';

function firstPick(): RunPick {
  const asked = new URLSearchParams(location.search).get('run');
  if (asked === 'a' || asked === 'b') {
    save(PICK_KEY, asked);
    return asked;
  }
  const saved = load<string>(PICK_KEY, 'a');
  return saved === 'b' ? 'b' : 'a';
}

let pick: RunPick = firstPick();
const pickListeners = new Set<() => void>();

export function usePick(): RunPick {
  return useSyncExternalStore(
    (cb) => {
      pickListeners.add(cb);
      return () => pickListeners.delete(cb);
    },
    () => pick,
  );
}

export function setPick(p: RunPick): void {
  pick = p;
  save(PICK_KEY, p);
  for (const l of pickListeners) l();
}

/** Whether the switch between the two proposals shows: not when the address asks for one picture (?run=…&bare). */
export const PICK_SHOWN = !new URLSearchParams(location.search).has('bare');
