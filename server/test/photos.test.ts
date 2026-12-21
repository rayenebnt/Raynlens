import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { COMING_SOON, GRID_H, GRID_W } from '../../collector/src/sheets.ts';
import type { LotRow } from '../../collector/src/store.ts';
import { carLike, painted } from '../../collector/test/pictures.ts';
import { createPhotos, eaImageOf } from '../src/photos.ts';

test('Marhaba\'s "Coming Soon" card is not served as a photo of the car, nor downloaded again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const card = 'https://api.marhabaauctions.com/soon.jpeg';
    const real = 'https://api.marhabaauctions.com/car.jpeg';
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: url === card ? painted(COMING_SOON) : painted(carLike(GRID_W * GRID_H)) };
    };
    const cars = new Map([
      [1, card],
      [2, real],
    ]);
    const open = () => createPhotos(dir, () => null, () => {}, download, (id) => cars.get(id) ?? null);
    const name = (s: { sheet: string }) => s.sheet.slice('photos/lot/'.length);

    const photos = open();
    const soon = photos.spotOfMh({ id: 1, photos: [card] });
    const car = photos.spotOfMh({ id: 2, photos: [real] });
    assert.ok(soon && car, 'before it is downloaded, nothing tells the card from a photo');
    assert.equal(await photos.get(name(soon)), null);
    assert.ok(await photos.get(name(car)));
    assert.equal(photos.spotOfMh({ id: 1, photos: [card] }), null, 'no photo for the car once the card is known');
    assert.equal(photos.stats().soon, 1);
    assert.ok(existsSync(join(dir, `${name(soon)}.soon`)));

    // After a restart the card is still known: it is not asked again.
    const again = open();
    assert.equal(again.spotOfMh({ id: 1, photos: [card] }), null);
    assert.equal(await again.get(name(soon)), null);
    assert.deepEqual(asked, [card, real]);

    // When Marhaba puts the car's photos in place of the card, the address changes: the new photo is served.
    const first = 'https://api.marhabaauctions.com/car-1.jpeg';
    cars.set(1, first);
    const now = again.spotOfMh({ id: 1, photos: [first] });
    assert.ok(now);
    assert.ok(await again.get(name(now)));
    assert.deepEqual(asked, [card, real, first]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an Emirates Auction lot shows its first front view, never its VIN plate, even when the list shows the plate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const plate = 'https://cdn.emiratesauction.com/media/plate1/[w]/[h]/a.jpg';
    const front = 'https://cdn.emiratesauction.com/media/front1/[w]/[h]/b.jpg';
    const row = { id: 7, image: plate, detail: null } as unknown as LotRow;
    const read = {
      ...row,
      detail: JSON.stringify({ photos: [{ title: 'VIN on Frame', url: plate }, { title: 'Full Front View', url: front }] }),
    } as LotRow;
    // Before its page is read, the list's photo is all there is; once read, the page says it shows the VIN.
    assert.equal(eaImageOf(row), plate);
    assert.equal(eaImageOf(read), front);
    assert.equal(eaImageOf({ ...read, image: null }), front);
    assert.equal(eaImageOf({ ...row, image: null }), null);

    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const photos = createPhotos(dir, (id) => (id === 7 ? eaImageOf(read) : null), () => {}, download);
    const spot = photos.spotOf(read);
    assert.ok(spot);
    assert.ok(await photos.get(spot.sheet.slice('photos/lot/'.length)));
    assert.deepEqual(asked, ['https://cdn.emiratesauction.com/media/front1/320/240/b.jpg']);
    // The name the list's photo would have is not served: it names no photo of the lot now.
    const old = createPhotos(dir, () => plate, () => {}, download).spotOf(row)!;
    assert.equal(await photos.get(old.sheet.slice('photos/lot/'.length)), null);
    assert.equal(asked.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
