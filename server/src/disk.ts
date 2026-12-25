// Keeps the server's disk from filling: the collection adds to it every day, and a host's disk may be small. What serves no
// more goes, at the start and every few hours: what the auction's site sent of the lots gone for some days (store.ts lighten),
// the photos of the cars the site no longer shows (photos.ts sweep), the oldest copies of the database (backup.ts). When the
// disk is short of room all the same, the photos of the cars whose sale is over go too (they are downloaded again if someone
// looks at them), and the copies but the last. A line of the log says each time what takes the room.
import { statfsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { setImmediate as breathe } from 'node:timers/promises';
import type { Store } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { lightDetail } from '../../collector/src/view.ts';
import { backupsIn, dropOldBackups } from './backup.ts';
import type { Photos } from './photos.ts';

const DAY_MS = 86_400_000;
/** A lot is lightened this long after it left the list: the site no longer shows it by then (feed.ts CLOSED_KEPT_MS). */
const LIGHT_AFTER_MS = 3 * DAY_MS;
const EVERY_MS = 3 * 3_600_000;
/** The first pass comes a little after the start, once the cars and their photos are known. */
const FIRST_MS = 3 * 60_000;
/** Short of room: less than this part of the disk is free, and less than this many bytes. */
const SHORT_PART = 0.15;
const SHORT_BYTES = 1e9;
/** The database is written anew once this part of it, and this many bytes, are free inside. */
const LOOSE_PART = 0.2;
const LOOSE_BYTES = 8e6;

export interface Room {
  /** The whole disk, and what is free on it, in bytes. */
  size: number;
  free: number;
}
export interface DiskOptions {
  store: Pick<Store, 'lighten' | 'space' | 'compact'>;
  dbPath: string;
  backupDir: string;
  /** How many copies of the database to keep (BACKUP_KEEP); 0, none is made. */
  keep: number;
  log: (msg: string) => void;
  now?: () => number;
  roomOf?: (dir: string) => Room;
}

/** What takes the room, in bytes, at the last pass. */
export interface DiskState extends Room {
  at: string;
  database: number;
  photos: number;
  copies: number;
}

const roomOnDisk = (dir: string): Room => {
  const s = statfsSync(dir);
  return { size: s.blocks * s.bsize, free: s.bavail * s.bsize };
};
const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
const sizeOf = (file: string) => statSync(file, { throwIfNoEntry: false })?.size ?? 0;

const roomIn = (o: DiskOptions): Room => (o.roomOf ?? roomOnDisk)(dirname(o.dbPath));
const isShort = (r: Room) => r.free < r.size * SHORT_PART && r.free < SHORT_BYTES;
const lightBefore = (o: DiskOptions) => new Date((o.now ?? Date.now)() - LIGHT_AFTER_MS).toISOString();

/**
 * Makes room before the server starts to serve: the copies too many go, the lots long gone are lightened, and the database is
 * written anew when much of it is free, as long as the disk has room for it meanwhile.
 */
export function makeRoom(o: DiskOptions): void {
  try {
    if (o.keep > 0) dropOldBackups(o.backupDir, o.keep);
    let light = 0;
    for (let n; (n = o.store.lighten(lightBefore(o), lightDetail, 500)); ) light += n;
    const { size, free } = o.store.space();
    const compacts = free > size * LOOSE_PART && free > LOOSE_BYTES && roomIn(o).free > (size - free) * 1.2;
    if (compacts) o.store.compact();
    if (light || compacts) o.log(`disk: ${light} lots gone lightened${compacts ? `, the database written anew: ${mb(size)} to ${mb(o.store.space().size)}` : ''}`);
  } catch (err) {
    // Room or not, the server serves.
    o.log(`disk: no room made at the start: ${(err as Error).message}`);
  }
}

/** Tidies the disk every few hours, until stopped. `lots`: the cars the site shows. */
export function startDisk(o: DiskOptions & { photos: Pick<Photos, 'sweep'>; lots: () => SnapshotLot[] }) {
  const now = o.now ?? Date.now;
  let state: DiskState | null = null;
  let running: Promise<void> | null = null;

  async function pass(): Promise<void> {
    let light = 0;
    for (let n; (n = o.store.lighten(lightBefore(o), lightDetail)); ) {
      light += n;
      await breathe();
    }
    const lots = o.lots();
    // Nothing shown: the cars are not read yet, and no photo can be told from one that serves no more.
    if (!lots.length) return;
    const short = isShort(roomIn(o));
    const serves = (l: SnapshotLot) => !short || (l.status !== 'closed' && (l.endsAt === null || Date.parse(l.endsAt) > now() - DAY_MS));
    const photos = await o.photos.sweep(lots.flatMap((l) => (l.photo && serves(l) ? [l.photo.sheet] : [])), short, now());
    if (o.keep > 0) dropOldBackups(o.backupDir, short ? 1 : o.keep);
    const room = roomIn(o);
    const copies = backupsIn(o.backupDir).reduce((n, b) => n + b.size, 0);
    state = { at: new Date(now()).toISOString(), ...room, database: o.store.space().size + sizeOf(`${o.dbPath}-wal`), photos: photos.size, copies };
    o.log(
      `disk: ${mb(room.size - room.free)} used of ${mb(room.size)}${isShort(room) ? ', SHORT OF ROOM' : ''} · database ${mb(state.database)}, ` +
        `photos ${mb(photos.size)} (${photos.kept}), copies ${mb(copies)} · ${light} lots lightened, ${photos.removed} photos removed`,
    );
  }
  const look = () =>
    (running ??= pass()
      .catch((err: Error) => o.log(`disk: not tidied: ${err.message}`))
      .finally(() => (running = null)));

  const first = setTimeout(() => void look(), FIRST_MS);
  const every = setInterval(() => void look(), EVERY_MS);
  first.unref();
  every.unref();
  return {
    /** Tidies now. */
    look,
    state: () => state,
    stop() {
      clearTimeout(first);
      clearInterval(every);
    },
  };
}
