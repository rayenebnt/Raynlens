// Pictures made for the tests, at the site's shape: no photo of a real car or of an auction house's site.
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { GRID_H, GRID_W, PHOTO_H, PHOTO_W } from '../src/sheets.ts';

/** A JPEG at the site's shape, each of its 8 x 4 cells painted the colour the grid gives it, moved by `shift`; as large as the
 *  site shows it, or as wide as said. */
export function painted(grid: Uint8Array, shift = 0, width = PHOTO_W): Uint8Array {
  const height = Math.round((width * PHOTO_H) / PHOTO_W);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = (Math.floor((y * GRID_H) / height) * GRID_W + Math.floor((x * GRID_W) / width)) * 3;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.max(0, (grid[cell + c] ?? 0) + shift));
      data[o + 3] = 255;
    }
  }
  return jpeg.encode({ width, height, data }, 80).data;
}

/** A picture like a photo of a car: blue-grey, lighter at the top. */
export function carLike(cells: number): Uint8Array {
  return Uint8Array.from({ length: cells * 3 }, (_, i) => [70, 90, 110][i % 3]! + (i < (cells * 3) / 2 ? 40 : -40));
}

/** The same painted picture as a PNG file: `clear` leaves its right half transparent. */
export function paintedPng(grid: Uint8Array, clear = false): Uint8Array {
  const png = new PNG({ width: PHOTO_W * 2, height: PHOTO_H * 2 });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const cell = (Math.floor((y * GRID_H) / png.height) * GRID_W + Math.floor((x * GRID_W) / png.width)) * 3;
      const o = (y * png.width + x) * 4;
      for (let c = 0; c < 3; c++) png.data[o + c] = grid[cell + c] ?? 0;
      png.data[o + 3] = clear && x >= png.width / 2 ? 0 : 255;
    }
  }
  return new Uint8Array(PNG.sync.write(png));
}
