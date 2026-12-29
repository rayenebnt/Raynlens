import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ResaleListing } from '../src/resale.ts';
import { followedToEnd, indexRecent, pastSales, recentSales, resultOf, withPast, withRecent } from '../src/recent.ts';
import type { LotToMatch } from '../src/recent.ts';
import type { LotRow } from '../src/store.ts';
import type { SnapshotLot } from '../src/view.ts';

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

test('a result is a running car that closed, followed to its end', () => {
  assert.deepEqual(resultOf(lot(1), NOW), { id: 1, year: 2019, km: 120_000, specs: 'gcc', price: 95_000, bids: 7, at: END, is: 'waiting' });
  // Nobody bid: it was not sold, and its price is the one it started at.
  assert.deepEqual(resultOf(lot(1, { bids: 0, price: 1_000, final_price: 1_000 }), NOW), { id: 1, year: 2019, km: 120_000, specs: 'gcc', price: null, start: 1_000, bids: 0, at: END, is: 'unsold' });
  assert.equal(resultOf(lot(1, { status: 'withdrawn', final_price: null }), NOW), null);
  assert.equal(resultOf(lot(1, { last_seen_at: at(-300) }), NOW), null, 'not followed to its end');
  assert.equal(resultOf(lot(1, { flags: '["salvage"]' }), NOW), null, 'a wreck is no running car');
  assert.equal(resultOf(lot(1, { flags: '["accident"]' }), NOW)?.accident, true);
});

test('cars seen at auction: the identical ones (the same model, one year apart at most, the same band of mileage)', () => {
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
  const r = pastSales(patrol(), index, NOW);
  // Two years apart, another model, another band (95,000 km for 110,000) or an unknown mileage: not identical. The same year
  // first, then the closest mileage (5,000 km before 10,000).
  assert.deepEqual(r?.same.map((x) => x.id), [1, 3, 2]);
  assert.equal(r?.all, 3);
  // To make up five, the closest of the model: 15,000 km apart, then the one whose mileage is not known, counted at the usual one for its age.
  assert.deepEqual(r?.near.map((x) => x.id), [7, 6]);
  // A single identical sale is shown too: it is a fact, not a price.
  assert.deepEqual(pastSales(patrol({ year: 2021 }), index, NOW)?.same.map((x) => x.id), [2]);
  // From 200,000 km, one band for all.
  const old = indexRecent([lot(8, { odometer_km: 330_000 }), lot(9, { odometer_km: 205_000 }), lot(10, { odometer_km: 199_000 })], [], NOW);
  const far = pastSales(patrol({ km: 260_000 }), old, NOW);
  assert.deepEqual([far?.same.map((x) => x.id), far?.near.map((x) => x.id)], [[9, 8], [10]]);
});

test('cars seen at auction keep to the specs of the lot when there are enough of them, and show five', () => {
  const closed = [
    ...[1, 2, 3, 4, 5, 9].map((id) => lot(id, { odometer_km: 120_000 + id, specs: 'imported', final_price: 70_000 + id })),
    ...[6, 7, 8].map((id) => lot(id, { odometer_km: 120_000 + id, final_price: 90_000 + id })),
  ];
  // Three days later: none came back, they were most likely sold.
  const later = new Date('2026-12-22T15:00:00.000Z');
  const index = indexRecent(closed, [], later);
  const gcc = pastSales(patrol(), index, later);
  assert.deepEqual([gcc?.all, gcc?.sold, gcc?.unsold, gcc?.low, gcc?.high], [3, 3, 0, 90_006, 90_008]);
  assert.deepEqual(gcc?.near.map((x) => x.id), [1, 2], 'made up with those of the other specs');
  const imported = pastSales(patrol({ specs: 'us' }), index, later);
  assert.equal(imported?.all, 6);
  assert.deepEqual([imported?.same.length, imported?.near.length], [5, 0], 'five shown');
  // Only two GCC lots: all of them count, imported ones too.
  const mixed = pastSales(patrol(), indexRecent([...closed.slice(0, 5), lot(6, { odometer_km: 120_006 }), lot(7, { odometer_km: 120_007 })], [], later), later);
  assert.equal(mixed?.all, 7);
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
    // An ad republished months ago says nothing of its car when it leaves ok.com.
    listing('h', { source: 'okcom', siteStatus: 'republished', posted: '2026-06-01T00:00:00.000Z' }),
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
  assert.equal(pastSales(patrol(), index, NOW), null, 'no auction among them');
});

test('no recent sales for a wreck, an unknown car or mileage, or a model none sold', () => {
  const index = indexRecent([lot(1)], [listing('a')], NOW);
  assert.equal(recentSales(patrol({ comparable: false }), index), null);
  assert.equal(recentSales(patrol({ year: null }), index), null);
  assert.equal(recentSales(patrol({ km: null }), index), null);
  assert.equal(recentSales(patrol({ km: 400 }), index), null, 'a mileage not believable on a 2019 car');
  assert.equal(recentSales(patrol({ model: 'X-TRAIL' }), index), null);
  assert.equal(pastSales(patrol({ comparable: false }), index, NOW), null);
  assert.equal(pastSales(patrol({ year: null }), index, NOW), null);
  assert.equal(pastSales(patrol({ model: 'X-TRAIL' }), index, NOW), null);
  // Without a believable mileage none is identical: the closest of the model are shown.
  for (const km of [null, 400]) {
    const r = pastSales(patrol({ km }), index, NOW);
    assert.deepEqual([r?.same, r?.all, r?.near.map((x) => x.id)], [[], 0, [1]]);
  }
  const patrolView = { id: 999, house: 'ea' as const, make: 'NISSAN', model: 'PATROL', year: 2019, km: 110_000, specs: null };
  assert.equal('recent' in withRecent({ ...patrolView, flags: ['wrong_odometer'], resale: { none: null } } as Parameters<typeof withRecent>[0], index), false, 'a wrong meter');
  assert.equal('recent' in withRecent({ ...patrolView, resale: { none: null } } as Parameters<typeof withRecent>[0], index), true);
  const view = { id: 999, house: 'ea' as const, make: 'NISSAN', model: 'X-TRAIL', year: 2019, km: null, specs: null, resale: { none: null } };
  assert.equal('recent' in withRecent(view as Parameters<typeof withRecent>[0], index), false, 'nothing added when none sold');
  assert.equal('past' in withPast(view as Parameters<typeof withPast>[0], index, null, NOW), false);
  assert.equal(withPast({ ...patrolView, resale: { none: null } } as Parameters<typeof withPast>[0] & { past?: { all: number } }, index, null, NOW).past?.all, 1);
});

test('a Marhaba car is matched under the model the other sites know', () => {
  const index = indexRecent([lot(1, { make: 'KIA', model: 'K5', title: 'KIA K5' })], [], NOW);
  assert.equal(pastSales(patrol({ house: 'mh', make: 'Kia', model: 'K5 GT-Line' }), index, NOW)?.all, 1);
  // Emirates Auction's own lots keep their model: a K5 GT-Line there is not a K5.
  assert.equal(pastSales(patrol({ house: 'ea', make: 'KIA', model: 'K5 GT-LINE' }), index, NOW), null);
});

test('a sale of the same car under another name says that name', () => {
  const index = indexRecent(
    [lot(1, { make: 'NISSAN', model: 'ROGUE', title: 'NISSAN ROGUE', year: 2017 }), lot(2, { make: 'NISSAN', model: 'X-TRAIL', title: 'NISSAN X-TRAIL', year: 2017, odometer_km: 121_000 })],
    [listing('a', { model: 'X-TRAIL', year: 2017 }), listing('b', { source: 'carswitch', model: 'ROGUE', year: 2017 })],
    NOW,
  );
  const rogue = patrol({ id: 99, make: 'Nissan', model: 'Rogue', year: 2017 });
  const r = pastSales(rogue, index, NOW);
  assert.deepEqual(r?.same.map((x) => [x.id, x.model]), [[1, undefined], [2, 'X-Trail']]);
  assert.equal(r?.same.some((x) => 'name' in x || 'label' in x || 'pic' in x), false, 'a sale as it is shown');
  assert.deepEqual(recentSales(rogue, index)?.departures.map((x) => [x.id, x.model]), [['a', 'X-Trail'], ['b', undefined]]);
  assert.equal(recentSales(patrol({ id: 99, make: 'Nissan', model: 'Rogue', year: 2012 }), index), null, 'the first Rogue was another car');
});

test('a closed Emirates Auction lot is not one of the cars like it', () => {
  const index = indexRecent([lot(1), lot(2, { odometer_km: 125_000 })], [], NOW);
  assert.deepEqual(pastSales(patrol({ id: 1 }), index, NOW)?.same.map((x) => x.id), [2]);
  // Another house's number can be the same: its car is another one.
  assert.equal(pastSales(patrol({ id: 1, house: 'mh' }), index, NOW)?.all, 2);
});

test('the usual auction price: the middle of the last bids of identical cars, brought to the lot', () => {
  const closed = [
    // The same year and 10,000 km more: 1.5 % up. A year newer: 12 % down. The lot's own year, 40,000 km less: 6 % down.
    lot(1, { odometer_km: 120_000, final_price: 20_000 }),
    lot(2, { year: 2020, odometer_km: 110_000, final_price: 25_000 }),
    lot(3, { odometer_km: 140_000, final_price: 19_000 }),
  ];
  const index = indexRecent(closed, [], NOW);
  // 20,300 · 22,000 · 19,855: the middle one, to the hundred.
  assert.deepEqual(recentSales(patrol({ short: true }), index, NOW)?.usual, { price: 20_300, count: 3 });
  assert.equal('usual' in (recentSales(patrol(), index, NOW) ?? {}), false, 'only for a lot that lacks identical cars for sale');
  // One identical car is a fact, not a price.
  assert.equal(recentSales(patrol({ short: true }), indexRecent(closed.slice(0, 1), [], NOW), NOW)?.usual, undefined);
  // Two of them: halfway.
  assert.deepEqual(recentSales(patrol({ short: true }), indexRecent(closed.slice(0, 2), [], NOW), NOW)?.usual, { price: 21_200, count: 2 });
});

test('the usual auction price counts a car put back on sale once, and never the lot itself', () => {
  const again = [
    lot(1, { odometer_km: 120_000, final_price: 20_000 }),
    lot(2, { odometer_km: 120_000, final_price: 22_000, ends_at: at(1440), last_seen_at: at(1437), closed_at: at(1444) }),
  ];
  assert.equal(recentSales(patrol({ short: true }), indexRecent(again, [], NOW), NOW)?.usual, undefined, 'one car, twice');
  const other = lot(3, { odometer_km: 100_000, final_price: 20_000 });
  // The car put back on sale stands at its latest price: 22,330 with 19,700.
  assert.deepEqual(recentSales(patrol({ short: true }), indexRecent([...again, other], [], NOW), NOW)?.usual, { price: 21_000, count: 2 });
  // The lot was on sale before, under another number: its own last bid is not a car like it.
  const own = lot(4, { odometer_km: 110_000, final_price: 9_000 });
  assert.deepEqual(recentSales(patrol({ short: true }), indexRecent([own, ...again, other], [], NOW), NOW)?.usual, { price: 21_000, count: 2 });
});

test('no usual auction price from cars of another kind, nor from last bids too far apart', () => {
  const usual = (o: Parameters<typeof patrol>[0], ...closed: LotRow[]) => recentSales(patrol({ short: true, ...o }), indexRecent(closed, [], NOW), NOW)?.usual;
  const gcc = lot(1, { odometer_km: 120_000 });
  const us = [lot(2, { odometer_km: 115_000, specs: 'imported', final_price: 60_000 }), lot(3, { odometer_km: 105_000, specs: 'imported', final_price: 62_000 })];
  assert.equal(usual({}, gcc, us[0]!), undefined, 'an imported car for a GCC one');
  assert.equal(usual({ specs: 'imported' }, gcc, ...us)?.count, 2);
  const hit = [lot(4, { odometer_km: 115_000, flags: '["accident"]' }), lot(5, { odometer_km: 105_000, flags: '["accident"]' })];
  assert.equal(usual({}, gcc, ...hit), undefined, 'cars that had an accident for one that had none');
  assert.equal(usual({ accident: true }, gcc, ...hit)?.count, 2);
  assert.equal(usual({}, lot(6, { odometer_km: 111_000, final_price: 10_000 }), lot(7, { odometer_km: 112_000, final_price: 21_000 })), undefined, 'twice the price');
  // The lot's own bid counts too: at more than twice the lowest, buyers see a better car in it than in the others.
  const two = [lot(8, { odometer_km: 111_000, final_price: 10_000 }), lot(9, { odometer_km: 112_000, final_price: 12_000 })];
  assert.equal(usual({ bid: 19_000 }, ...two)?.count, 2, 'above the usual price, and still like the others');
  assert.equal(usual({ bid: 21_000 }, ...two), undefined);
});

test('a forecast on one or two ads is taken back when cars like the lot went for far less at auction', () => {
  const sold = [lot(1, { odometer_km: 120_000, final_price: 10_000 }), lot(2, { odometer_km: 125_000, final_price: 11_000 }), lot(3, { year: 2020, odometer_km: 105_000, final_price: 12_000 })];
  const index = indexRecent(sold, [], NOW);
  type View = Parameters<typeof withRecent>[0];
  const view = (value: number, ads: number, over: object = {}, car: object = {}): View =>
    ({
      id: 999, house: 'ea', make: 'NISSAN', model: 'PATROL', year: 2019, km: 118_000, specs: 'gcc', flags: [], price: 1_000, repairs: null,
      resale: { value, low: value, high: value, count: ads, conf: 'low', none: null, notes: ['closest'], comps: Array.from({ length: ads }, () => ({})), forecast: { cut: 0.1 }, wants: 'Patrol', ...over },
      ...car,
    }) as unknown as View;
  const kept = (v: View, i = index) => withRecent(v, i, NOW).resale === v.resale;
  const gone = withRecent(view(60_000, 1) as View & { recent?: { usual?: { count: number } } }, index, NOW);
  assert.deepEqual([gone.resale.value, gone.resale.none, gone.resale.outbid, gone.resale.wants, gone.resale.comps], [null, 'not_enough', undefined, 'Patrol', []]);
  assert.equal(gone.recent?.usual?.count, 3, 'what they went for says how high to bid instead');
  assert.deepEqual([kept(view(60_000, 2)), kept(view(38_500, 1))], [false, false]);
  // Values are often twice or three times what buyers bid.
  assert.equal(kept(view(33_000, 1)), true);
  // Three ads or more, identical cars or an average price back a value well enough.
  assert.deepEqual([kept(view(60_000, 3)), kept(view(60_000, 2, { forecast: undefined })), kept(view(60_000, 1, { average: { price: 50_000 } }))], [true, true, true]);
  // One car at auction says nothing, nor do imported ones of a GCC car; and a cheap car's bids say little of its value.
  assert.equal(kept(view(60_000, 1), indexRecent(sold.slice(0, 1), [], NOW)), true);
  assert.equal(kept(view(60_000, 1, {}, { specs: 'imported' })), true);
  assert.equal(kept(view(19_500, 1), indexRecent(sold.map((l) => ({ ...l, final_price: 2_000 })), [], NOW)), true);
});

test('for want of identical cars, the usual auction price comes from the closest of the model', () => {
  const closed = [
    lot(1, { odometer_km: 170_000, final_price: 17_000 }),
    lot(2, { year: 2016, odometer_km: 140_000, final_price: 14_000 }),
    lot(3, { year: 2014, odometer_km: 110_000, final_price: 11_000 }),
    lot(4, { year: 2013, odometer_km: 110_000, final_price: 11_000 }),
  ];
  const usual = (o: Parameters<typeof patrol>[0], ...l: LotRow[]) => recentSales(patrol({ short: true, ...o }), indexRecent(l, [], NOW), NOW)?.usual;
  // At 10 % a year and 2.5 % per 10,000 km: 19,789 (60,000 km more) · 20,720 (three years and 30,000 km) · 18,629 (five years).
  // The last one is six years apart.
  const v = usual({}, ...closed);
  assert.deepEqual([v?.price, v?.count, v?.near?.map((x) => x.id)], [19_800, 3, [1, 2, 3]]);
  assert.equal('name' in (v?.near?.[0] ?? {}), false, 'a sale as it is shown');
  // Two identical ones: only they count.
  const same = [lot(5, { odometer_km: 120_000, final_price: 20_000 }), lot(6, { odometer_km: 130_000, final_price: 20_600 })];
  assert.deepEqual(usual({}, ...closed, ...same), { price: 20_800, count: 2 });
  // Without a mileage, the lot is counted at the usual one for its age, 122,000 km; so is a sale without one: 150,000 km for 2017.
  // 17,000 becomes 19,197 and 14,000 becomes 18,554.
  const noKm = recentSales(patrol({ short: true, km: null }), indexRecent([closed[0]!, lot(7, { year: 2017, odometer_km: null, final_price: 14_000 })], [], NOW), NOW);
  assert.deepEqual([noKm?.usual?.price, noKm?.usual?.near?.map((x) => x.id), noKm?.departures], [18_900, [1, 7], []]);
  assert.equal(recentSales(patrol({ km: null }), indexRecent(closed, [], NOW), NOW), null, 'only for a lot without a value');
  // One car is not enough, and the same year with the same mileage is the lot itself, on sale before.
  assert.equal(usual({}, closed[0]!), undefined);
  assert.equal(usual({}, closed[0]!, lot(8, { odometer_km: 110_000, final_price: 17_000 })), undefined);
  // Without a mileage nothing says so: each lot is a car of its own. 19,197 as above, 17,000 and 16,000 as they are.
  const unread = [lot(8, { odometer_km: null, final_price: 17_000 }), lot(10, { odometer_km: null, final_price: 16_000 })];
  const each = usual({ km: null }, closed[0]!, ...unread);
  assert.deepEqual([each?.price, each?.count, each?.near?.map((x) => x.id)], [17_000, 3, [8, 10, 1]]);
  assert.equal(usual({}, closed[0]!, lot(9, { odometer_km: 175_000, final_price: 36_000 })), undefined, 'twice the price');
});

test('a view gets its usual auction price for want of identical cars for sale only', () => {
  const index = indexRecent([lot(1), lot(2, { odometer_km: 115_000 })], [], NOW);
  const view = { id: 999, house: 'ea' as const, make: 'NISSAN', model: 'PATROL', year: 2019, km: 110_000, specs: null, flags: [], repairs: null };
  const seen = (o: object) => withRecent({ ...view, resale: { none: 'not_enough' }, ...o } as unknown as SnapshotLot, index).recent;
  assert.equal(seen({})?.usual?.count, 2);
  assert.equal(seen({ resale: { none: null } })?.usual, undefined, 'a car with a resale value');
  assert.equal(seen({ repairs: { risks: ['no_start'] } })?.usual, undefined, 'a car that does not start');
  assert.equal(seen({ repairs: { risks: [] } })?.usual?.count, 2);
  assert.equal(seen({ flags: ['accident'] })?.usual, undefined);
  assert.equal(seen({ km: null })?.usual?.count, 2, 'without a mileage');
  const past = (o: object) => withPast({ ...view, resale: { none: null }, ...o } as unknown as SnapshotLot, index, null, NOW).past;
  assert.deepEqual([past({})?.all, past({ flags: ['wrong_odometer'] })?.all, past({ flags: ['wrong_odometer'] })?.near.length], [2, 0, 2], 'a meter said wrong is like no other');
  assert.equal(seen({ flags: ['wrong_odometer'] })?.usual?.near?.length, 2);
  assert.equal(seen({ price: null })?.usual?.count, 2, 'no bid yet');
  assert.equal(seen({ price: 900_000 })?.usual, undefined, 'its bid is already far above what the others reached');
});
