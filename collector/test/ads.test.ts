import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressOf, adOf, ADS_MAX, adsOf } from '../src/ads.ts';
import { indexListings, resaleSourcesOf, resaleValue } from '../src/compare.ts';
import type { LotToValue } from '../src/compare.ts';
import { engineModel } from '../src/resale.ts';
import type { ResaleListing } from '../src/resale.ts';
import { openStore } from '../src/store.ts';

const NOW = new Date('2026-12-23T12:00:00.000Z');
/** Made-up numbers of ads. */
const hex = (n: number) => n.toString(16).padStart(32, '0');
const dz = (n: number, path = 'nissan/altima', title = 'example-car-full-option', host = 'dubai') =>
  `https://${host}.dubizzle.com/motors/used-cars/${path}/2026/11/5/${title}---${hex(n)}/`;
const ym = (n: number, make = 'nissan', model = 'altima', year = 2019, city = 'abu-dhabi') =>
  `https://uae.yallamotor.com/used-cars/${make}/${model}/${year}/used-${make}-${model}-${year}-${city}-${n}`;
const ad = (url: string, over: Record<string, unknown> = {}) => ({ url, year: 2019, km: 90_500, price: 41_000, trim: 'SV', specs: 'gcc', fuel: null, ...over });

test("an ad's address says its site, its number, its car and its city", () => {
  assert.deepEqual(addressOf(dz(7)), { source: 'dubizzle', id: hex(7), url: dz(7), make: 'nissan', model: 'altima', year: null, city: 'Dubai' });
  assert.equal(addressOf(dz(7, 'nissan/altima', 'x', 'uae'))?.city, null, 'the country as a whole');
  assert.equal(addressOf(dz(7, 'nissan/altima', 'x', 'uaq'))?.city, 'Umm Al Quwain');
  assert.deepEqual(addressOf(ym(9000001)), { source: 'yallamotor', id: '9000001', url: ym(9000001), make: 'nissan', model: 'altima', year: 2019, city: 'Abu Dhabi' });
  assert.equal(addressOf(ym(9000002, 'toyota', 'land-cruiser', 2020, 'umm-al-quwain'))?.city, 'Umm Al Quwain');
  // What a link adds is left out, and the Arabic pages give the English address.
  assert.equal(addressOf(`${ym(9000001)}?utm_source=x#top`)?.url, ym(9000001));
  assert.equal(addressOf(dz(7).replace('.com/', '.com/ar/'))?.url, dz(7));
  assert.equal(addressOf(dz(7).slice(0, -1))?.url, dz(7));
  for (const other of [
    dz(7, 'nissan/altima', 'x', 'cairo'),
    dz(7).replace('used-cars', 'rental-cars'),
    dz(7).replace('dubizzle.com', 'dubizzle.com.eg'),
    dz(7).replace('dubizzle.com', 'dubizzle.example'),
    dz(7).replace('https:', 'http:'),
    ym(9000001).replace('uae.', 'ksa.'),
    'https://uae.yallamotor.com/new-cars/nissan/altima/inventory/new-nissan-altima-2026-dubai-9000003',
    'https://uae.yallamotor.com/used-cars/nissan/altima',
    'javascript:alert(1)',
    7,
    null,
  ]) assert.equal(addressOf(other), null, String(other));
});

test("an ad's title, in its address: no phone number, and no car that does not run", () => {
  const kept = (title: string) => addressOf(dz(1, 'nissan/altima', title)) !== null;
  for (const t of ['altima-sv-2019-150000-km-gcc', 'no-accident-full-service-history-2-631', 'accident-free', 'zero-accident-car', 'not-damaged', '%D9%86%D9%8A%D8%B3%D8%A7%D9%86', '']) assert.ok(kept(t), t);
  for (const t of ['call-0501234567', 'call-050-123-45-67', 'whatsapp-971-55-1234567', 'damaged-front', 'for-parts-only', 'altima-with-accident', 'salvage-title', 'not-running-engine-ok', 'gcc-spec-export-only', 'for-export']) assert.ok(!kept(t), t);
});

test('an ad as the collector keeps it', () => {
  assert.deepEqual(adOf(ad(dz(1), { fuel: 'Petrol' }), NOW), {
    source: 'dubizzle', id: hex(1), make: 'NISSAN', model: 'ALTIMA', year: 2019, variant: 'SV', fuel: 'Petrol', km: 90_500, price: 41_000,
    priceBefore: null, specs: 'gcc', city: 'Dubai', siteStatus: null, url: dz(1), image: null,
  });
  const no = (over: Record<string, unknown>, url = dz(1)) => assert.equal(adOf(ad(url, over), NOW), null, JSON.stringify(over));
  no({ km: null });
  no({ km: 400 });
  no({ km: '90500' });
  no({ price: null });
  no({ price: 900 });
  no({ price: 3_000, year: 2024 });
  no({ year: 1950 });
  no({ year: 2029 });
  no({ year: 2018 }, ym(9000001));
  for (const v of [null, 'x', 7, {}, { url: dz(1) }]) assert.equal(adOf(v, NOW), null);
  // What it does not know, or what is no fact of the car, stays out.
  const bare = adOf(ad(dz(2), { trim: 'Other', specs: 'martian', fuel: 'call 0501234567', seller: 'Someone' }), NOW);
  assert.deepEqual([bare?.variant, bare?.specs, bare?.fuel, 'seller' in (bare ?? {})], [null, null, null, false]);
});

test('the model as the other sites write it, the engine being in the trim', () => {
  const of = (path: string, trim: string | null) => adOf(ad(dz(1, path), { trim }), NOW)?.model;
  const cars: [string, string | null, string][] = [
    ['mercedes-benz/c-class', 'C 300 AMG', 'C 300'],
    ['mercedes-benz/c-class', 'C300', 'C 300'],
    ['mercedes-benz/c-class', '2.0T C 200 AMG', 'C 200'],
    ['mercedes-benz/c-class-coupe', 'C 200', 'C 200'],
    ['mercedes-benz/c-class', null, 'C CLASS'],
    ['mercedes-benz/g-class', 'G 63 AMG', 'G 63'],
    ['mercedes-benz/g-class', 'Brabus 800', 'G CLASS'],
    ['mercedes-benz/m-class', 'ML 350', 'ML 350'],
    ['mercedes-benz/amg-gt', 'S', 'AMG GT'],
    ['bmw/5-series', '530i M Sport', '530I'],
    ['bmw/5-series', 'Luxury', '5 SERIES'],
    ['bmw/x5', 'xDrive 40i', 'X5'],
    ['lexus/es-series', 'ES 350 Platinum', 'ES 350'],
    ['lexus/es-series', '350', 'ES 350'],
    ['lexus/lx-series', 'LX600', 'LX 600'],
    ['lexus/es-series', 'Premier', 'ES'],
    ['ford/f-series-pickup', 'F150 Lariat', 'F 150'],
    ['toyota/land-cruiser', 'GXR', 'LAND CRUISER'],
    ['nissan/patrol', 'Super Safari', 'PATROL SAFARI'],
    ['subaru/wrx', 'STI', 'WRX STI'],
    ['subaru/wrx', 'Premium', 'WRX'],
    ['mercedes-benz/gla', 'GLA 250 4MATIC', 'GLA 250'],
    ['bmw/4-series-coupe', '430i M Sport', '430I'],
  ];
  for (const [path, trim, model] of cars) assert.equal(of(path, trim), model, `${path} ${trim}`);
  assert.equal(engineModel('lexus', 'es-350', ''), 'es-350', 'YallaMotor files the Lexus by engine');
});

test('the ads of a request, each once, and what is no ad left out', () => {
  const data = { ads: [ad(dz(1)), ad(dz(1), { price: 40_000 }), ad(ym(9000001)), ad('https://example.com/x'), null] };
  assert.deepEqual(adsOf(data, NOW)?.map((l) => [l.source, l.id, l.price]), [['dubizzle', hex(1), 40_000], ['yallamotor', '9000001', 41_000]]);
  for (const no of [null, 'x', {}, { ads: [] }, { ads: 'x' }, { ads: Array.from({ length: ADS_MAX + 1 }, (_, i) => ad(dz(i))) }]) assert.equal(adsOf(no, NOW), null);
});

const lot = (over: Partial<LotToValue> = {}): LotToValue => ({ make: 'Nissan', model: 'Altima', year: 2019, km: 92_000, specs: 'gcc', title: '2019 Nissan Altima', flags: [], notes: [], defects: [], ...over });
const listed = (source: ResaleListing['source'], id: string, over: Partial<ResaleListing> = {}): ResaleListing => ({
  source, id, make: 'NISSAN', model: 'ALTIMA', year: 2019, variant: null, fuel: null, km: 80_000, price: 40_000, priceBefore: null, specs: 'gcc', city: null,
  siteStatus: null, url: `https://example.com/${id}`, image: null, ...over,
});

test('they count as identical cars, with the day each was last seen', () => {
  const seenAt = '2026-12-20T08:00:00.000Z';
  const index = indexListings([listed('dubizzle', 'a', { seenAt }), listed('yallamotor', 'b', { seenAt, km: 95_000, price: 38_000 })], null, NOW);
  const v = resaleValue(lot(), index, NOW);
  assert.deepEqual([v.count, v.forecast ?? null, v.comps.map((c) => [c.source, c.seen])], [2, null, [['yallamotor', '2026-12-20'], ['dubizzle', '2026-12-20']]]);
  assert.deepEqual(resaleSourcesOf(index).filter((s) => s.listed), [{ name: 'dubizzle', listed: 1 }, { name: 'YallaMotor', listed: 1 }]);
});

test('a car advertised twice counts once, on the first of its sites', () => {
  const kept = (...ls: ResaleListing[]) => {
    const { exact, republished } = indexListings(ls, null, NOW);
    return [...(exact.get('NISSAN|ALTIMA') ?? []), ...(republished.get('NISSAN|ALTIMA') ?? [])].map((l) => `${l.source} ${l.id}`);
  };
  // The same year, the same mileage to the kilometre, nearly the same price.
  assert.deepEqual(kept(listed('yallamotor', 'c'), listed('dubizzle', 'b', { price: 41_500 }), listed('cars24', 'a')), ['cars24 a']);
  assert.deepEqual(kept(listed('dubizzle', 'b'), listed('dubizzle', 'c')), ['dubizzle b'], 'put again on its own site');
  assert.deepEqual(kept(listed('cars24', 'a'), listed('dubizzle', 'b', { price: 45_000 })), ['cars24 a', 'dubizzle b'], 'another price: another car');
  assert.deepEqual(kept(listed('cars24', 'a'), listed('dubizzle', 'b', { km: 80_001 })), ['cars24 a', 'dubizzle b']);
  assert.deepEqual(kept(listed('cars24', 'a'), listed('dubizzle', 'b', { year: 2018 })), ['cars24 a', 'dubizzle b']);
  // One still for sale stands for one that left; a republished ad is never kept beside its car, whatever its old price.
  assert.deepEqual(kept(listed('cars24', 'a', { goneAt: '2026-12-01T00:00:00Z' }), listed('dubizzle', 'b')), ['dubizzle b']);
  const old = listed('okcom', 'z', { price: 52_000, posted: '2026-07-01T00:00:00Z' });
  assert.deepEqual(kept(old, listed('dubizzle', 'b')), ['dubizzle b']);
  assert.deepEqual(kept(old, listed('dubizzle', 'b', { km: 70_000 })), ['dubizzle b', 'okcom z']);
});

test('an imported car for sale counts at the level of one made for the Gulf', () => {
  const us = [listed('dubizzle', 'a', { specs: 'imported', price: 34_000, km: 92_000 }), listed('dubizzle', 'b', { specs: 'imported', price: 34_000, km: 91_000 })];
  const both = (specs: LotToValue['specs']) => resaleValue(lot({ specs }), indexListings(us, null, NOW), NOW);
  const { value: gcc, comps } = both('gcc');
  assert.equal(gcc, 40_000, '34,000 / 0.85');
  assert.deepEqual(comps.map((c) => [c.price, c.imported]), [[34_000, true], [34_000, true]]);
  assert.equal(both('imported').value, 34_000, 'beside another imported car, its own price');
});

test('the store keeps them from the last time they were seen, and never says that one left', () => {
  const s = openStore(':memory:');
  const items = (...ls: ResaleListing[]) => ls.map((listing) => ({ listing, raw: null }));
  const take = (at: string, ...ls: ResaleListing[]) => s.applyResale('dubizzle', items(...ls), at, 1, false);
  assert.equal(take('2026-06-01T08:00:00.000Z', listed('dubizzle', 'a'), listed('dubizzle', 'b')).added, 2);
  assert.deepEqual(take('2026-08-01T08:00:00.000Z', listed('dubizzle', 'a', { price: 39_000 })), { total: 1, added: 0, repriced: 1, gone: 0, complete: false });
  const held = (now: string) => s.valueListings(180, new Date(now)).map((l) => [l.id, l.price, l.seenAt, l.goneAt ?? null]);
  assert.deepEqual(held('2026-10-01T00:00:00Z'), [['a', 39_000, '2026-08-01T08:00:00.000Z', null], ['b', 40_000, '2026-06-01T08:00:00.000Z', null]]);
  assert.deepEqual(held('2026-12-23T00:00:00Z').map(([id]) => id), ['a'], 'not seen for six months');
  s.close();
});
