import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fromListItem } from '../../collector/src/normalize.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawListItem } from '../../collector/src/types.ts';
import { createAdmin, importedOf, takeImported } from '../src/admin.ts';
import { backupNow, backupsIn } from '../src/backup.ts';
import { createFeed } from '../src/feed.ts';
import { createPhotos } from '../src/photos.ts';
import { createWeb } from '../src/web.ts';

const item = (id: number): RawListItem => ({
  Id: id,
  Title: `2020 Example Car ${id}`,
  Year: 2020,
  Odometer: 50000,
  Tags: [],
  CurrentPriceStr: '10,000',
  Bids: 1,
  EndDate: '2026-12-20T18:00:00',
  MinIncrement: 100,
  MainImage: `https://cdn.example/${id}/[w]x[h].jpg`,
});

/** A Raynlens database on disk with these lots, closed. */
function databaseWith(path: string, ids: number[]) {
  const s = openStore(path);
  s.applyList(ids.map((id) => ({ core: fromListItem(item(id)), raw: item(id) })), '2026-12-17T08:00:00.000Z');
  s.close();
}
const lotsIn = (path: string) => {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return (db.prepare('SELECT count(*) AS n FROM lots').get() as { n: number }).n;
  } finally {
    db.close();
  }
};

const KEY = 'a-long-admin-key-for-the-tests-0123456789';
const root = mkdtempSync(join(tmpdir(), 'raynlens-admin-'));
const live = join(root, 'data', 'raynlens.db');
const photoDir = join(root, 'data', 'photos');
databaseWith(live, [1]);
const store = openStore(':memory:');
const photos = createPhotos(photoDir, () => null, () => {}, async () => ({ status: 404, data: new Uint8Array() }));
const feed = createFeed(store, photos.spotOf);
let restarts = 0;
const admin = createAdmin({ key: KEY, dbPath: live, photoDir, log: () => {}, restart: () => restarts++ });
const web = createWeb({ feed, photos, siteDir: root, log: () => {}, status: () => ({}), admin });
const closed = createWeb({ feed, photos, siteDir: root, log: () => {}, status: () => ({}) });
let base = '';
let closedBase = '';

before(async () => {
  base = `http://127.0.0.1:${(await web.listen(0, '127.0.0.1')).port}`;
  closedBase = `http://127.0.0.1:${(await closed.listen(0, '127.0.0.1')).port}`;
});
after(async () => {
  feed.stop();
  photos.stop();
  await web.close();
  await closed.close();
});

function put(url: string, body: Buffer, headers: Record<string, string> = {}): Promise<{ status: number; text: string }> {
  return new Promise((ok, fail) => {
    const req = request(url, { method: 'PUT', headers: { 'Content-Length': String(body.length), ...headers } }, (res) => {
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => ok({ status: res.statusCode ?? 0, text: Buffer.concat(parts).toString() }));
    });
    req.on('error', fail);
    req.end(body);
  });
}

test('without ADMIN_KEY, the move does not exist', async () => {
  const r = await put(`${closedBase}/admin/db`, Buffer.from('x'), { 'X-Admin-Key': KEY });
  assert.equal(r.status, 404);
});

test('the move asks its key, and PUT only', async () => {
  assert.equal((await put(`${base}/admin/db`, Buffer.from('x'))).status, 403);
  assert.equal((await put(`${base}/admin/db`, Buffer.from('x'), { 'X-Admin-Key': 'wrong' })).status, 403);
  const got = await fetch(`${base}/admin/db`, { headers: { 'X-Admin-Key': KEY } });
  assert.equal(got.status, 405);
});

test('a database sent replaces the live one at the next start, and the server starts again', async () => {
  const sent = join(root, 'sent.db');
  databaseWith(sent, [1, 2, 3]);
  // Something else than a database is refused, and leaves nothing behind.
  const bad = await put(`${base}/admin/db`, Buffer.from('not a database at all, just some words'), { 'X-Admin-Key': KEY });
  assert.equal(bad.status, 422);
  assert.equal(existsSync(importedOf(live)), false);
  assert.equal(restarts, 0);
  // The database itself, zipped on the way.
  const r = await put(`${base}/admin/db`, gzipSync(readFileSync(sent)), { 'X-Admin-Key': KEY, 'Content-Encoding': 'gzip' });
  assert.equal(r.status, 202);
  assert.match(r.text, /3 lots/);
  await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(restarts, 1);
  assert.equal(lotsIn(live), 1, 'the live database stays until the next start');
  assert.equal(takeImported(live, () => {}), true);
  assert.equal(lotsIn(live), 3);
  assert.equal(existsSync(importedOf(live)), false);
  assert.equal(takeImported(live, () => {}), false, 'once only');
});

test('a photo sent is kept under its own name; other names and other files are refused', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  assert.equal((await put(`${base}/admin/photo/mh-12-0123456789.jpg`, jpeg, { 'X-Admin-Key': KEY })).status, 201);
  assert.deepEqual(readFileSync(join(photoDir, 'mh-12-0123456789.jpg')), jpeg);
  assert.equal((await put(`${base}/admin/photo/..%2Fescape.jpg`, jpeg, { 'X-Admin-Key': KEY })).status, 400);
  assert.equal((await put(`${base}/admin/photo/12-0123456789.png`, jpeg, { 'X-Admin-Key': KEY })).status, 400);
  assert.equal((await put(`${base}/admin/photo/13-0123456789.jpg`, Buffer.from('<html>'), { 'X-Admin-Key': KEY })).status, 422);
  assert.equal(existsSync(join(photoDir, '13-0123456789.jpg')), false);
  assert.deepEqual(readdirSync(photoDir).filter((n) => n.endsWith('.part')), []);
});

test('the daily copy: the whole database, compressed, the newest few kept', async () => {
  const dir = join(root, 'backups');
  const days = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'];
  for (const [i, day] of days.entries()) {
    const name = await backupNow({ dbPath: live, dir, keep: 3, log: () => {}, now: () => new Date(`${day}T03:00:00Z`) });
    assert.equal(name, `raynlens-${day}.db.gz`);
    // Each copy is a day older than the next.
    const at = new Date(`${day}T03:00:00Z`).getTime() / 1000;
    utimesSync(join(dir, name), at, at);
    assert.equal(backupsIn(dir).length, Math.min(i + 1, 3));
  }
  assert.deepEqual(
    backupsIn(dir).map((b) => b.name),
    ['raynlens-2026-12-21.db.gz', 'raynlens-2026-12-20.db.gz', 'raynlens-2026-12-19.db.gz'],
  );
  assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith('.')), [], 'no half-made copy left');
  const back = join(root, 'back.db');
  writeFileSync(back, gunzipSync(readFileSync(join(dir, 'raynlens-2026-12-21.db.gz'))));
  assert.equal(lotsIn(back), 3);
});
