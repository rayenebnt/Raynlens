// What the cars of PLC Auction read on the visitor's pages are worth (estimates.ts): the server is sent their facts (pl-read.ts).
// It keeps those at auction that no other house of the site has, and shows them there once the end of their auction is known.

import { PL_MOST, plRef } from './pl';
import type { PlSeen } from './pl-read';
import { estimates } from './estimates';

export const PL_STORE = 'rl.pl';

/** A page left open past the end of the auction shows the bid of before: it is the last one only when the page says it is over. */
const bidOf = (seen: PlSeen, was: PlSeen, now: number) => {
  const end = seen.endsAt ?? was.endsAt;
  return !seen.over && end !== null && Date.parse(end) <= now ? was.bid : (seen.bid ?? was.bid);
};

export const { estimated, known } = estimates<PlSeen>({
  store: PL_STORE,
  with: () => ({ house: 'pl' }),
  most: PL_MOST,
  nameOf: plRef,
  lotName: (l) => l.ref ?? '',
  /** Its card says less than its own page: what the page said stays, with the bid, the end and the state seen last (as the
   *  server does, collector/src/plc.ts plSeenAgain). */
  whole: (seen, was, now) => {
    const [most, less] = seen.page || !was.page ? [seen, was] : [was, seen];
    return {
      ...most,
      km: most.km ?? less.km,
      fuel: most.fuel ?? less.fuel,
      body: most.body ?? less.body,
      gearbox: most.gearbox ?? less.gearbox,
      color: most.color ?? less.color,
      keys: most.keys ?? less.keys,
      damage: most.damage ?? less.damage,
      state: seen.state.length ? seen.state : was.state,
      bid: bidOf(seen, was, now),
      price: seen.price ?? was.price,
      endsAt: seen.endsAt ?? was.endsAt,
      over: seen.over || (was.over && seen.endsAt === null),
      house: most.house ?? less.house,
      place: most.place ?? less.place,
      page: seen.page || was.page,
      url: seen.url ?? was.url,
    };
  },
});
