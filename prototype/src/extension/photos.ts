/// <reference types="chrome" />
// The photos of PLC Auction's and Copart's cars, for the Raynlens site. Its server asks these houses for nothing: the worker of
// someone of the team sends it a small copy of those their page shows (dev.ts). Only for the cars the site shows without one, or, at
// Copart, with the small one of a list once the car's own page gives a larger (the server says which: estimates.ts `wants`); each
// once, one at a time; and none for half an hour once a house's photo server refuses one: that is never got around.

import { devHeaders } from './dev';
import { readDev } from './keep';
import { copyOf, GAP_MS, PAUSE_MS, PHOTO_HOUSES, refuses, RETRY_MS, type PhotoHouse } from './copy';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** Where the browser's session keeps what was tried. */
const STORE = { pl: 'rl.pl-photos', cp: 'rl.cp-photos' } as const satisfies Record<PhotoHouse, string>;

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

/** A photo at the site's shape (copy.ts copyOf). */
async function smallOf(photo: Blob, house: PhotoHouse): Promise<Blob | null> {
  const image = await createImageBitmap(photo);
  try {
    const copy = copyOf(house, image.width, image.height);
    const canvas = copy && new OffscreenCanvas(copy.width, copy.height);
    const draw = canvas?.getContext('2d');
    if (!draw) return null;
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(image, ...copy!.at);
    return await canvas!.convertToBlob({ type: 'image/jpeg', quality: copy!.quality });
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
  const store = STORE[house];
  for (const { id, url, listed } of photos) {
    const code = await readDev();
    if (!code) return;
    const tried = await readTried(store);
    const now = Date.now();
    if (now < tried.until) return;
    const name = `${id}${listed ? 's' : ''}`;
    if (!PHOTO_HOUSES[house].is(url) || now - (tried.at[name] ?? 0) < RETRY_MS) continue;
    const at: Tried['at'] = { ...tried.at, [name]: now };
    for (const [other, last] of Object.entries(at)) if (now - last >= RETRY_MS) delete at[other];
    await chrome.storage.session.set({ [store]: { ...tried, at } });
    const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res && refuses(res.status)) {
      await chrome.storage.session.set({ [store]: { at, until: now + PAUSE_MS } });
      return;
    }
    const small = res?.ok ? await res.blob().then((photo) => smallOf(photo, house)).catch(() => null) : null;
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
