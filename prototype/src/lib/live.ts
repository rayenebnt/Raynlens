// Follows the Raynlens server, when it serves the page: each new bid, online or in a hall that is followed, the lots that
// appear or change, and where its collection stands. The lots come first with the number of their last change (lib/snapshot.ts); the page then asks for
// the changes after it, as server-sent events, and puts them in the lists of lib/data.ts. It draws them at most once a
// second, all together, so that the figures of one drawing always agree.
//
// Without the server (the page alone, or the server not answering), the page keeps the data of its own file.
//
// With real accounts (lib/account.ts), what the lots hold depends on who asks: the analyses whole for a paid plan, without
// their figures otherwise. The page reads them again, with the account, whenever that changes: the server says so
// ('reload') when it sees it first, the page itself after logging in or out, a payment or the free analysis (renewLive).

import { useSyncExternalStore } from 'react';
import { publish, takeAll, takeBid, takeDataAt, takeHallBid, takeLots, takeTeaser } from './data';
import { loseHalls, takeHalls, type HallNow, type Rooms } from './hall-now';
import { ACCOUNTS_ON, readAccount } from './account';
import { forgetDetails } from './details';
import type { PackedLots } from './light';
import { HOUSES_PARAM } from './lot';
import { REPAIRS_PARAM } from './repair-ops';
import { apiBase, EXTENSION_SERVER, keyParam, NeedKey, readLive, snapshot, type Pub, type SnapshotLot, type Teaser } from './snapshot';

/**
 * file        the page reads its own file: the data of one moment
 * connecting  the page asks the server for the changes
 * live        the server follows the sale, and the page follows the server
 * paused      the server does not read the sale for now (Emirates Auction asked it to wait, or it only serves its data)
 * lost        the page lost the server: it tries again by itself, and catches up on what it missed
 */
export type LiveState = 'file' | 'connecting' | 'live' | 'paused' | 'lost';

export interface Live {
  state: LiveState;
  /** When the server last received a bid from Emirates Auction (ms), or null. */
  lastBidAt: number | null;
  /** Goes up at each drawing of new data. */
  version: number;
}

/** The status the server sends every half minute (server/src/main.ts): only what the page reads of it. */
interface Status {
  collecting?: boolean;
  collector?: { live?: string; lastBidAt?: string | null; lastListAt?: string | null; pausedUntil?: string | null } | null;
}

/** At most one drawing a second: near the closes, bids come several a second. */
const DRAW_EVERY_MS = 1_000;
/** How long a bid that just moved stays lit. */
const FRESH_MS = 2_500;
/** If the server cannot give the lots again, the page tries again this long after. */
const RETRY_MS = 5_000;
/** The changes kept while the lots are read again: the older ones are in the next reading anyway. */
const WAITING_MAX = 5_000;
/** Cut this many times in a row before the server said a word, the page no longer asks for what follows its lots: it reads them again, for its
 *  figures not to stay those of an hour long past. */
const SILENT_MOST = 5;

let live: Live = { state: apiBase() && snapshot().live ? 'connecting' : 'file', lastBidAt: null, version: 0 };
const listeners = new Set<() => void>();

function set(change: Partial<Live>) {
  live = { ...live, ...change };
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Where the page stands with the server; the page draws again when it changes, and at each drawing of new data. */
export function useLive(): Live {
  return useSyncExternalStore(subscribe, () => live);
}

export const liveNow = () => live;

// ---------------------------------------------------------------- drawing the changes

/** The cars whose bid moved since the last drawing, then when each was drawn. */
const moved = new Set<string>();
const movedAt = new Map<string, number>();
let drawTimer: number | undefined;
let drawnAt = 0;

function draw() {
  drawTimer = undefined;
  drawnAt = Date.now();
  publish();
  for (const id of moved) movedAt.set(id, drawnAt);
  moved.clear();
  set({ version: live.version + 1 });
}

/** Draws the changes, at most once a second. */
function changed() {
  if (drawTimer !== undefined) return;
  drawTimer = window.setTimeout(draw, Math.max(0, drawnAt + DRAW_EVERY_MS - Date.now()));
}

/** True for a moment after a live bid moved the car's price: its amount then lights up (components/bits.tsx). */
export function freshBid(id: string): boolean {
  const at = movedAt.get(id);
  return at !== undefined && Date.now() - at < FRESH_MS;
}

// ---------------------------------------------------------------- the connection

interface Cursor {
  run: string;
  seq: number;
}

const cursorOf = (id: string): Cursor | null => {
  const m = /^([0-9a-z]+)\.(\d+)$/.exec(id);
  return m ? { run: m[1], seq: Number(m[2]) } : null;
};
/** Whether a change comes before another; a run of the server is named by when it began. */
const isBefore = (a: Cursor, b: Cursor) => (a.run === b.run ? a.seq < b.seq : parseInt(a.run, 36) < parseInt(b.run, 36));

let renew: (() => void) | null = null;

/**
 * The person logged in or out, paid, or opened their free analysis: the lots again as they may now see them, then the
 * changes after them, on a new connection (the server sends each viewer their own).
 */
export function renewLive(): void {
  renew?.();
}

/** Starts following the server, if it serves the page. Returns how to stop. */
export function startLive(): () => void {
  const api = apiBase();
  const first = snapshot().live;
  if (!api || !first) return () => {};

  let at: Cursor = { run: first.run, seq: first.seq };
  let source: EventSource | null = null;
  let stopped = false;
  /** While the lots are read again, the changes wait, then those after the new reading go in. */
  let reloading: Promise<void> | null = null;
  let waiting: { cursor: Cursor; take(): void }[] = [];
  let retry: number | undefined;
  /** Each reading of the lots, so that one started before the viewer changed is left aside. */
  let reading = 0;
  /** The connections cut one after another before the server said a word. */
  let silent = 0;
  /** Where the server was as it said to read the lots again: a browser started again on the pages it had open gives, while they load, the copy it
   *  kept of what they ask for, however old. */
  let least: Cursor | null = null;

  /** A change in order: in this run of the server, after the last one taken. */
  function take(id: string, apply: () => void) {
    const c = cursorOf(id);
    if (!c) return;
    if (reloading) {
      waiting.push({ cursor: c, take: apply });
      if (waiting.length > WAITING_MAX) waiting.splice(0, waiting.length - WAITING_MAX);
      return;
    }
    if (c.run !== at.run || c.seq <= at.seq) return;
    at = c;
    apply();
    changed();
  }

  /** Reads the lots again, until the server gives them; `then` comes after. */
  async function reload(then?: () => void): Promise<void> {
    const mine = ++reading;
    try {
      // With accounts, the account comes with the lots: its plan, and the car of its free analysis, whole.
      const [s] = await Promise.all([readLive(api!), ACCOUNTS_ON ? readAccount().catch(() => null) : null]);
      if (stopped || mine !== reading) return;
      if (least && s.live && isBefore(s.live, least)) throw new Error('an old copy');
      takeAll(s);
      if (s.live) at = { run: s.live.run, seq: s.live.seq };
      const after = waiting.filter((w) => w.cursor.run === at.run && w.cursor.seq > at.seq).sort((a, b) => a.cursor.seq - b.cursor.seq);
      for (const w of after) {
        at = w.cursor;
        w.take();
      }
      waiting = [];
      reloading = null;
      changed();
      then?.();
    } catch (err) {
      if (stopped || mine !== reading) return;
      // Its access code is no longer taken: from the start, the page asks for it (main.ts).
      if (err instanceof NeedKey) return location.reload();
      retry = window.setTimeout(() => void reload(then), RETRY_MS);
    }
  }

  function readAgain(from: Cursor | null) {
    least = from;
    if (reloading) return;
    reloading = reload();
  }

  function onStatus(text: string) {
    let s: Status;
    try {
      s = JSON.parse(text) as Status;
    } catch {
      return;
    }
    const c = s.collector;
    if (c?.lastListAt) takeDataAt(Date.parse(c.lastListAt));
    const following = s.collecting === true && !!c && c.live === 'Connected' && !c.pausedUntil;
    set({ state: following ? 'live' : 'paused', lastBidAt: c?.lastBidAt ? Date.parse(c.lastBidAt) : live.lastBidAt });
  }

  function open() {
    // After this, the browser itself comes back after a cut, giving the last change it saw (Last-Event-ID).
    const es = new EventSource(`${api}live?since=${encodeURIComponent(`${at.run}.${at.seq}`)}${EXTENSION_SERVER ? '' : '&light=1'}&${REPAIRS_PARAM}&${HOUSES_PARAM}${keyParam()}`);
    source = es;
    es.addEventListener('bid', (e) => {
      const d = JSON.parse(e.data) as { id: number; price: number | null; bids: number; endsAt: string | null; pub?: Pub };
      take(e.lastEventId, () => {
        if (takeBid(d.id, d.price, d.bids, d.endsAt, d.pub)) moved.add(String(d.id));
      });
    });
    es.addEventListener('hallbid', (e) => {
      const d = JSON.parse(e.data) as { id: string; bid: number; pub?: Pub };
      take(e.lastEventId, () => {
        if (takeHallBid(d.id, d.bid, d.pub)) moved.add(d.id);
      });
    });
    // The counters' totals, to a viewer without a paid plan, when they change.
    es.addEventListener('teaser', (e) => {
      try {
        takeTeaser(JSON.parse(e.data) as Teaser);
        changed();
      } catch {
        /* not one */
      }
    });
    es.addEventListener('lots', (e) => {
      const d = JSON.parse(e.data) as { lots: SnapshotLot[] | PackedLots; drop: (number | string)[] };
      take(e.lastEventId, () => {
        for (const id of takeLots(d.lots, d.drop)) moved.add(id);
      });
    });
    // Where the sales in the hall stand, whole each time: drawn at once, the page goes on with the hall.
    es.addEventListener('halls', (e) => {
      try {
        const { halls, rooms, shut } = JSON.parse(e.data) as { halls: HallNow[]; rooms?: Rooms; shut?: string[] };
        takeHalls(halls, rooms, shut);
      } catch {
        /* not one */
      }
    });
    es.addEventListener('reload', (e) => readAgain(cursorOf(e.lastEventId)));
    // It comes with each connection, after what the page missed.
    es.addEventListener('status', (e) => {
      silent = 0;
      onStatus(e.data);
    });
    es.onerror = () => {
      if (stopped) return;
      loseHalls();
      set({ state: 'lost' });
      if (++silent >= SILENT_MOST) {
        silent = 0;
        es.close();
        source = null;
        reloading = reload(open);
        return;
      }
      // Closed for good (the server answered with an error): open again a little later, from the last change taken.
      if (es.readyState === EventSource.CLOSED) {
        source = null;
        retry = window.setTimeout(open, RETRY_MS);
      }
    };
  }

  open();
  renew = () => {
    if (stopped) return;
    source?.close();
    source = null;
    window.clearTimeout(retry);
    forgetDetails();
    reloading = reload();
    open();
  };
  return () => {
    stopped = true;
    renew = null;
    source?.close();
    window.clearTimeout(retry);
  };
}
