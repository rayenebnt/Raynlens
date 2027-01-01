// The cars as the site takes them from the server: light, then the details of those it shows (prototype/src/lib/light.ts,
// lib/car.ts). What a page draws from them is what it drew from the whole lots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { openStore } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { repairsOf } from '../../collector/src/repairs.ts';
import { carFrom, carOf, checks, detailsOf, watchOuts } from '../../prototype/src/lib/car.ts';
import { lightOf, pack, packed, unpack } from '../../prototype/src/lib/light.ts';
import { ALONE, createFeed } from '../src/feed.ts';

const T1 = '2027-01-04T08:00:00.000Z';

/** A made-up car of Marhaba, as the server gives it whole. */
const mh: SnapshotLot = (() => {
  const store = openStore(':memory:');
  store.saveMhSale({ id: 9, startsAt: '2027-01-04T14:45:00.000Z', endsAt: null, branch: 'Example Branch', total: 1, runs: { '1': { run: 14, yard: null } } }, T1);
  const car = {
    id: 1, permalink: '2016-nissan-rogue-1', url: 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-1', lot: '9001', saleId: 9,
    saleDay: '2027-01-04', saleTime: '18:45', year: 2016, make: 'NISSAN', model: 'ROGUE', engine: null, gearbox: 'Automatic', fuel: 'Petrol',
    drive: null, body: 'SUV', cylinders: null, color: 'White', interior: null, odometer: 50_000, unit: 'km', spec: 'GCC', damage: ['Front End'],
    tags: ['RUN & DRIVE'], keys: true, testDrive: false, warranty: false, startBid: 12_000, step: 100, prebid: 0, buyerFee: false,
    status: null, sold: false, type: 1, photos: [],
  } as MhCar;
  store.saveMhCar(car, null, T1);
  return createFeed(store, () => null, () => T1).snapshot().lots[0]!;
})();

const comp = { source: 'cars24', id: 'c1', year: 2016, km: 52_000, variant: null, city: 'Dubai', price: 41_000, adjusted: 40_000, url: 'https://example.com/c1' };
const RESALE = { value: 40_000, low: 37_000, high: 43_000, count: 1, conf: 'high', none: null, notes: ['imported'], comps: [comp], wants: 'ROGUE' } as unknown as SnapshotLot['resale'];
const NO_VALUE = { value: null, low: null, high: null, count: 0, conf: null, none: 'not_enough', notes: [], comps: [] } as unknown as SnapshotLot['resale'];
const ended = { house: 'ea', id: 700_009, year: 2016, km: 51_000, specs: null, accident: false, price: 21_000, bids: 12, at: '2027-01-02T17:00:00.000Z' };
const RECENT = {
  results: [], resultsAll: 0, low: null, high: null, departures: [], departuresAll: 0, reservedAll: 0, soldAll: 0,
  usual: { price: 20_000, count: 3, near: [ended] },
} as unknown as SnapshotLot['recent'];

/** The same car, sold online: no sale in a hall. */
const { sale: _, ...online } = mh;

/** Made-up lots of the seven houses: with and without a value, a report, repairs, a photo, a page of their own. */
const LOTS = [
  mh,
  { ...mh, id: 2, url: 'https://marhabaauctions.com/vehicles/an-older-name-2', resale: RESALE, repairs: null },
  { ...online, house: 'ea', id: 700_001, url: 'https://www.emiratesauction.com/auctions/vehicles/700001/4', report: 'https://example.com/report.pdf', detailsAt: T1, resale: RESALE,
    photo: { sheet: 'photos/lot/700001-0123456789.jpg', x: 0, y: 0 }, features: ['Sunroof'], doors: '4 doors' },
  { ...online, house: 'ea', id: 700_002, title: 'A car named otherwise', url: 'https://www.emiratesauction.com/elsewhere/700002', resale: NO_VALUE, recent: RECENT, photo: { sheet: 'photos/sheet.jpg', x: 320, y: 180 } },
  { ...online, house: 'aw', id: 700_003, url: 'https://example.com/a-long-address-only-the-house-knows', tender: { bidAt: T1, government: true } as SnapshotLot['tender'], resale: RESALE },
  { ...mh, house: 'aq', id: 900_001, url: 'https://alqaryahauction.com/vehicle', resale: RESALE },
  { ...online, house: 'pl', id: 41_000_700_001, ref: '41-700001', from: 'Copart', url: 'https://plc.auction/auction/from-ae/sale-type-auction', fixed: true, resale: NO_VALUE },
  { ...mh, house: 'cp', id: 70_000_001, url: 'https://www.copartmea.com/lot/70000001', photo: { sheet: 'photos/lot/cp-70000001-s0123456789.jpg', x: 0, y: 0 }, resale: RESALE,
    sale: { id: 202_701_180, at: '2027-01-18T13:00:00.000Z', endsAt: null, branch: null, run: null, cars: null, start: null, prebid: 9_000, bidAt: T1 } },
  { ...mh, house: 'gc', id: 7_100_001, ref: 'TEST0000001', url: 'https://www.gulfcarauction.com/all-vehicle/TEST0000001', photo: { sheet: 'photos/lot/gc-7100001-0123456789.jpg', x: 0, y: 0 }, resale: RESALE,
    sale: { id: 7001, at: '2027-01-05T13:30:00.000Z', endsAt: null, branch: 'Example Yard', run: 1, cars: 80, start: 12_000, prebid: null } },
  // Its turn is over: its page is gone, and the site leads to the list of its house.
  { ...mh, house: 'gc', id: 7_100_002, ref: 'TEST0000002', url: 'https://www.gulfcarauction.com/all-vehicle', resale: NO_VALUE,
    sale: { id: 7001, at: '2027-01-05T13:30:00.000Z', endsAt: null, branch: 'Example Yard', run: 2, cars: 80, start: null, prebid: null, done: '2027-01-05T14:00:00.000Z', withdrawn: true } },
  { ...online, house: 'ea', id: 700_004, status: 'closed', resale: RESALE, pub: { band: 'good', conf: 'high', early: false, rank: 3, deal: 0, hidden: true } },
] as SnapshotLot[];
/** Through the network and back. */
const sent = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

test('the light lots come out of their columns as they went in', () => {
  // Enough of them for the columns to be written as tables too.
  for (const lots of [LOTS, Array.from({ length: 12 }, () => LOTS).flat(), []]) {
    const light = lots.map(lightOf);
    assert.deepEqual(unpack(sent(pack(light))), sent(light));
  }
  // What a lot does not have is absent, as in the whole lot, not null: a car of Emirates Auction has no tender.
  const [back] = unpack(sent(packed([LOTS[2]!])));
  assert.ok(back && !('tender' in back) && !('pub' in back));
});

test('a light lot leaves out what only a car’s own page shows, and what its house alone can tell', () => {
  const text = JSON.stringify(packed(LOTS));
  for (const left of ['Sunroof', '4 doors', 'report.pdf', 'example.com/c1', 'only-the-house-knows', '"comps"', 'photos/lot/700001-0123456789.jpg']) {
    assert.ok(JSON.stringify(LOTS).includes(left), left);
    assert.ok(!text.includes(left), left);
  }
  assert.ok(text.includes('0123456789') && text.includes('an-older-name-2') && text.includes('elsewhere/700002'));
});

test('a car made from its light lot, with its details, is the one made from the whole lot', () => {
  const light = unpack(sent(packed(LOTS)));
  for (const [i, l] of LOTS.entries()) {
    const whole = carOf(l, ALONE);
    const car = carFrom(light[i]!, ALONE);
    assert.equal(car.details, null);
    assert.equal(car.url, l.house === 'aw' ? null : l.url);
    assert.deepEqual({ ...car, url: l.url, details: detailsOf(sent(l)) }, whole, whole.id);
    assert.deepEqual(watchOuts(car), watchOuts(whole));
    assert.deepEqual(checks(car), checks(whole));
  }
  const [, valued, report, usual] = LOTS.map((l) => carOf(l, ALONE));
  assert.deepEqual([valued!.details!.low, valued!.details!.high, valued!.details!.comps.length, valued!.compsTotal], [37_000, 43_000, 1, 1]);
  assert.deepEqual([report!.reported, report!.details!.report, report!.details!.features], [true, 'https://example.com/report.pdf', ['Sunroof']]);
  assert.deepEqual([usual!.usual?.near, usual!.details!.recent?.usual?.near?.length], [true, 1]);
});

test('a light car says what a hard hit would take, when its house tells only where it was hit', () => {
  const car = carFrom(unpack(sent(packed([mh])))[0]!, ALONE);
  assert.ok(car.repairs!.ifHard! > car.repairs!.cost);
  assert.equal(car.repairs!.ifHard, mh.repairs!.ifHard);
  const keys = (l: SnapshotLot) => watchOuts(carOf(l, ALONE)).map((w) => w.key).filter((k) => k === 'hit' || k === 'noReport' || k === 'accident');
  assert.deepEqual(keys(mh), ['hit']);
  // Known by the lists of its house alone, it may have more than that damage: said too.
  assert.deepEqual(keys({ ...mh, detailsAt: null }), ['hit', 'noReport']);
});

test('a light car says what its photos show, as the whole one does', () => {
  const seen = { photos: 8, hits: [{ place: 'front', force: 'hard' }], declared: ['Front End'] } as const;
  const { ifHard: _, ...repairs } = mh.repairs!;
  const looked = { ...mh, repairs: { ...repairs, seen } } as unknown as SnapshotLot;
  const [light] = unpack(sent(packed([looked])));
  assert.deepEqual(light!.repairs!.seen, seen);
  const keys = (c: Parameters<typeof watchOuts>[0]) => watchOuts(c).map((w) => w.key).filter((k) => /^(?:seen|hit|noReport|accident)/.test(k));
  assert.deepEqual([keys(carFrom(light!, ALONE)), keys(carOf(looked, ALONE))], [['seenHard'], ['seenHard']]);
});

test('to a viewer without a paid plan, the details give no figure of the analysis', () => {
  const hidden = detailsOf(LOTS.at(-1)!);
  assert.deepEqual(hidden.comps, []);
  // The range is made up from the bid, to be drawn blurred: not that of the car.
  assert.notDeepEqual([hidden.low, hidden.high], [37_000, 43_000]);
});

test('a light car says what its other repairs come to, and that its chassis is bent', () => {
  /** The made-up car with the repairs of a made-up report: each item with the inspector's words. */
  const having = (...items: [string, string][]) => {
    const report = { inspectedAt: '2026-12-01', items: items.map(([item, remark], i) => ({ code: String(i + 1), item, remark })) };
    return { ...mh, repairs: repairsOf(report as unknown as Parameters<typeof repairsOf>[0], { make: 'NISSAN', model: 'ROGUE', body: 'SUV' }) } as SnapshotLot;
  };
  const both = having(['Front Tyre', 'EXPIRED'], ['Paint', 'FADED'], ['Chassis Condition', 'BENT ON THE LEFT']);
  const light = lightOf(both).repairs!;
  assert.deepEqual([light.cost, light.other, light.risks, light.nothing], [both.repairs!.cost, both.repairs!.other!.cost, ['chassis'], undefined]);
  assert.ok(light.cost > 0 && light.other! > 0);
  assert.ok(watchOuts(carOf(both, ALONE)).some((w) => w.key === 'chassis' && w.level === 'risky'));
  // Nor those of an average car, which stands for one whose damage is not known yet.
  const unread = lightOf({ ...both, repairs: { ...both.repairs!, unread: 'house' } }).repairs!;
  assert.deepEqual([unread.cost, 'other' in unread, unread.unread], [both.repairs!.cost, false, 'house']);
  // No other repair: left out. Nothing to repair at all: said so, and not when it has others.
  assert.equal('other' in lightOf(having(['Front Tyre', 'EXPIRED'])).repairs!, false);
  assert.equal(lightOf(having(['Paint', 'OK'])).repairs!.nothing, true);
  assert.deepEqual([lightOf(having(['Paint', 'FADED'])).repairs!.nothing, lightOf(having(['Paint', 'FADED'])).repairs!.cost], [undefined, 0]);
  assert.ok(!watchOuts(carOf(having(['Paint', 'FADED']), ALONE)).some((w) => w.key === 'chassis'));
});
