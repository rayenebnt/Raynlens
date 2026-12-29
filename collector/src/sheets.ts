// Contact sheets: the lots' main photos side by side, six to a JPEG file.
// A claude.ai artifact holds at most 512 files in a version, so the prototype cannot carry 1,800 photos one by one.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { aqPhotoPath } from './alqaryah.ts';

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

/** The pixels of a photo, from a JPEG or a PNG file. Throws when it is neither, does not decode, or is larger than `most`
 *  million pixels. */
function decodePhoto(bytes: Uint8Array, most = 20): Rgba {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (file.length < 33 || file.readUInt32BE(0) !== 0x89504e47) return jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: most });
  // A PNG says its size first: known before anything is unpacked.
  const [w, h] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  if (w * h > most * 1e6) throw new Error(`a photo of more than ${most} million pixels`);
  // An interlaced one is unpacked whole by the reader below, however much it holds: no more than its size says.
  if (file[28]) {
    const parts: Buffer[] = [];
    for (let at = 8; at + 12 <= file.length; at += 12 + file.readUInt32BE(at)) {
      if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
    }
    inflateSync(Buffer.concat(parts), { maxOutputLength: w * h * 8 + h * 4 + 64 });
  }
  const { width, height, data } = PNG.sync.read(file);
  // What it leaves clear shows white, as on a page.
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]! / 255;
    if (a < 1) for (let c = i; c < i + 3; c++) data[c] = Math.round(data[c]! * a + 255 * (1 - a));
  }
  return { width, height, data };
}

/** One photo alone at the site's shape, as a JPEG file: as the Raynlens server serves it. Throws as decodePhoto does. */
export const fitJpeg = (bytes: Uint8Array, most = 20): Uint8Array => fitFrom(bytes, most).data;
/** The same, with the width of the photo it comes from. */
export function fitFrom(bytes: Uint8Array, most = 20): { data: Uint8Array; width: number } {
  const photo = decodePhoto(bytes, most);
  return { data: new Uint8Array(jpeg.encode(fitPhoto(photo), QUALITY).data), width: photo.width };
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
 * Puts the photos six to a sheet, in the order given, and writes the sheets in dir as s000-<hash>.jpg, s001-<hash>.jpg…
 * The hash is the sheet's own: a sheet that holds other photos in a new snapshot has a new name, so that a browser
 * never shows a sheet it kept from before. A photo that does not decode is left out: its lot shows no photo.
 */
export function writeSheets<K extends string | number>(photos: { id: K; file: string }[], dir: string, served = 'photos/'): Map<K, PhotoSpot> {
  const spots = new Map<K, PhotoSpot>();
  let sheet: Rgba | null = null;
  /** The photos of the sheet being drawn, and where each is in it. */
  let inSheet: { id: K; x: number; y: number }[] = [];
  let sheets = 0;
  const flush = () => {
    if (!sheet) return;
    const data = jpeg.encode(sheet, QUALITY).data;
    const name = `s${String(sheets).padStart(3, '0')}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}.jpg`;
    writeFileSync(join(dir, name), data);
    for (const p of inSheet) spots.set(p.id, { sheet: served + name, x: p.x, y: p.y });
    sheets += 1;
    sheet = null;
    inSheet = [];
  };
  for (const p of photos) {
    let photo: Rgba;
    try {
      photo = fitPhoto(decodePhoto(readFileSync(p.file)));
    } catch (err) {
      console.log(`photo of lot ${p.id}: ${(err as Error).message}`);
      continue;
    }
    if (!sheet) {
      sheet = { width: SHEETS.width, height: SHEETS.height, data: new Uint8Array(SHEETS.width * SHEETS.height * 4) };
      // An unused cell, in the last sheet, stays black.
      for (let i = 3; i < sheet.data.length; i += 4) sheet.data[i] = 255;
    }
    const cellX = (inSheet.length % COLS) * CELL_W;
    const cellY = Math.floor(inSheet.length / COLS) * CELL_H;
    drawCell(photo, sheet, cellX, cellY);
    inSheet.push({ id: p.id, x: cellX + PAD_X, y: cellY + PAD_Y });
    if (inSheet.length === COLS * ROWS) flush();
  }
  flush();
  return spots;
}

// ---------------------------------------------------------------- Marhaba's "Coming Soon" card

export const GRID_W = 8;
export const GRID_H = 4;

/** A photo in 8 x 4 cells, each its mean colour (red, green, blue): enough to tell one picture from another. */
export function colourGrid(bytes: Uint8Array): Uint8Array {
  const img = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20 });
  const out = new Uint8Array(GRID_W * GRID_H * 3);
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const x0 = Math.floor((gx * img.width) / GRID_W);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * img.width) / GRID_W));
      const y0 = Math.floor((gy * img.height) / GRID_H);
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * img.height) / GRID_H));
      const sum = [0, 0, 0] as [number, number, number];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const o = (y * img.width + x) * 4;
          sum[0] += img.data[o] ?? 0;
          sum[1] += img.data[o + 1] ?? 0;
          sum[2] += img.data[o + 2] ?? 0;
        }
      }
      const n = (x1 - x0) * (y1 - y0);
      out.set(sum.map((v) => Math.round(v / n)), (gy * GRID_W + gx) * 3);
    }
  }
  return out;
}

/** Marhaba's red "Coming Soon" card, shown until a car's photos come, fitted to the site's shape (fitJpeg). */
export const COMING_SOON = Uint8Array.from(
  Buffer.from(
    'e15b64dd444edb7b7fda7e82db7b80e0858ade4954e4727ae15b64d41e29d76b6fdf9699e0989adc666dd81c29e4727ae05b64cd212ac9232bc9232b' +
      'c9232bcf202ad51d29e4727afbf4f5fcf6f6fcf6f7efd7d8f0dbdcfcf6f6fcf6f6fbf5f5',
    'hex',
  ),
);
/** Copies of the card differ from it by under 2 per colour, on average; of 2,469 photos of cars, the nearest by 60. */
const SAME_PICTURE = 12;

/** Whether a photo, fitted to the site's shape, is Marhaba's "Coming Soon" card rather than a photo of the car. */
export function isComingSoon(fitted: Uint8Array): boolean {
  try {
    const grid = colourGrid(fitted);
    let diff = 0;
    grid.forEach((v, i) => (diff += Math.abs(v - (COMING_SOON[i] ?? 0))));
    return diff / grid.length <= SAME_PICTURE;
  } catch {
    return false;
  }
}

/**
 * The name a Marhaba car's photo is kept under, from the address Marhaba gives it: when the car's photos come in place
 * of the "Coming Soon" card, the address changes, and so does the name, so the new photo is downloaded.
 */
export function mhPhotoName(id: number, url: string): string {
  return `mh-${id}-${createHash('sha256').update(url).digest('hex').slice(0, 10)}.jpg`;
}

/** The name an Al Wataneya vehicle's photo is kept under, from its address: a new photo gets a new name. */
export function awPhotoName(lot: number, url: string): string {
  return `aw-${lot}-${createHash('sha256').update(url).digest('hex').slice(0, 10)}.jpg`;
}

/** The name the photo of a car of Al Qaryah is kept under: the same photo at another size keeps its name. */
export function aqPhotoName(lot: number, url: string): string {
  return `aq-${lot}-${createHash('sha256').update(aqPhotoPath(url)).digest('hex').slice(0, 10)}.jpg`;
}

/** The name the photo of a car of Gulf Cars Auction is kept under. */
export function gcPhotoName(id: number, url: string): string {
  return `gc-${id}-${createHash('sha256').update(url).digest('hex').slice(0, 10)}.jpg`;
}

/** Emirates Auction's titles of the photos that show a car's chassis number (VIN): its plate, and the keys' tag. */
const SHOWS_VIN = new Set(['VIN on Frame', 'Keys']);
/** The picture an Emirates Auction photo address names, whatever its size. */
export const mediaOf = (url: string) => /\/media\/([a-z0-9]+)\//i.exec(url)?.[1] ?? url;

/**
 * The photos the site may show for an Emirates Auction lot, best first, and the names they are kept under. First the
 * first front view of the lot's page: the list's own photo is most often that one; but on some lots it is the sale
 * sticker on the windscreen, which Emirates Auction titles a front view too, or the keys' tag, both printed with the VIN,
 * or the VIN plate itself, and Raynlens never shows a VIN. Then, for when that front view is gone from the auction's site
 * or the page is not read yet, the list's photo, unless the page titles it as one that shows the VIN; then the front of
 * the car seen from either side. The list's photo keeps the lot's number as its name; another one is named after its
 * picture too.
 */
export function eaPhotos(
  id: number,
  listed: string | null,
  photos: readonly { title: string; url: string }[],
): { url: string; name: string }[] {
  const named = (url: string) =>
    listed && mediaOf(url) === mediaOf(listed)
      ? { url: listed, name: `${id}.jpg` }
      : { url, name: `${id}-${createHash('sha256').update(mediaOf(url)).digest('hex').slice(0, 10)}.jpg` };
  const view = (title: string) => photos.find((p) => p.title === title)?.url;
  const listedTitle = listed ? photos.find((p) => mediaOf(p.url) === mediaOf(listed))?.title : undefined;
  const list = listed && !SHOWS_VIN.has(listedTitle ?? '') ? listed : null;
  const choices = [view('Full Front View'), list, view('Front Left Angle'), view('Front Right Angle')].flatMap((u) => (u ? [named(u)] : []));
  return choices.filter((c, i) => choices.findIndex((d) => d.name === c.name) === i);
}
