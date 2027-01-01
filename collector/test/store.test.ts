import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { AqCar } from '../src/alqaryah.ts';
import type { GcCar } from '../src/gulf.ts';
import type { MhCar } from '../src/marhaba.ts';
import { fromDetail, fromListItem } from '../src/normalize.ts';
import type { LotDetail } from '../src/normalize.ts';
import { openStore } from '../src/store.ts';
import type { Sighting } from '../src/store.ts';
import { resaleDue } from '../src/resale.ts';
import type { Sight } from '../src/sight.ts';
import { detailOf, lightDetail } from '../src/view.ts';
import type { RawDetail, RawListItem } from '../src/types.ts';
import type { AwData, AwListed } from '../src/wataneya.ts';

const item = (id: number, over: Partial<RawListItem> = {}): RawListItem => ({
  Id: id,
  Title: `Car ${id}`,
  Year: 2020,
  Odometer: 50000,
  Tags: [{ TagName: 'GCC specs' }],
  CurrentPriceStr: '10,000',
  Bids: 1,
  EndDate: '2026-12-20T18:00:00',
  MinIncrement: 100,
  ...over,
});
const reading = (...raws: RawListItem[]) => raws.map((raw) => ({ core: fromListItem(raw), raw }));

const T1 = '2026-12-17T08:00:00.000Z';
const T2 = '2026-12-17T08:05:00.000Z';
const AFTER_END = '2026-12-20T15:00:00.000Z';

test('new lots, then changes, then bids', () => {
  const s = openStore(':memory:');
  let r = s.applyList(reading(item(1), item(2)), T1);
  assert.deepEqual(r, { total: 2, added: 2, changed: 0, moved: 0, closed: 0, withdrawn: 0 });
  assert.deepEqual(s.detailsDue(T1, 24, 10), [1, 2]);

  // Lot 1 gets a bid; lot 2 has its odometer corrected by the site.
  r = s.applyList(reading(item(1, { CurrentPriceStr: '10,500', Bids: 2 }), item(2, { Odometer: 5000 })), T2);
  assert.equal(r.moved, 1);
  assert.equal(r.changed, 1);
  const changes = s.db.prepare('SELECT lot_id, field, old, new FROM changes').all();
  assert.deepEqual(JSON.parse(JSON.stringify(changes)), [{ lot_id: 2, field: 'odometer_km', old: '50000', new: '5000' }]);
  assert.equal(s.getLot(1)?.price, 10500);
  s.close();
});

test('a changed description sends the lot back for a new reading of its page', () => {
  const s = openStore(':memory:');
  s.applyList(reading(item(1)), T1);
  const detail = { make: 'Example', model: 'Wagon', trim: null, vin: null, notes: [], options: [], conditions: [], photos: [], fees: { admin: [] } } as unknown as LotDetail;
  s.saveDetail(1, detail, { Data: { Id: 1 } }, T1);
  assert.deepEqual(s.detailsDue(T2, 24, 10), []);
  s.applyList(reading(item(1, { Title: 'Car 1 (salvage)', Tags: [{ TagName: 'Salvage' }] })), T2);
  assert.deepEqual(s.detailsDue(T2, 24, 10), [1]);
  // And a later reading of the page writes down what changed in it.
  const changed = s.saveDetail(1, { ...detail, notes: ['Salvage'] }, { Data: { Id: 1 } }, T2);
  assert.deepEqual(changed, ['notes']);
  s.close();
});

test("the photos of a car to look at, as each house's own are kept", () => {
  const s = openStore(':memory:');
  const many = (house: string, n: number) => Array.from({ length: n }, (_, i) => `https://cdn.example/${house}/${i + 1}.jpg`);
  const numbers = (house: string, id = 1) => s.photosToSee(house, id).map((u) => Number(/(\d+)\.jpg$/.exec(u)![1]));
  for (const house of ['ea', 'mh', 'aw', 'aq', 'gc', 'cp', 'pl']) assert.deepEqual(s.photosToSee(house, 1), [], `${house}: a car that is not known`);

  s.applyList(reading(item(1)), T1);
  assert.deepEqual(numbers('ea'), [], 'its page was not read yet');
  const photos = ['Keys', 'Rear View', 'Full Front View'].map((title, i) => ({ title, url: `https://cdn.example/ea/${i + 1}.jpg` }));
  s.saveDetail(1, { make: 'Example', model: 'Wagon', trim: null, vin: null, notes: [], options: [], conditions: [], photos, fees: { admin: [] } } as unknown as LotDetail, { Data: { Id: 1 } }, T1);
  assert.deepEqual(numbers('ea'), [3, 2]);

  s.saveMhCar({ id: 1, saleId: 1870, saleDay: '2026-12-18', saleTime: '18:45', startBid: null, prebid: null, photos: many('mh', 30) } as unknown as MhCar, null, T1);
  assert.deepEqual(numbers('mh'), [1, 2, 3, 4, 5, 6, 10, 16, 22, 28]);

  const listed = { lot: 1, title: '2020 Example Car', endsAt: '2026-12-21T13:00:00.000Z', photo: 'https://cdn.example/aw/1.jpg' } as unknown as AwListed;
  s.saveAwList([listed], T1, true);
  assert.deepEqual(numbers('aw'), [], 'its own data were not read yet');
  s.saveAwData(1, { photos: many('aw', 3) } as unknown as AwData, T1);
  assert.deepEqual(numbers('aw'), [1, 2, 3]);

  const aq = { lot: 1, year: 2020, make: 'EXAMPLE', model: 'Car', state: [], start: null, prebid: null, sale: { at: '2026-12-23T13:15:00.000Z', place: null, own: true }, photo: 'https://cdn.example/aq/1.jpg' } as unknown as AqCar;
  s.keepAqCars([aq], T1);
  assert.deepEqual(numbers('aq'), [1], 'the one its card shows');
  s.keepAqCars([{ ...aq, views: many('aq', 30) }], T1);
  assert.deepEqual(numbers('aq'), [1, 2, 3, 4, 5, 6, 10, 16, 22, 28], 'those its own page gives');
  s.keepAqCars([{ ...aq, lot: 2, views: [] }], T1);
  assert.deepEqual(numbers('aq', 2), [1], 'its page gave none');

  // A car of Gulf Cars Auction kept before its photos were: its first one.
  s.keepGcSales([{ id: 7001, startsAt: '2027-01-05T13:30:00.000Z', branch: null, total: 2 }], T1);
  const gc = (id: number, over: Partial<GcCar>) => ({ id, lot: `TEST000000${id}`, run: id, photos: 12, photo: 'https://cdn.example/gc/1.jpg', ...over }) as GcCar;
  s.keepGcCars(7001, [gc(1, {}), gc(2, { views: many('gc', 5) })], T1);
  assert.deepEqual([numbers('gc', 1), numbers('gc', 2)], [[1], [1, 2, 3, 4, 5]]);
  s.close();
});

test('what was seen in the photos of each car, and the cars whose answers are still to come, are kept', () => {
  const s = openStore(':memory:');
  const sight: Sight = { photos: 2, sharp: false, seen: ['front'], hits: [{ place: 'front', force: 'light' }], parts: [], airbags: 0, signs: [] };
  const seen: Sighting = { of: ['aaaa1111', 'bbbb2222'], version: 1, sight, doubt: false, tries: 0, at: T1 };
  const nothing: Sighting = { of: [], version: 1, sight: null, doubt: false, tries: 2, at: T2 };
  s.saveSighting('mh-1', { ...seen, doubt: true });
  s.saveSighting('mh-1', seen);
  s.saveSighting('12', nothing);
  assert.deepEqual([...s.sightings()], [['mh-1', seen], ['12', nothing]]);
  assert.deepEqual([...s.sights()], [['mh-1', sight]], 'what the repairs are worked out with');

  const cars = [{ car: 'gc-7100001', of: ['cccc3333'], photos: 1, sharp: false }];
  s.saveSightBatch('batch_2', cars, T2);
  s.saveSightBatch('batch_1', [], T1);
  assert.deepEqual(s.sightBatches(), [{ id: 'batch_1', cars: [], at: T1 }, { id: 'batch_2', cars, at: T2 }]);
  s.dropSightBatch('batch_1');
  assert.deepEqual(s.sightBatches().map((b) => b.id), ['batch_2']);

  assert.equal(s.dropSightings(T2), 1);
  assert.deepEqual([...s.sightings().keys()], ['12']);
  s.close();
});

test('a lot long gone is lightened; back on the list, its page is read again and nothing is told as changed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-light-'));
  const s = openStore(join(dir, 'light.db'));
  try {
    const raw = (id: number) => item(id, { Image: `https://cdn.example/media/front${id}/[w]/[h]/a.jpg` } as Partial<RawListItem>);
    s.applyList(reading(raw(1), raw(2), raw(3), raw(4)), T1);
    const photo = (title: string, media: string) => ({ title, url: `https://cdn.example/media/${media}/[w]/[h]/a.jpg` });
    const page = (id: number) =>
      ({
        make: 'Example', model: 'Wagon', trim: null, vin: null, bodyType: 'SUV', notes: ['USA Imported'], options: ['Brand New'], defects: ['not working'], conditions: ['As is'],
        photos: [photo('Full Front View', `front${id}`), ...Array.from({ length: 30 }, (_, i) => photo('Other', `other${id}x${i}`))],
        fees: { admin: [{ min: 0, max: null, fee: 500, percent: null }], loading: 1, possession: 2, latePerDay: 3 }, terms: 'long '.repeat(2000),
      }) as unknown as LotDetail;
    for (const id of [1, 2]) s.saveDetail(id, page(id), { Data: { Id: id } }, T1);
    // Lot 1 closes, lot 3 closes without its page ever read; 2 and 4 stay.
    s.applyList(reading(raw(2), raw(4)), AFTER_END);
    const heavy = () => s.db.prepare('SELECT id FROM lots WHERE detail_raw IS NOT NULL OR list_raw IS NOT NULL ORDER BY id').all().map((r) => (r as { id: number }).id);
    assert.equal(s.lighten(AFTER_END, lightDetail), 0, 'not before its time');
    const later = '2026-12-24T15:00:00.000Z';
    assert.equal(s.lighten(later, lightDetail, 1), 1, 'as many as asked at a time');
    assert.equal(s.lighten(later, lightDetail), 1);
    assert.equal(s.lighten(later, lightDetail), 0, 'once each');
    assert.deepEqual(heavy(), [2, 4]);
    const light = detailOf(s.getLot(1)!)!;
    // What its result and its repairs are read from stays, with the photo it is shown with.
    assert.deepEqual([light.bodyType, light.notes, light.options, light.defects], ['SUV', ['USA Imported'], ['Brand New'], ['not working']]);
    assert.deepEqual(light.photos.map((p) => p.title), ['Full Front View']);
    assert.deepEqual([light.terms, light.conditions, light.fees.admin], [null, [], []]);
    assert.equal(s.getLot(3)?.detail, null);
    assert.equal(s.getLot(1)?.final_price, 10000, 'its price stays');
    assert.equal(detailOf(s.getLot(2)!)!.photos.length, 31, 'a lot for sale keeps everything');

    // Its room comes back to the database, then to the disk.
    s.compact();
    assert.equal(s.space().free, 0);

    // Lot 1 is for sale again: its page is due at once, and what was cut is not written down as changed by the site.
    s.applyList(reading(raw(1), raw(2), raw(4)), later);
    assert.deepEqual(s.detailsDue(T1, 24, 10).includes(1), true);
    const before = s.db.prepare('SELECT count(*) AS n FROM changes').get() as { n: number };
    assert.deepEqual(s.saveDetail(1, page(1), { Data: { Id: 1 } }, later), []);
    assert.deepEqual(s.db.prepare('SELECT count(*) AS n FROM changes').get(), before);
    assert.equal(detailOf(s.getLot(1)!)!.photos.length, 31);
    assert.deepEqual(heavy(), [1, 2, 4]);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('lots that leave the list: closed after their end, withdrawn before', () => {
  const s = openStore(':memory:');
  const others = [item(4), item(5), item(6)];
  s.applyList(reading(item(1), item(2), item(3, { EndDate: '2026-12-25T18:00:00' }), ...others), T1);
  // Lots 1 and 3 leave; lot 2 is past its end but still listed (a late bid extended it): it stays open.
  const r = s.applyList(reading(item(2), ...others), AFTER_END);
  assert.equal(r.closed, 1);
  assert.equal(r.withdrawn, 1);
  assert.equal(s.getLot(1)?.status, 'closed');
  assert.equal(s.getLot(1)?.final_price, 10000);
  assert.equal(s.getLot(2)?.status, 'open');
  assert.equal(s.getLot(3)?.status, 'withdrawn');
  // Back in the list: open again.
  s.applyList(reading(item(2), item(3, { EndDate: '2026-12-25T18:00:00' }), ...others), AFTER_END);
  assert.equal(s.getLot(3)?.status, 'open');
  s.close();
});

test('a much shorter list settles nothing', () => {
  const s = openStore(':memory:');
  s.applyList(reading(item(1), item(2), item(3), item(4)), T1);
  const r = s.applyList(reading(item(1)), AFTER_END);
  assert.equal(r.closed + r.withdrawn, 0);
  assert.equal(s.getLot(4)?.status, 'open');
  s.close();
});

test('live bids update the lot and are kept, extensions too', () => {
  const s = openStore(':memory:');
  s.applyList(reading(item(1)), T1);
  assert.equal(s.applyBid({ id: 1, price: 11000, bids: 2, endsAt: '2026-12-20T14:03:00.000Z', approved: 0 }, T2), true);
  assert.equal(s.applyBid({ id: 99, price: 500, bids: 1, endsAt: null, approved: null }, T2), false);
  const lot = s.getLot(1);
  assert.equal(lot?.price, 11000);
  assert.equal(lot?.bids, 2);
  assert.equal(lot?.ends_at, '2026-12-20T14:03:00.000Z');
  assert.equal((s.db.prepare('SELECT count(*) AS n FROM bids').get() as { n: number }).n, 1);
  const ext = s.db.prepare(`SELECT field FROM changes WHERE source = 'live'`).all() as { field: string }[];
  assert.deepEqual(ext.map((x) => x.field), ['ends_at']);

  // A list read just before that bid must not bring the old price back.
  const r = s.applyList(reading(item(1, { CurrentPriceStr: '10,000', Bids: 1 })), '2026-12-17T08:06:00.000Z');
  assert.equal(r.moved, 0);
  assert.equal(s.getLot(1)?.price, 11000);
  assert.equal(s.getLot(1)?.ends_at, '2026-12-20T14:03:00.000Z');
  // A newer list wins.
  s.applyList(reading(item(1, { CurrentPriceStr: '11,500', Bids: 3, EndDate: '2026-12-20T18:06:00' })), '2026-12-17T08:07:00.000Z');
  assert.equal(s.getLot(1)?.price, 11500);
  assert.equal(s.getLot(1)?.ends_at, '2026-12-20T14:06:00.000Z');
  s.close();
});

test('kept pages are read again by a better reader, without asking the site or writing changes', () => {
  const s = openStore(':memory:');
  s.applyList(reading(item(1)), T1);
  const page: RawDetail = {
    Data: {
      Id: 1,
      Sections: [
        { ViewTypeId: 1, OptionGroups: [{ Title: 'Defects', Options: [{ Title: 'not working' }] }] },
        { ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: 'Example' }] },
      ],
    },
  };
  // What an older reader made of the page: it did not know the defects.
  const older = { ...fromDetail(page), defects: [] };
  s.saveDetail(1, older, page, T1);
  assert.equal(s.rereadDetails(fromDetail), 1);
  const lot = s.getLot(1);
  assert.deepEqual((JSON.parse(lot?.detail ?? '{}') as LotDetail).defects, ['not working']);
  assert.equal(lot?.make, 'Example');
  assert.equal(lot?.detail_at, T1, 'still read at the same time');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM changes').get()?.n, 0);
  s.close();
});

test('resale listings: new ones, new prices, and those that leave the site', () => {
  const s = openStore(':memory:');
  const listing = (id: string, price: number) => ({
    listing: {
      source: 'cars24' as const, id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km: 90_000, price,
      priceBefore: null, specs: 'gcc' as const, city: 'Dubai', siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null,
    },
    raw: { appointmentId: id },
  });
  let r = s.applyResale('cars24', [listing('a', 150_000), listing('b', 140_000), listing('c', 145_000)], T1);
  assert.deepEqual(r, { total: 3, added: 3, repriced: 0, gone: 0, complete: true });
  // b drops its price; c leaves the site.
  r = s.applyResale('cars24', [listing('a', 150_000), listing('b', 135_000)], T2);
  assert.deepEqual(r, { total: 2, added: 0, repriced: 1, gone: 1, complete: true });
  assert.deepEqual(s.resaleListings().map((l) => [l.id, l.price]), [['a', 150_000], ['b', 135_000]]);
  assert.deepEqual(s.resaleListings('gone').map((l) => l.id), ['c']);
  // Values compare with the listings on the site and with those that left it in the last 180 days.
  assert.deepEqual(s.valueListings(180, new Date(T2)).map((l) => [l.id, l.goneAt ?? null]), [['a', null], ['b', null], ['c', T2]]);
  assert.deepEqual(s.valueListings(180, new Date('2027-07-01T00:00:00Z')).map((l) => l.id), ['a', 'b'], 'gone too long ago');
  const prices = s.db.prepare(`SELECT price FROM resale_prices WHERE id = 'b' ORDER BY at`).all().map((p) => p.price);
  assert.deepEqual(prices, [140_000, 135_000]);
  // A reading with less than half of what we follow (here, an empty one) takes nothing away.
  r = s.applyResale('cars24', [], AFTER_END);
  assert.equal(r.gone, 0);
  assert.equal(s.resaleListings().length, 2);
  s.close();
});

test('resale listings on a site whose pages move: gone once two readings in a row miss them', () => {
  const s = openStore(':memory:');
  const listing = (id: string) => ({
    listing: {
      source: 'carswitch' as const, id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km: 90_000, price: 150_000,
      priceBefore: null, specs: 'gcc' as const, city: 'Dubai', siteStatus: 'published', url: `https://example.com/${id}`, image: null,
    },
    raw: { id },
  });
  const T3 = '2026-12-17T09:00:00.000Z';
  const T4 = '2026-12-17T10:00:00.000Z';
  const read = (ids: string[], at: string, complete = true) => {
    const r = s.applyResale('carswitch', ids.map(listing), at, 2, complete);
    s.logResalePull('carswitch', at, r, 1);
    return r;
  };
  read(['a', 'b', 'c'], T1);
  // b is missed once (it moved between two pages while they were read): still listed.
  assert.equal(read(['a', 'c'], T2).gone, 0);
  assert.equal(read(['a', 'b', 'c'], T3).gone, 0);
  // c is missed twice in a row: it left the site, after it was last seen at T3.
  assert.equal(read(['a', 'b'], T4).gone, 0);
  // A reading that stopped early marks none gone, and does not count: c's second miss comes with the next full reading.
  const r = read(['a', 'b'], '2026-12-17T10:30:00.000Z', false);
  assert.deepEqual([r.gone, r.complete], [0, false]);
  assert.equal(s.db.prepare(`SELECT complete FROM resale_pulls WHERE at = '2026-12-17T10:30:00.000Z'`).get()?.complete, 0);
  assert.equal(read(['a', 'b'], '2026-12-17T11:00:00.000Z').gone, 1);
  assert.deepEqual(s.resaleListings('gone').map((l) => [l.id, l.seenAt]), [['c', T3]]);
  s.close();
});

test('resale listings: a reading that stopped early leaves every listing on the site', () => {
  const s = openStore(':memory:');
  const listing = (id: string) => ({
    listing: {
      source: 'carswitch' as const, id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km: 90_000, price: 150_000,
      priceBefore: null, specs: 'gcc' as const, city: 'Dubai', siteStatus: 'published', url: `https://example.com/${id}`, image: null,
    },
    raw: { id },
  });
  const ids = ['a', 'b', 'c', 'd'];
  const read = (seen: string[], at: string, complete: boolean) => {
    const r = s.applyResale('carswitch', seen.map(listing), at, 2, complete);
    s.logResalePull('carswitch', at, r, 1);
    return r;
  };
  read(ids, T1, true);
  // Two readings in a row stop at the same page: c and d were not reached, not gone.
  assert.equal(read(['a', 'b', 'c'], T2, false).gone, 0);
  assert.equal(read(['a', 'b', 'c'], '2026-12-17T09:00:00.000Z', false).gone, 0);
  assert.equal(s.resaleListings().length, 4);
  // The next full reading misses d once: still listed, since the last full reading saw it.
  assert.equal(read(['a', 'b', 'c'], '2026-12-17T10:00:00.000Z', true).gone, 0);
  assert.equal(read(['a', 'b', 'c'], '2026-12-17T11:00:00.000Z', true).gone, 1);
  s.close();
});

test('resale listings the site marks sold (CarSwitch "delisted") leave the market at once', () => {
  const s = openStore(':memory:');
  const listing = (id: string, siteStatus: string, price = 150_000) => ({
    listing: {
      source: 'carswitch' as const, id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km: 90_000, price,
      priceBefore: null, specs: 'gcc' as const, city: 'Dubai', siteStatus, url: `https://example.com/${id}`, image: null,
    },
    raw: { id },
  });
  const T3 = '2026-12-17T09:00:00.000Z';
  const read = (items: ReturnType<typeof listing>[], at: string) => {
    const r = s.applyResale('carswitch', items, at, 2);
    s.logResalePull('carswitch', at, r, 1);
    return r;
  };
  read([listing('a', 'published'), listing('b', 'published')], T1);
  // a is marked sold (at a lower price, which is not kept); c comes already sold.
  const r = read([listing('a', 'delisted', 140_000), listing('b', 'published'), listing('c', 'delisted')], T2);
  assert.deepEqual([r.added, r.gone], [1, 1]);
  assert.deepEqual(
    s.resaleListings('gone').map((l) => [l.id, l.siteStatus, l.price, l.seenAt, l.goneAt]),
    [['a', 'delisted', 150_000, T1, T2], ['c', 'delisted', 150_000, T2, T2]],
  );
  assert.deepEqual(s.resaleListings().map((l) => l.id), ['b']);
  // Still shown sold at the next reading: gone as it was.
  assert.equal(read([listing('a', 'delisted'), listing('b', 'published'), listing('c', 'delisted')], T3).gone, 0);
  assert.deepEqual(s.resaleListings('gone').map((l) => [l.id, l.goneAt]), [['a', T2], ['c', T2]]);
  s.close();
});

test('resale listings: every status they showed, and the last one before they left', () => {
  const s = openStore(':memory:');
  const listing = (id: string, siteStatus: string) => ({
    listing: {
      source: 'cars24' as const, id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km: 90_000, price: 150_000,
      priceBefore: null, specs: 'gcc' as const, city: 'Dubai', siteStatus, url: `https://example.com/${id}`, image: null,
    },
    raw: { appointmentId: id },
  });
  const T3 = '2026-12-17T09:00:00.000Z';
  const T4 = '2026-12-17T10:00:00.000Z';
  s.applyResale('cars24', [listing('a', 'AVAILABLE'), listing('b', 'AVAILABLE')], T1);
  // a is reserved, then its reservation falls through; b is reserved, then leaves the site.
  s.applyResale('cars24', [listing('a', 'RESERVED'), listing('b', 'RESERVED')], T2);
  s.applyResale('cars24', [listing('a', 'AVAILABLE'), listing('b', 'RESERVED')], T3);
  s.applyResale('cars24', [listing('a', 'AVAILABLE')], T4);
  const history = (id: string) =>
    s.db.prepare('SELECT at, status FROM resale_statuses WHERE id = ? ORDER BY at').all(id).map((r) => [r.at, r.status]);
  assert.deepEqual(history('a'), [[T1, 'AVAILABLE'], [T2, 'RESERVED'], [T3, 'AVAILABLE']]);
  assert.deepEqual(history('b'), [[T1, 'AVAILABLE'], [T2, 'RESERVED']], 'a status is written when it changes only');
  const gone = s.resaleListings('gone');
  assert.deepEqual(gone.map((l) => [l.id, l.siteStatus, l.seenAt, l.goneAt]), [['b', 'RESERVED', T3, T4]], 'reserved, seen at T3, gone at T4');
  s.close();
});

test('resale listings read before their statuses were kept get the status they were last seen with', () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-store-'));
  const path = join(dir, 'store.db');
  try {
    // A listing written as an older collector did: no status kept.
    const s = openStore(path);
    s.db.exec(`INSERT INTO resale (source, id, make, model, site_status, url, first_seen_at, last_seen_at, changed_at)
      VALUES ('cars24', 'x', 'NISSAN', 'PATROL', 'RESERVED', 'https://example.com/x', '${T1}', '${T2}', '${T2}')`);
    s.close();
    // Opening the store writes it down, once.
    for (let i = 0; i < 2; i++) openStore(path).close();
    const again = openStore(path);
    assert.deepEqual(
      again.db.prepare('SELECT id, at, status FROM resale_statuses').all().map((r) => [r.id, r.at, r.status]),
      [['x', T2, 'RESERVED']],
    );
    again.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the Saudi listings of a past trial are dropped when the store opens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-store-'));
  const path = join(dir, 'store.db');
  try {
    const s = openStore(path);
    for (const source of ['carswitch_ksa', 'carswitch']) {
      s.db.exec(`INSERT INTO resale (source, id, make, model, url, first_seen_at, last_seen_at, changed_at)
        VALUES ('${source}', 'x', 'TOYOTA', 'CAMRY', 'https://example.com/x', '${T1}', '${T1}', '${T1}')`);
      s.db.exec(`INSERT INTO resale_prices (source, id, at, price) VALUES ('${source}', 'x', '${T1}', 100000)`);
      s.db.exec(`INSERT INTO resale_statuses (source, id, at, status) VALUES ('${source}', 'x', '${T1}', 'published')`);
      s.db.exec(`INSERT INTO resale_pulls (source, at, total, added, repriced, gone, ms, complete)
        VALUES ('${source}', '${T1}', 1, 1, 0, 0, 1, 1)`);
    }
    s.close();
    const again = openStore(path);
    for (const table of ['resale', 'resale_prices', 'resale_statuses', 'resale_pulls']) {
      const sources = again.db.prepare(`SELECT DISTINCT source FROM ${table}`).all().map((r) => r.source);
      assert.deepEqual(sources, ['carswitch'], table);
    }
    assert.deepEqual(again.resaleListings().map((l) => l.source), ['carswitch']);
    again.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('each resale site is read again on its own schedule, at once after a reading that stopped short', () => {
  const s = openStore(':memory:');
  const pull = (complete: boolean) => ({ total: 1, added: 0, repriced: 0, gone: 0, complete });
  assert.equal(s.lastFullResalePullStart('carswitch'), null);
  // A full reading that ended at 08:05 after five minutes, then one that stopped short.
  s.logResalePull('carswitch', T2, pull(true), 5 * 60_000);
  s.logResalePull('carswitch', '2026-12-17T09:05:00.000Z', pull(false), 5 * 60_000);
  s.logResalePull('cars24', '2026-12-17T10:00:00.000Z', pull(true), 60_000);
  assert.equal(s.lastFullResalePullStart('carswitch'), Date.parse(T1));
  s.close();

  const hour = 3600_000;
  const at = (iso: string) => Date.parse(iso);
  const begun = at(T1);
  // CarSwitch, every four hours: not yet after three, due at the turn that comes a little early.
  assert.equal(resaleDue(begun, 4 * 3600, begun + 3 * hour), false);
  assert.equal(resaleDue(begun, 4 * 3600, begun + 4 * hour - 2 * 60_000), true);
  // Never read in full: due.
  assert.equal(resaleDue(null, 4 * 3600), true);
  // Cars24, every hour.
  assert.equal(resaleDue(begun, 3600, begun + 30 * 60_000), false);
  assert.equal(resaleDue(begun, 3600, begun + hour), true);
});
