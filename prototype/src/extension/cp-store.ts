// What the cars of Copart read on the visitor's pages are worth (estimates.ts): the server is sent their facts (cp-read.ts, and
// cp-room.ts for those of a live sale), and keeps those the team sends (dev.ts).

import { CP_MOST, cpKey } from './cp';
import type { CpSeen } from './cp-read';
import { estimates } from './estimates';

export const CP_STORE = 'rl.cp';

export const { estimated, known } = estimates<CpSeen>({
  store: CP_STORE,
  with: { house: 'cp' },
  most: CP_MOST,
  nameOf: (c) => cpKey(c.lot),
  lotName: (l) => cpKey(l.id),
  /** Its row in a list, or in a live sale, says less than its own page: what the page said stays, with the bid, the hour and the checks
   *  seen last. */
  whole: (seen, was) => {
    const [most, less] = seen.page || !was.page ? [seen, was] : [was, seen];
    return {
      ...most,
      km: most.km ?? less.km,
      note: most.note ?? less.note,
      body: most.body ?? less.body,
      color: most.color ?? less.color,
      keys: most.keys ?? less.keys,
      damage: most.damage ?? less.damage,
      state: seen.state.length ? seen.state : was.state,
      vat: most.vat ?? less.vat,
      bid: seen.bid ?? was.bid,
      at: seen.at ?? was.at,
      place: most.place ?? less.place,
      run: seen.run ?? was.run,
      lane: seen.lane ?? was.lane,
      photos: Math.max(most.photos, less.photos),
      delivered: most.delivered || less.delivered,
      page: seen.page || was.page,
      live: seen.live,
    };
  },
});
