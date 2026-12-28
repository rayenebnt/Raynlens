// The copies of the photos of PLC Auction's and Copart's cars the team sends the Raynlens site: which photos, how large, how often. For the
// extension's worker (photos.ts) and the iPhone's script (../phone/pictures.ts), which draw them each its own way.

import { isCpPhoto } from './cp.ts';
import { isPlPhoto } from './pl.ts';

/** A house whose photos are sent. `is`: one of its own photo server's. `least`: narrower than this, a picture is an icon, or stands in for
 *  a photo there is not. `asIs`: its small photos are sent at their size, for the site to know them small. */
export const PHOTO_HOUSES = {
  pl: { is: isPlPhoto, least: 200, asIs: false },
  cp: { is: isCpPhoto, least: 60, asIs: true },
} as const;
export type PhotoHouse = keyof typeof PHOTO_HOUSES;

/** A photo that could not be had, or that the site did not take, is not tried again before this. */
export const RETRY_MS = 60 * 60_000;
/** Once a house's photo server refuses one, it is asked for none before this: a refusal is never got around. */
export const PAUSE_MS = 30 * 60_000;
export const refuses = (status: number): boolean => [401, 403, 429].includes(status);
/** Between two photos. */
export const GAP_MS = 300;

/** The copy sent: the shape the site shows its photos at, twice as large (server/src/web.ts PHOTO_BYTES is above it). */
const WIDTH = 640;
const HEIGHT = 360;
const QUALITY = 0.75;
/** Of a small photo sent at its size. */
const QUALITY_SMALL = 0.9;

/** How to draw the copy of a photo of this size, scaled to cover the site's shape and centred: the canvas, where the photo goes in it, and
 *  the JPEG's quality. Null for a picture that is no photo of a car. */
export interface Copy {
  width: number;
  height: number;
  at: [x: number, y: number, width: number, height: number];
  quality: number;
}
export function copyOf(house: PhotoHouse, width: number, height: number): Copy | null {
  const { least, asIs } = PHOTO_HOUSES[house];
  if (width < least || height < least / 2) return null;
  const covers = Math.max(WIDTH / width, HEIGHT / height);
  // As it is, a smaller one is cut to that shape, not enlarged.
  const scale = asIs ? Math.min(1, covers) : covers;
  const [w, h] = [Math.round((WIDTH * scale) / covers), Math.round((HEIGHT * scale) / covers)];
  return { width: w, height: h, at: [(w - width * scale) / 2, (h - height * scale) / 2, width * scale, height * scale], quality: scale < covers ? QUALITY_SMALL : QUALITY };
}
