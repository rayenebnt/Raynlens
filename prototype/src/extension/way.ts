// The way from Raynlens to the live room of a sale in the hall, on its house's own site: for the button of the site and of the panel
// (components/JoinHall.tsx), and for the notifications (notes.ts). At Marhaba, one address opens the sale under way, or all of them when
// it holds several at the same time; each has a room of its own too, by a number. At Al Qaryah, there is no way in without that number
// (aq.ts): the Raynlens server says it to all once somebody with the extension has had a list of its cars open, or the room itself
// (server/src/halls.ts rooms). Until then, the way is the page of its auctions. Copart's live sales are held online alone: the way is
// the page its own « Join Auction » opens. At Gulf Cars Auction, the room of a sale goes by that sale's own number.

import { AQ_AUCTIONS, aqRoom } from './aq.ts';
import { CP_JOIN } from './cp.ts';
import { MH_ROOM } from './mh.ts';

/** Gulf Cars Auction's live room, by the number of its sale, for who has an account there; and the page of the sales of the day. */
export const GC_ROOM = 'https://www.gulfcarauction.com/auction-list';
export const GC_TODAY = 'https://www.gulfcarauction.com/todays-auction';

/** The address to open. `room`: the number of the sale's room, null when it is not known; `lane`: of a sale on several, which one. */
export const wayTo = (house: string, room: string | null, lane: string | null): string => {
  if (house === 'cp') return CP_JOIN;
  if (house === 'gc') return room === null ? GC_TODAY : `${GC_ROOM}?auction_id=${room}`;
  if (house === 'aq') return room === null ? AQ_AUCTIONS : aqRoom(room, lane);
  return room === null ? MH_ROOM : `${MH_ROOM}/${room}`;
};

/** It opens the live room itself: there is nothing to look for there. */
export const isStraight = (house: string, room: string | null): boolean => house !== 'cp' && ((house !== 'aq' && house !== 'gc') || room !== null);
