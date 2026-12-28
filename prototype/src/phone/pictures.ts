// The photos of Copart's and PLC Auction's cars, from an iPhone: a small copy of those the page shows and the Raynlens site lacks, by the same
// rules as the extension's (../extension/photos.ts, copy.ts): one at a time, and none for half an hour once a house's photo server refuses one.

import { copyOf, GAP_MS, PAUSE_MS, refuses, type PhotoHouse } from '../extension/copy';
import { ask, keep, kept } from './gm';
import { SITE } from './version';

/** One for all: Safari lets a page have few. */
let canvas: HTMLCanvasElement | null = null;

/** A photo at the site's shape. */
async function smallOf(photo: Blob, house: PhotoHouse): Promise<Blob | null> {
  const image = await createImageBitmap(photo);
  try {
    const copy = copyOf(house, image.width, image.height);
    if (!copy) return null;
    canvas ??= document.createElement('canvas');
    canvas.width = copy.width;
    canvas.height = copy.height;
    const draw = canvas.getContext('2d');
    if (!draw) return null;
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(image, ...copy.at);
    return await new Promise<Blob | null>((done) => canvas!.toBlob(done, 'image/jpeg', copy.quality));
  } finally {
    image.close();
  }
}

/** Until when each house's photo server is left alone, ms. */
type Pauses = Partial<Record<PhotoHouse, number>>;
const pauses = async (): Promise<Pauses> => ((await kept('pause')) as Pauses | null) ?? {};

/** What became of a photo: `kept`, the site has it; `shut`, that house's are to be left alone for now; else where it stopped: at the house or
 *  at the site, and what they answered (0: nothing), or as it was drawn. */
export type Went = 'kept' | 'shut' | `${'house' | 'site'} ${number}` | 'drawing';

/** Sends the photo of a car, by its number on the site, from the address the page shows it at. */
export async function sendPhoto(house: PhotoHouse, id: number, url: string, headers: Record<string, string>): Promise<Went> {
  if (Date.now() < ((await pauses())[house] ?? 0)) return 'shut';
  const res = await ask(url, { photo: true });
  if (res && refuses(res.status)) {
    await keep('pause', { ...(await pauses()), [house]: Date.now() + PAUSE_MS });
    return 'shut';
  }
  await new Promise((go) => setTimeout(go, GAP_MS));
  if (res?.status !== 200 || !res.photo) return `house ${res?.status ?? 0}`;
  const small = await smallOf(res.photo, house).catch(() => null);
  if (!small) return 'drawing';
  const said = await ask(`${SITE}api/photo/${house}-${id}`, { data: small, headers: { ...headers, 'Content-Type': 'image/jpeg' } });
  return said?.status === 200 ? 'kept' : `site ${said?.status ?? 0}`;
}
