import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MhCar } from '../../collector/src/marhaba.ts';
import type { MhRoom } from '../../collector/src/mhrooms.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { createFeed } from '../src/feed.ts';
import { createHalls, type Block, type HallNow } from '../src/halls.ts';

// The halls of Marhaba nobody of the team is in, followed by its own page of its live rooms (halls.ts opened): each as long as nobody's
// browser says where it stands; which sales have not begun, though their hour has come; and which are over.

const START = Date.parse('2026-12-18T14:45:00.000Z');
const BEFORE = '2026-12-18T10:00:00.000Z';
const SEC = 1_000;
const MIN = 60 * SEC;
/** Made-up numbers of rooms. */
const A = 'a1b2'.repeat(6);
const B = 'c3d4'.repeat(6);

const car = (id: number, year: number, make: string, model: string, saleId = 1874): MhCar => ({
  id, permalink: `${year}-${make}-${model}-${id}`.toLowerCase(), url: `https://marhabaauctions.com/vehicles/${year}-${make}-${model}-${id}`.toLowerCase(), lot: String(90_000_000 + id), saleId,
  saleDay: '2026-12-18', saleTime: '18:45', year, make, model, engine: null, gearbox: 'Automatic', fuel: 'PETROL', drive: null, body: 'SUV', cylinders: '4', color: 'WHITE', interior: null, odometer: 50_000,
  unit: 'km', spec: 'GCC', damage: [], tags: ['RUN & DRIVE'], keys: true, testDrive: false, warranty: false, startBid: 12_000, step: 500, prebid: 0, buyerFee: false, status: 'Listed-Ready', sold: false, type: 1, photos: [],
});
const CARS: [string, string, number][] = [['NISSAN', 'ROGUE', 2016], ['TOYOTA', 'CAMRY', 2014], ['HONDA', 'CIVIC', 2019], ['KIA', 'RIO', 2020], ['FORD', 'EDGE', 2019], ['NISSAN', 'PATROL', 2021], ['NISSAN', 'SUNNY', 2018], ['KIA', 'SPORTAGE', 2020]];
/** A sale whose cars come up from run 14 on, one after another: `first`, `first` + 1… */
function saleOf(store: Store, id: number, first: number, { start = START, branch = null as string | null, total = 80 } = {}) {
  store.saveMhSale({ id, startsAt: new Date(start).toISOString(), endsAt: null, branch, total, runs: Object.fromEntries(CARS.map((_, i) => [String(first + i), { run: 14 + i, yard: null }])) }, BEFORE);
  CARS.forEach(([make, model, year], i) => store.saveMhCar(car(first + i, year, make, model, id), null, BEFORE));
}

/** A server over these sales, at that time after the first one began. */
function serverOf(fill: (store: Store) => void, after = 10 * MIN) {
  const store = openStore(':memory:');
  fill(store);
  const clock = { at: START + after };
  const make = () => {
    const feed = createFeed(store, () => null, () => new Date(clock.at).toISOString(), () => null);
    const log: string[] = [];
    const told: HallNow[][] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), now: () => clock.at });
    halls.subscribe((h) => told.push(h));
    return { feed, halls, log, told };
  };
  /** That long goes by, the halls looked at every ten seconds, as on the server. */
  const wait = (halls: { check(): void }, ms: number) => {
    for (const end = clock.at + ms; clock.at < end; ) {
      clock.at = Math.min(end, clock.at + 10 * SEC);
      halls.check();
    }
  };
  return { store, clock, make, wait };
}

/** What Marhaba's page shows of a room: the nth car of the sale on its block (0: the first one, at run 14). */
const room = (sale: number | null, n: number, first: number, over: Partial<MhRoom> = {}): MhRoom => {
  const [make, model, year] = CARS[n % CARS.length]!;
  return { room: sale === 1875 ? B : A, sale, place: null, run: 14 + n, car: first + n, name: `${make} ${model}`, year, bid: 12_000, green: false, paused: false, ...over };
};
/** What somebody's page in the room says of it. */
const block = (n: number, age = 0, over: Partial<Block> = {}): Block => {
  const [make, model, year] = CARS[n]!;
  return { branch: 'Sharjah Al Sajaa Branch', lane: null, run: 14 + n, lot: null, name: `${make} ${model}`, year, age, bid: 12_000, bidAge: age, next: [], whole: false, ...over };
};
const at = (h: HallNow[]) => h.map((x) => [x.sale, x.run, x.id, x.lost ? 'lost' : (x.every ?? 'at once')]);
const saleAt = (feed: ReturnType<typeof createFeed>, id: number) => feed.hallCars('mh').find((l) => l.id === id)!.sale!;

test('what a page of Marhaba shows is looked up on the site: its cars, and its sales to come or under way', () => {
  const { store, make } = serverOf((s) => {
    saleOf(s, 1874, 1);
    saleOf(s, 1875, 51);
  });
  try {
    const page = { cars: [1, 2, 51, 12345], sales: [1874, 1875, 1870] };
    const at = new Date(START).toISOString();
    assert.deepEqual(make().feed.marhabaOn(page), { on: 3, sales: [{ id: 1874, at, cars: 8, total: 80 }, { id: 1875, at, cars: 8, total: 80 }] });
    assert.deepEqual(make().feed.marhabaOn({ cars: [52], sales: [] }), { on: 1, sales: [] });
    // Marhaba has taken a sale off: the site has neither it nor its cars.
    store.saveMhOff(1875, BEFORE);
    assert.deepEqual(make().feed.marhabaOn(page), { on: 2, sales: [{ id: 1874, at, cars: 8, total: 80 }] });
  } finally {
    store.close();
  }
});

test('nobody in the room: the hall is followed by the page of its house, car by car, with their bids and the light', () => {
  const { store, clock, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { feed, halls, log, told } = make();
  try {
    assert.equal(halls.opened([room(1874, 0, 1)]), 10 * SEC, 'read again ten seconds later');
    assert.deepEqual(at(halls.now()), [[1874, 14, 1, 10]]);
    assert.deepEqual(halls.rooms(), { 'mh-1874': A }, 'and the way straight there is known');
    assert.equal(told.length, 1);
    assert.deepEqual(log, ['halls: the mh sale 1874 is followed by the page of its house, at run 14']);
    wait(halls, 10 * SEC);
    halls.opened([room(1874, 0, 1, { bid: 12_500, green: true })]);
    assert.deepEqual([saleAt(feed, 1).bid, saleAt(feed, 1).green, saleAt(feed, 1).done ?? null], [12_500, true, null]);
    wait(halls, 10 * SEC);
    halls.opened([room(1874, 1, 1, { bid: null })]);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
    wait(halls, 10 * SEC);
    assert.deepEqual([saleAt(feed, 1).bid, !!saleAt(feed, 1).done, saleAt(feed, 2).bid ?? null], [12_500, true, null], 'its turn is over, with the last bid seen on it');
    // For the alert, and the rooms that open by themselves: nobody is there, but where it stands is known.
    const [ahead] = halls.ahead();
    assert.deepEqual([ahead!.empty, ahead!.alone, ahead!.soon.slice(0, 3).map((c) => [c.id, c.n])], [null, new Date(START + 10 * MIN).toISOString(), [[2, 0], [3, 1], [4, 2]]]);
    // The page is no longer read: after a while, where the sale stands is not known any more.
    wait(halls, 2 * MIN);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 'lost']]);
    assert.equal(halls.ahead()[0]!.alone, undefined);
    assert.deepEqual(halls.opened([room(1874, 1, 1)]), 10 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
  } finally {
    halls.stop();
    store.close();
  }
  assert.equal(clock.at > START, true);
});

test('somebody in the room says it at once: the page of its house is read seldom, and takes over before the hall is lost', () => {
  const { store, clock, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { halls, told } = make();
  try {
    halls.opened([room(1874, 0, 1)]);
    wait(halls, 5 * SEC);
    halls.report('mh', [block(0, 8 * SEC, { bid: 12_500 })], 'a', A);
    assert.deepEqual(at(halls.now()), [[1874, 14, 1, 'at once']]);
    assert.equal(told.length, 2, 'the site hears that it is followed at once');
    assert.equal(halls.ahead()[0]!.alone, undefined);
    // What its house's page says, some seconds late, changes nothing then.
    assert.equal(halls.opened([room(1874, 0, 1)]), 60 * SEC);
    assert.deepEqual([at(halls.now()), halls.bids()['mh-1']?.bid], [[[1874, 14, 1, 'at once']], 12_500]);
    wait(halls, 30 * SEC);
    halls.report('mh', [block(1, 0)], 'a', A);
    wait(halls, 30 * SEC);
    // That page has said nothing for half a minute: its house's is read again as soon as it has for seventy seconds.
    assert.equal(halls.opened([room(1874, 1, 1)]), 40 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 'at once']]);
    wait(halls, 40 * SEC);
    assert.equal(halls.opened([room(1874, 2, 1)]), 10 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 16, 3, 10]], 'never lost meanwhile');
    assert.equal(told.flat().some((h) => h.lost), false);
    // Somebody is back.
    wait(halls, 5 * SEC);
    halls.report('mh', [block(2, 7 * SEC)], 'b', A);
    assert.deepEqual(at(halls.now()), [[1874, 16, 3, 'at once']]);
  } finally {
    halls.stop();
    store.close();
  }
  assert.equal(clock.at > START, true);
});

test('a page of a room that has stopped moving: the one of its house counts once it has been ahead for half a minute', () => {
  const { store, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { halls } = make();
  const stuck = (age: number) => halls.report('mh', [block(0, age)], 'a', A);
  try {
    stuck(0);
    wait(halls, 20 * SEC);
    stuck(20 * SEC);
    halls.opened([room(1874, 1, 1)]);
    assert.deepEqual(at(halls.now()), [[1874, 14, 1, 'at once']], 'it may only be a little behind');
    wait(halls, 30 * SEC);
    stuck(50 * SEC);
    halls.opened([room(1874, 1, 1)]);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
    // It still shows the car before: nothing changes. It moves again: it counts.
    wait(halls, 10 * SEC);
    stuck(60 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
    halls.report('mh', [block(2, 0)], 'a', A);
    assert.deepEqual(at(halls.now()), [[1874, 16, 3, 'at once']]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('two sales the same evening: each is followed for its own; one whose room is not open has not begun', () => {
  const { store, clock, make, wait } = serverOf((s) => {
    saleOf(s, 1874, 1, { branch: 'Sharjah Al Sajaa Branch' });
    saleOf(s, 1875, 51, { start: START + 60 * MIN });
  });
  const { halls, told, log } = make();
  try {
    halls.opened([room(1874, 0, 1)]);
    assert.deepEqual(halls.shut(), []);
    wait(halls, 50 * MIN - 90 * SEC);
    halls.opened([room(1874, 1, 1)]);
    assert.deepEqual(halls.shut(), ['mh-1875'], 'its hour comes, and its room is not there');
    wait(halls, 3 * MIN);
    told.length = 0;
    assert.equal(halls.opened([room(1874, 1, 1)]), 10 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
    // Nobody is missing in it.
    assert.deepEqual(halls.ahead().map((h) => [h.sale, h.empty, !!h.alone, h.left.length]), [[1874, null, true, 6], [1875, null, false, 8]]);
    wait(halls, 10 * SEC);
    // It opens, forty minutes late.
    clock.at += 40 * MIN;
    halls.opened([room(1874, 5, 1), room(1875, 0, 51)]);
    assert.deepEqual(halls.shut(), []);
    assert.deepEqual(at(halls.now()), [[1874, 19, 6, 10], [1875, 14, 51, 10]]);
    assert.deepEqual(halls.rooms(), { 'mh-1874': A, 'mh-1875': B });
    // Somebody's page of one says nothing of the other. Their cars have the same names and the same places here: the number of its room
    // tells which one it is.
    assert.deepEqual(halls.report('mh', [block(5, 0, { branch: null })], 'a'), [null]);
    assert.deepEqual(halls.report('mh', [block(5, 0, { branch: null })], 'a', A), [{ sale: 1874, lane: null }]);
    assert.equal(halls.opened([room(1874, 5, 1), room(1875, 1, 51)]), 10 * SEC);
    assert.deepEqual(at(halls.now()), [[1874, 19, 6, 'at once'], [1875, 15, 52, 10]]);
    assert.equal(log.filter((m) => m.includes('ended')).length, 0);
    // The page has not been read for a while: nothing is known of the rooms any more.
    wait(halls, 6 * MIN);
    assert.deepEqual([halls.shut(), halls.rooms()], [[], {}]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale its house has taken off leaves the site with its cars, and every page reads the sales again; it is back once its room opens', () => {
  const { store, clock, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { feed, halls } = make();
  const said: string[] = [];
  // Its room, open again, says a bid.
  feed.subscribe((e) => void (e.change.type === 'lots' || said.push(e.change.type)));
  const sales = () => feed.snapshot().marhaba?.sales.map((s) => s.id);
  try {
    halls.opened([]);
    wait(halls, 5 * MIN);
    assert.deepEqual([halls.shut(), sales(), feed.hallSales().map((s) => s.id)], [['mh-1874'], [1874], [1874]], 'its hour has come, and its room is not open');
    store.saveMhOff(1874, new Date(clock.at).toISOString());
    feed.refresh();
    halls.opened([]);
    halls.check();
    assert.deepEqual([halls.shut(), sales(), feed.hallSales(), feed.hallCars('mh')], [[], [], [], []]);
    assert.deepEqual(said, ['reload']);
    feed.refresh();
    assert.deepEqual(said, ['reload'], 'once');
    store.saveMhOff(1874, null);
    feed.refresh();
    halls.opened([room(1874, 0, 1)]);
    assert.deepEqual([at(halls.now()), halls.shut(), sales()], [[[1874, 14, 1, 10]], [], [1874]]);
    assert.deepEqual(said, ['reload', 'reload']);
    // One that is added, or put on another day, before any of its cars is known.
    store.saveMhSale({ id: 1901, startsAt: '2026-12-21T13:00:00.000Z', endsAt: null, branch: null, total: 120, runs: {} }, BEFORE);
    feed.refresh();
    store.saveMhSale({ id: 1901, startsAt: '2026-12-22T13:00:00.000Z', endsAt: null, branch: null, total: 121, runs: {} }, BEFORE);
    feed.refresh();
    store.saveMhSale({ id: 1901, startsAt: '2026-12-22T13:00:00.000Z', endsAt: null, branch: null, total: 125, runs: {} }, BEFORE);
    feed.refresh();
    assert.deepEqual([said.length, sales()], [4, [1874, 1901]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the room of a sale is no longer there: it is over; not at once, nor while somebody is in it, nor during a pause', () => {
  const { store, clock, make, wait } = serverOf((s) => {
    saleOf(s, 1874, 1);
    saleOf(s, 1875, 51);
  });
  const { feed, halls, log } = make();
  const last = () => log.at(-1);
  try {
    halls.opened([room(1874, 0, 1), room(1875, 0, 51)]);
    wait(halls, 10 * SEC);
    assert.equal(halls.opened([room(1875, 1, 51)]), 10 * SEC);
    wait(halls, 30 * SEC);
    halls.opened([room(1875, 1, 51)]);
    assert.deepEqual(at(halls.now()).map(([sale]) => sale), [1874, 1875], 'its page may only have left it out for a moment');
    wait(halls, 10 * SEC);
    halls.opened([room(1875, 1, 51)]);
    assert.deepEqual(at(halls.now()).map(([sale]) => sale), [1875]);
    assert.equal(last(), `halls: the mh sale 1874 ended by its house, whose page no longer has its room, last seen at ${new Date(START + 10 * MIN).toISOString()}`);
    assert.equal(saleAt(feed, 1).over, new Date(START + 10 * MIN).toISOString(), 'since it was last seen there');
    assert.deepEqual(halls.shut(), [], 'it has not to begin any more');
    // It was only gone for a while.
    wait(halls, 5 * MIN);
    halls.opened([room(1874, 0, 1), room(1875, 1, 51)]);
    assert.deepEqual(at(halls.now()), [[1874, 14, 1, 10], [1875, 15, 52, 10]]);
    assert.match(last()!, /the mh sale 1874 goes on after its room was gone, and is open again/);

    // Nobody's page is believed less than its house's: somebody is still in the other one.
    halls.report('mh', [block(1)], 'a', B);
    for (let i = 0; i < 6; i++) {
      wait(halls, 20 * SEC);
      halls.report('mh', [block(1, 20 * SEC * (i + 1))], 'a', B);
      halls.opened([room(1874, 0, 1)]);
    }
    assert.deepEqual(at(halls.now()).map(([sale]) => sale), [1874, 1875]);
    // The first one is paused, and its room closes meanwhile: it may open again later.
    halls.opened([room(1874, 0, 1, { paused: true }), room(1875, 1, 51)]);
    assert.deepEqual(halls.now()[0]!.pause, { prayer: false, until: null });
    for (let i = 0; i < 10; i++) {
      wait(halls, MIN);
      assert.equal(halls.opened([]), 20 * SEC, 'looked at again soon');
    }
    assert.equal(saleAt(feed, 1).over ?? null, null);
    wait(halls, MIN);
    halls.opened([]);
    assert.deepEqual(halls.now(), []);
    assert.equal(halls.opened([]), 60 * SEC);
  } finally {
    halls.stop();
    store.close();
  }
  assert.equal(clock.at > START, true);
});

test('a hall that has not moved for six minutes, its room still open: it is said since when, until it moves', () => {
  const { store, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { feed, halls, told } = make();
  const read = (times: number, over: Partial<MhRoom> = {}) => {
    for (let i = 0; i < times; i++) {
      wait(halls, 10 * SEC);
      halls.opened([room(1874, 0, 1, over)]);
    }
  };
  const still = () => halls.now()[0]!.still ?? null;
  const after = (ms: number) => new Date(START + 10 * MIN + ms).toISOString();
  try {
    halls.opened([room(1874, 0, 1)]);
    read(36);
    assert.deepEqual([at(halls.now()), still()], [[[1874, 14, 1, 10]], null]);
    told.length = 0;
    read(1);
    assert.deepEqual([at(halls.now()), still()], [[[1874, 14, 1, 10]], after(0)]);
    read(60);
    assert.deepEqual([told.length, at(halls.now()), still()], [1, [[1874, 14, 1, 10]], after(0)], 'said once');
    assert.deepEqual([halls.ahead()[0]!.empty, !!halls.ahead()[0]!.alone], [null, true], 'nobody is missing there');
    // A bid on that car: the site hears it with the car, and that the hall goes on.
    read(1, { bid: 12_500 });
    assert.deepEqual([told.length, still(), saleAt(feed, 1).bid], [2, null, 12_500]);
    read(36, { bid: 12_500 });
    assert.equal(still(), null);
    read(1, { bid: 12_500 });
    assert.equal(still(), after(98 * 10 * SEC));
    // Somebody opens the room meanwhile, then leaves it: the hall stands still all the same.
    halls.report('mh', [block(0, 0, { bid: 12_500 })], 'a', A);
    assert.deepEqual([at(halls.now()), still()], [[[1874, 14, 1, 'at once']], after(98 * 10 * SEC)]);
    read(7, { bid: 12_500 });
    assert.deepEqual([at(halls.now()), still()], [[[1874, 14, 1, 10]], after(98 * 10 * SEC)]);
    // Its light turns green: that is a move too.
    read(1, { bid: 12_500, green: true });
    assert.equal(still(), null);
    // A pause its house says is one; it is over: the hall has just moved.
    read(60, { bid: 12_500, paused: true });
    assert.deepEqual([at(halls.now()), halls.now()[0]!.pause, still()], [[[1874, 14, 1, 10]], { prayer: false, until: null }, null]);
    read(1, { bid: 12_500 });
    assert.deepEqual([halls.now()[0]!.pause, still()], [null, null]);
    // That page is no longer read: where the sale stands is not known any more, nor whether it goes.
    read(37, { bid: 12_500 });
    assert.notEqual(still(), null);
    wait(halls, 2 * MIN);
    assert.deepEqual([at(halls.now()), still()], [[[1874, 14, 1, 'lost']], null]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a hall that stands still, its room left open: its sale is over all the same after its last car, or once no car of it waits', () => {
  const { store, clock, make, wait } = serverOf((s) => {
    saleOf(s, 1874, 1, { total: 21 });
    saleOf(s, 1875, 51);
  });
  const { halls, log } = make();
  const read = (times: number, n = 7) => {
    for (let i = 0; i < times; i++) {
      wait(halls, 10 * SEC);
      halls.opened([room(1874, n, 1), room(1875, 1, 51)]);
    }
  };
  const ended = () => log.filter((m) => m.includes('ended'));
  try {
    halls.opened([room(1874, 7, 1), room(1875, 1, 51)]);
    // The other one is in the middle of its cars, but none of them waits, by the lists of its house: believed once nothing moves there.
    read(3);
    halls.turns(1875, 'over', new Date(clock.at).toISOString());
    read(33);
    assert.deepEqual([at(halls.now()), ended()], [[[1874, 21, 8, 10], [1875, 15, 52, 10]], []]);
    read(2);
    assert.match(ended().at(-1)!, /the mh sale 1875 ended by its lists/);
    // No car is to come after the one of the first sale: its room would be gone, had it closed. It has some minutes more.
    read(28);
    assert.deepEqual([at(halls.now()), halls.now()[0]!.still], [[[1874, 21, 8, 10]], new Date(START + 10 * MIN).toISOString()]);
    read(1);
    assert.deepEqual(halls.now(), []);
    assert.equal(ended().at(-1), `halls: the mh sale 1874 ended with its run 21, last seen at ${new Date(START + 16 * MIN).toISOString()}`);
    // The room stays open on its last car: the sale does not go on for that.
    read(30);
    assert.deepEqual(halls.now(), []);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a page that shows no room at all for a moment: no sale is over for that, unless it lasts', () => {
  const { store, make, wait } = serverOf((s) => {
    saleOf(s, 1874, 1);
    saleOf(s, 1875, 51);
  });
  const { halls, log } = make();
  const both = [room(1874, 0, 1), room(1875, 0, 51)];
  const ended = () => log.filter((m) => m.includes('ended')).length;
  try {
    halls.opened(both);
    for (let i = 0; i < 9; i++) {
      wait(halls, 20 * SEC);
      assert.equal(halls.opened([]), 20 * SEC, 'looked at again soon');
    }
    assert.deepEqual([halls.now().length, ended()], [2, 0]);
    // It works again, and shows one of them: the other one counts from now on.
    for (let i = 0; i < 2; i++) {
      wait(halls, 20 * SEC);
      halls.opened([both[1]!]);
    }
    assert.deepEqual([at(halls.now()).map(([sale]) => sale).sort(), ended()], [[1874, 1875], 0]);
    wait(halls, 20 * SEC);
    halls.opened([both[1]!]);
    assert.deepEqual([at(halls.now()).map(([sale]) => sale), ended()], [[1875], 1]);
    // None any more, for good.
    for (let i = 0; i < 10; i++) {
      wait(halls, 20 * SEC);
      halls.opened([]);
    }
    assert.deepEqual([halls.now(), ended()], [[], 2]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a car the site does not have, and a room whose sale the page does not name', () => {
  const { store, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const { halls } = make();
  const odd = { car: 999, name: 'TOYOTA CAMRY', year: 2015 };
  try {
    // Of no sale that is known here (one abroad, or one Marhaba has just added): nothing is said of it.
    halls.opened([room(1876, 0, 1)]);
    assert.deepEqual([halls.now(), halls.rooms(), halls.shut()], [[], {}, ['mh-1874']]);
    // It may be that of any: nothing says that this one is not open.
    halls.opened([{ ...room(null, 0, 1), run: null, car: null }]);
    assert.deepEqual([halls.now(), halls.shut()], [[], ['mh-1874']]);
    halls.opened([room(1874, 0, 1, { run: 30, ...odd })]);
    const [x] = halls.now();
    assert.deepEqual([x!.run, x!.id, x!.make, x!.model, x!.year, x!.bid, x!.every], [30, null, 'Toyota', 'Camry', 2015, 12_000, 10]);
    assert.doesNotMatch(JSON.stringify(halls.now()), /name/);
    // Its number was said once: the room is known by it from then on.
    wait(halls, 10 * SEC);
    halls.opened([room(null, 1, 1, { run: 31, ...odd, car: 998 })]);
    assert.deepEqual(at(halls.now()), [[1874, 31, null, 10]]);
    assert.deepEqual(halls.now()[0]!.gone?.map((g) => [g.run, g.model, g.bid]), [[30, 'Camry', 12_000]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the server starts again during a sale: it goes on by its page, or is over when its room is gone', () => {
  const { store, make, wait } = serverOf((s) => {
    saleOf(s, 1874, 1);
    saleOf(s, 1875, 51);
  });
  const first = make();
  first.halls.opened([room(1874, 0, 1), room(1875, 0, 51)]);
  wait(first.halls, 10 * SEC);
  first.halls.opened([room(1874, 1, 1), room(1875, 0, 51)]);
  wait(first.halls, 10 * SEC);
  first.halls.stop();
  const { halls, log } = make();
  try {
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 'lost'], [1875, 14, 51, 'lost']]);
    halls.opened([room(1874, 1, 1)]);
    assert.deepEqual(at(halls.now()).sort(), [[1874, 15, 2, 10], [1875, 14, 51, 'lost']]);
    wait(halls, 40 * SEC);
    halls.opened([room(1874, 1, 1)]);
    assert.deepEqual(at(halls.now()), [[1874, 15, 2, 10]]);
    assert.match(log.at(-1)!, /the mh sale 1875 ended by its house/);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a room open before its hour shows its first car, which waits: the hall goes from that hour on', () => {
  const { store, clock, make } = serverOf((s) => saleOf(s, 1874, 1), -3 * MIN);
  const { halls } = make();
  try {
    halls.opened([room(1874, 0, 1)]);
    assert.deepEqual([halls.now(), halls.rooms(), halls.shut()], [[], { 'mh-1874': A }, []]);
    clock.at = START + 5 * SEC;
    halls.opened([room(1874, 0, 1)]);
    assert.deepEqual([at(halls.now()), halls.now()[0]!.since], [[[1874, 14, 1, 10]], new Date(START).toISOString()]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the room itself says that its sale has ended, before its page of the open rooms does', () => {
  const { store, make, wait } = serverOf((s) => saleOf(s, 1874, 1), 90 * MIN);
  const { halls } = make();
  try {
    halls.opened([room(1874, 5, 1)]);
    wait(halls, 10 * SEC);
    // An old page that shows no sale at all is not believed against the page that shows one.
    assert.equal(halls.finished('mh', 'a', 'all'), 0);
    assert.deepEqual(at(halls.now()), [[1874, 19, 6, 10]]);
    assert.equal(halls.finished('mh', 'a', 'room', A), 1);
    assert.deepEqual(halls.now(), []);
    // Its house's page still shows it for a moment, as it was: the sale does not go on for that.
    wait(halls, 10 * SEC);
    halls.opened([room(1874, 5, 1)]);
    assert.deepEqual(halls.now(), []);
  } finally {
    halls.stop();
    store.close();
  }
});

/** Cars that stand in Oman, of a sale held there: the server knows them, the site has none. */
const FAR = [201, 202, 203, 204, 205, 206];
const abroad = (store: Store) => FAR.forEach((id, i) => store.saveMhCar({ ...car(id, CARS[i]![2], CARS[i]![0], CARS[i]![1], 1876), oman: true }, null, BEFORE));

test('a room that sells in Oman is never taken for a sale the site has: by its name, or by its cars', () => {
  const { store, clock, make } = serverOf((s) => {
    saleOf(s, 1874, 1);
    abroad(s);
  });
  const { halls, feed } = make();
  const says = (b: Block) => {
    clock.at += MIN;
    return halls.report('mh', [b], 'a')[0]?.sale ?? null;
  };
  try {
    // Where the only sale under way takes place is not known: any room might be its own.
    assert.equal(says(block(0, 0, { branch: 'Some Yard', next: FAR })), null, 'its cars stand there, whatever the name of the one on its block');
    assert.equal(says(block(0, 0, { branch: null, next: FAR.slice(0, 3) })), null);
    assert.equal(says(block(5, 0, { branch: 'Oman Branch', name: 'HONDA ACCORD', year: 2012 })), null, 'none is left after its last one');
    assert.equal(says(block(0, 0, { branch: 'Muscat, Oman' })), null);
    assert.deepEqual([halls.now(), feed.hallCars('mh').filter((l) => l.sale!.up || l.sale!.done)], [[], []]);
    // The room of that sale lists some that wait in Oman, among its own; then those alone are left.
    assert.equal(says(block(0, 0, { branch: 'Some Yard', next: [...FAR, 2, 3] })), 1874);
    assert.equal(says(block(6, 0, { branch: 'Some Yard', next: FAR })), 1874);
    assert.equal(says(block(7, 0, { branch: 'Some Yard', name: 'NISSAN SUNNY', next: FAR.slice(3) })), 1874);
    assert.deepEqual(halls.now().map((h) => [h.run, h.id, h.aside]), [[21, null, [22, 23, 24]]]);
    // Few cars tell nothing, nor do those nobody knows, nor a few among many.
    assert.equal(says(block(7, 0, { branch: 'Other Yard', name: 'HONDA ACCORD', run: 22, next: FAR.slice(4) })), 1874);
    assert.equal(says(block(7, 0, { branch: 'Other Yard', name: 'HONDA ACCORD', run: 23, next: [901, 902, 903, 904] })), 1874);
    assert.equal(says(block(7, 0, { branch: 'Other Yard', name: 'HONDA ACCORD', run: 24, next: [201, 202, 903, 904, 905] })), 1874);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a room of a sale the site does not have, by the page of its house: nothing it shows is said of another one', () => {
  const { store, clock, make } = serverOf((s) => saleOf(s, 1874, 1));
  const { halls } = make();
  const other = block(2, 0, { branch: null, name: 'HONDA ACCORD', year: 2012 });
  const says = (blocks: Block[], room?: string) => {
    clock.at += SEC;
    return halls.report('mh', blocks, 'a', room).map((h) => h?.sale ?? null);
  };
  try {
    halls.opened([room(1876, 2, 201, { room: B })]);
    assert.deepEqual(says([block(2, 0, { branch: null })], B), [null], 'the number of its room tells it, though one of the cars here has that name');
    assert.deepEqual(says([other]), [null], 'the sale here has no room open');
    // Its room may show another one, from which only that one could be read: its cars tell.
    assert.deepEqual(says([block(0, 0, { branch: null, next: [2, 3] })], B), [1874]);
    // Two rooms on one page, whose address has the number of one of them.
    assert.deepEqual(says([block(1, 0, { branch: null, next: [3, 4] }), other], B), [1874, null]);
    assert.deepEqual([store.hallRooms('mh').get(1874), halls.rooms()], [B, {}], 'as it was said when only one was read');
    halls.opened([room(1874, 1, 1), room(1876, 2, 201, { room: B })]);
    assert.deepEqual(says([block(1, 0, { branch: null, next: [3, 4] }), other], B), [1874, 1874], 'once its room is open, it may be that one');
    assert.deepEqual([store.hallRooms('mh').get(1874), halls.rooms()], [A, { 'mh-1874': A }]);
    // That page no longer shows it, does not say which sale it is of, or has not been read for a while: it may be any.
    for (const said of [[], [room(null, 2, 201, { room: B })]]) {
      halls.opened([room(1876, 2, 201, { room: B })]);
      assert.deepEqual([says([other], B), says([other])], [[null], [null]]);
      halls.opened(said);
      assert.deepEqual([says([other]), says([other], B)], [[1874], [1874]]);
    }
    halls.opened([room(1876, 2, 201, { room: B })]);
    assert.deepEqual(says([other], B), [null]);
    clock.at += 6 * MIN;
    assert.deepEqual([says([{ ...other, run: 17 }], B), says([{ ...other, run: 17 }])], [[1874], [1874]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('what was seen in the room of another sale before its house said so is forgotten', () => {
  const { store, clock, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const first = make();
  const placed = (feed: ReturnType<typeof createFeed>) => feed.hallCars('mh').map((l) => [l.id, l.sale!.run, l.sale!.given ?? null, !!l.sale!.done, l.status]);
  const asBefore = CARS.map((_, i) => [1 + i, 14 + i, null, false, 'open']);
  /** The hall of a sale its house has just added, far ahead, whose cars nobody knows. */
  const others = [16, 17, 26].map((run) => block(0, 0, { branch: null, run, name: 'HONDA ACCORD', year: 2012, lot: 900 + run, next: [run + 1, run + 2].map((n) => 900 + n) }));
  try {
    assert.deepEqual(placed(first.feed), asBefore);
    for (const b of others) {
      assert.deepEqual(first.halls.report('mh', [b], 'a', B), [{ sale: 1874, lane: null }]);
      wait(first.halls, 20 * SEC);
    }
    const past = [null, true];
    assert.deepEqual(placed(first.feed).map((x) => [x[2], x[3]]), [past, past, [16, false], [17, false], past, past, past, past]);
    assert.equal(store.hallRooms('mh').get(1874), B);
    wait(first.halls, 80 * SEC);
    assert.equal(first.halls.finished('mh', 'a', 'room', B), 1, 'over, for that room');
    assert.deepEqual([first.halls.now(), store.hallEnds('mh').size], [[], 1]);
    // The server may have started again since: it is all in the store.
    for (const { halls, feed, log } of [make(), first]) {
      halls.opened([room(1876, 3, 201, { room: B, run: 31 })]);
      assert.deepEqual([halls.now(), halls.rooms(), halls.shut()], [[], {}, ['mh-1874']]);
      assert.deepEqual([store.hallRooms('mh').size, store.hallEnds('mh').size], [0, 0]);
      assert.equal(log.filter((m) => m.includes('forgotten')).length, 1);
      if (halls === first.halls) assert.deepEqual(placed(feed), asBefore);
      halls.stop();
    }
    const again = make();
    assert.deepEqual(placed(again.feed), asBefore);
    again.halls.opened([room(1876, 3, 201, { room: B, run: 31 })]);
    assert.equal(again.log.length, 0);
    // Not what was seen in the sale's own room, even should its house give it another number.
    assert.deepEqual(again.halls.report('mh', [block(0, 0, { next: [2, 3] })], 'a', A), [{ sale: 1874, lane: null }]);
    wait(again.halls, 20 * SEC);
    clock.at += SEC;
    again.halls.opened([room(1877, 0, 1)]);
    assert.deepEqual(at(again.halls.now()), [[1874, 14, 1, 'at once']]);
    assert.equal(again.log.filter((m) => m.includes('forgotten')).length, 0);
    again.halls.stop();
  } finally {
    first.halls.stop();
    store.close();
  }
});

test('a sale that never had a room by the page of its house, while one the site does not have has one: what was seen of it is forgotten too', () => {
  const { store, clock, make, wait } = serverOf((s) => saleOf(s, 1874, 1));
  const lost = [room(1876, 3, 201, { room: B, run: 31 })];
  /** Seen by a reader's page of several rooms, which gives the number of none; one of another sale taken for this one, whose place is not known. */
  const far = [16, 17].map((run) => block(0, 0, { branch: null, run, name: 'HONDA ACCORD', year: 2012, lot: 900 + run, next: [run + 1, run + 2].map((n) => 900 + n) }));
  const seen = (h: ReturnType<typeof make>, blocks: Block[]) => {
    for (const b of blocks) {
      assert.deepEqual(h.halls.report('mh', [b], 'a'), [{ sale: 1874, lane: null }]);
      wait(h.halls, 10 * SEC);
    }
    wait(h.halls, 80 * SEC);
  };
  /** Its cars as they were before anyone saw them, or not. */
  const isNew = (h: ReturnType<typeof make>) => h.feed.hallCars('mh').every((l, i) => l.sale!.run === 14 + i && !l.sale!.done && !l.sale!.given && l.status === 'open');
  const says = (h: ReturnType<typeof make>) => h.log.flatMap((m) => /forgotten|ended/.exec(m)?.[0] ?? []);
  try {
    const first = make();
    seen(first, far);
    assert.deepEqual([store.hallRooms('mh').size, isNew(first)], [0, false]);
    // That page may lack a room for a moment: it is asked again soon, and believed when it says the same.
    assert.equal(first.halls.opened(lost), 20_000);
    wait(first.halls, 20 * SEC);
    first.halls.opened(lost);
    assert.deepEqual([says(first), first.halls.now().length, first.halls.shut()], [[], 1, []]);
    wait(first.halls, 20 * SEC);
    first.halls.opened(lost);
    assert.deepEqual([says(first), first.halls.now().length, first.halls.shut(), isNew(first)], [['forgotten'], 0, ['mh-1874'], true]);
    // Once is enough.
    wait(first.halls, MIN);
    first.halls.opened(lost);
    assert.deepEqual([says(first), first.halls.shut()], [['forgotten'], ['mh-1874']]);
    first.halls.stop();

    // Taken as over meanwhile, and known from the store alone.
    const second = make();
    seen(second, [far[1]!]);
    assert.equal(second.halls.finished('mh', 'a', 'all'), 1);
    second.halls.stop();
    const third = make();
    assert.deepEqual([store.hallEnds('mh').size, third.halls.now().length, isNew(third)], [1, 0, false]);
    for (let i = 0; i < 3; i++) {
      third.halls.opened(lost);
      wait(third.halls, 20 * SEC);
    }
    assert.deepEqual([says(third), store.hallEnds('mh').size, third.halls.shut(), isNew(third)], [['forgotten'], 0, ['mh-1874'], true]);
    third.halls.stop();
  } finally {
    store.close();
  }

  /** What becomes of a sale seen so, `before` that page says for a minute what it does. */
  const after = (blocks: Block[], before: (h: ReturnType<typeof make>) => void, page: MhRoom[], still?: Block) => {
    const site = serverOf((s) => {
      saleOf(s, 1874, 1);
      if (page.some((r) => r.sale === 1875)) saleOf(s, 1875, 51);
    });
    const h = site.make();
    try {
      for (const b of blocks) {
        h.halls.report('mh', [b], 'a');
        site.wait(h.halls, 10 * SEC);
      }
      site.wait(h.halls, 80 * SEC);
      before(h);
      for (let i = 0; i < 5; i++) {
        if (still) h.halls.report('mh', [{ ...still, age: i * 20 * SEC }], 'a');
        h.halls.opened(page);
        site.wait(h.halls, 20 * SEC);
      }
      return [says(h), h.halls.now().length];
    } finally {
      h.halls.stop();
      site.store.close();
    }
  };
  const nothing = () => {};
  assert.deepEqual(after(far, nothing, lost), [['forgotten'], 0]);
  assert.deepEqual(after([{ ...far[0]!, run: 10 }], nothing, lost), [['forgotten'], 0], 'before its first car');
  assert.deepEqual(after(far, (h) => h.halls.opened([room(1874, 0, 1)]), lost), [['ended'], 0], 'its own room was there before');
  assert.deepEqual(after([...far, block(4, 0, { branch: null })], nothing, lost), [['ended'], 0], 'one of its cars came up');
  assert.deepEqual(after(far, nothing, []), [[], 1], 'no room is open');
  assert.deepEqual(after([{ ...far[0]!, next: [7, 8] }], nothing, [room(1875, 0, 51)]), [['ended'], 1], 'the other one open is of a sale of the site');
  assert.deepEqual(after(far, nothing, [...lost, room(null, 3, 201)]), [[], 1], 'one open may be its own');
  assert.deepEqual(after(far, nothing, lost, { ...far[1]!, run: 18, next: [6, 7] }), [[], 1], 'a reader is in its room, which lists its cars');
});
