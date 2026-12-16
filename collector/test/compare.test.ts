import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromCars24 } from '../src/cars24.ts';
import type { ResaleListing } from '../src/cars24.ts';
import { adjust, carKey, indexListings, resaleValue } from '../src/compare.ts';
import type { LotToValue } from '../src/compare.ts';

test('a Cars24 car', () => {
  const l = fromCars24({
    appointmentId: '9714842921',
    make: 'GEELY',
    model: 'COOLRAY',
    year: 2024,
    variant: 'Basic • 1.5 L • GL',
    fuelType: 'Petrol',
    status: 'AVAILABLE',
    odometer: { value: 50070 },
    listingPrice: { value: 43199, strikeThrough: { displayText: '46,999' } },
    carInfoBadges: [{ text: '50k km' }, { text: 'GCC' }, { text: 'Flood free' }],
    location: { hubName: 'Dubai' },
    cdpBaseUrl: 'https://www.cars24.ae/',
    cdpRelativeUrl: 'buy-used-geely-coolray-2024-cars-dubai-9714842921/',
  });
  assert.deepEqual(l, {
    source: 'cars24',
    id: '9714842921',
    make: 'GEELY',
    model: 'COOLRAY',
    year: 2024,
    variant: 'Basic • 1.5 L • GL',
    fuel: 'Petrol',
    km: 50070,
    price: 43199,
    priceBefore: 46999,
    specs: 'gcc',
    city: 'Dubai',
    siteStatus: 'AVAILABLE',
    url: 'https://www.cars24.ae/buy-used-geely-coolray-2024-cars-dubai-9714842921/',
    image: null,
  });
  assert.equal(fromCars24({ appointmentId: '1', make: 'KIA' }), null, 'no model, no listing');
});

test('one key per car, whatever the site writes', () => {
  assert.equal(carKey('Mercedes', 'E 300'), carKey('MERCEDES-BENZ', 'E300'));
  assert.equal(carKey('Toyota', 'Land Cruiser'), 'TOYOTA|LANDCRUISER');
  assert.notEqual(carKey('Toyota', 'Land Cruiser'), carKey('TOYOTA', 'LAND CRUISER PRADO'));
  assert.equal(carKey('Range Rover', 'Sport'), carKey('LAND ROVER', 'RANGE ROVER SPORT'));
  assert.equal(carKey('Nissan', null), null);
});

test('a price brought to the lot year and mileage', () => {
  assert.equal(Math.round(adjust(100_000, 2021, 2020, null, null)), 93_000, 'a car one year newer is worth more than the lot');
  assert.equal(Math.round(adjust(100_000, 2019, 2020, null, null)), 107_527);
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 120_000, 80_000)), 106_000, '40,000 km more on the comparable');
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 0, 300_000)), 85_000, 'at most 15 %');
});

const car = (id: string, year: number, km: number | null, price: number, make = 'NISSAN', model = 'PATROL'): ResaleListing => ({
  source: 'cars24', id, make, model, year, variant: null, fuel: null, km, price, priceBefore: null, specs: 'gcc', city: 'Dubai',
  siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null,
});

const lot = (over: Partial<LotToValue> = {}): LotToValue => ({
  make: 'Nissan', model: 'Patrol', year: 2019, km: 100_000, specs: 'gcc', title: '2019 Nissan Patrol', flags: [], notes: [], defects: [], ...over,
});

test('the resale value is the median of the comparables, brought to the lot', () => {
  const index = indexListings([
    car('a', 2019, 100_000, 140_000), car('b', 2019, 100_000, 150_000), car('c', 2019, 100_000, 160_000),
    car('d', 2020, 100_000, 161_290), car('e', 2018, 100_000, 139_500), car('f', 2019, 100_000, 145_000),
    car('far', 2022, 100_000, 300_000), car('other', 2019, 100_000, 50_000, 'TOYOTA', 'CAMRY'),
  ]);
  const v = resaleValue(lot(), index);
  assert.equal(v.count, 6, 'only cars within one year, when there are enough');
  assert.equal(v.value, 150_000);
  assert.equal(v.conf, 'high');
  assert.deepEqual(v.notes, []);
  assert.equal(v.comps[0]?.year, 2019, 'closest first');
  assert.ok((v.low ?? 0) <= (v.value ?? 0) && (v.value ?? 0) <= (v.high ?? 0));
});

test('fewer comparables, unknown mileage or an imported car lower the confidence', () => {
  const index = indexListings([car('a', 2021, 60_000, 150_000), car('b', 2017, 140_000, 120_000)]);
  const v = resaleValue(lot({ km: null, specs: 'imported' }), index);
  assert.equal(v.count, 2);
  assert.equal(v.conf, 'low');
  assert.deepEqual(v.notes, ['few', 'wide_years', 'km_unknown', 'imported']);
  // 150,000 two years newer and 120,000 two years older, at 85 % for an import: about 114,000.
  assert.equal(v.value, 114_000);
});

test('no value: unknown car, not a running car, or nothing to compare with', () => {
  const index = indexListings([car('a', 2019, 100_000, 150_000)]);
  assert.equal(resaleValue(lot({ model: null }), index).none, 'unknown_car');
  assert.equal(resaleValue(lot({ flags: ['salvage'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ notes: ['No Engine'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ defects: ['not working'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ title: 'Nissan Patrol - Scrap no document' }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ year: 2010 }), index).none, 'no_comparables');
  assert.equal(resaleValue(lot(), index).value, 150_000);
});
