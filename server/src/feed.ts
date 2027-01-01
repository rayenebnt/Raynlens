// The cars of the sale as the site reads them, kept current as the collector learns more. Each change gets a number, so
// that a browser can follow them one by one, and catch up after losing its connection for a moment:
//   bid      a new bid on a lot: its price, its number of bids and its end, which a late bid pushes back
//   hallbid  a new bid on the car on the block of a sale in the hall (halls.ts): the amount
//   lots     lots that appeared or changed (a description, a resale value, an inspection report read, a lot that closed),
//            and lots to drop
//   reload   too much changed at once: read all the lots again
import type { AqCalendar, AqCar } from '../../collector/src/alqaryah.ts';
import { carKey, resaleSourcesOf } from '../../collector/src/compare.ts';
import { cpDated, cpLiveAt, cpSaleId } from '../../collector/src/copart.ts';
import type { CpCalendar, CpSent } from '../../collector/src/copart.ts';
import { carsForSale } from '../../collector/src/forsale.ts';
import { recentOf, withPast, withRecent } from '../../collector/src/recent.ts';
import { dubaiDay } from '../../collector/src/marhaba.ts';
import type { MhCar, MhOnPage } from '../../collector/src/marhaba.ts';
import { MH_PLAN } from '../../collector/src/mhweek.ts';
import type { BidUpdate } from '../../collector/src/normalize.ts';
import { PL_EA, plAuction, plId, plKeeps, plRef } from '../../collector/src/plc.ts';
import type { PlCar } from '../../collector/src/plc.ts';
import type { PhotoSheets, PhotoSpot } from '../../collector/src/sheets.ts';
import type { Sight } from '../../collector/src/sight.ts';
import type { AqKept, AwShownCar, GcKept, HallCar, LotRow, Store } from '../../collector/src/store.ts';
import {
  aqLotView, aqOverAt, aqPassesOf, aqSaleId, aqSalesOf, aqShownLots, awShownLots, cpHeld, cpLotView, cpSalesAt, cpSalesOf, cpShownLots, gcLinked, gcSalesOf, gcShownLots, hallOverAt, hallSalesOf, hallSeen, heard, lotView, mhSalesOf, mhShownLots,
  plLotView, plOfEa, plOfOwn, plOwnLot, plSalesOf, plShownLots, repairBookOf, repairPricesOf, saleEnded, saleOverAt, saleSeen, tenderSalesOf, withDamage,
} from '../../collector/src/view.ts';
import type { House, RepairBook, Snapshot, SnapshotLot } from '../../collector/src/view.ts';
import { wantedAds, wantedPages, type Wanted, type WantedPages } from './ads.ts';
import type { HallHouse } from './halls.ts';

export type Change =
  | { type: 'bid'; id: number; price: number | null; bids: number; endsAt: string | null }
  /** `id`: the car's key (keyOf); `bid`: AED (HallSale.bid). */
  | { type: 'hallbid'; id: string; bid: number }
  /**
   * `drop`: lots withdrawn before their end, or closed long enough ago to leave the sale; Emirates Auction's by their
   * number, Marhaba's as "mh-<number>" (sold, gone from its site, or their sale passed), Al Wataneya's as "aw-<lot>"
   * (their offers closed a month ago), Al Qaryah's as "aq-<lot>", PLC Auction's as "pl-<number>" and Copart's as "cp-<lot>" (their
   * sale passed a month ago), Gulf Cars Auction's as "gc-<number>" (that too, or withdrawn before their sale).
   */
  | { type: 'lots'; lots: SnapshotLot[]; drop: (number | string)[] }
  | { type: 'reload' };

/** A sale in the hall to come or under way (times in UTC). */
export interface HallSaleAhead {
  house: 'mh' | 'aq' | 'gc' | 'cp';
  id: number;
  at: string;
  /** The end its house announces, if any. */
  endsAt: string | null;
  branch: string | null;
  cars: number;
  /** Copart's: the number of its yard, once its calendar gave it: its live page goes by it. */
  yard?: number;
}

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
/** The last changes, kept to replay to a browser that lost its connection for a moment: as many bids as this, a car counting as ten. Before them,
 *  it reads the lots again: they would weigh less than what it missed (web.ts MAX_CAUGHT_UP), and those changes hold cars as they no longer are. */
const KEPT = 5_000;
const weightOf = (c: Change): number => (c.type === 'lots' ? 10 * c.lots.length : 1);
/** The lot pages arrive one by one: their changes go out together, this long after the first. */
const BATCH_MS = 1_500;

/** A lot's key in the sale: its house and its number (two houses can use the same number). */
export const keyOf = (l: Pick<SnapshotLot, 'house' | 'id'>) => (!l.house || l.house === 'ea' ? String(l.id) : `${l.house}-${l.id}`);
/** How a dropped lot is named to the browsers: Emirates Auction's lots by their number, the other houses' by their key. */
const dropName = (key: string): number | string => (/^\d+$/.test(key) ? Number(key) : key);

export function createFeed(
  store: Store,
  photoOf: (row: LotRow) => PhotoSpot | null,
  now = () => new Date().toISOString(),
  mhPhotoOf: (car: MhCar) => PhotoSpot | null = () => null,
  awPhotoOf: (car: AwShownCar) => PhotoSpot | null = () => null,
  aqPhotoOf: (car: Pick<AqKept, 'lot' | 'photo'>) => PhotoSpot | null = () => null,
  plPhotoOf: (id: number) => PhotoSpot | null = () => null,
  cpPhotoOf: (lot: number) => PhotoSpot | null = () => null,
  gcPhotoOf: (car: Pick<GcKept, 'id' | 'photo'>) => PhotoSpot | null = () => null,
) {
  const since = now();
  store.settleAqSales(dubaiDay(new Date(since)));
  // An id for this run of the server: a browser that followed another run reads all the lots again.
  const run = Date.parse(since).toString(36);
  let seq = 0;
  /** What the values compare with: the cars for sale, the average prices of the models that lack them, and what imported cars go for. */
  const readIndex = () => carsForSale(store, new Date(now()));
  let index = readIndex();
  /** How cars like each lot sold lately: auctions that ended, resale listings that left the sites. `open`: the lots for sale now,
   *  among which some of those closed came back. */
  const readRecent = (open?: LotRow[]) => recentOf(store, new Date(now()), undefined, open);
  let recent = readRecent();
  /** A car's view, complete: its buyers heard on its value (view.ts heard), and with its recent sales. */
  const told = <T extends Omit<SnapshotLot, 'photo'>>(view: T): T => withRecent(heard(view), recent);
  /**
   * A car already told once a bid came: the same one, unless that bid goes beyond what the car was said to be worth, by a forecast (view.ts
   * heard) or by what cars like it reach at auction (recent.ts usualPrice): neither is said any more.
   */
  const afterBid = (l: SnapshotLot): SnapshotLot => {
    if (!l.resale.forecast && !l.recent?.usual) return l;
    const { recent: _, ...bare } = l;
    const v: SnapshotLot = told(bare);
    return v.resale === l.resale && v.recent?.usual?.price === l.recent?.usual?.price ? l : v;
  };
  /** What the photos of each car show, by its key (looker.ts). */
  const sights = store.sights();
  // The inspection reports read, and what inspected cars need, for the lots without one.
  const readBook = (before?: RepairBook) => withDamage({ ...repairBookOf(store.reports(), store.reportedLots(), before), sights }, store, Date.parse(now()), before);
  let book = readBook();
  let bookStale = false;
  let counts = { open: 0, withDetails: 0 };
  const lots = new Map<string, SnapshotLot>();
  /** Each lot as JSON, to tell a real change from a new reading of the same facts. */
  const json = new Map<string, string>();
  const kept: FeedEvent[] = [];
  let weight = 0;
  const listeners = new Set<(e: FeedEvent) => void>();
  let pending = new Set<number>();
  let timer: NodeJS.Timeout | null = null;
  /** Once stopped (the server shuts down, then closes the store), the lot pages still being read change nothing. */
  let stopped = false;

  function emit(change: Change) {
    seq += 1;
    const e: FeedEvent = { id: `${run}.${seq}`, seq, at: now(), change };
    // Whoever is to read the lots again needs nothing of what came before.
    if (change.type === 'reload') kept.length = weight = 0;
    else {
      kept.push(e);
      weight += weightOf(change);
      while (weight > KEPT) weight -= weightOf(kept.shift()!.change);
    }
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
    if (!v) return null;
    const closed = row.status === 'closed';
    return { ...told(v), photo: photoOf(row), status: closed ? 'closed' : 'open', ...(closed && recent.again.has(row.id) ? { again: true as const } : {}) };
  }

  /**
   * Marhaba's cars: those of the sales to come and under way, and for a while those whose sale is over (mhShownLots).
   * Its reading every half hour refreshes them; a car whose sale is over is closed.
   */
  function mhViews(among?: Set<number>): SnapshotLot[] {
    const at = Date.parse(now());
    return mhShownLots(store, index, book, at, among).map(({ car, view }) => ({
      ...told(view),
      photo: mhPhotoOf(car),
      status: hallStatus(view, at),
    }));
  }

  /**
   * Al Wataneya's vehicles: those on offer, and for a month those whose sale closed (awShownLots). Its reading every
   * half hour refreshes them, with their highest bids; nothing moves between two readings but the time, which closes them.
   */
  function awViews(among?: Set<number>): SnapshotLot[] {
    return awShownLots(store, index, book, Date.parse(now()), among).map(({ car, view }) => ({
      ...told(view),
      photo: awPhotoOf(car),
      status: view.status === 'closed' ? ('closed' as const) : ('open' as const),
    }));
  }

  /** A car of a live sale closes once its sale is over (saleOverAt). */
  const hallStatus = (v: Pick<SnapshotLot, 'house' | 'sale'>, at: number) => (v.sale && saleOverAt(v.house, v.sale) <= at ? ('closed' as const) : ('open' as const));

  /**
   * Al Qaryah's cars whose sale is known: those to come and under way, and for a while those whose sale is over (aqShownLots).
   * They change as the extension reads its pages (estimate); nothing moves between two but the time, which closes them.
   */
  function aqViews(among?: Set<number>): SnapshotLot[] {
    const at = Date.parse(now());
    return aqShownLots(store, index, book, at, among).map(({ car, view }) => ({
      ...told(view),
      photo: aqPhotoOf(car),
      status: hallStatus(view, at),
    }));
  }

  /**
   * Copart's cars whose sale is known: those to come and under way, and for a while those whose sale is over (cpShownLots). They
   * change as the extension reads its pages (estimateCp).
   */
  function cpViews(among?: Set<number>): SnapshotLot[] {
    const at = Date.parse(now());
    return cpShownLots(store, index, book, at, among).map(({ view }) => ({
      ...told(view),
      photo: cpPhotoOf(view.id),
      status: hallStatus(view, at),
    }));
  }

  /**
   * Gulf Cars Auction's cars: those of the sales it announces, and for a while those whose sale is over (gcShownLots). Its reading every
   * ten minutes refreshes them.
   */
  function gcViews(among?: Set<number>): SnapshotLot[] {
    const at = Date.parse(now());
    return gcShownLots(store, index, book, at, among).map(({ car, view }) => ({
      ...told(view),
      photo: gcPhotoOf(car),
      status: hallStatus(view, at),
    }));
  }

  /**
   * PLC Auction's cars whose end is known: those on offer, and for a while those whose auction ended (plShownLots), but for
   * those another house's lots here already show. As Al Qaryah's, they change as the extension reads its pages (estimatePl).
   */
  function plViews(among?: Set<number>): SnapshotLot[] {
    return plShownLots(store, index, book, Date.parse(now()), lots.values(), among).map(({ view }) => ({
      ...told(view),
      photo: plPhotoOf(view.id),
      status: view.status === 'closed' ? ('closed' as const) : ('open' as const),
    }));
  }

  /** The cars of the other houses than Emirates Auction, each house's once those before it are in place: PLC Auction's last. */
  const OTHERS = { mh: mhViews, aw: awViews, aq: aqViews, cp: cpViews, gc: gcViews, pl: plViews };
  const allOthers = () => Object.values(OTHERS).map((views) => () => views());

  /** Copart's sales as they stand now (view.ts cpSalesAt); and those that were not held, as its cars were last told. */
  const cpSales = () => cpSalesAt(store, Date.parse(now()));
  const namesOf = ({ off }: { off: Set<number> }) => [...off].sort().join(' ');
  let cpOff = namesOf(cpSales());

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

  const cpDays = () => JSON.stringify(cpSales().days.map(({ at, place, yard }) => [at, place, yard]));
  /** The sales Marhaba and Gulf Cars Auction hold, those Marhaba only plans included, and those Copart announces, as last told: a page has them
   *  from its last whole reading. */
  const daysHeld = () => [store.mhDays(), store.meta(MH_PLAN), store.gcDays(), cpDays()].join(' ');
  let held = daysHeld();

  /**
   * Reads every lot again and tells what changed. `resale`: the resale sites, or the average prices by model, were read: they
   * change the values. A sale of Marhaba, of Gulf Cars Auction or of Copart added, put on another day or taken off: every page reads the
   * sales again.
   */
  function refresh(resale = false): void {
    if (resale) index = readIndex();
    const all = rows();
    // Lots that closed, and listings that left the sites, are new recent sales.
    recent = readRecent(all.filter((row) => row.status === 'open'));
    book = readBook(book);
    bookStale = false;
    const changed: SnapshotLot[] = [];
    const seen = new Set<string>();
    for (const row of all) {
      const v = viewOf(row);
      if (!v) continue;
      seen.add(keyOf(v));
      if (row.status === 'open' && row.detail) counts.withDetails += 1;
      if (put(v)) changed.push(v);
    }
    for (const views of allOthers()) {
      for (const v of views()) {
        seen.add(keyOf(v));
        if (put(v)) changed.push(v);
      }
    }
    const dropped = [...lots.keys()].filter((k) => !seen.has(k));
    for (const k of dropped) drop(k);
    const days = daysHeld();
    const other = days !== held;
    held = days;
    if (!other && !changed.length && !dropped.length) return;
    if (other || changed.length + dropped.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
    else emit({ type: 'lots', lots: changed, drop: dropped.map(dropName) });
  }

  function flush(): void {
    timer = null;
    if (bookStale) {
      book = readBook(book);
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
  for (const views of allOthers()) for (const v of views()) put(v);

  return {
    refresh,

    /** A lot's page was read: its new view goes out with the others read meanwhile. */
    touch,

    /** A lot's inspection report was read: its repairs go out with the next lots read. */
    report(id: number): void {
      bookStale = true;
      touch(id);
    },

    /** The highest bid of a car of Al Wataneya went up: its cars alone are looked at again. */
    awBid(): void {
      const changed = awViews().filter(put);
      if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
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
      const next: SnapshotLot = { ...lot, price, bids, endsAt, status: 'open' };
      const v = afterBid(next);
      put(v);
      if (v === next) emit({ type: 'bid', id: b.id, price, bids, endsAt });
      else emit({ type: 'lots', lots: [v], drop: [] });
    },

    /**
     * Every lot of the sale now, the soonest to close first, with the number of the last change they include. Their
     * date is that of the last full reading of the sale: the bids that came since are in them too.
     */
    snapshot(): Snapshot {
      const list = [...lots.values()].sort((a, b) => (a.endsAt ?? '').localeCompare(b.endsAt ?? '') || a.id - b.id);
      const ea = list.filter((l) => l.house === 'ea');
      const mh = list.filter((l) => l.house === 'mh');
      const aw = list.filter((l) => l.house === 'aw');
      const aq = list.filter((l) => l.house === 'aq');
      const pl = list.filter((l) => l.house === 'pl');
      const cp = list.filter((l) => l.house === 'cp');
      const gc = list.filter((l) => l.house === 'gc');
      const at = now();
      return {
        at: store.lastPullAt() ?? now(),
        auction: { name: 'Emirates Auction', open: counts.open, cars: ea.filter((l) => l.status !== 'closed').length, withDetails: counts.withDetails },
        marhaba: mhSalesOf(store, mh, Date.parse(at)),
        wataneya: tenderSalesOf(aw, store.awOpenCount(at), store.lastAwPullAt(), Date.parse(at)),
        alqaryah: aqSalesOf(aq, store.lastAqSeenAt(), Date.parse(at), store.aqDays(dubaiDay(new Date(at)))),
        plc: plSalesOf(pl, store.lastPlSeenAt(), Date.parse(at)),
        copart: cpSalesOf(cp, store.lastCpSeenAt(), Date.parse(at), cpSales().days),
        gulf: gcSalesOf(store, gc, Date.parse(at)),
        resale: resaleSourcesOf(index),
        photoSheets: ALONE,
        lots: list,
        repairPrices: { ...repairPricesOf(book), ...(sights.size ? { seen: sights.size } : {}) },
        recentTotals: recent.totals,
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

    /** The cars of a house whose cars come up one after another, in the hall or online alone (Copart), with their sale. */
    hallCars(house: HallHouse): SnapshotLot[] {
      return [...lots.values()].filter((l) => l.house === house && l.sale);
    },

    /** The sales in the hall to come and under way, the first to start first, for the extension's reminder: those of the houses it has a
     *  place on the pages of; and Copart's, online, whose pages it opens by itself when it is asked to. `cars`: in the sale, as its house
     *  says, else those the site has. */
    hallSales(): HallSaleAhead[] {
      const at = Date.parse(now());
      const mh = hallSalesOf(store.mhSales(), this.hallCars('mh'), store.lastMhPullAt(), at);
      const aq = aqSalesOf(this.hallCars('aq'), store.lastAqSeenAt(), at, store.aqDays(dubaiDay(new Date(at))));
      const gc = gcSalesOf(store, this.hallCars('gc'), at);
      const cp = cpSalesOf(this.hallCars('cp'), store.lastCpSeenAt(), at, cpSales().days);
      return Object.entries({ mh, aq, gc, cp })
        .flatMap(([key, said]) => {
          const house = key as HallSaleAhead['house'];
          const ends = store.hallEnds(house);
          return (said?.sales ?? [])
            .filter((s) => hallOverAt({ at: s.at, endsAt: s.endsAt, over: ends.get(s.id) }) > at)
            .map(({ id, at, endsAt, branch, cars, shown, yard }) => ({ house, id, at, endsAt, branch, cars: cars ?? shown, ...(yard && { yard }) }));
        })
        .sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
    },

    /** What the site has of what a page of Marhaba shows: how many of its cars, and which of its sales, to come or under way, with how many of
     *  their cars, and how many the house announces (`total`). */
    marhabaOn({ cars, sales }: MhOnPage): { on: number; sales: { id: number; at: string; cars: number; total: number }[] } {
      const its = this.hallCars('mh');
      return {
        on: cars.filter((id) => lots.has(`mh-${id}`)).length,
        sales: this.hallSales()
          .filter((s) => s.house === 'mh' && sales.includes(s.id))
          .map((s) => ({ id: s.id, at: s.at, cars: its.filter((l) => l.sale!.id === s.id).length, total: s.cars })),
      };
    },

    /** The ads that would help the most cars to come, the first first (ads.ts). */
    wanted(): { wanted: Wanted[] } & WantedPages {
      const seen = (make: string, model: string, year: number) => {
        const k = carKey(make, model, year);
        return !!k && (index.exact.has(k) || index.republished.has(k));
      };
      return { wanted: wantedAds(lots.values()), ...wantedPages(lots.values(), new Date(now()), { seen }) };
    },

    /** What is seen now of a house's cars in the hall (halls.ts), as the store knows it too. A car whose bid alone moved goes
     *  out as that bid: during a sale, that is most of what happens. */
    seenInHall(house: HallHouse, cars: HallCar[]): void {
      const changed = cars.flatMap((c) => {
        const id = `${house}-${c.car}`;
        const lot = lots.get(id);
        const was = lot?.sale;
        if (was?.id !== c.sale) return [];
        const sale = saleSeen(was, c);
        const next = gcLinked({ ...lot!, sale });
        const v = afterBid(next);
        if (!put(v)) return [];
        const same = (['run', 'given', 'up', 'done', 'green', 'greenBid', 'lane'] as const).every((k) => sale[k] === was[k]);
        if (!sale.bid || sale.bid === was.bid || !same || v !== next) return [v];
        emit({ type: 'hallbid', id, bid: sale.bid });
        return [];
      });
      if (changed.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
      else if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
    },

    /** A house's sale was seen to end in its hall (halls.ts), at that time (UTC), as the store knows it too: its cars close. Null, or
     *  a time to come: it goes on after all, and they open again. */
    hallEnd(house: HallHouse, sale: number, over: string | null): void {
      const at = Date.parse(now());
      const changed = this.hallCars(house)
        .filter((l) => l.sale!.id === sale)
        .map((l) => ({ ...l, sale: saleEnded(l.sale!, over) }))
        .map((l) => ({ ...l, status: hallStatus(l, at) }))
        .filter(put);
      if (changed.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
      else if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
    },

    /** A lot as the sale shows it now, by its key (lib/car.ts keyOf). */
    lot(key: string): SnapshotLot | undefined {
      return lots.get(key);
    },

    /** The same, for a page that shows its details: with the cars like it that went through an auction lately (recent.ts). They are
     *  looked up then: in every lot, each lot that closes would change all those like it. */
    whole(key: string): SnapshotLot | undefined {
      const lot = lots.get(key);
      return lot && withPast(lot, recent, lot.house === 'ea' ? store.getLot(lot.id)?.image : null, new Date(now()));
    },

    /**
     * Cars of a house the server does not read (Al Qaryah), as the extension read them on the page its visitor has open: as
     * lots, each with what is known of it, valued with what the sale's are valued with now, so that a page and the site say the
     * same of a car. `keep`: they are kept in the store, and those whose sale is known join the cars of the site. Else nothing of
     * them is kept, and nobody is told.
     */
    estimate(cars: AqCar[], keep = false): SnapshotLot[] {
      const at = new Date(now());
      const seen: AqCar[] = keep ? store.keepAqCars(cars, at.toISOString()) : store.knownAqCars(cars, at.toISOString());
      if (keep) {
        // A sale whose hour is another one now: all its cars go with it (store.ts keepAqCars), and the sale itself in every page.
        const starts = new Map(seen.flatMap(({ sale }) => (sale ? [[aqSaleId(sale.at), sale.at] as const] : [])));
        const moved = this.hallCars('aq').some(({ sale }) => starts.has(sale!.id) && starts.get(sale!.id) !== sale!.at);
        const changed = aqViews(moved ? undefined : new Set(seen.map((c) => c.lot))).filter(put);
        if (moved || changed.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
        else if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
      }
      const runs = store.aqRuns();
      const inHall = hallSeen(store, 'aq', at.getTime());
      const ends = store.hallEnds('aq');
      return seen.flatMap((car) => {
        // On a page after its last known sale, and the page does not say the next one: on offer, without a date.
        const c = car.sale && aqOverAt(car.sale.at, ends) <= at.getTime() ? { ...car, sale: null } : car;
        const v = aqLotView(c, index, book, at, aqPassesOf(c, runs, inHall));
        return v ? [{ ...told(v), photo: null, status: 'open' as const }] : [];
      });
    },

    /** The cars of Al Qaryah a page shows, with their sale when it is a list that does not say when that is; and the number of its live room
     *  (store.ts aqListed). */
    dated(cars: AqCar[]): ReturnType<Store['aqListed']> {
      return store.aqListed(cars, new Date(now()).toISOString());
    },

    /** The sales the calendar of Al Qaryah announces, as the extension read it: kept, and told to every page when they changed. */
    announce(calendar: AqCalendar): void {
      if (store.keepAqDays(calendar, now())) emit({ type: 'reload' });
    },

    /** The same for Copart's: the cars of a sale it called off, or put at another hour, change with it. */
    announceCp(calendar: CpCalendar): void {
      store.keepCpDays(calendar);
      cpOff = namesOf(cpSales());
      refresh();
    },

    /**
     * The same for the cars of PLC Auction. It sells cars of other houses: one of Emirates Auction's is given as that lot is
     * known here, with PLC Auction's fee, and never kept, as the site has it already; nor is a dealer's car, sold at a fixed
     * price. The others join the cars of the site once the end of their auction is known, unless another house's lot is that
     * very car (plOwnLot): the answer says what that lot does of it, and the site goes on showing it at that house alone.
     */
    estimatePl(cars: PlCar[], keep = false): SnapshotLot[] {
      const at = new Date(now());
      const own = cars.filter(plKeeps);
      const known = new Map((keep ? store.keepPlCars(own, at.toISOString()) : store.knownPlCars(own, at.toISOString())).map((c) => [plRef(c), c]));
      if (keep) {
        const changed = plViews(new Set(own.map(plId))).filter(put);
        if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
      }
      return cars.flatMap((car) => {
        const ea = car.from === PL_EA ? lots.get(String(Number(car.ref))) : undefined;
        if (ea && (ea.year === null || car.year === null || ea.year === car.year)) return [plOfEa(car, ea)];
        const c = known.get(plRef(car)) ?? { ...car, bidAt: car.bid === null ? null : at.toISOString() };
        const v = plLotView(c, index, book, at);
        if (!v) return [];
        const lot: SnapshotLot = { ...told(v), photo: null, status: v.status === 'closed' ? 'closed' : 'open' };
        const same = plAuction(c) ? plOwnLot(c, lots.values()) : null;
        return [same ? plOfOwn(lot, same) : lot];
      });
    },

    /**
     * The same for the cars of Copart: kept, those whose sale is known join the cars of the site. Those read on the page of a live sale
     * are of the one under way (copart.ts cpDated). A car sold as a total loss is not worth what sound ones like it reach at auction: only
     * its value says how high to bid.
     */
    estimateCp(sent: CpSent[], keep = false): SnapshotLot[] {
      const at = new Date(now());
      // Those of a sale that was not held are not on the site: its live page says that it is, all the same.
      const lately = new Date(at.getTime() - 86_400_000).toISOString();
      const starts = () => new Set([...store.cpShownCars(lately), ...cpSales().days.filter((d) => d.at >= lately)].map((c) => c.at!));
      const live = sent.some((c) => c.live) ? cpLiveAt(starts(), at.getTime()) : '';
      const cars = sent.map((c) => cpDated(c, live, lots.get(`cp-${c.lot}`)?.sale?.at ?? null, at.getTime()));
      const seen = keep ? store.keepCpCars(cars, at.toISOString()) : store.knownCpCars(cars, at.toISOString());
      const sales = cpSales();
      const { off } = sales;
      if (keep) {
        // Most of a sale's cars found in another one: those left in it, which nobody read again, go too; and the sale itself, once announced.
        const all = namesOf(sales) !== cpOff;
        cpOff = namesOf(sales);
        const days = all ? daysHeld() : held;
        const other = days !== held;
        held = days;
        const shown = cpViews(all ? undefined : new Set(cars.map((c) => c.lot)));
        const changed = shown.filter(put);
        const still = new Set(shown.map(keyOf));
        const dropped = all ? this.hallCars('cp').map(keyOf).filter((k) => !still.has(k)) : [];
        for (const k of dropped) drop(k);
        if (other || changed.length + dropped.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
        else if (changed.length || dropped.length) emit({ type: 'lots', lots: changed, drop: dropped });
      }
      const inHall = hallSeen(store, 'cp', at.getTime());
      const ends = store.hallEnds('cp');
      const isOver = (start: string) =>
        off.has(cpSaleId(start)) || saleOverAt('cp', { at: start, endsAt: null, over: ends.get(cpSaleId(start)) }) <= at.getTime();
      return seen.flatMap((car, i) => {
        // Seen after its last known sale, on a page that does not say the next one: on offer, without a date.
        const c = cpHeld(!cars[i]!.at && !sent[i]!.live && car.at !== null && isOver(car.at) ? { ...car, at: null } : car, sales);
        const v = cpLotView(c, index, book, at, inHall);
        return v ? [{ ...told(v), photo: null, status: 'open' as const }] : [];
      });
    },

    /** Of these cars of Al Qaryah, by lot number, those the site shows a photo of, or will once it is here. */
    pictured(lots: number[]): number[] {
      return lots.filter((lot) => {
        const photo = store.aqPhotoOf(lot);
        return photo !== null && aqPhotoOf({ lot, photo }) !== null;
      });
    },

    /** Of these cars of PLC Auction or of Copart, by their number on the site, those it shows without a photo: the extension sends
     *  theirs. */
    unpictured(house: 'pl' | 'cp', ids: number[]): number[] {
      return ids.filter((id) => lots.get(`${house}-${id}`)?.photo === null);
    },

    /** Every car of the site. */
    cars: (): Iterable<SnapshotLot> => lots.values(),

    /** What the photos of some cars show was told (looker.ts): their repairs, and their value, are worked out again with it. */
    sighted(cars: [key: string, sight: Sight][]): void {
      const byHouse = new Map<House, Set<number>>();
      for (const [key, sight] of cars) {
        sights.set(key, sight);
        const lot = lots.get(key);
        if (!lot) continue;
        const house = lot.house ?? 'ea';
        const ids = byHouse.get(house);
        if (ids) ids.add(lot.id);
        else byHouse.set(house, new Set([lot.id]));
      }
      const changed = [...byHouse].flatMap(([house, ids]) => {
        if (house !== 'ea') return OTHERS[house](ids).filter(put);
        return [...ids].flatMap((id) => {
          const row = store.getLot(id);
          const v = row && (row.status === 'open' || row.status === 'closed') ? viewOf(row) : null;
          return v && put(v) ? [v] : [];
        });
      });
      if (changed.length > MAX_LOTS_IN_EVENT) emit({ type: 'reload' });
      else if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
    },

    /** The photo of one of them was kept: the site shows it. */
    photoKept(house: 'pl' | 'cp', id: number): void {
      const changed = (house === 'pl' ? plViews : cpViews)(new Set([id])).filter(put);
      if (changed.length) emit({ type: 'lots', lots: changed, drop: [] });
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
