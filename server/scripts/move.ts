// Moves the database and the lots' photos from this computer to a Raynlens server online, once (src/admin.ts):
//
//   ADMIN_KEY=… RAYNLENS_KEY=… NODE_USE_ENV_PROXY=1 node --disable-warning=ExperimentalWarning scripts/move.ts https://…
//
// It copies the database as it stands (SQLite's own backup: the collector may keep running), sends the photos that the
// server's lots will show and that this computer already has, then the database, compressed. The server keeps it and
// starts again on it; the script waits for it and compares the number of cars. The database and the photos are the
// collector's and the server's (EA_DB, PHOTO_DIR). The keys come from the environment, never from the command line.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { config as collector } from '../../collector/src/config.ts';
import { openStore } from '../../collector/src/store.ts';
import { config } from '../src/config.ts';
import { createFeed } from '../src/feed.ts';
import { createPhotos, eaImageOf } from '../src/photos.ts';

const base = (process.argv[2] ?? '').replace(/\/+$/, '');
const adminKey = (process.env.ADMIN_KEY ?? '').trim();
const siteKey = (process.env.RAYNLENS_KEY ?? '').trim();
if (!/^https?:\/\//.test(base) || !adminKey) {
  console.error('Usage: ADMIN_KEY=… [RAYNLENS_KEY=…] node scripts/move.ts https://server');
  process.exit(2);
}
const say = (msg: string) => console.log(`${new Date().toISOString().slice(11, 19)}  ${msg}`);

// 1. Two copies of the database as it stands: one to send, one to read the lots from (opening it may write to it).
const work = mkdtempSync(join(tmpdir(), 'raynlens-move-'));
const sent = join(work, 'sent.db');
const read = join(work, 'read.db');
const source = new DatabaseSync(collector.dbPath, { readOnly: true });
try {
  await backup(source, sent, { rate: -1 });
  await backup(source, read, { rate: -1 });
} finally {
  source.close();
}
const lotsOf = (path: string) => {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return (db.prepare('SELECT count(*) AS n FROM lots').get() as { n: number }).n;
  } finally {
    db.close();
  }
};
say(`database copied: ${collector.dbPath} (${lotsOf(sent)} lots)`);

// 2. The photos the server's lots will show, named as the server names them; nothing is downloaded here.
const store = openStore(read);
const photos = createPhotos(
  join(work, 'photos'),
  (id) => {
    const row = store.getLot(id);
    return row ? eaImageOf(row) : null;
  },
  () => {},
  async () => ({ status: 404, data: new Uint8Array() }),
  (id) => store.mhPhotoOf(id),
  (lot) => store.awPhotoOf(lot),
);
const feed = createFeed(store, photos.spotOf, undefined, photos.spotOfMh, photos.spotOfAw);
const cars = feed.snapshot().lots;
const names = [...new Set(cars.flatMap((l) => (l.photo ? [l.photo.sheet.split('/').pop()!] : [])))];
feed.stop();
photos.stop();
store.close();
const here = names.filter((n) => existsSync(join(config.photoDir, n)));
say(`${cars.length} cars on the site, ${names.length} photos: ${here.length} here, ${names.length - here.length} for the server to download`);

const admin = { 'X-Admin-Key': adminKey };
async function put(path: string, body: Buffer, headers: Record<string, string> = {}): Promise<{ status: number; text: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, { method: 'PUT', headers: { ...admin, ...headers }, body });
      return { status: res.status, text: (await res.text()).trim() };
    } catch (err) {
      if (attempt >= 4) throw err;
      await new Promise((ok) => setTimeout(ok, 2000 * attempt));
    }
  }
}

// 3. The photos, four at a time.
let kept = 0;
const failed: string[] = [];
const queue = [...here];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const r = await put(`/admin/photo/${name}`, readFileSync(join(config.photoDir, name)));
      if (r.status === 201) kept++;
      else failed.push(`${name}: ${r.status} ${r.text}`);
      if ((kept + failed.length) % 250 === 0) say(`photos: ${kept + failed.length} / ${here.length}`);
    }
  }),
);
say(`photos sent: ${kept}${failed.length ? `, ${failed.length} refused (${failed.slice(0, 3).join('; ')})` : ''}`);
if (failed.length) process.exitCode = 1;

// 4. The database, compressed. The server keeps it and starts again on it.
const before = await fetch(`${base}/api/status`, { headers: siteKey ? { 'X-Raynlens-Key': siteKey } : {} })
  .then((r) => (r.ok ? (r.json() as Promise<{ startedAt?: string }>) : null))
  .catch(() => null);
const zipped = gzipSync(readFileSync(sent), { level: 6 });
say(`database: sending ${(zipped.length / 1e6).toFixed(1)} MB`);
const r = await put('/admin/db', zipped, { 'Content-Encoding': 'gzip', 'Content-Type': 'application/octet-stream' });
say(`database: ${r.status} ${r.text}`);
rmSync(work, { recursive: true, force: true });
if (r.status !== 202) process.exit(1);

// 5. The server again, on the database sent.
for (let i = 0; i < 90; i++) {
  await new Promise((ok) => setTimeout(ok, 2000));
  const status = await fetch(`${base}/api/status`, { headers: siteKey ? { 'X-Raynlens-Key': siteKey } : {} })
    .then((res) => (res.ok ? (res.json() as Promise<{ startedAt?: string; feed?: { lots?: number } }>) : null))
    .catch(() => null);
  if (status?.startedAt && status.startedAt !== before?.startedAt) {
    say(`the server started again at ${status.startedAt}: ${status.feed?.lots ?? '?'} cars on the site (${cars.length} here)`);
    process.exit(process.exitCode ?? 0);
  }
}
say('the server did not come back within 3 minutes: look at its logs');
process.exit(1);
