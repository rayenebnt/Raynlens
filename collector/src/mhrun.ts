// A Marhaba sale's run list: the order its cars come up in, as a PDF Marhaba publishes before the sale and links from its
// join page (/auctions/live/join, which its robots.txt allows). Each row gives the run number, the car's year, make,
// model and colour, the end of its VIN and its starting price. The VIN is never read: only the run number and the car's
// own facts are kept, to find the car among those Raynlens has for that sale.
import { cellsOf, type Cell } from './report.ts';

/** Where the run lists are: Marhaba's file server, its sale files only. */
export const RUN_LIST_BASE = 'https://cdn.marhabaauctions.com/';
const RUN_LIST_PATH = /^uploads\/auction\/[A-Za-z0-9_-]{1,80}\.pdf$/;

export const runListUrl = (path: string) => `${RUN_LIST_BASE}${path}`;

/** A row of a run list: the car's place in the run order, and its facts as the list writes them. */
export interface MhRunRow {
  run: number;
  year: number;
  /** Make, model and colour, as written: "NISSAN ALTIMA WHITE". */
  car: string;
  /** The starting price, AED; null when the list gives none. */
  start: number | null;
}

/**
 * The run lists the join page links, by sale: each sale's card names the sale (/auctions/live/<id>), then its lists. Only
 * PDFs of Marhaba's sale files are taken.
 */
export function readJoin(html: string): Map<number, string> {
  const out = new Map<number, string>();
  const page = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  let sale: number | null = null;
  for (const m of page.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/gi)) {
    const href = (m[1] ?? '').replace(/&amp;/g, '&');
    const live = /^(?:https:\/\/(?:www\.)?marhabaauctions\.com)?\/auctions\/live\/(\d+)\/?(?:[?#].*)?$/.exec(href);
    if (live) {
      sale = Number(live[1]);
      continue;
    }
    if (sale === null || out.has(sale) || !/\/auctions\/view-run-list\?/.test(href)) continue;
    const file = /[?&]file=([^&#]+)/.exec(href)?.[1];
    let path = '';
    try {
      path = file ? decodeURIComponent(file) : '';
    } catch {
      continue;
    }
    if (RUN_LIST_PATH.test(path)) out.set(sale, path);
  }
  return out;
}

const AED = /^AED\s*([\d,]+)$/i;
/** An amount with the code of its currency: "AED 8,500", "OMR 1,200". */
const PRICED = /^([A-Z]{3})\s+[\d,]+(?:\.\d+)?$/i;
/** The end of a VIN as the lists print it: letters and digits, at least one digit. */
const VIN_END = /^(?=[A-Z0-9]*\d)[A-Z0-9]{5,8}$/i;
/** A whole VIN, wherever it would be: never kept. */
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/i;
/** The end of a VIN printed as digits only: no make, model or colour is such a number, so it is never kept either. */
const DIGITS = /^\d{5,8}$/;
const YEAR = /^(?:19|20)\d\d$/;

/**
 * The rows of a run list from its lines, each the texts of its cells from left to right. Marhaba writes its lists in two
 * orders: the run number, the year, the make, model and colour, the end of the VIN, the starting price; or the run
 * number, the make and model, the end of the VIN, the year, the colour, the starting price. The end of the VIN is left
 * out either way. Other lines (the title, the header) give nothing.
 */
export function rowsOfLines(lines: string[][]): MhRunRow[] {
  const rows: MhRunRow[] = [];
  for (let cells of lines) {
    // "AED" and the amount as two cells.
    if (cells.length > 1 && /^[\d,]+$/.test(cells.at(-1) ?? '') && /^AED$/i.test(cells.at(-2) ?? '')) cells = [...cells.slice(0, -2), `AED ${cells.at(-1)}`];
    if (cells.length < 4) continue;
    const first = cells[0];
    const price = AED.exec(cells.at(-1) ?? '');
    if (!/^\d{1,4}$/.test(first ?? '') || !price) continue;
    const middle = cells.slice(1, -1);
    let year: string;
    let facts: string[];
    if (YEAR.test(middle[0] ?? '')) {
      // The year first, then the make, model and colour, then the end of the VIN.
      year = middle[0] ?? '';
      facts = middle.slice(1);
      if (facts.length && VIN_END.test(facts.at(-1) ?? '')) facts = facts.slice(0, -1);
    } else if (middle.length >= 3 && YEAR.test(middle.at(-2) ?? '')) {
      // The make and model, the end of the VIN, then the year and the colour.
      year = middle.at(-2) ?? '';
      let before = middle.slice(0, -2);
      if (before.length && VIN_END.test(before.at(-1) ?? '')) before = before.slice(0, -1);
      facts = [...before, middle.at(-1) ?? ''];
    } else continue;
    const car = facts
      .filter((c) => !VIN.test(c) && !DIGITS.test(c))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!car) continue;
    const start = Number((price[1] ?? '').replace(/,/g, ''));
    rows.push({ run: Number(first), year: Number(year), car, start: start > 0 ? start : null });
  }
  return rows;
}

/**
 * The currency a list prices its cars in, by most of its rows: AED, or OMR for a sale Marhaba holds in Oman, whose rows are
 * never read (their prices are not in dirhams). Null when no row shows a price.
 */
export function currencyOf(lines: string[][]): string | null {
  const count = new Map<string, number>();
  for (const cells of lines) {
    if (cells.length < 4 || !/^\d{1,4}$/.test(cells[0] ?? '')) continue;
    // The code and the amount in one cell or in two.
    const code = (PRICED.exec(cells.at(-1) ?? '') ?? PRICED.exec(cells.slice(-2).join(' ')))?.[1]?.toUpperCase();
    if (code) count.set(code, (count.get(code) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** The day the list's title gives ("Auction List Friday December 18th - 7:00 PM"), as month and day: it names no year. */
export function dayOfTitle(text: string): { month: number; day: number } | null {
  const m = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i').exec(text);
  if (!m) return null;
  return { month: MONTHS.indexOf((m[1] ?? '').toLowerCase()) + 1, day: Number(m[2]) };
}

/** The cells as lines, from left to right: cells less than 3 points apart in height sit on the same line. */
function linesOf(cells: Cell[]): string[][] {
  const lines: Cell[][] = [];
  for (const c of cells) {
    const line = lines.at(-1);
    const lead = line?.[0];
    if (line && lead && lead[0] === c[0] && Math.abs(lead[2] - c[2]) < 3) line.push(c);
    else lines.push([c]);
  }
  return lines.map((l) => l.sort((a, b) => a[1] - b[1]).map((c) => c[3]));
}

/** The words a list's header may hold: the only ones the log repeats. */
const HEADER = /^(?:run|no|sr|lot|item|year|make|model|car|vehicle|name|colou?r|vin|chassis|price|start|starting|bid|reserve|aed|omr|auction|list|time|yard|location|branch|km|miles|mileage|odometer|date|status)$/i;

/**
 * How a list's first lines are written, when no row of it reads: for the log, so that its new order can be learnt. Each cell
 * by its shape alone, a letter as "a" (a capital as "A") and a figure as "9", but the words of a header: never what it says,
 * which may be a VIN.
 */
export const shapeOf = (lines: string[][], most = 9): string[] =>
  lines.slice(0, most).map((line) =>
    line
      .map((cell) =>
        cell
          .slice(0, 40)
          .replace(/[\p{L}\p{N}]+/gu, (w) => (HEADER.test(w) ? w : w.replace(/./gu, (c) => (/\p{Lu}/u.test(c) ? 'A' : /\p{L}/u.test(c) ? 'a' : '9')))),
      )
      .join(' | '),
  );

/** A run list: the day its title gives, the currency of its prices, and its rows, none for another currency than the dirham;
 *  `shape`: how it is written, when none of its lines reads as a row. */
export interface MhRunList {
  day: { month: number; day: number } | null;
  currency: string | null;
  rows: MhRunRow[];
  shape: string[];
}

export async function readRunList(pdf: Uint8Array): Promise<MhRunList> {
  const lines = linesOf(await cellsOf(pdf));
  const title = lines.slice(0, 5).find((l) => /auction list|run list/i.test(l.join(' ')));
  const currency = currencyOf(lines);
  const abroad = currency !== null && currency !== 'AED';
  const rows = abroad ? [] : rowsOfLines(lines);
  const shape = rows.length || abroad ? [] : lines.length ? shapeOf(lines) : ['no text'];
  return { day: title ? dayOfTitle(title.join(' ')) : null, currency, rows, shape };
}

/** A car as the run list is matched with it: its own facts, as its page gives them. */
export interface RunCar {
  id: number;
  year: number | null;
  make: string | null;
  model: string | null;
  color: string | null;
  startBid: number | null;
}

const norm = (s: string | null) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/** The row writes this car: the same year, its make first, its model, its colour last. */
function fits(row: MhRunRow, line: string, c: RunCar): boolean {
  const [make, model, color] = [norm(c.make), norm(c.model), norm(c.color)];
  if (c.year !== row.year || !make || !model || !color) return false;
  return line.startsWith(`${make} `) && ` ${line} `.includes(` ${model} `) && line.endsWith(` ${color}`);
}

/**
 * The run number of each car of a sale, from its run list: a row finds its car by the car's facts, the starting price
 * telling apart cars alike. A row that finds no car or several, and a car two rows find, get none.
 */
export function runsOf(rows: MhRunRow[], cars: RunCar[]): Map<number, number> {
  const claims = new Map<number, number[]>();
  for (const row of rows) {
    const line = norm(row.car);
    let found = cars.filter((c) => fits(row, line, c));
    if (found.length > 1 && row.start !== null) {
      const same = found.filter((c) => c.startBid === row.start);
      if (same.length) found = same;
    }
    const car = found.length === 1 ? found[0] : undefined;
    if (car) claims.set(car.id, [...(claims.get(car.id) ?? []), row.run]);
  }
  const out = new Map<number, number>();
  for (const [id, runs] of claims) if (runs.length === 1 && runs[0] !== undefined) out.set(id, runs[0]);
  return out;
}
