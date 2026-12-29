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
import { GC_NAME, isOver, lookAt, pullGulf as readGulf, readOffered, underWay, wordsOf as gulfWords, type GcHall } from './gulf.ts';
import { getBytes, Refused, sleep } from './http.ts';
import { startLive } from './live.ts';
import type { Live } from './live.ts';
import { getText } from './http.ts';
import {
  besideCard,
  calendarCards,
  calendarHas,
  cardsNew,
  countriesBy,
  dubaiDay,
  listsDue,
  mhGrown,
  MH_BASE,
  mhNews,
  mhSaleOver,
  mhLacks,
  mhShort,
  NO_PAGE,
  pullMarhaba as readMarhaba,
  readCalendar,
  readCards,
  stillWaiting,
  wholeDue,
} from './marhaba.ts';
import { leftOut, NOTHING_SEEN, type CardsSeen } from './mhoff.ts';
import { namesIn, readRooms, sinceNone, type MhRoom } from './mhrooms.ts';
import { plainCode, weekFiles, weekWords } from './mhweek.ts';
import type { MhCard, MhOnCalendar, MhOnPage, MhPull } from './marhaba.ts';
import { turnsDue } from './mhturns.ts';
import { DETAIL_READER_VERSION, fromBid, fromDetail, fromListItem } from './normalize.ts';
import type { BidUpdate } from './normalize.ts';
import { adsByCar, adsFor, readOkAds, readOkMap } from './okcom.ts';
import type { OkAd } from './okcom.ts';
import { readCells, readReport, REPORT_READER_VERSION } from './report.ts';
import { carsShort } from './short.ts';
import type { PullResult, ResalePull, Store } from './store.ts';
import { mhNoCars, noCars } from './view.ts';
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
  /** The live rooms it has open now, around its sales, each with the car on its block (mhrooms.ts). Returns how long until they are to be
   *  read again (ms). */
  marhabaRooms?: (open: MhRoom[]) => number;
  /** Al Wataneya's lists and vehicles were read. */
  wataneya?: (res: AwPull) => void;
  /** Its cars about to close, or just closed, were read for their last bid. */
  closes?: (res: AwCloses) => void;
  /** The highest bid of one of its cars went up, read again in its last hours. */
  awBid?: () => void;
  /** Gulf Cars Auction's sales, or their cars, are not what they were. */
  gulf?: () => void;
  /** Where one of its sales under way stands, at each look (gulf.ts lookAt). No car left: it is over. */
  gulfHall?: (hall: GcHall) => void;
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
  lastGulfAt: string | null;
  gulfPausedUntil: string | null;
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
/** Around its sales, the page of Marhaba's live rooms is read this often, unless the hook asks for it sooner: a room opens late, and
 *  closes early. From this long before the hour a sale is announced for, until this long after its end, in case it goes on. */
const MH_ROOMS_MS = 2 * 60_000;
const MH_ROOMS_BEFORE_MS = 5 * 60_000;
const MH_ROOMS_AFTER_MS = 20 * 60_000;
/** Whether one is due is looked at this often. */
const MH_ROOMS_LOOK_MS = 20_000;
/** With only one of them open, the page of them all is read this often: another one may open. */
const MH_ALL_ROOMS_MS = 60_000;
/** That page announces the sales to come: it is read this often at least, day and night, for one that is added, or put on another day. */
const MH_CARDS_MS = 10 * 60_000;
/** What its calendar showed counts for this long after it was read. */
const MH_CALENDAR_MS = 25 * 60_000;
/** The same news of a sale makes Marhaba read again this often at most: its own page may never say it. */
const MH_NEWS_MS = 2 * 3_600_000;
/** Where the sales that page announced and those it leaves out are kept, for the next start (mhoff.ts). */
const MH_CARDS = 'mh-cards';
/** One of these pages may come without what it holds, its server having failed for a moment: it is read again as soon as the ones before it
 *  were, this many times in a row. */
const MH_ODD_MOST = 5;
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
  /** The cars and the sales, not known here, that it was read for (marhabaNews): once for each, as nothing says that it will show them. */
  const mhAsked = new Set<string>();
  /** Those that wait for that reading, which came too soon after another one, and the page that showed them. */
  let mhLater: { news: MhOnPage; page: string } | null = null;
  /** The page of its lists each car stood on, by their last whole reading; and when the waiting cars of a sale were last looked for there. */
  const mhWhere = new Map<number, number>();
  const mhLooked = new Map<number, number>();
  /** Its live rooms: when they are to be looked at again, and how soon the hook last asked for that; the only one open, and when the page of
   *  them all was read; what the log last said of them, which of their pages is not one we know, as it said, and how many in a row were not. */
  let mhRoomsAt = 0;
  let mhRoomsEvery = MH_ROOMS_MS;
  let mhRoomsTask: Promise<void> | null = null;
  let mhOnly: string | null = null;
  let mhAllAt = 0;
  let mhCardsTask: Promise<void> | null = null;
  /** Its calendar (marhaba.ts readCalendar): when it was last asked for, what it showed and when, and what the log last said of it. */
  let mhCalendarTask: Promise<void> | null = null;
  let mhCalendarAt = 0;
  let mhCalendar: { at: number; sales: MhOnCalendar[] } | null = null;
  let mhCalendarSaid = '';
  let mhWeekSeen = '';
  /** What the sales to come lacked here last time, as the log said it; and what the site leaves out at the other houses, being no car. */
  let mhLacksSaid = '';
  let noCarsSaid = '';
  /** When its join page was last read, what it announced (cardsSeen), when each news of a sale last made Marhaba read again, and what the log
   *  last said of the page of each sale that gives no day to come. */
  let mhCardsAt = 0;
  let mhCardsSaid = '';
  let mhCards: CardsSeen = { ...NOTHING_SEEN, ...(JSON.parse(store.meta(MH_CARDS) ?? '{}') as Partial<CardsSeen>) };
  const mhNewsAt = new Map<string, number>();
  const mhTold = new Map<number, string>();
  let mhRoomsSaid = '';
  let mhOddSaid = '';
  let mhOdd = 0;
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
  // Gulf Cars Auction too: its calendar and its cars, and the hall of its sale under way, looked at while the rest is read.
  let gcPausedUntil = 0;
  let gcTask: Promise<void> | null = null;
  let gcHallTask: Promise<void> | null = null;
  let gcAfterTask: Promise<void> | null = null;
  /** Where each of its sales under way stood at the last look, those that are over, and until when the next look waits after some that failed. */
  const gcHalls = new Map<number, GcHall>();
  const gcOver = new Set<number>();
  let gcWait = { failed: 0, until: 0 };
  let gcAfterWait = 0;
  let lastGcAt: string | null = store.lastGcAt();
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
   *  (marhaba.ts). `listsOnly`: nothing but the lists. `sales`: those whose own page is to be read, whatever is known of them. */
  function pullMarhaba({ limit, lists, listsOnly, sales }: { limit?: number; lists?: boolean; listsOnly?: boolean; sales?: number[] } = {}): Promise<MhPull | null> {
    if (Date.now() < mhPausedUntil) return Promise.resolve(null);
    mhTask ??= (async () => {
      const t0 = Date.now();
      mhBeganAt = t0;
      try {
        const res = await readMarhaba(store, { say, limit, lists, listsOnly, sales, calendar: calendarNow(), stopping: () => stopping, onFiled: () => tell(hooks.marhaba), onTurns: mhTurned, where: mhWhere, told: mhTold });
        if (listsOnly) return res;
        const at = nowIso();
        // One cut short as the collector stops is begun again once it is back.
        if (!stopping) store.logMhPull(at, res, Date.now() - t0);
        lastMhAt = at;
        say(
          `marhaba: ${res.sales} sales${res.moved ? `, ${res.moved} new or at another time` : ''} · ${res.listed} car pages listed · ${res.read} read · ${res.added} new · ${res.changed} changed · ` +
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
        // The whole lists are read: what a sale to come lacks still is not on them, or not as we read them.
        if (res.listPages && !stopping)
          for (const s of mhShort(store, Date.now())) say(`marhaba: WARNING sale ${s.id} is announced with ${s.total} cars, and ${s.here} are known here`);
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
   * Around a sale in the hall, Marhaba is read when its lists are due for it (listsDue), whatever its half hour; and so it is once a sale to
   * come is announced with more cars than before: the page of that sale shows them all (wholeDue), else the lists may (mhGrown). Between two
   * readings, the pages of the lists where cars waited for their turn are looked at again (turnsDue): once none does any more, the whole lists
   * are read, for the sale may be over.
   */
  function marhabaAround() {
    const now = Date.now();
    if (mhTask || now < mhPausedUntil) return;
    const sales = store.mhSales();
    const seen = { turns: store.mhTurns(), ends: store.hallEnds('mh') };
    const rested = now - mhBeganAt >= MH_AGAIN_MS;
    if (rested && mhLater) {
      const { news, page } = mhLater;
      mhLater = null;
      // What a reading has brought meanwhile is not new any more.
      marhabaNews(mhNews(store, news), page);
      if (mhTask) return;
    }
    const more = rested ? wholeDue(store, now).filter((s) => s.more) : [];
    const grown = rested ? mhGrown(store, now) : [];
    const said = ({ id, total, before }: Pick<(typeof more)[number], 'id' | 'total' | 'before'>) => `sale ${id}, announced with ${total} cars${before === null ? '' : ` rather than ${before}`}`;
    if (grown.length) say(`marhaba: its lists are read again, for ${grown.map(said).join('; ')}`);
    else if (more.length) say(`marhaba: its pages are read again, for ${more.map(said).join('; ')}`);
    if (more.length || grown.length || (rested && listsDue(store.lastMhListReadAt(), sales, now, undefined, seen))) return void pullMarhaba();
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

  /** Marhaba has taken a sale off since `at`, or holds it after all (null): the site hears of it. */
  function mhOff(sale: number, at: string | null, why: string): void {
    if (!store.saveMhOff(sale, at)) return;
    say(`marhaba: sale ${sale} is ${at ? 'off' : 'on after all'}: ${why}`);
    tell(hooks.marhaba);
  }

  /** Marhaba's calendar, while it was read not long ago; and the sales to come it announces. */
  const calendarNow = (): MhOnCalendar[] => (mhCalendar && Date.now() - mhCalendar.at <= MH_CALENDAR_MS ? mhCalendar.sales : []);
  const onCalendar = (): MhCard[] => calendarCards(calendarNow(), Date.now());

  /** Of the sales to come Marhaba announces, one that is new, or at another time than the one known, has all its pages read at once, its lists
   *  too: they tell which cars it sells. */
  function announced(cards: MhCard[]): void {
    // A reading that began before this page was read may miss it: said again by the next one.
    if (mhTask || !cards.length) return;
    const now = Date.now();
    const news = cardsNew(cards, store.mhSales(), now).filter((c) => now - (mhNewsAt.get(`${c.id} ${c.startsAt}`) ?? 0) >= MH_NEWS_MS);
    if (!news.length) return;
    for (const c of news) mhNewsAt.set(`${c.id} ${c.startsAt}`, now);
    say(`marhaba: sale ${news.map((c) => c.id).join(', ')} is not as Raynlens knows it: Marhaba is read again`);
    void pullMarhaba({ lists: true, sales: news.map((c) => c.id) });
  }

  /** The sales to come that Marhaba's join page announces (marhaba.ts readCards), and those that neither it nor the calendar does (mhoff.ts). */
  function cardsSeen(html: string): void {
    mhCardsAt = Date.now();
    const calendar = onCalendar();
    const cards = readCards(html);
    /** Of both; for one they both have, as the calendar gives it: by its data. */
    const all = [...calendar, ...cards.filter((c) => !calendar.some((x) => x.id === c.id))];
    for (const c of all) mhOff(c.id, null, `its ${calendar.includes(c) ? 'calendar' : 'join page'} announces it`);
    const rooms = readRooms(html);
    /** A page we know, with no room open: what it does not announce is not to come. */
    const none = !!rooms && !rooms.to && !rooms.open.length;
    if (none) {
      const sales = store.mhSales();
      const turns = store.mhTurns();
      const went = (id: number) => {
        const startsAt = sales.find((s) => s.id === id)?.startsAt;
        return (!!startsAt && store.mhWent(id, dubaiDay(new Date(startsAt)))) || !!turns.get(id)?.waiting.length;
      };
      const fresh = calendarNow();
      const { seen, off } = leftOut(sales, all, mhCards, { went, noPage: (id) => mhTold.get(id) === NO_PAGE, told: (day) => calendarHas(fresh, day) }, Date.now());
      mhCards = seen;
      store.setMeta(MH_CARDS, JSON.stringify(seen));
      for (const id of off) mhOff(id, nowIso(), `${fresh.length ? 'neither its join page nor its calendar announces it' : 'its join page does not announce it'} any more, and its room has not opened`);
    }
    const says = cards.map((c) => `sale ${c.id} on ${c.startsAt?.slice(0, 16) ?? 'a day it does not say'}`).join('; ') || 'none';
    if (says !== mhCardsSaid && (cards.length || none)) {
      mhCardsSaid = says;
      say(`marhaba: the sales to come its join page announces: ${says}`);
      // How it writes them, when it is not as Raynlens reads them.
      for (const c of cards.filter((c) => c.startsAt === null).slice(0, 3)) say(`marhaba: that page says, of sale ${c.id}: ${besideCard(html, c.id)}`);
      if (!cards.length) {
        say(`marhaba: that page says: ${sinceNone(html)}`);
      }
    }
    announced(all);
  }

  /** Reads Marhaba's calendar, every ten minutes at most. */
  function marhabaCalendar(): Promise<void> | null {
    const now = Date.now();
    if (mhCalendarTask || mhTask || stopping || now < mhPausedUntil || now - mhCalendarAt < MH_CARDS_MS) return mhCalendarTask;
    mhCalendarAt = now;
    mhCalendarTask = (async () => {
      try {
        const html = (await getText(`${MH_BASE}/auctions/calendar`)).data ?? '';
        const sales = readCalendar(html);
        if (sales) mhCalendar = { at: Date.now(), sales };
        const near = (sales ?? []).filter((s) => s.startsAt && Math.abs(Date.parse(s.startsAt) - now) < 8 * 86_400_000).sort((a, b) => a.startsAt!.localeCompare(b.startsAt!));
        const days = (sales ?? []).flatMap((s) => (s.startsAt ? [s.startsAt.slice(0, 10)] : [])).sort();
        const says = sales
          ? `shows ${sales.length} sale${sales.length === 1 ? '' : 's'}${days.length ? `, from ${days[0]} to ${days.at(-1)}` : ''}; around now: ${near.map((s) => `${s.id ? `sale ${s.id}` : 'one without a number'} on ${s.startsAt!.slice(0, 16)}${s.total ? ` (${s.total} cars)` : ''}${s.note ? `, ${s.note}` : ''}`).join('; ') || 'none'}`
          : `is not a page we know: ${namesIn(html)}`;
        if (says !== mhCalendarSaid) say(`marhaba: its calendar ${says.slice(0, 2500)}`);
        mhCalendarSaid = says;
        // One taken for a sale abroad has its cars looked for at once; while Marhaba is read, the next reading of this page tells.
        const sides = sales && !mhTask ? countriesBy(store, sales) : [];
        for (const s of sides) say(`marhaba: sale ${s.id} is held ${s.abroad ? 'abroad' : 'in the UAE after all'}, by its calendar`);
        if (sides.length) tell(hooks.marhaba);
        const here = sides.filter((s) => !s.abroad).map((s) => s.id);
        if (here.length) void pullMarhaba({ lists: true, sales: here });
        else announced(onCalendar());
        const lacks = [...mhLacks(store, Date.now()), ...mhNoCars(store, Date.now())].join(' // ');
        if (lacks && lacks !== mhLacksSaid) say(`marhaba: ${lacks}`);
        mhLacksSaid = lacks;
        await weekSeen(html);
      } catch (err) {
        mhFailed(err);
      } finally {
        mhCalendarTask = null;
      }
    })();
    return mhCalendarTask;
  }

  /** Looks once at how the code of its calendar writes the sales it holds every week (mhweek.ts). */
  async function weekSeen(html: string): Promise<void> {
    const files = weekFiles(html);
    if (files.join() === mhWeekSeen) return;
    mhWeekSeen = files.join();
    say(`marhaba: week: ${files.length} files · in the page itself ${(html.match(/Jump to today/g) ?? []).length} / ${(html.match(/\d:\d\d PM/g) ?? []).length}`);
    for (const [i, file] of files.entries()) {
      if (stopping) return;
      const code = (await getText(file).catch((err: Error) => ({ data: null, status: err.message }))).data ?? '';
      const parts = i === 0 ? [code.slice(0, 60_000)] : weekWords(code);
      say(`marhaba: week: file ${i} ${file.split('/').at(-1)} · ${code.length} characters · ${parts.length} parts`);
      for (const [n, part] of parts.entries()) {
        const text = plainCode(part);
        for (let k = 0; k < text.length; k += 1_800) say(`marhaba: week: ${i}.${n}.${k / 1_800} ${text.slice(k, k + 1_800)}`);
      }
    }
  }

  /** Reads that page when nothing else has for a while. */
  function marhabaCards(): Promise<void> | null {
    const now = Date.now();
    if (mhCardsTask || mhTask || mhRoomsTask || stopping || now < mhPausedUntil || now - mhAllAt < MH_CARDS_MS) return mhCardsTask;
    mhAllAt = now;
    mhCardsTask = (async () => {
      try {
        cardsSeen((await getText(`${MH_BASE}/auctions/live/join`)).data ?? '');
      } catch (err) {
        mhFailed(err);
      } finally {
        mhCardsTask = null;
      }
    })();
    return mhCardsTask;
  }

  /** The live rooms Marhaba has open now, by its own page of them; null when it says nothing we know. With only one open, that page leads to
   *  the room's: it is then read straight, and the other now and then, for the rooms that open since. */
  async function openRooms(): Promise<MhRoom[] | null> {
    const all = `${MH_BASE}/auctions/live/join`;
    const read = async (url: string) => (await getText(url)).data ?? '';
    /** The rooms of the page of one of them, with the car on its block; null when it does not show it. */
    const shown = (html: string, room: string) => {
      const open = readRooms(html)?.open;
      return open?.some((r) => r.room === room && r.run !== null) ? open : null;
    };
    /** Said once, until the page is one we know again. */
    const odd = (page: string, which: string, html: string) => {
      if (mhOddSaid !== page) say(`marhaba: the page of ${which} is not one we know: ${namesIn(html)}`);
      mhOddSaid = page;
    };
    if (mhOnly !== null && Date.now() - mhAllAt < MH_ALL_ROOMS_MS) {
      const own = shown(await read(`${all}/${mhOnly}`), mhOnly);
      if (own) return own;
    }
    mhOnly = null;
    mhAllAt = Date.now();
    const html = await read(all);
    cardsSeen(html);
    const rooms = readRooms(html);
    if (!rooms) {
      odd('all', 'its live rooms', html);
      return null;
    }
    if (rooms.to) {
      const page = await read(`${all}/${rooms.to}`);
      const own = shown(page, rooms.to);
      if (!own) {
        // It is open: nothing more is known of it.
        odd(rooms.to, 'its only live room', page);
        return [{ room: rooms.to, sale: null, place: null, run: null, car: null, name: null, year: null, bid: null, green: null, paused: false }];
      }
      mhOnly = rooms.to;
      mhOddSaid = '';
      return own;
    }
    mhOddSaid = '';
    return rooms.open;
  }

  /** Around the sales of Marhaba, its live rooms, each with the car on its block (mhrooms.ts): as often as the hook asks for it. */
  function marhabaRooms(): Promise<void> | null {
    const now = Date.now();
    if (mhRoomsTask || stopping || now < mhPausedUntil || now < mhRoomsAt) return mhRoomsTask;
    const ends = store.hallEnds('mh');
    const due = store.mhSales().some((s) => {
      if (!s.startsAt || s.abroad || now < Date.parse(s.startsAt) - MH_ROOMS_BEFORE_MS) return false;
      // Its hall may have ended before its hour, or gone on past it.
      const end = Date.parse(ends.get(s.id) ?? '');
      return now < (Number.isNaN(end) ? mhSaleOver(s, s.startsAt) : end + MH_ROOMS_AFTER_MS);
    });
    mhRoomsAt = now + (due ? MH_ROOMS_MS : MH_ROOMS_LOOK_MS);
    if (!due) return null;
    mhRoomsTask = (async () => {
      try {
        const open = await openRooms();
        if (stopping) return;
        mhOdd = mhOddSaid ? mhOdd + 1 : 0;
        const again = mhOdd > 0 && mhOdd <= MH_ODD_MOST ? mhRoomsEvery : MH_ROOMS_MS;
        if (!open) {
          mhRoomsAt = now + again;
          return;
        }
        for (const r of open) if (r.sale !== null) mhOff(r.sale, null, 'its room is open');
        // The place of a sale whose own page gives none.
        if (open.filter((r) => r.sale !== null && r.place !== null && store.saveMhPlace(r.sale, r.place)).length) tell(hooks.marhaba);
        const which = (r: MhRoom) => (r.sale === null ? `…${r.room.slice(-4)}` : `of sale ${r.sale}`);
        const says = open.map(which).join(', ') || 'none';
        if (says !== mhRoomsSaid) say(`marhaba: its live rooms open now: ${open.map((r) => `${which(r)}${r.run === null ? '' : ` at run ${r.run}`}`).join(', ') || 'none'}`);
        mhRoomsSaid = says;
        if (!hooks.marhabaRooms) return;
        const every = hooks.marhabaRooms(open);
        if (!mhOdd) mhRoomsEvery = every;
        mhRoomsAt = now + Math.min(every, again);
      } catch (err) {
        mhFailed(err);
      } finally {
        mhRoomsTask = null;
      }
    })();
    return mhRoomsTask;
  }

  /** A page of Marhaba shows these cars and these sales, not known here: it has just added them, and its lists, or the pages of the sales, may
   *  hold them. They are read at once, or as soon as they may be (marhabaAround). */
  function marhabaNews({ cars, sales }: MhOnPage, page: string): void {
    const news = { cars: cars.filter((id) => !mhAsked.has(`car ${id}`)), sales: sales.filter((id) => !mhAsked.has(`sale ${id}`)) };
    if (!news.cars.length && !news.sales.length) return;
    if (mhTask || Date.now() < mhPausedUntil || Date.now() - mhBeganAt < MH_AGAIN_MS) return mhWait(news, page);
    mhLater = null;
    for (const id of news.cars) mhAsked.add(`car ${id}`);
    for (const id of news.sales) mhAsked.add(`sale ${id}`);
    const what = [news.cars.length ? `${news.cars.length} cars` : '', news.sales.length ? `sale ${news.sales.join(', ')}` : ''].filter(Boolean).join(' and ');
    say(`marhaba: ${page} shows ${what} Raynlens does not know: Marhaba is read again`);
    // A reading that fails has not looked for them: they wait for the next one.
    void pullMarhaba({ lists: true, sales: news.sales }).then((res) => (res || stopping ? undefined : mhWait(news, page)));
  }

  /** They wait for the next reading that may be made. */
  function mhWait({ cars, sales }: MhOnPage, page: string): void {
    for (const id of cars) mhAsked.delete(`car ${id}`);
    for (const id of sales) mhAsked.delete(`sale ${id}`);
    const before = mhLater?.news;
    mhLater = { news: { cars: [...new Set([...(before?.cars ?? []), ...cars])], sales: [...new Set([...(before?.sales ?? []), ...sales])] }, page };
  }

  /** The live room of a sale shows these cars, not known here. */
  const marhabaLists = (cars: number[]): void => marhabaNews({ cars, sales: [] }, 'its live room');

  /** What a page of Marhaba shows, open in the browser of someone of the team: what of it is new here, which is read at once, or soon; whether
   *  Marhaba is being read, and when it last was. What a reading has looked for in vain is on none of its lists: nothing more comes of it. */
  function marhabaSeen(shown: MhOnPage): MhOnPage & { reading: boolean; readAt: string | null } {
    const news = mhNews(store, shown);
    marhabaNews(news, "a page open in the team's browser");
    const at = Math.max(mhCardsAt, Date.parse(lastMhAt ?? '') || 0);
    const reading = mhTask !== null;
    return {
      cars: news.cars.filter((id) => reading || !mhAsked.has(`car ${id}`)),
      sales: news.sales.filter((id) => reading || !mhAsked.has(`sale ${id}`)),
      reading,
      readAt: at ? new Date(at).toISOString() : null,
    };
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

  function gcFailed(err: unknown) {
    const { message } = err as Error;
    // Told that it asks too much, it stops as if it were refused.
    if (err instanceof Refused || / answered 429$/.test(message)) {
      gcPausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
      say(`REFUSED while reading ${GC_NAME}: ${message}. Its reading waits 30 minutes. If it lasts, ask ${GC_NAME} to allow the collector.`);
    } else {
      say(`error while reading ${GC_NAME}: ${message}`);
    }
  }

  /** The sales of Gulf Cars Auction whose hall is to be followed now. */
  function gulfUnderWay() {
    const t = Date.now();
    const ends = store.hallEnds('gc');
    return underWay(store.gcSales(), t, (sale) => gcOver.has(sale) || Date.parse(ends.get(sale) ?? '') <= t);
  }

  /** Reads Gulf Cars Auction's calendar, and the cars of its sales to come that are new, changed or due (gulf.ts pullGulf). */
  function pullGulf(): Promise<void> {
    if (Date.now() < gcPausedUntil) return Promise.resolve();
    gcTask ??= (async () => {
      const t0 = Date.now();
      try {
        const res = await readGulf(store, { followed: (sale) => gulfUnderWay().some((s) => s.id === sale), stopping: () => stopping });
        lastGcAt = nowIso();
        if (!res.news.length) return;
        say(`gulf: ${res.sales} sales announced · ${res.read} cars read · ${res.news.join(' · ')} (${Math.round((Date.now() - t0) / 1000)} s)`);
        tell(hooks.gulf);
      } catch (err) {
        gcFailed(err);
      } finally {
        gcTask = null;
      }
    })();
    return gcTask;
  }

  /** Reads what became of the cars of its last sales, when that is due (gulf.ts readOffered); not while a hall of it is followed, for which it is
   *  asked something every few seconds. */
  function afterGulf(): Promise<void> {
    if (Date.now() < Math.max(gcPausedUntil, gcAfterWait) || gulfUnderWay().length) return Promise.resolve();
    gcAfterTask ??= (async () => {
      try {
        const res = await readOffered(store, { stopping: () => stopping });
        if (!res || !(res.back + res.left + res.kept)) return;
        say(`gulf: of the cars of its last sales, ${res.back} are offered again · ${res.left} no longer are · ${res.kept} still are, days later`);
        tell(hooks.gulf);
      } catch (err) {
        gcFailed(err);
        gcAfterWait = Date.now() + config.gcEverySec * 1000;
      } finally {
        gcAfterTask = null;
      }
    })();
    return gcAfterTask;
  }

  /** Looks at where its sales under way stand: a car is no longer on its site once its turn is over (gulf.ts lookAt). */
  function lookGulf(): Promise<void> {
    if (Date.now() < Math.max(gcPausedUntil, gcWait.until)) return Promise.resolve();
    // With no sale under way it is over at once: only once it was noted is the task forgotten.
    gcHallTask ??= followGulf().finally(() => {
      gcHallTask = null;
    });
    return gcHallTask;
  }

  async function followGulf(): Promise<void> {
    try {
      for (const { id, startsAt } of gulfUnderWay()) {
        if (stopping) break;
        const look = await lookAt(id, gcHalls.get(id) ?? null, store.gcReached(id));
        if (!look) continue;
        const { hall, cars } = look;
        gcHalls.set(id, hall);
        // A list with no car at all is believed once it stays so.
        const over = isOver(hall, startsAt, Date.now());
        if (cars && (cars.length || over)) {
          const news = gulfWords(id, store.keepGcCars(id, cars, nowIso(), hall.left[0]?.run));
          if (news.length) {
            say(`gulf: ${news.join(' · ')} · ${hall.left.length} to come`);
            tell(hooks.gulf);
          }
        }
        if (over) {
          gcOver.add(id);
          gcHalls.delete(id);
          say(`gulf: sale ${id} is over: no car is left in it`);
        }
        if (over || hall.left.length) tell(hooks.gulfHall, hall);
      }
      gcWait = { failed: 0, until: 0 };
    } catch (err) {
      gcFailed(err);
      // Twice as long each time, five minutes at most.
      const failed = gcWait.failed + 1;
      gcWait = { failed, until: Date.now() + Math.min(300, config.gcHallSec * 2 ** failed) * 1000 };
    }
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
        `${store.gcShownCars(nowIso()).length} Gulf Cars Auction cars to come · ` +
        `live ${live ? live.state() : 'off'}`,
    );
    const out = noCars(store, Date.now()).join(' // ');
    if (out && out !== noCarsSaid) say(`left out of the site, being no car: ${out}`);
    noCarsSaid = out;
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
    marhabaCards,
    marhabaCalendar,
    marhabaRooms,
    marhabaLists,
    marhabaSeen,
    pullWataneya,
    pullCloses,
    pullGulf,
    lookGulf,
    afterGulf,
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
          `Cars24 every ${config.resaleEverySec} s · CarSwitch every ${config.csEverySec} s · ok.com for the cars that lack others · Marhaba every ${config.mhEverySec} s · Al Wataneya every ${config.awEverySec} s · ${GC_NAME} every ${config.gcEverySec} s · ` +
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
      timers.push(setInterval(() => void marhabaCards(), 30_000));
      timers.push(setInterval(() => void marhabaCalendar(), 20_000));
      timers.push(setInterval(() => void marhabaRooms(), 2_000));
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
      // Gulf Cars Auction: its calendar says at once what is to be read.
      void pullGulf();
      timers.push(setInterval(() => void pullGulf(), config.gcEverySec * 1000));
      timers.push(setInterval(() => void lookGulf(), config.gcHallSec * 1000));
      timers.push(setInterval(() => void afterGulf(), 60_000));
      timers.push(setInterval(status, 5 * 60_000));
      while (!stopping) {
        const n = (await readDetails(25)) || (await readReports(10));
        if (!n) await pause(Date.now() < pausedUntil ? 60_000 : 20_000);
      }
      // A Marhaba, Al Wataneya, Gulf Cars Auction, CarSwitch or ok.com reading under way ends at its next page: the store must stay open until
      // then.
      await mhCardsTask;
      await mhTask;
      await awTask;
      await closesTask;
      await gcTask;
      await gcHallTask;
      await gcAfterTask;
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
        lastGulfAt: lastGcAt,
        gulfPausedUntil: iso(gcPausedUntil),
      };
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
