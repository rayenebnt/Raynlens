import { carKey, CLOSEST_YEARS } from './compare.ts';
import { getText } from './http.ts';
import { objectAt, streamOf } from './pagedata.ts';
import { uaeCity } from './resale.ts';
import type { ResaleListing } from './resale.ts';
import { robotsAllow } from './robots.ts';
import type { Store } from './store.ts';

/**
 * Reads used cars on ok.com (UAE), which republishes ads of other UAE sites, each on a page of its own with its date. It has
 * no list by model, but its map names every page, and a page's name says which car it is: "nissan-patrol-2014-se-special-
 * petrol-auto-awd". So only the pages of the models that lack cars for sale are read (adsFor), each once, slowly (config.ts),
 * for their price and mileage; its rules for robots are read before its map, and followed. The ads people place on ok.com
 * itself are left out: many of them have a made-up price. Only the car is kept: nothing about the seller, and no photo.
 */
const SITE = 'https://ae.ok.com';

/** A republished ad as the map names it: its page, and the car, written as the other resale sites write it. */
export interface OkAd {
  id: string;
  url: string;
  make: string;
  model: string;
  year: number;
  city: string | null;
}

/** An ad as its page describes it: only what the collector keeps. */
export interface RawOkAd {
  id: string;
  title: string | null;
  /** As the page's data write it: "14000", "21500_22500" for a range, or nothing. */
  amount: string | null;
  year: string | null;
  km: string | null;
  /** When it was published, in milliseconds. */
  posted: string | null;
  /** 1: republished from another site. */
  source: number | null;
}

// ---------------------------------------------------------------- its map

/** An ad's page. The ids of 17 digits are those of the republished ads; its page says it for sure (RawOkAd.source). */
const AD_PAGE = /^https:\/\/ae\.ok\.com\/en\/city-([a-z-]+)\/cate-car-used-car\/([a-z0-9-]+)-(\d{17})\/$/;
const locsOf = (xml: string) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]!);

/** The maps of the car ads, from the index of the site's maps. */
export const carMapsOf = (xml: string) => locsOf(xml).filter((u) => u.startsWith(`${SITE}/`) && /\/detail_en_cars?\d+_sitemap\.xml$/.test(u));

/** The republished ads a map names, for the cars whose page's name can be read. */
export function adsOfMap(xml: string): OkAd[] {
  return locsOf(xml).flatMap((url) => {
    const [, city = '', name = '', id = ''] = AD_PAGE.exec(url) ?? [];
    const car = id ? carOfName(name) : null;
    return car ? [{ id, url, ...car, city: uaeCity(city) }] : [];
  });
}

/** Makes of two words, which a page's name does not tell from the model. */
const TWO_WORDS = ['mercedes-benz', 'land-rover', 'aston-martin', 'rolls-royce', 'alfa-romeo', 'great-wall'];
const plain = (s: string) => s.replace(/-/g, ' ').toUpperCase();

/** The car a page's name gives: make, model, year, then the version, the fuel, the gearbox and the driven wheels. */
export function carOfName(name: string): Pick<OkAd, 'make' | 'model' | 'year'> | null {
  const make = TWO_WORDS.find((m) => name.startsWith(`${m}-`)) ?? name.split('-')[0]!;
  // The first year after a model: a Peugeot 2008 of 2023 has two.
  const m = /^(.+?)-((?:19|20)\d{2})(?:-(.*))?$/.exec(name.slice(make.length + 1));
  if (!m || !/[a-z]/.test(make)) return null;
  return { make: plain(make), model: plain(modelOf(make, m[1]!, m[3] ?? '')), year: Number(m[2]) };
}

/**
 * The model as the other sites write it, when ok.com keeps the engine in the version: a "C-Class" in "C 300 AMG" is a C 300, a
 * "GLB" in "AMG 35 4MATIC" a GLB 35, a "5 Series" in "530i" a 530i, an "RX" in "350 Premier" an RX 350.
 */
function modelOf(make: string, model: string, version: string): string {
  const words = version.split('-');
  // The older Patrol, still sold beside the new one, is a model of its own (compare.ts listingModel).
  if (make === 'nissan' && model === 'patrol' && words.includes('safari')) return 'patrol-safari';
  if (make === 'mercedes-benz') {
    const series = /^([a-z]{1,3})(?:-class)?$/.exec(model)?.[1];
    // The Maybachs sell for far more than the car they share their number with.
    if (!series || words.includes('maybach')) return model;
    for (const w of words.slice(0, 3)) {
      const engine = w.startsWith(series) ? w.slice(series.length) : w;
      if (/^\d{2,3}$/.test(engine)) return `${series} ${engine}`;
    }
  }
  if (make === 'bmw' && /^\d-series/.test(model)) return words.find((w) => /^m?\d{3}l?[ied]?$/.test(w)) ?? model.replace(/^(\d-series).*/, '$1');
  if (make === 'lexus' && /^[a-z]{2}$/.test(model) && /^\d{3}[ht]?$/.test(words[0]!)) return `${model} ${words[0]}`;
  return model;
}

/** Every republished ad of the site's map, its rules allowing it: they are read first. */
export async function readOkMap(): Promise<OkAd[]> {
  const read = async (url: string) => {
    const { data } = await getText(url);
    if (data === null) throw new Error(`ok.com has no ${new URL(url).pathname}`);
    return data;
  };
  const rules = await read(`${SITE}/robots.txt`);
  const allowed = (url: string) => robotsAllow(rules, new URL(url).pathname);
  const index = `${SITE}/ensitemap.xml`;
  const ads = new Map<string, OkAd>();
  if (allowed(index)) for (const map of carMapsOf(await read(index)).filter(allowed)) for (const ad of adsOfMap(await read(map))) ads.set(ad.id, ad);
  return [...ads.values()].filter((ad) => allowed(ad.url));
}

// ---------------------------------------------------------------- an ad's page

const text = (s: unknown): string | null => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);

/** What an ad's page says of its car; null when it does not hold the ad (another page, or one that changed). */
export function adOfPage(html: string, id: string): RawOkAd | null {
  const data = streamOf(html);
  for (let at = data.indexOf(`"infoId":"${id}"`); at >= 0; at = data.indexOf(`"infoId":"${id}"`, at + 1)) {
    const o = objectAt(data, data.lastIndexOf('{', at)) as Record<string, unknown> | null;
    if (!o || !('title' in o) || !('postDate' in o)) continue;
    const facts = Array.isArray(o.bizCoreParams) ? (o.bizCoreParams as { name?: unknown; value?: unknown; unit?: unknown }[]) : [];
    const fact = (name: string) => facts.find((f) => f?.name === name);
    const km = fact('Mileage');
    const price = o.priceDetail as { rawAmount?: unknown } | null | undefined;
    return {
      id,
      title: text(o.title),
      amount: text(price?.rawAmount),
      year: text(fact('Year')?.value),
      km: text(km?.unit ?? 'km') === 'km' ? text(km?.value) : null,
      posted: text(o.postDate),
      source: typeof o.source === 'number' ? o.source : null,
    };
  }
  return null;
}

/** AED: the price of an ad, the middle of one that gives a range; null when it has none ("Free"). */
export function amountOf(amount: string | null): number | null {
  const all = (amount ?? '').split('_').map(Number);
  return all.length <= 2 && all.every((n) => Number.isFinite(n) && n > 0) ? Math.round(all.reduce((sum, n) => sum + n, 0) / all.length) : null;
}

/**
 * The least a car for sale asks for, by its age: some ads give an instalment a month (3,000 AED for an X6 of 2020). Of 4,000
 * cars for sale in December 2026, the cheapest up to five years old asked 17,000 AED, up to twelve years 6,500, older 4,500.
 */
const leastPrice = (age: number) => (age <= 5 ? 10_000 : age <= 12 ? 5_000 : 2_000);

/** What follows the version in an ad's title, "Toyota Corolla 2014 2.0L XLI Petrol Auto FWD": its fuel, gearbox and driven wheels. */
const TAIL = /\s*\b(Petrol|Diesel|Hybrid|Electric)\s+(?:Auto(?:matic)?|CVT|Manual)\s+(?:FWD|RWD|AWD|4WD)$/i;

/**
 * An ad as the collector keeps it, from its place in the map and its page (null: the page is gone, or does not hold it). One
 * without a price that counts is kept too, without its price, so that its page is not read again.
 */
export function fromOk(ad: OkAd, raw: RawOkAd | null, now = new Date()): ResaleListing {
  const year = Number(raw?.year) || ad.year;
  const km = raw?.km && /^\d+$/.test(raw.km) ? Number(raw.km) : null;
  const price = raw?.source === 1 ? amountOf(raw.amount) : null;
  const posted = Number(raw?.posted);
  const [before, version] = (raw?.title ?? '').split(new RegExp(`\\b${year}\\b(?!.*\\b${year}\\b)`));
  return {
    source: 'okcom',
    id: ad.id,
    make: ad.make,
    model: ad.model,
    year,
    variant: (before && version ? version.replace(TAIL, '').trim() : '') || null,
    fuel: TAIL.exec(raw?.title ?? '')?.[1]?.toUpperCase() ?? null,
    km,
    price: price !== null && price >= leastPrice(now.getUTCFullYear() - year) ? price : null,
    priceBefore: null,
    specs: null,
    city: ad.city,
    siteStatus: raw === null ? 'unread' : raw.source === 1 ? 'republished' : 'own',
    url: ad.url,
    image: null,
    posted: Number.isFinite(posted) && posted > 0 ? new Date(posted).toISOString() : null,
  };
}

// ---------------------------------------------------------------- the pages read

/** A car to come that lacks cars for sale to compare with (short.ts). */
export interface ShortCar {
  /** compare.ts carKey. */
  key: string;
  year: number;
}

/** The ads read for a car, at most: the map does not say their mileage, so there are more than a value rests on (CLOSEST). */
const PER_CAR = 12;

/** The ads by car (compare.ts carKey). */
export function adsByCar(ads: OkAd[]): Map<string, OkAd[]> {
  const byCar = new Map<string, OkAd[]>();
  for (const ad of ads) {
    const k = carKey(ad.make, ad.model, ad.year);
    if (k) byCar.set(k, [...(byCar.get(k) ?? []), ad]);
  }
  return byCar;
}

/**
 * The ads to read for some cars, in the order of the cars: for each, those of its model built closest to it. Every car gets
 * its closest ad before any gets its second. `skip`: the ads read already.
 */
export function adsFor(cars: ShortCar[], byCar: Map<string, OkAd[]>, skip: { has(id: string): boolean }): OkAd[] {
  const picks = cars.map((c) => {
    const apart = (ad: OkAd) => Math.abs(ad.year - c.year);
    return (byCar.get(c.key) ?? []).filter((ad) => apart(ad) <= CLOSEST_YEARS).sort((a, b) => apart(a) - apart(b)).slice(0, PER_CAR);
  });
  const wanted = new Set<OkAd>();
  for (let n = 0; n < PER_CAR; n += 1) {
    for (const ads of picks) {
      const ad = ads[n];
      if (ad && !skip.has(ad.id)) wanted.add(ad);
    }
  }
  return [...wanted];
}

export interface OkPull {
  /** Pages read, and those whose price counts. */
  read: number;
  priced: number;
  /** Pages no longer there. */
  missing: number;
  /** Pages wanted, left for later: the collector stopped. */
  left: number;
}

/** As many pages in a row that do not hold their ad: they changed, or the site answers something else to a robot. */
const MAX_UNREAD = 4;

/**
 * Reads the pages of some ads, one after the other, and keeps each ad (store.ts). `skip` gets the pages that did not answer or
 * did not hold their ad, so that they are not asked again until the map is. `each`: called after every ad kept.
 */
export async function readOkAds(
  store: Pick<Store, 'applyResale'>,
  ads: OkAd[],
  opts: { skip: Set<string>; stopping?: () => boolean; each?: (kept: ResaleListing, done: OkPull) => void },
): Promise<OkPull> {
  const done: OkPull = { read: 0, priced: 0, missing: 0, left: ads.length };
  let unread = 0;
  for (const ad of ads) {
    if (opts.stopping?.()) break;
    // Out of the list first: were its page to fail each time, the reading would stop at it for good.
    opts.skip.add(ad.id);
    const { data } = await getText(ad.url, { headers: { Accept: 'text/html' }, retries: 1 });
    done.left -= 1;
    const raw = data === null ? null : adOfPage(data, ad.id);
    if (data !== null && !raw) {
      unread += 1;
      if (unread >= MAX_UNREAD) throw new Error(`${unread} pages in a row did not hold their ad: they may have changed, or be closed to robots`);
      continue;
    }
    unread = 0;
    opts.skip.delete(ad.id);
    const listing = fromOk(ad, raw);
    store.applyResale('okcom', [{ listing, raw }], new Date().toISOString(), 1, false);
    if (raw) done.read += 1;
    else done.missing += 1;
    if (listing.price !== null) done.priced += 1;
    opts.each?.(listing, done);
  }
  return done;
}
