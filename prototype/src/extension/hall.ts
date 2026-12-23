// The car on the block of each sale a house's live room shows, told to the Raynlens server at each change (server/src/halls.ts):
// the Raynlens site then goes on to the next car at the same time as the hall, for everyone. Only the car is told: its run
// and lot numbers, its name and year, how long it has been there, and the numbers of the cars the room lists after it. Never the
// bids, nor who bids, nor anything of the visitor.

import type { Room } from './messages';

/** A room's block, as the server takes it (server/src/halls.ts Block). */
export interface HallBlock {
  branch: string | null;
  /** Of a sale with several lanes, the one the room is of. */
  lane: string | null;
  run: number;
  /** The car's own number at the house, when the room gives it. */
  lot: number | null;
  name: string | null;
  year: number | null;
  /** Ms since the car came up, as far as this page saw. */
  age: number;
  /** The cars to come after it, by their numbers at the house, in the room's order; `whole`: as many as the room counts. */
  next: number[];
  whole: boolean;
}

/** Told again this often while nothing changes: the server then knows that a room is still open (NEWS_MS there). */
const AGAIN_MS = 25_000;
/** The first time a little sooner: a car out of its order (back, or far ahead) is only taken once it has stayed there (ODD_MS
 *  there). The page is looked at again then (SURE_MS). */
export const SURE_MS = 10_500;
/** The server did not hear: told again after this long, then after twice as long each time, up to the longest. */
const RETRY_MS = 3_000;
const RETRY_MOST = 30_000;
/** A room where neither the car nor the bid has moved for this long may have stopped following its sale: not told any more. */
const STILL_MS = 6 * 60_000;

/**
 * Follows the rooms of a page and gives, at each look, what to tell the server now: the car on each block when one changed
 * or came a while ago; else null. Not the sales in another currency than the dirham: they are not in the Emirates.
 */
export function hallTeller() {
  const seen = new Map<string, { car: string; lot: number | null; since: number; bid: number | null; moved: number }>();
  let told = '';
  let toldAt = 0;
  /** How many times the same was told. */
  let times = 0;
  let retry = 0;
  let notBefore = 0;
  return {
    look(rooms: Room[], now = Date.now()): HallBlock[] | null {
      const blocks = rooms.flatMap((r, i): HallBlock[] => {
        if (r.run === null || r.aed === false) return [];
        const room = `${i} ${r.branch ?? ''} ${r.lane ?? ''}`;
        const car = `${r.run} ${r.name ?? ''} ${r.year ?? ''}`;
        const was = seen.get(room);
        const here = was?.car === car ? was : { car, lot: r.lot, since: now, bid: r.amount, moved: now };
        // The visitor opened another tab of the room: the car's number left the page, not the block.
        here.lot = r.lot ?? here.lot;
        if (here.bid !== r.amount) {
          here.bid = r.amount;
          here.moved = now;
        }
        seen.set(room, here);
        if (now - here.moved > STILL_MS) return [];
        const { branch, lane, run, name, year, next, whole } = r;
        return [{ branch, lane, run, lot: here.lot, name, year, age: now - here.since, next, whole }];
      });
      const what = JSON.stringify(blocks.map(({ age: _, ...b }) => b));
      if (!blocks.length || now < notBefore || (what === told && now - toldAt < (times === 1 ? SURE_MS : AGAIN_MS))) return null;
      times = what === told ? times + 1 : 1;
      told = what;
      toldAt = now;
      return blocks;
    },
    /** The server heard the last one. */
    heard(): void {
      retry = 0;
    },
    /** It did not: it is told again, but not before this long (ms). */
    missed(now = Date.now()): number {
      told = '';
      retry = Math.min(retry ? retry * 2 : RETRY_MS, RETRY_MOST);
      notBefore = now + retry;
      return retry;
    },
  };
}
