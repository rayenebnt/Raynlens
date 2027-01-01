// Al Qaryah Auctions as the extension sees it: its address, and how a car's page is named. The Raynlens server does not
// read this site: the extension reads the facts of the cars on the page its visitor has open (aq-read.ts), and sends them
// to the server, which says what they are worth and shows them on the Raynlens site.

export const AQ_ORIGIN = 'https://alqaryahauction.com';
const ORIGINS = [AQ_ORIGIN, 'https://www.alqaryahauction.com'];
/** The pages the extension works on (manifest.json says the same). */
export const AQ_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars on offer. */
export const AQ_CARS = `${AQ_ORIGIN}/vehicle`;
/** Its sales: the way to a live room whose number is not known yet (aqRoom). The green button of the sale under way leads there:
 *  « Join Auction ». */
export const AQ_AUCTIONS = `${AQ_ORIGIN}/auctions`;
/** Its calendar of the sales to come, whose address the site spells so. */
export const AQ_CALENDAR = `${AQ_ORIGIN}/auction-calender`;

export const isAqUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

/** A car's page: /vehicle-details/<make>/<model>/<year>-<the page's own id>, in English or Arabic. */
const CAR_PATH = /^(?:\/ar)?\/vehicle-details\/([^/]+)\/([^/]+)\/(?:((?:19|20)\d\d)-)?([0-9a-f]{24})\/?$/i;

export interface AqPage {
  /** The page's own id: no lot number, which only the page itself shows. */
  id: string;
  /** The car as its address writes it: "tesla", "model 3", 2023. */
  make: string;
  model: string;
  year: number | null;
  /** The address without what follows it (?…, #…), and as the server takes it. */
  url: string;
}

/** The car's page an address opens, or null. */
export function aqPageOf(url: string | null | undefined): AqPage | null {
  if (!isAqUrl(url)) return null;
  try {
    const u = new URL(url);
    const m = CAR_PATH.exec(u.pathname);
    if (!m) return null;
    const words = (s: string) => decodeURIComponent(s).replace(/-+/g, ' ').trim();
    return { id: m[4]!.toLowerCase(), make: words(m[1]!), model: words(m[2]!), year: m[3] ? Number(m[3]) : null, url: u.origin + u.pathname.replace(/'/g, '%27') };
  } catch {
    return null;
  }
}

/** Its live room: /auction-join, for a sale and one of its lanes (?id=…&lane=…). Its page shows the car on the block and the
 *  highest bid. The sale goes there by a number of the site's own, which its lists of cars give before the sale (aq-days.ts
 *  roomsIn), and the address of the room to whoever is in it. */
const ROOM_PATH = /^(?:\/ar)?\/auction-join\/?$/i;

/** The address of the room of that number, on the lane named, else on the first: that of a sale which has only one. */
export const aqRoom = (room: string, lane: string | null) => `${AQ_ORIGIN}/auction-join?id=${room}&lane=lane-${lane ?? 'a'}`;

/** The number of the room an address opens; null when it gives none. */
export function aqRoomOf(url: string | null | undefined): string | null {
  const id = isAqRoom(url) ? new URL(url!).searchParams.get('id') : null;
  return id !== null && /^[0-9a-f]{24}$/.test(id) ? id : null;
}

export function isAqRoom(url: string | null | undefined): boolean {
  if (!isAqUrl(url)) return false;
  try {
    return ROOM_PATH.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** The list of its cars, those of one of its sales (AQ_CARS), in English or Arabic. */
const LIST_PATH = /^(?:\/ar)?\/vehicle\/?$/i;

export function isAqList(url: string | null | undefined): boolean {
  if (!isAqUrl(url)) return false;
  try {
    return LIST_PATH.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** Its calendar, spelt one way or the other, in English or Arabic. */
const CALENDAR_PATH = /^(?:\/ar)?\/auction-calend[ae]r\/?$/i;

export function isAqCalendar(url: string | null | undefined): boolean {
  if (!isAqUrl(url)) return false;
  try {
    return CALENDAR_PATH.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** The photo of a car, by its address: the site keeps them on a server of their own. What it shows until one is loaded, or in
 *  its place, is not one: a picture of the site itself, "default-…". The Raynlens server knows the photo server, and has the
 *  last word (collector/src/alqaryah.ts). */
const PHOTO = /^https:\/\/(?!(?:www\.)?alqaryahauction\.com\/)[^\s"'<>\\]{1,400}$/i;
export const isAqPhoto = (url: unknown): url is string => typeof url === 'string' && PHOTO.test(url) && !/\/default[^/]*$/i.test(url);
/** The photo an image shows, or will once it is loaded: the site just gave it its address. Null when it is another picture. */
export const aqPhotoOf = (image: { currentSrc: string; src: string }): string | null => [image.currentSrc, image.src].find(isAqPhoto) ?? null;

/** Where the house's pages show a photo from, whatever store its file lies in. */
const SHOWN_FROM = 'https://d38ysq0a2r9nxs.cloudfront.net/fit-in/1200x675/';
/** The address they show that photo at, in large: its file has the same path everywhere. Null when it is written another way. */
export function aqLargePhoto(url: string): string | null {
  const file = /\/(assets\/[^?#]+)$/.exec(url)?.[1];
  return file ? SHOWN_FROM + file : null;
}

/** The most cars asked for at once: the whole of a large sale. */
export const MOST_CARS = 600;

/** The key of a car of Al Qaryah: aq-<its lot number>. */
export const aqKey = (lot: number) => `aq-${lot}`;
export const isAqKey = (id: string) => /^aq-\d+$/.test(id);
