/**
 * Al Qaryah Auctions (alqaryahauction.com): live sales in Sharjah, in the hall and online. Its site lets no program in, and
 * Raynlens does not read it. The browser extension reads the facts of the cars on the page its visitor has open there, and
 * asks the Raynlens server what they are worth. This is what it sends: checked here, field by field, and valued as the cars
 * of the other houses are (view.ts aqLotView). Sent with the site's access code, a car is kept too (store.ts keepAqCars):
 * once its sale is known, it joins the cars of the site.
 *
 * Facts of the cars only: words that look like a chassis number, a phone number or an address are turned down, whatever
 * field they come in.
 */

export const AQ_NAME = 'Al Qaryah Auctions';
const AQ_ORIGIN = 'https://alqaryahauction.com';
/** Its cars on offer: where a car is found when its own page is not known. */
export const AQ_LIST = `${AQ_ORIGIN}/vehicle`;
/** Cars asked for at once, at most: one of its pages shows a whole sale, 120 cars or so. */
export const AQ_MAX_CARS = 150;

/** The sale a car goes to. */
export interface AqSale {
  /** UTC: when it starts. */
  at: string;
  /** Where: "ACA - Ind 2". */
  place: string | null;
  /** The car's own page says so. Else the page of another car does, which shows it among the cars of its sale. */
  own: boolean;
}

/** A car of Al Qaryah as its page, or its card in a list, shows it. */
export interface AqCar {
  /** Its lot number. */
  lot: number;
  year: number | null;
  /** As the page writes them: "LAND ROVER", "Range Rover Velar". */
  make: string;
  model: string;
  /** What its meter shows, and in what. */
  odometer: number | null;
  unit: 'mi' | 'km' | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  /** Sold with its key; null when the page does not say. */
  keys: boolean | null;
  /** The damage and the remarks its page declares ("Front End", "REPAIRED IN UAE"); null when they are not known: a card does not show them. */
  damage: string[] | null;
  /** The state it declares: "Run and Drive". */
  state: string[];
  /** AED: the starting price, and the highest bid placed online before the sale. */
  start: number | null;
  prebid: number | null;
  /** Its sale, when it is known. */
  sale: AqSale | null;
  /** Its place in the run order ("Sequence No"). */
  run: number | null;
  photos: number;
  /** The address of its main photo, on the house's picture server. */
  photo: string | null;
  /** Its own page, when it is known. */
  url: string | null;
}

/** A chassis number, a plate, a phone number, an e-mail or web address: never a fact Raynlens needs. */
const PRIVATE = /\d{5,}|(?:\d[\s().-]*){8,}|\bplates?\b|@|https?:|www\.|\b(?=[a-z0-9*]*\d)(?=[a-z0-9*]*[a-z])[a-z0-9*]{11,}\b/i;

/** Words of the page, or null when there are none, too many, or not of the car. */
const words = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s && s.length <= max && !/^(?:n\/?a|none|null|undefined|-+)$/i.test(s) && !PRIVATE.test(s) ? s : null;
};
const wordsOf = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.slice(0, 8).flatMap((x) => words(x, max) ?? []))] : [];
const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** Makes of more than one word: the first word alone would leave the rest in the model. */
const LONG_MAKES =
  /^(?:land\s*rover|range\s*rover|alfa\s*romeo|aston\s*martin|rolls[\s-]*royce|mercedes[\s-]*benz|great\s*wall|am\s*general|harley[\s-]*davidson|can[\s-]*am|dong\s*feng|li\s*auto|lynk\s*(?:&|and)\s*co|ssang\s*yong)(?=\s|$)/i;

/** "2023 LAND ROVER Range Rover Velar": its year, its make, its model. Null without a make and a model. */
export function aqName(name: string): Pick<AqCar, 'year' | 'make' | 'model'> | null {
  const [, y, rest] = /^(?:((?:19|20)\d\d)\s+)?(.+)$/.exec(name) ?? [];
  const make = LONG_MAKES.exec(rest ?? '')?.[0] ?? /^\S+/.exec(rest ?? '')?.[0];
  const model = rest?.slice(make?.length ?? 0).trim();
  return make && model ? { year: y ? Number(y) : null, make, model } : null;
}

/** A car's own page there, in English or Arabic: /vehicle-details/<make>/<model>/<year>-<its id>. */
const PAGE = /^https:\/\/(?:www\.)?alqaryahauction\.com\/(?:ar\/)?vehicle-details\/[^?#\s"'<>]{1,160}-[0-9a-f]{24}$/i;
/** A sale further away than this, or longer ago, is a page misread. */
const SOON_MS = 90 * 86_400_000;
const AGO_MS = 2 * 86_400_000;

/** Its picture server. */
export const AQ_PHOTOS = 'd38ysq0a2r9nxs.cloudfront.net';
/**
 * A photo there. It holds each one at any size: the size and the other settings are part of the address, before the photo's
 * own path. Most are named without a file type ("…-myFile-…"), some end in .jpeg; what they are shows once downloaded. The
 * picture its site shows in place of a photo ("default-…") is none.
 */
const PHOTO = new RegExp(
  `^https://${AQ_PHOTOS.replaceAll('.', '\\.')}/(?!.*(?:/\\.\\.?/|%2[ef]))` +
    '(?:(?:(?:adaptive-|full-)?fit-in|smart|-?\\d{0,4}x-?\\d{0,4}|filters:[\\w:(),.%-]{1,120})/)*' +
    "((?:[\\w.%()+~-]{1,80}/){0,8}(?!default)(?:[\\w.%()+~-]{1,160}\\.(?:jpe?g|png|webp)|[\\w%()+~-]{12,160}))$",
  'i',
);
/** What tells a photo from another, whatever the size asked: its own path. */
export const aqPhotoPath = (url: string): string => PHOTO.exec(url)?.[1] ?? url;

/**
 * The shape of the first photo address of a request that is not taken, to be told of it: its figures all alike, and no word
 * that could be a chassis number. Null when all are taken.
 */
export function aqPhotoOdd(data: unknown): string | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars)) return null;
  for (const v of cars.slice(0, AQ_MAX_CARS)) {
    const photo = (v as { photo?: unknown } | null)?.photo;
    if (typeof photo === 'string' && photo && !PHOTO.test(photo))
      return photo
        .slice(0, 200)
        .replace(/[^\x21-\x7e]/g, '?')
        .replace(/(?<![a-z0-9])(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{8,}(?![a-z0-9])/gi, 'x')
        .replace(/\d/g, '9');
  }
  return null;
}

/** The sale as the extension sends it; null when it gives no date a sale can have. */
function saleIn(v: unknown, now: number): AqSale | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const at = typeof o.at === 'string' ? Date.parse(o.at) : NaN;
  if (!(at > now - AGO_MS && at < now + SOON_MS)) return null;
  return { at: new Date(at).toISOString(), place: words(o.place, 60), own: o.own === true };
}

/** One car the extension sent; null when it is not one. */
export function aqCarOf(v: unknown, now: number): AqCar | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const lot = whole(o.lot, 1, 99_999_999);
  const name = words(o.name, 80);
  const named = name ? aqName(name) : null;
  if (lot === null || !named) return null;
  const odometer = whole(o.odometer, 0, 2_000_000);
  return {
    lot,
    ...named,
    odometer,
    unit: odometer !== null && (o.unit === 'mi' || o.unit === 'km') ? o.unit : null,
    fuel: words(o.fuel, 30),
    body: words(o.body, 30),
    gearbox: words(o.gearbox, 30),
    color: words(o.color, 30),
    keys: typeof o.keys === 'boolean' ? o.keys : null,
    damage: Array.isArray(o.damage) ? wordsOf(o.damage, 120) : null,
    state: wordsOf(o.state, 40),
    start: whole(o.start, 1, 50_000_000),
    prebid: whole(o.prebid, 1, 50_000_000),
    sale: saleIn(o.sale, now),
    run: whole(o.run, 1, 9_999),
    photos: whole(o.photos, 0, 500) ?? 0,
    photo: typeof o.photo === 'string' && PHOTO.test(o.photo) ? o.photo : null,
    url: typeof o.url === 'string' && PAGE.test(o.url) ? o.url : null,
  };
}

/** The cars of a request: null when it is not one ({ cars: […] }, AQ_MAX_CARS at most). What is not a car is left out. */
export function aqCarsOf(data: unknown, now = Date.now()): AqCar[] | null {
  const cars = (data as { cars?: unknown } | null)?.cars;
  if (!Array.isArray(cars) || !cars.length || cars.length > AQ_MAX_CARS) return null;
  const seen = new Map<number, AqCar>();
  for (const v of cars) {
    const car = aqCarOf(v, now);
    if (car) seen.set(car.lot, car);
  }
  return [...seen.values()];
}

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The same car seen twice under a number: the same name, and the same meter when both show it. */
export const aqSameCar = (a: AqCar, b: AqCar): boolean =>
  a.year === b.year && flat(a.make + a.model) === flat(b.make + b.model) && (a.odometer === null || b.odometer === null || a.odometer === b.odometer);

/** Of the sale known and the one just read, the car's: its own page has the last word, until that sale has begun. */
function saleNow(was: AqSale | null, seen: AqSale | null, now: number): AqSale | null {
  if (!was || !seen) return seen ?? was;
  if (seen.own || !was.own) return seen;
  // Its page gave a sale that has begun, and a later one lists it: it is back.
  return Date.parse(was.at) <= now && seen.at > was.at ? seen : was;
}

/**
 * What is known of a car seen again. Its card says less than its own page: what the page said stays, with the price and the
 * state seen last. In another sale, its run number and its online bid start anew. Another car under the same number takes its place.
 */
export function aqSeenAgain(was: AqCar, seen: AqCar, now: number): AqCar {
  if (!aqSameCar(was, seen)) return seen;
  const most = seen.damage !== null || was.damage === null ? seen : was;
  const less = most === seen ? was : seen;
  const sale = saleNow(was.sale, seen.sale, now);
  const moved = sale !== null && was.sale !== null && sale.at !== was.sale.at;
  return {
    ...most,
    odometer: most.odometer ?? less.odometer,
    unit: most.unit ?? less.unit,
    fuel: most.fuel ?? less.fuel,
    body: most.body ?? less.body,
    gearbox: most.gearbox ?? less.gearbox,
    color: most.color ?? less.color,
    keys: most.keys ?? less.keys,
    state: seen.state.length ? seen.state : was.state,
    start: seen.start ?? (moved ? null : was.start),
    prebid: seen.prebid ?? (moved ? null : was.prebid),
    sale,
    run: seen.run ?? (moved ? null : was.run),
    photos: Math.max(seen.photos, was.photos),
    photo: seen.photo ?? was.photo,
    url: seen.url ?? was.url,
  };
}
