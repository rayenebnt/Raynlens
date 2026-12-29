// Gulf Cars Auction on the server: its hall followed by the cars its lists still show, without anybody in its room, and what the site is told of
// it; its photos; what an older version of the extension gets of all that. The cars and the sales are made up.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readOffered, type GcCar, type GcHall, type GcSale } from '../../collector/src/gulf.ts';
import { gcPhotoName } from '../../collector/src/sheets.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { afterSale, carFrom, carOf } from '../../prototype/src/lib/car.ts';
import { isBefore, placeOf, resultNow, stillSince, takeHalls } from '../../prototype/src/lib/hall-now.ts';
import { GC_TODAY, isStraight, wayTo } from '../../prototype/src/extension/way.ts';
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
const sale: GcSale = { id: SALE, startsAt: iso(START), branch: 'Al Sajaa, Sharjah', total: RUNS.length };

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

test('nobody sends its halls, and the extension is not told of them: it does not know that house', () => {
  const { store, clock, make } = site(START + 30 * MIN);
  const { halls } = make();
  try {
    halls.gulf(hall([3, 4, 5, 6], clock.at));
    assert.deepEqual(halls.ahead(), []);
    const block = { branch: null, lane: null, run: 1, lot: idOf(1), name: 'TOYOTA CAMRY', year: 2019, age: 0, bid: 500, bidAge: 0, next: [], whole: false };
    assert.equal(blocksOf(JSON.stringify({ house: 'gc', page: 'a', blocks: [block] })), null);
    // Nor its cars, its sales and its halls, to a version from before it came.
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

test("its cars' photos are asked for once, one by one, and kept at the site's shape; what is no photo is noted", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const asked: string[] = [];
    const none = () => null;
    const says: string[] = [];
    const open = () =>
      createPhotos(dir, none, (m) => says.push(m), async (url) => (asked.push(url), { status: 200, data: new TextEncoder().encode('%PDF-1.4 no photo') }), none, none, none, (id) => (id === idOf(1) ? photoAt(1) : null));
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
  assert.equal(wayTo('gc', String(SALE), null), 'https://www.gulfcarauction.com/auction-list?auction_id=7001');
  assert.deepEqual([wayTo('gc', null, null), isStraight('gc', null), isStraight('gc', String(SALE))], [GC_TODAY, false, true]);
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
