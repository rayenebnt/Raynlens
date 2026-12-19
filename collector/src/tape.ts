// One Emirates Auction sale as the live channel played it: its lots as they stood a little before their closes began,
// then each change of their price, number of bids or end, until the last one closed. The site plays it again when there
// is no sale it can follow live (prototype/src/lib/run.ts). Only what the collector recorded: before a lot's first
// recorded bid its price is not known, unless it never moved.
import type { BidRow, EndChange, LotRow, Store } from './store.ts';
import type { SnapshotLot } from './view.ts';

/** A change of one lot: seconds after the tape's start, the lot's place in `lots`, its price, its bids, its end (seconds after the start). */
export type TapeEvent = [t: number, lot: number, price: number | null, bids: number, endsAt: number | null];

export interface SaleTape {
  /** The day of the sale in Dubai, yyyy-mm-dd. */
  day: string;
  /** UTC: where the tape starts, a little before the first close, and where it ends, at the last close. */
  from: string;
  to: string;
  /** The lots as they stood at `from`, as the site reads a lot; `price` is null while it is not known. */
  lots: SnapshotLot[];
  /** Every change, the earliest first. */
  events: TapeEvent[];
}

/** How long before the first close the tape starts: the bidding picks up then. */
const LEAD_MS = 25 * 60_000;
/** The days looked back for a sale followed live. */
const LOOK_BACK_DAYS = 7;
/** A sale was followed live when the bids recorded during its closes are at least this many per lot. */
const MIN_BIDS_PER_LOT = 3;
/** Fewer lots than this closing on a day make no sale worth playing again. */
const MIN_LOTS = 20;

const DAY_MS = 86_400_000;
const DUBAI_MS = 4 * 3_600_000;
const dubaiDay = (ms: number) => new Date(ms + DUBAI_MS).toISOString().slice(0, 10);
const iso = (ms: number) => new Date(ms).toISOString();

/** The last sale the collector followed live, over by `now`: its day and its lots, the first closed first; or null. */
export function lastFollowedSale(store: Store, now: number): { day: string; rows: LotRow[] } | null {
  for (let d = 0; d < LOOK_BACK_DAYS; d++) {
    const day = dubaiDay(now - d * DAY_MS);
    const start = Date.parse(`${day}T00:00:00+04:00`);
    const rows = store.closedBetween(iso(start), iso(Math.min(start + DAY_MS, now)));
    if (rows.length < MIN_LOTS) continue;
    const first = Date.parse(rows[0]!.ends_at!);
    const last = Date.parse(rows[rows.length - 1]!.ends_at!);
    if (store.bidCount(iso(first - LEAD_MS), iso(last)) >= rows.length * MIN_BIDS_PER_LOT) return { day, rows };
  }
  return null;
}

interface State {
  price: number | null;
  bids: number;
  endsAt: string | null;
}

/**
 * The tape of a sale, from its lots (the first closed first). `view` reads a lot as the site does at a moment, and gives
 * null for what is no car: those are left out. Returns the tape without photos, and the rows of its lots in its order.
 */
export function tapeOf(
  store: Store,
  day: string,
  rows: LotRow[],
  view: (row: LotRow, at: Date) => Omit<SnapshotLot, 'photo'> | null,
): { tape: Omit<SaleTape, 'lots'> & { lots: Omit<SnapshotLot, 'photo'>[] }; rows: LotRow[] } {
  const ends = rows.map((r) => Date.parse(r.ends_at!));
  const fromMs = Math.floor((Math.min(...ends) - LEAD_MS) / 60_000) * 60_000;
  const toMs = Math.max(...ends);
  const from = iso(fromMs);
  const ids = rows.map((r) => r.id);
  const bids = store.bidsOf(ids, iso(toMs));
  const endChanges = store.endChangesOf(ids, iso(toMs));
  const bidsBy = groupBy(bids);
  const endsBy = groupBy(endChanges);

  // Each lot as it stood at the start: the last bid or end recorded before it.
  const states = rows.map((r): State => {
    const own = bidsBy.get(r.id) ?? [];
    const before = lastAtOrBefore(own, from);
    const endBefore = lastAtOrBefore(endsBy.get(r.id) ?? [], from);
    // A lot with no bid recorded at all never moved: its price now is its price then.
    const price = before ? before.price : own.length ? null : r.price;
    const count = before ? (before.bids ?? 0) : own.length ? 0 : r.bids;
    let endsAt: string | null;
    if (before?.ends_at && (!endBefore || before.at >= endBefore.at)) endsAt = before.ends_at;
    else if (endBefore) endsAt = endBefore.new;
    else endsAt = (endsBy.get(r.id) ?? []).find((c) => c.at > from)?.old ?? own.find((b) => b.at > from)?.ends_at ?? r.ends_at;
    return { price, bids: count, endsAt };
  });

  const kept: { row: LotRow; view: Omit<SnapshotLot, 'photo'>; state: State }[] = [];
  rows.forEach((r, i) => {
    const s = states[i]!;
    const v = view({ ...r, status: 'open', price: s.price, bids: s.bids, ends_at: s.endsAt, closed_at: null, final_price: null }, new Date(fromMs));
    if (v) kept.push({ row: r, view: v, state: { ...s } });
  });
  const place = new Map(kept.map((k, i) => [k.row.id, i]));

  // Then every change after the start, in the order recorded: a bid moves the price, the bids and the end; a reading of
  // the lists moves the end.
  type Change = { at: string; lot: number; bid?: BidRow; end?: EndChange };
  const changes: Change[] = [
    ...bids.filter((b) => b.at > from && place.has(b.lot_id)).map((b) => ({ at: b.at, lot: b.lot_id, bid: b })),
    ...endChanges.filter((c) => c.at > from && place.has(c.lot_id)).map((c) => ({ at: c.at, lot: c.lot_id, end: c })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const secs = (at: string) => Math.round((Date.parse(at) - fromMs) / 100) / 10;
  const endSecs = (at: string | null) => (at ? Math.round((Date.parse(at) - fromMs) / 1000) : null);
  const events: TapeEvent[] = [];
  const lastAt = new Map<number, number>();
  for (const c of changes) {
    const i = place.get(c.lot)!;
    const s = kept[i]!.state;
    if (c.bid) {
      s.price = c.bid.price ?? s.price;
      s.bids = c.bid.bids ?? s.bids;
      s.endsAt = c.bid.ends_at ?? s.endsAt;
    } else if (c.end?.new) s.endsAt = c.end.new;
    const t = secs(c.at);
    events.push([t, i, s.price, s.bids, endSecs(s.endsAt)]);
    lastAt.set(i, t);
  }
  // A lot whose last recorded end is not the one it closed at: its true end, from its last change (EA moved it unseen).
  kept.forEach((k, i) => {
    if (k.state.endsAt === k.row.ends_at) return;
    const close = endSecs(k.row.ends_at)!;
    events.push([Math.max(0, Math.min(lastAt.get(i) ?? 0, close - 1)), i, k.state.price, k.state.bids, close]);
  });
  events.sort((a, b) => a[0] - b[0]);

  return {
    tape: { day, from, to: iso(toMs), lots: kept.map((k) => k.view), events },
    rows: kept.map((k) => k.row),
  };
}

function groupBy<T extends { lot_id: number }>(xs: T[]): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const x of xs) {
    const list = m.get(x.lot_id);
    if (list) list.push(x);
    else m.set(x.lot_id, [x]);
  }
  return m;
}

/** The last of a list in time order recorded at or before a moment. */
function lastAtOrBefore<T extends { at: string }>(xs: T[], at: string): T | null {
  let found: T | null = null;
  for (const x of xs) {
    if (x.at > at) break;
    found = x;
  }
  return found;
}
