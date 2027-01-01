import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aqPhotoIn, type AqCar } from '../../collector/src/alqaryah.ts';
import { mhInRoom, mhPhotoIn, type MhCar } from '../../collector/src/marhaba.ts';
import { aqPhotoName, mhPhotoName } from '../../collector/src/sheets.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { ALONE, createFeed } from '../src/feed.ts';
import { endTeller, hallTeller, lightKeeper } from '../../prototype/src/extension/hall.ts';
import { countdownIn, isMhPhoto, isPrayer, pauseEnd, photoToTell, type Pause, type Room } from '../../prototype/src/extension/room.ts';
import { cameUp, inLane, laneIn, lanesOf, type Lane } from '../../prototype/src/lib/block.ts';
import { carOf } from '../../prototype/src/lib/car.ts';
import { hallNow, isAside, isBefore, lanesNow, placeOf, takeHalls } from '../../prototype/src/lib/hall-now.ts';
import { blocksOf, createHalls, ENDED_MS, NEWS_MS, type Block, type HallNow, type HallOther } from '../src/halls.ts';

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
  step: 500,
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

/** Where the site finds a photo, by the name it is kept under, and the one a room shows, as photos.ts says them. */
const spotAt = (name: string) => ({ sheet: `photos/lot/${name}`, x: 0, y: 0 });
const photoOf = (house: 'mh' | 'aq', url: string) => {
  const image = house === 'mh' ? mhPhotoIn(url) : aqPhotoIn(url);
  return image === null ? null : spotAt(house === 'mh' ? mhPhotoName(0, image) : aqPhotoName(0, image));
};

function hallOf(fill: (store: Store) => void, from = START + 10 * MIN) {
  const store = openStore(':memory:');
  fill(store);
  const clock = { at: from };
  const now = () => clock.at;
  const make = (lacks?: (house: string, sale: number, cars: number[]) => void) => {
    const feed = createFeed(
      store,
      () => null,
      () => new Date(clock.at).toISOString(),
      (c) => (c.photos[0] ? spotAt(mhPhotoName(c.id, c.photos[0])) : null),
      undefined,
      (c) => (c.photo ? spotAt(aqPhotoName(c.lot, c.photo)) : null),
    );
    const log: string[] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), lacks, photoOf, now });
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
  bid: null,
  bidAge: age,
  next: [],
  whole: false,
  ...over,
});
const at = (h: HallNow[]) => h.map((x) => [x.sale, x.run, x.id, x.lost]);
/** Nobody says anything for that long: the halls are looked at every ten seconds all along, as on the server. */
const quiet = (clock: { at: number }, halls: { check(): void }, ms: number) => {
  for (const end = clock.at + ms; clock.at < end; ) {
    clock.at = Math.min(end, clock.at + 10_000);
    halls.check();
  }
};

const three = (store: Store) =>
  saleOf(store, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 14, '2': 15 });

test('the cars a room shows and the site lacks are told, unless it shows mostly those of another sale', () => {
  const { store, clock, make } = hallOf(three);
  const lacked: unknown[] = [];
  const { halls } = make((...x) => lacked.push(x));
  const say = (run: number, name: string, year: number, next: number[], after = 0) => {
    clock.at += after;
    halls.report('mh', [block(run, name, year, 0, { next, whole: true })], 'a');
    return lacked.splice(0);
  };
  try {
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3]), [], 'all there');
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3, 91], 1000), [['mh', 1874, [91]]]);
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3, 91], 30_000), [], 'told a moment ago');
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3, 91], 30_000), [['mh', 1874, [91]]], 'a minute later, still not there');
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3, 91, 92], 1000), [['mh', 1874, [91, 92]]], 'one more');
    assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, [2, 3, 91, 92, 93], 1000), [], 'mostly cars of no sale it has: perhaps another one');
    // The car on the block, by its place in the list before.
    assert.deepEqual(say(15, 'TOYOTA CAMRY', 2014, [91, 3], 20_000), [['mh', 1874, [91]]]);
    assert.deepEqual(say(16, 'KIA RIO', 2020, [3], 60_000), [['mh', 1874, [91]]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a car the room shows, known in another sale, joins the sale at once, and is followed as it comes up', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    s.saveMhSale({ id: 1875, startsAt: '2026-12-20T14:45:00.000Z', endsAt: null, branch: null, total: 40, runs: {} }, BEFORE);
    s.saveMhCar({ ...car(4, 2020, 'KIA', 'RIO', 1875), saleDay: '2026-12-20' }, null, BEFORE);
  });
  const { feed, halls } = make((_, sale, cars) => {
    if (mhInRoom(store, sale, cars, new Date(clock.at).toISOString()).filed) feed.refresh();
  });
  const sales = () => feed.hallCars('mh').map((l) => [l.id, l.sale?.id]);
  try {
    assert.deepEqual(sales(), [[1, 1874], [2, 1874], [3, 1874], [4, 1875]]);
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 3, 4], whole: true })], 'a');
    assert.deepEqual(sales(), [[1, 1874], [2, 1874], [3, 1874], [4, 1874]]);
    for (const [run, name, year, next] of [[15, 'TOYOTA CAMRY', 2014, [3, 4]], [16, 'HONDA CIVIC', 2019, [4]], [17, 'KIA RIO', 2020, []]] as const) {
      clock.at += 60_000;
      halls.report('mh', [block(run, name, year, 0, { next: [...next], whole: true })], 'a');
    }
    assert.deepEqual(at(halls.now()), [[1874, 17, 4, false]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('what a room says is read with care', () => {
  assert.equal(blocksOf(null), null);
  assert.equal(blocksOf({ house: 'ea', blocks: [{ run: 1, age: 0 }] }), null, 'a house that sells online');
  assert.equal(blocksOf({ house: 'mh', blocks: [] }), null);
  assert.equal(blocksOf({ house: 'mh', blocks: Array(9).fill({ run: 1, age: 0 }) }), null);
  const said = blocksOf({
    house: 'mh',
    page: 'k3x9ab',
    blocks: [
      { branch: ' Sharjah Al Sajaa Branch ', run: 14, name: 'NISSAN ROGUE', year: 2016, age: 1200, bid: 15_000, bidAge: 300, bidder: 'someone', mine: 14_000 },
      { run: '15', age: 0 },
      { run: 16, age: -1 },
      { run: 17, age: 0, year: 1200, name: 'x'.repeat(81), lot: 1.5, next: [12, 13, 12, 'x', -1, 14], whole: true, bid: '15000', bidAge: 0 },
      { run: 18, age: 500, next: [], whole: true, bid: 0 },
      { branch: 'ACA - Ind 2', lane: 'lane-a', run: 19, lot: 900001, age: 700, bid: 21_000, bidAge: 90_000 },
    ],
  });
  const paused = (pause: unknown) => blocksOf({ house: 'mh', blocks: [{ run: 1, age: 0, pause }] })!.blocks[0]!;
  assert.equal('pause' in paused(undefined), false, 'an extension that does not say it yet');
  assert.equal('pause' in paused('Prayer Break'), false);
  assert.equal(paused(null).pause, null);
  assert.deepEqual(paused({ prayer: true, left: 750_000, age: 1_500, words: 'Prayer Break' }).pause, { prayer: true, left: 750_000, age: 1_500 });
  assert.deepEqual(paused({ prayer: 'yes', left: -1, age: 'x' }).pause, { prayer: false, left: null, age: 0 });
  const shown = (photo: unknown) => blocksOf({ house: 'mh', blocks: [{ run: 1, age: 0, photo }] })!.blocks[0]!;
  for (const photo of [undefined, null, '', 7, `https://example.com/${'x'.repeat(400)}.jpg`]) assert.equal('photo' in shown(photo), false, 'none is told');
  assert.equal(shown('https://example.com/a.jpg').photo, 'https://example.com/a.jpg', 'whose photo it is, the site finds out');
  const lit = (green: unknown, greenBid?: unknown) => blocksOf({ house: 'mh', blocks: [{ run: 1, age: 0, green, greenBid, reserve: 30_000 }] })!.blocks[0]!;
  const light = (b: Block) => ['green' in b, b.green ?? null, b.greenBid ?? null, 'reserve' in b];
  assert.deepEqual([undefined, null, 'yes', 1].map((v) => light(lit(v, 20_000))), Array(4).fill([false, null, null, false]), 'nothing said of the light');
  assert.deepEqual(light(lit(false, 20_000)), [true, false, null, false]);
  assert.deepEqual([light(lit(true, 20_000)), light(lit(true, '20000')), light(lit(true))], [[true, true, 20_000, false], [true, true, null, false], [true, true, null, false]]);
  assert.deepEqual(said, {
    house: 'mh',
    page: 'k3x9ab',
    blocks: [
      { branch: 'Sharjah Al Sajaa Branch', lane: null, run: 14, lot: null, name: 'NISSAN ROGUE', year: 2016, age: 1200, bid: 15_000, bidAge: 300, next: [], whole: false },
      { branch: null, lane: null, run: 17, lot: null, name: null, year: null, age: 0, bid: null, bidAge: 0, next: [12, 13, 14], whole: true },
      { branch: null, lane: null, run: 18, lot: null, name: null, year: null, age: 500, bid: null, bidAge: 500, next: [], whole: false },
      { branch: 'ACA - Ind 2', lane: 'a', run: 19, lot: 900001, name: null, year: null, age: 700, bid: 21_000, bidAge: 700, next: [], whole: false },
    ],
  });
  // Without a name, or one no page draws: the pages are not told apart.
  assert.equal(blocksOf({ house: 'aq', page: 'a name <b>', blocks: [{ run: 1, age: 0 }] })?.page, '');
  assert.equal(blocksOf({ house: 'aq', blocks: [{ run: 1, age: 0, bid: 20_000_000 }] })?.blocks[0]?.bid, null, 'no car of these sales comes near it');
});

/** What the followers of the site hear of the bids of the hall, alone or with the rest of the car: the car and the amount. */
function bidsOf(feed: ReturnType<typeof createFeed>) {
  const heard: [string, number][] = [];
  const last = new Map<string, number>();
  const hear = (id: string, bid: number | undefined) => {
    if (bid === undefined || last.get(id) === bid) return;
    last.set(id, bid);
    heard.push([id, bid]);
  };
  feed.subscribe(({ change: c }) => {
    if (c.type === 'hallbid') hear(c.id, c.bid);
    else if (c.type === 'lots') for (const l of c.lots) hear(`${l.house}-${l.id}`, l.sale?.bid);
  });
  return heard;
}

test('the pages of the cars themselves find the last bids of the hall in one list, the same for all', () => {
  const { store, clock, make } = hallOf(three);
  const { halls } = make();
  assert.deepEqual(halls.bids(), {}, 'nobody in the room yet');
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016)], 'a');
  assert.deepEqual(halls.bids(), { 'mh-1': { bid: null, on: true, done: false } });
  clock.at += 30_000;
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 30_000, { bid: 12_000, bidAge: 0 })], 'a');
  assert.deepEqual(halls.bids(), { 'mh-1': { bid: 12_000, on: true, done: false } });

  // The next one: the car before it stays a while, with its last bid.
  clock.at += 20_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)], 'a');
  clock.at += 6_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 6_000, { bid: 9_000, bidAge: 0 })], 'a');
  // Its last bid was its starting price: nobody bid.
  const unsold = { is: 'unsold', why: 'noBid' };
  assert.deepEqual(halls.bids(), { 'mh-1': { bid: 12_000, on: false, done: true, result: unsold }, 'mh-2': { bid: 9_000, on: true, done: false } });
  clock.at += 10 * MIN;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 10 * MIN + 6_000, { bid: 9_000, bidAge: 10 * MIN })], 'a');
  assert.deepEqual(halls.bids(), { 'mh-2': { bid: 9_000, on: true, done: false } });

  // The room says nothing any more: whether that car is still on the block is not known.
  clock.at += 3 * MIN;
  halls.check();
  assert.deepEqual(halls.bids(), {});
  halls.stop();
  store.close();
});

test('as soon as its turn is over, that list says what became of a car: sold at a green light, else its seller has to say', () => {
  for (const [green, result] of [[true, { is: 'sold', why: 'light' }], [false, { is: 'waiting', why: 'seller' }]] as const) {
    const { store, clock, make } = hallOf(three);
    const { halls } = make();
    const rogue = (age: number) => block(14, 'NISSAN ROGUE', 2016, age, { bid: 15_000, bidAge: 0, green });
    halls.report('mh', [rogue(0)], 'a');
    clock.at += 6_000;
    halls.report('mh', [rogue(6_000)], 'a');
    assert.deepEqual(halls.bids(), { 'mh-1': { bid: 15_000, on: true, done: false } }, 'nothing before the end of its turn');
    clock.at += 20_000;
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)], 'a');
    clock.at += 6_000;
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 6_000)], 'a');
    assert.deepEqual(halls.bids()['mh-1'], { bid: 15_000, on: false, done: true, result });
    // The hall comes back to it: its room says so for a while before it is believed.
    clock.at += 20_000;
    for (const age of [0, 12_000]) {
      clock.at += age;
      halls.report('mh', [rogue(age)], 'a');
    }
    assert.deepEqual(halls.bids()['mh-1'], { bid: 15_000, on: true, done: false });
    halls.stop();
    store.close();
  }
});

/** The cars about to come up, as [number, how many away, run number], and all those still to come. */
const aheadOf = (halls: ReturnType<typeof createHalls>) => halls.ahead().map((h) => [h.lane, h.soon.map((c) => [c.id, c.n, c.run]), h.left]);
/** The same of one sale as the site counts them (lib/hall-now.ts placeOf), lane by lane. */
const aheadOnSite = ({ feed, halls }: { feed: ReturnType<typeof createFeed>; halls: ReturnType<typeof createHalls> }) => {
  takeHalls(JSON.parse(JSON.stringify(halls.now())));
  const cars = feed.snapshot().lots.map((l) => carOf(l, ALONE));
  const lanes = cars.length ? lanesNow(cars[0]!.house, cars[0]!.hall!) : [];
  return lanes.map((lane) => {
    const places = cars.flatMap((c) => {
      const at = hallNow(c) === lane ? placeOf(c) : null;
      return at?.is === 'now' ? [{ id: Number(c.num), n: 0, run: lane.run }] : at?.is === 'next' ? [{ id: Number(c.num), n: at.n, run: at.run }] : [];
    });
    places.sort((a, b) => a.n - b.n || a.id - b.id);
    return [lane.lane, places.filter((c) => c.n <= 10).map((c) => [c.id, c.n, c.run]), places.filter((c) => c.n > 0).map((c) => c.id)];
  });
};

test('the cars about to come up, by the list the room gives, in one answer the same for all', () => {
  const { store, clock, make } = hallOf((s) =>
    saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC'), ...[20, 21, 22, 23].map((id) => car(id, 2020, 'KIA', 'RIO'))], {
      '1': 14, '2': 15, '20': 60, '21': 61, '22': 12,
    }),
  );
  const { halls } = make();
  // The sale is under way and nobody is in its room: its cars are all to come, as far as is known.
  assert.deepEqual(halls.ahead(), [
    { house: 'mh', sale: 1874, lane: null, branch: 'Sharjah Al Sajaa Branch', empty: new Date(clock.at).toISOString(), pause: null, soon: [], left: [22, 1, 2, 20, 21, 3, 23] },
  ]);
  // The room lists a car the site lacks (77): those after it are one further. One listed has no run number (3); that of one
  // that is not listed is not known (23): its turn is not told.
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 77, 3], whole: true })], 'a');
  assert.deepEqual(aheadOf(halls), [[null, [[1, 0, 14], [2, 1, 15], [3, 3, 17]], [2, 3, 20, 21]]]);
  const [h] = halls.ahead();
  assert.deepEqual({ ...h, soon: h!.soon.length, left: h!.left.length }, { house: 'mh', sale: 1874, lane: null, branch: 'Sharjah Al Sajaa Branch', empty: null, pause: null, soon: 3, left: 4 });
  // The name as the site gives it, and what the car is worth bidding: nothing more of it.
  assert.deepEqual(h!.soon[1], { id: 2, n: 1, run: 15, name: 'Toyota Camry', year: 2014, max: null });
  // Another order than their numbers': that of the list counts.
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [3, 77, 2], whole: true })], 'a');
  assert.deepEqual(aheadOf(halls), [[null, [[1, 0, 14], [3, 1, 15], [2, 3, 17]], [3, 2, 20, 21]]]);

  // The hall goes on: the car that left the block is not to come any more, even before it is known to be over.
  clock.at += 30_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [77, 3], whole: true })], 'a');
  assert.deepEqual(aheadOf(halls), [[null, [[2, 0, 15], [3, 2, 17]], [3, 20, 21]]]);
  clock.at += 6_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 6_000, { next: [77, 3], whole: true, pause: { prayer: true, left: 600_000, age: 0 } })], 'a');
  const seen = clock.at;
  assert.deepEqual(halls.ahead()[0]!.pause, { prayer: true, until: new Date(seen + 600_000).toISOString() });

  // Nobody in the room any more: nothing is about to come up as far as is known; since when, and the cars still to come.
  quiet(clock, halls, NEWS_MS + 20_000);
  const gone = halls.ahead()[0]!;
  assert.deepEqual([gone.empty, gone.soon, gone.left], [new Date(seen).toISOString(), [], [3, 20, 21]]);
  halls.stop();
  store.close();
});

test('a sale nobody follows: from its start on, or since this server started', () => {
  const { store, clock, make } = hallOf(three, START - 10 * MIN);
  const { halls } = make();
  assert.deepEqual(halls.ahead(), [], 'not started yet');
  clock.at = START + MIN;
  assert.deepEqual(halls.ahead().map((h) => [h.empty, h.left]), [[new Date(START).toISOString(), [1, 2, 3]]]);
  // Somebody comes in, then the server starts again: that nobody was there before is not said.
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016)], 'a');
  assert.deepEqual(halls.ahead().map((h) => [h.empty, h.left]), [[null, [2]]]);
  halls.stop();
  clock.at += 20 * MIN;
  const { halls: again } = make();
  assert.equal(again.ahead()[0]!.empty, new Date(clock.at).toISOString());
  again.stop();
  store.close();
});

test('the cars about to come up without a list: by their numbers, from the furthest one the hall has come to, and no further than a few away', () => {
  const runs = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(i + 1), i + 1]));
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, Array.from({ length: 30 }, (_, i) => car(i + 1, 2020, 'KIA', i === 4 ? 'CARNIVAL' : `MODEL${i + 1}`)), runs, undefined, 30));
  const all = make();
  const { halls } = all;
  const say = (run: number, name: string, age = 0) => {
    clock.at += 20_000;
    halls.report('mh', [block(run, name, 2020, age)], 'a');
    return halls.ahead()[0]!;
  };
  say(5, 'KIA CARNIVAL');
  for (let run = 6; run <= 8; run++) say(run, `KIA MODEL${run}`);
  const at8 = halls.ahead()[0]!;
  assert.deepEqual(at8.soon.map((c) => [c.id, c.n]), Array.from({ length: 11 }, (_, i) => [8 + i, i]));
  assert.deepEqual(at8.left, Array.from({ length: 22 }, (_, i) => 9 + i));
  assert.deepEqual(aheadOf(halls), aheadOnSite(all));
  // One left aside is called back: the others are as far as they were.
  const back = say(5, 'KIA CARNIVAL', 11_000);
  assert.deepEqual(back.soon.slice(0, 3).map((c) => [c.id, c.n, c.run]), [[5, 0, 5], [9, 1, 9], [10, 2, 10]]);
  assert.deepEqual(aheadOf(halls), aheadOnSite(all));
  // One called before its turn: it is over, and does not come up again with its number.
  say(14, 'KIA MODEL14', 11_000);
  for (let run = 9; run <= 12; run++) say(run, `KIA MODEL${run}`, 11_000);
  assert.deepEqual(halls.ahead()[0]!.soon.slice(0, 4).map((c) => [c.id, c.n, c.run]), [[12, 0, 12], [13, 1, 13], [15, 3, 15], [16, 4, 16]]);
  assert.deepEqual(aheadOf(halls), aheadOnSite(all));
  halls.stop();
  store.close();
});

test('two lanes: the cars to come of each, counted as the site counts them; one whose number is set aside is not told', () => {
  const { store, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const all = make();
  all.halls.report('aq', [onA(2), onB(45)]);
  const both = [
    ['a', [[900002, 0, 2], [900003, 1, 3], [900004, 2, 4], [900005, 3, 5], [900006, 4, 6], [900007, 5, 7], [900008, 6, 8]], [900003, 900004, 900005, 900006, 900007, 900008]],
    ['b', [[900045, 0, 45], [900046, 1, 46], [900047, 2, 47], [900048, 3, 48]], [900046, 900047, 900048]],
  ];
  assert.deepEqual(aheadOf(all.halls), both);
  assert.deepEqual(aheadOnSite(all), both);
  all.halls.stop();
  store.close();

  // Two cars under run 5, one of them comes up: nobody knows when the turn of the other is.
  const pair = hallOf((s) => s.keepAqCars([...twoLanes(), aqCar(900_077, 5, ['FORD', 'Edge', 2019], 'a')], BEFORE));
  const two = pair.make();
  two.halls.report('aq', [onA(4)]);
  pair.clock.at += MIN;
  two.halls.report('aq', [onA(5)]);
  pair.clock.at += 6_000;
  two.halls.check();
  // Nobody was seen in the second lane: none of its cars is told to be about to come up, on the site neither.
  const one = ['a', [[900005, 0, 5], [900006, 1, 6], [900007, 2, 7], [900008, 3, 8]], [900006, 900007, 900008]];
  assert.deepEqual(aheadOf(two.halls), [one, ['b', [], [900041, 900042, 900043, 900044, 900045, 900046, 900047, 900048]]]);
  assert.deepEqual(aheadOnSite(two), [one]);
  two.halls.stop();
  pair.store.close();
});

test('a lane nobody has opened is told while the other one is followed, with the cars left there', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE), START - 10 * MIN);
  const { halls } = make();
  const rooms = () => halls.ahead().map((h) => [h.lane, h.empty, h.left.length]);
  try {
    halls.report('aq', [onA(1)], 'a');
    assert.deepEqual(rooms(), [], 'its hour has not come');
    clock.at = START + 30_000;
    assert.deepEqual(rooms(), [[null, iso(START), 16]], 'the car it shows waits for the hour: nobody follows the sale yet');
    halls.report('aq', [onA(1)], 'a');
    assert.deepEqual(rooms(), [['a', null, 7], ['b', iso(START), 8]]);
    halls.report('aq', [onA(1), onB(41)], 'a');
    assert.deepEqual(rooms(), [['a', null, 7], ['b', null, 7]]);
    // Closed a while: both are told as they were left.
    clock.at += 5 * MIN;
    halls.check();
    assert.deepEqual(rooms(), [['a', iso(START + 30_000), 7], ['b', iso(START + 30_000), 7]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a hall that goes before its hour: its other lane is not told yet', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE), START - 10 * MIN);
  const { halls } = make();
  for (const run of [1, 2, 3]) {
    halls.report('aq', [onA(run)], 'a');
    clock.at += 20_000;
  }
  assert.deepEqual(halls.ahead().map((h) => [h.lane, h.empty]), [['a', null]]);
  halls.stop();
  store.close();
});

test('a lane whose cars have all been up is not told once nobody is there: no room is opened for it', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const first = make();
  const rooms = (halls: ReturnType<typeof createHalls>) => halls.ahead().map((h) => [h.lane, h.empty === null, h.left.length]);
  for (const run of [41, 42, 43, 44, 45, 46, 47, 48]) {
    first.halls.report('aq', [onB(run)], 'a');
    clock.at += 20_000;
  }
  assert.deepEqual(rooms(first.halls), [['a', false, 8], ['b', true, 0]]);
  // Everybody left as its last car was up: the server cannot tell that the lane is over.
  quiet(clock, first.halls, 2 * MIN);
  assert.deepEqual(rooms(first.halls), [['a', false, 8]]);
  first.halls.stop();
  // The server starts again, and somebody opens the other lane.
  const { halls } = make();
  halls.report('aq', [onA(1)], 'a');
  assert.deepEqual(rooms(halls), [['a', true, 7]]);
  halls.stop();
  store.close();
});

test('a sale of Marhaba left as its last car was up is still told: its page says whether it is over', () => {
  const { store, clock, make } = hallOf(three);
  const { halls } = make();
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2], whole: true })], 'a');
  clock.at += 30_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [], whole: true })], 'a');
  quiet(clock, halls, 2 * MIN);
  const [h] = halls.ahead();
  assert.deepEqual([h?.empty === null, h?.left], [false, []]);
  halls.stop();
  store.close();
});

test('a room that does not say its lane may be that of any: no other one is told', () => {
  const { store, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const { halls } = make();
  halls.report('aq', [aqBlock(2, null, undefined, undefined, { lane: null })], 'a');
  assert.deepEqual(halls.ahead().map((h) => [h.lane, h.empty]), [[null, null]]);
  halls.stop();
  store.close();
});

test('a sale seen to end: none of its cars is about to come up', () => {
  const { store, clock, make } = hallOf(three);
  const { halls } = make();
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2], whole: true })], 'a');
  clock.at += 30_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [], whole: true })], 'a');
  assert.equal(halls.ahead().length, 1);
  quiet(clock, halls, ENDED_MS + 20_000);
  assert.deepEqual(halls.ahead(), []);
  halls.stop();
  store.close();
});

test('the highest bid of the hall goes to all at once, and stays with the car once its turn is over', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told } = make();
  const heard = bidsOf(feed);
  const bidOf = (id: number) => feed.snapshot().lots.find((l) => l.id === id)?.sale?.bid ?? null;
  const rogue = (age: number, bid: number | null, bidAge = 0) => halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, age, { bid, bidAge })], 'a');

  // Nobody has bid yet, then each bid as it is called: heard at once, before the car has settled on its block.
  rogue(0, null);
  assert.deepEqual([bidOf(1), heard], [null, []]);
  clock.at += 1_000;
  rogue(1_000, 12_500);
  clock.at += 1_000;
  rogue(2_000, 13_000);
  assert.deepEqual([bidOf(1), heard], [13_000, [['mh-1', 12_500], ['mh-1', 13_000]]]);
  assert.equal(told.length, 1, 'where the sale stands has not changed');
  // The same said again: nothing new. Then the car settles: its place, with its bid.
  clock.at += 9_000;
  rogue(11_000, 13_000, 9_000);
  assert.equal(heard.length, 2);
  const settled = feed.snapshot().lots.find((l) => l.id === 1)!.sale!;
  assert.deepEqual([settled.run, !!settled.up, settled.bid], [14, true, 13_000]);
  // The auctioneer takes a bid back; the room shows none for a moment.
  clock.at += 1_000;
  rogue(12_000, 12_800);
  rogue(12_000, null);
  assert.equal(bidOf(1), 12_800);

  // The next car: the last bid seen stays with the one before, read again or not, and whoever starts the server again.
  clock.at += 5_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { bid: null })], 'a');
  clock.at += 6_000;
  halls.check();
  feed.refresh();
  const after = feed.snapshot().lots.find((l) => l.id === 1)!.sale!;
  assert.deepEqual([!!after.done, after.bid, bidOf(2)], [true, 12_800, null]);
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 6_000, { bid: 9_000 })], 'a');
  halls.stop();
  const again = make();
  assert.deepEqual(again.feed.snapshot().lots.map((l) => [l.id, l.sale?.bid ?? null]).sort(), [[1, 12_800], [2, 9_000], [3, null]]);
  // An extension that does not say the bids yet: the last one known stays.
  again.halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 9_000)]);
  assert.equal(again.feed.snapshot().lots.find((l) => l.id === 2)?.sale?.bid, 9_000);
  again.halls.stop();
  store.close();
});

test('several people in the same room: the bids do not go back and forth between a page and one that lags behind it', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed } = make();
  const heard = bidsOf(feed);
  /** When the car came up, and each page's bid with when that page showed it. */
  const up = clock.at;
  const says = (page: string, bid: number, shownAt: number) =>
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, clock.at - up, { bid, bidAge: clock.at - shownAt })], page);
  says('a', 12_000, up);
  clock.at = up + 5_000;
  says('a', 12_500, up + 5_000);
  // The other page still shows the bid before, whenever it says so.
  says('b', 12_000, up + 300);
  clock.at = up + 6_000;
  says('b', 12_000, up + 300);
  // It gets there; then it is the first one with the next bid.
  says('b', 12_500, up + 6_000);
  clock.at = up + 9_000;
  says('b', 13_000, up + 8_900);
  says('a', 12_500, up + 5_000);
  assert.deepEqual(heard.map(([, bid]) => bid), [12_000, 12_500, 13_000]);
  // A bid taken back, on the page followed: the other one, which has not seen it yet, changes nothing.
  clock.at = up + 12_000;
  says('a', 13_000, up + 9_200);
  says('b', 12_750, up + 12_000);
  says('a', 13_000, up + 9_200);
  assert.equal(heard.at(-1)![1], 12_750);
  // The page followed is closed: after a while without a word, the other one counts, whatever it shows.
  clock.at = up + 12_000 + 71_000;
  says('a', 12_600, up + 40_000);
  assert.equal(heard.at(-1)![1], 12_600);
  // On the next car, its bids, never those a stuck page still shows of the car before.
  clock.at += 10_000;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { bid: 8_000 })], 'a');
  says('b', 12_750, up + 12_000);
  assert.deepEqual(heard.at(-1), ['mh-2', 8_000]);
  assert.equal(feed.snapshot().lots.find((l) => l.id === 1)?.sale?.bid, 12_600);
  halls.stop();
  store.close();
});

test('the light of the hall: green for all at once, with the bid it turned green at, and kept with the car', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told } = make();
  const light = (id: number, of = feed) => {
    const s = of.snapshot().lots.find((l) => l.id === id)?.sale;
    return [s?.green ?? null, s?.greenBid ?? null];
  };
  const events: string[] = [];
  feed.subscribe(({ change }) => events.push(change.type));
  const up = clock.at;
  const rogue = (page: string, bid: number, over: Partial<Block>) => halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, clock.at - up, { bid, bidAge: 0, ...over })], page);

  // An extension that does not say it yet: the light is not known.
  rogue('old', 12_000, {});
  assert.deepEqual(light(1), [null, null]);
  rogue('a', 12_000, { green: false, greenBid: null });
  rogue('b', 12_000, { green: false, greenBid: null });
  assert.deepEqual(light(1), [false, null]);
  // It turns green on one page: the site hears it at once, before the car has settled on its block. The other page lags behind.
  clock.at += 2_000;
  events.length = 0;
  rogue('a', 14_000, { green: true, greenBid: 14_000 });
  assert.deepEqual([light(1), events], [[true, 14_000], ['lots']]);
  rogue('b', 14_000, { green: false, greenBid: null });
  rogue('old', 14_500, {});
  assert.deepEqual(light(1), [true, 14_000]);
  // The other page sees it later, and someone comes in while it is green: the bid it turned green at is the first one.
  clock.at += 3_000;
  rogue('b', 15_000, { green: true, greenBid: 15_000 });
  rogue('c', 15_000, { green: true, greenBid: null });
  assert.deepEqual(light(1), [true, 14_000]);
  assert.equal(told.length, 1, 'where the sale stands has not changed');

  // The next car has a light of its own; the one before keeps its light, whoever starts the server again.
  clock.at += 5_000;
  const next = clock.at;
  const camry = (page: string, over: Partial<Block>) => halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, clock.at - next, { bid: 9_000, bidAge: 0, ...over })], page);
  camry('a', { green: false, greenBid: null });
  clock.at += 6_000;
  halls.check();
  assert.deepEqual([light(1), light(2), !!feed.snapshot().lots.find((l) => l.id === 1)?.sale?.done], [[true, 14_000], [false, null], true]);
  // Green, then not any more: by the page that showed it, never by another; or by any, once that page says nothing.
  camry('a', { green: true, greenBid: 9_000 });
  camry('b', { green: false, greenBid: null });
  assert.deepEqual(light(2), [true, 9_000]);
  camry('a', { green: false, greenBid: null });
  assert.deepEqual(light(2), [false, null]);
  camry('a', { green: true, greenBid: 9_500 });
  clock.at += 71_000;
  camry('b', { green: false, greenBid: null });
  assert.deepEqual(light(2), [false, null]);
  halls.stop();
  const again = make();
  assert.deepEqual([light(1, again.feed), light(2, again.feed), light(3, again.feed)], [[true, 14_000], [false, null], [null, null]]);

  // A car the site does not have: its light comes with where the sale stands.
  clock.at += 10_000;
  again.halls.report('mh', [block(16, 'NISSAN PATROL', 2021, 0, { bid: 90_000, green: false, greenBid: null })], 'a');
  clock.at += 1_000;
  again.halls.report('mh', [block(16, 'NISSAN PATROL', 2021, 1_000, { bid: 90_000, green: true, greenBid: 90_000 })], 'a');
  assert.deepEqual(again.told.slice(-2).map((h) => [h[0]!.id, h[0]!.green]), [[null, false], [null, true]]);
  again.halls.stop();
  store.close();
});

test('the light, from the room to the site: at once, and never that of the car before', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed } = make();
  const teller = hallTeller();
  const lights = lightKeeper();
  /** The page as it stands, looked at whenever the extension says, until so long after. */
  const show = (run: number, name: string, year: number, amount: number | null, green: boolean | null, ms: number) => {
    const r: Room = { branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, photo: null, amount, aed: amount === null ? null : true, green, next: [], whole: false, pause: null };
    const end = clock.at + ms;
    for (;;) {
      const lit = lights([r], clock.at);
      const { tell, again: later } = teller.look(lit.rooms, clock.at);
      const again = lit.again === null ? later : Math.min(lit.again, later ?? Infinity);
      if (tell) {
        const said = blocksOf(JSON.parse(JSON.stringify({ house: 'mh', page: 'a', blocks: tell })))!;
        halls.report(said.house, said.blocks, said.page);
      }
      if (again === null || clock.at + again > end) break;
      clock.at += Math.max(1, again);
    }
    clock.at = end;
  };
  const light = (id: number) => {
    const s = feed.snapshot().lots.find((l) => l.id === id)?.sale;
    return [s?.green ?? null, s?.greenBid ?? null];
  };
  // The page opens while the light is green already: since when is not known.
  show(14, 'NISSAN ROGUE', 2016, 12_000, true, 1_000);
  assert.deepEqual(light(1), [true, null]);
  // The next car, not lit; then it is, at the bid of that moment, and more bids come.
  show(15, 'TOYOTA CAMRY', 2014, 8_000, false, 3_000);
  assert.deepEqual([light(1), light(2)], [[true, null], [false, null]]);
  show(15, 'TOYOTA CAMRY', 2014, 9_000, false, 3_000);
  show(15, 'TOYOTA CAMRY', 2014, 9_000, true, 0);
  assert.deepEqual(light(2), [true, 9_000]);
  show(15, 'TOYOTA CAMRY', 2014, 11_000, true, 5_000);
  assert.deepEqual(light(2), [true, 9_000]);
  // The next one: the room still shows the light of the car before, then puts it out.
  show(16, 'HONDA CIVIC', 2019, 5_000, true, 3_000);
  assert.deepEqual(light(3), [null, null]);
  show(16, 'HONDA CIVIC', 2019, 5_000, false, 1_000);
  assert.deepEqual([light(2), light(3)], [[true, 9_000], [false, null]]);
  // Green from the start of its turn: believed once it stays.
  show(16, 'HONDA CIVIC', 2019, 5_000, true, 2_000);
  assert.deepEqual(light(3), [true, 5_000]);
  // The room is read without its bid for a moment: nothing is said of the light, which stays.
  show(16, 'HONDA CIVIC', 2019, null, null, 2_000);
  assert.deepEqual(light(3), [true, 5_000]);
  halls.stop();
  store.close();
});

test('the bids on a car the site does not have come with where the sale stands', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told } = make();
  const heard = bidsOf(feed);
  halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { bid: 12_000 })], 'a');
  assert.equal(told.at(-1)![0]!.bid, null, 'the car the site has carries its own');
  clock.at += MIN;
  halls.report('mh', [block(15, 'NISSAN PATROL', 2021, 0, { bid: 90_000 })], 'a');
  clock.at += 1_000;
  halls.report('mh', [block(15, 'NISSAN PATROL', 2021, 1_000, { bid: 91_000 })], 'a');
  assert.deepEqual(told.slice(-2).map((h) => [h[0]!.id, h[0]!.bid]), [[null, 90_000], [null, 91_000]]);
  assert.deepEqual(heard, [['mh-1', 12_000]]);
  halls.stop();
  store.close();
});

/** What is said of a car the site does not have, on the block or among those that came up: its run number, its name as far as the
 *  site knows it, its year, its photo, its last bid and its light. */
const said = ({ run, make, model, year, photo, bid, green }: HallNow | HallOther) => [run, make, model ?? null, year, photo?.sheet ?? null, bid, green];
/** The address Marhaba's room gives of a photo, on one of its picture servers. */
const mhShot = (n: number, server = 'cdn') => `https://${server}.marhabaauctions.com/uploads/vehicle/made-up-${n}.jpg`;

test('a car the site does not have goes by its make and its model, as the site knows them, and nothing else of what its room says', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    s.keepAqCars([aqCar(900001, 5, ['Land Rover', 'Range Rover Sport', 2020]), aqCar(900002, 6, ['Mercedes-Benz', 'C 300', 2018]), aqCar(900003, 7, ['Mercedes-Benz', 'C 300 4MATIC', 2018])], BEFORE);
  });
  const { halls } = make();
  const names: [name: string | null, make: string | null, model: string | null][] = [
    ['NISSAN ROGUE SPORT', 'Nissan', 'Rogue'],
    ['NISSAN ROGUES', 'Nissan', null],
    // Of the other house that sells in the hall.
    ['LAND ROVER RANGE ROVER SPORT HSE', 'Land Rover', 'Range Rover Sport'],
    ['MERCEDES BENZ C300 COUPE', 'Mercedes-Benz', 'C 300'],
    ['MERCEDES-BENZ C 300 4MATIC', 'Mercedes-Benz', 'C 300 4MATIC'],
    ['CALL ME ON WHATSAPP', null, null],
    [null, null, null],
  ];
  names.forEach(([name, make, model], i) => {
    halls.report('mh', [block(16 + i, 'x', 2020, 0, { name })], 'a');
    assert.deepEqual(said(halls.now()[0]!), [16 + i, make, model, 2020, null, null, null], name ?? 'no name');
    clock.at += MIN;
  });
  halls.stop();
  store.close();
});

test('a car the site does not have, written in several times by its room: its run number, then its name', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  const say = (run: number, name: string | null, year: number | null) => {
    const before = told.length;
    clock.at += 200;
    halls.report('mh', [block(run, 'x', 2020, 0, { name, year })], 'a');
    const { make, model = null, year: its } = halls.now()[0]!;
    return [told.length - before, make, model, its];
  };
  assert.deepEqual(say(16, null, null), [1, null, null, null]);
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021), [1, 'Nissan', null, 2021]);
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021), [0, 'Nissan', null, 2021]);
  assert.deepEqual(say(16, null, null), [0, 'Nissan', null, 2021]);
  // The name of the one before, for a moment.
  assert.deepEqual(say(17, 'NISSAN PATROL', 2021), [1, 'Nissan', null, 2021]);
  assert.deepEqual(say(17, 'TOYOTA CAMRY HYBRID', 2022), [1, 'Toyota', 'Camry', 2022]);
  halls.stop();
  store.close();
});

test('the photo of a car the site does not have: as its room shows it, a moment after the car perhaps, and never that of the one before', () => {
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, [{ ...car(1, 2016, 'NISSAN', 'ROGUE'), photos: [mhPhotoIn(mhShot(9))!] }], { '1': 18 }));
  const { halls, told } = make();
  /** How many times the site is told of it, and the photo it has. */
  const say = (run: number, name: string, year: number, photo?: string) => {
    const before = told.length;
    clock.at += 10_000;
    halls.report('mh', [block(run, name, year, 0, photo ? { photo } : {})], 'a');
    return [told.length - before, halls.now()[0]!.photo?.sheet ?? null];
  };
  const kept = (n: number) => photoOf('mh', mhShot(n))!.sheet;
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021), [1, null]);
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021, 'https://example.com/uploads/vehicle/made-up-1.jpg'), [0, null], 'of another site');
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021, 'https://cdn.marhabaauctions.com/uploads/public/default.jpg'), [0, null], 'what the room shows in place of one');
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021, mhShot(1)), [1, kept(1)]);
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021, mhShot(2)), [0, kept(1)], 'the first one it showed');
  assert.deepEqual(say(16, 'NISSAN PATROL', 2021), [0, kept(1)], 'a page that does not say it');
  assert.deepEqual(say(17, 'KIA CARNIVAL', 2022, mhShot(1)), [1, null]);
  assert.deepEqual(say(17, 'KIA CARNIVAL', 2022, mhShot(1, 'api')), [0, null], 'still that of the car before, from the other server');
  assert.deepEqual(say(17, 'KIA CARNIVAL', 2022, mhShot(3)), [1, kept(3)]);
  // A car the site has carries its own; the one after it does not take it.
  assert.deepEqual(say(18, 'NISSAN ROGUE', 2016), [1, null]);
  assert.deepEqual(say(19, 'NISSAN PATROL', 2021, mhShot(9)), [1, null]);
  assert.deepEqual(say(19, 'NISSAN PATROL', 2021, mhShot(4)), [1, kept(4)]);
  halls.stop();
  store.close();
});

test('how many cars come up in a row that the site does not have, for its list to be read again', () => {
  const { store, clock, make } = hallOf(three);
  const { halls } = make();
  const unknown = () => halls.ahead()[0]!.unknown;
  const up = (run: number, name: string, year: number, stay = MIN) => {
    halls.report('mh', [block(run, name, year, 0)], 'a');
    clock.at += stay;
    return unknown();
  };
  assert.equal(up(14, 'NISSAN ROGUE', 2016), undefined, 'one it has');
  assert.deepEqual([up(20, 'KIA MODEL20', 2020, 4_000), unknown()], [undefined, undefined], 'its number and its name may not have changed together');
  clock.at += 2_000;
  assert.equal(unknown(), 1);
  assert.deepEqual([up(21, 'KIA MODEL21', 2020), up(22, 'KIA MODEL22', 2020)], [2, 3]);
  // One it has comes between: they are counted again from there.
  assert.deepEqual([up(23, 'HONDA CIVIC', 2019), up(24, 'KIA MODEL24', 2020)], [undefined, 1]);
  assert.equal(up(25, 'KIA MODEL25', 2020), 2);
  // Nobody is in the room any more: nothing is known of what comes up.
  clock.at += 2 * MIN;
  halls.check();
  assert.deepEqual([typeof halls.ahead()[0]!.empty, unknown()], ['string', undefined]);
  halls.stop();
  store.close();
});

test('the last cars that came up and that the site does not have, until it has them', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told } = make();
  const gone = () => halls.now()[0]!.gone?.map(said);
  /** The next one is on the block that long. */
  const up = (run: number, name: string, year: number, over: Partial<Block> = {}, stay = MIN) => {
    halls.report('mh', [block(run, name, year, 0, over)], 'a');
    clock.at += stay;
  };
  const from = clock.at;
  up(14, 'NISSAN ROGUE', 2016, { next: [91, 92, 2, 3], whole: true });
  up(15, 'NISSAN PATROL', 2021, { next: [92, 2, 3], whole: true, bid: 40_000, green: true, greenBid: 39_000, photo: mhShot(1) });
  assert.equal(gone(), undefined, 'it is on the block');
  // A page that moves on: this one was hardly there.
  up(16, 'KIA CARNIVAL', 2022, { next: [2, 3], whole: true }, 3_000);
  up(17, 'TOYOTA CAMRY', 2014, { next: [3], whole: true });
  assert.deepEqual(gone(), [[15, 'Nissan', null, 2021, photoOf('mh', mhShot(1))!.sheet, 40_000, true]]);
  assert.deepEqual([halls.now()[0]!.gone![0]!.since, halls.now()[0]!.id], [new Date(from + MIN).toISOString(), 2]);
  // Marhaba's lists are read again: it is one of its cars, and what was seen of it is its own.
  store.saveMhCar(car(91, 2021, 'NISSAN', 'PATROL'), null, BEFORE);
  feed.refresh();
  const before = told.length;
  halls.check();
  assert.deepEqual([gone(), told.length - before], [undefined, 1]);
  const { run, up: at, done, bid, green, greenBid } = feed.snapshot().lots.find((l) => l.id === 91)!.sale!;
  assert.deepEqual([run, at, done, bid, green, greenBid], [15, new Date(from + MIN).toISOString(), new Date(from + 2 * MIN).toISOString(), 40_000, true, 39_000]);
  halls.check();
  assert.equal(told.length - before, 1, 'said once');
  // The last number its room listed is that of another car: it is not that one.
  up(18, 'KIA MODEL18', 2020, { bid: 7_000 });
  up(19, 'KIA MODEL19', 2020);
  halls.check();
  assert.deepEqual([gone()!.map(([run]) => run), feed.snapshot().lots.find((l) => l.id === 3)!.sale!.up ?? null], [[18], null]);
  // The last ones only; one called back is there once.
  for (const n of [20, 21, 22, 23]) up(n, `KIA MODEL${n}`, 2020);
  up(21, 'KIA MODEL21', 2020, { age: 12_000 });
  up(24, 'KIA MODEL24', 2020);
  assert.deepEqual(gone()!.map(([run]) => run), [21, 23, 22, 20, 19]);
  halls.stop();
  store.close();
});

test('Marhaba has put its cars in another order since their numbers were read: one whose number another car came up at is still to come', () => {
  const names = ['ROGUE', 'CAMRY', 'CIVIC', 'OPTIMA', 'SONATA', 'SORENTO'];
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, names.map((n, i) => car(i + 1, 2016, 'KIA', n)), { '1': 14, '2': 15, '3': 16, '4': 17, '5': 18, '6': 40 }));
  let { feed, halls } = make();
  /** Where each car is: its number, or the one that proved not to be its place, and whether it came up or its turn is over. */
  const places = () =>
    [...feed.hallCars('mh')]
      .sort((a, b) => a.id - b.id)
      .map(({ sale }) => sale!)
      .map((s) => `${s.run ?? `(${s.given ?? ''})`}${s.up ? ' up' : ''}${s.done ? ' over' : ''}`);
  const up = (run: number, lot: number, name = names[lot - 1] ?? 'CARENS') => {
    clock.at += MIN;
    halls.report('mh', [block(run, `KIA ${name}`, 2016, 0, { lot })], 'a');
    clock.at += 10_000;
    halls.check();
    return places();
  };
  try {
    assert.deepEqual(up(14, 1), ['14 up', '15', '16', '17', '18', '40']);
    assert.deepEqual(up(15, 5), ['14 up over', '(15)', '16', '17', '15 up', '40'], 'the fifth came up at the number of the second');
    assert.deepEqual(up(16, 3), ['14 up over', '(15)', '16 up', '17', '15 up over', '40']);
    // One the site does not have.
    assert.deepEqual(up(17, 91), ['14 up over', '(15)', '16 up over', '(17)', '15 up over', '40']);
    for (const run of [18, 19, 20, 21]) up(run, 74 + run);
    assert.deepEqual(up(22, 96), ['14 up over', '(15)', '16 up over', '(17)', '15 up over', '40'], 'well past them');
    // Known again once the server is back.
    halls.stop();
    ({ feed, halls } = make());
    assert.deepEqual(up(23, 2), ['14 up over', '23 up', '16 up over', '(17)', '15 up over', '40']);
    // A room that does not say which car it is tells nothing of the others.
    clock.at += MIN;
    halls.report('mh', [block(40, 'KIA CARENS', 2016, MIN)], 'a');
    assert.deepEqual(places()[5], '40');
  } finally {
    halls.stop();
    store.close();
  }
});

test('of a car that stands in Oman, the hall tells its place alone: on the block or to come, and nothing once it came up', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    for (const id of [91, 92]) s.saveMhCar({ ...car(id, 2021, 'NISSAN', 'PATROL'), oman: true }, null, BEFORE);
  });
  const lacked: number[][] = [];
  const { halls, feed } = make((_, sale, cars) => lacked.push([sale, ...cars]));
  const up = (run: number, name: string, year: number, next: number[], over: Partial<Block> = {}) => {
    halls.report('mh', [block(run, name, year, 0, { next, whole: true, ...over })], 'a');
    clock.at += MIN;
    halls.check();
    return halls.now()[0]!;
  };
  const patrol = { bid: 40_000, green: true, greenBid: 39_000, photo: mhShot(1) };
  try {
    assert.deepEqual(feed.snapshot().lots.map((l) => l.id).sort(), [1, 2, 3], 'not on the site');
    const first = up(14, 'NISSAN ROGUE', 2016, [91, 2, 92, 3]);
    assert.deepEqual([first.id, first.next, first.aside], [1, [91, 2, 92, 3], [15, 17]], 'the order is the hall\u2019s');
    assert.deepEqual([0, 1, 2, 3, 4].map((n) => isAside(first, n)), [false, true, false, true, false]);
    const on = up(15, 'NISSAN PATROL', 2021, [2, 92, 3], patrol);
    assert.deepEqual([said(on), on.id, on.aside, isAside(on)], [[15, null, null, null, null, null, null], null, [15, 17], true]);
    assert.equal(halls.ahead()[0]!.unknown, undefined, 'its list need not be read again for it');
    const after = up(16, 'TOYOTA CAMRY', 2014, [92, 3]);
    assert.deepEqual([after.id, after.gone, after.aside], [2, undefined, [17]]);
    // One nobody knows is told as before; so is the same car once it is in the UAE, as long as the site does not have it.
    const other = up(17, 'KIA MODEL17', 2020, [3], { lot: 77 });
    assert.deepEqual([said(other), other.aside, halls.ahead()[0]!.unknown], [[17, null, null, 2020, null, null, null], undefined, 1]);
    store.saveMhOman(91, false);
    halls.report('mh', [block(17, 'KIA MODEL17', 2020, MIN, { lot: 77, next: [3], whole: true, bid: 5_000 })], 'a');
    assert.deepEqual(halls.now()[0]!.gone!.map(said), [[15, 'Nissan', null, 2021, photoOf('mh', mhShot(1))!.sheet, 40_000, true]]);
    // The room shows them: the store has them there already.
    assert.deepEqual(lacked[0], [1874, 91, 92]);
    assert.deepEqual(mhInRoom(store, 1874, [91, 92], new Date(clock.at).toISOString()), { filed: 0, unknown: [] });
  } finally {
    halls.stop();
    store.close();
  }
});

test('from the room to the site: a bid a second at most, the last one always, and none of the car before', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed } = make();
  const heard = bidsOf(feed);
  const teller = hallTeller();
  let sent = 0;
  const room = (run: number, name: string, year: number, amount: number | null): Room => ({
    branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, photo: null, amount, aed: amount === null ? null : true, green: null, next: [], whole: false, pause: null,
  });
  /** The page as it stands, looked at whenever the extension says, until so long after. */
  const show = (r: Room, ms: number) => {
    const end = clock.at + ms;
    for (;;) {
      const { tell, again } = teller.look([r], clock.at);
      if (tell) {
        sent += 1;
        const said = blocksOf(JSON.parse(JSON.stringify({ house: 'mh', page: 'a', blocks: tell })))!;
        halls.report(said.house, said.blocks, said.page);
      }
      if (again === null || clock.at + again > end) break;
      clock.at += Math.max(1, again);
    }
    clock.at = end;
  };
  show(room(14, 'NISSAN ROGUE', 2016, 12_000), 4_000);
  // Three bids within a second: told as one, the last.
  show(room(14, 'NISSAN ROGUE', 2016, 12_500), 300);
  show(room(14, 'NISSAN ROGUE', 2016, 13_000), 300);
  show(room(14, 'NISSAN ROGUE', 2016, 13_500), 5_000);
  assert.deepEqual(heard, [['mh-1', 12_000], ['mh-1', 12_500], ['mh-1', 13_500]]);
  // The next car, while the room still shows the last bid of the one before; then its own.
  show(room(15, 'TOYOTA CAMRY', 2014, 13_500), 800);
  assert.equal(feed.snapshot().lots.find((l) => l.id === 2)?.sale?.bid ?? null, null);
  show(room(15, 'TOYOTA CAMRY', 2014, 8_000), 6_000);
  assert.deepEqual(heard.at(-1), ['mh-2', 8_000]);
  // At the hammer, the first price of the next car shows a moment before that car: not a bid on this one.
  show(room(15, 'TOYOTA CAMRY', 2014, 5_000), 400);
  show(room(16, 'HONDA CIVIC', 2019, 5_000), 6_000);
  assert.deepEqual(heard.slice(-2), [['mh-2', 8_000], ['mh-3', 5_000]]);
  halls.check();
  assert.deepEqual(feed.snapshot().lots.map((l) => [l.id, l.sale?.run, l.sale?.bid]).sort(), [[1, 14, 13_500], [2, 15, 8_000], [3, 16, 5_000]]);
  // Nobody bids for a while: the room is said to be open now and then, and no more.
  const before = sent;
  show(room(16, 'HONDA CIVIC', 2019, 5_000), 2 * MIN);
  assert.ok(sent - before >= 4 && sent - before <= 6, `${sent - before} times in two minutes`);
  // A room that has not moved for long may have stopped following its sale.
  show(room(16, 'HONDA CIVIC', 2019, 5_000), 10 * MIN);
  assert.ok(clock.at - Date.parse(halls.now()[0]!.since) > 10 * MIN);
  halls.check();
  assert.equal(halls.now()[0]!.lost, true);
  halls.stop();
  store.close();
});

test('from the room to the site: the photo of the car on the block, the first its room shows of it, and never one of the car before', () => {
  const { store, clock, make } = hallOf(three);
  const { halls } = make();
  const teller = hallTeller();
  const room = (run: number, name: string, photo: string | null, lane: string | null = null): Room => ({
    branch: 'Sharjah Al Sajaa Branch', lane, run, lot: null, name, year: 2021, photo, amount: 5_000, aed: true, green: null, next: [], whole: false, pause: null,
  });
  /** What the page tells now of the photo on each block; undefined when it tells nothing. */
  const look = (after: number, ...rooms: Room[]) => {
    clock.at += after;
    const { tell } = teller.look(rooms, clock.at);
    if (tell && !rooms[0]!.lane) {
      const { house, blocks, page } = blocksOf(JSON.parse(JSON.stringify({ house: 'mh', page: 'a', blocks: tell })))!;
      halls.report(house, blocks, page);
    }
    return tell?.map((b) => b.photo);
  };
  const site = () => halls.now()[0]!.photo?.sheet ?? null;
  const kept = (n: number) => photoOf('mh', mhShot(n))!.sheet;

  // The page opens on a car: it is told with its photo. Its others follow in the slider: nothing new.
  assert.deepEqual([look(0, room(16, 'NISSAN PATROL', mhShot(1))), site()], [[mhShot(1)], kept(1)]);
  assert.equal(look(2_000, room(16, 'NISSAN PATROL', mhShot(2))), undefined);
  // The next one, under a photo of the one before, whichever it is; then under its own, told at once.
  assert.deepEqual([look(8_000, room(17, 'KIA CARNIVAL', mhShot(2))), site()], [[null], null]);
  assert.equal(look(200, room(17, 'KIA CARNIVAL', mhShot(1))), undefined);
  assert.equal(look(200, room(17, 'KIA CARNIVAL', null)), undefined);
  assert.deepEqual([look(200, room(17, 'KIA CARNIVAL', mhShot(3))), site()], [[mhShot(3)], kept(3)]);
  assert.deepEqual([look(30_000, room(17, 'KIA CARNIVAL', null)), site()], [[mhShot(3)], kept(3)], 'the page does not show it for a moment');
  // One the room has no photo of, for as long as it leaves that of the one before.
  assert.deepEqual([look(8_000, room(18, 'KIA RIO', mhShot(3))), look(30_000, room(18, 'KIA RIO', mhShot(3))), site()], [[null], [null], null]);
  // Written in two times, the run number and the photo first, then the name: one car, and its photo.
  assert.deepEqual(look(8_000, room(19, 'KIA RIO', mhShot(4))), [mhShot(4)]);
  assert.deepEqual([look(200, room(19, 'FORD EDGE', mhShot(4))), site()], [[mhShot(4)], kept(4)]);
  assert.deepEqual(look(200, room(19, 'FORD EDGE', mhShot(3))), undefined);

  // Two lanes: each has its own car before.
  const lanes = (...x: [run: number, n: number][]) => x.map(([run, n], i) => room(run, `CAR ${run}`, aqShot(n, '400x300'), i ? 'lane-b' : 'lane-a'));
  assert.deepEqual(look(8_000, ...lanes([5, 5], [45, 6])), [aqShot(5, '400x300'), aqShot(6, '400x300')]);
  assert.deepEqual(look(8_000, ...lanes([6, 5], [45, 6])), [null, aqShot(6, '400x300')]);
  assert.deepEqual(look(200, ...lanes([6, 7], [46, 6])), [aqShot(7, '400x300'), null]);
  halls.stop();
  store.close();
});

test('a lane at a standstill is told for as long as the other one of its page moves; nothing of a page where neither does', () => {
  const teller = hallTeller();
  let now = 1_000_000;
  const room = (lane: string, run: number, amount: number, green: boolean | null = false): Room => ({
    branch: 'ACA - Ind 2', lane, run, lot: null, name: `CAR ${run}`, year: 2020, photo: null, amount, aed: true, green, next: [], whole: false, pause: null,
  });
  /** The page shows this for that long: how many seconds before its end each lane was last told, null when it was not. */
  const show = (ms: number, ...rooms: Room[]) => {
    const end = now + ms;
    const told = new Map<string | null, number>();
    for (;;) {
      const { tell, again } = teller.look(rooms, now);
      for (const b of tell ?? []) told.set(b.lane, now);
      if (again === null || now + again > end) break;
      now += Math.max(1, again);
    }
    now = end;
    return rooms.map((r) => (told.has(r.lane) ? Math.round((end - told.get(r.lane)!) / 1_000) : null));
  };
  const lately = (told: (number | null)[]) => told.map((s) => s !== null && s <= 25);
  // The first lane goes on, a car a minute, for twenty minutes; the other one has its first car up all along.
  for (let i = 0; i < 20; i++) assert.deepEqual(lately(show(MIN, room('lane-a', 1 + i, 5_000), room('lane-b', 41, 4_000))), [true, true], `minute ${i}`);
  // Then neither moves: for six minutes more it is a slow sale, after that it may be a page that has stopped.
  assert.deepEqual(lately(show(5 * MIN, room('lane-a', 20, 5_000), room('lane-b', 41, 4_000))), [true, true]);
  assert.deepEqual(show(6 * MIN, room('lane-a', 20, 5_000), room('lane-b', 41, 4_000)), [null, null]);
  // The light of one turns green, though no bid was made since: the page is alive, and says so of both.
  assert.deepEqual(lately(show(MIN, room('lane-a', 20, 5_000), room('lane-b', 41, 4_000, true))), [true, true]);
  // A bid on the other.
  show(10 * MIN, room('lane-a', 20, 5_000), room('lane-b', 41, 4_000, true));
  assert.deepEqual(lately(show(MIN, room('lane-a', 20, 5_500), room('lane-b', 41, 4_000, true))), [true, true]);
});

test('a photo a room shows leaves its page only when it is one of the car, under an address without a chassis number', () => {
  for (const url of [mhShot(1), mhShot(1, 'api'), 'https://cdn.marhabaauctions.com/made-up-1.webp', 'https://cdn.marhabaauctions.com/uploads/vehicle/2026/made-up_1.PNG'])
    assert.deepEqual([isMhPhoto(url), mhPhotoIn(url) !== null, photoToTell(url)], [true, true, url], url);
  for (const url of [
    'https://cdn.marhabaauctions.com/uploads/public/default.jpg', 'https://cdn.marhabaauctions.com/uploads/public/hero.png', 'https://marhabaauctions.com/made-up-1.jpg', 'http://cdn.marhabaauctions.com/made-up-1.jpg',
    'https://cdn.marhabaauctions.com/made-up-1.svg', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', '',
  ])
    assert.deepEqual([isMhPhoto(url), mhPhotoIn(url)], [false, null], url);
  // Seventeen letters and figures, whatever stands around; the names of the photos themselves are longer, or shorter.
  const long = 'a1'.repeat(10);
  for (const name of [long.slice(0, 17), `${long.slice(0, 17).toUpperCase()}-1`, `front_${long.slice(1, 18)}`]) assert.equal(photoToTell(`https://cdn.marhabaauctions.com/uploads/vehicle/${name}.jpg`), null, name);
  for (const name of [long, long.slice(0, 16), long.slice(0, 18), '1700000000001-myFile-1700000000002']) assert.ok(photoToTell(`https://cdn.marhabaauctions.com/uploads/vehicle/${name}.jpg`), name);
  assert.deepEqual([photoToTell(null), photoToTell(undefined), photoToTell('')], [null, null, null]);
});

test('the site follows the hall from one car to the next, as soon as the block changes', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed, told, log } = make();
  assert.deepEqual(halls.now(), [], 'nobody in the room yet');

  assert.deepEqual(halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 40_000)]), [{ sale: 1874, lane: null }]);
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
  assert.deepEqual(again.halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)]), [null], 'and no room can bring it back');
  store.close();
});

test('the sale is over a few minutes after its last car came up: every car closes, one its house adds after that too', () => {
  const { store, clock, make } = hallOf((s) =>
    saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 14, '2': 15, '3': 16 }, undefined, 16),
  );
  const { feed, halls, told } = make();
  const cars = (f = feed) => f.hallCars('mh').map((l) => [l.id, l.status, l.sale!.over ?? null]);
  try {
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 3], whole: true })], 'a');
    quiet(clock, halls, ENDED_MS * 3);
    assert.deepEqual(at(halls.now()), [[1874, 14, 1, true]], 'nobody saw its last car: it may still go on');
    halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 0, { bid: 9_000 })], 'a');
    const last = new Date(clock.at).toISOString();
    quiet(clock, halls, ENDED_MS - 10_000);
    assert.deepEqual(at(halls.now()), [[1874, 16, 3, true]], 'whoever followed it may have left before its last bids');
    assert.equal(feed.hallSales().length, 1);
    quiet(clock, halls, 20_000);
    assert.deepEqual(halls.now(), []);
    assert.deepEqual(told.at(-1), []);
    assert.deepEqual(cars(), [[1, 'closed', last], [2, 'closed', last], [3, 'closed', last]]);
    assert.equal(feed.hallCars('mh')[2]!.sale!.bid, 9_000, 'with the last bid seen on it');
    assert.deepEqual(feed.hallSales(), [], 'no reminder of it');
    assert.equal(feed.snapshot().marhaba!.cars, 0);
    // Marhaba's lists give one more car of that sale only now.
    store.saveMhCar(car(4, 2020, 'KIA', 'RIO'), null, new Date(clock.at).toISOString());
    feed.refresh();
    assert.deepEqual(cars().at(-1), [4, 'closed', last]);
    // The room still shows its last car, then the first one; a page just opened, the first one and those to come: nothing new.
    clock.at += MIN;
    halls.report('mh', [block(16, 'HONDA CIVIC', 2019)], 'b');
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 5 * MIN)], 'b');
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 3], whole: true })], 'c');
    quiet(clock, halls, MIN);
    assert.deepEqual(halls.now(), []);
    // The server starts again: it is still over.
    const again = make();
    try {
      assert.deepEqual(again.halls.now(), []);
      quiet(clock, again.halls, MIN);
      assert.deepEqual(cars(again.feed).map((c) => c[1]), ['closed', 'closed', 'closed', 'closed']);
      // One more car comes up after all: the sale goes on.
      again.halls.report('mh', [block(17, 'KIA RIO', 2020, 0, { bid: 7_000 })], 'b');
      assert.deepEqual(at(again.halls.now()), [[1874, 17, 4, false]]);
      assert.deepEqual(cars(again.feed), [[1, 'open', null], [2, 'open', null], [3, 'open', null], [4, 'open', null]]);
      assert.equal(again.feed.hallCars('mh')[3]!.sale!.bid, 7_000);
      const end = new Date(clock.at).toISOString();
      quiet(clock, again.halls, ENDED_MS + 20_000);
      assert.deepEqual(cars(again.feed).map((c) => c[2]), [end, end, end, end]);
    } finally {
      again.halls.stop();
    }
  } finally {
    halls.stop();
    store.close();
  }
});

test('the last car of a sale: the only one the room still listed, whatever number its house gives; never in the dark, nor during a pause', () => {
  const { store, clock, make } = hallOf(three);
  const { feed, halls } = make();
  const over = () => feed.hallCars('mh').some((l) => l.sale!.over);
  try {
    // 80 cars in the sale, by its page. A room whose list is not whole, then has gone: the others may still be to come.
    halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2] })], 'a');
    clock.at += MIN;
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)], 'a');
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(over(), false);
    // The room says that one car is left, and it comes up, during a pause.
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [3], whole: true })], 'a');
    clock.at += MIN;
    halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 0, { pause: { prayer: true, left: 20 * MIN, age: 0 } })], 'a');
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(over(), false, 'paused: its last bids are still to come');
    quiet(clock, halls, 15 * MIN);
    assert.equal(over(), true);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the last car of a sale, though the one before it was never seen, or showed no list', () => {
  for (const before of [[], [block(15, 'TOYOTA CAMRY', 2014)]]) {
    const { store, clock, make } = hallOf(three);
    const { feed, halls } = make();
    const over = () => feed.hallCars('mh').some((l) => l.sale!.over);
    try {
      halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, 0, { next: [2, 3], whole: true })], 'a');
      quiet(clock, halls, ENDED_MS * 2);
      assert.equal(over(), false);
      for (const b of before) {
        halls.report('mh', [b], 'a');
        quiet(clock, halls, ENDED_MS * 2);
        assert.equal(over(), false, 'one car is still to come, though its room no longer shows the list');
      }
      halls.report('mh', [block(16, 'HONDA CIVIC', 2019)], 'a');
      quiet(clock, halls, ENDED_MS * 2);
      assert.equal(over(), true);
    } finally {
      halls.stop();
      store.close();
    }
  }
});

test('the server starts again while the last car is on the block: whether others are to come is not known until its room says it again', () => {
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 14, '3': 16 }, undefined, 16));
  const first = make();
  first.halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 0, { bid: 9_000 })], 'a');
  const up = new Date(clock.at).toISOString();
  quiet(clock, first.halls, 20_000);
  first.halls.stop();
  clock.at += ENDED_MS;
  const { feed, halls, log } = make();
  const civic = () => feed.hallCars('mh')[1]!;
  try {
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(civic().status, 'open');
    halls.report('mh', [block(16, 'HONDA CIVIC', 2019, ENDED_MS, { bid: 9_500, bidAge: 0 })], 'a');
    assert.equal(civic().sale!.bid, 9_500);
    const last = new Date(clock.at).toISOString();
    quiet(clock, halls, ENDED_MS + 20_000);
    assert.deepEqual([civic().status, civic().sale!.up, civic().sale!.over], ['closed', up, last]);
    assert.equal(log.at(-1), `halls: the mh sale 1874 ended with its run 16, last seen at ${last}`);
    // Its room lists more cars after all, with the same one on the block.
    halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 0, { next: [77_777], whole: true })], 'b');
    assert.equal(civic().status, 'open');
    assert.deepEqual(at(halls.now()), [[1874, 16, 3, false]]);
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(civic().status, 'open', 'cars are still to come, though this one has the last place the house announced');
  } finally {
    halls.stop();
    store.close();
  }
});

test('a house that counts fewer cars than it puts in its sale: the sale does not end at that count', () => {
  const { store, clock, make } = hallOf((s) =>
    saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 1, '2': 2 }, undefined, 2),
  );
  const { feed, halls } = make();
  const over = () => feed.hallCars('mh').some((l) => l.sale!.over);
  try {
    // A room that shows no list of the cars to come.
    halls.report('mh', [block(2, 'TOYOTA CAMRY', 2014)], 'a');
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(over(), false, 'two cars by its house, but the site has three');
    halls.report('mh', [block(3, 'HONDA CIVIC', 2019)], 'a');
    quiet(clock, halls, ENDED_MS * 2);
    assert.equal(over(), true);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a pause as a room words it, and the end its countdown gives', () => {
  for (const words of ['Prayer Break', 'PRAYER TIME', 'Break for salah', 'استراحة الصلاة']) assert.equal(isPrayer(words), true, words);
  for (const words of ['Lunch Break', 'Auction Paused', 'Short spray', '']) assert.equal(isPrayer(words), false, words);
  assert.equal(countdownIn('12:30'), 750_000);
  assert.equal(countdownIn(' ١٢:٣٠ '), 750_000);
  assert.equal(countdownIn('75:00'), 75 * MIN);
  for (const text of ['8', '08:60', '01:12:30', 'Resume In: 12:30', '']) assert.equal(countdownIn(text), null, text);

  const t = START;
  const end = pauseEnd(null, 750_000, t)!;
  assert.equal(end, t + 750_000);
  // Read again and again, a little sooner or later: the same end.
  assert.equal(pauseEnd(end, 749_000, t + 1_900), end);
  assert.equal(pauseEnd(end, 742_000, t + 7_100), end);
  assert.equal(pauseEnd(end, 722_000, t + 80_000), end, 'the countdown of a hidden tab runs late');
  // The house changes it.
  assert.equal(pauseEnd(end, 20 * MIN, t + MIN), t + 21 * MIN);
  assert.equal(pauseEnd(end, 60_000, t + MIN), t + 2 * MIN);
  // The last ten seconds, then the room turns round from ten to one: the end stays, and passes.
  assert.equal(pauseEnd(end, 4_000, end - 4_000), end);
  assert.equal(pauseEnd(end, 9_000, end + 3 * MIN), end);
  // A pause with no end shows that countdown too: it says nothing.
  assert.equal(pauseEnd(null, 7_000, t), null);
  assert.equal(pauseEnd(end, 7_000, t + MIN), null, 'the end known before is not that one any more');
  // A new end after the one that passed.
  assert.equal(pauseEnd(end, 5 * MIN, end + MIN), end + 6 * MIN);
});

/** The pauses the site was told, as [for the prayer, minutes until the end], null while the sale goes on. */
const pausesOf = (told: HallNow[][], from: number) =>
  told.map((h) => h[0]?.pause ?? null).map((p) => p && [p.prayer, p.until === null ? null : Math.round((Date.parse(p.until) - from) / 1_000)]);

test('what the browser kept to itself is told again at once, when it starts to feed the site', () => {
  const r: Room = { branch: 'Sharjah Al Sajaa Branch', lane: null, run: 14, lot: null, name: 'NISSAN ROGUE', year: 2016, photo: null, amount: 12_000, aed: true, green: null, next: [], whole: false, pause: null };
  const teller = hallTeller();
  let now = 1_000_000;
  const look = () => teller.look([r], now).tell?.length ?? 0;
  assert.equal(look(), 1);
  teller.heard();
  now += 1_000;
  assert.equal(look(), 0, 'nothing new to tell');
  teller.anew();
  assert.equal(look(), 1);
  // The server did not hear, and is given time; not when what was told never went to it.
  teller.missed(now);
  assert.equal(look(), 0);
  teller.anew();
  assert.equal(look(), 1);
  // The end of a sale, which counts once it has stayed 75 seconds.
  const ender = endTeller();
  const ends = () => ender.look('room', 'a', now).tell;
  assert.equal(ends(), false);
  now += 75_000;
  assert.equal(ends(), true);
  ender.heard();
  now += 600_000;
  assert.equal(ends(), false, 'heard');
  ender.anew();
  assert.equal(ends(), false);
  now += 75_000;
  assert.equal(ends(), true);
});

test('a pause of the sale, from the room to the site: at once, with its end, and the sale is not lost meanwhile', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  const teller = hallTeller();
  const from = clock.at;
  const show = (run: number, name: string, year: number, amount: number | null, pause: Pause | null, ms: number) => {
    const r: Room = { branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, photo: null, amount, aed: amount === null ? null : true, green: null, next: [], whole: false, pause };
    const end = clock.at + ms;
    for (;;) {
      const { tell, again } = teller.look([r], clock.at);
      if (tell) {
        const said = blocksOf(JSON.parse(JSON.stringify({ house: 'mh', page: 'a', blocks: tell })))!;
        halls.report(said.house, said.blocks, said.page);
      }
      halls.check();
      if (again === null || clock.at + again > end) break;
      clock.at += Math.max(1, again);
    }
    clock.at = end;
    halls.check();
  };
  show(14, 'NISSAN ROGUE', 2016, 12_000, null, MIN);
  assert.deepEqual(pausesOf(told, from).at(-1), null);
  const events = told.length;
  // Fifteen minutes: longer than a still room is believed.
  const until = clock.at + 15 * MIN;
  show(14, 'NISSAN ROGUE', 2016, 12_000, { prayer: true, until }, 14 * MIN);
  assert.equal(told.length, events + 1, 'said once, however long it lasts');
  assert.deepEqual(pausesOf(told, from).at(-1), [true, 16 * 60]);
  assert.equal(halls.now()[0]!.lost, false);
  // The room is a little late to resume; then the sale goes on with the same car.
  show(14, 'NISSAN ROGUE', 2016, 12_000, { prayer: true, until }, 3 * MIN);
  assert.equal(told.length, events + 1);
  show(14, 'NISSAN ROGUE', 2016, 12_000, null, 1_000);
  assert.deepEqual(pausesOf(told, from).at(-1), null);
  assert.equal(told.length, events + 2);
  assert.equal(halls.now()[0]!.lost, false);

  // A pause without an end, then one that a page forgot to leave: after a while it is not believed any more.
  show(15, 'TOYOTA CAMRY', 2014, 8_000, { prayer: false, until: null }, 20 * MIN);
  assert.deepEqual([pausesOf(told, from).at(-1), halls.now()[0]!.lost, halls.now()[0]!.id], [[false, null], false, 2]);
  show(15, 'TOYOTA CAMRY', 2014, 8_000, { prayer: false, until: null }, 40 * MIN);
  assert.deepEqual([halls.now()[0]!.pause, halls.now()[0]!.lost], [null, true]);
  halls.stop();
  store.close();
});

test('a pause seen by several people: one page cannot bring it back, nor end it before the others', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  const from = clock.at;
  const say = (page: string, pause: Block['pause'], over: Partial<Block> = {}, run = 14) =>
    halls.report('mh', [run === 14 ? block(14, 'NISSAN ROGUE', 2016, clock.at - from, { ...(pause !== undefined && { pause }), ...over }) : block(run, 'TOYOTA CAMRY', 2014, 0, { ...(pause !== undefined && { pause }), ...over })], page);
  const now = () => pausesOf([halls.now()], from)[0];
  say('a', null);
  say('b', null);
  clock.at += MIN;
  say('a', { prayer: true, left: 10 * MIN, age: 0 });
  assert.deepEqual(now(), [true, 660]);
  // Another page has not shown it yet, a third has an extension that knows nothing of pauses, a fourth reads its end late.
  say('b', null);
  say('old', undefined, { bid: 9_000, bidAge: 500 });
  assert.deepEqual(now(), [true, 660], 'a bid of the last second before it');
  const events = told.length;
  clock.at += 2_000;
  say('b', { prayer: true, left: 10 * MIN, age: 0 });
  say('c', { prayer: true, left: null, age: 0 });
  say('d', { prayer: true, left: 11 * MIN, age: 0 });
  assert.deepEqual([now(), told.length], [[true, 660], events]);
  // The house makes it longer.
  clock.at += MIN;
  say('b', { prayer: true, left: 20 * MIN, age: MIN });
  assert.deepEqual(now(), [true, 122 + 20 * 60]);
  // It resumes: the first page to say so is believed, one that stopped following the sale is not listened to.
  clock.at += 3 * MIN;
  say('a', null);
  assert.equal(now(), null);
  say('d', { prayer: true, left: 7 * MIN, age: 4 * MIN });
  assert.equal(now(), null);
  assert.equal(told.length, events + 2);

  // The next pause; everyone leaves the room: it lasts until the end it gave, then nobody follows the sale.
  clock.at += 30 * MIN;
  say('a', { prayer: false, left: 5 * MIN, age: 0 });
  clock.at += 3 * MIN;
  halls.check();
  assert.deepEqual([halls.now()[0]!.lost, halls.now()[0]!.pause?.prayer], [true, false]);
  clock.at += 3 * MIN;
  halls.check();
  assert.deepEqual([halls.now()[0]!.lost, halls.now()[0]!.pause], [true, null]);

  // Again; the page is opened anew after it: its word counts once the first is gone. So does a bid made since, or the next car,
  // even from an extension that knows nothing of pauses.
  say('a', { prayer: true, left: 30 * MIN, age: 0 });
  clock.at += 20_000;
  say('e', null);
  assert.notEqual(now(), null);
  clock.at += 80_000;
  say('e', null);
  assert.equal(now(), null);
  clock.at += MIN;
  say('a', { prayer: true, left: 30 * MIN, age: 0 });
  clock.at += MIN;
  say('old', undefined, { bid: 9_500, bidAge: 1_000 });
  assert.equal(now(), null);
  clock.at += MIN;
  say('a', { prayer: true, left: 30 * MIN, age: 0 });
  clock.at += MIN;
  say('old', undefined, {}, 15);
  assert.deepEqual([now(), halls.now()[0]!.id], [null, 2]);
  // The next car shows during the pause: it goes on.
  clock.at += MIN;
  halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, MIN, { pause: { prayer: true, left: 10 * MIN, age: 0 } })], 'a');
  clock.at += 20_000;
  halls.report('mh', [block(16, 'HONDA CIVIC', 2019, 0, { pause: { prayer: true, left: 10 * MIN - 20_000, age: 20_000 } })], 'a');
  assert.deepEqual([halls.now()[0]!.id, halls.now()[0]!.pause?.prayer], [3, true]);
  halls.stop();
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

test('a car the site does not have, and another of its name and year in the sale: never taken for it', () => {
  // Three Altimas of 2018 on the site: one passed long ago, one comes much later, one next. The house added others to the sale
  // last, which the site does not have: 91, 92 and 93.
  const cars = [car(1, 2018, 'NISSAN', 'ALTIMA'), car(2, 2016, 'NISSAN', 'ROGUE'), car(3, 2018, 'NISSAN', 'ALTIMA'), car(4, 2018, 'NISSAN', 'ALTIMA'), car(5, 2020, 'KIA', 'RIO')];
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, cars, {}, undefined, 20));
  const { halls } = make();
  const where = () => at(halls.now()).map(([, run, id]) => [run, id]);
  const altima = (run: number, next: number[], over: Partial<Block> = {}) => {
    clock.at += MIN;
    halls.report('mh', [block(run, 'NISSAN ALTIMA', 2018, 0, { next, ...over })]);
    clock.at += 6_000;
    halls.check();
    return where();
  };
  assert.deepEqual(altima(10, [2, 91, 3, 92, 4, 5]), [[10, 1]], 'the only one no longer to come');
  clock.at += MIN;
  halls.report('mh', [block(11, 'NISSAN ROGUE', 2016, 0, { next: [91, 3, 92, 4, 5] })]);
  assert.deepEqual(where(), [[11, 2]]);
  // A car of the name of one passed, and of two to come: by the number that left the list, it is none of them.
  assert.deepEqual(altima(12, [3, 92, 4, 5]), [[12, null]]);
  // Then one the site has, one it does not, just after it, and one it has again.
  assert.deepEqual(altima(13, [92, 4, 5]), [[13, 3]]);
  assert.deepEqual(altima(14, [4, 5]), [[14, null]]);
  // One added at the last moment, never listed: no number, and nothing to be taken for.
  assert.deepEqual(altima(15, [4, 5]), [[15, null]]);
  // The page may give the number itself, and another one be a car behind.
  assert.deepEqual(altima(16, [5], { lot: 4 }), [[16, 4]]);
  assert.deepEqual(altima(17, [5], { lot: 93 }), [[17, null]]);
  halls.stop();
  store.close();
});

test('the server just started: the car of that name whose turn may have come, not one that passed or is far in the order', () => {
  const cars = [car(1, 2018, 'NISSAN', 'ALTIMA'), car(2, 2018, 'NISSAN', 'ALTIMA'), car(3, 2020, 'KIA', 'RIO')];
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, cars, { '1': 3, '2': 40, '3': 90 }, undefined, 100));
  const { halls } = make();
  halls.report('mh', [block(20, 'NISSAN ALTIMA', 2018)]);
  assert.deepEqual(at(halls.now()), [[1874, 20, null, false]]);
  clock.at += MIN;
  halls.report('mh', [block(21, 'KIA RIO', 2020)]);
  assert.deepEqual(at(halls.now()), [[1874, 21, null, false]]);
  // Two places from its own: the house changed its order.
  clock.at += 20 * MIN;
  halls.report('mh', [block(38, 'NISSAN ALTIMA', 2018, 11_000)]);
  assert.deepEqual(at(halls.now()), [[1874, 38, 2, false]]);
  halls.stop();
  store.close();
});

test('the number of the car that came up, by the list it left', () => {
  assert.equal(cameUp([5, 6, 7, 8], [6, 7, 8], 1), 5);
  assert.equal(cameUp([5, 6, 7, 8], [8], 3), 7, 'three cars later');
  assert.equal(cameUp([5], [], 1), 5, 'the last one');
  assert.equal(cameUp([5, 6, 7], [5, 6, 7], 1), null, 'a car never listed');
  assert.equal(cameUp([5, 6, 7], [7], 1), null, 'another withdrawn at the same moment: which one?');
  assert.equal(cameUp([5, 6, 7], [9, 10], 1), null, 'another sale');
  assert.equal(cameUp([], [6, 7], 1), null, 'nothing known before');
  assert.equal(cameUp([5, 6, 7], [6, 7], 0), null);
  assert.equal(cameUp([6, 7], [5, 6, 7], -1), null, 'back to the car before');
  assert.equal(cameUp([5, 6, 7], [6, 9, 7], 1), 5, 'one added further on');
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

/** A car of Al Qaryah, in the sale of that evening; its lane, when its page says it. */
const aqCar = (lot: number, run: number | null, name: [make: string, model: string, year: number] = ['JEEP', 'Cherokee', 2021], lane: string | null = null): AqCar => ({
  lot,
  run,
  lane,
  sale: { at: '2026-12-18T14:45:00.000Z', read: Date.parse(BEFORE), place: 'ACA - Ind 2', own: true },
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
  block(run, name, year, 0, { branch: 'ACA - Ind 2', lane: 'a', lot, ...over });

test('Al Qaryah’s hall, whose room gives the car’s own number', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars([aqCar(900001, 5), aqCar(900002, 6), aqCar(900003, 7), aqCar(900004, 12)], BEFORE));
  const { halls, feed } = make();
  const where = () => halls.now().map((x) => [x.house, x.run, x.id, x.next]);
  assert.deepEqual(halls.report('aq', [aqBlock(5, 900001)]), [{ sale: 20261218, lane: 'a' }]);
  assert.deepEqual(where(), [['aq', 5, 900001, []]]);
  // Sold or left aside, whichever: the room is at the next car, and so is the site. Three cars of the same name do not matter.
  clock.at += MIN;
  assert.deepEqual(halls.report('aq', [aqBlock(6, 900002)]), [{ sale: 20261218, lane: 'a' }]);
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
  assert.deepEqual(halls.report('aq', [aqBlock(9, 900077, 'Ford Edge', 2019)]), [{ sale: 20261218, lane: 'a' }]);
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
  // Nor when it has its name and year too.
  clock.at += MIN;
  halls.report('aq', [aqBlock(8, 900002, 'Ford Edge', 2019)]);
  assert.deepEqual(at(halls.now()), [[20261218, 8, null, false]]);
  halls.stop();
  store.close();
});

/** The address its room gives of a photo, at one of the sizes it asks. */
const aqShot = (n: number, size = '1200x675') => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/${size}/assets/2026/12/19/${n}-myFile-${n}.jpeg`;
const EDGE = ['FORD', 'Edge', 2019] as [string, string, number];
const KIA = ['KIA', 'Sportage', 2020] as [string, string, number];

test('a car its house calls at a number nobody had is known by its photo, never by that of the one before', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars(
      [
        { ...aqCar(900001, 5), photo: aqShot(1) },
        { ...aqCar(900002, 6, EDGE), photo: aqShot(2) },
        { ...aqCar(900003, 7, EDGE), photo: aqShot(3) },
        { ...aqCar(900004, 20, KIA), photo: aqShot(4) },
        { ...aqCar(900005, 21, KIA), photo: aqShot(4) },
        { ...aqCar(900006, 22, KIA), photo: aqShot(6) },
      ],
      BEFORE,
    ),
  );
  const { halls, feed } = make();
  /** The car the site takes it for, and whether it shows a photo of its own for want of one. */
  const say = (run: number, [make, model, year]: [string, string, number], photo?: string, after = MIN) => {
    clock.at += after;
    halls.report('aq', [aqBlock(run, null, `${make} ${model}`, year, photo ? { photo } : {})], 'a');
    return [halls.now()[0]!.id, !!halls.now()[0]!.photo];
  };
  const places = () => Object.fromEntries(feed.hallCars('aq').map((l) => [l.id - 900_000, `${l.sale!.run}${l.sale!.up ? ' up' : ''}${l.sale!.done ? ' over' : ''}`]));
  assert.deepEqual(say(5, ['JEEP', 'Cherokee', 2021], aqShot(1)), [900001, false]);
  assert.deepEqual(say(12, EDGE), [null, false], 'two of that name and year: which one, nobody says');
  assert.deepEqual(say(12, EDGE, aqShot(3, '400x300'), 1_000), [900003, false]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(places(), { 1: '5 up over', 2: '6 over', 3: '12 up', 4: '20', 5: '21', 6: '22' });
  // The room shows the next one, with the photo of the one before for a moment.
  assert.deepEqual(say(13, EDGE, aqShot(3)), [null, false]);
  assert.deepEqual(say(13, EDGE, aqShot(3), 1_000), [null, false]);
  assert.deepEqual(say(13, EDGE, aqShot(2), 1_000), [900002, false], 'its own');
  // Two cars with that photo; that of a car of another year; that of none.
  assert.deepEqual(say(14, KIA, aqShot(4)), [null, true]);
  assert.deepEqual(say(15, ['KIA', 'Sportage', 2021], aqShot(6)), [null, true]);
  assert.deepEqual(say(16, KIA, aqShot(7)), [null, true]);
  halls.stop();
  store.close();
});

test('a car known by its name, then by its photo: a page that lags, or saw it come up earlier, changes nothing, and its lane goes on as it was', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars(
      [
        { ...aqCar(900001, 5, EDGE), photo: aqShot(1) },
        { ...aqCar(900002, 6, EDGE), photo: aqShot(2) },
        { ...aqCar(900003, 30, EDGE), photo: aqShot(3) },
        { ...aqCar(900004, 7, EDGE), photo: aqShot(4) },
        { ...aqCar(900005, 20), photo: aqShot(5) },
      ],
      BEFORE,
    ),
  );
  const { halls } = make();
  const say = (run: number, photo: number | null, after: number, over: Partial<Block> = {}, page = 'a') => {
    clock.at += after;
    halls.report('aq', [aqBlock(run, null, 'Ford Edge', 2019, { ...(photo !== null && { photo: aqShot(photo) }), ...over })], page);
    const { id, reached = null } = halls.now()[0]!;
    return [id, reached];
  };
  halls.report('aq', [aqBlock(20, null)], 'a');
  // Called back, one after the other.
  assert.deepEqual(say(5, 1, MIN, { age: 12_000 }), [900001, 20]);
  assert.deepEqual(say(6, 1, MIN), [900002, 20], 'still under the photo of the one before');
  assert.deepEqual(say(6, 3, 2_000, { age: 8_000 }), [900003, 20], 'its own: another car, on the block since before the site heard of it');
  assert.deepEqual(say(6, 1, 1_000, {}, 'b'), [900003, 20], 'a page that shows that of the one before still');
  assert.deepEqual(say(7, null, MIN), [900004, null], 'the third in a row: the lane goes on from there');
  assert.deepEqual(say(7, 4, 1_000), [900004, null], 'its name had told right');
  assert.deepEqual(say(7, 2, 1_000, {}, 'b'), [900004, null], 'another photo, on another page: the first one stands');
  halls.stop();
  store.close();
});

test('two cars their house gives the same number, one right after the other: each has its turn', () => {
  for (const its of ['both on the site', 'the second one not', 'neither']) {
    const { store, clock, make } = hallOf((s) =>
      s.keepAqCars(
        [
          { ...aqCar(900001, 5), photo: aqShot(1) },
          ...(its === 'neither' ? [] : [{ ...aqCar(900002, 6, EDGE), photo: aqShot(2) }]),
          ...(its === 'both on the site' ? [{ ...aqCar(900003, 6, KIA), photo: aqShot(3) }] : []),
          { ...aqCar(900004, 7, ['FORD', 'Escape', 2019]), photo: aqShot(4) },
          aqCar(900005, 30, ['KIA', 'Rio', 2018]),
        ],
        BEFORE,
      ),
    );
    const { halls, feed } = make();
    const say = (name: string, year: number, bid: number, photo: number | null, after: number) => {
      clock.at += after;
      halls.report('aq', [aqBlock(6, null, name, year, { bid, ...(photo !== null && { photo: aqShot(photo) }) })], 'a');
      const h = halls.now()[0]!;
      return [h.id, h.photo?.sheet ?? null];
    };
    const kept = (lot: number) => {
      const s = feed.hallCars('aq').find((l) => l.id === lot)?.sale;
      return s && [s.run, s.given ?? null, !!s.up, !!s.done, s.bid ?? null];
    };
    const [edge, kia] = [its === 'neither' ? null : 900002, its === 'both on the site' ? 900003 : null];
    const shown = (id: number | null, n: number) => (id === null ? photoOf('aq', aqShot(n))!.sheet : null);
    clock.at += MIN;
    halls.report('aq', [aqBlock(5, null)], 'a');
    assert.deepEqual(say('Ford Edge', 2019, 12_000, 2, MIN), [edge, shown(edge, 2)], its);
    const { since } = halls.now()[0]!;
    assert.deepEqual(say('FORD  EDGE', 2019, 12_000, 2, 25_000), [edge, shown(edge, 2)], 'the same one, written otherwise');
    if (edge) assert.deepEqual(say('Ford Edge SEL', 2019, 12_000, 2, 1_000), [edge, null], 'with its trim');
    assert.equal(halls.now()[0]!.since, since, its);
    // The next one, under the photo of the one before for a moment.
    assert.deepEqual(say('Kia Sportage', 2020, 4_000, 2, MIN), [kia, null], its);
    assert.deepEqual(say('Kia Sportage', 2020, 4_000, 3, 1_000), [kia, shown(kia, 3)], its);
    clock.at += 6_000;
    halls.check();
    if (edge) assert.deepEqual(kept(edge), [6, null, true, true, 12_000], its);
    if (kia) assert.deepEqual(kept(kia), [6, null, true, false, 4_000], its);
    const gone = () => halls.now()[0]!.gone?.map(({ run, make, bid }) => [run, make, bid]) ?? [];
    const before = edge ? [] : [[6, 'Ford', 12_000]];
    assert.deepEqual(gone(), before, its);
    halls.report('aq', [aqBlock(7, null, 'Ford Escape', 2019)], 'a');
    assert.deepEqual([halls.now()[0]!.id, gone()], [900004, kia ? [] : [[6, 'Kia', 4_000], ...before]], its);
    halls.stop();
    store.close();
  }
});

for (const shown of [true, false])
  test(`the room writes the run number of the next car, and its name a moment after: the one of that name there is not that car${shown ? '' : ' (no photo told)'}`, () => {
    const { store, clock, make } = hallOf((s) =>
      s.keepAqCars([{ ...aqCar(900001, 5, EDGE), photo: aqShot(1) }, { ...aqCar(900002, 6, KIA), photo: aqShot(2) }, { ...aqCar(900003, 8, EDGE), photo: aqShot(3) }], BEFORE),
    );
    const { halls, feed } = make();
    const say = (run: number, [make, model, year]: [string, string, number], bid: number, photo: number, after: number) => {
      clock.at += after;
      halls.report('aq', [aqBlock(run, null, `${make} ${model}`, year, { bid, ...(shown && { photo: aqShot(photo) }) })], 'a');
      return halls.now()[0]!.id;
    };
    const bids = () => feed.hallCars('aq').map((l) => [l.id - 900_000, l.sale!.run, !!l.sale!.up, l.sale!.bid ?? null]);
    assert.equal(say(5, EDGE, 12_000, 1, MIN), 900001);
    assert.equal(say(6, EDGE, 4_000, 2, MIN), shown ? null : 900003, 'its photo is not that of the one two places away');
    assert.equal(say(6, KIA, 4_000, 2, 200), 900002);
    assert.equal(say(6, KIA, 4_500, 1, 6_000), 900002, 'a page that still shows the photo before');
    assert.deepEqual(bids(), [[1, 5, true, 12_000], [2, 6, true, 4_500], [3, 8, false, null]]);
    // One the site does not have.
    say(7, KIA, 500, 7, MIN);
    assert.equal(say(7, ['NISSAN', 'Patrol', 2021], 500, 7, 200), null);
    assert.deepEqual([halls.now()[0]!.year, halls.now()[0]!.photo?.sheet, halls.now()[0]!.gone], [2021, shown ? photoOf('aq', aqShot(7))!.sheet : undefined, undefined]);
    halls.stop();
    store.close();
  });

test('its photo tells another car than its name had: that one is on the block, and the other is again as it was, its number no longer its own', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars([{ ...aqCar(900001, 5), photo: aqShot(1) }, { ...aqCar(900002, 6, EDGE), photo: aqShot(2) }, { ...aqCar(900003, 9, EDGE), photo: aqShot(3) }], BEFORE),
  );
  const { halls, feed, log } = make();
  const heard = bidsOf(feed);
  const say = (page: string, over: Partial<Block>, after = 1_000) => {
    clock.at += after;
    halls.report('aq', [aqBlock(6, null, 'Ford Edge', 2019, over)], page);
    return halls.now()[0]!.id;
  };
  const its = (lot: number) => {
    const { run, given = null, up, done, bid = null, lane } = feed.hallCars('aq').find((l) => l.id === lot)!.sale!;
    return [run, given, !!up, !!done, bid, lane];
  };
  halls.report('aq', [aqBlock(5, null)], 'a');
  assert.equal(say('a', { bid: 12_000, green: false }, MIN), 900002, 'by its number and its name');
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(its(900002), [6, null, true, false, 12_000, 'a']);
  assert.equal(say('a', { bid: 12_000, green: false, photo: aqShot(3) }), 900003);
  assert.deepEqual(its(900002).slice(0, 5), [6, null, false, false, null]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual([its(900002).slice(0, 5), its(900003)], [[null, 6, false, false, null], [6, null, true, false, 12_000, 'a']]);
  assert.deepEqual(heard, [['aq-900002', 12_000], ['aq-900003', 12_000]]);
  assert.equal(log.filter((l) => /another one than its name had told/.test(l)).length, 1);
  // Somebody else in that room, whose extension does not say the photo yet: it is still that one.
  assert.equal(say('b', {}), 900003);
  assert.equal(say('a', { bid: 13_000, photo: aqShot(3) }), 900003);
  assert.deepEqual([its(900002)[4], its(900003)[4]], [null, 13_000]);
  halls.stop();
  store.close();
});

test('a car the site does not have, of the name and the year of one a few places away: its photo, which is not that one’s, tells it apart', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars(
      [
        { ...aqCar(900001, 5), photo: aqShot(1) },
        { ...aqCar(900002, 7, EDGE), photo: aqShot(2) },
        { ...aqCar(900003, 15, EDGE), photo: aqShot(3) },
        aqCar(900004, 18, KIA),
        aqCar(900005, 30),
      ],
      BEFORE,
    ),
  );
  const { halls, feed, log } = make();
  const say = (page: string, run: number, [make, model, year]: [string, string, number], over: Partial<Block> = {}, after = 1_000) => {
    clock.at += after;
    halls.report('aq', [aqBlock(run, null, `${make} ${model}`, year, over)], page);
    return halls.now()[0]!.id;
  };
  const stay = () => {
    clock.at += 6_000;
    halls.check();
  };
  const its = (lot: number) => {
    const { run, up, done, bid = null } = feed.hallCars('aq').find((l) => l.id === lot)!.sale!;
    return [run, !!up, !!done, bid];
  };
  const JEEP: [string, string, number] = ['JEEP', 'Cherokee', 2021];
  assert.equal(say('a', 5, JEEP), 900001);
  assert.equal(say('a', 8, EDGE, { bid: 12_000 }, MIN), 900002, 'by its name alone, one place away: nothing says otherwise yet');
  stay();
  assert.deepEqual(its(900002), [8, true, false, 12_000]);
  assert.equal(say('a', 8, EDGE, { bid: 12_000, photo: aqShot(8) }), null);
  assert.deepEqual(its(900002), [7, false, false, null], 'as it was before');
  const { run, make: ford, model, year, photo, bid } = halls.now()[0]!;
  assert.deepEqual([run, ford, model, year, photo, bid], [8, 'Ford', 'Edge', 2019, photoOf('aq', aqShot(8)), 12_000]);
  assert.equal(log.filter((l) => /another one than its name had told/.test(l)).length, 1);
  assert.equal(say('b', 8, EDGE, { bid: 12_000 }), null, 'a page that does not say the photo');
  assert.equal(say('a', 8, EDGE, { bid: 13_000, photo: aqShot(8) }), null);
  stay();
  // Its turn is not that of the other one: that one is over once the hall is well past it.
  assert.equal(say('a', 9, JEEP, {}, MIN), null);
  stay();
  assert.deepEqual([its(900002), halls.now()[0]!.gone?.map((g) => [g.run, g.bid, !!g.photo])], [[7, false, false, null], [[8, 13_000, true]]]);
  // The room shows the photo from the start; then one that its house calls at its own number, by another of its photos.
  assert.equal(say('a', 14, EDGE, { photo: aqShot(9) }, MIN), null);
  stay();
  assert.deepEqual(its(900002), [7, false, true, null]);
  assert.equal(say('a', 15, EDGE, { photo: aqShot(10) }, MIN), 900003);
  assert.equal(say('a', 15, EDGE, { photo: aqShot(10) }), 900003);
  // One the site has no photo of: its name tells.
  assert.equal(say('a', 17, KIA, { photo: aqShot(11) }, MIN), 900004);
  assert.equal(say('a', 17, KIA, { photo: aqShot(11) }), 900004);
  assert.equal(log.filter((l) => /another one than its name had told/.test(l)).length, 1);
  halls.stop();
  store.close();
});

test('a car called back at the number its house gave it, by another of its photos: it is that one', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars([{ ...aqCar(900001, 5), photo: aqShot(1) }, { ...aqCar(900002, 6, EDGE), photo: aqShot(2) }, { ...aqCar(900003, 6, KIA), photo: aqShot(3) }, aqCar(900004, 30)], BEFORE),
  );
  const { halls, feed, log } = make();
  const say = (run: number, [make, model, year]: [string, string, number], photo: string) => {
    clock.at += MIN;
    halls.report('aq', [aqBlock(run, null, `${make} ${model}`, year, { photo, age: 12_000 })], 'a');
    clock.at += 6_000;
    halls.check();
    return halls.now()[0]!.id;
  };
  assert.equal(say(5, ['JEEP', 'Cherokee', 2021], aqShot(1)), 900001);
  assert.equal(say(6, EDGE, aqShot(2)), 900002);
  assert.equal(say(7, ['JEEP', 'Cherokee', 2021], aqShot(7)), null);
  const { run, given } = feed.hallCars('aq').find((l) => l.id === 900003)!.sale!;
  assert.deepEqual([run, given], [null, 6], 'its number is that of the other one: it comes later');
  assert.equal(say(6, KIA, aqShot(9)), 900003);
  assert.equal(say(6, KIA, aqShot(9)), 900003, 'and still is, a moment later');
  assert.deepEqual(log.filter((l) => /another one than its name had told/.test(l)), []);
  halls.stop();
  store.close();
});

test('a photo that is not that of the car on the block says nothing of one known by its number, nor of the car that was there before', () => {
  const { store, clock, make } = hallOf((s) =>
    s.keepAqCars(
      [
        { ...aqCar(900001, 5), photo: aqShot(1) },
        { ...aqCar(900002, 7, EDGE), photo: aqShot(2) },
        { ...aqCar(900003, 14, EDGE), photo: aqShot(3) },
        { ...aqCar(900004, 18, KIA), photo: aqShot(4) },
        { ...aqCar(900005, 22, EDGE), photo: aqShot(5) },
        aqCar(900006, 30),
      ],
      BEFORE,
    ),
  );
  const { halls, feed, log } = make();
  const say = (run: number, [make, model, year]: [string, string, number], over: Partial<Block> = {}, after = MIN) => {
    clock.at += after;
    halls.report('aq', [aqBlock(run, null, `${make} ${model}`, year, over)], 'a');
    clock.at += 6_000;
    halls.check();
    return halls.now()[0]!.id;
  };
  const its = (lot: number) => {
    const { run, up, done, bid = null } = feed.hallCars('aq').find((l) => l.id === lot)!.sale!;
    return [run, !!up, !!done, bid];
  };
  const JEEP: [string, string, number] = ['JEEP', 'Cherokee', 2021];
  assert.equal(say(5, JEEP), 900001);
  // Its room gives its number at the house, then no longer: it is that one, whichever of its photos shows.
  assert.equal(say(8, EDGE, { lot: 900002, photo: aqShot(9), bid: 12_000 }), 900002);
  assert.equal(say(8, EDGE, { photo: aqShot(9), bid: 13_000 }), 900002);
  assert.deepEqual(its(900002), [8, true, false, 13_000]);
  // One known by its name alone, then another car under the same number: the photo is that of the other one.
  assert.equal(say(13, EDGE, { bid: 4_000 }), 900003);
  assert.equal(say(13, JEEP, { bid: 500, photo: aqShot(10) }), null);
  assert.deepEqual(its(900003), [13, true, true, 4_000], 'it had its turn');
  // The photo of a car the site does not have, then a page that tells none: the next car goes by its name, under the same number or not.
  assert.equal(say(17, JEEP, { photo: aqShot(11) }), null);
  assert.equal(say(17, KIA), 900004);
  assert.equal(say(20, JEEP, { photo: aqShot(12) }), null);
  assert.equal(say(21, EDGE), 900005);
  assert.deepEqual(log.filter((l) => /another one than its name had told/.test(l)), []);
  halls.stop();
  store.close();
});

test('one of two cars under one number the hall is past, called at a number nobody had: by its name, unless the room shows another photo than its own', () => {
  for (const [photo, id] of [[undefined, 900003], [aqShot(3), 900003], [aqShot(9), null]] as const) {
    const { store, clock, make } = hallOf((s) =>
      s.keepAqCars([{ ...aqCar(900001, 20), photo: aqShot(1) }, { ...aqCar(900002, 6, EDGE), photo: aqShot(2) }, { ...aqCar(900003, 6, KIA), photo: aqShot(3) }, aqCar(900004, 30)], BEFORE),
    );
    const { halls } = make();
    halls.report('aq', [aqBlock(20, null, 'JEEP Cherokee', 2021)], 'a');
    clock.at += 6_000;
    halls.check();
    clock.at += MIN;
    halls.report('aq', [aqBlock(24, null, 'KIA Sportage', 2020, photo ? { photo } : {})], 'a');
    assert.equal(halls.now()[0]!.id, id, photo ?? 'no photo');
    halls.stop();
    store.close();
  }
});

test('Marhaba’s room just opened on a car the site does not have, of the name and the year of one two places away', () => {
  const cars = [{ ...car(1, 2018, 'NISSAN', 'ALTIMA'), photos: [mhPhotoIn(mhShot(1))!] }, car(2, 2020, 'KIA', 'RIO')];
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, cars, { '1': 40, '2': 60 }, undefined, 100));
  const { halls } = make();
  const say = (run: number, photo: string) => {
    clock.at += MIN;
    halls.report('mh', [block(run, 'NISSAN ALTIMA', 2018, 0, { photo })]);
    return halls.now()[0]!.id;
  };
  assert.equal(say(38, mhShot(5)), null);
  assert.equal(say(39, mhShot(1)), 1);
  halls.stop();
  store.close();
});

// ---------------------------------------------------------------- a sale on two lanes at once

/** Al Qaryah's sale on two lanes: runs 1 to 8 go to the first one, 41 to 48 to the second; as the cars' pages say it, or not
 *  known (`said` false). All of one name: the place tells them apart, as the room gives no lot number. */
const twoLanes = (said = true): AqCar[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 41, 42, 43, 44, 45, 46, 47, 48].map((run) => aqCar(900_000 + run, run, undefined, said ? (run < 41 ? 'a' : 'b') : null));
const onA = (run: number, over: Partial<Block> = {}) => aqBlock(run, null, undefined, undefined, { lane: 'a', ...over });
const onB = (run: number, over: Partial<Block> = {}) => aqBlock(run, null, undefined, undefined, { lane: 'b', branch: null, ...over });

/** What the site knows of that sale: where each lane stands, the run numbers of the cars whose turn is over, one car. */
const siteOf = ({ feed, halls }: { feed: ReturnType<typeof createFeed>; halls: ReturnType<typeof createHalls> }) => ({
  lanes: () => halls.now().map((x) => [x.lane, x.run, x.id, x.lost]),
  over: () => feed.snapshot().lots.flatMap((l) => (l.sale?.done ? [l.sale.run!] : [])).sort((a, b) => a - b),
  car: (run: number) => {
    const { lane, bid = null, green = null } = feed.snapshot().lots.find((l) => l.id === 900_000 + run)!.sale!;
    return [lane, bid, green];
  },
});

test('a lane that stands still while the other goes on: since when is said; once its last car has come up, it is over', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const { halls, told, log } = make();
  /** What a page that follows both says every twenty seconds for that long: a car a minute on the first lane, from that one on; the same one on
   *  the other, whose last move was `ago` before, as that page saw it. */
  const go = (halls: ReturnType<typeof createHalls>, ms: number, a: number, b: number, ago: number, over: Partial<Block> = {}) => {
    for (let t = 0; t < ms; t += 20_000) {
      const age = t % MIN;
      halls.report('aq', [onA(Math.min(7, a + Math.floor(t / MIN)), { age, bidAge: age, bid: 5_000 }), onB(b, { age: ago + t, bidAge: ago + t, bid: 4_000, green: false, ...over })], 'p');
      quiet(clock, halls, 20_000);
    }
  };
  const lane = (halls: ReturnType<typeof createHalls>, name: string) => {
    const { run, lost, still, ended } = halls.now().find((x) => x.lane === name)!;
    return [run, ended ? 'over' : lost ? 'lost' : 'on', still ?? ended ? (Date.parse((still ?? ended)!) - from) / 1_000 : null];
  };
  const from = clock.at;
  go(halls, 6 * MIN, 1, 42, 0);
  assert.deepEqual([lane(halls, 'a'), lane(halls, 'b')], [[6, 'on', null], [42, 'on', null]]);
  go(halls, 40_000, 7, 42, 6 * MIN);
  assert.deepEqual([lane(halls, 'a'), lane(halls, 'b')], [[7, 'on', null], [42, 'on', 0]]);
  assert.deepEqual(halls.ahead().map((h) => [h.lane, h.empty, h.soon[0]?.n]), [['a', null, 0], ['b', null, 0]], 'nobody is missing there');
  // Said once. Its light, then a bid: it moves.
  const events = told.length;
  halls.report('aq', [onA(7, { age: 40_000, bidAge: 40_000, bid: 5_000 }), onB(42, { age: 400_000, bidAge: 400_000, bid: 4_000, green: false })], 'p');
  assert.equal(told.length, events);
  halls.report('aq', [onA(7, { age: 41_000, bidAge: 41_000, bid: 5_000 }), onB(42, { age: 401_000, bidAge: 401_000, bid: 4_000, green: true, greenBid: 4_000 })], 'p');
  assert.deepEqual(lane(halls, 'b'), [42, 'on', null]);
  const lit = clock.at;
  go(halls, 6 * MIN + 40_000, 7, 42, 402_000, { green: true, greenBid: 4_000 });
  assert.deepEqual(lane(halls, 'b'), [42, 'on', (lit - from) / 1_000], 'since its light turned green');
  halls.report('aq', [onA(8, { age: 1_000 }), onB(42, { age: 900_000, bidAge: 0, bid: 4_500, green: true, greenBid: 4_000 })], 'p');
  assert.deepEqual(lane(halls, 'b'), [42, 'on', null]);

  // The server is off for a while: that page still knows for how long nothing has moved there, though a bid was made meanwhile.
  halls.stop();
  const bid = clock.at + MIN;
  clock.at += 8 * MIN;
  const later = make();
  assert.deepEqual(lane(later.halls, 'b'), [42, 'lost', null]);
  later.halls.report('aq', [onA(8, { age: 1_000 }), onB(42, { age: 900_000 + 8 * MIN, bidAge: 7 * MIN, bid: 5_000 })], 'p');
  assert.deepEqual(lane(later.halls, 'b'), [42, 'on', (bid - from) / 1_000]);

  // The last car of the first lane: it is there for a while, then that lane is over, though its page goes on with the other one.
  const last = clock.at;
  const over = [8, 'over', (last - from) / 1_000];
  /** The car at that run comes up on the other lane, or stands there for so long. The site has none after the eighth. */
  const b = (run: number, page = 'p', age = clock.at - last, stands = 1_000) => {
    const other = run > 48 ? { name: `KIA MODEL${run}`, year: 2020 } : {};
    later.halls.report('aq', [onA(8, { age, bidAge: age, bid: 5_000, green: false }), onB(run, { age: stands, bidAge: stands, bid: 4_000, ...other })], page);
  };
  for (const run of [43, 44, 45, 46, 47]) {
    b(run);
    quiet(clock, later.halls, run < 47 ? MIN : 50_000);
  }
  assert.deepEqual(lane(later.halls, 'a'), [8, 'on', null]);
  quiet(clock, later.halls, 30_000);
  b(47);
  assert.deepEqual([lane(later.halls, 'a'), lane(later.halls, 'b')], [over, [47, 'on', null]]);
  assert.deepEqual(later.halls.now().map((x) => [x.lane, x.lost]), [['a', true], ['b', false]], 'the one that sells comes last');
  assert.deepEqual(later.halls.ahead().map((h) => [h.lane, h.empty, h.soon.map((c) => c.id)]), [['b', null, [900_047, 900_048]]]);
  // The turn of its last car is over too: what became of it is said.
  assert.deepEqual([8, 47].map((run) => later.halls.bids()[`aq-${900_000 + run}`]).map((x) => [x?.on, x?.done, !!x?.result]), [[false, true, true], [true, false, false]]);
  // Its page still shows it, and says so every half minute: nothing of it is news.
  const heard = later.told.length;
  for (let i = 0; i < 4; i++) {
    b(47, 'p', undefined, 81_000 + i * 20_000);
    quiet(clock, later.halls, 20_000);
  }
  assert.deepEqual([lane(later.halls, 'a'), later.told.length], [over, heard]);
  // Nobody there for a while, then another page: it only knows that car since now, and nothing more is to come after it.
  quiet(clock, later.halls, 3 * MIN);
  b(48, 'q', 1_000);
  assert.deepEqual([lane(later.halls, 'a'), lane(later.halls, 'b')], [over, [48, 'on', null]]);
  // Two more, that the site does not have: told as such as long as that lane sells.
  const ahead = () => later.halls.ahead().map((h) => [h.lane, h.empty, h.unknown]);
  for (const run of [49, 50]) {
    quiet(clock, later.halls, MIN);
    b(run, 'q', 1_000);
  }
  quiet(clock, later.halls, MIN);
  assert.deepEqual(ahead(), [['b', null, 2]]);
  for (let min = 2; min <= 4; min++) {
    quiet(clock, later.halls, MIN);
    b(50, 'q', 1_000, min * MIN + 1_000);
  }
  assert.deepEqual([lane(later.halls, 'a'), lane(later.halls, 'b')], [over, [50, 'on', null]]);
  // The sale is over with that one: five minutes after something last moved there.
  quiet(clock, later.halls, 50_000);
  assert.equal(log.concat(later.log).some((m) => m.includes('ended')), false);
  quiet(clock, later.halls, 20_000);
  assert.deepEqual([later.halls.now(), later.log.filter((m) => m.includes('ended')).length], [[], 1]);
  later.halls.stop();
  store.close();
});

test('a room where nothing moves falls silent by itself: before the first bid, since when is said, not that nobody follows it', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars([1, 2, 3].map((run) => ({ ...aqCar(900_000 + run, run), start: 12_000 })), BEFORE));
  const { halls, feed, told } = make();
  const from = clock.at;
  /** A page of the room just loaded, as the extension follows it: it shows that car at that amount for so long. */
  const page = (name: string) => {
    const teller = hallTeller();
    return (ms: number, run: number, amount: number) => {
      const room: Room = { branch: 'ACA - Ind 2', lane: 'a', run, lot: 900_000 + run, name: 'Jeep Cherokee', year: 2021, photo: null, amount, aed: true, green: false, next: [], whole: false, pause: null };
      for (const end = clock.at + ms; clock.at < end; quiet(clock, halls, 10_000)) {
        const { tell } = teller.look([room], clock.at);
        if (tell) halls.report('aq', blocksOf(JSON.parse(JSON.stringify({ house: 'aq', page: name, blocks: tell })))!.blocks, name);
      }
    };
  };
  const state = () => {
    const { run, lost, still } = halls.now()[0]!;
    return [run, lost ? 'lost' : 'on', still ? (Date.parse(still) - from) / 1_000 : null];
  };
  const nobody = () => halls.ahead()[0]!.empty !== null;
  /** The site: the sale has not begun. */
  const before = () => {
    takeHalls(halls.now());
    return isBefore(lanesNow('aq', { id: 20261218 })[0]!, feed.snapshot().lots.map((l) => carOf(l, ALONE)));
  };
  const first = page('a');
  first(5 * MIN, 1, 12_000);
  assert.deepEqual([state(), nobody(), before()], [[1, 'on', null], false, true], 'its first car, at the price it opens at');
  first(5 * MIN, 1, 12_000);
  assert.deepEqual([state(), before()], [[1, 'on', 0], true]);
  assert.equal(nobody(), true, 'the extension may load it again: its page may have stopped');
  // Loaded again, by the extension or its reader: the same car at the same amount.
  const again = page('b');
  again(7 * MIN, 1, 12_000);
  assert.deepEqual(state(), [1, 'on', 0]);
  again(3 * MIN, 1, 12_000);
  assert.deepEqual([state(), nobody(), before()], [[1, 'on', 0], true, true]);
  assert.ok(told.flat().every((h) => !h.lost), 'at no time');
  // The page was open all along: the first bid is told as it comes.
  again(MIN, 1, 12_500);
  assert.deepEqual([state(), nobody(), before()], [[1, 'on', null], false, false]);
  again(MIN, 2, 12_000);
  assert.deepEqual([state(), before()], [[2, 'on', null], false], 'the next car opens too, but the sale goes on');

  // In the middle of the sale, a page that says nothing more may have stopped following it.
  again(8 * MIN, 2, 12_000);
  assert.deepEqual([state(), before()], [[2, 'lost', null], false]);
  halls.stop();
  store.close();
});

test('before the first bid, nobody has said anything of a room for long, or somebody left it: it is not followed', () => {
  for (const [minutes, silence] of [[5, 14], [3, 0]] as const) {
    const { store, clock, make } = hallOf((s) => s.keepAqCars([1, 2].map((run) => aqCar(900_000 + run, run)), BEFORE));
    const { halls, told } = make();
    const lost = () => halls.now()[0]!.lost;
    const from = clock.at;
    for (; clock.at < from + minutes * MIN; quiet(clock, halls, 20_000)) halls.report('aq', [aqBlock(1, 900_001, undefined, undefined, { age: clock.at - from, bidAge: clock.at - from })], 'p');
    quiet(clock, halls, NEWS_MS);
    if (silence) {
      quiet(clock, halls, silence * MIN - NEWS_MS);
      assert.equal(lost(), false, `after ${silence} minutes`);
      quiet(clock, halls, 2 * MIN);
    }
    assert.equal(lost(), true);
    assert.equal(told.at(-1)![0]!.lost, true, 'and the site is told');
    halls.stop();
    store.close();
  }
});

test('a sale has not begun while its first car waits for a bid, on each lane', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed } = make();
  const before = (house: 'mh' | 'aq', sale: number, its = halls, of = feed) => {
    takeHalls(its.now());
    const cars = of.snapshot().lots.map((l) => carOf(l, ALONE));
    return lanesNow(house, { id: sale }).map((l) => isBefore(l, cars.filter((c) => hallNow(c) === l)));
  };
  const say = (run: number, name: string, year: number, over: Partial<Block> = {}) => {
    clock.at += 20_000;
    halls.report('mh', [block(run, name, year, 10_000, over)], 'a');
    return before('mh', 1874);
  };
  assert.deepEqual(say(14, 'NISSAN ROGUE', 2016), [true], 'no amount yet');
  assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, { bid: 500, bidAge: 0 }), [true], 'the price Marhaba opens at');
  assert.deepEqual(say(14, 'NISSAN ROGUE', 2016, { bid: 1_000, bidAge: 0 }), [false]);
  assert.deepEqual(say(15, 'TOYOTA CAMRY', 2014), [false], 'one came up before');
  halls.stop();
  store.close();

  // First seen on its way: a car has a smaller run number. The other lane has its own first car.
  const two = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const lanes = two.make();
  lanes.halls.report('aq', [onA(3), onB(41)], 'p');
  assert.deepEqual(before('aq', 20261218, lanes.halls, lanes.feed), [false, true]);
  lanes.halls.stop();
  two.store.close();
});

/** That sale with both lanes in one page, minutes at a time: the first one moves each time it is asked, the other shows a car. */
function besideOf(cars: AqCar[]) {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(cars, BEFORE));
  let all = make();
  let tick = 0;
  /** The second lane shows that car since `since`. */
  const say = (run: number, since: number, over: Partial<Block> = {}, page = 'p') => {
    const age = clock.at - since;
    all.halls.report('aq', [onA(3, { age: 200, bidAge: 100, bid: 5_000 + 500 * (tick += 1) }), onB(run, { age, bidAge: age, bid: 4_000, green: false, ...over })], page);
  };
  return {
    clock,
    say,
    /** For so long, by a page that says it every 20 seconds. Returns since when that car is there. */
    go(run: number, ms: number, over: Partial<Block> = {}, since = clock.at) {
      for (const end = clock.at + ms; clock.at < end; ) {
        say(run, since, over);
        quiet(clock, all.halls, 20_000);
      }
      return since;
    },
    /** What the site says of the second lane: the run on its block, whether nothing sells there, and since when it is over. */
    b() {
      const { run, lost, ended } = all.halls.now().find((x) => x.lane === 'b')!;
      return [run, lost, ended ? Date.parse(ended) : null];
    },
    over: () => siteOf(all).over().filter((run) => run > 40),
    car: (run: number) => siteOf(all).car(run),
    ahead: () => all.halls.ahead().map((h) => [h.lane, h.left.length]),
    listed: (...more: AqCar[]) => all.feed.estimate(more, true),
    quiet: (ms: number) => quiet(clock, all.halls, ms),
    said: () => all.log.at(-1)!.replace('halls: the aq sale 20261218, lane b, ', ''),
    /** How many times the site's pages were told where the halls stand. */
    told: () => all.told.length,
    /** The server is off for so long, then starts again. */
    restart(off = 0) {
      all.halls.stop();
      clock.at += off;
      all = make();
    },
    stop() {
      all.halls.stop();
      store.close();
    },
  };
}

test('a lane that is over: with a car called back after its last number, and one its house has put in no lane after them all', () => {
  // Its list names the lane of each car but two, which never come up.
  const it = besideOf([...twoLanes().filter((c) => c.run !== 45), aqCar(900_045, 45), aqCar(900_052, 52)]);
  const { b, clock, go, say } = it;
  for (const run of [46, 47, 48]) go(run, MIN);
  const last = go(42, 5 * MIN);
  assert.deepEqual([b(), it.over()], [[42, false, null], [41, 43, 44, 46, 47, 48]]);
  go(42, 40_000, {}, last);
  assert.deepEqual([b(), it.over()], [[42, true, last], [41, 42, 43, 44, 45, 46, 47, 48, 52]]);
  assert.equal(it.said(), `is over with its run 42, last seen to move at ${iso(last)}: the sale goes on`);
  assert.deepEqual(it.ahead(), [['a', 5]], 'nobody is missing there');

  // The seller accepts, minutes later: what became of the car is known, and the lane is over all the same.
  go(42, 40_000, { green: true, greenBid: 4_000 }, last);
  assert.deepEqual([b(), it.car(42)], [[42, true, last], ['b', 4_000, true]]);
  // A bid, from the page that has followed it all along: it goes on. So it does with another car, once that one has stayed.
  const bid = clock.at;
  go(42, 20_000, { bid: 4_500, bidAge: 0 }, last);
  assert.deepEqual([b(), it.said(), it.over()], [[42, false, null], 'goes on after its run 42', [41, 43, 44, 46, 47, 48]]);
  go(42, 4 * MIN + 40_000, { bid: 4_500, bidAge: 0 }, last);
  assert.equal(b()[1], false);
  go(42, 40_000, { bid: 4_500, bidAge: 0 }, last);
  assert.deepEqual([b(), it.over()], [[42, true, bid], [41, 42, 43, 44, 45, 46, 47, 48, 52]]);
  const called = clock.at;
  say(41, called);
  assert.deepEqual(b(), [42, true, bid], 'a page may show an old car for a moment');
  go(41, 40_000, {}, called);
  assert.deepEqual([b(), it.said(), it.over().includes(41)], [[41, false, null], 'goes on after its run 42', false]);
  go(41, 5 * MIN, {}, called);
  assert.deepEqual(b(), [41, true, called]);

  // Its house gives it two more cars: they are to come. Not once it has put them in the other lane.
  it.listed(aqCar(900_049, 49, undefined, 'b'), aqCar(900_050, 50, undefined, 'b'));
  it.quiet(10_000);
  assert.deepEqual([b(), it.said(), it.over().filter((run) => run > 48)], [[41, false, null], 'is not over: its house has more cars for it', []]);
  assert.deepEqual(it.ahead(), [['a', 5], ['b', 3]]);
  go(41, MIN, {}, called);
  it.listed(aqCar(900_049, 9, undefined, 'a'), aqCar(900_050, 10, undefined, 'a'));
  go(41, 20_000, {}, called);
  assert.deepEqual([b(), it.ahead(), it.over().includes(52)], [[41, true, called], [['a', 7]], true]);
  it.stop();
});

test('a lane that is over, after a start of the server: at once if it was; else once a page has had the time to say what moves there', () => {
  const it = besideOf([...twoLanes(), aqCar(900_052, 52)]);
  const { b, clock, go, say } = it;
  for (const run of [46, 47, 48]) go(run, MIN);
  // Its page is closed on a car called back, before the lane is taken as over.
  const last = go(42, 2 * MIN);
  it.restart(4 * MIN);
  it.quiet(100_000);
  assert.deepEqual(b(), [42, true, null]);
  it.quiet(10_000);
  assert.deepEqual([b(), it.over()], [[42, true, last], [41, 42, 43, 44, 45, 46, 47, 48, 52]]);

  // Now it is known to be. A page that opens its room may show its last car, or any other, for good: it is over all the same.
  it.restart();
  assert.deepEqual([b(), it.ahead()], [[42, true, last], [['a', 5]]]);
  for (const run of [48, 48, 42, 42]) {
    say(run, clock.at - 1_000, {}, 'q');
    it.quiet(30_000);
  }
  assert.deepEqual(b(), [42, true, last]);
  // With a car after its last number, it goes on.
  say(52, clock.at, {}, 'q');
  assert.deepEqual([b(), it.said()], [[52, false, null], 'goes on after its run 42']);
  it.stop();
});

test('a lane that is over: a pause holds it for longer than a prayer, not for good', () => {
  const it = besideOf(twoLanes());
  for (const run of [46, 47]) it.go(run, MIN);
  const since = it.clock.at;
  it.go(48, 20_000);
  const pause = { prayer: false, left: null, age: 0 };
  it.go(48, 30 * MIN, { pause }, since);
  assert.deepEqual(it.b(), [48, false, null]);
  it.go(48, 40_000, { pause }, since);
  assert.deepEqual(it.b().slice(0, 2), [48, true]);
  // The pause ends, with nothing to come.
  it.go(48, 40_000, { pause: null }, since);
  assert.deepEqual(it.b().slice(0, 2), [48, true]);
  it.stop();
});

test('a lane that is over with nobody there: the site hears it; a page opens it again with a car to come, not by an old car nor by two moves', () => {
  const it = besideOf(twoLanes());
  const { b, clock, go, say } = it;
  for (const run of [46, 47]) go(run, MIN);
  const last = go(48, 20_000);
  it.quiet(4 * MIN + 30_000);
  assert.deepEqual(b(), [48, true, null], 'nobody there');
  const heard = it.told();
  it.quiet(20_000);
  assert.deepEqual([b(), it.told()], [[48, true, last], heard + 1]);

  // A page just opened shows the car before for a moment, with the one after it; another moves twice: neither says that it goes on.
  say(47, clock.at - 1_000, { next: [900_048] }, 'q');
  assert.deepEqual(b(), [48, true, last]);
  for (const run of [41, 42, 43]) say(run, clock.at - 5 * MIN, {}, 'r');
  assert.deepEqual(b(), [48, true, last]);
  // A page shows its last car, and one called back after it.
  say(48, last, { next: [900_044], bidAge: 0 }, 's');
  const again = clock.at;
  assert.deepEqual([b(), it.said()], [[48, false, null], 'goes on after its run 48']);
  // It is over again, five minutes later. The page that had moved twice before does so once more: that is the first time since.
  it.quiet(5 * MIN + 10_000);
  assert.deepEqual(b(), [48, true, again]);
  say(44, clock.at - 4 * MIN, {}, 'r');
  assert.deepEqual(b(), [48, true, again]);
  it.stop();
});

test('a lane taken as over by the cars whose lane is known, its house having named none: it goes on with those left there', () => {
  const it = besideOf([...twoLanes(false), aqCar(900_051, 51), aqCar(900_052, 52)]);
  // Too few of them are known to be of that lane: the others may be too.
  for (const run of [41, 42]) it.go(run, MIN);
  it.go(43, 8 * MIN);
  assert.deepEqual([it.b(), it.over()], [[43, false, null], [41, 42]]);
  for (const run of [44, 45, 46, 47]) it.go(run, MIN);
  const last = it.go(48, 6 * MIN);
  assert.deepEqual([it.b(), it.over()], [[48, true, last], [41, 42, 43, 44, 45, 46, 47, 48, 51, 52]]);
  it.go(51, 20_000);
  assert.deepEqual([it.b(), it.over()], [[51, false, null], [41, 42, 43, 44, 45, 46, 47, 48]]);
  it.stop();
});

test('since when a lane stands still, by a page open for a while: as that page saw it, and never before the hour of its sale', () => {
  const since = (halls: ReturnType<typeof createHalls>) => ['a', 'b'].map((l) => halls.now().find((x) => x.lane === l)?.still).map((at) => (at ? Date.parse(at) : null));
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const first = make();
  const say = (halls: ReturnType<typeof createHalls>) =>
    halls.report('aq', [onA(1, { age: 1_000, bidAge: 1_000, bid: 4_000 }), onB(42, { age: clock.at - START, bidAge: clock.at - START - 2 * MIN, bid: 4_000 })], 'p');
  say(first.halls);
  clock.at += 1_000;
  say(first.halls);
  assert.deepEqual(since(first.halls), [null, START + 2 * MIN]);
  first.halls.stop();
  // The server starts again, that bid being the last it knew.
  const second = make();
  say(second.halls);
  assert.deepEqual(since(second.halls), [null, START + 2 * MIN]);
  second.halls.stop();
  store.close();

  // A room open since the morning, its first cars waiting with the bids made online.
  const early = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE), START + 20_000);
  const { halls } = early.make();
  const waited = () => halls.report('aq', [onA(1, { age: 9 * 60 * MIN, bidAge: 5 * 60 * MIN, bid: 4_000 }), onB(41, { age: 9 * 60 * MIN, bidAge: 9 * 60 * MIN })], 'p');
  for (let s = 20; s <= 340; s += 20) {
    waited();
    assert.deepEqual(since(halls), [null, null], `${s} seconds after its hour`);
    quiet(early.clock, halls, 20_000);
  }
  quiet(early.clock, halls, 20_000);
  waited();
  assert.deepEqual(since(halls), [START, START]);
  halls.stop();
  early.store.close();
});

test('a sale on two lanes at once: each is followed for its own, with its bids, its light and its cars', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const all = make();
  const { halls, log } = all;
  const site = siteOf(all);
  assert.deepEqual(halls.report('aq', [onA(2, { bid: 12_000, green: false }), onB(42, { bid: 4_000, green: true })]), [
    { sale: 20261218, lane: 'a' },
    { sale: 20261218, lane: 'b' },
  ]);
  // The first lane comes last: a page from before it knew of lanes keeps that one.
  assert.deepEqual(site.lanes(), [['b', 42, 900042, false], ['a', 2, 900002, false]]);
  assert.deepEqual([site.car(2), site.car(42)], [['a', 12_000, false], ['b', 4_000, true]]);
  assert.deepEqual(log, ['halls: the aq sale 20261218, lane a, is followed from its room, at run 2', 'halls: the aq sale 20261218, lane b, is followed from its room, at run 42']);
  // The run numbers of each: the first lane ends where the cars of the other one begin.
  assert.deepEqual(halls.now().map((x) => [x.lane, x.from, x.to]), [['b', 41, null], ['a', null, 12]]);

  // One goes on; the other stays where it is, at its own bid.
  clock.at += MIN;
  halls.report('aq', [onA(3, { bid: 500, green: false }), onB(42, { bid: 4_500, green: true })]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(site.lanes(), [['b', 42, 900042, false], ['a', 3, 900003, false]]);
  assert.deepEqual([site.over(), site.car(2), site.car(3), site.car(42)], [[2], ['a', 12_000, false], ['a', 500, false], ['b', 4_500, true]]);

  // The second one well ahead: its cars before are over, not those of the first one, whose numbers are lower.
  clock.at += MIN;
  halls.report('aq', [onA(3, { bid: 500 }), onB(48)]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(site.over(), [2, 41, 42, 43, 44]);
  // Nor does the first one say anything of the other's.
  clock.at += MIN;
  halls.report('aq', [onA(8), onB(48)]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(site.over(), [1, 2, 3, 4, 41, 42, 43, 44]);
  halls.stop();
  store.close();
});

test('two people, each in a room of one lane; then nobody in one of them', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const all = make();
  const { halls } = all;
  const site = siteOf(all);
  halls.report('aq', [onA(2)], 'one');
  halls.report('aq', [onB(42)], 'two');
  assert.deepEqual(site.lanes(), [['b', 42, 900042, false], ['a', 2, 900002, false]]);
  // The second one leaves: its lane is lost and comes first, the other goes on.
  for (let run = 2; run < 6; run++) {
    clock.at += NEWS_MS / 3;
    halls.report('aq', [onA(run)], 'one');
    halls.check();
  }
  assert.deepEqual(site.lanes(), [['b', 42, 900042, true], ['a', 5, 900005, false]]);
  // Somebody is back in it, further on.
  halls.report('aq', [onB(45)], 'three');
  assert.deepEqual(site.lanes(), [['b', 45, 900045, false], ['a', 5, 900005, false]]);
  halls.stop();
  store.close();
});

test('two lanes whose cars nobody has said the lane of: the numbers between are of neither', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(false), BEFORE));
  const all = make();
  const { halls } = all;
  const site = siteOf(all);
  halls.report('aq', [onA(1), onB(43)]);
  assert.deepEqual(halls.now().map((x) => [x.lane, x.from, x.to]), [['b', 43, null], ['a', null, 11]]);
  // The car on a block has its lane once it has settled there, the others not.
  clock.at += 6_000;
  halls.check();
  assert.deepEqual([site.car(1), site.car(43), site.car(2), site.car(41)].map(([lane]) => lane), ['a', 'b', undefined, undefined]);
  clock.at += MIN;
  halls.report('aq', [onA(6), onB(48)]);
  clock.at += 6_000;
  halls.check();
  // 41 and 42 came up before anybody looked, on a lane nobody knows: left as they are.
  assert.deepEqual(site.over(), [1, 2, 43, 44]);
  assert.deepEqual(halls.now().map((x) => [x.lane, x.from, x.to]), [['b', 43, null], ['a', null, 16]]);

  // The server starts again: the last car seen on each block, and where the sale stands is not known.
  halls.stop();
  const again = make();
  assert.deepEqual(siteOf(again).lanes(), [['b', 48, 900048, true], ['a', 6, 900006, true]]);
  assert.deepEqual(again.halls.now().map((x) => [x.lane, x.from, x.to]), [['b', 43, null], ['a', null, 16]]);
  again.halls.report('aq', [onA(7)]);
  assert.deepEqual(siteOf(again).lanes(), [['b', 48, 900048, true], ['a', 7, 900007, false]]);
  again.halls.stop();
  store.close();
});

test('a room that does not name its lane is that of the lane it goes on from', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(false), BEFORE));
  const all = make();
  const { halls } = all;
  const site = siteOf(all);
  const some = (run: number) => aqBlock(run, null, undefined, undefined, { lane: null });
  // Followed without a name, then named: one lane, not two.
  halls.report('aq', [some(2)], 'one');
  assert.deepEqual(site.lanes(), [[null, 2, 900002, false]]);
  clock.at += MIN;
  halls.report('aq', [onA(3)], 'two');
  assert.deepEqual(site.lanes(), [['a', 3, 900003, false]]);
  // The other one is no car of it.
  halls.report('aq', [onB(44)], 'three');
  assert.deepEqual(site.lanes(), [['b', 44, 900044, false], ['a', 3, 900003, false]]);
  // Now without a name again: each goes on from its own.
  clock.at += MIN;
  halls.report('aq', [some(45)], 'one');
  halls.report('aq', [some(4)], 'two');
  assert.deepEqual(site.lanes(), [['b', 45, 900045, false], ['a', 4, 900004, false]]);
  halls.stop();
  store.close();
});

test('the lane as a room writes it, and the lanes of a sale by their cars', () => {
  assert.deepEqual(['lane-a', '(lane-b)', 'Lane C', 'LANE 2', 'lane', 'plane-a', 'lane-ab', '', null].map(laneIn), ['a', 'b', 'c', '2', null, null, null, null, null]);
  const cars = (from: number, to: number, lane: string | null) => Array.from({ length: to - from + 1 }, (_, i) => ({ lane, run: from + i }));
  assert.deepEqual(lanesOf(cars(1, 90, null)), [], 'a house that names none');
  // Every car said: each lane has its stretch, the last one goes on.
  assert.deepEqual(lanesOf([...cars(61, 90, 'b'), ...cars(1, 60, 'a')]), [
    { lane: 'a', from: null, to: 60 },
    { lane: 'b', from: 61, to: null },
  ]);
  // One lane alone: another one may come after it. The cars just after the one on its block are of it.
  assert.deepEqual(lanesOf(cars(3, 5, 'a'), [{ lane: 'a', run: 8 }]), [{ lane: 'a', from: null, to: 18 }]);
  // Two blocks close to each other: the second lane starts where its first car is.
  assert.deepEqual(lanesOf([], [{ lane: 'b', run: 14 }, { lane: 'a', run: 9 }]), [
    { lane: 'a', from: null, to: 13 },
    { lane: 'b', from: 14, to: null },
  ]);
  const [a, b] = lanesOf([...cars(1, 10, 'a'), ...cars(31, 40, 'b')]) as [Lane, Lane];
  const both = (lane: string | null, run: number | null) => [inLane({ lane, run }, a), inLane({ lane, run }, b)];
  assert.deepEqual([both(null, 4), both(null, 33), both(null, 20), both(null, null)], [[true, false], [false, true], [false, false], [false, false]]);
  // What its own page says goes before its number, as when it was put elsewhere.
  assert.deepEqual([both('b', 4), both('a', 33), both('a', null)], [[false, true], [true, false], [true, false]]);
  // A house with one lane: every car is of it.
  assert.equal(inLane({ lane: null, run: null }, { lane: null, from: null, to: null }), true);
});

// ---------------------------------------------------------------- run numbers not to be believed

/** Al Qaryah's sale as its list gives it: runs 1 to 20 on the first lane, but 14, which nobody has, and 41 to 60 on the second. */
const listOf = (...more: AqCar[]): AqCar[] => [
  ...Array.from({ length: 20 }, (_, i) => i + 1).filter((run) => run !== 14).map((run) => aqCar(900_000 + run, run, undefined, 'a')),
  ...Array.from({ length: 20 }, (_, i) => i + 41).map((run) => aqCar(900_000 + run, run, undefined, 'b')),
  ...more,
];
/** Two cars its list gives the number of another one: on its lane, and on the other. */
const TWIN = aqCar(900_103, 3, ['FORD', 'Edge', 2019], 'a');
const STRAY = aqCar(900_109, 9, ['KIA', 'Sportage', 2020], 'b');

/** The place of a car in that sale: its run number, or the one its list gives it in brackets, its lane, and whether it is over. */
const placesOf = ({ feed }: { feed: ReturnType<typeof createFeed> }) => (lot: number) => {
  const s = feed.lot(`aq-${lot}`)!.sale!;
  return `${s.run ?? `(${s.given})`} ${s.lane ?? '?'}${s.done ? ' over' : ''}${s.up && !s.done ? ' up' : ''}`;
};
/** Each lane goes on by a car a minute, up to these runs. */
const goOn = (clock: { at: number }, halls: ReturnType<typeof createHalls>, a: [from: number, to: number], b: [from: number, to: number]) => {
  const blocks = (n: number) => [onA(Math.min(a[0] + n, a[1])), onB(Math.min(b[0] + n, b[1]))];
  for (let n = 0; n <= Math.max(a[1] - a[0], b[1] - b[0]); n++) {
    clock.at += MIN;
    halls.report('aq', blocks(n));
    clock.at += 6_000;
    halls.check();
  }
};

test('two cars under one number: one comes up at it, the other is still to come, wherever the hall is', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY), BEFORE));
  const all = make();
  let place = placesOf(all);
  goOn(clock, all.halls, [1, 2], [41, 42]);
  // The one numbered as a car of the other lane has no place on its own. The first two are both to come at theirs.
  assert.deepEqual([900_009, 900_109, 900_003, 900_103].map(place), ['9 a', '(9) b', '3 a', '3 a']);
  goOn(clock, all.halls, [3, 3], [43, 43]);
  assert.deepEqual([900_003, 900_103].map(place), ['3 a up', '(3) a']);
  goOn(clock, all.halls, [4, 9], [44, 46]);
  assert.deepEqual([900_003, 900_103, 900_109, 900_005].map(place), ['3 a over', '(3) a', '(9) b', '5 a over']);

  // Neither has a place after the server starts again.
  all.halls.stop();
  const again = make();
  place = placesOf(again);
  assert.deepEqual([900_103, 900_109].map(place), ['(3) a', '(9) b']);
  // It comes up at the number nobody had: the car of that name, though another one has the next place.
  goOn(clock, again.halls, [10, 13], [47, 50]);
  clock.at += MIN;
  again.halls.report('aq', [aqBlock(14, null, 'Ford Edge', 2019, { lane: 'a' }), onB(50)]);
  assert.deepEqual(siteOf(again).lanes()[1], ['a', 14, 900_103, false]);
  goOn(clock, again.halls, [15, 16], [51, 52]);
  assert.deepEqual([900_103, 900_109, 900_009].map(place), ['14 a over', '(9) b', '9 a over']);
  again.halls.stop();
  store.close();
});

test('a car whose number was set aside, and another of its name with a place of its own', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, aqCar(900_116, 16, ['FORD', 'Edge', 2019], 'a')).filter((c) => c.lot !== 900_016), BEFORE));
  const all = make();
  goOn(clock, all.halls, [2, 13], [41, 52]);
  clock.at += MIN;
  all.halls.report('aq', [aqBlock(14, null, 'Ford Edge', 2019, { lane: 'a' })]);
  assert.deepEqual(siteOf(all).lanes()[1], ['a', 14, 900_103, false]);
  all.halls.stop();
  store.close();
});

test('its house gives another number to a car whose own was set aside: that is its place', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN), BEFORE));
  const all = make();
  goOn(clock, all.halls, [3, 8], [41, 46]);
  assert.equal(placesOf(all)(900_103), '(3) a');
  all.feed.estimate([TWIN], true);
  assert.equal(placesOf(all)(900_103), '(3) a', 'read again as it was');
  all.feed.estimate([{ ...TWIN, run: 14 }], true);
  assert.equal(placesOf(all)(900_103), '14 a');
  goOn(clock, all.halls, [9, 13], [47, 50]);
  assert.equal(placesOf(all)(900_103), '14 a');
  goOn(clock, all.halls, [15, 18], [51, 52]);
  assert.equal(placesOf(all)(900_103), '14 a over', 'the hall went past it');
  all.halls.stop();
  store.close();
});

test('two cars under one number, both past it, and their house then gives one of them a number nobody had: that is its place', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN), BEFORE));
  const all = make();
  let { feed, halls } = all;
  let place = placesOf(all);
  // Followed from the tenth on: which of the two had its turn at the third number, nobody saw.
  goOn(clock, halls, [10, 11], [41, 42]);
  assert.deepEqual([900_003, 900_103, 900_005].map(place), ['3 a over', '3 a over', '5 a over']);
  // The list of all the cars of the site, those that had their turn too, does not say the lanes (aq-read.ts).
  const list = (lot: number, run: number) => {
    const car = listOf(TWIN).find((c) => c.lot === lot)!;
    feed.estimate([{ ...car, run, lane: null }], true);
    halls.check();
  };
  // Not one another car has, nor one past the sale's last, nor when its own was its alone: that is its number in a later sale.
  list(900_103, 75);
  assert.equal(place(900_103), '3 ? over');
  list(900_103, 12);
  list(900_005, 14);
  assert.deepEqual([900_103, 900_005].map(place), ['3 ? over', '5 ? over']);
  list(900_005, 5);
  // Nor one it gives to both of them.
  feed.estimate([900_003, 900_103].map((lot) => ({ ...listOf(TWIN).find((c) => c.lot === lot)!, run: 14, lane: null })), true);
  halls.check();
  assert.deepEqual([900_003, 900_103].map(place), ['3 ? over', '3 ? over']);
  list(900_003, 3);
  assert.deepEqual([900_003, 900_103, 900_005].map(place), ['3 ? over', '14 ?', '5 ? over']);
  // On another page, still the one it had before.
  list(900_103, 3);
  assert.equal(place(900_103), '14 ?');
  halls.stop();

  const again = make();
  ({ feed, halls } = again);
  place = placesOf(again);
  assert.equal(place(900_103), '14 ?');
  goOn(clock, halls, [12, 13], [43, 44]);
  clock.at += MIN;
  halls.report('aq', [aqBlock(14, null, 'Ford Edge', 2019, { lane: 'a' }), onB(44)]);
  assert.deepEqual(siteOf(again).lanes()[1], ['a', 14, 900_103, false]);
  goOn(clock, halls, [15, 16], [45, 46]);
  assert.equal(place(900_103), '14 a over');
  halls.stop();
  store.close();
});

test('that number is one the hall is past already; or it was given while the server was off', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY, aqCar(900_104, 4, ['KIA', 'Rio', 2018], 'a')), BEFORE));
  const all = make();
  goOn(clock, all.halls, [10, 13], [41, 42]);
  goOn(clock, all.halls, [15, 18], [43, 44]);
  // With nobody in the room any more either.
  clock.at += 3 * MIN;
  all.halls.check();
  assert.ok(all.halls.now().every((h) => h.lost));
  all.feed.estimate([{ ...TWIN, run: 14, lane: null }], true);
  all.halls.check();
  assert.deepEqual([900_003, 900_103, 900_104].map(placesOf(all)), ['3 a over', '14 ? over', '4 a over']);
  all.halls.stop();
  // At a number past the last one of the first lane.
  store.keepAqCars([aqCar(900_104, 21, ['KIA', 'Rio', 2018])], new Date(clock.at).toISOString());
  const again = make();
  assert.equal(placesOf(again)(900_104), '4 ? over');
  again.halls.check();
  assert.equal(placesOf(again)(900_104), '21 ?');
  again.halls.stop();
  store.close();
});

test('one of the two comes up at their number after all: a number its house gives it since is of a later sale', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN), BEFORE));
  const all = make();
  const { feed, halls } = all;
  goOn(clock, halls, [10, 11], [41, 42]);
  clock.at += MIN;
  halls.report('aq', [aqBlock(3, null, 'Ford Edge', 2019, { lane: 'a', age: 11_000 }), onB(42)]);
  assert.deepEqual(siteOf(all).lanes()[1], ['a', 3, 900_103, false]);
  goOn(clock, halls, [12, 13], [43, 44]);
  feed.estimate([{ ...TWIN, run: 14, lane: null }], true);
  halls.check();
  assert.deepEqual([900_003, 900_103].map(placesOf(all)), ['3 a over', '3 a over']);
  // Nor is it the car of its name that comes up at that number.
  clock.at += MIN;
  halls.report('aq', [aqBlock(14, null, 'Ford Edge', 2019, { lane: 'a' }), onB(44)]);
  assert.deepEqual(siteOf(all).lanes()[1], ['a', 14, null, false]);
  halls.stop();
  store.close();
});

test('two cars under one number, both past it: one of them comes up at a number nobody had', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN), BEFORE));
  const all = make();
  const { halls } = all;
  const place = placesOf(all);
  goOn(clock, halls, [10, 11], [41, 42]);
  assert.deepEqual([900_003, 900_103].map(place), ['3 a over', '3 a over']);
  // Another car has the twelfth: one the site does not know came up in its place, or the order moved. Nor is it one of the others.
  const shown = (run: number, name: string, year: number) => {
    clock.at += MIN;
    halls.report('aq', [aqBlock(run, null, name, year, { lane: 'a', bid: 12_000 }), onB(42)]);
    clock.at += 6_000;
    halls.check();
    return siteOf(all).lanes().find((x) => x[0] === 'a');
  };
  assert.deepEqual(shown(12, 'Ford Edge', 2019), ['a', 12, null, false]);
  goOn(clock, halls, [13, 13], [42, 42]);
  assert.deepEqual(shown(14, 'Ford Edge', 2018), ['a', 14, null, false]);
  clock.at += 11_000;
  assert.deepEqual(shown(13, 'Jeep Cherokee', 2021), ['a', 14, null, false], 'a page that lags behind');
  assert.deepEqual(shown(14, 'Ford Edge', 2019), ['a', 14, 900_103, false]);
  assert.deepEqual([900_003, 900_103].map(place), ['3 a over', '14 a up']);
  assert.equal(all.feed.lot('aq-900103')!.sale!.bid, 12_000);
  halls.stop();
  store.close();
});

/** The lots of a list of the cars to come: those of the first lane from this run on, those of the second, and others. */
const listFrom = (a: number, b: number, ...more: number[]) =>
  listOf().flatMap(({ lot, run }) => (run! >= (run! < 41 ? a : b) ? [lot] : [])).concat(more);

test('the list of the cars to come: those it still shows well after their number come later, those it no longer shows are over', () => {
  // A car whose lane nobody has said, between the two; and the hall is followed from the middle of the sale on.
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY, aqCar(900_030, 30)), BEFORE));
  const all = make();
  const { halls, log } = all;
  const place = placesOf(all);
  const cars = [900_003, 900_103, 900_008, 900_012, 900_042, 900_044, 900_030];
  goOn(clock, halls, [10, 10], [45, 45]);
  const before = ['3 a over', '3 a over', '8 a', '12 a', '42 b', '44 b', '30 ?'];
  assert.deepEqual(cars.map(place), before);

  // The few cards under a car's page, or a list of one make: not all the cars to come.
  halls.listed([900_103, 900_011, 900_012, 900_047]);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual(cars.map(place), before);

  // The whole list, in two requests: nothing is read before the last one is here.
  const list = listFrom(11, 46, 900_103, 900_109).filter((lot) => lot !== 900_012);
  halls.listed(list.slice(0, 15));
  clock.at += 3_000;
  halls.check();
  halls.listed(list.slice(15));
  clock.at += 3_000;
  halls.check();
  assert.deepEqual(cars.map(place), before);
  clock.at += 3_000;
  halls.check();
  // The twelfth one was withdrawn: the list has all the others. The hall will tell, as it goes past it.
  assert.deepEqual(cars.map(place), ['3 a over', '(3) a', '8 a over', '12 a', '42 b over', '44 b over', '30 ? over']);
  assert.equal(log.at(-1), 'halls: the aq sale 20261218: by its list of the cars to come, 1 come later than their number says, 7 are over');
  assert.deepEqual(siteOf(all).lanes(), [['b', 45, 900_045, false], ['a', 10, 900_010, false]]);

  // A page left open since, sent once more: the lane has gone on, and the cars it shows from then on are over.
  goOn(clock, halls, [11, 19], [46, 54]);
  assert.deepEqual([900_103, 900_011, 900_015, 900_018].map(place), ['(3) a', '11 a over', '15 a over', '18 a over']);
  halls.listed(list);
  clock.at += 6_000;
  halls.check();
  assert.deepEqual([900_103, 900_011, 900_015, 900_018, 900_020].map(place), ['(3) a', '11 a over', '15 a over', '18 a over', '20 a']);
  halls.stop();
  store.close();
});

test('a page of the list left open, sent again and again: the cars the hall has gone past since are not to come for that', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY), BEFORE));
  const all = make();
  const { feed, halls } = all;
  const cars = () => [900_004, 900_005, 900_103, 900_011, 900_020].map(placesOf(all));
  const open = (lots: number[]) => {
    feed.estimate(listOf(TWIN, STRAY).filter((c) => lots.includes(c.lot)), true);
    halls.listed(lots);
    clock.at += 6_000;
    halls.check();
  };
  goOn(clock, halls, [8, 8], [45, 45]);
  // Opened with the fourth left for later.
  const old = listFrom(9, 46, 900_004, 900_103, 900_109);
  open(old);
  assert.deepEqual(cars(), ['(4) a', '5 a over', '(3) a', '11 a', '20 a']);
  // The eleventh was withdrawn: the hall goes from the tenth to the twelfth.
  goOn(clock, halls, [9, 10], [46, 47]);
  goOn(clock, halls, [12, 13], [48, 49]);
  goOn(clock, halls, [15, 19], [50, 54]);
  const now = ['(4) a', '5 a over', '(3) a', '11 a over', '20 a'];
  assert.deepEqual(cars(), now);
  open(old);
  assert.deepEqual(cars(), now);
  // Nor by a page of all the cars of the sale.
  open(listOf(TWIN, STRAY).map((c) => c.lot));
  assert.deepEqual(cars(), now);
  // The list as it is now, those of the older page read a moment ago: it still has the eleventh, left aside at its turn.
  const list = listFrom(20, 55, 900_011, 900_103, 900_109);
  open(list);
  assert.deepEqual(cars(), ['(4) a', '5 a over', '(3) a', '(11) a', '20 a']);
  // No page has shown the fourth for a while: it had its turn.
  clock.at += 13 * MIN;
  halls.report('aq', [onA(19), onB(54)]);
  open(list);
  assert.deepEqual(cars(), ['(4) a over', '5 a over', '(3) a', '(11) a', '20 a']);
  halls.stop();
  store.close();
});

test('a list read in part: nothing is said of the cars the extension may have kept to itself, nor of those a filter hides', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY, aqCar(900_030, 30)), BEFORE));
  const all = make();
  const { feed, halls } = all;
  const place = placesOf(all);
  // As the server takes it (web.ts estimate): the cars are kept, then the list is read once it is all here.
  const open = (lots: number[]) => {
    feed.estimate(listOf(TWIN, STRAY).filter((c) => lots.includes(c.lot)), true);
    halls.listed(lots);
    clock.at += 6_000;
    halls.check();
  };
  goOn(clock, halls, [10, 10], [45, 45]);
  const cars = [900_103, 900_008, 900_012, 900_042, 900_044, 900_030];
  const before = ['3 a over', '8 a', '12 a', '42 b', '44 b', '30 ?'];
  assert.deepEqual(cars.map(place), before);

  // Three cars were read on their own pages, five minutes ago: the list that shows them too comes without them.
  feed.estimate([TWIN, aqCar(900_012, 12, undefined, 'a'), aqCar(900_044, 44, undefined, 'b')], true);
  clock.at += 5 * MIN;
  halls.report('aq', [onA(10), onB(45)]);
  open(listFrom(11, 46, 900_109).filter((lot) => lot !== 900_012));
  assert.deepEqual(cars.map(place), ['3 a over', '8 a over', '12 a', '42 b over', '44 b', '30 ? over']);
  // Later on, it has all it shows: one of the three is on it, whose number is not its place, and the two others are not.
  clock.at += 13 * MIN;
  halls.report('aq', [onA(10), onB(45)]);
  open(listFrom(11, 46, 900_103, 900_109).filter((lot) => lot !== 900_012));
  assert.deepEqual(cars.map(place), ['(3) a', '8 a over', '12 a', '42 b over', '44 b over', '30 ? over']);

  // A quarter of the cars hidden: those to come still are, with a place or without one.
  clock.at += 13 * MIN;
  halls.report('aq', [onA(10), onB(45)]);
  open(listFrom(13, 49, 900_109));
  assert.deepEqual([900_103, 900_109, 900_011, 900_046, 900_048].map(place), ['(3) a', '(9) b', '11 a', '46 b', '48 b']);
  halls.stop();
  store.close();
});

test('two cars under a number still ahead, and the list has one of them only: the other was withdrawn', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(aqCar(900_117, 17, ['KIA', 'Sportage', 2020], 'a')), BEFORE));
  const all = make();
  goOn(clock, all.halls, [10, 10], [45, 45]);
  all.halls.listed(listFrom(11, 46));
  goOn(clock, all.halls, [11, 11], [46, 46]);
  assert.deepEqual([900_017, 900_117].map(placesOf(all)), ['17 a', '17 a over']);
  goOn(clock, all.halls, [12, 18], [47, 50]);
  assert.deepEqual([900_017, 900_117].map(placesOf(all)), ['17 a over', '17 a over']);
  all.halls.stop();
  store.close();
});

test('a car left aside at its turn is to come later, as the list says, and one the hall only seemed to pass has its place', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(), BEFORE));
  const all = make();
  const { halls } = all;
  const place = placesOf(all);
  goOn(clock, halls, [4, 6], [41, 42]);
  // The seventh one does not come up in its turn; a page shows an old car for a while, far ahead.
  goOn(clock, halls, [8, 12], [43, 45]);
  assert.deepEqual([900_007, 900_005].map(place), ['7 a over', '5 a over']);
  const listed = () => {
    halls.listed(listFrom(13, 46, 900_007));
    clock.at += 6_000;
    halls.check();
  };
  listed();
  assert.deepEqual([900_007, 900_005].map(place), ['(7) a', '5 a over']);
  // Called back, with its own number: the car it is, and the lane has come no less far.
  clock.at += MIN;
  halls.report('aq', [onA(7, { age: 11_000 })]);
  assert.deepEqual(halls.now().map((x) => [x.lane, x.run, x.id, x.reached]), [['b', 45, 900_045, undefined], ['a', 7, 900_007, 12]]);
  goOn(clock, halls, [13, 13], [46, 46]);
  assert.deepEqual(halls.now().map((x) => [x.lane, x.run, x.id, x.reached]), [['b', 46, 900_046, undefined], ['a', 13, 900_013, undefined]]);
  assert.equal(place(900_007), '7 a over');

  // A room at the nineteenth by mistake, then back: three cars in a row are its way again.
  clock.at += MIN;
  halls.report('aq', [onA(19, { age: 11_000 })]);
  clock.at += 6_000;
  halls.check();
  assert.equal(place(900_015), '15 a over');
  clock.at += MIN;
  halls.report('aq', [onA(15, { age: 11_000 })]);
  assert.deepEqual([halls.now()[1]!.run, halls.now()[1]!.reached], [15, 19]);
  goOn(clock, halls, [16, 17], [46, 46]);
  assert.deepEqual([halls.now()[1]!.run, halls.now()[1]!.reached], [17, undefined]);
  halls.stop();
  store.close();
});

test('the list opened just before the room says what is to come there too; an older one no longer does', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(TWIN, STRAY), BEFORE));
  const all = make();
  const { halls } = all;
  const place = placesOf(all);
  halls.listed(listFrom(10, 45, 900_103, 900_109));
  quiet(clock, halls, 2 * MIN);
  assert.deepEqual([900_103, 900_008, 900_042].map(place), ['3 a', '8 a', '42 b'], 'where the sale stands is not known');
  halls.report('aq', [onA(10)]);
  quiet(clock, halls, 20_000);
  assert.deepEqual([900_103, 900_008, 900_042].map(place), ['(3) a', '8 a over', '42 b']);
  // The other lane is followed after a while: that list is old.
  for (let i = 0; i < 10; i++) {
    clock.at += MIN;
    halls.report('aq', [onA(10)]);
    halls.check();
  }
  halls.report('aq', [onB(45)]);
  quiet(clock, halls, 20_000);
  assert.deepEqual([900_042, 900_044].map(place), ['42 b', '44 b']);
  halls.stop();
  store.close();
});

test('lanes that each count their cars from one: two of the same number are no twins', () => {
  const each = (lane: string, from: number) => Array.from({ length: 12 }, (_, i) => aqCar(from + i + 1, i + 1, undefined, lane));
  const { store, clock, make } = hallOf((s) => s.keepAqCars([...each('a', 900_000), ...each('b', 900_100)], BEFORE));
  const all = make();
  const place = placesOf(all);
  for (let run = 1; run <= 8; run++) {
    clock.at += MIN;
    all.halls.report('aq', [onA(run, { lot: 900_000 + run }), onB(1, { lot: 900_101 })]);
    clock.at += 6_000;
    all.halls.check();
  }
  assert.deepEqual([900_002, 900_008, 900_102, 900_108].map(place), ['2 a over', '8 a up', '2 b', '8 b']);
  all.halls.listed([...each('a', 900_000).slice(8), ...each('b', 900_100).slice(1)].map((c) => c.lot));
  clock.at += 6_000;
  all.halls.check();
  assert.deepEqual([900_102, 900_108, 900_109].map(place), ['2 b', '8 b', '9 b']);
  all.halls.stop();
  store.close();
});

test('the server starts again on a sale followed first without its lanes, then with them: the lanes alone are left', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(false), BEFORE));
  const { halls } = make();
  halls.report('aq', [aqBlock(2, null, undefined, undefined, { lane: null })]);
  clock.at += 6_000;
  halls.check();
  clock.at += MIN;
  halls.report('aq', [onA(3), onB(44)]);
  clock.at += 6_000;
  halls.check();
  halls.stop();
  const again = make();
  assert.deepEqual(siteOf(again).lanes(), [['b', 44, 900_044, true], ['a', 3, 900_003, true]]);
  again.halls.stop();
  store.close();
});

test('the lanes of a sale some of whose cars have a number of the other one', () => {
  const cars = (from: number, to: number, lane: string | null) => Array.from({ length: to - from + 1 }, (_, i) => ({ lane, run: from + i }));
  const lanes = (...more: { lane: string; run: number }[]) => lanesOf([...cars(1, 60, 'a'), ...cars(61, 90, 'b'), ...more]).map((l) => [l.lane, l.from, l.to]);
  assert.deepEqual(lanes(), [['a', null, 60], ['b', 61, null]]);
  assert.deepEqual(lanes({ lane: 'b', run: 9 }, { lane: 'a', run: 77 }, { lane: 'a', run: 400 }), [['a', null, 60], ['b', 61, null]]);
  // Whatever the cars left: the few of the first lane still known, and the car on its block.
  assert.deepEqual(
    lanesOf([...cars(58, 60, 'a'), ...cars(61, 90, 'b'), { lane: 'b', run: 9 }], [{ lane: 'a', run: 57 }]).map((l) => [l.lane, l.from, l.to]),
    [['a', null, 60], ['b', 61, null]],
  );
  // The numbers nobody has between the two are of neither.
  assert.deepEqual(lanesOf([...cars(1, 30, 'a'), ...cars(41, 60, 'b'), { lane: 'b', run: 9 }]).map((l) => [l.lane, l.from, l.to]), [['a', null, 30], ['b', 41, null]]);
  // Three lanes; and lanes that each count their own cars from one, whose numbers then tell nothing.
  assert.deepEqual(lanesOf([...cars(1, 9, 'a'), ...cars(10, 19, 'b'), ...cars(20, 29, 'c')]).map((l) => [l.lane, l.from, l.to]), [['a', null, 9], ['b', 10, 19], ['c', 20, null]]);
  assert.deepEqual(lanesOf([...cars(1, 40, 'b'), ...cars(1, 40, 'a')]).map((l) => [l.lane, l.from, l.to]), [['a', 1, 0], ['b', 1, 0]]);
});

test('a sale whose cars still come up at the end it was given: it goes on, until they no longer do', () => {
  const HOUR = 60 * MIN;
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE), START + 8 * HOUR);
  const { feed, halls, log } = make();
  const state = (f = feed) => [f.lot('aq-900008')!.status, f.lot('aq-900008')!.sale!.over ?? null, f.hallSales().length];
  halls.report('aq', [onA(2), onB(42)]);
  clock.at = START + 8 * HOUR + 50 * MIN;
  halls.report('aq', [onA(3), onB(42)]);
  assert.deepEqual(state(), ['open', null, 1], 'nothing to say yet');
  // The same car for half an hour; then the next one, less than an hour before the end.
  clock.at = START + 9 * HOUR + 20 * MIN;
  halls.report('aq', [onA(3, { age: 30 * MIN }), onB(42, { age: 80 * MIN })]);
  assert.deepEqual(state(), ['open', null, 1]);
  halls.report('aq', [onA(4)]);
  const until = new Date(START + 11 * HOUR + 20 * MIN).toISOString();
  assert.deepEqual(state(), ['open', until, 1]);
  assert.equal(log.at(-1), `halls: the aq sale 20261218 still goes on at its run 4, until ${until} at least`);
  // Said once, not at every car.
  clock.at += 10 * MIN;
  halls.report('aq', [onA(5), onB(43)]);
  assert.deepEqual(state(), ['open', until, 1]);

  // Past its usual end, both lanes are followed, by a server that has just started too; and a car read again is still in that sale.
  clock.at = START + 10 * HOUR + 10 * MIN;
  halls.report('aq', [onA(5, { age: 40 * MIN }), onB(43, { age: 40 * MIN })]);
  halls.check();
  assert.deepEqual(halls.now().map((x) => [x.lane, x.run, x.lost]), [['b', 43, false], ['a', 5, false]]);
  halls.stop();
  const again = make();
  assert.deepEqual(state(again.feed), ['open', until, 1]);
  assert.equal(again.feed.estimate([twoLanes()[7]!], true)[0]!.sale!.undated, undefined);
  assert.deepEqual(again.halls.report('aq', [onA(6)]), [{ sale: 20261218, lane: 'a' }]);
  assert.deepEqual(state(again.feed), ['open', until, 1], 'the first car after a silence does not put it off');

  // Nobody comes up any more: it is over then.
  clock.at = Date.parse(until) - MIN;
  again.halls.report('aq', [onA(6, { age: 50 * MIN })]);
  again.halls.check();
  assert.deepEqual(again.halls.now().map((x) => [x.lane, x.run, x.lost]), [['b', 43, true], ['a', 6, false]]);
  clock.at = Date.parse(until) + 1_000;
  again.halls.check();
  again.feed.refresh();
  assert.deepEqual([again.halls.now(), ...state(again.feed)], [[], 'closed', until, 0]);
  assert.deepEqual(again.halls.report('aq', [onA(7)]), [null]);
  again.halls.stop();
  store.close();
});

test('a sale seen to end past the end it was given, whose room then goes on', () => {
  const HOUR = 60 * MIN;
  // Marhaba's: its room lists nobody after its third and last car.
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, [car(1, 2016, 'NISSAN', 'ROGUE'), car(2, 2014, 'TOYOTA', 'CAMRY'), car(3, 2019, 'HONDA', 'CIVIC')], { '1': 1, '2': 2, '3': 3 }, undefined, 3), START + 9 * HOUR + 30 * MIN);
  const { feed, halls } = make();
  const over = () => feed.lot('mh-3')!.sale!.over ?? null;
  halls.report('mh', [block(1, 'NISSAN ROGUE', 2016, 0, { next: [2, 3], whole: true })]);
  clock.at += 20 * MIN;
  halls.report('mh', [block(2, 'TOYOTA CAMRY', 2014, 0, { next: [3], whole: true })]);
  const until = new Date(clock.at + 2 * HOUR).toISOString();
  assert.equal(over(), until);
  clock.at += 40 * MIN;
  halls.report('mh', [block(3, 'HONDA CIVIC', 2019)]);
  const last = clock.at;
  quiet(clock, halls, ENDED_MS + 20_000);
  assert.deepEqual([over(), feed.lot('mh-3')!.status, halls.now()], [new Date(last).toISOString(), 'closed', []]);
  // One more car, though the usual end is past: it goes on, as long as before.
  halls.report('mh', [block(4, 'KIA RIO', 2020)]);
  assert.deepEqual([over(), feed.lot('mh-3')!.status, halls.now().map((x) => x.run)], [until, 'open', [4]]);
  halls.stop();
  store.close();
});

// ---------------------------------------------------------------- the end of a sale, found long before the time its house announced

/** The number of a room, made up. */
const ROOM = 'a1b2'.repeat(6);
const iso = (t: number) => new Date(t).toISOString();
const wait = 2 * MIN;
const THE_ROGUE = 'NISSAN ROGUE';

test('nobody in the room of a sale of Marhaba: it is over as soon as its lists show no car that waits for its turn', () => {
  const { store, clock, make } = hallOf(three, START + 4 * 60 * MIN);
  const { feed, halls, log, told } = make();
  const cars = () => feed.hallCars('mh').map((l) => [l.status, l.sale!.over ?? null]);
  try {
    assert.equal(halls.ahead().length, 1);
    halls.turns(9999, 'over', iso(clock.at));
    const since = iso(clock.at - 10 * MIN);
    halls.turns(1874, 'over', since);
    assert.deepEqual(cars(), Array(3).fill(['closed', since]));
    assert.deepEqual(log, [`halls: the mh sale 1874 ended by its lists, where no car waits for its turn any more, last seen at ${since}`]);
    assert.deepEqual([feed.hallSales(), halls.ahead(), told.at(-1)], [[], [], []], 'no reminder of it, nothing to come');
    // Said again and again: once is enough.
    clock.at += 25 * MIN;
    halls.turns(1874, 'over', since);
    halls.check();
    assert.equal(log.length, 1);

    // Cars that had their turn before that end say nothing new; those that did after it, that it goes on.
    halls.turns(1874, 'on', iso(Date.parse(since) - 1));
    assert.equal(cars()[0]![0], 'closed');
    halls.turns(1874, 'on', since);
    assert.deepEqual([cars(), log.at(-1)], [Array(3).fill(['open', null]), 'halls: the mh sale 1874 goes on after it was taken as over: its lists show others coming up']);
    halls.check();
    assert.equal(cars()[0]![0], 'open');
  } finally {
    halls.stop();
    store.close();
  }
});

test('the lists say a sale is over and somebody is in its room: over once nobody is, unless the room shows cars to come', () => {
  const { store, clock, make } = hallOf(three);
  const { feed, halls, log } = make();
  const over = () => feed.hallCars('mh')[0]!.sale!.over ?? null;
  const more = [2, 3, 77_777];
  try {
    halls.report('mh', [block(14, THE_ROGUE, 2016, 0, { next: more, whole: true })], 'a');
    halls.turns(1874, 'over', iso(clock.at));
    assert.equal(log.at(-1), 'halls: the mh sale 1874 is over by its lists, but its room shows cars to come');
    quiet(clock, halls, ENDED_MS * 3);
    assert.equal(over(), null, 'three of them: the lists are not believed');

    // Two only: those nobody calls up. Its room is followed still.
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [3, 77_777], whole: true })], 'a');
    halls.turns(1874, 'over', iso(clock.at));
    halls.check();
    clock.at += MIN;
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, MIN, { next: [3, 77_777], whole: true })], 'a');
    const last = clock.at;
    quiet(clock, halls, NEWS_MS - 10_000);
    assert.equal(over(), null);
    quiet(clock, halls, 20_000);
    assert.equal(over(), iso(last), 'nobody any more');

    // Its room shows its last car to somebody who comes in: over still. Then it lists several others: it goes on, whatever the lists said.
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014)], 'b');
    assert.equal(over(), iso(last));
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: more.slice(1), whole: true })], 'b');
    assert.equal(over(), null, 'two are to come');
    quiet(clock, halls, wait);
    assert.notEqual(over(), null, 'nobody again: the lists have not changed their word');
    halls.report('mh', [block(15, 'TOYOTA CAMRY', 2014, 0, { next: [3, 77_777, 88_888], whole: true })], 'b');
    quiet(clock, halls, ENDED_MS * 3);
    assert.equal(over(), null);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the last car of a sale whose room lists nobody after it, by the lists, when nothing else says that it is the last', () => {
  const { store, clock, make } = hallOf(three);
  const { feed, halls, log } = make();
  try {
    // Eighty cars by its page, three on the site; the room opened on that one shows no list.
    halls.report('mh', [block(40, 'HONDA CIVIC', 2019)], 'a');
    halls.turns(1874, 'over', iso(clock.at));
    const last = clock.at;
    quiet(clock, halls, wait);
    assert.deepEqual([feed.hallCars('mh')[0]!.sale!.over, log.at(-1)], [iso(last), `halls: the mh sale 1874 ended by its lists, where no car waits for its turn any more, last seen at ${iso(last)}`]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale of Marhaba whose cars had their turn a moment ago, by its lists, near the end it was given: that end is put off', () => {
  const HOUR = 60 * MIN;
  const { store, clock, make } = hallOf(three, START + 9 * HOUR - MIN);
  const { feed, halls } = make();
  const over = () => feed.hallCars('mh')[0]!.sale!.over ?? null;
  const on = () => halls.turns(1874, 'on', iso(clock.at - 25 * MIN));
  try {
    on();
    assert.equal(over(), null, 'more than an hour before it');
    clock.at += 2 * MIN;
    on();
    const until = iso(clock.at + 2 * HOUR);
    assert.equal(over(), until);
    clock.at += 30 * MIN;
    on();
    assert.equal(over(), until, 'once');
    clock.at = Date.parse(until) - MIN;
    halls.check();
    assert.equal(feed.hallCars('mh')[0]!.status, 'open');
    halls.turns(1874, 'over', iso(clock.at));
    assert.equal(over(), iso(clock.at), 'over before it');
  } finally {
    halls.stop();
    store.close();
  }
});

test('the room of Marhaba says that its sale has ended: that sale is over at once, not another one, nor while a car is on its block', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    saleOf(s, 1875, [car(4, 2020, 'KIA', 'RIO', 1875)], { '4': 1 }, 'Abu Dhabi Branch');
  });
  const { feed, halls, log } = make();
  const over = () => feed.hallCars('mh').filter((l) => l.sale!.over).map((l) => l.id);
  const yesterday = 'c3d4'.repeat(6);
  try {
    halls.report('mh', [block(14, THE_ROGUE, 2016, 0, { next: [2, 3], whole: true })], 'a', ROOM);
    const last = clock.at;
    clock.at += 60_000;
    assert.equal(halls.finished('mh', 'a', 'room', ROOM), 0, 'it showed a car a moment ago: another page may still');
    clock.at += 15_000;
    assert.equal(halls.finished('mh', 'b', 'room', yesterday), 0, 'a tab left open on the room of the day before');
    assert.equal(halls.finished('mh', 'b', 'room'), 0, 'a page that followed nothing');
    assert.equal(halls.finished('aq', 'a', 'room', ROOM), 0);
    assert.deepEqual(over(), []);
    assert.equal(halls.finished('mh', 'b', 'room', ROOM), 1, 'whichever page it is');
    assert.deepEqual(over(), [1, 2, 3]);
    assert.equal(log.at(-1), `halls: the mh sale 1874 ended by its room, which says so, last seen at ${iso(last)}`);
    assert.deepEqual(halls.now(), []);
    assert.equal(halls.finished('mh', 'a', 'room', ROOM), 1, 'it need not say it again');

    // The other one: its room never told its number, its page is known by the car it showed. A pause is no end.
    halls.report('mh', [block(1, 'KIA RIO', 2020, 0, { branch: 'Abu Dhabi Branch', pause: { prayer: true, left: 10 * MIN, age: 0 } })], 'c');
    quiet(clock, halls, wait);
    assert.equal(halls.finished('mh', 'c', 'room'), 0);
    quiet(clock, halls, 10 * MIN);
    assert.equal(halls.finished('mh', 'd', 'room'), 0);
    assert.equal(halls.finished('mh', 'c', 'room', yesterday), 1, 'a number the site did not have, on the page that followed that sale');
    assert.deepEqual(over(), [1, 2, 3, 4]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the room of Marhaba says the same before its sale begins: that sale is not over', () => {
  const { store, clock, make } = hallOf(three, START - 20 * MIN);
  const { feed, halls } = make();
  try {
    halls.report('mh', [block(14, THE_ROGUE, 2016, 0, { next: [2, 3], whole: true })], 'a', ROOM);
    quiet(clock, halls, wait);
    assert.equal(halls.finished('mh', 'a', 'room', ROOM), 0);
    clock.at = START + MIN;
    assert.equal(halls.finished('mh', 'a', 'room', ROOM), 0, 'nobody has seen it go yet: it may start late');
    halls.report('mh', [block(14, THE_ROGUE, 2016, 0, { next: [2, 3], whole: true })], 'a', ROOM);
    quiet(clock, halls, wait);
    assert.equal(halls.finished('mh', 'a', 'room', ROOM), 1);
    assert.equal(feed.hallCars('mh')[0]!.status, 'closed');
  } finally {
    halls.stop();
    store.close();
  }
});

test('Marhaba sells nowhere now: every sale that has begun is over, but one that nobody followed and that may start late', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    s.saveMhSale({ id: 1875, startsAt: iso(START + 3 * 60 * MIN), endsAt: null, branch: null, total: 40, runs: {} }, BEFORE);
    s.saveMhCar(car(4, 2020, 'KIA', 'RIO', 1875), null, BEFORE);
  }, START + 59 * MIN);
  const { feed, halls, log } = make();
  const over = () => feed.hallCars('mh').filter((l) => l.sale!.over).map((l) => l.id);
  try {
    assert.equal(halls.finished('mh', 'a', 'all'), 0);
    clock.at += 2 * MIN;
    assert.equal(halls.finished('mh', 'a', 'all'), 1);
    assert.deepEqual([over(), log], [[1, 2, 3], [`halls: the mh sale 1874 ended by its house, which sells nowhere now, last seen at ${iso(clock.at)}`]]);
    // The next one: somebody has seen it begin.
    clock.at = START + 3 * 60 * MIN + MIN;
    halls.report('mh', [block(1, 'KIA RIO', 2020, 0, { branch: null })], 'a');
    quiet(clock, halls, wait);
    assert.equal(halls.finished('mh', 'b', 'all'), 2);
    assert.deepEqual(over(), [1, 2, 3, 4]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('nor is a large sale that nobody followed over before its cars can all have come up', () => {
  const { store, clock, make } = hallOf((s) => saleOf(s, 1874, Array.from({ length: 130 }, (_, i) => car(i + 1, 2020, 'KIA', `MODEL${i + 1}`)), {}, undefined, 130), START + 64 * MIN);
  const { halls } = make();
  try {
    assert.equal(halls.finished('mh', 'a', 'all'), 0);
    clock.at += MIN;
    assert.equal(halls.finished('mh', 'a', 'all'), 1);
  } finally {
    halls.stop();
    store.close();
  }
});

test('Al Qaryah: its sale is over a few minutes after the last number it gave, on each of its lanes', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(), BEFORE));
  const { feed, halls, log } = make();
  const state = () => [feed.lot('aq-900001')!.status, feed.lot('aq-900060')!.sale!.over ?? null];
  try {
    goOn(clock, halls, [18, 20], [50, 52]);
    // Nobody in the room any more. The first lane was at its last car, not the other one.
    quiet(clock, halls, ENDED_MS * 3);
    assert.deepEqual(state(), ['open', null]);
    goOn(clock, halls, [20, 20], [58, 60]);
    const last = clock.at - 6_000;
    quiet(clock, halls, ENDED_MS - 10_000);
    assert.deepEqual(state(), ['open', null]);
    quiet(clock, halls, 20_000);
    assert.deepEqual(state(), ['closed', iso(last)]);
    assert.equal(log.at(-1), `halls: the aq sale 20261218 ended with its run 20 and 60, last seen at ${iso(last)}`);
    assert.deepEqual([halls.now(), halls.ahead(), feed.hallSales()], [[], [], []]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('one lane of Al Qaryah has come to its last car, and nobody was on the other one: its sale is not over', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(), BEFORE));
  const { feed, halls } = make();
  try {
    for (const run of [18, 19, 20]) {
      clock.at += MIN;
      halls.report('aq', [onA(run)]);
      quiet(clock, halls, 10_000);
    }
    quiet(clock, halls, ENDED_MS * 3);
    assert.deepEqual([feed.lot('aq-900001')!.status, feed.lot('aq-900001')!.sale!.over], ['open', undefined]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('Al Qaryah calls the cars left aside after its last number: its sale is not over meanwhile, and is after them', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf().filter((c) => c.lane === 'a'), BEFORE));
  const { feed, halls } = make();
  const over = () => feed.lot('aq-900001')!.sale!.over ?? null;
  /** Three minutes of a car on the block: its page says it as it comes up, then every half minute. */
  const say = (run: number) => {
    for (let age = 0; age < 3 * MIN; age += 30_000) {
      halls.report('aq', [onA(run, { age })], 'a');
      quiet(clock, halls, 30_000);
    }
  };
  try {
    for (const run of [18, 19, 20, 5, 7]) say(run);
    assert.deepEqual([halls.now().map((x) => [x.run, x.reached]), over()], [[[7, 20]], null]);
    // Since that car came up, whatever its page still says of it.
    const last = clock.at - 3 * MIN;
    halls.report('aq', [onA(7, { age: 3 * MIN })], 'a');
    quiet(clock, halls, 2 * MIN - 10_000);
    assert.equal(over(), null);
    quiet(clock, halls, 20_000);
    assert.equal(over(), iso(last));
  } finally {
    halls.stop();
    store.close();
  }
});

test('the site lacks too many cars of a lane of Al Qaryah, or the hall went past them all: nothing says which one is the last', () => {
  for (const [cars, run] of [[listOf().filter((c) => c.lane === 'a' && ![3, 5, 7].includes(c.run!)), 20], [listOf().filter((c) => c.lane === 'a'), 24]] as const) {
    const { store, clock, make } = hallOf((s) => s.keepAqCars([...cars], BEFORE));
    const { feed, halls } = make();
    try {
      halls.report('aq', [onA(run)], 'a');
      quiet(clock, halls, ENDED_MS * 3);
      clock.at = START + 11 * 60 * MIN;
      halls.check();
      assert.equal(feed.lot('aq-900001')!.sale!.over ?? null, null);
    } finally {
      halls.stop();
      store.close();
    }
  }
});

test('a room of Al Qaryah that has closed may show any car, once: its sale goes on when a page is seen to move, or shows a further number', () => {
  const setUp = () => {
    const all = hallOf((s) => s.keepAqCars(listOf().filter((c) => c.lane === 'a'), BEFORE));
    const { feed, halls } = all.make();
    halls.report('aq', [onA(20, { bid: 9_000 })], 'a');
    quiet(all.clock, halls, ENDED_MS + 20_000);
    const over = () => feed.lot('aq-900001')!.sale!.over ?? null;
    assert.notEqual(over(), null);
    return { ...all, feed, halls, over };
  };
  const { store, clock, halls, over } = setUp();
  try {
    for (const [page, run, bid] of [['a', 20, 9_000], ['b', 1, null], ['c', 7, 500], ['b', 1, null], ['b', 20, null], ['b', 1, 500]] as const) {
      clock.at += MIN;
      halls.report('aq', [onA(run, { bid })], page);
      assert.notEqual(over(), null, `${page} ${run}`);
    }
    // The third time that one moves, with a car out of order: it must stay ten seconds.
    clock.at += MIN;
    halls.report('aq', [onA(2, { bid: 500 })], 'b');
    clock.at += 10_000;
    halls.report('aq', [onA(2, { bid: 500, age: 10_000 })], 'b');
    assert.deepEqual([over(), halls.now().map((x) => x.run)], [null, [2]]);
  } finally {
    halls.stop();
    store.close();
  }
  const other = setUp();
  try {
    other.halls.report('aq', [onA(21)], 'z');
    assert.equal(other.over(), null);
  } finally {
    other.halls.stop();
    other.store.close();
  }
});

test('nobody in the room of Al Qaryah: its sale is over once its cars have had the time to come up', () => {
  const HOUR = 60 * MIN;
  const oneLane = listOf().filter((c) => c.lane === 'a').map((c) => ({ ...c, lane: null }));
  /** When the sale is over, in minutes from a moment: looked at every ten seconds around that time only. */
  const overAfter = (all: ReturnType<ReturnType<typeof hallOf>['make']>, clock: { at: number }, from: number, minutes: number) => {
    const over = () => all.feed.lot('aq-900001')!.sale!.over ?? null;
    clock.at = from + (minutes - 1) * MIN;
    all.halls.check();
    assert.equal(over(), null, `not yet ${minutes - 1} minutes after`);
    quiet(clock, all.halls, 80_000);
    assert.equal(over(), iso(from + minutes * MIN));
    assert.match(all.log.at(-1)!, /^halls: the aq sale 20261218 ended by the time its cars take, with nobody in its room, last seen at /);
  };

  // Nobody ever was there: at least eighty cars, three and a half minutes each, and an hour.
  const never = hallOf((s) => s.keepAqCars(oneLane, BEFORE), START + 10 * MIN);
  const a = never.make();
  overAfter(a, never.clock, START, 80 * 3.5 + 60);
  // Somebody comes in all the same, and sees it move.
  a.halls.report('aq', [onA(12, { bid: 500 })], 'a');
  assert.deepEqual(a.halls.now(), []);
  for (const bid of [1_000, 1_500, 2_000]) {
    never.clock.at += 5_000;
    a.halls.report('aq', [onA(12, { bid })], 'a');
  }
  assert.deepEqual([a.halls.now().map((x) => x.run), a.feed.lot('aq-900012')!.sale!.bid, a.feed.lot('aq-900001')!.status, a.feed.lot('aq-900001')!.sale!.over], [[12], 2_000, 'open', undefined]);
  a.halls.stop();
  never.store.close();

  // Left at its eleventh car: the nine others at the pace they had until then, from one minute each to six, and an hour. Left before it, too
  // few were seen: at the usual pace.
  for (const [left, minutes, pace] of [[11, 4, 4], [11, 0.5, 1], [11, 10, 6], [10, 2, 3.5]] as const) {
    const half = hallOf((s) => s.keepAqCars(oneLane, BEFORE), START + 30 * MIN);
    const b = half.make();
    for (let run = 1; run <= left; run++) {
      if (run > 1) half.clock.at += minutes * MIN - 6_000;
      b.halls.report('aq', [onA(run, { lane: null })], 'a');
      half.clock.at += 6_000;
      b.halls.check();
    }
    overAfter(b, half.clock, half.clock.at - 6_000, (20 - left) * pace + 60);
    b.halls.stop();
    half.store.close();
  }

  // Not while somebody is in its room; a pause does not last once nobody is, as it gives no end.
  const few = hallOf((s) => s.keepAqCars(oneLane, BEFORE), START + 8 * HOUR);
  const c = few.make();
  c.halls.report('aq', [onA(16, { lane: null, pause: { prayer: true, left: null, age: 0 } })], 'a');
  few.clock.at += 40 * MIN;
  c.halls.check();
  assert.equal(c.feed.lot('aq-900001')!.sale!.over, undefined);
  c.halls.report('aq', [onA(17, { lane: null, pause: null })], 'a');
  overAfter(c, few.clock, few.clock.at, 3 * 3.5 + 60);
  c.halls.stop();
  few.store.close();
});

test('nobody in the room of a sale of two lanes: the one with most cars left gives its end; never when the site lacks some of them', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(), BEFORE), START + 5 * 60 * MIN);
  const { feed, halls } = make();
  const over = () => feed.lot('aq-900001')!.sale!.over ?? null;
  try {
    halls.report('aq', [onA(18), onB(48)], 'a');
    const from = clock.at;
    clock.at = from + (12 * 3.5 + 59) * MIN;
    halls.check();
    assert.equal(over(), null);
    quiet(clock, halls, 80_000);
    assert.equal(over(), iso(from + (12 * 3.5 + 60) * MIN));
  } finally {
    halls.stop();
    store.close();
  }
  // Long after that time, a page shows its room and does not say which lane it is on: not over before nobody is there.
  const late = hallOf((s) => s.keepAqCars(listOf(), BEFORE), START + 7 * 60 * MIN);
  const it = late.make();
  try {
    it.halls.report('aq', [onA(18, { lane: null })], 'a');
    const seen = late.clock.at;
    it.halls.check();
    assert.equal(it.feed.lot('aq-900001')!.sale!.over, undefined);
    quiet(late.clock, it.halls, wait);
    assert.equal(it.feed.lot('aq-900001')!.sale!.over, iso(seen));
  } finally {
    it.halls.stop();
    late.store.close();
  }
  // The second lane is known by a third of its cars.
  const part = hallOf((s) => s.keepAqCars(listOf().filter((x) => x.lane === 'a' || x.run! % 3 === 0), BEFORE), START + 5 * 60 * MIN);
  const all = part.make();
  try {
    all.halls.report('aq', [onA(18), onB(48)], 'a');
    part.clock.at = START + 11 * 60 * MIN;
    all.halls.check();
    assert.equal(all.feed.lot('aq-900001')!.sale!.over, undefined);
  } finally {
    all.halls.stop();
    part.store.close();
  }
});

test('the number of a room stays with its sale; Al Qaryah’s is given to all, for a link that leads straight there', () => {
  const { store, clock, make } = hallOf((s) => {
    three(s);
    s.keepAqCars(twoLanes(), BEFORE);
  });
  const { halls, told } = make();
  const other = 'c3d4'.repeat(6);
  halls.report('aq', [onA(2)], 'a');
  assert.deepEqual(halls.rooms(), {});
  const events = told.length;
  halls.report('aq', [onA(2, { age: 1_000 })], 'a', ROOM);
  halls.report('aq', [onA(2, { age: 1_000 })], 'a', ROOM);
  halls.report('mh', [block(14, THE_ROGUE, 2016)], 'b', other);
  assert.deepEqual([halls.rooms(), told.length], [{ 'aq-20261218': ROOM }, events + 2], 'told at once, and once; then the other sale, without its number');
  halls.stop();
  // The server starts again, and nobody is in either room: the way there is known all the same.
  clock.at += MIN;
  const again = make();
  assert.deepEqual([again.halls.rooms(), again.halls.finished('mh', 'z', 'room', ROOM)], [{ 'aq-20261218': ROOM }, 0]);
  clock.at += 2 * 60 * MIN;
  assert.equal(again.halls.finished('mh', 'z', 'room', other), 1, 'Marhaba’s is kept too, to know whose end its room tells');
  again.halls.stop();
  store.close();
});

test('the lists of Al Qaryah give the numbers of its rooms before anybody is there: told at once, once, until the day after the sale', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE), START - 6 * 60 * MIN);
  const { halls, told } = make();
  const next = 'c3d4'.repeat(6);
  const said = [{ day: '2026-12-18', room: ROOM }, { day: '2026-12-20', room: next }];
  halls.roomed(said);
  halls.roomed(said);
  halls.roomed([]);
  assert.deepEqual([halls.rooms(), told.length], [{ 'aq-20261218': ROOM, 'aq-20261220': next }, 1]);
  // The house made that sale anew: the last number said is its own.
  halls.roomed([{ day: '2026-12-18', room: 'e5f6'.repeat(6) }]);
  assert.deepEqual([halls.rooms()['aq-20261218'], told.length], ['e5f6'.repeat(6), 2]);
  // A number is that of one sale: said of another day, it is no longer that of the first.
  halls.roomed([{ day: '2026-12-21', room: next }]);
  assert.deepEqual([halls.rooms(), told.length], [{ 'aq-20261218': 'e5f6'.repeat(6), 'aq-20261221': next }, 3]);
  const again = make();
  assert.deepEqual(again.halls.rooms(), halls.rooms(), 'kept so');
  again.halls.stop();
  halls.roomed([{ day: '2026-12-20', room: next }]);
  clock.at = Date.parse('2026-12-19T19:59:00Z');
  assert.deepEqual(Object.keys(halls.rooms()), ['aq-20261218', 'aq-20261220']);
  clock.at += MIN;
  assert.deepEqual(Object.keys(halls.rooms()), ['aq-20261220'], 'two days after it, in the Emirates');
  halls.stop();
  store.close();
});

test('the end a page tells, and the number of its room: from Marhaba’s own page only, and written as they are', () => {
  const read = (o: object) => {
    const s = blocksOf({ house: 'mh', page: 'a', blocks: [], ...o });
    return s && [s.house, s.blocks.length, s.ended ?? null, s.room ?? null];
  };
  assert.deepEqual(read({ ended: 'room', room: ROOM }), ['mh', 0, 'room', ROOM]);
  assert.deepEqual(read({ ended: 'all' }), ['mh', 0, 'all', null]);
  for (const o of [{}, { ended: true }, { ended: 'Auction Ended' }, { house: 'aq', ended: 'room', room: ROOM }, { room: ROOM }]) assert.equal(read(o), null);
  const one = [{ run: 1, age: 0 }];
  assert.deepEqual(read({ blocks: one, ended: 'room', room: ROOM }), ['mh', 1, null, ROOM], 'a car is on the block: it is not over');
  assert.deepEqual(read({ house: 'aq', blocks: one, room: ROOM }), ['aq', 1, null, ROOM]);
  for (const room of [ROOM.toUpperCase(), ROOM.slice(1), `${ROOM}0`, 'g'.repeat(24), 24, null, `${ROOM}\n`]) assert.deepEqual(read({ blocks: one, room }), ['mh', 1, null, null]);
});

// ---------------------------------------------------------------- a room opened before its sale

test('a room open before its sale shows its first car, which waits for the hour: the site hears of it from then on', () => {
  const { store, clock, make } = hallOf(three, START - 40 * MIN);
  const { feed, halls, log, told } = make();
  const rogue = () => feed.hallCars('mh')[0]!.sale!;
  const say = (bid: number) => {
    const age = clock.at - (START - 40 * MIN);
    return halls.report('mh', [block(14, 'NISSAN ROGUE', 2016, age, { bid, bidAge: 0, next: [2, 3], whole: true })], 'a');
  };
  try {
    // It says its car again and again, and its bid moves: those who bid online are there already.
    for (let bid = 4_000; clock.at < START; clock.at += 5 * MIN, bid += 500) {
      assert.deepEqual(say(bid), [{ sale: 1874, lane: null }]);
      halls.check();
    }
    clock.at = START - 1_000;
    assert.deepEqual([halls.now(), halls.ahead(), halls.bids(), told, rogue().up ?? null, rogue().bid ?? null], [[], [], {}, [], null, null]);
    assert.deepEqual(log, ['halls: the mh sale 1874 has its room open before its hour, at run 14']);
    clock.at = START + 20_000;
    say(8_000);
    assert.deepEqual([at(halls.now()), halls.now()[0]!.since], [[[1874, 14, 1, false]], iso(START)], 'on the block since the hour, not since its room opened');
    assert.deepEqual([rogue().up, rogue().bid], [iso(START), 8_000]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('two lanes open before their sale: both wait for the hour, and the way straight to their room is known at once', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(listOf(), BEFORE), START - 50 * MIN);
  const { halls } = make();
  const both = (age: number) => halls.report('aq', [onA(1, { age }), onB(41, { age })], 'a', ROOM);
  try {
    assert.deepEqual(both(0), [{ sale: 20261218, lane: 'a' }, { sale: 20261218, lane: 'b' }]);
    assert.deepEqual([halls.now(), halls.rooms()], [[], { 'aq-20261218': ROOM }]);
    clock.at = START - 1_000;
    both(50 * MIN - 1_000);
    assert.deepEqual(halls.now(), []);
    clock.at = START;
    both(50 * MIN);
    assert.deepEqual(halls.now().map((x) => [x.lane, x.run, x.id, x.since]), [['b', 41, 900_041, iso(START)], ['a', 1, 900_001, iso(START)]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale that starts before its hour is followed once two cars have come after the first one', () => {
  const { store, clock, make } = hallOf(three, START - 12 * MIN);
  const { halls } = make();
  const say = (run: number, name: string, year: number, page = 'a') => {
    clock.at += MIN;
    halls.report('mh', [block(run, name, year, 5_000)], page);
    return at(halls.now());
  };
  try {
    assert.deepEqual([say(13, 'KIA RIO', 2020), say(14, 'NISSAN ROGUE', 2016)], [[], []]);
    // Another page lags behind: the same car, come up twice.
    assert.deepEqual([say(13, 'KIA RIO', 2020, 'b'), say(14, 'NISSAN ROGUE', 2016, 'b')], [[], []]);
    assert.deepEqual(say(15, 'TOYOTA CAMRY', 2014), [[1874, 15, 2, false]]);
    assert.equal(halls.now()[0]!.since, iso(clock.at - 5_000));
    assert.deepEqual(say(16, 'HONDA CIVIC', 2019), [[1874, 16, 3, false]]);
  } finally {
    halls.stop();
    store.close();
  }
});
