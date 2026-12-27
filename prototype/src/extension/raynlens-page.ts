/// <reference types="chrome" />
// The extension's script on the Raynlens site itself: it keeps the cars followed there for the alert of their turn in the hall, which
// comes with the site closed too (watched.ts); and, in the browser of the site's team, has the site remember « Développeur » for an
// extension that starts without any memory (remembered.ts). It shows nothing and reads nothing else.

import { AUTO_KEY, DEV_GONE_KEY, DEV_KEY, DEV_LEFT_KEY, devCodeOf, HALLS_OFF_KEY, SITE_WATCHED_KEY } from './keep';
import type { Message } from './messages';
import { stepOf } from './remembered';
import { keepWatched } from './watched';
import { load, save } from '../lib/saved';

keepWatched(SITE_WATCHED_KEY);

const COPY_KEY = 'raynlens.dev';
const TEAM_KEYS = [DEV_KEY, DEV_GONE_KEY, DEV_LEFT_KEY, HALLS_OFF_KEY, AUTO_KEY];

async function remember(): Promise<void> {
  const kept = await chrome.storage.local.get(TEAM_KEYS);
  const now = { code: devCodeOf(kept[DEV_KEY]), hallsOff: kept[HALLS_OFF_KEY] === true, auto: kept[AUTO_KEY] };
  const step = stepOf(now, kept[DEV_LEFT_KEY] === true || kept[DEV_GONE_KEY] === true, load(COPY_KEY, null));
  if (step === null) return;
  if (step !== 'forget' && 'write' in step) return save(COPY_KEY, step.write);
  if (step !== 'forget' && (await chrome.runtime.sendMessage({ type: 'rl:team', team: step.give } satisfies Message)) !== 'wrong') return;
  localStorage.removeItem(COPY_KEY);
}
// It fails once the extension was updated while this page stayed open: its new version looks after the page then.
const rememberNow = () => void remember().catch(() => {});

rememberNow();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && TEAM_KEYS.some((key) => key in changes)) rememberNow();
});
