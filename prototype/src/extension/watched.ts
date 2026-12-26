/// <reference types="chrome" />
// The cars of the sales in the hall the reader follows (the star), for the alert of their turn (passer.ts): this page's own list, the
// Raynlens site's (raynlens-page.ts) or the side panel's (panel/main.tsx), copied as it changes to the extension's storage, where the
// worker reads it. It goes nowhere else: the server is not told which cars they are.

import { load } from '../lib/saved';
import { savedWatch, WATCH_EVENT } from '../lib/watch';
import { hallCars, type SITE_WATCHED_KEY, type WATCHED_KEY } from './keep';

export function keepWatched(key: typeof WATCHED_KEY | typeof SITE_WATCHED_KEY): void {
  const keep = () => {
    // The site's alerts page turns this alert off for the cars followed there (lib/alerts.ts Reminders).
    const alerts = load<{ reminders?: { passing?: unknown } } | null>('raynlens.alerts', null);
    const cars = alerts?.reminders?.passing === false ? [] : hallCars(savedWatch());
    try {
      void chrome.storage.local.set({ [key]: cars }).catch(() => {});
    } catch {
      // The extension was updated while this page stayed open: its new version looks after the page now.
    }
  };
  keep();
  window.addEventListener(WATCH_EVENT, keep);
}
