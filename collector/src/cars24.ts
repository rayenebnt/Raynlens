import { getJson } from './http.ts';

/**
 * Reads the used cars for sale on Cars24 (UAE) the way its own listing pages do: the site's listing service
 * gives them a page at a time. Cars24 is a used-car dealer: its prices are retail asking prices, with warranty.
 */

const LISTING = 'https://bff-uae.c24.tech/api/v1/listing-page';
const TENANT = 'UAE_CAR_LISTING';
/** Cars per request: the site's own page size. With larger pages the service skips cars between two pages. */
const SIZE = 20;

/** A car as Cars24 sends it (only what we read). */
export interface RawCars24Car {
  appointmentId?: string;
  make?: string;
  model?: string;
  year?: number;
  variant?: string;
  fuelType?: string;
  status?: string;
  odometer?: { value?: number };
  listingPrice?: { value?: number; strikeThrough?: { displayText?: string } };
  carInfoBadges?: { text?: string }[];
  location?: { hubName?: string };
  cdpBaseUrl?: string;
  cdpRelativeUrl?: string;
  listingImage?: { uri?: string };
}

interface RawPage {
  meta?: { page?: { hasMore?: boolean; searchAfter?: unknown; totalElements?: number } };
}

/** A used car for sale on a resale site, as the collector keeps it. */
export interface ResaleListing {
  source: 'cars24';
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
  /** AVAILABLE, RESERVED (a buyer paid a refundable deposit), COMING_SOON… as the site says; for one gone, its last. */
  siteStatus: string | null;
  url: string;
  image: string | null;
  /** When it was found gone from the site (sold or taken down); absent while it is listed. */
  goneAt?: string | null;
  /** For one gone: the last time it was still on the site. It left between then and `goneAt`. */
  seenAt?: string;
}

/** The cars of a listing page, wherever the page puts them. */
function carsIn(page: unknown): RawCars24Car[] {
  const out: RawCars24Car[] = [];
  const walk = (o: unknown) => {
    if (Array.isArray(o)) {
      for (const x of o) walk(x);
    } else if (o && typeof o === 'object') {
      const car = o as RawCars24Car;
      if (typeof car.appointmentId === 'string' && car.listingPrice) out.push(car);
      else for (const v of Object.values(o)) walk(v);
    }
  };
  walk(page);
  return out;
}

/** Every car listed on Cars24 in the UAE, one request per page of 20 (about 70 requests). */
export async function readCars24(): Promise<{ cars: RawCars24Car[]; total: number | null }> {
  const cars = new Map<string, RawCars24Car>();
  let searchAfter: unknown = null;
  let total: number | null = null;
  // The service sometimes sends a page again: keep going, and stop after a few pages that bring nothing new.
  let idle = 0;
  for (let page = 0, offset = 0; page < 200; page += 1) {
    const body = {
      path: 'buy-used-cars-uae',
      tenantId: TENANT,
      searchFilter: [],
      sort: 'bestmatch',
      size: SIZE,
      page: { currentPage: page, carListOffset: offset, size: SIZE, sort: 'bestmatch', searchAfter },
    };
    const { data } = await getJson<RawPage>(LISTING, { method: 'POST', body, headers: { source: 'WEB', 'X-TENANT-ID': TENANT } });
    if (!data) throw new Error('Cars24 sent no listing page');
    const found = carsIn(data);
    let fresh = 0;
    for (const c of found) {
      if (c.appointmentId && !cars.has(c.appointmentId)) {
        cars.set(c.appointmentId, c);
        fresh += 1;
      }
    }
    const meta = data.meta?.page;
    if (typeof meta?.totalElements === 'number') total = meta.totalElements;
    idle = fresh ? 0 : idle + 1;
    if (!meta?.hasMore || meta.searchAfter == null || idle >= 3 || (total !== null && cars.size >= total)) break;
    searchAfter = meta.searchAfter;
    offset += found.length;
  }
  return { cars: [...cars.values()], total };
}

const amount = (s: string | undefined): number | null => {
  const n = Number((s ?? '').replace(/[^\d]/g, ''));
  return n > 0 ? n : null;
};

const text = (s: unknown): string | null => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);

export function fromCars24(raw: RawCars24Car): ResaleListing | null {
  const id = text(raw.appointmentId);
  const make = text(raw.make);
  const model = text(raw.model);
  if (!id || !make || !model) return null;
  const badges = (raw.carInfoBadges ?? []).map((b) => (b.text ?? '').trim().toUpperCase());
  const price = raw.listingPrice?.value;
  const km = raw.odometer?.value;
  const before = amount(raw.listingPrice?.strikeThrough?.displayText);
  return {
    source: 'cars24',
    id,
    make,
    model,
    year: typeof raw.year === 'number' && raw.year > 1900 ? raw.year : null,
    variant: text(raw.variant),
    fuel: text(raw.fuelType),
    km: typeof km === 'number' && km >= 0 ? Math.round(km) : null,
    price: typeof price === 'number' && price > 0 ? Math.round(price) : null,
    priceBefore: before !== null && typeof price === 'number' && before > price ? before : null,
    specs: badges.includes('GCC') ? 'gcc' : badges.some((b) => /NON[ -]?GCC|IMPORT/.test(b)) ? 'imported' : null,
    city: text(raw.location?.hubName),
    siteStatus: text(raw.status),
    url: `${text(raw.cdpBaseUrl) ?? 'https://www.cars24.ae/'}${raw.cdpRelativeUrl ?? ''}`,
    image: text(raw.listingImage?.uri),
  };
}
