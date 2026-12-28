// The iPhone's script on the Raynlens site itself: the team's code is typed there (../screens/Phone.tsx), never on a house's page. The script
// takes it from the page's storage into its own, and gives it back when Safari has erased that one.

import { devCodeOf } from '../extension/keep';
import { COPY_KEY } from '../extension/remembered';
import { keptLang } from '../lib/lang';
import { load, save } from '../lib/saved';
import { drop, keep, kept } from './gm';
import { LEFT_KEY, PAGE_SAYS, PHONE_VERSION, SCRIPT_MARK, SCRIPT_SAYS } from './version';

/** `said`: the page has just had a code the server takes, or closed its access. */
async function take(said: boolean): Promise<void> {
  const copy = devCodeOf((load(COPY_KEY, null) as { code?: unknown } | null)?.code);
  const mine = devCodeOf(await kept('dev'));
  if (copy && (said || copy !== (await kept('gone')))) {
    if (copy !== mine) await keep('dev', copy);
    if (said) await drop('gone');
  } else if (mine && (said || load(LEFT_KEY, false))) await drop('dev');
  else if (mine) save(COPY_KEY, { code: mine, hallsOff: false, auto: {} });
  await keep('lang', keptLang());
}

export async function onRaynlens(): Promise<void> {
  const tell = () => document.dispatchEvent(new Event(SCRIPT_SAYS));
  document.addEventListener(PAGE_SAYS, () => void take(true).then(tell));
  document.addEventListener('visibilitychange', () => void keep('lang', keptLang()));
  // It is there all the same should it have no place to keep things: the bar says so (house.ts failed).
  await take(false).catch(() => undefined);
  document.documentElement.setAttribute(SCRIPT_MARK, PHONE_VERSION);
  tell();
}
