// Emirates Auction as the extension sees it: its address, and how a vehicle lot's page is named.

export const EA_ORIGIN = 'https://www.emiratesauction.com';
/** The pages the extension works on (manifest.json says the same). */
export const EA_PAGES = `${EA_ORIGIN}/*`;
/** Where to start on the site: the vehicles for sale. */
export const EA_MOTORS = `${EA_ORIGIN}/motors`;

/** The site's id for its "Vehicles & Machinery" auction, last part of a lot's address. */
const VEHICLES = 4;
const LOT_PATH = new RegExp(`^/(?:ar/)?auctions/vehicles/(\\d+)/${VEHICLES}(?:/|$)`);

export const isEaUrl = (url: string | null | undefined): url is string => !!url && url.startsWith(`${EA_ORIGIN}/`);

/** The id of the vehicle lot an Emirates Auction address opens, or null: /auctions/vehicles/<id>/4, also in Arabic (/ar/…). */
export function lotIdOf(url: string | null | undefined): string | null {
  if (!isEaUrl(url)) return null;
  try {
    return LOT_PATH.exec(new URL(url).pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** A lot's page, in the language the site is read in. */
export const lotUrl = (id: string, arabic: boolean) => `${EA_ORIGIN}${arabic ? '/ar' : ''}/auctions/vehicles/${id}/${VEHICLES}`;

export const isArabicPage = (url: string | null | undefined) => isEaUrl(url) && new URL(url).pathname.startsWith('/ar/');
