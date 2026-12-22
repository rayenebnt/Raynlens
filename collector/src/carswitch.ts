import { getText, sleep } from './http.ts';
import type { ResaleListing } from './resale.ts';

/**
 * Reads the used cars for sale on CarSwitch (UAE) from its public search pages, as a visitor's browser gets them: about
 * 110 pages of 24 cars, two seconds apart (its robots rules ask one second). The rules close sorts and filters to robots,
 * never the pages themselves: the collector asks for pages only. Only the car is kept: make, model, version, year,
 * mileage, price, city and specs; nothing about the seller, and no photo.
 */

const SEARCH = 'https://carswitch.com/uae/used-cars/search';
/** At most this many pages: well above the site's (about 110). */
const MAX_PAGES = 200;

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

/** A page short of the last that answers nothing is read once more after this wait: the site may only have hiccupped. */
const RETRY_EMPTY_MS = 15_000;

/**
 * Every used car listed on CarSwitch in the UAE, one page at a time, slowly (config.ts): about fifty minutes. `stoppedAt`
 * names the page the reading stopped at when it stopped before the last one (a page that still answered nothing when read
 * again, pages that brought nothing new, or the collector stopping).
 */
export async function readCarSwitch(
  opts: { stopping?: () => boolean } = {},
): Promise<{ cars: RawCarSwitchCar[]; total: number | null; pages: number; stoppedAt: number | null }> {
  const cars = new Map<string, RawCarSwitchCar>();
  let total: number | null = null;
  let pages = MAX_PAGES;
  let stoppedAt: number | null = null;
  const read = async (page: number) => {
    const { data } = await getText(page === 1 ? SEARCH : `${SEARCH}?page=${page}`, { headers: { Accept: 'text/html' } });
    return data === null ? null : carsOfPage(data);
  };
  // Cars move between pages while they are read (new ones come first): stop after a few pages that bring nothing new.
  let idle = 0;
  for (let page = 1; page <= pages; page += 1) {
    if (page > 1 && opts.stopping?.()) {
      stoppedAt = page;
      break;
    }
    let found = await read(page);
    if (!found?.cars.length && page > 1 && page < pages) {
      await sleep(RETRY_EMPTY_MS);
      found = await read(page);
    }
    if (page === 1) {
      if (!found?.cars.length) throw new Error('CarSwitch showed no car on its first page: its pages may have changed');
      total = found.total;
      if (total !== null) pages = Math.min(MAX_PAGES, Math.ceil(total / found.cars.length) + 1);
    }
    if (!found?.cars.length) {
      if (page < pages) stoppedAt = page;
      break;
    }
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
  return { cars: [...cars.values()], total, pages, stoppedAt };
}

/** Its cities, as people write them. */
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

const slug = (s: unknown): string | null => (typeof s === 'string' && /^[a-z0-9-]+$/i.test(s.trim()) ? s.trim().toLowerCase() : null);
/** A make or model as the pages write it in their links ("land-rover", "range-rover-sport"), in plain words. */
const words = (s: string) => s.replace(/-/g, ' ').toUpperCase();
const text = (s: unknown): string | null => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);

export function fromCarSwitch(raw: RawCarSwitchCar): ResaleListing | null {
  const id = typeof raw.id === 'string' && /^\d+$/.test(raw.id) ? raw.id : null;
  const make = slug(raw.make);
  const model = slug(raw.model);
  // New cars and cars of the other countries the site serves are not used cars for sale in the UAE.
  if (!id || !make || !model || (raw.carType ?? 'used') !== 'used' || (raw.country ?? 'uae') !== 'uae') return null;
  const year = typeof raw.year === 'number' && raw.year > 1900 ? raw.year : null;
  const price = typeof raw.price === 'number' && raw.price > 0 ? Math.round(raw.price) : null;
  const before = typeof raw.crossedPrice === 'number' && price !== null && raw.crossedPrice > price ? Math.round(raw.crossedPrice) : null;
  const city = slug(raw.city);
  const specs = text(raw.regionalSpecs)?.toLowerCase();
  const engine = text(raw.engineSize);
  return {
    source: 'carswitch',
    id,
    make: words(make),
    model: words(model),
    year,
    variant: [text(raw.variant), engine && /^\d+(\.\d+)?$/.test(engine) ? `${engine} L` : null].filter(Boolean).join(' • ') || null,
    fuel: null,
    km: typeof raw.mileage === 'number' && raw.mileage >= 0 ? Math.round(raw.mileage) : null,
    price,
    priceBefore: before,
    specs: !specs ? null : specs === 'gcc' ? 'gcc' : 'imported',
    city: city ? (CITIES[city.replace(/-/g, '')] ?? words(city)) : null,
    siteStatus: text(raw.status),
    url: `https://carswitch.com/${city ?? 'uae'}/used-car/${make}/${model}/${year ?? ''}/${id}`,
    image: null,
  };
}
