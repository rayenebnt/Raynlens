// The auction houses' sites the extension works on, and the way from a car to its page there.

import { isArabicPage, isEaUrl, lotIdOf, lotUrl } from './ea';
import { isMhUrl, mhLotIdOf } from './mh';
import type { House } from '../lib/snapshot';

/** The house whose site an address is on, or null. */
export const houseOfUrl = (url: string | null | undefined): House | null => (isEaUrl(url) ? 'ea' : isMhUrl(url) ? 'mh' : null);

/** The key of the car an address opens, as the Raynlens data name it (an Emirates Auction lot number, or mh-<number>). */
export const carKeyOf = (url: string | null | undefined): string | null => lotIdOf(url) ?? mhLotIdOf(url);

/** A car's page on its house's site: Emirates Auction's in the language the reader uses there. */
export const carPageOf = (c: { id: string; house: House; url: string }, arabic: boolean) => (c.house === 'mh' ? c.url : lotUrl(c.id, arabic));

export { isArabicPage };
