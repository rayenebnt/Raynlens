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

/** The alert of the cars followed about to come up in the hall (passer.ts): true once the reader turned it off, in the panel. */
export const PASS_OFF_KEY = 'rl.passOff';
/** The cars of the sales in the hall the reader follows, by their keys: with the panel's star, and with the Raynlens site's (their
 *  lists are apart: watched.ts). They never leave the browser. */
export const WATCHED_KEY = 'rl.watched';
export const SITE_WATCHED_KEY = 'rl.siteWatched';
/** What was told of them (passing.ts Told). */
export const PASSED_KEY = 'rl.passed';
/** In the session's storage: the reader's tabs that follow a hall (notes.ts). */
export const ROOMS_KEY = 'rl.rooms';

/** Those keys, as kept: cars of the houses that sell in a hall, nothing else. */
export const hallCars = (list: unknown): string[] => (Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && /^(?:mh|aq|gc)-\d+$/.test(id)) : []);

/** The team's code (dev.ts), once typed in the panel: what feeds the Raynlens site goes with it, and nothing of it goes without. The
 *  scripts of the pages only look whether there is one. */
export const DEV_KEY = 'rl.dev';
/** In its place once the server refused it: true until another is typed. */
export const DEV_GONE_KEY = 'rl.devGone';
/** Likewise once the category was closed in the panel: the Raynlens site, which remembers the code in this browser too (remembered.ts), is
 *  not to give it back. */
export const DEV_LEFT_KEY = 'rl.devLeft';
/** Beside it: true once the live rooms opened in this browser no longer feed the site, turned off in the panel. */
export const HALLS_OFF_KEY = 'rl.hallsOff';
/** The live rooms that open by themselves (opener.ts): the houses the team asked it for in the panel (opening.ts Auto), and when the other
 *  pages of Al Qaryah were opened for it (Visits); in the session's storage, what it has opened (Opened). */
export const AUTO_KEY = 'rl.auto';
export const VISITS_KEY = 'rl.visits';
export const OPENED_KEY = 'rl.opened';
/** The pages of Al Qaryah's cars, which open one after the other under the same choice (carpager.ts): those not to open again for a while
 *  (carpages.ts Kept); and in the session's storage, where it stands (Reading). */
export const PAGES_KEY = 'rl.pages';
export const READING_KEY = 'rl.reading';

/** A code as it is kept: what a request's header can carry; '' for anything else. */
export const devCodeOf = (v: unknown): string => (typeof v === 'string' && /^[\x21-\x7e]{1,64}$/.test(v) ? v : '');
export const readDev = async (): Promise<string> => devCodeOf(((await chrome.storage.local.get(DEV_KEY)) as Record<string, unknown>)[DEV_KEY]);
/** Of a change in the storage: whether there is a code now; null when it is about something else. */
export const devIn = (changes: Record<string, chrome.storage.StorageChange>): boolean | null =>
  DEV_KEY in changes ? devCodeOf(changes[DEV_KEY]!.newValue) !== '' : null;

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

/** The plans the extension comes with. As the site's isPro (lib/app.tsx), which the worker and the content script cannot load: it
 *  reads the collected data as it loads. */
export const subscribed = (plan: unknown) => plan === 'pro' || plan === 'merchant';

/** The plan and the free analysis's car the marks follow, as the server knows them; the rest of the state is the panel's. */
export async function keepPlan(plan: string, freeCar: string | null): Promise<void> {
  const saved = ((await chrome.storage.local.get(STATE_KEY)) as Record<string, Record<string, unknown> | undefined>)[STATE_KEY] ?? {};
  if (saved.plan === plan && (saved.freeCar ?? null) === freeCar) return;
  await chrome.storage.local.set({ [STATE_KEY]: { ...saved, plan, freeCar } });
}
