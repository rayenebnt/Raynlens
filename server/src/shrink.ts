// The photos Claude looks at (looker.ts), brought down to the size it needs: what a look costs goes by their pixels, and the damage that
// counts shows at this one. libvips does it (the sharp package), away from the thread that answers the site.
import sharp from 'sharp';

/** The box a photo is brought down to fit in. */
export const SEE_W = 800;
export const SEE_H = 600;
const QUALITY = 78;
/** No photo of a house is near this, in pixels. */
const MOST_PIXELS = 80_000_000;
const PHOTOS = new Set(['jpeg', 'png', 'webp']);

// A small server: no picture stays in memory, and one is worked on at a time.
sharp.cache(false);
sharp.concurrency(1);

/** A photo as it is looked at: a JPEG, its size, and that of the file it comes from. */
export interface Shrunk {
  data: Buffer;
  width: number;
  height: number;
  /** The longer side of the photo as its house gives it. */
  from: number;
}

/** A photo brought down, upright, without what a camera writes beside it (the place, the hour); null when the file is no photo: a document. */
export async function shrink(file: Uint8Array): Promise<Shrunk | null> {
  try {
    const photo = sharp(file, { limitInputPixels: MOST_PIXELS });
    const { format, width, height } = await photo.metadata();
    if (!PHOTOS.has(format)) return null;
    const { data, info } = await photo.autoOrient().resize(SEE_W, SEE_H, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: QUALITY }).toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, from: Math.max(width, height) };
  } catch {
    return null;
  }
}
