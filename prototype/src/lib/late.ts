// While the Raynlens server does not answer, the extension shows the last figures it received, and says when they are from;
// past a day, it shows none (extension/background.ts, extension/estimates.ts, lib/snapshot.ts).

/** Why the figures are not the server's of now: it does not answer, and these are its last ones ('old'); it does not, and none
 *  recent enough are kept ('none'); it no longer takes the access code this version of the extension was built with ('key'). */
export type Out = 'old' | 'none' | 'key';

/** The last figures received are shown for this long: the bids come from the page itself, and a car's value moves little in a day. */
const KEPT_MS = 24 * 3_600_000;
/** From this age on, when they are from is said: a server that starts again answers well before. */
const LATE_MS = 10 * 60_000;

export const isKept = (at: number, now: number): boolean => now - at < KEPT_MS;
export const isLate = (at: number, now: number): boolean => now - at >= LATE_MS;
