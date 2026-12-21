/**
 * The resale sites the collector reads, with their asking prices: used cars for sale in the UAE (Cars24, CarSwitch), and
 * in Saudi Arabia (CarSwitch KSA, its prices turned into AED), whose cars stand in only where the UAE sites have too few
 * identical cars (compare.ts).
 */
export type ResaleSource = 'cars24' | 'carswitch' | 'carswitch_ksa';

/** Their names, as the site shows them. */
export const RESALE_NAMES: Record<ResaleSource, string> = { cars24: 'Cars24', carswitch: 'CarSwitch', carswitch_ksa: 'CarSwitch KSA' };

/** A site of another country than the UAE: its cars are a fallback, never a sale of the UAE market (compare.ts, recent.ts). */
export const abroad = (source: ResaleSource) => source === 'carswitch_ksa';

/**
 * The site itself says the car is sold. CarSwitch keeps a sold car in its search for a while, as "delisted", its page
 * marked Sold: it is no longer for sale, and left the market at its last asking price.
 */
export const soldOnSite = (l: Pick<ResaleListing, 'source' | 'siteStatus'>) =>
  (l.source === 'carswitch' || l.source === 'carswitch_ksa') && l.siteStatus === 'delisted';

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
  /** Asking price now, AED (a price in Saudi riyals is turned into AED: both are pegged to the US dollar). */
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
}
