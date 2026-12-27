// The used cars for sale on dubizzle and YallaMotor, as their pages show them. Their sites let no program in: the extension
// reads the ads of the pages someone of the Raynlens team opens there (dev.ts, ads-page.ts), or asks it to open in one click
// (gatherer.ts), and the Raynlens server compares the auctions' cars with them (server/src/ads.ts, which checks each one again).
//
// Facts of the cars only: an ad's address, the car's year, mileage, price, trim, fuel, and whether it was made for the Gulf.
// Both sites write them in their pages for the search engines (JSON-LD), next to the seller's name, which is not looked at,
// nor the description, the photos or the phone buttons. Those facts stay as the site wrote them when the browser translates
// the page. dubizzle's leave out what only its cards say: the market the car was made for, and the ads for export.

import { latinDigits } from './room.ts';

export type AdSite = 'dubizzle' | 'yallamotor';

/** What an ad says of its car. */
export interface AdSeen {
  url: string;
  year: number | null;
  km: number | null;
  price: number | null;
  trim: string | null;
  /** Made for the Gulf, or for another market; null when the page does not say. */
  specs: 'gcc' | 'imported' | null;
  fuel: string | null;
}

/** What the server says of the ads of a page: those it compares cars with, and how many of them are new, or at another price. */
export interface AdsTaken {
  taken: number;
  fresh: number;
}

/** A page of dubizzle or YallaMotor (ads-page.ts): what became of its ads. `none`: it shows none; `missing`: the site has no
 *  such page, and says so (« 404 »); `refused`: it did not give its page, or asks for a check first; `reading`: the server has
 *  the ads and has not answered yet; `down`: it does not answer; `off`: the reader turned their reading off. With them, what
 *  the server said of them, all told. `doc`: a name drawn at random as the page opened, to tell it from the one before in the
 *  same tab (gather.ts). */
export interface AdsPage extends AdsTaken {
  kind: 'ads';
  url: string;
  site: AdSite;
  state: 'off' | 'none' | 'missing' | 'refused' | 'reading' | 'done' | 'down';
  doc: string;
}

// ---------------------------------------------------------------- their pages

/** Their used cars for sale. */
export const AD_CARS: Record<AdSite, string> = {
  dubizzle: 'https://uae.dubizzle.com/motors/used-cars/',
  yallamotor: 'https://uae.yallamotor.com/used-cars',
};

/** dubizzle's site for the Emirates, then those of its cities; YallaMotor's for the Emirates. The manifest names the same. */
const DUBIZZLE = ['uae', 'dubai', 'abudhabi', 'sharjah', 'alain', 'ajman', 'rak', 'uaq', 'fujairah'].map((c) => `https://${c}.dubizzle.com`);
const YALLA = 'https://uae.yallamotor.com';
export const AD_PAGES = [...DUBIZZLE, YALLA].map((origin) => `${origin}/*`);

const at = (url: string | null | undefined) => (url && URL.canParse(url) ? new URL(url) : null);

/** The site an address is on; null on any other. */
export function adSiteOf(url: string | null | undefined): AdSite | null {
  const origin = at(url)?.origin ?? '';
  return DUBIZZLE.includes(origin) ? 'dubizzle' : origin === YALLA ? 'yallamotor' : null;
}

/** What an address opens there: a list of used cars, one of them, or something else ('other'). */
export function adPageOf(url: string | null | undefined): 'list' | 'car' | 'other' {
  const site = adSiteOf(url);
  const path = (at(url)?.pathname ?? '').replace(/^\/ar(?=\/)/, '').replace(/\/$/, '');
  if (site === 'dubizzle') return !/^\/motors\/used-cars(?:\/|$)/.test(path) ? 'other' : /---[0-9a-f]{32}$/.test(path) ? 'car' : 'list';
  if (site === 'yallamotor') return !/^\/used-cars(?:\/|$)/.test(path) ? 'other' : /\/used-[a-z0-9-]+-\d+$/.test(path) ? 'car' : 'list';
  return 'other';
}

/** The model a list of used cars is of, as its address says it ("nissan/sunny"); null for a car, or for more than a model. */
export const modelOf = (url: string | null | undefined) =>
  adPageOf(url) === 'list' ? (/\/used-cars\/([^/]+\/(?!(?:yr|s)[_/])[^/]+)/.exec(at(url)!.pathname)?.[1] ?? null) : null;

/** Once read, the page of a model has no ad of it: the site has no such page, or shows none that serves; or it shows its list of
 *  all the cars in its place, as YallaMotor does for a model it has none of. */
export const noneOf = (page: AdsPage): boolean => page.state === 'missing' || !page.taken || at(page.url)?.searchParams.get('message') === 'no_results';

// ---------------------------------------------------------------- what they write for the search engines

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const typed = (o: Rec, type: string) => o['@type'] === type || list(o['@type']).includes(type);
const said = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ') : null);
/** 60000, "60000" or "60000.00"; null for anything else. */
const count = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,9}(?:\.0+)?$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** The objects a page writes, from the text of its scripts; one that does not read is left out. */
export function ldOf(texts: Iterable<string>): Rec[] {
  return [...texts].flatMap((text) => {
    try {
      const v: unknown = JSON.parse(text);
      return (Array.isArray(v) ? v : [v]).map(rec);
    } catch {
      return [];
    }
  });
}

/** The version of a car, after its make and its model: "Used Toyota Land Cruiser 3.5T GXR 2024" is a "3.5T GXR". */
function trimOf(name: string | null, make: string | null, model: string | null): string | null {
  const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const head = letters(`${make ?? ''}${model ?? ''}`);
  const rest = (name ?? '').replace(/^used\s+/i, '').replace(/\s+(?:19|20)\d{2}$/, '');
  if (!head) return null;
  for (let i = 1, seen = ''; i <= rest.length; i++) {
    seen += letters(rest[i - 1] ?? '');
    // "Mazda 323" is no Mazda 3.
    if (seen === head) return /^[a-z0-9]/i.test(rest.slice(i)) ? null : said(rest.slice(i));
    if (!head.startsWith(seen)) return null;
  }
  return null;
}

/** A car as both sites write one: its price in dirhams, its mileage in kilometres; null for one no longer for sale. */
function carOf(car: Rec): Omit<AdSeen, 'url' | 'specs'> | null {
  const offer = rec(car.offers);
  const far = rec(car.mileageFromOdometer);
  const there = said(offer.availability);
  if (there && !/InStock$/.test(there)) return null;
  return {
    year: count(car.vehicleModelDate),
    km: /^KMT?$/.test(said(far.unitCode) ?? 'KM') ? count(far.value) : null,
    price: (said(offer.priceCurrency) ?? 'AED') === 'AED' ? count(offer.price) : null,
    trim: trimOf(said(car.name), said(rec(car.brand).name), said(car.model)),
    fuel: said(car.fuelType) ?? said(rec(car.vehicleEngine).fuelType),
  };
}

/** Made for the Gulf ("GCC Specs", « Spécifications CCG »), or for another market, in the words of either site or of the
 *  browser that translates it. */
export function specsOf(text: string | null | undefined): AdSeen['specs'] {
  if (/\b(?:gcc|ccg)\b|خليج/i.test(text ?? '')) return 'gcc';
  return /am[ée]ric|canad|europ|japan|japon|korea|cor[ée]e|chin|\bother|\bautre|[أا]مريك|كندي|[أا]وروب|ياباني|كوري|صيني|[أا]خرى/i.test(text ?? '') ? 'imported' : null;
}

/** Only sold to leave the country ("Export only"); a car sold in the Emirates may be exported too: "UAE (can be exported)". */
export const exportOnly = (text: string | null | undefined) =>
  /export|تصدير/i.test(text ?? '') && !/\b(?:uae|eau)\b|[ée]mirat|[إا]مارات/i.test(text ?? '');

// ---------------------------------------------------------------- YallaMotor

/** The cars a page of YallaMotor lists, or the one it is of. New cars are listed among them, on addresses of their own. */
export function yallaAds(ld: Rec[]): AdSeen[] {
  const cars = ld.flatMap((o) => (typed(o, 'ItemList') ? list(o.itemListElement).map((e) => rec(rec(e).item)) : [o]));
  return cars.flatMap((car) => {
    const url = said(car.url);
    const facts = typed(car, 'Car') && url && adSiteOf(url) === 'yallamotor' && adPageOf(url) === 'car' ? carOf(car) : null;
    // "… for sale in Dubai: AED 90,000, 60,000 km, Automatic, GCC Specs."
    const specs = /([A-Za-z]+) Specs\b/.exec(said(car.description) ?? '')?.[1];
    return facts && url ? [{ url, ...facts, specs: specsOf(specs) }] : [];
  });
}

// ---------------------------------------------------------------- dubizzle

/** What a card of its lists shows, or the sheet of a car's page, in the words of the page. */
export interface DzCard {
  /** The ad's address, as the card links to it. */
  href: string;
  price: string | null;
  year: string | null;
  km: string | null;
  trim: string | null;
  specs: string | null;
  steering: string | null;
  fuel: string | null;
  /** Only sold to be taken out of the country: its price is not one of the UAE. */
  abroad: boolean;
}

/** The one number of a text, whatever stands between its thousands: "120,000 km", "90 000 km", "AED 60,000". */
export function numberIn(text: string | null | undefined): number | null {
  const n = /^\D*?(\d{1,3}(?:[,.\s\u00a0\u202f\u066c]\d{3})+|\d+)\D*$/.exec(latinDigits(text ?? ''))?.[1];
  return n ? Number(n.replace(/\D/g, '')) : null;
}

/** An ad's address, the city's host and the query aside: the cards link to the site of all the cities. */
const pathOf = (url: string | null) => at(url)?.pathname.replace(/^\/ar(?=\/)/, '').replace(/\/$/, '') ?? null;

/** What the page writes of its cars for the search engines, by the path of their addresses: a list's, or the page's own. */
function writtenOf(ld: Rec[]): Map<string, { url: string; car: Rec }> {
  const written = new Map<string, { url: string; car: Rec }>();
  for (const o of ld) {
    const main = rec(o.mainEntity);
    // On a car's own page, the name written is the title of the ad.
    const cars = typed(main, 'ItemList') ? list(main.itemListElement).map((e) => rec(rec(e).item)) : [{ ...rec(main.itemOffered), url: o.url, name: null }];
    for (const car of cars) {
      const url = said(car.url);
      const path = pathOf(url);
      if (url && path && typed(car, 'Vehicle')) written.set(path, { url, car });
    }
  }
  return written;
}

/**
 * The cars of a page of dubizzle: those of its cards, each with what the page writes of it, when it does (its data may still
 * be those of the page before). A car only sold to leave the country has no price of the UAE, nor has a right-hand drive.
 * `own`: the page is this car's, its sheet in place of a card. As the site goes from one car to the next, its address, its
 * sheet and its data may each be of another one: they must agree.
 */
export function dubizzleAds(cards: DzCard[], ld: Rec[], own = false): AdSeen[] {
  const written = writtenOf(ld);
  return cards.flatMap((card) => {
    if (adSiteOf(card.href) !== 'dubizzle' || adPageOf(card.href) !== 'car') return [];
    const found = written.get(pathOf(card.href) ?? '');
    const facts = found ? carOf(found.car) : null;
    const year = numberIn(card.year);
    const price = numberIn(card.price);
    if (found ? !facts || /Right/.test(said(found.car.steeringPosition) ?? '') : own) return [];
    if (own && (facts?.year !== year || facts?.price !== price)) return [];
    if (card.abroad || /right|droite|يمين/i.test(card.steering ?? '')) return [];
    return [
      {
        url: found?.url ?? card.href,
        year: year ?? facts?.year ?? null,
        km: numberIn(card.km) ?? facts?.km ?? null,
        price: price ?? facts?.price ?? null,
        trim: facts?.trim ?? said(card.trim),
        specs: specsOf(card.specs),
        fuel: facts?.fuel ?? said(card.fuel),
      },
    ];
  });
}

/** An ad as the page showed it: seen again as it was, it need not be sent again. */
export const adKey = (ad: AdSeen) => `${pathOf(ad.url)} ${ad.year} ${ad.km} ${ad.price}`;
