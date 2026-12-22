import { carKey, listingModel } from './compare.ts';
import { getText } from './http.ts';
import { republished, type ResaleListing } from './resale.ts';
import type { Store } from './store.ts';

/**
 * The average price of a model and year, from GCC Car Deals' open data: the middle asking price of the cars for sale in the
 * UAE, one file that its publisher refreshes by hand. Its licence (CC BY 4.0) lets anyone use it, with credit to GCC Car
 * Deals and a link to the page of its study: the site and the extension give both wherever such a price counts.
 *
 * It stands in for the identical cars a lot lacks (compare.ts), so a wrong file would give wrong max bids: a file that
 * does not read as expected, or whose prices are not those of the cars for sale on the resale sites, is left aside, and the
 * last good one kept.
 */
const FILE = 'https://gcccardeals.com/api/data/gulf-car-prices';

/** The fixed rate of the US dollar the file counts in. */
const AED_PER_USD = 3.6725;
/** The columns read. The file also has Qatar's and Saudi Arabia's prices: only the UAE's count here. */
const COLUMNS = {
  make: 'Make',
  model: 'Model',
  year: 'Model Year',
  usd: 'UAE Asking Price (USD)',
  cars: 'Min Sample Listings',
  day: 'Snapshot Date',
} as const;
/** With fewer prices than this, the file was cut short (it had 475 in December 2026). */
const MIN_PRICES = 100;
/** The prices of models also for sale on the resale sites, needed to hold the file against them. */
const MIN_CHECKED = 30;
/** In the middle, they are as high as the resale sites', give or take this much (their gap was under 3 % in December 2026). */
const MAX_GAP = 0.25;

/** The middle asking price of the cars of a model built in a year. */
export interface AveragePrice {
  make: string;
  model: string;
  year: number;
  /** AED. */
  price: number;
  /** The cars for sale it rests on: this many at least. */
  cars: number;
}

export interface AveragePrices {
  /** The day the prices were taken (2026-11-20). */
  day: string;
  prices: AveragePrice[];
}

/** The rows of a CSV file; a field may stand in quotes, with commas, line ends and doubled quotes inside. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const endField = () => {
    row.push(field.trim());
    field = '';
  };
  const endRow = () => {
    endField();
    if (row.some((f) => f !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += c;
        i += 1;
      } else quoted = false;
    } else if (c === '"' && field.trim() === '') {
      field = '';
      quoted = true;
    } else if (c === ',') endField();
    else if (c === '\n') endRow();
    else field += c;
  }
  endRow();
  return rows;
}

/** The UAE prices of the file. It throws when the file does not read as expected: another layout, too few prices, no date. */
export function readPrices(text: string, now = new Date()): AveragePrices {
  // The last line gives the source and the licence, after a "#".
  const [head = [], ...rows] = csvRows(text.replace(/^\uFEFF/, '')).filter((r) => !r[0]?.startsWith('#'));
  const missing = Object.values(COLUMNS).filter((name) => !head.includes(name));
  if (missing.length) throw new Error(`the file has no column ${missing.map((m) => `"${m}"`).join(', ')}`);
  const at = (row: string[], c: keyof typeof COLUMNS) => row[head.indexOf(COLUMNS[c])] ?? '';
  const prices: AveragePrice[] = [];
  let day = '';
  for (const row of rows) {
    const year = Number(at(row, 'year'));
    const usd = Number(at(row, 'usd'));
    const make = at(row, 'make');
    const model = at(row, 'model');
    // A model without a price in the UAE leaves it empty.
    if (!make || !model || !Number.isInteger(year) || year < 1980 || year > now.getUTCFullYear() + 2 || !(usd >= 200 && usd <= 2_000_000)) continue;
    prices.push({ make, model, year, price: Math.round(usd * AED_PER_USD), cars: Math.max(0, Math.floor(Number(at(row, 'cars'))) || 0) });
    if (/^\d{4}-\d{2}-\d{2}$/.test(at(row, 'day')) && at(row, 'day') > day) day = at(row, 'day');
  }
  if (prices.length < MIN_PRICES) throw new Error(`the file gives ${prices.length} prices only`);
  const taken = Date.parse(day);
  if (!Number.isFinite(taken) || taken > now.getTime() + 86_400_000) throw new Error(`the file gives no date for its prices ("${day}")`);
  return { day, prices };
}

/**
 * How the prices stand against the cars for sale on the resale sites, the same models of the same years: 1 when, in the
 * middle, they are as high; null with too few of them to tell.
 */
export function againstListings(prices: AveragePrice[], listings: ResaleListing[]): number | null {
  const asked = new Map<string, number[]>();
  for (const l of listings) {
    const k = carKey(l.make, listingModel(l), l.year);
    if (!k || l.price === null || republished(l)) continue;
    const key = `${k}|${l.year}`;
    const list = asked.get(key);
    if (list) list.push(l.price);
    else asked.set(key, [l.price]);
  }
  const middle = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
  const ratios = prices.flatMap((p) => {
    const same = asked.get(`${carKey(p.make, p.model, p.year)}|${p.year}`);
    return same ? [p.price / middle(same)] : [];
  });
  return ratios.length < MIN_CHECKED ? null : middle(ratios);
}

/** Where the store keeps the last good file, and when it was last read. */
const KEPT = 'average_prices';
const READ_AT = 'average_prices_at';

/** The average prices held, or null before the first reading. */
export function keptAverages(store: Pick<Store, 'meta'>): AveragePrices | null {
  const kept = store.meta(KEPT);
  return kept === null ? null : (JSON.parse(kept) as AveragePrices);
}

/** The file is due when its last good reading is this old, or never was. */
export function averagesDue(store: Pick<Store, 'meta'>, everySec: number, now = Date.now()): boolean {
  const at = Date.parse(store.meta(READ_AT) ?? '');
  return !Number.isFinite(at) || now - at >= everySec * 1000;
}

/** Reads the file and keeps it. `changed`: its prices are not those already held. A file that says nothing sure throws. */
export async function pullAverages(
  store: Pick<Store, 'meta' | 'setMeta' | 'valueListings'>,
  now = new Date(),
): Promise<AveragePrices & { changed: boolean; ratio: number | null }> {
  const { data } = await getText(FILE);
  if (data === null) throw new Error('the file is no longer there (404)');
  const read = readPrices(data, now);
  const ratio = againstListings(read.prices, store.valueListings());
  if (ratio !== null && Math.abs(ratio - 1) > MAX_GAP) {
    throw new Error(`its prices are ${ratio.toFixed(2)} times those of the cars for sale: left aside`);
  }
  const text = JSON.stringify(read);
  const changed = store.meta(KEPT) !== text;
  if (changed) store.setMeta(KEPT, text);
  store.setMeta(READ_AT, now.toISOString());
  return { ...read, changed, ratio };
}
