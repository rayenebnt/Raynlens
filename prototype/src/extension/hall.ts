// The car on the block of each sale a house's live room shows, and the highest bid on it, told to the Raynlens server at each
// change (server/src/halls.ts) from the browsers of the Raynlens team (dev.ts): the site then shows the hall's price, and goes on to
// the next car, at the same time as the hall, for everyone. Only that is told: the car's run and lot numbers, its name and year,
// the address of its photo as the room shows it to everyone (the site has none of a car it does not know yet), how long it has
// been there, the amount of the highest bid, whether the hall's light is green (the highest bid wins) and at what bid it turned so,
// the numbers of the cars the room lists after it, that the sale is paused, until when, and that it is over (endTeller); and the
// number of the room, which is in the address of its page and the same for everyone. Never who bids, nor the visitor's own bids,
// nor anything else of the visitor. With none of these browsers in a room of Marhaba, the server follows it by its house's own
// page, some seconds late (collector/src/mhrooms.ts), and Gulf Cars Auction's by the list of its cars to come, without their bids
// (collector/src/gulf.ts); a room of Al Qaryah is followed by them alone.
//
// The room of Gulf Cars Auction gives its cars by their places in the sale: these are told in place of their numbers, with the number of
// the sale as that of the room (gc.ts gcSaleOf), and the server finds the cars by them.

import type { Room } from './room.ts';

/** A room's block, as the server takes it (server/src/halls.ts Block). */
export interface HallBlock {
  branch: string | null;
  /** Of a sale with several lanes, the one the room is of. */
  lane: string | null;
  run: number;
  /** The car's own number at the house, when it is known. */
  lot: number | null;
  name: string | null;
  year: number | null;
  /** The address of its photo, never that of the car before; null while the room shows none. */
  photo: string | null;
  /** Ms since the car came up, as far as this page saw. */
  age: number;
  /** The highest bid on it (AED), and ms since the room shows it. Null when the room shows none, or still that of the car
   *  before. */
  bid: number | null;
  bidAge: number;
  /** The hall's light for this car (Room.green); green, the highest bid when this page saw it turn so (AED), null when it was
   *  green already as the page opened. */
  green: boolean | null;
  greenBid: number | null;
  /** The cars to come after it, by their numbers at the house (Room.next), in the room's order; `whole`: as many as the room counts. */
  next: number[];
  whole: boolean;
  /** The sale is paused: for the prayer or not, for how long still (ms; null when the room does not say), and since how long
   *  this page has seen it. */
  pause: { prayer: boolean; left: number | null; age: number } | null;
}

/** Told again this often while nothing changes: the server then knows that a room is still open (NEWS_MS there). */
const AGAIN_MS = 25_000;
/** A new car, a second time a little sooner: one out of its order (back, or far ahead) is only taken once it has stayed there
 *  (ODD_MS there). */
const SURE_MS = 10_500;
/** Bids alone, no more often than this: several called in a second are told as one, the last. A new car never waits. */
const BID_MS = 1_000;
/** An amount lower than the last bid counts once it has stayed this long: at the hammer, a room may show the first price of the
 *  next car a moment before that car. */
const LOWER_MS = 2_000;
/** A light that is green as the car changes counts for the new one once it has stayed this long: the room asks its server for it
 *  again every three seconds, and may still show that of the car before. */
const GREEN_MS = 4_000;
/** The server did not hear: told again after this long, then after twice as long each time, up to the longest. */
const RETRY_MS = 3_000;
const RETRY_MOST = 30_000;
/** A page where nothing has moved for this long, neither a car, nor a bid, nor a light, may have stopped following its sales: nothing of it is
 *  told any more. One room at a standstill beside another that goes on is only that: the page follows both. */
const STILL_MS = 6 * 60_000;
/** But nothing moves during a pause: that time counts from its end, or from this long after it began when the room gives none. */
const PAUSE_MOST = 45 * 60_000;

/** What this page has seen of a room's block. */
interface Here {
  run: number;
  car: string;
  lot: number | null;
  /** The first photo the room showed of this car: it may turn through others. `shown`: the one it showed last. `past`: those of
   *  the car before, which a room may still show for a moment under the new one's name. */
  photo: string | null;
  shown: string | null;
  past: (string | null)[];
  since: number;
  /** The last time something else than its car and its bid said that the page follows it: the sale was paused, or its light changed. */
  alive: number;
  /** The amount the room shows, and since when; `before`: it is still that of the car before. */
  amount: number | null;
  moved: number;
  before: boolean;
  /** The highest bid on this car, and since when the room has shown it. */
  bid: number | null;
  bidSince: number;
  /** The light for this car, and the highest bid as it turned green. */
  green: boolean | null;
  greenBid: number | null;
}

/** What to tell the server now, null when there is nothing new; and in how long (ms) to look again, should the page not change
 *  before: something waits to be told. */
export interface HallLook {
  tell: HallBlock[] | null;
  again: number | null;
}

/** The name each room of a page goes by from one look to the next: its lane, when it says which, whatever the lanes its reader
 *  joins or leaves beside it; else its place on the page. */
function namesOf(rooms: Room[]): string[] {
  const names = rooms.map((r, i) => (r.lane === null ? `${i} ${r.branch ?? ''}` : `${r.branch ?? ''} ${r.lane}`));
  return names.map((name, i) => (names.indexOf(name) === i ? name : `${name} ${i}`));
}

/**
 * Reads the light of a page's rooms: each room as it is, but for a light that may be that of the car before, then not known
 * (null); and in how long (ms) to look again for it. For the server (hallTeller) and the side panel alike.
 */
export function lightKeeper() {
  /** By the room's name: its car, since when, the light as last shown, and whether it may be the one before's. */
  const seen = new Map<string, { car: string; since: number; shown: boolean; before: boolean }>();
  return (rooms: Room[], now = Date.now()): { rooms: Room[]; again: number | null } => {
    let again = Infinity;
    const names = namesOf(rooms);
    const kept = rooms.map((r, i) => {
      const room = names[i]!;
      const car = `${r.run} ${r.name ?? ''} ${r.year ?? ''}`;
      const was = seen.get(room);
      const here = was?.car === car ? was : { car, since: now, shown: false, before: !!was?.shown };
      seen.set(room, here);
      if (r.green === null) return r;
      here.shown = r.green;
      if (!r.green || now - here.since >= GREEN_MS) here.before = false;
      if (!here.before) return r;
      again = Math.min(again, here.since + GREEN_MS - now);
      return { ...r, green: null };
    });
    return { rooms: kept, again: again === Infinity ? null : again };
  };
}

/**
 * Follows the rooms of a page and gives, at each look, what to tell the server now: the car on each block and its bid, when one
 * changed or was told a while ago. Not the sales in another currency than the dirham: they are not in the Emirates. The rooms
 * come from lightKeeper.
 */
export function hallTeller() {
  const seen = new Map<string, Here>();
  /** Since when each room shows its pause. */
  const pauses = new Map<string, number>();
  /** What was told last, the bids apart, and when; and when the cars were first told as they are. */
  let cars = '';
  let bids = '';
  let toldAt = 0;
  let carsAt = 0;
  let retry = 0;
  let notBefore = 0;
  return {
    look(rooms: Room[], now = Date.now()): HallLook {
      /** When a lower amount will have stayed long enough. */
      let lowerAt = Infinity;
      /** What is told at once when it changes: the cars, their light, and the pauses. */
      const facts: unknown[] = [];
      const names = namesOf(rooms);
      let moves = false;
      const blocks = rooms.flatMap((r, i): HallBlock[] => {
        if (r.run === null || r.aed === false) return [];
        const room = names[i]!;
        const car = `${r.run} ${r.name ?? ''} ${r.year ?? ''}`;
        const was = seen.get(room);
        // At the change of cars, the last bid of the one before may still show; an amount that had just dropped is the new car's.
        const before = !!was && was.amount === r.amount && (was.before || was.amount === was.bid);
        const here: Here =
          was?.car === car
            ? was
            : {
                run: r.run,
                car,
                lot: r.lot,
                photo: null,
                shown: null,
                // The same run number under another name: the room had not written the whole of the new car yet.
                past: !was ? [] : was.run === r.run ? was.past : [was.photo, was.shown],
                since: now,
                alive: 0,
                amount: r.amount,
                moved: now,
                before,
                bid: null,
                bidSince: now,
                green: null,
                greenBid: null,
              };
        // The visitor opened another tab of the room: the car's number left the page, not the block.
        here.lot = r.lot ?? here.lot;
        if (r.photo !== null) {
          if (!here.past.includes(r.photo)) here.photo ??= r.photo;
          here.shown = r.photo;
        }
        if (here.amount !== r.amount) {
          here.amount = r.amount;
          here.moved = now;
          here.before = false;
        }
        if (here.amount !== null && !here.before && here.amount !== here.bid) {
          if (here.bid === null || here.amount > here.bid || now - here.moved >= LOWER_MS) {
            here.bid = here.amount;
            here.bidSince = here.moved;
          } else lowerAt = Math.min(lowerAt, here.moved + LOWER_MS);
        }
        if (r.green !== null && r.green !== here.green) {
          here.green = r.green;
          // At the first look at this room, the light may have been green for a while.
          here.greenBid = r.green && was ? here.bid : null;
          here.alive = now;
        }
        seen.set(room, here);
        const paused = r.pause ? (pauses.get(room) ?? now) : null;
        if (paused === null) pauses.delete(room);
        else {
          pauses.set(room, paused);
          here.alive = Math.min(now, r.pause!.until ?? paused + PAUSE_MOST);
        }
        if (now - Math.max(here.moved, here.alive) <= STILL_MS) moves = true;
        const { branch, lane, run, name, year, next, whole } = r;
        const { lot, photo, green, greenBid } = here;
        const pause = r.pause && paused !== null ? { prayer: r.pause.prayer, left: r.pause.until && Math.max(0, r.pause.until - now), age: now - paused } : null;
        facts.push({ branch, lane, run, lot, name, year, photo, green, next, whole, pause: r.pause });
        return [{ branch, lane, run, lot, name, year, photo, age: now - here.since, bid: here.bid, bidAge: now - here.bidSince, green, greenBid, next, whole, pause }];
      });
      if (!moves) return { tell: null, again: null };
      const carsNow = JSON.stringify(facts);
      const bidsNow = blocks.map((b) => b.bid).join();
      const due =
        carsNow !== cars ? now : bidsNow !== bids ? toldAt + BID_MS : toldAt < carsAt + SURE_MS ? carsAt + SURE_MS : toldAt + AGAIN_MS;
      const at = Math.max(due, notBefore);
      if (now < at) return { tell: null, again: Math.min(at, lowerAt) - now };
      if (carsNow !== cars) carsAt = now;
      cars = carsNow;
      bids = bidsNow;
      toldAt = now;
      return { tell: blocks, again: Math.min(now < carsAt + SURE_MS ? carsAt + SURE_MS : now + AGAIN_MS, lowerAt) - now };
    },
    /** The server heard the last one. */
    heard(): void {
      retry = 0;
    },
    /** It did not: it is told again, but not before this long (ms). */
    missed(now = Date.now()): number {
      cars = '';
      retry = Math.min(retry ? retry * 2 : RETRY_MS, RETRY_MOST);
      notBefore = now + retry;
      return retry;
    },
    /** What was told so far stayed in the browser, and now goes to the server (dev.ts): all of it is told again at the next look. */
    anew(): void {
      cars = '';
      retry = notBefore = 0;
    },
  };
}

/** What a page of Marhaba says of an end: that the sale of its room is over, or that the house sells nowhere now. */
export type EndSaid = 'room' | 'all';
/** It counts once it has stayed this long. A room says it ten seconds after the last car came up, which is still being sold then: about as
 *  long as such a car takes. The page that sells nowhere has all it shows as it opens, and nothing to keep its reader. */
const END_MS: Record<EndSaid, number> = { room: 75_000, all: 10_000 };
/** The server may not take it at once, as while another page still shows a car of that sale: told again this often, so many times. */
const END_AGAIN_MS = 60_000;
const END_TIMES = 10;

/** Follows what a page says of an end, and says when to tell the server. */
export function endTeller() {
  let mine: { what: string; at: number; left: number } | null = null;
  return {
    /** `said`: null while the page says none; `room`: the number of the room it is, when it has one. `again`: in how long (ms) to look
     *  again. */
    look(said: EndSaid | null, room: string | null, now = Date.now()): { tell: boolean; again: number | null } {
      const what = `${said} ${room}`;
      if (said === null) mine = null;
      else if (mine?.what !== what) mine = { what, at: now + END_MS[said], left: END_TIMES };
      if (!mine?.left) return { tell: false, again: null };
      if (now < mine.at) return { tell: false, again: mine.at - now };
      mine.left -= 1;
      mine.at = now + END_AGAIN_MS;
      return { tell: true, again: mine.left ? END_AGAIN_MS : null };
    },
    /** The server has it: there is no need to say it again. */
    heard(): void {
      if (mine) mine.left = 0;
    },
    /** As hallTeller's: the end counts again from the next look. */
    anew(): void {
      mine = null;
    },
  };
}
