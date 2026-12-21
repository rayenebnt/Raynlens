import { getText, sleep } from './http.ts';
import type { ResaleListing } from './resale.ts';

/**
 * Reads the used cars for sale on CarSwitch from its public search pages, as a visitor's browser gets them: in the UAE
 * about 110 pages of 24 cars, in Saudi Arabia (ksa.carswitch.com, the same site and the same rules) about 160, two
 * seconds apart (its robots rules ask one second). The rules close sorts and filters to robots, never the pages
 * themselves: the collector asks for pages only. Only the car is kept: make, model, version, year, mileage, price, city
 * and specs; nothing about the seller, and no photo.
 */

/** At most this many pages: well above the sites' (about 110 and 160). */
const MAX_PAGES = 250;

/** One AED in Saudi riyals' worth: both are pegged to the US dollar (3.6725 AED, 3.75 SAR). */
export const SAR_TO_AED = 3.6725 / 3.75;

/** A CarSwitch site: the country it serves, where its search and car pages are, and the currency of its prices. */
export interface CarSwitchSite {
  source: 'carswitch' | 'carswitch_ksa';
  name: string;
  /** As its cars give it ("uae", "ksa"): a car of another country is left. */
  country: string;
  search: string;
  /** A car's page is `${pages}/${city}/used-car/${make}/${model}/${year}/${id}`; `anyCity` when its city is not known. */
  pages: string;
  anyCity: string;
  /** Its prices times this are AED. */
  toAed: number;
  /** Specs that count as GCC: the Saudi standard is the GCC one. */
  gcc: string[];
  /** Its cities, as people write them (by their slug without hyphens); others are written from their slug. */
  cities: Record<string, string>;
}

/** A car as CarSwitch's pages describe it: only the fields the collector keeps. */
export interface RawCarSwitchCar {
  id: string;
  make?: string;
  model?: string;
  variant?: string;
  year?: number;
  mileage?: number;
  price?: number;
  crossedPrice?: number;
  city?: string;
  country?: string;
  regionalSpecs?: string;
  status?: string;
  listingType?: string;
  engineSize?: string;
  cylinders?: string;
  carType?: string;
}

/** The fields kept from each car: the rest of what the page holds (photos, finance offers) is left. */
const KEPT = [
  'id', 'make', 'model', 'variant', 'year', 'mileage', 'price', 'crossedPrice', 'city', 'country', 'regionalSpecs', 'status',
  'listingType', 'engineSize', 'cylinders', 'carType',
] as const;

/** The data the page streams to the browser (Next.js), in one piece: its `self.__next_f.push([1, "…"])` chunks. */
function streamOf(html: string): string {
  let out = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out += JSON.parse(m[1] ?? '""') as string;
    } catch {
      // Not a chunk of text.
    }
  }
  return out;
}

/** The JSON object that starts at `at`, or null. */
function objectAt(text: string, at: number): unknown {
  let depth = 0;
  let inString = false;
  for (let i = at; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i += 1;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(at, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** The cars of a search page (each once: the page holds them twice), and how many the search finds in all. */
export function carsOfPage(html: string): { cars: RawCarSwitchCar[]; total: number | null } {
  const text = streamOf(html);
  const cars = new Map<string, RawCarSwitchCar>();
  for (const m of text.matchAll(/\{"id":"(\d+)","make":/g)) {
    const id = m[1] ?? '';
    if (cars.has(id)) continue;
    const o = objectAt(text, m.index);
    if (!o || typeof o !== 'object') continue;
    const car: Record<string, unknown> = {};
    for (const k of KEPT) if (k in o) car[k] = (o as Record<string, unknown>)[k];
    cars.set(id, car as unknown as RawCarSwitchCar);
  }
  const total = /"total":(\d+)/.exec(text);
  return { cars: [...cars.values()], total: total ? Number(total[1]) : null };
}

/**
 * A page that answers no car (short of the last) is read again after these waits, longer each time: the site may only
 * have hiccupped, or be asking for a slower pace for a while. Past the last wait the reading stops where it is: we never
 * try to get around a refusal.
 */
const RETRY_EMPTY_MS = [30_000, 120_000];

/**
 * Every used car listed on a CarSwitch site (the UAE's unless told), one page at a time. `stoppedAt` names the page the
 * reading stopped at when it stopped before the last one (a page that still answered nothing when read again, or pages
 * that brought nothing new).
 */
export async function readCarSwitch(
  site: CarSwitchSite = CARSWITCH_UAE,
): Promise<{ cars: RawCarSwitchCar[]; total: number | null; pages: number; stoppedAt: number | null; why: string | null }> {
  const cars = new Map<string, RawCarSwitchCar>();
  let total: number | null = null;
  let pages = MAX_PAGES;
  let stoppedAt: number | null = null;
  // What the last page without cars answered, for the log: its status and size, never its text.
  let empty = '';
  const read = async (page: number) => {
    const { status, data } = await getText(page === 1 ? site.search : `${site.search}?page=${page}`, { headers: { Accept: 'text/html' } });
    const found = data === null ? null : carsOfPage(data);
    if (!found?.cars.length) {
      empty = `page ${page} answered ${status} with ${data?.length ?? 0} characters` + (data?.includes('self.__next_f') ? '' : ', without car data');
    }
    return found;
  };
  // Cars move between pages while they are read (new ones come first): stop after a few pages that bring nothing new.
  let idle = 0;
  for (let page = 1; page <= pages; page += 1) {
    let found = await read(page);
    for (const wait of RETRY_EMPTY_MS) {
      if (found?.cars.length || (page > 1 && page >= pages)) break;
      await sleep(wait);
      found = await read(page);
    }
    if (page === 1) {
      if (!found?.cars.length) throw new Error(`${site.name} showed no car on its first page (${empty}): its pages may have changed`);
      total = found.total;
      if (total !== null) pages = Math.min(MAX_PAGES, Math.ceil(total / found.cars.length) + 1);
    }
    if (!found?.cars.length) {
      if (page < pages) stoppedAt = page;
      break;
    }
    empty = '';
    let fresh = 0;
    for (const c of found.cars) {
      if (!cars.has(c.id)) {
        cars.set(c.id, c);
        fresh += 1;
      }
    }
    idle = fresh ? 0 : idle + 1;
    if (idle >= 3) {
      if (page < pages) stoppedAt = page;
      break;
    }
  }
  return { cars: [...cars.values()], total, pages, stoppedAt, why: stoppedAt === null ? null : empty || 'pages that brought nothing new' };
}

/** CarSwitch in the UAE: its prices are in AED. */
export const CARSWITCH_UAE: CarSwitchSite = {
  source: 'carswitch',
  name: 'CarSwitch',
  country: 'uae',
  search: 'https://carswitch.com/uae/used-cars/search',
  pages: 'https://carswitch.com',
  anyCity: 'uae',
  toAed: 1,
  gcc: ['gcc'],
  cities: {
    dubai: 'Dubai',
    abudhabi: 'Abu Dhabi',
    sharjah: 'Sharjah',
    ajman: 'Ajman',
    alain: 'Al Ain',
    rak: 'Ras Al Khaimah',
    rasalkhaimah: 'Ras Al Khaimah',
    fujairah: 'Fujairah',
    ummalquwain: 'Umm Al Quwain',
  },
};

/** CarSwitch in Saudi Arabia, in English: its prices are in Saudi riyals; Saudi specs are GCC specs. */
export const CARSWITCH_KSA: CarSwitchSite = {
  source: 'carswitch_ksa',
  name: 'CarSwitch KSA',
  country: 'ksa',
  search: 'https://ksa.carswitch.com/en/saudi/used-cars/search',
  pages: 'https://ksa.carswitch.com/en',
  anyCity: 'saudi',
  toAed: SAR_TO_AED,
  gcc: ['gcc', 'saudi'],
  cities: {
    riyadh: 'Riyadh',
    jeddah: 'Jeddah',
    dammam: 'Dammam',
    alkhobar: 'Al Khobar',
    mecca: 'Mecca',
    almadina: 'Medina',
    alhofuf: 'Al Hofuf',
    altaif: 'Taif',
    jeezan: 'Jazan',
    qasimbreda: 'Buraydah',
  },
};

const slug = (s: unknown): string | null => (typeof s === 'string' && /^[a-z0-9-]+$/i.test(s.trim()) ? s.trim().toLowerCase() : null);
/** A make or model as the pages write it in their links ("land-rover", "range-rover-sport"), in plain words. */
const words = (s: string) => s.replace(/-/g, ' ').toUpperCase();
/** A city as its link writes it ("al-khobar"), as people write it ("Al Khobar"). */
const placeName = (s: string) => s.split('-').map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w)).join(' ');
const text = (s: unknown): string | null => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);

/** A CarSwitch car as the collector keeps it, its price in AED; null for a new car, or a car of another country. */
export function fromCarSwitch(raw: RawCarSwitchCar, site: CarSwitchSite = CARSWITCH_UAE): ResaleListing | null {
  const id = typeof raw.id === 'string' && /^\d+$/.test(raw.id) ? raw.id : null;
  const make = slug(raw.make);
  const model = slug(raw.model);
  // New cars and cars of the other countries the site serves are not the used cars for sale this site reads.
  if (!id || !make || !model || (raw.carType ?? 'used') !== 'used' || (raw.country ?? site.country) !== site.country) return null;
  const year = typeof raw.year === 'number' && raw.year > 1900 ? raw.year : null;
  const asked = typeof raw.price === 'number' && raw.price > 0 ? raw.price : null;
  const price = asked === null ? null : Math.round(asked * site.toAed);
  const before =
    typeof raw.crossedPrice === 'number' && asked !== null && raw.crossedPrice > asked ? Math.round(raw.crossedPrice * site.toAed) : null;
  const city = slug(raw.city);
  const specs = text(raw.regionalSpecs)?.toLowerCase();
  const engine = text(raw.engineSize);
  return {
    source: site.source,
    id,
    make: words(make),
    model: words(model),
    year,
    variant: [text(raw.variant), engine && /^\d+(\.\d+)?$/.test(engine) ? `${engine} L` : null].filter(Boolean).join(' • ') || null,
    fuel: null,
    km: typeof raw.mileage === 'number' && raw.mileage >= 0 ? Math.round(raw.mileage) : null,
    price,
    priceBefore: before,
    specs: !specs ? null : site.gcc.includes(specs) ? 'gcc' : 'imported',
    city: city ? (site.cities[city.replace(/-/g, '')] ?? (site.source === 'carswitch' ? words(city) : placeName(city))) : null,
    siteStatus: text(raw.status),
    url: `${site.pages}/${city ?? site.anyCity}/used-car/${make}/${model}/${year ?? ''}/${id}`,
    image: null,
  };
}
