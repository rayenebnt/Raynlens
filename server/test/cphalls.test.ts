// Copart's live sales, on several lanes at once, as the browsers of the team see them: which sale the cars of a live page are of, where each
// lane stands, whose turn is over, and when a lane and its sale are (src/halls.ts, ../../collector/src/copart.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpCalendarOf, cpCarOf, cpLiveAt, cpSaleId, type CpSent } from '../../collector/src/copart.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import { carOf } from '../../prototype/src/lib/car.ts';
import { placeOf, resultNow, runAhead, saleLanes, takeHalls } from '../../prototype/src/lib/hall-now.ts';
import { ALONE, createFeed, type Change } from '../src/feed.ts';
import { blocksOf, createHalls, NEWS_MS, type Block, type HallNow } from '../src/halls.ts';

/** A Monday, 17:00 in the Emirates. */
const START = Date.parse('2027-01-18T13:00:00.000Z');
const SALE = 202701180;
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** A car as the extension sends it, from a list; `lane`: from the page of its live sale. */
const sent = (lot: number, run: number | null, over: Record<string, unknown> = {}): CpSent =>
  cpCarOf({ lot, name: '2020 TOYOTA COROLLA', km: 80_000, category: 'M', state: [], bid: 1_000, at: iso(START), run, photos: 1, ...over }, START)!;
const live = (lot: number, run: number, lane: string, over: Record<string, unknown> = {}): CpSent => sent(lot, run, { at: null, lane: `lane-${lane}`, live: true, ...over });
/** Lane a: 70000201 to 70000208, at runs 1 to 8. Lane b: 70000241 to 70000248, at runs 41 to 48. */
const A = [1, 2, 3, 4, 5, 6, 7, 8];
const B = A.map((n) => n + 40);
const lotAt = (run: number) => 70_000_200 + run;

/** The block of a lane, as its page shows it at that run: the cars after it, all of them. */
const on = (lane: string, run: number, over: Partial<Block> = {}): Block => {
  const runs = lane === 'a' ? A : B;
  return {
    branch: null, lane, run, lot: lotAt(run), name: 'TOYOTA COROLLA', year: 2020, age: 0, bid: null, bidAge: 0, green: false, greenBid: null,
    next: runs.filter((n) => n > run).map(lotAt), whole: true, pause: null, ...over,
  };
};

function site(fill: (store: Store) => void = () => {}, from = START + 10 * MIN) {
  const store = openStore(':memory:');
  fill(store);
  const clock = { at: from };
  const make = () => {
    const feed = createFeed(store, () => null, () => iso(clock.at));
    const log: string[] = [];
    const halls = createHalls({ feed, store, log: (m) => log.push(m), now: () => clock.at });
    const told: HallNow[][] = [];
    halls.subscribe((h) => told.push(h));
    return { feed, halls, log, told };
  };
  return { store, clock, make };
}
/** Time goes by, the halls being looked at every ten seconds, as on the server; `say`: what the pages still open say meanwhile. */
const wait = (clock: { at: number }, halls: { check(): void }, ms: number, say: () => void = () => {}) => {
  for (const end = clock.at + ms; clock.at < end; ) {
    clock.at = Math.min(end, clock.at + 10_000);
    say();
    halls.check();
  }
};
const where = (h: HallNow[]) => Object.fromEntries(h.map((x) => [x.lane, x.ended ? 'over' : x.lost ? 'lost' : x.run]));

test('the sale of the cars of a live page, which gives no date: the one under way, or the one of the day', () => {
  const at = (day: string, time = '13:20') => Date.parse(`${day}T${time}:00.000Z`);
  const known = ['2027-01-11T13:00:00.000Z', iso(START), '2027-01-19T15:00:00.000Z', '2027-01-25T13:00:00.000Z'];
  assert.equal(cpLiveAt(known, at('2027-01-18')), iso(START));
  assert.equal(cpLiveAt(known, at('2027-01-18', '09:00')), iso(START), 'its page opened in the morning');
  assert.equal(cpLiveAt(known, at('2027-01-19', '15:40')), '2027-01-19T15:00:00.000Z');
  // Known by nobody: the usual hours, on Mondays and Tuesdays.
  assert.equal(cpLiveAt([], at('2027-01-18')), iso(START));
  assert.equal(cpLiveAt(['2027-01-25T13:00:00.000Z'], at('2027-01-19', '16:00')), '2027-01-19T15:00:00.000Z');
  // Any other day: about now, and that start is known from then on.
  assert.equal(cpLiveAt([], at('2027-01-20', '10:47')), '2027-01-20T10:30:00.000Z');
  assert.equal(cpLiveAt(['2027-01-20T10:30:00.000Z'], at('2027-01-20', '11:20')), '2027-01-20T10:30:00.000Z');
  // Past midnight in the Emirates, the one that began the evening before.
  assert.equal(cpLiveAt(['2027-01-18T17:30:00.000Z', '2027-01-19T15:00:00.000Z'], at('2027-01-18', '21:00')), '2027-01-18T17:30:00.000Z');
});

test('the cars of a live page join its sale with their lane; not those the site has in a later one, nor those of a page left open', () => {
  const { store, clock, make } = site();
  const { feed, halls } = make();
  const of = (lot: number) => {
    const s = feed.lot(`cp-${lot}`)?.sale;
    return s && [s.id, s.run, s.lane];
  };
  try {
    feed.estimateCp([sent(70_000_001, 5), sent(70_000_002, 6, { at: '2027-01-25T13:00:00.000Z' })], true);
    assert.deepEqual([of(70_000_001), of(70_000_002)], [[SALE, 5, undefined], [202701250, 6, undefined]]);
    const [one] = feed.estimateCp([live(70_000_001, 5, 'c', { bid: 2_000 }), live(70_000_002, 6, 'c'), live(70_000_009, 7, 'c')], true);
    assert.deepEqual([one!.sale!.id, one!.sale!.at, one!.sale!.prebid], [SALE, iso(START), 2_000]);
    assert.deepEqual([of(70_000_001), of(70_000_002), of(70_000_009)], [[SALE, 5, 'c'], [202701250, 6, 'c'], [SALE, 7, 'c']]);
    // The next evening, the page is still open: its cars were sold the day before.
    clock.at = Date.parse('2027-01-19T15:30:00.000Z');
    feed.estimateCp([live(70_000_001, 5, 'c')], true);
    assert.deepEqual(of(70_000_001), [SALE, 5, 'c']);
    // A week later, it is for sale again, on another lane.
    clock.at = START + 7 * 24 * 60 * MIN + 5 * MIN;
    feed.estimateCp([live(70_000_001, 9, 'd', { bid: null })], true);
    assert.deepEqual(of(70_000_001), [202701250, 9, 'd']);
    // Of a visitor's page, nothing is kept.
    feed.estimateCp([live(70_000_003, 10, 'd')]);
    assert.equal(feed.lot('cp-70000003'), undefined);
  } finally {
    halls.stop();
    store.close();
  }
});

test('the calendar of Copart: the sales it adds and takes off, told to every page at once; the cars of one it has are dated by it', () => {
  const { store, clock, make } = site(() => {}, START - 48 * 60 * MIN);
  const { feed, halls } = make();
  const [WED, LATER] = ['2027-01-20T10:15:00.000Z', '2027-01-25T13:00:00.000Z'];
  const DIC = { place: 'DUBAI INDUSTRIAL CITY - Dubai', yard: 470 };
  const COURTS = { place: 'Bank Repo Court Vehicles', yard: 472 };
  const read = (...sales: { at: string; place: string; yard: number }[]) =>
    feed.announceCp(cpCalendarOf({ house: 'cp', now: clock.at, read: clock.at, from: iso(START - 7 * 24 * 60 * MIN), to: iso(START + 21 * 24 * 60 * MIN), sales }, clock.at)!);
  const sales = () => feed.hallSales().map((s) => [s.id, s.at, s.branch, s.cars, s.yard]);
  const shown = () => feed.snapshot().copart?.sales.map((s) => [s.id, s.branch, s.shown]);
  const heard: Change[] = [];
  feed.subscribe((e) => heard.push(e.change));
  const told = () => heard.splice(0).map((c) => (c.type === 'lots' ? [c.lots.length, c.drop.length] : c.type));
  try {
    feed.estimateCp([sent(70_000_100, null), sent(70_000_101, null)], true);
    assert.deepEqual([sales(), told()], [[[SALE, iso(START), null, 2, undefined]], [[2, 0]]]);
    read({ at: iso(START), ...DIC }, { at: WED, ...COURTS });
    assert.deepEqual(sales(), [[SALE, iso(START), DIC.place, 2, 470], [202701200, WED, COURTS.place, 0, 472]]);
    assert.deepEqual([shown(), told()], [[[SALE, DIC.place, 2], [202701200, COURTS.place, 0]], ['reload']]);
    clock.at += MIN;
    read({ at: iso(START), ...DIC }, { at: WED, ...COURTS });
    feed.refresh();
    assert.deepEqual(told(), [], 'the same calendar changes nothing');
    // The first one is put on another day, at another hour: its cars leave with it, until a page says where they went.
    clock.at += MIN;
    read({ at: WED, ...COURTS }, { at: LATER, ...DIC });
    assert.deepEqual([sales(), told()], [[[202701200, WED, COURTS.place, 0, 472], [202701250, LATER, DIC.place, 0, 470]], ['reload']]);
    assert.deepEqual([feed.lot('cp-70000100'), feed.lot('cp-70000101')], [undefined, undefined]);
    clock.at += MIN;
    const [one] = feed.estimateCp([sent(70_000_100, null, { at: LATER })], true);
    assert.deepEqual([one!.sale!.at, sales().at(-1), told()], [LATER, [202701250, LATER, DIC.place, 1, 470], [[1, 0]]]);
    // A quarter past two there on a Wednesday: no usual hour, but its calendar says it. A car of its live page is of that sale.
    clock.at = Date.parse(WED) + 32 * MIN;
    feed.estimateCp([live(70_000_201, 1, 'a')], true);
    assert.deepEqual([feed.lot('cp-70000201')?.sale?.at, sales()[0]], [WED, [202701200, WED, COURTS.place, 1, 472]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale its calendar announces, none of whose cars the site has: somebody is awaited there from its hour on, and its live page says them', () => {
  const { store, clock, make } = site(() => {}, START - 3 * 60 * MIN);
  const { feed, halls } = make();
  const place = 'Bank Repo Court Vehicles';
  const ahead = () => halls.ahead().map((h) => [h.house, h.sale, h.lane, h.branch, h.empty, h.left.length]);
  try {
    feed.announceCp(cpCalendarOf({ house: 'cp', now: 0, read: 0, sales: [{ at: iso(START), place, yard: 472 }] }, clock.at)!);
    clock.at = START - 1;
    assert.deepEqual(ahead(), []);
    clock.at = START + 3 * MIN;
    assert.deepEqual([ahead(), halls.lanesKnown(SALE)], [[['cp', SALE, null, place, iso(START), 0]], null]);
    // Its first lane's page is open: the cars it shows are of that sale.
    feed.estimateCp(A.map((run) => live(lotAt(run), run, 'a')), true);
    halls.report('cp', [on('a', 1)], 'one');
    assert.deepEqual([ahead().map(([, sale, lane, , empty, left]) => [sale, lane, empty, left]), halls.lanesKnown(SALE)], [[[SALE, 'a', null, 7]], { lanes: ['a'], more: false }]);
    // It lasts five hours at most, as far as anybody knows.
    clock.at = START + 5 * 60 * MIN;
    assert.deepEqual(ahead(), []);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale its calendar announces whose cars are all found in another one: every page reads the sales again', () => {
  const { store, clock, make } = site(() => {}, START - 12 * 60 * MIN);
  const { feed, halls } = make();
  const LATER = '2027-01-25T13:00:00.000Z';
  const lots = Array.from({ length: 8 }, (_, i) => 70_000_100 + i);
  const place = 'DUBAI INDUSTRIAL CITY - Dubai';
  const heard: Change[] = [];
  feed.subscribe((e) => heard.push(e.change));
  try {
    feed.estimateCp(lots.map((lot) => sent(lot, null)), true);
    feed.announceCp(cpCalendarOf({ house: 'cp', now: 0, read: 0, sales: [{ at: iso(START), place }] }, clock.at)!);
    heard.length = 0;
    clock.at += MIN;
    feed.estimateCp(lots.map((lot) => sent(lot, null, { at: LATER })), true);
    assert.deepEqual([heard.map((c) => c.type), feed.hallSales().map((s) => [s.id, s.branch])], [['reload'], [[202701250, null]]]);
    // Its calendar read since still has it: it stands, without a car.
    clock.at += MIN;
    feed.announceCp(cpCalendarOf({ house: 'cp', now: 0, read: 0, sales: [{ at: iso(START), place }] }, clock.at)!);
    assert.deepEqual([heard.map((c) => c.type), feed.hallSales().map((s) => [s.id, s.cars])], [['reload', 'reload'], [[SALE, 0], [202701250, 8]]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale Copart moves leaves the site with the page that says it, its last cars too, which nobody read again', () => {
  const { store, clock, make } = site(() => {}, START - 24 * 60 * MIN);
  const { feed, halls } = make();
  const LATER = '2027-01-25T13:00:00.000Z';
  const lots = Array.from({ length: 20 }, (_, i) => 70_000_100 + i);
  const cars = (from: number, to: number, over: Record<string, unknown> = {}) => lots.slice(from, to).map((lot) => sent(lot, null, over));
  const sales = () => feed.hallSales().map((s) => [s.id, s.cars]);
  const heard: Change[] = [];
  feed.subscribe((e) => heard.push(e.change));
  const drops = () => heard.splice(0).flatMap((c) => (c.type === 'lots' ? c.drop : [c.type]));
  try {
    feed.estimateCp(cars(0, 20), true);
    assert.deepEqual([sales(), drops()], [[[SALE, 20]], []]);
    // The list of the next one, page after page: at first, a few cars put off.
    clock.at += MIN;
    feed.estimateCp(cars(0, 10, { at: LATER }), true);
    assert.deepEqual([sales(), drops()], [[[SALE, 10], [202701250, 10]], []]);
    clock.at += 5_000;
    const [again] = feed.estimateCp(cars(10, 17, { at: LATER }), true);
    assert.deepEqual([sales(), drops(), again!.sale!.id], [[[202701250, 17]], ['cp-70000117', 'cp-70000118', 'cp-70000119'], 202701250]);
    // One of these on a page that gives no date: on offer, its sale not known, and still not on the site.
    const [left] = feed.estimateCp([sent(70_000_117, null, { at: null })], true);
    assert.deepEqual([left!.sale!.undated, feed.lot('cp-70000117')], [true, undefined]);
    // The list of the sale itself, opened since, still shows them: it stands.
    clock.at += MIN;
    feed.estimateCp(cars(17, 20), true);
    assert.deepEqual([sales(), drops()], [[[SALE, 3], [202701250, 17]], []]);
    // The time that passes, and the next reading of the other houses, change nothing of it.
    clock.at += 5 * MIN;
    feed.refresh();
    assert.deepEqual(sales(), [[SALE, 3], [202701250, 17]]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a sale taken for one that was not held, whose live page somebody opens all the same: it is, with the cars left in it', () => {
  const { store, clock, make } = site(() => {}, START);
  const { feed, halls } = make();
  // A Wednesday, at an hour that is not a usual one.
  const [FIRST, LATER] = ['2027-01-20T10:15:00.000Z', '2027-01-25T13:00:00.000Z'];
  const sales = () => feed.hallSales().map((s) => [s.id, s.at, s.cars]);
  try {
    feed.estimateCp([...A, ...B].map((n) => sent(lotAt(n), n, { at: FIRST })), true);
    clock.at = Date.parse(FIRST) + 20 * MIN;
    const said = feed.estimateCp([...B, ...A.slice(0, 6)].map((n) => sent(lotAt(n), null, { at: LATER })), true);
    assert.deepEqual(sales(), [[202701250, LATER, 14]]);
    assert.ok(said.every((l) => l.sale!.at === LATER && !l.sale!.passes), 'they come up for the first time');
    clock.at += 20 * MIN;
    feed.estimateCp([live(lotAt(7), 7, 'a'), live(lotAt(8), 8, 'a')], true);
    assert.deepEqual(sales(), [[202701200, FIRST, 2], [202701250, LATER, 14]]);
    assert.equal(feed.lot(`cp-${lotAt(41)}`)!.sale!.passes?.length, 1);
    halls.report('cp', [on('a', 7, { next: [lotAt(8)] })], 'pa');
    assert.deepEqual(where(halls.now()), { a: 7 });
  } finally {
    halls.stop();
    store.close();
  }
});

const filled = (store: Store) => store.keepCpCars([...A.map((n) => ({ ...sent(lotAt(n), n), lane: null })), ...B.map((n) => ({ ...sent(lotAt(n), n), lane: null }))], iso(START - 60 * MIN));
/** The two lanes as their pages list them, from these runs on: what the extension says of the cars as it opens there. */
const listed = (feed: ReturnType<typeof createFeed>, a: number, b: number) =>
  feed.estimateCp([...A.filter((n) => n >= a).map((n) => live(lotAt(n), n, 'a')), ...B.filter((n) => n >= b).map((n) => live(lotAt(n), n, 'b'))], true);

test('each lane goes on for its own; a car had its turn when its lane lists it no more', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls, told } = make();
  const cars = () => feed.hallCars('cp').map((l) => carOf(l, ALONE));
  const say = (run: number) => {
    takeHalls(halls.now());
    const c = cars().find((x) => x.id === `cp-${lotAt(run)}`)!;
    const p = placeOf(c);
    return p === null ? null : p.is === 'next' ? [p.n, p.run] : p.is;
  };
  try {
    // Opened as the third car of lane a and the second one of lane b come up.
    listed(feed, 3, 42);
    halls.report('cp', [on('a', 3)], 'pa');
    halls.report('cp', [on('b', 42, { green: true })], 'pb');
    assert.deepEqual(where(halls.now()), { a: 3, b: 42 });
    assert.deepEqual([say(3), say(4), say(8), say(42), say(43)], ['now', [1, 4], [5, 8], 'now', [1, 43]]);
    // Once these have stayed there a little, those before them have had their turn, on whichever lane their number says.
    clock.at += 6_000;
    halls.check();
    assert.deepEqual([say(1), say(2), say(41), say(4)], ['past', 'past', 'past', [1, 4]]);
    // Lane a goes on; the fifth car was withdrawn meanwhile. Nothing changes on lane b.
    clock.at += 40_000;
    halls.report('cp', [on('a', 3, { age: 46_000, bid: 9_000, next: [4, 6, 7, 8].map(lotAt) })], 'pa');
    clock.at += 5_000;
    halls.report('cp', [on('a', 4, { next: [6, 7, 8].map(lotAt) })], 'pa');
    halls.report('cp', [on('b', 42, { age: 51_000, green: true })], 'pb');
    clock.at += 6_000;
    halls.check();
    assert.deepEqual([say(3), say(4), say(5), say(6), say(43)], ['past', 'now', 'past', [1, 6], [1, 43]]);
    const lot = feed.lot(`cp-${lotAt(3)}`)!.sale!;
    assert.deepEqual([lot.bid, lot.green, lot.lane, !!lot.up, !!lot.done], [9_000, false, 'a', true, true]);
    assert.deepEqual(saleLanes('cp', { id: SALE }, cars()), [{ lane: 'a', from: 1, to: 8 }, { lane: 'b', from: 9, to: 48 }]);
    assert.ok(told.length >= 3);
  } finally {
    halls.stop();
    store.close();
    takeHalls([]);
  }
});

test('a car to come goes by its own number: the numbers of a lane may have holes', () => {
  const now = { house: 'cp', run: 12 } as const;
  assert.deepEqual([runAhead(now, 0, 14), runAhead(now, 1, 19), runAhead(now, 2, null)], [14, 19, 15], 'by its place when it is not known');
  // In a hall, which may call a car at another number than the one it gave, by its place there.
  assert.deepEqual([runAhead({ house: 'mh', run: 12 }, 0, 14), runAhead({ house: 'aq', run: 12 }, 1, 19)], [13, 14]);
});

test('with one lane open, nothing is said of the cars of the others', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls } = make();
  try {
    feed.estimateCp(B.map((n) => live(lotAt(n), n, 'b')), true);
    halls.report('cp', [on('b', 44)], 'pb');
    wait(clock, halls, 60_000, () => halls.report('cp', [on('b', 44, { age: 60_000 })], 'pb'));
    const state = (run: number) => {
      const s = feed.lot(`cp-${lotAt(run)}`)!.sale!;
      return s.up ? 'up' : s.done ? 'done' : 'to come';
    };
    assert.deepEqual([1, 8, 41, 43, 44, 45].map(state), ['to come', 'to come', 'done', 'done', 'up', 'to come']);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a car is known by its number alone: what the site does not have is shown apart, and never taken for another of the same name', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls } = make();
  try {
    listed(feed, 1, 41);
    // A motorbike the site leaves out, at the run of no car; then a Corolla it does not know, at that of one it has.
    halls.report('cp', [on('a', 2, { lot: 70_000_291, name: 'MADEUP ROADSTER', year: 2019, bid: 3_000, next: [3, 4].map(lotAt) })], 'pa');
    assert.deepEqual(halls.now().map((h) => [h.sale, h.lane, h.id, h.year, h.bid]), [[SALE, 'a', null, 2019, 3_000]]);
    clock.at += 30_000;
    halls.report('cp', [on('a', 3, { lot: 70_000_292, next: [4].map(lotAt) })], 'pa');
    assert.deepEqual(halls.now().map((h) => [h.run, h.id, h.make, h.model]), [[3, null, 'Toyota', 'Corolla']]);
    assert.deepEqual(halls.now()[0]!.gone!.map((g) => [g.run, g.year, g.bid]), [[2, 2019, 3_000]]);
    // The last vehicle of the lane, of which the site knows nothing: it is still that sale's.
    clock.at += 30_000;
    halls.report('cp', [on('a', 9, { lot: 70_000_293, next: [] })], 'pa');
    assert.deepEqual(halls.now().map((h) => [h.sale, h.run, h.id]), [[SALE, 9, null]]);
    // Once the site has the second one, what was seen of it on the block is that car's.
    feed.estimateCp([live(70_000_292, 3, 'a')], true);
    halls.check();
    assert.ok(feed.lot('cp-70000292')!.sale!.up);
  } finally {
    halls.stop();
    store.close();
  }
});

test('a lane is over once it lists nobody and nothing moves there; the sale once all its lanes are', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls, log } = make();
  const open = () => feed.lot(`cp-${lotAt(1)}`)!.status;
  try {
    listed(feed, 1, 41);
    halls.report('cp', [on('a', 7)], 'pa');
    halls.report('cp', [on('b', 41)], 'pb');
    clock.at += 45_000;
    halls.report('cp', [on('a', 8, { bid: 4_000 })], 'pa');
    halls.report('cp', [on('b', 42)], 'pb');
    let last = clock.at;
    // Bids on the last car of lane a, for a while: it goes on.
    for (let bid = 4_500; bid <= 7_500; bid += 500) {
      wait(clock, halls, 60_000, () => halls.report('cp', [on('b', 42, { age: clock.at - last })], 'pb'));
      halls.report('cp', [on('a', 8, { age: clock.at - last, bid })], 'pa');
      assert.deepEqual(where(halls.now()), { a: 8, b: 42 });
    }
    const say = (run: number) => () => {
      halls.report('cp', [on('a', 8, { age: clock.at - last, bid: 7_500, bidAge: 300_000 })], 'pa');
      halls.report('cp', [on('b', run, { age: clock.at - at })], 'pb');
    };
    let at = last;
    wait(clock, halls, 3 * MIN, say(42));
    assert.deepEqual(where(halls.now()), { a: 'over', b: 42 }, 'nothing has moved for two minutes');
    assert.ok(feed.lot(`cp-${lotAt(8)}`)!.sale!.done);
    assert.equal(open(), 'open');
    // Copart puts two more cars on it: it goes on.
    feed.estimateCp([live(70_000_281, 9, 'a')], true);
    halls.report('cp', [on('a', 8, { age: clock.at - last, bid: 7_500, bidAge: 300_000, next: [70_000_281] })], 'pa');
    halls.check();
    assert.deepEqual(where(halls.now()), { a: 8, b: 42 });
    halls.report('cp', [on('a', 9, { lot: 70_000_281, next: [] })], 'pa');
    // Both come to their last car, one after the other, and nobody says anything any more.
    at = last = clock.at;
    halls.report('cp', [on('b', 48)], 'pb');
    wait(clock, halls, 2 * MIN + 20_000);
    assert.deepEqual(halls.now(), []);
    assert.equal(open(), 'closed');
    assert.equal(feed.lot(`cp-${lotAt(1)}`)!.sale!.over, iso(last));
    assert.ok(log.some((m) => /the cp sale 202701180 ended with its run 9 and 48/.test(m)), log.join('\n'));
  } finally {
    halls.stop();
    store.close();
  }
});

test('its lanes nobody opened: the sale is over some time after the others', () => {
  const { store, clock, make } = site((s) => {
    filled(s);
    s.keepCpCars(Array.from({ length: 20 }, (_, i) => ({ ...sent(70_000_100 + i, 100 + i), lane: null })), iso(START - 60 * MIN));
  });
  const { feed, halls } = make();
  try {
    listed(feed, 1, 41);
    halls.report('cp', [on('a', 8)], 'pa');
    halls.report('cp', [on('b', 48)], 'pb');
    wait(clock, halls, 10 * MIN);
    assert.deepEqual(where(halls.now()), { a: 'over', b: 'over' });
    assert.equal(feed.lot('cp-70000100')!.status, 'open');
    wait(clock, halls, 40 * MIN);
    assert.equal(feed.lot('cp-70000100')!.status, 'closed');
    assert.deepEqual(halls.now(), []);
  } finally {
    halls.stop();
    store.close();
  }
});

test('with nobody there any more, it is over once the cars left have had the time to come up; one nobody followed, at its hour', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls } = make();
  const status = () => feed.lot(`cp-${lotAt(48)}`)!.status;
  try {
    listed(feed, 1, 41);
    halls.report('cp', [on('a', 2)], 'pa');
    halls.report('cp', [on('b', 42)], 'pb');
    wait(clock, halls, NEWS_MS + 20_000);
    assert.deepEqual(where(halls.now()), { a: 'lost', b: 'lost' });
    // Six cars left on each lane, a minute each, and twenty minutes more.
    wait(clock, halls, 24 * MIN);
    assert.equal(status(), 'open');
    wait(clock, halls, 3 * MIN);
    assert.equal(status(), 'closed');
    // Somebody opens a lane again, and it goes on.
    halls.report('cp', [on('a', 5)], 'pc');
    assert.equal(status(), 'open');
    assert.deepEqual(where(halls.now()).a, 5);
  } finally {
    halls.stop();
    store.close();
  }
  const alone = site(filled);
  const { feed: f, halls: h } = alone.make();
  try {
    wait(alone.clock, h, 60 * MIN);
    assert.equal(f.lot(`cp-${lotAt(1)}`)!.status, 'open');
  } finally {
    h.stop();
    alone.store.close();
  }
});

test('what the browsers that open its pages by themselves are told: a sale nobody follows, then each lane somebody did', () => {
  const { store, clock, make } = site(filled, START - 5 * MIN);
  const { feed, halls } = make();
  /** The lanes, since which minute of the sale nobody is there, and how many cars are still to come. */
  const ahead = () => halls.ahead().filter((h) => h.house === 'cp').map((h) => [h.lane, h.empty && Math.round((Date.parse(h.empty) - START) / MIN), h.left.length]);
  const known = () => halls.lanesKnown(SALE)!;
  try {
    assert.deepEqual(ahead(), [], 'it has not started');
    clock.at = START + 10_000;
    assert.deepEqual([ahead(), known()], [[[null, 0, 16]], { lanes: [], more: true }]);
    assert.equal(halls.lanesKnown(202701250), null, 'no such sale');
    // Its first lane is there. The cars after it are known; those of the other lane are on none.
    feed.estimateCp(A.map((n) => live(lotAt(n), n, 'a')), true);
    halls.report('cp', [on('a', 1)], 'pa');
    assert.deepEqual([ahead(), known()], [[['a', null, 7]], { lanes: ['a'], more: true }]);
    // The second one: all its cars are.
    clock.at += MIN;
    listed(feed, 1, 41);
    halls.report('cp', [on('a', 2)], 'pa');
    halls.report('cp', [on('b', 41)], 'pb');
    assert.deepEqual([ahead(), known()], [[['a', null, 6], ['b', null, 7]], { lanes: ['a', 'b'], more: false }]);
    // Its page is gone.
    const left = clock.at;
    let run = 2;
    wait(clock, halls, 4 * MIN, () => {
      if (clock.at - left > 2 * MIN) run = 3;
      halls.report('cp', [on('a', run)], 'pa');
    });
    assert.deepEqual(ahead(), [['a', null, 5], ['b', Math.round((left - START) / MIN), 7]]);
    // The first one is over: the second is still to follow, and both are still known.
    halls.report('cp', [on('a', 8)], 'pa');
    wait(clock, halls, 6 * MIN);
    assert.deepEqual([ahead().map(([lane]) => lane), known()], [['b'], { lanes: ['a', 'b'], more: false }]);
  } finally {
    halls.stop();
    store.close();
  }
});

test('its cars say that a sale has more lanes than those known, as far as they can', () => {
  const others = Array.from({ length: 8 }, (_, i) => ({ ...sent(70_000_100 + i, 100 + i), lane: null }));
  const known = (n: number) => {
    const { store, make } = site((s) => {
      filled(s);
      s.keepCpCars(others.slice(0, n), iso(START - 60 * MIN));
    });
    const { feed, halls } = make();
    try {
      listed(feed, 1, 41);
      halls.report('cp', [on('a', 1)], 'pa');
      halls.report('cp', [on('b', 41)], 'pb');
      return halls.lanesKnown(SALE);
    } finally {
      halls.stop();
      store.close();
    }
  };
  // Eight cars on each: a few of no lane may have been withdrawn; as many again are on another one.
  assert.deepEqual([0, 6, 8].map(known), [false, false, true].map((more) => ({ lanes: ['a', 'b'], more })));
});

test('the server starts again during a sale: a lane that was over still is, the other one goes on from its page', () => {
  const { store, clock, make } = site(filled);
  const one = make();
  listed(one.feed, 1, 41);
  one.halls.report('cp', [on('a', 7)], 'pa');
  one.halls.report('cp', [on('b', 44)], 'pb');
  clock.at += 30_000;
  one.halls.report('cp', [on('a', 8, { bid: 5_000 })], 'pa');
  wait(clock, one.halls, 3 * MIN, () => one.halls.report('cp', [on('b', 44, { age: clock.at })], 'pb'));
  assert.deepEqual(where(one.halls.now()), { a: 'over', b: 44 });
  one.halls.stop();
  const two = make();
  try {
    assert.deepEqual(where(two.halls.now()), { a: 'over', b: 'lost' });
    wait(clock, two.halls, 30_000);
    two.halls.report('cp', [on('b', 45)], 'pb');
    assert.deepEqual(where(two.halls.now()), { a: 'over', b: 45 });
  } finally {
    two.halls.stop();
    store.close();
  }
});

test('a seller without a minimum: the highest bid wins the car; with one, the seller decides', () => {
  const { store, clock, make } = site(filled);
  const { feed, halls } = make();
  const result = (run: number) => {
    takeHalls(halls.now());
    const r = resultNow(carOf(feed.lot(`cp-${lotAt(run)}`)!, ALONE), clock.at);
    return r && [r.is, r.why];
  };
  try {
    listed(feed, 1, 41);
    const seen = [
      { run: 1, green: true, bid: 9_000 },
      { run: 2, green: false, bid: 4_000 },
      { run: 3, green: true, bid: null },
      { run: 4, green: false, bid: null },
      { run: 5, green: false, bid: 2_000 },
    ];
    for (const { run, green, bid } of seen) {
      halls.report('cp', [on('a', run, { green })], 'pa');
      clock.at += 10_000;
      halls.report('cp', [on('a', run, { green, bid, age: 10_000, ...(green && { greenBid: null }) })], 'pa');
      clock.at += 20_000;
    }
    assert.deepEqual([1, 2, 3, 4, 5].map(result), [['sold', 'pure'], ['waiting', 'seller'], null, null, null]);
    assert.deepEqual(halls.bids()[`cp-${lotAt(1)}`], { bid: 9_000, on: false, done: true, result: { is: 'sold', why: 'pure' } });
    // The seller has had the time to answer: nothing says what they said.
    clock.at += 5 * 24 * 60 * MIN;
    assert.equal(result(2), null);
    assert.deepEqual(result(1), ['sold', 'pure']);
  } finally {
    halls.stop();
    store.close();
    takeHalls([]);
  }
});

test('what a live page of Copart sends: an empty list may be a whole one', () => {
  const said = (over: object) => blocksOf({ house: 'cp', page: 'pa', blocks: [{ run: 8, age: 0, lot: lotAt(8), lane: 'lane-a', ...over }] })!.blocks[0]!;
  assert.deepEqual([said({ next: [], whole: true }).whole, said({ next: [] }).whole, said({ next: [lotAt(9)], whole: true }).whole], [true, false, true]);
  assert.equal(said({}).lane, 'a');
  assert.equal(blocksOf({ house: 'mh', blocks: [{ run: 8, age: 0, next: [], whole: true }] })!.blocks[0]!.whole, false);
  assert.equal(cpSaleId(iso(START)), SALE);
});
