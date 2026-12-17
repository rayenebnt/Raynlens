import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromListItem } from '../../collector/src/normalize.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawListItem } from '../../collector/src/types.ts';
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

test('too many lots at once: followers read everything again', () => {
  const { store, feed, events } = setup();
  const many = Array.from({ length: 220 }, (_, i) => item(100 + i));
  store.applyList(reading(item(1), item(2), item(3), item(4), item(5), item(6), item(7, { Title: '2015 Hino Truck' }), ...many), T1);
  feed.refresh();
  assert.deepEqual(events.map((e) => e.change.type), ['reload']);
  assert.equal(feed.snapshot().lots.length, 226);
});
