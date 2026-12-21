// The Raynlens server: it runs the collector for good and serves, at one address, the site, the cars of the sale with
// their analysis data, and every new bid as it comes.
//
//   npm start            collect and serve (http://127.0.0.1:8787 by default)
//   COLLECT=0 npm start  serve what the database holds, without reading the sites
// Online (Dockerfile, railway.json), the database and the photos live on a disk of their own, copied each day.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config as collector } from '../../collector/src/config.ts';
import { createEngine, log } from '../../collector/src/engine.ts';
import { openStore } from '../../collector/src/store.ts';
import { ADMIN_KEY_MIN, createAdmin, takeImported } from './admin.ts';
import { startBackups } from './backup.ts';
import { config } from './config.ts';
import { createFeed } from './feed.ts';
import { createPhotos, eaImageOf } from './photos.ts';
import { createWeb } from './web.ts';

// A database sent by the move (src/admin.ts) takes the live one's place before it opens.
takeImported(collector.dbPath, log);
const store = openStore(collector.dbPath);
const photos = createPhotos(
  config.photoDir,
  (id) => {
    const row = store.getLot(id);
    return row ? eaImageOf(row) : null;
  },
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

if (config.adminKey && config.adminKey.length < ADMIN_KEY_MIN) log(`server: ADMIN_KEY is shorter than ${ADMIN_KEY_MIN} characters: the move stays closed`);
const admin =
  config.adminKey.length >= ADMIN_KEY_MIN
    ? createAdmin({
        key: config.adminKey,
        dbPath: collector.dbPath,
        photoDir: config.photoDir,
        log,
        // The host starts the server again; should anything still hold it, it stops all the same.
        restart: () => void shutdown('the database sent').finally(() => setTimeout(() => process.exit(0), 10_000).unref()),
      })
    : null;

const startedAt = new Date().toISOString();
const web = createWeb({
  key: config.key,
  admin,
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
log(
  `server: http://${at.address}:${at.port} · ${lots} cars · database ${collector.dbPath}${engine ? '' : ' · not collecting (COLLECT=0)'}` +
    (config.key ? ' · the data ask for the access code' : ' · the data are open (no RAYNLENS_KEY)') +
    (admin ? ' · the move is open (ADMIN_KEY)' : ''),
);

const backups = startBackups({ dbPath: collector.dbPath, dir: config.backupDir || join(dirname(collector.dbPath), 'backups'), keep: config.backupKeep, log });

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
    backups.stop();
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
