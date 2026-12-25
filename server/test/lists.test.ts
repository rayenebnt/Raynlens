// The rules of the site's lists and of the extension's badges that need no page to be checked: the verdict against the max
// bid, the example everyone can open, the budget (prototype/src/lib/car.ts), and the search (prototype/src/lib/search.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { openStore } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { carAt, carOf, isValued, maxBidOf, mostOf, sampleOf, watchOuts, type Car } from '../../prototype/src/lib/car.ts';
import { found } from '../../prototype/src/lib/search.ts';
import { ALONE, createFeed } from '../src/feed.ts';

const T1 = '2027-01-04T08:00:00.000Z';
const NOW = Date.parse(T1);
type Resale = SnapshotLot['resale'];
const RESALE = { value: 40_000, low: 37_000, high: 43_000, count: 8, conf: 'high', none: null, notes: [], comps: [] } satisfies Resale;

/** A made-up lot of Emirates Auction, closing in the evening. */
const base: SnapshotLot = (() => {
  const store = openStore(':memory:');
  store.saveMhSale({ id: 9, startsAt: '2027-01-04T14:45:00.000Z', endsAt: null, branch: 'Example Branch', total: 1, runs: {} }, T1);
  const car = {
    id: 1, permalink: '2016-nissan-rogue-1', url: 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-1', lot: '9001', saleId: 9,
    saleDay: '2027-01-04', saleTime: '18:45', year: 2016, make: 'NISSAN', model: 'ROGUE', engine: null, gearbox: null, fuel: null,
    drive: null, body: null, cylinders: null, color: null, interior: null, odometer: 50_000, unit: 'km', spec: 'GCC', damage: [],
    tags: ['RUN & DRIVE'], keys: true, testDrive: false, warranty: false, startBid: 12_000, step: 100, prebid: 0, buyerFee: false,
    status: null, sold: false, type: 1, photos: [],
  } as MhCar;
  store.saveMhCar(car, null, T1);
  return createFeed(store, () => null, () => T1).snapshot().lots[0]!;
})();
const lot = (id: number, price: number, more: Partial<SnapshotLot> = {}): Car =>
  carOf(
    { ...base, house: 'ea', id, price, sale: null, endsAt: '2027-01-04T17:00:00.000Z', photo: { sheet: 'photos/example.jpg', x: 0, y: 0 }, detailsAt: T1, resale: RESALE, ...more } as SnapshotLot,
    ALONE,
  );

test('past its max bid a car is risky, however little; up to it, it is not', () => {
  for (const conf of ['high', 'medium', 'low'] as const) {
    const car = lot(1, 1_000, { resale: { ...RESALE, conf } });
    assert.ok(isValued(car) && car.maxBid > 0);
    assert.notEqual(car.band, 'risky', `${conf}, far below`);
    assert.notEqual(carAt(car, car.maxBid).band, 'risky', `${conf}, at the max bid`);
    assert.equal(carAt(car, car.maxBid + car.step).band, 'risky', `${conf}, one step above`);
    assert.equal(carAt(car, car.maxBid * 3).band, 'risky', `${conf}, far above`);
  }
  // Worth less than its costs: no bid leaves the margin.
  const poor = lot(1, 100, { resale: { ...RESALE, value: 1_000, low: 900, high: 1_100 } });
  assert.deepEqual([maxBidOf(poor), poor.band], [0, 'risky']);
});

test('the example everyone can open is still on sale, at a price it is worth, once its bid has climbed', () => {
  const max = maxBidOf(lot(1, 1_000))!;
  const over = lot(1, max + 5_000);
  const early = lot(2, 500);
  const climbed = lot(3, Math.round(max * 0.7), { resale: { ...RESALE, conf: 'medium', count: 3 } });
  const closed = lot(4, Math.round(max * 0.7), { endsAt: '2027-01-03T17:00:00.000Z' });
  assert.equal(sampleOf([over, early, climbed, closed], NOW), climbed.id);
  assert.equal(sampleOf([over, early, closed], NOW), early.id);
  assert.equal(sampleOf([over, closed], NOW), over.id);
  assert.equal(sampleOf([], NOW), '');
});

test('a budget is held against the max bid; without one, or once the bid is higher, against the bid', () => {
  const car = lot(1, 1_000);
  const max = maxBidOf(car)!;
  assert.equal(mostOf(car), max);
  assert.equal(mostOf(carAt(car, max + 4_000)), max + 4_000);
  const unknown = lot(1, 1_000, { resale: { ...RESALE, value: null, low: null, high: null, conf: null, none: 'not_enough' } as Resale });
  assert.equal(mostOf(unknown), 1_000);
  // The figures a server leaves out are made up, to be drawn blurred: nothing may be read from them.
  const hidden = lot(1, 1_000, { pub: { band: 'good', conf: 'high', early: true, rank: 0, deal: null, hidden: true } } as Partial<SnapshotLot>);
  assert.equal(mostOf(hidden), 1_000);
});

test('a car of PLC Auction whose origin is not known says so', () => {
  const warns = (more: Partial<SnapshotLot>) => watchOuts(lot(1, 1_000, more)).some((w) => w.key === 'origin');
  assert.ok(warns({ house: 'pl', specs: null }));
  assert.ok(!warns({ house: 'pl', specs: 'gcc' }));
  // Its meter in miles has it valued as an imported one, which is said instead.
  assert.ok(!warns({ house: 'pl', specs: null, resale: { ...RESALE, notes: ['imported'] } as Resale }));
  assert.ok(!warns({ specs: null }));
});

test('a search finds a car however its name is written', () => {
  const car = (title: string, more: Partial<Car> = {}) =>
    ({ title, name: title.replace(/^\d{4} /, ''), num: '700123', house: 'ea', hall: null, ...more }) as unknown as Car;
  const finds = (title: string, q: string, more?: Partial<Car>) => found(car(title, more), q);
  for (const [title, ...searches] of [
    ['2019 Toyota Rav 4', 'rav4', 'RAV 4', 'rav-4', 'toyota rav4', 'rav4 2019', '2019 rav', 'toy'],
    ['2019 Toyota RAV4', 'rav 4', 'rav4'],
    ['2014 Toyota Land Cruiser', 'landcruiser', 'land cruiser 2014', 'cruiser'],
    ['2013 Lexus ES 350', 'es350', 'lexus es', 'ES-350'],
    ['2018 Ford F-150', 'f150', 'f 150', 'ford f-150'],
    ['2016 Mercedes-Benz C 200', 'mercedes c200', 'mercedes benz', 'mercedes-benz', 'benz', 'c class', 'Classe C'],
    ['2015 BMW 320I', 'bmw 3 series', 'série 3', '320', '320i'],
    ['2012 Volkswagen Golf', 'vw golf', 'golf vw'],
    ['2017 Chevrolet Tahoe', 'chevy tahoe'],
  ] as const)
    for (const q of searches) assert.ok(finds(title, q), `${q} finds ${title}`);
  for (const [title, ...searches] of [
    ['2019 Toyota Rav 4', 'rav5', 'camry', 'honda rav4', '2018 rav4', 'av4'],
    ['2018 Toyota Camry', 'c class', 'classe c'],
    ['2018 Mazda 3', 'mazda 6', 'série 3'],
    ['2016 Mercedes-Benz C 200', 'e class'],
  ] as const)
    for (const q of searches) assert.ok(!finds(title, q), `${q} does not find ${title}`);
  // Its house, its number, its place in the sale; nothing typed, or nothing that can be read: every car.
  for (const q of ['700123', 'lot 700123', 'n° 700123', '#7001', 'emirates auction', 'EA', '', '   ', '°'])
    assert.ok(finds('2018 Kia Rio', q), JSON.stringify(q));
  assert.ok(!finds('2018 Mazda 3', '7'), 'one figure is no lot number');
  assert.ok(finds('2018 Kia Rio', 'marhaba n° 14', { house: 'mh', hall: { run: 14 } } as Partial<Car>));
  assert.ok(!finds('2018 Kia Rio', '14', { house: 'mh', hall: { run: 114 } } as Partial<Car>));
  assert.ok(finds('2018 Kia Rio', '41-12345678', { house: 'pl', num: '41-12345678' }) && finds('2018 Kia Rio', '1234567', { house: 'pl', num: '41-12345678' }));
});
