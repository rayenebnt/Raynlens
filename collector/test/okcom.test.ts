import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/config.ts';
import { createEngine } from '../src/engine.ts';
import { fromDetail, fromListItem } from '../src/normalize.ts';
import { adOfPage, adsByCar, adsFor, adsOfMap, amountOf, carMapsOf, carOfName, fromOk, readOkAds, readOkMap } from '../src/okcom.ts';
import type { OkAd, RawOkAd } from '../src/okcom.ts';
import { Refused } from '../src/http.ts';
import { robotsAllow } from '../src/robots.ts';
import { openStore } from '../src/store.ts';
import type { RawDetail, RawListItem } from '../src/types.ts';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const HOST = 'https://ae.ok.com';
/** Made-up numbers of republished ads (17 digits), and the page of each. */
const idOf = (n: number) => String(45_000_000_000_000_000n + BigInt(n));
const pageOf = (n: number, name = 'nissan-patrol-2014-se-special-petrol-auto-awd', city = 'abu-dhabi') => `${HOST}/en/city-${city}/cate-car-used-car/${name}-${idOf(n)}/`;
const xml = (...urls: string[]) => `<?xml version="1.0"?><urlset>${urls.map((u) => `<url><loc>${u}</loc><lastmod>2026-12-22</lastmod></url>`).join('')}</urlset>`;

/** An ad's page as the site streams it to the browser: its data in `self.__next_f.push` chunks, among other data. */
function page(n: number, over: Record<string, unknown> = {}, facts: { name: string; value: string; unit?: string | null }[] = []) {
  const ad = {
    type: 'info', infoId: idOf(n), biz: 'car', title: 'Nissan Patrol 2014 5.6L SE Special Petrol Auto AWD', content: 'Call Someone on 050 000 0000',
    status: 10, source: 1, priceDetail: { rawAmount: '64000', currency: 'AED' }, postDate: '1779271200000', userName: 'Someone', phone: '0500000000',
    bizCoreParams: facts.length ? facts : [{ name: 'Year', value: '2014', unit: null }, { name: 'Mileage', value: '182000', unit: 'km' }, { name: 'Transmission', value: 'Auto', unit: null }],
    ...over,
  };
  const data = `0:["infoId","${idOf(n)}","d"]\n1:{"query":{"infoId":"${idOf(n)}"},"detail":${JSON.stringify(ad)}}`;
  const half = Math.floor(data.length / 2);
  const chunk = (s: string) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  return `<!DOCTYPE html><html><body><h1>Car</h1>${chunk(data.slice(0, half))}${chunk(data.slice(half))}</body></html>`;
}

const ad = (n: number, over: Partial<OkAd> = {}): OkAd => ({ id: idOf(n), url: pageOf(n), make: 'NISSAN', model: 'PATROL', year: 2014, city: 'Abu Dhabi', ...over });

test("a site's rules for robots: the longest that matches decides", () => {
  const rules = ['User-agent: NoBot', 'Disallow: /', '', 'User-agent: OtherBot', 'User-agent: *', 'Allow: /', 'Disallow: /private/*', 'Disallow: /*/chat', 'Disallow: /end$ # a remark', 'Allow: /private/open', 'Sitemap: https://example.com/map.xml'].join('\r\n');
  for (const [path, open] of [['/', true], ['/en/a-car-1/', true], ['/private/x', false], ['/private/open/x', true], ['/en/chat-room', false], ['/end', false], ['/end/more', true]] as const) {
    assert.equal(robotsAllow(rules, path), open, path);
  }
  assert.equal(robotsAllow('User-agent: *\nDisallow: /', '/en/'), false);
  assert.equal(robotsAllow('User-agent: *\nDisallow:', '/en/'), true, 'an empty rule closes nothing');
  assert.equal(robotsAllow('User-agent: NoBot\nDisallow: /', '/en/'), true, 'rules for another robot');
  assert.equal(robotsAllow('', '/en/'), true);
});

test("the car a page's name gives, its model as the other sites write it", () => {
  const cars: [string, string, string, number][] = [
    ['nissan-patrol-2014-se-special-petrol-auto-awd', 'NISSAN', 'PATROL', 2014],
    ['nissan-x-trail-2011-2-6-s-4wd-petrol-auto-awd', 'NISSAN', 'X TRAIL', 2011],
    ['peugeot-2008-2023-1-2t-gt-petrol-auto-fwd', 'PEUGEOT', '2008', 2023],
    ['land-rover-range-rover-sport-2016-hse-petrol-auto-awd', 'LAND ROVER', 'RANGE ROVER SPORT', 2016],
    ['mercedes-benz-c-class-2016-c-300-amg-petrol-auto-rwd', 'MERCEDES BENZ', 'C 300', 2016],
    ['mercedes-benz-g-class-2012-g63-special-petrol-auto-awd', 'MERCEDES BENZ', 'G 63', 2012],
    ['mercedes-benz-glb-2019-amg-35-special-petrol-auto-awd', 'MERCEDES BENZ', 'GLB 35', 2019],
    ['mercedes-benz-gla-2013-2-6-i-4-petrol-auto-awd', 'MERCEDES BENZ', 'GLA', 2013],
    ['mercedes-benz-s-class-2022-maybach-s-580-petrol-auto-awd', 'MERCEDES BENZ', 'S CLASS', 2022],
    ['bmw-5-series-2018-530i-m-sport-petrol-auto-rwd', 'BMW', '530I', 2018],
    ['bmw-3-series-gt-2015-luxury-petrol-auto-rwd', 'BMW', '3 SERIES', 2015],
    ['bmw-x5-2019-xdrive40i-petrol-auto-awd', 'BMW', 'X5', 2019],
    ['lexus-rx-2016-350-premier-petrol-auto-awd', 'LEXUS', 'RX 350', 2016],
    ['lexus-nx-2024-platinum-petrol-auto-awd', 'LEXUS', 'NX', 2024],
  ];
  for (const [name, make, model, year] of cars) assert.deepEqual(carOfName(name), { make, model, year }, name);
  assert.equal(carOfName('2-5l-platinum-4wd-2023-nissan-xterra'), null, 'the make does not come first');
  assert.equal(carOfName('nissan-patrol'), null, 'no year');
});

test('the republished ads of the map, each with its car', () => {
  assert.deepEqual(carMapsOf(xml(`${HOST}/detail_en_car1_sitemap.xml`, `${HOST}/list_en_car1_sitemap.xml`, `${HOST}/detail_en_cars2_sitemap.xml`, 'https://example.com/detail_en_car1_sitemap.xml')), [
    `${HOST}/detail_en_car1_sitemap.xml`,
    `${HOST}/detail_en_cars2_sitemap.xml`,
  ]);
  const own = `${HOST}/en/city-dubai/cate-car-used-car/nissan-urvan-2016-6400000000000001/`;
  const other = `${HOST}/en/city-dubai/cate-others/used-ford-focus-2018-${idOf(9)}/`;
  assert.deepEqual(adsOfMap(xml(pageOf(1), own, other, pageOf(2, 'nissan-patrol'), pageOf(3, 'kia-rio-2017-petrol-auto-fwd', 'ras-al-khaimah'))), [
    ad(1),
    { id: idOf(3), url: pageOf(3, 'kia-rio-2017-petrol-auto-fwd', 'ras-al-khaimah'), make: 'KIA', model: 'RIO', year: 2017, city: 'Ras Al Khaimah' },
  ]);
});

test('an ad as its page describes it: the car only, nothing about the seller', () => {
  const raw = adOfPage(page(1), idOf(1));
  assert.deepEqual(raw, { id: idOf(1), title: 'Nissan Patrol 2014 5.6L SE Special Petrol Auto AWD', amount: '64000', year: '2014', km: '182000', posted: '1779271200000', source: 1 });
  assert.deepEqual(fromOk(ad(1), raw, NOW), {
    source: 'okcom',
    id: idOf(1),
    make: 'NISSAN',
    model: 'PATROL',
    year: 2014,
    variant: '5.6L SE Special',
    fuel: 'PETROL',
    km: 182_000,
    price: 64_000,
    priceBefore: null,
    specs: null,
    city: 'Abu Dhabi',
    siteStatus: 'republished',
    url: pageOf(1),
    image: null,
    posted: '2026-05-20T10:00:00.000Z',
  });
  assert.equal(adOfPage(page(2), idOf(1)), null, "another ad's page");
  assert.equal(adOfPage('<html><body>Down for maintenance</body></html>', idOf(1)), null);
  assert.equal(adOfPage(page(1, {}, [{ name: 'Mileage', value: '90000', unit: 'miles' }]), idOf(1))?.km, null, 'a mileage in another unit');
});

test('a price that counts: one of a republished ad, not an instalment a month', () => {
  assert.deepEqual(['14000', '21500_22500', '0', null, 'x', '1_2_3'].map(amountOf), [14_000, 22_000, null, null, null, null]);
  const raw = (over: Partial<RawOkAd>): RawOkAd => ({ id: idOf(1), title: null, amount: '64000', year: '2014', km: '182000', posted: null, source: 1, ...over });
  const price = (over: Partial<RawOkAd>, year = 2014) => fromOk(ad(1, { year }), raw({ year: String(year), ...over }), NOW).price;
  assert.equal(price({}), 64_000);
  assert.equal(price({ source: 2 }), null, 'an ad placed on ok.com itself');
  assert.equal(price({ amount: '3400' }, 2021), null, 'an instalment');
  assert.equal(price({ amount: '4900' }, 2016), null);
  assert.equal(price({ amount: '4900' }, 2008), 4_900, 'an old car can cost that');
  const gone = fromOk(ad(1), null, NOW);
  assert.deepEqual([gone.price, gone.km, gone.year, gone.siteStatus], [null, null, 2014, 'unread'], 'its page is gone: kept without a price');
  // A model named after a year keeps its version.
  assert.equal(fromOk(ad(1, { make: 'PEUGEOT', model: '2008', year: 2023 }), raw({ year: '2023', title: 'Peugeot 2008 2023 1.2T GT Petrol Auto FWD' }), NOW).variant, '1.2T GT');
});

test('the ads read for the cars that lack others: of their model, the closest years first, each car its closest first', () => {
  const ads = [ad(1, { year: 2005 }), ad(2, { year: 2010 }), ad(3, { year: 2013 }), ad(4, { year: 2020 }), ad(5, { make: 'KIA', model: 'RIO', year: 2016 }), ad(6, { make: 'KIA', model: 'RIO', year: 2012 })];
  const byCar = adsByCar(ads);
  const wanted = (skip: string[] = []) => adsFor([{ key: 'NISSAN|PATROL', year: 2012 }, { key: 'KIA|RIO', year: 2017 }, { key: 'KIA|CERATO', year: 2017 }], byCar, new Set(skip)).map((x) => x.id);
  assert.deepEqual(wanted(), [3, 5, 2, 6, 1].map(idOf), '2020 is eight years away');
  assert.deepEqual(wanted([idOf(3), idOf(6)]), [5, 2, 1].map(idOf), 'those read already are left');
  const many = adsByCar(Array.from({ length: 30 }, (_, i) => ad(100 + i)));
  assert.equal(adsFor([{ key: 'NISSAN|PATROL', year: 2014 }], many, new Set()).length, 12);
});

/** Answers the pages given; every other one does not exist (404). */
function site(pages: Record<string, string | number>) {
  const real = globalThis.fetch;
  const gap = config.gapByHost['ae.ok.com'];
  config.gapByHost['ae.ok.com'] = 1;
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    const body = pages[url];
    return typeof body === 'string' ? new Response(body) : new Response('', { status: body ?? 404 });
  }) as typeof fetch;
  return {
    asked,
    done: () => {
      globalThis.fetch = real;
      config.gapByHost['ae.ok.com'] = gap!;
    },
  };
}

test('the map is read once the rules allow it, and only the ads they leave open', async () => {
  const pages = {
    [`${HOST}/ensitemap.xml`]: xml(`${HOST}/detail_en_car1_sitemap.xml`),
    [`${HOST}/detail_en_car1_sitemap.xml`]: xml(pageOf(1), pageOf(2), pageOf(3, undefined, 'dubai')),
  };
  let s = site({ ...pages, [`${HOST}/robots.txt`]: 'User-agent: *\nAllow: /\nDisallow: /en/city-dubai/*' });
  try {
    assert.deepEqual((await readOkMap()).map((x) => x.id), [idOf(1), idOf(2)]);
  } finally {
    s.done();
  }
  s = site({ ...pages, [`${HOST}/robots.txt`]: 'User-agent: *\nDisallow: /' });
  try {
    assert.deepEqual(await readOkMap(), []);
    assert.deepEqual(s.asked, [`${HOST}/robots.txt`], 'closed to robots: nothing else is asked');
  } finally {
    s.done();
  }
  s = site(pages);
  try {
    await assert.rejects(readOkMap(), /no \/robots\.txt/);
  } finally {
    s.done();
  }
});

test('each ad is read once and kept, with or without a price that counts', async () => {
  const store = openStore(':memory:');
  const ads = [1, 2, 3, 4].map((n) => ad(n));
  const s = site({ [pageOf(1)]: page(1), [pageOf(2)]: page(2, { priceDetail: null }), [pageOf(4)]: '<html>Something else</html>' });
  const skip = new Set<string>();
  const told: (number | null)[] = [];
  try {
    const res = await readOkAds(store, ads, { skip, each: (l) => told.push(l.price) });
    assert.deepEqual(res, { read: 2, priced: 1, missing: 1, left: 0 });
    assert.deepEqual(told, [64_000, null, null]);
    assert.deepEqual([...store.resaleIds('okcom')], [1, 2, 3].map(idOf));
    assert.deepEqual([...skip], [idOf(4)], 'not kept: asked again once the map is read again');
    const kept = store.valueListings(180, NOW);
    assert.deepEqual(kept.map((l) => [l.id, l.price, l.posted ?? null, l.goneAt ?? null]), [
      [idOf(1), 64_000, '2026-05-20T10:00:00.000Z', null],
      [idOf(2), null, '2026-05-20T10:00:00.000Z', null],
      [idOf(3), null, null, null],
    ]);
    assert.ok(!JSON.stringify(store.db.prepare('SELECT raw FROM resale').all()).includes('050'), 'nothing about the seller');
    // It left the map: gone, but its price counts as long as those of the other sites. More than half at once: a map cut short.
    assert.equal(store.resaleLeft('okcom', new Set([idOf(1), idOf(2)]), NOW.toISOString()), 1);
    assert.equal(store.valueListings(180, NOW).find((l) => l.id === idOf(3))?.goneAt, NOW.toISOString());
    assert.equal(store.resaleLeft('okcom', new Set(), NOW.toISOString()), 0);
  } finally {
    s.done();
    store.close();
  }
});

test('the reading stops when the pages no longer hold their ads, when the site refuses, or with the collector', async () => {
  const store = openStore(':memory:');
  const ads = [1, 2, 3, 4, 5, 6].map((n) => ad(n));
  let s = site(Object.fromEntries(ads.map((x) => [x.url, '<html>Are you a robot?</html>'])));
  try {
    await assert.rejects(readOkAds(store, ads, { skip: new Set() }), /4 pages in a row/);
    assert.equal(s.asked.length, 4);
  } finally {
    s.done();
  }
  s = site({ [pageOf(1)]: page(1), [pageOf(2)]: 403 });
  try {
    await assert.rejects(readOkAds(store, ads, { skip: new Set() }), Refused);
    assert.deepEqual([...store.resaleIds('okcom')], [idOf(1)], 'what was read before stays');
    assert.equal(s.asked.length, 2, 'nothing is asked after a refusal');
  } finally {
    s.done();
  }
  // A page that fails each time does not hold the others back: it waits for the next map.
  s = site({ [pageOf(3)]: 500 });
  const skip = new Set<string>();
  try {
    await assert.rejects(readOkAds(store, ads.slice(2), { skip }), /answered 500/);
    assert.deepEqual(s.asked, [pageOf(3), pageOf(3)], 'asked once more, then the reading waits');
    assert.deepEqual([...skip], [idOf(3)]);
  } finally {
    s.done();
  }
  let turns = 0;
  s = site(Object.fromEntries(ads.map((x, i) => [x.url, page(i + 1)])));
  try {
    const res = await readOkAds(store, ads.slice(1), { skip: new Set(), stopping: () => (turns += 1) > 2 });
    assert.deepEqual(res, { read: 2, priced: 2, missing: 0, left: 3 });
  } finally {
    s.done();
    store.close();
  }
});

test('the collector reads the ads of the cars to come that lack others, each once, and waits after a refusal', async () => {
  // A made-up lot, with no car of its model for sale on the other sites.
  const store = openStore(':memory:');
  const raw: RawListItem = {
    Id: 1, Title: '2014 Example Car', Year: 2014, Odometer: 180_000, Tags: [{ TagName: 'GCC specs' }], CurrentPriceStr: '10,000', Bids: 1,
    EndDate: '2099-12-20T18:00:00', MinIncrement: 100,
  };
  store.applyList([{ core: fromListItem(raw), raw }], NOW.toISOString());
  const lot: RawDetail = { Data: { Id: 1, Sections: [{ ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: 'Nissan' }, { Title: 'Model', Value: 'Patrol' }] }] } };
  store.saveDetail(1, fromDetail(lot), lot, NOW.toISOString());
  const told: string[] = [];
  const said: string[] = [];
  const start = () => createEngine(store, { resale: (source) => void told.push(source) }, (m) => void said.push(m));
  let engine = start();
  const map = [`${HOST}/robots.txt`, `${HOST}/ensitemap.xml`, `${HOST}/detail_en_car1_sitemap.xml`];
  let s = site({ [map[0]!]: 'User-agent: *\nAllow: /', [map[1]!]: xml(map[2]!), [map[2]!]: xml(pageOf(1), pageOf(2, 'kia-rio-2015-lx-petrol-auto-fwd')), [pageOf(1)]: page(1) });
  try {
    await engine.pullOk();
    assert.deepEqual(s.asked, [...map, pageOf(1)], 'the only ad of its model');
    assert.deepEqual(told, ['okcom'], 'the values are worked out again');
    await engine.pullOk();
    assert.equal(s.asked.length, 4, 'the map is kept for a day, and the ad for good');
  } finally {
    s.done();
  }
  engine = start();
  s = site({ [map[0]!]: 403 });
  try {
    await engine.pullOk();
    await engine.pullOk();
    assert.deepEqual(s.asked, [map[0]], 'nothing is asked for half an hour');
    assert.match(said.at(-1)!, /^REFUSED while reading ok\.com/);
  } finally {
    s.done();
    store.close();
  }
});
