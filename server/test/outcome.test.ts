// What became of a car once its turn in the hall, its lot or its bids are over, from what its house lets everyone see
// (prototype/src/lib/outcome.ts), and how the site and the extension read it of a car (lib/car.ts). The cars are made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOpening, isUnsold, lastBidOf, resultOf, turnResult, type Car, type Hall } from '../../prototype/src/lib/car.ts';
import { AGAIN_MS, asksSeller, isFirstUp, isSold, KEPT_MS, outcomeOf, tellsBids, type Ended } from '../../prototype/src/lib/outcome.ts';

const H = 3_600_000;
const NOW = Date.parse('2027-01-20T12:00:00.000Z');

/** « sold light »: what became of it `hours` after its end, and what says so. */
const is = (e: Pick<Ended, 'house'> & Partial<Ended>, hours = 1) => {
  const r = outcomeOf({ over: NOW, bid: true, ...e }, NOW + hours * H);
  return r && `${r.is} ${r.why}`;
};

test('whatever the house: for sale again, it was not sold; a green light, it was; nobody bid, it was not', () => {
  for (const house of ['ea', 'mh', 'aw', 'aq', 'pl'] as const) {
    assert.equal(is({ house, green: true, none: true, again: true }, -1), null, 'nothing before the end');
    assert.equal(is({ house, green: true, again: true }), 'unsold again');
    assert.equal(is({ house, green: true, none: true }), 'sold light', 'any bid would have won');
    assert.equal(is({ house, bid: false, none: true }), 'unsold noBid');
    assert.equal(is({ house, bid: false }, 1), null, 'nobody saw it');
  }
});

test("Marhaba: the seller has the last word, then its lists tell", () => {
  assert.equal(is({ house: 'mh', green: false }), 'waiting seller');
  assert.equal(is({ house: 'mh', green: null }), 'waiting seller', 'its light was not seen');
  assert.equal(is({ house: 'mh', green: false, left: true }), 'likely left');
  assert.equal(is({ house: 'mh', bid: false, left: true }), 'likely left', 'its turn was not seen');
  assert.equal(is({ house: 'mh', bid: false, none: true, left: true }), 'unsold noBid');
  assert.equal(is({ house: 'mh', green: false, kept: true }, 100), 'unsold kept');
  assert.equal(is({ house: 'mh', green: false }, KEPT_MS / H + 1), 'waiting seller', 'its lists are read every two hours: they say it soon');
  assert.equal(is({ house: 'mh', green: false }, KEPT_MS / H + 30), null, 'they were not read since');
});

test('Al Qaryah: without a green light, a car nearly always comes back', () => {
  assert.equal(is({ house: 'aq', green: false }), 'unlikely noLight');
  assert.equal(is({ house: 'aq', green: null }), null);
});

test('Emirates Auction: the seller accepts within a day or so, or the car is for sale again', () => {
  assert.equal(is({ house: 'ea' }), 'waiting seller');
  assert.equal(is({ house: 'ea' }, AGAIN_MS / H + 1), 'likely away');
  assert.equal(is({ house: 'ea', firm: true }), 'sold firm');
  assert.equal(asksSeller(['Sold as is', "Conditional on provider's approval"]), true);
  assert.equal(asksSeller(['Conditional on Providers Approval']), true);
  assert.equal(asksSeller(['Sold as is']), false);
});

test('Copart: with no minimum, the highest bid wins the car; with one, its seller has four days to decide', () => {
  assert.equal(is({ house: 'cp', green: true }), 'sold pure');
  assert.equal(is({ house: 'cp', green: true }, 1_000), 'sold pure');
  assert.equal(is({ house: 'cp', green: false }), 'waiting seller');
  assert.equal(is({ house: 'cp', green: false }, 4 * 24 + 1), null, 'nothing says what the seller answered');
  assert.equal(is({ house: 'cp', green: null }), null);
  // Its light says what it takes to win the car: without a bid seen, nobody may have won it.
  assert.equal(is({ house: 'cp', green: true, bid: false }), null);
  assert.equal(is({ house: 'cp', green: true, bid: false, none: true }), null);
  assert.equal(is({ house: 'cp', green: true, again: true }), 'unsold again');
  assert.equal(is({ house: 'cp', green: true }, -1), null, 'its turn is not over');
});

test('Gulf Cars Auction shows its bids to its own bidders alone: what became of a car is told by the cars it offers after the sale', () => {
  assert.deepEqual([tellsBids('gc', null), tellsBids('gc', false), tellsBids('mh', null)], [false, true, true]);
  assert.equal(is({ house: 'gc', bid: false }), null);
  assert.equal(is({ house: 'gc', bid: false, withdrawn: true }), 'unsold withdrawn');
  assert.equal(is({ house: 'gc', bid: false, withdrawn: true }, -1), null, 'its turn is not over');
  assert.equal(is({ house: 'gc', bid: false, again: true }), 'unsold again');
  // Minutes after the sale, its house offers again those it did not sell there; some of them leave in the next days, sold after all.
  assert.equal(is({ house: 'gc', bid: false, back: true }), 'unlikely back');
  assert.equal(is({ house: 'gc', bid: false, left: true }), 'likely left');
  assert.equal(is({ house: 'gc', bid: false, kept: true }), 'unsold kept');
  assert.equal(is({ house: 'gc', bid: false, back: true, again: true }), 'unsold again');
  // Somebody of the team was in its room: it says which cars are sold there, and shows the last bid on the others, which their sellers may accept.
  assert.equal(is({ house: 'gc', green: true }), 'sold light');
  assert.equal(is({ house: 'gc', green: true, back: true }), 'sold light');
  assert.equal(is({ house: 'gc', green: false }), 'waiting seller');
  assert.equal(is({ house: 'gc', green: false, back: true }), 'unlikely back');
  assert.equal(is({ house: 'gc', green: false, left: true }), 'likely left');
  assert.equal(is({ house: 'gc', green: false }, 97), null, 'nothing says what its seller answered');
  assert.equal(is({ house: 'gc', bid: false, none: true, green: false }), 'unsold noBid');
  assert.equal(is({ house: 'gc', bid: false, none: true, green: true }), 'unsold noBid', 'its light is green from the start without a minimum');
  // Of a car of its hall: no bid seen is not « nobody bid ».
  const t = { bid: null, green: null, start: 9_000 };
  assert.equal(said(turn(null, null, {}, 'gc')), null);
  assert.equal(said(turn(null, null, { withdrawn: true }, 'gc')), 'unsold withdrawn');
  assert.equal(said(turn(null, null, { back: true }, 'gc')), 'unlikely back');
  assert.equal(isUnsold(turn(null, null, { back: true }, 'gc'), NOW), false, 'its seller may still accept a bid');
  assert.equal(turnResult('gc', t, NOW, NOW), null);
  assert.equal(isUnsold(turn(null, null, {}, 'gc'), NOW), false);
  assert.deepEqual([said(turn(null, false, {}, 'gc')), said(turn(12_000, false, {}, 'gc')), said(turn(12_000, true, {}, 'gc'))], ['unsold noBid', 'waiting seller', 'sold light']);
  // The first car of its hall: the sale has not begun, whatever is bid there. Then it goes on, though no amount is ever seen.
  assert.equal(isFirstUp('gc', 1, t, [{ run: 2 }, { run: 3 }]), true);
  assert.equal(isFirstUp('gc', 2, t, [{ run: 1 }, { run: 3 }]), false);
  assert.equal(isFirstUp('gc', 2, t, [{ run: 3, up: NOW - 60_000 }]), false, 'one came up before it');
  assert.equal(isFirstUp('gc', 40, t, [{ run: 41 }]), false, 'the site did not know of those before it');
  // With somebody in its room, its first bid tells it, as elsewhere.
  assert.equal(isFirstUp('gc', 1, { ...t, green: false }, [{ run: 2 }]), true);
  assert.equal(isFirstUp('gc', 1, { ...t, green: false, bid: 9_000 }, [{ run: 2 }]), false);
});

test('Al Wataneya approves the highest bid within a month; PLC Auction tells nothing', () => {
  assert.equal(is({ house: 'aw' }), 'waiting approval');
  assert.equal(is({ house: 'aw' }, 31 * 24), null);
  assert.equal(is({ house: 'pl' }), null);
  assert.deepEqual([isSold('sold'), isSold('likely'), isSold('waiting'), isSold('unlikely'), isSold('unsold'), isSold(null)], [true, true, false, false, false, false]);
});

// ---------------------------------------------------------------- of a car

const hall = (over: Partial<Hall> = {}): Hall => ({
  id: 1875,
  at: NOW - H,
  endsAt: NOW + 7 * H,
  endSaid: true,
  branch: null,
  run: 12,
  lane: null,
  cars: 100,
  start: 9_000,
  prebid: null,
  prebidAt: null,
  passes: [],
  left: null,
  kept: false,
  undated: false,
  up: null,
  done: null,
  bid: null,
  green: null,
  greenBid: null,
  over: null,
  ...over,
});
type Read = Parameters<typeof resultOf>[0];
const car = (over: Partial<Car>): Read => ({ house: 'ea', hall: null, tender: null, endsAt: NOW - H, bid: 0, bids: 0, conditions: [], detailed: true, ...over }) as Read;
/** A car of Marhaba whose turn was over a second ago, the sale going on. */
const turn = (bid: number | null, green: boolean | null, over: Partial<Hall> = {}, house: Car['house'] = 'mh') => {
  const h = hall({ up: NOW - 90_000, done: NOW - 1_000, bid, green, ...over });
  return car({ house, hall: h, endsAt: h.endsAt });
};
const said = (c: Read, now = NOW) => {
  const r = resultOf(c, now);
  return r && `${r.is} ${r.why}`;
};

test('a car of a live sale: said as soon as its turn is over', () => {
  assert.equal(said(turn(9_500, false)), 'waiting seller');
  assert.equal(said(turn(9_500, true)), 'sold light');
  assert.equal(said(turn(500, false)), 'unsold noBid', 'Marhaba opens at 500 a car without a starting price');
  assert.equal(said(turn(9_000, false)), 'unsold noBid', 'still at its starting price');
  assert.equal(said(turn(9_000, true)), 'sold light', 'the light first');
  assert.equal(said(turn(9_500, false, { done: null })), null, 'its turn is not over');
  assert.equal(said(turn(null, null, { left: NOW - 1_000 }), NOW + 20 * H), 'likely left', 'the sale over, nobody in the room: its lists tell');
  assert.equal(said(turn(9_500, false, {}, 'aq')), 'unlikely noLight');
  // At Copart, a bid at its starting price, or at 500, is one: it has neither.
  assert.deepEqual([said(turn(9_500, true, { start: null }, 'cp')), said(turn(500, false, { start: null }, 'cp')), said(turn(null, true, { start: null }, 'cp'))], ['sold pure', 'waiting seller', null]);
  // A car the site does not have, by what its room showed.
  assert.equal(turnResult('mh', { bid: 9_500, green: true, start: null }, NOW, NOW)?.is, 'sold');
  assert.equal(turnResult('mh', { bid: null, green: null, start: null }, NOW, NOW), null);
});

test('a lot of Emirates Auction, a vehicle of Al Wataneya, a car of PLC Auction: once their bids close', () => {
  const asks = { bid: 20_000, bids: 7, conditions: ["Conditional on provider's approval"] };
  assert.equal(said(car({ ...asks, endsAt: NOW + 1 })), null);
  assert.equal(said(car(asks)), 'waiting seller');
  assert.equal(said(car({ ...asks, conditions: [] })), 'sold firm');
  assert.equal(said(car({ ...asks, conditions: [], detailed: false })), 'waiting seller', 'its page was not read: nearly all ask for it');
  assert.equal(said(car({ ...asks, again: true })), 'unsold again');
  assert.equal(said(car({ bid: 4_000, bids: 0 })), 'unsold noBid', 'the amount is the price it started at');
  const tender = (bidAt: number | null) => ({ bidAt, opens: null, upcoming: false, left: null }) as unknown as Car['tender'];
  assert.equal(said(car({ house: 'aw', bid: 7_500, tender: tender(NOW - 2 * H) })), 'waiting approval');
  assert.equal(said(car({ house: 'aw', tender: tender(NOW - 2 * H) })), null, 'none when last read, before the close');
  assert.equal(said(car({ house: 'aw', tender: tender(NOW) })), 'unsold noBid');
  assert.equal(said(car({ house: 'aw', bid: 40_000, atMax: true, tender: tender(null) })), null, 'its price is the max bid, not a bid');
  assert.equal(said(car({ house: 'pl', bid: 7_500, tender: tender(NOW) })), null);
  assert.equal(said(car({ house: 'pl', bid: 7_500, fixed: true })), null);
});

test('the last bid seen, and whether nobody won the car for sure', () => {
  assert.equal(lastBidOf(turn(9_500, false)), 9_500);
  assert.equal(lastBidOf(turn(9_000, false)), null, 'nobody bid');
  assert.equal(lastBidOf(turn(9_000, null, {}, 'aq')), null, 'its starting price');
  assert.equal(lastBidOf(turn(9_000, true, {}, 'aq')), 9_000);
  assert.equal(lastBidOf(car({ bid: 4_000, bids: 0 })), null);
  assert.equal(lastBidOf(car({ bid: 20_000, bids: 7 })), 20_000);
  assert.equal(isUnsold(car({ bid: 4_000, bids: 0 }), NOW), true);
  assert.equal(isUnsold(car({ bid: 20_000, bids: 7, again: true }), NOW), true);
  assert.equal(isUnsold(turn(9_000, false), NOW), false, 'the room may have been left before the last bid');
  assert.equal(isUnsold(turn(9_500, false, { kept: true }), NOW), true);
  assert.equal(isOpening('ea', 9_000, 9_000), false, 'an online sale shows no bid before the first one');
});
