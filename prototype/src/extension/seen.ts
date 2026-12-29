/// <reference types="chrome" />
// The lots the reader looked at on the houses' sites while they could still bid, with when: kept in the extension's own
// storage, never sent anywhere. Once a lot's sale is over, the panel's « Mes achats » asks whether it was won, even after
// the house took its page down (Emirates Auction does as a lot closes).

export const SEEN_KEY = 'rl.seen';

const DAY = 86_400_000;
/** A lot looked at is kept a month; the last sixty only. */
const KEEP_MS = 30 * DAY;
const MAX = 60;
const KEY = /^(?:(?:mh|aw|aq|pl|cp|gc)-)?\d+$/;

/** Car key → when its page was last looked at. */
export type Seen = Record<string, number>;

/** What storage holds, checked: car keys with a time within the month. */
export function parseSeen(v: unknown, now: number): Seen {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Seen = {};
  for (const [id, at] of Object.entries(v as Record<string, unknown>))
    if (KEY.test(id) && typeof at === 'number' && Number.isFinite(at) && at <= now + DAY && now - at < KEEP_MS) out[id] = at;
  return out;
}

export async function readSeen(now = Date.now()): Promise<Seen> {
  try {
    return parseSeen((await chrome.storage.local.get(SEEN_KEY))[SEEN_KEY], now);
  } catch {
    return {};
  }
}

/** A lot's page looked at, now: kept with the latest sixty. */
export async function noteSeen(id: string, now = Date.now()): Promise<void> {
  if (!KEY.test(id)) return;
  const seen = { ...(await readSeen(now)), [id]: now };
  const kept = Object.entries(seen)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX);
  try {
    await chrome.storage.local.set({ [SEEN_KEY]: Object.fromEntries(kept) });
  } catch {
    // Storage full, or the extension went away: the lot is simply not asked about later.
  }
}
