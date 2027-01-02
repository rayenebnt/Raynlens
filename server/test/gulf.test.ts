// Gulf Cars Auction on the server: its hall followed by the cars its lists still show, without anybody in its room, and what the site is told of
// it; the same with somebody of the team in that room, whose page says the bids, the light and what became of each car; its photos; what an older
// version of the extension gets of all that. The cars and the sales are made up.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readOffered, type GcCar, type GcHall, type GcSale } from '../../collector/src/gulf.ts';
import { gcPhotoName } from '../../collector/src/sheets.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { afterSale, carFrom, carOf } from '../../prototype/src/lib/car.ts';
import { blockId, everyOf, isBefore, placeOf, resultNow, stillSince, takeHalls } from '../../prototype/src/lib/hall-now.ts';
import { GC_CARS, GC_ROOM, GC_SIGN_IN, GC_TODAY, gcLotOf, gcRoomOf, gcSaleOf, isGcRoom, isGcSignIn, isGcUrl } from '../../prototype/src/extension/gc.ts';
import { salesOf, saleKey } from '../../prototype/src/extension/remind.ts';
import { isStraight, wayTo } from '../../prototype/src/extension/way.ts';
import { packed, unpack } from '../../prototype/src/lib/light.ts';
import { HOUSES_PARAM } from '../../prototype/src/lib/lot.ts';
import { REPAIRS_PARAM } from '../../prototype/src/lib/repair-ops.ts';
import { found } from '../../prototype/src/lib/search.ts';
import { ALONE, createFeed } from '../src/feed.ts';
import { blocksOf, createHalls, NEWS_MS, type HallNow } from '../src/halls.ts';
import { siteFor, unknownHouses } from '../src/older.ts';
import { createPhotos } from '../src/photos.ts';

/** A Tuesday, 17:30 in the Emirates. */
const START = Date.parse('2027-01-05T13:30:00.000Z');
const SALE = 7001;
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const idOf = (n: number) => 7_100_000 + n;
const LIST = 'https://www.gulfcarauction.com/all-vehicle';
const photoAt = (n: number) => `https://gca-storage.s3.ap-south-1.amazonaws.com/uploads/vehicles/made-up-${n}-1.jpg`;

/** The n-th car of the sale. */
const car = (n: number, over: Partial<GcCar> = {}): GcCar => ({
  id: idOf(n),
  lot: `TEST${String(n).padStart(7, '0')}`,
  year: 2019,
  make: 'TOYOTA',
  model: 'CAMRY',
  odometer: 50_000,
  unit: 'km',
  wrong: false,
  body: 'Sedan',
  color: 'White',
  fuel: 'Petrol',
  gearbox: 'Automatic',
  keys: true,
  damage: ['Front End'],
  state: ['Run & Drive'],
  run: n,
  start: 12_000,
  photo: photoAt(n),
  photos: 2,
  ...over,
});
const RUNS = [1, 2, 3, 4, 5, 6];
const sale: GcSale = { id: SALE, startsAt: iso(START), branch: 'Al Sajaa, Sharjah', total: 30 };

/** The hall as its lists show it: the cars left, the first since `since`. */
const hall = (left: number[], since: number, over: Partial<GcHall> = {}): GcHall => ({
  sale: SALE,
  left: left.map((n) => ({ id: idOf(n), lot: car(n).lot, run: n, name: 'TOYOTA CAMRY', year: 2019 })),
  since,
  readAt: since,
  past: 0,
  went: [],
  aside: [],
  none: null,
  ...over,
});

function site(from = START - 30 * MIN, runs = RUNS) {
  const store = openStore(':memory:');
  const clock = { at: from };
  store.keepGcSales([sale], iso(START - 24 * 60 * MIN));
  const keep = (runs: number[], upTo: number | null = null) => store.keepGcCars(SALE, runs.map((n) => car(n)), iso(clock.at), upTo);
  store.keepGcCars(SALE, runs.map((n) => car(n)), iso(START - 24 * 60 * MIN));
  const make = () => {
    const none = () => null;
    const feed = createFeed(store, none, () => iso(clock.at), none, none, none, none, none, (c) => (c.photo ? { sheet: `photos/lot/${gcPhotoName(c.id, c.photo)}`, x: 0, y: 0 } : null));
    const log: string[] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), now: () => clock.at });
    const told: HallNow[][] = [];
    halls.subscribe((h) => told.push(h));
    return { feed, halls, log, told };
  };
  return { store, clock, make, keep };
}
type Site = ReturnType<ReturnType<typeof site>['make']>;
/** The cars of the sale as a page of the site has them, by their numbers. */
const carsOf = (feed: Site['feed']) => feed.snapshot().lots.filter((l) => l.house === 'gc').sort((a, b) => a.id - b.id).map((l) => carOf(l, ALONE));
const oneOf = (feed: Site['feed'], n: number) => carOf(feed.lot(`gc-${idOf(n)}`)!, ALONE);
const placesOf = (halls: Site['halls'], feed: Site['feed']) => {
  takeHalls(halls.now());
  return carsOf(feed).map((c) => placeOf(c)?.is ?? null);
};
const runsOf = (ids: number[]) => ids.map((id) => id - 7_100_000);

test('a hall nobody is in is followed by the cars its lists still show: the first one is on the block, the others come after it, and no bid is told', () => {
  const { store, clock, make, keep } = site();
  const { feed, halls, log, told } = make();
  try {
    // The cars are the site's from the day its sale is announced, with the hour, the place and the starting price of each.
    const ahead = carsOf(feed);
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(packed(feed.snapshot().lots)))).map((l) => ({ ...carFrom(l, ALONE), url: null })).length, RUNS.length, 'light as well');
    assert.deepEqual(ahead.map((c) => [c.hall!.run, c.hall!.at, c.hall!.start, c.city]), RUNS.map((n) => [n, START, 12_000, 'sharjah']));
    halls.gulf(hall(RUNS, clock.at));
    assert.deepEqual(halls.now(), [], 'before its hour it is no live sale');

    clock.at = START + MIN;
    halls.gulf(hall(RUNS, START));
    const [first] = halls.now();
    assert.deepEqual([first!.house, first!.sale, first!.lane, first!.run, first!.id, first!.since, first!.lost], ['gc', SALE, null, 1, idOf(1), iso(START), false]);
    assert.deepEqual([first!.bid, first!.green ?? null, runsOf(first!.next)], [null, null, [2, 3, 4, 5, 6]]);
    // The hall opens at the hour, and its first car stays there until the sale begins: nothing else tells it.
    const cars = carsOf(feed);
    assert.equal(isBefore(first!, cars), true);

    clock.at = START + 40 * MIN;
    keep([2, 3, 4, 5, 6], 2);
    feed.refresh();
    halls.gulf(hall([2, 3, 4, 5, 6], clock.at - 5_000));
    const [second] = halls.now();
    assert.deepEqual([second!.run, second!.since, runsOf(second!.next)], [2, iso(clock.at - 5_000), [3, 4, 5, 6]]);
    assert.equal(isBefore(second!, carsOf(feed)), false);
    assert.deepEqual(placesOf(halls, feed), ['past', 'now', 'next', 'next', 'next', 'next']);
    // One more is on its way, seen by its own page alone: the list of all of them is read every few minutes.
    clock.at += 2 * MIN;
    halls.gulf(hall([3, 4, 5, 6], clock.at));
    assert.deepEqual([halls.now()[0]!.run, told.at(-1)![0]!.run], [3, 3]);
    assert.deepEqual(placesOf(halls, feed), ['past', 'past', 'now', 'next', 'next', 'next'], 'at once');
    // Kept for good at the next look, ten seconds later.
    clock.at += 10_000;
    halls.gulf(hall([3, 4, 5, 6], clock.at - 10_000));
    const past = oneOf(feed, 2);
    assert.ok(past.hall!.done !== null, 'its turn is over');
    // Its page there goes with it: the site leads to the list.
    assert.deepEqual([past.url, oneOf(feed, 3).url], [LIST, `${LIST}/${car(3).lot}`]);
    // What became of it is not told, nor that nobody bid: those of that house are not public.
    takeHalls(halls.now());
    assert.equal(resultNow(past, clock.at), null);
    assert.deepEqual(log.filter((l) => /lacks|unknown|no car/.test(l)), []);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a car taken off in the middle of the sale is said withdrawn, not one called a little early; one left aside comes last, and is on the block again when it is called back', () => {
  const rest = [7, 8, 9, 10, 11, 12, 13, 14];
  const { store, clock, make, keep } = site(START + 30 * MIN, [...RUNS, ...rest, 15]);
  const { feed, halls } = make();
  /** The server looks every ten seconds: twice here, two minutes after the last time. */
  const look = (left: number[], over: Partial<GcHall> = {}) => {
    clock.at += 2 * MIN;
    const [since, news] = [clock.at, keep(left, left[0] ?? null)];
    if (news.over || news.withdrawn) feed.refresh();
    halls.gulf(hall(left, since, over));
    clock.at += 10_000;
    halls.gulf(hall(left, since, over));
    return halls.now()[0]!;
  };
  try {
    const places = () => placesOf(halls, feed).slice(0, 6);
    look([1, 2, 3, 4, 5, 6, ...rest, 15]);
    // It goes on to the second one, back to the first, and on again.
    assert.equal(look([2, 3, 4, 5, 6, ...rest, 15]).run, 2);
    const again = look([1, 2, 3, 4, 5, 6, ...rest, 15]);
    assert.deepEqual([again.run, runsOf(again.next), places()], [1, [2, 3, 4, 5, 6, ...rest, 15], ['now', 'next', 'next', 'next', 'next', 'next']]);
    // The last one goes while the hall is at the second; and the fifth, called before its place.
    const now = look([2, 3, 4, 6, ...rest]);
    assert.deepEqual([now.run, runsOf(now.next)], [2, [3, 4, 6, ...rest]]);
    const off = oneOf(feed, 15);
    assert.deepEqual([off.hall!.withdrawn, resultNow(off, clock.at)], [true, { is: 'unsold', why: 'withdrawn' }]);
    const early = oneOf(feed, 5);
    assert.deepEqual([early.hall!.done !== null, early.hall!.withdrawn ?? false, resultNow(early, clock.at)], [true, false, null]);
    assert.equal(oneOf(feed, 1).hall!.withdrawn ?? false, false);
    // The hall goes past the second one, which is still in the sale: it comes after all the others.
    const later = look([3, 4, 6, ...rest, 2], { aside: [idOf(2)] });
    assert.deepEqual([later.run, runsOf(later.next)], [3, [4, 6, ...rest, 2]]);
    assert.equal(oneOf(feed, 2).hall!.withdrawn ?? false, false);
    look([4, 6, 2], { aside: [idOf(2)] });
    look([6, 2], { aside: [idOf(2)] });
    const back = look([2], { aside: [idOf(2)] });
    assert.deepEqual([back.run, back.id, runsOf(back.next)], [2, idOf(2), []]);
    assert.deepEqual(places(), ['past', 'now', 'past', 'past', 'past', 'past']);
    assert.equal(isBefore(back, carsOf(feed)), false, 'called back, not the first of a sale');
  } finally {
    halls.stop();
    store.close();
  }
});

test('a car whose turn was over is back in the list of its sale: it is to come again, after the others', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  const { feed, halls } = make();
  const look = (left: number[]) => {
    clock.at += 2 * MIN;
    const since = clock.at;
    keep(left, left[0] ?? null);
    feed.refresh();
    halls.gulf(hall(left, since));
    clock.at += 10_000;
    halls.gulf(hall(left, since));
    takeHalls(halls.now());
    return halls.now()[0]!;
  };
  /** Where it stands on its page, whether its turn is said to be over there, and where its link leads. */
  const told = (n: number) => {
    const c = oneOf(feed, n);
    return [placeOf(c), afterSale(c.hall!, clock.at), c.url];
  };
  try {
    look([1, 2, 3, 4, 5, 6]);
    look([2, 3, 4, 5, 6]);
    look([4, 5, 6]);
    const [first] = told(1);
    assert.deepEqual([(first as { is: string }).is, told(1)[1], told(1)[2]], ['past', 'past', LIST]);
    const back = look([4, 5, 6, 1]);
    assert.deepEqual([back.run, runsOf(back.next)], [4, [5, 6, 1]]);
    assert.deepEqual(told(1), [{ is: 'next', n: 3, run: 1 }, null, `${LIST}/${car(1).lot}`]);
    look([1]);
    assert.deepEqual(told(1), [{ is: 'now' }, null, `${LIST}/${car(1).lot}`]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the sale is over once its list has no car left; a restart takes the hall where it stands', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  let { feed, halls, log } = make();
  try {
    halls.gulf(hall([4, 5, 6], clock.at));
    clock.at += 10_000;
    halls.gulf(hall([4, 5, 6], clock.at - 10_000));
    halls.stop();
    clock.at += 20_000;
    ({ feed, halls, log } = make());
    assert.deepEqual(halls.now().map((h) => [h.house, h.run, h.lost]), [['gc', 4, true]], 'where it stood, until the first look a few seconds later');
    halls.gulf(hall([5, 6], clock.at));
    assert.deepEqual(halls.now().map((h) => [h.run, h.lost]), [[5, false]]);
    assert.ok(oneOf(feed, 4).hall!.up !== null, 'what was seen before is kept');
    clock.at += 3 * MIN;
    halls.gulf(hall([6], clock.at));
    clock.at += 3 * MIN;
    const gone = clock.at;
    clock.at += MIN;
    keep([], null);
    feed.refresh();
    halls.gulf(hall([], gone, { none: gone }));
    assert.ok(log.some((l) => /gc sale 7001 ended by its house/.test(l)), log.join('\n'));
    assert.ok(feed.snapshot().lots.every((l) => l.sale!.over && l.status !== 'open'), 'its cars are no longer for sale');
    // Said once: a list still empty changes nothing.
    const said = log.length;
    clock.at += MIN;
    halls.gulf(hall([], gone, { none: gone }));
    assert.equal(log.length, said);
    // An empty list before the sale, or once it is known to be over, says nothing either.
    const other = site(START - MIN);
    const early = other.make();
    early.halls.gulf(hall([], START - MIN, { none: START - MIN }));
    assert.ok(carsOf(early.feed).every((c) => c.hall!.over === null));
    early.halls.stop();
    other.store.close();
  } finally {
    halls.stop();
    store.close();
  }
});

test('minutes after its sale, its house offers again the cars it did not sell there: the site says what became of each one', async () => {
  const { store, clock, make, keep } = site(START + 60 * MIN);
  const { feed, halls } = make();
  /** Its house offers these cars now. */
  const offers = async (...ns: number[]) => {
    clock.at += 5 * MIN;
    await readOffered(store, { now: () => clock.at, ask: { offered: async () => new Set([1, ...ns.map(idOf)]), there: async () => false } });
    feed.refresh();
  };
  /** What the site says of each car, as its first answer has it, light and by columns. */
  const said = () =>
    unpack(JSON.parse(JSON.stringify(packed(feed.snapshot().lots))))
      .sort((a, b) => a.id - b.id)
      .map((l) => {
        const r = resultNow({ ...carFrom(l, ALONE) }, clock.at);
        return r && `${r.is} ${r.why}`;
      });
  try {
    halls.gulf(hall([5, 6], clock.at));
    keep([], null);
    feed.refresh();
    halls.gulf(hall([], clock.at, { none: clock.at }));
    assert.deepEqual(said(), [null, null, null, null, null, null]);
    await offers(1, 2, 4, 5);
    assert.deepEqual(said(), ['unlikely back', 'unlikely back', null, 'unlikely back', 'unlikely back', null]);
    await offers(1, 2, 4, 5);
    assert.deepEqual(said(), ['unlikely back', 'unlikely back', 'likely left', 'unlikely back', 'unlikely back', 'likely left']);
    const [sold, kept] = [oneOf(feed, 3), oneOf(feed, 4)];
    assert.deepEqual([sold.hall!.left, kept.hall!.left, kept.hall!.back], [sold.hall!.done, null, true], 'it left with its turn');
    // Sold after all, days later; the others were not.
    clock.at += 48 * 60 * MIN;
    await offers(1, 2, 4);
    assert.deepEqual(said()[4], 'likely left');
    clock.at += 48 * 60 * MIN;
    await offers(1, 2, 4);
    assert.deepEqual(said(), ['unsold kept', 'unsold kept', 'likely left', 'unsold kept', 'likely left', 'likely left']);
  } finally {
    halls.stop();
    store.close();
  }
});

test('its service silent for a while: the site stops saying which car is on the block, then goes on; a pause is no silence', () => {
  const { store, clock, make } = site(START + 30 * MIN);
  const { halls } = make();
  const wait = (ms: number, say?: () => void) => {
    for (const end = clock.at + ms; clock.at < end; ) {
      clock.at = Math.min(end, clock.at + 10_000);
      say?.();
      halls.check();
    }
  };
  try {
    const since = clock.at;
    halls.gulf(hall([3, 4, 5, 6], since));
    // The same car for a quarter of an hour, its house still asked every few seconds: the hall is at a stop, it is not lost.
    wait(15 * MIN, () => halls.gulf(hall([3, 4, 5, 6], since)));
    assert.deepEqual([halls.now()[0]!.lost, halls.now()[0]!.run], [false, 3]);
    assert.ok(stillSince(halls.now()[0]!) !== null, 'the site says that nothing moves');
    wait(NEWS_MS + 10_000);
    assert.equal(halls.now()[0]!.lost, true);
    halls.gulf(hall([5, 6], clock.at));
    assert.deepEqual([halls.now()[0]!.lost, halls.now()[0]!.run], [false, 5]);
  } finally {
    halls.stop();
    store.close();
  }
});

/** What the extension reads in its room, as it sends it: the car on the block by its place there, and those listed next by theirs. */
const block = (n: number, over: Record<string, unknown> = {}) => ({
  branch: null,
  lane: null,
  run: n,
  lot: null,
  name: 'TOYOTA CAMRY SE',
  year: 2019,
  photo: null,
  age: 1_000,
  bid: null,
  bidAge: 1_000,
  green: false,
  greenBid: null,
  next: RUNS.filter((x) => x > n).slice(0, 2),
  whole: false,
  pause: null,
  ...over,
});
/** A page of its room says that to the server; what the server answers of it. */
const says = (halls: Site['halls'], b: ReturnType<typeof block>, { page = 'one', room = String(SALE) }: { page?: string; room?: string } = {}) => {
  const said = blocksOf({ house: 'gc', page, room, blocks: [b] })!;
  return halls.report(said.house, said.blocks, said.page, said.room);
};
/** What the site says of the bids on a car of its hall: the last one, the light, and what became of it. */
const bidsOn = (feed: Site['feed'], halls: Site['halls'], n: number, at: number) => {
  takeHalls(halls.now());
  const c = oneOf(feed, n);
  const r = resultNow(c, at);
  return [c.hall!.bid, c.hall!.green, r && `${r.is} ${r.why}`];
};

test('somebody of the team is in its room: its bids, its light and what became of each car are told, and the cars to come by the list', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  const { feed, halls } = make();
  const wait = (ms: number) => void (clock.at += ms);
  /** The server looks at the list: the cars left there, the first since then. */
  const looks = (left: number[], since = clock.at) => {
    keep(left, left[0] ?? null);
    halls.gulf(hall(left, since));
  };
  const on = (n: number) => bidsOn(feed, halls, n, clock.at);
  const stands = () => {
    const [h] = halls.now();
    return [h!.run, blockId(h!), runsOf(h!.next), everyOf(h!)];
  };
  try {
    looks(RUNS);
    assert.deepEqual([stands()[0], halls.now()[0]!.every], [1, 10], 'every so many seconds, by its list');
    assert.deepEqual(on(1), [null, null, null]);
    // Its room says that nobody has bid yet: known now. The sale has not begun.
    wait(5_000);
    assert.deepEqual(says(halls, block(1)), [{ sale: SALE, lane: null }]);
    assert.deepEqual(stands(), [1, 'gc-7100001', [2, 3, 4, 5, 6], null], 'as it goes; the list has more cars to come than the room shows');
    assert.deepEqual(on(1), [null, false, null]);
    assert.equal(isBefore(halls.now()[0]!, carsOf(feed)), true);
    wait(20_000);
    says(halls, block(1, { age: 26_000, bid: 12_500, bidAge: 500 }));
    assert.deepEqual(on(1), [12_500, false, null]);
    assert.equal(isBefore(halls.now()[0]!, carsOf(feed)), false);
    // The list says nothing of the bids: looked at meanwhile, it takes none back.
    wait(5_000);
    looks(RUNS, clock.at - 60_000);
    assert.deepEqual([on(1), everyOf(halls.now()[0]!)], [[12_500, false, null], null]);

    // The second one comes up, while the list still has the first: that one is not to come again.
    wait(5_000);
    says(halls, block(2, { age: 500, bidAge: 500 }));
    assert.deepEqual(stands(), [2, 'gc-7100002', [3, 4, 5, 6], null]);
    looks(RUNS);
    assert.deepEqual(stands()[0], 2, 'the list lags behind');
    wait(10_000);
    looks([2, 3, 4, 5, 6]);
    says(halls, block(2, { age: 10_500, bidAge: 10_500 }));
    assert.deepEqual(on(1), [12_500, false, 'waiting seller'], 'its seller has yet to accept it');
    // Nobody bids on that one. The third is sold: the room says so, whatever its light was before.
    wait(20_000);
    says(halls, block(3, { age: 500, bid: 15_000, bidAge: 100 }));
    wait(15_000);
    says(halls, block(3, { age: 15_500, bid: 18_000, bidAge: 4_000, green: true, greenBid: 18_000 }));
    assert.deepEqual([on(2), on(3)], [[null, false, 'unsold noBid'], [18_000, true, null]]);
    // The fourth has no minimum: its light is green before any bid, and nobody bids.
    wait(5_000);
    says(halls, block(4, { age: 500, green: true }));
    wait(15_000);
    looks([4, 5, 6]);
    says(halls, block(5, { age: 500, bidAge: 500 }));
    wait(6_000);
    says(halls, block(5, { age: 6_500, bidAge: 6_500 }));
    assert.deepEqual([on(3), on(4)], [[18_000, true, 'sold light'], [null, true, 'unsold noBid']]);
    assert.deepEqual(placesOf(halls, feed), ['past', 'past', 'past', 'past', 'now', 'next']);
    // The first ones are offered again after the sale, by the list: that says more than the bid.
    takeHalls(halls.now());
    const c = oneOf(feed, 1);
    assert.equal(resultNow({ ...c, hall: { ...c.hall!, back: true } }, clock.at)!.why, 'back');
  } finally {
    halls.stop();
    store.close();
  }
});

test('nobody is in its room any more: the list says where the hall stands again, and the last bids nobody saw are not told', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  const { feed, halls } = make();
  const looks = (left: number[], since = clock.at) => {
    keep(left, left[0] ?? null);
    halls.gulf(hall(left, since));
  };
  const on = (n: number) => bidsOn(feed, halls, n, clock.at);
  /** The server looks every ten seconds. */
  const go = (ms: number, left: number[]) => {
    const since = clock.at;
    for (const end = clock.at + ms; clock.at < end; ) {
      clock.at += 10_000;
      looks(left, since);
    }
  };
  try {
    looks(RUNS);
    says(halls, block(1, { bid: 14_000 }));
    clock.at += 10_000;
    says(halls, block(2, { age: 500, bid: 12_500, bidAge: 200 }));
    clock.at += 10_000;
    looks([2, 3, 4, 5, 6]);
    says(halls, block(2, { age: 10_500, bid: 13_000, bidAge: 200 }));
    assert.deepEqual([on(1), on(2)], [[14_000, false, 'waiting seller'], [13_000, false, null]]);
    // The page is closed. Its last word holds for a while; then the bid on the car on the block is no longer the last one.
    go(30_000, [2, 3, 4, 5, 6]);
    assert.deepEqual([on(2), everyOf(halls.now()[0]!)], [[13_000, false, null], null]);
    go(60_000, [2, 3, 4, 5, 6]);
    assert.deepEqual([on(2), everyOf(halls.now()[0]!), halls.now()[0]!.lost], [[null, null, null], 10, false]);
    go(20_000, [3, 4, 5, 6]);
    assert.deepEqual([halls.now()[0]!.run, on(2), on(1)], [3, [null, null, null], [14_000, false, 'waiting seller']], 'what was seen to its end stays');

    // Somebody is there again, and leaves in the middle of a turn, that ends before the server takes the page as closed.
    says(halls, block(3, { age: 2_000, bid: 16_000, bidAge: 100 }));
    assert.deepEqual(on(3), [16_000, false, null]);
    clock.at += 50_000;
    looks([4, 5, 6]);
    assert.equal(halls.now()[0]!.run, 3, 'its page is still the one that counts');
    clock.at += 30_000;
    looks([4, 5, 6], clock.at - 30_000);
    clock.at += 10_000;
    looks([4, 5, 6], clock.at - 40_000);
    assert.deepEqual([halls.now()[0]!.run, on(3)], [4, [null, null, null]], 'nobody saw its last bids');
  } finally {
    halls.stop();
    store.close();
  }
});

test('a page of its room that has stopped, on a car long gone from the list, is no longer followed; nor does one keep a sale going that is over', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  const { feed, halls, log } = make();
  const looks = (left: number[], over: Partial<GcHall> = {}) => {
    keep(left, left[0] ?? null);
    halls.gulf(hall(left, clock.at, over));
  };
  const run = () => halls.now()[0]?.run;
  try {
    looks(RUNS);
    // It was open before the server first looked at the list, which is late.
    says(halls, block(2, { age: 9_000, bid: 12_500 }));
    assert.equal(run(), 2);
    // It goes on saying the same, every so often, while the hall has moved on.
    for (const left of [[3, 4, 5, 6], [3, 4, 5, 6]]) {
      clock.at += 25_000;
      looks(left);
      says(halls, block(2, { age: 26_000, bid: 12_500, bidAge: 26_000 }));
      assert.equal(run(), 2, 'the list may have gone on a little before the room');
    }
    clock.at += 25_000;
    looks([4, 5, 6]);
    assert.equal(run(), 4);
    says(halls, block(2, { age: 80_000, bid: 12_500, bidAge: 80_000 }));
    assert.equal(run(), 4);
    assert.deepEqual(bidsOn(feed, halls, 4, clock.at), [null, null, null]);

    clock.at += 25_000;
    looks([6]);
    says(halls, block(6, { bid: 13_000 }));
    assert.deepEqual(bidsOn(feed, halls, 6, clock.at), [13_000, false, null]);
    clock.at += 2 * MIN;
    looks([], { none: clock.at });
    feed.refresh();
    assert.equal(log.filter((l) => /ended by its house/.test(l)).length, 1);
    // The page stays on its last car, with the cars it listed then.
    for (let i = 0; i < 5; i += 1) {
      clock.at += 25_000;
      says(halls, block(6, { age: 150_000, bid: 13_000, bidAge: 150_000, next: [1, 2] }));
    }
    assert.ok(!log.some((l) => /goes on after/.test(l)), log.join('\n'));
    assert.ok(feed.snapshot().lots.every((l) => l.sale!.over));
  } finally {
    halls.stop();
    store.close();
  }
});

test('its room names a car by its place in the order alone: the list and its name tell which one it is', () => {
  const { store, clock, make } = site(START + 30 * MIN);
  const names = ['TOYOTA CAMRY', 'NISSAN PATROL', 'KIA RIO', 'KIA RIO', 'FORD FOCUS', 'HYUNDAI ACCENT'];
  const make_ = (n: number) => ({ make: names[n - 1]!.split(' ')[0]!, model: names[n - 1]!.split(' ')[1]! });
  store.keepGcCars(SALE, RUNS.map((n) => car(n, make_(n))), iso(clock.at), null);
  const { feed, halls } = make();
  /** The list, in the order the hall has: [run, car]. */
  let list: [run: number, n: number][] = RUNS.map((n) => [n, n]);
  let last: ReturnType<typeof block> | null = null;
  /** Two minutes on, the page saying the same again every so often, and the list looked at meanwhile: that car comes up. */
  const on = (n: number, name: string, over: Record<string, unknown> = {}) => {
    for (let i = 1; i <= 5; i += 1) {
      clock.at += 24_000;
      halls.gulf({ ...hall([], clock.at), left: list.map(([run, n]) => ({ id: idOf(n), lot: car(n).lot, run, name: names[n - 1]!, year: 2019 })) });
      if (last) says(halls, { ...last, age: last.age + i * 24_000, bidAge: last.bidAge + i * 24_000 });
    }
    says(halls, (last = block(n, { name, ...over })));
    const [h] = halls.now();
    return [h!.run, h!.id === null ? null : runsOf([h!.id])[0], runsOf(h!.next)];
  };
  try {
    assert.deepEqual(on(2, 'NISSAN PATROL LE V8', { next: [3, 4] }), [2, 2, [3, 4, 5, 6]], 'its name there begins as the list writes it; the first one has just left the block');
    // The last cars come up out of their order, as the room lists them. One that is in the list still, minutes after its turn, is to come again.
    list = [[1, 1], [3, 3], [4, 4], [5, 5], [6, 6]];
    assert.deepEqual(on(6, 'HYUNDAI ACCENT', { next: [4, 3] }), [6, 6, [4, 3, 1, 5]]);
    list = [[1, 1], [3, 3], [4, 4], [5, 5]];
    assert.deepEqual(on(4, 'KIA RIO', { next: [3] }), [4, 4, [3, 5, 1]]);
    // Two cars changed places in the list since the site read it.
    list = [[1, 1], [3, 5], [5, 3]];
    assert.deepEqual(on(3, 'FORD FOCUS TITANIUM', { next: [5] }), [3, 5, [3, 1]]);
    // The order has changed and the list does not say so yet: the only car of that name left is the one.
    list = [[1, 1], [5, 3]];
    assert.deepEqual(on(1, 'KIA RIO', { next: [] })[1], 3);
    // One the house added, and that the list does not have yet: a car the site does not have, never another one that has its place.
    const other = on(5, 'NISSAN MICRA SV', { next: [], bid: 9_000 });
    assert.deepEqual(other.slice(0, 2), [5, null]);
    const [h] = halls.now();
    assert.deepEqual([h!.make, h!.bid, bidsOn(feed, halls, 3, clock.at)[0]], ['Nissan', 9_000, null]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('what a page of its room sends counts for the one sale it names, and only for a sale of the site under way', () => {
  const { store, clock, make } = site(START + 30 * MIN);
  const { halls } = make();
  try {
    const said = (over: Record<string, unknown>) => blocksOf({ house: 'gc', page: 'one', room: String(SALE), blocks: [block(1)], ...over });
    assert.equal(said({})!.room, '7001');
    for (const room of [undefined, 7001, '', '0', '07001', '7001 ', '123456789', 'a1b2'.repeat(6)]) assert.equal(said({ room }), null, String(room));
    assert.equal(said({ blocks: [block(1), block(2)] }), null, 'two rooms on one page: nothing says which sale is which');
    assert.equal(said({ blocks: [], ended: 'all' }), null);
    halls.gulf(hall(RUNS, clock.at));
    assert.deepEqual(says(halls, block(3, { bid: 500 }), { room: '7002' }), [null], 'not a sale under way here');
    assert.deepEqual([halls.now().length, halls.now()[0]!.run], [1, 1]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a restart of the server, somebody in its room: the page takes the hall where it stands, before the first look at the list', () => {
  const { store, clock, make, keep } = site(START + 30 * MIN);
  let { feed, halls } = make();
  try {
    halls.gulf(hall([3, 4, 5, 6], clock.at));
    clock.at += 10_000;
    says(halls, block(3, { bid: 12_500 }));
    clock.at += 5_000;
    halls.stop();
    clock.at += 20_000;
    ({ feed, halls } = make());
    assert.deepEqual([halls.now()[0]!.lost, bidsOn(feed, halls, 3, clock.at)[0]], [true, 12_500]);
    says(halls, block(4, { age: 4_000, bid: 13_000, bidAge: 1_000 }));
    const [h] = halls.now();
    assert.deepEqual([h!.run, h!.id, h!.lost, runsOf(h!.next)], [4, idOf(4), false, [5, 6]]);
    clock.at += 10_000;
    keep([4, 5, 6], 4);
    halls.gulf(hall([4, 5, 6], clock.at - 12_000));
    assert.deepEqual([bidsOn(feed, halls, 4, clock.at), everyOf(halls.now()[0]!)], [[13_000, false, null], null]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the extension is told where its hall stands, for the alert of a car about to come up; one from before that house came is told nothing of it', () => {
  const { store, clock, make } = site(START + 30 * MIN, [1, 2, 3, 5, 6]);
  const { halls } = make();
  try {
    // From its hour on, for its room to open by itself: the server follows it, and does not know yet where it stands.
    const [first, ...others] = halls.ahead();
    assert.deepEqual([first!.house, first!.sale, first!.empty, first!.alone, first!.soon, runsOf(first!.left), others.length], ['gc', SALE, null, iso(clock.at), [], [1, 2, 3, 5, 6], 0]);
    halls.gulf(hall([3, 5, 6], clock.at));
    const [h, ...more] = halls.ahead();
    assert.deepEqual([h!.house, h!.sale, h!.lane, h!.empty, h!.alone !== undefined, runsOf(h!.left), more.length], ['gc', SALE, null, null, true, [5, 6], 0]);
    assert.deepEqual(h!.soon.map((x) => [x.n, x.run]), [[0, 3], [1, 5], [2, 6]], 'their own numbers, whatever is missing between them');
    says(halls, block(3, { next: [5] }));
    assert.equal(halls.ahead()[0]!.alone, undefined, 'somebody is there');
    // Nobody is there any more, and its lists have not been read for a while: nobody knows where it stands.
    clock.at += NEWS_MS + 10_000;
    halls.check();
    const [lost] = halls.ahead();
    assert.deepEqual([lost!.empty !== null, lost!.alone, runsOf(lost!.left)], [true, undefined, [5, 6]]);
    // Neither its cars, its sales nor its halls, for a version from before it came.
    assert.equal(HOUSES_PARAM, 'houses=7');
    assert.deepEqual([[...unknownHouses(`?${HOUSES_PARAM}`)], [...unknownHouses('?houses=6')], [...unknownHouses('?light=1')]], [[], ['gc'], ['cp', 'gc']]);
    const cars = ['ea', 'cp', 'gc'].map((house) => ({ house, repairs: null, resale: { notes: [] } })) as never[];
    const seen = (search: string) => {
      const to = siteFor(search);
      return to && [to.name, to.of(cars).map((l: { house: string }) => l.house).join(), to.halls(halls.now()).length];
    };
    assert.equal(seen(`?${REPAIRS_PARAM}&${HOUSES_PARAM}`), null, 'all of them');
    assert.deepEqual(seen(`?${REPAIRS_PARAM}&houses=6`), ['6-', 'ea,cp', 0]);
    assert.deepEqual(seen(`?${REPAIRS_PARAM}`), ['5-', 'ea', 0]);
    assert.deepEqual(seen(''), ['old-5-', 'ea', 0]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the sales it announces are told to the extension, for its reminder and for its room to open by itself; not one that is over, nor a try of its house', () => {
  const { store, clock, make } = site(START - 60 * MIN);
  const { feed, halls } = make();
  const later = 3 * 24 * 60 * MIN;
  const told = () => salesOf(JSON.parse(JSON.stringify(feed.hallSales()))).map((s) => [saleKey(s), s.at - START, s.cars, s.room]);
  try {
    store.keepGcSales([sale, { ...sale, id: 7002, startsAt: iso(START + later), total: 40 }, { ...sale, id: 7003, startsAt: iso(START + 10 * MIN), total: 4 }], iso(clock.at));
    feed.refresh();
    const next = ['gc-7002', later, 40, '7002'];
    assert.deepEqual([told(), halls.ahead()], [[['gc-7001', 0, 30, '7001'], next], []]);
    clock.at = START + 30 * MIN;
    halls.gulf(hall([6], clock.at));
    assert.deepEqual([told().length, halls.ahead().length], [2, 1], 'under way');
    clock.at += 4 * MIN;
    halls.gulf(hall([], clock.at - 2 * MIN, { none: clock.at - 2 * MIN }));
    assert.deepEqual([told(), halls.ahead()], [[next], []]);
  } finally {
    halls.stop();
    store.close();
  }
});

test("its cars' photos are asked for once, one by one, and kept at the site's shape; what is no photo is noted", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const asked: string[] = [];
    const none = () => null;
    const says: string[] = [];
    const open = () =>
      createPhotos(dir, () => [], (m) => says.push(m), async (url) => (asked.push(url), { status: 200, data: new TextEncoder().encode('%PDF-1.4 no photo') }), none, none, none, (id) => (id === idOf(1) ? photoAt(1) : null));
    const photos = open();
    const spot = photos.spotOfGc({ id: idOf(1), photo: photoAt(1) })!;
    assert.match(spot.sheet, /^photos\/lot\/gc-7100001-[0-9a-f]{10}\.jpg$/);
    assert.equal(photos.spotOfGc({ id: idOf(2), photo: null }), null);
    const name = spot.sheet.slice('photos/lot/'.length);
    assert.equal(await photos.get(name), null);
    assert.deepEqual([photos.stats().unread.gc, existsSync(join(dir, `${name}.none`)) && readFileSync(join(dir, `${name}.none`), 'utf8')], [1, 'another kind of file']);
    // Neither that one again, nor one of a car nobody knows.
    assert.equal(photos.spotOfGc({ id: idOf(1), photo: photoAt(1) }), null);
    assert.equal(await open().get(name), null);
    assert.equal(await photos.get('gc-7100009-0123456789.jpg'), null);
    assert.deepEqual([asked, says.length], [[photoAt(1)], 1]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the button leads into the room of the sale, whose number is always known; the search finds a car by its house and by its reference', () => {
  const room = 'https://www.gulfcarauction.com/auction-list?auction_id=7001';
  assert.equal(wayTo('gc', String(SALE), null), room);
  assert.deepEqual([wayTo('gc', null, null), isStraight('gc', null), isStraight('gc', String(SALE))], [GC_TODAY, false, true]);
  // What the button opens is what the extension knows as a room, and the sale it is of.
  assert.deepEqual([isGcRoom(room), gcSaleOf(room), gcRoomOf(`gc-${SALE}`), gcRoomOf('mh-7001'), gcRoomOf('gc-07001')], [true, SALE, String(SALE), null, null]);
  for (const url of [GC_ROOM, `${GC_ROOM}?auction_id=`, `${GC_ROOM}?auction_id=70a1`, `${GC_ROOM}?auction_id=0`]) assert.deepEqual([isGcRoom(url), gcSaleOf(url)], [true, null], url);
  for (const url of [GC_TODAY, `${GC_CARS}?auction_id=7001`, 'https://example.com/auction-list?auction_id=7001', null]) assert.deepEqual([isGcRoom(url), gcSaleOf(url)], [false, null], String(url));
  // The page of a car, by the house's reference; not the list of them all, nor another site.
  const lots = [`${GC_CARS}/TEST0000003`, 'https://gulfcarauction.com/all-vehicle/test0000003/', GC_CARS, `${GC_CARS}/TEST0000003/edit`, `${GC_CARS}/12`, 'https://example.com/all-vehicle/TEST0000003', null];
  assert.deepEqual(lots.map(gcLotOf), ['TEST0000003', 'TEST0000003', null, null, null, null, null]);
  assert.deepEqual([isGcUrl(GC_CARS), isGcUrl('https://gulfcarauction.com/'), isGcUrl('https://gulfcarauction.com.example.com/'), isGcUrl('http://')], [true, true, false, false]);
  // Its sign-in page, where the room sends who has no account open.
  assert.deepEqual([GC_SIGN_IN, `${GC_SIGN_IN}/`, `${GC_SIGN_IN}?back=true`].map(isGcSignIn), [true, true, true]);
  assert.deepEqual([room, `${GC_SIGN_IN}/reset`, GC_SIGN_IN.replace('gulfcarauction.com', 'example.com'), null].map(isGcSignIn), [false, false, false, false]);
  const { store, make } = site();
  const { feed, halls } = make();
  try {
    const one = oneOf(feed, 3);
    for (const q of ['gulf', 'gulf cars', 'gulf cars auction', 'GC', 'camry 2019', 'TEST0000003', 'test0000003', 'gulf n° 3']) assert.ok(found(one, q), q);
    for (const q of ['marhaba', 'TEST0000004', 'gulf n° 4']) assert.ok(!found(one, q), q);
    assert.deepEqual([one.id, one.house, one.num], ['gc-7100003', 'gc', 'TEST0000003']);
  } finally {
    halls.stop();
    store.close();
  }
});
