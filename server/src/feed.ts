// The cars of the sale as the site reads them, kept current as the collector learns more. Each change gets a number, so
// that a browser can follow them one by one, and catch up after losing its connection for a moment:
//   bid    a new bid on a lot: its price, its number of bids and its end, which a late bid pushes back
//   lots   lots that appeared or changed (a description, a resale value, an inspection report read, a lot that closed),
//          and lots to drop
//   reload too much changed at once: read all the lots again
import { indexListings } from '../../collector/src/compare.ts';
import { dubaiDay } from '../../collector/src/marhaba.ts';
import type { MhCar } from '../../collector/src/marhaba.ts';
import type { BidUpdate } from '../../collector/src/normalize.ts';
import type { PhotoSheets, PhotoSpot } from '../../collector/src/sheets.ts';
import type { LotRow, Store } from '../../collector/src/store.ts';
import { hallSalesOf, lotView, mhLotView, mhPassesOf, repairBookOf, repairPricesOf } from '../../collector/src/view.ts';
import type { Snapshot, SnapshotLot } from '../../collector/src/view.ts';

export type Change =
  | { type: 'bid'; id: number; price: number | null; bids: number; endsAt: string | null }
  /**
   * `drop`: lots withdrawn before their end, or closed long enough ago to leave the sale; Emirates Auction's by their
   * number, Marhaba's as "mh-<number>" (sold, gone from its site, or their sale passed).
   */
  | { type: 'lots'; lots: SnapshotLot[]; drop: (number | string)[] }
  | { type: 'reload' };

export interface FeedEvent {
  /** `run.seq`: the server's run, then the change's number in it. */
  id: string;
  seq: number;
  at: string;
  change: Change;
}

/** On the server each photo stands alone: a "sheet" of one photo, which the site draws the same way. */
export const ALONE: PhotoSheets = { width: 320, height: 180, photoWidth: 320, photoHeight: 180 };

/** Closed lots stay this long in the sale, so that a follower sees how a car ended. */
export const CLOSED_KEPT_MS = 48 * 3_600_000;
/** Past this many lots changed at once (the hourly resale reading can move many values), browsers read all the lots again. */
const MAX_LOTS_IN_EVENT = 200;
/** Changes kept to replay to a browser that lost its connection for a moment. */
const KEPT = 5_000;
/** The lot pages arrive one by one: their changes go out together, this long after the first. */
const BATCH_MS = 1_500;

/** A lot's key in the sale: its house and its number (two houses can use the same number). */
export const keyOf = (l: Pick<SnapshotLot, 'house' | 'id'>) => (l.house === 'mh' ? `mh-${l.id}` : String(l.id));
/** How a dropped lot is named to the browsers: Emirates Auction's lots by their number, Marhaba's by their key. */
const dropName = (key: string): number | string => (key.startsWith('mh-') ? key : Number(key));

export function createFeed(
  store: Store,
  photoOf: (row: LotRow) => PhotoSpot | null,
  now = () => new Date().toISOString(),
  mhPhotoOf: (car: MhCar) => PhotoSpot | null = () => null,
) {
  const since = now();
  // An id for this run of the server: a browser that followed another run reads all the lots again.
  const run = Date.parse(since).toString(36);
  let seq = 0;
  let index = indexListings(store.valueListings());
  // The inspection reports read, and what inspected cars need, for the lots without one.
  const readBook = () => repairBookOf(store.reports(), store.reportedLots());
  let book = readBook();
  let bookStale = false;
  let counts = { open: 0, withDetails: 0 };
  const lots = new Map<string, SnapshotLot>();
  /** Each lot as JSON, to tell a real change from a new reading of the same facts. */
  const json = new Map<string, string>();
  const kept: FeedEvent[] = [];
  const listeners = new Set<(e: FeedEvent) => void>();
  let pending = new Set<number>();
  let timer: NodeJS.Timeout | null = null;
  /** Once stopped (the server shuts down, then closes the store), the lot pages still being read change nothing. */
  let stopped = false;

  function emit(change: Change) {
    seq += 1;
    const e: FeedEvent = { id: `${run}.${seq}`, seq, at: now(), change };
    kept.push(e);
    if (kept.length > KEPT) kept.splice(0, kept.length - KEPT);
    for (const l of listeners) {
      try {
        l(e);
      } catch {
        // A follower that fails is the web server's to drop; the others still hear the change.
      }
    }
  }

  function viewOf(row: LotRow): SnapshotLot | null {
    const v = lotView(row, index, book);
    return v ? { ...v, photo: photoOf(row), status: row.status === 'closed' ? 'closed' : 'open' } : null;
  }

  /** Marhaba's cars of the sales to come, from today on (Dubai time): its reading every half hour refreshes them. */
  function mhViews(): SnapshotLot[] {
    const sales = new Map(store.mhSales().map((s) => [s.id, s]));
    const runs = store.mhRuns();
    return store.mhCars(dubaiDay(new Date(now()))).flatMap((c) => {
      const v = mhLotView(c, c.saleId === null ? null : (sales.get(c.saleId) ?? null), index, mhPassesOf(c, runs, sales));
      return v ? [{ ...v, photo: mhPhotoOf(c), status: 'open' as const }] : [];
    });
  }

  /** Puts a lot's new view in place; true when it changed. */
  function put(v: SnapshotLot): boolean {
    const k = keyOf(v);
    const s = JSON.stringify(v);
    if (json.get(k) === s) return false;
    lots.set(k, v);
    json.set(k, s);
    return true;
  }

  function drop(key: string): boolean {
    json.delete(key);
    return lots.delete(key);
  }

  /** The rows the sale shows: the open lots, and those closed in the last two days. */
  function rows(): LotRow[] {
    const open = store.lots('open');
    counts = { open: open.length, withDetails: 0 };
    const closed = store.closedSince(new Date(Date.parse(now()) - CLOSED_KEPT_MS).toISOString());
    return [...open, ...closed];
  }

  /** Reads every lot again and tells what changed. `resale`: the resale sites were read, their listings change the values. */
  function refresh(resale = false): void {
    if (resale) {
      index = indexListings(store.valueListings());
    }
    book = readBook();
    bookStale = false;
    const changed: SnapshotLot[] = [];
    const seen = new Set<string>();
    for (const row of rows()) {
      const v = viewOf(row);
      if (!v) continue;
      seen.add(keyOf(v));
      if (row.status === 'open' && row.detail) counts.withDetails += 1;
      if (put(v)) changed.push(v);
    }
    for (const v of mhViews()) {
      seen.add(keyOf(v));
      if (put(v)) changed.push(v);
    }
    const dropped = [...lots.keys()].filter((k) => !seen.has(k));
    for (const k of dropped) drop(k);
    if (!changed.length && !dropped.length) return;
    if (changed.length + dropped.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
    else emit({ type: 'lots', lots: changed, drop: dropped.map(dropName) });
  }

  function flush(): void {
    timer = null;
    if (bookStale) {
      book = readBook();
      bookStale = false;
    }
    const ids = [...pending];
    pending = new Set();
    const changed: SnapshotLot[] = [];
    const dropped: number[] = [];
    for (const id of ids) {
      const row = store.getLot(id);
      const v = row && (row.status === 'open' || row.status === 'closed') ? viewOf(row) : null;
      if (v) {
        if (put(v)) changed.push(v);
      } else if (drop(String(id))) dropped.push(id);
    }
    if (changed.length || dropped.length) emit({ type: 'lots', lots: changed, drop: dropped });
  }

  function touch(id: number): void {
    if (stopped) return;
    pending.add(id);
    timer ??= setTimeout(flush, BATCH_MS);
  }

  // The first reading: nobody follows yet, so it tells nothing.
  for (const row of rows()) {
    const v = viewOf(row);
    if (!v) continue;
    if (row.status === 'open' && row.detail) counts.withDetails += 1;
    put(v);
  }
  for (const v of mhViews()) put(v);

  return {
    refresh,

    /** A lot's page was read: its new view goes out with the others read meanwhile. */
    touch,

    /** A lot's inspection report was read: its repairs go out with the next lots read. */
    report(id: number): void {
      bookStale = true;
      touch(id);
    },

    /** A bid from the live channel, already in the store. Lots the sale does not show (not cars, not known yet) are left. */
    bid(b: BidUpdate): void {
      const lot = lots.get(String(b.id));
      if (!lot) return;
      const price = b.price ?? lot.price;
      const bids = b.bids ?? lot.bids;
      const endsAt = b.endsAt ?? lot.endsAt;
      // A bid on a closed lot opens it again, as the store does.
      if (price === lot.price && bids === lot.bids && endsAt === lot.endsAt && lot.status !== 'closed') return;
      put({ ...lot, price, bids, endsAt, status: 'open' });
      emit({ type: 'bid', id: b.id, price, bids, endsAt });
    },

    /**
     * Every lot of the sale now, the soonest to close first, with the number of the last change they include. Their
     * date is that of the last full reading of the sale: the bids that came since are in them too.
     */
    snapshot(): Snapshot {
      const list = [...lots.values()].sort((a, b) => (a.endsAt ?? '').localeCompare(b.endsAt ?? '') || a.id - b.id);
      const ea = list.filter((l) => l.house === 'ea');
      const mh = list.filter((l) => l.house === 'mh');
      return {
        at: store.lastPullAt() ?? now(),
        auction: { name: 'Emirates Auction', open: counts.open, cars: ea.filter((l) => l.status !== 'closed').length, withDetails: counts.withDetails },
        marhaba: hallSalesOf(store.mhSales(), mh, store.lastMhPullAt(), dubaiDay(new Date(now()))),
        resale: [{ name: 'Cars24', listed: index.listed }],
        photoSheets: ALONE,
        lots: list,
        repairPrices: repairPricesOf(book),
        live: { run, seq, since },
      };
    },

    /**
     * The changes after `cursor` (`run.seq`, as an event's id), to catch up; null when they cannot be replayed
     * (another run of the server, or too long ago): the follower must read all the lots again.
     */
    after(cursor: string): FeedEvent[] | null {
      const m = /^([0-9a-z]+)\.(\d+)$/.exec(cursor);
      if (!m || m[1] !== run) return null;
      const from = Number(m[2]);
      if (from > seq) return null;
      if (from === seq) return [];
      const first = kept[0]?.seq ?? seq + 1;
      if (from < first - 1) return null;
      return kept.filter((e) => e.seq > from);
    },

    subscribe(listener: (e: FeedEvent) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    get cursor(): string {
      return `${run}.${seq}`;
    },

    state() {
      return { run, seq, since, lots: lots.size };
    },

    stop(): void {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      pending.clear();
    },
  };
}

export type Feed = ReturnType<typeof createFeed>;
