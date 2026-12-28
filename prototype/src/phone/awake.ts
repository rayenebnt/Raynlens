// The phone's screen, kept on while photos are on their way: it would go off by itself, and Safari stops a page then.

let lock: WakeLockSentinel | null = null;
let wanted = false;

/** Safari allows it for a moment after a tap; the phone may refuse it, its battery low. */
export async function awake(on: boolean): Promise<void> {
  wanted = on;
  try {
    if (on && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen');
    if (!wanted) await lock?.release();
  } catch {
    // The screen goes off as it usually does.
  }
}
