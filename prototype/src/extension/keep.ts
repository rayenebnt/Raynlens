/// <reference types="chrome" />
// What the extension keeps in its storage, under these names, without the rest of the app: the worker loads it alone.

/** The reader's choices the content script needs (state.ts). */
export const STATE_KEY = 'rl.state';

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
