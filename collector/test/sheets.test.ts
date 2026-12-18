import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import jpeg from 'jpeg-js';
import { COMING_SOON, eaPhotos, fitPhoto, GRID_H, GRID_W, isComingSoon, mhPhotoName, SHEETS, writeSheets } from '../src/sheets.ts';
import { carLike, painted } from './pictures.ts';

/** A photo of one colour, as a JPEG file. */
function solid(dir: string, name: string, w: number, h: number, rgb: [number, number, number]): string {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
  const file = join(dir, name);
  writeFileSync(file, jpeg.encode({ width: w, height: h, data }, 95).data);
  return file;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 12;

test('photos six to a sheet, each with its place', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sheets-'));
  try {
    const colours: [number, number, number][] = [
      [200, 30, 30],
      [30, 200, 30],
      [30, 30, 200],
      [200, 200, 30],
      [30, 200, 200],
      [200, 30, 200],
      [120, 120, 120],
    ];
    const photos = colours.map((c, i) => ({ id: i + 1, file: solid(dir, `${i + 1}.jpg`, 320, 180, c) }));
    writeFileSync(join(dir, 'broken.jpg'), 'not a photo');
    photos.splice(2, 0, { id: 99, file: join(dir, 'broken.jpg') });
    const out = join(dir, 'out');
    mkdirSync(out);
    const spots = writeSheets(photos, out);

    const names = readdirSync(out).sort();
    assert.equal(names.length, 2);
    assert.match(names[0]!, /^s000-[0-9a-f]{8}\.jpg$/);
    assert.match(names[1]!, /^s001-[0-9a-f]{8}\.jpg$/);
    const [first, second] = names.map((n) => `photos/${n}`);
    assert.equal(spots.size, 7);
    assert.equal(spots.has(99), false, 'a photo that does not decode is left out');
    assert.deepEqual(spots.get(1), { sheet: first, x: 8, y: 6 });
    assert.deepEqual(spots.get(3), { sheet: first, x: 2 * 336 + 8, y: 6 });
    assert.deepEqual(spots.get(4), { sheet: first, x: 8, y: 192 + 6 });
    assert.deepEqual(spots.get(7), { sheet: second, x: 8, y: 6 });

    // Other photos make another sheet, under another name.
    const again = join(dir, 'again');
    mkdirSync(again);
    writeSheets(photos.slice().reverse(), again);
    assert.notEqual(readdirSync(again).sort()[0], names[0]);

    const sheet = jpeg.decode(readFileSync(join(out, names[0]!)), { useTArray: true });
    assert.equal(sheet.width, SHEETS.width);
    assert.equal(sheet.height, SHEETS.height);
    const px = (x: number, y: number) => [...sheet.data.subarray((y * sheet.width + x) * 4, (y * sheet.width + x) * 4 + 3)];
    colours.slice(0, 6).forEach((c, i) => {
      const spot = spots.get(i + 1)!;
      // The middle of the photo, its very edge, and the margin around it: all the photo's colour, never the next one's.
      for (const [x, y] of [
        [spot.x + 160, spot.y + 90],
        [spot.x, spot.y],
        [spot.x + 319, spot.y + 179],
        [spot.x - 8, spot.y - 6],
        [spot.x + 327, spot.y + 185],
      ] as const)
        assert.ok(px(x, y).every((v, k) => near(v, c[k]!)), `photo ${i + 1} at ${x},${y}: ${px(x, y).join(',')}`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a photo of another shape covers the cell, centred', () => {
  // 400 x 300, the left half red and the right half blue: cropped to 16:9, still half and half.
  const w = 400;
  const h = 300;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(x < w / 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * w + x) * 4);
  const fit = fitPhoto({ width: w, height: h, data });
  assert.equal(fit.width, 320);
  assert.equal(fit.height, 180);
  const at = (x: number, y: number) => [...fit.data.subarray((y * 320 + x) * 4, (y * 320 + x) * 4 + 3)];
  assert.deepEqual(at(10, 90), [255, 0, 0]);
  assert.deepEqual(at(150, 0), [255, 0, 0]);
  assert.deepEqual(at(170, 179), [0, 0, 255]);
  assert.deepEqual(at(310, 90), [0, 0, 255]);
});

test('Marhaba\'s "Coming Soon" card is told from a photo of a car', () => {
  assert.equal(isComingSoon(painted(COMING_SOON)), true);
  assert.equal(isComingSoon(painted(COMING_SOON, 8)), true, 'a copy a little lighter');
  assert.equal(isComingSoon(painted(carLike(GRID_W * GRID_H))), false);
  assert.equal(isComingSoon(painted(new Uint8Array(COMING_SOON.length).fill(128))), false, 'a grey picture');
  assert.equal(isComingSoon(new Uint8Array([1, 2, 3])), false, 'not a JPEG');
});

test('a Marhaba photo is kept under a name that changes with its address', () => {
  const a = mhPhotoName(7, 'https://api.marhabaauctions.com/a.jpeg');
  assert.match(a, /^mh-7-[0-9a-f]{10}\.jpg$/);
  assert.equal(mhPhotoName(7, 'https://api.marhabaauctions.com/a.jpeg'), a);
  assert.notEqual(mhPhotoName(7, 'https://api.marhabaauctions.com/b.jpeg'), a);
});

test('an Emirates Auction lot shows its first front view, never a photo of its VIN', () => {
  const at = (m: string) => `https://cdn.emiratesauction.com/media/${m}/t_,w_[w],h_[h]/images.jpg`;
  const gallery = [
    { title: 'Full Front View', url: at('front1') },
    { title: 'Full Front View', url: at('sticker') },
    { title: 'VIN on Frame', url: at('plate') },
    { title: 'Keys', url: at('keys') },
    { title: 'Odometer Reading', url: at('dial') },
  ];
  const names = (listed: string | null, photos = gallery) => eaPhotos(7, listed, photos).map((p) => p.name);
  // The list's photo is the first front view: that one only, kept under the lot's number, as before.
  assert.deepEqual(eaPhotos(7, at('front1'), gallery), [{ url: at('front1'), name: '7.jpg' }]);
  // Another list photo: the first front view, named after its picture; then the list's photo, for when the front view
  // is gone from the auction's site, unless the page titles it as one that shows the VIN.
  const front = eaPhotos(7, at('sticker'), gallery)[0];
  assert.equal(front?.url, at('front1'));
  assert.match(front?.name ?? '', /^7-[0-9a-f]{10}\.jpg$/);
  assert.deepEqual(names(at('sticker')), [front?.name, '7.jpg']);
  assert.deepEqual(names(at('dial')), [front?.name, '7.jpg']);
  assert.deepEqual(names(at('not-in-gallery')), [front?.name, '7.jpg']);
  assert.deepEqual(names(at('plate')), [front?.name]);
  assert.deepEqual(names(at('keys')), [front?.name]);
  // No front view on the page.
  const noFront = gallery.slice(2);
  assert.deepEqual(names(at('plate'), noFront), []);
  assert.deepEqual(names(at('keys'), noFront), []);
  assert.deepEqual(eaPhotos(7, at('dial'), noFront), [{ url: at('dial'), name: '7.jpg' }]);
  // The page is not read yet: the list's photo.
  assert.deepEqual(eaPhotos(7, at('x'), []), [{ url: at('x'), name: '7.jpg' }]);
  assert.deepEqual(eaPhotos(7, null, []), []);
});
