/**
 * The resale sites the collector reads: used cars for sale in the UAE, with their asking prices. ok.com only republishes ads of
 * other sites, some months after: it fills in where the two others lack a model (okcom.ts).
 */
export type ResaleSource = 'cars24' | 'carswitch' | 'okcom';

/** Their names, as the site shows them. */
export const RESALE_NAMES: Record<ResaleSource, string> = { cars24: 'Cars24', carswitch: 'CarSwitch', okcom: 'ok.com' };

/** The cities of the UAE, as people write them. */
const CITIES: Record<string, string> = {
  dubai: 'Dubai',
  abudhabi: 'Abu Dhabi',
  sharjah: 'Sharjah',
  ajman: 'Ajman',
  alain: 'Al Ain',
  rak: 'Ras Al Khaimah',
  rasalkhaimah: 'Ras Al Khaimah',
  fujairah: 'Fujairah',
  ummalquwain: 'Umm Al Quwain',
};
/** A city as a site writes it in its links ("abu-dhabi", "rak"), as people write it. */
export const uaeCity = (slug: string) => CITIES[slug.replace(/-/g, '')] ?? null;

/** How early a site can be read again: the turns come every hour, and readings take a while. */
export const RESALE_EARLY_MS = 5 * 60_000;

/**
 * A resale site is due when its last full reading began `everySec` ago, or never was: a reading that stopped short is
 * made again at the next turn.
 */
export const resaleDue = (lastFullStart: number | null, everySec: number, now = Date.now()) =>
  lastFullStart === null || now - lastFullStart >= everySec * 1000 - RESALE_EARLY_MS;

/**
 * The site itself says the car is sold. CarSwitch keeps a sold car in its search for a while, as "delisted", its page
 * marked Sold: it is no longer for sale, and left the market at its last asking price.
 */
export const soldOnSite = (l: Pick<ResaleListing, 'source' | 'siteStatus'>) => l.source === 'carswitch' && l.siteStatus === 'delisted';

/**
 * An ad the site republished from another one, at the price asked when it was published, some months ago: it says what a car
 * was worth, not that it is for sale today.
 */
export const republished = (l: Pick<ResaleListing, 'source'>) => l.source === 'okcom';

/** A used car for sale on a resale site, as the collector keeps it. */
export interface ResaleListing {
  source: ResaleSource;
  id: string;
  /** As the site writes them ("MERCEDES-BENZ", "LAND CRUISER"). */
  make: string;
  model: string;
  year: number | null;
  /** Trim, engine and grade ("Basic • 1.5 L • GL"). */
  variant: string | null;
  fuel: string | null;
  km: number | null;
  /** Asking price now, AED. */
  price: number | null;
  /** The crossed-out price, when the site shows a reduction. */
  priceBefore: number | null;
  specs: 'gcc' | 'imported' | null;
  city: string | null;
  /**
   * As the site says; for one gone, its last. Cars24: AVAILABLE, RESERVED (a buyer paid a refundable deposit),
   * COMING_SOON… CarSwitch: published, delisted (sold: see soldOnSite).
   */
  siteStatus: string | null;
  url: string;
  image: string | null;
  /** When it was found gone from the site (sold or taken down); absent while it is listed. */
  goneAt?: string | null;
  /** For one gone: the last time it was still on the site. It left between then and `goneAt`. */
  seenAt?: string;
  /** When the ad was published, for a site that says so (ok.com): its price is that old. */
  posted?: string | null;
}
