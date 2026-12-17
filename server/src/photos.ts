// The lots' main photos, each downloaded once from the site's photo server and kept at the site's shape (320 x 180).
// A photo's address holds a short hash of the address the site gives it: when the site changes a lot's photo, the
// address changes too, so a browser may keep a photo for good.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getBytes, Refused } from '../../collector/src/http.ts';
import { photoAt } from '../../collector/src/normalize.ts';
import { fitJpeg } from '../../collector/src/sheets.ts';
import type { PhotoSpot } from '../../collector/src/sheets.ts';
import type { LotRow } from '../../collector/src/store.ts';

/** The size asked to the photo server: it keeps the photo's own shape inside (320 x 180), which fitJpeg cuts out. */
const ASK_W = 320;
const ASK_H = 240;
/** A photo that failed is not asked again before this. */
const RETRY_AFTER_MS = 10 * 60_000;
/** After a refusal (401/403), no photo is asked for this long: we never try to get around it. */
const PAUSE_AFTER_REFUSAL_MS = 30 * 60_000;

const NAME = /^(\d+)-([0-9a-f]{10})\.jpg$/;

export function createPhotos(dir: string, imageOf: (id: number) => string | null, say: (msg: string) => void, download = getBytes) {
  mkdirSync(dir, { recursive: true });
  const hashOf = (image: string) => createHash('sha256').update(image).digest('hex').slice(0, 10);
  const nameOf = (id: number, image: string) => `${id}-${hashOf(image)}.jpg`;
  const loading = new Map<string, Promise<Uint8Array | null>>();
  const failedAt = new Map<string, number>();
  let pausedUntil = 0;
  let stopping = false;
  let queue: string[] = [];
  let queued = new Set<string>();
  let working = false;
  const counts = { downloaded: 0, failed: 0 };

  async function fetchOne(name: string, image: string): Promise<Uint8Array | null> {
    try {
      const { data } = await download(photoAt(image, ASK_W, ASK_H));
      if (!data?.length) throw new Error('no photo at that address');
      const fit = fitJpeg(data);
      const file = join(dir, name);
      writeFileSync(`${file}.part`, fit);
      renameSync(`${file}.part`, file);
      counts.downloaded += 1;
      return fit;
    } catch (err) {
      counts.failed += 1;
      failedAt.set(name, Date.now());
      if (err instanceof Refused) {
        pausedUntil = Date.now() + PAUSE_AFTER_REFUSAL_MS;
        say(`photos: REFUSED by the photo server (${err.message}); no photo is asked for 30 minutes`);
      }
      return null;
    }
  }

  async function work(): Promise<void> {
    if (working) return;
    working = true;
    try {
      while (queue.length && !stopping) {
        const name = queue.shift()!;
        queued.delete(name);
        await photos.get(name);
        if (counts.downloaded && counts.downloaded % 200 === 0) say(`photos: ${counts.downloaded} downloaded`);
      }
    } finally {
      working = false;
    }
  }

  const photos = {
    /** Where the site finds a lot's photo, or null when the lot has none. */
    spotOf(row: LotRow): PhotoSpot | null {
      return row.image ? { sheet: `photos/lot/${nameOf(row.id, row.image)}`, x: 0, y: 0 } : null;
    },

    /**
     * The photo at an address the site was given (`<lot>-<hash>.jpg`), downloaded first when it is not kept yet.
     * Null when the name is not a lot's photo now, or when it cannot be had.
     */
    async get(name: string): Promise<Uint8Array | null> {
      const m = NAME.exec(name);
      if (!m) return null;
      const file = join(dir, name);
      if (existsSync(file)) return readFileSync(file);
      const image = imageOf(Number(m[1]));
      if (!image || hashOf(image) !== m[2]) return null;
      if (Date.now() < pausedUntil || Date.now() - (failedAt.get(name) ?? 0) < RETRY_AFTER_MS) return null;
      let p = loading.get(name);
      if (!p) {
        p = fetchOne(name, image).finally(() => loading.delete(name));
        loading.set(name, p);
      }
      return p;
    },

    /** Downloads in the background, one at a time, the photos not kept yet (`photos/lot/…` addresses or bare names). */
    prefetch(addresses: string[]): void {
      for (const a of addresses) {
        const name = a.slice(a.lastIndexOf('/') + 1);
        if (!NAME.test(name) || queued.has(name) || existsSync(join(dir, name))) continue;
        queued.add(name);
        queue.push(name);
      }
      void work();
    },

    stats() {
      return { ...counts, waiting: queue.length, pausedUntil: pausedUntil > Date.now() ? new Date(pausedUntil).toISOString() : null };
    },

    stop(): void {
      stopping = true;
      queue = [];
      queued = new Set();
    },
  };
  return photos;
}

export type Photos = ReturnType<typeof createPhotos>;
