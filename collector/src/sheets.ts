// Contact sheets: the lots' main photos side by side, six to a JPEG file.
// A claude.ai artifact holds at most 512 files in a version, so the prototype cannot carry 1,800 photos one by one.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import jpeg from 'jpeg-js';

/** Where a lot's photo is: its sheet, as the prototype fetches it, and the photo's top left corner in it (pixels). */
export interface PhotoSpot {
  sheet: string;
  x: number;
  y: number;
}

/** The sheets' size, and the size of each photo in them (pixels). */
export interface PhotoSheets {
  width: number;
  height: number;
  photoWidth: number;
  photoHeight: number;
}

/** The photos' shape on the site. */
export const PHOTO_W = 320;
export const PHOTO_H = 180;
/**
 * Each photo sits in a cell a little larger than itself, its edge pixels repeated all round. The cells are multiples of
 * 8 pixels, the JPEG block, so a block never mixes two photos, and the browser, when it scales the sheet, never shows a
 * line of the next photo at the edge of the crop.
 */
const CELL_W = 336;
const CELL_H = 192;
const PAD_X = (CELL_W - PHOTO_W) / 2;
const PAD_Y = (CELL_H - PHOTO_H) / 2;
const COLS = 3;
const ROWS = 2;
const QUALITY = 85;

export const SHEETS: PhotoSheets = { width: COLS * CELL_W, height: ROWS * CELL_H, photoWidth: PHOTO_W, photoHeight: PHOTO_H };

interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}

/** The photo at the site's shape: as it is when it has that shape, else scaled to cover it, centred (object-fit: cover). */
export function fitPhoto(src: Rgba): Rgba {
  if (src.width === PHOTO_W && src.height === PHOTO_H) return src;
  const out: Rgba = { width: PHOTO_W, height: PHOTO_H, data: new Uint8Array(PHOTO_W * PHOTO_H * 4) };
  const scale = Math.max(PHOTO_W / src.width, PHOTO_H / src.height);
  const offX = (src.width * scale - PHOTO_W) / 2;
  const offY = (src.height * scale - PHOTO_H) / 2;
  const at = (x: number, y: number, c: number) => src.data[(y * src.width + x) * 4 + c] ?? 0;
  for (let y = 0; y < PHOTO_H; y++) {
    // Read between the four nearest pixels of the photo.
    const sy = Math.min(src.height - 1, Math.max(0, (y + offY + 0.5) / scale - 0.5));
    const y1 = Math.floor(sy);
    const y2 = Math.min(src.height - 1, y1 + 1);
    const fy = sy - y1;
    for (let x = 0; x < PHOTO_W; x++) {
      const sx = Math.min(src.width - 1, Math.max(0, (x + offX + 0.5) / scale - 0.5));
      const x1 = Math.floor(sx);
      const x2 = Math.min(src.width - 1, x1 + 1);
      const fx = sx - x1;
      const o = (y * PHOTO_W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = at(x1, y1, c) * (1 - fx) + at(x2, y1, c) * fx;
        const bottom = at(x1, y2, c) * (1 - fx) + at(x2, y2, c) * fx;
        out.data[o + c] = Math.round(top * (1 - fy) + bottom * fy);
      }
      out.data[o + 3] = 255;
    }
  }
  return out;
}

/** One photo alone at the site's shape, as the Raynlens server serves it. Throws when the photo does not decode. */
export function fitJpeg(bytes: Uint8Array): Uint8Array {
  const photo = fitPhoto(jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20 }));
  return new Uint8Array(jpeg.encode(photo, QUALITY).data);
}

/** Draws a photo in its cell of the sheet, the cell's margin filled with the photo's edge pixels. */
export function drawCell(photo: Rgba, sheet: Rgba, cellX: number, cellY: number): void {
  for (let y = 0; y < CELL_H; y++) {
    const py = Math.min(PHOTO_H - 1, Math.max(0, y - PAD_Y));
    for (let x = 0; x < CELL_W; x++) {
      const px = Math.min(PHOTO_W - 1, Math.max(0, x - PAD_X));
      const from = (py * PHOTO_W + px) * 4;
      sheet.data.set(photo.data.subarray(from, from + 4), ((cellY + y) * sheet.width + cellX + x) * 4);
    }
  }
}

/**
 * Puts the photos six to a sheet, in the order given, and writes the sheets in dir as s000.jpg, s001.jpg…
 * A photo that does not decode is left out: its lot shows no photo.
 */
export function writeSheets(photos: { id: number; file: string }[], dir: string, served = 'photos/'): Map<number, PhotoSpot> {
  const spots = new Map<number, PhotoSpot>();
  let sheet: Rgba | null = null;
  let inSheet = 0;
  let sheets = 0;
  const name = () => `s${String(sheets).padStart(3, '0')}.jpg`;
  const flush = () => {
    if (sheet) writeFileSync(join(dir, name()), jpeg.encode(sheet, QUALITY).data);
    if (sheet) sheets += 1;
    sheet = null;
    inSheet = 0;
  };
  for (const p of photos) {
    let photo: Rgba;
    try {
      photo = fitPhoto(jpeg.decode(readFileSync(p.file), { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20 }));
    } catch (err) {
      console.log(`photo of lot ${p.id}: ${(err as Error).message}`);
      continue;
    }
    if (!sheet) {
      sheet = { width: SHEETS.width, height: SHEETS.height, data: new Uint8Array(SHEETS.width * SHEETS.height * 4) };
      // An unused cell, in the last sheet, stays black.
      for (let i = 3; i < sheet.data.length; i += 4) sheet.data[i] = 255;
    }
    const cellX = (inSheet % COLS) * CELL_W;
    const cellY = Math.floor(inSheet / COLS) * CELL_H;
    drawCell(photo, sheet, cellX, cellY);
    spots.set(p.id, { sheet: served + name(), x: cellX + PAD_X, y: cellY + PAD_Y });
    inSheet += 1;
    if (inSheet === COLS * ROWS) flush();
  }
  flush();
  return spots;
}
