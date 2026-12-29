// What the iPhone's script tells the Raynlens site, with the team's code, and why it did not get there. The bar says it (house.ts, ads.ts).

import { devCodeOf } from '../extension/keep';
import { ask, drop, keep, kept } from './gm';
import { SITE } from './version';

/** The team's code; and whether the server refused the last one. */
export let code = '';
export let gone = false;

export async function readCode(): Promise<void> {
  code = devCodeOf(await kept('dev'));
  gone = !code && !!(await kept('gone'));
}

/** It goes with each request. */
export const team = () => ({ 'X-Raynlens-Dev': code });

/** Why the site has not what was sent: no answer, too many requests, or it does not know this version of the script any more. */
export let out: 'down' | 'wait' | 'old' | null = null;
/** Since when it does not answer, ms; null while it does. */
let downAt: number | null = null;
/** It has not answered for a while: the phone itself may hold back what is sent. */
export const isLong = (): boolean => downAt !== null && Date.now() - downAt >= LONG_MS;

/** Before another try: the server did not answer, or asked for a rest. */
const DOWN_MS = 30_000;
const LONG_MS = 25_000;
const WAIT_MS = 5 * 60_000;
export const restNow = (): number => (out === 'wait' ? WAIT_MS : out ? DOWN_MS : 0);

/** It could not make that one thing out: the script is not at fault. */
export function letGo(): void {
  if (out === 'old') out = null;
}

/** Asks the site this, or tells it `body`, with the code; what it says, or null with why in `out`. */
export async function tell<Answer extends object>(path: string, body?: unknown, timeout?: number): Promise<Answer | null> {
  const sent = code;
  const said = body === undefined ? { headers: team() } : { data: JSON.stringify(body), headers: { ...team(), 'Content-Type': 'application/json' } };
  const res = await ask(`${SITE}api/${path}`, { ...said, timeout });
  const status = res?.status ?? 0;
  type Word = Answer & { error?: string };
  let word: Word | null = null;
  try {
    word = JSON.parse(res?.text ?? 'null') as Word | null;
  } catch {
    // Not the site's own word: a page of the network the phone is on, which can turn a request down too.
  }
  const answer = status === 200 ? word : null;
  const no = answer ? undefined : word?.error;
  if (no === 'key' || no === 'dev') {
    if (devCodeOf(await kept('dev')) === sent) {
      await keep('gone', sent);
      await drop('dev');
    }
    await readCode();
    return null;
  }
  out = answer ? null : status === 429 ? 'wait' : no && status < 500 ? 'old' : 'down';
  downAt = out === 'down' ? (downAt ?? Date.now()) : null;
  return answer;
}
