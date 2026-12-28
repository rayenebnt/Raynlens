/// <reference types="chrome" />
// « Développeur »: what feeds the Raynlens site, for everyone, comes from its team only. The team's code, typed once in the panel
// (panel/Developer.tsx), is kept in this browser, where the Raynlens site remembers it too, for an extension put in the place of this one
// (remembered.ts), and goes to the Raynlens server, nowhere else. With it, the extension sends the
// site the live rooms open in the browser, the ads of dubizzle and YallaMotor, the sales Al Qaryah announces, and the cars of
// Al Qaryah's, PLC Auction's and Copart's pages for good. Without it, none of that is sent, and the pages that serve nothing else are not
// even read. The server asks for the code too (server/src/web.ts ofTeam).

import { AUTO_KEY, DEV_GONE_KEY, DEV_KEY, DEV_LEFT_KEY, devCodeOf, HALLS_OFF_KEY, readDev } from './keep';
import { autoOf } from './opening';
import type { Category } from './remembered';
import { EXTENSION_SERVER, keyHeaders } from '../lib/snapshot';

/** Says who sends: the team's code, or that there is none. */
export const devHeaders = (code: string): Record<string, string> => ({ 'X-Raynlens-Dev': code || 'no' });

/** The server turned a request down for its code: by its own word, as a network on the way can answer 403 too. */
const turnsDown = async (res: Response): Promise<boolean> =>
  res.status === 403 && ((await res.clone().json().catch(() => null)) as { error?: unknown } | null)?.error === 'dev';

/** What the server says of a code: it is the team's, or not; too many were tried; it no longer takes this version of the
 *  extension; it does not answer. */
export type DevSaid = 'ok' | 'wrong' | 'wait' | 'key' | 'down';

async function checkDev(code: string): Promise<DevSaid> {
  if (!code) return 'wrong';
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/developer`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...keyHeaders(), ...devHeaders(code) },
      signal: AbortSignal.timeout(10_000),
    });
    // 404: the server has no such code, nor takes anything from anyone.
    return res.ok ? 'ok' : res.status === 401 ? 'key' : res.status === 429 ? 'wait' : res.status === 404 || (await turnsDown(res)) ? 'wrong' : 'down';
  } catch {
    return 'down';
  }
}

/** The code as typed or pasted in the panel: kept once the server says it is the team's, with what goes `beside` it. */
export async function openDev(typed: string, beside: Record<string, unknown> = {}): Promise<DevSaid> {
  const code = devCodeOf(typed.replace(/\s+/g, ''));
  const said = await checkDev(code);
  if (said === 'ok') {
    await chrome.storage.local.set({ ...beside, [DEV_KEY]: code });
    await chrome.storage.local.remove([DEV_GONE_KEY, DEV_LEFT_KEY]);
  }
  return said;
}

/** The category as the Raynlens site remembers it, for an extension that has none. */
export const openDevAgain = async ({ code, hallsOff, auto }: Category): Promise<DevSaid> =>
  (await readDev()) ? 'ok' : openDev(String(code), { [HALLS_OFF_KEY]: hallsOff === true, [AUTO_KEY]: autoOf(auto) });

/** The category closes, at the reader's click: nothing more is sent, nor opens by itself. That it was closed is written first: a page of
 *  the Raynlens site would give the code back. */
export async function closeDev(): Promise<void> {
  await chrome.storage.local.set({ [DEV_LEFT_KEY]: true });
  await chrome.storage.local.remove([DEV_KEY, DEV_GONE_KEY, HALLS_OFF_KEY, AUTO_KEY]);
}

/** This code is no longer the team's: the category closes, unless another was typed meanwhile, and the panel asks for the new one. */
async function refused(code: string): Promise<void> {
  if (!code || (await readDev()) !== code) return;
  await chrome.storage.local.set({ [DEV_GONE_KEY]: true });
  await chrome.storage.local.remove(DEV_KEY);
}

/** What the server answered a request sent with this code, once seen whether it still takes it. */
export async function heard(res: Response, code: string): Promise<Response> {
  if (await turnsDown(res)) await refused(code);
  return res;
}

/** The code kept in this browser, asked about again. */
export async function askDevAgain(): Promise<void> {
  const code = await readDev();
  if (code && (await checkDev(code)) === 'wrong') await refused(code);
}

/** The live rooms open in this browser feed the site. */
export async function feedsHalls(): Promise<boolean> {
  const kept = await chrome.storage.local.get(HALLS_OFF_KEY);
  return !!EXTENSION_SERVER && kept[HALLS_OFF_KEY] !== true && (await readDev()) !== '';
}
