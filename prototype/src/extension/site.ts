// The auction houses' sites the extension works on, and the way from a car to its page there.

import { isArabicPage, isEaUrl, lotIdOf, lotUrl } from './ea';
import { isMhUrl, mhLotIdOf } from './mh';
import { awObjOf, isAwUrl } from './aw';
import { isAqUrl } from './aq';
import { isPlUrl, plKey, plPageOf, uaeByNumber } from './pl';
import { cpKey, cpLotOf, isCpUrl } from './cp';
import { gcLotOf, isGcUrl } from './gc';
import type { House } from '../lib/snapshot';

/** The house whose site an address is on, or null. */
export const houseOfUrl = (url: string | null | undefined): House | null =>
  isEaUrl(url) ? 'ea' : isMhUrl(url) ? 'mh' : isAwUrl(url) ? 'aw' : isAqUrl(url) ? 'aq' : isPlUrl(url) ? 'pl' : isCpUrl(url) ? 'cp' : isGcUrl(url) ? 'gc' : null;

/**
 * The key of the car an address opens, as the Raynlens data name it (an Emirates Auction lot number, mh-<number> or
 * aw-<lot>). Al Wataneya's pages name a vehicle by its own id, Gulf Cars Auction's by its lot number: `names` says which car each
 * is of (Lite.aw, Lite.gc). Al Qaryah's do not give the car's lot number: only the page says it (aq-read.ts). PLC Auction's do, for
 * the cars in the Emirates (pl.ts); Copart's too, wherever the car is (cp.ts).
 */
export const carKeyOf = (url: string | null | undefined, names: Record<string, string> = {}): string | null => {
  const name = nameIn(url);
  const pl = plPageOf(url);
  const cp = cpLotOf(url);
  return lotIdOf(url) ?? mhLotIdOf(url) ?? (name ? (names[name] ?? null) : pl && uaeByNumber(pl.from) ? plKey(pl) : cp !== null ? cpKey(cp) : null);
};
/** What an address of Al Wataneya or Gulf Cars Auction calls the car it opens; null for any other. */
export const nameIn = (url: string | null | undefined): string | null => awObjOf(url) ?? gcLotOf(url);

/** A car's page on its house's site: Emirates Auction's in the language the reader uses there. */
export const carPageOf = (c: { id: string; house: House; url: string | null }, arabic: boolean) => (c.house === 'ea' ? lotUrl(c.id, arabic) : (c.url ?? ''));

export { isArabicPage };
