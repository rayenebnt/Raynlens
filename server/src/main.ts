// The Raynlens server: it runs the collector for good and serves, at one address, the site, the cars of the sale with
// their analysis data, and every new bid as it comes.
//
//   npm start            collect and serve (http://127.0.0.1:8787 by default)
//   COLLECT=0 npm start  serve what the database holds, without reading the sites
import { existsSync } from 'node:fs';
import { config as collector } from '../../collector/src/config.ts';
import { createEngine, log } from '../../collector/src/engine.ts';
import { openStore } from '../../collector/src/store.ts';
import { config } from './config.ts';
import { createFeed } from './feed.ts';
import { createPhotos } from './photos.ts';
import { createWeb } from './web.ts';

const store = openStore(collector.dbPath);
const photos = createPhotos(
  config.photoDir,
  (id) => store.getLot(id)?.image ?? null,
  log,
  undefined,
  (id) => store.mhPhotoOf(id),
  (lot) => store.awPhotoOf(lot),
);
const feed = createFeed(store, photos.spotOf, undefined, photos.spotOfMh, photos.spotOfAw);

const engine = config.collect
  ? createEngine(
      store,
      {
        bid: (b, known) => {
          if (known) feed.bid(b);
        },
        list: () => feed.refresh(),
        detail: (id) => feed.touch(id),
        report: (id) => feed.report(id),
        resale: () => feed.refresh(true),
        marhaba: () => feed.refresh(),
        wataneya: () => feed.refresh(),
      },
      log,
    )
  : null;

const startedAt = new Date().toISOString();
const web = createWeb({
  feed,
  photos,
  siteDir: config.siteDir,
  log,
  status: () => ({
    at: new Date().toISOString(),
    startedAt,
    collecting: engine !== null,
    collector: engine?.state() ?? null,
    feed: feed.state(),
    /** Browsers and panels following the changes now. */
    followers: web.followers(),
    photos: photos.stats(),
  }),
});

if (!existsSync(config.siteDir)) log(`server: the site is not built (${config.siteDir}): run npm run build in ../prototype. The data are served all the same.`);
const at = await web.listen(config.port, config.host);
const { lots } = feed.state();
log(`server: http://${at.address}:${at.port} · ${lots} cars · database ${collector.dbPath}${engine ? '' : ' · not collecting (COLLECT=0)'}`);

// The photos come in the background, the soonest to close first; then those of the lots that appear.
const photosOf = (list: { photo: { sheet: string } | null }[]) => list.flatMap((l) => (l.photo ? [l.photo.sheet] : []));
photos.prefetch(photosOf(feed.snapshot().lots));
feed.subscribe((e) => {
  if (e.change.type === 'lots') photos.prefetch(photosOf(e.change.lots));
  if (e.change.type === 'reload') photos.prefetch(photosOf(feed.snapshot().lots));
});

// Without the collector, lots still close with time: the sale is read again every few minutes all the same.
const idle = engine ? null : setInterval(() => feed.refresh(), 5 * 60_000);

let stopped: Promise<void> | null = null;
/** Stops once, whoever asks: a signal, or the end of the collection. */
const shutdown = (why: string) =>
  (stopped ??= (async () => {
    log(`${why}: stopping`);
    if (idle) clearInterval(idle);
    photos.stop();
    feed.stop();
    await engine?.stop();
    await web.close();
  })());
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  if (engine) await engine.run();
  else await new Promise<void>((ok) => web.server.on('close', () => ok()));
} finally {
  await shutdown('end');
  store.close();
}
