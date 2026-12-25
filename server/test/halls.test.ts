import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AqCar } from '../../collector/src/alqaryah.ts';
import { mhInRoom, type MhCar } from '../../collector/src/marhaba.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { createFeed } from '../src/feed.ts';
import { hallTeller, lightKeeper } from '../../prototype/src/extension/hall.ts';
import { countdownIn, isPrayer, pauseEnd, type Pause, type Room } from '../../prototype/src/extension/room.ts';
import { cameUp, inLane, laneIn, lanesOf, type Lane } from '../../prototype/src/lib/block.ts';
import { blocksOf, createHalls, ENDED_MS, NEWS_MS, type Block, type HallNow } from '../src/halls.ts';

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
  const make = (lacks?: (house: string, sale: number, cars: number[]) => void) => {
    const feed = createFeed(store, () => null, () => new Date(clock.at).toISOString());
    const log: string[] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), lacks, now });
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
  assert.deepEqual(halls.bids(), { 'mh-1': { bid: 12_000, on: false, done: true }, 'mh-2': { bid: 9_000, on: true, done: false } });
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
    const r: Room = { branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, amount, aed: amount === null ? null : true, green, next: [], whole: false, pause: null };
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

test('from the room to the site: a bid a second at most, the last one always, and none of the car before', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, feed } = make();
  const heard = bidsOf(feed);
  const teller = hallTeller();
  let sent = 0;
  const room = (run: number, name: string, year: number, amount: number | null): Room => ({
    branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, amount, aed: amount === null ? null : true, green: null, next: [], whole: false, pause: null,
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

test('a pause of the sale, from the room to the site: at once, with its end, and the sale is not lost meanwhile', () => {
  const { store, clock, make } = hallOf(three);
  const { halls, told } = make();
  const teller = hallTeller();
  const from = clock.at;
  const show = (run: number, name: string, year: number, amount: number | null, pause: Pause | null, ms: number) => {
    const r: Room = { branch: 'Sharjah Al Sajaa Branch', lane: null, run, lot: null, name, year, amount, aed: amount === null ? null : true, green: null, next: [], whole: false, pause };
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
  block(run, name, year, 0, { branch: 'ACA - Ind 2', lane: 'a', lot, ...over });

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
  // Nor when it has its name and year too.
  clock.at += MIN;
  halls.report('aq', [aqBlock(8, 900002, 'Ford Edge', 2019)]);
  assert.deepEqual(at(halls.now()), [[20261218, 8, null, false]]);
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

test('a sale on two lanes at once: each is followed for its own, with its bids, its light and its cars', () => {
  const { store, clock, make } = hallOf((s) => s.keepAqCars(twoLanes(), BEFORE));
  const all = make();
  const { halls, log } = all;
  const site = siteOf(all);
  assert.equal(halls.report('aq', [onA(2, { bid: 12_000, green: false }), onB(42, { bid: 4_000, green: true })]), 2);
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
