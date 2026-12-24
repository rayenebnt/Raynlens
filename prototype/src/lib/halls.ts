// Where each sale in the hall stands (lib/hall-now.ts), for the pages that follow it.

import { useSyncExternalStore } from 'react';
import { allHalls, onHalls, type HallNow } from './hall-now';

export { blockId, hallNow, pauseNow, placeOf, rankOf, type HallNow, type HallPause, type Place } from './hall-now';

/** Every sale in the hall under way that a room was seen for; the page draws again as soon as one goes on. */
export const useHalls = (): ReadonlyMap<string, HallNow> => useSyncExternalStore(onHalls, allHalls);
