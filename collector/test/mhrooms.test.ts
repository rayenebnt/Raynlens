import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namesIn, readRooms, type MhRoom } from '../src/mhrooms.ts';

/** Made-up numbers of rooms. */
const A = 'a1b2'.repeat(6);
const B = 'c3d4'.repeat(6);
const C = 'e5f6'.repeat(6);
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
const page = (body: string, text = '') => `<html><body>${body}${text && data(text)}</body></html>`;
/** The page of several rooms, each as it writes it. */
const several = (...sales: object[]) => page('<div>Live Auctions</div>', `7:["$","$L2a",null,{"auctions":${JSON.stringify(sales)},"initialMaximizedId":null}]\n`);
/** What it writes of a bid, and of a sale, beside what is read of them. */
const bid = (amount: number) => ({ bid_amount: amount, bid_by: B, customer_id: 'SOMEONE', sold_type: 1, sold_date: null });
const sale = (id: string, number: number, over: object = {}) => ({
  _id: id, new_index: number, order: 14, permalink: '2016-nissan-rogue-12345', vehicle_bids: [bid(12000)], approval_status: 2, is_paused: 1, is_live: 1, auction_status: 1, location_id: null,
  auction_date: '2026-12-18', auction_time: '18:45', auctioneer: 'SOMEONE', vin_asterisk: 'SECRET-VIN', reserve_price: 39000, ...over,
});
const room = (id: string, number: number | null, over: Partial<MhRoom> = {}): MhRoom => ({
  room: id, sale: number, place: null, run: 14, car: 12345, name: 'NISSAN ROGUE', year: 2016, bid: 12000, green: false, paused: false, ...over,
});

test('with several rooms open, the page gives of each its sale, its place, and the car on its block with its last bid', () => {
  const html = several(
    sale(B, 1875, { order: 2, permalink: '2014-toyota-camry-22222', vehicle_bids: [bid(8000), bid(8500)], approval_status: 1, location_id: '12 Some Road, Industrial Area-2, Sharjah, UAE' }),
    sale(A, 1874, { location_id: ' Sharjah  Al Sajaa Branch ' }),
  );
  assert.deepEqual(readRooms(html), {
    open: [
      room(A, 1874, { place: 'Sharjah Al Sajaa Branch' }),
      room(B, 1875, { place: '12 Some Road, Industrial Area-2, Sharjah, UAE', run: 2, car: 22222, name: 'TOYOTA CAMRY', year: 2014, bid: 8500, green: true }),
    ],
  });
  // Neither who bids nor who calls the sale, nor what a seller hopes for.
  assert.doesNotMatch(JSON.stringify(readRooms(html)), /SOMEONE|SECRET|39000/);
});

test('a car that has just come up has no bid yet; a room may have no car; a sale may be paused', () => {
  const of = (over: object) => readRooms(several(sale(A, 1874, over)))?.open;
  assert.deepEqual(of({ vehicle_bids: [] }), [room(A, 1874, { bid: null })]);
  assert.deepEqual(of({ vehicle_bids: undefined, approval_status: null }), [room(A, 1874, { bid: null, green: null })]);
  assert.deepEqual(of({ is_paused: 2, approval_status: '1', order: '14' }), [room(A, 1874, { green: true, paused: true })]);
  assert.deepEqual(of({ order: null }), [room(A, 1874, { run: null, car: null, name: null, year: null, bid: null, green: null })]);
  // An address that is not written as the others: its run number is enough.
  assert.deepEqual(of({ permalink: 'example' }), [room(A, 1874, { car: null, name: null, year: null })]);
  assert.deepEqual(of({ permalink: 'nissan-rogue-12345' }), [room(A, 1874, { year: null })]);
  assert.deepEqual(of({ new_index: undefined }), [room(A, null)]);
});

test('with one room open, the page leads to it, and the page of that room says the same', () => {
  const html = page('<div>Loading</div>', `10:E{"digest":"NEXT_REDIRECT;replace;/auctions/live/join/${A};307;"}\n`);
  assert.deepEqual(readRooms(html), { open: [], to: A });
  assert.deepEqual(readRooms(html.replace('/auctions/', '/ar/auctions/')), { open: [], to: A });

  const own = (auction: object, vehicle: object | null) => page('<div>Live</div>', `8:["$","$L2b",null,{"initialDetails":${JSON.stringify({ auction })},"initialVehicle":${JSON.stringify(vehicle)}}]\n`);
  const its = { _id: A, new_index: 1874, is_live: 1, is_paused: 1, location_id: 'Sharjah Al Sajaa Branch', auctioneer: 'SOMEONE' };
  const on = (over: object = {}) => ({
    auction_vehicle: { permalink: '2016-nissan-rogue-12345', bid_starting: 12000, vin: 'SECRET-VIN', reserve_price: 39000, current_vehicle: { new_index: 14, approval_status: 2, vehicle_bids: [bid(12500), bid(13000)], ...over } },
  });
  const is = room(A, 1874, { place: 'Sharjah Al Sajaa Branch', bid: 13000 });
  assert.deepEqual(readRooms(own(its, on())), { open: [is] });
  assert.deepEqual(readRooms(own(its, on({ vehicle_bids: [], new_index: undefined, run_number: 14 }))), { open: [{ ...is, bid: 12000 }] }, 'nobody has bid: it opens at its starting price');
  assert.deepEqual(readRooms(own({ ...its, is_paused: 2 }, null)), { open: [{ ...is, run: null, car: null, name: null, year: null, bid: null, green: null, paused: true }] });
  assert.doesNotMatch(JSON.stringify(readRooms(own(its, on()))), /SOMEONE|SECRET|39000/);
  // The list that page may hold as well does not take the car away.
  const both = own(its, on()).replace('</body>', `${data(`9:["$","$L2c",null,{"auctions":${JSON.stringify([sale(A, 1874, { order: null }), sale(C, 1875)])}}]\n`)}</body>`);
  assert.deepEqual(readRooms(both), { open: [is, room(C, 1875)] });
});

test('no room is open when the page says so, or shows the sales to come; another page says nothing', () => {
  assert.deepEqual(readRooms(several()), { open: [] });
  assert.deepEqual(readRooms(page('<h2>No Live Auctions</h2>')), { open: [] });
  assert.deepEqual(readRooms(page('<a href="/auctions/live/1874">View Vehicles</a>')), { open: [] });
  assert.equal(readRooms(page('<h1>Something went wrong</h1>')), null);
  assert.equal(readRooms(''), null);
  // It lists sales, none of them live as far as we can read: nothing is known.
  assert.equal(readRooms(several(sale(A, 1874, { actual_live: 0, is_live: 0, auction_status: 0 }))), null);
  assert.equal(readRooms(several(sale('example', 1874))), null);
});

test('of a page that is not known, the log has the names its data are written under, never what they hold', () => {
  const said = namesIn(several(sale(A, 1874)));
  assert.match(said, /^\d+ characters, auctions _id new_index order permalink vehicle_bids bid_amount bid_by /);
  assert.doesNotMatch(said, new RegExp(`${A}|${B}|SOMEONE|SECRET|39000|12345|rogue`));
});
