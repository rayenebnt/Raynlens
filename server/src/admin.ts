// The move to a new server, done once (ADMIN_KEY): the database and the lots' photos come from the old server, so that the
// history stays and nothing is read again from the sites. Without ADMIN_KEY, these addresses do not exist.
//   PUT /admin/db             the whole database (SQLite, gzip allowed): checked, then kept beside the live one; it takes
//                             the live one's place at the next start, and the server stops for the host to start it again
//   PUT /admin/photo/<name>   one photo of a lot, under the name photos.ts gives it
// Each request carries the key in the X-Admin-Key header. Remove ADMIN_KEY once the move is done.
import { createHash, timingSafeEqual } from 'node:crypto';
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

/** A lot's photo, as photos.ts names it. */
const PHOTO = /^(mh-|aw-)?\d+-[0-9a-f]{10}\.jpg$/;
const MAX_DB = 8 * 1024 ** 3;
const MAX_PHOTO = 4 * 1024 ** 2;
/** The shortest key the server accepts: anything shorter leaves the addresses closed. */
export const ADMIN_KEY_MIN = 24;

/** Where a database sent to the server waits for the next start. */
export const importedOf = (dbPath: string) => `${dbPath}.import`;

/**
 * At the start, before the database opens: a database sent to the server (PUT /admin/db) takes the live one's place, with
 * the live one's journal files gone. Says whether one did.
 */
export function takeImported(dbPath: string, log: (msg: string) => void): boolean {
  const next = importedOf(dbPath);
  if (!existsSync(next)) return false;
  for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) rmSync(f, { force: true });
  renameSync(next, dbPath);
  log(`admin: the database sent to the server replaces the live one (${(statSync(dbPath).size / 1e6).toFixed(1)} MB)`);
  return true;
}

/** The first bytes of a file. */
function headOf(file: string, n: number): Buffer {
  const fd = openSync(file, 'r');
  try {
    const buf = Buffer.alloc(n);
    return buf.subarray(0, readSync(fd, buf, 0, n, 0));
  } finally {
    closeSync(fd);
  }
}

export interface AdminOptions {
  key: string;
  dbPath: string;
  photoDir: string;
  log: (msg: string) => void;
  /** Stops the server, for the host to start it again on the database sent. */
  restart: () => void;
}

export function createAdmin(o: AdminOptions) {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  const allowed = (req: IncomingMessage) => {
    const given = req.headers['x-admin-key'];
    return typeof given === 'string' && timingSafeEqual(digest(given), digest(o.key));
  };
  const answer = (res: ServerResponse, status: number, text: string) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(`${text}\n`);
  };

  /** The request's body into a file, unzipped if sent zipped; past max bytes, it stops. */
  async function receive(req: IncomingMessage, file: string, max: number): Promise<number> {
    let size = 0;
    const count = new Transform({
      transform(chunk: Buffer, _enc, done) {
        size += chunk.length;
        done(size > max ? new Error(`more than ${max} bytes`) : null, chunk);
      },
    });
    const zipped = String(req.headers['content-encoding'] ?? '').trim().toLowerCase() === 'gzip';
    try {
      if (zipped) await pipeline(req, createGunzip(), count, createWriteStream(file));
      else await pipeline(req, count, createWriteStream(file));
    } catch (err) {
      rmSync(file, { force: true });
      throw err;
    }
    return size;
  }

  async function database(req: IncomingMessage, res: ServerResponse) {
    const part = `${importedOf(o.dbPath)}.part`;
    mkdirSync(dirname(o.dbPath), { recursive: true });
    const size = await receive(req, part, MAX_DB);
    // A Raynlens database, whole: SQLite's header, its own check, and its tables.
    let lots = 0;
    try {
      if (headOf(part, 16).toString('latin1') !== 'SQLite format 3\0') throw new Error('not an SQLite database');
      const db = new DatabaseSync(part, { readOnly: true });
      try {
        const check = db.prepare('PRAGMA quick_check').get() as { quick_check: string };
        if (check.quick_check !== 'ok') throw new Error(`damaged: ${check.quick_check}`);
        lots = (db.prepare('SELECT count(*) AS n FROM lots').get() as { n: number }).n;
      } finally {
        db.close();
      }
    } catch (err) {
      for (const f of [part, `${part}-wal`, `${part}-shm`]) rmSync(f, { force: true });
      return answer(res, 422, `Refused: ${(err as Error).message}.`);
    }
    for (const f of [`${part}-wal`, `${part}-shm`]) rmSync(f, { force: true });
    renameSync(part, importedOf(o.dbPath));
    o.log(`admin: a database came (${(size / 1e6).toFixed(1)} MB, ${lots} lots): it replaces the live one at the next start`);
    res.on('finish', () => o.restart());
    answer(res, 202, `Received: ${lots} lots. The server starts again on it.`);
  }

  async function photo(req: IncomingMessage, res: ServerResponse, name: string) {
    if (!PHOTO.test(name)) return answer(res, 400, 'Not a lot photo name.');
    mkdirSync(o.photoDir, { recursive: true });
    const file = join(o.photoDir, name);
    const part = `${file}.part`;
    await receive(req, part, MAX_PHOTO);
    const head = headOf(part, 3);
    if (head.length < 3 || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
      rmSync(part, { force: true });
      return answer(res, 422, 'Not a JPEG.');
    }
    renameSync(part, file);
    answer(res, 201, 'Kept.');
  }

  return async function handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (!allowed(req)) {
      // Codes tried one after the other wait.
      await new Promise((ok) => setTimeout(ok, 800));
      req.resume();
      return answer(res, 403, 'Wrong key.');
    }
    if (req.method !== 'PUT') {
      req.resume();
      res.setHeader('Allow', 'PUT');
      return answer(res, 405, 'Only PUT.');
    }
    const p = url.pathname;
    if (p === '/admin/db') return database(req, res);
    if (p.startsWith('/admin/photo/')) return photo(req, res, p.slice('/admin/photo/'.length));
    req.resume();
    return answer(res, 404, 'Nothing here.');
  };
}

export type Admin = ReturnType<typeof createAdmin>;
