/// <reference types="chrome" />
// The photos of PLC Auction's and Copart's cars, for the Raynlens site. Its server asks these houses for nothing: the worker of
// someone of the team sends it a small copy of those their page shows (dev.ts). Only for the cars the site shows without one, or, at
// Copart, with the small one of a list once the car's own page gives a larger (the server says which: estimates.ts `wants`); each
// once, one at a time; and none for half an hour once a house's photo server refuses one: that is never got around.

import { devHeaders } from './dev';
import { readDev } from './keep';
import { isCpPhoto } from './cp';
import { isPlPhoto } from './pl';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** A house whose photos are sent. `store`: where the browser's session keeps what was tried. `least`: narrower than this, a picture is an
 *  icon, or stands in for a photo there is not. `asIs`: its small photos are sent at their size, for the site to know them small. */
const HOUSES = {
  pl: { is: isPlPhoto, store: 'rl.pl-photos', least: 200, asIs: false },
  cp: { is: isCpPhoto, store: 'rl.cp-photos', least: 60, asIs: true },
} as const;
export type PhotoHouse = keyof typeof HOUSES;
/** A photo that could not be had, or that the site did not take, is not tried again before this. */
const RETRY_MS = 60 * 60_000;
const PAUSE_MS = 30 * 60_000;
/** Between two photos. */
const GAP_MS = 300;
/** The copy sent: the shape the site shows its photos at, twice as large (server/src/web.ts PHOTO_BYTES is above it). */
const WIDTH = 640;
const HEIGHT = 360;
const QUALITY = 0.75;
/** Of a small photo sent at its size. */
const QUALITY_SMALL = 0.9;

interface Tried {
  /** No photo is asked for before this, ms: one was refused. */
  until: number;
  /** When each car's was tried last, ms, by its number on the site, an s after it for the small one of a list. */
  at: Record<string, number>;
}
async function readTried(store: string): Promise<Tried> {
  const v = ((await chrome.storage.session.get(store)) as Record<string, Partial<Tried> | undefined>)[store];
  return { until: typeof v?.until === 'number' ? v.until : 0, at: v?.at && typeof v.at === 'object' ? v.at : {} };
}

/** A photo at the site's shape: scaled to cover it, centred. `asIs`: a smaller one is cut to that shape, not enlarged. */
async function smallOf(photo: Blob, { least, asIs }: (typeof HOUSES)[PhotoHouse]): Promise<Blob | null> {
  const image = await createImageBitmap(photo);
  try {
    const { width, height } = image;
    if (width < least || height < least / 2) return null;
    const covers = Math.max(WIDTH / width, HEIGHT / height);
    const scale = asIs ? Math.min(1, covers) : covers;
    const [w, h] = [Math.round((WIDTH * scale) / covers), Math.round((HEIGHT * scale) / covers)];
    const canvas = new OffscreenCanvas(w, h);
    const draw = canvas.getContext('2d');
    if (!draw) return null;
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(image, (w - width * scale) / 2, (h - height * scale) / 2, width * scale, height * scale);
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: scale < covers ? QUALITY_SMALL : QUALITY });
  } finally {
    image.close();
  }
}

/** A car's photo: its number on the site, the address the page shows it from, and whether it is the small one of a list. */
export interface CarPhoto {
  id: number;
  url: string;
  listed?: boolean;
}

async function send(house: PhotoHouse, photos: CarPhoto[]): Promise<void> {
  const { is, store } = HOUSES[house];
  for (const { id, url, listed } of photos) {
    const code = await readDev();
    if (!code) return;
    const tried = await readTried(store);
    const now = Date.now();
    if (now < tried.until) return;
    const name = `${id}${listed ? 's' : ''}`;
    if (!is(url) || now - (tried.at[name] ?? 0) < RETRY_MS) continue;
    const at: Tried['at'] = { ...tried.at, [name]: now };
    for (const [other, last] of Object.entries(at)) if (now - last >= RETRY_MS) delete at[other];
    await chrome.storage.session.set({ [store]: { ...tried, at } });
    const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res && [401, 403, 429].includes(res.status)) {
      await chrome.storage.session.set({ [store]: { at, until: now + PAUSE_MS } });
      return;
    }
    const small = res?.ok ? await res.blob().then((photo) => smallOf(photo, HOUSES[house])).catch(() => null) : null;
    if (small)
      await fetch(`${EXTENSION_SERVER}api/photo/${house}-${id}`, {
        method: 'POST',
        cache: 'no-store',
        credentials: 'omit',
        headers: { ...keyHeaders(), ...devHeaders(code), 'Content-Type': 'image/jpeg' },
        body: small,
        signal: AbortSignal.timeout(20_000),
      }).catch(() => null);
    await new Promise((ok) => setTimeout(ok, GAP_MS));
  }
}

let turn: Promise<void> = Promise.resolve();
/** Sends these photos to the site, after those already on their way. */
export function sendPhotos(house: PhotoHouse, photos: CarPhoto[]): void {
  if (EXTENSION_SERVER && photos.length) turn = turn.then(() => send(house, photos)).catch(() => {});
}
