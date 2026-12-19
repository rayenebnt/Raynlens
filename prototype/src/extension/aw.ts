// Al Wataneya Auctions as the extension sees it: its address, and how a vehicle's page is named. Its pages name a vehicle
// by Al Wataneya's own id (?obj=…), not by its lot number: the Raynlens data say which car that id is (Lite.aw). The
// extension reads there the address of the page, nothing else: the offers are sealed, the page shows no price.

export const AW_ORIGIN = 'https://alwataneya.ae';
const ORIGINS = [AW_ORIGIN, 'https://www.alwataneya.ae'];
/** The pages the extension works on (manifest.json says the same). */
export const AW_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its vehicles sold by sealed offers. */
export const AW_CARS = `${AW_ORIGIN}/seller-buyer/all-auction/silent-auctions`;

export const isAwUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Al Wataneya's id of the vehicle an address opens, or null. Its lists link a vehicle's page as
 * …/vehicle-view-details?obj=<id>&auction_id=<id>; the same page also answers at …/vehicle-details?….
 */
export function awObjOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!ORIGINS.includes(u.origin) || !/\/vehicle-(?:view-)?details\/?$/i.test(u.pathname)) return null;
    const obj = u.searchParams.get('obj');
    return obj && GUID.test(obj) ? obj.toLowerCase() : null;
  } catch {
    return null;
  }
}
