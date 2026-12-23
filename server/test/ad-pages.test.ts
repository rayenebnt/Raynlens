import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addressOf } from '../../collector/src/ads.ts';
import { AD_CARS, AD_PAGES, adKey, adPageOf, adSiteOf, dubizzleAds, exportOnly, ldOf, modelOf, numberIn, specsOf, yallaAds } from '../../prototype/src/extension/ads.ts';
import type { DzCard } from '../../prototype/src/extension/ads.ts';
import { marketPages } from '../../prototype/src/lib/market.ts';

const hex = (n: number) => n.toString(16).padStart(32, '0');
const DZ = 'dubizzle.com/motors/used-cars/nissan/altima/2026/12/1';
const dzPath = (n: number) => `${DZ}/example-${n}---${hex(n)}`;
const YM = 'https://uae.yallamotor.com/used-cars/nissan/altima/2019/used-nissan-altima-2019-dubai-';

/** What dubizzle writes of a car for the search engines. */
const written = (n: number, over: Record<string, unknown> = {}) => ({
  '@type': 'Vehicle', url: `https://dubai.${dzPath(n)}/`, name: 'Nissan Altima 2.5L SV 2019', brand: { '@type': 'Brand', name: 'Nissan' }, model: 'Altima',
  vehicleModelDate: '2019', mileageFromOdometer: { value: 80000, unitCode: 'KMT' }, vehicleEngine: { fuelType: 'Petrol' }, steeringPosition: 'LeftHandDriving',
  offers: { price: 40000, priceCurrency: 'AED', availability: 'https://schema.org/InStock', offeredBy: { name: 'left alone' } }, ...over,
});
const listOf = (...items: object[]) => ({ '@type': 'SearchResultsPage', mainEntity: { '@type': 'ItemList', itemListElement: items.map((item) => ({ item })) } });
const card = (n: number, over: Partial<DzCard> = {}): DzCard => ({
  href: `https://uae.${dzPath(n)}/?back=1`, price: '40,000', year: '2019', km: '80,000 km', trim: 'SV', specs: 'GCC Specs', steering: 'Left Hand', fuel: null, abroad: false, ...over,
});
const read = (...objects: unknown[]) => ldOf(objects.map((o) => JSON.stringify(o)));

test('the pages of the two sites: their used cars, a list or one car', () => {
  assert.deepEqual(['https://uae.dubizzle.com/', 'https://abudhabi.dubizzle.com/motors/', 'https://uae.yallamotor.com/x', 'https://egypt.yallamotor.com/', 'https://dubizzle.com/', 'https://www.dubizzle.com.eg/', null].map(adSiteOf),
    ['dubizzle', 'dubizzle', 'yallamotor', null, null, null, null]);
  const pages: [string, ReturnType<typeof adPageOf>][] = [
    ['https://uae.dubizzle.com/motors/used-cars/', 'list'], ['https://uae.dubizzle.com/ar/motors/used-cars/nissan/altima/?page=2', 'list'],
    ['https://uae.dubizzle.com/motors/used-cars/nissan/altima/s/year/2019/', 'list'], [`https://dubai.${dzPath(1)}/`, 'car'], [`https://dubai.${dzPath(1).replace('/motors', '/ar/motors')}`, 'car'],
    ['https://uae.dubizzle.com/motors/used-cars-export/', 'other'], ['https://uae.dubizzle.com/motors/number-plates/', 'other'], ['https://uae.dubizzle.com/', 'other'],
    ['https://uae.yallamotor.com/used-cars', 'list'], ['https://uae.yallamotor.com/used-cars/nissan/altima/yr_2018_2020', 'list'], [`${YM}9000001`, 'car'],
    ['https://uae.yallamotor.com/ar/used-cars/nissan/altima', 'list'], ['https://uae.yallamotor.com/new-cars/nissan/altima', 'other'], ['https://www.cars24.ae/used-cars/', 'other'],
  ];
  for (const [url, kind] of pages) assert.equal(adPageOf(url), kind, url);
  assert.deepEqual(pages.map(([url]) => modelOf(url)), [null, 'nissan/altima', 'nissan/altima', null, null, null, null, null, null, 'nissan/altima', null, 'nissan/altima', null, null]);
  assert.deepEqual(['https://uae.dubizzle.com/motors/used-cars/nissan/s/year/2019/', 'https://uae.yallamotor.com/used-cars/nissan/yr_2018_2020', 'https://uae.yallamotor.com/used-cars/nissan', 'https://uae.dubizzle.com/motors/used-cars/tesla/s-class/'].map(modelOf),
    [null, null, null, 'tesla/s-class']);
  // The addresses the panel opens are of these, and the browser gives the extension these pages.
  for (const url of [AD_CARS.dubizzle, AD_CARS.yallamotor, ...Object.values(marketPages('Nissan', 'Altima', 2019, 2019))]) {
    assert.equal(adPageOf(url), 'list', url);
    assert.ok(AD_PAGES.includes(`${new URL(url).origin}/*`), url);
  }
  const manifest = JSON.parse(readFileSync(new URL('../../prototype/src/extension/static/manifest.json', import.meta.url), 'utf8')) as {
    content_scripts: { js: string[]; matches: string[] }[];
    host_permissions: string[];
  };
  assert.deepEqual(manifest.content_scripts.find((c) => c.js.includes('ads-page.js'))?.matches, AD_PAGES);
  assert.deepEqual(manifest.host_permissions.filter((p) => AD_PAGES.includes(p)), AD_PAGES);
});

test('a number, as a page or the browser that translates it writes it', () => {
  assert.deepEqual(['AED 60,000', '90 000 km', '90\u202f000 km', '120.000', '٦٠٬٠٠٠ د.إ', '2019', '0 km'].map(numberIn), [60_000, 90_000, 90_000, 120_000, 60_000, 2019, 0]);
  assert.deepEqual(['', null, 'Ask for price', '40,000 or 42,000', '1,2345'].map(numberIn), [null, null, null, null, null]);
  assert.deepEqual(['GCC Specs', 'Spécifications CCG', 'مواصفات خليجية', 'American Specs', 'Spécifications américaines', 'Japanese', 'مواصفات أمريكية', 'Other', '', null].map(specsOf),
    ['gcc', 'gcc', 'gcc', 'imported', 'imported', 'imported', 'imported', 'imported', null, null]);
  assert.deepEqual(['Export only', 'Exportation uniquement', 'للتصدير فقط', 'UAE (can be exported)', 'EAU (peut être exporté)', 'الإمارات (يمكن تصديرها)', 'UAE', null].map(exportOnly),
    [true, true, true, false, false, false, false, false]);
});

test("a list of dubizzle: each card with what the page writes of it, and never the seller's name", () => {
  const ld = read(listOf(written(1), written(2, { name: 'Nissan Altima 2019', vehicleModelDate: 2019 }), written(3)));
  const ads = dubizzleAds([card(1), card(2, { trim: 'SL', specs: 'American Specs' }), card(3, { abroad: true }), card(4, { trim: null, specs: null })], ld);
  assert.deepEqual(ads, [
    { url: `https://dubai.${dzPath(1)}/`, year: 2019, km: 80_000, price: 40_000, trim: '2.5L SV', specs: 'gcc', fuel: 'Petrol' },
    { url: `https://dubai.${dzPath(2)}/`, year: 2019, km: 80_000, price: 40_000, trim: 'SL', specs: 'imported', fuel: 'Petrol' },
    // The page's data may be those of the page before: the card alone, on the site of all the cities.
    { url: `https://uae.${dzPath(4)}/?back=1`, year: 2019, km: 80_000, price: 40_000, trim: null, specs: null, fuel: null },
  ]);
  assert.equal(JSON.stringify(ads).includes('left alone'), false);
  // Right-hand drive, sold, or no car's address.
  const out = read(listOf(written(1, { steeringPosition: 'https://schema.org/RightHandDriving' }), written(2, { offers: { price: 40000, priceCurrency: 'AED', availability: 'https://schema.org/SoldOut' } })));
  assert.deepEqual(dubizzleAds([card(1), card(2), card(5, { steering: 'Right Hand' }), card(6, { href: 'https://uae.dubizzle.com/motors/used-cars/nissan/' })], out), []);
  // The server takes the addresses as they are read.
  assert.deepEqual(ads.map((ad) => addressOf(ad.url)?.city), ['Dubai', 'Dubai', null]);
});

test("a car's page of dubizzle: its address, its sheet and its data must agree", () => {
  const page = (n: number, price: number) => read({ '@type': 'ItemPage', url: `https://dubai.${dzPath(n)}/`, mainEntity: { '@type': 'Offer', itemOffered: written(n, { url: undefined, name: 'Like new, one owner', offers: { price, priceCurrency: 'AED' } }) } });
  const sheet = card(1, { href: `https://dubai.${dzPath(1)}/`, km: '80,000', fuel: 'Petrol' });
  assert.deepEqual(dubizzleAds([sheet], page(1, 40_000), true), [{ url: `https://dubai.${dzPath(1)}/`, year: 2019, km: 80_000, price: 40_000, trim: 'SV', specs: 'gcc', fuel: 'Petrol' }]);
  assert.deepEqual(dubizzleAds([sheet], page(2, 40_000), true), [], 'the data of the page before');
  assert.deepEqual(dubizzleAds([sheet], page(1, 45_000), true), [], 'the sheet of the page before');
  assert.deepEqual(dubizzleAds([sheet], [], true), []);
});

test('the cars YallaMotor writes in its pages, its new cars left out', () => {
  const car = (over: Record<string, unknown> = {}) => ({
    '@type': 'Car', url: `${YM}9000001`, name: 'Used Nissan Altima 2.5L SV 2019', brand: { name: 'Nissan' }, model: 'Altima', vehicleModelDate: '2019', fuelType: 'Petrol',
    mileageFromOdometer: { value: '80000', unitCode: 'KMT' }, offers: { price: '40000', priceCurrency: 'AED', availability: 'https://schema.org/InStock', seller: { name: 'left alone' } },
    description: 'Used Nissan Altima 2019 for sale in Dubai: AED 40,000, 80,000 km, Automatic, GCC Specs.', ...over,
  });
  const one = { url: `${YM}9000001`, year: 2019, km: 80_000, price: 40_000, trim: '2.5L SV', specs: 'gcc', fuel: 'Petrol' };
  const items = [car(), car({ url: 'https://uae.yallamotor.com/new-cars/nissan/altima/2027' }), car({ url: `${YM}9000002`, description: '… 80,000 km, Other Specs.', offers: { price: '9000', priceCurrency: 'USD' } })];
  assert.deepEqual(yallaAds(read({ '@type': 'CollectionPage' }, { '@type': 'ItemList', itemListElement: items.map((item) => ({ item })) })), [one, { ...one, url: `${YM}9000002`, price: null, specs: 'imported' }]);
  assert.deepEqual(yallaAds(read(car({ '@type': ['Product', 'Car'] }))), [one], "a car's own page");
  assert.deepEqual(yallaAds(ldOf(['{', '[]', 'null'])), []);
  assert.equal(adKey({ ...one, specs: null }), adKey({ ...one, specs: 'gcc', url: `${YM}9000001/`.replace('/used-cars', '/ar/used-cars') }));
  assert.notEqual(adKey({ ...one, specs: null }), adKey({ ...one, specs: null, price: 38_000 }));
});

test('the page of a model on each site', () => {
  const of = (make: string, model: string, from = 2015, to = 2017) => Object.values(marketPages(make, model, from, to)).map((u: string) => u.replace(/^https:\/\/uae\.\w+\.com/, ''));
  assert.deepEqual(of('Nissan', 'Sunny'), ['/motors/used-cars/nissan/sunny/', '/used-cars/nissan/sunny/yr_2015_2017']);
  assert.deepEqual(of('Nissan', 'X Trail', 2016, 2016), ['/motors/used-cars/nissan/x-trail/s/year/2016/', '/used-cars/nissan/x-trail/yr_2016_2016']);
  const names = (make: string, model: string) => of(make, model).map((u) => u.split('/').slice(-3).filter((s) => s && !s.startsWith('yr_')).slice(-2).join('/'));
  const cases: [string, string, string, string?][] = [
    ['Mercedes', 'C200', 'mercedes-benz/c-class'], ['Mercedes Benz', 'AMG G63', 'mercedes-benz/g-class'], ['Mercedes-Benz', 'GLC-300', 'mercedes-benz/glc-class'], ['Mercedes', 'ML 350', 'mercedes-benz/m-class'],
    ['BMW', '320 I', 'bmw/3-series'], ['BMW', '7 Series 750LI', 'bmw/7-series'], ['BMW', 'X5 XDRIVE35I', 'bmw/x5'], ['BMW', 'M5', 'bmw/m5'], ['BMW', 'M340I', 'bmw/3-series'],
    ['Lexus', 'IS 250', 'lexus/is-series'], ['Lexus', 'ES 350', 'lexus/es-series', 'lexus/es-350'], ['Lexus', 'RX 450H', 'lexus/rx-series', 'lexus/rx-450'],
    ['Range Rover', 'Sport', 'land-rover/range-rover-sport'], ['Land Rover', 'Range Rover Vogue HSE', 'land-rover/range-rover'], ['Range Rover', 'HSE', 'land-rover/range-rover'], ['Land Rover', 'Defender 110', 'land-rover/defender'],
    ['Toyota', 'RAV4', 'toyota/rav-4', 'toyota/rav4'], ['Toyota', 'RAV 4', 'toyota/rav-4', 'toyota/rav4'], ['Toyota', 'Prado', 'toyota/prado', 'toyota/land-cruiser-prado'],
    ['Ford', 'F 150', 'ford/f-series-pickup', 'ford/f-150'], ['Infiniti', 'FX35', 'infiniti/fx45fx35', 'infiniti/fx35'], ['Mitsubishi', 'L 200', 'mitsubishi/l200'], ['Mazda', 'CX 9', 'mazda/cx-9'], ['Mazda', '3', 'mazda/3'],
    ['Porsche', '911 Turbo S', 'porsche/911'], ['Audi', 'A8 L', 'audi/a8'], ['Volvo', 'XC 90', 'volvo/xc90'], ['MG', 'MG 5', 'mg/5'], ['Kia', 'Grand Carnival', 'kia/carnival'], ['Nissan', '350 Z', 'nissan/350z'], ['Tesla', 'Model 3', 'tesla/model-3'],
  ];
  for (const [make, model, dz, ym = dz] of cases) assert.deepEqual(names(make, model), [dz, ym], `${make} ${model}`);
});
