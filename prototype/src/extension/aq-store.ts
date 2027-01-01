// What the cars of Al Qaryah read on the visitor's pages are worth (estimates.ts): the server is sent their facts, their sale
// and the address of their photo (aq-read.ts), from the team's browsers those of all the photos their pages give. It keeps them,
// and shows on the Raynlens site those whose sale it knows.

import { aqKey, MOST_CARS } from './aq';
import { hourOf, isOver } from './aq-days';
import type { AqSale, AqSeen } from './aq-read';
import { estimates } from './estimates';

export const AQ_STORE = 'rl.aq';

/** Of the sale known and the one just read, the car's: its own page has the last word, until that sale has begun. Its hour is that of the
 *  last page sure of it (hourOf). One that is over says nothing: a car a page shows then is on offer in another one, and a list may come with
 *  the sale of days before (aq-days.ts saleOfCards). */
function saleOf(was: AqSale | null, seen: AqSale | null, now: number): AqSale | null {
  if (!was || isOver(was, now)) return seen;
  if (!seen || isOver(seen, now)) return was;
  if (!seen.own && was.own && (Date.parse(was.at) > now || seen.at <= was.at)) return was;
  // Its fields always in this order: the same facts are the same text (estimates.ts).
  const { at, read } = hourOf(was, seen);
  return { at, place: seen.place, own: seen.own, read };
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The same car under its number: its own page may word its name longer than its card, or its meter may have been corrected
 *  (as the server tells them, collector/src/alqaryah.ts aqSameCar). A name starts with the year. */
function sameCar(a: AqSeen, b: AqSeen): boolean {
  const [x, y] = [flat(a.name), flat(b.name)];
  return x.startsWith(y) || y.startsWith(x) || (!!a.odometer && a.odometer === b.odometer && x.slice(0, 4) === y.slice(0, 4));
}

export const { estimated, known } = estimates<AqSeen>({
  store: AQ_STORE,
  forAll: ({ sale, list: _, views: __, ...seen }) => ({ ...seen, sale: sale && { at: sale.at, place: sale.place, own: sale.own } }),
  most: MOST_CARS,
  nameOf: (c) => aqKey(c.lot),
  lotName: (l) => aqKey(l.id),
  hasPhoto: (c) => c.photo !== null,
  /** What only its own page says (its damage, its remarks), its sale, its photo, which a list shows as it comes into view.
   *  Not when they differ: another car under the same number. */
  whole: (seen, was, now) =>
    !sameCar(was, seen)
      ? seen
      : {
          ...(seen.damage !== null || was.damage === null ? seen : was),
          ...(seen.odometer !== null ? { odometer: seen.odometer, unit: seen.unit } : { odometer: was.odometer, unit: was.unit }),
          start: seen.start ?? was.start,
          state: seen.state.length ? seen.state : was.state,
          sale: saleOf(was.sale, seen.sale, now),
          // Of this very look. The sale it names may be another one than the one known: the server tells.
          list: seen.list,
          run: seen.run ?? was.run,
          // The lane goes with the place it was read with.
          lane: seen.lane ?? (seen.run === null || seen.run === was.run ? (was.lane ?? null) : null),
          photo: seen.photo ?? was.photo,
          // Of this very look, too: the server keeps them, and a page of cards is not to be sent again with those of each.
          views: seen.views,
          url: seen.url ?? was.url,
          // Of this very look: a card seen after the room says its sale and its price again.
          room: seen.room,
        },
});
