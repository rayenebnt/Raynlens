import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { makeRoom, startDisk } from '../src/disk.ts';
import type { DiskOptions } from '../src/disk.ts';

const NOW = Date.parse('2027-01-20T08:00:00Z');
const MB = 1e6;

/** A server's folder with copies of its database, and what was asked of the store and of the photos. */
function made(copies: number, room: { size: number; free: number }, space = { size: 100 * MB, free: 0 }) {
  const root = mkdtempSync(join(tmpdir(), 'raynlens-disk-'));
  const backupDir = join(root, 'backups');
  mkdirSync(backupDir);
  for (let i = 0; i < copies; i += 1) {
    const file = join(backupDir, `raynlens-2027-01-${20 - i}.db.gz`);
    writeFileSync(file, 'copy');
    utimesSync(file, NOW / 1000 - i * 86_400, NOW / 1000 - i * 86_400);
  }
  let heavy = 750;
  const seen = { before: '', compacted: 0, log: [] as string[], swept: [] as { shown: string[]; short: boolean | undefined }[] };
  const o: DiskOptions = {
    store: {
      lighten: (before, _light, limit = 200) => {
        seen.before = before;
        const n = Math.min(heavy, limit);
        heavy -= n;
        return n;
      },
      space: () => (seen.compacted ? { size: space.size - space.free, free: 0 } : space),
      compact: () => void (seen.compacted += 1),
    },
    dbPath: join(root, 'raynlens.db'),
    backupDir,
    keep: 2,
    log: (m) => seen.log.push(m),
    now: () => NOW,
    roomOf: () => room,
  };
  const photos = {
    sweep: async (shown: Iterable<string>, short?: boolean) => {
      seen.swept.push({ shown: [...shown], short });
      return { removed: 3, kept: 7, size: 90 * MB };
    },
  };
  return { o, seen, photos, copies: () => readdirSync(backupDir).sort(), end: () => rmSync(root, { recursive: true, force: true }) };
}
const lot = (id: number, over: Partial<SnapshotLot>) => ({ id, status: 'open', endsAt: null, photo: { sheet: `photos/lot/${id}.jpg`, x: 0, y: 0 }, ...over }) as SnapshotLot;

test('before it serves, the server drops the copies too many, lightens the lots gone and gives the free room back', () => {
  const t = made(4, { size: 500 * MB, free: 120 * MB }, { size: 120 * MB, free: 40 * MB });
  try {
    makeRoom(t.o);
    assert.deepEqual(t.copies(), ['raynlens-2027-01-19.db.gz', 'raynlens-2027-01-20.db.gz']);
    // Three days after they left the list: the site showed them two days.
    assert.equal(t.seen.before, '2027-01-17T08:00:00.000Z');
    assert.equal(t.seen.compacted, 1);
    assert.deepEqual(t.seen.log, ['disk: 750 lots gone lightened, the database written anew: 120 MB to 80 MB']);
  } finally {
    t.end();
  }
});

test('the database is not written anew for little, nor without the room it takes meanwhile', () => {
  for (const [room, space] of [
    [{ size: 500 * MB, free: 300 * MB }, { size: 120 * MB, free: 10 * MB }],
    [{ size: 500 * MB, free: 90 * MB }, { size: 120 * MB, free: 40 * MB }],
  ] as const) {
    const t = made(1, room, space);
    try {
      makeRoom(t.o);
      assert.equal(t.seen.compacted, 0);
    } finally {
      t.end();
    }
  }
});

test('every few hours: the photos the site shows stay, and a line says what takes the room', async () => {
  const t = made(3, { size: 500 * MB, free: 230 * MB });
  let lots: SnapshotLot[] = [];
  const disk = startDisk({ ...t.o, photos: t.photos, lots: () => lots });
  try {
    await disk.look();
    assert.equal(t.seen.swept.length, 0, 'no car read yet: no photo can be told from one that serves no more');
    lots = [lot(1, {}), lot(2, { status: 'closed', endsAt: '2027-01-19T08:00:00Z' }), lot(3, { photo: null })];
    await disk.look();
    assert.deepEqual(t.seen.swept, [{ shown: ['photos/lot/1.jpg', 'photos/lot/2.jpg'], short: false }]);
    assert.equal(t.copies().length, 2);
    assert.equal(t.seen.log.at(-1), 'disk: 270 MB used of 500 MB · database 100 MB, photos 90 MB (7), copies 0 MB · 0 lots lightened, 3 photos removed');
    assert.deepEqual([disk.state()?.free, disk.state()?.photos], [230 * MB, 90 * MB]);
  } finally {
    disk.stop();
    t.end();
  }
});

test('short of room, only the photos of the cars still for sale stay, and one copy', async () => {
  const t = made(2, { size: 500 * MB, free: 60 * MB });
  const lots = [lot(1, { endsAt: '2027-01-21T08:00:00Z' }), lot(2, { status: 'closed', endsAt: '2027-01-19T18:00:00Z' }), lot(3, { status: undefined, endsAt: '2027-01-10T08:00:00Z' })];
  const disk = startDisk({ ...t.o, photos: t.photos, lots: () => lots });
  try {
    await disk.look();
    assert.deepEqual(t.seen.swept, [{ shown: ['photos/lot/1.jpg'], short: true }]);
    assert.deepEqual(t.copies(), ['raynlens-2027-01-20.db.gz']);
    assert.match(t.seen.log.at(-1)!, /SHORT OF ROOM/);
  } finally {
    disk.stop();
    t.end();
  }
});

test('a large disk with a small part free is not short of room', async () => {
  const t = made(2, { size: 500_000 * MB, free: 20_000 * MB });
  const disk = startDisk({ ...t.o, photos: t.photos, lots: () => [lot(2, { status: 'closed' })] });
  try {
    await disk.look();
    assert.deepEqual(t.seen.swept, [{ shown: ['photos/lot/2.jpg'], short: false }]);
  } finally {
    disk.stop();
    t.end();
  }
});
