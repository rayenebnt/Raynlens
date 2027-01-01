// What the server answers on the web, at one address:
//   /                      the site (../prototype/dist), told that its data are live
//   /api/lots              every car of the sale now (JSON, compressed), whole for the extension; with ?light=1, for the site,
//                          only what its lists show (prototype/src/lib/light.ts), eight times smaller
//   /api/live              the changes as they come (server-sent events), replayed from a cursor after a lost connection, unless
//                          they are so many that the lots are to be read again; the lots light with ?light=1
//   /api/details           (POST) a few cars whole, by their keys, when a page of the site shows what the light ones leave out.
//                          The keys are in the request's body: no address, and so no log, tells which car a visitor looks at
//   /api/repair-prices     the prices the repairs are counted at, with their sources, for the method page
//                          (These, and the estimates below, are asked with ?repairs=2, and the cars of the site with houses=7 too:
//                          without them, a version from before the repairs of today, or before the last houses, gets the cars as it
//                          knows them (older.ts))
//   /api/status            where the collection stands
//   /api/estimate          (POST) what cars read by the extension on a page of Al Qaryah, PLC Auction or Copart are worth:
//                          answered, and kept for the site when the request carries the team's code
//   /api/photo/pl-<car>    (POST) the photo of a car of PLC Auction, or of Copart (cp-<lot>), the site shows without one, sent by
//                          the team's extension
//   /api/hall              (POST) the car on the block of a sale in the hall, its photo, the highest bid on it and the hall's
//                          light, as the team's extension reads them in the live room its visitor has open: told at once to
//                          all who follow (/api/live); the number of that room, which is in its address; and that the sale has
//                          ended, once its page says so. Marhaba's halls nobody of the team is in are followed all the same, by
//                          its own page of its live rooms (halls.ts)
//   /api/hall              (GET) the last bids seen in the halls, on the cars that came up these last minutes, for the box of
//                          the extension on a car's own page: one list, the same for all
//   /api/passing           the cars about to come up in the sales in the hall under way, and all those still to come there, for
//                          the extension to say when one its reader follows is near: the same for all
//   /api/sales             the sales in the hall to come and under way, for the extension to say when one starts, and lead to
//                          the live room of Al Qaryah's: the same for all
//   /api/sales             (POST) the sales Al Qaryah's calendar announces, as the extension reads them on that page when its
//                          visitor of the team opens it: shown on the site before any of their cars is known; or the numbers
//                          of their live rooms, which its lists of cars give
//   /api/marhaba           (POST) the numbers of the cars and of the sales a page of Marhaba shows, which someone of the team has open:
//                          the server reads that house by itself; it says how many of them the site has, and reads at once what is new
//   /api/listings          (POST) the ads of a page of dubizzle or YallaMotor, as the team's extension reads them on the page
//                          its visitor has open: kept as cars to compare with (ads.ts)
//   /api/wanted            for the team, the models to look at first there, for the most cars of the sale to have a price, then
//                          the pages its one button opens, those that matter first, and how many cars wait for them
//   /api/developer         whether the code typed in the extension is the team's
//   /api/eyes/<car>        for the team, what the photos of a car showed, by its key; /api/eyes/<car>/<n>, one of the photos looked at
//   /photos/lot/<name>     the lots' photos, each kept once
//   /health                whether the server is up (for the host's checks): no data
//   /admin/…               the move to a new server (src/admin.ts), only with ADMIN_KEY
//   /api/auth/…, /api/account, /api/pay/…, /api/stripe/webhook   the accounts and payments, once on (src/account-routes.ts)
// With an access code (RAYNLENS_KEY), /api/ answers only a request that carries it: in the X-Raynlens-Key header (the
// extension), in the address (?key=, the extension's live channel), or in the cookie the site gets when the code is
// typed in (/?key=…, which then goes back to /). Stripe's notices, and the buyer it sends back, come without it.
// What feeds the site, everyone seeing it there, is taken from the team only: those who have its own code too (RAYNLENS_DEV_KEY),
// which their extension sends in the X-Raynlens-Dev header. Without such a code, the access code is enough. The team's code opens
// /api/ by itself: the iPhone's script (/raynlens.user.js, prototype/src/phone) sends that one alone.
// Once the accounts are on, a viewer without a paid plan gets the analyses without their figures (src/access.ts).
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { brotliCompress, brotliCompressSync, constants as zlib, gzipSync } from 'node:zlib';
import { adsOf } from '../../collector/src/ads.ts';
import { aqCalendarOf, aqCarsOf, aqPhotoOdd, aqRoomsOf } from '../../collector/src/alqaryah.ts';
import { cpCalendarOf, cpCarsOf } from '../../collector/src/copart.ts';
import { mhOnPageOf, type MhOnPage } from '../../collector/src/marhaba.ts';
import { plCarsOf, plId } from '../../collector/src/plc.ts';
import type { Snapshot, SnapshotLot } from '../../collector/src/view.ts';
import { packed, type PackedLots } from '../../prototype/src/lib/light.ts';
import { bodyOf, type AccountRoutes, type Reply } from './account-routes.ts';
import type { Access, PubChange } from './access.ts';
import type { Admin } from './admin.ts';
import type { Ads } from './ads.ts';
import { keyOf, type Change, type Feed, type FeedEvent } from './feed.ts';
import { blocksOf, type HallNow, type Halls } from './halls.ts';
import { addressOf, hourly } from './limits.ts';
import type { Looker } from './looker.ts';
import { isOld, older, siteFor } from './older.ts';
import type { Photos, SentHouse } from './photos.ts';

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
/** Tells the site the accounts and payments are real (lib/account.ts reads it). */
const ACCOUNTS_META = '<meta name="raynlens:accounts" content="on">';

/** A page of cars to estimate, at most: 150 cars with all their facts come to half of it. */
const ESTIMATE_BYTES = 200_000;
/** Requests an address may make in an hour: a visitor opens a page every few seconds, at most, and a page of PLC Auction or of
 *  Copart tells its bids as they move, every five seconds at most. */
const ESTIMATES_PER_HOUR = 1_200;
/** A photo the extension sends, at most: it makes them small (prototype src/extension/photos.ts). */
const PHOTO_BYTES = 200_000;
/** Photos an address may send in an hour: forty pages of thirty cars. */
const PHOTOS_PER_HOUR = 1_200;
/** What a live room shows, at most: a car on each of its few blocks, and the numbers of those to come. */
const HALL_BYTES = 30_000;
/** A house's calendar, at most: a hundred sales come to a third of it. */
const CALENDAR_BYTES = 30_000;
/** How often an address may say it in an hour: at each new car, at each bid, once a second at most, and twice a minute; some
 *  people share an address, and the five lanes of a sale of Copart are five pages. */
const HALLS_PER_HOUR = 20_000;
/** The numbers a page of Marhaba shows, at most (marhaba.ts mhOnPageOf), and how often an address may send some in an hour: a page asks again
 *  twice a minute while the site reads what is new on it. */
const MH_PAGE_BYTES = 8_000;
/** Photos the team asks for in an hour, at most, to check what was seen of a car: a house is asked for each (looker.ts). */
const CHECKS_PER_HOUR = 1_200;
/** A trial of other instructions: ten photos, as they are looked at, and the words. */
const TRIAL_BYTES = 5_000_000;
const MH_PAGES_PER_HOUR = 1_200;
/** The pages of Al Qaryah's cars told of in the log, from a start on, for how many of their photos they give. */
const PAGES_TOLD = 5;
/** A page of ads, at most: 60 of them, with the longest addresses, come to two thirds of it. */
const ADS_BYTES = 60_000;
/** Cars whose details a page asks for at once, at most (prototype/src/lib/details.ts), and the body that names them. */
const DETAILS_AT_ONCE = 40;
const DETAILS_BYTES = 2_000;
/** A car's key: its number at Emirates Auction, else its house's mark and its number there. */
const CAR_KEY = /^(?:(?:mh|aw|aq|pl|cp|gc)-)?\d{1,16}$/;
/** Requests for details an address may make in an hour: one per page opened, and one per car of a sale followed; many people
 *  may share an address. */
const DETAILS_PER_HOUR = 7_200;
/** Pages of ads an address may send in an hour: the extension's one button opens one every eight seconds on each of the two
 *  sites, next to those opened by hand; some people share an address. */
const ADS_PER_HOUR = 2_000;

/** Times an address may ask in an hour whether a code is the team's: typed, and again as the panel opens. */
const TRIES_PER_HOUR = 120;
/** A wrong code is answered this much later, so that codes cannot be tried quickly. */
const WRONG_MS = 800;

const HEARTBEAT_MS = 20_000;
const STATUS_MS = 30_000;
/** A follower that reads slower than the changes come is let go past this much waiting text: its browser reconnects. */
const MAX_BUFFERED = 1_000_000;
/** What a browser that comes back catches up on, in characters, at most: past this, reading the lots again weighs less, light for the site or whole
 *  for the extension. All of it waits at once, so less than MAX_BUFFERED: let go, the browser would come back for the same, without end. */
const MAX_CAUGHT_UP = { light: 200_000, whole: 800_000 };

export interface WebOptions {
  /** The access code the data ask for; empty, they are open. */
  key?: string;
  /** The team's code, without which nothing that feeds the site is taken, and until when the access code is still enough (config.ts). */
  devKey?: string;
  devFrom?: number;
  feed: Feed;
  photos: Photos;
  /** Where the sales in the hall stand. */
  halls?: Halls | null;
  /** The ads the extension reads. */
  ads?: Ads | null;
  /** Who looks at the photos of the cars; null without a key for Claude. */
  looker?: (Pick<Looker, 'seen' | 'photo'> & Partial<Pick<Looker, 'tried'>>) | null;
  /** What a page of Marhaba shows (engine.ts marhabaSeen): what of it is new here, which is read at once. */
  marhaba?: ((shown: MhOnPage) => MhOnPage & { reading: boolean; readAt: string | null }) | null;
  /** The built site. */
  siteDir: string;
  /** Where the collection stands, for /api/status and the followers. */
  status: () => Record<string, unknown>;
  /** The move to a new server: with ADMIN_KEY only. */
  admin?: Admin | null;
  /** The accounts, once on: who asks, and what of the analyses they may see. */
  accounts?: { routes: AccountRoutes; access: Access } | null;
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

/** A file of the site made as small as it goes: a second of work for the largest, done once, beside the answers, which take the
 *  quick version meanwhile. */
function squeeze(p: Packed): void {
  brotliCompress(p.raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11, [zlib.BROTLI_PARAM_SIZE_HINT]: p.raw.length } }, (err, best) => {
    if (!err) p.br = best;
  });
}

/** The browser extension reads the data from its own pages, and the iPhone's script from those of the Safari app that runs it: let them,
 *  and no other site. */
const OUR_ORIGINS = [/^chrome-extension:\/\/[a-p]{32}$/, /^safari-web-extension:\/\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i];
function corsFor(req: IncomingMessage): Record<string, string> {
  const origin = req.headers.origin;
  return typeof origin === 'string' && OUR_ORIGINS.some((o) => o.test(origin)) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
}

/** The iPhone's script, a file of the site (prototype/scripts/build-phone.mjs), and the address that stands for the site's in it. */
const PHONE_SCRIPT = '/raynlens.user.js';
const STAND_IN = 'raynlens.invalid';
/** The site's address, as this request found it; null when it names no site. */
function siteAt(req: IncomingMessage): URL | null {
  const host = req.headers.host ?? '';
  if (!/^[a-z\d](?:[a-z\d.-]{0,250}[a-z\d])?(?::\d{1,5})?$/i.test(host)) return null;
  try {
    return new URL(`${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`);
  } catch {
    return null;
  }
}

/** The cookie that keeps the access code in the site's browser, sent with its /api/ requests only. */
const KEY_COOKIE = 'raynlens_key';
/** A code as typed: spaces and case do not count. */
const codeOf = (s: string) => s.replace(/\s+/g, '').toUpperCase();
const digest = (s: string) => createHash('sha256').update(codeOf(s)).digest();
/** Whether two codes are the same, in the same time whatever they hold. */
const sameCode = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** The code a request carries: header, address or cookie. */
function codesOf(req: IncomingMessage, url: URL): string[] {
  const header = req.headers['x-raynlens-key'];
  const cookie = /(?:^|;\s*)raynlens_key=([^;]*)/.exec(String(req.headers.cookie ?? ''))?.[1];
  let fromCookie: string | null = null;
  try {
    fromCookie = cookie ? decodeURIComponent(cookie) : null;
  } catch {
    fromCookie = null;
  }
  return [typeof header === 'string' ? header : null, url.searchParams.get('key'), fromCookie].filter((c): c is string => !!c);
}

/** The team's code a request carries: NO_TEAM from an extension without it, null from one that came before that code. */
const teamCodeOf = (req: IncomingMessage): string | null => {
  const header = req.headers['x-raynlens-dev'];
  return typeof header === 'string' && header ? header : null;
};
const NO_TEAM = 'no';
const late = () => new Promise((ok) => setTimeout(ok, WRONG_MS));

/** A change as the site gets it: its lots light. */
type LightChange = Omit<Extract<Change, { type: 'lots' }>, 'lots'> & { lots: PackedLots };

/** The data as the site first reads them (prototype/src/lib/light.ts, LightSnapshot). */
const lighten = ({ lots, repairPrices, ...rest }: Snapshot) => ({ ...rest, lots: packed(lots) });

/** A change as a server-sent event. */
const eventText = (e: { id: string; change: Change | PubChange | LightChange }) => {
  const { type, ...data } = e.change;
  return `id: ${e.id}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
};

export function createWeb(o: WebOptions) {
  const site = resolve(o.siteDir);
  const key = o.key ?? '';
  /** Whether a request may have the data. */
  const opened = (req: IncomingMessage, url: URL) => !key || codesOf(req, url).some((c) => sameCode(c, key));
  /** The team's code; the access code while there is none. Without either, nothing that feeds the site is taken. */
  const teamKey = o.devKey || key;
  /** Whether a request comes from the team. */
  async function ofTeam(req: IncomingMessage): Promise<boolean> {
    const given = teamCodeOf(req);
    if (given === null) return key !== '' && (!o.devKey || Date.now() < (o.devFrom ?? 0));
    if (teamKey && sameCode(given, teamKey)) return true;
    if (given !== NO_TEAM) await late();
    return false;
  }
  /** Why a request without the access code may not have the data; null when it may: the team's code opens them too. Tries are counted. */
  async function shutTo(req: IncomingMessage): Promise<401 | 429 | null> {
    const given = teamCodeOf(req);
    if (given === null || given === NO_TEAM) return 401;
    if (sameCode(given, teamKey)) return null;
    if (!mayTry(addressOf(req))) return 429;
    await late();
    return 401;
  }
  const acc = o.accounts ?? null;
  /** The lots as each kind of viewer gets them: all of them with their figures, or without; whole for the extension, or light
   *  for the site. */
  const lotsPacks = new Map<string, Packed>();
  /** The changes with their lots light, once for all who follow. */
  const lightChanges = new WeakMap<Change | PubChange, LightChange>();
  const files = new Map<string, Packed & { mtime: number; type: string }>();
  const followers = new Set<ServerResponse>();
  const mayEstimate = hourly(ESTIMATES_PER_HOUR);
  const mayPicture = hourly(PHOTOS_PER_HOUR);
  const mayTell = hourly(HALLS_PER_HOUR);
  const mayAdvertise = hourly(ADS_PER_HOUR);
  const mayShow = hourly(MH_PAGES_PER_HOUR);
  const mayDetail = hourly(DETAILS_PER_HOUR);
  const mayTry = hourly(TRIES_PER_HOUR);
  const mayCheck = hourly(CHECKS_PER_HOUR);
  /** The shapes of the photo addresses not taken, told in the log already. */
  const odds = new Set<string>();
  /** And how many pages of Al Qaryah's cars were told of there, for the photos they give. */
  let pagesTold = 0;

  function send(req: IncomingMessage, res: ServerResponse, status: number, headers: Record<string, string>, body: Buffer | string = '') {
    const buf = typeof body === 'string' ? Buffer.from(body) : body;
    res.writeHead(status, { ...SAFE, 'Content-Length': String(buf.length), ...headers });
    res.end(req.method === 'HEAD' ? undefined : buf);
  }

  const json = (req: IncomingMessage, res: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}) =>
    send(req, res, status, { 'Content-Type': TYPES['.json']!, 'Cache-Control': 'no-store', ...corsFor(req), ...headers }, JSON.stringify(data));

  /** The same, compressed. */
  function smallJson(req: IncomingMessage, res: ServerResponse, data: unknown) {
    const { body, encoding } = encoded({ key: '', raw: Buffer.from(JSON.stringify(data)) }, String(req.headers['accept-encoding'] ?? ''));
    const headers = { 'Content-Type': TYPES['.json']!, 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...(encoding ? { 'Content-Encoding': encoding } : {}) };
    send(req, res, 200, headers, body);
  }

  /** The lots for this request: every one with its figures without accounts or with a paid plan, else without them. */
  function packFor(req: IncomingMessage, url: URL): { name: string; pack: Packed } {
    const kind = !acc ? 'all' : acc.routes.viewerOf(req, url).full ? 'full' : 'locked';
    const made = kind === 'all' ? { key: o.feed.cursor, snap: null } : kind === 'full' ? acc!.access.full() : acc!.access.locked();
    const light = url.searchParams.has('light');
    const was = siteFor(url.search);
    const name = `${was?.name ?? ''}${kind === 'all' ? '' : `${kind}-`}${light ? 'light-' : ''}`;
    let pack = lotsPacks.get(name);
    if (pack?.key !== made.key) {
      const now = made.snap ?? o.feed.snapshot();
      const snap = was ? { ...now, lots: was.of(now.lots) } : now;
      pack = { key: made.key, raw: Buffer.from(JSON.stringify(light ? lighten(snap) : snap)) };
      lotsPacks.set(name, pack);
    }
    return { name, pack };
  }

  function lots(req: IncomingMessage, res: ServerResponse, url: URL) {
    const { name, pack } = packFor(req, url);
    const etag = `"${name}${pack.key}"`;
    // With accounts, the answer depends on who asks: no cache shares it. The extension shows the browser's copy of it while
    // the server does not answer (prototype/src/lib/snapshot.ts): never another account's.
    const base = {
      ...corsFor(req),
      ETag: etag,
      'Cache-Control': acc ? 'private, no-cache' : 'no-cache',
      Vary: `Accept-Encoding, Origin${acc ? ', Cookie, Authorization' : ''}`,
    };
    if (req.headers['if-none-match'] === etag) return send(req, res, 304, base);
    const { body, encoding } = encoded(pack, String(req.headers['accept-encoding'] ?? ''));
    send(req, res, 200, { ...base, 'Content-Type': TYPES['.json']!, ...(encoding ? { 'Content-Encoding': encoding } : {}) }, body);
  }

  /**
   * A few cars whole, for a page of the site that shows their details: those the sale still has, as this viewer may see them.
   * Which ones is written nowhere.
   */
  async function details(req: IncomingMessage, res: ServerResponse, url: URL) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!mayDetail(addressOf(req))) return no(429, 'wait');
    const body = Number(req.headers['content-length'] ?? 0) > DETAILS_BYTES ? null : await bodyOf(req, DETAILS_BYTES);
    if (!body) return no(413, 'too_large');
    let ids: unknown = null;
    try {
      ids = (JSON.parse(body.toString('utf8')) as { ids?: unknown } | null)?.ids;
    } catch {
      // Not JSON: no cars.
    }
    if (!Array.isArray(ids) || ids.length > DETAILS_AT_ONCE || !ids.every((id): id is string => typeof id === 'string' && CAR_KEY.test(id))) {
      return json(req, res, 400, { error: 'body' });
    }
    const found = ids.flatMap((id) => o.feed.whole(id) ?? []);
    const viewer = acc?.routes.viewerOf(req, url);
    const seen = !viewer || viewer.full ? found : acc!.access.seen(found, viewer.open);
    smallJson(req, res, { lots: isOld(url.search) ? seen.map(older) : seen });
  }

  /**
   * The cars the extension read on a page of Al Qaryah (collector alqaryah.ts), or of PLC Auction (plc.ts) or Copart (copart.ts)
   * when the request says so (`house: 'pl'`, `'cp'`), as the lots of /api/lots: with their figures, or without for a viewer who
   * has no paid plan. The answer says which of them the site has (`site`). The cars the team sends are kept, and join the site's
   * (feed.estimate, estimatePl, estimateCp), and the answer says too which of them it has a photo of (`photos`), or lacks one of
   * (`wants`, PLC Auction's and Copart's: the extension then sends it, photoSent). From anyone else, nothing is kept. Asked to be
   * brief (?brief: the iPhone's script, which shows no figures), it gives the cars by their numbers, and says which sale has no date yet.
   * Neither is written in the log, but the shape of a photo's address the site does not know (aqPhotoOdd), once.
   */
  async function estimate(req: IncomingMessage, res: ServerResponse, url: URL) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!mayEstimate(addressOf(req))) return no(429, 'wait');
    if (Number(req.headers['content-length'] ?? 0) > ESTIMATE_BYTES) return no(413, 'too_large');
    const body = await bodyOf(req, ESTIMATE_BYTES);
    if (!body) return json(req, res, 413, { error: 'too_large' });
    let data: unknown = null;
    try {
      data = JSON.parse(body.toString('utf8'));
    } catch {
      // Not JSON: no cars.
    }
    const kept = await ofTeam(req);
    const whole = !acc || acc.routes.viewerOf(req, url).full;
    const allowed = (found: SnapshotLot[]) => (whole ? found : found.map((l) => acc.access.estimated(l)));
    const shown = (found: SnapshotLot[]) => (isOld(url.search) ? allowed(found).map(older) : allowed(found));
    const brief = url.searchParams.has('brief');
    const told = (found: SnapshotLot[]) => ({
      lots: brief ? found.map(({ id, ref, sale }) => ({ id, ...(ref ? { ref } : {}), ...(sale?.undated ? { undated: true } : {}) })) : shown(found),
      site: found.filter((l) => o.feed.lot(keyOf(l))).map((l) => l.id),
    });
    const house = (data as { house?: unknown } | null)?.house;
    if (house === 'pl') {
      const cars = plCarsOf(data);
      if (!cars) return json(req, res, 400, { error: 'body' });
      return json(req, res, 200, { ...told(o.feed.estimatePl(cars, kept)), ...(kept ? { wants: o.feed.unpictured('pl', cars.map(plId)) } : {}) });
    }
    if (house === 'cp') {
      const cars = cpCarsOf(data);
      if (!cars) return json(req, res, 400, { error: 'body' });
      const found = told(o.feed.estimateCp(cars, kept));
      // Its lists show small photos: a car's own page gives a larger one.
      const larger = cars.filter((c) => c.page && o.photos.small('cp', c.lot)).map((c) => c.lot);
      return json(req, res, 200, { ...found, ...(kept ? { wants: [...o.feed.unpictured('cp', cars.map((c) => c.lot)), ...larger] } : {}) });
    }
    const read = aqCarsOf(data);
    if (!read) return json(req, res, 400, { error: 'body' });
    const odd = aqPhotoOdd(data);
    if (odd && !odds.has(odd) && odds.size < 20) {
      odds.add(odd);
      o.log(`web: a photo address of Al Qaryah that is not taken: ${odd}`);
    }
    // A car's own page may name all its photos, or the first one only: the first pages read tell.
    const page = kept && pagesTold < PAGES_TOLD ? read.find((c) => c.views && c.photos > 1) : undefined;
    if (page) {
      pagesTold += 1;
      o.log(`web: the page of a car of Al Qaryah gives ${page.views!.length} of its ${page.photos} photos`);
    }
    const { cars, room } = o.feed.dated(read);
    const lots = o.feed.estimate(cars, kept);
    if (kept && room) o.halls?.roomed([room]);
    // The cards of the list of a sale, the only ones to say each car's lane: it shows the cars still to come. Not the car whose own
    // page this is, which comes first: it may have had its turn. The others come with what is known from theirs. Nor those whose sale is not known:
    // the house gives out lists of days before, with some of the same cars.
    if (kept) o.halls?.listed(cars.flatMap((c, i) => (c.sale && c.run !== null && c.lane !== null && !c.room && (i > 0 || c.damage === null) ? [c.lot] : [])));
    json(req, res, 200, { ...told(lots), ...(kept ? { photos: o.feed.pictured(cars.map((c) => c.lot)) } : {}) });
  }

  /**
   * The photo of a car of PLC Auction or of Copart, as the extension sends it: a small copy of the one the page of its visitor
   * shows. For a car the site shows without one; kept at the site's shape, as any other.
   */
  async function photoSent(req: IncomingMessage, res: ServerResponse, car: string) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    const house = /^(pl|cp)-\d{1,16}$/.exec(car)?.[1] as SentHouse | undefined;
    const lot = teamKey && house ? o.feed.lot(car) : undefined;
    if (!house || !lot) return no(404, 'not_found');
    if (!mayPicture(addressOf(req))) return no(429, 'wait');
    if (Number(req.headers['content-length'] ?? 0) > PHOTO_BYTES) return no(413, 'too_large');
    const body = await bodyOf(req, PHOTO_BYTES);
    if (!body) return json(req, res, 413, { error: 'too_large' });
    if (!o.photos.keepSent(house, lot.id, body)) return json(req, res, 415, { error: 'photo' });
    o.feed.photoKept(house, lot.id);
    json(req, res, 200, { kept: true });
  }

  /**
   * The car on the block of a live sale, in the hall or online alone (Copart), the highest bid on it and the light, from the extension of
   * someone of the team who has its live room open: they are shown to everyone.
   */
  async function hallSaid(req: IncomingMessage, res: ServerResponse) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!teamKey || !o.halls) return no(404, 'not_found');
    if (!mayTell(addressOf(req))) return no(429, 'wait');
    const body = Number(req.headers['content-length'] ?? 0) > HALL_BYTES ? null : await bodyOf(req, HALL_BYTES);
    if (!body) return no(413, 'too_large');
    let said: ReturnType<typeof blocksOf> = null;
    try {
      said = blocksOf(JSON.parse(body.toString('utf8')));
    } catch {
      // Not JSON: nothing said.
    }
    if (!said) return json(req, res, 400, { error: 'body' });
    if (said.ended) return json(req, res, 200, { taken: o.halls.finished(said.house, said.page, said.ended, said.room) });
    const halls = o.halls.report(said.house, said.blocks, said.page, said.room);
    json(req, res, 200, { taken: halls.filter((h) => h !== null).length, halls });
  }

  /** The sales in the hall to come and under way, with the number of its live room for one of Al Qaryah whose number is known; and Copart's,
   *  with the lanes known of the one under way (halls.ts lanesKnown). */
  function hallSales(req: IncomingMessage, res: ServerResponse) {
    const rooms = o.halls?.rooms() ?? {};
    const sales = o.feed.hallSales().map((s) => {
      if (s.house === 'cp') return { ...s, ...o.halls?.lanesKnown(s.id) };
      // At Marhaba, one address leads to all those that are open.
      const room = s.house === 'aq' ? rooms[`aq-${s.id}`] : undefined;
      return room === undefined ? s : { ...s, room };
    });
    json(req, res, 200, { sales });
  }

  /**
   * The calendar of Al Qaryah or of Copart, as the extension of someone of the team who has it open reads it: the sales it announces, their
   * day, their hour and their yard; or the numbers of the live rooms of Al Qaryah's sales, as a list of its cars gives them. Everyone sees
   * them.
   */
  async function calendarSaid(req: IncomingMessage, res: ServerResponse) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!teamKey) return no(404, 'not_found');
    if (!mayTell(addressOf(req))) return no(429, 'wait');
    const body = Number(req.headers['content-length'] ?? 0) > CALENDAR_BYTES ? null : await bodyOf(req, CALENDAR_BYTES);
    if (!body) return no(413, 'too_large');
    let said: ReturnType<typeof aqCalendarOf> = null;
    let cp: ReturnType<typeof cpCalendarOf> = null;
    let rooms: ReturnType<typeof aqRoomsOf> = null;
    try {
      const data: unknown = JSON.parse(body.toString('utf8'));
      cp = cpCalendarOf(data);
      said = cp ? null : aqCalendarOf(data);
      rooms = cp || said ? null : aqRoomsOf(data);
    } catch {
      // Not JSON: nothing said.
    }
    if (cp) o.feed.announceCp(cp);
    else if (said) o.feed.announce(said);
    else if (rooms) o.halls?.roomed(rooms);
    else return json(req, res, 400, { error: 'body' });
    json(req, res, 200, { kept: (cp ?? said)?.sales.length ?? rooms!.length });
  }

  /**
   * The last bids seen in the halls (halls.ts, bids), for the box the extension lays on a car's own page, which asks again as
   * long as that car's sale goes on. The same answer to all: which car the page is of is not said here. The amounts alone,
   * which every plan sees.
   */
  const hallBids = (req: IncomingMessage, res: ServerResponse) => json(req, res, 200, { cars: o.halls?.bids() ?? {} });

  /**
   * The cars about to come up in the halls (halls.ts, ahead), for the alert the extension gives of those its reader follows, and when
   * the next sale starts (null: none announced), to ask again then. The same answer to all: which cars they follow is not said here.
   * The max bids go to those whose plan shows them.
   */
  function passing(req: IncomingMessage, res: ServerResponse, url: URL) {
    const halls = o.halls?.ahead() ?? [];
    const full = !acc || acc.routes.viewerOf(req, url).full;
    const next = o.feed.hallSales().find((s) => Date.parse(s.at) > Date.now())?.at ?? null;
    smallJson(req, res, { halls: full ? halls : halls.map((h) => ({ ...h, soon: h.soon.map(({ max: _, about: _a, ...c }) => c) })), next });
  }

  /**
   * The ads of the page of dubizzle or YallaMotor that someone of the team has open: every car of the sale is valued with them.
   * The answer says how many can serve (`taken`), and how many of these are new here, or ask another price (`fresh`).
   */
  async function adsSent(req: IncomingMessage, res: ServerResponse) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!teamKey || !o.ads) return no(404, 'not_found');
    if (!mayAdvertise(addressOf(req))) return no(429, 'wait');
    const body = Number(req.headers['content-length'] ?? 0) > ADS_BYTES ? null : await bodyOf(req, ADS_BYTES);
    if (!body) return no(413, 'too_large');
    let ads: ReturnType<typeof adsOf> = null;
    try {
      ads = adsOf(JSON.parse(body.toString('utf8')));
    } catch {
      // Not JSON: no ads.
    }
    if (!ads) return json(req, res, 400, { error: 'body' });
    json(req, res, 200, { taken: ads.length, fresh: o.ads.take(ads) });
  }

  /**
   * What a page of Marhaba shows, which someone of the team has open: how many of its cars the site has, its sales to come there, and what of
   * it is new to the site, which reads it at once.
   */
  async function marhabaShown(req: IncomingMessage, res: ServerResponse) {
    const no = (status: number, error: string) => {
      req.resume();
      return json(req, res, status, { error });
    };
    if (!teamKey || !o.marhaba) return no(404, 'not_found');
    if (!mayShow(addressOf(req))) return no(429, 'wait');
    const body = Number(req.headers['content-length'] ?? 0) > MH_PAGE_BYTES ? null : await bodyOf(req, MH_PAGE_BYTES);
    if (!body) return no(413, 'too_large');
    let shown: MhOnPage | null = null;
    try {
      shown = mhOnPageOf(JSON.parse(body.toString('utf8')));
    } catch {
      // Not JSON: nothing shown.
    }
    if (!shown) return json(req, res, 400, { error: 'body' });
    const { cars, sales, reading, readAt } = o.marhaba(shown);
    json(req, res, 200, { ...o.feed.marhabaOn(shown), news: { cars: cars.length, sales: sales.length }, reading, readAt });
  }

  /** Whether the code typed in the extension is the team's: it then shows what feeds the site. */
  async function developer(req: IncomingMessage, res: ServerResponse) {
    if (!teamKey) return json(req, res, 404, { error: 'not_found' });
    if (!mayTry(addressOf(req))) return json(req, res, 429, { error: 'wait' });
    const right = teamCodeOf(req) !== null && (await ofTeam(req));
    json(req, res, right ? 200 : 403, right ? { ok: true } : { error: 'dev' });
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
      if (!res.writableEnded) res.write(text);
    };
    const status = () => write(`event: status\ndata: ${JSON.stringify(o.status())}\n\n`);
    const was = siteFor(url.search);
    // Where the sales in the hall stand, the numbers of their rooms, and the sales whose hour has come but whose room is not open: all of
    // them each time, first of all to who just came.
    const halls = (now: HallNow[]) => {
      const shut = o.halls!.shut();
      write(`event: halls\ndata: ${JSON.stringify({ halls: was ? was.halls(now) : now, rooms: o.halls!.rooms(), ...(shut.length > 0 && { shut }) })}\n\n`);
    };
    // Who follows: with accounts, a viewer without a paid plan gets the changes without the figures (src/access.ts).
    let viewer = acc ? acc.routes.viewerOf(req, url) : null;
    const locked = () => acc !== null && viewer !== null && !viewer.full;
    let teased = '';
    /** The totals of the counters, when they moved: a viewer without the figures cannot add them up. */
    const tease = () => {
      if (!locked()) return;
      const text = JSON.stringify(acc!.access.teaser());
      if (text === teased) return;
      teased = text;
      write(`event: teaser\ndata: ${text}\n\n`);
    };
    const light = url.searchParams.has('light');
    const lightChange = (change: Change | PubChange) => {
      if (change.type !== 'lots') return change;
      const c = was ? { ...change, lots: was.of(change.lots) } : change;
      if (!light) return c;
      let made = lightChanges.get(c);
      if (!made) lightChanges.set(c, (made = { ...c, lots: packed(c.lots) }));
      return made;
    };
    const textOf = (e: FeedEvent): string => {
      if (!locked()) return eventText({ id: e.id, change: lightChange(e.change) });
      // The free analysis may have been chosen since the connection opened: its car goes whole, whenever it changes.
      const open = e.change.type === 'lots' ? acc!.routes.viewerOf(req, url).open : viewer!.open;
      return eventText({ id: e.id, change: lightChange(acc!.access.change(e, open)) });
    };
    /** The changes it missed; null when they are so many that the lots are to be read again. */
    const caughtUp = (missed: FeedEvent[]): string | null => {
      let text = '';
      for (const e of missed) {
        text += textOf(e);
        if (text.length > MAX_CAUGHT_UP[light ? 'light' : 'whole']) return null;
      }
      return text;
    };
    write('retry: 3000\n\n');
    // Catch up from where the browser stands: the cursor it was given with the lots, or the last event it saw.
    const cursor = String(req.headers['last-event-id'] ?? url.searchParams.get('since') ?? '');
    const missed = cursor ? o.feed.after(cursor) : null;
    write((missed && caughtUp(missed)) ?? eventText({ id: o.feed.cursor, change: { type: 'reload' } }));
    if (o.halls) halls(o.halls.now());
    status();
    tease();
    const unsubscribe = o.feed.subscribe((e) => {
      write(textOf(e));
      tease();
    });
    const leaveHalls = o.halls?.subscribe(halls);
    const beat = setInterval(() => write(': still here\n\n'), HEARTBEAT_MS);
    const tell = setInterval(() => {
      status();
      if (!acc || !viewer) return;
      const now = acc.routes.viewerOf(req, url);
      if (now.full !== viewer.full || now.account?.id !== viewer.account?.id) {
        // What the viewer may see changed (paid, a pass over, logged out): the lots are read again, then a new connection.
        write(eventText({ id: o.feed.cursor, change: { type: 'reload' } }));
        res.end();
        return;
      }
      viewer = now;
      tease();
    }, STATUS_MS);
    const done = () => {
      unsubscribe();
      leaveHalls?.();
      clearInterval(beat);
      clearInterval(tell);
      followers.delete(res);
    };
    res.on('close', done);
    res.on('error', done);
  }

  /**
   * The code typed in the site (/?key=…): right, the browser keeps it in a cookie for a year and goes back to the site;
   * wrong, it goes back too, told so (?wrong=1), a little later so that codes cannot be tried quickly.
   */
  async function enter(req: IncomingMessage, res: ServerResponse, url: URL) {
    const given = url.searchParams.get('key') ?? '';
    const https = req.headers['x-forwarded-proto'] === 'https';
    if (given && sameCode(given, key)) {
      const cookie = `${KEY_COOKIE}=${encodeURIComponent(codeOf(key))}; Path=/api; Max-Age=31536000; HttpOnly; SameSite=Strict${https ? '; Secure' : ''}`;
      return send(req, res, 303, { Location: '/', 'Set-Cookie': cookie, 'Cache-Control': 'no-store', 'Content-Type': TYPES['.txt']! });
    }
    await late();
    send(req, res, 303, { Location: '/?wrong=1', 'Cache-Control': 'no-store', 'Content-Type': TYPES['.txt']! });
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
      if (rel === '/index.html') raw = Buffer.from(raw.toString('utf8').replace('</head>', `${LIVE_META}\n${acc ? `${ACCOUNTS_META}\n` : ''}</head>`));
      f = { key: path, raw, mtime: info.mtimeMs, type };
      files.set(path, f);
      if (TEXT.test(type) && raw.length > 1024) squeeze(f);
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

  /** What the photos of a car showed, and how many there are, by its key; `<key>/<n>`: one of them, as it is looked at, from 0 on. For the team, to
   *  check what was seen (looker.ts). */
  async function seenOf(req: IncomingMessage, res: ServerResponse, path: string) {
    const [, car, n] = /^((?:[a-z]{2}-)?\d{1,16})(?:\/(\d{1,2}))?$/.exec(path) ?? [];
    if (car && n && !mayCheck(addressOf(req))) return json(req, res, 429, { error: 'wait' });
    const said = car && !n ? o.looker?.seen(car) : null;
    if (said) return json(req, res, 200, said);
    const data = car && n ? await o.looker?.photo(car, Number(n)) : null;
    if (!data) return json(req, res, 404, { error: 'not_found' });
    send(req, res, 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' }, Buffer.from(data));
  }

  /** Photos looked at with other instructions than today's, for the team to tune them (looker.ts). */
  async function triedEyes(req: IncomingMessage, res: ServerResponse) {
    const body = Number(req.headers['content-length'] ?? 0) > TRIAL_BYTES || !mayCheck(addressOf(req)) ? null : await bodyOf(req, TRIAL_BYTES);
    if (!body) return req.resume(), json(req, res, 413, { error: 'too_large' });
    const { photos, asked, answer, effort = 'low', model = 'quick' } = JSON.parse(body.toString('utf8')) as Record<string, unknown>;
    if (!Array.isArray(photos) || !photos.length || photos.length > 10 || typeof asked !== 'string' || !answer || !['low', 'medium', 'high'].includes(String(effort))) return json(req, res, 400, { error: 'body' });
    try {
      const look = await o.looker?.tried?.(photos.map((p) => Buffer.from(String(p), 'base64')), { asked, answer: answer as Record<string, unknown>, effort: effort as 'low', model: model === 'sharp' ? 'sharp' : 'quick' });
      json(req, res, look ? 200 : 429, look ?? { error: 'wait' });
    } catch (err) {
      json(req, res, 502, { error: err instanceof Error ? err.message.slice(0, 300) : 'no reason given' });
    }
  }

  /** The iPhone's script, with the address of this very site in it: where it sends what it reads, and where its new versions come from. */
  async function phoneScript(req: IncomingMessage, res: ServerResponse) {
    const at = siteAt(req);
    const text = at && (await readFile(resolve(site, `.${PHONE_SCRIPT}`), 'utf8').catch(() => null));
    if (!at || !text) return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    const raw = Buffer.from(text.replaceAll(`https://${STAND_IN}`, at.origin).replaceAll(STAND_IN, at.hostname));
    const { body, encoding } = encoded({ key: '', raw }, String(req.headers['accept-encoding'] ?? ''));
    const headers = { 'Content-Type': TYPES['.js']!, 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...(encoding ? { 'Content-Encoding': encoding } : {}) };
    send(req, res, 200, headers, body);
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://raynlens.local');
    if (url.pathname.startsWith('/admin/')) {
      if (o.admin) return o.admin(req, res, url);
      req.resume();
      return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    }
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return send(req, res, 204, {
        ...corsFor(req),
        'Access-Control-Allow-Methods': 'GET, HEAD, POST',
        'Access-Control-Allow-Headers': `Last-Event-ID, If-None-Match, X-Raynlens-Key, X-Raynlens-Dev, Content-Type${acc ? ', Authorization' : ''}`,
        'Access-Control-Max-Age': '86400',
      });
    }
    const p = url.pathname;
    const estimating = req.method === 'POST' && p === '/api/estimate';
    const picturing = req.method === 'POST' && p.startsWith('/api/photo/');
    const telling = req.method === 'POST' && p === '/api/hall';
    const advertising = req.method === 'POST' && p === '/api/listings';
    const announcing = req.method === 'POST' && p === '/api/sales';
    const showing = req.method === 'POST' && p === '/api/marhaba';
    const detailing = req.method === 'POST' && p === '/api/details';
    const trying = req.method === 'POST' && p === '/api/eyes/try' && Boolean(teamKey);
    const posting = acc !== null && req.method === 'POST' && p.startsWith('/api/');
    if (req.method !== 'GET' && req.method !== 'HEAD' && !posting && !estimating && !picturing && !telling && !advertising && !announcing && !showing && !detailing && !trying) {
      req.resume();
      return send(req, res, 405, { Allow: 'GET, HEAD', 'Content-Type': TYPES['.txt']! }, 'Only GET and HEAD.\n');
    }
    if (p === '/health') return send(req, res, 200, { 'Content-Type': TYPES['.txt']!, 'Cache-Control': 'no-store' }, 'ok\n');
    // Stripe's notices, and the buyer Stripe sends back (from another site: the code's cookie stays behind), come without it.
    const fromStripe = acc !== null && (p === '/api/stripe/webhook' || p === '/api/pay/done');
    const shut = p.startsWith('/api/') && !fromStripe && !opened(req, url) ? await shutTo(req) : null;
    if (shut) {
      req.resume();
      return json(req, res, shut, { error: shut === 429 ? 'wait' : 'key' });
    }
    // What feeds the site, and the check of what was seen of its cars: from the team only.
    if (teamKey && (picturing || telling || advertising || announcing || showing || p === '/api/wanted' || p.startsWith('/api/eyes/')) && !(await ofTeam(req))) {
      req.resume();
      return json(req, res, 403, { error: 'dev' });
    }
    if (estimating) return estimate(req, res, url);
    if (picturing) return photoSent(req, res, p.slice('/api/photo/'.length));
    if (telling) return hallSaid(req, res);
    if (advertising) return adsSent(req, res);
    if (announcing) return calendarSaid(req, res);
    if (showing) return marhabaShown(req, res);
    if (detailing) return details(req, res, url);
    if (trying) return triedEyes(req, res);
    if (key && (p === '/' || p === '/index.html') && url.searchParams.has('key')) return enter(req, res, url);
    // The site's own copy of the data, if it has one, would give them without the code.
    if (key && p.startsWith('/data/')) return send(req, res, 404, { 'Content-Type': TYPES['.txt']! }, 'Not found.\n');
    if (acc && p.startsWith('/api/')) {
      const reply: Reply = {
        json: (status, data, headers) => json(req, res, status, data, headers),
        redirect: (location, headers) =>
          send(req, res, 303, { Location: location, 'Cache-Control': 'no-store', 'Content-Type': TYPES['.txt']!, ...headers }),
      };
      if (await acc.routes.handle(req, url, reply)) return;
      if (posting) {
        req.resume();
        return json(req, res, 404, { error: 'not_found' });
      }
    }
    if (p === '/api/lots') return lots(req, res, url);
    if (p === '/api/live') return live(req, res, url);
    if (p === '/api/hall') return hallBids(req, res);
    if (p === '/api/passing') return passing(req, res, url);
    if (p === '/api/sales') return hallSales(req, res);
    if (p === '/api/wanted') return json(req, res, 200, o.feed.wanted());
    if (p === '/api/developer') return developer(req, res);
    if (p.startsWith('/api/eyes/')) return seenOf(req, res, p.slice('/api/eyes/'.length));
    if (p === '/api/repair-prices' && !isOld(url.search)) return smallJson(req, res, o.feed.snapshot().repairPrices);
    if (p === '/api/status') return json(req, res, 200, o.status());
    if (p.startsWith('/api/')) return json(req, res, 404, { error: 'not_found' });
    if (p.startsWith('/photos/lot/')) return photo(req, res, p.slice('/photos/lot/'.length));
    if (p === PHONE_SCRIPT) return phoneScript(req, res);
    return file(req, res, p);
  }

  const server: Server = createServer((req, res) => {
    handle(req, res).catch((err: unknown) => {
      // The address without its query, which may hold the access code.
      o.log(`web: ${req.method} ${(req.url ?? '').split('?')[0]}: ${(err as Error).message}`);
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
