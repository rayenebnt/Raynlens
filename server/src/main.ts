// The Raynlens server: it runs the collector for good and serves, at one address, the site, the cars of the sale with
// their analysis data, and every new bid as it comes.
//
//   npm start            collect and serve (http://127.0.0.1:8787 by default)
//   COLLECT=0 npm start  serve what the database holds, without reading the sites
// Online (Dockerfile, on Railway), the database and the photos live on a disk of their own, copied each day.
// The accounts and payments come on once their settings are all given (src/config.ts): until then the site stays open.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config as collector } from '../../collector/src/config.ts';
import { createEngine, log } from '../../collector/src/engine.ts';
import { getBytes } from '../../collector/src/http.ts';
import { mhInRoom, mhNews } from '../../collector/src/marhaba.ts';
import { openStore } from '../../collector/src/store.ts';
import { createAccess } from './access.ts';
import { createAccountRoutes } from './account-routes.ts';
import { openAccounts } from './accounts.ts';
import { ADMIN_KEY_MIN, createAdmin, takeImported } from './admin.ts';
import { createAds } from './ads.ts';
import { startBackups } from './backup.ts';
import { accountsAsked, accountsMissing, config } from './config.ts';
import { makeRoom, startDisk } from './disk.ts';
import { createFeed } from './feed.ts';
import { createHalls } from './halls.ts';
import type { Looker } from './looker.ts';
import { logMailer, resendMailer } from './mail.ts';
import { createPhotos, eaImagesOf } from './photos.ts';
import { createStripe, isLiveKey } from './stripe.ts';
import { createWeb } from './web.ts';

// A database sent by the move (src/admin.ts) takes the live one's place before it opens.
takeImported(collector.dbPath, log);
const store = openStore(collector.dbPath);
const backupDir = config.backupDir || join(dirname(collector.dbPath), 'backups');
const onDisk = { store, dbPath: collector.dbPath, backupDir, keep: config.backupKeep, log };
makeRoom(onDisk);
const photos = createPhotos(
  config.photoDir,
  (id) => {
    const row = store.getLot(id);
    return row ? eaImagesOf(row) : [];
  },
  log,
  undefined,
  (id) => store.mhPhotoOf(id),
  (lot) => store.awPhotoOf(lot),
  (lot) => store.aqPhotoOf(lot),
  (id) => store.gcPhotoOf(id),
);
const feed = createFeed(store, photos.spotOf, undefined, photos.spotOfMh, photos.spotOfAw, photos.spotOfAq, photos.spotOfPl, photos.spotOfCp, photos.spotOfGc);
const halls = createHalls({
  feed,
  store,
  log,
  photoOf: photos.spotOfHall,
  // Marhaba puts cars in a sale until its last hour, and after: its live room shows them before anything else does.
  lacks: (house, sale, cars) => {
    if (house !== 'mh') return;
    const { filed, unknown } = mhInRoom(store, sale, cars, new Date().toISOString());
    if (filed) {
      log(`marhaba: ${filed} cars put in sale ${sale}, where its live room shows them`);
      setImmediate(() => feed.refresh());
    }
    if (unknown.length) engine?.marhabaLists(unknown);
  },
});
const ads = createAds({ store, refresh: () => feed.refresh(true), log });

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
        averages: () => feed.refresh(true),
        marhaba: () => feed.refresh(),
        // By its lists, a sale is over, or goes on.
        marhabaTurns: (sale, says, since) => halls.turns(sale, says, since),
        // Its live rooms, by its own page of them: the halls nobody of the team is in are followed by it.
        marhabaRooms: (open) => halls.opened(open),
        wataneya: () => feed.refresh(),
        closes: () => feed.refresh(),
        awBid: () => feed.awBid(),
        gulf: () => feed.refresh(),
        // The cars its sale under way still has to come: its hall is followed by them, and its bids by the page of its room somebody has open.
        gulfHall: (hall) => halls.gulf(hall),
      },
      log,
    )
  : null;

/** What the photos of the cars show, as Claude sees it: with its key only. What that takes is loaded then, and the site does without it if it
 *  does not load. */
async function openLooker(): Promise<Looker | null> {
  if (!config.aiKey) return null;
  try {
    const [{ createLooker }, { openEyes }, { shrink }] = await Promise.all([import('./looker.ts'), import('./eyes.ts'), import('./shrink.ts')]);
    const eyes = openEyes({ key: config.aiKey, base: config.aiBase || undefined });
    return createLooker({ store, feed, eyes, sentPhoto: photos.sentOf, download: (url) => getBytes(url, { retries: 1 }), shrink, usd: config.aiUsd, log });
  } catch (err) {
    log(`server: nobody looks at the photos (${err instanceof Error ? err.message.slice(0, 200) : 'no reason given'})`);
    return null;
  }
}
const looker = await openLooker();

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

// The accounts: on once Stripe, the site's address and the e-mails are all set.
const missing = accountsMissing();
if (missing.length && accountsAsked()) log(`server: the accounts stay off, missing: ${missing.join(', ')}`);
const accountsDb = config.accountsDb || join(dirname(collector.dbPath), 'accounts.db');
const accounts = missing.length ? null : openAccounts(accountsDb, { live: isLiveKey(config.stripeKey) });
const stripe = accounts
  ? createStripe({
      key: config.stripeKey,
      publicUrl: config.publicUrl,
      accounts,
      log,
      webhookSecret: config.stripeWebhookSecret || undefined,
      base: config.stripeApiBase || undefined,
    })
  : null;
const access = accounts ? createAccess(feed) : null;
const routes =
  accounts && stripe && access
    ? createAccountRoutes({
        accounts,
        stripe,
        access,
        publicUrl: config.publicUrl,
        log,
        mailer: config.mailToLog ? logMailer(log) : resendMailer({ key: config.resendKey, from: config.mailFrom, base: config.resendApiBase || undefined }),
      })
    : null;
stripe?.start();
const disk = startDisk({ ...onDisk, photos, lots: () => feed.snapshot().lots });

const startedAt = new Date().toISOString();
const web = createWeb({
  key: config.key,
  devKey: config.devKey,
  devFrom: config.devFrom,
  admin,
  accounts: routes && access ? { routes, access } : null,
  feed,
  photos,
  halls,
  ads,
  looker,
  // Without a collector, nothing reads Marhaba: what is new on that page stays new.
  marhaba: (shown) => engine?.marhabaSeen(shown) ?? { ...mhNews(store, shown), reading: false, readAt: store.lastMhPullAt() },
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
    /** The photos looked at for the cars' damage (looker.ts); null without a key for Claude. */
    eyes: looker?.stats() ?? null,
    /** What takes the room on the disk, at the last look. */
    disk: disk.state(),
  }),
});

if (!existsSync(config.siteDir)) log(`server: the site is not built (${config.siteDir}): run npm run build in ../prototype. The data are served all the same.`);
const at = await web.listen(config.port, config.host);
const { lots } = feed.state();
log(
  `server: http://${at.address}:${at.port} · ${lots} cars · database ${collector.dbPath}${engine ? '' : ' · not collecting (COLLECT=0)'}` +
    (config.key ? ' · the data ask for the access code' : ' · the data are open (no RAYNLENS_KEY)') +
    (config.devKey ? " · fed with the team's code" : '') +
    (looker ? ` · the photos are looked at, for ${config.aiUsd} $ a month at most` : '') +
    (admin ? ' · the move is open (ADMIN_KEY)' : '') +
    (accounts && stripe ? ` · accounts on (${stripe.mode === 'live' ? 'real payments' : "Stripe's test payments"}, ${accounts.counts().accounts} accounts)` : ' · accounts off'),
);
if (config.mailToLog && accounts) log('server: MAIL_TO_LOG=1: the codes are written in this log, for tests only');

const backups = startBackups({ dbPath: collector.dbPath, dir: backupDir, keep: config.backupKeep, log });
// The accounts' database once a day too; the copies already there are kept even while the accounts are off.
const accountBackups = accounts && existsSync(accountsDb) ? startBackups({ dbPath: accountsDb, dir: backupDir, keep: config.backupKeep, log, prefix: 'accounts' }) : null;

// The photos come in the background, the soonest to close first; then those of the lots that appear.
const photosOf = (list: { photo: { sheet: string } | null }[]) => list.flatMap((l) => (l.photo ? [l.photo.sheet] : []));
photos.prefetch(photosOf(feed.snapshot().lots));
feed.subscribe((e) => {
  if (e.change.type === 'lots') photos.prefetch(photosOf(e.change.lots));
  if (e.change.type === 'reload') photos.prefetch(photosOf(feed.snapshot().lots));
});

void looker?.run();

// Without the collector, lots still close with time: the sale is read again every few minutes all the same.
const idle = engine ? null : setInterval(() => feed.refresh(), 5 * 60_000);

let stopped: Promise<void> | null = null;
/** Stops once, whoever asks: a signal, or the end of the collection. */
const shutdown = (why: string) =>
  (stopped ??= (async () => {
    log(`${why}: stopping`);
    if (idle) clearInterval(idle);
    backups.stop();
    accountBackups?.stop();
    disk.stop();
    photos.stop();
    looker?.stop();
    halls.stop();
    ads.stop();
    feed.stop();
    await engine?.stop();
    await web.close();
  })());
/** A signal: the server stops, within 10 seconds even if a request to a site is still waiting to try again. */
const onSignal = (signal: string) => {
  void shutdown(signal);
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.on('SIGINT', () => onSignal('SIGINT'));
process.on('SIGTERM', () => onSignal('SIGTERM'));

try {
  if (engine) await engine.run();
  else await new Promise<void>((ok) => web.server.on('close', () => ok()));
} finally {
  await shutdown('end');
  store.close();
  accounts?.close();
}
// Stopped: a request to a site may still be waiting to try again (collector/src/http.ts), its answer no longer wanted.
process.exit(0);
