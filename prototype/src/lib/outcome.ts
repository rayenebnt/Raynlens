// What became of a car once its turn in the hall, its lot or its bids are over: sold, or not. No house publishes its results, but
// what each lets everyone see tells them all the same, at once for some cars, some days later for others:
//
//   - the light of its hall (Marhaba, Al Qaryah, Gulf Cars Auction): green at the end, the highest bid wins the car;
//   - Copart says beside each car whether its seller has a minimum: with none, the highest bid wins it;
//   - nobody bid on it: it was not sold;
//   - it is for sale again: in a later sale of its hall, or on Emirates Auction under another number, a day or so after its close;
//   - it left the list of its sale before its turn (Gulf Cars Auction): its house withdrew it;
//   - Marhaba takes the cars sold off its lists, most of them within hours, and goes on showing the others there;
//   - Gulf Cars Auction takes every car off its site with its turn, and offers again, minutes after the sale, those it did not sell there.
//     Some of these leave in the next days, sold after all. Its room, open to its own bidders alone, says at once which ones are sold: they have
//     the green light then, whatever it was before (../extension/gc-room.ts).
//
// Until one of these comes, the seller has yet to accept the last bid, and that is what is said. What follows from the way a house
// does, and not from what it shows of that very car, is said as probable.
//
// Shared by the site and the extension (lib/car.ts resultOf), and by the server for the cars sold before (collector/src/recent.ts).

import type { House } from './lot.ts';

/** Marhaba opens a car of its hall at the starting price it announced for it, at this one without any; its bids go up by it (AED). */
const MH_STEP = 500;
/** That amount in the hall is the price the car was opened at, `start` being the one announced for that sale: nobody has bid. */
export const isOpening = (house: House, bid: number | null, start: number | null): boolean =>
  house === 'mh' && bid !== null && (bid <= MH_STEP || (start !== null && bid >= start && bid < start + MH_STEP));

/** What a hall shows of a car on its block. */
interface Shown {
  bid: number | null;
  start: number | null;
  green: boolean | null;
}
/** Nobody has bid on it there: it shows no amount, or the price the car was opened at. A room of Al Qaryah shows the starting price until somebody
 *  bids; its light, once green, tells that somebody did, at that very price. */
export const isUnbid = (house: House, { bid, start, green }: Shown): boolean =>
  bid === null || isOpening(house, bid, start) || (house === 'aq' && start !== null && bid <= start && !green);

/** The bids on a car of its hall were seen, or can be. Gulf Cars Auction shows them, with its light, in its room alone, to its own bidders: without
 *  that light, nobody was there, and no bid says nothing. */
export const tellsBids = (house: House, green: boolean | null): boolean => house !== 'gc' || green !== null;
/** Nobody has bid on it there, and that is known: not only that none was seen. */
export const hasNoBid = (house: House, { bid, start, green }: Shown): boolean => isOpening(house, bid, start) || (house === 'gc' && bid === null && green !== null);

/** Where the bids cannot be seen, a sale that has not begun has one of these numbers on its block: past them, it began before the site knew of it. */
const FIRST_RUNS = 5;

/** Nobody has bid on the car of that block, and it is the first one there: the sale has not begun, or that lane of it, though its room is open, as it
 *  may be for an hour. Where the bids cannot be seen, its place in the order is all that tells it. `others`: the other cars that go to that block;
 *  one of them came up before it, or has a smaller run number, when the sale goes on. */
export function isFirstUp(house: House, run: number, shown: Shown, others: Iterable<{ run: number | null; up?: string | number | null }>): boolean {
  if (tellsBids(house, shown.green) ? !isUnbid(house, shown) : run > FIRST_RUNS) return false;
  for (const o of others) if (o.up || (o.run !== null && o.run < run)) return false;
  return true;
}

/** Emirates Auction: the seller has yet to accept the highest bid of the car once it closes, says its page. */
export const asksSeller = (conditions: string[]): boolean => conditions.some((x) => /provider'?s approval/i.test(x));

export type Outcome = 'sold' | 'likely' | 'waiting' | 'unlikely' | 'unsold';

/**
 * What says so:
 *   light     the hall's light was green at the end
 *   pure      its seller had no minimum: the highest bid wins (Copart)
 *   firm      its page asked for no approval of its seller: the highest bid at the close wins
 *   left      its house stopped offering it within days of its turn, as it does with the cars sold
 *   away      it did not come back when the cars refused by their seller do
 *   seller    its seller has yet to accept the last bid
 *   approval  its house has yet to approve the highest bid (Al Wataneya)
 *   noLight   the light was not green at the end: at Al Qaryah, those cars nearly all come back in a later sale
 *   noBid     nobody bid
 *   again     it has been for sale again since
 *   back      its house offers it again, minutes after the sale (Gulf Cars Auction)
 *   kept      its house still offered it days after its turn
 *   withdrawn its house took it off the sale before its turn (Gulf Cars Auction)
 */
export type OutcomeWhy = 'light' | 'pure' | 'firm' | 'left' | 'away' | 'seller' | 'approval' | 'noLight' | 'noBid' | 'again' | 'back' | 'kept' | 'withdrawn';
export interface Result {
  is: Outcome;
  why: OutcomeWhy;
}

/** What is known of a car at the end of its turn, its lot or its bids, and since. */
export interface Ended {
  house: House;
  /** ms: since when that is over. */
  over: number;
  /** A bid was seen on it; false: none was, whether there were some or not. */
  bid: boolean;
  /** Nobody bid on it, and that is known. */
  none?: boolean;
  /** The light of its hall at the end; null when nobody saw it. Copart: green, its seller had no minimum; else its seller had one. */
  green?: boolean | null;
  /** Emirates Auction: its page asks for no approval of its seller. */
  firm?: boolean;
  /** Marhaba, Gulf Cars Auction: its house stopped offering it within KEPT_MS. */
  left?: boolean;
  /** It still offered it after KEPT_MS. */
  kept?: boolean;
  /** Gulf Cars Auction: it offers it again since the sale. */
  back?: boolean;
  /** It is, or was, for sale again since. */
  again?: boolean;
  /** Its turn never came: its house took it off the sale before. */
  withdrawn?: boolean;
}

const HOUR = 3_600_000;
/** Marhaba, Gulf Cars Auction: the cars sold have left its lists by then. */
export const KEPT_MS = 96 * HOUR;
/** Then its lists say whether it is still there, once they are read; without them, nothing says it. */
const KEPT_READ_MS = 24 * HOUR;
/** Emirates Auction: a car its seller did not let go is for sale again by then. */
export const AGAIN_MS = 48 * HOUR;
/** Al Wataneya: 21 working days at most to approve the highest bid. */
const APPROVAL_MS = 30 * 24 * HOUR;
/** Copart: a seller whose minimum was not reached has two working days to accept the highest bid. */
const DECIDES_MS = 4 * 24 * HOUR;

/** What became of the car, as far as anybody can tell at `now` (ms); null before the end, and when nothing tells. */
export function outcomeOf(e: Ended, now: number): Result | null {
  if (now < e.over) return null;
  if (e.again) return { is: 'unsold', why: 'again' };
  if (e.withdrawn) return { is: 'unsold', why: 'withdrawn' };
  if (e.house === 'cp') {
    // Its light says what it takes to win the car, bid or not. Without a bid seen, nobody may have been there to see one.
    if (!e.bid) return null;
    if (e.green) return { is: 'sold', why: 'pure' };
    return e.green === false && now - e.over < DECIDES_MS ? { is: 'waiting', why: 'seller' } : null;
  }
  // Gulf Cars Auction's light is green from the start for a car without a minimum: it takes a bid too.
  if (e.green && !(e.none && e.house === 'gc')) return { is: 'sold', why: 'light' };
  if (e.none) return { is: 'unsold', why: 'noBid' };
  const since = now - e.over;
  switch (e.house) {
    case 'mh':
      if (e.kept) return { is: 'unsold', why: 'kept' };
      if (e.left) return { is: 'likely', why: 'left' };
      return e.bid && since < KEPT_MS + KEPT_READ_MS ? { is: 'waiting', why: 'seller' } : null;
    case 'aq':
      return e.green === false ? { is: 'unlikely', why: 'noLight' } : null;
    case 'ea':
      if (!e.bid) return null;
      if (e.firm) return { is: 'sold', why: 'firm' };
      return since < AGAIN_MS ? { is: 'waiting', why: 'seller' } : { is: 'likely', why: 'away' };
    case 'aw':
      return e.bid && since < APPROVAL_MS ? { is: 'waiting', why: 'approval' } : null;
    case 'gc':
      if (e.kept) return { is: 'unsold', why: 'kept' };
      if (e.left) return { is: 'likely', why: 'left' };
      if (e.back) return { is: 'unlikely', why: 'back' };
      return e.bid && since < KEPT_MS ? { is: 'waiting', why: 'seller' } : null;
    default:
      return null;
  }
}

/** Bought, or most likely so. */
export const isSold = (is: Outcome | null | undefined): boolean => is === 'sold' || is === 'likely';
