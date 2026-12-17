// The inspection report of a lot: the PDF certificate its page links to (Car Check, "Vehicle Test Certificate"). We keep
// its condition table only, item by item: what the inspector saw on the body, the engine, the tyres, the interior.
//
// A certificate is a table of cells: the item ("05.A Front Tyre") on the left, the inspector's remark in the middle
// ("BOTH SIDE 2024"), the item's name in Arabic on the right. Some lots add another certificate after it (a
// registration test, with the full chassis and engine numbers and the inspector's name): the reading stops before it,
// and nothing of it is kept.
import { extractTextItems, getDocumentProxy } from 'unpdf';

/** Raise it when the reader learns more: kept tables are read again, without asking the site. */
export const REPORT_READER_VERSION = 2;

export interface ReportItem {
  /** "05.A". */
  code: string;
  /** "Tires and Rims Condition". */
  section: string | null;
  /** "Front Tyre". */
  item: string;
  /** "BOTH SIDE 2024", as the inspector wrote it (in capitals, sometimes with typing errors). */
  remark: string;
}

export interface Report {
  /** The day of the inspection, YYYY-MM-DD. */
  inspectedAt: string | null;
  items: ReportItem[];
}

/** One text cell of the certificate: its page, its position (points from the bottom left) and its text. */
export type Cell = [page: number, x: number, y: number, text: string];

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
/** Cells left of this belong to the item column; the remarks are centred further right. */
const ITEM_COLUMN_END = 120;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** The English cells of a certificate, in reading order. */
export async function cellsOf(pdf: Uint8Array): Promise<Cell[]> {
  const doc = await getDocumentProxy(pdf);
  const { items } = await extractTextItems(doc);
  const cells: Cell[] = [];
  items.forEach((page, p) => {
    for (const it of page) {
      const text = it.str.replace(/[\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
      if (!text || ARABIC.test(text)) continue;
      cells.push([p + 1, Math.round(it.x * 10) / 10, Math.round(it.y * 10) / 10, text]);
    }
  });
  // Top to bottom, then left to right; cells less than 3 points apart in height sit on the same line.
  cells.sort((a, b) => a[0] - b[0] || (Math.abs(b[2] - a[2]) < 3 ? a[1] - b[1] : b[2] - a[2]));
  return cells;
}

/** The cells as lines. */
function linesOf(cells: Cell[]): Cell[][] {
  const lines: Cell[][] = [];
  for (const c of cells) {
    const last = lines.at(-1);
    const lead = last?.[0];
    if (last && lead && lead[0] === c[0] && Math.abs(lead[2] - c[2]) < 3) last.push(c);
    else lines.push([c]);
  }
  return lines;
}

function dayOf(text: string): string | null {
  const m = /(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -](\d{4})/.exec(text);
  const [, day = '', mon = '', year = ''] = m ?? [];
  const month = MONTHS.indexOf(mon.toLowerCase());
  if (!m || month < 0) return null;
  return `${year}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/**
 * The condition table of a certificate, from its cells. Returns the cells of the table too: they are what is kept, to read
 * them again later; the rest of the certificate is not.
 */
export function readCells(cells: Cell[]): { report: Report; table: Cell[] } | null {
  const title = cells.find((c) => /Vehicle Test Certificate/i.test(c[3]));
  if (!title) return null;
  let inspectedAt: string | null = null;
  // What is kept of the certificate: its title, its date and its condition table.
  const table: Cell[] = [title];
  let section: string | null = null;
  let started = false;
  // Each item with the line of its code, and the lines of remark around it.
  const rows: { item: ReportItem; page: number; y: number; before: string[]; after: string[] }[] = [];
  // Lines of remark on their own, with the item above them: they go to the item they are closest to.
  const loose: { page: number; y: number; text: string; above: number }[] = [];

  for (const line of linesOf(cells)) {
    const texts = line.map((c) => c[3]);
    const joined = texts.join(' ');
    if (!started && inspectedAt === null) {
      const date = texts.findIndex((t) => /^Transaction Date$/i.test(t));
      const label = line[date];
      const value = line[date + 1];
      if (label && value) {
        inspectedAt = dayOf(value[3]);
        table.push(label, value);
      }
    }
    // The end of the table: the certificate's footer, or another certificate after it.
    if (started && /you can verify|Terms\s*&\s*Conditions|Test Certificate|Registration Test/i.test(joined)) break;
    // Page numbers, and the table's header on each page ("Condition", "Remarks": a lone "Condition" is the end of an item's name).
    const header = texts.includes('Remarks');
    const kept = line.filter((c) => !/^\d+ of \d+$/.test(c[3]) && !(header && /^(Condition|Remarks)$/.test(c[3])));
    const first = kept[0];
    if (!first) continue;
    const code = /^(\d\d)\.([A-Z])\s*(.*)$/.exec(first[3]);
    const head = /^(\d)\s?(\d)\s+([A-Za-z][A-Za-z &/]*)$/.exec(first[3]);
    if (code && first[1] < ITEM_COLUMN_END) {
      started = true;
      const item = { code: `${code[1]}.${code[2]}`, section, item: (code[3] ?? '').trim(), remark: '' };
      rows.push({ item, page: first[0], y: first[2], before: [], after: kept.slice(1).map((c) => c[3]) });
      table.push(...kept);
    } else if (head && first[1] < ITEM_COLUMN_END && kept.length === 1) {
      started = true;
      section = (head[3] ?? '').trim() || null;
      table.push(...kept);
    } else if (started && rows.length) {
      // A line of its own: the rest of an item's name on the left (names run on below), the rest of a remark in the middle.
      const name = kept.filter((c) => c[1] < ITEM_COLUMN_END).map((c) => c[3]);
      const last = rows.at(-1);
      if (name.length && last) last.item.item = `${last.item.item} ${name.join(' ')}`.trim();
      const remark = kept.filter((c) => c[1] >= ITEM_COLUMN_END).map((c) => c[3]);
      if (remark.length) loose.push({ page: first[0], y: first[2], text: remark.join(' '), above: rows.length - 1 });
      table.push(...kept);
    }
  }
  if (!rows.length) return null;
  // A remark of several lines is centred on its item's line: a loose line goes to the closest item, above or below it, on
  // its page.
  for (const l of loose) {
    const up = rows[l.above];
    const down = rows[l.above + 1];
    const gap = (r: typeof up) => (r && r.page === l.page ? Math.abs(r.y - l.y) : Infinity);
    if (down && gap(down) < gap(up)) down.before.push(l.text);
    else up?.after.push(l.text);
  }
  const items = rows.map(({ item, before, after }) => ({ ...item, remark: [...before, ...after].join(' ').replace(/\s+/g, ' ').trim() }));
  return { report: { inspectedAt, items }, table };
}

/** Reads a certificate: null when it is not one we know (another inspection company, a scan). */
export async function readReport(pdf: Uint8Array): Promise<{ report: Report; table: Cell[] } | null> {
  return readCells(await cellsOf(pdf));
}
