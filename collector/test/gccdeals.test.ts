import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexListings, resaleValue } from '../src/compare.ts';
import type { LotToValue } from '../src/compare.ts';
import { againstListings, averagesDue, keptAverages, pullAverages, readPrices } from '../src/gccdeals.ts';
import type { AveragePrice, AveragePrices } from '../src/gccdeals.ts';
import type { ResaleListing } from '../src/resale.ts';
import { openStore } from '../src/store.ts';
import { modelFor } from '../src/view.ts';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const HEAD =
  'Make,Model,Model Year,Qatar Asking Price (USD),UAE Asking Price (USD),Saudi Arabia Asking Price (USD),Cheapest Market,Cross-Market Spread (%),Asking-Price Gap (USD),Min Sample Listings,Tie,Snapshot Date';
const SOURCE = '# Source: a made-up study - Licence: CC BY 4.0,,,,,,,,,,,';
/** Made-up models, so that the file has enough prices: "test,model 1", 2015, 10,000 dollars… */
const filler = (n: number, usd = 10_000) => Array.from({ length: n }, (_, i) => `test,model ${i},2015,9000,${usd},9500,UAE,5,500,7,false,2026-11-20`);
const file = (...rows: string[]) => `\uFEFF${[HEAD, ...rows, SOURCE].join('\n')}`;

test('the UAE prices of the file, in dirhams', () => {
  const read = readPrices(
    file(
      'nissan,patrol,2019,40000,30000,38000,UAE,33,10000,12,false,2026-11-20',
      '"land rover","range rover, sport",2021,50000,60000.5,70000,Qatar,40,20000,9,true,2026-11-18',
      // No price in the UAE, a year or a price that cannot be: left out.
      'kia,rio,2016,4000,,5000,Qatar,25,1000,6,false,2026-11-20',
      'kia,rio,16,4000,4500,5000,Qatar,25,1000,6,false,2026-11-20',
      'kia,rio,2017,4000,45,5000,Qatar,25,1000,6,false,2026-11-20',
      ...filler(120),
    ),
    NOW,
  );
  assert.equal(read.day, '2026-11-20', 'the latest day of its rows');
  assert.equal(read.prices.length, 122);
  assert.deepEqual(read.prices.slice(0, 2), [
    { make: 'nissan', model: 'patrol', year: 2019, price: 110_175, cars: 12 },
    { make: 'land rover', model: 'range rover, sport', year: 2021, price: 220_352, cars: 9 },
  ]);
});

test('a file that does not read as expected says so, and gives nothing', () => {
  const rows = filler(120);
  assert.throws(() => readPrices(file(...rows).replace('UAE Asking Price (USD)', 'UAE Asking Price (AED)'), NOW), /no column "UAE Asking Price \(USD\)"/, 'another currency');
  assert.throws(() => readPrices('<!DOCTYPE html><html><body>Down for maintenance</body></html>', NOW), /no column/);
  assert.throws(() => readPrices('', NOW), /no column/);
  assert.throws(() => readPrices(file(...filler(40)), NOW), /40 prices only/, 'cut short');
  assert.throws(() => readPrices(file(...rows.map((r) => r.replace('2026-11-20', ''))), NOW), /no date/);
  assert.throws(() => readPrices(file(...rows.map((r) => r.replace('2026-11-20', '2027-11-20'))), NOW), /no date/, 'a day to come');
});

const ad = (id: string, make: string, model: string, year: number, km: number, price: number): ResaleListing => ({
  source: 'cars24', id, make, model, year, variant: null, fuel: null, km, price, priceBefore: null, specs: 'gcc', city: 'Dubai',
  siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null,
});
const price = (make: string, model: string, year: number, aed: number, cars = 8): AveragePrice => ({ make, model, year, price: aed, cars });
const averages = (...prices: AveragePrice[]): AveragePrices => ({ day: '2026-11-20', prices });
const lot = (over: Partial<LotToValue> = {}): LotToValue => ({
  make: 'Nissan', model: 'Patrol', year: 2019, km: 120_000, specs: 'gcc', title: '2019 Nissan Patrol', flags: [], notes: [], defects: [], ...over,
});

test('the prices held against the cars for sale', () => {
  const ads = Array.from({ length: 40 }, (_, i) => ad(`a${i}`, 'TEST', `MODEL ${i}`, 2015, 100_000, 36_725));
  const read = readPrices(file(...filler(120)), NOW);
  assert.equal(againstListings(read.prices, ads), 1);
  assert.equal(againstListings(read.prices, ads.slice(0, 20)), null, 'too few to tell');
  assert.equal(againstListings(read.prices, ads.map((l) => ({ ...l, source: 'okcom' }))), null, 'ads of some months ago say nothing of the prices of today');
  assert.equal(againstListings(readPrices(file(...filler(120, 30_000)), NOW).prices, ads), 3);
});

test('without identical cars, the average price of the model stands in, brought to the mileage', () => {
  // A 2019 car had 7.9 years on 20 November 2026: 120,000 km is its usual mileage.
  const index = indexListings([], averages(price('nissan', 'patrol', 2019, 100_000)), NOW);
  const v = resaleValue(lot(), index, NOW);
  assert.deepEqual([v.value, v.low, v.high], [100_000, 88_000, 112_000]);
  assert.deepEqual([v.conf, v.none, v.notes, v.count, v.comps], ['low', null, ['average'], 0, []]);
  assert.deepEqual(v.average, { price: 100_000, years: [2019], km: 120_000, cars: 8, day: '2026-11-20', adjusted: 100_000 });
  // 1.5 % per 10,000 km, for 150,000 km at most.
  assert.equal(resaleValue(lot({ km: 220_000 }), index, NOW).value, 85_000);
  assert.equal(resaleValue(lot({ km: 270_000 }), index, NOW).value, 77_500);
  assert.equal(resaleValue(lot({ km: 290_000 }), index, NOW).value, 77_500);
  const far = resaleValue(lot({ km: 400_000 }), index, NOW);
  assert.deepEqual([far.value, far.notes], [77_500, ['average', 'high_km']]);
  assert.equal(resaleValue(lot({ km: 20_000 }), index, NOW).value, 115_000);
  // An imported car sells for less; a car that is no running car still has no value.
  const imported = resaleValue(lot({ km: 120_000, specs: 'imported' }), index, NOW);
  assert.deepEqual([imported.value, imported.notes, imported.average?.price, imported.average?.adjusted], [85_000, ['average', 'imported'], 100_000, 85_000]);
  assert.equal(resaleValue(lot({ flags: ['salvage'] }), index, NOW).none, 'not_comparable');
  // Without a mileage it is a forecast, at the usual one for its age: 122,000 km for a 2019 car on 22 December 2026.
  const noKm = resaleValue(lot({ km: null }), index, NOW);
  assert.deepEqual([noKm.value, noKm.notes, noKm.count, noKm.forecast, noKm.average?.adjusted], [79_500, ['closest', 'no_km'], 0, { cut: 0.2, km: 122_000 }, 99_495]);
  assert.equal(resaleValue(lot({ risks: ['flood'] }), index, NOW).notes.includes('flood'), true);
});

test('the years just before and after stand in for a year without an average price', () => {
  const both = indexListings([], averages(price('nissan', 'patrol', 2018, 88_000), price('nissan', 'patrol', 2020, 110_000, 6)), NOW);
  const v = resaleValue(lot({ km: 120_000 }), both, NOW);
  // 100,000 from the 2018 one, 96,800 from the 2020 one.
  assert.deepEqual([v.average?.price, v.average?.years, v.average?.cars, v.value], [98_400, [2018, 2020], 14, 98_500]);
  const one = indexListings([], averages(price('nissan', 'patrol', 2018, 88_000)), NOW);
  assert.deepEqual([resaleValue(lot({ km: 120_000 }), one, NOW).value, resaleValue(lot({ km: 120_000 }), one, NOW).average?.years], [100_000, [2018]]);
  // Two years apart and more, it is a forecast, at 10 % a year for a Nissan: 88,000 brought from 2018 to 2021 is 120,713, for
  // 92,000 km; 93,000 km bring it to 120,408, less 10 %.
  const far = resaleValue(lot({ year: 2021, km: 93_000 }), one, NOW);
  assert.deepEqual([far.average?.price, far.average?.adjusted, far.value, far.notes, far.forecast], [120_713, 120_408, 108_500, ['closest'], { cut: 0.1 }]);
  assert.equal(resaleValue(lot({ year: 2026, km: 20_000 }), one, NOW).none, 'not_enough', 'eight years apart');
});

test('one identical car and the average price: halfway between them, or the lower one, less 10 %, when they are too far apart', () => {
  const known = averages(price('nissan', 'patrol', 2019, 100_000));
  const with1 = (aed: number) => resaleValue(lot({ km: 120_000 }), indexListings([ad('a', 'NISSAN', 'PATROL', 2019, 120_000, aed)], known, NOW), NOW);
  const v = with1(80_000);
  assert.deepEqual([v.value, v.low, v.high, v.count, v.comps.map((c) => c.id), v.notes, v.conf], [90_000, 79_000, 101_000, 1, ['a'], ['average'], 'low']);
  assert.deepEqual([with1(130_000).low, with1(130_000).high], [100_000, 130_000], 'the range holds both prices');
  const apart = with1(40_000);
  assert.deepEqual([apart.value, apart.notes, apart.count, apart.average?.adjusted], [36_000, ['closest'], 1, 100_000], 'one asks over twice the other');
  assert.equal(with1(210_000).value, 90_000);
  // Two identical cars: the average price no longer counts.
  const two = indexListings([ad('a', 'NISSAN', 'PATROL', 2019, 120_000, 78_000), ad('b', 'NISSAN', 'PATROL', 2019, 120_000, 84_000)], known, NOW);
  const v2 = resaleValue(lot({ km: 120_000 }), two, NOW);
  assert.deepEqual([v2.value, v2.notes, v2.average], [81_000, ['few'], undefined]);
});

test('average prices over 180 days old no longer count', () => {
  const known = averages(price('nissan', 'patrol', 2019, 100_000));
  const at = (iso: string) => resaleValue(lot(), indexListings([], known, new Date(iso)), new Date(iso));
  assert.equal(at('2027-05-01T00:00:00.000Z').value, 100_000);
  assert.equal(at('2027-06-01T00:00:00.000Z').none, 'not_enough');
  assert.equal(resaleValue(lot(), indexListings([]), NOW).none, 'not_enough', 'none known');
});

test('the average price of a model known by another writing', () => {
  const index = indexListings([], averages(price('mercedes-benz', 'c 200', 2019, 80_000), price('nissan', 'x trail', 2019, 60_000), price('kia', 'k5', 2021, 70_000)), NOW);
  assert.equal(resaleValue(lot({ make: 'Mercedes', model: 'C200' }), index, NOW).none, null);
  assert.equal(resaleValue(lot({ model: 'Rogue', specs: 'imported' }), index, NOW).none, null, 'an American Rogue is an X-Trail');
  assert.equal(modelFor(index, 'Kia', 'K5 GT-Line', 2021), 'K5');
  assert.equal(modelFor(index, 'Kia', 'K5 Pickup', 2021), 'K5 Pickup');
  // The republished ads name a model only when neither the cars for sale nor the average prices do.
  const old = indexListings([{ ...ad('o', 'KIA', 'K5 GT', 2021, 90_000, 40_000), source: 'okcom', posted: '2026-06-01T00:00:00.000Z' }], averages(price('kia', 'k5', 2021, 70_000)), NOW);
  assert.equal(modelFor(old, 'Kia', 'K5 GT Line', 2021), 'K5');
  assert.equal(modelFor({ exact: new Set<string>(), republished: old.republished }, 'Kia', 'K5 GT Line', 2021), 'K5 GT');
});

test('the file is read, kept, and asked again when it is due; a file that is wrong changes nothing', async () => {
  const store = openStore(':memory:');
  store.applyResale(
    'cars24',
    Array.from({ length: 40 }, (_, i) => ({ listing: ad(`a${i}`, 'TEST', `MODEL ${i}`, 2015, 100_000, 36_000), raw: {} })),
    NOW.toISOString(),
    1,
    true,
  );
  const WEEK = 7 * 24 * 3600;
  assert.equal(keptAverages(store), null);
  assert.equal(averagesDue(store, WEEK, NOW.getTime()), true);
  const real = globalThis.fetch;
  let answer: () => Response = () => new Response(file(...filler(120)));
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    return answer();
  }) as typeof fetch;
  const pull = (iso: string) => pullAverages(store, new Date(iso));
  try {
    const first = await pull('2026-12-22T12:00:00.000Z');
    assert.deepEqual([first.changed, first.prices.length, first.day, first.ratio?.toFixed(2)], [true, 120, '2026-11-20', '1.02']);
    assert.deepEqual(asked, ['https://gcccardeals.com/api/data/gulf-car-prices']);
    assert.equal(averagesDue(store, WEEK, Date.parse('2026-12-29T11:00:00.000Z')), false);
    assert.equal(averagesDue(store, WEEK, Date.parse('2026-12-29T12:00:00.000Z')), true);
    assert.equal((await pull('2026-12-29T12:00:00.000Z')).changed, false, 'the same prices');

    const kept = keptAverages(store);
    answer = () => new Response(file(...filler(120, 36_725)));
    await assert.rejects(pull('2027-01-05T12:00:00.000Z'), /3\.75 times those of the cars for sale/, 'dirhams under the name of dollars');
    answer = () => new Response('<html>');
    await assert.rejects(pull('2027-01-05T12:00:00.000Z'), /no column/);
    answer = () => new Response('gone', { status: 404 });
    await assert.rejects(pull('2027-01-05T12:00:00.000Z'), /404/);
    assert.deepEqual(keptAverages(store), kept, 'the last good file stays');
    assert.equal(averagesDue(store, WEEK, Date.parse('2027-01-05T13:00:00.000Z')), true, 'and it is asked again');
  } finally {
    globalThis.fetch = real;
    store.close();
  }
});
