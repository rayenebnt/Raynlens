/// <reference types="chrome" />
// What the extension keeps in its storage, under these names, without the rest of the app: the worker loads it alone.

import { browserLang, LANGS, type Lang } from '../lib/lang';

/** The reader's choices the content script needs (state.ts). */
export const STATE_KEY = 'rl.state';

/** The language chosen in the panel; before it was ever opened, the browser's. */
export async function readLang(): Promise<Lang> {
  const lang = ((await chrome.storage.local.get(STATE_KEY)) as Record<string, { lang?: unknown } | undefined>)[STATE_KEY]?.lang;
  return LANGS.includes(lang as Lang) ? (lang as Lang) : browserLang();
}

/** The reminder of the sales in the hall (reminder.ts): true once the reader turned it off, in the panel. */
export const REMIND_OFF_KEY = 'rl.remindOff';
/** Those sales, as the server last listed them: the panel says the next one. */
export const SALES_KEY = 'rl.sales';
/** Those already told (remind.ts Told). */
export const TOLD_KEY = 'rl.told';

/** The ads of dubizzle and YallaMotor (ads-page.ts): true once the reader turned their reading off, in the panel. */
export const ADS_OFF_KEY = 'rl.adsOff';
/** The models whose list was opened there beside the panel, by site, and when (panel/AdsView.tsx). */
export const ADS_OPENED_KEY = 'rl.adsOpened';
/** The one button that gathers them (gatherer.ts): the pages opened, by it or by the reader, when, and those that gave nothing
 *  (gather.ts Gathered);
 *  the sites it leaves alone after a refusal (Resting), and how far apart their pages come since (Paces); and, in the
 *  session's storage, where it stands (Gathering). */
export const GATHERED_KEY = 'rl.gathered';
export const RESTING_KEY = 'rl.resting';
export const PACES_KEY = 'rl.paces';
export const GATHERING_KEY = 'rl.gathering';

/**
 * The extension's session with the account, from a log-in in the side panel (lib/snapshot.ts): kept apart from the state,
 * which the content script reads. The panel and the worker send it to the Raynlens server, nowhere else.
 */
export const SESSION_KEY = 'rl.session';

export async function readSession(): Promise<string> {
  const t = ((await chrome.storage.local.get(SESSION_KEY)) as Record<string, unknown>)[SESSION_KEY];
  return typeof t === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(t) ? t : '';
}

export const writeSession = (token: string) => (token ? chrome.storage.local.set({ [SESSION_KEY]: token }) : chrome.storage.local.remove(SESSION_KEY));

/** The plan and the free analysis's car the marks follow, as the server knows them; the rest of the state is the panel's. */
export async function keepPlan(plan: string, freeCar: string | null): Promise<void> {
  const saved = ((await chrome.storage.local.get(STATE_KEY)) as Record<string, Record<string, unknown> | undefined>)[STATE_KEY] ?? {};
  if (saved.plan === plan && (saved.freeCar ?? null) === freeCar) return;
  await chrome.storage.local.set({ [STATE_KEY]: { ...saved, plan, freeCar } });
}
