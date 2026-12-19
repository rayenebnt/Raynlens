// The inspection report Al Wataneya publishes for some of its vehicles: a Tasjeel (ENOC) "DSC AUCTION" test, as a PDF.
// Most vehicles have instead a generic certificate that only says the vehicle is sold as it is: those give no report.
//
// A report's first part is a grid of fields, a name on the left of each pair and its value on its right. Of it, only
// three values are read: the day of the test, whether the vehicle is of GCC specifications, and its odometer. The rest
// (the inspectors, the plate, the engine and chassis numbers, the transaction) is never read, let alone kept.
// Then comes the condition table, under the title "Statement of Vehicle Condition": each defect the inspector found, its
// remark beside it ("Paint", "MINOR BODY DENTS & SCRATCHES"), in groups ("Lights", "Body"), in sections ("VISUAL TEST:").
// It is read to the footer of its page. What follows (a fee invoice, the signatures) is not read.
import { cellsOf } from './report.ts';
import type { Cell, Report, ReportItem } from './report.ts';

/** Raise it when the reader learns more: the reports read are read again from the site (they are few). */
export const AW_REPORT_READER_VERSION = 1;

export interface AwReport extends Report {
  /** What the report's fields say of the car itself: its specifications and its odometer, in km. */
  gcc: boolean | null;
  km: number | null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "17-Dec-2026 10:15:32", "17/12/2026 10:15", "2026-12-17": the day, YYYY-MM-DD. */
export function tasjeelDay(text: string): string | null {
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const named = /\b(\d{1,2})[ /-]([A-Za-z]{3})[a-z]*[ /-](20\d\d)\b/.exec(text);
  if (named) {
    const m = MONTHS.indexOf((named[2] ?? '').toLowerCase());
    return m < 0 ? null : `${named[3]}-${pad(m + 1)}-${pad(Number(named[1]))}`;
  }
  const dmy = /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/.exec(text);
  if (dmy) {
    const [d, m] = [Number(dmy[1]), Number(dmy[2])];
    return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${dmy[3]}-${pad(m)}-${pad(d)}` : null;
  }
  return null;
}

/**
 * The value of one field of the grid, by its name: the cells right of the name, in the same pair of columns, on its
 * line or just under it (values sit lower than their names). Only the fields asked for are ever looked at.
 */
function field(cells: Cell[], name: RegExp, before: number): string | null {
  const label = cells.slice(0, before).find((c) => name.test(c[3]));
  if (!label) return null;
  const [page, x, y] = label;
  // The next field name to the right on that line, if any, closes the pair of columns.
  const right = cells
    .slice(0, before)
    .filter((c) => c[0] === page && c[1] > x + 100 && Math.abs(c[2] - y) < 3 && /[a-z]{3}/.test(c[3]))
    .map((c) => c[1])
    .sort((a, b) => a - b)[0];
  const value = cells
    .slice(0, before)
    .filter((c) => c[0] === page && c[1] > x + 90 && (right === undefined || c[1] < right - 5) && c[2] <= y + 3 && c[2] > y - 12 && c[3] !== ':')
    .sort((a, b) => b[2] - a[2] || a[1] - b[1])[0];
  return value ? value[3] : null;
}

/** A section of the table: "VISUAL TEST:", "AUTOMATIC TEST:". */
const SECTION = /^[A-Z][A-Z &/-]+:$/;
/** Points between a line and the next when a name or a remark runs on (10.5); a new group starts lower (13.5 or more). */
const WRAPPED = 12;

/**
 * The report, from the cells of a Tasjeel report; null when it is not one (no condition table): a generic certificate,
 * another document. Returns the cells of the table too, which are all that is read of it with the three fields.
 */
export function readTasjeelCells(cells: Cell[]): { report: AwReport; table: Cell[] } | null {
  const titleAt = cells.findIndex((c) => /^Statement of Vehicle Condition\.?$/i.test(c[3]));
  if (titleAt < 0) return null;
  const title = cells[titleAt] as Cell;
  // The table's header: its columns.
  const head = cells.slice(titleAt + 1, titleAt + 12).filter((c) => c[0] === title[0] && Math.abs(c[2] - (cells[titleAt + 1]?.[2] ?? 0)) < 3);
  const remarksHead = head.find((c) => /^Remarks$/i.test(c[3]));
  const valueHead = head.find((c) => /^Test Value$/i.test(c[3]));
  const resultHead = head.find((c) => /^Result$/i.test(c[3]));
  if (!remarksHead || !head.some((c) => /^Defect$/i.test(c[3]))) return null;

  const day = field(cells, /^Test Date( And Time)?$/i, titleAt);
  const gccText = field(cells, /^GCC$/i, titleAt);
  const kmText = field(cells, /^Odometers?$/i, titleAt);
  const km = kmText && /^\d[\d,]*(\s*km)?$/i.test(kmText.trim()) ? Number(kmText.replace(/[^\d]/g, '')) : null;

  const items: ReportItem[] = [];
  const table: Cell[] = [title, ...head];
  let section: string | null = null;
  let group: string | null = null;
  /** Where the item names are, from the first one: what lies further left is the footer. */
  let itemX: number | null = null;
  const remarkX = remarksHead[1];
  const inRemarks = (x: number) => x >= remarkX - 6 && (valueHead === undefined || x < valueHead[1] - 6);
  const inResult = (x: number) => resultHead !== undefined && x >= resultHead[1] - 6 && x < remarkX - 6;
  const rest = cells.slice(titleAt + 1 + head.length).filter((c) => c[0] === title[0]);
  // The cells as lines, top to bottom.
  const lines: Cell[][] = [];
  for (const c of rest) {
    const last = lines.at(-1);
    if (last && Math.abs((last[0] as Cell)[2] - c[2]) < 3) last.push(c);
    else lines.push([c]);
  }
  /** The height of the line above: a line of a wrapped name or remark sits about 10 points under the one it goes on. */
  let lastY: number | null = null;
  for (const line of lines) {
    const first = line[0] as Cell;
    const close = lastY !== null && lastY - first[2] < WRAPPED;
    lastY = first[2];
    if (SECTION.test(first[3]) && line.length === 1) {
      section = first[3].replace(/:$/, '').trim();
      group = null;
      table.push(first);
      continue;
    }
    // The footer: a line that starts left of the item names, or outside the table's columns.
    if (itemX !== null && first[1] < itemX - 6) break;
    const name = line.filter((c) => c[1] < (resultHead?.[1] ?? remarkX) - 6).map((c) => c[3]);
    const remark = line.filter((c) => inRemarks(c[1])).map((c) => c[3]);
    const result = line.filter((c) => inResult(c[1])).map((c) => c[3]);
    if (!name.length && !remark.length && !result.length) break;
    if (name.length && itemX === null) itemX = first[1];
    if (name.length && !remark.length && !result.length) {
      const last = items.at(-1);
      if (close && last) {
        // The rest of the item's name above ("Engine And Gear Box" / "Performance").
        last.item = `${last.item} ${name.join(' ')}`;
      } else {
        // A group: "Lights", "Body", "General Items".
        group = name.join(' ');
      }
      table.push(...line);
      continue;
    }
    if (name.length) {
      items.push({
        code: String(items.length + 1),
        section: group ?? section,
        item: name.join(' '),
        remark: [...result, ...remark].join(' '),
      });
    } else {
      // The rest of the remark above.
      const last = items.at(-1);
      if (!last) break;
      last.remark = `${last.remark} ${[...result, ...remark].join(' ')}`.trim();
    }
    table.push(...line.filter((c) => !(valueHead && c[1] >= valueHead[1] - 6)));
  }
  for (const it of items) {
    it.item = it.item.replace(/\s+/g, ' ').trim();
    it.remark = it.remark.replace(/\s+/g, ' ').trim();
  }
  return {
    report: {
      inspectedAt: day ? tasjeelDay(day) : null,
      items,
      gcc: gccText === null ? null : /^y(es)?$/i.test(gccText.trim()) ? true : /^no?$/i.test(gccText.trim()) ? false : null,
      km: km !== null && km > 0 && km < 2_000_000 ? km : null,
    },
    table,
  };
}

/** Reads a report: null when it is not a Tasjeel report (a generic certificate, a scan, another document). */
export async function readTasjeel(pdf: Uint8Array): Promise<AwReport | null> {
  return readTasjeelCells(await cellsOf(pdf))?.report ?? null;
}
