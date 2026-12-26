// Marhaba Auctions as the extension sees it: its address, and how a car's page is named. The extension reads there the
// address of the page and the starting price it shows, nothing else; it never shows Marhaba's lot number.

export const MH_ORIGIN = 'https://marhabaauctions.com';
const ORIGINS = [MH_ORIGIN, 'https://www.marhabaauctions.com'];
/** The pages the extension works on (manifest.json says the same). */
export const MH_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars on offer. */
export const MH_CARS = `${MH_ORIGIN}/vehicles`;
/** The live room of its sale under way; with several at the same time, the page to pick one. */
export const MH_ROOM = `${MH_ORIGIN}/auctions/live/join`;

export const isMhUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

/** A car's page: /vehicles/<its name>-<its number>, as "/vehicles/2020-mitsubishi-pajero-67777". */
const CAR_PATH = /^\/vehicles\/([a-z0-9-]*?-(\d+))\/?$/i;

/** The key of the car a Marhaba address opens (mh-<its number>, as on the Raynlens site), or null. */
export function mhLotIdOf(url: string | null | undefined): string | null {
  if (!isMhUrl(url)) return null;
  try {
    const n = CAR_PATH.exec(new URL(url).pathname)?.[2];
    return n ? `mh-${n}` : null;
  } catch {
    return null;
  }
}

/** A sale's page: /auctions/live/<its number>, in English or Arabic. */
const SALE_PATH = /^(?:\/ar)?\/auctions\/live\/(\d+)\/?$/i;

/** The number of the sale a Marhaba address opens, or null. */
export function mhSaleIdOf(url: string | null | undefined): number | null {
  if (!isMhUrl(url)) return null;
  try {
    const n = SALE_PATH.exec(new URL(url).pathname)?.[1];
    return n ? Number(n) : null;
  } catch {
    return null;
  }
}

/** Marhaba's live room: /auctions/live/join, and the room it leads to, /auctions/live/join/<the room's own id>, in
 *  English or Arabic. Its page shows each sale under way: the car on the block and the highest bid. */
const ROOM_PATH = /^(?:\/ar)?\/auctions\/live\/join(?:\/([0-9a-f]{8,40}))?\/?$/i;

/** What an address says of the live room it opens: its number, null on the page that leads to the rooms. Null for another page. */
function roomOf(url: string | null | undefined): { id: string | null } | null {
  if (!isMhUrl(url)) return null;
  try {
    const m = ROOM_PATH.exec(new URL(url).pathname);
    return m && { id: m[1] ?? null };
  } catch {
    return null;
  }
}
export const isMhRoom = (url: string | null | undefined): boolean => roomOf(url) !== null;

/** The number of the room an address opens; null when it gives none. */
export function mhRoomOf(url: string | null | undefined): string | null {
  const id = roomOf(url)?.id ?? null;
  return id !== null && /^[0-9a-f]{24}$/.test(id) ? id : null;
}
