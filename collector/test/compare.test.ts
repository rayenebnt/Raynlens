import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromCars24 } from '../src/cars24.ts';
import type { ResaleListing } from '../src/cars24.ts';
import { adjust, carKey, familyKey, indexListings, resaleValue } from '../src/compare.ts';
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
  assert.equal(carKey('Land Rover', 'Range Rover Vogue HSE'), carKey('LAND ROVER', 'RANGE ROVER'), 'a trim of the Range Rover');
  assert.notEqual(carKey('Land Rover', 'Range Rover Evoque'), carKey('LAND ROVER', 'RANGE ROVER'));
  assert.equal(carKey('Nissan', 'Patrol Platinum LE'), carKey('NISSAN', 'PATROL'), 'words that only name a version');
  assert.equal(carKey('Chevrolet', 'Silverado 1500'), carKey('CHEVROLET', 'SILVERADO'));
  assert.equal(carKey('Toyota', 'Land Cruiser Prado'), carKey('TOYOTA', 'PRADO'));
  assert.equal(carKey('Toyota', 'GXR'), 'TOYOTA|GXR', 'a model is never left empty');
  assert.equal(carKey('Mercedes-Benz', 'C63S AMG'), carKey('MERCEDES-BENZ', 'C 63 S'));
  assert.equal(carKey('BMW', '740 I'), carKey('BMW', '740'));
  assert.equal(carKey('Nissan', null), null);
});

test('the versions of a model: Mercedes classes, BMW series, Lexus lines', () => {
  assert.equal(familyKey('Mercedes-Benz', 'S 500'), familyKey('MERCEDES-BENZ', 'S 560'));
  assert.equal(familyKey('Mercedes-Benz', 'S-Class'), 'MERCEDESBENZ|S');
  assert.equal(familyKey('Mercedes-Benz', 'CLS 350'), 'MERCEDESBENZ|CLS', 'a CLS is not a CL');
  assert.equal(familyKey('Mercedes-Benz', 'G 63'), familyKey('MERCEDES-BENZ', 'G 63 AMG'));
  assert.notEqual(familyKey('Mercedes-Benz', 'G 63'), familyKey('MERCEDES-BENZ', 'G 500'), 'an AMG is apart');
  assert.notEqual(familyKey('Mercedes-Benz', 'C63S AMG'), familyKey('MERCEDES-BENZ', 'C 43 AMG'), 'a C 63 is not a C 43');
  assert.equal(familyKey('Mercedes-Benz', 'E 53'), familyKey('MERCEDES-BENZ', 'E 43 AMG'));
  assert.equal(familyKey('Mercedes-Benz', 'C 300 AMG'), familyKey('MERCEDES-BENZ', 'C 200'), 'the AMG look is not an AMG');
  assert.equal(familyKey('BMW', '528 I'), familyKey('BMW', '530I'));
  assert.equal(familyKey('BMW', '7 Series'), familyKey('BMW', '750LI'));
  assert.equal(familyKey('BMW', 'X6 50'), familyKey('BMW', 'X6'));
  assert.notEqual(familyKey('BMW', 'M5'), familyKey('BMW', '530I'));
  assert.equal(familyKey('Lexus', 'LS 460 L'), familyKey('LEXUS', 'LS430'));
  assert.equal(familyKey('Lexus', 'RX 350'), familyKey('LEXUS', 'RX'));
  assert.equal(familyKey('Toyota', 'Land Cruiser VXR'), carKey('TOYOTA', 'LAND CRUISER'), 'any other model is its own family');
});

test('a price brought to the lot year and mileage', () => {
  assert.equal(Math.round(adjust(100_000, 2021, 2020, null, null)), 88_000, 'a car one year newer is worth more than the lot');
  assert.equal(Math.round(adjust(100_000, 2019, 2020, null, null)), 113_636);
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 120_000, 80_000)), 106_000, '40,000 km more on the comparable');
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 0, 300_000)), 85_000, 'at most 15 %');
});

const car = (id: string, year: number, km: number | null, price: number, make = 'NISSAN', model = 'PATROL', goneAt?: string): ResaleListing => ({
  source: 'cars24', id, make, model, year, variant: null, fuel: null, km, price, priceBefore: null, specs: 'gcc', city: 'Dubai',
  siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null, ...(goneAt ? { goneAt } : {}),
});

const lot = (over: Partial<LotToValue> = {}): LotToValue => ({
  make: 'Nissan', model: 'Patrol', year: 2019, km: 100_000, specs: 'gcc', title: '2019 Nissan Patrol', flags: [], notes: [], defects: [], ...over,
});

test('the resale value is the median of the comparables, brought to the lot', () => {
  const index = indexListings([
    car('a', 2019, 100_000, 140_000), car('b', 2019, 100_000, 150_000), car('c', 2019, 100_000, 160_000),
    car('d', 2020, 100_000, 170_455), car('e', 2018, 100_000, 132_000), car('f', 2019, 100_000, 145_000),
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
  // 150,000 two years newer and 120,000 two years older, at 85 % for an import: about 115,000.
  assert.equal(v.value, 115_000);
});

test('other versions of the model, when the model itself has none for sale', () => {
  const index = indexListings([
    car('560', 2017, 80_000, 250_000, 'MERCEDES-BENZ', 'S 560'), car('450', 2016, 80_000, 200_000, 'MERCEDES-BENZ', 'S 450'),
    car('450b', 2015, 80_000, 220_000, 'MERCEDES-BENZ', 'S 450'), car('63', 2016, 80_000, 450_000, 'MERCEDES-BENZ', 'S 63 AMG'),
    car('e', 2016, 80_000, 120_000, 'MERCEDES-BENZ', 'E 300'),
  ]);
  const v = resaleValue(lot({ make: 'Mercedes-Benz', model: 'S 500', year: 2016, km: 80_000, title: '2016 Mercedes-Benz S 500' }), index);
  assert.equal(v.count, 3, 'the S 450 and S 560, not the S 63 AMG nor the E 300');
  // 250,000 a year newer is 220,000; 220,000 a year older is 250,000.
  assert.equal(v.value, 220_000);
  assert.equal(v.conf, 'low', 'three comparables, but other versions');
  assert.deepEqual(v.notes, ['family']);
  assert.deepEqual(v.comps.map((c) => [c.model, c.year]), [['S 450', 2016], ['S 560', 2017], ['S 450', 2015]]);
  // The model itself comes first when it has a car for sale.
  const own = resaleValue(lot({ make: 'Mercedes-Benz', model: 'S 63', year: 2016, km: 80_000 }), index);
  assert.deepEqual([own.count, own.value, own.comps[0]?.model], [1, 450_000, undefined]);
});

test('cars three or four years apart: a value with a low confidence and a wide range', () => {
  const index = indexListings([car('a', 2018, 100_000, 200_000), car('b', 2019, 100_000, 220_000)]);
  const v = resaleValue(lot({ year: 2015 }), index);
  assert.equal(v.count, 2);
  // 200,000 three years newer and 220,000 four years newer: about 134,000, within ±20 % at least.
  assert.deepEqual([v.value, v.low, v.high], [134_000, 107_000, 161_000]);
  assert.equal(v.conf, 'low');
  assert.deepEqual(v.notes, ['few', 'far_years']);
});

test('listings that left the site still count, after those on it', () => {
  const gone = '2026-12-01T00:00:00.000Z';
  const index = indexListings([
    car('a', 2019, 100_000, 150_000, 'NISSAN', 'PATROL', gone), car('b', 2019, 100_000, 150_000), car('c', 2019, 100_000, 160_000),
  ]);
  assert.equal(index.listed, 2, 'only those on the site are counted as listed');
  const v = resaleValue(lot(), index);
  assert.equal(v.count, 3);
  assert.deepEqual(v.comps.map((c) => [c.id, c.gone ?? false]), [['b', false], ['c', false], ['a', true]]);
});

test('no value: unknown car, not a running car, or nothing to compare with', () => {
  const index = indexListings([car('a', 2019, 100_000, 150_000)]);
  assert.equal(resaleValue(lot({ model: null }), index).none, 'unknown_car');
  assert.equal(resaleValue(lot({ flags: ['salvage'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ notes: ['No Engine'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ defects: ['not working'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ title: 'Nissan Patrol - Scrap no document' }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ make: 'Toyota', model: 'Supra' }), index).none, 'no_comparables');
  const old = resaleValue(lot({ year: 2010 }), index);
  assert.deepEqual([old.none, old.nearest], ['too_far', 2019], 'the only Patrol for sale is nine years newer');
  const between = indexListings([car('a', 2004, null, 20_000), car('b', 2016, null, 90_000), car('c', 2022, null, 160_000)]);
  assert.equal(resaleValue(lot({ year: 2010 }), between).nearest, 2016, 'the closest year, the newer one when two are as close');
  assert.equal(resaleValue(lot(), index).value, 150_000);
});
