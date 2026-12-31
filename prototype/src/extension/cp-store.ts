/// <reference types="chrome" />
// What the cars of Copart read on the visitor's pages are worth (estimates.ts): the server is sent their facts (cp-read.ts, and
// cp-room.ts for those of a live sale), and keeps those the team sends (dev.ts). For the team too, how much of each sale's list was
// read, which stays in this browser: the panel says what is left to open (panel/Panel.tsx CpSale).

import { CP_MOST, cpKey, cpListsOf, withCpList } from './cp';
import type { CpSeen } from './cp-read';
import { estimates } from './estimates';

export const CP_STORE = 'rl.cp';
/** Those lots, by their list (cp.ts CpLists), in the browser's storage. */
export const CP_LISTS_KEY = 'rl.cpLists';

let turn: Promise<void> = Promise.resolve();
/** The lots a page of that list shows were read, and the server has them. One page after another: two tabs never write over each other's. */
export function noteCpList(list: string, lots: number[]): Promise<void> {
  turn = turn
    .then(async () => {
      const lists = cpListsOf(((await chrome.storage.local.get(CP_LISTS_KEY)) as Record<string, unknown>)[CP_LISTS_KEY]);
      const more = withCpList(lists, list, lots);
      if (more !== lists) await chrome.storage.local.set({ [CP_LISTS_KEY]: more });
    })
    .catch(() => {});
  return turn;
}

export const { estimated, known } = estimates<CpSeen>({
  store: CP_STORE,
  // The team's, with this browser's clock: it says how long ago a page first showed what it does (cp-read.ts `read`).
  with: (team) => ({ house: 'cp', ...(team && { now: Date.now() }) }),
  forAll: ({ read: _, ...seen }) => seen,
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
      read: seen.at ? seen.read : was.read,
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
