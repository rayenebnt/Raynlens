import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexListings } from '../../collector/src/compare.ts';
import { fromDetail, fromListItem } from '../../collector/src/normalize.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawDetail, RawListItem } from '../../collector/src/types.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { createAds, wantedAds } from '../src/ads.ts';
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

test('the models to look at first: those of the most cars to come that wait for ads', () => {
  let id = 0;
  const lot = (make: string, model: string, year: number, over: { resale?: object } & Partial<Omit<SnapshotLot, 'resale'>> = {}) =>
    ({ id: ++id, house: 'ea', make, model, year, km: 120_000, status: 'open', ...over, resale: { none: null, notes: ['closest'], comps: [], ...over.resale } }) as unknown as SnapshotLot;
  const index = indexListings([listing('x', { make: 'NISSAN', model: 'X TRAIL' }), listing('q', { make: 'INFINITI', model: 'QX70' })], null, new Date(NOW));
  const lots = [
    lot('Nissan', 'Sunny', 2013), lot('Nissan', 'Sunny', 2013), lot('Nissan', 'Sunny', 2020),
    // A Rogue is an X-Trail here, from 2014 on; an FX35 a QX70.
    lot('Nissan', 'Rogue', 2016), lot('Nissan', 'X-Trail', 2016), lot('Nissan', 'Rogue', 2010),
    lot('Infiniti', 'FX35', 2012, { resale: { none: 'not_enough', notes: [] } }), lot('Infiniti', 'FX35', 2014, { resale: { notes: ['average'] } }),
    // Without a mileage, a car built within a year is the closest there is; one built three years apart is not.
    lot('Toyota', 'Yaris', 2008, { km: null, resale: { notes: ['closest', 'no_km'], comps: [{ year: 2011 }] } }),
    lot('Toyota', 'Yaris', 2010, { km: null, resale: { notes: ['closest', 'no_km'], comps: [{ year: 2011 }] } }),
    lot('Toyota', 'Yaris', 2014, { km: null, resale: { none: 'not_enough', notes: ['no_km'] } }),
    // Two identical cars already, no price for such a car, its sale over; and one alone of its model.
    lot('Kia', 'Optima', 2016, { resale: { notes: ['few'] } }), lot('Kia', 'Optima', 2016, { resale: { none: 'not_comparable', notes: [] } }),
    lot('Kia', 'Optima', 2016, { status: 'closed' }), lot('Kia', 'Optima', 2016),
  ];
  assert.deepEqual(wantedAds(lots, index), [
    { make: 'Nissan', model: 'Sunny', from: 2012, to: 2021, cars: 3 },
    { make: 'Nissan', model: 'X Trail', from: 2015, to: 2017, cars: 2 },
    { make: 'Infiniti', model: 'QX70', from: 2011, to: 2015, cars: 2 },
    { make: 'Toyota', model: 'Yaris', from: 2007, to: 2015, cars: 2 },
  ]);
  assert.equal(wantedAds(lots, index, 1).length, 1);
  assert.deepEqual(wantedAds([], index), []);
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
    assert.deepEqual((await get('wanted')).data, { wanted: [{ make: 'Nissan', model: 'Altima', from: 2018, to: 2020, cars: 2 }] });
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
    assert.deepEqual((await get('wanted')).data, { wanted: [] });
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
