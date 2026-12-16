import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import jpeg from 'jpeg-js';
import { fitPhoto, SHEETS, writeSheets } from '../src/sheets.ts';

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

    assert.deepEqual(readdirSync(out).sort(), ['s000.jpg', 's001.jpg']);
    assert.equal(spots.size, 7);
    assert.equal(spots.has(99), false, 'a photo that does not decode is left out');
    assert.deepEqual(spots.get(1), { sheet: 'photos/s000.jpg', x: 8, y: 6 });
    assert.deepEqual(spots.get(3), { sheet: 'photos/s000.jpg', x: 2 * 336 + 8, y: 6 });
    assert.deepEqual(spots.get(4), { sheet: 'photos/s000.jpg', x: 8, y: 192 + 6 });
    assert.deepEqual(spots.get(7), { sheet: 'photos/s001.jpg', x: 8, y: 6 });

    const sheet = jpeg.decode(readFileSync(join(out, 's000.jpg')), { useTArray: true });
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
