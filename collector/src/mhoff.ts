// Which sales Marhaba has taken off. It says so nowhere: the sale's own page stays as it was, its cars too, its hour comes, and its room never
// opens. But its join page, which announces the sales to come while no room is open (marhaba.ts readCards), does not show it any more.
//
// A sale that page leaves out is off once it has been so for a while, reading after reading:
// - before its hour, when the page did announce it, and announces another one that comes later: it is not left out for want of room; or when
//   Marhaba's calendar, read as well, leaves it out too; or when the sale's own page is gone;
// - after its hour, once a late room would have opened.
// But not one that was seen to go on in its hall, or whose cars wait for their turn; nor around its hour: its card may give way to its room.
// It is back as soon as the page announces it again, its room opens, or it gets another day (engine.ts).
import { mhSaleOver, type MhCard, type MhSale } from './marhaba.ts';

/** How long the page has left a sale out: since when, its last reading (UTC ms), and how many of them. */
export interface LeftOut {
  since: number;
  at: number;
  times: number;
}
/** What is kept of the page from one reading to the next, by the numbers of the sales: those it was seen to announce, and those it leaves out. */
export interface CardsSeen {
  announced: number[];
  left: Record<number, LeftOut>;
}
export const NOTHING_SEEN: CardsSeen = { announced: [], left: {} };

/** Left out for this long at least, and by so many readings. */
const LEFT_OUT_MS = 20 * 60_000;
const LEFT_OUT_TIMES = 3;
/** Between two readings further apart than this, nobody knows what the page showed: counted anew. */
const APART_MS = 25 * 60_000;
/** Nothing is told of a sale this close to its hour: past it, a room that is only late opens within this long, nearly always. */
const AROUND_MS = 60 * 60_000;

/**
 * What the page, read at `now` while no room is open, with these `cards`, adds to what it showed `before`; and the sales that are off by it.
 * `sales`: those Marhaba is known to hold. `went`: something was seen of that one, in its hall or by the lists. `noPage`: its own page is gone.
 * The cards are those of Marhaba's calendar as well, when it was read; `told`: it was, and has sales of the month of that one.
 */
export function leftOut(
  sales: Pick<MhSale, 'id' | 'startsAt' | 'endsAt' | 'abroad' | 'off'>[],
  cards: MhCard[],
  before: CardsSeen,
  { went, noPage, told = () => false }: { went: (sale: number) => boolean; noPage: (sale: number) => boolean; told?: (startsAt: string) => boolean },
  now: number,
): { seen: CardsSeen; off: number[] } {
  const shown = new Set(cards.map((c) => c.id));
  const announced = new Set(before.announced);
  const seen: CardsSeen = { announced: [...shown], left: {} };
  const off: number[] = [];
  for (const s of sales) {
    if (!s.startsAt || s.abroad || s.off || shown.has(s.id) || mhSaleOver(s, s.startsAt) <= now) continue;
    if (announced.has(s.id)) seen.announced.push(s.id);
    const start = Date.parse(s.startsAt);
    const later = announced.has(s.id) && (told(s.startsAt) || cards.some((c) => c.startsAt !== null && Date.parse(c.startsAt) > start));
    if (now < start && !later && !noPage(s.id)) continue;
    const was = before.left[s.id];
    const is = was && now - was.at <= APART_MS ? { since: was.since, at: now, times: was.times + 1 } : { since: now, at: now, times: 1 };
    seen.left[s.id] = is;
    if (is.times >= LEFT_OUT_TIMES && is.at - is.since >= LEFT_OUT_MS && Math.abs(now - start) >= AROUND_MS && !went(s.id)) off.push(s.id);
  }
  return { seen, off };
}
