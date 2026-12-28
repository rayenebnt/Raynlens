// The collected data: from the Raynlens server when it serves the page (it then adds a raynlens:api meta to it), else
// from the file the collector's `npm run snapshot` writes beside the prototype (public/data/lots.json). Their shape is in
// lib/lot.ts. The page reads them once, before the app starts; lib/live.ts then follows the changes. The site takes the
// server's lots light (lib/light.ts), and the details of a car when it shows them (lib/details.ts); the extension, whole.

import { isKept } from './late';
import type { LightSnapshot } from './light';
import { HOUSES_PARAM, type Snapshot } from './lot';
import { REPAIRS_PARAM } from './repair-ops';

export * from './lot';

let loaded: Snapshot | LightSnapshot | null = null;

/** The server the browser extension was built for (src/env.d.ts), or ''. */
export const EXTENSION_SERVER = typeof __RAYNLENS_SERVER__ === 'string' ? __RAYNLENS_SERVER__ : '';
/** That server's access code, which the extension sends (src/env.d.ts), or ''. */
export const EXTENSION_KEY = EXTENSION_SERVER && typeof __RAYNLENS_KEY__ === 'string' ? __RAYNLENS_KEY__ : '';
/**
 * The Raynlens site, for what the extension does not show (plans, account, method; a car's page, from a notification): the
 * server's, when the extension was built for one (its access code opens it while the site asks for one), else the prototype's
 * address. `page`: '#…'. Never written in a page of another site, which could read the code there.
 */
export const raynlensAt = (page = '') =>
  (EXTENSION_SERVER
    ? `${EXTENSION_SERVER}${EXTENSION_KEY ? `?key=${encodeURIComponent(EXTENSION_KEY)}` : ''}`
    : 'https://claude.ai/artifact/WWgLXVmk4C91HT4uNRfqnr') + page;

/**
 * The extension's session with its account: a token the server gives it at log-in (lib/account.ts), or ''. The site's
 * session is in a cookie only the server reads.
 */
let session = '';
let keepSession: ((token: string) => void) | null = null;
export const extSession = () => session;
/** The extension's panel, as it starts: the session it kept, and how to keep the next one. */
export function restoreSession(token: string, keep: (token: string) => void): void {
  session = token;
  keepSession = keep;
}
/** The session changed: logged in (its token), out or gone (''). */
export function setSession(token: string): void {
  if (token === session) return;
  session = token;
  keepSession?.(token);
}

/** The headers that carry the extension's access code and its session; the site's go in its cookies. */
export const keyHeaders = (): Record<string, string> => ({
  ...(EXTENSION_KEY ? { 'X-Raynlens-Key': EXTENSION_KEY } : {}),
  ...(session ? { Authorization: `Bearer ${session}` } : {}),
});
/** The same in an address (the extension's live channel, which cannot send headers): '&key=…&session=…', or ''. */
export const keyParam = () =>
  (EXTENSION_KEY ? `&key=${encodeURIComponent(EXTENSION_KEY)}` : '') + (session ? `&session=${encodeURIComponent(session)}` : '');

/** The server asks for the access code (it answered 401): the site shows where to type it in (main.ts); the extension, that
 *  a newer version is to be installed. */
export class NeedKey extends Error {}
/** The extension's server does not answer, and the browser keeps no recent copy of its last answer. */
export class NoAnswer extends Error {}

/**
 * The Raynlens server's API: on the site, when the server serves the page (it says so in a meta); in the extension's
 * panel, when the extension was built for a server. Null for the page alone.
 */
export function apiBase(): string | null {
  const at = document.querySelector<HTMLMetaElement>('meta[name="raynlens:api"]')?.content;
  if (at) return new URL(at, document.baseURI).href;
  return EXTENSION_SERVER ? `${EXTENSION_SERVER}api/` : null;
}

/** The extension waits this long for its server's answer to begin: with no word by then, it is not coming. */
const SILENT_MS = 10_000;
/** And this long for the whole of it: the browser puts the extension's worker to sleep soon after. */
const PATIENCE_MS = 25_000;

/** The answer to a request, as `take` reads it: within those limits for the extension. */
async function ask<R>(url: string, init: RequestInit, take: (res: Response) => Promise<R>): Promise<R> {
  if (!EXTENSION_SERVER) return take(await fetch(url, init));
  const stop = new AbortController();
  const begins = setTimeout(() => stop.abort(), SILENT_MS);
  const ends = setTimeout(() => stop.abort(), PATIENCE_MS);
  try {
    const res = await fetch(url, { ...init, signal: stop.signal });
    clearTimeout(begins);
    return await take(res);
  } finally {
    clearTimeout(begins);
    clearTimeout(ends);
  }
}

// The server says when its lots have not changed (ETag): the browser then keeps its copy.
const read = <S = Snapshot>(url: string, headers: Record<string, string> = {}): Promise<S> =>
  ask(url, { cache: 'no-cache', headers }, async (res) => {
    if (res.status === 401) throw new NeedKey(`${url}: the access code is missing or wrong`);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return (await res.json()) as S;
  });

/** The lots from the server now, with the number of the last change they include: light for the site. */
export const readLive = (api: string) => read<Snapshot | LightSnapshot>(`${api}lots?${EXTENSION_SERVER ? '' : 'light=1&'}${REPAIRS_PARAM}&${HOUSES_PARAM}`, keyHeaders());

/**
 * The lots for the extension, from its server: now, or while it does not answer, as it last gave them, in the browser's copy
 * of that answer, when it is recent enough (lib/late.ts). `copy`: whether that copy is wanted.
 */
export async function readServer(headers: Record<string, string>, copy = true): Promise<{ snap: Snapshot; old: boolean }> {
  const url = `${EXTENSION_SERVER}api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`;
  // Whatever its age, and before the server is asked: the browser throws its copy away with a request that is given up.
  const spare = copy ? ask(url, { cache: 'force-cache', headers }, (res) => (res.ok ? res.text() : Promise.resolve(''))).catch(() => '') : '';
  try {
    return { snap: await read(url, headers), old: false };
  } catch (err) {
    if (err instanceof NeedKey) throw err;
    const text = await spare;
    const snap = text ? (JSON.parse(text) as Snapshot) : null;
    if (!snap || !isKept(Date.parse(snap.at), Date.now())) throw new NoAnswer(`${url}: ${String(err)}`);
    return { snap, old: true };
  }
}

/**
 * Fetches the data once. The app's modules read them when they load, so this runs first. From the server when there is
 * one; on the site, if it does not answer, from the file beside the page, which the server serves too. When the server asks
 * for its access code, or the extension's gives nothing, the page says so (NeedKey, NoAnswer).
 */
export async function loadSnapshot(): Promise<void> {
  if (EXTENSION_SERVER) {
    loaded = (await readServer(keyHeaders())).snap;
    return;
  }
  const api = apiBase();
  if (api) {
    try {
      loaded = await readLive(api);
      return;
    } catch (err) {
      if (err instanceof NeedKey) throw err;
      console.warn('Raynlens: the server did not give the lots, the page reads its own file.', err);
    }
  }
  loaded = await read('./data/lots.json');
}

export function snapshot(): Snapshot | LightSnapshot {
  if (!loaded) throw new Error('The data are read before they are loaded.');
  return loaded;
}
