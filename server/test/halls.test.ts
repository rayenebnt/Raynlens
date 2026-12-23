import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AqCar } from '../../collector/src/alqaryah.ts';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { createFeed } from '../src/feed.ts';
import { blocksOf, createHalls, NEWS_MS, type Block, type HallNow } from '../src/halls.ts';

const BEFORE = '2026-12-18T10:00:00.000Z';
const START = Date.parse('2026-12-18T14:45:00.000Z');
const MIN = 60_000;

const car = (id: number, year: number, make: string, model: string, saleId = 1874): MhCar => ({
  id,
  permalink: `${year}-${make}-${model}-${id}`.toLowerCase(),
  url: `https://marhabaauctions.com/vehicles/${year}-${make}-${model}-${id}`.toLowerCase(),
  lot: String(90_000_000 + id),
  saleId,
  saleDay: '2026-12-18',
  saleTime: '18:45',
  year,
  make,
  model,
  engine: null,
  gearbox: 'Automatic',
  fuel: 'PETROL',
  drive: null,
  body: 'SUV',
  cylinders: '4',
  color: 'WHITE',
  interior: null,
  odometer: 50_000,
  unit: 'km',
  spec: 'GCC',
  damage: [],
  tags: ['RUN & DRIVE'],
  keys: true,
  testDrive: false,
  warranty: false,
  startBid: 12_000,
  step: 50,
  prebid: 0,
  buyerFee: false,
  status: 'Listed-Ready',
  sold: false,
  type: 1,
  photos: [],
});

/** A sale of cars whose places are known for the first two, and one whose are not. */
function saleOf(store: Store, id: number, cars: MhCar[], runs: Record<string, number>, branch = 'Sharjah Al Sajaa Branch', total = 80) {
  store.saveMhSale(
    { id, startsAt: new Date(START).toISOString(), endsAt: null, branch, total, runs: Object.fromEntries(Object.entries(runs).map(([k, run]) => [k, { run, yard: null }])) },
    BEFORE,
  );
  for (const c of cars) store.saveMhCar(c, null, BEFORE);
}

function hallOf(fill: (store: Store) => void, from = START + 10 * MIN) {
  const store = openStore(':memory:');
  fill(store);
  const clock = { at: from };
  const now = () => clock.at;
  const make = () => {
    const feed = createFeed(store, () => null, () => new Date(clock.at).toISOString());
    const log: string[] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), now });
    const told: HallNow[][] = [];
    halls.subscribe((h) => told.push(h));
    return { feed, halls, log, told };
  };
  return { store, clock, make };
}

const block = (run: number, name: string, year: number, age = 0, over: Partial<Block> = {}): Block => ({
  branch: 'Sharjah Al Sajaa Branch',
  lane: null,
  run,
  lot: null,
  name,
  year,
  age,
  next: [],
  whole: false,
  ...over,
});
const at = (h: HallNow[]) => h.map((x) => [x.sale, x.run, x.id, x.lost]);

const three = (store: Store) =>
  saleOf(store, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 14, '2': 15 });

test('what a room says is read with care', () => {
  assert.equal(blocksOf(null), null);
  assert.equal(blocksOf({ house: 'ea', blocks: [{ run: 1, age: 0 }] }), null, 'a house that sells online');
  assert.equal(blocksOf({ house: 'mh', blocks: [] }), null);
  assert.equal(blocksOf({ house: 'mh', blocks: Array(9).fill({ run: 1, age: 0 }) }), null);
  const said = blocksOf({
    house: 'mh',
    blocks: [
      { branch: ' Sharjah Al Sajaa Branch ', run: 14, name: 'NISSAN ROGUE', year: 2016, age: 1200, bid: 15_000, bidder: 'someone' },
      { run: '15', age: 0 },
      { run: 16, age: -1 },
      { run: 17, age: 0, year: 1200, name: 'x'.repeat(81), lot: 1.5, next: [12, 13, 12, 'x', -1, 14], whole: true },
      { run: 18, age: 0, next: [], whole: true },
      { branch: 'ACA - Ind 2', lane: 'lane-a', run: 19, lot: 900001, age: 0 },
    ],
  });
  assert.deepEqual(said, {
    house: 'mh',
    blocks: [
      { branch: 'Sharjah Al Sajaa Branch', lane: null, run: 14, lot: null, name: 'NISSAN ROGUE', year: 2016, age: 1200, next: [], whole: false },
      { branch: null, lane: null, run: 17, lot: null, name: null, year: null, age: 0, next: [12, 13, 14], whole: true },
      { branch: null, lane: null, run: 18, lot: null, name: null, year: null, age: 0, next: [], whole: false },
      { branch: 'ACA - Ind 2', lane: 'lane-a', run: 19, lot: 900001, name: null, year: null, age: 0, next: [], whole: false },
    ],
  });
});

test('the site follows the hall from one car to the next, as soon as the block changes', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told, log } = make();
  assert.deepEqual(halls.now(), [], 'nobody in the room yet');

  assert.equal(halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 40_000)]), 1);
  assert.deepEqual(at(told.at(-1)!), [[1874, 14, 1, false]]);
  assert.equal(told.at(-1)![0]!.since, new Date(clock.at - 40_000).toISOString(), 'on the block since before the room was opened');
  assert.equal(log.length, 1);

  // The same car, said again: nothing new for the site.
  clock.at += 25_000;
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 65_000)]);
  assert.equal(told.length, 1);

  // Sold or withdrawn: the next one, at once.
  clock.at += 30_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)]);
  assert.deepEqual(at(told.at(-1)!), [[1874, 15, 2, false]]);
  const rogue = feed.snapshot().lots.find((l) => l.id === 1);
  assert.deepEqual([rogue?.sale?.run, rogue?.sale?.up], [14, new Date(START + 10 * MIN - 40_000).toISOString()], 'its time on the block is kept');

  // A car whose place was not known: it is, once it came up.
  clock.at += 60_000;
  halls.report('mh', [block(16, 'HONDA CIVIC', 2019)]);
  assert.deepEqual(at(told.at(-1)!), [[1874, 16, 3, false]]);
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.sale?.run, null, 'not before it stayed on the block a little');
  clock.at += 6_000;
  halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 6_000)]);
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.sale?.run, 16);
  feed.refresh();
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.sale?.run, 16, 'and it stays so');
  halls.stop();
  store.close();
});

test('a car the site does not have, and a page that stopped moving', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016)]);
  clock.at += 60_000;
  halls.report('mh', [block(15, 'NISSAN PATROL SAFARI 0501234567', 2021)]);
  const now = told.at(-1)![0]!;
  assert.deepEqual([now.run, now.id, now.make, now.year], [15, null, 'Nissan', 2021], 'its make and year, never the text of the room');

  // Another reader's page is stuck on the car before: it does not pull the site back.
  clock.at += 20_000;
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 80_000)]);
  assert.equal(halls.now()[0]!.run, 15);
  // A page just opened, showing an old car for a moment, does not either; nor one that jumps far ahead.
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0)]);
  halls.report('mh', [block(60, 'KIA RIO', 2018, 1_000)]);
  assert.equal(halls.now()[0]!.run, 15);
  // Unless it lasts: the hall did go there.
  halls.report('mh', [block(60, 'KIA RIO', 2018, 11_000)]);
  assert.equal(halls.now()[0]!.run, 60);
  halls.stop();
  store.close();
});

test('many cars withdrawn at once: the hall skips them, and the site at the same moment', () => {
  const cars = Array.from({ length: 30 }, (_, i) => car(i + 1, 2016, 'NISSAN', `MODEL${i + 1}`));
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, cars, Object.fromEntries(cars.map((c) => [String(c.id), c.id])), undefined, 30));
  const { halls } = make();
  const after = (n: number) => cars.map((c) => c.id).filter((id) => id > n);
  halls.report('mh', [block(5, 'NISSAN MODEL5', 2016, 0, { next: after(5), whole: true })]);
  clock.at += 60_000;
  // Fifteen places further on at once, with other cars to come than those the room had: not taken before it lasts.
  halls.report('mh', [block(20, 'NISSAN MODEL20', 2016, 0, { next: [...after(20), 99], whole: true })]);
  assert.equal(halls.now()[0]!.run, 5);
  // The same with the cars that were to come after it, and no other: those between were withdrawn.
  halls.report('mh', [block(20, 'NISSAN MODEL20', 2016, 0, { next: after(20), whole: true })]);
  assert.deepEqual(at(halls.now()), [[1874, 20, 20, false]]);
  halls.stop();
  store.close();
});

test('with nobody in the room any more, where the sale stands is not known, and the site says so', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016)]);
  clock.at += NEWS_MS - 1_000;
  halls.check();
  assert.equal(told.length, 1);
  clock.at += 2_000;
  halls.check();
  assert.deepEqual(at(told.at(-1)!), [[1874, 14, 1, true]], 'the last car seen, and that it is not followed any more');

  // Someone opens the room again, much further.
  clock.at += 20 * MIN;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)]);
  assert.deepEqual(at(told.at(-1)!), [[1874, 15, 2, false]]);
  halls.stop();

  // The server starts again during the sale: where it stood, not followed until a room says it.
  clock.at += 10_000;
  const again = make();
  assert.deepEqual(at(again.halls.now()), [[1874, 14, 1, true]], 'the last car it had kept');
  again.halls.stop();

  // Once the sale is surely over, nothing is said of it.
  clock.at = START + 11 * 60 * MIN;
  again.halls.check();
  assert.deepEqual(again.told.at(-1), []);
  assert.equal(again.halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)]), 0, 'and no room can bring it back');
  store.close();
});

test('two sales at once: each room is followed for its own', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    saleOf(s, 1875, [car(11, 2016, 'NISSAN', 'ROGUE', 1875), car(12, 2020, 'KIA', 'RIO', 1875)], { '11': 2, '12': 3 }, 'Ajman Branch');
  });
  const { halls } = make();
  // The same name in both sales: its run number tells which.
  halls.report('mh', [block(2, 'NISSAN ROGUE', 2016, 0, { branch: 'Ajman Branch' })]);
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016)]);
  assert.deepEqual(at(halls.now()), [
    [1875, 2, 11, false],
    [1874, 14, 1, false],
  ]);
  // Cars the site does not have: by the branch of their room.
  clock.at += 60_000;
  halls.report('mh', [block(15, 'FORD FOCUS', 2012), block(3, 'FORD FOCUS', 2012, 0, { branch: 'Ajman Branch' })]);
  assert.deepEqual(
    halls.now().map((x) => [x.sale, x.run, x.id]),
    [
      [1875, 3, null],
      [1874, 15, null],
    ],
  );
  halls.stop();
  store.close();
});

test('the cars the room lists next: their order for everyone, the sale it is, and which of two cars alike came up', () => {
  const { store, clock, make } = hallOf((s) => {
    // Two cars alike in the sale, their places not known; and another sale at the same time.
    saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2018, 'NISSAN', 'ALTIMA'), car(3, 2018, 'NISSAN', 'ALTIMA')], { '1': 14 });
    saleOf(s, 1875, [car(11, 2020, 'KIA', 'RIO', 1875)], {});
  });
  const { halls, told, feed } = make();
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { branch: null, next: [77, 3, 2] })]);
  assert.deepEqual(told.at(-1)![0]!.next, [77, 3, 2]);
  // The first car is withdrawn before it comes up: it leaves the list.
  clock.at += 20_000;
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 20_000, { branch: null, next: [3, 2] })]);
  assert.deepEqual(told.map((h) => h[0]!.next), [[77, 3, 2], [3, 2]]);
  // Of the two Altimas, the one that was next.
  clock.at += 60_000;
  halls.report('mh', [block(15, 'NISSAN ALTIMA', 2018, 0, { branch: null, next: [2] })]);
  assert.deepEqual(at(halls.now()), [[1874, 15, 3, false]]);
  clock.at += 6_000;
  halls.report('mh', [block(15, 'NISSAN ALTIMA', 2018, 6_000, { branch: null, next: [2] })]);
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.sale?.run, 15);
  // A car the site does not have, in a room of no known branch, with two sales at once: the list says which sale.
  clock.at += 60_000;
  halls.report('mh', [block(16, 'FORD FOCUS', 2012, 0, { branch: null, next: [2, 78] })]);
  assert.deepEqual(at(halls.now()), [[1874, 16, null, false]]);
  // The last car: nothing after it.
  clock.at += 60_000;
  halls.report('mh', [block(17, 'NISSAN ALTIMA', 2018, 0, { branch: 'Sharjah Al Sajaa Branch' })]);
  assert.deepEqual(at(halls.now()), [[1874, 17, 2, false]]);
  halls.stop();
  store.close();
});

test('a car whose turn is over is no longer offered: the hall went on, or the room no longer lists it', () => {
  const { store, clock, make } = hallOf((s) =>
    saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC'), car(4, 2020, 'KIA', 'RIO'), car(5, 2012, 'FORD', 'FOCUS')], { '1': 14 }, undefined, 18),
  );
  const { halls, feed } = make();
  const done = () => Object.fromEntries(feed.snapshot().lots.map((l) => [l.id, l.sale?.done ? (Date.parse(l.sale.done) - START) / 1000 : null]));
  const T = (clock.at - START) / 1000;

  // The room was opened on the second car of the sale: the first one is not listed any more. Nothing is said before the car on
  // the block has settled there.
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 3, 4], whole: true })]);
  assert.deepEqual(done(), { 1: null, 2: null, 3: null, 4: null, 5: null });
  clock.at += 5_000;
  halls.check();
  assert.deepEqual(done(), { 1: null, 2: null, 3: null, 4: null, 5: T + 5 });

  // Withdrawn while another car is on the block: the Civic leaves the list.
  clock.at += 15_000;
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 20_000, { next: [2, 4], whole: true })]);
  assert.deepEqual(done(), { 1: null, 2: null, 3: T + 20, 4: null, 5: T + 5 });

  // The next car: the one before it is over since then.
  clock.at += 40_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [4], whole: true })]);
  clock.at += 8_000;
  halls.check();
  assert.deepEqual(done(), { 1: T + 60, 2: null, 3: T + 20, 4: null, 5: T + 5 });

  // The house puts a car back in the list: it is for sale again. The server started again meanwhile knows it all.
  halls.stop();
  const again = make();
  const after = () => Object.fromEntries(again.feed.snapshot().lots.map((l) => [l.id, !!l.sale?.done]));
  assert.deepEqual(after(), { 1: true, 2: false, 3: true, 4: false, 5: true });
  assert.deepEqual(at(again.halls.now()), [[1874, 15, 2, true]]);
  again.halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 10_000, { next: [4, 1], whole: true })]);
  assert.deepEqual(after(), { 1: false, 2: false, 3: true, 4: false, 5: true });
  again.halls.stop();
  store.close();
});

test('a list that does not hold every car to come says nothing of the others', () => {
  const cars = Array.from({ length: 30 }, (_, i) => car(i + 1, 2016, 'NISSAN', `MODEL${i + 1}`));
  const runs = Object.fromEntries(cars.map((c) => [String(c.id), c.id]));
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, cars, runs, undefined, 30));
  const { halls, feed } = make();
  const over = () => feed.snapshot().lots.filter((l) => l.sale?.done).map((l) => l.id).sort((a, b) => a - b);
  // Three cars listed of the twenty to come, whatever the room says of them: only the places well before the block are over.
  halls.report('mh', [block(10, 'NISSAN MODEL10', 2016, 6_000, { next: [11, 12, 13], whole: true })]);
  assert.deepEqual(over(), [1, 2, 3, 4, 5, 6]);
  // The same three, the room saying nothing.
  clock.at += 60_000;
  halls.report('mh', [block(11, 'NISSAN MODEL11', 2016, 6_000, { next: [12, 13, 14] })]);
  assert.deepEqual(over(), [1, 2, 3, 4, 5, 6, 7, 10]);
  halls.stop();
  store.close();
});

/** A car of Al Qaryah, in the sale of that evening. */
const aqCar = (lot: number, run: number | null, name: [make: string, model: string, year: number] = ['JEEP', 'Cherokee', 2021]): AqCar => ({
  lot,
  run,
  sale: { at: '2026-12-18T14:45:00.000Z', place: 'ACA - Ind 2', own: true },
  year: name[2],
  make: name[0],
  model: name[1],
  odometer: 40_000,
  unit: 'km',
  fuel: null,
  body: 'SUV',
  gearbox: null,
  color: null,
  keys: null,
  damage: null,
  state: [],
  start: null,
  prebid: null,
  photos: 0,
  photo: null,
  url: null,
});
/** Its room: the place, a lane, the car's lot number; no list of the cars to come. */
const aqBlock = (run: number, lot: number | null, name = 'Jeep Cherokee', year = 2021, over: Partial<Block> = {}) =>
  block(run, name, year, 0, { branch: 'ACA - Ind 2', lane: 'lane-a', lot, ...over });

test('Al Qaryah’s hall, whose room gives the car’s own number', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars([aqCar(900001, 5), aqCar(900002, 6), aqCar(900003, 7), aqCar(900004, 12)], BEFORE));
  const { halls, feed } = make();
  const where = () => halls.now().map((x) => [x.house, x.run, x.id, x.next]);
  assert.equal(halls.report('aq', [aqBlock(5, 900001)]), 1);
  assert.deepEqual(where(), [['aq', 5, 900001, []]]);
  // Sold or left aside, whichever: the room is at the next car, and so is the site. Three cars of the same name do not matter.
  clock.at += MIN;
  assert.equal(halls.report('aq', [aqBlock(6, 900002)]), 1);
  assert.deepEqual(where(), [['aq', 6, 900002, []]]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(feed.snapshot().lots.filter((l) => l.sale?.done).map((l) => l.id), [900001]);
  // The place of a car had changed since its card was read: its own number says which one it is.
  clock.at += MIN;
  halls.report('aq', [aqBlock(8, 900003)]);
  assert.deepEqual(where(), [['aq', 8, 900003, []]]);
  // A car the site does not have, then the last one.
  clock.at += MIN;
  assert.equal(halls.report('aq', [aqBlock(9, 900077, 'Ford Edge', 2019)]), 1);
  assert.deepEqual(where(), [['aq', 9, null, []]]);
  clock.at += MIN;
  halls.report('aq', [aqBlock(12, 900004)]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(where(), [['aq', 12, 900004, []]]);
  assert.deepEqual(feed.snapshot().lots.filter((l) => l.sale?.done).map((l) => l.id).sort(), [900001, 900002, 900003]);
  halls.stop();
  store.close();
});

test('a lot number that is still that of the car before', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars([aqCar(900001, 5), aqCar(900002, 6, ['FORD', 'Edge', 2019])], BEFORE));
  const { halls } = make();
  halls.report('aq', [aqBlock(5, 900001)]);
  clock.at += MIN;
  halls.report('aq', [aqBlock(6, 900001, 'Ford Edge', 2019)]);
  assert.deepEqual(at(halls.now()), [[20261218, 6, 900002, false]]);
  // The next one is not on the site: not taken for the one before.
  clock.at += MIN;
  halls.report('aq', [aqBlock(7, 900002, 'Kia Sportage', 2020)]);
  assert.deepEqual(at(halls.now()), [[20261218, 7, null, false]]);
  halls.stop();
  store.close();
});

test('a sale in two lanes at once: one is followed', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars([aqCar(900001, 5), aqCar(900002, 6), aqCar(900011, 5, ['FORD', 'Edge', 2019])], BEFORE));
  const { halls } = make();
  halls.report('aq', [aqBlock(5, 900001), aqBlock(5, 900011, 'Ford Edge', 2019, { lane: 'lane-b' })]);
  assert.deepEqual(at(halls.now()), [[20261218, 5, 900001, false]]);
  clock.at += MIN;
  halls.report('aq', [aqBlock(9, 900011, 'Ford Edge', 2019, { lane: 'lane-b' }), aqBlock(6, 900002)]);
  assert.deepEqual(at(halls.now()), [[20261218, 6, 900002, false]]);
  // Nobody in the first lane any more: the other one is taken.
  clock.at += NEWS_MS + 1_000;
  halls.check();
  halls.report('aq', [aqBlock(9, 900011, 'Ford Edge', 2019, { lane: 'lane-b' })]);
  assert.deepEqual(at(halls.now()), [[20261218, 9, 900011, false]]);
  halls.stop();
  store.close();
});
