// The auction houses' sites the extension works on, and the way from a car to its page there.

import { isArabicPage, isEaUrl, lotIdOf, lotUrl } from './ea';
import { isMhUrl, mhLotIdOf } from './mh';
import { awObjOf, isAwUrl } from './aw';
import { isAqUrl } from './aq';
import type { House } from '../lib/snapshot';

/** The house whose site an address is on, or null. */
export const houseOfUrl = (url: string | null | undefined): House | null =>
  isEaUrl(url) ? 'ea' : isMhUrl(url) ? 'mh' : isAwUrl(url) ? 'aw' : isAqUrl(url) ? 'aq' : null;

/**
 * The key of the car an address opens, as the Raynlens data name it (an Emirates Auction lot number, mh-<number> or
 * aw-<lot>). Al Wataneya's pages name a vehicle by its own id: `aw` says which car each id is (Lite.aw). Al Qaryah's do not
 * give the car's lot number: only the page says it (aq-read.ts).
 */
export const carKeyOf = (url: string | null | undefined, aw: Record<string, string> = {}): string | null => {
  const obj = awObjOf(url);
  return lotIdOf(url) ?? mhLotIdOf(url) ?? (obj ? (aw[obj] ?? null) : null);
};

/** A car's page on its house's site: Emirates Auction's in the language the reader uses there. */
export const carPageOf = (c: { id: string; house: House; url: string }, arabic: boolean) => (c.house === 'ea' ? lotUrl(c.id, arabic) : c.url);

export { isArabicPage };
