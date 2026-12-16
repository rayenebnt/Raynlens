// Keeps the local copy of Emirates Auction's vehicle lots up to date.
//
//   npm start                         run for good: live bids, list every 5 min, details as they come
//   npm run once                      read the list once and stop
//   npm run once -- --details=all     … and the details of every lot that needs them
//   npm run once -- --live=120        … and listen to live bids for 2 minutes
//   npm run once -- --resale          … and read the resale sites
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { fromCars24, readCars24 } from './cars24.ts';
import { config } from './config.ts';
import { createClient } from './ea.ts';
import { Refused, sleep } from './http.ts';
import { startLive } from './live.ts';
import type { Live } from './live.ts';
import { DETAIL_READER_VERSION, fromBid, fromDetail, fromListItem } from './normalize.ts';
import { openStore } from './store.ts';

const { values: args } = parseArgs({
  options: {
    once: { type: 'boolean', default: false },
    details: { type: 'string' },
    live: { type: 'string' },
    resale: { type: 'boolean', default: false },
  },
});

const log = (msg: string) => console.log(`${new Date().toISOString()}  ${msg}`);
const nowIso = () => new Date().toISOString();

const store = openStore(config.dbPath);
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
  if (n) log(`details: ${n} kept lot pages read again with the new reader (nothing asked to the site)`);
}

// After a refusal (401/403), every request waits this long: we never try to get around it.
const PAUSE_AFTER_REFUSAL_MS = 30 * 60_000;
let pausedUntil = 0;
let stopping = false;
const counters = { details: 0, bids: 0, unknownBids: 0 };

function failed(err: unknown, what: string) {
  if (err instanceof Refused) {
    pausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
    log(`REFUSED while reading ${what}: ${err.message}. Everything waits 30 minutes. If it lasts, ask Emirates Auction to allow the collector.`);
  } else {
    log(`error while reading ${what}: ${(err as Error).message}`);
  }
}

async function pullList(): Promise<void> {
  if (Date.now() < pausedUntil) return;
  const t0 = Date.now();
  try {
    const list = await ea.list();
    const at = nowIso();
    const res = store.applyList(
      list.Data.map((raw) => ({ core: fromListItem(raw), raw })),
      at,
    );
    store.logPull(at, res, Date.now() - t0);
    log(
      `list: ${res.total} lots · ${res.added} new · ${res.changed} changed · ${res.moved} with new bids · ${res.closed} closed · ${res.withdrawn} withdrawn (${Date.now() - t0} ms)`,
    );
  } catch (err) {
    failed(err, 'the list');
  }
}

// Resale sites have their own pause after a refusal: a refusal there must not stop the auction data.
let resalePausedUntil = 0;

/** Reads every used car for sale on the resale sites (Cars24 for now). */
async function pullResale(): Promise<void> {
  if (Date.now() < resalePausedUntil) return;
  const t0 = Date.now();
  try {
    const { cars, total } = await readCars24();
    const items = cars.flatMap((raw) => {
      const listing = fromCars24(raw);
      return listing ? [{ listing, raw }] : [];
    });
    const at = nowIso();
    const res = store.applyResale('cars24', items, at);
    store.logResalePull('cars24', at, res, Date.now() - t0);
    log(`resale: Cars24 ${res.total} cars of ${total ?? '?'} · ${res.added} new · ${res.repriced} new prices · ${res.gone} gone (${Date.now() - t0} ms)`);
  } catch (err) {
    if (err instanceof Refused) {
      resalePausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
      log(`REFUSED while reading Cars24: ${err.message}. Its reading waits 30 minutes. If it lasts, ask Cars24 to allow the collector.`);
    } else {
      log(`error while reading Cars24: ${(err as Error).message}`);
    }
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
    if (changed.length) log(`lot ${id}: its description changed (${changed.join(', ')})`);
  } catch (err) {
    failed(err, `the page of lot ${id}`);
  }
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
      if (done % 100 === 0) log(`details: ${done} lots read`);
    }
  }
  return done;
}

// A bid on a lot we do not know means a new lot: read the list again, at most once a minute.
let extraPull: NodeJS.Timeout | null = null;
function pullSoon() {
  if (extraPull) return;
  extraPull = setTimeout(() => {
    extraPull = null;
    void pullList();
  }, 60_000);
}

function startLiveBids(): Live {
  return startLive((msg) => {
    const b = fromBid(msg);
    if (!b) return;
    if (store.applyBid(b, nowIso())) counters.bids += 1;
    else {
      counters.unknownBids += 1;
      pullSoon();
    }
  }, log);
}

function status(live: Live | null) {
  const s = store.summary(nowIso());
  log(
    `status: ${s.open} open lots (${s.withDetails} with details) · ${s.closed} closed · ${s.withdrawn} withdrawn · ` +
      `${s.bidsLastHour} bids in the last hour · ${s.resaleListed} cars on resale sites · live ${live ? live.state() : 'off'}`,
  );
}

async function runOnce() {
  await pullList();
  if (args.resale) await pullResale();
  const want = args.details === 'all' ? Number.POSITIVE_INFINITY : Number(args.details ?? 0);
  if (want > 0) {
    log(`details: reading ${Number.isFinite(want) ? want : 'every'} lot(s) that need them`);
    log(`details: ${await readDetails(want)} lots read`);
  }
  const seconds = Number(args.live ?? 0);
  if (seconds > 0) {
    const live = startLiveBids();
    log(`live: listening for ${seconds} s`);
    await sleep(seconds * 1000);
    await live.stop();
    log(`live: ${counters.bids} bids saved, ${counters.unknownBids} on lots not in the list yet`);
    if (counters.unknownBids) await pullList();
  }
  status(null);
}

async function runForever() {
  log(
    `collector started · list every ${config.listEverySec} s · details refreshed every ${config.detailMaxAgeH} h · ` +
      `resale sites every ${config.resaleEverySec} s · database ${config.dbPath}`,
  );
  const live = startLiveBids();
  await pullList();
  const listTimer = setInterval(() => void pullList(), config.listEverySec * 1000);
  // The resale sites are other hosts: their reading runs beside the auction's, with its own pace.
  void pullResale();
  const resaleTimer = setInterval(() => void pullResale(), config.resaleEverySec * 1000);
  const statusTimer = setInterval(() => status(live), 5 * 60_000);

  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log(`${signal}: stopping`);
    clearInterval(listTimer);
    clearInterval(resaleTimer);
    clearInterval(statusTimer);
    if (extraPull) clearTimeout(extraPull);
    await live.stop();
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  while (!stopping) {
    const n = await readDetails(25);
    if (!n) await sleep(Date.now() < pausedUntil ? 60_000 : 20_000);
  }
}

try {
  if (args.once) await runOnce();
  else await runForever();
} finally {
  store.close();
}
