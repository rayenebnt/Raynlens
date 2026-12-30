// A house's live sale, followed from the iPhone as the extension follows it on a computer (../extension/hall.ts): the car on each block, the
// highest bid on it, the hall's light and its pauses go to the Raynlens site at each change, for everyone, as long as the page is on the
// screen. Only that: never who bids, nor anything of the reader's own; and no button of the page is touched.
//
// Copart's live page stands in a frame of its site, on another address: the script at work in the frame reads it, and leaves what there is to
// say in the script's own place (gm.ts). The bar is drawn in the page around, the only one that can keep the screen on.

import { endTeller, hallTeller, lightKeeper, type EndSaid, type HallBlock } from '../extension/hall';
import { token } from '../extension/own';
import type { Room } from '../extension/room';
import { laneIn } from '../lib/block';
import { awake, isAwake } from './awake';
import type { Says } from './bar';
import { keep, kept } from './gm';
import { code, tell } from './tell';
import type { Words } from './words';

/** What a page shows of a live sale. */
export interface Live {
  house: 'mh' | 'aq' | 'cp' | 'gc';
  /** The car on the block of each lane, or of each sale. */
  rooms: Room[];
  /** Its browser translates it: its words may no longer follow the sale. */
  translated: boolean;
  /** Its reader has joined no sale yet: Copart's page has them pick one. */
  empty: boolean;
  /** It sells in another country. */
  abroad: boolean;
  /** It says that the sale is over, or, at Marhaba, that none is live. */
  ended: EndSaid | null;
  /** The number of its room, at Gulf Cars Auction that of the sale; null when its address has none. And since when the page has that address, ms. */
  room: string | null;
  since: number;
}

/** What the bar says of it. `stay`: the sale is followed, or about to be: the page and the screen are to stay on. */
export interface LiveSays extends Says {
  stay?: true;
}

/** The number of the room goes with its blocks once the address has been the same for this long: the site changes it before what it shows. At
 *  Gulf Cars Auction, nothing else says which sale it is: it always goes. */
const SAME_MS = 15_000;
/** The answer is waited for this long: the next change is not to wait for one that was lost. */
const HEAR_MS = 10_000;
/** As many at once, at most, on a slow network. */
const AT_ONCE = 2;
/** The site is to have the car of a block: it is waited for this long at most. */
const GIVEN_MS = 10_000;
/** A sale the site does not know is said to be so after this long: it may have just been given its cars. */
const UNKNOWN_MS = 6_000;

/** What the server says of the blocks it is told of: which sale and lane of the site each is, null for one of a sale it does not have; or, of
 *  an end, whether it took it. */
interface Heard {
  halls?: ({ sale: number; lane: string | null } | null)[];
  taken?: number | boolean;
}

/** A car stands on the block, of a sale in the Emirates. */
const isOn = (r: Room): boolean => r.run !== null && r.aed !== false;

/** Follows the live sales of a page. `soon`: the page is looked at again in so long, or before. */
export function follow(soon: (ms: number) => void) {
  const lightsOf = lightKeeper();
  const teller = hallTeller();
  const ender = endTeller();
  let live: Live | null = null;
  let telling = 0;
  /** Since when the site says it has none of these sales, ms; null when it has one, or has not said yet. */
  let unknown: number | null = null;
  /** Nothing has moved for long: nothing is told any more (../extension/hall.ts STILL_MS). */
  let still = false;
  /** Since when each lane shows its car. */
  const since = new Map<string, { lot: number | null; at: number }>();

  /** The blocks to tell of now: Copart's wait for the site to have their car. */
  function readyOf(rooms: Room[], has: (lot: number) => boolean, now: number): Room[] {
    return rooms.filter(({ lane, lot }) => {
      const was = since.get(lane ?? '');
      const at = was?.lot === lot ? was.at : now;
      since.set(lane ?? '', { lot, at });
      if (lot === null || has(lot) || now - at >= GIVEN_MS) return true;
      soon(at + GIVEN_MS - now);
      return false;
    });
  }

  async function send({ house, room, since: from }: Live, said: { blocks: HallBlock[]; ended?: EndSaid }): Promise<Heard | null> {
    telling += 1;
    const sure = said.ended || house === 'gc' || Date.now() - from >= SAME_MS;
    const heard = await tell<Heard>('hall', { house, page: token, ...(room && sure && { room }), ...said }, HEAR_MS);
    telling -= 1;
    return heard;
  }

  async function tellBlocks(at: Live, blocks: HallBlock[]): Promise<void> {
    const heard = await send(at, { blocks });
    if (!heard) return soon(teller.missed() + 50);
    teller.heard();
    const none = !!heard.halls?.length && heard.halls.every((h) => h === null);
    unknown = none ? (unknown ?? Date.now()) : null;
    if (none) soon(UNKNOWN_MS + 50);
    soon(0);
  }

  async function tellEnd(at: Live, ended: EndSaid): Promise<void> {
    if ((await send(at, { blocks: [], ended }))?.taken) ender.heard();
  }

  return {
    /** The page as it is now; `has`: whether the site has a car, by its number at the house. */
    look(now: Live, has: (lot: number) => boolean): void {
      live = now;
      if (!code || live.translated || telling >= AT_ONCE) return;
      const at = Date.now();
      // Copart's page writes the light beside the number of its car; the halls' may be that of the car before.
      const { rooms, again } = live.house === 'cp' ? { rooms: readyOf(live.rooms, has, at), again: null } : lightsOf(live.rooms, at);
      if (again !== null) soon(again);
      const news = teller.look(rooms, at);
      if (news.again !== null) soon(news.again);
      still = rooms.some(isOn) && news.tell === null && news.again === null;
      if (news.tell) void tellBlocks(live, news.tell);
      // At Gulf Cars Auction, the server sees it by itself.
      const end = ender.look(live.rooms.length || live.house !== 'mh' ? null : live.ended, live.room, at);
      if (end.again !== null) soon(end.again);
      if (end.tell && live.ended) void tellEnd(live, live.ended);
    },

    /** The site has just been given cars, or the network is back: all of it is told again at the next look. */
    anew(): void {
      teller.anew();
      ender.anew();
      unknown = null;
    },
    /** The site does not know this sale, as it last said. */
    lost: (): boolean => unknown !== null,

    /** `list`: where the cars of the house's sales are, for one the site has none of. */
    says({ say, f }: Words, list: string | null): LiveSays | null {
      if (!live) return null;
      const { empty, abroad, ended, house } = live;
      const rooms = live.rooms.filter(isOn);
      if (empty) return { text: say('ip.pick'), more: say('ip.pickD') };
      if (abroad) return { text: say('ip.abroad'), more: say('ip.abroadD') };
      if (!rooms.length) {
        if (ended) return { text: say(ended === 'room' ? 'ip.over' : 'ip.noLive') };
        return { text: say('ip.first'), stay: true };
      }
      if (unknown !== null && Date.now() - unknown >= UNKNOWN_MS)
        return list
          ? { text: say('ip.unknown'), more: say('ip.unknownD'), go: { text: say('ip.open'), to: list } }
          : { text: say('ip.unknown'), more: say('ip.unknownMh'), stay: true };
      if (still) return { text: say('ip.still'), more: say('ip.stillD') };
      const pauses = rooms.map((r) => r.pause);
      if (pauses.every((p) => p !== null)) {
        const until = pauses[0]!.until;
        return { text: say('ip.pause'), more: until ? say('ip.pauseTill', { n: Math.max(1, Math.ceil((until - Date.now()) / 60_000)) }) : '', stay: true };
      }
      const many = rooms.length > 2;
      const lines = rooms.map(({ run, amount, lane, branch }) => {
        const n = String(run);
        const on = say(amount === null || many ? 'ip.run' : 'ip.runAt', { n, bid: f.aed(amount ?? 0) });
        const letter = laneIn(lane)?.toUpperCase();
        if (many) return letter ? `${letter} ${on}` : on;
        const at = rooms.length < 2 ? null : letter ? say('ip.lane', { lane: letter }) : house === 'mh' ? branch : null;
        return at ? say('ip.at', { at, on }) : on;
      });
      return { text: say('ip.live'), more: lines.join(many ? ' \u00b7 ' : '\n'), good: true, stay: true };
    },
  };
}

// ---------------------------------------------------------------- the screen

/** The phone refused to keep it on, the last time it was asked. */
let refused = false;

/** What the bar says with it: the button that keeps the screen on, which takes a tap each time, or that the page is to stay there. */
export function withScreen(says: LiveSays | null, { say }: Words, draw: () => void): Says | null {
  if (!says?.stay) return says;
  const { stay: _, ...rest } = says;
  const more = (line: string) => [rest.more, line].filter(Boolean).join('\n');
  if (isAwake()) return { ...rest, more: more(say('ip.stay')) };
  if (refused) return { ...rest, more: more(say('ip.darkNo')) };
  return { ...rest, go: { text: say('ip.light'), to: () => void keepOn().then(draw) } };
}

/** At a tap of the reader. */
export async function keepOn(): Promise<void> {
  refused = !(await awake(true, 'live'));
}
/** The page is back in sight: it may be asked again. */
export const lightAgain = (): void => void (refused = false);

// ---------------------------------------------------------------- Copart's frame, and the page around it

/** What the frame last had to say, and when. */
export interface FrameSaid {
  at: number;
  says: LiveSays | null;
}
/** Said again this often while nothing changes. */
const FRAME_MS = 4_000;
/** Past this, the frame is no longer heard. */
export const FRAME_LATE_MS = 13_000;

let left: { at: number; says: string } = { at: 0, says: '' };
/** From the frame. */
export function leaveWord(says: LiveSays | null): void {
  const now = JSON.stringify(says);
  if (now === left.says && Date.now() - left.at < FRAME_MS) return;
  left = { at: Date.now(), says: now };
  void keep('frame', { at: left.at, says } satisfies FrameSaid);
}

/** In the page around it. */
export async function frameSaid(): Promise<FrameSaid | null> {
  const said = (await kept('frame')) as FrameSaid | null;
  return said && Date.now() - said.at < FRAME_LATE_MS ? said : null;
}
