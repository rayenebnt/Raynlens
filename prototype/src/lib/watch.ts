// The cars the reader follows (the star), in this browser's storage: the site's own list, and the extension's panel its own. Their
// page says when it changes, for the extension's alert of their turn in the hall (extension/watched.ts).

import { load, save } from './saved';

const WATCH_KEY = 'raynlens.watch';
/** On the page's window, once what the alert goes by was saved anew: the cars followed, and the reminders of the alerts page. */
export const WATCH_EVENT = 'raynlens:watch';
export const sayWatch = () => void window.dispatchEvent(new Event(WATCH_EVENT));

/** The cars followed, as saved; null before any was: the list then shows examples (lib/data.ts SAMPLE_WATCH). */
export const savedWatch = () => load<string[] | null>(WATCH_KEY, null);
export function saveWatch(ids: Iterable<string>): void {
  save(WATCH_KEY, [...ids]);
  sayWatch();
}
