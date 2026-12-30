// Gulf Cars Auction as the extension sees it: its address, and how a car's page and its live room are named. Its pages name a car by its lot
// number, which the Raynlens data say the car of (Lite.gc). The extension reads there the address of the page and the price its bids' card
// shows everyone; in its live room, what gc-room.ts says. Its lists write the end of a chassis number on each car: nothing of a car is read
// there but the address of its page.

export const GC_ORIGIN = 'https://www.gulfcarauction.com';
const ORIGINS = [GC_ORIGIN, 'https://gulfcarauction.com'];
/** The pages the extension works on (manifest.json says the same). */
export const GC_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars. */
export const GC_CARS = `${GC_ORIGIN}/all-vehicle`;
/** Its live room, by the number of a sale, for who has an account there; and the page of the sales of the day. */
export const GC_ROOM = `${GC_ORIGIN}/auction-list`;
export const GC_TODAY = `${GC_ORIGIN}/todays-auction`;
/** Its sign-in page, where the room sends who is not signed in. */
export const GC_SIGN_IN = `${GC_ORIGIN}/login`;

/** The links to its cars' pages. */
export const GC_LINK = 'a[href*="/all-vehicle/"]';

export const isGcUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

const addressIn = (url: string | null | undefined): URL | null => {
  if (!isGcUrl(url)) return null;
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/** A car's page: /all-vehicle/<its lot number>, two letters then letters and figures (collector/src/gulf.ts). */
const CAR_PATH = /^\/all-vehicle\/([a-z]{2}[a-z\d]{3,12})\/?$/i;

/** The lot number of the car an address opens, in capitals; null for any other page, the list of the cars among them. */
export const gcLotOf = (url: string | null | undefined): string | null => CAR_PATH.exec(addressIn(url)?.pathname ?? '')?.[1]?.toUpperCase() ?? null;

/** Its live room: /auction-list, of the sale its address names (?auction_id=7001). */
export const isGcRoom = (url: string | null | undefined): boolean => /^\/auction-list\/?$/i.test(addressIn(url)?.pathname ?? '');

export const isGcSignIn = (url: string | null | undefined): boolean => /^\/login\/?$/i.test(addressIn(url)?.pathname ?? '');

/** The number of the live room of one of its sales, by the sale's key ("gc-7001"): the sale's own. Null for a sale of another house. */
export const gcRoomOf = (sale: string): string | null => /^gc-([1-9]\d{0,7})$/.exec(sale)?.[1] ?? null;

/** The number of the sale whose live room an address opens, or null. */
export function gcSaleOf(url: string | null | undefined): number | null {
  const n = isGcRoom(url) ? addressIn(url)!.searchParams.get('auction_id') : null;
  return n && /^[1-9]\d{0,7}$/.test(n) ? Number(n) : null;
}
