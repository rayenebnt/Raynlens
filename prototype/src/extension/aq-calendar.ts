// Al Qaryah's auction calendar, read in the visitor's own browser: a table of weeks, with the number of each day and, under
// it, the yard that sells. What the page is built with is not known in advance: a day is a number alone in its text, with the
// day of the week it stands under, and its cell the largest part of the page around it that keeps to its column and holds no
// other day. Which days they are, and what the cells mean, is told in aq-days.ts.

import { calendarOf, runOf, type AqCalendar } from './aq-days';
import { latinDigits } from './room';

const tidy = (text: string) => latinDigits(text).replace(/\s+/g, ' ').trim();

/** The texts of a part of the page, in its order. Those of its scripts and styles say nothing. */
export function* textsIn(root: Element): Generator<Text> {
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    if (node.data.trim() && node.parentElement && !node.parentElement.closest('script, style, noscript, template')) yield node;
  }
}

const plain = (name: string) => tidy(name).toLowerCase().replace(/\.$/, '');
/** The names of the days of the week, long and short, each with its place in the week (0: Sunday): in the site's two
 *  languages, and in French, which a browser may have translated it to. */
function weekNames(): Map<string, number> {
  const names = new Map<string, number>();
  for (const lang of ['en', 'ar', 'fr'])
    for (const weekday of ['long', 'short'] as const) {
      const name = new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' });
      // The 3rd of January 2027 is a Sunday.
      for (let i = 0; i < 7; i++) names.set(plain(name.format(Date.UTC(2027, 0, 3 + i))), i);
    }
  return names;
}

/** A day of the week written on the page, and where: the middle of its text across the page, and its height in it. */
interface Name {
  weekday: number;
  at: Element;
  x: number;
  y: number;
}

/** The names that head the columns: seven in a row, side by side, each day once. None on a narrow screen, where a page may
 *  write one beside each day. */
function headsOf(names: Name[]): Name[] {
  for (let i = 0; i + 7 <= names.length; i++) {
    const week = names.slice(i, i + 7);
    const heights = week.map((h) => h.y);
    if (new Set(week.map((h) => h.weekday)).size === 7 && Math.max(...heights) - Math.min(...heights) < 40) return week;
  }
  return [];
}

/** The names a part of the page stands under or, without columns, holds. */
function namesOf(part: Element, names: Name[], heads: Name[]): Name[] {
  if (!heads.length) return names.filter((h) => part.contains(h.at));
  const { left, right } = part.getBoundingClientRect();
  return heads.filter((h) => h.x > left && h.x < right);
}

/** Where a page keeps what it says of an element pointed at: the hour of a sale, maybe. */
const BUBBLES = ['title', 'aria-label', 'data-title', 'data-tooltip', 'data-bs-title', 'data-bs-original-title', 'data-original-title'];

/** What is written in a day's cell besides its number: its texts one by one, all of them in one line, then its bubbles. */
function linesOf(cell: Element, number: Text): string[] {
  const texts = [...textsIn(cell)].filter((node) => node !== number).map((node) => tidy(node.data));
  const bubbles = [cell, ...cell.querySelectorAll('*')].flatMap((e) => BUBBLES.flatMap((name) => tidy(e.getAttribute(name) ?? '') || []));
  return [...texts, ...(texts.length > 1 ? [texts.join(' ')] : []), ...bubbles];
}

/** The sales the calendar of the page announces; null when it shows none that Raynlens is sure of. */
export function readAqCalendar(doc: Document, now: number): AqCalendar | null {
  const week = weekNames();
  const names: Name[] = [];
  const numbers: Text[] = [];
  for (const node of textsIn(doc.body)) {
    const at = node.parentElement!;
    // A site may also hold, unseen, the same calendar laid out for another size of screen.
    if (!at.getClientRects().length) continue;
    const weekday = week.get(plain(node.data));
    if (weekday !== undefined) {
      const { left, width, top, height } = at.getBoundingClientRect();
      names.push({ weekday, at, x: left + width / 2, y: top + height / 2 });
    } else if (/^(?:0?[1-9]|[12]\d|3[01])$/.test(tidy(node.data))) numbers.push(node);
  }
  const heads = headsOf(names);
  /** A number's day of the week: that of the first part of the page around it with a name, when it has one alone. */
  const weekdayOf = (node: Text): number | undefined => {
    if (heads.length && node.parentElement!.getBoundingClientRect().top < heads[0].y) return undefined;
    for (let part = node.parentElement; part; part = part.parentElement) {
      const near = namesOf(part, names, heads);
      if (near.length) return near.length === 1 ? near[0].weekday : undefined;
    }
  };
  const run = runOf(
    numbers.flatMap((node) => {
      const weekday = weekdayOf(node);
      return weekday === undefined ? [] : [{ n: Number(tidy(node.data)), weekday, node }];
    }),
    now,
  );
  const cellOf = (node: Text): Element => {
    let cell = node.parentElement!;
    for (let up = cell.parentElement; up; up = up.parentElement) {
      if (namesOf(up, names, heads).length > 1 || run.some(({ mark }) => mark.node !== node && up!.contains(mark.node))) break;
      cell = up;
    }
    return cell;
  };
  return calendarOf(
    run.map(({ mark, day }) => ({ day, lines: linesOf(cellOf(mark.node), mark.node) })),
    now,
  );
}
