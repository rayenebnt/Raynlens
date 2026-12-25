// A copy of the database once a day, compressed, on the same disk (BACKUP_DIR): the last BACKUP_KEEP copies are kept.
// The accounts' database (src/accounts.ts) is copied the same way, under its own name.
// SQLite's own backup reads the database as it stands at one moment, on another connection and off the server's thread:
// the collection and the site go on while it copies. The copy is made in the machine's temporary folder, then compressed
// onto the disk: the disk never holds the whole uncompressed copy.
import { createReadStream, createWriteStream, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

/** A copy's name: the database's (raynlens, accounts), then the day. */
const nameOf = (prefix: string) => new RegExp(`^${prefix}-(\\d{4}-\\d{2}-\\d{2})\\.db\\.gz$`);
/** A copy is due once the last one is this old. */
const EVERY_MS = 24 * 3_600_000 - 30 * 60_000;
/** How often the server looks whether one is due; the first look comes a little after the start. */
const LOOK_MS = 3_600_000;
const FIRST_LOOK_MS = 10 * 60_000;

export interface BackupOptions {
  dbPath: string;
  dir: string;
  /** How many copies to keep; 0, none is made. */
  keep: number;
  log: (msg: string) => void;
  now?: () => Date;
  /** Where the uncompressed copy waits to be compressed: the machine's temporary folder by default. */
  scratch?: string;
  /** The copies' name before the day: raynlens by default. Letters and digits only. */
  prefix?: string;
}

/** The copies there are, the newest first. */
export function backupsIn(dir: string, prefix = 'raynlens'): { name: string; at: number; size: number }[] {
  const NAME = nameOf(prefix);
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => NAME.test(n))
    .map((name) => {
      const info = statSync(join(dir, name));
      return { name, at: info.mtimeMs, size: info.size };
    })
    .sort((a, b) => b.at - a.at || b.name.localeCompare(a.name));
}

/** Lets only the newest `keep` copies stay, one at the least. */
export function dropOldBackups(dir: string, keep: number, prefix = 'raynlens'): void {
  for (const old of backupsIn(dir, prefix).slice(Math.max(1, keep))) rmSync(join(dir, old.name), { force: true });
}

/**
 * Makes one copy now; the newest `keep` stay. The oldest one goes first, so that the disk never holds one more than that, but
 * the last copy stays until the new one is whole. Returns its name.
 */
export async function backupNow(o: BackupOptions): Promise<string> {
  const now = (o.now ?? (() => new Date()))();
  mkdirSync(o.dir, { recursive: true });
  const prefix = o.prefix ?? 'raynlens';
  if (!/^[a-z0-9]+$/i.test(prefix)) throw new Error(`backup: bad name ${prefix}`);
  const name = `${prefix}-${now.toISOString().slice(0, 10)}.db.gz`;
  const raw = join(o.scratch ?? tmpdir(), `${prefix}-backup-${process.pid}-${Date.now()}.db`);
  const part = join(o.dir, `.${name}.part`);
  dropOldBackups(o.dir, o.keep - 1, prefix);
  const source = new DatabaseSync(o.dbPath, { readOnly: true });
  try {
    // All the pages in one step: a copy of one moment, which writes during the copy do not restart.
    await backup(source, raw, { rate: -1 });
  } finally {
    source.close();
  }
  try {
    await pipeline(createReadStream(raw), createGzip({ level: 6 }), createWriteStream(part));
    renameSync(part, join(o.dir, name));
  } finally {
    rmSync(raw, { force: true });
    rmSync(part, { force: true });
  }
  dropOldBackups(o.dir, o.keep, prefix);
  return name;
}

/** Copies the database whenever the last copy is a day old, until stopped. */
export function startBackups(o: BackupOptions) {
  if (o.keep <= 0) return { stop() {} };
  let running = false;
  const look = async () => {
    if (running) return;
    const last = backupsIn(o.dir, o.prefix)[0];
    if (last && Date.now() - last.at < EVERY_MS) return;
    running = true;
    const t0 = Date.now();
    try {
      const name = await backupNow(o);
      const size = backupsIn(o.dir, o.prefix).find((b) => b.name === name)?.size ?? 0;
      o.log(`backup: ${name} (${(size / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s) in ${o.dir}`);
    } catch (err) {
      o.log(`backup: failed: ${(err as Error).message}`);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(() => void look(), FIRST_LOOK_MS);
  const every = setInterval(() => void look(), LOOK_MS);
  first.unref();
  every.unref();
  return {
    stop() {
      clearTimeout(first);
      clearInterval(every);
    },
  };
}
