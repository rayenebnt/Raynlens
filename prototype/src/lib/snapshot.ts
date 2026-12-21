// The collected data: from the Raynlens server when it serves the page (it then adds a raynlens:api meta to it), else
// from the file the collector's `npm run snapshot` writes beside the prototype (public/data/lots.json). Their shape is in
// lib/lot.ts. The page reads them once, before the app starts; lib/live.ts then follows the changes.

import type { Snapshot } from './lot';

export * from './lot';

let loaded: Snapshot | null = null;

/** The server the browser extension was built for (src/env.d.ts), or ''. */
export const EXTENSION_SERVER = typeof __RAYNLENS_SERVER__ === 'string' ? __RAYNLENS_SERVER__ : '';
/** That server's access code, which the extension sends (src/env.d.ts), or ''. */
export const EXTENSION_KEY = EXTENSION_SERVER && typeof __RAYNLENS_KEY__ === 'string' ? __RAYNLENS_KEY__ : '';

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

/** The server asks for the access code (it answered 401): the site shows where to type it in (main.tsx). */
export class NeedKey extends Error {}

/**
 * The Raynlens server's API: on the site, when the server serves the page (it says so in a meta); in the extension's
 * panel, when the extension was built for a server. Null for the page alone.
 */
export function apiBase(): string | null {
  const at = document.querySelector<HTMLMetaElement>('meta[name="raynlens:api"]')?.content;
  if (at) return new URL(at, document.baseURI).href;
  return EXTENSION_SERVER ? `${EXTENSION_SERVER}api/` : null;
}

async function read(url: string, headers: Record<string, string> = {}): Promise<Snapshot> {
  const res = await fetch(url, { cache: 'no-cache', headers });
  if (res.status === 401) throw new NeedKey(`${url}: the access code is missing or wrong`);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as Snapshot;
}

/** The lots from the server now, with the number of the last change they include. */
export const readLive = (api: string) => read(`${api}lots`, keyHeaders());

/**
 * Fetches the data once. The app's modules read them when they load, so this runs first. From the server when there is
 * one; if it does not answer, from the file beside the page, which the server serves too. When the server asks for its
 * access code, the site says so (NeedKey); the extension's panel reads the data it carries.
 */
export async function loadSnapshot(): Promise<Snapshot> {
  const api = apiBase();
  if (api) {
    try {
      loaded = await readLive(api);
      return loaded;
    } catch (err) {
      if (err instanceof NeedKey && !EXTENSION_SERVER) throw err;
      console.warn('Raynlens: the server did not give the lots, the page reads its own file.', err);
    }
  }
  loaded = await read('./data/lots.json');
  return loaded;
}

export function snapshot(): Snapshot {
  if (!loaded) throw new Error('The data are read before they are loaded.');
  return loaded;
}
