// The way from Raynlens to the live room of a sale in the hall, on its house's own site: for the button of the site and of the panel
// (components/JoinHall.tsx), and for the notifications (notes.ts). At Marhaba, one address opens the sale under way, or all of them when
// it holds several at the same time; each has a room of its own too, by a number. At Al Qaryah, there is no way in without that number
// (aq.ts): the Raynlens server says it to all once somebody with the extension has had a list of its cars open, or the room itself
// (server/src/halls.ts rooms). Until then, the way is the page of its auctions.

import { AQ_AUCTIONS, aqRoom } from './aq.ts';
import { MH_ROOM } from './mh.ts';

/** The address to open. `room`: the number of the sale's room, null when it is not known; `lane`: of a sale on several, which one. */
export const wayTo = (house: string, room: string | null, lane: string | null): string =>
  house !== 'aq' ? (room === null ? MH_ROOM : `${MH_ROOM}/${room}`) : room === null ? AQ_AUCTIONS : aqRoom(room, lane);

/** It opens the live room itself: there is nothing to look for there. */
export const isStraight = (house: string, room: string | null): boolean => house !== 'aq' || room !== null;
