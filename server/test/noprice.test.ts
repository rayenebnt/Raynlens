// A car of Marhaba with no price yet, neither a starting price nor an online bid: the site and the extension give its
// highest bid to make from its resale value, then its verdict once it has a price (prototype/src/lib/car.ts); a viewer
// without a paid plan learns only that its analysis exists (src/access.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { openStore } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { atMaxBid, carAt, carOf, hasAnalysis, isNoBid, isValued, maxBidOf } from '../../prototype/src/lib/car.ts';
import { createAccess, type PubLot } from '../src/access.ts';
import { ALONE, createFeed, keyOf } from '../src/feed.ts';
import { createHalls } from '../src/halls.ts';

const T1 = '2026-12-17T08:00:00.000Z';
const RESALE = { value: 40_000, low: 37_000, high: 43_000, count: 2, conf: 'low', none: null, notes: [], comps: [] } satisfies SnapshotLot['resale'];
const LEFT_OUT = { ...RESALE, value: null, low: null, high: null, conf: null, none: 'not_enough' } satisfies SnapshotLot['resale'];
/** Worth less than its fees: no bid leaves a margin, however low. */
const POOR = { ...RESALE, value: 1_000, low: 900, high: 1_100 } satisfies SnapshotLot['resale'];

/** Two made-up cars of one live sale, 1 without a starting price and 2 with one, as the sale gives them. */
function lots(resale: SnapshotLot['resale'] = RESALE): Map<string, SnapshotLot> {
  const store = openStore(':memory:');
  store.saveMhSale({ id: 9, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: 'Example Branch', total: 2, runs: {} }, T1);
  const car = (id: number, startBid: number | null): MhCar => ({
    id,
    permalink: `2016-nissan-rogue-${id}`,
    url: `https://marhabaauctions.com/vehicles/2016-nissan-rogue-${id}`,
    lot: `900${id}`,
    saleId: 9,
    saleDay: '2026-12-18',
    saleTime: '18:45',
    year: 2016,
    make: 'NISSAN',
    model: 'ROGUE',
    engine: null,
    gearbox: null,
    fuel: null,
    drive: null,
    body: null,
    cylinders: null,
    color: null,
    interior: null,
    odometer: 50_000,
    unit: 'km',
    spec: 'GCC',
    damage: [],
    tags: ['RUN & DRIVE'],
    keys: true,
    testDrive: false,
    warranty: false,
    startBid,
    step: 500,
    prebid: 0,
    buyerFee: false,
    status: null,
    sold: false,
    type: 1,
    photos: [],
  });
  store.saveMhCar(car(1, 0), null, T1);
  store.saveMhCar(car(2, 12_000), null, T1);
  const all = createFeed(store, () => null, () => T1).snapshot().lots;
  return new Map(all.map((l) => [keyOf(l), { ...l, resale }]));
}

test('a car with a resale value and no price yet gives its highest bid to make, not a verdict', () => {
  const lot = lots().get('mh-1')!;
  assert.equal(lot.price, null, 'a starting price of 0 is none');
  const car = carOf(lot, ALONE);
  assert.deepEqual([car.none, car.band, car.bid, isValued(car)], ['no_price', 'none', 0, false]);
  assert.ok(isNoBid(car) && hasAnalysis(car));
  const max = maxBidOf(car)!;
  assert.ok(max > 0 && max < RESALE.value);

  // Its figures are those of that bid: a margin of 10% at least, and under it one step higher.
  const at = atMaxBid(car);
  assert.deepEqual([at.bid, at.maxBid, at.atMax], [max, max, true]);
  assert.ok(at.margin! >= 0.1 && at.profit! > 0);
  assert.ok(carAt(car, max + car.step).margin! < 0.1);
});

test('its verdict comes with its first price, at the same max bid', () => {
  const car = carOf(lots().get('mh-1')!, ALONE);
  const priced = carAt(car, 12_000);
  assert.ok(isValued(priced) && !isNoBid(priced));
  const known = carOf(lots().get('mh-2')!, ALONE);
  assert.deepEqual([priced.maxBid, priced.band, priced.profit], [known.maxBid, known.band, known.profit]);
  assert.equal(maxBidOf(priced), maxBidOf(car));
});

test('without a resale value, or worth less than its costs, it has no bid to make', () => {
  const none = carOf(lots(LEFT_OUT).get('mh-1')!, ALONE);
  assert.deepEqual([none.none, isNoBid(none), hasAnalysis(none), maxBidOf(none)], ['not_enough', false, false, null]);
  const poor = carOf(lots(POOR).get('mh-1')!, ALONE);
  assert.ok(isNoBid(poor) && maxBidOf(poor)! <= 0);
  assert.equal(atMaxBid(poor).bid, 0);
});

test('a car that no bid is worth is risky at once: its first price changes nothing', () => {
  const poor = carOf(lots(POOR).get('mh-1')!, ALONE);
  assert.ok(isNoBid(poor) && !isValued(poor));
  assert.deepEqual([poor.band, atMaxBid(poor).band], ['risky', 'risky']);
  const priced = carAt(poor, 500);
  assert.deepEqual([priced.band, isNoBid(priced)], ['risky', false]);
  // A bid taken back leaves it as it was, and leaves the others without a verdict.
  const back = (c: ReturnType<typeof carOf>) => carAt(carAt(c, 500), 0);
  assert.deepEqual([back(poor).band, isNoBid(back(poor))], ['risky', true]);
  const worth = carOf(lots().get('mh-1')!, ALONE);
  assert.deepEqual([worth.band, back(worth).band, isNoBid(back(worth))], ['none', 'none', true]);
});

test('a viewer without a paid plan gets neither its value nor its max bid', () => {
  const store = lots();
  // Car 2 comes first: with no other to choose from, it is the example, whole for everyone.
  const feed = { snapshot: () => ({ lots: [store.get('mh-2')!, store.get('mh-1')!] }), cursor: 'test.0', lot: (k: string) => store.get(k) };
  const access = createAccess(feed as unknown as Parameters<typeof createAccess>[0], () => Date.parse(T1));
  const seen = (access.locked().snap.lots as PubLot[]).find((l) => keyOf(l) === 'mh-1')!;
  assert.deepEqual([seen.resale.value, seen.resale.low, seen.resale.high, seen.pub?.band, seen.pub?.hidden], [null, null, null, 'none', true]);
  // Drawn with made-up figures, blurred: what the car would show, at no bid it could be told from.
  const car = carOf(seen, ALONE);
  assert.ok(isNoBid(car) && maxBidOf(car) !== maxBidOf(carOf(store.get('mh-1')!, ALONE)));
  assert.equal(car.band, 'none');

  // Verdicts are for everyone, that of a car that no bid is worth too; its figures stay hidden.
  const low = lots(POOR);
  const its = { snapshot: () => ({ lots: [store.get('mh-2')!, low.get('mh-1')!] }), cursor: 'test.0', lot: (k: string) => (k === 'mh-1' ? low : store).get(k) };
  const told = (createAccess(its as unknown as Parameters<typeof createAccess>[0], () => Date.parse(T1)).locked().snap.lots as PubLot[]).find((l) => keyOf(l) === 'mh-1')!;
  assert.deepEqual([told.resale.value, told.pub?.band, told.pub?.hidden, carOf(told, ALONE).band], [null, 'risky', true, 'risky']);
});

test('the max bid of a car about to come up in the hall is the one the site gives it, with a price or not yet; null without a forecast', () => {
  const near = (resale?: SnapshotLot['resale'], its: Partial<SnapshotLot> = {}) => {
    const all = [...lots(resale).values()].map((l) => ({ ...l, ...its, sale: { ...l.sale!, run: l.id } }));
    const { house } = all[0]!;
    assert.ok(house === 'mh' || house === 'aq');
    const halls = createHalls({
      feed: { hallCars: (h) => (h === house ? all : []), hallSales: () => [], seenInHall: () => {}, hallEnd: () => {} },
      store: { saveHallCars: () => {}, saveHallEnd: () => {}, saveHallRoom: () => {}, hallRooms: () => new Map(), aqSeen: () => new Map(), mhInOman: () => false },
      log: () => {},
      now: () => Date.parse('2026-12-18T15:00:00.000Z'),
    });
    halls.report(house, [{ branch: 'Example Branch', lane: null, run: 1, lot: null, name: 'NISSAN ROGUE', year: 2016, age: 0, bid: null, bidAge: 0, next: [2], whole: true }]);
    halls.stop();
    return halls.ahead()[0]!.soon.map((c) => [c.id, c.n, c.max, !!c.about]);
  };
  const max = [...lots().values()].map((l) => maxBidOf(carOf(l, ALONE)));
  assert.ok(max.every((m) => m !== null && m > 0));
  assert.deepEqual(near(), [[1, 0, max[0], false], [2, 1, max[1], false]]);
  assert.deepEqual(near({ ...RESALE, forecast: { cut: 0.1 } }), [[1, 0, max[0], true], [2, 1, max[1], true]], 'more or less');
  assert.deepEqual(near(LEFT_OUT), [[1, 0, null, false], [2, 1, null, false]]);
  // One of Al Qaryah known from its card alone counts the usual repairs: its page may say others.
  const repairs = { basis: 'typical', class: 'B', inspectedAt: null, cost: 2_000, low: 1_000, high: 3_000, lines: [], noted: [], risks: [], of: 40 } satisfies SnapshotLot['repairs'];
  const about = (its: Partial<SnapshotLot>) => near(RESALE, its).map((c) => c[3]);
  assert.deepEqual([about({ house: 'aq', repairs }), about({ house: 'aq' }), about({ repairs })], [[true, true], [false, false], [false, false]]);
});
