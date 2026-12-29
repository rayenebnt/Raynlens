// The phone's screen, kept on while photos are on their way or a live sale is followed: it would go off by itself, and Safari stops a page then.

type Why = 'photos' | 'live';
const whys = new Set<Why>();
let lock: WakeLockSentinel | null = null;
let asking = false;
let then: () => void = () => {};

/** Whether it stays on by itself now. */
export const isAwake = (): boolean => lock !== null && !lock.released;
/** What to do each time that changes. */
export const onAwake = (does: () => void): void => void (then = does);

/** Safari allows it for a moment after a tap, and takes it back whenever the page goes out of sight; the phone may refuse it, its battery low.
 *  A frame of another site's page is not allowed to ask. Returns whether the screen stays on. */
export async function awake(on: boolean, why: Why): Promise<boolean> {
  if (window.top !== window.self) return false;
  if (on) whys.add(why);
  else whys.delete(why);
  if (whys.size && !isAwake() && !asking) {
    asking = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => then());
      then();
    } catch {
      // The screen goes off as it usually does.
    }
    asking = false;
  }
  if (!whys.size) await lock?.release().catch(() => undefined);
  return isAwake();
}
