// When a sale of Marhaba in the hall is over, by its car lists (marhaba.ts). Marhaba says nowhere that a sale has ended, and many
// end long before the time its page announces.
//
// What is said of a car follows its turn: from a little before the sale it is « Participating », and a few minutes after its turn it is
// « Listed-Ready » again. That was seen every few minutes on the page of a sale, on 18 December 2026, for the first cars it shows; the
// lists say it of every car. So a sale goes on while cars of it wait, and is over once none does.
//
// That word is only believed once it was seen to follow the turns, during the sale: some cars waited still, others not any more. Should
// the lists not say it, or stop saying it of all of them at once, nothing is told of the end from here: the sale closes some time after
// the end announced (mhSaleOver). A car nobody calls up may wait for ever: with few left and nothing moving any more for a while, the sale
// is over too.
import type { MhListed, MhSale } from './marhaba.ts';

/** Whether a car waits for its turn in the sale it is in, by what a list says of it. */
export const waitsBy = (status: string | null): boolean => /^participating\b/i.test(status ?? '');

/** The cars of a sale that waited for their turn, by the last whole reading of the lists. */
export interface MhTurns {
  sale: number;
  /** UTC: that reading. */
  at: string;
  /** Those cars, by their numbers. */
  waiting: number[];
  /** The most that waited at once. */
  most: number;
  /** The word was seen to follow the turns: once the sale had begun, some waited still, and others that had waited did not any more. */
  turned: boolean;
  /** UTC: the last reading that showed others waiting than the one before it. */
  movedAt: string;
}

/** Few cars left, by their number, or by their share of the most that waited: those nobody calls up. Nothing moves among them for this
 *  long: the sale is over. A break for the prayer is shorter. */
const FEW = 5;
const FEW_SHARE = 0.03;
const FEW_STILL_MS = 45 * 60_000;
/** Nor among more, once half of them had their turn, for this long: it stopped there. */
export const STILL_MS = 90 * 60_000;
/** The cars never come up faster than one in this time: more that wait no longer, all at once, are not cars that had their turn. */
const QUICKEST_MS = 15_000;
/** The sale goes on: this many cars at least had their turn between two readings, or came to wait. One or two may have been withdrawn. */
const SOME = 3;
/** The lists still show the cars of a sale once they had their turn, all but the ones sold: with fewer than this share of the most that
 *  waited, they show it no more, and say nothing of it. */
const SHOWN_SHARE = 0.25;
/** Between two whole readings, the pages where some waited are looked at again this often. */
export const LOOK_MS = 5 * 60_000;

/**
 * What a whole reading of the lists at `at` leaves of a sale, after the one before: who still waits there; and what it says of it: `over`,
 * since `since`, or `on`, cars had their turn after `since`; or nothing. `cars`: all those the lists show in that sale. Null while nobody
 * was seen to wait.
 */
export function turnsAfter(
  before: MhTurns | undefined,
  sale: Pick<MhSale, 'id' | 'startsAt'>,
  cars: Pick<MhListed, 'id' | 'waits'>[],
  at: string,
): { turns: MhTurns; says: 'over' | 'on' | null; since: string } | null {
  const waiting = cars.flatMap((c) => (c.waits ? [c.id] : [])).sort((a, b) => a - b);
  if (!before) return waiting.length ? { turns: { sale: sale.id, at, waiting, most: waiting.length, turned: false, movedAt: at }, says: null, since: at } : null;
  const now = Date.parse(at);
  const begun = now >= Date.parse(sale.startsAt ?? '');
  const was = new Set(before.waiting);
  const still = new Set(waiting);
  // Those that waited, and that the lists still show, but no longer as waiting.
  const had = cars.filter((c) => !c.waits && was.has(c.id)).length;
  const came = waiting.filter((id) => !was.has(id)).length;
  const unlikely = was.size - waiting.length > FEW + (now - Date.parse(before.at)) / QUICKEST_MS;
  const turned = !unlikely && (before.turned || (begun && had > 0 && waiting.length > 0));
  const moved = came > 0 || before.waiting.some((id) => !still.has(id));
  const turns: MhTurns = { sale: sale.id, at, waiting, most: Math.max(before.most, waiting.length), turned, movedAt: moved ? at : before.movedAt };
  const over = { turns, says: 'over' as const, since: turns.movedAt };
  if (!turned || cars.length < turns.most * SHOWN_SHARE) return { turns, says: null, since: at };
  if (!waiting.length) return over;
  const quiet = now - Date.parse(turns.movedAt);
  if (waiting.length <= Math.max(FEW, turns.most * FEW_SHARE) ? quiet >= FEW_STILL_MS : quiet >= STILL_MS && waiting.length * 2 <= turns.most) return over;
  return had >= SOME || came >= SOME ? { turns, says: 'on', since: before.at } : { turns, says: null, since: at };
}

/** Whether a sale past the end it announced still goes on at `now` (ms), by the lists: cars wait, and others did not long ago. */
export const stillOn = (turns: MhTurns | undefined, now: number): boolean =>
  !!turns?.turned && turns.waiting.length > 0 && now - Date.parse(turns.movedAt) < STILL_MS;

/**
 * The sales whose waiting cars are to be looked for again at `now` (ms), on the pages where they were (marhaba.ts stillWaiting): those that
 * have begun and are not over, once nobody has looked for LOOK_MS. `ends`: when each was seen to end (store.ts hallEnds). `looked`: when each
 * was last looked at so (ms).
 */
export function turnsDue(
  sales: Pick<MhSale, 'id' | 'startsAt' | 'abroad' | 'off'>[],
  turns: Map<number, MhTurns>,
  ends: Map<number, string>,
  looked: Map<number, number>,
  now: number,
): MhTurns[] {
  return sales.flatMap((s) => {
    const t = turns.get(s.id);
    if (!t || !s.startsAt || s.abroad || s.off || now < Date.parse(s.startsAt) || !stillOn(t, now)) return [];
    if (Date.parse(ends.get(s.id) ?? '') <= now) return [];
    return now - Math.max(Date.parse(t.at), looked.get(s.id) ?? 0) >= LOOK_MS ? [t] : [];
  });
}
