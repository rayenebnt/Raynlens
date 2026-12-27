import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readRooms, shapeOfRooms } from '../src/mhrooms.ts';

/** Made-up numbers of rooms. */
const A = 'a1b2'.repeat(6);
const B = 'c3d4'.repeat(6);
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
const page = (body: string, text = '') => `<html><body>${body}${text && data(text)}</body></html>`;
const several = (...sales: object[]) => page('<div>Live Auctions</div>', `7:["$","$L2a",null,{"auctions":${JSON.stringify(sales)},"initialMaximizedId":null}]\n`);

test('the page of the live rooms leads to the one that is open', () => {
  const html = page('<div>Loading</div>', `10:E{"digest":"NEXT_REDIRECT;replace;/auctions/live/join/${A};307;"}\n`);
  assert.deepEqual(readRooms(html), [{ room: A, numbers: [], at: [], place: null }]);
  assert.deepEqual(readRooms(html.replace('/auctions/', '/ar/auctions/')), [{ room: A, numbers: [], at: [], place: null }]);
});

test('with several rooms open, the page lists them, with what it says of their sales', () => {
  const html = several(
    { _id: A, new_index: 1874, auction_date: '2026-12-18', auction_time: '18:50', auction_actual_date: '2026-12-18', auction_actual_time: '18:45', actual_live: 1, auction_status: 1, location_id: 'Sharjah Al Sajaa Branch', auctioneer: 'SOMEONE', last: { bid_amount: 8500, bid_by: B, vin_asterisk: 'SECRET-VIN', reserve_price: 39000, bids: [{ bid_amount: 8000, customer_id: 'SOMEONE' }] } },
    { _id: B, new_index: 1875, auction_date: '2026-12-18', auction_time: '17:00', is_live: 1, location_id: null },
  );
  assert.deepEqual(readRooms(html), [
    { room: A, numbers: [1874], at: ['2026-12-18T14:45:00.000Z', '2026-12-18T14:50:00.000Z'], place: 'Sharjah Al Sajaa Branch' },
    { room: B, numbers: [1875], at: ['2026-12-18T13:00:00.000Z'], place: null },
  ]);
  // The log tells how the page is written, and what it shows to everyone: never who calls the sale or bids, nor what a seller hopes for.
  assert.match(shapeOfRooms(html), /…a1b2 \{_id text\(24\), new_index 1874, .*location_id "Sharjah Al Sajaa Branch", auctioneer text\(7\), last \{bid_amount 8500, bid_by text\(24\), .*bids \[1: \{bid_amount 8000, /);
  assert.doesNotMatch(shapeOfRooms(html), new RegExp(`${A}|${B}|SOMEONE|SECRET|39000`));
});

test('no room is open when the page says so, or shows the sales to come; another page says nothing', () => {
  assert.deepEqual(readRooms(several()), []);
  assert.deepEqual(readRooms(page('<h2>No Live Auctions</h2>')), []);
  assert.deepEqual(readRooms(page('<a href="/auctions/live/1874">View Vehicles</a>')), []);
  assert.equal(readRooms(page('<h1>Something went wrong</h1>')), null);
  assert.equal(readRooms(''), null);
  // It lists sales, none of them live as far as we can read: nothing is known.
  assert.equal(readRooms(several({ _id: A, actual_live: 0, is_live: 0, auction_status: 0 })), null);
});
