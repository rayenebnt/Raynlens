// Copart's auction calendar, read in the visitor's own browser. What the page is built with is not known in advance: its dates are known by their
// shape, seven on a line, and its hours by theirs; a sale is a link of that table, in the column of its day and in the row of its hour. The address
// of the link may say its yard and its start by itself: it is then taken at its word. What all of it means is told in cp-days.ts.

import { textsIn } from './aq-calendar';
import { calendarOf, clockOf, datesIn, hourOf, instantOf, linkOf, weekOf, yardOf, type CpCalendar, type Named } from './cp-days';
import { latinDigits } from './room';

const tidy = (text: string) => latinDigits(text).replace(/\s+/g, ' ').trim();
/** What an element writes, a space between its lines. */
const textOf = (e: Element) => tidy([...textsIn(e)].map((node) => node.data).join(' '));
/** A site may also hold, unseen, the same calendar laid out for another size of screen. */
const isShown = (e: Element) => e.getClientRects().length > 0;

/** Two texts as close in height as this are on the same line. */
const LINE_PX = 12;
/** The borders of a table, which its cells share. */
const EDGE_PX = 2;

/** A text of the page, and the element it is in. */
interface Said {
  text: string;
  e: Element;
}

/** The largest part of the page around an element that holds none of these others: its cell, in a table or not. */
function cellOf(e: Element, others: Element[]): DOMRect {
  let cell = e;
  for (let up = e.parentElement; up; up = up.parentElement) {
    if (others.some((o) => o !== e && up!.contains(o))) break;
    cell = up;
  }
  return cell.getBoundingClientRect();
}
/** Which of these parts of the page something stands in, -1 for none: what holds it tells, the first that fits in one, for a long name runs over
 *  what is beside it on a narrow page. */
function placeIn(e: Element, parts: DOMRect[], fits: (box: DOMRect, part: DOMRect) => boolean): number {
  for (let up: Element | null = e; up; up = up.parentElement) {
    const box = up.getBoundingClientRect();
    const place = parts.findIndex((part) => fits(box, part));
    if (place >= 0) return place;
  }
  return -1;
}

/** A week of the table: its first day (cp-days.ts), and where the heads of its days stand, the first day first. */
interface Week {
  first: number;
  heads: Element[];
  cells: DOMRect[];
  top: number;
}
function weeksOf(dates: Said[]): Week[] {
  const weeks: Week[] = [];
  for (let i = 0; i + 7 <= dates.length; i++) {
    const row = dates.slice(i, i + 7);
    const tops = row.map(({ e }) => e.getBoundingClientRect().top);
    const first = Math.max(...tops) - Math.min(...tops) < LINE_PX ? weekOf(row.map(({ text }) => text)) : null;
    if (first === null) continue;
    const heads = row.map(({ e }) => e);
    weeks.push({ first, heads, cells: heads.map((e) => cellOf(e, heads)), top: Math.min(...tops) });
    i += 6;
  }
  return weeks;
}
/** The day whose column something stands in: its place in the week, -1 out of them. */
const columnOf = (week: Week, e: Element): number => placeIn(e, week.cells, (box, day) => box.left >= day.left - EDGE_PX && box.right <= day.right + EDGE_PX);

/** The table itself: the smallest part of the page that holds all its days, and what is under the last ones. */
function tableOf(weeks: Week[]): Element {
  const heads = weeks.flatMap((w) => w.heads);
  let all = heads[0];
  while (all.parentElement && !heads.every((e) => all.contains(e))) all = all.parentElement;
  return weeks.length > 1 ? all : (all.closest('table') ?? all);
}

/** An hour at the side of the table, or under a day (`column`): what is in its row starts then, or what is under it, down to the next one. */
interface Hour {
  minutes: number;
  e: Element;
  week: Week;
  column: number;
  top: number;
  row: DOMRect;
}
/** The one something stands at, among those of its week and its day. */
function hourAt(e: Element, hours: Hour[]): Hour | undefined {
  // In a table, its row holds a single one.
  let near = hours;
  for (let up: Element | null = e; up; up = up.parentElement) {
    const within = hours.filter((h) => up.contains(h.e));
    if (within.length) {
      near = within;
      break;
    }
  }
  if (near.length < 2) return near[0];
  const { top } = e.getBoundingClientRect();
  return near[placeIn(e, near.map((h) => h.row), (box, row) => box.top >= row.top - EDGE_PX && box.bottom <= row.bottom + EDGE_PX)] ?? near.filter((h) => h.top <= top + LINE_PX).at(-1);
}

/** What the address of its list says of a sale, wherever a link keeps it. */
const addressIn = (e: Element) => [...e.attributes].map((a) => linkOf(a.value)).find((link) => link !== null) ?? null;
/** One said not to be held after all. */
const isOff = (name: string) => /\b(?:cancel|postpon)/i.test(name);

/** The sales the calendar of the page announces, those in the Emirates; null when it shows none that Raynlens is sure of. */
export function readCpCalendar(doc: Document, now: number): CpCalendar | null {
  const texts: Said[] = [];
  for (const node of textsIn(doc.body)) if (isShown(node.parentElement!)) texts.push({ text: tidy(node.data), e: node.parentElement! });
  const weeks = weeksOf(texts.filter(({ text }) => datesIn(text)));
  const table = weeks.length ? tableOf(weeks) : null;
  const inside = table ? texts.filter(({ e }) => table.contains(e)) : [];
  const weekAt = (top: number): Week | undefined => weeks.filter((w) => w.top <= top).at(-1);

  const times = inside.flatMap(({ text, e }) => {
    const minutes = hourOf(text);
    return minutes === null ? [] : [{ minutes, e }];
  });
  const marks = [...weeks.flatMap((w) => w.heads), ...times.map(({ e }) => e)];
  const hours = times.flatMap(({ minutes, e }): Hour[] => {
    const box = e.getBoundingClientRect();
    const week = weekAt(box.top);
    return week ? [{ minutes, e, week, column: columnOf(week, e), top: box.top, row: cellOf(e, marks) }] : [];
  });
  /** The clock the hours of a week are given by, as the head of their column names it; undefined when it does not. */
  const clockIn = (week: Week): number | null | undefined => {
    const [{ top, bottom }] = week.cells;
    for (const { text, e } of inside) {
      const name = /\(([^()]{2,40})\)/.exec(text)?.[1];
      const box = e.getBoundingClientRect();
      const middle = (box.top + box.bottom) / 2;
      if (name && middle >= top && middle <= bottom && columnOf(week, e) < 0) return clockOf(name);
    }
  };
  const clocks = new Map(weeks.map((w) => [w, clockIn(w)]));

  /** When what stands there starts, ms: null when the table does not say. */
  const startAt = (e: Element): number | null => {
    const week = weekAt(e.getBoundingClientRect().top);
    const column = week ? columnOf(week, e) : -1;
    const clock = week && clocks.get(week);
    if (!week || column < 0 || clock === undefined) return null;
    const hour = hourAt(e, hours.filter((h) => h.week === week && (h.column < 0 || h.column === column)));
    return hour ? instantOf(week.first + column, hour.minutes, clock, now) : null;
  };

  const links = [...doc.body.querySelectorAll('a')].filter((a) => isShown(a) && !a.closest('header, footer, nav'));
  // Its sales are links. Were they not, what is written under its days would be them.
  const own = links.filter((a) => table?.contains(a));
  const plain = [...new Set(inside.filter(({ e }) => !marks.includes(e)).map(({ e }) => e))];
  const named: Named[] = [];
  for (const e of own.length ? own : plain) {
    const box = e.getBoundingClientRect();
    const link = addressIn(e);
    const name = textOf(e).replace(/^\W+/, '');
    const week = weekAt(box.top);
    const isUnder = !!week && !week.heads.some((h) => h.contains(e)) && box.top > week.cells[0].bottom - LINE_PX;
    // Beside the days, a yard alone counts: a sale is there that cannot be placed.
    if (name && !isOff(name) && (link || (isUnder && (columnOf(week, e) >= 0 || yardOf(name, null))))) named.push({ name, yard: link?.yard ?? null, at: link?.at ?? startAt(e) });
  }
  // Out of the table, and on the page that lists them instead, those whose address says all.
  for (const a of links) {
    const link = table?.contains(a) ? null : addressIn(a);
    const name = link?.at ? textOf(a) : '';
    if (link && name && !isOff(name)) named.push({ name, yard: link.yard, at: link.at });
  }

  const [first, last] = [weeks[0], weeks.at(-1)];
  const follow = weeks.every((w, i) => i === 0 || w.first === weeks[i - 1].first + 7);
  const clock = first && (clocks.get(first) ?? null);
  const span = first && last && follow ? { from: instantOf(first.first, 0, clock ?? null, now), to: instantOf(last.first + 7, 0, clock ?? null, now) } : null;
  return calendarOf(named, span);
}
