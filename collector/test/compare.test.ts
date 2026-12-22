import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromCars24 } from '../src/cars24.ts';
import type { ResaleListing } from '../src/resale.ts';
import { adjust, believable, carKey, indexListings, kmBand, listingModel, resaleValue } from '../src/compare.ts';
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
  assert.equal(carKey('BMW', 'X7 XDRIVE40I'), carKey('BMW', 'X7'), 'a BMW drive names a version');
  assert.equal(carKey('Lamborghini', 'URUS MY20'), carKey('LAMBORGHINI', 'URUS'), 'so does a model year');
  assert.equal(carKey('Toyota', '4RUNNER SR5'), carKey('TOYOTA', '4Runner'));
  assert.equal(carKey('MG', 'MG 5'), carKey('MG', '5'));
  assert.equal(carKey('Nissan', null), null);
});

test('the same car under another name, from the year it is the same car', () => {
  assert.equal(carKey('Nissan', 'Rogue', 2016), carKey('NISSAN', 'X-TRAIL', 2016), 'an American Rogue is the X-Trail sold here');
  assert.equal(carKey('Nissan', 'Rogue SV', 2024), 'NISSAN|XTRAIL');
  assert.equal(carKey('Nissan', 'Rogue', 2012), 'NISSAN|ROGUE', 'the first Rogue was another car');
  assert.equal(carKey('Nissan', 'Rogue'), 'NISSAN|ROGUE', 'without a year, the name is kept');
  assert.equal(carKey('Nissan', 'Rogue Sport', 2019), 'NISSAN|ROGUESPORT', 'a Rogue Sport is no X-Trail');
  assert.equal(carKey('Kia', 'Sedona', 2017), carKey('KIA', 'CARNIVAL', 2017));
  assert.equal(carKey('Hyundai', 'Avante', 2011), carKey('HYUNDAI', 'ELANTRA', 2011));
  assert.equal(carKey('Mini', 'Cooper Countryman', 2019), carKey('MINI', 'COUNTRYMAN', 2019));
  const index = indexListings([car('a', 2016, 80_000, 45_000, 'NISSAN', 'X-TRAIL'), car('b', 2017, 90_000, 48_000, 'NISSAN', 'ROGUE')]);
  const v = resaleValue(lot({ make: 'Nissan', model: 'Rogue', year: 2016, km: 85_000, specs: 'imported' }), index);
  assert.deepEqual(v.comps.map((c) => [c.id, c.model]), [['a', 'X-Trail'], ['b', undefined]], 'X-Trails and Rogues sold here are the same car');
});

test('a Patrol Safari is a model of its own, whether the site writes it in the model or the version', () => {
  const key = (model: string, variant: string | null) => carKey('NISSAN', listingModel({ make: 'NISSAN', model, variant }));
  assert.equal(key('PATROL', 'Fully Loaded • 4.8 L • Super Safari'), carKey('Nissan', 'Patrol Safari'));
  assert.equal(key('patrol', 'Super Safari'), key('PATROL SAFARI', '4.8 L • Safari'));
  assert.equal(key('PATROL', 'LE Platinum • 5.6 L'), carKey('Nissan', 'Patrol'));
});

test('mileage bands of 50,000 km, a single one from 200,000 km, and a mileage that can be believed', () => {
  assert.deepEqual([0, 49_999, 50_000, 99_999, 100_000, 149_999].map(kmBand), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual([199_999, 200_000, 249_999, 250_000, 900_000].map(kmBand), [3, 4, 4, 4, 4]);
  const now = new Date('2026-12-19T00:00:00.000Z');
  assert.equal(believable(500, 2026, now), true, 'a new car');
  assert.equal(believable(500, 2024, now), false, 'a meter not read, or replaced');
  assert.equal(believable(1_000, 2015, now), true);
  assert.equal(believable(null, 2020, now), false);
  assert.equal(believable(1_000_000, 2008, now), true);
  assert.equal(believable(2_150_000, 2008, now), false, 'a typing error');
  assert.equal(believable(480_000, 2023, now), true, 'a taxi');
  assert.equal(believable(520_000, 2023, now), false, 'more than a taxi does in its life: 52,000 km');
  assert.equal(believable(60_000, 2027, now), true, 'next year\'s model');
});

test('a price brought to the lot year and mileage', () => {
  assert.equal(Math.round(adjust(100_000, 2021, 2020, 50_000, 50_000)), 88_000, 'a car one year newer is worth more than the lot');
  assert.equal(Math.round(adjust(100_000, 2019, 2020, 50_000, 50_000)), 113_636);
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 120_000, 80_000)), 106_000, '40,000 km more on the identical car');
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 210_000, 290_000)), 88_000);
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 210_000, 600_000)), 85_000, 'for 100,000 km at most');
  assert.equal(Math.round(adjust(100_000, 2020, 2020, 600_000, 210_000)), 115_000);
});

const car = (id: string, year: number, km: number | null, price: number, make = 'NISSAN', model = 'PATROL', goneAt?: string): ResaleListing => ({
  source: 'cars24', id, make, model, year, variant: null, fuel: null, km, price, priceBefore: null, specs: 'gcc', city: 'Dubai',
  siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null, ...(goneAt ? { goneAt } : {}),
});

const lot = (over: Partial<LotToValue> = {}): LotToValue => ({
  make: 'Nissan', model: 'Patrol', year: 2019, km: 100_000, specs: 'gcc', title: '2019 Nissan Patrol', flags: [], notes: [], defects: [], ...over,
});

test('the resale value is the median of the identical cars, brought to the lot', () => {
  const index = indexListings([
    car('a', 2019, 100_000, 140_000), car('b', 2019, 110_000, 150_000), car('c', 2019, 120_000, 160_000),
    car('d', 2020, 100_000, 170_455), car('e', 2018, 100_000, 132_000), car('f', 2019, 140_000, 145_000),
    car('two', 2017, 100_000, 120_000), car('band', 2019, 99_000, 150_000), car('noKm', 2019, null, 150_000),
    car('other', 2019, 100_000, 50_000, 'TOYOTA', 'CAMRY'),
  ]);
  const v = resaleValue(lot(), index);
  assert.equal(v.count, 6, 'not two years apart, another band of 50,000 km, an unknown mileage or another model');
  // 140,000; 150,000 (d and e brought to 2019); 152,250 and 153,700 (more km); 164,800: the median is 151,125.
  assert.equal(v.value, 151_000);
  assert.equal(v.conf, 'high');
  assert.deepEqual(v.notes, []);
  assert.deepEqual(v.comps.map((c) => c.id), ['a', 'b', 'c', 'f', 'd', 'e'], 'every identical car, the same year first, then the closest mileage');
  assert.ok((v.low ?? 0) <= (v.value ?? 0) && (v.value ?? 0) <= (v.high ?? 0));
});

test('from 200,000 km, every car of the model is in the same band', () => {
  const index = indexListings([
    car('a', 2019, 210_000, 80_000), car('b', 2019, 280_000, 70_000), car('c', 2018, 320_000, 60_000),
    car('band', 2019, 199_000, 90_000), car('typo', 2019, 2_600_000, 75_000),
  ]);
  const v = resaleValue(lot({ km: 260_000 }), index);
  assert.deepEqual(v.comps.map((c) => c.id), ['b', 'a', 'c'], 'neither one under 200,000 km, nor a mileage that cannot be');
  // 72,100 (20,000 km more); 74,000 (50,000 km less); 74,318 (brought to 2019, 60,000 km more): the median is 74,000.
  assert.deepEqual([v.value, v.conf, v.notes], [74_000, 'medium', []]);
  assert.equal(resaleValue(lot({ km: 199_000 }), index).none, 'not_enough', 'a car under 200,000 km is not compared with them');
  // From 300,000 km, the confidence is low, whatever the number of identical cars.
  const far = resaleValue(lot({ km: 450_000 }), index);
  assert.deepEqual([far.count, far.conf, far.notes], [3, 'low', ['high_km']]);
  assert.equal(resaleValue(lot({ km: 299_999 }), index).conf, 'medium');
  assert.equal(resaleValue(lot({ km: 1_450_000 }), index).none, 'no_km', 'no mileage to trust');
});

test('two identical cars give a price with a low confidence; an imported car sells for less', () => {
  const index = indexListings([car('a', 2019, 105_000, 150_000), car('b', 2020, 130_000, 160_000)]);
  const v = resaleValue(lot({ specs: 'imported' }), index);
  assert.equal(v.count, 2);
  // 151,125 and 147,136 brought to the lot, at 85 % for an import: 128,456 and 125,066.
  assert.deepEqual([v.value, v.low, v.high], [127_000, 125_000, 128_500]);
  assert.equal(v.conf, 'low');
  assert.deepEqual(v.notes, ['few', 'imported']);
});

test('fewer than two identical cars: no price, and the one there is is kept', () => {
  const index = indexListings([car('a', 2019, 100_000, 150_000), car('far', 2016, 100_000, 100_000), car('band', 2019, 60_000, 170_000)]);
  const one = resaleValue(lot(), index);
  assert.deepEqual([one.none, one.value, one.count, one.comps.map((c) => c.id)], ['not_enough', null, 1, ['a']]);
  const none = resaleValue(lot({ model: 'X-Trail' }), index);
  assert.deepEqual([none.none, none.count], ['not_enough', 0]);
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

test('no value: unknown car, not a running car, or a mileage not known', () => {
  const index = indexListings([car('a', 2019, 100_000, 150_000), car('b', 2019, 100_000, 150_000)]);
  assert.equal(resaleValue(lot({ model: null }), index).none, 'unknown_car');
  assert.equal(resaleValue(lot({ flags: ['salvage'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ notes: ['No Engine'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ defects: ['not working'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ title: 'Nissan Patrol - Scrap no document' }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ km: null }), index).none, 'no_km');
  assert.equal(resaleValue(lot({ km: 300 }), index).none, 'no_km', 'not believable on a 2019 car');
  assert.equal(resaleValue(lot({ flags: ['wrong_odometer'] }), index).none, 'no_km', 'the auction house says its meter is wrong');
  assert.equal(resaleValue(lot(), index).value, 150_000);
});
