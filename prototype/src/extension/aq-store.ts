// What the cars of Al Qaryah read on the visitor's pages are worth (estimates.ts): the server is sent their facts, their sale
// and the address of their photo (aq-read.ts). It keeps them, and shows on the Raynlens site those whose sale it knows.

import { aqKey, MOST_CARS } from './aq';
import type { AqSale, AqSeen } from './aq-read';
import { estimates } from './estimates';

export const AQ_STORE = 'rl.aq';

/** A sale begun this long ago is over: a car a page shows then is on offer in another one. */
const OVER_MS = 12 * 3_600_000;
/** Of the sale known and the one just read, the car's: its own page has the last word, until that sale has begun. */
function saleOf(was: AqSale | null, seen: AqSale | null, now: number): AqSale | null {
  if (!was || Date.parse(was.at) + OVER_MS <= now) return seen;
  if (!seen) return was;
  return seen.own || !was.own || (Date.parse(was.at) <= now && seen.at > was.at) ? seen : was;
}

export const { estimated, known } = estimates<AqSeen>({
  store: AQ_STORE,
  most: MOST_CARS,
  nameOf: (c) => aqKey(c.lot),
  lotName: (l) => aqKey(l.id),
  hasPhoto: (c) => c.photo !== null,
  /** What only its own page says (its damage, its remarks), its sale, its photo, which a list shows as it comes into view.
   *  Not when they differ: another car under the same number. */
  whole: (seen, was, now) =>
    was.name !== seen.name || was.odometer !== seen.odometer
      ? seen
      : {
          ...(seen.damage !== null || was.damage === null ? seen : was),
          start: seen.start ?? was.start,
          state: seen.state.length ? seen.state : was.state,
          sale: saleOf(was.sale, seen.sale, now),
          run: seen.run ?? was.run,
          photo: seen.photo ?? was.photo,
          url: seen.url ?? was.url,
        },
});
