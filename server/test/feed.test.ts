import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AqCar } from '../../collector/src/alqaryah.ts';
import { fromDetail, fromListItem } from '../../collector/src/normalize.ts';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { MH_PLAN } from '../../collector/src/mhweek.ts';
import { PL_FEE, type PlCar } from '../../collector/src/plc.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import type { Sight } from '../../collector/src/sight.ts';
import { TYPICAL_MIN } from '../../collector/src/repairs.ts';
import type { AwListed } from '../../collector/src/wataneya.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawDetail, RawListItem } from '../../collector/src/types.ts';
import { lightOf } from '../../prototype/src/lib/light.ts';
import { createFeed } from '../src/feed.ts';
import type { FeedEvent } from '../src/feed.ts';

const item = (id: number, over: Partial<RawListItem> = {}): RawListItem => ({
  Id: id,
  Title: `2020 Example Car ${id}`,
  Year: 2020,
  Odometer: 50000,
  Tags: [{ TagName: 'GCC specs' }],
  CurrentPriceStr: '10,000',
  Bids: 1,
  EndDate: '2026-12-20T18:00:00',
  MinIncrement: 100,
  MainImage: `https://cdn.example/${id}/[w]x[h].jpg`,
  ...over,
});
const reading = (...raws: RawListItem[]) => raws.map((raw) => ({ core: fromListItem(raw), raw }));

const T1 = '2026-12-17T08:00:00.000Z';
const AFTER_END = '2026-12-20T15:00:00.000Z';

/** A store with six car lots and a truck, and a feed over it whose clock the test moves. */
function setup() {
  const store = openStore(':memory:');
  store.applyList(reading(item(1), item(2), item(3), item(4), item(5), item(6), item(7, { Title: '2015 Hino Truck' })), T1);
  let at = T1;
  const feed = createFeed(store, (row) => (row.image ? { sheet: `photos/lot/${row.id}.jpg`, x: 0, y: 0 } : null), () => at);
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  return { store, feed, events, setNow: (t: string) => (at = t) };
}

test('the first reading tells nothing; a bid goes out, and the next reading of the list adds nothing', () => {
  const { store, feed, events } = setup();
  const snap = feed.snapshot();
  assert.equal(snap.lots.length, 6, 'the truck is left out');
  assert.equal(snap.auction.open, 7);
  assert.deepEqual(snap.photoSheets, { width: 320, height: 180, photoWidth: 320, photoHeight: 180 });
  assert.equal(snap.lots[0]?.photo?.sheet, 'photos/lot/1.jpg');
  assert.equal(snap.live?.seq, 0);
  assert.equal(events.length, 0);

  const bid = { id: 2, price: 11_500, bids: 3, endsAt: '2026-12-20T14:03:00.000Z', approved: null };
  store.applyBid(bid, T1);
  feed.bid(bid);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0]?.change, { type: 'bid', id: 2, price: 11_500, bids: 3, endsAt: '2026-12-20T14:03:00.000Z' });
  assert.equal(feed.snapshot().lots.find((l) => l.id === 2)?.price, 11_500);

  // The same bid again, or a bid on a lot the sale does not show, says nothing.
  feed.bid(bid);
  feed.bid({ ...bid, id: 7 });
  feed.bid({ ...bid, id: 99 });
  assert.equal(events.length, 1);

  // The list then shows the same bid: no change to tell.
  store.applyList(
    reading(item(1), item(2, { CurrentPriceStr: '11,500', Bids: 3, EndDate: '2026-12-20T18:03:00' }), item(3), item(4), item(5), item(6), item(7, { Title: '2015 Hino Truck' })),
    T1,
  );
  feed.refresh();
  assert.equal(events.length, 1);
});

test('average prices by model just read: the cars that lack identical cars get a value', () => {
  const { store, feed, events } = setup();
  store.applyList(reading(item(1, { Year: 2019, Odometer: 120_000 }), item(2), item(3), item(4), item(5), item(6)), T1);
  const page: RawDetail = {
    Data: { Id: 1, Sections: [{ ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: 'Nissan' }, { Title: 'Model', Value: 'Patrol' }] }] },
  };
  store.saveDetail(1, fromDetail(page), page, T1);
  feed.refresh();
  events.length = 0;
  const value = () => feed.snapshot().lots.find((l) => l.id === 1)!.resale;
  assert.equal(value().none, 'not_enough');
  store.setMeta('average_prices', JSON.stringify({ day: '2026-11-20', prices: [{ make: 'nissan', model: 'patrol', year: 2019, price: 100_000, cars: 8 }] }));
  feed.refresh();
  assert.equal(value().none, 'not_enough', 'read only when the collector says so');
  feed.refresh(true);
  assert.deepEqual([value().value, value().conf, value().average?.price], [100_000, 'low', 100_000]);
  assert.deepEqual(events.map((e) => e.change.type), ['lots'], 'and the car goes out again');
});

test('a reading of the list: new and changed lots, a lot closed, a lot withdrawn', () => {
  const { store, feed, events, setNow } = setup();
  const later = { EndDate: '2026-12-25T18:00:00' };
  const truck = item(7, { Title: '2015 Hino Truck' });
  // Lot 4's sale is pushed back to the 25th.
  store.applyList(reading(item(1), item(2), item(3), item(4, later), item(5), item(6), truck), T1);
  feed.refresh();
  events.length = 0;
  // After the 20th's sale: lot 1 is renamed, lot 8 appears, lots 3 and 4 leave the list, 3 after its end, 4 before its own.
  setNow(AFTER_END);
  store.applyList(
    reading(item(1, { ...later, Title: '2020 Example Car 1 (accident)' }), item(2, later), item(5, later), item(6, later), item(8, later), truck),
    AFTER_END,
  );
  feed.refresh();
  assert.equal(events.length, 1);
  const change = events[0]?.change;
  assert.equal(change?.type, 'lots');
  if (change?.type !== 'lots') return;
  const byId = new Map(change.lots.map((l) => [l.id, l]));
  assert.equal(byId.get(1)?.title, '2020 Example Car 1 (accident)');
  assert.ok(byId.has(8), 'the new lot');
  assert.equal(byId.get(3)?.status, 'closed', 'a closed lot stays, marked closed');
  assert.equal(byId.get(3)?.price, 10_000, 'at its last price');
  assert.ok(!byId.has(4));
  assert.deepEqual(change.drop, [4], 'the withdrawn lot leaves the sale');
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.status, 'closed');
  assert.equal(feed.snapshot().auction.cars, 5, 'open: 1, 2, 5, 6 and 8');
});

test('closed lots leave the sale two days after closing', () => {
  const { store, feed, events, setNow } = setup();
  setNow(AFTER_END);
  store.applyList(reading(item(1, { EndDate: '2026-12-22T18:00:00' }), item(2, { EndDate: '2026-12-22T18:00:00' }), item(4), item(5), item(6)), AFTER_END);
  feed.refresh();
  assert.equal(feed.snapshot().lots.find((l) => l.id === 3)?.status, 'closed');
  events.length = 0;
  setNow('2026-12-22T16:00:00.000Z');
  feed.refresh();
  const change = events[0]?.change;
  assert.equal(change?.type, 'lots');
  if (change?.type === 'lots') assert.deepEqual(change.drop, [3]);
  assert.equal(feed.snapshot().lots.some((l) => l.id === 3), false);
});

test('lot pages read one by one go out together', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { store, feed, events } = setup();
  const detail = (make: string) =>
    ({ make, model: 'Wagon', trim: null, vin: null, notes: [], options: [], defects: [], conditions: [], photos: [], fees: { admin: [] } }) as never;
  store.saveDetail(1, detail('Example'), { Data: { Id: 1 } } as never, T1);
  feed.touch(1);
  store.saveDetail(2, detail('Example'), { Data: { Id: 2 } } as never, T1);
  feed.touch(2);
  assert.equal(events.length, 0);
  t.mock.timers.tick(1_500);
  assert.equal(events.length, 1);
  const change = events[0]?.change;
  assert.equal(change?.type, 'lots');
  if (change?.type === 'lots') assert.deepEqual(change.lots.map((l) => [l.id, l.make]), [[1, 'Example'], [2, 'Example']]);
  feed.stop();
});

test('once stopped, a page read late reads nothing more: the store may be closed', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { store, feed, events } = setup();
  feed.touch(1);
  feed.stop();
  feed.touch(2);
  store.close();
  t.mock.timers.tick(5_000);
  assert.equal(events.length, 0);
});

test('a follower catches up from its cursor, or is told to read everything again', () => {
  const { store, feed, events } = setup();
  const start = feed.cursor;
  assert.deepEqual(feed.after(start), []);
  for (const price of [10_100, 10_200, 10_300]) {
    const b = { id: 1, price, bids: null, endsAt: null, approved: null };
    store.applyBid(b, T1);
    feed.bid(b);
  }
  assert.equal(events.length, 3);
  assert.deepEqual(feed.after(start)?.map((e) => e.seq), [1, 2, 3]);
  assert.deepEqual(feed.after(events[1]!.id)?.map((e) => e.seq), [3]);
  assert.equal(feed.after('zzz.1'), null, 'another run of the server');
  assert.equal(feed.after(`${start.split('.')[0]}.99`), null, 'a change this run never made');
  assert.equal(feed.after('nonsense'), null);
});

test('the changes kept are the last ones, by the cars they hold; none from before all is to be read again', () => {
  const { store, feed, events } = setup();
  const many = (bids: number, n = 150) => {
    store.applyList(reading(...Array.from({ length: n }, (_, i) => item(1000 + i, { Bids: bids }))), T1);
    feed.refresh();
  };
  const bid = (price: number) => feed.bid({ id: 1000, price, bids: null, endsAt: null, approved: null });
  many(1);
  for (let n = 2; n <= 5; n++) many(n);
  assert.deepEqual(events.slice(-4).map((e) => (e.change.type === 'lots' ? e.change.lots.length : e.change.type)), [150, 150, 150, 150]);
  // 3 × 150 cars are kept, the fourth reading before them is not.
  const [a, b] = events.slice(-4).map((e) => e.id);
  assert.deepEqual([feed.after(a!)?.length, feed.after(`${a!.split('.')[0]}.${events.at(-4)!.seq - 1}`)], [3, null]);
  // The bids count for little: with these, the first of the three goes.
  for (let k = 1; k <= 500; k++) bid(10_000 + 100 * k);
  assert.equal(feed.after(a!)?.length, 503);
  bid(90_000);
  assert.deepEqual([feed.after(a!), feed.after(b!)?.length], [null, 503]);
  // Two hundred and more at once: whoever was behind reads them all.
  const before = feed.cursor;
  many(6, 250);
  assert.equal(events.at(-1)!.change.type, 'reload');
  bid(95_000);
  assert.deepEqual([feed.after(before), feed.after(events.at(-2)!.id)?.length], [null, 1]);
});

test('too many lots at once: followers read everything again', () => {
  const { store, feed, events } = setup();
  const many = Array.from({ length: 220 }, (_, i) => item(100 + i));
  store.applyList(reading(item(1), item(2), item(3), item(4), item(5), item(6), item(7, { Title: '2015 Hino Truck' }), ...many), T1);
  feed.refresh();
  assert.deepEqual(events.map((e) => e.change.type), ['reload']);
  assert.equal(feed.snapshot().lots.length, 226);
});

test('Marhaba cars are in the sale beside the lots, with their live sale, and leave it once sold', () => {
  const store = openStore(':memory:');
  store.applyList(reading(item(1)), T1);
  store.saveMhSale(
    { id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: 'Sharjah Al Sajaa Branch', total: 154, runs: { '1': { run: 3, yard: 'Saja auction yard' } } },
    T1,
  );
  const car: MhCar = {
    id: 1,
    permalink: '2016-nissan-rogue-1',
    url: 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-1',
    lot: '98884605',
    saleId: 1874,
    saleDay: '2026-12-18',
    saleTime: '18:45',
    year: 2016,
    make: 'NISSAN',
    model: 'ROGUE',
    engine: '2.5L',
    gearbox: 'Automatic',
    fuel: 'PETROL',
    drive: 'AWD',
    body: 'SUV',
    cylinders: '4',
    color: 'WHITE',
    interior: 'BLACK',
    odometer: 50_000,
    unit: 'mi',
    spec: 'AMERICAN',
    damage: ['Front End'],
    tags: ['RUN & DRIVE'],
    keys: true,
    testDrive: false,
    warranty: false,
    startBid: 12_000,
    step: 500,
    prebid: 0,
    buyerFee: false,
    status: 'Listed-Ready',
    sold: false,
    type: 1,
    photos: ['https://api.marhabaauctions.com/a.jpg'],
  };
  store.saveMhCar(car, null, T1);
  let at = T1;
  const feed = createFeed(store, () => null, () => at, (c) => ({ sheet: `photos/lot/mh-${c.id}.jpg`, x: 0, y: 0 }));
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));

  const snap = feed.snapshot();
  assert.deepEqual(
    snap.lots.map((l) => [l.house, l.id]),
    [
      ['mh', 1],
      ['ea', 1],
    ],
    'the same number at two houses: two cars, the sooner sale first',
  );
  const mh = snap.lots[0];
  assert.equal(mh?.title, '2016 Nissan Rogue');
  assert.equal(mh?.endsAt, '2026-12-18T14:45:00.000Z');
  assert.equal(mh?.km, 80_467, 'miles in kilometres');
  assert.equal(mh?.specs, 'us');
  assert.deepEqual(mh?.sale, { id: 1874, at: '2026-12-18T14:45:00.000Z', endsAt: null, branch: 'Sharjah Al Sajaa Branch', run: 3, cars: 154, start: 12_000, prebid: null });
  assert.equal(mh?.repairs?.basis, 'damage');
  assert.equal(mh?.photo?.sheet, 'photos/lot/mh-1.jpg');
  assert.equal(snap.marhaba?.cars, 1);
  assert.deepEqual(snap.marhaba?.sales.map((s) => [s.id, s.cars, s.shown]), [[1874, 154, 1]]);

  // A bid on Emirates Auction's lot 1 moves that lot only.
  const bid = { id: 1, price: 11_500, bids: 3, endsAt: null, approved: null };
  store.applyBid(bid, T1);
  feed.bid(bid);
  assert.equal(feed.snapshot().lots.find((l) => l.house === 'mh')?.price, 12_000);

  // Sold: the car leaves the sale.
  store.saveMhCar({ ...car, sold: true }, null, '2026-12-18T20:00:00.000Z');
  at = '2026-12-18T20:00:00.000Z';
  feed.refresh();
  const change = events.at(-1)?.change;
  assert.equal(change?.type, 'lots');
  if (change?.type === 'lots') assert.deepEqual(change.drop, ['mh-1']);
  assert.deepEqual(
    feed.snapshot().lots.map((l) => l.house),
    ['ea'],
  );
  store.close();
});

test('Al Wataneya vehicles are in the sale with their highest bid, as aw-<lot>, closed after their close, then dropped', () => {
  const store = openStore(':memory:');
  const listed: AwListed = {
    lot: 111559,
    objectId: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
    auctionId: '6fa459ea-ee8a-4ca4-894e-db77e160355e',
    upcoming: false,
    title: '2017 Toyota Corolla',
    make: 'Toyota',
    model: 'Corolla',
    year: 2017,
    km: 142_718,
    yard: 'Mussafah Yard',
    endsAt: '2026-12-21T13:00:00.000Z',
    startsAt: '2026-12-16T01:41:47.000Z',
    minBid: null,
    highBid: null,
    bids: 0,
    photo: 'https://prod-hcltx.et.ae/dx/api/dam/v1/collections/1/items/2/renditions/3?binary=true',
  };
  store.saveAwList([listed], T1, true);
  let at = T1;
  const feed = createFeed(store, () => null, () => at, undefined, (c) => ({ sheet: `photos/lot/aw-${c.listed.lot}.jpg`, x: 0, y: 0 }));
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));

  const snap = feed.snapshot();
  const aw = snap.lots.find((l) => l.house === 'aw');
  assert.equal(aw?.id, 111559);
  assert.deepEqual([aw?.price, aw?.tender?.bidAt], [null, null], 'no bid read yet');
  assert.equal(aw?.status, 'open');
  assert.equal(aw?.city, 'abudhabi');
  assert.equal(aw?.photo?.sheet, 'photos/lot/aw-111559.jpg');
  assert.deepEqual(snap.wataneya?.closes, [{ at: '2026-12-21T13:00:00.000Z', cars: 1 }]);
  assert.equal(snap.wataneya?.open, 1);

  // Its list shows a bid: its highest, the amount only, and when it was read.
  store.saveAwList([{ ...listed, highBid: 7500, bids: 3 }], '2026-12-21T12:00:00.000Z', true);
  at = '2026-12-21T12:00:00.000Z';
  feed.refresh();
  const bid = feed.snapshot().lots.find((l) => l.house === 'aw');
  assert.deepEqual([bid?.price, bid?.bids, bid?.tender?.bidAt], [7500, 3, '2026-12-21T12:00:00.000Z']);

  // Its offers closed, and the next complete reading no longer lists it: closed, with the day it left.
  store.saveAwList([], '2026-12-21T15:00:00.000Z', true);
  at = '2026-12-21T15:00:00.000Z';
  feed.refresh();
  const closed = events.at(-1)?.change;
  assert.equal(closed?.type, 'lots');
  if (closed?.type === 'lots') {
    assert.equal(closed.lots[0]?.status, 'closed');
    assert.equal(closed.lots[0]?.tender?.left, '2026-12-21T15:00:00.000Z');
  }
  assert.deepEqual(feed.snapshot().wataneya?.closes, []);

  // A month after its close it leaves the sale, by its key.
  at = '2027-01-21T15:00:00.000Z';
  feed.refresh();
  const gone = events.at(-1)?.change;
  assert.equal(gone?.type, 'lots');
  if (gone?.type === 'lots') assert.deepEqual(gone.drop, ['aw-111559']);
  store.close();
});

test("an Al Wataneya car's last bid, once read, is its price, and a recent sale of the cars like it", () => {
  const store = openStore(':memory:');
  const listed = (lot: number, endsAt: string): AwListed => ({
    lot,
    objectId: `00000000-0000-4000-8000-${lot}`,
    auctionId: `00000000-0000-4000-9000-${lot}`,
    upcoming: false,
    title: '2017 Toyota Corolla',
    make: 'Toyota',
    model: 'Corolla',
    year: 2017,
    km: 140_000 + (lot % 10) * 1_000,
    yard: 'Mussafah Yard',
    endsAt,
    startsAt: '2026-12-16T01:41:47.000Z',
    minBid: null,
    highBid: 7_000,
    bids: 0,
    photo: null,
  });
  const END = '2026-12-21T13:00:00.000Z';
  store.saveAwList([listed(900_000_000_001, END), listed(900_000_000_002, '2026-12-28T13:00:00.000Z')], T1, true);
  let at = T1;
  const feed = createFeed(store, () => null, () => at);
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  const car = (lot: number) => feed.snapshot().lots.find((l) => l.id === lot);
  // The cars like it that went through an auction come with its details, not with the sale's cars.
  const past = () => feed.whole('aw-900000000002')?.past?.same.map((r) => [r.house, r.price, r.atLeast, r.is]);
  assert.equal(past(), undefined);

  // Read in its last minutes, then after its close.
  store.saveAwResult(900_000_000_001, END, 7_500, '2026-12-21T12:57:00.000Z', false);
  at = '2026-12-21T13:00:30.000Z';
  feed.refresh();
  assert.deepEqual([car(900_000_000_001)?.price, car(900_000_000_001)?.status], [7_500, 'closed']);
  assert.deepEqual(past(), [['aw', 7_500, true, 'waiting']]);
  store.saveAwResult(900_000_000_001, END, 7_900, '2026-12-21T13:01:00.000Z', true);
  at = '2026-12-21T13:01:00.000Z';
  feed.refresh();
  const last = events.at(-1)?.change;
  assert.ok(last?.type === 'lots');
  assert.deepEqual(last.lots.map((l) => l.id), [900_000_000_001], 'the one like it does not go out for that');
  assert.equal(car(900_000_000_002)?.past, undefined);
  assert.deepEqual([car(900_000_000_001)?.price, car(900_000_000_001)?.tender?.bidAt], [7_900, '2026-12-21T13:01:00.000Z']);
  assert.deepEqual(past(), [['aw', 7_900, undefined, 'waiting']]);
  assert.equal(feed.whole('aw-900000000001')?.past, undefined, 'its own last bid is no sale of a car like it');
  assert.equal(feed.whole('aw-900000000009'), undefined);
  assert.equal(feed.snapshot().recentTotals?.results, 1);
  store.close();
});

/** A car of Al Qaryah as its card gives it, which does not say its damage. */
/** An ad for a 2019 Nissan Patrol: not identical to one of 100,000 km, close enough to it for a forecast. */
const ad = (id: string, price: number, km = 160_000): ResaleListing => ({
  source: 'cars24', id, make: 'NISSAN', model: 'PATROL', year: 2019, variant: null, fuel: null, km, price, priceBefore: null, specs: 'gcc', city: 'Dubai',
  siteStatus: 'AVAILABLE', url: `https://example.com/${id}`, image: null,
});

test('a forecast that the bids go beyond is taken back at once, whichever way they come; the next reading says the same', () => {
  const { store, feed, events } = setup();
  store.applyList(reading(item(1, { Year: 2019, Odometer: 100_000 }), item(2), item(3), item(4), item(5), item(6)), T1);
  const page: RawDetail = {
    Data: { Id: 1, Sections: [{ ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: 'Nissan' }, { Title: 'Model', Value: 'Patrol' }] }] },
  };
  store.saveDetail(1, fromDetail(page), page, T1);
  store.applyResale('cars24', [ad('a', 40_000), ad('b', 44_000, 161_000)].map((listing) => ({ listing, raw: {} })), T1);
  feed.refresh(true);
  const worth = () => feed.snapshot().lots.find((l) => l.id === 1)!.resale;
  assert.equal(worth().forecast?.cut, 0.1);
  const top = worth().high!;
  const bid = (price: number, bids: number) => {
    const b = { id: 1, price, bids, endsAt: '2026-12-20T14:00:00.000Z', approved: null };
    store.applyBid(b, T1);
    feed.bid(b);
  };
  events.length = 0;
  // Up to the top of its range, a bid goes out alone.
  bid(top, 2);
  assert.deepEqual([events.map((e) => e.change.type), worth().high], [['bid'], top]);
  // Beyond it, the car goes out whole, without its value; the bids after that one, alone again.
  bid(top + 500, 3);
  const out = events.at(-1)!.change;
  assert.ok(out.type === 'lots');
  assert.deepEqual(out.lots.map((l) => [l.id, l.price, l.resale.value, l.resale.none, l.resale.outbid]), [[1, top + 500, null, 'not_enough', true]]);
  bid(top + 1_000, 4);
  assert.deepEqual(events.map((e) => e.change.type), ['bid', 'lots', 'bid']);
  feed.refresh();
  assert.equal(events.length, 3, 'nothing new in the next reading');
  assert.equal(worth().outbid, true);
  store.close();
});

test('the bids of a hall take back a forecast, and the usual price at auction of a car that has none', () => {
  const store = openStore(':memory:');
  let at = '2026-12-23T08:00:00.000Z';
  store.applyResale('cars24', [ad('a', 40_000), ad('b', 44_000, 161_000)].map((listing) => ({ listing, raw: {} })), at);
  // Two cars of another model, not for sale anywhere, ended their auction at 10,000 and 12,000.
  const END = '2026-12-21T13:00:00.000Z';
  store.saveAwList(
    [1, 2].map((n) => ({
      lot: 900_000_000_000 + n, objectId: `00000000-0000-4000-8000-90000000000${n}`, auctionId: `00000000-0000-4000-9000-90000000000${n}`, upcoming: false,
      title: '2017 Toyota Corolla', make: 'Toyota', model: 'Corolla', year: 2017, km: 140_000 + n * 1_000, yard: 'Mussafah Yard', endsAt: END,
      startsAt: '2026-12-16T01:41:47.000Z', minBid: null, highBid: 7_000, bids: 0, photo: null,
    })),
    T1,
    true,
  );
  [10_000, 12_000].forEach((price, i) => store.saveAwResult(900_000_000_001 + i, END, price, '2026-12-21T13:01:00.000Z', true));
  const feed = createFeed(store, () => null, () => at);
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  feed.estimate([aqCard(1, { year: 2019, make: 'NISSAN', model: 'PATROL', odometer: 100_000, unit: 'km' }), aqCard(2, { year: 2017, make: 'TOYOTA', model: 'COROLLA', odometer: 145_000, unit: 'km' })], true);
  const car = (lot: number) => feed.lot(`aq-${lot}`)!;
  const top = car(1).resale.high!;
  assert.deepEqual([!!car(1).resale.forecast, car(2).resale.none, car(2).recent?.usual?.count], [true, 'not_enough', 2]);

  at = '2026-12-23T14:15:00.000Z';
  const seen = (lot: number, bid: number): void => {
    const c = { sale: 20261223, car: lot, run: lot, up: '2026-12-23T14:10:00.000Z', done: null, bid, green: null, greenBid: null, lane: null };
    store.saveHallCars('aq', [c], at);
    feed.seenInHall('aq', [c]);
  };
  events.length = 0;
  // Coming up on the block changes the car; then its bids go out alone, up to the one that is too much.
  for (const price of [top - 1_000, top, top + 500, top + 1_000]) seen(1, price);
  assert.deepEqual(events.map((e) => e.change.type), ['lots', 'hallbid', 'lots', 'hallbid']);
  assert.deepEqual([car(1).resale.outbid, car(1).resale.value, car(1).sale!.bid], [true, null, top + 1_000]);
  events.length = 0;
  // More than twice the lowest of the last bids on cars like it: buyers see a better car in it.
  for (const price of [18_000, 19_000, 21_000, 22_000]) seen(2, price);
  assert.deepEqual(events.map((e) => e.change.type), ['lots', 'hallbid', 'lots', 'hallbid']);
  assert.equal(car(2).recent?.usual, undefined);
  events.length = 0;
  feed.refresh();
  assert.deepEqual(events, [], 'nothing new in the next reading');
  store.close();
});

const aqCard = (lot: number, over: Partial<AqCar> = {}): AqCar => ({
  lot, year: 2020, make: 'EXAMPLE', model: 'Car', odometer: 50_000, unit: 'mi', fuel: null, body: null, gearbox: null, color: null, keys: null, damage: null,
  state: [], start: 12_000, prebid: null, sale: { at: '2026-12-23T13:15:00.000Z', place: 'ACA - Ind 2', own: false }, run: null, lane: null, photos: 0, photo: null, url: null, ...over,
});

test('an imported car is valued with the gap measured on the ads, as the store keeps it, and its lot says how wide it is', () => {
  const store = openStore(':memory:');
  const at = '2026-12-23T08:00:00.000Z';
  store.applyResale('cars24', [ad('a', 100_000), ad('b', 104_000, 161_000)].map((listing) => ({ listing, raw: {} })), at);
  const car = { year: 2019, make: 'NISSAN', model: 'PATROL' };
  const cards = [aqCard(1, { ...car, odometer: 100_000, unit: 'km' }), aqCard(2, { ...car, odometer: 62_137, unit: 'mi' })];
  // Too few ads to tell: 15 %.
  const beside = (feed: ReturnType<typeof createFeed>) => {
    const [km, mi] = feed.estimate(cards);
    assert.deepEqual([km!.resale.notes.includes('imported'), mi!.resale.notes.includes('imported')], [false, true]);
    assert.equal(lightOf(mi!).resale.less, mi!.resale.less, 'the lists say it too');
    return [mi!.resale.less, Math.round(100 - (100 * mi!.resale.value!) / km!.resale.value!)];
  };
  assert.deepEqual(beside(createFeed(store, () => null, () => at)), [15, 15]);
  // Measured one day, 30 % for a new car and 2 points less for each year of age: 16 % at seven years.
  store.setMeta('imported_gaps', JSON.stringify({ from: 2026, widest: 0.3, perYear: 0.02, by: { toyota: 1, asia: 1, us: 1, europe: 1 } }));
  assert.deepEqual(beside(createFeed(store, () => null, () => at)), [16, 16]);
  store.close();
});

test('what the photos of a car show changes its repairs at once, at whichever house it is, and after a restart too', () => {
  const store = openStore(':memory:');
  const at = '2026-12-23T08:00:00.000Z';
  store.applyList(reading(item(1, { EndDate: '2026-12-25T18:00:00' }), item(2, { EndDate: '2026-12-25T18:00:00' })), at);
  store.keepAqCars([aqCard(1, { damage: ['FRONT END'] }), aqCard(2, { damage: ['FRONT END'] })], at);
  const open = () => createFeed(store, () => null, () => at);
  const feed = open();
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  const lot = (f: ReturnType<typeof createFeed>, house: string | undefined, id: number) => f.snapshot().lots.find((l) => (l.house ?? 'ea') === (house ?? 'ea') && l.id === id)!;
  const before = [lot(feed, 'ea', 1), lot(feed, 'aq', 1), lot(feed, 'aq', 2)];
  assert.equal(before[0]!.repairs, null, 'nothing is known of it');
  assert.ok(before[1]!.repairs!.ifHard, 'light or hard: its house does not say');

  const around: Sight['seen'] = ['front', 'rear', 'left', 'right'];
  const hard: Sight = { photos: 8, sharp: true, seen: around, hits: [{ place: 'front', force: 'hard' }], parts: [], airbags: 0, signs: [] };
  const sound: Sight = { ...hard, hits: [] };
  for (const [key, sight] of [['1', hard], ['aq-1', hard], ['aq-2', sound], ['aq-99', hard]] as const) store.saveSighting(key, { of: [], version: 1, sight, doubt: false, tries: 0, at });
  feed.sighted([['1', hard], ['aq-1', hard], ['aq-2', sound], ['aq-99', hard]]);
  const change = events.at(-1)!.change;
  assert.equal(events.length, 1, 'told once for all of them');
  assert.ok(change.type === 'lots');
  assert.deepEqual(change.lots.map((l) => `${l.house ?? 'ea'}-${l.id}`).sort(), ['aq-1', 'aq-2', 'ea-1'], 'and the one that is not on the site is left out');

  for (const f of [feed, open()]) {
    const [ea, hit, clean] = [lot(f, 'ea', 1), lot(f, 'aq', 1), lot(f, 'aq', 2)];
    assert.ok(ea.repairs!.cost > 0, 'its photos show that it was hit');
    assert.deepEqual([ea.flags.includes('accident'), lot(f, 'ea', 2).flags.includes('accident')], [true, false]);
    assert.deepEqual([hit.repairs!.ifHard, hit.repairs!.seen?.hits], [undefined, [{ place: 'front', force: 'hard' }]], 'no longer a question');
    assert.ok(hit.repairs!.cost > before[1]!.repairs!.cost);
    assert.ok(clean.repairs!.cost < before[2]!.repairs!.cost, 'declared, and not there any more');
    assert.deepEqual(clean.repairs!.seen?.intact, ['front']);
  }
  // The same again changes nothing.
  feed.sighted([['aq-1', hard]]);
  assert.equal(events.length, 1);
  store.close();
});

test('the cars of Al Qaryah the extension reads: kept, in the sale as aq-<lot> once their sale is known, closed after it', () => {
  const store = openStore(':memory:');
  let at = '2026-12-23T08:00:00.000Z';
  const photo = (c: { lot: number; photo: string | null }) => (c.photo ? { sheet: `photos/lot/aq-${c.lot}.jpg`, x: 0, y: 0 } : null);
  const open = () => createFeed(store, () => null, () => at, undefined, undefined, photo);
  const feed = open();
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  const car = aqCard;

  // Asked without being kept: an answer, and nothing else.
  assert.equal(feed.estimate([car(1)]).length, 1);
  assert.deepEqual([events.length, feed.state().lots, store.lastAqSeenAt()], [0, 0, null]);

  const page = car(1, { damage: ['Front End'], photo: 'https://example.com/1.jpeg', run: 4 });
  const answer = feed.estimate([page, car(2), car(3, { sale: null })], true);
  assert.deepEqual(answer.map((l) => [l.id, l.sale?.at, l.sale?.undated]), [
    [1, '2026-12-23T13:15:00.000Z', undefined],
    [2, '2026-12-23T13:15:00.000Z', undefined],
    [3, answer[2]!.sale!.at, true],
  ]);
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && [e.change.lots.map((l) => [l.house, l.id, l.photo?.sheet ?? null, l.status]), e.change.drop]), [
    [[['aq', 1, 'photos/lot/aq-1.jpg', 'open'], ['aq', 2, null, 'open']], []],
  ]);
  assert.deepEqual(feed.snapshot().alqaryah?.sales.map((s) => [s.id, s.shown]), [[20261223, 2]]);

  // Its card says less than its page did: the answer has what is known of it, and the followers hear of the new price alone.
  events.length = 0;
  const [again] = feed.estimate([car(1), car(2, { start: 15_000 })], true);
  assert.deepEqual([again!.repairs?.basis, again!.sale?.run], ['damage', 4]);
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && e.change.lots.map((l) => [l.id, l.price])), [[[2, 15_000]]]);
  feed.refresh();
  assert.equal(events.length, 1, 'nothing else moved');
  // A server that starts again finds them in its store.
  assert.equal(open().snapshot().lots.length, 2);

  // Under way until the sale is surely over, then closed; a month later, gone.
  at = '2026-12-23T23:00:00.000Z';
  feed.refresh();
  assert.deepEqual(feed.snapshot().lots.map((l) => l.status), ['open', 'open']);
  at = '2026-12-24T08:00:00.000Z';
  feed.refresh();
  assert.deepEqual(feed.snapshot().lots.map((l) => l.status), ['closed', 'closed']);
  // Seen again on a list that gives no date: on offer, its next sale not known; the site still says the last one is over.
  assert.deepEqual(feed.estimate([car(1, { sale: null })], true).map((l) => [l.status, l.sale?.undated]), [['open', true]]);
  assert.equal(feed.lot('aq-1')?.status, 'closed');
  // Then in a later one.
  feed.estimate([car(1, { sale: { at: '2026-12-26T13:15:00.000Z', place: null, own: false } })], true);
  assert.deepEqual([feed.lot('aq-1')?.status, feed.lot('aq-1')?.sale?.passes?.length], ['open', 1]);
  at = '2027-01-24T08:00:00.000Z';
  feed.refresh();
  assert.equal(feed.lot('aq-2'), undefined);
  store.close();
});

test('the hour of a sale of Al Qaryah: one for all its cars, late counts changing nothing; moved, every page reads the lots again', () => {
  const store = openStore(':memory:');
  let at = '2026-12-23T08:00:00.000Z';
  const [USUAL, LATE, MOVED] = ['2026-12-23T13:15:00.000Z', '2026-12-23T13:55:00.000Z', '2026-12-23T14:00:00.000Z'];
  const sale = (over: Partial<NonNullable<AqCar['sale']>>) => ({ sale: { at: USUAL, place: 'ACA - Ind 2', own: false, ...over } });
  store.keepAqCars([1, 2, 3].map((lot) => aqCard(lot)), at);
  const feed = createFeed(store, () => null, () => at);
  const events: string[] = [];
  feed.subscribe((e) => events.push(e.change.type));
  const hours = () => [feed.snapshot().alqaryah!.sales.map((s) => s.at), feed.snapshot().lots.map((l) => l.sale!.at)];
  // The page of a car left open, whose count falls behind: its own answer says the hour of the sale too.
  at = '2026-12-23T12:00:00.000Z';
  const [own] = feed.estimate([aqCard(1, { damage: [], ...sale({ at: LATE, own: true }) }), aqCard(2, sale({ at: LATE }))], true);
  assert.deepEqual([own!.sale!.at, hours()], [USUAL, [[USUAL], [USUAL, USUAL, USUAL]]]);
  events.length = 0;
  // Opened now, one says another hour: the cars its page does not show go there with it.
  feed.estimate([aqCard(1, { damage: [], ...sale({ at: MOVED, own: true, read: Date.parse(at) }) })], true);
  assert.deepEqual([events, hours()], [['reload'], [[MOVED], [MOVED, MOVED, MOVED]]]);
  // The reading that comes every few minutes finds nothing to tell.
  feed.refresh();
  assert.deepEqual(events, ['reload']);
  // A server that starts puts the sales to come at their hour first (store.ts), then reads the cars.
  const from: string[] = [];
  const settleAqSales = (day: string) => void (from.push(day), store.keepAqCars([aqCard(9)], at));
  const next = createFeed({ ...store, settleAqSales }, () => null, () => '2026-12-22T21:00:00.000Z');
  assert.deepEqual([from, next.lot('aq-9')?.sale?.at], [['2026-12-23'], MOVED], 'from this day in the Emirates on');
  store.close();
});

test('a car of Al Qaryah known by its card alone: counted as those whose page was read, once there are enough of them', () => {
  const store = openStore(':memory:');
  const feed = createFeed(store, () => null, () => '2026-12-23T08:00:00.000Z');
  const repairs = (lot: number) => feed.lot(`aq-${lot}`)?.repairs;
  const read = (from: number, n: number) => Array.from({ length: n }, (_, i) => aqCard(from + i, { damage: ['Front End'] }));
  // Too few of them, and no inspected car to go by: nothing is said.
  feed.estimate([...read(1, TYPICAL_MIN - 1), aqCard(500)], true);
  feed.refresh();
  assert.equal(repairs(500), null);
  // One more page read: the next reading of the lots counts the car as they are, and tells its followers.
  const events: FeedEvent[] = [];
  feed.estimate(read(100, 1), true);
  feed.subscribe((e) => events.push(e));
  feed.refresh();
  assert.deepEqual([repairs(500)?.unread, repairs(500)?.of, repairs(500)?.cost], ['house', TYPICAL_MIN, repairs(1)!.cost]);
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && e.change.lots.map((l) => l.id)), [[500]]);
  // Its own page read: its own damage, at once.
  feed.estimate([aqCard(500, { damage: ['Rear End'] })], true);
  assert.deepEqual([repairs(500)?.basis, repairs(500)?.unread, repairs(500)?.lines.length !== 0], ['damage', undefined, true]);
  store.close();
});

test('a car of PLC Auction that Al Qaryah sells: shown there alone, and given to the extension as that house knows it', () => {
  const store = openStore(':memory:');
  const at = '2026-12-23T08:00:00.000Z';
  const feed = createFeed(store, () => null, () => at);
  const events: FeedEvent[] = [];
  const pl = (ref: string, km: number, over: Partial<PlCar> = {}): PlCar => ({
    from: 41, ref, year: 2020, make: 'EXAMPLE', model: 'Car', km, fuel: null, body: null, gearbox: null, color: null, keys: null, damage: null, state: [],
    bid: 1_000, price: null, endsAt: '2026-12-24T14:00:00.000Z', over: false, house: null, place: 'Dubai', photos: 0, page: false, url: null, ...over,
  });
  // Read on PLC Auction's page first, when no other house is known to have it.
  assert.deepEqual(feed.estimatePl([pl('700001', 80_466), pl('700002', 90_000)], true).map((l) => l.same), [undefined, undefined]);
  assert.deepEqual(feed.snapshot().lots.map((l) => l.id), [41_000_700_001, 41_000_700_002]);
  feed.subscribe((e) => events.push(e));

  // Then on Al Qaryah's: 50,000 miles, declared hit in front. The next reading leaves that lot alone.
  feed.estimate([{
    lot: 1, year: 2020, make: 'Example', model: 'CAR', odometer: 50_000, unit: 'mi', fuel: null, body: null, gearbox: null, color: null, keys: null, damage: ['Front End'],
    state: [], start: 12_000, prebid: null, sale: { at: '2026-12-23T13:15:00.000Z', place: 'ACA - Ind 2', own: false }, run: null, lane: null, photos: 0, photo: null, url: null,
  }], true);
  feed.refresh();
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && [e.change.lots.map((l) => `${l.house}-${l.id}`), e.change.drop]), [[['aq-1'], []], [[], ['pl-41000700001']]]);
  assert.deepEqual(feed.snapshot().lots.map((l) => `${l.house}-${l.id}`), ['aq-1', 'pl-41000700002']);
  assert.equal(createFeed(store, () => null, () => at).snapshot().lots.length, 2, 'the same after a start');

  events.length = 0;
  const [twin, other] = feed.estimatePl([pl('700001', 80_466, { bid: 2_000 }), pl('700002', 90_000)], true);
  assert.deepEqual([twin!.house, twin!.price, twin!.from, twin!.same, twin!.repairs?.basis, twin!.fees?.agent], ['pl', 7_350, 'Al Qaryah Auctions', 'aq-1', 'damage', PL_FEE]);
  assert.equal(other!.same, undefined);
  assert.equal(events.length, 0, 'the site has it at Al Qaryah: nobody is told');
  store.close();
});

test('the cars of PLC Auction the extension reads: kept as pl-<number> once their end is known, but for those the site has or that have a fixed price', () => {
  const store = openStore(':memory:');
  store.applyList(reading(item(1), item(2)), T1);
  let at = T1;
  const open = () => createFeed(store, () => null, () => at);
  const feed = open();
  const events: FeedEvent[] = [];
  feed.subscribe((e) => events.push(e));
  const END = '2026-12-20T14:00:00.000Z';
  const car = (from: number, ref: string, over: Partial<PlCar> = {}): PlCar => ({
    from, ref, year: 2020, make: 'EXAMPLE', model: 'Car', km: 50_000, fuel: null, body: null, gearbox: null, color: null, keys: null, damage: null, state: [],
    bid: 1_000, price: null, endsAt: END, over: false, house: null, place: 'Dubai', photos: 0, page: false, url: null, ...over,
  });

  // Asked without being kept: an answer, and nothing else.
  assert.deepEqual(feed.estimatePl([car(41, '700001')]).map((l) => [l.house, l.ref, l.price, l.tender?.bidAt]), [['pl', '41-700001', 3_670, T1]]);
  assert.deepEqual([events.length, feed.state().lots, store.lastPlSeenAt()], [0, 2, null]);

  const cars = [
    car(41, '700001', { page: true, damage: ['Front End'] }),
    car(45, '700002', { endsAt: null }),
    car(44, '1', { bid: 3_000 }),
    car(44, '999'),
    car(42, '700003', { bid: null, price: 12_000, endsAt: null }),
  ];
  const answer = feed.estimatePl(cars, true);
  assert.deepEqual(answer.map((l) => [l.ref, l.price, l.same, l.fixed, l.status]), [
    ['41-700001', 3_670, undefined, undefined, 'open'],
    ['45-700002', 3_670, undefined, undefined, 'open'],
    ['44-1', 11_020, '1', undefined, 'open'],
    ['44-999', 3_670, undefined, undefined, 'open'],
    ['42-700003', 44_070, undefined, true, 'open'],
  ]);
  // The lot the site has comes with its own page's facts and fees, and what PLC Auction adds; another year is another car.
  assert.deepEqual([answer[2]!.title, answer[2]!.fees?.agent, answer[2]!.step], ['2020 Example Car 1', PL_FEE, 100]);
  assert.equal(feed.estimatePl([car(44, '1', { year: 2015 })])[0]!.same, undefined);
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && [e.change.lots.map((l) => [l.house, l.ref, l.status]), e.change.drop]), [[[['pl', '41-700001', 'open']], []]]);
  const snap = feed.snapshot();
  assert.deepEqual(snap.lots.map((l) => [l.house, l.id]), [['ea', 1], ['ea', 2], ['pl', 41_000_700_001]]);
  assert.deepEqual([snap.plc?.open, snap.plc?.closes], [1, [{ at: END, cars: 1 }]]);
  assert.equal(snap.lots[0]?.price, 10_000, "Emirates Auction's own lot is left as it is");

  // Its card says less than its page did: the answer has what is known of it, and the followers hear of the new bid alone.
  events.length = 0;
  const [again] = feed.estimatePl([car(41, '700001', { bid: 2_000 })], true);
  assert.deepEqual([again!.repairs?.basis, again!.price], ['damage', 7_350]);
  assert.deepEqual(events.map((e) => e.change.type === 'lots' && e.change.lots.map((l) => [l.ref, l.price])), [[['41-700001', 7_350]]]);
  feed.refresh();
  assert.equal(events.length, 1, 'nothing else moved');
  // A server that starts again finds it in its store.
  assert.equal(open().snapshot().lots.length, 3);

  // Closed at its end; a month later, gone.
  at = AFTER_END;
  feed.refresh();
  assert.equal(feed.lot('pl-41000700001')?.status, 'closed');
  assert.deepEqual([feed.snapshot().plc?.open, feed.snapshot().plc?.closes], [0, []]);
  at = '2027-01-21T08:00:00.000Z';
  feed.refresh();
  assert.equal(feed.lot('pl-41000700001'), undefined);
  store.close();
});

test("the sales Marhaba's calendar shows ahead of their number: on the site, not in the reminder; every page is told when they change", () => {
  const { store, feed, events, setNow } = setup();
  setNow('2027-01-11T08:00:00.000Z');
  const plan = (...days: [string, string, string][]) => store.setMeta(MH_PLAN, JSON.stringify({ days, week: [], read: '2027-01-11' }));
  const shown = () => feed.snapshot().marhaba?.sales.map((s) => [s.id, s.at, s.branch, s.cars, s.shown, s.planned]);
  assert.deepEqual(shown(), []);
  plan(['2027-01-12', '16:15', 'North Yard, Ajman'], ['2027-01-13', '20:05', 'Al Sajaa, Sharjah']);
  feed.refresh();
  assert.deepEqual(events.splice(0).map((e) => e.change), [{ type: 'reload' }]);
  assert.deepEqual(shown(), [
    [202701120, '2027-01-12T12:15:00.000Z', 'North Yard, Ajman', null, 0, true],
    [202701130, '2027-01-13T16:05:00.000Z', 'Al Sajaa, Sharjah', null, 0, true],
  ]);
  feed.refresh();
  assert.deepEqual(events, [], 'the same: nothing is told');
  // One takes its number: it is told with the others, and the extension's reminder has it.
  store.saveMhSale({ id: 1901, startsAt: '2027-01-12T12:30:00.000Z', endsAt: null, branch: 'North Yard, Ajman', total: 80, runs: {} }, '2027-01-11T08:00:00.000Z');
  feed.refresh();
  assert.equal(events.length, 1);
  assert.deepEqual(shown()?.map((s) => [s[0], s[5]]), [[1901, undefined], [202701130, true]]);
  assert.deepEqual(feed.hallSales().map((s) => s.id), [1901]);
  setNow('2027-01-13T16:05:00.000Z');
  assert.ok(!shown()?.some((s) => s[5]), 'gone at its hour');
});
