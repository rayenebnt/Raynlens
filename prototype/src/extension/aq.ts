// Al Qaryah Auctions as the extension sees it: its address, and how a car's page is named. The Raynlens server does not
// read this site: the extension reads the facts of the cars on the page its visitor has open (aq-read.ts), and sends them
// to the server, which says what they are worth and shows them on the Raynlens site.

export const AQ_ORIGIN = 'https://alqaryahauction.com';
const ORIGINS = [AQ_ORIGIN, 'https://www.alqaryahauction.com'];
/** The pages the extension works on (manifest.json says the same). */
export const AQ_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars on offer. */
export const AQ_CARS = `${AQ_ORIGIN}/vehicle`;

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
  /** The address without what follows it (?…, #…). */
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
    return { id: m[4].toLowerCase(), make: words(m[1]), model: words(m[2]), year: m[3] ? Number(m[3]) : null, url: u.origin + u.pathname };
  } catch {
    return null;
  }
}

/** A photo of its picture server, at any size, as the server takes it (collector/src/alqaryah.ts). The site shows another
 *  picture until a car's own is loaded. */
const PHOTO = /^https:\/\/d38ysq0a2r9nxs\.cloudfront\.net\/(?:fit-in\/\d{2,4}x\d{2,4}\/)?assets\/\d{4}\/\d{1,2}\/\d{1,2}\/[\w.-]{1,120}\.jpe?g$/i;
export const isAqPhoto = (url: unknown): url is string => typeof url === 'string' && PHOTO.test(url);

/** The key of a car of Al Qaryah: aq-<its lot number>. */
export const aqKey = (lot: number) => `aq-${lot}`;
export const isAqKey = (id: string) => /^aq-\d+$/.test(id);
