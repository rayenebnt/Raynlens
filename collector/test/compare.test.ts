import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromCars24 } from '../src/cars24.ts';
import type { ResaleListing } from '../src/resale.ts';
import { adjust, believable, carKey, indexListings, kmBand, listingModel, outbid, resaleValue } from '../src/compare.ts';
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
  assert.equal(carKey('BMW', '530iA'), carKey('BMW', '530'));
  assert.equal(carKey('BMW', '740iL'), carKey('BMW', '740Li'));
  assert.notEqual(carKey('BMW', '740Li'), carKey('BMW', '740i'), 'a long one is another car');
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
  assert.equal(carKey('Infiniti', 'FX35', 2012), carKey('INFINITI', 'QX70', 2014), 'renamed by its maker');
  assert.equal(carKey('Mitsubishi', 'Montero', 2012), carKey('MITSUBISHI', 'PAJERO', 2012));
  assert.equal(carKey('Mitsubishi', 'Pajero Sport', 2012), carKey('MITSUBISHI', 'MONTERO SPORT', 2012));
  assert.equal(carKey('RAM', '1500 Classic', 2019), carKey('DODGE', 'RAM', 2019));
  assert.equal(carKey('Nissan', 'Versa', 2010), 'NISSAN|VERSA', 'the first Versa was a Tiida');
  // As the auction houses misspell them or cut them short.
  const same: [string, string, string][] = [
    ['Chevrolet', 'Cruize', 'Cruze'], ['Mitsubishi', 'Pick Up', 'L200'], ['Mitsubishi', 'Pickup', 'L 200'], ['Infiniti', 'G 25 S', 'G25'], ['Infiniti', 'G37 Sedan', 'G37'],
    ['Jaguar', 'XJL Portfolio', 'XJ'], ['Lincoln', 'Town', 'Town Car'], ['Toyota', 'GR86', '86'], ['Kia', 'K7', 'Cadenza'], ['Audi', 'A8 L', 'A8'], ['Lexus', 'LS 460 L', 'LS460'],
    ['Lexus', 'CT 200', 'CT 200h'], ['Chrysler', 'Pacifica Touring L', 'Pacifica'], ['Subaru', 'Impreza WRX STI', 'WRX STI'], ['MG', 'MG 1', 'One'], ['Mercedes', 'EQC', 'EQC 400'],
  ];
  for (const [make, model, name] of same) assert.equal(carKey(make, model, 2016), carKey(make, name, 2016), `${make} ${model}`);
  assert.notEqual(carKey('Subaru', 'WRX STI', 2016), carKey('Subaru', 'WRX', 2016), 'the STI is a car of its own');
  assert.notEqual(carKey('Nissan', 'Pickup', 2016), carKey('Mitsubishi', 'Pickup', 2016));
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

const NOW = new Date('2026-12-22T12:00:00.000Z');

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
  const under = resaleValue(lot({ km: 199_000 }), index);
  assert.deepEqual(under.notes, ['closest'], 'a car under 200,000 km is not identical to them: they only give a forecast');
  // From 300,000 km, the confidence is low, whatever the number of identical cars.
  const far = resaleValue(lot({ km: 450_000 }), index);
  assert.deepEqual([far.count, far.conf, far.notes], [3, 'low', ['high_km']]);
  assert.equal(resaleValue(lot({ km: 299_999 }), index).conf, 'medium');
  assert.deepEqual(resaleValue(lot({ km: 1_450_000 }), index).notes, ['closest', 'no_km'], 'no mileage to trust');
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

test('fewer than two identical cars: a forecast, from the closest cars of the model', () => {
  const ads = [
    car('same', 2019, 100_000, 100_000), car('year', 2017, 100_000, 81_000), car('km', 2019, 160_000, 85_900), car('both', 2016, 150_000, 65_000),
    car('further', 2013, 200_000, 20_000), car('too far', 2011, 100_000, 10_000),
  ];
  const v = resaleValue(lot({ km: 100_000 }), indexListings(ads), NOW);
  // The four closest, whatever their mileage band, each at 10 % a year and 2.5 % per 10,000 km: 100,000 · 100,000 (two years) ·
  // 99,992 (60,000 km) · 101,196 (three years and 50,000 km). The middle is 100,000, less 10 %.
  assert.deepEqual(v.comps.map((c) => [c.id, c.adjusted]), [['same', 100_000], ['km', 99_992], ['year', 100_000], ['both', 101_196]]);
  assert.deepEqual([v.value, v.low, v.high], [90_000, 80_000, 120_000]);
  assert.deepEqual([v.none, v.conf, v.notes, v.count, v.forecast, v.average], [null, 'low', ['closest'], 4, { cut: 0.1 }, undefined]);
  // Imported, it sells for less; an accident still says so.
  const imported = resaleValue(lot({ km: 100_000, specs: 'imported', flags: ['accident'] }), indexListings(ads), NOW);
  assert.deepEqual([imported.value, imported.notes], [76_500, ['closest', 'imported', 'condition']]);
  // Two identical cars: no forecast, and the others no longer count.
  const two = resaleValue(lot({ km: 100_000 }), indexListings([...ads, car('same too', 2019, 100_000, 106_000)]), NOW);
  assert.deepEqual([two.value, two.notes, two.forecast, two.count], [103_000, ['few'], undefined, 2]);
  // Seven years apart at most, when there are enough of them.
  const far = (year: number) => resaleValue(lot({ km: 100_000 }), indexListings(['a', 'b', 'c'].map((id, i) => car(id, year, 100_000 + i * 1000, 50_000))), NOW);
  assert.deepEqual([far(2012).none, far(2012).count], [null, 3]);
  assert.deepEqual([far(2011).none, far(2011).comps], ['not_enough', []]);
  assert.deepEqual([null, 100_000].map((km) => resaleValue(lot({ model: 'X-Trail', km }), indexListings(ads), NOW).none), ['not_enough', 'not_enough']);
});

test('one or two ads give a forecast only when one of them is close to the car', () => {
  const none = (...ads: ResaleListing[]) => resaleValue(lot({ km: 100_000 }), indexListings(ads), NOW).none;
  // Four years and 150,000 km apart at most: further away, one ad says nothing of a car.
  assert.deepEqual([none(car('a', 2015, 250_000, 50_000)), none(car('a', 2014, 100_000, 50_000)), none(car('a', 2019, 251_000, 50_000))], [null, 'not_enough', 'not_enough']);
  // A second one that is no closer adds nothing, whichever way it is far; one that is close is enough for both.
  assert.equal(none(car('a', 2014, 100_000, 50_000), car('b', 2019, 260_000, 30_000)), 'not_enough');
  const two = resaleValue(lot({ km: 100_000 }), indexListings([car('a', 2014, 100_000, 50_000), car('b', 2018, 160_000, 70_000)]), NOW);
  assert.deepEqual([two.none, two.count], [null, 2]);
  // Three of them, all far, still count: their middle says more than any of them.
  assert.equal(none(...['a', 'b', 'c'].map((id, i) => car(id, 2014, 100_000 + i * 1000, 50_000))), null);
  // The lot's own mileage is not known: the usual one for its age stands in, about 122,000 km here.
  const unknown = (km: number) => resaleValue(lot({ km: null }), indexListings([car('a', 2019, km, 50_000)]), NOW).none;
  assert.deepEqual([unknown(270_000), unknown(280_000)], [null, 'not_enough']);
  // Its average price is known: it counts beside the ad, wherever that one stands.
  const average = [{ make: 'nissan', model: 'patrol', year: 2015, price: 60_000, cars: 8 }];
  const both = resaleValue(lot({ km: null }), indexListings([car('a', 2014, 100_000, 50_000)], { day: '2026-12-20', prices: average }), NOW);
  assert.deepEqual([both.none, both.average?.cars], [null, 8]);
  // More ads of its model would serve it.
  assert.equal(resaleValue(lot({ km: 100_000 }), indexListings([car('a', 2014, 100_000, 50_000)]), NOW).wants, 'Patrol');
});

test('no forecast for a car of thirty years or more: those still for sale belong to collectors', () => {
  const of = (year: number) => resaleValue(lot({ year, km: 200_000 }), indexListings(['a', 'b', 'c'].map((id, i) => car(id, year + 2, 150_000 + i * 1000, 50_000))), NOW).none;
  assert.deepEqual([of(1997), of(1996), of(1980)], [null, 'not_enough', 'not_enough']);
  // Identical cars for sale say what it is worth, at any age.
  const same = indexListings([car('a', 1990, 210_000, 50_000), car('b', 1990, 220_000, 52_000)]);
  assert.equal(resaleValue(lot({ year: 1990, km: 215_000 }), same, NOW).none, null);
});

test('a forecast that buyers bid beyond is taken back; a value from identical cars stays', () => {
  const forecast = resaleValue(lot({ km: 100_000 }), indexListings([car('a', 2019, 160_000, 40_000), car('b', 2019, 160_000, 44_000)]), NOW);
  assert.deepEqual([forecast.value, forecast.high], [44_000, 58_500]);
  // Up to the top of its range, the bids say nothing against it.
  assert.deepEqual([null, 0, 40_000, 58_500].map((offer) => outbid(forecast, offer) === forecast), [true, true, true, true]);
  const out = outbid(forecast, 60_000);
  assert.deepEqual([out.value, out.low, out.high, out.none, out.outbid, out.conf, out.comps, out.forecast, out.wants], [null, null, null, 'not_enough', true, null, [], undefined, 'Patrol']);
  assert.equal(outbid(out, 70_000), out, 'once is enough');
  const sure = resaleValue(lot(), indexListings([car('a', 2019, 105_000, 60_000), car('b', 2019, 110_000, 62_000)]), NOW);
  assert.equal(outbid(sure, 200_000), sure);
});

test('prices fall at the pace of each make', () => {
  const of = (make: string, model: string) => {
    const index = indexListings([car('a', 2015, 100_000, 50_000, make.toUpperCase(), model.toUpperCase())]);
    return resaleValue(lot({ make, model, km: 100_000 }), index, NOW).comps[0]?.adjusted;
  };
  // Four years newer: 9 % a year for a Toyota or a Lexus, 10 % for other Asian cars, 12 % for American ones, 14 % for European ones.
  assert.deepEqual([of('Toyota', 'Camry'), of('Nissan', 'Patrol'), of('Ford', 'Edge'), of('Audi', 'A6')], [72_913, 76_208, 83_376, 91_406]);
  // Mileage counts up to 300,000 km.
  const ads = ['a', 'b', 'c'].map((id, i) => car(id, 2019, 100_000 - i * 1000, 50_000));
  const high = (km: number) => resaleValue(lot({ km }), indexListings(ads), NOW).comps[0]?.adjusted;
  assert.deepEqual([high(300_000), high(450_000)], [30_134, 30_134]);
});

test('without a mileage to trust, the lot is counted at the usual one for its age, with more prudence', () => {
  // On 22 December 2026, a 2019 car was 8 years old: 122,000 km. What is taken off is 10 % more, and so is the range lower.
  const index = indexListings([car('a', 2019, 122_000, 97_000), car('b', 2019, 122_000, 103_000)]);
  const v = resaleValue(lot({ km: null }), index, NOW);
  assert.deepEqual([v.value, v.low, v.high], [80_000, 70_000, 110_000]);
  assert.deepEqual([v.none, v.conf, v.notes, v.count, v.forecast], [null, 'low', ['closest', 'no_km'], 2, { cut: 0.2, km: 122_000 }]);
  assert.deepEqual(resaleValue(lot({ km: 0 }), index, NOW).forecast, v.forecast, 'not given');
  assert.deepEqual(resaleValue(lot({ km: 2_150_000 }), index, NOW).forecast, v.forecast, 'a typing error');
  assert.deepEqual(resaleValue(lot({ flags: ['wrong_odometer'] }), index, NOW).forecast, v.forecast, 'the auction house says its meter is wrong');
  assert.equal(resaleValue(lot({ km: 122_000 }), index, NOW).value, 100_000);
});

test('a car hardly driven for its age has no value: it is almost new, or its meter was replaced', () => {
  const index = indexListings([car('a', 2019, 122_000, 97_000), car('b', 2019, 122_000, 103_000)]);
  assert.equal(resaleValue(lot({ km: 300 }), index, NOW).none, 'odd_km');
  assert.equal(resaleValue(lot({ km: 300, flags: ['wrong_odometer'] }), index, NOW).none, null, 'the auction house says its meter is wrong');
  assert.equal(resaleValue(lot({ year: 2025, km: 300 }), indexListings([car('a', 2024, 15_000, 97_000)]), NOW).none, null, 'a new car');
});

test('of two prices more than twice apart, a forecast takes the lower one', () => {
  const index = (price: number) => indexListings([car('a', 2019, 160_000, 40_000), car('b', 2019, 160_000, price)]);
  const at = (price: number) => resaleValue(lot({ km: 100_000 }), index(price), NOW);
  assert.deepEqual([at(80_000).value, at(80_000).forecast], [63_000, { cut: 0.1 }], 'twice: their middle');
  assert.deepEqual([at(90_000).value, at(90_000).forecast], [42_000, { cut: 0.1, lower: true }]);
  assert.equal(at(90_000).count, 2, 'both are shown');
});

test('a model not for sale: the closest cars of its series, for the makes that name a car after its engine', () => {
  const ads = [car('c', 2019, 100_000, 60_000, 'MERCEDES-BENZ', 'C 200'), car('e', 2019, 100_000, 90_000, 'MERCEDES-BENZ', 'E 300'), car('amg', 2019, 100_000, 200_000, 'MERCEDES-BENZ', 'C 63')];
  const v = resaleValue(lot({ make: 'Mercedes', model: 'C 300', km: 100_000 }), indexListings(ads), NOW);
  assert.deepEqual([v.value, v.comps.map((c) => [c.id, c.model]), v.forecast], [54_000, [['c', 'C 200']], { cut: 0.1, series: true }]);
  assert.equal(resaleValue(lot({ make: 'Mercedes', model: 'S 500' }), indexListings(ads), NOW).none, 'not_enough');
  assert.equal(resaleValue(lot({ make: 'Mercedes', model: 'E 63' }), indexListings(ads), NOW).none, 'not_enough', 'a sports version sells for far more');
  // Its own model first, however few.
  const own = indexListings([...ads, car('own', 2015, 100_000, 40_000, 'MERCEDES-BENZ', 'C 300')]);
  assert.deepEqual(resaleValue(lot({ make: 'Mercedes', model: 'C 300' }), own, NOW).comps.map((c) => c.id), ['own']);
  const bmw = indexListings([car('b', 2019, 100_000, 60_000, 'BMW', '320'), car('l', 2019, 100_000, 60_000, 'LEXUS', 'ES350')]);
  assert.equal(resaleValue(lot({ make: 'BMW', model: '330i' }), bmw, NOW).forecast?.series, true);
  assert.equal(resaleValue(lot({ make: 'Lexus', model: 'ES 300' }), bmw, NOW).forecast?.series, true);
  assert.equal(resaleValue(lot({ make: 'Nissan', model: '300ZX' }), bmw, NOW).none, 'not_enough');
});

/** An ad ok.com republished, asking `price` on the day it was published (1 July 2026 unless said). */
const old = (id: string, year: number, km: number, price: number, posted: string | null = '2026-07-01T00:00:00.000Z'): ResaleListing => ({
  ...car(id, year, km, price), source: 'okcom', siteStatus: 'republished', specs: null, posted,
});

test('republished ads fill in a forecast only, their price brought down to that of today', () => {
  const index = indexListings([old('o1', 2019, 100_000, 100_000), old('o2', 2019, 100_001, 100_000)], null, NOW);
  assert.deepEqual([index.exact.size, index.listed, index.listedBy], [0, 2, { cars24: 0, carswitch: 0, dubizzle: 0, yallamotor: 0, okcom: 2 }]);
  const v = resaleValue(lot(), index, NOW);
  // Two identical cars, but of some months ago: a forecast. 100,000 AED on 1 July count for 87,000, less 10 % a year for 174.5
  // days: 82,729 today, and 10 % less for prudence.
  assert.deepEqual([v.none, v.conf, v.notes, v.count, v.forecast], [null, 'low', ['closest'], 2, { cut: 0.1, old: 2 }]);
  assert.deepEqual(v.comps.map((c) => [c.source, c.price, c.adjusted, c.posted]), [['okcom', 100_000, 82_729, '2026-07-01'], ['okcom', 100_000, 82_729, '2026-07-01']]);
  assert.equal(v.value, 74_500);
});

test('a republished ad stands further than a car for sale: it counts where the closest ones are far, or lacking', () => {
  const sale = (year: number) => ['a', 'b', 'c', 'd'].map((id, i) => car(id, year, 100_000 + i, 60_000));
  const ids = (...ads: ResaleListing[]) => resaleValue(lot(), indexListings(ads, null, NOW), NOW).comps.map((c) => c.id);
  assert.deepEqual(ids(...sale(2017), old('o', 2019, 100_000, 90_000)), ['a', 'b', 'c', 'd'], 'two years away, the cars for sale come first');
  assert.deepEqual(ids(...sale(2015), old('o', 2019, 100_000, 90_000)), ['o', 'a', 'b', 'c'], 'four years away, the ad does');
  const mixed = resaleValue(lot(), indexListings([car('a', 2016, 100_000, 60_000), old('o', 2019, 100_000, 90_000)], null, NOW), NOW);
  assert.deepEqual([mixed.count, mixed.forecast], [2, { cut: 0.1, old: 1 }]);
  // Identical cars for sale: the republished ones do not change their price.
  const two = [car('a', 2019, 100_000, 60_000), car('b', 2019, 100_001, 62_000)];
  const identical = resaleValue(lot(), indexListings([...two, old('o', 2019, 100_000, 90_000)], null, NOW), NOW);
  assert.deepEqual([identical.value, identical.count, identical.notes, identical.forecast], [61_000, 2, ['few'], undefined]);
});

test('a republished ad counts for a year from its date; one without a date does not', () => {
  const none = (posted: string | null) => resaleValue(lot(), indexListings([old('o', 2019, 100_000, 90_000, posted)], null, NOW), NOW).none;
  assert.equal(none('2025-12-23T12:00:00.000Z'), null);
  assert.equal(none('2025-12-21T12:00:00.000Z'), 'not_enough');
  assert.equal(none(null), 'not_enough');
});

test('with fewer than two cars for sale, the average price of the model counts beside the republished ads', () => {
  const known = { day: '2026-11-20', prices: [{ make: 'nissan', model: 'patrol', year: 2019, price: 70_000, cars: 9 }] };
  const at = (...ads: ResaleListing[]) => resaleValue(lot({ km: null }), indexListings(ads, known, NOW), NOW);
  const ads = [old('o1', 2018, 100_000, 90_000), old('o2', 2018, 100_001, 90_000)];
  assert.equal(at(...ads).average?.cars, 9);
  assert.equal(at(...ads).count, 2);
  const two = at(car('a', 2016, 100_000, 60_000), car('b', 2016, 100_001, 60_000), ...ads);
  assert.deepEqual([two.average, two.count], [undefined, 4], 'two cars for sale: they are enough');
});

test('a republished ad of the model comes before the cars for sale of its series', () => {
  const c200 = car('c', 2019, 100_000, 60_000, 'MERCEDES-BENZ', 'C 200');
  const c300: ResaleListing = { ...old('o', 2017, 100_000, 60_000), make: 'MERCEDES BENZ', model: 'C 300' };
  const of = (...ads: ResaleListing[]) => resaleValue(lot({ make: 'Mercedes', model: 'C 300' }), indexListings(ads, null, NOW), NOW);
  assert.deepEqual([of(c200, c300).comps.map((c) => c.id), of(c200, c300).forecast], [['o'], { cut: 0.1, old: 1 }]);
  assert.deepEqual([of(c200).comps.map((c) => c.id), of(c200).forecast], [['c'], { cut: 0.1, series: true }]);
});

test('listings that left the site still count, after those on it', () => {
  const gone = '2026-12-01T00:00:00.000Z';
  const index = indexListings([
    car('a', 2019, 100_000, 140_000, 'NISSAN', 'PATROL', gone), car('b', 2019, 100_000, 150_000), car('c', 2019, 100_000, 160_000),
  ]);
  assert.equal(index.listed, 2, 'only those on the site are counted as listed');
  const v = resaleValue(lot(), index);
  assert.equal(v.count, 3);
  assert.deepEqual(v.comps.map((c) => [c.id, c.gone ?? false]), [['b', false], ['c', false], ['a', true]]);
});

test('the model whose ads would serve a car: said while it waits for two identical ones', () => {
  const ads = [car('a', 2019, 100_000, 60_000), car('x', 2019, 100_000, 50_000, 'NISSAN', 'X TRAIL'), car('q', 2013, 100_000, 50_000, 'INFINITI', 'QX70')];
  const of = (over: Partial<LotToValue>, more: ResaleListing[] = []) => resaleValue(lot(over), indexListings([...ads, ...more]), NOW).wants;
  assert.equal(of({}), 'Patrol', 'a forecast');
  assert.equal(of({}, [car('b', 2019, 110_000, 58_000)]), undefined, 'two identical cars');
  assert.equal(of({ make: 'Hyundai', model: 'Palisade SEL' }), 'Palisade', 'no price, and no word that only names a version');
  assert.equal(of({ make: 'Range Rover', model: 'HSE' }), 'HSE');
  // As the sites of the UAE name it.
  assert.equal(of({ model: 'Rogue SV', year: 2016 }), 'X Trail');
  assert.equal(of({ make: 'Infiniti', model: 'FX35', year: 2012 }), 'QX70');
  // Without a mileage, no car is identical: one built within a year is the closest there is.
  assert.equal(of({ km: null }), undefined);
  assert.equal(of({ km: null, year: 2016 }), 'Patrol');
  // No ad would give these a price.
  assert.deepEqual([of({ flags: ['salvage'] }), of({ model: null }), of({ km: 300 })], [undefined, undefined, undefined]);
});

test('no value: unknown car, or not a running car', () => {
  const index = indexListings([car('a', 2019, 100_000, 145_000), car('b', 2019, 100_000, 155_000)]);
  assert.equal(resaleValue(lot({ model: null }), index).none, 'unknown_car');
  assert.equal(resaleValue(lot({ flags: ['salvage'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ notes: ['No Engine'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ defects: ['not working'] }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot({ title: 'Nissan Patrol - Scrap no document' }), index).none, 'not_comparable');
  assert.equal(resaleValue(lot(), index).value, 150_000);
});
