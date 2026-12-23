import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AQ_LIST, AQ_MAX_CARS, aqCarOf, aqCarsOf, aqName, type AqCar } from '../src/alqaryah.ts';
import { indexListings } from '../src/compare.ts';
import type { ResaleListing } from '../src/resale.ts';
import { AQ_FEES, aqLotView, DOC_FEE, repairBookOf } from '../src/view.ts';

const NOW = Date.parse('2026-12-20T08:00:00.000Z');
const PAGE = 'https://alqaryahauction.com/vehicle-details/toyota/corolla/2020-0123456789abcdef01234567';

/** A car as the extension sends it from its own page. */
const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  lot: 123456,
  name: '2020 TOYOTA Corolla',
  odometer: 50_000,
  unit: 'mi',
  fuel: 'PETROL',
  body: 'SEDAN',
  gearbox: 'AUTOMATIC',
  color: 'WHITE',
  keys: true,
  damage: [],
  state: [],
  start: 12_000,
  prebid: null,
  at: '2026-12-23T16:15:00.000Z',
  place: 'ACA - Ind 2',
  run: 20,
  photos: 12,
  url: PAGE,
  ...over,
});
const car = (over: Record<string, unknown> = {}) => aqCarOf(sent(over), NOW)!;

const listing = (i: number, over: Partial<ResaleListing> = {}): ResaleListing => ({
  source: 'cars24',
  id: `c${i}`,
  make: 'TOYOTA',
  model: 'COROLLA',
  year: 2020,
  variant: null,
  fuel: 'Petrol',
  km: 80_000,
  price: 50_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/c${i}`,
  image: null,
  ...over,
});
/** Corollas of 80,000 km at 50,000 AED: the sites Raynlens compares with. */
const index = indexListings([1, 2, 3, 4].map((i) => listing(i)), null, new Date(NOW));
const book = repairBookOf(new Map(), []);
const view = (c: AqCar) => aqLotView(c, index, book, new Date(NOW))!;

test("a car's name: its year, its make of one or two words, its model", () => {
  assert.deepEqual(aqName('2023 TESLA Model 3'), { year: 2023, make: 'TESLA', model: 'Model 3' });
  assert.deepEqual(aqName('2019 LAND ROVER Range Rover Velar'), { year: 2019, make: 'LAND ROVER', model: 'Range Rover Velar' });
  assert.deepEqual(aqName('MERCEDES-BENZ E 250'), { year: null, make: 'MERCEDES-BENZ', model: 'E 250' });
  assert.equal(aqName('2020 TOYOTA'), null, 'no model, no car');
});

test('what the extension sends is checked field by field', () => {
  assert.deepEqual(car(), {
    lot: 123456,
    year: 2020,
    make: 'TOYOTA',
    model: 'Corolla',
    odometer: 50_000,
    unit: 'mi',
    fuel: 'PETROL',
    body: 'SEDAN',
    gearbox: 'AUTOMATIC',
    color: 'WHITE',
    keys: true,
    damage: [],
    state: [],
    start: 12_000,
    prebid: null,
    at: '2026-12-23T16:15:00.000Z',
    place: 'ACA - Ind 2',
    run: 20,
    photos: 12,
    url: PAGE,
  });
  for (const bad of [null, 'text', {}, sent({ lot: '123456' }), sent({ lot: 0 }), sent({ name: null }), sent({ name: 'TOYOTA' })]) assert.equal(aqCarOf(bad, NOW), null);
  const odd = car({ odometer: -5, start: 1.5, prebid: '9000', keys: 'Yes', run: 0, photos: 9_999, fuel: 'N/A', color: 'x'.repeat(31), unit: 'miles' });
  assert.deepEqual([odd.odometer, odd.unit, odd.start, odd.prebid, odd.keys, odd.run, odd.photos, odd.fuel, odd.color], [null, null, null, null, null, null, 0, null, null]);
  assert.equal(car({ damage: undefined }).damage, null, 'a card does not show the damage');
  assert.deepEqual(car({ damage: ['NA', 'Front End', 'Front End', '-', 7, 'REPAIRED IN UAE'] }).damage, ['Front End', 'REPAIRED IN UAE']);
});

test('nothing private gets through, whatever field it comes in', () => {
  const SECRET = ['1HGCM82633A004352', '1HGCM*******04352', '+971 50 000 0000', '0500000000', 'secret@example.com', 'https://example.com/me', 'Dubai plate A 12345', 'PLATE 777'];
  for (const s of SECRET) {
    const c = aqCarOf(sent({ fuel: s, body: s, gearbox: s, color: s, place: s, damage: [s, `Front End ${s}`], state: [s] }), NOW)!;
    assert.deepEqual([c.fuel, c.body, c.gearbox, c.color, c.place, c.damage, c.state], [null, null, null, null, null, [], []], s);
    assert.equal(aqCarOf(sent({ name: `2020 TOYOTA Corolla ${s}` }), NOW), null, s);
  }
  // Fields it does not know are not there at all.
  const extra = JSON.stringify(aqCarOf(sent({ vin: 'SECRET-VIN', seller: 'SECRET-NAME', user: 'SECRET-USER', limit: 999_999 }), NOW));
  assert.doesNotMatch(extra, /SECRET|999999/);
});

test("the address of the car's own page, and the date of its sale, or nothing", () => {
  assert.equal(car({ url: PAGE.replace('.com/', '.com/ar/') }).url, PAGE.replace('.com/', '.com/ar/'));
  for (const url of ['https://example.com/vehicle-details/a/b/2020-0123456789abcdef01234567', 'javascript:alert(1)', 'https://alqaryahauction.com/vehicle', `${PAGE}?a=1`, `${PAGE}"x`, 7])
    assert.equal(car({ url }).url, null, String(url));
  for (const at of ['2020-01-01T00:00:00.000Z', '2028-01-01T00:00:00.000Z', 'tomorrow', 5]) assert.equal(car({ at }).at, null, String(at));
});

test('the cars of a request', () => {
  assert.deepEqual(aqCarsOf({ cars: [sent(), { lot: 'x' }, sent({ lot: 2 }), sent({ start: 13_000 })] }, NOW)?.map((c) => [c.lot, c.start]), [
    [123456, 13_000],
    [2, 12_000],
  ]);
  for (const bad of [null, [], {}, { cars: [] }, { cars: 'x' }, { cars: Array.from({ length: AQ_MAX_CARS + 1 }, () => sent()) }]) assert.equal(aqCarsOf(bad, NOW), null);
  assert.deepEqual(aqCarsOf({ cars: [{}] }, NOW), [], 'a request, without a car');
});

test('a meter in miles: turned into km, valued as an imported car, not shown as one', () => {
  const l = view(car());
  assert.deepEqual([l.house, l.id, l.title, l.make, l.km, l.specs, l.city, l.yard], ['aq', 123456, '2020 Toyota Corolla', 'Toyota', 80_467, null, 'sharjah', 'ACA - Ind 2']);
  const km = view(car({ odometer: 80_467, unit: 'km' }));
  assert.equal(km.km, 80_467);
  assert.ok(!km.resale.notes.includes('imported'), 'a meter in km says nothing against it');
  assert.ok(l.resale.notes.includes('imported'));
  assert.ok(Math.abs(l.resale.value! / km.resale.value! - 0.85) < 0.01, `${l.resale.value} for ${km.resale.value}`);
  assert.equal(view(car({ unit: null })).km, null, 'a figure without its unit is no mileage');
});

test('its price, its sale and its costs', () => {
  const l = view(car());
  assert.deepEqual([l.price, l.sale?.start, l.sale?.prebid, l.sale?.at, l.endsAt, l.sale?.run, l.sale?.undated], [12_000, 12_000, null, '2026-12-23T16:15:00.000Z', '2026-12-23T16:15:00.000Z', 20, undefined]);
  assert.equal(view(car({ prebid: 15_500 })).price, 15_500, 'the highest bid placed online before the sale');
  assert.equal(view(car({ start: null })).price, null);
  assert.deepEqual([l.fees, l.vat, l.deposit, l.url], [AQ_FEES, true, null, PAGE]);
  assert.ok(l.conditions.includes(DOC_FEE), 'a fee its terms name, without its amount');
  const card = view(car({ damage: null, at: null, url: null }));
  assert.equal(card.sale?.undated, true, 'a card gives no date');
  assert.ok(Date.parse(card.endsAt!) > NOW, 'the car is still for sale');
  assert.equal(card.url, AQ_LIST);
});

test('its repairs come from the damage its page declares; a card does not know it', () => {
  const none = view(car());
  assert.deepEqual([none.repairs?.basis, none.repairs?.cost, none.defects, none.flags], ['damage', 0, [], []]);
  assert.ok(none.detailsAt);
  const front = view(car({ damage: ['Front End'] }));
  assert.equal(front.repairs?.basis, 'damage');
  assert.ok(front.repairs!.cost > 0);
  assert.deepEqual(front.flags, ['accident']);
  assert.deepEqual(front.declared, { damage: ['Front End'], state: [] });
  // Repaired already: nothing left to count, but part of its history.
  for (const said of ['FRONT REPAIRED', 'REPAIRED IN UAE']) {
    const past = view(car({ damage: [said] }));
    assert.deepEqual([past.repairs?.cost, past.flags], [0, ['accident']], said);
  }
  assert.deepEqual(view(car({ damage: ['NOT REPAIRED'] })).flags, []);
  const card = view(car({ damage: null }));
  assert.equal(card.detailsAt, null);
  assert.notEqual(card.repairs?.basis, 'damage');
  const burnt = view(car({ damage: ['Burn'] }));
  assert.deepEqual([burnt.defects, burnt.resale.value, burnt.resale.none], [['Burn'], null, 'not_comparable']);
});

test('what is no car gets no view', () => {
  assert.equal(aqLotView(car({ name: '2019 YAMAHA R1', body: 'MOTORCYCLE' }), index, book, new Date(NOW)), null);
});
