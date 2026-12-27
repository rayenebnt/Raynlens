/// <reference types="chrome" />
// The photos of PLC Auction's cars, for the Raynlens site. Its server asks PLC Auction for nothing: the worker of someone of the
// team sends it a small copy of those their page shows (dev.ts). Only for the cars the site shows without one (the server says
// which: estimates.ts `wants`), each once, one at a time; and none for half an hour once the photo server refuses one: that is
// never got around.

import { devHeaders } from './dev';
import { readDev } from './keep';
import { isPlPhoto } from './pl';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** Where the browser's session keeps what was tried. */
const STORE = 'rl.pl-photos';
/** A photo that could not be had, or that the site did not take, is not tried again before this. */
const RETRY_MS = 60 * 60_000;
const PAUSE_MS = 30 * 60_000;
/** Between two photos. */
const GAP_MS = 300;
/** The copy sent: the shape the site shows its photos at, twice as large (server/src/web.ts PHOTO_BYTES is above it). */
const WIDTH = 640;
const HEIGHT = 360;
const QUALITY = 0.75;
/** Smaller than this, a picture is an icon, or stands in for a photo there is not. */
const LEAST = 200;

interface Tried {
  /** No photo is asked for before this, ms: one was refused. */
  until: number;
  /** When each car's was tried last, ms, by its number on the site. */
  at: Record<string, number>;
}
async function readTried(): Promise<Tried> {
  const v = ((await chrome.storage.session.get(STORE)) as Record<string, Partial<Tried> | undefined>)[STORE];
  return { until: typeof v?.until === 'number' ? v.until : 0, at: v?.at && typeof v.at === 'object' ? v.at : {} };
}

/** A photo at the site's shape: scaled to cover it, centred. */
async function smallOf(photo: Blob): Promise<Blob | null> {
  const image = await createImageBitmap(photo);
  try {
    const { width, height } = image;
    if (width < LEAST || height < LEAST / 2) return null;
    const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
    const draw = canvas.getContext('2d');
    if (!draw) return null;
    const scale = Math.max(WIDTH / width, HEIGHT / height);
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(image, (WIDTH - width * scale) / 2, (HEIGHT - height * scale) / 2, width * scale, height * scale);
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY });
  } finally {
    image.close();
  }
}

/** A car's photo: its number on the site, and the address the page shows it from. */
export interface PlPhoto {
  id: number;
  url: string;
}

async function send(photos: PlPhoto[]): Promise<void> {
  for (const { id, url } of photos) {
    const code = await readDev();
    if (!code) return;
    const tried = await readTried();
    const now = Date.now();
    if (now < tried.until) return;
    if (!isPlPhoto(url) || now - (tried.at[id] ?? 0) < RETRY_MS) continue;
    const at: Tried['at'] = { ...tried.at, [id]: now };
    for (const [other, last] of Object.entries(at)) if (now - last >= RETRY_MS) delete at[other];
    await chrome.storage.session.set({ [STORE]: { ...tried, at } });
    const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res && [401, 403, 429].includes(res.status)) {
      await chrome.storage.session.set({ [STORE]: { at, until: now + PAUSE_MS } });
      return;
    }
    const small = res?.ok ? await res.blob().then(smallOf).catch(() => null) : null;
    if (small)
      await fetch(`${EXTENSION_SERVER}api/photo/pl-${id}`, {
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
export function sendPhotos(photos: PlPhoto[]): void {
  if (EXTENSION_SERVER && photos.length) turn = turn.then(() => send(photos)).catch(() => {});
}
