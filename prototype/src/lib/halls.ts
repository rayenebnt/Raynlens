// Where each live sale stands (lib/hall-now.ts), for the pages that follow it.

import { useSyncExternalStore } from 'react';
import type { House } from './car';
import { CARS } from './data';
import { allHalls, allRooms, hallNow, isBefore, onHalls, type HallNow, type Halls } from './hall-now';

export { blockId, everyOf, hallNow, isAside, isOver, isShut, lanesNow, otherName, pauseNow, placeOf, rankOf, reachedBy, resultNow, runAhead, saleLanes, SOON_CARS, stillSince, type HallNow, type HallOther, type HallPause, type Halls, type Place } from './hall-now';

/** Every live sale under way that a room was seen for; the page draws again as soon as one goes on. */
export const useHalls = (): Halls => useSyncExternalStore(onHalls, allHalls);

/** Nobody has bid yet on the first car of that sale, or of that lane of it: it is about to start. */
export const isToStart = (h: HallNow, halls: Halls): boolean => isBefore(h, CARS.filter((c) => hallNow(c, halls) === h));

/** The number of a sale's live room (extension/way.ts); null while it is not known. */
export const useRoom = (house: House, sale: number): string | null => useSyncExternalStore(onHalls, allRooms)[`${house}-${sale}`] ?? null;
