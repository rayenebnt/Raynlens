import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromDetail, fromListItem } from '../../collector/src/normalize.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawDetail, RawListItem } from '../../collector/src/types.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { createAds, wantedAds, wantedPages } from '../src/ads.ts';
import { createFeed } from '../src/feed.ts';
import type { Photos } from '../src/photos.ts';
import { createWeb } from '../src/web.ts';

const NOW = '2026-12-23T12:00:00.000Z';
const hex = (n: number) => n.toString(16).padStart(32, '0');
const page = (n: number, price: number, km: number, over: Record<string, unknown> = {}) => ({
  url: `https://dubai.dubizzle.com/motors/used-cars/nissan/altima/2026/12/1/example-${n}---${hex(n)}/`,
  year: 2019, km, price, trim: 'SV', specs: 'gcc', fuel: null, ...over,
});
const listing = (id: string, over: Partial<ResaleListing> = {}): ResaleListing => ({
  source: 'dubizzle', id, make: 'NISSAN', model: 'ALTIMA', year: 2019, variant: 'SV', fuel: null, km: 80_000, price: 40_000, priceBefore: null,
  specs: 'gcc', city: 'Dubai', siteStatus: null, url: `https://example.com/${id}`, image: null, ...over,
});
const item = (id: number, over: Partial<RawListItem> = {}): RawListItem => ({
  Id: id, Title: '2019 Nissan Altima', Year: 2019, Odometer: 90_000, Tags: [], CurrentPriceStr: '10,000', Bids: 1, EndDate: '2030-12-20T18:00:00',
  MinIncrement: 100, MainImage: '', ...over,
});

test('the ads of several pages change the values once, a little after the first', async () => {
  const store = openStore(':memory:');
  let refreshed = 0;
  let done = () => {};
  const settled = new Promise<void>((ok) => (done = ok));
  const said: string[] = [];
  const ads = createAds({ store, refresh: () => { refreshed += 1; done(); }, log: (m) => said.push(m), wait: 30, now: () => NOW });
  assert.equal(ads.take([listing('a'), listing('b', { source: 'yallamotor', km: 70_000 })]), 2);
  assert.equal(ads.take([listing('c', { km: 60_000 })]), 1);
  assert.equal(refreshed, 0);
  await settled;
  assert.equal(refreshed, 1);
  assert.match(said.join('\n'), /^ads: 3 read by the extension/);
  // Seen again as they were: nothing to work out again.
  assert.equal(ads.take([listing('a'), listing('c', { km: 60_000 })]), 0);
  assert.equal(ads.take([listing('a', { price: 38_000 })]), 1, 'at another price');
  ads.stop();
  await new Promise((ok) => setTimeout(ok, 60));
  assert.equal(refreshed, 1, 'stopped');
  assert.deepEqual(store.resaleListings().map((l) => [l.source, l.id, l.price, l.seenAt]), [
    ['dubizzle', 'a', 38_000, NOW], ['dubizzle', 'c', 40_000, NOW], ['yallamotor', 'b', 40_000, NOW],
  ]);
  store.close();
});

test('while more ads come, the values are worked out no more often than set', async () => {
  const store = openStore(':memory:');
  const at: number[] = [];
  const ads = createAds({ store, refresh: () => at.push(Date.now()), log: () => {}, wait: 20, apart: 150, now: () => NOW });
  const from = Date.now();
  for (let n = 0; Date.now() - from < 420; n++) {
    ads.take([listing(`p${n}`, { km: 50_000 + n })]);
    await new Promise((ok) => setTimeout(ok, 10));
  }
  ads.stop();
  assert.ok(at[0]! - from >= 15 && at[0]! - from < 100, `the first ones soon: ${at[0]! - from} ms`);
  assert.ok(at.length >= 2 && at.length <= 3, `${at.length} times`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i]! - at[i - 1]! >= 145, `${at[i]! - at[i - 1]!} ms apart`);
  store.close();
});

let id = 0;
/** One beside four cars for sale, sold in a week, unless said otherwise. */
const lot = (make: string, year: number, wants?: string, status = 'open', resale: object = {}, endsAt = '2027-01-17T10:00:00Z') =>
  ({ id: ++id, make, year, status, endsAt, resale: { value: 20_000, comps: [1, 2, 3, 4], ...(wants ? { wants } : {}), ...resale } }) as unknown as SnapshotLot;
const AT = new Date('2027-01-10T10:00:00Z');

test('the models to look at first: those of the most cars to come that wait for ads', () => {
  const lots = [
    lot('Nissan', 2016, 'X Trail'), lot('Nissan', 2016, 'X-Trail'),
    lot('Nissan', 2013, 'Sunny'), lot('Nissan', 2013, 'SUNNY'), lot('Nissan', 2020, 'Sunny'),
    // Two identical cars already, its sale over; and one alone of its model.
    lot('Kia', 2016), lot('Kia', 2016, 'Optima', 'closed'), lot('Kia', 2016, 'Optima'),
  ];
  assert.deepEqual(wantedAds(lots), [
    { make: 'Nissan', model: 'Sunny', from: 2012, to: 2021, cars: 3 },
    { make: 'Nissan', model: 'X Trail', from: 2015, to: 2017, cars: 2 },
  ]);
  assert.equal(wantedAds(lots, 1).length, 1);
  assert.deepEqual(wantedAds([]), []);
});

test('all the pages to open: a model a year at a time, those that serve the most cars first', () => {
  const lots = [
    // 2013 serves the five of 2012 to 2014, then 2020 the one left.
    lot('Nissan', 2012, 'Sunny'), lot('Nissan', 2012, 'Sunny'), lot('Nissan', 2013, 'SUNNY'), lot('Nissan', 2014, 'Sunny'), lot('Nissan', 2014, 'Sunny'), lot('Nissan', 2020, 'Sunny'),
    // No car of 2016 waits: its page serves both.
    lot('Kia', 2015, 'Optima'), lot('Kia', 2017, 'Optima'),
    // A year apart: either page serves both, the latest is taken.
    lot('Honda', 2010, 'Civic'), lot('Honda', 2011, 'Civic'),
    // One car alone of its model counts too; not one that needs no ads, nor one whose sale is over.
    lot('Ford', 2018, 'Edge'), lot('Ford', 2018), lot('Ford', 2018, 'Figo', 'closed'),
  ];
  const { cars, pages, later } = wantedPages(lots, AT);
  assert.equal(cars, 11);
  assert.deepEqual(pages, [], 'all have a value that holds, and are sold in a week');
  assert.deepEqual(later, [
    { make: 'Nissan', model: 'Sunny', year: 2013, cars: 5 },
    { make: 'Kia', model: 'Optima', year: 2016, cars: 2 },
    { make: 'Honda', model: 'Civic', year: 2011, cars: 2 },
    { make: 'Nissan', model: 'Sunny', year: 2020, cars: 1 },
    { make: 'Ford', model: 'Edge', year: 2018, cars: 1 },
  ]);
  assert.equal(later.reduce((n, p) => n + p.cars, 0), cars, 'each car once');
  assert.deepEqual(wantedPages(lots, AT, { most: 2 }).later.length, 2);
  assert.deepEqual(wantedPages([], AT), { cars: 0, pages: [], later: [] });
});

test('the cars with no price at all come first, then those sold today or tomorrow on a weak one; the others apart', () => {
  const none = { value: null, comps: [] };
  const soon = '2027-01-11T14:00:00Z';
  const lots = [
    // Beside four cars, or sold in a week: they may wait.
    lot('Honda', 2012, 'Civic', 'open', {}, soon), lot('Honda', 2020, 'Accord', 'open', { comps: [1] }),
    // Tomorrow, on an average price or beside two cars.
    lot('Ford', 2018, 'Edge', 'open', { average: { price: 1 } }, soon), lot('Ford', 2010, 'Figo', 'open', { comps: [1, 2] }, soon), lot('Ford', 2011, 'Figo'),
    // No price: in a week, then tomorrow.
    lot('Kia', 2015, 'Optima', 'open', none), lot('Kia', 2016, 'Optima', 'open', none), lot('Kia', 2008, 'Rio', 'open', none, soon),
    // Too old for these sites to have many like it, though it is sold tomorrow without a price.
    lot('Nissan', 2006, 'Tiida', 'open', none, soon), lot('Nissan', 2007, 'Tiida', 'open', none),
    // The page of the car with no price serves as many of the others as it can; one more serves those left.
    lot('Nissan', 2015, 'Sunny', 'open', none), lot('Nissan', 2013, 'Sunny'), lot('Nissan', 2013, 'Sunny'), lot('Nissan', 2012, 'Sunny'), lot('Nissan', 2012, 'Sunny'), lot('Nissan', 2012, 'Sunny'),
  ];
  assert.deepEqual(wantedPages(lots, AT), {
    cars: 16,
    pages: [
      { make: 'Kia', model: 'Rio', year: 2008, cars: 1 },
      { make: 'Nissan', model: 'Sunny', year: 2014, cars: 3 },
      { make: 'Kia', model: 'Optima', year: 2016, cars: 2 },
      { make: 'Nissan', model: 'Tiida', year: 2007, cars: 2 },
      { make: 'Ford', model: 'Figo', year: 2010, cars: 2 },
      { make: 'Ford', model: 'Edge', year: 2018, cars: 1 },
    ],
    later: [
      { make: 'Nissan', model: 'Sunny', year: 2012, cars: 3 },
      { make: 'Honda', model: 'Accord', year: 2020, cars: 1 },
      { make: 'Honda', model: 'Civic', year: 2012, cars: 1 },
    ],
  });
  // Tomorrow is the Emirates': it is the 11th there already, four hours before.
  const late = new Date('2027-01-10T21:00:00Z');
  const weak = (endsAt: string) => wantedPages([lot('Kia', 2015, 'Optima', 'open', { comps: [] }, endsAt)], late).pages.length;
  assert.deepEqual([weak('2027-01-12T19:00:00Z'), weak('2027-01-12T20:30:00Z')], [1, 0]);
  const old = wantedPages([lot('Kia', 2006, 'Rio', 'open', none, soon), lot('Ford', 2007, 'Edge', 'open', none)], AT);
  assert.deepEqual([old.pages.map((p) => p.year), old.later.map((p) => p.year)], [[2007], [2006]]);
});

test('the models never seen for sale come last: the run brings ads from its first pages', () => {
  const none = { value: null, comps: [] };
  const lots = [
    lot('Kia', 2015, 'Rare', 'open', none, '2027-01-11T14:00:00Z'), lot('Kia', 2016, 'Rare', 'open', none),
    lot('Ford', 2018, 'Edge', 'open', none), lot('Ford', 2016, 'Figo', 'open', { comps: [1] }, '2027-01-11T14:00:00Z'),
    lot('Honda', 2020, 'Odd'), lot('Honda', 2021, 'Odd'), lot('Honda', 2012, 'Civic'),
  ];
  const names = (l: { model: string }[]) => l.map((p) => p.model);
  const { cars, pages, later } = wantedPages(lots, AT, { seen: (make, model, year) => make !== 'Nissan' && !['Rare', 'Odd'].includes(model) && year > 2000 });
  assert.deepEqual([cars, names(pages), names(later)], [7, ['Edge', 'Figo', 'Rare'], ['Civic', 'Odd']]);
  assert.deepEqual(Object.keys(pages[0]!), ['make', 'model', 'year', 'cars']);
  assert.deepEqual(names(wantedPages(lots, AT).pages), ['Rare', 'Edge', 'Figo'], 'nothing known of it: by need alone');
});

test("the ads of a page are sent by the extension with the access code, and give the sale's cars a price", async () => {
  const store = openStore(':memory:');
  store.applyList([item(700001), item(700002)].map((raw) => ({ core: fromListItem(raw), raw })), NOW);
  for (const id of [700001, 700002]) {
    const detail: RawDetail = { Data: { Id: id, Sections: [{ ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: 'Nissan' }, { Title: 'Model', Value: 'Altima' }] }] } };
    store.saveDetail(id, fromDetail(detail), detail, NOW);
  }
  const feed = createFeed(store, () => null, () => NOW);
  const photos = { spotOf: () => null, get: async () => null } as unknown as Photos;
  let worked = () => {};
  const values = new Promise<void>((ok) => (worked = ok));
  const ads = createAds({ store, refresh: () => { feed.refresh(true); worked(); }, log: () => {}, wait: 10, now: () => NOW });
  const web = createWeb({ key: 'K7QM-2XPF', feed, photos, ads, siteDir: '.', log: () => {}, status: () => ({}) });
  const { port } = await web.listen(0, '127.0.0.1');
  const at = `http://127.0.0.1:${port}/api/`;
  const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
  const send = (body: unknown, headers: Record<string, string> = code) =>
    fetch(`${at}listings`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers } });
  const get = async (path: string, headers: Record<string, string> = code) => {
    const r = await fetch(`${at}${path}`, { headers });
    return { status: r.status, data: (await r.json()) as Record<string, any> };
  };
  try {
    assert.equal((await send({ ads: [page(1, 40_000, 80_000)] }, {})).status, 401);
    assert.equal((await get('wanted', {})).status, 401);
    assert.deepEqual((await get('wanted')).data, {
      wanted: [{ make: 'Nissan', model: 'Altima', from: 2018, to: 2020, cars: 2 }],
      cars: 2,
      pages: [{ make: 'Nissan', model: 'Altima', year: 2019, cars: 2 }],
      later: [],
    });
    for (const bad of ['{', { ads: [] }, { cars: [] }]) assert.equal((await send(bad)).status, 400);
    assert.equal((await send({ ads: ['x'.repeat(61_000)] })).status, 413);

    const res = await send({ ads: [page(1, 40_000, 80_000), page(2, 42_000, 95_000), { url: 'https://example.com/' }] });
    assert.deepEqual([res.status, await res.json()], [200, { taken: 2, fresh: 2 }]);
    await values;
    const { data } = await get('lots');
    const resale = data.lots.map((l: SnapshotLot) => [l.id, l.resale.value, l.resale.notes, l.resale.comps.map((c) => [c.source, c.seen])]);
    // Both 90,000 km: 40,000 for 80,000 km is 39,400, and 42,000 for 95,000 km is 42,315.
    const comps = [['dubizzle', '2026-12-23'], ['dubizzle', '2026-12-23']];
    assert.deepEqual(resale, [[700001, 41_000, ['few'], comps], [700002, 41_000, ['few'], comps]]);
    assert.deepEqual(data.resale.find((s: { name: string }) => s.name === 'dubizzle'), { name: 'dubizzle', listed: 2 });
    assert.deepEqual((await get('wanted')).data, { wanted: [], cars: 0, pages: [], later: [] });
    assert.deepEqual(await (await send({ ads: [page(1, 40_000, 80_000)] })).json(), { taken: 1, fresh: 0 });
  } finally {
    ads.stop();
    await web.close();
    store.close();
  }
});

test('without an access code, a server takes no ads', async () => {
  const store = openStore(':memory:');
  const feed = createFeed(store, () => null, () => NOW);
  const ads = createAds({ store, refresh: () => {}, log: () => {} });
  const web = createWeb({ feed, photos: { get: async () => null } as unknown as Photos, ads, siteDir: '.', log: () => {}, status: () => ({}) });
  const { port } = await web.listen(0, '127.0.0.1');
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/listings`, { method: 'POST', body: JSON.stringify({ ads: [page(1, 40_000, 80_000)] }) });
    assert.equal(r.status, 404);
    assert.equal(store.resaleListings().length, 0);
  } finally {
    await web.close();
    store.close();
  }
});
