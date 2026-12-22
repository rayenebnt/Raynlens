import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ResaleListing } from '../src/resale.ts';
import { followedToEnd, indexRecent, recentSales, resultOf, withRecent } from '../src/recent.ts';
import type { LotToMatch } from '../src/recent.ts';
import type { LotRow } from '../src/store.ts';

const END = '2026-12-19T14:00:00.000Z';
const at = (min: number, from = END) => new Date(Date.parse(from) + min * 60_000).toISOString();
const NOW = new Date('2026-12-20T00:00:00.000Z');

/** An Emirates Auction lot that closed at END, seen 3 minutes before and found closed 4 minutes after. */
const lot = (id: number, o: Partial<LotRow> = {}): LotRow => ({
  id,
  status: 'closed',
  title: 'NISSAN PATROL',
  year: 2019,
  make: 'NISSAN',
  model: 'PATROL',
  trim: null,
  vin: null,
  odometer_km: 120_000,
  specs: 'gcc',
  flags: '[]',
  price: 95_000,
  bids: 7,
  min_increment: 500,
  ends_at: END,
  approved: null,
  url: `https://example.com/${id}`,
  image: null,
  detail: null,
  first_seen_at: '2026-12-16T00:00:00.000Z',
  last_seen_at: at(-3),
  changed_at: at(4),
  detail_at: null,
  last_bid_at: null,
  closed_at: at(4),
  final_price: 95_000,
  ...o,
});

const listing = (id: string, o: Partial<ResaleListing> = {}): ResaleListing => ({
  source: 'cars24',
  id,
  make: 'NISSAN',
  model: 'PATROL',
  year: 2019,
  variant: 'LE • 5.6 L',
  fuel: null,
  km: 100_000,
  price: 150_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/${id}`,
  image: null,
  goneAt: '2026-12-18T19:00:00.000Z',
  seenAt: '2026-12-17T13:00:00.000Z',
  ...o,
});

const patrol = (o: Partial<LotToMatch> = {}): LotToMatch => ({
  id: 999,
  house: 'ea',
  make: 'NISSAN',
  model: 'PATROL',
  year: 2019,
  km: 110_000,
  specs: 'gcc',
  comparable: true,
  ...o,
});

test('a lot is followed to its end when it was seen just before it and found closed just after', () => {
  assert.equal(followedToEnd(lot(1)), true);
  // A bid on the live channel two minutes before the end counts as seeing it.
  assert.equal(followedToEnd(lot(1, { last_seen_at: at(-60), last_bid_at: at(-2) })), true);
  // Last seen a day before its end: bids may have come since.
  assert.equal(followedToEnd(lot(1, { last_seen_at: at(-24 * 60) })), false);
  // Found closed a day after: the collector was not running at the end.
  assert.equal(followedToEnd(lot(1, { closed_at: at(28 * 60) })), false);
});

test('a result is a running car closed with a bid and followed to its end', () => {
  assert.deepEqual(resultOf(lot(1)), { id: 1, year: 2019, km: 120_000, specs: 'gcc', price: 95_000, bids: 7, at: END });
  assert.equal(resultOf(lot(1, { bids: 0 })), null, 'no bid: nothing sold');
  assert.equal(resultOf(lot(1, { status: 'withdrawn', final_price: null })), null);
  assert.equal(resultOf(lot(1, { last_seen_at: at(-300) })), null, 'not followed to its end');
  assert.equal(resultOf(lot(1, { flags: '["salvage"]' })), null, 'a wreck is no running car');
  assert.equal(resultOf(lot(1, { flags: '["accident"]' }))?.accident, true);
});

test('recent sales: identical cars only (the same model, one year apart at most, the same band of mileage)', () => {
  const closed = [
    lot(1, { year: 2019, odometer_km: 140_000, final_price: 90_000 }),
    lot(2, { year: 2020, odometer_km: 100_000, final_price: 105_000 }),
    lot(3, { year: 2018, odometer_km: 115_000, final_price: 85_000 }),
    lot(4, { year: 2017, final_price: 60_000 }),
    lot(5, { model: 'SUNNY', final_price: 20_000 }),
    lot(6, { odometer_km: 95_000, final_price: 110_000 }),
    lot(7, { odometer_km: null, final_price: 100_000 }),
  ];
  const index = indexRecent(closed, [], NOW);
  assert.deepEqual(index.totals, { results: 7, departures: 0, reserved: 0, sold: 0 });
  const r = recentSales(patrol(), index, NOW);
  // Two years apart, another model, another band (95,000 km for 110,000) or an unknown mileage: left out. The same year
  // first, then the closest mileage (5,000 km before 10,000).
  assert.deepEqual(r?.results.map((x) => x.id), [1, 3, 2]);
  assert.equal(r?.resultsAll, 3);
  assert.equal(r?.low, 85_000);
  assert.equal(r?.high, 105_000);
  // A single identical sale is shown too: it is a fact, not a price.
  assert.deepEqual(recentSales(patrol({ year: 2021 }), index, NOW)?.results.map((x) => x.id), [2]);
  // From 200,000 km, one band for all.
  const old = indexRecent([lot(8, { odometer_km: 330_000 }), lot(9, { odometer_km: 205_000 }), lot(10, { odometer_km: 199_000 })], [], NOW);
  assert.deepEqual(recentSales(patrol({ km: 260_000 }), old, NOW)?.results.map((x) => x.id), [9, 8]);
});

test('recent sales keep to the specs of the lot when there are enough of them, and show four', () => {
  const closed = [
    ...[1, 2, 3, 4, 5].map((id) => lot(id, { specs: 'imported', final_price: 70_000 + id })),
    ...[6, 7, 8].map((id) => lot(id, { final_price: 90_000 + id })),
  ];
  const index = indexRecent(closed, [], NOW);
  const gcc = recentSales(patrol(), index);
  assert.equal(gcc?.resultsAll, 3);
  assert.equal(gcc?.low, 90_006);
  const imported = recentSales(patrol({ specs: 'us' }), index);
  assert.equal(imported?.resultsAll, 5);
  assert.equal(imported?.results.length, 4, 'four shown');
  // Only two GCC lots: all of them count, imported ones too.
  const mixed = recentSales(patrol(), indexRecent([...closed.slice(0, 5), lot(6), lot(7)], [], NOW));
  assert.equal(mixed?.resultsAll, 7);
});

test('recent sales: resale listings that left the site, the reserved and sold ones counted apart', () => {
  const listings = [
    listing('a', { siteStatus: 'RESERVED', price: 155_000 }),
    listing('b', { km: 140_000 }),
    listing('c', { goneAt: undefined }),
    listing('d', { goneAt: '2026-01-01T00:00:00.000Z' }),
    listing('e', { km: 160_000 }),
    // CarSwitch marks a sold car "delisted"; the same word on Cars24 would mean nothing.
    listing('f', { source: 'carswitch', siteStatus: 'delisted', km: 120_000, price: 148_000 }),
    listing('g', { siteStatus: 'delisted', km: 130_000 }),
  ];
  const index = indexRecent([], listings, NOW);
  assert.deepEqual(index.totals, { results: 0, departures: 5, reserved: 1, sold: 1 });
  const r = recentSales(patrol(), index);
  assert.deepEqual(r?.departures.map((x) => [x.id, x.reserved ?? false, x.sold ?? false, x.price, x.seen, x.gone]), [
    ['a', true, false, 155_000, '2026-12-17T13:00:00.000Z', '2026-12-18T19:00:00.000Z'],
    ['f', false, true, 148_000, '2026-12-17T13:00:00.000Z', '2026-12-18T19:00:00.000Z'],
    ['g', false, false, 150_000, '2026-12-17T13:00:00.000Z', '2026-12-18T19:00:00.000Z'],
    ['b', false, false, 150_000, '2026-12-17T13:00:00.000Z', '2026-12-18T19:00:00.000Z'],
  ]);
  assert.equal(r?.departuresAll, 4);
  assert.equal(r?.reservedAll, 1);
  assert.equal(r?.soldAll, 1);
  assert.equal(r?.resultsAll, 0);
  assert.equal(r?.low, null);
});

test('no recent sales for a wreck, an unknown car or mileage, or a model none sold', () => {
  const index = indexRecent([lot(1)], [listing('a')], NOW);
  assert.equal(recentSales(patrol({ comparable: false }), index), null);
  assert.equal(recentSales(patrol({ year: null }), index), null);
  assert.equal(recentSales(patrol({ km: null }), index), null);
  assert.equal(recentSales(patrol({ km: 400 }), index), null, 'a mileage not believable on a 2019 car');
  assert.equal(recentSales(patrol({ model: 'X-TRAIL' }), index), null);
  const patrolView = { id: 999, house: 'ea' as const, make: 'NISSAN', model: 'PATROL', year: 2019, km: 110_000, specs: null };
  assert.equal('recent' in withRecent({ ...patrolView, resale: { none: 'no_km' } } as Parameters<typeof withRecent>[0], index), false, 'a wrong meter');
  assert.equal('recent' in withRecent({ ...patrolView, resale: { none: null } } as Parameters<typeof withRecent>[0], index), true);
  const view = { id: 999, house: 'ea' as const, make: 'NISSAN', model: 'X-TRAIL', year: 2019, km: null, specs: null, resale: { none: null } };
  assert.equal('recent' in withRecent(view as Parameters<typeof withRecent>[0], index), false, 'nothing added when none sold');
});

test('a Marhaba car is matched under the model the other sites know', () => {
  const index = indexRecent([lot(1, { make: 'KIA', model: 'K5', title: 'KIA K5' })], [], NOW);
  assert.equal(recentSales(patrol({ house: 'mh', make: 'Kia', model: 'K5 GT-Line' }), index)?.resultsAll, 1);
  // Emirates Auction's own lots keep their model: a K5 GT-Line there is not a K5.
  assert.equal(recentSales(patrol({ house: 'ea', make: 'KIA', model: 'K5 GT-LINE' }), index), null);
});

test('a sale of the same car under another name says that name', () => {
  const index = indexRecent(
    [lot(1, { make: 'NISSAN', model: 'ROGUE', title: 'NISSAN ROGUE', year: 2017 }), lot(2, { make: 'NISSAN', model: 'X-TRAIL', title: 'NISSAN X-TRAIL', year: 2017 })],
    [listing('a', { model: 'X-TRAIL', year: 2017 }), listing('b', { source: 'carswitch', model: 'ROGUE', year: 2017 })],
    NOW,
  );
  const r = recentSales(patrol({ id: 99, make: 'Nissan', model: 'Rogue', year: 2017 }), index);
  assert.deepEqual(r?.results.map((x) => [x.id, x.model]), [[1, undefined], [2, 'X-Trail']]);
  assert.deepEqual(r?.departures.map((x) => [x.id, x.model]), [['a', 'X-Trail'], ['b', undefined]]);
  assert.equal(recentSales(patrol({ id: 99, make: 'Nissan', model: 'Rogue', year: 2012 }), index), null, 'the first Rogue was another car');
});

test('a closed Emirates Auction lot is not one of its own recent sales', () => {
  const index = indexRecent([lot(1), lot(2)], [], NOW);
  assert.deepEqual(recentSales(patrol({ id: 1 }), index)?.results.map((x) => x.id), [2]);
  // Another house's number can be the same: its car is another one.
  assert.equal(recentSales(patrol({ id: 1, house: 'mh' }), index)?.resultsAll, 2);
});
