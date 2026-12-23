import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { COMING_SOON, GRID_H, GRID_W } from '../../collector/src/sheets.ts';
import { Refused } from '../../collector/src/http.ts';
import type { AqKept, LotRow } from '../../collector/src/store.ts';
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

test("Al Qaryah's photos, at the size its pages show; a refusal by its photo server stops its own only", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const at = (size: string, n: number) => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/${size}/assets/2026/12/19/${n}.jpeg`;
    const cars = new Map([
      [1, at('1200x675', 1)],
      [2, at('1200x675', 2)],
      [3, at('1200x675', 3)],
    ]);
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      if (url === cars.get(2)) return { status: 200, data: new TextEncoder().encode('no photo') };
      if (url === cars.get(3)) throw new Refused('403');
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const says: string[] = [];
    const open = () => createPhotos(dir, () => 'https://cdn.example/7/[w]x[h].jpg', (msg) => says.push(msg), download, undefined, undefined, (lot) => cars.get(lot) ?? null);
    const photos = open();
    const nameOf = (lot: number, photo: string | null = cars.get(lot)!) => photos.spotOfAq({ lot, photo } as AqKept)?.sheet.slice('photos/lot/'.length) ?? null;
    const one = nameOf(1)!;
    assert.match(one, /^aq-1-[0-9a-f]{10}\.jpg$/);
    assert.ok(await photos.get(one));
    assert.deepEqual(asked, [cars.get(1)]);
    assert.equal(nameOf(1, null), null);
    // Seen at another size: the photo kept already.
    cars.set(1, at('400x300', 1));
    assert.equal(nameOf(1), one);
    assert.ok(await photos.get(one));
    assert.equal(asked.length, 1);

    const two = nameOf(2)!;
    assert.equal(await photos.get(two), null);
    assert.equal(nameOf(2), null, 'no photo to show');
    assert.deepEqual(says, ['photos: a file that is no JPEG photo is not shown (aq: another kind of file)']);
    assert.equal(open().spotOfAq({ lot: 2, photo: cars.get(2)! } as AqKept), null, 'known after a restart too');

    assert.equal(await photos.get(nameOf(3)!), null);
    assert.ok(photos.stats().pausedUntil);
    cars.set(4, at('1200x675', 4));
    assert.equal(await photos.get(nameOf(4)!), null, 'nothing more is asked of it for a while');
    assert.equal(asked.includes(cars.get(4)!), false);
    const ea = photos.spotOf({ id: 7, image: 'https://cdn.example/7/[w]x[h].jpg', detail: null } as unknown as LotRow)!;
    assert.ok(await photos.get(ea.sheet.slice('photos/lot/'.length)), 'the other houses go on');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the photos of PLC Auction's cars come from the extension: the first one stays, and that house is never asked for one", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const open = () => createPhotos(dir, () => 'https://cdn.example/7/[w]x[h].jpg', () => {}, download);
    const id = 41_000_700_001;
    const photos = open();
    assert.equal(photos.spotOfPl(id), null);
    assert.equal(photos.keepPl(id, new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false, 'a picture that is no JPEG is not kept');
    assert.equal(photos.spotOfPl(id), null);
    assert.equal(photos.keepPl(id, painted(carLike(GRID_W * GRID_H))), true);
    const { sheet } = photos.spotOfPl(id)!;
    const name = sheet.slice('photos/lot/'.length);
    assert.match(name, /^pl-41000700001-[0-9a-f]{10}\.jpg$/);
    assert.ok(await photos.get(name));
    assert.equal(photos.keepPl(id, painted(COMING_SOON)), true);
    assert.equal(photos.spotOfPl(id)!.sheet, sheet);
    // After a restart it is still there; another name is no photo, and nothing is asked for.
    const again = open();
    assert.equal(again.spotOfPl(id)!.sheet, sheet);
    assert.equal(await again.get('pl-41000700001-0123456789.jpg'), null);
    again.prefetch([sheet, 'photos/lot/pl-41000700002-0123456789.jpg']);
    await new Promise((ok) => setTimeout(ok, 20));
    assert.deepEqual([asked, again.stats().sent, photos.stats().sent], [[], 0, 1]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
