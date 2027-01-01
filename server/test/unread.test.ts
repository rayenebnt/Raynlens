// The pages of Al Qaryah's cars still to be read (prototype/src/extension/unread.ts): which ones, and in what order.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AQ_LIST } from '../../collector/src/alqaryah.ts';
import { unreadIn, unreadOf } from '../../prototype/src/extension/unread.ts';
import { pack, type LightLot } from '../../prototype/src/lib/light.ts';

const pageOf = (n: number) => `https://alqaryahauction.com/vehicle-details/example/car/2020-${String(n).padStart(24, '0')}`;
const DAY = '2027-01-14T13:15:00.000Z';
const NEXT = '2027-01-15T13:15:00.000Z';
type Lot = Parameters<typeof unreadOf>[0] extends Iterable<infer L> ? L : never;
/** A car of the sale of the 14th, whose page nobody has read. */
const car = (n: number, sale: object = {}, over: object = {}): Lot => ({
  house: 'aq', url: pageOf(n), status: 'open', detailed: false, photos: 0, sale: { id: 20270114, at: DAY, run: n, lane: 'a', ...sale }, ...over,
}) as Lot;
const READ = { detailed: true, photos: 9 };
const order = (lots: Lot[]) => unreadOf(lots).pages.map((url) => Number(url.slice(-24)));

test('the pages of the cars to come that nobody has read, as their turns will come, lane beside lane', () => {
  const b = (n: number, run: number) => car(n, { run, lane: 'b' });
  assert.deepEqual(order([car(3), car(1), car(2), b(12, 42), b(11, 41)]), [1, 11, 2, 12, 3]);
  // A car without a number comes after the others of its sale, one of a later sale after them all.
  assert.deepEqual(order([car(5, { id: 20270115, at: NEXT, run: 1 }), car(4, { run: null }), car(3), car(2)]), [2, 3, 4, 5]);
  // What is read, gone by, on the block, over or of another house is left out; so is a car whose sale is not known.
  const out = [car(6, {}, READ), car(7, { up: DAY }), car(8, { done: DAY }), car(9, {}, { status: 'closed' }), car(10, {}, { house: 'mh' }), car(11, {}, { sale: null }), car(12, {}, { sale: undefined })];
  assert.deepEqual(order([...out, car(1)]), [1]);
  assert.deepEqual(unreadOf([]), { pages: [], lost: 0 });
});

test('a car whose damage is not known comes before one whose damage was read in a hall: its page says more of it', () => {
  const inHall = { detailed: true };
  assert.deepEqual(order([car(1, {}, inHall), car(2, {}, inHall), car(3), car(4, { id: 20270115, at: NEXT })]), [3, 4, 1, 2]);
  // Its page was read, but says nothing of its damage.
  assert.deepEqual(order([car(1, {}, { photos: 9 })]), [1]);
});

test('a page read before the addresses of its photos were taken there is read once more, after those nobody has read', () => {
  const again = { ...READ, reread: true };
  assert.deepEqual(order([car(1, {}, again), car(2, {}, READ), car(3), car(4, { id: 20270115, at: NEXT }), car(5, {}, again)]), [3, 4, 1, 5]);
  // Not once its turn has come.
  assert.deepEqual(order([car(1, { up: DAY }, again), car(2, { done: DAY }, again), car(3, {}, { ...again, status: 'closed' })]), []);
});

test('a car the hall seems to have gone past comes last', () => {
  const going = [car(1), car(2, { up: DAY, done: DAY }), car(3, { up: DAY }), car(4), car(5), car(21, { run: 1, lane: 'b' }), car(22, { run: 2, lane: 'b' })];
  assert.deepEqual(order(going), [4, 21, 5, 22, 1]);
  // Where the other lane is says nothing of it, nor does the sale of the day before.
  assert.deepEqual(order([car(9, { up: DAY }), car(21, { run: 1, lane: 'b' })]), [21]);
  assert.deepEqual(order([car(9, { up: DAY }), car(1), car(2, { id: 20270115, at: NEXT, run: 1 })]), [2, 1]);
});

test('a car whose page has no known address is counted: the list of its sale gives it', () => {
  const lost = car(2, {}, { url: AQ_LIST });
  assert.deepEqual(unreadOf([car(1), lost, car(3, {}, { ...READ, url: AQ_LIST })]), { pages: [pageOf(1)], lost: 1 });
});

test('they are told from the cars as the Raynlens server gives them to its site', () => {
  const now = Date.parse('2027-01-14T10:00:00.000Z');
  const given = (lots: Lot[]) => ({ at: DAY, lots: pack(lots.map((l, i) => ({ id: 900000 + i, title: '2020 EXAMPLE Car', year: 2020, make: 'EXAMPLE', model: 'Car', photo: null, ...l })) as LightLot[]) });
  const lots = [car(3), car(1, {}, { url: AQ_LIST }), car(2), car(4, {}, READ), car(5, {}, { house: 'mh' }), car(6, {}, { ...READ, reread: true })];
  assert.deepEqual(unreadIn(JSON.parse(JSON.stringify(given(lots))), now), { pages: [pageOf(2), pageOf(3), pageOf(6)], lost: 1, at: now });
  assert.deepEqual(unreadIn(given([]), now), { pages: [], lost: 0, at: now });
  // What is not that: an error, or the cars as the extension reads them elsewhere.
  for (const other of [null, undefined, 'x', {}, { error: 'key' }, { lots }, { lots: { n: 2 } }, { lots: { of: {} } }, { lots: { n: 2, of: { house: 5 } } }]) assert.equal(unreadIn(other, now), null, JSON.stringify(other)?.slice(0, 60));
});
