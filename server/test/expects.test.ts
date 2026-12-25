// A car back in a sale after earlier ones: what its seller probably expects, from what the halls of those sales showed
// (prototype/src/lib/car.ts turnOf, expectsOf, expectsNow). The amounts are made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expectsNow, expectsOf, hallEndOf, isOpening, turnOf, type Hall, type HallTurn } from '../../prototype/src/lib/car.ts';

const DAY = 86_400_000;
const NOW = Date.parse('2027-01-20T12:00:00.000Z');

/** An earlier sale, `days` ago: the last bid seen in its hall, its light, and the bid as it turned green. */
const turn = (days: number, bid: number | null = null, green: boolean | null = null, greenBid: number | null = null, start: number | null = 9_000): HallTurn => ({
  at: NOW - days * DAY,
  start,
  bid,
  green,
  greenBid,
});
/** The car in the next sale, tomorrow. */
const hall = (passes: HallTurn[], over: Partial<Hall> = {}): Hall => ({
  id: 1875,
  at: NOW + DAY,
  endsAt: NOW + DAY + 8 * 3_600_000,
  endSaid: true,
  branch: null,
  run: 12,
  lane: null,
  cars: 100,
  start: 9_000,
  prebid: null,
  passes,
  left: null,
  undated: false,
  up: null,
  done: null,
  bid: null,
  green: null,
  greenBid: null,
  over: null,
  ...over,
});
const mh = (passes: HallTurn[], over: Partial<Hall> = {}) => {
  const h = hall(passes, over);
  return { house: 'mh' as const, hall: h, endsAt: h.endsAt };
};

test('how the bids of an earlier sale ended in its hall', () => {
  assert.equal(turnOf('mh', turn(7)), null, 'nobody saw it there');
  assert.equal(turnOf('mh', turn(7, 500, false)), 'none', 'Marhaba opens at 500: nobody bid');
  assert.equal(turnOf('mh', turn(7, 500, true)), 'green', 'nobody bid, but any bid would have won');
  assert.equal(turnOf('mh', turn(7, 12_000, false)), 'more');
  assert.equal(turnOf('mh', turn(7, 9_000, false)), 'none', 'or at the starting price it announced for the car');
  assert.equal(turnOf('mh', turn(7, 9_000, false, null, 8_999)), 'none', 'its bids go up by 500: not one bid over it');
  assert.equal(turnOf('mh', turn(7, 9_500, false)), 'more');
  assert.equal(turnOf('mh', turn(7, 8_500, false)), 'more', 'opened lower than announced');
  assert.equal(turnOf('mh', turn(7, 9_000, false, null, null)), 'more', 'none announced: opened at 500');
  assert.equal(turnOf('mh', turn(7, 9_000, true)), 'green', 'its seller takes the starting price');
  assert.equal(turnOf('mh', turn(7, 12_000, null)), 'more', 'its light was not seen: back in a sale all the same');
  assert.equal(turnOf('mh', turn(7, 14_000, true, 12_000)), 'green');
  assert.equal(turnOf('aq', turn(7, 9_000, null)), null, 'Al Qaryah: a bid or the starting price, its room does not say');
  assert.equal(turnOf('aq', turn(7, 9_500, null)), 'more');
});

test('how the turn of a car of the sale under way ended', () => {
  const end = (bid: number | null, green: boolean | null, over: Partial<Hall> = {}) =>
    hallEndOf(mh([], { at: NOW - 3_600_000, up: NOW - 90_000, done: NOW - 1_000, bid, green, ...over }), NOW);
  assert.equal(end(500, false), 'none');
  assert.equal(end(9_000, false), 'none', 'still at its starting price');
  assert.equal(end(9_500, false), 'red');
  assert.equal(end(9_000, true), 'green', 'the light first');
  assert.equal(end(9_500, null), null, 'its light was not seen');
  assert.equal(end(9_000, false, { done: null }), null, 'its turn is not over');
  assert.equal(isOpening('ea', 9_000, 9_000), false, 'an online sale shows no bid before the first one');
});

test('a car that came back expects more than the highest bid that was not enough', () => {
  assert.equal(expectsOf(mh([])), null);
  assert.equal(expectsOf(mh([turn(7), turn(3, 500, false)])), null, 'nobody bid: nothing learnt of the seller');
  assert.equal(expectsOf(mh([turn(7), turn(3, 9_000, false)])), null, 'nor when it stayed at its starting price');
  assert.deepEqual(expectsOf(mh([turn(7, 12_000, false), turn(3)])), { is: 'more', aed: 12_000 });
  assert.deepEqual(expectsOf(mh([turn(14, 15_500, false), turn(3, 11_000, false)])), { is: 'more', aed: 15_500 }, 'the highest one, whichever sale it came in');
  assert.equal(expectsOf({ house: 'ea', hall: null }), null);
});

test('the light turned green last time: what the seller accepted, unless a higher bid was refused since', () => {
  assert.deepEqual(expectsOf(mh([turn(3, 14_000, true, 12_000)])), { is: 'green', aed: 12_000 }, 'as it turned green, not the last bid');
  assert.deepEqual(expectsOf(mh([turn(3, 14_000, true)])), { is: 'green', aed: 14_000 }, 'already green at the first look');
  assert.deepEqual(expectsOf(mh([turn(14, 20_000, false), turn(3, 14_000, true, 12_000)])), { is: 'green', aed: 12_000 }, 'the seller came down since');
  assert.deepEqual(expectsOf(mh([turn(14, 14_000, true, 12_000), turn(3, 13_000, false)])), { is: 'more', aed: 13_000 }, 'the seller went up since');
});

test('said until the car is sold, its light is green, or the bids get there', () => {
  const back = [turn(3, 12_000, false)];
  const said = { is: 'more', aed: 12_000 };
  assert.deepEqual(expectsNow(mh(back), NOW), said, 'before the sale');
  const on = { at: NOW - 3_600_000, up: NOW - 30_000 };
  assert.deepEqual(expectsNow(mh(back, { ...on, bid: 11_500, green: false }), NOW), said, 'on the block, not there yet');
  assert.equal(expectsNow(mh(back, { ...on, bid: 12_000, green: false }), NOW), null, 'there');
  assert.equal(expectsNow(mh(back, { ...on, bid: 3_000, green: true, greenBid: 3_000 }), NOW), null, 'green: it can be bought now');
  assert.equal(expectsNow(mh(back, { ...on, done: NOW - 1_000, bid: 9_000 }), NOW), null, 'its turn is over');
  assert.equal(expectsNow(mh(back, { ...on, bid: 3_000, green: false }), NOW, 12_500), null, 'the room open beside the panel is ahead of the server');
});
