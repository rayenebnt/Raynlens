// Which sales Marhaba has taken off, by what its join page leaves out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leftOut, NOTHING_SEEN, type CardsSeen } from '../src/mhoff.ts';
import type { MhCard } from '../src/marhaba.ts';

const at = (time: string, day = 18) => Date.parse(`2026-12-${day}T${time}:00.000Z`);
const iso = (time: string, day = 18) => new Date(at(time, day)).toISOString();
const card = (id: number, startsAt: string | null): MhCard => ({ id, startsAt, endsAt: null, place: null, total: null });
/** A sale of Friday 18 December at 14:45 UTC, and one of the next day. */
const FRIDAY = { id: 1874, startsAt: iso('14:45'), endsAt: null };
const SATURDAY = { id: 1875, startsAt: iso('14:45', 19), endsAt: null };
const ANNOUNCED: CardsSeen = { announced: [1874, 1875], left: {} };

/** When the sale is off, the page being read every `every` minutes from then on, for four hours at most: "15:05", null when it never is.
 *  The page announced it before, unless told otherwise. */
function offAt(
  from: number,
  cards: MhCard[],
  { every = 10, went = false, noPage = false, told = false, sale = FRIDAY as object, seen = ANNOUNCED }: { every?: number; went?: boolean; noPage?: boolean; told?: boolean; sale?: object; seen?: CardsSeen } = {},
): string | null {
  for (let t = from; t <= from + 4 * 3_600_000; t += every * 60_000) {
    const is = leftOut([{ ...FRIDAY, ...sale }, SATURDAY], cards, seen, { went: (id) => went && id === 1874, noPage: (id) => noPage && id === 1874, told: (day) => told && day === FRIDAY.startsAt }, t);
    assert.ok(!is.off.includes(1875), 'the other one stays');
    // As it is kept between two readings.
    seen = JSON.parse(JSON.stringify(is.seen)) as CardsSeen;
    if (is.off.length) return new Date(t).toISOString().slice(11, 16);
  }
  return null;
}
const NEXT = [card(1875, SATURDAY.startsAt)];

test('a sale to come the page does not announce any more, while it announces a later one, is off after some readings', () => {
  assert.equal(offAt(at('09:00'), NEXT), '09:20');
  assert.equal(offAt(at('09:00'), NEXT, { every: 2 }), '09:20', 'twenty minutes, however often it is read');
  assert.equal(offAt(at('08:00'), NEXT, { every: 30 }), null, 'nobody knows what it showed between two readings far apart');
  assert.equal(offAt(at('09:00'), [card(1874, FRIDAY.startsAt), ...NEXT]), null, 'announced');
  assert.equal(offAt(at('09:00'), [card(1874, null), ...NEXT]), null, 'announced, on a day the page does not say');
  assert.equal(offAt(at('09:00'), NEXT, { seen: NOTHING_SEEN }), null, 'never announced there: the page may not show such a sale');
  assert.equal(offAt(at('09:00'), NEXT, { went: true }), null, 'its cars wait for their turn');
  // The page shows sooner ones only, or none: it may just not have the room for it.
  assert.equal(offAt(at('09:00'), [card(1876, iso('12:00'))]), null);
  assert.equal(offAt(at('09:00'), []), null);
  assert.equal(offAt(at('09:00'), [], { noPage: true, seen: NOTHING_SEEN }), '09:20', 'its own page is gone too');
  // The calendar, which has the sales of that month, lacks it as well.
  assert.equal(offAt(at('09:00'), [], { told: true }), '09:20');
  assert.equal(offAt(at('09:00'), [], { told: true, seen: NOTHING_SEEN }), null, 'never announced');
  assert.equal(offAt(at('09:00'), [], { told: true, went: true }), null);
});

test('around its hour nothing is told of a sale the page leaves out; it is off once a late room would have opened, unless something was seen of it', () => {
  assert.equal(offAt(at('13:46'), NEXT), '15:46', 'its card may give way to its room');
  assert.equal(offAt(at('14:46'), []), '15:46', 'an hour after it was to begin');
  assert.equal(offAt(at('14:46'), NEXT, { every: 2, seen: NOTHING_SEEN }), '15:46', 'announced there before or not');
  assert.equal(offAt(at('14:00'), [card(1874, FRIDAY.startsAt)]), null, 'its card is still there');
  assert.equal(offAt(at('17:00'), []), '17:20', 'nothing was read before: not at once');
  assert.equal(offAt(at('14:46'), [], { went: true }), null);
  // Its house says nothing more of it once it is over.
  assert.equal(offAt(at('01:00', 19), []), null);
  assert.equal(offAt(at('14:46'), [], { sale: { abroad: true } }), null, 'held in Oman: left aside');
  assert.equal(offAt(at('14:46'), [], { sale: { off: iso('15:46') } }), null, 'known already');
  assert.equal(offAt(at('14:46'), [], { sale: { startsAt: null } }), null);
});

test('a sale shown again in between is counted anew; those the page announced are kept in mind until they are over', () => {
  const none = { went: () => false, noPage: () => false };
  const read = (cards: MhCard[], before: CardsSeen, now: number) => leftOut([FRIDAY, SATURDAY], cards, before, none, now).seen;
  const both = read([card(1874, FRIDAY.startsAt), ...NEXT], NOTHING_SEEN, at('08:50'));
  assert.deepEqual(both, { announced: [1874, 1875], left: {} });
  const one = read(NEXT, both, at('09:00'));
  assert.deepEqual(one, { announced: [1875, 1874], left: { 1874: { since: at('09:00'), at: at('09:00'), times: 1 } } });
  const again = read([card(1874, FRIDAY.startsAt), ...NEXT], one, at('09:10'));
  assert.deepEqual(again.left, {});
  assert.deepEqual(read(NEXT, again, at('09:20')).left, { 1874: { since: at('09:20'), at: at('09:20'), times: 1 } });
  // A sale the page announces before Raynlens has it is kept too; one that is over is not any more.
  assert.deepEqual(read([card(1901, iso('13:00', 21)), ...NEXT], both, at('12:00', 19)), { announced: [1901, 1875], left: {} });
});
