// Keeps the local copy of Emirates Auction's vehicle lots up to date.
//
//   npm start                         run for good: live bids, list every 5 min, details as they come
//   npm run once                      read the list once and stop
//   npm run once -- --details=all     … and the details of every lot that needs them
//   npm run once -- --live=120        … and listen to live bids for 2 minutes
//   npm run once -- --resale          … and read the resale sites, the average prices by model, and ok.com's ads wanted
//   npm run once -- --marhaba         … and read Marhaba's sales and car pages
//   npm run once -- --wataneya        … and read Al Wataneya's lists and vehicles
//   npm run marhaba                   read Marhaba alone (its sales, and the car pages new, changed or due)
//   npm run wataneya                  read Al Wataneya alone (its lists, and the vehicles new, changed or due)
//
// The Raynlens server (../server) runs the same engine, and serves what it collects to the site and the extension.
import { parseArgs } from 'node:util';
import { config } from './config.ts';
import { createEngine, log } from './engine.ts';
import { sleep } from './http.ts';
import { openStore } from './store.ts';

const { values: args } = parseArgs({
  options: {
    once: { type: 'boolean', default: false },
    details: { type: 'string' },
    live: { type: 'string' },
    resale: { type: 'boolean', default: false },
    marhaba: { type: 'boolean', default: false },
    wataneya: { type: 'boolean', default: false },
    /** With --once: leave Emirates Auction's list out. */
    'skip-list': { type: 'boolean', default: false },
  },
});

const store = openStore(config.dbPath);
const engine = createEngine(store);

async function runOnce() {
  if (!args['skip-list']) await engine.pullList();
  if (args.resale) {
    await engine.pullResale(true);
    await engine.pullAverages(true);
    await engine.pullOk();
  }
  if (args.marhaba) await engine.pullMarhaba();
  if (args.wataneya) await engine.pullWataneya();
  const want = args.details === 'all' ? Number.POSITIVE_INFINITY : Number(args.details ?? 0);
  if (want > 0) {
    log(`details: reading ${Number.isFinite(want) ? want : 'every'} lot(s) that need them`);
    log(`details: ${await engine.readDetails(want)} lots read`);
  }
  const seconds = Number(args.live ?? 0);
  if (seconds > 0) {
    engine.listen();
    log(`live: listening for ${seconds} s`);
    await sleep(seconds * 1000);
    await engine.stop();
    log(`live: ${engine.counters.bids} bids saved, ${engine.counters.unknownBids} on lots not in the list yet`);
    if (engine.counters.unknownBids) await engine.pullList();
  }
  engine.status();
}

async function runForever() {
  const shutdown = (signal: string) => {
    log(`${signal}: stopping`);
    void engine.stop();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  await engine.run();
}

try {
  if (args.once) await runOnce();
  else await runForever();
} finally {
  store.close();
}
