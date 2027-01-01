// Where each sale in the hall stands: the car on its block and the highest bid on it, as the extension reads them in the live
// room of the house (../../prototype/src/extension/hall.ts) in the browser of someone of the team who has it open, told at once to
// everyone who follows the site. As soon as a bid is called, or the hall goes on to the next car, the site shows it too.
//
// Marhaba shows its live rooms to everyone on a page of its site, each with the car on its block: the server reads it every few seconds
// around its sales (../../collector/src/mhrooms.ts), and follows by itself every hall nobody of the team is in, that much behind it (opened).
// That page says, too, which sales have begun, whatever the hour they were announced for, and which are over. Al Qaryah has no such page.
//
// A hall that stands still in its open room makes a pause its house does not say: the site says since when nothing has moved (still). Known by
// that page of Marhaba's, and of a lane of Al Qaryah as long as the other one moves in the same page: else that page may have stopped.
//
// Only where the sale stands is taken: the car's run and lot numbers, its name and its year, the address of its photo, the amount of
// the highest bid, the hall's light (green: that bid wins; else the seller has yet to accept it), the numbers of the cars the room
// lists after it, in their order, and that the sale is paused, for the prayer or not, until when. Never who bids, nor anything of the
// person whose room is read. When nothing tells where a sale stands, it is not known, and the site says so: nothing is guessed from the
// time gone by.
//
// A car the site does not have is shown all the same, on the block and among the last that came up: its photo as the room shows it, its
// make and model among those the site knows, its year, the bids and the light. Should the site have it a moment later, by its number at
// the house, what was seen of it is that car's. The photo tells a car the site has, too, when its house calls it at another number
// than its own.
//
// Several people may have the same room open, and one of their pages may have stopped moving, or lag behind: each says how
// long its car has been on the block, and its bid at that amount. The last car to come up is the one that counts; the bids are
// those of one page, until another shows a higher one, moved later, or that page says nothing any more (hear). The light is green
// from the first page that shows it so, until such a page no longer does (shine). A pause ends when a page that showed it says
// so, or with a bid made since (rest).
//
// Al Qaryah sells on two lanes at the same time, each with its block, its bids and its light: each is followed for its own. All
// the cars of the sale have one series of run numbers, a stretch of it for each lane (lib/block.ts lanesOf). Where one lane stands
// says nothing of the cars of the other, nor of a car whose lane is not known.
//
// Marhaba may put its cars in another order until its hall opens, when their numbers can no longer be read (../../collector/src/marhaba.ts,
// wholeLate): one whose number is that of another car, which comes up at it, is still to come, wherever the hall is (twinsOf).
//
// Not all of Al Qaryah's are to be believed either: its list gives some of them to two cars. One comes up at it, the other later, at a
// number nobody had: nothing says which. The number of such a car is set aside (HallSale.given), and its place is not known: once the
// other one came up at it (twinsOf), when it is of the other lane (strays), or when the list of the cars to come still shows it well
// after the hall was past it (read). That list is read whenever somebody opens it with the extension (listed). With nobody there to
// see which of the two came up, both seem to have had their turn, until the house gives one of them the number nobody had (moved), or
// until it comes up there (carIn).
//
// What is seen of each car stays with it: its run number, when it came up, the last bid on it and the light, then, once the hall
// has gone on or the room no longer lists it, that its turn is over. The site then stops offering it.
//
// A room may open well before its sale: Al Qaryah's then shows the first car of each lane, waiting, with the bids already made online.
// The hall goes from the announced hour on; before it, only once other cars have come after that one (waits).
//
// A sale often ends long before the time its house announced, and no house says it. It is over, and the site closes it, with the cars
// nobody saw there, those its house added to it late among them:
//   once its last car has come up, on each of its lanes, and no room has said anything for a while (endedAt);
//   as soon as Marhaba's room shows no car any more, but that the sale has ended, or its page that it sells nowhere now (finished);
//   or once that room is no longer on the page of those that are open (opened);
//   with nobody there, once Marhaba's lists say of no car of it that it waits for its turn (turns);
//   Al Qaryah says nothing of that kind: with nobody there, once the cars left have had the time to come up (endGuessed).
// Else it closes some time after its announced end (mhSaleOver), later when its cars still come up by then (putOff). It opens again when
// others come up (goesOn).
//
// Each lane of Al Qaryah ends at its own time, hours apart at times: one whose last car has come up, and where nothing has moved since for a
// while, is over, and the site closes it while the other one goes on (close). It opens again with a bid, another car, or more cars to come.
//
// The number of a sale's room is in the address of its page; Al Qaryah's lists give it too, before the sale, and Marhaba's page of those
// that are open. With it, the site and the extension lead straight there (rooms), and what Marhaba's says of the end is that of its own sale.
//
// Marhaba sells in Oman too, which the site leaves out: a page of its rooms may show such a hall beside those of the sales it has, or alone.
// That one is none of theirs (isAbroad), nor is any other whose sale the site does not have: its number tells it, by the page of those that are
// open (Rooms.others). Should one have been taken for a sale of the site before that is known, what was seen there is forgotten (forget).
//
// Copart sells online alone, on up to five lanes at the same time. Its live page says more than any room: the number of the car on the block, and
// of every car still to come on that lane, in their order. Its cars are known by their numbers alone, those of a lane by what it lists; and a
// car it lists no more has had its turn, or was withdrawn. Beside each car, it says whether its seller has a minimum: that is its light (green:
// none, the highest bid wins). A lane is over once its page lists nobody after the car on its block, and nothing moves any more; the sale, once
// all its lanes are. Nobody follows it but the browsers of the team: with none, it is over once the cars left have had the time to come up
// (endGuessedOnline).
//
// Gulf Cars Auction's public lists say where its hall stands: a car leaves them as soon as its turn is over, so the first one left is on the block,
// the others come after it in their order, and the sale is over once none is left. The server looks every few seconds (../../collector/src/gulf.ts),
// and follows that hall by itself (gulf). They do not say the bids, which its room shows, with its light, to those who have an account there: with
// nobody of the team in it, none is ever shown, nor taken as missing, and what was seen of the car on the block is forgotten, for its last bids were
// not. A page of that room is the one that counts while somebody has it open, the hall going there as it is seen. It names its cars by their places
// in the order alone: those lists tell which they are (numbered).
import type { AqRoom } from '../../collector/src/alqaryah.ts';
import type { GcHall, GcTurn } from '../../collector/src/gulf.ts';
import { dubaiDay, inOman } from '../../collector/src/marhaba.ts';
import type { MhRoom } from '../../collector/src/mhrooms.ts';
import { MH_OVERRUN_HOURS, plannedOver, saleOverAt } from '../../collector/src/view.ts';
import type { HallSale, SnapshotLot } from '../../collector/src/view.ts';
import type { PhotoSpot } from '../../collector/src/sheets.ts';
import type { HallCar, Store } from '../../collector/src/store.ts';
import { cameUp, carOnBlock, inLane, isNamed, laneIn, lanesAt, type Lane } from '../../prototype/src/lib/block.ts';
import { carOf, isAbout, maxBidOf, turnResult } from '../../prototype/src/lib/car.ts';
import { makeName } from '../../prototype/src/lib/makes.ts';
import { isFirstUp, type Result } from '../../prototype/src/lib/outcome.ts';
import { ALONE, type Feed } from './feed.ts';

/** The houses whose cars come up one after another: in the hall, and online alone (Copart). */
export const HALL_HOUSES = ['mh', 'aq', 'cp', 'gc'] as const;
export type HallHouse = (typeof HALL_HOUSES)[number];
/** Those whose lists give the car on the block and every one to come by their own numbers, in their order: nothing there is told by a car's name,
 *  its photo, nor the numbers of the order. */
const isListed = (house: HallHouse): house is 'cp' | 'gc' => house === 'cp' || house === 'gc';

/** The car on a block, as a room shows it. */
export interface Block {
  /** The branch the room is of, as it names it: "Sharjah Al Sajaa Branch". */
  branch: string | null;
  /** Al Qaryah, Copart: which of the sale's lanes the block is of, "a" for its "lane-a". Null at a house that names none. */
  lane: string | null;
  run: number;
  /** The car's own number at the house, when the room gives it: on its page (Al Qaryah), or by its list of the cars to come,
   *  which the car has just left (Marhaba). */
  lot: number | null;
  /** The car as the room names it ("TOYOTA CAMRY"), and its year. */
  name: string | null;
  year: number | null;
  /** The address of its photo, which the room shows to everyone. Absent when it shows none yet, or still that of the car before,
   *  and from an extension that does not say it yet. */
  photo?: string;
  /** How long it has been on the block, as far as the sender saw (ms). */
  age: number;
  /** AED: the highest bid on it, the amount only, and how long the room has shown it (ms). Null when the room shows none, or
   *  still that of the car before, and from an extension that does not say it yet. */
  bid: number | null;
  bidAge: number;
  /** The hall's light for it: green, the highest bid wins; else the seller has yet to accept that bid. Absent when the room
   *  says nothing of it, and from an extension that does not say it yet. `greenBid`: AED, the highest bid as the sender saw it
   *  turn green; null when it was so already as the page opened. */
  green?: boolean;
  greenBid?: number | null;
  /** The cars to come after it, by their own numbers at the house, in the order the room lists them; empty when it does not. As a page of Gulf
   *  Cars Auction's room says it, by their run numbers (numbered). */
  next: number[];
  /** The room says that these are all the cars to come; Copart's, of an empty list too: the car on the block is then the last one. */
  whole: boolean;
  /** The sale is paused: for the prayer or not, for how long still (ms; null when the room does not say), and how long the
   *  sender has seen it. Null while the sale goes on; absent from an extension that does not say it yet. */
  pause?: { prayer: boolean; left: number | null; age: number } | null;
}

/** What is shown of a car the site does not have: its run number; its make and its model, when the site knows them, its year and its
 *  photo, when its room gives them; when it came up (UTC), the last bid seen on it (AED), and the hall's light. */
export interface HallOther {
  run: number;
  make: string | null;
  model?: string;
  year: number | null;
  photo?: PhotoSpot;
  since: string;
  bid: number | null;
  green: boolean | null;
}

/** Where a sale stands, as the site is told (../../prototype/src/lib/halls.ts). */
export interface HallNow {
  house: HallHouse;
  sale: number;
  /** Of a sale on several lanes at once, which one ("a"), and the run numbers that go to it as far as is known (lib/block.ts
   *  Lane). Null at a house that has one: every car is of it. */
  lane: string | null;
  from: number | null;
  to: number | null;
  /** The run number of the car on the block. */
  run: number;
  /** The furthest one its lane has come to, when that is another one: the hall called back a car it had left aside. */
  reached?: number;
  /** That car, by its number at the house; null when the site does not have it. */
  id: number | null;
  /** Then its make and its model, when the site knows them, its year, its photo, when its room shows one, the highest bid on it
   *  (AED), and the hall's light, null when it is not known. The bids on a car the site has, and its light, come with the car
   *  (feed.ts, 'hallbid', 'lots'). */
  make: string | null;
  model?: string;
  year: number | null;
  photo?: PhotoSpot;
  bid: number | null;
  green: boolean | null;
  /** UTC: when it came up. */
  since: string;
  /** Nobody has said where the sale stands for a while: it may have gone on since. Or its lane is over (`ended`). */
  lost: boolean;
  /** The last cars that came up on that block before it and that the site does not have, the last one first; left out when there are
   *  none. */
  gone?: HallOther[];
  /** The cars to come after it, by their numbers at the house, in their order; empty when the room does not list them. */
  next: number[];
  /** The run numbers, from the one on the block on, of the cars the site leaves out on purpose, as they stand in Oman (../../collector/src/marhaba.ts
   *  MhCar oman): nothing else is told of them, and those that came up are not in `gone`. Left out when there are none. */
  aside?: number[];
  /** The sale is paused: for the prayer or not, and when it resumes (UTC), null when the room does not say. With nobody in the
   *  room any more (`lost`), as it last said, until then. Null while the sale goes on. */
  pause: { prayer: boolean; until: string | null } | null;
  /** The server follows the hall by itself, by its house's page, every so many seconds; left out while somebody is in the room, whose
   *  page says each change at once. */
  every?: number;
  /** UTC: since when nothing has moved in a hall, though its room is open: neither the car on the block, nor its bid. Left out while something
   *  does, and during a pause. Of one somebody's page shows, known as long as another one moves there: else that page may have stopped. */
  still?: string;
  /** UTC: when something last moved on a lane that is over, its last car having come up, while its sale goes on, on another one. Left out
   *  while it goes. */
  ended?: string;
}

/** The last bid seen on a car in the hall (null before the first), whether it is on the block now, as someone in the room says,
 *  whether its turn is over, and what became of it then, with what tells it (lib/outcome.ts), left out when nothing does. */
export interface HallBid {
  bid: number | null;
  on: boolean;
  done: boolean;
  result?: Result;
}

/** A car on a block, or about to come up there: its number at the house, how many cars away its turn is (1: just after the one on
 *  the block; 0: that one), its run number, its name and its max bid as the site gives them. */
export interface HallCarAhead {
  id: number;
  n: number;
  run: number;
  name: string;
  year: number | null;
  /** AED: 0 when no bid leaves a profit, null without a forecast; left out for a plan that does not show it (web.ts). */
  max?: number | null;
  /** That bid is one more or less (« ≈ »). */
  about?: true;
}

/** One of the halls: its sale, and its lane when the sale has several. */
export type Hall = Pick<HallNow, 'sale' | 'lane'>;

/** What is to come on a block (ahead), as the extension's alert reads it (../../prototype/src/extension/passing.ts). */
export interface HallAhead extends Pick<HallNow, 'house' | 'sale' | 'lane' | 'pause'> {
  branch: string | null;
  /** UTC: since when nothing says where it stands, or since the sale started so; null while somebody is in its room, while the server
   *  follows it by itself, and as long as that room is not open. */
  empty: string | null;
  /** UTC: since when the server follows it by itself, a few seconds behind the hall; left out while somebody is in its room. */
  alone?: string;
  /** The car on it, when the site has it, and the next ones, the first first; none while nobody is in its room. */
  soon: HallCarAhead[];
  /** Every car whose turn is still to come there, by their numbers at the house, the first first. */
  left: number[];
  /** How many cars have come up there in a row that the site does not have, up to the one on the block; left out when it has that one. */
  unknown?: number;
}

/** A car is about to come up with so few before it. The extension tells of one a little nearer: until it is this far again, it is not
 *  told twice. */
const SOON = 10;

/** A car's last bid is among those of the hall (bids) this long after its turn, for the pages that follow it to have it. */
const LATELY_MS = 10 * 60_000;
/** Cars listed after the one on the block, at most: a sale of a whole day has some five hundred. */
const MOST_NEXT = 900;
/** A bid in dirhams, at most: no car of these sales comes near it. */
const MOST_BID = 10_000_000;
/** The address of a photo, at most: this many characters. */
const PHOTO_MOST = 400;
/** The cars the site does not have, once they came up on a block: the last ones are shown, this many. */
const GONE_MOST = 5;
/** The page whose bids are followed is gone after this long without a word: it says something every half minute (hall.ts), once a
 *  minute when its tab is hidden. */
const SILENT_MS = 70_000;

/** Without news for this long, where a sale stands is not known any more. A room says it every half minute at least
 *  (hall.ts), once a minute when its tab is hidden. */
export const NEWS_MS = 100_000;
/** A car stays on the block this long at least: before, its number and its name may not have changed together. */
const SETTLED_MS = 5_000;
/** The list of the cars to come is whole when it holds at least this share of the cars left in the sale, but a few: some are
 *  withdrawn. Else a car that is not in it may still be to come. */
const WHOLE_SHARE = 0.7;
const WHOLE_LESS = 3;
/** And nothing hides some of them when so few are missing: those were withdrawn. */
const FEW_SHARE = 0.05;
/** Without that list, a car's turn is over once the hall is this far past its place: the run order may have moved a little. */
const NEAR = 3;
/** The cars come up in their run order, one missing now and then. Another move (back, or far ahead) must last this long. */
const STEP = 10;
const ODD_MS = 10_000;
/** A pause, at most: what a page says beyond is not taken. */
const PAUSE_MOST = 4 * 3_600_000;
/** Two pages give the end of a pause a little sooner or later: they read it on a countdown, which runs late in a hidden tab. */
const SOONER_MS = 10_000;
const LATER_MS = 75_000;
/** A bid made this long after a pause began says that it is over: one made just before may still be on its way. */
const RESUMED_MS = 15_000;
/** The cars a room shows and the site lacks are told again after this long. */
const LACKS_MS = 60_000;
/** The last car of a sale has come up, and nothing was said of it for this long: the sale is over. Whoever followed it may have
 *  left as that car came up, before its last bids. */
export const ENDED_MS = 5 * 60_000;
/** How long before its announced start a sale's room may open; and how late, at most. */
const EARLY_MS = 3_600_000;
const LATE_START_MS = 3_600_000;
/** A room opened before its sale shows the first car of its lane, which waits for the hour. The hall goes from that hour on; before it, only
 *  once this many cars have come after that one. */
const AFTER_FIRST = 2;
/** The least time its cars take, one with another: a sale cannot be over before that. */
const CAR_LEAST_MS = 30_000;
const HOUR = 3_600_000;
/** A car that comes up this close to the end its sale was given: the sale is not about to be over. */
const LATE_MS = HOUR;
/** A room that lists this many cars to come is not at the end of its sale, whatever the lists say (turns): a few may be left there. */
const SOME_NEXT = 3;
/** A sale taken as over goes on when a page shows it moving: another car, or another bid, this many times (stirs). A room that has closed
 *  may show any car, once. */
const STIRS = 3;
/** The site has all the cars of a lane when their numbers are at least this share of those up to the last one: its house leaves out a few.
 *  Else that one may not be the lane's last. */
const KNOWN_SHARE = 0.85;
/** Its house has said the lane of its cars when at least this share of the last ones, by their numbers, have one: so many of them. */
const NAMED_SHARE = 0.75;
const LANE_ENDS = 20;
/** For how long a pause holds a lane of Al Qaryah that has had its last car: longer than a prayer. Its room gives no end to it, and may show
 *  it for good. */
const PAUSE_HELD_MS = 30 * 60_000;
/** The time Al Qaryah's cars take, one with another, a start that comes late and pauses included: a little more than on any of its sales
 *  seen until now. A sale's own pace counts instead once this many of its cars were seen (PACED), within these limits. */
const PACE_MS = 3.5 * 60_000;
const PACED = 10;
const PACE_LEAST_MS = 60_000;
const PACE_MOST_MS = 6 * 60_000;
/** And some more time, for the cars it calls back at the end. */
const SPARE_MS = HOUR;
/** A lane nobody was in, with fewer cars than this on the site: it may have others. */
const LANE_LEAST = 80;
/** Copart: a lane that lists nobody after the car on its block is over once nothing has moved there for this long: each bid on that car
 *  starts a countdown of some seconds. */
const LAST_MS = 2 * 60_000;
/** And its sale, with the lanes nobody opened, this long after the last of the others; or as soon as they are, when so few of its cars
 *  are not known to have come up (this many, or this share). They end about together. */
const OTHERS_MS = 45 * 60_000;
const OTHERS_LEAST = 5;
const OTHERS_SHARE = 0.05;
/** The time its cars take, one with another, with nobody there to see it; a lane's own pace counts instead once known, within these limits;
 *  and some more time. */
const FAST_MS = 60_000;
const FAST_LEAST_MS = 20_000;
const FAST_MOST_MS = 3 * 60_000;
const FAST_SPARE_MS = 20 * 60_000;
/** A list of cars comes in several requests: it is read once nothing more of it has come for this long. It is kept a little for the
 *  room that opens just after it. */
const LISTED_MS = 5_000;
const LIST_KEPT_MS = 10 * 60_000;
/** A car read a shorter time before may be on that list too: the extension does not send it again so soon (estimates.ts FRESH_MS). */
const RESENT_MS = 12 * 60_000;

/** Marhaba's page of its live rooms (opened) is read this often while one of them is open and nobody's browser follows it; else this
 *  often; and to make sure that one has closed. */
const OWN_MS = 10_000;
const ROOMS_MS = 60_000;
const SURE_MS = 20_000;
/** A room that has not moved for this long, but in a pause, stands still. The extension says nothing more of it then, unless another one of its
 *  page moves (hall.ts there): that page may have stopped, while this one is made anew each time. */
const STILL_MS = 6 * 60_000;
/** Before the sale's first bid, that is as it goes: a room may open an hour early. Its page most likely stays open, and speaks up as soon as something
 *  moves: it is taken as there for this long after its last word, then as left. */
const QUIET_MS = 15 * 60_000;
/** Somebody's page that has been behind it for this long has stopped. */
const STUCK_MS = 30_000;
/** A room no longer there for this long has closed; one of a sale that is paused, this long; and any of them, this long, when that page shows
 *  none at all: it happens to, for some seconds, in the middle of several sales. */
const SHUT_MS = 40_000;
const PAUSED_SHUT_MS = 10 * 60_000;
const NONE_SHUT_MS = 3 * 60_000;
/** Which rooms are open is known for this long after a reading, and from this long before the hour of a sale. */
const OPEN_KEPT_MS = 5 * 60_000;
const OPEN_BEFORE_MS = 2 * 60_000;
/** The name its readings go by, among those of the pages that show a room (Said.page): none of a browser's is like it. */
const OWN = 'its house';

/** Gulf Cars Auction's list of a sale, as the server last looked at it, says which cars are left for this long: it looks every few seconds, but when
 *  that house does not answer. */
const LOOK_MS = 2 * 60_000;
/** A car whose turn is over leaves that list some seconds later: one still there after this long was put back in the sale. */
const STILL_LISTED_MS = 90_000;
/** A page of its room says something at least every 25 s (extension/hall.ts): silent for longer than this as a car's turn ended, it was closed
 *  before, and nobody saw its last bids. */
const HEARD_MS = 40_000;
/** A house whose own lists say nothing of the bids, nor of the light: only its room does. */
const isMute = (house: HallHouse): boolean => house === 'gc';
/** Neither the bids on a car nor its light were seen. */
const UNSEEN = { bid: null, green: null, greenBid: null } as const;

/** Letters and digits only, in capitals: "Mercedes-Benz" and "MERCEDES BENZ" alike. */
const bare = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** The words of a name, each as `bare` writes it. */
const wordsOf = (s: string | null) => (s ?? '').split(/[^\p{L}\p{N}\p{M}]+/u).map(bare).filter(Boolean);
/** How many of the first words make up that name, however each is written ("Mercedes-Benz", "MERCEDES BENZ"); 0 when they do not. */
function wordsIn(words: string[], name: string | null): number {
  const n = bare(name);
  let said = '';
  return n ? words.findIndex((w) => (said += w) === n) + 1 : 0;
}

const whole = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() && v.length <= 80 ? v.trim() : null);

/** The pause a page says: none (null), or nothing about it (undefined). */
function pauseOf(v: unknown): Block['pause'] {
  if (v === null) return null;
  if (typeof v !== 'object') return undefined;
  const { prayer, left, age } = v as Record<string, unknown>;
  const ms = (x: unknown) => (typeof x === 'number' && x >= 0 && x <= PAUSE_MOST ? x : null);
  return { prayer: prayer === true, left: ms(left), age: ms(age) ?? 0 };
}

/** What the extension says of the live room its reader has open. */
export interface Said {
  house: HallHouse;
  /** The name that page goes by, one drawn at random as it opens, to tell it from another's. */
  page: string;
  /** The car on each block it shows. */
  blocks: Block[];
  /** Marhaba: it shows no car any more, but that the sale of this room has ended ("room"), or that the house sells nowhere now ("all"). */
  ended?: 'room' | 'all';
  /** The number of the sale's room, in the address of the page. */
  room?: string;
}

/** The number of a room (../../prototype/src/extension/aq.ts, mh.ts); at Gulf Cars Auction, that of its sale (gc.ts there). */
const ROOM = /^[0-9a-f]{24}$/;
const GC_ROOM = /^[1-9]\d{0,7}$/;

/** What the extension sends (Said). Null for anything else, and for a page of Gulf Cars Auction that does not say the one sale it shows: nothing else
 *  of that room tells it. */
export function blocksOf(data: unknown): Said | null {
  const o = data as { house?: unknown; page?: unknown; blocks?: unknown; ended?: unknown; room?: unknown } | null;
  const house = HALL_HOUSES.find((h) => h === o?.house);
  if (!house || !Array.isArray(o?.blocks) || o.blocks.length > 8) return null;
  const room = typeof o.room === 'string' && (house === 'gc' ? GC_ROOM : ROOM).test(o.room) ? o.room : undefined;
  if (house === 'gc' && (room === undefined || o.blocks.length > 1)) return null;
  const ended = house === 'mh' && !o.blocks.length && (o.ended === 'room' || o.ended === 'all') ? o.ended : null;
  if (!o.blocks.length && !ended) return null;
  const blocks = o.blocks.flatMap((x: unknown): Block[] => {
    const b = (x ?? {}) as Record<string, unknown>;
    const run = whole(b.run, 1, 3_000);
    const age = typeof b.age === 'number' && b.age >= 0 ? Math.min(b.age, 12 * HOUR) : null;
    if (run === null || age === null) return [];
    const next = Array.isArray(b.next) ? [...new Set(b.next.slice(0, MOST_NEXT).flatMap((n: unknown) => whole(n, 1, 1e12) ?? []))] : [];
    const bid = whole(b.bid, 1, MOST_BID);
    const green = typeof b.green === 'boolean' ? b.green : undefined;
    const photo = typeof b.photo === 'string' && b.photo && b.photo.length <= PHOTO_MOST ? b.photo : undefined;
    const pause = pauseOf(b.pause);
    return [
      {
        branch: text(b.branch),
        lane: laneIn(text(b.lane)),
        run,
        lot: whole(b.lot, 1, 1e12),
        name: text(b.name),
        year: whole(b.year, 1950, 2100),
        ...(photo !== undefined && { photo }),
        age,
        bid,
        // A bid on this car came after the car. Without its age, it has stood as long as the car: any other counts more.
        bidAge: bid !== null && typeof b.bidAge === 'number' && b.bidAge >= 0 ? Math.min(b.bidAge, age) : age,
        next,
        whole: b.whole === true && (next.length > 0 || house === 'cp'),
        ...(green !== undefined && { green, greenBid: green ? whole(b.greenBid, 1, MOST_BID) : null }),
        ...(pause !== undefined && { pause }),
      },
    ];
  });
  return {
    house,
    page: typeof o.page === 'string' && /^[a-z0-9]{1,32}$/.test(o.page) ? o.page : '',
    blocks,
    ...(ended && { ended }),
    ...(room !== undefined && { room }),
  };
}

type HallLot = SnapshotLot & { sale: HallSale };

/** What is kept of a car as seen in the hall. The lane is kept with a car seen on its block: before that, it is what its page says,
 *  which may still change. */
const keptOf = ({ id, sale: s }: HallLot) => ({
  sale: s.id,
  car: id,
  run: s.run,
  up: s.up ?? null,
  done: s.done ?? null,
  bid: s.bid ?? null,
  green: s.green ?? null,
  greenBid: s.greenBid ?? null,
  lane: s.up ? (s.lane ?? null) : null,
  given: s.given ?? null,
});

/** What tells a photo from another: the end of the name it is kept under, whatever the number it is kept with (photos.ts). */
const tailOf = ({ sheet }: PhotoSpot) => sheet.slice(sheet.lastIndexOf('-'));

/** When a sale is surely over (ms): some time after its announced end, or after the one its hall gave it since (putOff). A sale seen
 *  to end before that may still go on. */
const overOf = (house: HallHouse, s: HallSale): number => Math.max(plannedOver(house, s), saleOverAt(house, s));

/** The sale of Al Qaryah on that day in the Emirates: it holds one a day at most (../../collector/src/view.ts aqSaleId). */
const aqSaleOn = (day: string) => Number(day.replaceAll('-', ''));

/** The cars to come of a room further on in the sale: some of those there were before, and no other. */
function isAfter(next: number[], before: number[]): boolean {
  const was = new Set(before);
  return next.length > 0 && next.length < before.length && next.every((n) => was.has(n));
}

export function createHalls({
  feed,
  store,
  log,
  lacks,
  photoOf = () => null,
  now = Date.now,
}: {
  feed: Pick<Feed, 'hallCars' | 'hallSales' | 'seenInHall' | 'hallEnd'>;
  store: Pick<Store, 'saveHallCars' | 'saveHallEnd' | 'saveHallRoom' | 'hallRooms' | 'aqSeen' | 'mhInOman'>;
  log: (msg: string) => void;
  /** Hears of the cars the room of a sale shows, on its block or to come, that the site does not have in that sale: by their
   *  numbers at the house, at once, then every LACKS_MS while the site still lacks them. */
  lacks?: (house: HallHouse, sale: number, cars: number[]) => void;
  /** Where the site finds the photo a room shows, by the address the room gives it; null when it is none of that house's cars'
   *  (photos.ts spotOfHall). Not Copart's: the extension sends its cars' photos itself (photos.ts keepSent); nor Gulf Cars Auction's, whose
   *  lists have those of all the cars of its sale. */
  photoOf?: (house: Exclude<HallHouse, 'cp' | 'gc'>, url: string) => PhotoSpot | null;
  now?: () => number;
}) {
  interface At {
    house: HallHouse;
    sale: number;
    /** Of a sale on several lanes at once, which one, and the run numbers that go to it (reach); null when no room has named it. */
    lane: string | null;
    from: number | null;
    to: number | null;
    run: number;
    /** The furthest run number it has come to (HallNow); and how many cars have come up in a row, each at the number after the last. */
    reached: number;
    row: number;
    /** The cars that have the run number of the one on the block, as their house lists them, and did not come up at it (twinsOf). */
    twins: number[];
    id: number | null;
    /** Its number at the house, whether the site has it or not; null when it is not known. */
    lot: number | null;
    /** The site knows it by its number at the house or by its photo, not by its name alone; and what was kept of it before it came
     *  up, null when that is not known. */
    sure: boolean;
    was: HallCar | null;
    /** The first photo its room showed of it; and what tells that of the car that was there before (tailOf), null when it is not
     *  known. */
    photo: PhotoSpot | null;
    before: string | null;
    /** Its name and its year, as its room gives them: the name is never shown. Its make and its model among those the site knows, of a
     *  car it does not have (HallNow). */
    name: string | null;
    year: number | null;
    make: string | null;
    model: string | null;
    since: number;
    /** The highest bid on it, and when it moved to that amount; null while no room has shown one. */
    bid: number | null;
    bidSince: number;
    /** The hall's light for it, null while no room has said; the highest bid as it turned green, when a page saw it; the pages
     *  that showed it green, and when one last did. */
    green: boolean | null;
    greenBid: number | null;
    lit: Set<string>;
    litAt: number;
    /** The page whose bids are followed, and when it last said something. */
    page: string;
    pageAt: number;
    /** When a room last showed it. */
    seenAt: number;
    lost: boolean;
    /** Since when the server alone says where it stands (opened); null while somebody's page does. */
    own: number | null;
    /** When something last moved there: its car, its bid, its light, or a pause that began or ended; since when nothing has, for STILL_MS at
     *  least (HallNow.still); and since when its lane is over, while the sale goes on, on another one (HallNow.ended), with the cars that had
     *  not come up by then: their turn is over too, unless it goes on. */
    moved: number;
    still: number | null;
    closed: number | null;
    left: Set<number>;
    /** Since when nothing had moved there as its room fell silent, its sale not begun (QUIET_MS). Null when it is not why it did, or while it speaks. */
    quiet: number | null;
    /** When the sale is surely over; and when it was seen to end, before that: null while it goes on. */
    over: number;
    ended: number | null;
    next: number[];
    whole: boolean;
    /** The place of the sale's last car, by the last whole list a room gave of the cars to come. Null before one. */
    last: number | null;
    /** A room showed it since the server started: before that, whether others were still to come is not known. */
    told: boolean;
    /** Its pause: when it began, when it ends (null: not said) by the page that said it, the pages that show it, and when one
     *  last did. */
    pause: { prayer: boolean; since: number; until: number | null; by: string; pages: Set<string>; at: number } | null;
    /** When the sale last came out of one: a page that still shows a pause begun before no longer follows it. */
    woke: number;
    /** The last cars that came up before it and that the site does not have, the last one first. */
    gone: Gone[];
  }
  /** How far a hall has come (wayTo). */
  type Way = Pick<At, 'run' | 'reached' | 'row'>;
  /** A car the site does not have, as it was on the block, and until when. */
  type Gone = Pick<At, 'run' | 'lot' | 'name' | 'make' | 'model' | 'photo' | 'year' | 'since' | 'bid' | 'green' | 'greenBid'> & { until: number };
  /** Each lane of each sale, by its key (keyOf). */
  const halls = new Map<string, At>();
  /** The sales a branch's room was seen selling, by the cars known there: `<house> <branch>`. */
  const branches = new Map<string, Set<number>>();
  /** The last list of the cars to come of a sale of Al Qaryah (listed): those it shows, by their numbers at the house, when it came
   *  in, and the lanes it was read for. */
  const lists = new Map<number, { cars: Set<number>; at: number; read: Set<string | null> }>();
  /** What each sale of Gulf Cars Auction under way still had as the server last looked, and when (gulf): the cars to come, the one on its block first,
   *  and those the hall left aside. `passed`: the car a page of its room shows, once it has left that list, and those that were the first there since. */
  const looks = new Map<number, Pick<GcHall, 'left' | 'aside'> & { at: number; passed: { car: number; firsts: Set<number> } | null }>();
  /** The numbers of the houses' rooms, by sale (Said.room). */
  const rooms: Record<HallHouse, Map<number, string>> = { mh: store.hallRooms('mh'), aq: store.hallRooms('aq'), cp: new Map(), gc: new Map() };
  /** The sales of Marhaba none of whose cars waits for its turn any more, by its lists, and since when (ms). */
  const emptied = new Map<number, number>();
  /** The car each lane of a sale showed before its hour (`at`, ms), by its key (keyOf), and how many came after it (waits). */
  const waiting = new Map<string, { at: number; run: number; after: number }>();
  /** Marhaba's live rooms as its page last showed them (opened): when; the number of each that was open, by sale; those of sales the site does not
   *  have; the car on the block there, its bid and its light, and since when it shows them; the sales whose room was not there, since when; those
   *  taken as over since their room had gone; and whether it showed no room at all. */
  const open = {
    at: -Infinity,
    none: false,
    rooms: new Map<number, string>(),
    others: new Set<string>(),
    blocks: new Map<number, OnPage>(),
    without: new Map<number, number>(),
    closed: new Set<number>(),
  };
  interface OnPage {
    run: number;
    car: number | null;
    since: number;
    bid: number | null;
    bidSince: number;
    green: boolean | null;
    paused: number | null;
  }
  /** What the site was last told of the sales whose room is not open (shut). */
  let shutSaid = '';
  /** What each page last showed of a sale taken as over, by sale (keyOf), and how many times that changed (stirs). */
  const stirring = new Map<string, Map<string, { run: number; bid: number | null; times: number }>>();
  const listeners = new Set<(halls: HallNow[]) => void>();
  /** Since when this server listens to the rooms: who was in one before is not known. */
  const born = now();

  /** The cars of a house's sales under way, its room open already or not, by sale. */
  function underWay(house: HallHouse): Map<number, HallLot[]> {
    const t = now();
    const out = new Map<number, HallLot[]>();
    // One that was seen to end after its cars came up late may still go on as long as it is followed.
    const still = new Map([...halls.values()].flatMap((x) => (x.house === house ? [[x.sale, x.over] as const] : [])));
    for (const l of feed.hallCars(house)) {
      const s = l.sale;
      if (!s || s.undated || Date.parse(s.at) - EARLY_MS > t || Math.max(overOf(house, s), still.get(s.id) ?? 0) <= t) continue;
      const cars = out.get(s.id);
      if (cars) cars.push(l as HallLot);
      else out.set(s.id, [l as HallLot]);
    }
    return out;
  }

  const keyOf = (house: HallHouse, sale: number, lane: string | null) => `${house}-${sale}${lane === null ? '' : ` ${lane}`}`;
  /** The lanes of a sale somebody followed, each where it stands. */
  const lanesHere = (house: HallHouse, sale: number): At[] => [...halls.values()].filter((x) => x.house === house && x.sale === sale);

  /**
   * Where the lane of a block stands, as it was last seen; undefined when nobody saw it. A room that does not name its lane is of
   * the only one followed, else of the one whose car came up just before. What was followed before its lane was named is that lane's,
   * likewise.
   */
  function placeOf(house: HallHouse, sale: number, b: Block): At | undefined {
    const own = halls.get(keyOf(house, sale, b.lane));
    if (own) return own;
    const here = lanesHere(house, sale);
    const near = (x: At) => b.run >= x.run - NEAR && b.run <= x.run + STEP;
    if (b.lane !== null) return here.find((x) => x.lane === null && near(x));
    if (here.length === 1) return here[0];
    const those = here.filter(near);
    return those.length === 1 ? those[0] : undefined;
  }

  /** The lanes of a sale, by its cars whose lane is known and by those that came up on its blocks. */
  const lanesIn = (house: HallHouse, sale: number, cars: HallLot[] = []): Lane[] =>
    lanesAt(house, cars.map((l) => ({ lane: l.sale.lane ?? null, run: l.sale.run })), lanesHere(house, sale).map((x) => ({ lane: x.lane, run: x.reached })));
  /** The run numbers that go to one of them; every number at a house that names none. */
  const reach = (lanes: Lane[], lane: string | null): Lane => lanes.find((l) => l.lane === lane) ?? { lane, from: null, to: null };
  /** The lane a run number goes to, as far as is known. */
  const laneOf = (lanes: Lane[], run: number | null): string | null => (run === null ? null : (lanes.find((l) => inLane({ lane: null, run }, l))?.lane ?? null));

  /** Where a hall has come to with the car at that run number, after what it was at: a car called back takes nothing off the way made, the one
   *  after it is further on again. Several in a row are the lane's way. */
  function wayTo(was: Way | null, run: number): Way {
    const row = was && (run === was.run || run === was.run + 1) ? was.row + run - was.run : 1;
    return { run, row, reached: was && row < NEAR ? Math.max(was.reached, run) : run };
  }

  /** Whether the lanes of a sale reach further than they did: the site is told. */
  function spread(house: HallHouse, sale: number, cars: HallLot[] | undefined): boolean {
    let changed = false;
    const lanes = lanesIn(house, sale, cars);
    for (const x of lanesHere(house, sale)) {
      const { from, to } = reach(lanes, x.lane);
      if (from !== x.from || to !== x.to) {
        x.from = from;
        x.to = to;
        changed = true;
      }
    }
    return changed;
  }

  /** Whether a room gives another car now at the run number of the one on its block: two cars have that number, or the room writes a
   *  car's name a moment after its number. The same one may be written otherwise. */
  function isAnother(was: At, b: Block, cars: HallLot[]): boolean {
    // Gulf Cars Auction's room shows there another car than the one its lists give that number to: it has none that is known.
    if (isListed(was.house)) return was.run === b.run && was.lot !== null && was.lot !== b.lot && (b.lot !== null || was.house === 'gc');
    if (was.run !== b.run || was.name === null || b.name === null || (bare(was.name) === bare(b.name) && was.year === b.year)) return false;
    const its = cars.find((l) => l.id === was.id);
    return !its || !isNamed(its, b.name, b.year, false);
  }

  /** The number at the house of the car on a block: as the room gives it, else by the cars it listed to come before. */
  function lotOf(was: At | undefined, b: Block, cars: HallLot[]): number | null {
    if (b.lot !== null || !was || was.house === 'gc') return b.lot;
    return was.run !== b.run ? cameUp(was.next, b.next, b.run - was.run) : isAnother(was, b, cars) ? null : was.lot;
  }

  /** The same as its room tells it: not that of the car the site took it for by its name alone. */
  const lotSaid = (was: At | undefined, b: Block, cars: HallLot[]): number | null => b.lot ?? (was?.run === b.run && was.id !== null && !was.sure ? null : lotOf(was, b, cars));

  /** Whether a car of a sale has that run number, other than this one. */
  const isTaken = (cars: HallLot[], run: number, id: number | null = null): boolean => cars.some((o) => o.id !== id && o.sale.run === run);
  /** A car the hall is past, whose number another one has too, with nobody there to see which of them had its turn at it. */
  const isUnsure = (cars: HallLot[], { id, sale: s }: HallLot): boolean => !!s.done && !s.up && s.run !== null && isTaken(cars, s.run, id);

  /** What tells the photo of the car on a block, as its room showed it, else as the site has it; null when it has none. */
  function tailAt(x: At, cars: HallLot[]): string | null {
    const photo = x.photo ?? cars.find((l) => l.id === x.id)?.photo;
    return photo ? tailOf(photo) : null;
  }

  /**
   * The photo a room shows of the car on a block; null when it shows none of the house's cars. It may change a moment after the car:
   * that of the one before is none of its own.
   */
  function shotOf(cars: HallLot[], house: HallHouse, was: At | undefined, b: Block): PhotoSpot | null {
    const spot = b.photo && !isListed(house) ? photoOf(house, b.photo) : null;
    return spot && tailOf(spot) === beforeOf(was, b, cars) ? null : spot;
  }

  /** What tells the photo of the car that was on the block before the one a room gives now. One written there for a moment only, as its
   *  room had not given the whole of the next one yet, was not. */
  function beforeOf(was: At | undefined, b: Block, cars: HallLot[]): string | null {
    if (!was) return null;
    return was.run === b.run && (!isAnother(was, b, cars) || now() - was.since < SETTLED_MS) ? was.before : tailAt(was, cars);
  }

  /** The only car of a sale that has that photo, by its number at the house; null when none has it, or two. */
  function picturedIn(cars: HallLot[], house: HallHouse, was: At | undefined, b: Block): number | null {
    const shot = shotOf(cars, house, was, b);
    const its = shot ? cars.filter((l) => l.photo && tailOf(l.photo) === tailOf(shot)) : [];
    return its.length === 1 ? its[0]!.id : null;
  }

  /** What tells the photo the room shows of the car on its block, or showed, as a page may not say it (tailOf); null when none did. */
  function shownOf(cars: HallLot[], house: HallHouse, was: At | undefined, b: Block): string | null {
    const shot = shotOf(cars, house, was, b) ?? (was?.run === b.run && !isAnother(was, b, cars) ? was.photo : null);
    return shot ? tailOf(shot) : null;
  }

  /** Whether a car's photo is another one than that. */
  const isUnlike = (l: HallLot, shown: string | null) => shown !== null && !!l.photo && tailOf(l.photo) !== shown;

  /** The site took a car for the one on a block by its name alone, at another number than its own, and the room shows another photo than
   *  that car's: it is not that one. */
  function isWrong(cars: HallLot[], house: HallHouse, x: At | undefined, b: Block): boolean {
    if (!x?.was || x.sure || x.run !== b.run || x.was.run === x.run || (x.was.run === null && x.was.given === x.run) || isAnother(x, b, cars)) return false;
    const its = cars.find((l) => l.id === x.id);
    return !!its && isUnlike(its, shownOf(cars, house, x, b));
  }

  /**
   * The car of a sale that is on a block; null when the site does not have it (../../prototype/src/lib/block.ts). At a number no car
   * has, it may be one of two that share theirs, though the hall is past it (isUnsure).
   */
  function carIn(sale: number, cars: HallLot[], house: HallHouse, b: Block): HallLot | null {
    const was = placeOf(house, sale, b);
    const pictured = picturedIn(cars, house, was, b);
    const shown = shownOf(cars, house, was, b);
    const wrong = isWrong(cars, house, was, b);
    const free = house === 'aq' && !isTaken(cars, b.run);
    return carOnBlock(
      house,
      cars,
      // The car last seen on the block came up at that place, whether that is kept of it yet or not (settle).
      (l) => {
        const { id, make, model, year, sale: s } = l;
        const unlike = isUnlike(l, shown);
        if (was?.id === id && !wrong) return { id, make, model, year, run: was.run, up: true, done: !!s.done };
        if (free && isUnsure(cars, l)) return { id, make, model, year, run: null, given: s.run, up: false, done: false, unlike };
        const { run, given, up, done } = was?.id === id ? was.was! : s;
        return { id, make, model, year, run, given, up: !!up, done: !!done, unlike };
      },
      { ...b, lot: pictured === null && !wrong ? lotOf(was, b, cars) : lotSaid(was, b, cars), pictured },
    );
  }

  /**
   * Whether a room of Marhaba that lists no car of the sales the site has sells in Oman: as its name says, else by its cars, most of which stand
   * there. A sale held here may have some of those too, and end with them: its room is known by the cars of the site that came up in it.
   */
  function isAbroad(b: Block, sales: Map<number, HallLot[]>): boolean {
    const branch = bare(b.branch);
    if (branch && [...sales].some(([sale, cars]) => branches.get(`mh ${branch}`)?.has(sale) || bare(cars[0]!.sale.branch) === branch)) return false;
    if (inOman(b.branch)) return true;
    const its = [...(b.lot === null ? [] : [b.lot]), ...b.next];
    return its.length >= SOME_NEXT && its.filter((id) => store.mhInOman(id)).length * 2 > its.length;
  }

  /** Marhaba's page of its rooms was read lately. */
  const isKnownOpen = (): boolean => now() - open.at <= OPEN_KEPT_MS;

  /**
   * The sale a room is selling, and the car on its block when the site has it (carIn). Among the house's sales under way: the
   * one with the car of the room's own number; else the one of the cars the room lists next; else the one with the car it
   * names. For a car the site does not have, the sale of the room's branch, or the only one under way: not one that has no room open, by its
   * house's page of them, while a sale the site does not have has one. `other`: that page says the room is of another sale than those.
   */
  function find(house: HallHouse, b: Block, sales: Map<number, HallLot[]>, other = false): { sale: number; car: HallLot | null } | null {
    if (house === 'cp') return findOnline(b, sales);
    if (b.lot !== null)
      for (const [sale, cars] of sales) {
        const car = cars.some((l) => l.id === b.lot) ? carIn(sale, cars, house, b) : null;
        if (car?.id === b.lot) return { sale, car };
      }
    if (b.next.length) {
      const listed = new Set(b.next);
      const of = [...sales].filter(([, cars]) => cars.some((l) => listed.has(l.id)));
      if (of.length === 1) return { sale: of[0]![0], car: carIn(of[0]![0], of[0]![1], house, b) };
    }
    if (other || (house === 'mh' && isAbroad(b, sales))) return null;
    const named = [...sales].flatMap(([sale, cars]) => {
      const car = carIn(sale, cars, house, b);
      return car ? [{ sale, car }] : [];
    });
    if (named.length === 1) return named[0]!;
    const branch = bare(b.branch);
    // The sales of that branch's room; of two at once, the one whose last car came up just before this one.
    const mine = [...(branches.get(`${house} ${branch}`) ?? [])].filter((sale) => sales.has(sale));
    const next = mine.filter((sale) => {
      const run = placeOf(house, sale, b)?.run ?? -STEP * 2;
      return b.run >= run && b.run <= run + STEP;
    });
    const sale = mine.length === 1 ? mine[0] : next.length === 1 ? next[0] : undefined;
    if (named.length > 1) return named.find((x) => x.sale === sale) ?? null;
    if (mine.length) return sale === undefined ? null : { sale, car: null };
    const isShown = (sale: number) => house !== 'mh' || !open.others.size || !isKnownOpen() || open.rooms.has(sale);
    const here = [...sales].filter(([sale, cars]) => {
      const of = bare(cars[0]?.sale.branch);
      return (!branch || !of || of === branch) && isShown(sale);
    });
    return here.length === 1 ? { sale: here[0]![0], car: null } : null;
  }

  /**
   * The same at Copart, by the numbers of its cars alone: the sale that has the car on the block, or else most of those its lane lists; else the
   * one that lane was followed in, when the car follows the one it was at. The site does not have the vehicles that are not cars.
   */
  function findOnline(b: Block, sales: Map<number, HallLot[]>): { sale: number; car: HallLot | null } | null {
    const listed = new Set(b.next);
    let best: { sale: number; n: number } | null = null;
    for (const [sale, cars] of sales) {
      const car = cars.find((l) => l.id === b.lot);
      if (car) return { sale, car };
      const n = cars.filter((l) => listed.has(l.id)).length;
      if (n > (best?.n ?? 0)) best = { sale, n };
    }
    const sale = best?.sale ?? [...sales.keys()].find((s) => (halls.get(keyOf('cp', s, b.lane))?.run ?? Infinity) <= b.run);
    return sale === undefined ? null : { sale, car: null };
  }

  /**
   * What a page of Gulf Cars Auction's room shows, by the numbers its house gives its cars: that room gives their places in the order alone, on its
   * block and among those to come. The car of a place is the one the house's own list of that sale had there as the server last read it (looks),
   * else the one the site has. That on the block has the name and the year the room gives, which begins as that list writes it: when another one has
   * the place, the order has changed since, and it is the only one of that name left; else it is not known which one it is.
   *
   * After those the room lists come the others that list still has, those the hall has gone past last. Not one that has just left the block: it is
   * still there for some seconds.
   */
  function numbered(sale: number, cars: HallLot[], b: Block, t: number): Block {
    const { left, aside, at } = looks.get(sale) ?? { left: [], aside: [], at: -Infinity };
    const its = new Map(cars.map((l) => [l.id, l.sale]));
    const placed = new Map([...cars.flatMap((l) => (l.sale.run === null ? [] : [[l.sale.run, l.id] as const])), ...left.map((c) => [c.run, c.id] as const)]);
    const isIt = (c: GcTurn) => c.year === b.year && bare(b.name).startsWith(bare(c.name));
    const only = (all: { id: number }[]) => (all.length === 1 ? all[0]!.id : undefined);
    const lot =
      (b.name === null
        ? placed.get(b.run)
        : (left.find((c) => c.run === b.run && isIt(c))?.id ??
          cars.find((l) => l.sale.run === b.run && isNamed(l, b.name, b.year, false))?.id ??
          only(left.filter(isIt)) ??
          only(cars.filter((l) => !l.sale.done && isNamed(l, b.name, b.year))))) ?? null;
    const soon = [...new Set(b.next.flatMap((run) => placed.get(run) ?? []))].filter((id) => id !== lot);
    const on = halls.get(keyOf('gc', sale, null));
    const isJustPast = (id: number) => {
      const s = its.get(id);
      return id === on?.id || (!!s?.up && (!s.done || t - Date.parse(s.done) < STILL_LISTED_MS));
    };
    const whole = left.length > 0 && t - at < LOOK_MS;
    const others = whole ? [...left.filter((c) => c.run > b.run).map((c) => c.id), ...left.filter((c) => c.run <= b.run).map((c) => c.id), ...aside] : [];
    return { ...b, lot, next: [...new Set([...soon, ...others.filter((id) => id !== lot && !isJustPast(id))])], whole };
  }

  const lacking = new Map<string, { cars: string; at: number }>();
  /**
   * Tells the cars a room shows that the site does not have in its sale (lacks): most of what it shows is of that sale, else
   * the room may be of another one. `lot`: the car on its block, when the site does not have it and its number is known.
   */
  function look(house: HallHouse, sale: number, lane: string | null, cars: HallLot[], next: number[], lot: number | null, t: number): void {
    if (!lacks) return;
    const here = new Set(cars.map((l) => l.id));
    const shown = lot === null ? next : [lot, ...next];
    const absent = shown.filter((id) => !here.has(id));
    if (!absent.length || absent.length * 2 > shown.length) return;
    const key = keyOf(house, sale, lane);
    const was = lacking.get(key);
    const said = absent.join();
    if (was && was.cars === said && t - was.at < LACKS_MS) return;
    lacking.set(key, { cars: said, at: t });
    lacks(house, sale, absent);
  }

  /** The make a room's name starts with, and the model that follows it, among those of the cars the site has of the houses that sell in
   *  the hall: the rest of what a room says is never shown. */
  function namedIn(name: string | null): { make: string | null; model: string | null } {
    const said = wordsOf(name);
    const known = HALL_HOUSES.flatMap((house) => feed.hallCars(house));
    /** The longest of these names some words start with. */
    const longest = (names: (string | null)[], words: string[]) => {
      let best = { name: null as string | null, words: 0 };
      for (const name of new Set(names)) {
        const n = wordsIn(words, name);
        if (n > best.words) best = { name, words: n };
      }
      return best;
    };
    const make = longest(known.map((l) => l.make), said);
    if (make.name === null) return { make: null, model: null };
    const its = bare(makeName(make.name));
    const models = known.flatMap((l) => (bare(makeName(l.make ?? '')) === its ? [l.model] : []));
    return { make: make.name, model: longest(models, said.slice(make.words)).name };
  }

  /** The site took a car for the one on a block by its name alone, and it proved to be another one: it is again as it was before. */
  function giveBack(x: At): void {
    if (!x.was) return;
    store.saveHallCars(x.house, [x.was], new Date(now()).toISOString());
    feed.seenInHall(x.house, [x.was]);
  }

  /**
   * Takes the bid a page shows on the car of its room's block; true when it moved. The page followed counts whatever it shows:
   * a bid may go down, the auctioneer starting lower or taking one back. Another one lags behind it or runs ahead: it counts
   * when its bid is higher and moved later, or once the page followed is gone. It is then the one followed.
   */
  function hear(x: At, b: Block, page: string, t: number): boolean {
    // Its house's page is behind any room, and is only listened to while nobody's shows it (opened): the one that speaks counts.
    if ((page === OWN) !== (x.page === OWN)) x.page = page;
    const followed = page === x.page;
    if (followed) x.pageAt = t;
    if (b.bid === null || b.bid === x.bid) return false;
    const since = t - b.bidAge;
    if (!followed && x.bid !== null && t - x.pageAt <= SILENT_MS && (b.bid < x.bid || since <= x.bidSince)) return false;
    x.bid = b.bid;
    x.bidSince = since;
    x.page = page;
    x.pageAt = t;
    return true;
  }

  /**
   * Takes what a page says of the hall's light; true when it changed. Green from the first page that shows it so: another may lag
   * behind. No longer once a page that showed it green does not any more, or any page once those are gone.
   */
  function shine(x: At, b: Block, page: string, t: number): boolean {
    if (b.green === undefined) return false;
    if (b.green) {
      x.lit.add(page);
      x.litAt = t;
      const bid = x.greenBid ?? b.greenBid ?? null;
      if (x.green && bid === x.greenBid) return false;
      x.green = true;
      x.greenBid = bid;
      return true;
    }
    if (x.green === false || (x.green && !x.lit.has(page) && t - x.litAt <= SILENT_MS)) return false;
    x.green = false;
    x.greenBid = null;
    x.lit.clear();
    return true;
  }

  /**
   * Takes what a page says of a pause; true when it began, ended, or has another end. It is over when a page that showed it no
   * longer does, or any page once those are gone; and with a bid made since, or a car come up since (`moved`), on a page that
   * shows none.
   */
  function rest(x: At, b: Block, page: string, t: number, moved: boolean): boolean {
    const was = x.pause;
    if (b.pause) {
      const { prayer, left, age } = b.pause;
      const since = t - age;
      if (since <= x.woke) return false;
      const until = left === null ? null : t + left;
      if (was) {
        was.pages.add(page);
        was.at = t;
        const followed = page === was.by;
        const near =
          until === was.until ||
          (until === null
            ? !followed
            : was.until !== null &&
              // Past its end, it is as good as over: nothing new.
              (until <= t + SOONER_MS
                ? was.until <= t + SOONER_MS
                : was.until > t && until >= was.until - SOONER_MS && until <= was.until + LATER_MS));
        if (near && (prayer === was.prayer || !followed)) return false;
      }
      x.pause = { prayer, since: Math.min(since, was?.since ?? since), until, by: page, pages: was?.pages ?? new Set([page]), at: t };
      return true;
    }
    if (!was) return false;
    const seen = b.pause === null && (was.pages.has(page) || t - was.at > SILENT_MS);
    if (!seen && !(moved && t - b.bidAge > was.since + RESUMED_MS)) return false;
    x.pause = null;
    x.woke = t;
    return true;
  }

  /**
   * The cars of a sale whose house gives them the number of another one, which comes up at it now: one place for two in Al Qaryah's list, or
   * its house has given it to that one since; or Marhaba has put its cars in another order since the page of its sale was read, for the last
   * time before its hall opened. They come up later. `lot`: the number of the car on the block, which Marhaba's room says of one the site does not
   * have too.
   */
  function twinsOf(house: HallHouse, sale: number, lane: string | null, car: HallLot | null, lot: number | null, run: number, cars: HallLot[]): number[] {
    const up = car?.id ?? (house === 'mh' ? lot : null);
    if (isListed(house) || up === null || car?.sale.up) return [];
    const its = laneOf(lanesIn(house, sale, cars), run) === lane;
    return cars.flatMap(({ id, sale: s }) => (id !== up && !s.up && !s.done && s.run === run && (its || (s.lane ?? lane) === lane) ? [id] : []));
  }

  /** Those whose number is of another lane than theirs, where another car has it. */
  function strays(cars: HallLot[], lanes: Lane[]): number[] {
    return cars.flatMap(({ id, sale: s }) => {
      const lane = s.lane && !s.up ? laneOf(lanes, s.run) : null;
      return lane !== null && lane !== s.lane && cars.some((o) => o.id !== id && o.sale.run === s.run && (o.sale.lane ?? lane) === lane) ? [id] : [];
    });
  }

  /**
   * What the car on the block says of every car of its sale. At once, the last bid on it and the light. Once it has stayed there a little
   * (until now, or until the next one), its own run number, its lane and when it came up; those to come; and those whose turn is over:
   * seen on the block before it, no longer in the room's whole list, or well before it in the run order. In a sale on several
   * lanes, only the cars known to be of its own: it says nothing of the others. A car whose number is not its place is still to come.
   * Once its lane is over (closed), so is the turn of the car on the block, and of every one of that lane but those its house adds after it.
   * The store keeps it, and the site hears it. True when the site has, since, one of those shown apart for want of it (`gone`): what was
   * seen of it on the block is that car's.
   */
  function settle(x: At, cars: HallLot[] | undefined, until = now()): boolean {
    if (!cars || (x.lost && x.closed === null)) return false;
    const settled = until - x.since >= SETTLED_MS;
    const t = new Date(now()).toISOString();
    const up = new Date(x.since).toISOString();
    const coming = new Set(x.next);
    const online = x.house === 'cp';
    const listed = isListed(x.house);
    // Its room alone tells the bids, and nobody was in it any more as the turn of that car went on, or ended: the last ones were not seen.
    const mute = isMute(x.house) && (x.own !== null || until - x.seenAt > HEARD_MS);
    const left = (cars[0]!.sale.cars ?? cars.length) - x.run;
    // Copart lists the cars of the lane alone, and says how many they are; Gulf Cars Auction, all those of the sale.
    const whole = x.whole && (listed || x.next.length >= left * WHOLE_SHARE - WHOLE_LESS);
    const lanes = x.lane === null ? [] : lanesIn(x.house, x.sale, cars);
    const its = reach(lanes, x.lane);
    // A twin whose house gives it another number meanwhile has a place.
    const wrong = new Set(settled && !listed ? [...cars.flatMap((l) => (l.sale.run === x.run && x.twins.includes(l.id) ? [l.id] : [])), ...strays(cars, lanes)] : []);
    const isPast = (run: number | null) => run !== null && run < x.run - NEAR && run >= (its.from ?? 0);
    const isOver = (s: HallSale) => x.closed !== null && (online || !(s.lane === x.lane && s.run !== null && s.run > x.reached));
    // Copart: a car put on another lane since is of the one that lists it.
    const elsewhere = new Set(online ? lanesHere('cp', x.sale).flatMap((y) => (y === x || y.lost ? [] : [y.id, ...y.next])) : []);
    const found = new Map<number, Gone>();
    x.gone = x.gone.filter((g) => {
      const its = cars.find((l) => isThat(x.house, l, g));
      if (its && !found.has(its.id)) found.set(its.id, g);
      return !its;
    });
    const changed = cars.flatMap((l): HallCar[] => {
      const { id, sale: s } = l;
      const was = keptOf(l);
      const g = s.up ? undefined : found.get(id);
      if (g) {
        const { run, bid, green, greenBid } = g;
        return [{ ...was, run, up: new Date(g.since).toISOString(), done: new Date(g.until).toISOString(), bid, green, greenBid, lane: x.lane }];
      }
      const told = id !== x.id ? was : mute ? { ...was, ...UNSEEN } : { ...was, bid: x.bid ?? (x.house === 'gc' ? null : was.bid), ...(x.green !== null && { green: x.green, greenBid: x.greenBid }) };
      const is = !settled
        ? told
        : id === x.id
          ? { ...told, run: x.run, up, done: x.closed === null ? null : new Date(x.closed).toISOString(), lane: x.lane ?? was.lane }
          : coming.has(id)
            ? { ...was, done: null }
            : wrong.has(id) && s.run !== null && !s.up
              ? { ...was, run: null, done: null, given: s.run }
              : !inLane({ lane: s.lane ?? null, run: s.run }, its) || elsewhere.has(id)
                ? was
                : { ...was, done: (x.closed === null && x.left.delete(id) ? null : was.done) ?? (was.up ? up : whole || isPast(s.run) || isOver(s) ? t : null) };
      const same = (Object.keys(was) as (keyof typeof was)[]).every((k) => is[k] === was[k]);
      return same ? [] : [is];
    });
    if (changed.length) {
      store.saveHallCars(x.house, changed, t);
      feed.seenInHall(x.house, changed);
    }
    return found.size > 0;
  }

  /** Whether a car of a sale is that one, which the site did not have as it came up: by its number at the house, and by its name, for
   *  that number may prove to be another car's (carOnBlock); never where the lists give those numbers. */
  const isThat = (house: HallHouse, l: HallLot, g: Gone): boolean => l.id === g.lot && (isListed(house) || l.sale.run === g.run || isNamed(l, g.name, g.year, house !== 'mh'));

  /** The cars the site does not have, once another one has come up in place of the last of them, which had stayed there a little. */
  function goneBy(x: At | undefined, until: number): Gone[] {
    if (!x || x.id !== null || until - x.since < SETTLED_MS) return x?.gone ?? [];
    const { run, lot, name, make, model, photo, year, since, bid, green, greenBid, gone } = x;
    // One called back is there once.
    return [{ run, lot, name, make, model, photo, year, since, bid, green, greenBid, until }, ...gone.filter((g) => g.run !== run || bare(g.name) !== bare(name))].slice(0, GONE_MOST);
  }

  /** How many cars have come up in a row on a block that the site does not have, up to the one there now; none when it has that one, or leaves
   *  it out on purpose. */
  function unknownOn(x: At): number {
    if (x.id !== null || isAside(x.house, x.lot) || now() - x.since < SETTLED_MS) return 0;
    let n = 1;
    let { since } = x;
    for (const g of x.gone) {
      // Between these two, one it has was there.
      if (since - g.until >= SETTLED_MS || isAside(x.house, g.lot)) break;
      since = g.since;
      n += 1;
    }
    return n;
  }

  /**
   * The number a list of the cars to come starts at on a lane: before it, it has few, those left for later; from it on, most. The
   * lane has gone further since when the page was opened some time ago: it still shows (`shown`) the cars that came up meanwhile.
   * `full`: it lacks so few of the cars after the one the lane stands at that those were withdrawn. Null when it is not the whole
   * list: it lacks too many. `has`: whether it may have a car.
   */
  function frontOf(l: Lane, reached: number, cars: HallLot[], shown: Set<number>, has: (car: number) => boolean): { front: number; full: boolean } | null {
    const from = l.from ?? 1;
    const its = cars.filter(({ sale: s }) => s.run !== null && s.run >= from && s.run <= (l.to ?? Infinity) && (s.lane ?? l.lane) === l.lane);
    const ahead = its.filter((c) => !c.sale.up && c.sale.run! > reached);
    const lacks = ahead.filter((c) => !has(c.id)).length;
    if (from > (l.to ?? Infinity) || lacks > ahead.length * (1 - WHOLE_SHARE)) return null;
    const runs = new Set(its.flatMap((c) => (c.sale.run! <= reached && (c.sale.up ? shown.has(c.id) : has(c.id)) ? [c.sale.run!] : [])));
    let front = reached + 1;
    // The numbers it has before the front, and those it lacks from it on: as few as can be.
    let out = runs.size;
    let least = out;
    for (let n = reached; n >= from; n--) {
      out += runs.has(n) ? -1 : 1;
      if (out < least) [least, front] = [out, n];
    }
    return { front, full: lacks <= Math.max(1, ahead.length * FEW_SHARE) };
  }

  /**
   * Reads a list of the cars to come of Al Qaryah's sale, for the lanes followed. A car it shows well before the number it starts at
   * is to come later, nobody knows when: its number is another one's, or it was left aside at its turn; so is one whose number is of
   * another lane. One the hall seemed to pass over, and is before again, has its place back. A car it does not have and whose number is
   * past had its turn with nobody there to see it; so did, when it is the whole list, one whose number it gives to another car, and one
   * whose place is not known (of every lane, when its own is not known either). Of the others, nothing is said: the hall will.
   */
  function read(sale: number, cars: HallLot[], { cars: shown, at }: { cars: Set<number>; at: number }): void {
    const lanes = lanesIn('aq', sale, cars);
    const on = lanesHere('aq', sale);
    const seen = store.aqSeen(cars[0]!.sale.at);
    const has = (car: number) => shown.has(car) || Date.parse(seen.get(car)?.at ?? '') > at - RESENT_MS;
    const read = lanes.flatMap((l) => {
      const x = on.find((y) => y.lane === l.lane);
      const its = x ? frontOf(l, x.reached, cars, shown, has) : null;
      return x && its ? [{ ...l, ...its, reached: x.reached }] : [];
    });
    if (!read.length) return;
    const whole = read.length === lanes.length && read.every((l) => l.full);
    const runs = new Set(cars.flatMap((c) => (shown.has(c.id) ? [c.sale.run] : [])));
    const t = new Date(now()).toISOString();
    let later = 0;
    const changed = cars.flatMap(({ id, sale: s }): HallCar[] => {
      if (s.up || on.some((x) => x.id === id)) return [];
      const is = { sale, car: id, run: s.run, up: null, done: s.done ?? null, bid: null, green: null, greenBid: null, lane: null, given: s.given ?? null };
      const l = read.find((r) => r.lane === (s.lane ?? laneOf(lanes, s.run)));
      const apart = !!l && s.run !== null && (s.run < (l.from ?? 0) || s.run > (l.to ?? Infinity));
      if (!has(id)) {
        const over = !l ? whole : s.run === null || apart ? l.full : s.run < l.front || (l.full && runs.has(s.run));
        return over && !s.done ? [{ ...is, done: t }] : [];
      }
      if (!shown.has(id)) return [];
      if (s.run === null) return s.done ? [{ ...is, done: null }] : [];
      if (!l) return [];
      if (apart || s.run < l.front - NEAR) {
        later += 1;
        return [{ ...is, run: null, done: null, given: s.run }];
      }
      return s.done && s.run > l.reached ? [{ ...is, done: null }] : [];
    });
    if (!changed.length) return;
    store.saveHallCars('aq', changed, t);
    feed.seenInHall('aq', changed);
    const over = changed.filter((c) => c.done).length;
    log(`halls: the aq sale ${sale}: by its list of the cars to come, ${later} come later than their number says, ${over} are over`);
  }

  /**
   * The cars of Al Qaryah's sale that shared their number with another one as the hall went past it (isUnsure), and that its house has
   * given one nobody had since: that is their place. Its pages say it, as somebody opens them with the extension. Not when the number
   * was a car's alone, nor when another one has the new one, nor when it is past the sale's last: once a car had its turn, its page
   * gives its number in a later sale.
   */
  function moved(sale: number, cars: HallLot[]): void {
    const those = cars.filter((l) => isUnsure(cars, l));
    if (!those.length) return;
    const seen = store.aqSeen(cars[0]!.sale.at);
    const lanes = lanesIn('aq', sale, cars);
    const on = lanesHere('aq', sale);
    const last = Math.max(...cars.map((c) => c.sale.run ?? 0));
    const changed = those.flatMap(({ id, sale: s }): HallCar[] => {
      const run = seen.get(id)?.run ?? null;
      if (run === null || run > last || isTaken(cars, run) || those.some((o) => o.id !== id && seen.get(o.id)?.run === run)) return [];
      const lane = laneOf(lanes, run);
      const past = on.some((x) => x.lane === lane && run < x.reached - NEAR);
      return [{ sale, car: id, run, up: null, done: past ? s.done! : null, bid: null, green: null, greenBid: null, lane: null, given: null }];
    });
    if (!changed.length) return;
    store.saveHallCars('aq', changed, new Date(now()).toISOString());
    feed.seenInHall('aq', changed);
    log(`halls: the aq sale ${sale}: its house gave another number to ${changed.length} of its cars, ${changed.filter((c) => !c.done).length} of them to come`);
  }

  /** Those of a lane's cars that are to come up there: not one its house has put in no lane, once it has said that of the others. It has
   *  withdrawn it, and leaves it its number, which may be after the lane's last one. */
  function dueIn(cars: HallLot[], { lane }: Lane): HallLot[] {
    const ends = cars.filter((c) => c.sale.run !== null).sort((a, b) => b.sale.run! - a.sale.run!).slice(0, LANE_ENDS);
    const said = lane !== null && ends.filter((c) => c.sale.lane === lane).length >= ends.length * NAMED_SHARE;
    return said ? cars.filter((c) => c.sale.lane === lane) : cars;
  }

  /** The last run number of a lane, by the cars the site has; null when it lacks too many of those before it, or when the hall went well
   *  past it: others come after. */
  function lastOf(cars: HallLot[], l: Lane, reached = 0): number | null {
    const runsOf = (its: HallLot[]) => new Set(its.flatMap(({ sale: s }) => (s.run === null ? [] : [s.run])));
    const last = Math.max(0, ...runsOf(dueIn(cars, l)));
    return runsOf(cars).size >= (last - (l.from ?? 1) + 1) * KNOWN_SHARE && last > 0 && reached <= last + NEAR ? last : null;
  }

  /** The cars of a sale that go to a lane; all of them when it is the only one known. */
  const carsOf = (cars: HallLot[], lanes: Lane[], l: Lane): HallLot[] =>
    lanes.length < 2 ? cars : cars.filter(({ sale: s }) => inLane({ lane: s.lane ?? null, run: s.run }, l));

  /** The car on the block is the last of its sale, or of its lane. Marhaba: its room lists nobody after it, and it has the last place there, by
   *  the last whole list, or by the cars its house counts and those the site has: a house adds some to a sale without counting them. Never
   *  without a list or a count. Al Qaryah gives none: once no car has a number after those the hall has come to, but one that had its turn.
   *  Copart's lane says itself that nobody is left. Gulf Cars Auction's list does too, once that car has left it: not before (gulf). */
  function isLast(x: At, cars: HallLot[], lanes: Lane[]): boolean {
    if (x.house === 'gc') return false;
    if (x.house === 'cp') return x.whole && !x.next.length;
    if (x.house === 'aq') {
      const l = reach(lanes, x.lane);
      const its = carsOf(cars, lanes, l);
      return lastOf(its, l, x.reached) !== null && dueIn(its, l).every(({ sale: s }) => s.run === null || s.run <= x.reached || !!s.up || !!s.done);
    }
    const total = cars[0]!.sale.cars;
    return x.told && !x.next.length && ((x.last !== null && x.run >= x.last) || (total !== null && x.run >= Math.max(total, cars.length)));
  }

  /** When a room last said something of where a hall stands (ms). One that stands still in its open room says nothing more: it may stay open
   *  long after its last car. */
  const heardAt = (x: At): number => (x.still === null ? x.seenAt : x.still + STILL_MS);

  /** Since when a block is over (ms): its last car has come up, and for a while nothing has moved there, or at Marhaba, whose rooms say
   *  themselves that they close, no room has said anything. Else null: it may go on, or rests. After a start of the server, not before a
   *  page has had the time to say what moves there. */
  function overSince(x: At, cars: HallLot[], lanes: Lane[], t: number): number | null {
    const at = x.house === 'mh' ? heardAt(x) : x.moved;
    if (x.pause && (x.house === 'mh' || t - at <= PAUSE_HELD_MS)) return null;
    if (t - at <= (x.house === 'cp' ? LAST_MS : ENDED_MS) || (!x.told && t - born <= NEWS_MS)) return null;
    return isLast(x, cars, lanes) ? at : null;
  }

  /** Since when a sale is over (ms): when the last of its lanes is. Else null: one of them goes on, or nobody has been there. */
  function endedAt(house: HallHouse, sale: number, cars: HallLot[], t: number): number | null {
    const here = lanesHere(house, sale);
    const lanes = lanesIn(house, sale, cars);
    if (!here.length || lanes.some((l) => !here.some((x) => x.lane === l.lane || x.lane === null))) return null;
    const since = here.map((x) => (x.ended === null ? (x.closed ?? overSince(x, cars, lanes, t)) : null));
    if (!since.every((at) => at !== null)) return null;
    const last = Math.max(...since) + (house === 'cp' ? othersOf(cars) : 0);
    return last <= t ? last : null;
  }

  /** Copart: how long the lanes nobody opened may still go on once the others are over: their cars came up on none of these. */
  function othersOf(cars: HallLot[]): number {
    const others = cars.filter(({ sale: s }) => !s.lane && !s.up && !s.done).length;
    return others > Math.max(OTHERS_LEAST, cars.length * OTHERS_SHARE) ? OTHERS_MS : 0;
  }

  /** A lane is over since that time: its hall has come to its last number, whichever car came up last. */
  function shutLane(x: At, cars: HallLot[], lanes: Lane[], at: number): void {
    const l = reach(lanes, x.lane);
    const its = carsOf(cars, lanes, l);
    x.closed = at;
    x.still = null;
    if (x.house !== 'cp') x.reached = Math.max(x.reached, lastOf(its, l, x.reached) ?? 0);
    x.left = new Set(its.flatMap((c) => (c.sale.up || c.sale.done ? [] : [c.id])));
  }

  /** The lanes of a sale of Al Qaryah or of Copart that are over while another one goes on: the site closes them; and those its house has
   *  given more cars since: it opens them again. */
  function close(house: HallHouse, sale: number, cars: HallLot[], t: number): boolean {
    const lanes = lanesIn(house, sale, cars);
    let changed = false;
    for (const x of lanesHere(house, sale)) {
      const at = x.lane === null ? null : (x.closed ?? overSince(x, cars, lanes, t));
      if (at === null || (x.closed !== null && isLast(x, cars, lanes))) continue;
      if (x.closed === null) {
        shutLane(x, cars, lanes, at);
        stirring.delete(keyOf(house, sale, null));
        log(`halls: the ${house} sale ${sale}, lane ${x.lane}, is over with its run ${x.run}, last seen to move at ${new Date(at).toISOString()}: the sale goes on`);
      } else {
        x.closed = null;
        log(`halls: the ${house} sale ${sale}, lane ${x.lane}, is not over: its house has more cars for it`);
      }
      settle(x, cars);
      changed = true;
    }
    return changed;
  }

  /**
   * When the cars left of a sale of Al Qaryah have most likely all come up (ms), with nobody in its room: from the last car seen there, or
   * from its start, at the pace they had, or at the usual one; not before somebody was last there. Never when the site may lack some of them.
   */
  function endGuessed(sale: number, cars: HallLot[]): number {
    const lanes = lanesIn('aq', sale, cars);
    const here = lanesHere('aq', sale);
    const all: Lane[] = lanes.length ? lanes : [{ lane: null, from: null, to: null }];
    return Math.max(
      ...here.map((x) => x.seenAt),
      ...all.map((l) => {
        const x = here.find((y) => y.lane === l.lane) ?? (all.length === 1 ? here[0] : undefined);
        const its = carsOf(cars, lanes, l);
        const last = lastOf(its, l, x?.reached);
        if (last === null) return Infinity;
        const left = !x ? Math.max(LANE_LEAST, its.length) : isLast(x, cars, lanes) ? 0 : last - x.reached;
        const ups = its.flatMap(({ sale: s }) => (s.up && s.run !== null ? [{ run: s.run, up: Date.parse(s.up) }] : [])).sort((a, b) => a.up - b.up);
        const [one, two] = [ups[0], ups.at(-1)];
        const own = one && two && two.run - one.run >= PACED ? (two.up - one.up) / (two.run - one.run) : PACE_MS;
        return (x ? x.seenAt : Date.parse(cars[0]!.sale.at)) + Math.max(0, left) * Math.min(PACE_MOST_MS, Math.max(PACE_LEAST_MS, own)) + SPARE_MS;
      }),
    );
  }

  /** The same for Copart: from when each lane was last seen, with the cars it had left then. Never of a sale nobody has followed: it is over at
   *  its hour (copart.ts CP_HOURS). */
  function endGuessedOnline(sale: number, cars: HallLot[]): number {
    const lanes = lanesIn('cp', sale, cars);
    const here = lanesHere('cp', sale);
    if (!here.length) return Infinity;
    return Math.max(
      ...here.map((x) => {
        const its = cars.filter(({ sale: s }) => inLane({ lane: s.lane ?? null, run: s.run }, reach(lanes, x.lane)));
        const ups = its.flatMap(({ sale: s }) => (s.up ? [Date.parse(s.up)] : [])).sort((a, b) => a - b);
        const own = ups.length > PACED ? (ups.at(-1)! - ups[0]!) / (ups.length - 1) : FAST_MS;
        const left = Math.max(x.next.length, its.filter(({ id, sale: s }) => id !== x.id && !s.up && !s.done).length);
        return x.closed ?? x.seenAt + (left + 1) * Math.min(FAST_MOST_MS, Math.max(FAST_LEAST_MS, own)) + FAST_SPARE_MS;
      }),
    ) + othersOf(cars);
  }

  /** The store keeps when a sale is over, and the site hears it; null: as its house says. */
  function overAt(house: HallHouse, sale: number, at: number | null): string | null {
    const over = at === null ? null : new Date(at).toISOString();
    store.saveHallEnd(house, sale, over);
    feed.hallEnd(house, sale, over);
    return over;
  }

  /** The sale is over since that time. `how`: what says so. */
  function end(house: HallHouse, sale: number, at: number, how: string): void {
    for (const x of lanesHere(house, sale)) x.ended = at;
    stirring.delete(keyOf(house, sale, null));
    log(`halls: the ${house} sale ${sale} ended ${how}, last seen at ${overAt(house, sale, at)}`);
  }

  /** No car of a sale of Marhaba waits any more, by its lists: it is over, unless its hall is seen to go. */
  function endEmptied(sale: number): boolean {
    const since = emptied.get(sale);
    const here = lanesHere('mh', sale);
    if (since === undefined || here.some((x) => (!x.lost && x.still === null) || x.ended !== null)) return false;
    end('mh', sale, Math.max(since, ...here.map(heardAt)), 'by its lists, where no car waits for its turn any more');
    return true;
  }

  /** How many times a page has shown a sale taken as over move, with this block: another car, or another bid. */
  function stirs(house: HallHouse, sale: number, b: Block, page: string): number {
    const key = keyOf(house, sale, null);
    const pages = stirring.get(key) ?? new Map<string, { run: number; bid: number | null; times: number }>();
    stirring.set(key, pages);
    const which = `${page} ${b.lane ?? ''}`;
    const was = pages.get(which);
    const times = (was?.times ?? 0) + (was && (was.run !== b.run || (b.bid !== null && b.bid !== was.bid)) ? 1 : 0);
    pages.set(which, { run: b.run, bid: b.bid ?? was?.bid ?? null, times });
    return times;
  }

  /**
   * Whether a room shows that a sale taken as over goes on: it lists cars to come (but at Gulf Cars Auction, whose own list has none any more); or
   * its car comes after all those seen there; or the page is seen to move. Else it still shows its last car, or an earlier one, or any other, as a
   * room that has closed may do.
   */
  const goesOn = (house: HallHouse, sale: number, x: At | undefined, b: Block, page: string): boolean =>
    (b.next.length > 0 && house !== 'gc') || (!!x && b.run > Math.max(x.run, x.reached)) || stirs(house, sale, b, page) >= STIRS;

  /** The sale seen to end goes on after all, until the end it had before. */
  function goOn(house: HallHouse, s: HallSale, how: string): void {
    const here = lanesHere(house, s.id);
    for (const x of here) x.ended = null;
    stirring.delete(keyOf(house, s.id, null));
    const until = Math.max(0, ...here.map((x) => x.over));
    overAt(house, s.id, until > plannedOver(house, s) ? until : null);
    log(`halls: the ${house} sale ${s.id} goes on after ${how}`);
  }

  /** Other cars came up: with the end of their sale near, or past the one its house announced, the sale goes on for a while yet. */
  function putOff(house: HallHouse, s: HallSale, t: number, where: string): void {
    const here = lanesHere(house, s.id);
    if (Math.max(overOf(house, s), ...here.map((x) => x.over)) - t > LATE_MS) return;
    const over = t + MH_OVERRUN_HOURS * HOUR;
    for (const x of here) x.over = over;
    log(`halls: the ${house} sale ${s.id} still goes on ${where}, until ${overAt(house, s.id, over)} at least`);
  }

  /** Whether a room only shows the first car of a lane, waiting for the hour of its sale: the hall does not go yet. */
  function waits(house: HallHouse, s: HallSale, lane: string | null, run: number, t: number): boolean {
    const key = keyOf(house, s.id, lane);
    const at = Date.parse(s.at);
    if (at <= t || halls.has(key)) return false;
    const was = waiting.get(key);
    if (!was) {
      waiting.set(key, { at, run, after: 0 });
      log(`halls: the ${house} sale ${s.id}${lane === null ? '' : `, lane ${lane},`} has its room open before its hour, at run ${run}`);
      return true;
    }
    // Another page may show the car before again: it does not count twice.
    if (run > was.run) {
      was.run = run;
      was.after += 1;
    }
    return was.after < AFTER_FIRST;
  }

  /** The lanes of a sale come the last one first, those followed after the others: pages and extensions from before they knew of
   *  lanes keep the last one they read of each sale. */
  const byLane = (a: At, b: At) => Number(isOff(b)) - Number(isOff(a)) || (b.lane ?? '').localeCompare(a.lane ?? '');

  /** What is told of a car the site does not have (HallOther). */
  const otherOf = ({ run, make, model, year, photo, since, bid, green }: At | Gone): HallOther => ({
    run,
    make,
    ...(model !== null && { model }),
    year,
    ...(photo && { photo }),
    since: new Date(since).toISOString(),
    bid,
    green,
  });

  /** Whether a car stands in Oman: the site does not have it, and does not want it. */
  const isAside = (house: HallHouse, lot: number | null): boolean => house === 'mh' && lot !== null && store.mhInOman(lot);

  /** The run numbers of those, on the block or to come after it. */
  const asideOf = (x: At): number[] => [x.id === null ? x.lot : null, ...x.next].flatMap((id, i) => (isAside(x.house, id) ? [x.run + i] : []));

  /** What is told of the car on a block: its place and since when, the rest coming with it when the site has it; nothing more of one it leaves out. */
  const onBlock = (x: At): Omit<HallOther, 'run'> => {
    if (x.id !== null || isAside(x.house, x.lot)) return { make: null, year: null, since: new Date(x.since).toISOString(), bid: null, green: null };
    const { run: _, ...rest } = otherOf(x);
    return rest;
  };

  const pauseSaid = ({ pause: p }: At): HallNow['pause'] => p && { prayer: p.prayer, until: p.until === null ? null : new Date(p.until).toISOString() };

  /** The number of a sale's room, as a page has just said it: kept. True when it is news. At Al Qaryah, a room is that of one sale: of the last one
   *  it was said of. */
  function keepRoom(house: HallHouse, sale: number, room: string): boolean {
    if (rooms[house].get(sale) === room) return false;
    for (const [other, its] of house === 'aq' ? [...rooms.aq] : []) {
      if (its !== room) continue;
      rooms.aq.delete(other);
      store.saveHallRoom('aq', other, null);
    }
    rooms[house].set(sale, room);
    store.saveHallRoom(house, sale, room);
    return true;
  }

  /**
   * A room was taken for that of a sale of Marhaba, and its house's page of them says that it is of another one: what was seen there is forgotten,
   * with the end it gave that sale. Unless one of its cars came up in it: that page may be wrong, or give the sale another number since. True when
   * the site is to hear of it.
   */
  function forget(sale: number): boolean {
    const cars = underWay('mh').get(sale);
    if (!cars || cars.some((l) => l.sale.up)) return false;
    rooms.mh.delete(sale);
    store.saveHallRoom('mh', sale, null);
    for (const x of lanesHere('mh', sale)) halls.delete(keyOf('mh', sale, x.lane));
    for (const kept of [waiting, stirring]) kept.delete(keyOf('mh', sale, null));
    for (const kept of [open.blocks, open.closed]) kept.delete(sale);
    const past = cars.flatMap((l) => (l.sale.done || l.sale.given ? [{ ...keptOf(l), run: l.sale.run ?? l.sale.given ?? null, done: null, given: null }] : []));
    if (past.length) {
      store.saveHallCars('mh', past, new Date(now()).toISOString());
      feed.seenInHall('mh', past);
    }
    if (cars[0]!.sale.over) overAt('mh', sale, null);
    log(`halls: the mh sale ${sale} was seen in the room of another one: that is forgotten`);
    return true;
  }

  /** Nothing sells there now, as far as is known: nobody says where it stands, or its lane is over, though its room is still open, for
   *  another one. */
  const isOff = (x: At): boolean => x.lost || x.closed !== null;
  /** Since when nothing moves there, its room open as far as is known (HallNow.still). */
  const stillAt = (x: At): number | null => (x.closed !== null ? null : x.lost ? x.quiet : x.still);

  function list(): HallNow[] {
    const t = now();
    return [...halls.values()]
      .filter((x) => x.over > t && x.ended === null)
      .sort(byLane)
      .map((x) => ({ x, aside: asideOf(x), gone: x.gone.filter((g) => !isAside(x.house, g.lot)), still: stillAt(x) }))
      .map(({ x, aside, gone, still }) => ({
        house: x.house,
        sale: x.sale,
        lane: x.lane,
        from: x.from,
        to: x.to,
        run: x.run,
        ...(x.reached > x.run && { reached: x.reached }),
        id: x.id,
        ...onBlock(x),
        lost: isOff(x) && still === null,
        ...(gone.length > 0 && { gone: gone.map(otherOf) }),
        next: x.next,
        ...(aside.length > 0 && { aside }),
        pause: pauseSaid(x),
        ...(x.own !== null && !isOff(x) && { every: OWN_MS / 1000 }),
        ...(still !== null && { still: new Date(still).toISOString() }),
        ...(x.closed !== null && { ended: new Date(x.closed).toISOString() }),
      }));
  }

  /** Somebody in its room says where a lane stands. */
  const isTheirs = (x: At, t: number): boolean => !x.lost && x.own === null && t - x.seenAt < SILENT_MS;

  /** The sales of Marhaba whose room is not open though their hour has come, or comes now, by its page of them ("mh-1874"): they have not
   *  begun. None when that page has not been read lately. */
  function shut(): string[] {
    if (!isKnownOpen()) return [];
    return [...open.without.keys()].flatMap((sale) => (lanesHere('mh', sale).length ? [] : [`mh-${sale}`])).sort();
  }

  /**
   * The last bids seen on the cars on a block now, and on those that came up these last minutes, by the cars' keys on the site
   * (lib/car.ts keyOf): for the box the extension lays on a car's own page. One list, the same for all who ask: each page
   * finds its car there by itself, and the server is not told which one its reader looks at.
   */
  function bids(): Record<string, HallBid> {
    const t = now();
    const going = [...halls.values()].filter((x) => x.over > t);
    const on = new Set(going.flatMap((x) => (isOff(x) || x.id === null ? [] : [`${x.house}-${x.id}`])));
    const out: Record<string, HallBid> = {};
    for (const house of new Set(going.map((x) => x.house)))
      for (const { id, sale: s } of feed.hallCars(house)) {
        const key = `${house}-${id}`;
        if (!on.has(key) && !(s?.up && t - Date.parse(s.done ?? s.up) < LATELY_MS)) continue;
        const bid = s?.bid ?? null;
        const became = s?.done && !on.has(key) ? turnResult(house, { bid, green: s.green ?? null, start: s.start ?? null }, Date.parse(s.done), t) : null;
        out[key] = { bid, on: on.has(key), done: !!s?.done, ...(became && { result: became }) };
      }
    return out;
  }

  /**
   * The cars about to come up on each block, and all those still to come there, counted as the site counts them (lib/hall-now.ts
   * placeOf): by the list its room gives of them, else by their run numbers. For the alert the extension gives as a car its reader
   * follows is about to come up. One answer, the same for all who ask: each browser finds its reader's cars there by itself, and the
   * server is not told which ones they are. A sale under way whose room nobody has open is there too, and so is one of its lanes while
   * somebody follows another: for them to know that no alert can come of it, and for the rooms that open by themselves
   * (../../prototype/src/extension/opener.ts). Not one where nobody is and no car is to come any more: there is nothing left to see
   * there, except at Marhaba, whose page then says that the sale is over; and at Copart, in a sale its calendar announces and none of whose cars
   * the site has: its live page is to say them. Of Copart's, on several lanes, those somebody has followed: its others are not known
   * (lanesKnown). Gulf Cars Auction's is one the server follows by itself (`alone`) from its hour on, before it knows where it stands too.
   */
  function ahead(): HallAhead[] {
    const t = now();
    const iso = (ms: number) => new Date(ms).toISOString();
    const closed = new Set(shut());
    const bare = feed
      .hallSales()
      .filter((s) => s.house === 'cp' && !s.cars && Date.parse(s.at) <= t)
      .map(({ id, at, branch }): HallAhead => ({ house: 'cp', sale: id, lane: null, branch, empty: iso(Math.max(Date.parse(at), born)), pause: null, soon: [], left: [] }));
    const known = HALL_HOUSES.flatMap((house) =>
      [...underWay(house)].flatMap(([sale, cars]): HallAhead[] => {
        const { at, branch } = cars[0]!.sale;
        const start = Date.parse(at);
        const on = start <= t && saleOverAt(house, cars[0]!.sale) > t;
        /** One nobody has opened, with these cars. */
        const unseen = (lane: string | null, its: HallLot[]): HallAhead => {
          const left = its.filter((l) => !l.sale.up && !l.sale.done).sort((a, b) => (a.sale.run ?? Infinity) - (b.sale.run ?? Infinity) || a.id - b.id);
          return { house, sale, lane, branch, empty: iso(Math.max(start, born)), pause: null, soon: [], left: left.map((l) => l.id) };
        };
        const lanes = lanesHere(house, sale);
        if (!lanes.length) {
          if (!on) return [];
          const none = unseen(null, cars);
          if (house === 'gc') return [{ ...none, empty: null, alone: none.empty! }];
          // Nobody is missing in a room that is not open.
          return [{ ...none, ...(closed.has(`${house}-${sale}`) && { empty: null }) }];
        }
        // A room that does not name its lane may be that of any.
        const others =
          on && lanes.every((x) => x.lane !== null)
            ? lanesIn(house, sale, cars)
                .filter((l) => !lanes.some((x) => x.lane === l.lane))
                .map((l) => unseen(l.lane, cars.filter((c) => inLane({ lane: c.sale.lane ?? null, run: c.sale.run }, l))))
            : [];
        const seen = lanes
          .filter((x) => x.over > t && x.ended === null && x.closed === null)
          .map((x): HallAhead => {
            const listed = new Map(x.next.map((id, i) => [id, i + 1]));
            const unknown = isOff(x) ? 0 : unknownOn(x);
            const turns = cars
              .flatMap((l) => {
                const { run, lane = null, up, done } = l.sale;
                const n = l.id === x.id ? 0 : listed.get(l.id);
                if (n !== undefined) return [{ l, n, run: (isListed(house) ? run : null) ?? x.run + n }];
                return up || done || run === null || run <= x.reached || !inLane({ lane, run }, x) ? [] : [{ l, n: run - x.reached, run }];
              })
              .sort((a, b) => a.n - b.n || a.l.id - b.l.id);
            return {
              house,
              sale,
              lane: x.lane,
              branch,
              empty: x.lost ? iso(x.seenAt) : null,
              ...(x.own !== null && !x.lost && { alone: iso(x.own) }),
              pause: pauseSaid(x),
              soon: turns
                .filter(({ n }) => !isOff(x) && n <= SOON)
                .map(({ l, n, run }) => {
                  const c = carOf(l, ALONE);
                  return { id: l.id, n, run, name: c.name, year: c.year, max: maxBidOf(c), ...(isAbout(c) && { about: true as const }) };
                }),
              left: turns.flatMap(({ l, n }) => (n > 0 ? [l.id] : [])),
              ...(unknown > 0 && { unknown }),
            };
          });
        return [...seen, ...others].filter((h) => house === 'mh' || h.empty === null || h.left.length > 0).sort((a, b) => (a.lane ?? '').localeCompare(b.lane ?? ''));
      }),
    );
    return [...known, ...bare];
  }

  /**
   * Of a sale of Copart's under way: its lanes that are known, by the cars seen on them, whether they go on or are over; and whether it has `more`,
   * as far as its cars tell: as many of them are on none of these lanes as on one of them. Its site never says how many it has: the browsers
   * that open its pages by themselves look for the next one (../../prototype/src/extension/opening.ts). Null for any other sale.
   */
  function lanesKnown(sale: number): { lanes: string[]; more: boolean } | null {
    const cars = underWay('cp').get(sale);
    if (!cars) return null;
    const known = lanesIn('cp', sale, cars);
    const on = cars.filter(({ sale: s }) => s.lane || s.up || s.done || known.some((l) => inLane({ lane: null, run: s.run }, l))).length;
    return { lanes: known.flatMap((l) => l.lane ?? []), more: (cars.length - on) * known.length >= on };
  }

  function tell(): void {
    const now_ = list();
    shutSaid = shut().join();
    for (const l of listeners) {
      try {
        l(now_);
      } catch {
        // A follower that fails is the web server's to drop; the others still hear it.
      }
    }
  }

  // The server starts during a sale: the last car it saw on each of its blocks, and that where the sale stands is not known any
  // more until a room says it.
  for (const house of HALL_HOUSES)
    for (const [sale, cars] of underWay(house)) {
      const last = new Map<string | null, HallLot & { way: Way }>();
      for (const l of cars.filter((c) => c.sale.up && c.sale.run !== null).sort((a, b) => Date.parse(a.sale.up!) - Date.parse(b.sale.up!))) {
        const lane = l.sale.lane ?? null;
        last.set(lane, { ...l, way: wayTo(last.get(lane)?.way ?? null, l.sale.run!) });
      }
      // What was followed before the lanes were named was one of them.
      if (last.size > 1) last.delete(null);
      for (const [lane, { id, sale: s, way }] of last) {
        const since = Date.parse(s.up!);
        halls.set(keyOf(house, sale, lane), {
          house, sale, lane, from: null, to: null, ...way, twins: [], id, lot: id, sure: false, was: null, photo: null, before: null, name: null, year: null, make: null, model: null,
          since, bid: s.bid ?? null, bidSince: since, page: '', pageAt: 0,
          seenAt: since, lost: true, own: null, moved: since, still: null, quiet: null, closed: null, left: new Set(), over: overOf(house, s), ended: s.over && Date.parse(s.over) <= now() ? Date.parse(s.over) : null,
          green: s.green ?? null, greenBid: s.greenBid ?? null, lit: new Set(), litAt: 0,
          next: [], whole: false, last: null, told: false, pause: null, woke: 0, gone: [],
        });
      }
      spread(house, sale, cars);
      // The last car of a lane had had its turn: it was over.
      const lanes = lanesIn(house, sale, cars);
      if ((house === 'aq' && lanes.length > 1) || house === 'cp')
        for (const [lane, { sale: s }] of last) {
          const x = halls.get(keyOf(house, sale, lane))!;
          // Copart's lane had listed nobody after it.
          if (house === 'cp') x.whole = !!s.done && cars.every((c) => c.sale.lane !== lane || !!c.sale.up || !!c.sale.done);
          if (lane !== null && s.done && isLast(x, cars, lanes)) shutLane(x, cars, lanes, Date.parse(s.done));
        }
    }

  /** Its sale, or its lane, has not begun: nobody has bid on its first car. */
  function isAtStart(x: At, cars: HallLot[]): boolean {
    const its = cars.filter((c) => c.id !== x.id && inLane({ lane: c.sale.lane ?? null, run: c.sale.run }, x));
    const start = cars.find((c) => c.id === x.id)?.sale.start ?? null;
    return x.reached <= x.run && !x.gone.length && isFirstUp(x.house, x.run, { bid: x.bid, start, green: x.green }, its.map((c) => c.sale));
  }

  /** The numbers cars have been given since, the lists that have come in, the cars that have stayed on their block since they came up,
   *  the sales nobody has said anything of for a while, and those that ended. */
  function check(): void {
    const t = now();
    let changed = false;
    if ([...halls.values()].some((x) => x.house === 'aq')) for (const [sale, cars] of underWay('aq')) moved(sale, cars);
    for (const [sale, list] of lists) {
      if (t - list.at < LISTED_MS) continue;
      // Read again when another lane begins to be followed.
      const lanes = lanesHere('aq', sale).filter((x) => !x.lost && !list.read.has(x.lane));
      const cars = lanes.length ? underWay('aq').get(sale) : undefined;
      if (cars) read(sale, cars, list);
      for (const { lane } of lanes) list.read.add(lane);
      if (t - list.at > LIST_KEPT_MS) lists.delete(sale);
    }
    const sales = new Map(HALL_HOUSES.map((house) => [house, house === 'aq' || emptied.size || [...halls.values()].some((x) => x.house === house && x.ended === null) ? underWay(house) : null]));
    for (const [key, x] of halls) {
      if (x.over <= t) {
        halls.delete(key);
        changed = true;
      } else if (!x.lost && t - x.seenAt > NEWS_MS) {
        x.lost = true;
        // Somebody's page tells it every half minute, until nothing has moved there for STILL_MS.
        x.quiet = x.own === null && x.seenAt - x.moved >= STILL_MS - NEWS_MS && isAtStart(x, sales.get(x.house)?.get(x.sale) ?? []) ? x.moved : null;
        changed = true;
      } else if (x.lost && x.quiet !== null && t - x.seenAt > QUIET_MS) {
        x.quiet = null;
        changed = true;
      } else if (settle(x, sales.get(x.house)?.get(x.sale))) changed = true;
      // Nobody in the room any more: a pause lasts until the end it gave.
      if (x.lost && x.pause && (x.pause.until ?? 0) <= t) {
        x.pause = null;
        changed = true;
      }
    }
    for (const sale of emptied.keys()) if (!sales.get('mh')?.has(sale)) emptied.delete(sale);
    for (const [key, { at }] of waiting) if (at <= t) waiting.delete(key);
    for (const [house, under] of sales)
      for (const [sale, cars] of under ?? []) {
        const s = cars[0]!.sale;
        const here = lanesHere(house, sale);
        if (Date.parse(s.at) > t || saleOverAt(house, s) <= t) continue;
        const at = endedAt(house, sale, cars, t);
        if (at !== null) {
          end(house, sale, at, `with its run ${here.map((x) => x.run).join(' and ')}`);
          changed = true;
          continue;
        }
        // Its house says itself when it is over.
        if (house === 'mh' || house === 'gc') {
          if (house === 'mh' && endEmptied(sale)) changed = true;
          continue;
        }
        if (close(house, sale, cars, t)) changed = true;
        if (here.some((x) => !x.lost)) continue;
        const guess = house === 'cp' ? endGuessedOnline(sale, cars) : endGuessed(sale, cars);
        if (guess > t) continue;
        end(house, sale, guess, 'by the time its cars take, with nobody in its room');
        changed = true;
      }
    if (changed || shut().join() !== shutSaid) tell();
  }
  const timer = setInterval(check, 10_000);
  timer.unref();

  /** What a room shows now, on the page of that name (report); `only`: the sale it is of, by the page of its house, which the server reads
   *  itself (opened, gulf), or by the number of the room (Gulf Cars Auction). Returns which hall each of its blocks is, and whether the site is to
   *  hear of it. */
  function take(house: HallHouse, blocks: Block[], page: string, room?: string, only?: number): { halls: (Hall | null)[]; changed: boolean } {
    const t = now();
    const sales = underWay(house);
    const taken = blocks.map((): Hall | null => null);
    let changed = false;
    // The page of one room of Marhaba: its own page of them says which sale that is, or that the site does not have it. Of several rooms, the
    // address of their page gives the number of one alone, and not which.
    const number = house === 'mh' && blocks.length > 1 ? undefined : room;
    const isMh = house === 'mh' && number !== undefined;
    const its = only ?? (isMh ? [...open.rooms].find(([, r]) => r === number)?.[0] : undefined);
    const of = its !== undefined && sales.has(its) ? { sale: its, cars: sales.get(its)! } : null;
    const other = its !== undefined || (isMh && isKnownOpen() && open.others.has(number));
    for (const [i, b] of blocks.entries()) {
      const hit = of ? { sale: of.sale, car: carIn(of.sale, of.cars, house, b) } : only === undefined ? find(house, b, sales, other) : null;
      if (!hit) continue;
      if (number !== undefined && keepRoom(house, hit.sale, number)) changed = true;
      const own = page === OWN;
      const x = placeOf(house, hit.sale, b);
      const lane = b.lane ?? x?.lane ?? null;
      taken[i] = { sale: hit.sale, lane };
      const its = sales.get(hit.sale)![0]!.sale;
      if (waits(house, its, lane, b.run, t)) continue;
      const key = keyOf(house, hit.sale, lane);
      if (lane !== null && !halls.has(key)) {
        // The lane has a name now: what was followed without one was it, or is no longer followed.
        for (const y of lanesHere(house, hit.sale))
          if (y.lane === null && (y === x || y.lost)) {
            halls.delete(keyOf(house, hit.sale, null));
            if (y === x) halls.set(key, Object.assign(x, { lane }));
          }
      }
      const ended = x ? x.ended !== null : saleOverAt(house, its) <= t;
      // A lane that is over, and that no page follows any more, is as a sale that is.
      const over = ended || (!!x && x.closed !== null && x.lost);
      if (over && !goesOn(house, hit.sale, x, b, page)) continue;
      if (b.next.length >= SOME_NEXT) emptied.delete(hit.sale);
      const id = hit.car?.id ?? null;
      // Its house's list lags behind its room: a car that is still to come there may have come up already.
      const isLate = isListed(house) && !!x && x.own !== null && !own && id !== null && x.next.includes(id);
      // The car that waited there for the hour of the sale is on the block from then on.
      const start = Date.parse(its.at);
      const since = Math.max(t - b.age, start <= t ? start : -Infinity, isLate ? x.since : -Infinity);
      if (hit.car && b.branch) {
        const of = `${house} ${bare(b.branch)}`;
        branches.set(of, (branches.get(of) ?? new Set()).add(hit.sale));
      }
      let cars = sales.get(hit.sale)!;
      const sure = id !== null && (lotSaid(x, b, cars) === id || picturedIn(cars, house, x, b) === id);
      const another = !!x && isAnother(x, b, cars);
      const wrong = isWrong(cars, house, x, b);
      look(house, hit.sale, lane, cars, b.next, id === null ? lotSaid(x, b, cars) : null, t);
      if (x && x.run === b.run && !another && !wrong && (x.id === id || id === null || x.id === null)) {
        if (ended) {
          goOn(house, cars[0]!.sale, `its run ${x.run}`);
          changed = true;
        }
        x.seenAt = t;
        x.told = true;
        if ((x.own !== null) !== own) {
          x.own = own ? t : null;
          if (own && isMute(house)) {
            Object.assign(x, UNSEEN);
            x.lit.clear();
          }
          changed = true;
        }
        x.lot = id ?? lotOf(x, b, cars);
        const back = x.lost;
        if (x.lost || (id !== null && x.id === null)) {
          // What moved there meanwhile, nobody has seen; before a sale's first bid, nothing did.
          if (x.lost && x.quiet === null) x.moved = t - b.bidAge;
          x.lost = false;
          x.quiet = null;
          if (hit.car && x.id === null) Object.assign(x, { id, was: keptOf(hit.car), make: null, model: null });
          changed = true;
        }
        if (sure) x.sure = true;
        // A room may give the car's name after its number, and its photo a moment later still.
        if (x.name === null && b.name !== null) {
          Object.assign(x, { name: b.name, year: b.year, ...(x.id === null && namedIn(b.name)) });
          if (x.id === null) changed = true;
        }
        if (!x.photo) {
          x.photo = shotOf(cars, house, x, b);
          if (x.photo && x.id === null) changed = true;
        }
        // A car to come left the list, or changed places; or the last one did.
        const lists = b.next.length > 0 || b.whole;
        if (lists && b.next.join() !== x.next.join()) {
          x.next = b.next;
          changed = true;
        }
        if (lists) x.whole = b.whole;
        if (b.whole) x.last = b.run + b.next.length;
        // The site hears of a bid with its car (settle); on a car it does not have, with where the sale stands.
        const bid = hear(x, b, page, t);
        const light = shine(x, b, page, t);
        if ((bid || light) && x.id === null) changed = true;
        const pause = rest(x, b, page, t, bid);
        if (pause) changed = true;
        if (bid || light || pause) x.moved = light || pause ? t : Math.max(x.moved, x.bidSince);
        if (x.closed !== null && (back || bid)) {
          x.closed = null;
          changed = true;
          log(`halls: the ${house} sale ${hit.sale}, lane ${lane}, goes on after its run ${x.run}`);
        }
        const still = x.pause === null && x.closed === null && t - x.moved > STILL_MS ? x.moved : null;
        if (still !== x.still) {
          x.still = still;
          changed = true;
        }
        if (settle(x, cars)) changed = true;
        if (spread(house, hit.sale, cars)) changed = true;
        continue;
      }
      // Not the car the site had there: known since by its number or by its photo, where its name alone had told, or by a photo that is not
      // that car's; or it was the name of the one before, for a moment.
      const mistaken = !!x && x.run === b.run && (wrong || (another ? t - x.since < SETTLED_MS : sure && !x.sure));
      // Another car than the one already here, up before it: a room that no longer moves.
      if (x && !mistaken && since < x.since) continue;
      // Back, or far ahead: a page just opened may show an old car for a moment. Not when the cars passed over have left the
      // room's list: they were withdrawn. Nor at Gulf Cars Auction, whose room shows no car before it knows the one of the moment.
      if (x && (!x.lost || over) && house !== 'gc' && (b.run < x.run || (b.run > x.run + STEP && !isAfter(b.next, x.next))) && b.age < ODD_MS) continue;
      if (ended) goOn(house, cars[0]!.sale, x ? `its run ${x.run}` : 'it was taken as over');
      if (mistaken) {
        giveBack(x);
        cars = underWay(house).get(hit.sale) ?? cars;
        if (x.id !== null) log(`halls: the ${house} sale ${hit.sale}: the car at run ${b.run} is another one than its name had told`);
      } else if (x) settle(x, cars, since);
      const s = cars[0]!.sale;
      const fresh: At = {
        house,
        sale: hit.sale,
        lane,
        from: null,
        to: null,
        ...wayTo(x && !x.lost ? x : null, b.run),
        twins: twinsOf(house, hit.sale, lane, hit.car, lotSaid(x, b, cars), b.run, cars),
        id,
        lot: id ?? lotSaid(x, b, cars),
        sure,
        was: hit.car && keptOf(hit.car),
        photo: shotOf(cars, house, x, b),
        before: beforeOf(x, b, cars),
        name: b.name,
        year: b.year,
        ...(hit.car ? { make: null, model: null } : namedIn(b.name)),
        since,
        bid: b.bid,
        bidSince: t - b.bidAge,
        green: null,
        greenBid: null,
        lit: new Set(),
        litAt: 0,
        page,
        pageAt: t,
        seenAt: t,
        lost: false,
        own: own ? (x?.own ?? t) : null,
        moved: Math.max(since, t - b.bidAge),
        still: null,
        quiet: null,
        closed: null,
        left: x?.left ?? new Set(),
        over: Math.max(x?.over ?? 0, overOf(house, s)),
        ended: null,
        next: b.next,
        whole: b.whole,
        last: b.whole ? b.run + b.next.length : (x?.last ?? null),
        told: true,
        pause: x?.pause ?? null,
        woke: x?.woke ?? 0,
        gone: goneBy(x, since),
      };
      shine(fresh, b, page, t);
      rest(fresh, b, page, t, true);
      if (!x) log(`halls: the ${house} sale ${hit.sale}${lane === null ? '' : `, lane ${lane},`} is followed ${own ? 'by the page of its house' : 'from its room'}, at run ${b.run}`);
      halls.set(key, fresh);
      if (x && !x.lost) putOff(house, s, t, `at its run ${b.run}`);
      if (x && x.closed !== null) log(`halls: the ${house} sale ${hit.sale}, lane ${lane}, goes on after its run ${x.run}`);
      // The feed may have new lots in place of these since: read again.
      const last = underWay(house).get(hit.sale);
      settle(fresh, last);
      spread(house, hit.sale, last);
      changed = true;
    }
    return { halls: taken, changed };
  }

  return {
    /** What a room shows now, on the page of that name, and the room's own number (blocksOf). Returns which hall each of its blocks is, by its
     *  sale and its lane; null for one of a sale the site does not have. */
    report(house: HallHouse, blocks: Block[], page = '', room?: string): (Hall | null)[] {
      const t = now();
      const sale = house === 'gc' ? Number(room) : undefined;
      const cars = sale === undefined ? undefined : underWay('gc').get(sale);
      const { halls, changed } = take(house, cars ? blocks.map((b) => numbered(sale!, cars, b, t)) : blocks, page, house === 'gc' ? undefined : room, sale);
      if (changed) tell();
      return halls;
    },

    /**
     * The live rooms Marhaba has open now, by its page of them (../../collector/src/mhrooms.ts), each with the car on its block. Those nobody's
     * page says anything of, or only what is long past, are followed by it. A sale whose room is no longer there is over; one whose room has not
     * been there yet has not begun (shut). Returns how long until that page is to be read again (ms).
     */
    opened(said: MhRoom[]): number {
      const t = now();
      let changed = false;
      for (const r of said) if (r.sale !== null) for (const [sale, room] of rooms.mh) if (room === r.room && sale !== r.sale && forget(sale)) changed = true;
      const sales = underWay('mh');
      const saleOfRoom = new Map([...rooms.mh].map(([sale, room]) => [room, sale]));
      const before = [...open.rooms.values()].join();
      let every = ROOMS_MS;
      const none = !said.length;
      // It showed no room at all, and shows some again: how long the others are gone counts from now on.
      if (open.none && !none) for (const sale of open.without.keys()) open.without.set(sale, t);
      open.none = none;
      open.at = t;
      open.rooms.clear();
      open.others.clear();
      for (const r of said) {
        const sale = r.sale ?? saleOfRoom.get(r.room);
        const cars = sale === undefined ? undefined : sales.get(sale);
        if (sale !== undefined && !cars) open.others.add(r.room);
        if (sale === undefined || !cars) continue;
        open.rooms.set(sale, r.room);
        if (keepRoom('mh', sale, r.room)) changed = true;
        // It was only gone for a while.
        if (open.closed.delete(sale) && saleOverAt('mh', cars[0]!.sale) <= t) {
          goOn('mh', cars[0]!.sale, 'its room was gone, and is open again');
          changed = true;
        }
        if (r.run === null) continue;
        const was = open.blocks.get(sale);
        const same = was?.run === r.run && was.car === r.car ? was : null;
        const is: OnPage = {
          run: r.run,
          car: r.car,
          since: same?.since ?? t,
          bid: r.bid,
          bidSince: same && same.bid === r.bid ? same.bidSince : t,
          green: r.green,
          paused: r.paused ? (was?.paused ?? t) : null,
        };
        open.blocks.set(sale, is);
        const [x] = lanesHere('mh', sale);
        if (x && isTheirs(x, t) && !(is.run > x.run && t - is.since >= STUCK_MS)) {
          // Read again as soon as that page has been silent for too long, should it say nothing more.
          every = Math.min(every, Math.max(OWN_MS, x.seenAt + SILENT_MS - t));
          continue;
        }
        if (saleOverAt('mh', (underWay('mh').get(sale) ?? cars)[0]!.sale) > t) every = OWN_MS;
        const b: Block = {
          branch: null,
          lane: null,
          run: is.run,
          lot: is.car,
          name: r.name,
          year: r.year,
          age: t - is.since,
          bid: is.bid,
          bidAge: t - is.bidSince,
          ...(is.green !== null && { green: is.green, greenBid: null }),
          next: [],
          whole: false,
          pause: is.paused === null ? null : { prayer: false, left: null, age: t - is.paused },
        };
        if (take('mh', [b], OWN, r.room, sale).changed) changed = true;
      }
      // A room of a sale that is not known may be that of any.
      const unsure = said.some((r) => r.sale === null && !saleOfRoom.has(r.room));
      for (const kept of [open.blocks, open.closed]) for (const sale of kept.keys()) if (!sales.has(sale)) kept.delete(sale);
      for (const sale of open.without.keys()) if (!sales.has(sale) || open.rooms.has(sale)) open.without.delete(sale);
      for (const [sale, cars] of sales) {
        const s = cars[0]!.sale;
        const here = lanesHere('mh', sale);
        // Its room was never there, none of its cars came up, and a sale the site does not have has one: what was seen of it was seen in that one,
        // the end it was given included.
        const isOther =
          open.others.size > 0 && !rooms.mh.has(sale) && !cars.some((l) => l.sale.up) && (here.length > 0 || cars.some((l) => l.sale.done || l.sale.given));
        if (!isOther && saleOverAt('mh', s) <= t) open.without.delete(sale);
        else if (!unsure && !open.rooms.has(sale) && (isOther || Date.parse(s.at) - OPEN_BEFORE_MS <= t)) {
          const since = open.without.get(sale) ?? t;
          open.without.set(sale, since);
          if (!isOther && (!here.length || Date.parse(s.at) > t)) continue;
          if (here.some((x) => isTheirs(x, t))) continue;
          // A pause seen by nobody any more is forgotten (check): the page knew of it as it last showed that room.
          const paused = here.some((x) => x.pause) || (open.blocks.get(sale)?.paused ?? null) !== null;
          if (t - since < (paused ? PAUSED_SHUT_MS : none ? NONE_SHUT_MS : SHUT_MS)) {
            every = Math.min(every, SURE_MS);
            continue;
          }
          if (isOther) forget(sale);
          else {
            end('mh', sale, Math.max(...here.map(heardAt)), 'by its house, whose page no longer has its room');
            open.without.delete(sale);
            open.closed.add(sale);
          }
          changed = true;
        }
      }
      if (changed || [...open.rooms.values()].join() !== before || shut().join() !== shutSaid) tell();
      return every;
    },

    /**
     * Where a sale of Gulf Cars Auction stands, by the cars its house still lists there (../../collector/src/gulf.ts lookAt): the first one is on
     * the block, those the hall left aside come last. A page of its room knows better: while somebody has it open, that list only says which cars
     * are left (numbered). Unless that page has stopped: the car it shows has left the list, and so has one that was the first there after it. With
     * none left, the sale is over.
     */
    gulf({ sale, left, aside, since, none }: Pick<GcHall, 'sale' | 'left' | 'aside' | 'since' | 'none'>): void {
      const t = now();
      const cars = underWay('gc').get(sale);
      const was = looks.get(sale)?.passed;
      looks.delete(sale);
      if (!cars) return;
      const [first, ...rest] = left;
      if (first) {
        const x = halls.get(keyOf('gc', sale, null));
        const car = x && !left.some((c) => c.id === x.lot) ? x.lot : null;
        const passed = car === null ? null : { car, firsts: new Set([...(was?.car === car ? was.firsts : []), first.id]) };
        looks.set(sale, { left, aside, at: t, passed });
        if (x && isTheirs(x, t) && !(passed && passed.firsts.size > 1)) return;
        const { run, id, name, year } = first;
        const age = Math.max(0, t - since);
        const next = [...rest.map((c) => c.id), ...aside.filter((car) => !left.some((c) => c.id === car))];
        if (take('gc', [{ branch: null, lane: null, run, lot: id, name, year, age, bid: null, bidAge: age, next, whole: true }], OWN, undefined, sale).changed) tell();
        return;
      }
      const s = cars[0]!.sale;
      if (Date.parse(s.at) > t || saleOverAt('gc', s) <= t) return;
      end('gc', sale, none ?? t, 'by its house, which lists no car of it any more');
      tell();
    },

    /**
     * A page of Marhaba shows no car any more (Said.ended): the sale of that room is over, `room` being its number, else the one that page
     * followed; or all its sales. Not believed while a page still shows a car of the sale, nor during a pause; nor, of a sale nobody has
     * followed, in its first hour (it may start late) or before its cars can all have come up. Returns how many of those sales are over.
     */
    finished(house: HallHouse, page: string, said: 'room' | 'all', room?: string): number {
      const t = now();
      let over = 0;
      let changed = false;
      for (const [sale, cars] of underWay(house)) {
        const s = cars[0]!.sale;
        const here = lanesHere(house, sale);
        const known = rooms[house].get(sale);
        if (Date.parse(s.at) > t || (said === 'room' && !(room !== undefined && known !== undefined ? known === room : page !== '' && here.some((x) => x.page === page)))) continue;
        if (saleOverAt(house, s) > t) {
          // The room itself knows better than its house's page; an old page that shows no sale does not.
          if (here.some((x) => x.pause || (t - x.seenAt < SILENT_MS && (x.own === null || said === 'all')))) continue;
          if (!here.some((x) => x.told) && t - Date.parse(s.at) < Math.max(LATE_START_MS, cars.length * CAR_LEAST_MS)) continue;
          end(house, sale, here.length ? Math.max(...here.map(heardAt)) : t, said === 'room' ? 'by its room, which says so' : 'by its house, which sells nowhere now');
          changed = true;
        }
        over += 1;
      }
      if (changed) tell();
      return over;
    },

    /**
     * What Marhaba's lists say of a sale (../../collector/src/mhturns.ts): it is over since `since` (UTC), or cars of it had their turn after
     * that. It is not over while somebody is in its room (check looks again once nobody is), and they are not believed when that room lists
     * several cars to come.
     */
    turns(sale: number, says: 'over' | 'on', since: string): void {
      const t = now();
      const cars = underWay('mh').get(sale);
      if (!cars) return;
      const s = cars[0]!.sale;
      const isOver = saleOverAt('mh', s) <= t;
      if (says === 'over') {
        if (isOver) return;
        if (lanesHere('mh', sale).some((x) => !x.lost && x.next.length >= SOME_NEXT)) return log(`halls: the mh sale ${sale} is over by its lists, but its room shows cars to come`);
        emptied.set(sale, Math.min(t, Date.parse(since)));
        if (endEmptied(sale)) tell();
        return;
      }
      emptied.delete(sale);
      if (!isOver) putOff('mh', s, t, 'by its lists');
      else if (saleOverAt('mh', s) <= Date.parse(since)) goOn('mh', s, 'it was taken as over: its lists show others coming up');
      else return;
      tell();
    },

    /**
     * The cars of Al Qaryah a list of its site shows, by their lot numbers, as the extension read their cards: those of a sale under
     * way are still to come (read). They come in several requests, one after another.
     */
    listed(lots: number[]): void {
      const t = now();
      const shown = new Set(lots);
      for (const [sale, cars] of underWay('aq')) {
        const here = cars.flatMap(({ id }) => (shown.has(id) ? [id] : []));
        if (!here.length) continue;
        const was = lists.get(sale);
        lists.set(sale, { cars: new Set([...(was && t - was.at < LISTED_MS ? was.cars : []), ...here]), at: t, read: new Set() });
      }
    },

    /** The numbers of the rooms of Al Qaryah's sales, one a day, as its lists give them before the sale (../../collector/src/alqaryah.ts
     *  aqRoomsOf). */
    roomed(said: AqRoom[]): void {
      const news = said.filter(({ day, room }) => keepRoom('aq', aqSaleOn(day), room));
      if (news.length) tell();
    },

    /** The way straight to the rooms (../../prototype/src/extension/way.ts): their numbers, by sale ("aq-20270114"). Al Qaryah's, from
     *  yesterday's on; Marhaba's, those open now. */
    rooms(): Record<string, string> {
      const from = aqSaleOn(dubaiDay(new Date(now() - 24 * HOUR)));
      const now_ = isKnownOpen() ? [...open.rooms].sort(([a], [b]) => a - b) : [];
      return Object.fromEntries([...now_.map(([sale, room]) => [`mh-${sale}`, room]), ...[...rooms.aq].flatMap(([sale, room]) => (sale >= from ? [[`aq-${sale}`, room]] : []))]);
    },

    shut,

    /** Where each sale under way stands. */
    now: list,

    bids,
    ahead,
    lanesKnown,

    subscribe(listener: (halls: HallNow[]) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Looks at once for sales without news (every ten seconds otherwise). */
    check,

    stop(): void {
      clearInterval(timer);
    },
  };
}

export type Halls = ReturnType<typeof createHalls>;
