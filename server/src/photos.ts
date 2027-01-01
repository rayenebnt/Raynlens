// The lots' main photos, each downloaded once from the auction house's photo server and kept at the site's shape
// (320 x 180). A photo's address holds a short hash of the address the house gives it: when the house changes a lot's
// photo, the address changes too, so a browser may keep a photo for good. An Emirates Auction lot shows its first front
// view, never a photo of its VIN, as the prototype's snapshot does (eaPhotos); one that its house no longer has gives way
// to the lot's next one (lost). Marhaba's photos are named mh-<car>-<hash>.jpg;
// until a car's photos come, Marhaba shows a red "Coming Soon" card, which is no photo of the car: it is not served, and
// a file <name>.soon says so, so that it is not downloaded again. Al Wataneya's are named aw-<lot>-<hash>.jpg, Al Qaryah's
// aq-<lot>-<hash>.jpg, Gulf Cars Auction's gc-<car>-<hash>.jpg; one that is no JPEG or PNG photo is not served either, and a file
// <name>.none says so. PLC Auction's and
// Copart's are not asked of them: the extension of someone of the team sends a small copy of those the page shows (keepSent),
// named pl-<car>-<hash>.jpg and cp-<lot>-<hash>.jpg, the hash that of the photo itself; one smaller than the site shows them, as in
// Copart's lists, <house>-<car>-s<hash>.jpg, until a larger one comes. The photo a hall's live room shows of the car on its block, for a car
// the site does not have, is kept under no car's number: mh-0-<hash>.jpg, aq-0-<hash>.jpg (spotOfHall). The photos of the cars the
// site no longer shows are removed after a few days (sweep).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readdir, rm, stat, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { aqPhotoIn } from '../../collector/src/alqaryah.ts';
import { getBytes, Refused } from '../../collector/src/http.ts';
import { mhPhotoIn } from '../../collector/src/marhaba.ts';
import { photoAt } from '../../collector/src/normalize.ts';
import { aqPhotoName, awPhotoName, eaPhotos, fitFrom, fitJpeg, gcPhotoName, isComingSoon, mhPhotoName, PHOTO_W } from '../../collector/src/sheets.ts';
import type { PhotoSpot } from '../../collector/src/sheets.ts';
import type { AqKept, AwShownCar, GcKept, LotRow } from '../../collector/src/store.ts';
import { detailOf } from '../../collector/src/view.ts';
import type { House } from '../../collector/src/view.ts';

/** The size asked to the photo server: it keeps the photo's own shape inside (320 x 180), which fitJpeg cuts out. */
const ASK_W = 320;
const ASK_H = 240;
/** A photo that failed is not asked again before this. */
const RETRY_AFTER_MS = 10 * 60_000;
/** Nor, for this long, one of Emirates Auction that is not at its address any more, or is no photo: its lot shows its next one meanwhile. */
const LOST_MS = 24 * 3_600_000;
/** After a refusal (401/403), no photo is asked of that house for this long: we never try to get around it. */
const PAUSE_AFTER_REFUSAL_MS = 30 * 60_000;

const NAME = /^(?:(mh|aw|aq|pl|cp|gc)-)?(\d+)-(s?)[0-9a-f]{10}\.jpg$/;
const houseOf = (name: string) => (NAME.exec(name)?.[1] ?? 'ea') as House;
/** The houses whose cars' photos the extension sends. */
export type SentHouse = 'pl' | 'cp';
const isSent = (name: string) => ['pl', 'cp'].includes(houseOf(name));
/** The car a photo is of, as its lot is named on the site: "cp-12345678". */
const carOf = (name: string) => `${houseOf(name)}-${NAME.exec(name)?.[2]}`;
const isSmall = (name: string | undefined) => !!name && NAME.exec(name)?.[3] === 's';
const DAY_MS = 86_400_000;
/**
 * How long a photo stays once the site no longer shows its car (sweep). One asked for later (a purchase keeps its car's photo)
 * is downloaded again, as long as its house has it. Those the extension sent cannot be, and the notes that a car has no photo take
 * no room: they stay longer.
 */
const GONE_KEPT_MS = 3 * DAY_MS;
const SENT_KEPT_MS = 60 * DAY_MS;
/** What a stop left of a photo being written goes after this. */
const HALF_KEPT_MS = 3_600_000;
/** The largest photo the extension sends is well under this, in millions of pixels. */
const SENT_MP = 2;
/** The photos the halls' rooms showed last, whose addresses are known: this many. */
const HALLS_KEPT = 300;

const isJpeg = (data: Uint8Array) => data[0] === 0xff && data[1] === 0xd8;

/** What a file that is no photo to show is, by its first bytes: to be told of it. */
function kindOf(data: Uint8Array): string {
  const head = Buffer.from(data.subarray(0, 12)).toString('latin1');
  if (head.startsWith('\x89PNG')) return 'a PNG that does not decode';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'WebP';
  if (head.slice(4, 8) === 'ftyp') return 'HEIC or AVIF';
  if (isJpeg(data)) return 'a JPEG that does not decode';
  return 'another kind of file';
}

/** The addresses of the photos an Emirates Auction lot may be shown with, best first (eaPhotos). */
export const eaImagesOf = (row: LotRow): string[] => eaPhotos(row.id, row.image, detailOf(row)?.photos ?? []).map((p) => p.url);

/** What is at a photo's address is no photo, or nothing: it would fail again. */
class NoPhoto extends Error {}

/**
 * `imagesOf`: the photo addresses of an Emirates Auction lot (eaImagesOf), with [w] and [h] to fill in. `mhImageOf`: the address of a
 * Marhaba car's main photo, at the size Marhaba keeps it. `awImageOf`: the address of an Al Wataneya vehicle's main
 * photo, at its full size. `aqImageOf`: the address of the main photo of a car of Al Qaryah, at a size its pages show. `gcImageOf`: that of
 * the first photo of a car of Gulf Cars Auction, at its full size.
 */
export function createPhotos(
  dir: string,
  imagesOf: (id: number) => string[],
  say: (msg: string) => void,
  download = getBytes,
  mhImageOf: (id: number) => string | null = () => null,
  awImageOf: (lot: number) => string | null = () => null,
  aqImageOf: (lot: number) => string | null = () => null,
  gcImageOf: (id: number) => string | null = () => null,
) {
  mkdirSync(dir, { recursive: true });
  const hashOf = (of: string | Uint8Array) => createHash('sha256').update(of).digest('hex').slice(0, 10);
  const nameOf = (id: number, image: string) => `${id}-${hashOf(image)}.jpg`;
  const only = (imageOf: (id: number) => string | null) => (id: number) => {
    const image = imageOf(id);
    return image ? [image] : [];
  };
  /** Each house's photos: where those of a car are, and the name one is kept under. PLC Auction and Copart are never asked for one. */
  const from: Record<House, { imagesOf: (id: number) => string[]; nameOf: (id: number, image: string) => string }> = {
    ea: { imagesOf, nameOf },
    mh: { imagesOf: only(mhImageOf), nameOf: mhPhotoName },
    aw: { imagesOf: only(awImageOf), nameOf: awPhotoName },
    aq: { imagesOf: only(aqImageOf), nameOf: aqPhotoName },
    pl: { imagesOf: () => [], nameOf },
    cp: { imagesOf: () => [], nameOf },
    gc: { imagesOf: only(gcImageOf), nameOf: gcPhotoName },
  };
  /** The photos the extension sent, by the car's name on the site; the large one of a car that has two. */
  const sent = new Map(
    readdirSync(dir)
      .filter(isSent)
      .sort((a, b) => Number(isSmall(b)) - Number(isSmall(a)))
      .map((f) => [carOf(f), f] as const),
  );
  const spotOfSent = (house: SentHouse, id: number): PhotoSpot | null => {
    const name = sent.get(`${house}-${id}`);
    return name ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
  };
  /** The Marhaba photos found to be the "Coming Soon" card. */
  const soon = new Set(readdirSync(dir).flatMap((f) => (f.endsWith('.jpg.soon') ? [f.slice(0, -'.soon'.length)] : [])));
  /** The photos of Al Wataneya, Al Qaryah and Gulf Cars Auction that are no photo to show: their vehicle has none. The note beside one says
   *  what it is; an empty note dates from when PNG photos were not read, and goes: that photo is asked for once more. */
  const none = new Set<string>();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.jpg.none')) continue;
    if (statSync(join(dir, f)).size) none.add(f.slice(0, -'.none'.length));
    else rmSync(join(dir, f));
  }
  /** The addresses of the photos the halls' rooms showed last, by the names they are kept under (spotOfHall). */
  const inHalls = new Map<string, string>();
  const loading = new Map<string, Promise<Uint8Array | null>>();
  const failedAt = new Map<string, number>();
  /** The photos of Emirates Auction that could not be had, and since when (LOST_MS). */
  const lost = new Map<string, number>();
  const isLost = (name: string) => Date.now() - (lost.get(name) ?? -Infinity) < LOST_MS;
  /** The houses whose photo server refused one, and until when none is asked of them. */
  const paused = new Map<House, number>();
  /** The kinds of files that are no photo to show, by house: each is told once. */
  const told = new Set<string>();
  let stopping = false;
  let queue: string[] = [];
  let queued = new Set<string>();
  let working = false;
  const counts = { downloaded: 0, failed: 0, soon: 0, none: 0, sent: 0 };

  async function fetchOne(name: string, url: string): Promise<Uint8Array | null> {
    try {
      const { data } = await download(url);
      if (!data?.length) throw new NoPhoto('nothing is at its address');
      const file = join(dir, name);
      let fit: Uint8Array;
      try {
        fit = fitJpeg(data);
      } catch (err) {
        // Another format, or a document: it would fail again.
        const house = houseOf(name);
        const kind = kindOf(data);
        if (house === 'ea') throw new NoPhoto(kind);
        if (house !== 'aw' && house !== 'aq' && house !== 'gc') throw err;
        if (!told.has(`${house}: ${kind}`)) {
          told.add(`${house}: ${kind}`);
          say(`photos: a file that is no JPEG or PNG photo is not shown (${house}: ${kind})`);
        }
        writeFileSync(`${file}.none`, kind);
        none.add(name);
        counts.none += 1;
        return null;
      }
      if (houseOf(name) === 'mh' && isComingSoon(fit)) {
        writeFileSync(`${file}.soon`, '');
        soon.add(name);
        counts.soon += 1;
        return null;
      }
      writeFileSync(`${file}.part`, fit);
      renameSync(`${file}.part`, file);
      counts.downloaded += 1;
      return fit;
    } catch (err) {
      counts.failed += 1;
      failedAt.set(name, Date.now());
      if (err instanceof Refused) {
        paused.set(houseOf(name), Date.now() + PAUSE_AFTER_REFUSAL_MS);
        say(`photos: REFUSED by a photo server (${err.message}); none is asked of that house (${houseOf(name)}) for 30 minutes`);
      }
      if (err instanceof NoPhoto && houseOf(name) === 'ea') {
        lost.set(name, Date.now());
        say(`photos: one of lot ${NAME.exec(name)?.[2]} cannot be had (${err.message}): its next one is shown, if it has another`);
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
    /** Where the site finds a lot's photo, the best of those that can be had; null when the lot has none. */
    spotOf(row: LotRow): PhotoSpot | null {
      const name = eaImagesOf(row).map((image) => nameOf(row.id, image)).find((n) => !isLost(n));
      return name ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
    },

    /** Where the site finds a Marhaba car's photo, or null when it has none. */
    spotOfMh(car: { id: number; photos: string[] }): PhotoSpot | null {
      const image = car.photos[0];
      const name = image ? mhPhotoName(car.id, image) : null;
      return name && !soon.has(name) ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
    },

    /** Where the site finds an Al Wataneya vehicle's photo: the one its lists show, else the first of its page. */
    spotOfAw(car: AwShownCar): PhotoSpot | null {
      const image = car.listed.photo ?? car.data?.photos[0] ?? null;
      const name = image ? awPhotoName(car.listed.lot, image) : null;
      return name && !none.has(name) ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
    },

    /** Where the site finds the photo of a car of Al Qaryah, or null when none was seen. */
    spotOfAq(car: Pick<AqKept, 'lot' | 'photo'>): PhotoSpot | null {
      const name = car.photo ? aqPhotoName(car.lot, car.photo) : null;
      return name && !none.has(name) ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
    },

    /** Where the site finds the photo of a car of Gulf Cars Auction, or null when its house shows none. */
    spotOfGc(car: Pick<GcKept, 'id' | 'photo'>): PhotoSpot | null {
      const name = car.photo ? gcPhotoName(car.id, car.photo) : null;
      return name && !none.has(name) ? { sheet: `photos/lot/${name}`, x: 0, y: 0 } : null;
    },

    /**
     * Where the site finds the photo a hall's room shows of the car on its block, by the address the room gives it; null when it is
     * no photo of that house's cars. The end of its name is that of the photo itself, the same for the car whose photo it is.
     */
    spotOfHall(house: 'mh' | 'aq', url: string): PhotoSpot | null {
      const image = house === 'mh' ? mhPhotoIn(url) : aqPhotoIn(url);
      const name = image ? from[house].nameOf(0, image) : null;
      if (!image || !name || soon.has(name) || none.has(name)) return null;
      inHalls.delete(name);
      inHalls.set(name, image);
      if (inHalls.size > HALLS_KEPT) inHalls.delete(inHalls.keys().next().value!);
      return { sheet: `photos/lot/${name}`, x: 0, y: 0 };
    },

    /** Where the site finds the photo of a car of PLC Auction, or of Copart; null when none was sent. */
    spotOfPl: (id: number): PhotoSpot | null => spotOfSent('pl', id),
    spotOfCp: (lot: number): PhotoSpot | null => spotOfSent('cp', lot),

    /** The copy the extension sent of the photo of a car of PLC Auction or of Copart, null when none was. `small`: as `small` below. */
    sentOf(house: SentHouse, id: number): { name: string; small: boolean; read: () => Uint8Array } | null {
      const name = sent.get(`${house}-${id}`);
      return name ? { name, small: isSmall(name), read: () => readFileSync(join(dir, name)) } : null;
    },

    /** The photo kept of a car is a small one: a larger one takes its place. */
    small: (house: SentHouse, id: number): boolean => isSmall(sent.get(`${house}-${id}`)),

    /** Keeps the photo of a car of PLC Auction or of Copart the extension sent: the first one stays, unless it was a small one and
     *  this one is not. False when it is no JPEG photo. */
    keepSent(house: SentHouse, id: number, data: Uint8Array): boolean {
      const car = `${house}-${id}`;
      const had = sent.get(car);
      if (had && !isSmall(had)) return true;
      if (!isJpeg(data)) return false;
      let fit: ReturnType<typeof fitFrom>;
      try {
        fit = fitFrom(data, SENT_MP);
      } catch {
        return false;
      }
      const small = fit.width < PHOTO_W;
      if (had && small) return true;
      const name = `${car}-${small ? 's' : ''}${hashOf(fit.data)}.jpg`;
      const file = join(dir, name);
      writeFileSync(`${file}.part`, fit.data);
      renameSync(`${file}.part`, file);
      sent.set(car, name);
      if (had) rmSync(join(dir, had), { force: true });
      counts.sent += 1;
      return true;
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
      if (soon.has(name) || none.has(name) || isLost(name)) return null;
      const house = houseOf(name);
      const id = Number(m[2]);
      const image = inHalls.get(name) ?? from[house].imagesOf(id).find((url) => from[house].nameOf(id, url) === name);
      if (!image) return null;
      if (Date.now() < (paused.get(house) ?? 0) || Date.now() - (failedAt.get(name) ?? 0) < RETRY_AFTER_MS) return null;
      let p = loading.get(name);
      if (!p) {
        p = fetchOne(name, house === 'ea' ? photoAt(image, ASK_W, ASK_H) : image).finally(() => loading.delete(name));
        loading.set(name, p);
      }
      return p;
    },

    /** Downloads in the background, one at a time, the photos not kept yet (`photos/lot/…` addresses or bare names). */
    prefetch(addresses: string[]): void {
      for (const a of addresses) {
        const name = a.slice(a.lastIndexOf('/') + 1);
        if (!NAME.test(name) || queued.has(name) || soon.has(name) || none.has(name) || existsSync(join(dir, name))) continue;
        queued.add(name);
        queue.push(name);
      }
      void work();
    },

    /**
     * Removes the photos of the cars the site no longer shows, a few days after it showed them last. `shown`: those it shows
     * (`photos/lot/…` addresses or bare names), noted as seen today. `short`: the disk is short of room, the others go at
     * once. Returns how many went, how many stay and what they take, in bytes.
     */
    async sweep(shown: Iterable<string>, short = false, now = Date.now()): Promise<{ removed: number; kept: number; size: number }> {
      const seen = new Set<string>();
      for (const a of shown) seen.add(a.slice(a.lastIndexOf('/') + 1));
      const res = { removed: 0, kept: 0, size: 0 };
      for (const f of await readdir(dir)) {
        // Beside a photo may stand a note (.soon, .none), or what a stop left of it (.part).
        const name = f.replace(/\.(soon|none|part)$/, '');
        const note = f.slice(name.length);
        if (!NAME.test(name)) continue;
        const file = join(dir, f);
        try {
          const info = await stat(file);
          const stays = note === '.part' ? HALF_KEPT_MS : note || isSent(name) ? SENT_KEPT_MS : short ? 0 : GONE_KEPT_MS;
          if (!note && seen.has(name)) await utimes(file, now / 1000, now / 1000);
          else if (now - info.mtimeMs > stays && !loading.has(name)) {
            await rm(file, { force: true });
            if (note === '.soon') soon.delete(name);
            else if (note === '.none') none.delete(name);
            else if (!note && sent.get(carOf(name)) === name) sent.delete(carOf(name));
            res.removed += 1;
            continue;
          }
          res.kept += 1;
          res.size += info.size;
        } catch {
          // Gone meanwhile, or not to be touched: the next pass looks at it again.
        }
      }
      return res;
    },

    stats() {
      const until = Math.max(0, ...paused.values());
      /** How many vehicles of a house have a file that is no photo to show: the others without a photo never gave its address. */
      const unread = (house: House) => [...none].filter((name) => houseOf(name) === house).length;
      return {
        ...counts,
        unread: { aw: unread('aw'), aq: unread('aq'), gc: unread('gc') },
        waiting: queue.length,
        pausedUntil: until > Date.now() ? new Date(until).toISOString() : null,
      };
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
