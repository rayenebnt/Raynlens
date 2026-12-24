/**
 * The used cars for sale on dubizzle and YallaMotor. Their sites let no program in, and Raynlens does not read them: as at Al
 * Qaryah and PLC Auction (alqaryah.ts, plc.ts), the browser extension reads the ads of the pages its visitor opens there, by
 * hand or all in one click. This is what it sends, checked here field by field. Each ad is kept beside those of the sites the
 * collector reads (store.ts applyResale), as a car to compare with, and refreshed when it is seen again.
 *
 * Facts of the cars only (sent.ts): an ad's address says its make, its model, its city and its number, and nothing is asked
 * about its seller, nor its title, its description or its photos.
 */
import { believable } from './compare.ts';
import { engineModel, leastPrice, plain, uaeCity } from './resale.ts';
import type { ResaleListing } from './resale.ts';
import { whole, words } from './sent.ts';

/** Ads sent at once, at most: a page of either site holds 25. */
export const ADS_MAX = 60;

/** An ad of dubizzle: /motors/used-cars/<make>/<model>/<day it was published>/<title>---<number>/, on the host of its city. */
const DUBIZZLE =
  /^https:\/\/([a-z]+)\.dubizzle\.com\/motors\/used-cars\/([a-z0-9-]{1,40})\/([a-z0-9-]{1,60})\/\d{4}\/\d{1,2}\/\d{1,2}\/([\w%.~+-]{0,400})---([0-9a-f]{32})$/;
/** An ad of YallaMotor: /used-cars/<make>/<model>/<year>/used-<make>-<model>-<year>-<city>-<number>. */
const YALLA = /^https:\/\/uae\.yallamotor\.com\/used-cars\/([a-z0-9-]{1,40})\/([a-z0-9-]{1,60})\/(\d{4})\/used-([a-z0-9-]{1,160})-(\d{1,12})$/;

/** A mobile number of the UAE in an ad's title, which its address repeats. */
const MOBILE = /5[024568]\d{7}/;
/** What an ad's title says of a car that no price of a running one sold in the Emirates compares with; "no accident" and the
 *  like are left alone. */
const UNFIT =
  /(?<!\b(?:no|not|non|never|without|zero|0)-)\b(?:damaged|salvage|scrap|flooded|write-?off|total-loss|spare-parts|(?:for|only)-parts|parts-only|not-(?:working|running)|(?:with|minor|small|big|major)-accident|accident-(?:car|damage)|for-export|export-only|only-export)\b/;

/** What an ad's address says. */
interface Address {
  source: 'dubizzle' | 'yallamotor';
  id: string;
  url: string;
  make: string;
  model: string;
  /** YallaMotor's says it. */
  year: number | null;
  city: string | null;
}

/** An ad's address, without what a link adds to it, in the site's English pages; null when it is not one, or not to be kept. */
export function addressOf(v: unknown): Address | null {
  if (typeof v !== 'string' || v.length > 600 || !URL.canParse(v)) return null;
  const { origin, pathname } = new URL(v);
  const url = origin + pathname.replace(/^\/ar\//, '/').replace(/\/$/, '');
  const [, host = '', make, model, title = '', id] = DUBIZZLE.exec(url) ?? [];
  if (make && model && id) {
    const city = uaeCity(host);
    const said = decoded(title).toLowerCase();
    if ((host !== 'uae' && !city) || MOBILE.test(said.replace(/[^\d\p{L}]+/gu, '')) || UNFIT.test(said)) return null;
    return { source: 'dubizzle', id, url: `${url}/`, make, model, year: null, city };
  }
  const [, mk, md, year, name = '', n] = YALLA.exec(url) ?? [];
  if (!mk || !md || !n) return null;
  const car = `${mk}-${md}-${year}-`;
  return { source: 'yallamotor', id: n, url, make: mk, model: md, year: Number(year), city: name.startsWith(car) ? uaeCity(name.slice(car.length)) : null };
}

/** The words of an address, those of Arabic titles included. */
function decoded(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** A trim as the addresses write their words, without the size of the engine: "2.0T C 300 AMG" is "c-300-amg". */
const versionOf = (trim: string | null) =>
  (trim ?? '')
    .toLowerCase()
    .replace(/\b\d\.\d ?[a-z]{0,2}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** One ad the extension sent, as the collector keeps a listing; null when it is not one, or says too little to compare with. */
export function adOf(v: unknown, now = new Date()): ResaleListing | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const at = addressOf(o.url);
  const thisYear = now.getUTCFullYear();
  const year = whole(o.year, 1980, thisYear + 1);
  if (!at || year === null || (at.year !== null && at.year !== year)) return null;
  // Under 1,000 km, a new car, whatever its site calls it.
  const km = whole(o.km, 1_000, 1_000_000);
  const price = whole(o.price, leastPrice(thisYear - year), 20_000_000);
  if (price === null || !believable(km, year, now)) return null;
  const trim = words(o.trim, 60);
  const variant = trim && !/^others?$/i.test(trim) ? trim : null;
  return {
    source: at.source,
    id: at.id,
    make: plain(at.make),
    model: plain(engineModel(at.make, at.model, versionOf(variant))),
    year,
    variant,
    fuel: words(o.fuel, 20),
    km,
    price,
    priceBefore: null,
    specs: o.specs === 'gcc' || o.specs === 'imported' ? o.specs : null,
    city: at.city,
    siteStatus: null,
    url: at.url,
    image: null,
  };
}

/** The ads of a request ({ ads: […] }, ADS_MAX at most); null when it is not one. What is no car to compare with is left out. */
export function adsOf(data: unknown, now = new Date()): ResaleListing[] | null {
  const ads = (data as { ads?: unknown } | null)?.ads;
  if (!Array.isArray(ads) || !ads.length || ads.length > ADS_MAX) return null;
  const kept = new Map<string, ResaleListing>();
  for (const v of ads) {
    const ad = adOf(v, now);
    if (ad) kept.set(`${ad.source} ${ad.id}`, ad);
  }
  return [...kept.values()];
}
