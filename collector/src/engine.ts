// The collector's work, shared by the command line (main.ts) and the Raynlens server (../server): it reads the list of
// lots, the lot pages, the live bids and the resale sites, keeps them in the store, and says what changed through hooks.
import { randomUUID } from 'node:crypto';
import { fromCars24, readCars24 } from './cars24.ts';
import { fromCarSwitch, readCarSwitch } from './carswitch.ts';
import { RESALE_NAMES, resaleDue } from './resale.ts';
import type { ResaleListing, ResaleSource } from './resale.ts';
import { config } from './config.ts';
import { createClient } from './ea.ts';
import { averagesDue, pullAverages as readAverages } from './gccdeals.ts';
import { getBytes, Refused, sleep } from './http.ts';
import { startLive } from './live.ts';
import type { Live } from './live.ts';
import { getText } from './http.ts';
import { dubaiDay, listsDue, MH_BASE, mhSaleOver, pullMarhaba as readMarhaba, readSale, stillWaiting } from './marhaba.ts';
import { readRooms, shapeOfRooms, shortRoom } from './mhrooms.ts';
import type { MhPull } from './marhaba.ts';
import { turnsDue } from './mhturns.ts';
import { DETAIL_READER_VERSION, fromBid, fromDetail, fromListItem } from './normalize.ts';
import type { BidUpdate } from './normalize.ts';
import { adsByCar, adsFor, readOkAds, readOkMap } from './okcom.ts';
import type { OkAd } from './okcom.ts';
import { readCells, readReport, REPORT_READER_VERSION } from './report.ts';
import { carsShort } from './short.ts';
import type { PullResult, ResalePull, Store } from './store.ts';
import { awBidsDue, awClosesDue, awKeepLastBids, pullWataneya as readWataneya, readAwBids, readAwCloses } from './wataneya.ts';
import type { AwCloses, AwPull, AwSide } from './wataneya.ts';

/** What the engine tells its owner, once the store holds it. A hook that throws is written in the log and changes nothing. */
export interface Hooks {
  /** A bid from the live channel. `known` is false when the lot is not in the store yet (the bid was not saved). */
  bid?: (b: BidUpdate, known: boolean) => void;
  /** A full reading of the list was applied: new, changed, closed and withdrawn lots. */
  list?: (res: PullResult) => void;
  /** A lot's page was read; `changed` names the parts of its description that changed (empty for a first reading). */
  detail?: (id: number, changed: string[]) => void;
  /** A resale site was read. */
  resale?: (source: string, res: ResalePull) => void;
  /** The average prices by model were read, and changed. */
  averages?: () => void;
  /** A lot's inspection report was read. */
  report?: (id: number) => void;
  /** Marhaba was read; or its lists were, and its cars' pages are still being. */
  marhaba?: () => void;
  /** What its lists say of a sale under way (mhturns.ts): it is over since `since` (UTC), or cars had their turn after that. Without this
   *  hook, the store keeps the end by itself. */
  marhabaTurns?: (sale: number, says: 'over' | 'on', since: string) => void;
  /** Al Wataneya's lists and vehicles were read. */
  wataneya?: (res: AwPull) => void;
  /** Its cars about to close, or just closed, were read for their last bid. */
  closes?: (res: AwCloses) => void;
  /** The highest bid of one of its cars went up, read again in its last hours. */
  awBid?: () => void;
}

export type Log = (msg: string) => void;
export const log: Log = (msg) => console.log(`${new Date().toISOString()}  ${msg}`);

/** Where the collection stands, for a status page. */
export interface EngineState {
  /** The live channel: Connected, Connecting, Reconnecting, Disconnected, or off. */
  live: string;
  lastBidAt: string | null;
  lastListAt: string | null;
  lastResaleAt: string | null;
  /** Until when the site's refusal pauses the reading, or null. */
  pausedUntil: string | null;
  resalePausedUntil: string | null;
  lastMarhabaAt: string | null;
  marhabaPausedUntil: string | null;
  lastWataneyaAt: string | null;
  wataneyaPausedUntil: string | null;
}

// After a refusal (401/403), every request waits this long: we never try to get around it.
const PAUSE_AFTER_REFUSAL_MS = 30 * 60_000;
/** ok.com's ads come one by one: the values are worked out again after this many of them that count. */
const OK_TELL_EVERY = 25;
/** How often the closes of Al Wataneya's cars are looked at: nothing is asked when none is near or just past. */
const AW_CLOSES_EVERY_MS = 20_000;
const SIDES: AwSide[] = ['before', 'after'];
/** Marhaba's lists, due around a sale in the hall or asked for by its live room, are not read sooner than this after a reading
 *  began, one that failed included. */
const MH_AGAIN_MS = 10 * 60_000;
/** Around its sales, the page of Marhaba's live rooms is read this often: a room opens late, and closes early. */
const MH_ROOMS_MS = 2 * 60_000;
/** From this long before the hour a sale is announced for. */
const MH_ROOMS_BEFORE_MS = 5 * 60_000;
/** After a reading of its cars' bids that the site did not answer, the next one waits. */
const AW_BIDS_WAIT_MS = 5 * 60_000;

const nowIso = () => new Date().toISOString();

export function createEngine(store: Store, hooks: Hooks = {}, say: Log = log) {
  let deviceId = store.meta('device_id');
  if (!deviceId) {
    deviceId = randomUUID();
    store.setMeta('device_id', deviceId);
  }
  const ea = createClient(deviceId);

  // The reader of lot pages learned more since these pages were kept: read them again here rather than on the site.
  if (store.meta('detail_reader') !== String(DETAIL_READER_VERSION)) {
    const n = store.rereadDetails(fromDetail);
    store.setMeta('detail_reader', String(DETAIL_READER_VERSION));
    if (n) say(`details: ${n} kept lot pages read again with the new reader (nothing asked to the site)`);
  }
  // Same for the inspection reports' tables.
  if (store.meta('report_reader') !== String(REPORT_READER_VERSION)) {
    const n = store.rereadReports(readCells, REPORT_READER_VERSION);
    store.setMeta('report_reader', String(REPORT_READER_VERSION));
    if (n) say(`reports: ${n} kept tables read again with the new reader (nothing asked to the site)`);
  }

  let pausedUntil = 0;
  // Each resale site has its own pause after a refusal: a refusal there must stop neither the auction data nor the other site.
  const resalePausedUntil = new Map<ResaleSource, number>();
  let stopping = false;
  let wake: (() => void) | null = null;
  const stopped = new Promise<void>((resolve) => (wake = resolve));
  let live: Live | null = null;
  let lastListAt: string | null = null;
  let lastResaleAt: string | null = store.lastResalePullAt();
  // Marhaba is another site, with its own pause after a refusal; one reading at a time, which can take minutes.
  let mhPausedUntil = 0;
  let mhTask: Promise<MhPull | null> | null = null;
  let mhBeganAt = 0;
  /** The cars of its live rooms its lists were read for: once for each, as nothing says that they will show it. */
  const mhAsked = new Set<number>();
  /** The page of its lists each car stood on, by their last whole reading; and when the waiting cars of a sale were last looked for there. */
  const mhWhere = new Map<number, number>();
  const mhLooked = new Map<number, number>();
  /** Its live rooms: when their page was last read, and what the log last said of it. */
  let mhRoomsAt = 0;
  let mhRoomsTask: Promise<void> | null = null;
  let mhRoomsSaid = '';
  let lastMhAt: string | null = store.lastMhPullAt();
  // Al Wataneya too: its own pause after a refusal, one reading at a time, of its lists and vehicles or of its closes.
  let awPausedUntil = 0;
  let awTask: Promise<AwPull | null> | null = null;
  let closesTask: Promise<void> | null = null;
  /** After a reading of closes that ended on a failure, the next one waits, each side of the closes on its own (readCloses). */
  const closesWait: Record<AwSide, { until: number; failed: number }> = { before: { until: 0, failed: 0 }, after: { until: 0, failed: 0 } };
  /** When the bid of each car near its close was last asked for, and until when the next reading of the bids waits (readBids). */
  const bidsAsked = new Map<number, number>();
  let bidsWait = 0;
  let lastAwAt: string | null = store.lastAwPullAt();
  // The average prices by model, one file on a site of their own.
  let averagesPausedUntil = 0;
  let averagesTask: Promise<void> | null = null;
  // ok.com's republished ads: its map, kept in memory between two readings, and the pages that did not hold their ad.
  let okPausedUntil = 0;
  let okTask: Promise<void> | null = null;
  let okMap: { at: number; ids: Set<string>; byCar: Map<string, OkAd[]>; unread: Set<string> } | null = null;
  const timers: NodeJS.Timeout[] = [];
  let extraPull: NodeJS.Timeout | null = null;
  const counters = { details: 0, bids: 0, unknownBids: 0, reports: 0 };

  /** Calls a hook; its failure is the owner's, not the collection's. */
  function tell<A extends unknown[]>(hook: ((...a: A) => void) | undefined, ...args: A) {
    if (!hook) return;
    try {
      hook(...args);
    } catch (err) {
      say(`a hook failed: ${(err as Error).message}`);
    }
  }

  function failed(err: unknown, what: string) {
    if (err instanceof Refused) {
      pausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
      say(`REFUSED while reading ${what}: ${err.message}. Everything waits 30 minutes. If it lasts, ask Emirates Auction to allow the collector.`);
    } else {
      say(`error while reading ${what}: ${(err as Error).message}`);
    }
  }

  async function pullList(): Promise<PullResult | null> {
    if (Date.now() < pausedUntil) return null;
    const t0 = Date.now();
    try {
      const list = await ea.list();
      const at = nowIso();
      const res = store.applyList(
        list.Data.map((raw) => ({ core: fromListItem(raw), raw })),
        at,
      );
      store.logPull(at, res, Date.now() - t0);
      lastListAt = at;
      say(
        `list: ${res.total} lots · ${res.added} new · ${res.changed} changed · ${res.moved} with new bids · ${res.closed} closed · ${res.withdrawn} withdrawn (${Date.now() - t0} ms)`,
      );
      tell(hooks.list, res);
      return res;
    } catch (err) {
      failed(err, 'the list');
      return null;
    }
  }

  /**
   * The resale sites, read one after the other, each on its own schedule: Cars24 every hour, CarSwitch every four hours at
   * its slow pace (config.ts). CarSwitch's pages move while they are read (new cars come first): a car missing from one
   * reading may only have moved, so it counts as gone once two readings in a row miss it.
   */
  const items = <R>(cars: R[], from: (raw: R) => ResaleListing | null) =>
    cars.flatMap((raw) => {
      const listing = from(raw);
      return listing ? [{ listing, raw }] : [];
    });
  const RESALE_SITES: {
    source: ResaleSource;
    /** How often the site is read in full. */
    everySec: number;
    missesToGo: number;
    /** `read`: how many cars the site gave, before the collector set aside those it does not keep. */
    read: () => Promise<{ items: { listing: ResaleListing; raw: unknown }[]; total: number | null; read: number; note?: string }>;
  }[] = [
    {
      source: 'cars24',
      everySec: config.resaleEverySec,
      missesToGo: 1,
      read: async () => {
        const { cars, total } = await readCars24();
        return { total, read: cars.length, items: items(cars, fromCars24) };
      },
    },
    {
      source: 'carswitch',
      everySec: config.csEverySec,
      missesToGo: 2,
      read: async () => {
        const { cars, total, pages, stoppedAt } = await readCarSwitch({ stopping: () => stopping });
        return { total, read: cars.length, items: items(cars, fromCarSwitch), note: stoppedAt ? `stopped at page ${stoppedAt} of ${pages}` : undefined };
      },
    },
  ];
  /** Cars move while a site is read: a full reading finds nearly all the cars its search counts, not always each one. */
  const FULL_READING = 0.9;

  let resaleTask: Promise<ResalePull | null> | null = null;

  /**
   * Reads the resale sites that are due (every one with `all`), one after the other; the last site's reading, or null
   * when none was read. A turn that comes while a reading is under way joins it: a site is never read twice at once.
   */
  function pullResale(all = false): Promise<ResalePull | null> {
    resaleTask ??= readResaleSites(all).finally(() => {
      resaleTask = null;
    });
    return resaleTask;
  }

  async function readResaleSites(all: boolean): Promise<ResalePull | null> {
    let last: ResalePull | null = null;
    for (const site of RESALE_SITES) {
      if (stopping) break;
      if (Date.now() < (resalePausedUntil.get(site.source) ?? 0)) continue;
      if (!all && !resaleDue(store.lastFullResalePullStart(site.source), site.everySec)) continue;
      const name = RESALE_NAMES[site.source];
      const t0 = Date.now();
      try {
        const { items, total, read, note } = await site.read();
        const at = nowIso();
        const complete = total === null || read >= total * FULL_READING;
        const res = store.applyResale(site.source, items, at, site.missesToGo, complete);
        store.logResalePull(site.source, at, res, Date.now() - t0);
        lastResaleAt = at;
        say(
          `resale: ${name} ${res.total} cars of ${total ?? '?'} · ${res.added} new · ${res.repriced} new prices · ${res.gone} gone` +
            (complete ? '' : ' · incomplete reading: none marked gone') +
            (note ? ` · ${note}` : '') +
            ` (${Date.now() - t0} ms)`,
        );
        tell(hooks.resale, site.source, res);
        last = res;
      } catch (err) {
        if (err instanceof Refused) {
          resalePausedUntil.set(site.source, Date.now() + PAUSE_AFTER_REFUSAL_MS);
          say(`REFUSED while reading ${name}: ${err.message}. Its reading waits 30 minutes. If it lasts, ask ${name} to allow the collector.`);
        } else {
          say(`error while reading ${name}: ${(err as Error).message}`);
        }
      }
    }
    return last;
  }

  /**
   * Reads the average prices by model (gccdeals.ts) when they are due, or with `force`: a file refreshed by hand, read once a
   * week. When it cannot be read or does not look right, the last good one stays, and it is asked again an hour later.
   */
  function pullAverages(force = false): Promise<void> {
    if (Date.now() < averagesPausedUntil || (!force && !averagesDue(store, config.averagesEverySec))) return Promise.resolve();
    averagesTask ??= (async () => {
      const t0 = Date.now();
      try {
        const res = await readAverages(store);
        say(
          `averages: ${res.prices.length} average prices by model and year, taken on ${res.day}${res.changed ? '' : ', the same as before'}` +
            (res.ratio === null ? '' : ` · ${res.ratio.toFixed(2)} times the cars for sale in the middle`) +
            ` (${Date.now() - t0} ms)`,
        );
        if (res.changed) tell(hooks.averages);
      } catch (err) {
        if (err instanceof Refused) {
          averagesPausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
          say(`REFUSED while reading the average prices: ${err.message}. Their reading waits 30 minutes.`);
        } else {
          say(`error while reading the average prices: ${(err as Error).message}. Those already held stay.`);
        }
      } finally {
        averagesTask = null;
      }
    })();
    return averagesTask;
  }

  /**
   * Reads ok.com's ads for the cars to come that lack cars for sale to compare with (okcom.ts): its map once a day, then the
   * page of each ad wanted, once. The values change as they come: told every OK_TELL_EVERY ads that count, and at the end.
   */
  function pullOk(): Promise<void> {
    if (Date.now() < okPausedUntil) return Promise.resolve();
    okTask ??= (async () => {
      const t0 = Date.now();
      let untold = 0;
      const told = () => {
        if (untold) tell(hooks.resale, 'okcom', { total: untold, added: untold, repriced: 0, gone: 0, complete: false });
        untold = 0;
      };
      try {
        if (!okMap || t0 - okMap.at >= config.okMapEverySec * 1000) {
          const ads = await readOkMap();
          okMap = { at: t0, ids: new Set(ads.map((ad) => ad.id)), byCar: adsByCar(ads), unread: new Set() };
          const left = store.resaleLeft('okcom', okMap.ids, nowIso());
          say(`ok.com: ${ads.length} republished ads in its map · ${left} of those kept left it (${Date.now() - t0} ms)`);
        }
        const read = store.resaleIds('okcom');
        const { byCar, unread } = okMap;
        const cars = carsShort(store, byCar);
        const ads = adsFor(cars, byCar, { has: (id) => read.has(id) || unread.has(id) });
        if (!ads.length || stopping) return;
        say(`ok.com: ${cars.length} cars to come lack cars for sale to compare with · ${ads.length} ads to read for them`);
        const res = await readOkAds(store, ads, {
          skip: unread,
          stopping: () => stopping,
          each: (kept) => {
            if (kept.price !== null) untold += 1;
            if (untold >= OK_TELL_EVERY) told();
          },
        });
        say(
          `ok.com: ${res.read} ads read · ${res.priced} with a price that counts · ${res.missing} no longer there` +
            `${res.left ? ` · ${res.left} left for later` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`,
        );
      } catch (err) {
        okPausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
        const refused = err instanceof Refused;
        say(`${refused ? 'REFUSED' : 'error'} while reading ok.com: ${(err as Error).message}. Its reading waits 30 minutes.`);
      } finally {
        told();
        okTask = null;
      }
    })();
    return okTask;
  }

  /** Marhaba refused a request, or another error came as it was read. */
  function mhFailed(err: unknown) {
    if (err instanceof Refused) {
      mhPausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
      say(`REFUSED while reading Marhaba: ${err.message}. Its reading waits 30 minutes. If it lasts, ask Marhaba to allow the collector.`);
    } else {
      say(`error while reading Marhaba: ${(err as Error).message}`);
    }
    return null;
  }

  /** What Marhaba's lists say of a sale (Hooks). */
  function mhTurned(sale: number, says: 'over' | 'on', since: string) {
    if (hooks.marhabaTurns) return tell(hooks.marhabaTurns, sale, says, since);
    const over = store.hallEnds('mh').get(sale);
    if (says === 'over' ? !over : !!over && over <= since) store.saveHallEnd('mh', sale, says === 'over' ? since : null);
  }

  /** Reads Marhaba's sales, its car lists when due (or `lists`), and the pages of its cars to come that are new, changed or due
   *  (marhaba.ts). `listsOnly`: nothing but the lists. */
  function pullMarhaba({ limit, lists, listsOnly }: { limit?: number; lists?: boolean; listsOnly?: boolean } = {}): Promise<MhPull | null> {
    if (Date.now() < mhPausedUntil) return Promise.resolve(null);
    mhTask ??= (async () => {
      const t0 = Date.now();
      mhBeganAt = t0;
      try {
        const res = await readMarhaba(store, { say, limit, lists, listsOnly, stopping: () => stopping, onFiled: () => tell(hooks.marhaba), onTurns: mhTurned, where: mhWhere, onSalePage: mhSalePage });
        if (listsOnly) return res;
        const at = nowIso();
        store.logMhPull(at, res, Date.now() - t0);
        lastMhAt = at;
        say(
          `marhaba: ${res.sales} sales · ${res.listed} car pages listed · ${res.read} read · ${res.added} new · ${res.changed} changed · ` +
            `${res.gone} gone · ${res.upcoming} cars to come` +
            (res.listPages ? ` · lists: ${res.listPages} pages, ${res.listCars} cars, ${res.listLeft} left them` : '') +
            (res.filed ? ` · ${res.filed} put in their sale by the lists` : '') +
            (res.unsure ? ` · ${res.unsure} on a day with several sales, in none for now` : '') +
            (res.rerun ? ` · ${res.rerun} back in a later sale` : '') +
            ` · run lists: ${res.runListsLinked} linked, ${res.runLists} read` +
            ` · ${res.held} changed pages left alone, their sale begun or the car sold` +
            (res.late ? ` · WARNING ${res.late} pages turned out to be of a sale begun` : '') +
            `${res.left ? ` · ${res.left} pages left for later` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`,
        );
        tell(hooks.marhaba);
        return res;
      } catch (err) {
        return mhFailed(err);
      } finally {
        mhTask = null;
      }
    })();
    return mhTask;
  }

  /**
   * Around a sale in the hall, Marhaba is read when its lists are due for it (listsDue), whatever its half hour. Between two readings, the
   * pages of the lists where cars waited for their turn are looked at again (turnsDue): once none does any more, the whole lists are read, for
   * the sale may be over.
   */
  function marhabaAround() {
    const now = Date.now();
    if (mhTask || now < mhPausedUntil) return;
    const sales = store.mhSales();
    const seen = { turns: store.mhTurns(), ends: store.hallEnds('mh') };
    const rested = now - mhBeganAt >= MH_AGAIN_MS;
    if (rested && listsDue(store.lastMhListReadAt(), sales, now, undefined, seen)) return void pullMarhaba();
    const due = rested ? turnsDue(sales, seen.turns, seen.ends, mhLooked, now) : [];
    if (!due.length) return;
    let none = false;
    mhTask = (async () => {
      try {
        for (const t of due) {
          mhLooked.set(t.sale, now);
          if ((await stillWaiting(t.waiting, mhWhere, () => stopping)) === false) none = true;
        }
      } catch (err) {
        mhFailed(err);
      } finally {
        mhTask = null;
      }
      return none && !stopping ? pullMarhaba({ listsOnly: true }) : null;
    })();
  }

  /** What the page of a sale says of its room, once its hour has come. */
  const mhSalePages = new Map<number, string>();
  function mhSalePage(id: number, html: string) {
    const kept = store.mhSales().find((s) => s.id === id);
    if (!kept?.startsAt || Date.parse(kept.startsAt) > Date.now() + MH_ROOMS_BEFORE_MS) return;
    const { startsAt, endsAt, total, live } = readSale(id, html);
    const said = `room ${live ? 'open' : 'not said open'}, ${total ?? '?'} cars, from ${startsAt ?? '?'} to ${endsAt ?? '?'}`;
    if (mhSalePages.get(id) === said) return;
    mhSalePages.set(id, said);
    say(`marhaba: the page of sale ${id}: ${said}`);
  }

  /** Around the sales of Marhaba, which of its live rooms are open, by its own page of them (mhrooms.ts). */
  function marhabaRooms() {
    const now = Date.now();
    if (mhRoomsTask || now < mhPausedUntil || now - mhRoomsAt < MH_ROOMS_MS) return;
    const ends = store.hallEnds('mh');
    const due = store.mhSales().filter((s) => {
      if (!s.startsAt || s.abroad || now < Date.parse(s.startsAt) - MH_ROOMS_BEFORE_MS) return false;
      return now < Math.min(mhSaleOver(s, s.startsAt), Date.parse(ends.get(s.id) ?? '') || Infinity);
    });
    if (!due.length) return;
    mhRoomsAt = now;
    mhRoomsTask = (async () => {
      try {
        const html = (await getText(`${MH_BASE}/auctions/live/join`)).data ?? '';
        const rooms = readRooms(html);
        const known = new Map([...store.hallRooms('mh')].map(([sale, room]) => [room, sale]));
        const open = rooms ? rooms.map((r) => `${shortRoom(r.room)}${known.has(r.room) ? ` (sale ${known.get(r.room)})` : ''}`).sort().join(' ') : '?';
        const shape = shapeOfRooms(html);
        const said = `${open} · ${shape.replace(/^\d+ characters/, '')}`;
        if (said === mhRoomsSaid) return;
        mhRoomsSaid = said;
        say(`marhaba: its live rooms open now: ${open || 'none'}, for the sales ${due.map((s) => s.id).join(' ')} · the page: ${shape}`);
      } catch (err) {
        mhFailed(err);
      } finally {
        mhRoomsTask = null;
      }
    })();
  }

  /** The live room of a sale of Marhaba shows these cars, not known here: it has just added them, and its lists may hold them. */
  function marhabaLists(cars: number[]) {
    const asked = cars.filter((id) => !mhAsked.has(id));
    if (!asked.length || mhTask || Date.now() < mhPausedUntil || Date.now() - mhBeganAt < MH_AGAIN_MS) return;
    for (const id of asked) mhAsked.add(id);
    say(`marhaba: its live room shows ${asked.length} cars Raynlens does not know: the lists are read again`);
    void pullMarhaba({ lists: true });
  }

  function awFailed(err: unknown) {
    if (err instanceof Refused) {
      awPausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
      say(`REFUSED while reading Al Wataneya: ${err.message}. Its reading waits 30 minutes. If it lasts, ask Al Wataneya to allow the collector.`);
    } else {
      say(`error while reading Al Wataneya: ${(err as Error).message}`);
    }
  }

  /** Reads the closes of Al Wataneya's cars that are due (wataneya.ts readAwCloses): the bid just before, and the last bid. */
  async function readCloses(): Promise<void> {
    const t0 = Date.now();
    const skip = SIDES.filter((side) => t0 < closesWait[side].until);
    if (!awClosesDue(store, t0).some((x) => !skip.includes(x.when))) return;
    const res = await readAwCloses(store, { stopping: () => stopping, skip });
    for (const side of SIDES) {
      if (skip.includes(side)) continue;
      // A minute; after the closes, twice as long each time, half an hour at most: before them, there is no time to wait.
      const failed = res.down[side] ? closesWait[side].failed + 1 : 0;
      const wait = side === 'before' ? 1 : Math.min(30, 2 ** (failed - 1));
      closesWait[side] = { failed, until: failed ? Date.now() + wait * 60_000 : 0 };
    }
    const failed = res.failed.before + res.failed.after;
    say(
      `wataneya closes: ${res.before} cars read just before${res.mute ? `, ${res.mute} told nothing` : ''} · ${res.after} asked after: ${res.bids} with their last bid, ${res.noBids} without a bid` +
        (res.silent ? `, ${res.silent} gave no amount` : '') +
        (res.empty ? `, ${res.empty} gave no vehicle` : '') +
        (res.spared ? `, ${res.spared} not asked, the site having dropped the bids of those before them` : '') +
        (res.shape ? ` (the first that told nothing: ${res.shape})` : '') +
        (res.moved ? ` · ${res.moved} close later than known` : '') +
        (failed ? ` · ${failed} failed (${res.failed.before} before, ${res.failed.after} after)${res.stopped ? `, stopped: ${res.stopped}` : ''}` : '') +
        ` (${Math.round((Date.now() - t0) / 1000)} s)`,
    );
    tell(hooks.closes, res);
  }

  /** Reads again the highest bids of the cars that close within three hours, when due (wataneya.ts readAwBids). */
  async function readBids(): Promise<void> {
    const t0 = Date.now();
    if (t0 < bidsWait || !awBidsDue(store, t0, bidsAsked).length) return;
    const res = await readAwBids(store, {
      say,
      asked: bidsAsked,
      between: readCloses,
      onUp: () => tell(hooks.awBid),
      // An ordinary reading waits for this one to end: it goes on after it.
      stopping: () => stopping || awTask !== null,
    });
    if (res.stopped) bidsWait = Date.now() + AW_BIDS_WAIT_MS;
    say(
      `wataneya bids: ${res.read} cars read near their close · ${res.up} went up${res.mute ? ` · ${res.mute} told nothing` : ''}` +
        `${res.failed ? ` · ${res.failed} failed${res.stopped ? `, stopped: ${res.stopped}` : ''}` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`,
    );
  }

  /** The closes due, then the bids to read again, between two readings of Al Wataneya: within one, the closes come before each vehicle. */
  function pullCloses(): Promise<void> {
    if (awTask || Date.now() < awPausedUntil) return Promise.resolve();
    closesTask ??= (async () => {
      try {
        await readCloses();
        await readBids();
      } catch (err) {
        awFailed(err);
      } finally {
        closesTask = null;
      }
    })();
    return closesTask;
  }

  /** Reads Al Wataneya's lists, and the data and reports of its vehicles that are new, changed or due (wataneya.ts). */
  function pullWataneya(limit?: number): Promise<AwPull | null> {
    if (Date.now() < awPausedUntil) return Promise.resolve(null);
    awTask ??= (async () => {
      await closesTask;
      const t0 = Date.now();
      try {
        const res = await readWataneya(store, { say, limit, stopping: () => stopping, between: readCloses });
        const at = nowIso();
        store.logAwPull(at, res, Date.now() - t0);
        lastAwAt = at;
        say(
          `wataneya: ${res.listed} vehicles listed (${res.pages} pages${res.complete ? '' : ', not every list answered'}) · ${res.added} new · ` +
            `${res.changed} changed · ${res.closed} closed · ${res.withdrawn} withdrawn · ${res.read} read · ${res.reports} reports · ` +
            `${res.open} on offer · ${res.withBid} with a bid${res.left ? ` · ${res.left} left for later` : ''}` +
            `${res.failed ? ` · ${res.failed} failed${res.stopped ? ', stopped there' : ''}: ${res.error}` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`,
        );
        tell(hooks.wataneya, res);
        return res;
      } catch (err) {
        awFailed(err);
        return null;
      } finally {
        awTask = null;
      }
    })();
    return awTask;
  }

  async function readDetail(id: number): Promise<void> {
    try {
      const raw = await ea.detail(id);
      const at = nowIso();
      if (!raw) {
        store.detailMissing(id, at);
        return;
      }
      const changed = store.saveDetail(id, fromDetail(raw), raw, at);
      counters.details += 1;
      if (changed.length) say(`lot ${id}: its description changed (${changed.join(', ')})`);
      tell(hooks.detail, id, changed);
    } catch (err) {
      failed(err, `the page of lot ${id}`);
    }
  }

  /** Reads a lot's inspection report once: its condition table is kept, the PDF is not. */
  async function readReportOf(id: number, url: string): Promise<void> {
    const at = () => nowIso();
    // The site writes "Upload Failed" in the link when the report never reached it.
    if (/upload failed/i.test(url)) {
      store.saveReport(id, url, null, 'missing', REPORT_READER_VERSION, at());
      return;
    }
    try {
      const { data } = await getBytes(url);
      if (!data) {
        store.saveReport(id, url, null, 'missing', REPORT_READER_VERSION, at());
        return;
      }
      const read = await readReport(data).catch(() => null);
      store.saveReport(id, url, read, read ? 'read' : 'unknown', REPORT_READER_VERSION, at());
      counters.reports += 1;
      tell(hooks.report, id);
    } catch (err) {
      failed(err, `the report of lot ${id}`);
    }
  }

  /** Reads the reports of up to `limit` lots that have one not read yet; the first lots to close come first. */
  async function readReports(limit: number): Promise<number> {
    let done = 0;
    while (done < limit && !stopping) {
      if (Date.now() < pausedUntil) break;
      const due = store.reportsDue(Math.min(25, limit - done));
      if (!due.length) break;
      for (const { id, url } of due) {
        if (stopping || Date.now() < pausedUntil) break;
        await readReportOf(id, url);
        done += 1;
        if (done % 100 === 0) say(`reports: ${done} read`);
      }
    }
    return done;
  }

  /** Reads the details of up to `limit` lots that need them; new lots come first. */
  async function readDetails(limit: number): Promise<number> {
    let done = 0;
    while (done < limit && !stopping) {
      if (Date.now() < pausedUntil) break;
      const ids = store.detailsDue(nowIso(), config.detailMaxAgeH, Math.min(25, limit - done));
      if (!ids.length) break;
      for (const id of ids) {
        if (stopping || Date.now() < pausedUntil) break;
        await readDetail(id);
        done += 1;
        if (done % 100 === 0) say(`details: ${done} lots read`);
      }
    }
    return done;
  }

  // A bid on a lot we do not know means a new lot: read the list again, at most once a minute.
  function pullSoon() {
    if (extraPull || stopping) return;
    extraPull = setTimeout(() => {
      extraPull = null;
      void pullList();
    }, 60_000);
  }

  function listen(): Live {
    live ??= startLive((msg) => {
      const b = fromBid(msg);
      if (!b) return;
      const known = store.applyBid(b, nowIso());
      if (known) counters.bids += 1;
      else {
        counters.unknownBids += 1;
        pullSoon();
      }
      tell(hooks.bid, b, known);
    }, say);
    return live;
  }

  function status() {
    const s = store.summary(nowIso());
    say(
      `status: ${s.open} open lots (${s.withDetails} with details) · ${s.closed} closed · ${s.withdrawn} withdrawn · ` +
        `${s.bidsLastHour} bids in the last hour · ${s.resaleListed} cars on resale sites · ` +
        `${store.mhCars(dubaiDay(new Date())).length} Marhaba cars to come · ${store.awOpenCount(nowIso())} Al Wataneya vehicles on offer · ` +
        `live ${live ? live.state() : 'off'}`,
    );
  }

  /** Waits, unless the engine stops first. */
  const pause = (ms: number) => Promise.race([sleep(ms), stopped]);

  return {
    counters,
    pullList,
    pullResale,
    pullAverages,
    pullOk,
    pullMarhaba,
    marhabaAround,
    marhabaRooms,
    marhabaLists,
    pullWataneya,
    pullCloses,
    readDetails,
    readReports,
    listen,
    status,

    /**
     * Runs until stop(): live bids, the list every few minutes, the resale sites as they are due, the lot pages as they are due,
     * and the inspection reports of the lots when no page is due.
     */
    async run(): Promise<void> {
      say(
        `collector started · list every ${config.listEverySec} s · details refreshed every ${config.detailMaxAgeH} h · ` +
          `Cars24 every ${config.resaleEverySec} s · CarSwitch every ${config.csEverySec} s · ok.com for the cars that lack others · Marhaba every ${config.mhEverySec} s · Al Wataneya every ${config.awEverySec} s · ` +
          `database ${config.dbPath}`,
      );
      const lastBids = awKeepLastBids(store, new Date());
      if (lastBids) say(`wataneya: ${lastBids} last bids, read just before their close, kept again`);
      listen();
      await pullList();
      if (stopping) return;
      timers.push(setInterval(() => void pullList(), config.listEverySec * 1000));
      // The resale sites are other hosts: their reading runs beside the auction's, with its own pace. After a restart,
      // a reading made a moment ago counts: the next one waits for its turn.
      const lastResale = Date.parse(store.lastResalePullAt() ?? '') || 0;
      const resaleIn = Math.max(0, lastResale + config.resaleEverySec * 1000 - Date.now());
      timers.push(
        setTimeout(() => {
          if (stopping) return;
          void pullResale();
          timers.push(setInterval(() => void pullResale(), config.resaleEverySec * 1000));
        }, resaleIn),
      );
      // The average prices: looked at every hour, read when they are a week old.
      void pullAverages();
      timers.push(setInterval(() => void pullAverages(), 3_600_000));
      // ok.com's ads, for the cars that lack others: looked at every half hour, as new cars come.
      void pullOk();
      timers.push(setInterval(() => void pullOk(), config.okEverySec * 1000));
      // Marhaba too, on its own schedule and at its own pace.
      const lastMh = Date.parse(store.lastMhPullAt() ?? '') || 0;
      const mhIn = Math.max(0, lastMh + config.mhEverySec * 1000 - Date.now());
      timers.push(
        setTimeout(() => {
          if (stopping) return;
          void pullMarhaba();
          timers.push(setInterval(() => void pullMarhaba(), config.mhEverySec * 1000));
        }, mhIn),
      );
      timers.push(setInterval(marhabaAround, 60_000));
      timers.push(setInterval(marhabaRooms, 20_000));
      // Al Wataneya, the same way.
      const lastAw = Date.parse(store.lastAwPullAt() ?? '') || 0;
      const awIn = Math.max(0, lastAw + config.awEverySec * 1000 - Date.now());
      timers.push(
        setTimeout(() => {
          if (stopping) return;
          void pullWataneya();
          timers.push(setInterval(() => void pullWataneya(), config.awEverySec * 1000));
        }, awIn),
      );
      timers.push(setInterval(() => void pullCloses(), AW_CLOSES_EVERY_MS));
      timers.push(setInterval(status, 5 * 60_000));
      while (!stopping) {
        const n = (await readDetails(25)) || (await readReports(10));
        if (!n) await pause(Date.now() < pausedUntil ? 60_000 : 20_000);
      }
      // A Marhaba, Al Wataneya, CarSwitch or ok.com reading under way ends at its next page: the store must stay open until then.
      await mhTask;
      await awTask;
      await closesTask;
      await resaleTask;
      await averagesTask;
      await okTask;
    },

    async stop(): Promise<void> {
      if (stopping) return;
      stopping = true;
      wake?.();
      for (const t of timers) clearInterval(t);
      if (extraPull) clearTimeout(extraPull);
      await live?.stop();
    },

    state(): EngineState {
      const iso = (ms: number) => (ms > Date.now() ? new Date(ms).toISOString() : null);
      return {
        live: live ? live.state() : 'off',
        lastBidAt: live?.lastBidAt()?.toISOString() ?? null,
        lastListAt,
        lastResaleAt,
        pausedUntil: iso(pausedUntil),
        resalePausedUntil: iso(Math.max(0, ...resalePausedUntil.values())),
        lastMarhabaAt: lastMhAt,
        marhabaPausedUntil: iso(mhPausedUntil),
        lastWataneyaAt: lastAwAt,
        wataneyaPausedUntil: iso(awPausedUntil),
      };
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
