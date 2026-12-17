// Pictures made for the tests, at the site's shape: no photo of a real car or of an auction house's site.
import jpeg from 'jpeg-js';
import { GRID_H, GRID_W, PHOTO_H, PHOTO_W } from '../src/sheets.ts';

/** A JPEG at the site's shape, each of its 8 x 4 cells painted the colour the grid gives it, moved by `shift`. */
export function painted(grid: Uint8Array, shift = 0): Uint8Array {
  const data = new Uint8Array(PHOTO_W * PHOTO_H * 4);
  for (let y = 0; y < PHOTO_H; y++) {
    for (let x = 0; x < PHOTO_W; x++) {
      const cell = (Math.floor((y * GRID_H) / PHOTO_H) * GRID_W + Math.floor((x * GRID_W) / PHOTO_W)) * 3;
      const o = (y * PHOTO_W + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.max(0, (grid[cell + c] ?? 0) + shift));
      data[o + 3] = 255;
    }
  }
  return jpeg.encode({ width: PHOTO_W, height: PHOTO_H, data }, 80).data;
}

/** A picture like a photo of a car: blue-grey, lighter at the top. */
export function carLike(cells: number): Uint8Array {
  return Uint8Array.from({ length: cells * 3 }, (_, i) => [70, 90, 110][i % 3]! + (i < (cells * 3) / 2 ? 40 : -40));
}
