/**
 * The resale sites: used cars for sale in the UAE, with their asking prices. The collector reads Cars24 and CarSwitch. The ads
 * of dubizzle and YallaMotor come from the browser extension, which reads those of the page its visitor has open there (ads.ts).
 * ok.com only republishes ads of other sites, some months after: it fills in where the others lack a model (okcom.ts).
 */
export type ResaleSource = 'cars24' | 'carswitch' | 'dubizzle' | 'yallamotor' | 'okcom';

/** Their names, as the site shows them. */
export const RESALE_NAMES: Record<ResaleSource, string> = {
  cars24: 'Cars24',
  carswitch: 'CarSwitch',
  dubizzle: 'dubizzle',
  yallamotor: 'YallaMotor',
  okcom: 'ok.com',
};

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
  uaq: 'Umm Al Quwain',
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

/**
 * An ad the extension read on a page its visitor had open: it was for sale that day (ResaleListing.seenAt), and nothing says
 * when it leaves its site. It counts from then as long as a car that left one (compare.ts HISTORY_DAYS).
 */
export const sighted = (l: { source: string }) => l.source === 'dubizzle' || l.source === 'yallamotor';

/**
 * The least a car for sale asks for, by its age: some ads give an instalment a month (3,000 AED for an X6 of 2020). Of 4,000
 * cars for sale in December 2026, the cheapest up to five years old asked 17,000 AED, up to twelve years 6,500, older 4,500.
 */
export const leastPrice = (age: number) => (age <= 5 ? 10_000 : age <= 12 ? 5_000 : 2_000);

/** The class or the series a maker files its cars under, and how it writes an engine of it: C 300 and C 63, LX 570, F 150. */
const SERIES: Record<string, { name: RegExp; engine: RegExp }> = {
  'mercedes-benz': { name: /^([a-z]{1,3})(?:-class)?(?:-(?:coupe|cabriolet|convertible|roadster|estate|saloon|suv))?$/, engine: /^\d{2,3}$/ },
  lexus: { name: /^([a-z]{2})(?:-series)?$/, engine: /^\d{3}[ht]?$/ },
  ford: { name: /^(f)-series(?:-pick-?up)?$/, engine: /^\d{3}$/ },
};

/**
 * The model as Cars24 and CarSwitch write it, for a site that files a car under its class or its series and keeps the engine in
 * the version: a "C-Class" in "C 300 AMG" is a C 300, a "GLB" in "AMG 35 4MATIC" a GLB 35, a "5 Series" in "530i" a 530i, an
 * "RX" in "350 Premier" an RX 350. All three in small letters with dashes, as in the addresses of the sites.
 */
export function engineModel(make: string, model: string, version: string): string {
  const words = version.split('-');
  // The older Patrol, still sold beside the new one, is a model of its own (compare.ts listingModel).
  if (make === 'nissan' && model === 'patrol' && words.includes('safari')) return 'patrol-safari';
  // So is the WRX STI, which sells for more than the WRX.
  if (make === 'subaru' && model === 'wrx' && words.includes('sti')) return 'wrx-sti';
  if (make === 'bmw' && /^\d-series/.test(model)) return words.find((w) => /^m?\d{3}l?[ied]?$/.test(w)) ?? model.replace(/^(\d-series).*/, '$1');
  const { name, engine } = SERIES[make] ?? {};
  const filed = name?.exec(model)?.[1];
  // The Maybachs and the Brabus sell for far more than the car they share their number with.
  if (!filed || !engine || words.includes('maybach') || words.includes('brabus')) return model;
  // An M-Class is an ML.
  const series = make === 'mercedes-benz' && filed === 'm' ? 'ml' : filed;
  for (const w of words.slice(0, 3)) {
    const n = w.startsWith(series) ? w.slice(series.length) : w;
    if (engine.test(n)) return `${series} ${n}`;
  }
  return make === 'lexus' ? series : model.replace(/-(class|series)\b.*$/, '-$1');
}

/** The words of an address, as the sites write a make or a model: "land-cruiser" is "LAND CRUISER". */
export const plain = (slug: string) => slug.replace(/-/g, ' ').toUpperCase();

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
  /**
   * The last time it was seen on the site, for one gone (it left between then and `goneAt`) and for one that only the visitors
   * of the extension see (sighted).
   */
  seenAt?: string;
  /** When the ad was published, for a site that says so (ok.com): its price is that old. */
  posted?: string | null;
}
