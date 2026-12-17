// What the server answers on the web, at one address:
//   /                      the site (../prototype/dist), told that its data are live
//   /api/lots              every car of the sale now (JSON, compressed)
//   /api/live              the changes as they come (server-sent events), replayed from a cursor after a lost connection
//   /api/status            where the collection stands
//   /photos/lot/<name>     the lots' photos, each kept once
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { brotliCompressSync, constants as zlib, gzipSync } from 'node:zlib';
import type { Feed, FeedEvent } from './feed.ts';
import type { Photos } from './photos.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const TEXT = /^(text\/|application\/(json|manifest\+json)|image\/svg)/;

/** Every answer carries these. */
const SAFE = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};
/** The site's pages: everything from the server itself, nothing else (inline styles are React's and the loading screen's). */
const PAGE_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; " +
  "connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

/** Tells the site its data come from this server (lib/snapshot.ts reads it). */
const LIVE_META = '<meta name="raynlens:api" content="api/">';

const HEARTBEAT_MS = 20_000;
const STATUS_MS = 30_000;
/** A follower that reads slower than the changes come is let go past this much waiting text: its browser reconnects. */
const MAX_BUFFERED = 1_000_000;

export interface WebOptions {
  feed: Feed;
  photos: Photos;
  /** The built site. */
  siteDir: string;
  /** Where the collection stands, for /api/status and the followers. */
  status: () => Record<string, unknown>;
  log: (msg: string) => void;
}

interface Packed {
  key: string;
  raw: Buffer;
  gz?: Buffer;
  br?: Buffer;
}

/** The body in the best encoding the browser accepts, compressed once per version. */
function encoded(p: Packed, accept: string): { body: Buffer; encoding: string | null } {
  if (/\bbr\b/.test(accept)) {
    p.br ??= brotliCompressSync(p.raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: 5, [zlib.BROTLI_PARAM_SIZE_HINT]: p.raw.length } });
    return { body: p.br, encoding: 'br' };
  }
  if (/\bgzip\b/.test(accept)) {
    p.gz ??= gzipSync(p.raw, { level: 6 });
    return { body: p.gz, encoding: 'gzip' };
  }
  return { body: p.raw, encoding: null };
}

/** The browser extension reads the data from its own pages: let it, and no other site. */
function corsFor(req: IncomingMessage): Record<string, string> {
  const origin = req.headers.origin;
  return typeof origin === 'string' && /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
}

/** A change as a server-sent event. */
const eventText = (e: Pick<FeedEvent, 'id' | 'change'>) => {
  const { type, ...data } = e.change;
  return `id: ${e.id}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
};

export function createWeb(o: WebOptions) {
  const site = resolve(o.siteDir);
  let lotsPack: Packed | null = null;
  const files = new Map<string, Packed & { mtime: number; type: string }>();
  const followers = new Set<ServerResponse>();

  function send(req: IncomingMessage, res: ServerResponse, status: number, headers: Record<string, string>, body: Buffer | string = '') {
    const buf = typeof body === 'string' ? Buffer.from(body) : body;
    res.writeHead(status, { ...SAFE, 'Content-Length': String(buf.length), ...headers });
    res.end(req.method === 'HEAD' ? undefined : buf);
  }

  const json = (req: IncomingMessage, res: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}) =>
    send(req, res, status, { 'Content-Type': TYPES['.json']!, 'Cache-Control': 'no-store', ...corsFor(req), ...headers }, JSON.stringify(data));

  function lots(req: IncomingMessage, res: ServerResponse) {
    const key = o.feed.cursor;
    if (lotsPack?.key !== key) lotsPack = { key, raw: Buffer.from(JSON.stringify(o.feed.snapshot())) };
    const etag = `"${key}"`;
    const base = { ETag: etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', ...corsFor(req) };
    if (req.headers['if-none-match'] === etag) return send(req, res, 304, base);
    const { body, encoding } = encoded(lotsPack, String(req.headers['accept-encoding'] ?? ''));
    send(req, res, 200, { ...base, 'Content-Type': TYPES['.json']!, ...(encoding ? { 'Content-Encoding': encoding } : {}) }, body);
  }

  function live(req: IncomingMessage, res: ServerResponse, url: URL) {
    res.writeHead(200, {
      ...SAFE,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Reverse proxies (nginx) would otherwise hold the events back.
      'X-Accel-Buffering': 'no',
      ...corsFor(req),
    });
    res.flushHeaders();
    followers.add(res);
    const write = (text: string) => {
      if (res.writableLength > MAX_BUFFERED) {
        res.destroy();
        return;
      }
      res.write(text);
    };
    const status = () => write(`event: status\ndata: ${JSON.stringify(o.status())}\n\n`);
    write('retry: 3000\n\n');
    // Catch up from where the browser stands: the cursor it was given with the lots, or the last event it saw.
    const cursor = String(req.headers['last-event-id'] ?? url.searchParams.get('since') ?? '');
    const missed = cursor ? o.feed.after(cursor) : null;
    if (missed === null) write(eventText({ id: o.feed.cursor, change: { type: 'reload' } }));
    else for (const e of missed) write(eventText(e));
    status();
    const unsubscribe = o.feed.subscribe((e) => write(eventText(e)));
    const beat = setInterval(() => write(': still here\n\n'), HEARTBEAT_MS);
    const tell = setInterval(status, STATUS_MS);
    const done = () => {
      unsubscribe();
      clearInterval(beat);
      clearInterval(tell);
      followers.delete(res);
    };
    res.on('close', done);
    res.on('error', done);
  }

  async function photo(req: IncomingMessage, res: ServerResponse, name: string) {
    const data = await o.photos.get(name);
    if (!data) return send(req, res, 404, { 'Content-Type': TYPES['.txt']!, 'Cache-Control': 'no-store' }, 'No such photo.\n');
    send(req, res, 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' }, Buffer.from(data));
  }

  async function file(req: IncomingMessage, res: ServerResponse, pathname: string) {
    let rel: string;
    try {
      rel = decodeURIComponent(pathname);
    } catch {
      return send(req, res, 400, { 'Content-Type': TYPES['.txt']! }, 'Bad address.\n');
    }
    if (rel.includes('\0')) return send(req, res, 400, { 'Content-Type': TYPES['.txt']! }, 'Bad address.\n');
    if (rel.endsWith('/')) rel += 'index.html';
    const path = resolve(site, `.${rel}`);
    // Nothing outside the site, and nothing hidden (dot files).
    if ((path !== site && !path.startsWith(site + sep)) || /[\\/]\./.test(path.slice(site.length))) {
      return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    }
    let info;
    try {
      info = await stat(path);
    } catch {
      return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    }
    if (!info.isFile()) return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
    let f = files.get(path);
    if (!f || f.mtime !== info.mtimeMs) {
      let raw = await readFile(path);
      if (rel === '/index.html') raw = Buffer.from(raw.toString('utf8').replace('</head>', `${LIVE_META}\n</head>`));
      f = { key: path, raw, mtime: info.mtimeMs, type };
      files.set(path, f);
    }
    const cache = rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600';
    const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': cache };
    if (type.startsWith('text/html')) headers['Content-Security-Policy'] = PAGE_POLICY;
    if (TEXT.test(type) && f.raw.length > 1024) {
      const { body, encoding } = encoded(f, String(req.headers['accept-encoding'] ?? ''));
      return send(req, res, 200, { ...headers, Vary: 'Accept-Encoding', ...(encoding ? { 'Content-Encoding': encoding } : {}) }, body);
    }
    send(req, res, 200, headers, f.raw);
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://raynlens.local');
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return send(req, res, 204, { ...corsFor(req), 'Access-Control-Allow-Methods': 'GET, HEAD', 'Access-Control-Allow-Headers': 'Last-Event-ID, If-None-Match', 'Access-Control-Max-Age': '86400' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, { Allow: 'GET, HEAD', 'Content-Type': TYPES['.txt']! }, 'Only GET and HEAD.\n');
    const p = url.pathname;
    if (p === '/api/lots') return lots(req, res);
    if (p === '/api/live') return live(req, res, url);
    if (p === '/api/status') return json(req, res, 200, o.status());
    if (p.startsWith('/api/')) return json(req, res, 404, { error: 'not_found' });
    if (p.startsWith('/photos/lot/')) return photo(req, res, p.slice('/photos/lot/'.length));
    return file(req, res, p);
  }

  const server: Server = createServer((req, res) => {
    handle(req, res).catch((err: unknown) => {
      o.log(`web: ${req.method} ${req.url}: ${(err as Error).message}`);
      if (!res.headersSent) send(req, res, 500, { 'Content-Type': TYPES['.txt']! }, 'Something went wrong.\n');
      else res.destroy();
    });
  });
  // Server-sent events stay open: no time limit on a request, a long one on the connection.
  server.requestTimeout = 0;
  server.keepAliveTimeout = 65_000;

  return {
    server,
    followers: () => followers.size,
    listen(port: number, host: string): Promise<AddressInfo> {
      return new Promise((ok, fail) => {
        server.once('error', fail);
        server.listen(port, host, () => {
          server.off('error', fail);
          ok(server.address() as AddressInfo);
        });
      });
    },
    close(): Promise<void> {
      for (const f of followers) f.end();
      return new Promise((ok) => server.close(() => ok()));
    },
  };
}

export type Web = ReturnType<typeof createWeb>;
