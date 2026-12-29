import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MhOptions } from '../src/marhaba.ts';
import type { SeenInHall } from '../src/view.ts';

// Pages read without waiting between requests: the site is a stand-in here.
process.env.MH_GAP_MS = '1';
process.env.MH_PHOTO_GAP_MS = '1';
const { asCalendar, besideCard, calendarCards, calendarHas, cardsNew, countriesBy, dubaiDay, heldAbroad, idOf, keptSale, listsDue, mhInRoom, mhLacks, mhPhotoIn, pullMarhaba, readCalendar, readCar, readCards, readList, readSale, readSitemap, stillWaiting, withCard } =
  await import('../src/marhaba.ts');
const { openStore } = await import('../src/store.ts');

/** The page data as Next.js sends it: pieces of text pushed one by one. */
const pushed = (...parts: string[]) => parts.map((p) => `<script>self.__next_f.push([1,${JSON.stringify(p)}])</script>`).join('');

/** Stand-ins for what a car page holds besides the car: none of these may come out of the reader. */
const PRIVATE = {
  vin: 'SECRET-VIN',
  vin_asterisk: 'SECRET-VIN-2',
  vehicleIdentificationNumber: 'SECRET-VIN-3',
  payment_name: 'SECRET-NAME',
  payment_email: 'secret@example.com',
  payment_contact: 'SECRET-PHONE',
  payment_idno: 'SECRET-ID',
  paddle_number: 'SECRET-PADDLE',
  buyer_nationality: 'SECRET-NATIONALITY',
  company_name: 'SECRET-COMPANY',
  seller_id: 'SECRET-SELLER',
  prebid_userid: 'SECRET-USER',
  notes: 'SECRET-NOTES',
  remarks: 'SECRET-REMARKS',
  customer_price: 'SECRET-PRICE',
};

const carObject = (over: Record<string, unknown> = {}) => ({
  _id: '6a198a8d0c63059a6182d023',
  permalink: '2016-nissan-rogue-12345',
  lot_no: '98884605',
  year: 2016,
  make_title: 'NISSAN',
  model_title: 'ROGUE',
  engine_type: '2.5L',
  transmission: 'Automatic',
  fuel: 'PETROL',
  drive_type: 'AWD',
  body_type: 'SUV',
  cylinders: '4',
  exterior_color: 'WHITE',
  interior_color: 'BLACK',
  odometer: '81,250',
  odometer_type: 'Miles',
  specification: 'AMERICAN',
  primary_damage: 'Front End',
  secondary_damage: 'Minor Dent/Scratches',
  highlights1_title: 'RUN & DRIVE',
  highlights2_title: '',
  tagsarr: [{ title: 'RUN & DRIVE', title_ar: 'RUN & DRIVE' }],
  keytext: 'Yes',
  test_drive: 'No',
  warranty: 'No',
  bid_starting: 0,
  bid_increment: 500,
  latest_prebid: 1500,
  auction_index: 1874,
  auction_date: '2026-12-18',
  other_images: ['https://api.marhabaauctions.com/aaa.jpg', 'https://api.marhabaauctions.com/bbb.jpg', 'https://elsewhere.example/ccc.jpg'],
  featured_image: 'https://api.marhabaauctions.com/aaa.jpg',
  vehicle_auction_status: 'Listed-Ready',
  apply_buyerfee: 1,
  vehicle_type: 1,
  sold: [],
  ...PRIVATE,
  ...over,
});

const carPage = (over: Record<string, unknown> = {}) => {
  const car = carObject(over);
  const data = `4:["$","div",null,{"vehicle":${JSON.stringify(car)},"related":[{"_id":"b2","permalink":"2015-nissan-rogue-99999","year":2015}],"auctionDetails":{"auction_date":${JSON.stringify(car.auction_date)},"auction_time":"18:45","_id":"x","finalP":"SECRET-FINAL"}}]`;
  // The data arrive in two pieces, cut in the middle of the car.
  const cut = Math.floor(data.length / 2);
  return `<html><body><h1>2016 Nissan Rogue</h1>${pushed(data.slice(0, cut), data.slice(cut))}</body></html>`;
};

test('a car page gives the car, from the allowed fields only', () => {
  const car = readCar(carPage(), '2016-nissan-rogue-12345');
  assert.ok(car);
  assert.equal(car.id, 12345);
  assert.equal(car.url, 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-12345');
  assert.equal(car.make, 'NISSAN');
  assert.equal(car.model, 'ROGUE');
  assert.equal(car.year, 2016);
  assert.equal(car.odometer, 81250);
  assert.equal(car.unit, 'mi');
  assert.equal(car.spec, 'AMERICAN');
  assert.deepEqual(car.damage, ['Front End', 'Minor Dent/Scratches']);
  assert.deepEqual(car.tags, ['RUN & DRIVE']);
  assert.equal(car.keys, true);
  assert.equal(car.testDrive, false);
  assert.equal(car.startBid, 0);
  assert.equal(car.prebid, 1500);
  assert.equal(car.step, 500);
  assert.equal(car.buyerFee, true);
  assert.equal(car.saleId, 1874);
  assert.equal(car.saleDay, '2026-12-18');
  assert.equal(car.saleTime, '18:45');
  assert.equal(car.sold, false);
  assert.equal(car.type, 1);
  assert.deepEqual(car.photos, ['https://api.marhabaauctions.com/aaa.jpg', 'https://api.marhabaauctions.com/bbb.jpg'], 'photos from the photo server only, once each');
  assert.doesNotMatch(JSON.stringify(car), /SECRET/, 'nothing but the car is kept');
});

test('a sold car is seen as sold without reading what its sale records hold', () => {
  const car = readCar(carPage({ sold: [{ payment_name: 'SECRET-BUYER', amount: 'SECRET-AMOUNT' }] }), '2016-nissan-rogue-12345');
  assert.equal(car?.sold, true);
  assert.doesNotMatch(JSON.stringify(car), /SECRET/);
  assert.equal(readCar(carPage({ sold: [], soldLabel: 'Sold' }), '2016-nissan-rogue-12345')?.sold, true);
});

test('a page without the car gives nothing', () => {
  assert.equal(readCar(carPage(), '2020-toyota-camry-55555'), null);
  assert.equal(readCar('<html>Not found</html>', '2016-nissan-rogue-12345'), null);
});

test('kilometres, and empty fields', () => {
  const car = readCar(carPage({ odometer: 64000, odometer_type: 'KM', secondary_damage: '', highlights1_title: 'NO START', tagsarr: [], keytext: '' }), '2016-nissan-rogue-12345');
  assert.equal(car?.unit, 'km');
  assert.equal(car?.odometer, 64000);
  assert.deepEqual(car?.damage, ['Front End']);
  assert.deepEqual(car?.tags, ['NO START']);
  assert.equal(car?.keys, null);
  assert.equal(readCar(carPage({ odometer_type: 'Exempt' }), '2016-nissan-rogue-12345')?.unit, null);
});

const salePage = (words: string, data: string) => `<html><body><nav>Al Sajaa Branch</nav>${words}${pushed(data)}<footer>Georgia branch</footer></body></html>`;

test('a sale page gives its time, its branch and the order of its first cars', () => {
  const sale = readSale(
    1874,
    salePage(
      '<div>Auction Vehicles</div><div>154</div><div>Vehicles</div><span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span><span>Sharjah Al Sajaa Branch</span><div>Make</div>',
      `{"totalCount":154,"initialData":[{"_id":"x","permalink":"2011-kia-optima-92197","orderNo":1,"warehouse_name":"MARHABA CARS AUCTION","vin":"SECRET"},{"_id":"y","permalink":"hyundai-tucson-71198","orderNo":"4","warehouse_name":"OMAN YARD"}]}`,
    ),
  );
  assert.equal(sale.startsAt, '2026-12-18T14:45:00.000Z');
  assert.equal(sale.endsAt, '2026-12-18T22:00:00.000Z', '02:00 AM is the next day');
  assert.equal(sale.branch, 'Sharjah Al Sajaa Branch');
  assert.equal(sale.total, 154);
  assert.deepEqual(sale.runs, { '92197': { run: 1, yard: 'MARHABA CARS AUCTION' }, '71198': { run: 4, yard: 'OMAN YARD' } });
  assert.doesNotMatch(JSON.stringify(sale), /SECRET/);
});

test('a sale page without its end or its branch', () => {
  const sale = readSale(1876, salePage('<span>Thu, 17 Dec 2026</span><span>05:00 PM (UAE)</span><div>Make</div><div>Model</div>', '{"totalCount":0,"initialData":[]}'));
  assert.equal(sale.startsAt, '2026-12-17T13:00:00.000Z');
  assert.equal(sale.endsAt, null);
  assert.equal(sale.branch, null, 'the branch in the menu is not the sale’s');
  assert.equal(sale.total, 0);
  assert.deepEqual(sale.runs, {});
  assert.equal(readSale(1, '<html>Coming soon</html>').startsAt, null);
});

test('a sale page tells a sale held in Oman by most of its cars: their market, their currency, or the step of their bids', () => {
  const abroad = (...rows: Record<string, unknown>[]) => {
    const items = rows.map((r, i) => ({ _id: `r${i}`, permalink: `2016-nissan-rogue-${12345 + i}`, orderNo: i + 1, ...r }));
    return readSale(1875, salePage('<span>Sun, 20 Dec 2026</span><span>05:00 PM (UAE)</span>', `{"totalCount":80,"initialData":${JSON.stringify(items)}}`)).abroad;
  };
  const oman = { market_region: 'Oman', display_currency: 'OMR', bid_increment: 50 };
  const uae = { market_region: 'uae', display_currency: 'AED', bid_increment: 500 };
  assert.equal(abroad(oman, oman, uae), true);
  assert.equal(abroad(uae, uae, oman), false, 'a sale in the UAE with a car that waits in Oman');
  assert.equal(abroad({ display_currency: 'OMR', bid_increment: 500 }), true);
  assert.equal(abroad({ market_region: 'uae', bid_increment: 50 }), false, 'the step only counts when the row says nothing else');
  assert.equal(abroad({ bid_increment: 50 }, { bid_increment: 50 }, { bid_increment: 500 }), true);
  assert.equal(abroad({}), null, 'nothing says where');
  assert.equal(abroad(), null, 'the page of a sale under way shows no car');
});

test('once a sale has begun or its live room is open, its page leaves the time, the count and the run order read before', () => {
  const before = {
    id: 1874,
    startsAt: '2026-12-18T15:15:00.000Z',
    endsAt: '2026-12-18T22:00:00.000Z',
    branch: 'Sharjah Al Sajaa Branch',
    total: 154,
    runs: { '66695': { run: 1, yard: null }, '91750': { run: 2, yard: null } },
    abroad: false,
  };
  const rows = (live: string) =>
    `[{"_id":"a","permalink":"2018-kia-rio-66695","orderNo":1,"is_in_live":"0"},{"_id":"b","permalink":"2017-nissan-altima-91750","orderNo":2,"is_in_live":"${live}"}]`;
  // The room open, a quarter of an hour before the sale: the page gives the room's time and no end.
  const open = readSale(1874, salePage('<span>Fri, 18 Dec 2026</span><span>07:00 PM (UAE)</span>', `{"totalCount":154,"initialData":${rows('1')}}`));
  assert.equal(open.live, true);
  assert.deepEqual(keptSale(open, before, Date.parse('2026-12-18T15:05:00.000Z')), before);
  // Under way: the page shows no car.
  const empty = readSale(1874, salePage('<span>Fri, 18 Dec 2026</span><span>07:00 PM (UAE)</span>', '{"totalCount":0,"initialData":[]}'));
  assert.equal(empty.live, false);
  assert.deepEqual(keptSale(empty, before, Date.parse('2026-12-18T15:20:00.000Z')), before);
  // Before the sale, its page is taken as it is: a later time, a new count.
  const moved = readSale(1874, salePage('<span>Fri, 18 Dec 2026</span><span>07:30 PM - 02:00 AM (UAE)</span>', `{"totalCount":150,"initialData":${rows('0')}}`));
  const early = keptSale(moved, before, Date.parse('2026-12-18T12:00:00.000Z'));
  assert.equal(early.startsAt, '2026-12-18T15:30:00.000Z');
  assert.equal(early.total, 150);
  assert.ok(!('live' in early), 'what the page says of its room is not kept');
  // Put back to another day after its time had come: taken.
  const later = readSale(1874, salePage('<span>Sat, 19 Dec 2026</span><span>07:15 PM (UAE)</span>', `{"totalCount":154,"initialData":${rows('0')}}`));
  assert.equal(keptSale(later, before, Date.parse('2026-12-18T15:20:00.000Z')).startsAt, '2026-12-19T15:15:00.000Z');
  // A sale read for the first time: as its page says.
  assert.equal(keptSale(open, undefined, Date.parse('2026-12-18T15:05:00.000Z')).startsAt, '2026-12-18T15:00:00.000Z');
  // Its number given to another day, its cars not named yet: taken too, without what was of the first one.
  const other = readSale(1874, salePage('<span>Wed, 30 Dec 2026</span><span>05:00 PM (UAE)</span>', '{"totalCount":0,"initialData":[]}'));
  const next = keptSale(other, before, Date.parse('2026-12-27T09:00:00.000Z'));
  assert.deepEqual([next.startsAt, next.endsAt, next.branch, next.total, next.runs], ['2026-12-30T13:00:00.000Z', null, null, 0, {}]);
  // A page that gives no day, or still one that is over, leaves the one known; one that puts the sale sooner the same day is believed.
  const early2 = Date.parse('2026-12-18T14:50:00.000Z');
  assert.deepEqual(keptSale(readSale(1874, salePage('', '{"totalCount":154,"initialData":[]}')), before, early2), before);
  assert.deepEqual(keptSale({ ...before, startsAt: '2026-12-10T13:00:00.000Z', endsAt: '2026-12-10T21:00:00.000Z' }, { ...before, endsAt: null }, early2), { ...before, endsAt: null });
  assert.equal(keptSale({ ...before, startsAt: '2026-12-18T14:45:00.000Z' }, before, early2).startsAt, '2026-12-18T14:45:00.000Z');
  // Its end and its place stay when a page of the same day does not say them.
  const bare = keptSale({ ...before, endsAt: null, branch: null, total: 160 }, before, Date.parse('2026-12-18T12:00:00.000Z'));
  assert.deepEqual([bare.endsAt, bare.branch, bare.total], [before.endsAt, before.branch, 160]);
});

const ROAD = '12 Some Road, Industrial Area-2, Sharjah, UAE';
/** A sale to come on the join page: how many cars, its day, its hours, its place, and the way to its cars, last or first. */
const card = (id: number, day: string, hours: string, { total = 120, place = ROAD, first = false }: { total?: number; place?: string; first?: boolean } = {}) => {
  const link = `<a class="btn" href="/auctions/live/${id}"><span>View Vehicles</span></a>`;
  const says = `<div><b>${total}</b><span>Vehicles</span></div><em>UAE</em><p>${day}</p><p>${hours} (UAE)</p>${place ? `<address>${place}</address>` : ''}`;
  return `<section>${first ? link + says : says + link}</section>`;
};
/** That page while no live room is open. */
const joinPage = (...cards: string[]) =>
  `<html><body><nav><a href="/auctions/live/join">Live</a><a href="/vehicles">Vehicles</a></nav><h1>Live Auctions</h1><p>No live auction is running at the moment.</p>` +
  `${cards.join('')}<footer>34 Other Street, Al Sajaa, Sharjah, UAE</footer>${pushed('{"auctions":[],"auctioneer":"SECRET-NAME"}')}</body></html>`;

test('the join page announces the sales to come, each on its card: its day and hours, its place, how many cars', () => {
  const two = (first: boolean) => joinPage(card(1875, 'Sat, 19 Dec 2026', '06:45 PM - 02:00 AM', { first }), card(1901, 'Mon, 21 Dec 2026', '05:00 PM – 11:30 PM', { total: 1204, place: '', first }));
  for (const first of [false, true])
    assert.deepEqual(
      readCards(two(first)),
      [
        { id: 1875, startsAt: '2026-12-19T14:45:00.000Z', endsAt: '2026-12-19T22:00:00.000Z', place: ROAD, total: 120 },
        // Its card gives no place: the one at the foot of the page is not taken for it when the link ends the card.
        { id: 1901, startsAt: '2026-12-21T13:00:00.000Z', endsAt: '2026-12-21T19:30:00.000Z', place: first ? '34 Other Street, Al Sajaa, Sharjah, UAE' : null, total: 1204 },
      ],
      first ? 'the link first' : 'the link last',
    );
  // On the day itself, and however it names the day.
  const [written] = readCards(joinPage(card(1875, 'Sat, 19 Dec 2026', '06:45 PM - 02:00 AM')));
  for (const day of ['Today, 19 Dec 2026', 'Tomorrow, 19 Dec 2026', 'Saturday, 19 December 2026', '19 Dec 2026'])
    assert.deepEqual(readCards(joinPage(card(1875, day, '06:45 PM - 02:00 AM'))), [written], day);
  assert.deepEqual(readCards(joinPage()), []);
  assert.deepEqual(readCards(pushed('10:E{"digest":"NEXT_REDIRECT;replace;/auctions/live/join/a1b2;307;"}')), [], 'it leads to the only room open');
  // A card whose day is written in another way: the sale is there to come all the same, and its own page says when.
  const odd = joinPage('<div>Tomorrow evening <a href="https://marhabaauctions.com/auctions/live/1901">View Vehicles</a><a href="/auctions/live/1901">Photos</a></div>');
  assert.deepEqual(readCards(odd), [{ id: 1901, startsAt: null, endsAt: null, place: null, total: null }]);
  // What the log quotes of it: the card, however long the site's menus are, and never what the page keeps in its data.
  const said = besideCard(odd.replace('<nav>', `<nav>${'<a href="/vehicles">Menu</a>'.repeat(200)}`), 1901);
  assert.match(said, /Tomorrow evening §1901§ View Vehicles/);
  assert.ok(said.length <= 600 && !said.includes('SECRET'), said);
  assert.equal(besideCard(odd, 1902), '');
});

test('what a card adds to a sale, and which cards are news', () => {
  const at = Date.parse('2026-12-18T09:00:00.000Z');
  const [saturday] = readCards(joinPage(card(1875, 'Sat, 19 Dec 2026', '06:45 PM - 02:00 AM')));
  assert.ok(saturday);
  const known = { id: 1875, startsAt: saturday.startsAt, endsAt: null, branch: 'Example Branch', total: 80, runs: { '1': { run: 1, yard: null } }, abroad: null };
  assert.deepEqual(withCard(undefined, saturday, at), { id: 1875, startsAt: saturday.startsAt, endsAt: saturday.endsAt, branch: ROAD, total: 120, runs: {}, abroad: null });
  assert.deepEqual(withCard(known, saturday, at), { ...known, endsAt: saturday.endsAt }, 'its end, which its page does not say');
  assert.equal(withCard({ ...known, endsAt: saturday.endsAt }, saturday, at), null);
  assert.deepEqual(withCard({ ...known, startsAt: '2026-12-11T14:45:00.000Z' }, saturday, at)?.startsAt, saturday.startsAt, 'one of a day gone by');
  assert.equal(withCard({ ...known, startsAt: '2026-12-20T14:45:00.000Z' }, saturday, at), null, 'its own page knows better which day to come it is');
  assert.equal(withCard(undefined, { ...saturday, startsAt: null }, at), null);
  assert.equal(withCard(undefined, saturday, Date.parse('2026-12-19T15:00:00.000Z')), null, 'it has begun');

  const news = (sale: { startsAt: string | null; abroad?: boolean } | null, c = saturday) => cardsNew([c], sale ? [{ id: 1875, ...sale }] : [], at).length === 1;
  assert.equal(news(null), true);
  assert.equal(news({ startsAt: null }), true);
  assert.equal(news({ startsAt: '2026-12-11T14:45:00.000Z' }), true);
  assert.equal(news({ startsAt: '2026-12-19T13:00:00.000Z' }), true, 'at another hour');
  assert.equal(news({ startsAt: saturday.startsAt }), false);
  assert.equal(news({ startsAt: '2026-12-19T13:00:00.000Z', abroad: true }), false, 'held abroad: left aside');
  assert.equal(news({ startsAt: '2026-12-11T13:00:00.000Z', abroad: true }), true, 'its number is of another day since');
  const silent = { ...saturday, startsAt: null };
  assert.equal(news({ startsAt: '2026-12-20T13:00:00.000Z' }, silent), false);
  assert.equal(news({ startsAt: '2026-12-11T14:45:00.000Z' }, silent), true);
});

/** A sale in the data of the calendar's page. */
const onCalendar = (new_index: number | string | null, day: string, hour: string, over: Record<string, unknown> = {}) => ({
  _id: 'a1b2'.repeat(6),
  new_index,
  country: 'UAE',
  auctioneer: 'SECRET-NAME',
  listed_whatsapp_blast_by: 'SECRET-NAME',
  auction_date: day,
  auction_time: hour,
  auction_end_date: day,
  auction_end_time: '23:30',
  location_id: '12 Some Road, Industrial Area-2, Sharjah, UAE',
  totalvehicles: 120,
  show_in_list: true,
  status: 1,
  ...over,
});
const calendarPage = (...sales: unknown[]) => `<html><body><h1>Calendar</h1>${pushed(`7:["$","$L2a",null,{"initialAuctions":${JSON.stringify(sales)},"initialRegion":"uae"}]`)}</body></html>`;

test('the calendar gives its sales by its data: number, day and hours, place, how many cars; who holds one is not read', () => {
  const all = readCalendar(
    calendarPage(
      onCalendar(1901, '2026-12-19', '17:30'),
      onCalendar('1902', '2026-12-20', '18:45:00', { auction_end_date: '2026-12-21', auction_end_time: '02:00', totalvehicles: '80' }),
      onCalendar(null, '2026-12-21', '17:00', { totalvehicles: 0, auction_end_time: null }),
      onCalendar(1876, '2026-12-22', '17:00', { country: 'Oman' }),
      onCalendar(1877, '2026-12-23', '17:00', { show_in_list: false, status: 0 }),
      onCalendar(1878, '', ''),
    ),
  );
  const place = '12 Some Road, Industrial Area-2, Sharjah, UAE';
  assert.deepEqual(all, [
    { id: 1901, startsAt: '2026-12-19T13:30:00.000Z', endsAt: '2026-12-19T19:30:00.000Z', place, total: 120, abroad: false, note: '' },
    { id: 1902, startsAt: '2026-12-20T14:45:00.000Z', endsAt: '2026-12-20T22:00:00.000Z', place, total: 80, abroad: false, note: '' },
    { id: null, startsAt: '2026-12-21T13:00:00.000Z', endsAt: null, place, total: null, abroad: false, note: '' },
    { id: 1876, startsAt: '2026-12-22T13:00:00.000Z', endsAt: '2026-12-22T19:30:00.000Z', place, total: 120, abroad: true, note: 'in Oman' },
    { id: 1877, startsAt: '2026-12-23T13:00:00.000Z', endsAt: '2026-12-23T19:30:00.000Z', place, total: 120, abroad: false, note: 'not shown, status 0' },
    { id: 1878, startsAt: null, endsAt: null, place, total: 120, abroad: false, note: '' },
  ]);
  assert.ok(!JSON.stringify(all).includes('SECRET'));
  assert.equal(readCalendar('<html><body>Something else</body></html>'), null);
  assert.deepEqual(readCalendar(calendarPage()), []);
  // What is written there for the place may be a number of its own; another country's letters are not the UAE's.
  const [one] = readCalendar(calendarPage(onCalendar(1903, '2026-12-24', '17:00', { location_id: 'a1b2'.repeat(6), country: 'Bahrain' })))!;
  assert.deepEqual([one!.place, one!.abroad, one!.note], [null, true, 'in Bahrain']);
  // Its day and hour stand there twice: the first counts, the log tells the other.
  const [two] = readCalendar(calendarPage(onCalendar(1903, '2026-12-24', '17:00', { auction_datetime: '2026-12-24 18:00:00' })))!;
  assert.deepEqual([two!.startsAt, two!.note], ['2026-12-24T13:00:00.000Z', 'also 2026-12-24 18:00']);

  // It announces the sales of the UAE it shows, with a number, until they begin.
  const at = (time: string) => Date.parse(`2026-12-${time}:00.000Z`);
  assert.deepEqual(calendarCards(all!, at('18T09:00')).map((c) => [c.id, c.startsAt, c.total]), [[1901, '2026-12-19T13:30:00.000Z', 120], [1902, '2026-12-20T14:45:00.000Z', 80]]);
  assert.deepEqual(calendarCards(all!, at('19T13:30')).map((c) => c.id), [1902]);
  // It says which sales it lacks for the months it has.
  assert.equal(calendarHas(all!, '2026-12-31T13:00:00.000Z'), true);
  assert.equal(calendarHas(all!, '2026-12-31T20:30:00.000Z'), false, 'January in Dubai');
  assert.equal(calendarHas([], '2026-12-31T13:00:00.000Z'), false);

  // The hour it gives, on the same day, is the sale's until it begins.
  const sale = { id: 1901, startsAt: '2026-12-19T13:00:00.000Z', endsAt: null, branch: 'Example Branch', total: null, runs: {} };
  const [card] = calendarCards(all!, at('18T09:00'));
  assert.deepEqual(asCalendar(sale, card, at('19T13:10')), { ...sale, startsAt: '2026-12-19T13:30:00.000Z', endsAt: '2026-12-19T19:30:00.000Z', total: 120 });
  assert.equal(asCalendar(sale, card, at('19T13:30')), sale, 'it has begun');
  assert.equal(asCalendar(sale, undefined, at('18T09:00')), sale);
  const other = { ...sale, startsAt: '2026-12-21T13:00:00.000Z' };
  assert.equal(asCalendar(other, card, at('18T09:00')), other, 'on another day');
});

test('a reading during a sale does not change the sale', async () => {
  const store = openStore(':memory:');
  const cars: Site['cars'] = { '2016-nissan-rogue-12345': { html: page('2016-nissan-rogue-12345'), lastmod: '2026-12-17T00:00:00.000Z' } };
  const list: Site['list'] = [{ permalink: '2016-nissan-rogue-12345', day: '2026-12-18' }];
  try {
    await readAt(store, { cars, list, sales: SALES }, '2026-12-18T09:00:00.000Z');
    const kept = store.mhSales().find((s) => s.id === 1874);
    assert.equal(kept?.total, 3);
    const during = { ...SALES, 1874: salePage('<span>Fri, 18 Dec 2026</span><span>06:30 PM (UAE)</span>', '{"totalCount":0,"initialData":[]}') };
    const res = await readAt(store, { cars, list, sales: during }, '2026-12-18T15:30:00.000Z');
    assert.ok(res.seen.includes(`${B}/auctions/live/1874`));
    const after = store.mhSales().find((s) => s.id === 1874);
    assert.deepEqual(
      { startsAt: after?.startsAt, endsAt: after?.endsAt, total: after?.total, runs: after?.runs },
      { startsAt: kept?.startsAt, endsAt: kept?.endsAt, total: 3, runs: kept?.runs },
    );
  } finally {
    store.close();
  }
});

test('a photo as the live room shows it is the one of the car lists, from either picture server; what the room shows for want of one is none', () => {
  for (const url of [
    'https://cdn.marhabaauctions.com/uploads/vehicle/made-up-1.jpg', 'https://api.marhabaauctions.com/uploads/vehicle/made-up-1.jpg', 'https://cdn.marhabaauctions.com/made-up-1.jpg',
    'https://cdn.marhabaauctions.com/uploads/vehicle/2026/12/made-up-1.jpg',
  ])
    assert.equal(mhPhotoIn(url), 'https://api.marhabaauctions.com/made-up-1.jpg', url);
  assert.equal(mhPhotoIn('https://cdn.marhabaauctions.com/uploads/vehicle/made-up-2.WEBP'), 'https://api.marhabaauctions.com/made-up-2.WEBP');
  for (const url of [
    'https://cdn.marhabaauctions.com/uploads/public/default.jpg', 'https://api.marhabaauctions.com/uploads/public/hero.png', 'http://cdn.marhabaauctions.com/made-up-1.jpg',
    'https://marhabaauctions.com/made-up-1.jpg', 'https://cdn.example.com/made-up-1.jpg', 'https://cdn.marhabaauctions.com.example.com/made-up-1.jpg', 'https://cdn.marhabaauctions.com/../made-up-1.jpg',
    'https://cdn.marhabaauctions.com/made-up-1.svg', 'https://cdn.marhabaauctions.com/made-up-1.jpg?w=1', 'https://cdn.marhabaauctions.com/a%20b.jpg', 'data:image/jpeg;base64,AA', '',
  ])
    assert.equal(mhPhotoIn(url), null, url);
});

test('sitemaps and car numbers', () => {
  assert.deepEqual(
    readSitemap('<urlset><url><loc>https://marhabaauctions.com/vehicles/2016-nissan-rogue-12345</loc><lastmod>2026-12-17T00:00:00.000Z</lastmod></url><url><loc>https://marhabaauctions.com/vehicles/kia-sorento-68075</loc></url></urlset>'),
    [
      { url: 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-12345', lastmod: '2026-12-17T00:00:00.000Z' },
      { url: 'https://marhabaauctions.com/vehicles/kia-sorento-68075', lastmod: null },
    ],
  );
  assert.equal(idOf('kia-sorento-68075'), 68075);
  assert.equal(idOf('no-number-here'), null);
  assert.equal(dubaiDay(new Date('2026-12-17T21:00:00Z')), '2026-12-18', 'Dubai is four hours ahead');
});

/** What a car list shows of a car besides its address and the day of its sale, and what else it holds. */
const LISTED = {
  year: 2016,
  make_title: 'NISSAN',
  model_title: 'ROGUE',
  engine_type: '2.5L',
  cylinders: '4',
  drive_type: 'AWD',
  body_type: 'SUV',
  exterior_color: 'WHITE',
  odometer: '81,250',
  odometer_type: 'Miles',
  specification: 'AMERICAN',
  primary_damage: 'Front End',
  highlights1_title: 'RUN & DRIVE',
  bid_starting: 1200,
  latest_prebid: 0,
  featured_image: 'aaa.jpg',
  vehicle_type: 1,
  v_status: 'Listed-Ready',
  vin: 'SECRET-VIN',
  vin_asterisk: 'SECRET-VIN-2',
  reserve_price: 'SECRET-RESERVE',
};
interface Item {
  permalink: string;
  day: string | null;
  /** What the list shows of it; none: a car the test does not look at. */
  car?: Record<string, unknown>;
}
/** A page of the car lists: its cars, with everything else a list holds. */
const listPage = (items: Item[], last: number) => {
  const cars = items.map((x, i) => ({
    _id: `l${i}`,
    permalink: x.permalink,
    auction_date: x.day ?? '',
    vin: 'SECRET-VIN',
    vin_asterisk: 'SECRET-VIN-2',
    reserve_price: 'SECRET-RESERVE',
    latest_prebid: 1500,
    v_status: 'Listed-Ready',
    ...x.car,
  }));
  const links = Array.from({ length: last - 1 }, (_, k) => `<a href="/vehicles/page/${k + 2}">${k + 2}</a>`).join('');
  return `<html><body><h1>Vehicles</h1>${links}${pushed(`5:["$","div",null,{"vehicles":${JSON.stringify(cars)},"total":${items.length}}]`)}</body></html>`;
};

test('a page of the car lists gives each car’s address, its sale day and its own facts, nothing else', () => {
  const page = listPage(
    [
      { permalink: '2016-nissan-rogue-12345', day: '2026-12-18', car: LISTED },
      { permalink: '2015-kia-optima-22222', day: null },
      { permalink: '2016-nissan-rogue-12345', day: '2026-12-18' },
      { permalink: '2014-toyota-camry-23456', day: '2026-12-20', car: { ...LISTED, market_region: 'Oman', featured_image: '../aaa.jpg', bid_increment: 50 } },
    ],
    69,
  );
  const list = readList(page);
  assert.deepEqual(
    list.cars.map((c) => [c.id, c.permalink, c.saleDay, c.abroad]),
    [
      [12345, '2016-nissan-rogue-12345', '2026-12-18', null],
      [22222, '2015-kia-optima-22222', null, null],
      [23456, '2014-toyota-camry-23456', '2026-12-20', true],
    ],
  );
  assert.deepEqual(list.cars[0]?.car, {
    id: 12345,
    permalink: '2016-nissan-rogue-12345',
    url: 'https://marhabaauctions.com/vehicles/2016-nissan-rogue-12345',
    lot: null,
    // The list gives the day of the sale, not its number.
    saleId: null,
    saleDay: '2026-12-18',
    saleTime: null,
    year: 2016,
    make: 'NISSAN',
    model: 'ROGUE',
    engine: '2.5L',
    gearbox: null,
    fuel: null,
    drive: 'AWD',
    body: 'SUV',
    cylinders: '4',
    color: 'WHITE',
    interior: null,
    odometer: 81250,
    unit: 'mi',
    spec: 'AMERICAN',
    damage: ['Front End'],
    tags: ['RUN & DRIVE'],
    keys: null,
    testDrive: null,
    warranty: null,
    startBid: 1200,
    step: 500,
    prebid: 0,
    buyerFee: false,
    status: 'Listed-Ready',
    sold: false,
    type: 1,
    photos: ['https://api.marhabaauctions.com/aaa.jpg'],
    // Nothing says where it stands.
    oman: null,
    listed: true,
  });
  assert.deepEqual([list.cars[2]?.car.photos, list.cars[2]?.car.step, list.cars[2]?.car.oman], [[], 50, true], 'a photo by its plain file name only; the step it says');
  assert.equal(list.lastPage, 69);
  assert.doesNotMatch(JSON.stringify(list), /SECRET/);
  assert.deepEqual(
    readList(
      listPage(
        [
          { permalink: '2016-nissan-rogue-12345', day: '2026-12-18', car: { v_status: 'Participating', vehicle_status: 1, is_in_live: 0 } },
          { permalink: '2015-kia-optima-22222', day: '2026-12-18', car: { v_status: null, vehicle_auction_status: 'Participating', vehicle_status: 1, is_in_live: 1 } },
          { permalink: '2014-toyota-camry-23456', day: '2026-12-18', car: { vehicle_status: 0, is_in_live: 0 } },
          { permalink: '2012-lexus-is-250-44444', day: '2026-12-18', car: { v_status: null } },
        ],
        1,
      ),
    ).cars.map((c) => [c.waits, c.state]),
    [[true, 'Participating 1/0'], [true, 'Participating 1/1'], [false, 'Listed-Ready 0/0'], [false, '? ?/?']],
    'whether it waits for its turn, and what the list says of that',
  );
  assert.deepEqual(readList('<html>Not found</html>'), { cars: [], lastPage: 1 });
  assert.deepEqual(
    readList(listPage([{ permalink: 'kia-sorento-12349', day: '2026-12-20T00:00:00.000Z' }], 1)).cars.map((c) => [c.id, c.saleDay]),
    [[12349, '2026-12-20']],
  );
});

test('the car lists are read every two hours, once more just before a sale in the UAE, and again and again while it runs', () => {
  const day = (time: string) => `2026-12-18T${time}:00.000Z`;
  const at = (time: string) => Date.parse(day(time));
  const tonight = { id: 1874, startsAt: day('14:45'), endsAt: day('22:00'), abroad: false };
  const due = (last: string | null, now: string, sales = [tonight], every?: number) => listsDue(last && day(last), sales, at(now), every);
  assert.equal(due(null, '10:00', [], 7_200_000), true, 'never read');
  assert.equal(due('08:30', '10:00', [], 7_200_000), false);
  assert.equal(due('08:00', '10:00', [], 7_200_000), true);
  assert.equal(due('10:00', '14:15'), false, 'not yet: half an hour before the sale');
  assert.equal(due('14:05', '14:20'), true, 'just before it');
  assert.equal(due('14:20', '14:44'), false, 'once');
  assert.equal(due('14:20', '14:45'), true, 'as it starts');
  assert.equal(due('14:45', '15:05'), false);
  assert.equal(due('14:45', '15:10'), true, 'while it runs');
  assert.equal(due('21:30', '21:59'), true);
  assert.equal(due('21:30', '22:00'), false, 'over, as its page announced');
  assert.equal(due('14:05', '14:20', [{ ...tonight, abroad: true }]), false, 'a sale in Oman');
  assert.equal(due('14:05', '14:20', [{ ...tonight, off: day('13:00') } as typeof tonight]), false, 'a sale taken off');
  assert.equal(due('18:00', '22:30', [{ ...tonight, endsAt: null as unknown as string }]), true, 'eight hours when its page does not say');
});

test('the car lists are read past the end a sale announced while its cars still come up, and a little after it was seen to end', () => {
  const day = (time: string) => `2026-12-18T${time}:00.000Z`;
  const tonight = { id: 1874, startsAt: day('14:45'), endsAt: day('22:00'), abroad: false };
  const due = (last: string, now: string, { waiting = [5, 6, 7], turned = true, moved = last, over }: { waiting?: number[]; turned?: boolean; moved?: string; over?: string } = {}) =>
    listsDue(day(last), [tonight], Date.parse(day(now)), undefined, {
      turns: new Map([[1874, { sale: 1874, at: day(last), waiting, most: 20, turned, movedAt: day(moved) }]]),
      ends: new Map(over ? [[1874, day(over)]] : []),
    });
  assert.deepEqual([due('21:50', '22:14'), due('21:50', '22:15')], [false, true], 'cars wait, and others had their turn a moment ago');
  assert.equal(due('22:15', '22:45', { moved: '21:10' }), false, 'nothing has moved for an hour and a half');
  assert.equal(due('21:50', '22:15', { waiting: [] }), false);
  assert.equal(due('21:50', '22:15', { turned: false }), false, 'that word was not seen to follow the turns');
  // Seen to end at 18:00: once more twenty-five minutes later, then only if cars wait, for a while.
  const over = { over: '18:00', waiting: [] };
  assert.deepEqual([due('17:40', '18:10', over), due('17:40', '18:25', over), due('18:25', '18:50', over)], [false, true, false]);
  assert.deepEqual([due('18:25', '18:50', { over: '18:00' }), due('19:05', '19:30', { over: '18:00' })], [true, false]);
  assert.equal(due('19:00', '19:30', { over: '23:30' }), true, 'its end was put off: it goes on');
});

// ---------------------------------------------------------------- whole readings, against a stand-in of the site

const B = 'https://marhabaauctions.com';
const SALES = {
  1874: salePage('<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>', '{"totalCount":3,"initialData":[]}'),
  1870: salePage('<span>Fri, 11 Dec 2026</span><span>06:45 PM (UAE)</span>', '{"totalCount":200,"initialData":[]}'),
  1875: salePage('<span>Sun, 20 Dec 2026</span><span>05:00 PM (UAE)</span>', '{"totalCount":80,"initialData":[]}'),
};
interface Site {
  /** Car pages by address, with the day each last changed (none: the newest pages). */
  cars: Record<string, { html: string; lastmod?: string }>;
  /** What the car lists show, two cars a page. */
  list: Item[];
  /** The sale pages, by sale. */
  sales: Record<number, string>;
  /** Sale pages the sitemap does not name yet. */
  unlisted?: Record<number, string>;
  /** Other addresses: the join page, run lists, a page of the car lists that comes empty. */
  files?: Record<string, string | Uint8Array>;
  /** Sales to come whose page shows their cars, and takes its own filters. */
  halls?: Record<number, Hall>;
  /** What happens as an address is asked for. */
  asked?: (url: string) => void;
}
/** A sale to come as its page shows it: its words, and all its cars with the run number of each. */
interface Hall {
  words: string;
  cars: { permalink: string; run: number; car?: Record<string, unknown> }[];
}
/** That page, asked for a part of its cars or not: it counts them, and shows the first twelve in the order they come up. */
function hallPage({ words, cars }: Hall, q: URLSearchParams): string {
  const rows = cars.map((x) => ({ _id: `s${x.run}`, permalink: x.permalink, orderNo: x.run, auction_date: '2026-12-18', future_price: 'SECRET-PRICE', ...LISTED, ...x.car }));
  const [from, to] = [Number(q.get('yearFrom') ?? 0), Number(q.get('yearTo') ?? 9999)];
  const is = (name: string, value: unknown) => !q.get(name) || q.get(name) === value;
  const those = rows.filter((r) => r.year >= from && r.year <= to && is('bodyType', r.body_type) && is('make', r.make_title) && is('model', r.model_title)).sort((a, b) => a.orderNo - b.orderNo);
  return salePage(words, JSON.stringify({ totalCount: those.length, initialData: those.slice(0, 12) }));
}
function site(s: Site) {
  const seen: string[] = [];
  const per = 2;
  const last = Math.max(1, Math.ceil(s.list.length / per));
  const lists: Record<string, string> = {};
  for (let n = 1; n <= last; n++) lists[n === 1 ? `${B}/vehicles` : `${B}/vehicles/page/${n}`] = listPage(s.list.slice((n - 1) * per, n * per), last);
  const pages: Record<string, string | Uint8Array> = {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap><sitemap><loc>${B}/sitemap-sold.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-auctions.xml`]: `<urlset>${Object.keys(s.sales)
      .map((id) => `<url><loc>${B}/auctions/live/${id}</loc></url>`)
      .join('')}</urlset>`,
    [`${B}/sitemap-vehicles-1.xml`]: `<urlset>${Object.entries(s.cars)
      .map(([p, c]) => `<url><loc>${B}/vehicles/${p}</loc>${c.lastmod ? `<lastmod>${c.lastmod}</lastmod>` : ''}</url>`)
      .join('')}</urlset>`,
    ...Object.fromEntries(Object.entries({ ...s.sales, ...s.unlisted }).map(([id, html]) => [`${B}/auctions/live/${id}`, html])),
    ...lists,
    ...Object.fromEntries(Object.entries(s.cars).map(([p, c]) => [`${B}/vehicles/${p}`, c.html])),
    ...s.files,
  };
  const fetchStub = (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    s.asked?.(url);
    const m = /\/auctions\/live\/(\d+)(?:\?(.*))?$/.exec(url);
    const hall = m && s.halls?.[Number(m[1])];
    const body = hall ? hallPage(hall, new URLSearchParams(m[2] ?? '')) : pages[url];
    return body === undefined ? new Response('not found', { status: 404 }) : new Response(body, { status: 200 });
  }) as typeof fetch;
  const carPagesRead = () => seen.filter((u) => /\/vehicles\/[a-z0-9-]+-\d+$/.test(u)).map((u) => u.slice(`${B}/vehicles/`.length));
  return { seen, fetchStub, carPagesRead };
}

/** Reads the stand-in site at a moment. */
async function readAt(store: ReturnType<typeof openStore>, s: Site, when: string, more: Omit<MhOptions, 'now'> = {}) {
  const real = globalThis.fetch;
  const one = site(s);
  globalThis.fetch = one.fetchStub;
  try {
    const res = await pullMarhaba(store, { now: () => new Date(when), ...more });
    return { res, ...one };
  } finally {
    globalThis.fetch = real;
  }
}

const page = (permalink: string, over: Record<string, unknown> = {}) => carPage({ permalink, ...over });
const NEW = '2025-kia-k5-55555';

test('a reading opens the pages of the cars whose sale has not begun, and never another', async () => {
  const store = openStore(':memory:');
  const cars: Site['cars'] = {
    '2016-nissan-rogue-12345': { html: page('2016-nissan-rogue-12345'), lastmod: '2026-12-17T00:00:00.000Z' },
    // Sold: the lists no longer show it. Its page holds its buyer.
    '2015-kia-optima-22222': { html: page('2015-kia-optima-22222', { sold: [{ payment_name: 'SECRET' }], auction_date: '2026-12-16' }), lastmod: '2026-12-16T00:00:00.000Z' },
    // Offered in March, not sold, in no sale since.
    '2009-toyota-camry-33333': { html: page('2009-toyota-camry-33333', { auction_date: '2026-03-05' }), lastmod: '2026-03-02T00:00:00.000Z' },
    '2012-lexus-is-250-44444': { html: page('2012-lexus-is-250-44444'), lastmod: '2026-02-01T00:00:00.000Z' },
    // The newest pages have no date in the sitemap yet.
    [NEW]: { html: page(NEW) },
    // In the sale of the day before: changed recently, but its sale is over.
    '2018-honda-accord-66666': { html: page('2018-honda-accord-66666', { auction_date: '2026-12-17' }), lastmod: '2026-12-17T00:00:00.000Z' },
  };
  const list: Site['list'] = [
    { permalink: '2016-nissan-rogue-12345', day: '2026-12-18' },
    { permalink: '2009-toyota-camry-33333', day: '2026-03-05' },
    { permalink: '2012-lexus-is-250-44444', day: '2026-12-18' },
    { permalink: NEW, day: '2026-12-18' },
    { permalink: '2018-honda-accord-66666', day: '2026-12-17' },
  ];
  // The sale of the 18th shows the Lexus first.
  const sales = {
    ...SALES,
    1874: salePage(
      '<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>',
      '{"totalCount":3,"initialData":[{"_id":"a","permalink":"2012-lexus-is-250-44444","orderNo":1,"warehouse_name":"Saja auction yard"}]}',
    ),
  };
  try {
    // At 02:30 on the 18th in Dubai: tonight's sale begins at 18:45.
    const one = await readAt(store, { cars, list, sales }, '2026-12-17T22:30:00Z');
    assert.equal(one.res.sales, 3);
    assert.equal(one.res.listPages, 3, 'the lists, page after page, to the last');
    assert.equal(one.res.listCars, 5);
    assert.ok(one.seen.indexOf(`${B}/vehicles`) < one.seen.indexOf(`${B}/vehicles/page/2`));
    assert.equal(one.res.listed, 6);
    assert.deepEqual(one.carPagesRead(), ['2012-lexus-is-250-44444', NEW, '2016-nissan-rogue-12345'], 'the first of a sale, then the newest pages');
    assert.ok(!one.seen.some((u) => /sitemap-sold|\/api\//.test(u)), 'no sold-car sitemap, no API');
    assert.equal(one.res.added, 3);
    assert.equal(one.res.late, 0);
    assert.equal(one.res.upcoming, 3);
    assert.deepEqual(
      store.mhCars('2026-12-18').map((c) => c.id),
      [12345, 44444, 55555],
    );
    assert.deepEqual(
      store.mhSales().map((s) => [s.id, s.startsAt]),
      [
        [1870, '2026-12-11T14:45:00.000Z'],
        [1874, '2026-12-18T14:45:00.000Z'],
        [1875, '2026-12-20T13:00:00.000Z'],
      ],
    );

    // An hour later: nothing changed, nothing to read, the lists not read again yet; then a car leaves the site.
    const two = await readAt(store, { cars, list, sales }, '2026-12-17T23:30:00Z');
    assert.equal(two.res.read, 0, 'nothing changed: nothing to read');
    assert.equal(two.res.listPages, 0, 'the lists, every two hours');
    assert.ok(!two.seen.includes(`${B}/auctions/live/1870`), 'a sale over for a day is not read again');
    const { ['2016-nissan-rogue-12345']: _gone, ...rest } = cars;
    const three = await readAt(store, { cars: rest, list, sales }, '2026-12-17T23:45:00Z');
    assert.equal(three.res.gone, 0, 'the sitemap no longer names it, but the lists still show it');
    assert.equal(store.mhCars('2026-12-18').length, 3);

    // Hours later, the cars still to be sold are read again (the sitemaps give the day of a change, not its hour). The lists,
    // read again, no longer show the Nissan either: it is gone.
    const fewer = list.filter((x) => x.permalink !== '2016-nissan-rogue-12345');
    const four = await readAt(store, { cars: rest, list: fewer, sales }, '2026-12-18T06:00:00Z', { maxAgeH: 6 });
    assert.deepEqual(four.carPagesRead().sort(), ['2012-lexus-is-250-44444', NEW].sort());
    assert.equal(four.res.listPages, 2, 'the lists again, two hours on');
    assert.equal(four.res.gone, 1);
    assert.deepEqual(
      store.mhCars('2026-12-18').map((c) => c.id),
      [44444, 55555],
    );

    // The sale has begun: the Lexus is sold, the Kia is not. Their pages changed; neither is opened, nor ever again.
    const sold = {
      ...rest,
      '2012-lexus-is-250-44444': { html: page('2012-lexus-is-250-44444', { sold: [{ payment_name: 'SECRET' }] }), lastmod: '2026-12-18T15:00:00.000Z' },
      [NEW]: { html: page(NEW), lastmod: '2026-12-18T15:00:00.000Z' },
    };
    const during = list.filter((x) => x.permalink !== '2012-lexus-is-250-44444' && x.permalink !== '2016-nissan-rogue-12345');
    const five = await readAt(store, { cars: sold, list: during, sales }, '2026-12-18T15:00:00Z');
    assert.deepEqual(five.carPagesRead(), [], 'no page of a car whose sale has begun');
    assert.equal(five.res.held, 2);
    assert.equal(five.res.listLeft, 1, 'the sold car left the lists');
    const after = await readAt(store, { cars: sold, list: during, sales }, '2026-12-19T09:00:00Z', { maxAgeH: 6 });
    assert.deepEqual(after.carPagesRead(), [], 'nor once it is over');

    const raw = ['mh_cars', 'mh_sales', 'mh_list', 'mh_runs'].map((t) => JSON.stringify(store.db.prepare(`SELECT * FROM ${t}`).all())).join('');
    assert.doesNotMatch(raw, /SECRET/, 'the store holds nothing but the cars');
  } finally {
    store.close();
  }
});

test('a car back in a later sale is read before it, and keeps the earlier one as a pass; a car moved before its sale keeps none', async () => {
  const store = openStore(':memory:');
  const rogue = '2016-nissan-rogue-12345';
  const optima = '2015-kia-optima-22222';
  try {
    // The morning of the 18th: the Nissan goes tonight, the Kia on the 20th.
    await readAt(
      store,
      {
        cars: {
          [rogue]: { html: page(rogue, { bid_starting: 1200 }), lastmod: '2026-12-17T00:00:00.000Z' },
          [optima]: { html: page(optima, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 3000 }), lastmod: '2026-12-17T00:00:00.000Z' },
        },
        list: [
          { permalink: rogue, day: '2026-12-18' },
          { permalink: optima, day: '2026-12-20' },
        ],
        sales: SALES,
      },
      '2026-12-18T06:00:00Z',
    );
    // The next morning: the Nissan, not sold, is in the sale of the 20th at a lower start; the Kia moved to the 22nd.
    const next = await readAt(
      store,
      {
        cars: {
          [rogue]: { html: page(rogue, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 900 }), lastmod: '2026-12-19T00:00:00.000Z' },
          [optima]: { html: page(optima, { auction_index: 1877, auction_date: '2026-12-22', bid_starting: 3000 }), lastmod: '2026-12-19T00:00:00.000Z' },
        },
        list: [
          { permalink: rogue, day: '2026-12-20' },
          { permalink: optima, day: '2026-12-22' },
        ],
        sales: SALES,
      },
      '2026-12-19T06:00:00Z',
    );
    assert.deepEqual(next.carPagesRead().sort(), [optima, rogue].sort());
    assert.equal(next.res.rerun, 1);
    const runs = store.mhRuns();
    assert.deepEqual(runs.get(12345), [
      { saleDay: '2026-12-18', saleId: 1874, startBid: 1200, prebid: 1500 },
      { saleDay: '2026-12-20', saleId: 1875, startBid: 900, prebid: 1500 },
    ]);
    assert.deepEqual(runs.get(22222), [{ saleDay: '2026-12-22', saleId: 1877, startBid: 3000, prebid: 1500 }], 'moved before its sale: not a pass');
  } finally {
    store.close();
  }
});

/** Every car the site would show at a moment: its number, its sale, whether its page was read, and its starting price. */
async function shownAt(store: ReturnType<typeof openStore>, when: string) {
  const { mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  return mhShownLots(store, indexListings([]), undefined, Date.parse(when)).map(({ view }) => view);
}
const ROGUE = '2016-nissan-rogue-12345';
const CAMRY = '2014-toyota-camry-23456';
const ALTIMA = '2016-nissan-rogue-12346';
/** Nothing private in what a store holds of Marhaba. */
const holdsNoSecret = (store: ReturnType<typeof openStore>) =>
  assert.doesNotMatch(['mh_cars', 'mh_sales', 'mh_list', 'mh_runs'].map((t) => JSON.stringify(store.db.prepare(`SELECT * FROM ${t}`).all())).join(''), /SECRET/);

test('a car the sitemap does not name yet is read before its sale; one added once it has begun is known by the lists alone', async () => {
  const store = openStore(':memory:');
  // The sitemap names the Nissan only. The Toyota is new: the lists alone show it.
  const cars: Site['cars'] = { [ROGUE]: { html: page(ROGUE), lastmod: '2026-12-17T00:00:00.000Z' } };
  const camry = page(CAMRY, { make_title: 'TOYOTA', model_title: 'CAMRY', year: 2014 });
  const first: Item[] = [
    { permalink: ROGUE, day: '2026-12-18', car: LISTED },
    { permalink: CAMRY, day: '2026-12-18', car: { ...LISTED, make_title: 'TOYOTA', model_title: 'CAMRY', year: 2014 } },
  ];
  try {
    const before = await readAt(store, { cars, list: first, sales: SALES, files: { [`${B}/vehicles/${CAMRY}`]: camry } }, '2026-12-18T14:25:00Z');
    assert.deepEqual(before.carPagesRead(), [CAMRY, ROGUE], 'both pages, twenty minutes before the sale');
    assert.deepEqual([before.res.added, before.res.filed, before.res.late], [2, 2, 0]);
    const one = await shownAt(store, '2026-12-18T14:30:00Z');
    assert.deepEqual(one.map((v) => [v.id, v.sale?.id, v.detailsAt !== null, v.photos]), [[12345, 1874, true, 2], [23456, 1874, true, 2]]);

    // The sale has begun: the lists show one more car. Its page is never opened, and the list tells what the site shows of it.
    const more: Item[] = [...first, { permalink: ALTIMA, day: '2026-12-18', car: { ...LISTED, model_title: 'ALTIMA', year: 2018 } }];
    const files = { [`${B}/vehicles/${ALTIMA}`]: page(ALTIMA, { sold: [{ payment_name: 'SECRET' }] }) };
    const during = await readAt(store, { cars, list: more, sales: SALES, files }, '2026-12-18T15:00:00Z');
    assert.deepEqual(during.carPagesRead(), []);
    assert.deepEqual([during.res.listPages, during.res.filed, during.res.gone], [2, 1, 0], 'the lists read again half an hour later, as the sale runs');
    const two = await shownAt(store, '2026-12-18T15:10:00Z');
    const added = two.find((v) => v.id === 12346);
    assert.deepEqual([added?.title, added?.km, added?.specs, added?.sale?.id, added?.sale?.start, added?.sale?.run], ['2018 Nissan Altima', 130759, 'us', 1874, 1200, null]);
    assert.deepEqual([added?.detailsAt, added?.photos, added?.keys, added?.flags], [null, 1, null, ['accident']]);
    assert.deepEqual(added?.declared, { damage: ['Front End'], state: ['RUN & DRIVE'] }, 'what the list says, and no more');
    // The page of the Nissan declares light dents too: counted for this one as well, as most cars of the house have some.
    const repairsOf = (id: number) => two.find((v) => v.id === id)?.repairs;
    assert.equal(repairsOf(12346)?.cost, repairsOf(12345)?.cost);
    assert.deepEqual(
      [12345, 12346].map((id) => repairsOf(id)?.lines.find((l) => l.op === 'panel_paint')?.said.map((x) => [x.code, x.words])),
      [
        [['damage', 'Minor Dent/Scratches']],
        [['usual', 'Minor Dent/Scratches']],
      ],
    );

    // It leaves the lists while the sale runs, sold or not: it stays among the cars of the sale, then says that it left them.
    const last = await readAt(store, { cars, list: first, sales: SALES, files }, '2026-12-18T15:30:00Z');
    assert.deepEqual([last.res.listLeft, last.res.gone], [1, 1]);
    assert.deepEqual((await shownAt(store, '2026-12-18T15:40:00Z')).map((v) => v.id), [12345, 12346, 23456]);
    assert.equal((await shownAt(store, '2026-12-19T01:00:00Z')).find((v) => v.id === 12346)?.sale?.left, '2026-12-18T15:30:00.000Z');
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('a car put in a sale that has begun moves there by the lists’ word, with their price; its earlier sale stays a pass when it was held', async () => {
  const store = openStore(':memory:');
  const cars: Site['cars'] = {
    // In the sale of the 11th, over; and in that of the 20th, to come.
    [ROGUE]: { html: page(ROGUE, { auction_index: 1870, auction_date: '2026-12-11', bid_starting: 4000 }), lastmod: '2026-12-10T00:00:00.000Z' },
    [CAMRY]: { html: page(CAMRY, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 7000, make_title: 'TOYOTA', model_title: 'CAMRY' }), lastmod: '2026-12-10T00:00:00.000Z' },
  };
  const listed = (rogue: string, camry: string): Item[] => [
    { permalink: ROGUE, day: rogue, car: { ...LISTED, bid_starting: 2500 } },
    { permalink: CAMRY, day: camry, car: { ...LISTED, bid_starting: 3500, make_title: 'TOYOTA', model_title: 'CAMRY' } },
  ];
  try {
    await readAt(store, { cars, list: listed('2026-12-11', '2026-12-20'), sales: SALES }, '2026-12-11T10:00:00Z');
    assert.equal(store.mhCars('2026-12-11').length, 2);
    // Both are put in the sale of the 18th once it has begun.
    const during = await readAt(store, { cars, list: listed('2026-12-18', '2026-12-18'), sales: SALES }, '2026-12-18T15:10:00Z');
    assert.deepEqual(during.carPagesRead(), []);
    assert.deepEqual([during.res.filed, during.res.rerun], [2, 1]);
    const shown = await shownAt(store, '2026-12-18T15:20:00Z');
    assert.deepEqual(
      shown.map((v) => [v.id, v.sale?.id, v.sale?.start, v.step, v.photos, v.detailsAt !== null, v.sale?.passes?.map((p) => [p.at, p.start]) ?? []]),
      [
        [12345, 1874, 2500, 500, 2, true, [['2026-12-11T14:45:00.000Z', 4000]]],
        [23456, 1874, 3500, 500, 2, true, []],
      ],
      'what their pages said stays, but the price',
    );
    // Not sold, the Toyota is back in the sale of the 20th: its page is read, and tonight's sale is one of its passes.
    const next = await readAt(store, { cars, list: listed('2026-12-18', '2026-12-20'), sales: SALES }, '2026-12-19T06:00:00Z');
    assert.deepEqual(next.carPagesRead(), [CAMRY]);
    assert.deepEqual(store.mhRuns().get(23456)?.map((r) => [r.saleId, r.startBid]), [[1874, 3500], [1875, 7000]]);
  } finally {
    store.close();
  }
});

test('a car sold before and put back in a sale to come is on sale there by the lists’ word; its page is never opened again', async () => {
  const store = openStore(':memory:');
  const RECORDS = [{ winnerid: 'SECRET-NAME', amount: 9000 }];
  const pageOf = (id: number) => `2016-nissan-rogue-${id}`;
  const [FIRST, SECOND, THIRD, FOURTH, FIFTH, SIXTH, SEVENTH] = [pageOf(12341), pageOf(12342), pageOf(12343), pageOf(12344), pageOf(12345), pageOf(12346), pageOf(12347)];
  const cars: Site['cars'] = {
    // Its page, read for the sale of the 11th, says that it is sold; so does that of the second one, already of the sale of the 20th.
    [FIRST]: { html: page(FIRST, { auction_index: 1870, auction_date: '2026-12-11', bid_starting: 4000, vehicle_auction_status: 'Sold', sold: RECORDS }), lastmod: '2026-12-10T00:00:00.000Z' },
    [SECOND]: { html: page(SECOND, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 4000, sold: RECORDS }), lastmod: '2026-12-10T00:00:00.000Z' },
    [THIRD]: { html: page(THIRD, { auction_index: 1875, auction_date: '2026-12-20', sold: RECORDS }), lastmod: '2026-12-10T00:00:00.000Z' },
    [FOURTH]: { html: page(FOURTH, { auction_index: 1870, auction_date: '2026-12-11', vehicle_auction_status: 'Sold', sold: RECORDS }), lastmod: '2026-12-10T00:00:00.000Z' },
    // Sold ahead of its sale: the lists say so as well.
    [FIFTH]: { html: page(FIFTH, { auction_index: 1875, auction_date: '2026-12-20', isSold: 1 }), lastmod: '2026-12-10T00:00:00.000Z' },
  };
  // Two more on the 12th: the page of one is still that of the sale it was sold in; that of the other said nothing of the kind before its sale.
  const NOT_YET = { html: page(SEVENTH, { auction_index: 1870, auction_date: '2026-12-11', bid_starting: 4000 }), lastmod: '2026-12-10T00:00:00.000Z' };
  const LATER: Site['cars'] = {
    [SIXTH]: { html: page(SIXTH, { auction_index: 1870, auction_date: '2026-12-11', bid_starting: 4000, vehicle_auction_status: 'Sold', sold: RECORDS }) },
    [SEVENTH]: { html: page(SEVENTH, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 3000, sold: RECORDS }) },
  };
  const item = (permalink: string, day: string, car: object = {}): Item => ({ permalink, day, car: { ...LISTED, bid_starting: 2500, ...car } });
  const shown = async (when: string) => (await shownAt(store, when)).sort((a, b) => a.id - b.id).map((v) => [v.id, v.sale?.id, v.sale?.start, v.sale?.passes?.map((p) => p.at.slice(0, 10) + (p.sold ? ', sold' : '')) ?? []]);
  try {
    // One sold in the sale it is in is on sale nowhere; one the lists show unsold in a sale to come is, whatever records its page holds.
    const said: string[] = [];
    const first = [item(FIRST, '2026-12-11', { isSold: 1 }), item(SECOND, '2026-12-20'), item(THIRD, '2026-12-20'), item(FOURTH, '2026-12-11', { v_status: 'Sold' }), item(FIFTH, '2026-12-20', { isSold: 1 }), item(SEVENTH, '2026-12-11')];
    const one = await readAt(store, { cars: { ...cars, [SEVENTH]: NOT_YET }, list: first, sales: SALES }, '2026-12-11T10:00:00Z', { say: (m) => said.push(m) });
    assert.deepEqual(one.carPagesRead().sort(), [FIRST, SECOND, THIRD, FOURTH, FIFTH, SEVENTH]);
    assert.deepEqual(await shown('2026-12-11T10:10:00Z'), [[12342, 1875, 4000, []], [12343, 1875, null, []], [12347, 1870, 4000, []]]);
    assert.ok(said.some((m) => m.endsWith('said to be sold, their sale to come or of the day (Listed-Ready ?/?: 2, Sold ?/?: 1)')), said.join('\n'));
    // The first one is back in the sale of the 20th: with the lists' price, and the sale it was in as a pass; not sold there: its page said so before
    // that sale. The sixth and the seventh ones were. The third one is sold again ahead of its sale; the lists say of the fourth one that it is still.
    const changed = Object.fromEntries(Object.entries({ ...cars, ...LATER }).map(([p, c]) => [p, { ...c, lastmod: '2026-12-12T00:00:00.000Z' }]));
    const list = [item(FIRST, '2026-12-20'), item(SECOND, '2026-12-20'), item(THIRD, '2026-12-20', { isSold: 1 }), item(FOURTH, '2026-12-20', { v_status: 'Sold' }), item(FIFTH, '2026-12-20', { isSold: 1 }), item(SIXTH, '2026-12-20'), item(SEVENTH, '2026-12-20')];
    const back = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-12T10:00:00Z');
    assert.deepEqual(back.carPagesRead().sort(), [SIXTH, SEVENTH]);
    const BACK = [[12341, 1875, 2500, ['2026-12-11']], [12342, 1875, 2500, []]];
    const SOLD = [[12346, 1875, 2500, ['2026-12-11, sold']], [12347, 1875, 2500, ['2026-12-11, sold']]];
    assert.deepEqual(await shown('2026-12-12T10:10:00Z'), [...BACK, ...SOLD]);
    // Nothing changes at the next readings, nor is any of those pages opened; the lists alone move such a car, before its sale begins too.
    const same = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-13T10:00:00Z');
    assert.deepEqual([same.carPagesRead(), same.res.filed, same.res.changed], [[], 0, 0]);
    assert.deepEqual(await shown('2026-12-13T10:10:00Z'), [...BACK, ...SOLD]);
    // The third one is not sold after all.
    list[2] = item(THIRD, '2026-12-20');
    const third = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-13T14:00:00Z');
    assert.deepEqual([third.carPagesRead(), third.res.filed], [[], 1]);
    assert.deepEqual(await shown('2026-12-13T14:10:00Z'), [...BACK, [12343, 1875, 2500, []], ...SOLD]);
    const moved = await readAt(store, { cars: changed, list: [item(FIRST, '2026-12-18'), ...list.slice(1)], sales: SALES }, '2026-12-14T10:00:00Z');
    assert.deepEqual([moved.carPagesRead(), moved.res.filed], [[], 1]);
    assert.deepEqual((await shown('2026-12-14T10:10:00Z')).find(([id]) => id === 12341), [12341, 1874, 2500, ['2026-12-11']]);
    // Its room shows the fourth one to come: it is on sale there, whatever was known of it.
    assert.deepEqual(mhInRoom(store, 1875, [12344], '2026-12-20T13:10:00.000Z'), { filed: 1, unknown: [] });
    assert.deepEqual((await shown('2026-12-20T13:20:00Z')).find(([id]) => id === 12344)?.slice(0, 2), [12344, 1875]);
    const during = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-20T13:30:00Z');
    assert.deepEqual(during.carPagesRead(), []);
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('a page of a sale already begun, against the lists’ word, is not opened again for half a day', async () => {
  const store = openStore(':memory:');
  // The lists put the Nissan in the sale of the 20th; its page still says tonight's, under way.
  const cars: Site['cars'] = { [ROGUE]: { html: page(ROGUE), lastmod: '2026-12-17T00:00:00.000Z' } };
  const list: Item[] = [{ permalink: ROGUE, day: '2026-12-20', car: LISTED }];
  const saleOf = async (when: string) => (await shownAt(store, when)).map((v) => v.sale?.id);
  try {
    const one = await readAt(store, { cars, list, sales: SALES }, '2026-12-18T15:00:00Z');
    assert.deepEqual([one.carPagesRead(), one.res.late], [[ROGUE], 1]);
    assert.deepEqual(await saleOf('2026-12-18T15:10:00Z'), [1874], 'its page was read after the lists: it is right');
    for (const when of ['2026-12-18T15:30:00Z', '2026-12-18T18:00:00Z', '2026-12-19T01:00:00Z']) {
      const again = await readAt(store, { cars, list, sales: SALES }, when);
      assert.deepEqual([again.carPagesRead(), again.res.late], [[], 0], when);
    }
    assert.deepEqual(await saleOf('2026-12-18T18:10:00Z'), [1874]);
    const moved = { [ROGUE]: { html: page(ROGUE, { auction_index: 1875, auction_date: '2026-12-20' }), lastmod: '2026-12-19T00:00:00.000Z' } };
    const later = await readAt(store, { cars: moved, list, sales: SALES }, '2026-12-19T04:00:00Z');
    assert.deepEqual([later.carPagesRead(), later.res.late, later.res.rerun], [[ROGUE], 0, 1]);
    assert.deepEqual(await saleOf('2026-12-19T04:10:00Z'), [1875]);
  } finally {
    store.close();
  }
});

test('a page of the lists that comes empty does not end them', async () => {
  const store = openStore(':memory:');
  const seven = Array.from({ length: 7 }, (_, i): Item => ({ permalink: `2016-nissan-rogue-1234${i + 1}`, day: '2026-12-20', car: LISTED }));
  const read = (when: string, empty: number[]) =>
    readAt(store, { cars: {}, list: seven, sales: SALES, files: Object.fromEntries(empty.map((n) => [`${B}/vehicles/page/${n}`, listPage([], 1)])) }, when);
  const onList = () => store.mhList().size;
  try {
    const one = await read('2026-12-18T01:00:00Z', []);
    assert.deepEqual([one.res.listPages, one.res.listCars, onList()], [4, 7, 7]);
    // The second page comes empty: the next ones are read, and its cars are not taken as gone.
    const two = await read('2026-12-18T04:00:00Z', [2]);
    assert.deepEqual([two.res.listPages, two.res.listCars, two.res.listLeft, onList()], [4, 5, 0, 7]);
    // The last one: the lists grew shorter, and its car left them.
    const three = await read('2026-12-18T07:00:00Z', [4]);
    assert.deepEqual([three.res.listCars, three.res.listLeft, onList()], [6, 1, 6]);
  } finally {
    store.close();
  }
});

test('the lists say which cars of a sale still wait for their turn, and that it is over once none does', async () => {
  const store = openStore(':memory:');
  const names = Array.from({ length: 8 }, (_, i) => `2016-nissan-rogue-${12_341 + i}`);
  const said: [number, string, string][] = [];
  const log: string[] = [];
  const where = new Map<number, number>();
  /** The site while the cars from the nth on wait for their turn; `files`: pages that come empty. */
  const shown = (from: number, files?: Site['files']): Site => ({
    cars: {},
    list: names.map((permalink, i) => ({ permalink, day: '2026-12-18', car: { ...LISTED, ...(i + 1 >= from && { v_status: 'Participating', vehicle_status: 1, is_in_live: 1 }) } })),
    sales: SALES,
    files,
  });
  const read = async (time: string, from: number, more: Omit<MhOptions, 'now'> = {}, files?: Site['files']) => {
    said.length = 0;
    const got = await readAt(store, shown(from, files), `2026-12-18T${time}:00Z`, { onTurns: (...x) => void said.push(x), say: (m) => void log.push(m), where, ...more });
    return { ...got, said: said.map(([sale, says, since]) => `${sale} ${says} ${since.slice(11, 16)}`) };
  };
  /** Whether some of these cars wait, by the pages they were on, and what was read for it. */
  const look = async (from: number, cars: number[], files?: Site['files']) => {
    const real = globalThis.fetch;
    const one = site(shown(from, files));
    globalThis.fetch = one.fetchStub;
    try {
      return [await stillWaiting(cars, where), one.seen.map((u) => u.slice(`${B}/vehicles`.length))];
    } finally {
      globalThis.fetch = real;
    }
  };
  const id = (n: number) => 12_340 + n;
  try {
    assert.deepEqual((await read('10:00', 99)).said, []);
    assert.equal(store.mhTurns().size, 0, 'nobody waits yet, long before the sale');
    assert.deepEqual((await read('14:20', 1)).said, []);
    assert.deepEqual(store.mhTurns().get(1874), { sale: 1874, at: '2026-12-18T14:20:00.000Z', waiting: names.map((_, i) => id(i + 1)), most: 8, turned: false, movedAt: '2026-12-18T14:20:00.000Z' });
    assert.ok(log.includes('marhaba: sale 1874, by the lists: 8 of 8 cars wait for their turn (Participating 1/1: 8)'));
    assert.deepEqual([where.get(id(1)), where.get(id(8))], [1, 4], 'where each stands');
    const two = await read('14:46', 5);
    assert.deepEqual(two.said, ['1874 on 14:20']);
    assert.ok(log.includes('marhaba: sale 1874, by the lists: 4 of 8 cars wait for their turn (Listed-Ready ?/?: 4, Participating 1/1: 4)'));

    // Between two readings: the page with the most of them first, the first car that waits being enough.
    assert.deepEqual(await look(5, [id(5), id(6), id(7)]), [true, ['/page/3']]);
    assert.deepEqual(await look(7, [id(5), id(6), id(7)]), [true, ['/page/3', '/page/4']]);
    assert.deepEqual(await look(99, [id(5), id(6), id(7)]), [false, ['/page/3', '/page/4']]);
    assert.deepEqual(await look(8, [id(5), id(6), id(7)]), [false, ['/page/3', '/page/4']], 'one that waits there, but not one of these');
    assert.deepEqual(await look(99, [id(5), id(7)], { [`${B}/vehicles/page/4`]: listPage([], 4) }), [null, ['/page/3', '/page/4']], 'a page that comes empty says nothing');
    assert.deepEqual(await look(5, [99999]), [null, []], 'nobody knows where it stands');

    // A page comes empty: these are not the whole lists; or it is one of the last, which may have none any more, and the cars seen there
    // wait still.
    const empty = (n: number) => ({ [`${B}/vehicles/page/${n}`]: listPage([], 4) });
    const part = await read('15:12', 99, {}, empty(2));
    assert.deepEqual([part.res.listPages, part.said, store.mhTurns().get(1874)?.waiting.length], [4, [], 4]);
    const end = await read('15:20', 99, { lists: true }, empty(3));
    assert.deepEqual([end.res.listPages, end.said, store.mhTurns().get(1874)?.waiting], [4, [], [id(5), id(6)]]);
    // The lists alone are read, and the sale is over.
    const over = await read('15:30', 99, { listsOnly: true });
    assert.deepEqual([over.seen.length, over.res.listPages, over.said], [4, 4, ['1874 over 15:30']]);
    assert.deepEqual(store.mhTurns().get(1874)?.waiting, []);
    // Long after it, nothing more is said of it.
    assert.deepEqual((await read('23:55', 5, { lists: true })).said, ['1874 on 15:30'], 'within two hours of the end its page announced');
    assert.deepEqual((await read('23:59', 99, { lists: true })).said, ['1874 over 23:59']);
  } finally {
    store.close();
  }
});

test('a sale in Oman, and a car of another sale of the same day, do not count among those that wait', async () => {
  const store = openStore(':memory:');
  const cars = ['2016-nissan-rogue-12345', '2014-toyota-camry-23456', '2015-kia-optima-22222'];
  const waits = { ...LISTED, v_status: 'Participating', vehicle_status: 1, is_in_live: 1 };
  const sales = { ...SALES, 1876: salePage('<span>Fri, 18 Dec 2026</span><span>07:00 PM (UAE)</span>', '{"totalCount":40,"initialData":[]}') };
  try {
    await readAt(
      store,
      {
        cars: { [cars[0]!]: { html: page(cars[0]!) }, [cars[1]!]: { html: page(cars[1]!, { auction_index: 1876 }) } },
        list: [...cars.map((permalink) => ({ permalink, day: '2026-12-18', car: waits })), { permalink: '2012-lexus-is-250-44444', day: '2026-12-18', car: { ...waits, market_region: 'Oman' } }],
        sales,
      },
      '2026-12-18T10:00:00Z',
      { lists: true },
    );
    const known = store.mhKnown();
    assert.deepEqual([known.get(12345)?.saleId, known.get(23456)?.saleId], [1874, 1876]);
    await readAt(store, { cars: {}, list: [...cars.map((permalink) => ({ permalink, day: '2026-12-18', car: waits })), { permalink: '2012-lexus-is-250-44444', day: '2026-12-18', car: { ...waits, market_region: 'Oman' } }], sales }, '2026-12-18T14:20:00Z', { lists: true });
    // The one nobody knows the sale of counts in both.
    assert.deepEqual([...store.mhTurns()].map(([sale, t]) => [sale, t.waiting]), [[1874, [12345, 22222]], [1876, [22222, 23456]]]);
  } finally {
    store.close();
  }
});

test('the lists are read again at once when the rules that put their cars in the sales have changed', async () => {
  const store = openStore(':memory:');
  const lists = async (when: string) => (await readAt(store, { cars: {}, list: [{ permalink: ROGUE, day: '2026-12-18', car: LISTED }], sales: SALES }, when)).seen.filter((u) => u === `${B}/vehicles`).length;
  try {
    assert.deepEqual([await lists('2026-12-18T06:00:00Z'), await lists('2026-12-18T06:30:00Z')], [1, 0], 'every two hours');
    store.setMeta('mh-list-rules', '1');
    assert.deepEqual([await lists('2026-12-18T07:00:00Z'), await lists('2026-12-18T07:30:00Z')], [1, 0]);
  } finally {
    store.close();
  }
});

test('a car in rials is left aside, and on a day with a sale in Oman too, one the lists do not say to be in the UAE', async () => {
  const store = openStore(':memory:');
  const oman = salePage('<span>Fri, 18 Dec 2026</span><span>06:00 PM (UAE)</span>', '{"totalCount":40,"initialData":[{"_id":"a","permalink":"2012-lexus-is-250-44444","orderNo":1,"market_region":"oman"}]}');
  const list: Item[] = [
    { permalink: ROGUE, day: '2026-12-18', car: LISTED },
    { permalink: CAMRY, day: '2026-12-18', car: { ...LISTED, market_region: 'oman' } },
    { permalink: ALTIMA, day: '2026-12-18', car: { ...LISTED, market_region: 'uae' } },
  ];
  try {
    await readAt(store, { cars: {}, list, sales: SALES }, '2026-12-18T15:00:00Z');
    assert.deepEqual((await shownAt(store, '2026-12-18T15:10:00Z')).map((v) => v.id), [12345, 12346]);
    const both = openStore(':memory:');
    try {
      await readAt(both, { cars: {}, list, sales: { ...SALES, 1876: oman } }, '2026-12-18T15:00:00Z');
      assert.deepEqual((await shownAt(both, '2026-12-18T15:10:00Z')).map((v) => [v.id, v.sale?.id]), [[12346, 1874]]);
    } finally {
      both.close();
    }

    // The calendar shows that month without any sale in Oman that day: the car is sold from there in the sale held in the UAE. It is known in it,
    // for its hall; the site leaves it out all the same.
    const by = async (...sales: unknown[]) => {
      const alone = openStore(':memory:');
      const said: string[] = [];
      try {
        await readAt(alone, { cars: {}, list, sales: SALES }, '2026-12-18T15:00:00Z', { calendar: readCalendar(calendarPage(...sales))!, say: (m) => said.push(m) });
        assert.ok(said.some((m) => m.endsWith('3 cars; in Oman, left out of the site, for the sales of these days (2026-12-18: 1)')), said.join('\n'));
        assert.deepEqual((await shownAt(alone, '2026-12-18T15:10:00Z')).map((v) => [v.id, v.sale?.id]), [[12345, 1874], [12346, 1874]]);
        const { saleId, oman } = alone.mhKnown().get(23456)!;
        assert.deepEqual([oman, alone.mhRuns().get(23456)?.length ?? 0], [true, saleId === null ? 0 : 1], 'in no sale, it has none it went through');
        return saleId;
      } finally {
        alone.close();
      }
    };
    const uae = onCalendar(1874, '2026-12-18', '18:45');
    assert.equal(await by(uae), 1874);
    assert.equal(await by(uae, onCalendar(1876, '2026-12-19', '17:00', { country: 'Oman' })), 1874, 'one there the day after');
    assert.equal(await by(uae, onCalendar(null, '2026-12-18', '17:00', { country: 'Oman' })), null, 'one there that day, without its number yet');
    assert.equal(await by(onCalendar(1903, '2027-01-24', '17:00')), null, 'it does not show that month');
  } finally {
    store.close();
  }
});

test('a car that stands in Oman is told by any of the signs of Marhaba’s own pages, and by none of its other words', () => {
  const none = { bid_increment: null };
  const by = (over: Record<string, unknown>) => readCar(page(ROGUE, { ...none, ...over }), ROGUE)?.oman;
  assert.deepEqual([by({}), by({ bid_increment: 500 }), by({ bid_increment: 100 })], [null, false, null]);
  assert.deepEqual([by({ bid_increment: 50 }), by({ market_region: 'Oman' }), by({ display_currency: 'OMR' })], [true, true, true]);
  for (const field of ['warehouse_name', 'warehouse_title', 'dubai_warehouse_name']) {
    assert.deepEqual([by({ [field]: 'OMAN YARD' }), by({ [field]: 'Example Yard, Muscat' }), by({ [field]: 'SHARJAH YARD' }), by({ [field]: 'Some Yard' })], [true, true, false, null], field);
  }
  // One of them is enough: a sale in the UAE has cars of that yard, priced in dirhams.
  assert.equal(by({ market_region: 'uae', display_currency: 'AED', bid_increment: 500, warehouse_name: 'M1 Oman Yard' }), true);
  assert.equal(by({ market_region: 'uae', display_currency: 'AED', bid_increment: 50 }), true);
  // Words anybody writes about the car, or a name.
  assert.equal(by({ description: 'Came from Oman', warehouse_user: 'Oman', bid_increment: 500 }), false);
});

test('a car that stands in Oman is not on the site, whatever the sale it is in; its page is not opened again; it is back once it is in the UAE', async () => {
  const { hallResults } = await import('../src/recent.ts');
  const { mhNoCars } = await import('../src/view.ts');
  const store = openStore(':memory:');
  const cars = (over: Record<string, unknown>): Site['cars'] => ({
    [ROGUE]: { html: page(ROGUE), lastmod: '2026-12-15T00:00:00.000Z' },
    [CAMRY]: { html: page(CAMRY, { make_title: 'TOYOTA', model_title: 'CAMRY', ...over }), lastmod: '2026-12-15T00:00:00.000Z' },
  });
  const list = (over: Record<string, unknown>): Site['list'] => [
    { permalink: ROGUE, day: '2026-12-18', car: { ...LISTED, bid_increment: 500 } },
    { permalink: CAMRY, day: '2026-12-18', car: { ...LISTED, make_title: 'TOYOTA', model_title: 'CAMRY', ...over } },
  ];
  const far = { bid_increment: 50 };
  const near = { bid_increment: 500 };
  const calendar = readCalendar(calendarPage(onCalendar(1874, '2026-12-18', '18:45')))!;
  const sales = { 1874: salePage('<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>', '{"totalCount":80,"initialData":[]}') };
  const shown = async (when: string) => (await shownAt(store, when)).map((v) => v.id);
  const filed: number[] = [];
  const read = (over: Record<string, unknown>, listed: Record<string, unknown>, when: string) =>
    readAt(store, { cars: cars(over), list: list(listed), sales }, when, { calendar, lists: true, onFiled: () => filed.push(1) });
  try {
    // Its page says it first: the lists of that hour do not tell.
    const one = await read(far, {}, '2026-12-17T08:00:00Z');
    assert.deepEqual([one.carPagesRead().sort(), await shown('2026-12-17T09:00:00Z')], [[CAMRY, ROGUE], [12345]]);
    assert.deepEqual([store.mhInOman(23456), store.mhInOman(12345), store.mhInOman(99999)], [true, false, false]);
    assert.deepEqual(store.mhCars('2026-12-17').map((c) => c.id), [12345]);
    assert.ok(!('oman' in store.mhCar(23456)!), 'apart from what its page says of it');
    // Its page changed, and it is not opened: nothing of it is wanted.
    const changed = { ...cars(far), [CAMRY]: { ...cars(far)[CAMRY]!, lastmod: '2026-12-17T10:00:00.000Z' } };
    const two = await readAt(store, { cars: changed, list: list(far), sales }, '2026-12-17T11:00:00Z', { calendar, lists: true });
    assert.deepEqual([two.carPagesRead(), await shown('2026-12-17T12:00:00Z')], [[], [12345]]);
    assert.deepEqual(mhLacks(store, Date.parse('2026-12-17T12:00:00Z')).map((w) => w.replace(/;.*/, '')), ['sale 1874 is announced with 80 cars, and 2 are in it here, 1 of them in Oman, left out of the site']);

    // Brought to the UAE, by the lists: on the site at once, with what they say of it.
    filed.length = 0;
    const three = await read(near, near, '2026-12-17T14:00:00Z');
    assert.deepEqual([three.carPagesRead(), await shown('2026-12-17T15:00:00Z'), filed.length], [[], [12345, 23456], 1]);
    // And there again: gone from the site, whatever its page said.
    await read(near, far, '2026-12-17T16:00:00Z');
    assert.deepEqual([await shown('2026-12-17T17:00:00Z'), filed.length], [[12345], 2]);
    await read(near, far, '2026-12-17T18:00:00Z');
    assert.equal(filed.length, 2, 'no news');

    // The hall shows it: it is no news, and not on the site for all that; nor among the cars that went through an auction, once it had its turn.
    assert.deepEqual(mhInRoom(store, 1874, [23456], '2026-12-18T15:06:00.000Z'), { filed: 0, unknown: [] });
    store.saveHallCars('mh', [12345, 23456].map((car, i) => ({ sale: 1874, car, run: i + 1, up: `2026-12-18T15:1${i}:00.000Z`, done: `2026-12-18T15:1${i + 1}:00.000Z`, bid: 9_000, green: true, greenBid: 9_000, lane: null })), '2026-12-18T15:12:05.000Z');
    assert.deepEqual(await shown('2026-12-18T16:00:00Z'), [12345]);
    assert.deepEqual(hallResults(store, new Date('2026-12-18T16:00:00Z')).map((x) => x.r.id), [12345]);

    // What is no car is left out too: counted for the log, by its name and its body; the number Marhaba gives it says nothing of it. A pick-up it calls
    // a truck is a car.
    assert.deepEqual(mhNoCars(store, Date.parse('2026-12-18T10:00:00Z')), []);
    const moto = readCar(page('2019-yamaha-r1-55555', { make_title: 'YAMAHA', model_title: 'R1', body_type: 'MOTORCYCLE' }), '2019-yamaha-r1-55555')!;
    const truck = readCar(page('2018-volvo-fh-66666', { make_title: 'VOLVO', model_title: 'FH', body_type: 'TRUCK', vehicle_type: 2 }), '2018-volvo-fh-66666')!;
    const pickup = readCar(page('2020-ford-f150-77777', { make_title: 'FORD', model_title: 'F150', body_type: 'TRUCK', vehicle_type: 4 }), '2020-ford-f150-77777')!;
    for (const c of [moto, truck, pickup, { ...moto, id: 55556 }]) store.saveMhCar(c, null, '2026-12-18T09:00:00.000Z');
    assert.deepEqual(mhNoCars(store, Date.parse('2026-12-18T10:00:00Z')), ['of those in sale 1874 here, the site leaves out what is no car: 2 YAMAHA R1 (motorcycle); 1 VOLVO FH (truck)']);
    assert.deepEqual((await shownAt(store, '2026-12-18T10:00:00Z')).filter((v) => v.id > 50_000).map((v) => [v.id, v.body]), [[77777, 'Pickup']]);
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('the cars in Oman kept from before that was told apart are left out as soon as the store opens', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'mh-yard-'));
  const db = join(dir, 'a.db');
  let store = openStore(db);
  const T = '2026-12-17T08:00:00.000Z';
  const shown = async () => (await shownAt(store, '2026-12-17T09:00:00Z')).map((v) => v.id);
  try {
    // One by the step of its bids, one by the yard the page of its sale names, one in the UAE, and one said to be there since.
    store.saveMhSale({ id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: null, total: 154, runs: { '12346': { run: 2, yard: 'Oman Yard' }, '12347': { run: 3, yard: 'Example Yard' } }, abroad: false }, T);
    for (const [n, step] of [[12345, 50], [12346, 500], [12347, 500], [12348, 50]] as const) store.saveMhCar({ ...readCar(page(`2016-nissan-rogue-${n}`), `2016-nissan-rogue-${n}`)!, step }, null, T);
    store.db.exec('UPDATE mh_cars SET oman = NULL');
    assert.deepEqual(await shown(), [12345, 12346, 12347, 12348]);
    store.saveMhOman(12348, false);
    store.close();
    store = openStore(db);
    assert.deepEqual(await shown(), [12347, 12348]);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('with two sales the same day, a car the lists alone know waits for its page or for the room that shows it', async () => {
  const store = openStore(':memory:');
  const early = salePage('<span>Fri, 18 Dec 2026</span><span>05:00 PM - 09:00 PM (UAE)</span>', '{"totalCount":80,"initialData":[]}');
  const sales = { ...SALES, 901: early };
  const list: Item[] = [{ permalink: ROGUE, day: '2026-12-18', car: LISTED }];
  const saleOf = async (when: string) => (await shownAt(store, when)).map((v) => [v.id, v.sale?.id, v.sale?.start]);
  try {
    const one = await readAt(store, { cars: {}, list, sales }, '2026-12-18T15:00:00Z');
    assert.deepEqual([one.res.unsure, one.res.filed], [1, 0]);
    assert.deepEqual(await saleOf('2026-12-18T15:05:00Z'), []);
    // The room of the second sale lists it among the cars to come, with one nobody knows.
    assert.deepEqual(mhInRoom(store, 1874, [12345, 99999], '2026-12-18T15:06:00.000Z'), { filed: 1, unknown: [99999] });
    assert.deepEqual(await saleOf('2026-12-18T15:07:00Z'), [[12345, 1874, 1200]]);
    assert.deepEqual(mhInRoom(store, 1874, [12345], '2026-12-18T15:08:00.000Z'), { filed: 0, unknown: [] }, 'there already');
    const two = await readAt(store, { cars: {}, list, sales }, '2026-12-18T15:30:00Z');
    assert.equal(two.res.unsure, 0);
    assert.deepEqual(await saleOf('2026-12-18T15:35:00Z'), [[12345, 1874, 1200]], 'where the room put it');
    // Before the first of them has begun, its page tells which one it is in.
    const morning = openStore(':memory:');
    try {
      const got = await readAt(morning, { cars: {}, list, sales, files: { [`${B}/vehicles/${ROGUE}`]: page(ROGUE) } }, '2026-12-18T09:00:00Z');
      assert.deepEqual([got.carPagesRead(), (await shownAt(morning, '2026-12-18T09:10:00Z')).map((v) => v.sale?.id)], [[ROGUE], [1874]]);
    } finally {
      morning.close();
    }
  } finally {
    store.close();
  }
});

test('a car the live room shows is in its sale until it is over, whatever its page and the lists say; then the lists are believed again', async () => {
  const store = openStore(':memory:');
  // The Nissan's page and the lists say the sale of the 20th; it comes up tonight.
  const cars: Site['cars'] = { [ROGUE]: { html: page(ROGUE, { auction_index: 1875, auction_date: '2026-12-20', bid_starting: 7000 }), lastmod: '2026-12-17T00:00:00.000Z' } };
  const list: Item[] = [{ permalink: ROGUE, day: '2026-12-20', car: LISTED }];
  const shown = async (when: string) => (await shownAt(store, when)).map((v) => [v.sale?.id, v.sale?.start ?? null, v.price, v.sale?.passes?.length ?? 0]);
  try {
    await readAt(store, { cars, list, sales: SALES }, '2026-12-18T10:00:00Z');
    assert.deepEqual(await shown('2026-12-18T10:10:00Z'), [[1875, 7000, 7000, 0]]);
    assert.deepEqual(mhInRoom(store, 1874, [12345], '2026-12-18T15:00:00.000Z'), { filed: 1, unknown: [] });
    assert.deepEqual(await shown('2026-12-18T15:01:00Z'), [[1874, null, null, 0]], 'the price of the other sale is not this one’s');
    const changed = { [ROGUE]: { ...cars[ROGUE]!, lastmod: '2026-12-18T00:00:00.000Z' } };
    const during = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-18T17:30:00Z');
    assert.deepEqual([during.carPagesRead(), during.res.listPages], [[], 1]);
    assert.deepEqual(await shown('2026-12-18T17:40:00Z'), [[1874, null, null, 0]]);
    // The next morning, its page is read again, and tonight's sale is one of its passes.
    const after = await readAt(store, { cars: changed, list, sales: SALES }, '2026-12-19T06:00:00Z');
    assert.deepEqual([after.carPagesRead(), after.res.rerun], [[ROGUE], 1]);
    assert.deepEqual(await shown('2026-12-19T06:10:00Z'), [[1875, 7000, 7000, 1]]);
    // A sale in Oman, or one not known, takes no car.
    assert.deepEqual(mhInRoom(store, 9999, [12345], '2026-12-19T06:10:00.000Z'), { filed: 0, unknown: [] });
  } finally {
    store.close();
  }
});

test('a sale the cars name before the sitemap does is read, from today on', async () => {
  const store = openStore(':memory:');
  const rogue = '2016-nissan-rogue-12345';
  const optima = '2015-kia-optima-22222';
  const sorento = '2019-kia-sorento-33333';
  try {
    const s: Site = {
      cars: {
        [rogue]: { html: page(rogue, { auction_index: 1877, auction_date: '2026-12-19', bid_starting: 900 }) },
        [optima]: { html: page(optima, { auction_index: 1878, auction_date: '2026-12-21', bid_starting: 3000 }) },
        // A car of a sale over: its page is not opened, and nothing names its sale.
        [sorento]: { html: page(sorento, { auction_index: 1869, auction_date: '2026-12-10' }) },
      },
      list: [
        { permalink: rogue, day: '2026-12-19' },
        { permalink: optima, day: '2026-12-21' },
        { permalink: sorento, day: '2026-12-10' },
      ],
      sales: SALES,
      unlisted: {
        1877: salePage('<span>Sat, 19 Dec 2026</span><span>05:00 PM - 11:45 PM (UAE)</span>', '{"totalCount":115,"initialData":[{"permalink":"2016-nissan-rogue-12345","orderNo":1}]}'),
        1869: salePage('<span>Thu, 10 Dec 2026</span><span>05:00 PM (UAE)</span>', '{"totalCount":90,"initialData":[]}'),
      },
    };
    // The first reading finds the cars, and the sales their pages name (1878 has no page yet).
    s.cars['2017-honda-accord-44444'] = { html: page('2017-honda-accord-44444') }; // in tonight's sale, which the sitemap names
    s.list.push({ permalink: '2017-honda-accord-44444', day: '2026-12-18' });
    const one = await readAt(store, s, '2026-12-18T06:00:00Z');
    const once = (seen: string[]) => {
      const asked = seen.filter((u) => u.includes('/auctions/live/'));
      assert.equal(new Set(asked).size, asked.length, `a sale page asked once: ${asked.join(' ')}`);
    };
    once(one.seen);
    assert.deepEqual(one.carPagesRead().sort(), ['2017-honda-accord-44444', optima, rogue].sort());
    assert.ok(one.seen.includes(`${B}/auctions/live/1877`) && one.seen.includes(`${B}/auctions/live/1878`));
    assert.ok(!one.seen.includes(`${B}/auctions/live/1869`), 'a sale of a day gone by is not looked for');
    const sales = new Map(store.mhSales().map((x) => [x.id, x]));
    assert.equal(sales.get(1877)?.startsAt, '2026-12-19T13:00:00.000Z');
    assert.equal(sales.get(1877)?.total, 115);
    assert.equal(sales.has(1878), false);
    // The next reading asks for it first, with the sitemap's sales, and knows its first rows.
    const two = await readAt(store, s, '2026-12-18T09:00:00Z');
    once(two.seen);
    const asked = two.seen.filter((u) => /\/auctions\/live\/\d+$/.test(u));
    assert.deepEqual(asked.slice(-2), [`${B}/auctions/live/1877`, `${B}/auctions/live/1878`]);
    assert.ok(two.seen.indexOf(`${B}/auctions/live/1877`) < two.seen.indexOf(`${B}/vehicles`), 'before the lists');
    assert.deepEqual(two.carPagesRead(), []);
  } finally {
    store.close();
  }
});

/** Three cars of a sale announced for Friday 11 December, whose number Marhaba then gives to Saturday the 19th: with what their pages, the lists
 *  and the page of the sale say of it. */
const MOVED = [ROGUE, CAMRY, ALTIMA];
const movedSite = (day: string, sale: string, files: Site['files'] = {}): Site => ({
  cars: Object.fromEntries(MOVED.map((p) => [p, { html: page(p, { auction_index: 1870, auction_date: day }), lastmod: `${day}T00:00:00.000Z` }])),
  list: MOVED.map((p) => ({ permalink: p, day, car: LISTED })),
  sales: { ...SALES, 1870: sale },
  files,
});
const FRIDAY = SALES[1870];
const SATURDAY = salePage('<span>Sat, 19 Dec 2026</span><span>05:00 PM - 11:45 PM (UAE)</span><span>Example Branch</span>', '{"totalCount":3,"initialData":[{"permalink":"2016-nissan-rogue-12345","orderNo":7}]}');
const saleOf = (store: ReturnType<typeof openStore>, id: number) => {
  const s = store.mhSales().find((x) => x.id === id);
  return s && [s.startsAt, s.endsAt, s.branch, s.total];
};
/** Each car the site shows: its sale, when that is, and its earlier ones. */
const placed = async (store: ReturnType<typeof openStore>, when: string) =>
  (await shownAt(store, when))
    .sort((a, b) => a.id - b.id)
    .map((v) => [v.id, v.sale?.id, v.sale?.at.slice(0, 10), (v.sale?.passes ?? []).map((p) => [p.at.slice(0, 10), p.bid ?? null])]);

test('a sale put off before it was held, its number given to a later day, is seen as soon as a car of it says so, and is no pass', async () => {
  const store = openStore(':memory:');
  try {
    await readAt(store, movedSite('2026-12-11', FRIDAY), '2026-12-10T09:00:00Z');
    assert.deepEqual(await placed(store, '2026-12-10T10:00:00Z'), [12345, 12346, 23456].map((id) => [id, 1870, '2026-12-11', []]));
    const said: string[] = [];
    let told = 0;
    const res = await readAt(store, movedSite('2026-12-19', SATURDAY), '2026-12-18T09:00:00Z', { say: (m) => said.push(m), onFiled: () => void (told += 1) });
    assert.deepEqual([res.res.moved, res.res.late, res.carPagesRead().length], [1, 0, 3]);
    assert.deepEqual(saleOf(store, 1870), ['2026-12-19T13:00:00.000Z', '2026-12-19T19:45:00.000Z', 'Example Branch', 3]);
    assert.ok(said.includes('marhaba: sale 1870 is on 2026-12-19 (13:00 UTC, 3 cars), no more on 2026-12-11, when it was not held'), said.join('\n'));
    assert.deepEqual(await placed(store, '2026-12-18T10:00:00Z'), [12345, 12346, 23456].map((id) => [id, 1870, '2026-12-19', []]));
    assert.equal(store.mhSales().filter((s) => s.id > 100_000_000).length, 0);
    // Read again: nothing is new, and its page is read like that of any sale to come.
    const again = await readAt(store, movedSite('2026-12-19', SATURDAY), '2026-12-18T09:30:00Z');
    assert.deepEqual([again.res.moved, again.seen.includes(`${B}/auctions/live/1870`), again.carPagesRead().length], [0, true, 0]);
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('a number given to a later day once its sale was held: that one stays with its cars and what was seen there, a pass for those back in the new one', async () => {
  const store = openStore(':memory:');
  const seen = (car: number, bid: number | null) => ({ sale: 1870, car, run: car % 10, up: '2026-12-11T15:00:00.000Z', done: '2026-12-11T15:02:00.000Z', bid, green: null, greenBid: null, lane: null });
  try {
    await readAt(store, movedSite('2026-12-11', FRIDAY), '2026-12-10T09:00:00Z');
    store.saveHallCars('mh', [seen(12345, 9000), seen(12346, 4000)], '2026-12-11T15:02:00.000Z');
    store.saveHallEnd('mh', 1870, '2026-12-11T17:00:00.000Z');
    // Two of them come back; the third one has left the site.
    const s = movedSite('2026-12-19', SATURDAY);
    delete s.cars[ALTIMA];
    s.list = s.list.filter((x) => x.permalink !== ALTIMA);
    const { res } = await readAt(store, s, '2026-12-18T09:00:00Z');
    assert.deepEqual([res.moved, res.late], [1, 0]);
    const was = Number('187020261211');
    assert.deepEqual([saleOf(store, was)?.[0], saleOf(store, 1870)?.[0]], ['2026-12-11T14:45:00.000Z', '2026-12-19T13:00:00.000Z']);
    assert.deepEqual([...store.hallEnds('mh')], [[was, '2026-12-11T17:00:00.000Z']]);
    assert.deepEqual(await placed(store, '2026-12-18T10:00:00Z'), [
      [12345, 1870, '2026-12-19', [['2026-12-11', 9000]]],
      [12346, was, '2026-12-11', []],
      [23456, 1870, '2026-12-19', [['2026-12-11', null]]],
    ]);
    // Moved once: the next readings leave it there, and ask nothing of the one that was held.
    const again = await readAt(store, s, '2026-12-18T12:00:00Z');
    assert.equal(again.res.moved, 0);
    assert.ok(!again.seen.some((u) => u.includes(String(was))));
    assert.deepEqual((await placed(store, '2026-12-18T12:30:00Z')).map((c) => c[1]), [1870, was, 1870]);
  } finally {
    store.close();
  }
});

test('the card of a sale on the join page has its page read, before any car names it; it says the day when that page does not', async () => {
  const join = (sale: string) => ({ [`${B}/auctions/live/join`]: joinPage(sale) });
  for (const [own, note] of [
    [SATURDAY, 'its page says it'],
    [salePage('<h1>Auction Vehicles</h1>', '{"totalCount":0,"initialData":[]}'), 'its page gives no day'],
    [FRIDAY, 'its page has not changed'],
  ] as const) {
    const store = openStore(':memory:');
    try {
      await readAt(store, movedSite('2026-12-11', FRIDAY), '2026-12-10T09:00:00Z');
      const s = movedSite('2026-12-19', own, join(card(1870, 'Sat, 19 Dec 2026', '05:00 PM - 11:45 PM')));
      const order: string[] = [];
      const one = await readAt(store, s, '2026-12-18T09:00:00Z', { onFiled: () => void order.push(String(saleOf(store, 1870)?.[0])) });
      assert.equal(one.res.moved, 1, note);
      assert.equal(order[0], '2026-12-19T13:00:00.000Z', `${note}: the site hears of it before the lists and the cars are read`);
      assert.deepEqual(saleOf(store, 1870)?.slice(0, 2), ['2026-12-19T13:00:00.000Z', '2026-12-19T19:45:00.000Z'], note);
      assert.deepEqual(await placed(store, '2026-12-18T10:00:00Z'), [12345, 12346, 23456].map((id) => [id, 1870, '2026-12-19', []]), note);
      for (const when of ['2026-12-18T09:30:00Z', '2026-12-18T10:00:00Z']) assert.equal((await readAt(store, s, when)).res.moved, 0, `${note}: once`);
      assert.equal(saleOf(store, 1870)?.[0], '2026-12-19T13:00:00.000Z', note);
    } finally {
      store.close();
    }
  }
  // A sale nobody named before: known by its card, even when it has no page yet.
  const store = openStore(':memory:');
  try {
    await readAt(store, { cars: {}, list: [], sales: SALES, files: join(card(1901, 'Mon, 21 Dec 2026', '05:00 PM')) }, '2026-12-18T09:00:00Z');
    assert.deepEqual(saleOf(store, 1901), ['2026-12-21T13:00:00.000Z', null, ROAD, 120]);
    // One added on the day itself, then put back by an hour: its card and its page both write "Today".
    for (const [hours, at, starts] of [['05:00 PM', '2026-12-18T09:30:00Z', '2026-12-18T13:00:00.000Z'], ['06:00 PM', '2026-12-18T10:00:00Z', '2026-12-18T14:00:00.000Z']] as const) {
      const own = salePage(`<span>Today, 18 Dec 2026</span><span>${hours} (UAE)</span>`, '{"totalCount":60,"initialData":[]}');
      await readAt(store, { cars: {}, list: [], sales: { ...SALES, 1902: own }, files: join(card(1902, 'Today, 18 Dec 2026', hours)) }, at);
      assert.equal(saleOf(store, 1902)?.[0], starts, hours);
    }
  } finally {
    store.close();
  }
});

test('when neither its page nor a card says the new day of a sale, several of its cars do, unless that day has another sale', async () => {
  const silent = salePage('<h1>Auction Vehicles</h1>', '{"totalCount":0,"initialData":[]}');
  for (const [cars, sales, want] of [
    [3, {}, '2026-12-19T14:45:00.000Z'],
    [2, {}, '2026-12-11T14:45:00.000Z'],
    [3, { 1877: salePage('<span>Sat, 19 Dec 2026</span><span>05:00 PM (UAE)</span>', '{"totalCount":80,"initialData":[]}') }, '2026-12-11T14:45:00.000Z'],
  ] as const) {
    const store = openStore(':memory:');
    try {
      await readAt(store, movedSite('2026-12-11', FRIDAY), '2026-12-10T09:00:00Z');
      const s = movedSite('2026-12-19', silent);
      for (const p of MOVED.slice(cars)) delete s.cars[p];
      s.list = s.list.slice(0, cars);
      Object.assign(s.sales, sales);
      await readAt(store, s, '2026-12-18T09:00:00Z');
      await readAt(store, s, '2026-12-18T09:30:00Z');
      // The hour is that of the cars' pages.
      assert.equal(saleOf(store, 1870)?.[0], want, `${cars} cars${Object.keys(sales).length ? ', and another sale' : ''}`);
    } finally {
      store.close();
    }
  }
});

test('the store keeps as a pass the sale of each car read before passes were kept', () => {
  const store = openStore(':memory:');
  try {
    const car = readCar(carPage({ bid_starting: 45500 }), '2016-nissan-rogue-12345');
    assert.ok(car);
    store.saveMhCar(car, null, '2026-12-17T10:00:00.000Z');
    store.db.exec('DELETE FROM mh_runs');
    assert.equal(store.mhRuns().size, 0);
    // What opening the store does at each start.
    store.db.exec(`INSERT OR IGNORE INTO mh_runs (car_id, sale_day, sale_id, start_bid, prebid, first_seen_at, read_at)
      SELECT id, sale_day, sale_id, json_extract(car, '$.startBid'), json_extract(car, '$.prebid'), first_seen_at, read_at FROM mh_cars WHERE sale_day IS NOT NULL`);
    assert.deepEqual(store.mhRuns().get(12345), [{ saleDay: '2026-12-18', saleId: 1874, startBid: 45500, prebid: 1500 }]);
  } finally {
    store.close();
  }
});

test('a car back in a sale shows its earlier sales, not the one it is in', async () => {
  const { mhPassesOf } = await import('../src/view.ts');
  const runs = new Map([
    [
      12345,
      [
        { saleDay: '2026-12-18', saleId: 1874, startBid: 45500, prebid: null },
        { saleDay: '2026-12-20', saleId: 1875, startBid: 41000, prebid: null },
      ],
    ],
  ]);
  const sales = new Map([[1874, { id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: null, total: 154, runs: {} }]]);
  const none: SeenInHall = new Map();
  assert.deepEqual(mhPassesOf({ id: 12345, saleDay: '2026-12-20' }, runs, sales, none), [{ at: '2026-12-18T14:45:00.000Z', start: 45500 }]);
  assert.deepEqual(mhPassesOf({ id: 12345, saleDay: '2026-12-20' }, runs, new Map(), none), [{ at: '2026-12-18T08:00:00.000Z', start: 45500 }], 'its sale not read: noon in Dubai');
  assert.deepEqual(mhPassesOf({ id: 12345, saleDay: '2026-12-18' }, runs, sales, none), [], 'in its first sale: none');
  const with1874 = (over: object) => new Map([[1874, { ...sales.get(1874)!, ...over }]]);
  assert.deepEqual(mhPassesOf({ id: 12345, saleDay: '2026-12-20' }, runs, with1874({ off: '2026-12-18T16:00:00.000Z' }), none), [], 'its first sale was not held');
  assert.deepEqual(mhPassesOf({ id: 12345, saleDay: '2026-12-20' }, runs, with1874({ startsAt: '2026-12-21T13:00:00.000Z' }), none), [], 'nor on that day');
});

test('a sale Marhaba has taken off: its cars are on sale nowhere, until they wait for their turn in it or are put in another one', async () => {
  const { hallSalesOf, mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const store = openStore(':memory:');
  const index = indexListings([]);
  const [rogue, optima] = ['2016-nissan-rogue-12345', '2015-kia-optima-22222'];
  const waits = { ...LISTED, v_status: 'Participating', vehicle_status: 1, is_in_live: 1 };
  const log: string[] = [];
  let filed = 0;
  /** The site: the first car in the sale of that day, the other one known by the lists alone; what they say of each. */
  const read = (when: string, day: string, first: Record<string, unknown>, other: Record<string, unknown>) =>
    readAt(
      store,
      {
        cars: { [rogue]: { html: page(rogue, { auction_index: day === '2026-12-20' ? 1875 : 1874, auction_date: day }) } },
        list: [{ permalink: rogue, day, car: first }, { permalink: optima, day: '2026-12-18', car: other }],
        sales: SALES,
      },
      when,
      { lists: true, say: (m) => void log.push(m), onFiled: () => void (filed += 1) },
    );
  const look = (when: string) => {
    const lots = mhShownLots(store, index, undefined, Date.parse(when)).map(({ view }) => view);
    return [lots.map((l) => [l.id, l.sale?.id, l.sale?.passes?.length ?? 0]), hallSalesOf(store.mhSales(), lots, null, Date.parse(when)).sales.map((s) => s.id)];
  };
  try {
    await read('2026-12-18T10:00:00.000Z', '2026-12-18', LISTED, LISTED);
    assert.deepEqual(look('2026-12-18T10:00:00.000Z'), [[[12345, 1874, 0], [22222, 1874, 0]], [1874, 1875]]);
    assert.equal(store.mhDays(), '1870 2026-12-11T14:45:00.000Z, 1874 2026-12-18T14:45:00.000Z, 1875 2026-12-20T13:00:00.000Z');
    assert.deepEqual([store.saveMhOff(1874, '2026-12-18T16:00:00.000Z'), store.saveMhOff(1874, '2026-12-18T16:10:00.000Z')], [true, false]);
    assert.equal(store.mhDays(), '1870 2026-12-11T14:45:00.000Z, 1875 2026-12-20T13:00:00.000Z');
    assert.deepEqual(look('2026-12-18T16:00:00.000Z'), [[], [1875]]);
    // Its own page, and its cars', still say the same.
    await read('2026-12-18T16:20:00.000Z', '2026-12-18', LISTED, LISTED);
    assert.deepEqual(look('2026-12-18T16:20:00.000Z'), [[], [1875]]);
    await readAt(store, { cars: {}, list: [{ permalink: '2014-toyota-camry-23456', day: '2026-12-18', car: waits }], sales: SALES }, '2026-12-18T16:30:00.000Z', { lists: true });
    assert.deepEqual(look('2026-12-18T16:30:00.000Z')[1], [1875], 'a car that waits that day, but in a sale nobody knows');
    filed = 0;
    await read('2026-12-18T16:40:00.000Z', '2026-12-18', waits, LISTED);
    assert.deepEqual(look('2026-12-18T16:40:00.000Z')[1], [1874, 1875], 'it goes on after all');
    assert.ok(filed > 0 && log.includes('marhaba: sale 1874 is on after all: its cars wait for their turn'));
    // Put in the sale of another day: that is their first one.
    store.saveMhOff(1874, '2026-12-18T18:00:00.000Z');
    await read('2026-12-19T10:00:00.000Z', '2026-12-20', LISTED, LISTED);
    assert.deepEqual(look('2026-12-19T10:00:00.000Z'), [[[12345, 1875, 0]], [1875]]);
    store.saveMhOff(1874, null);
    assert.deepEqual(look('2026-12-19T10:00:00.000Z')[0], [[22222, 1874, 0], [12345, 1875, 1]], 'had it been held');
  } finally {
    store.close();
  }
});

test('a car back in a sale says how far the bids went in the hall before, and whether its light was green', async () => {
  const { mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const store = openStore(':memory:');
  const saved = (sale: number, day: string, start: number, at: string) => {
    const car = readCar(carPage({ auction_index: sale, auction_date: day, bid_starting: start }), '2016-nissan-rogue-12345');
    assert.ok(car);
    store.saveMhCar(car, null, at);
  };
  const passes = (now: string) => mhShownLots(store, indexListings([]), undefined, Date.parse(now)).map(({ view }) => view.sale?.passes ?? []);
  const DAYS: [number, string][] = [
    [1870, '2026-12-16T14:45:00.000Z'],
    [1874, '2026-12-18T14:45:00.000Z'],
    [1875, '2026-12-20T14:45:00.000Z'],
  ];
  try {
    for (const [id, startsAt] of DAYS) store.saveMhSale({ id, startsAt, endsAt: null, branch: null, total: 154, runs: {}, abroad: false }, '2026-12-15T06:00:00.000Z');
    // Nobody followed the first hall. In the second one the bids stopped at 14,500 with no green light.
    saved(1870, '2026-12-16', 12_000, '2026-12-15T06:00:00.000Z');
    saved(1874, '2026-12-18', 11_000, '2026-12-17T06:00:00.000Z');
    store.saveHallCars(
      'mh',
      [{ sale: 1874, car: 12345, run: 9, up: '2026-12-18T15:10:00.000Z', done: '2026-12-18T15:12:00.000Z', bid: 14_500, green: false, greenBid: null, lane: null }],
      '2026-12-18T15:12:05.000Z',
    );
    const first = { at: '2026-12-16T14:45:00.000Z', start: 12_000 };
    assert.deepEqual(passes('2026-12-18T16:00:00.000Z'), [[first]], 'its turn in the sale it is in is no earlier one');
    saved(1875, '2026-12-20', 13_000, '2026-12-19T06:00:00.000Z');
    const second = { at: '2026-12-18T14:45:00.000Z', start: 11_000, bid: 14_500, green: false };
    assert.deepEqual(passes('2026-12-19T07:00:00.000Z'), [[first, second]]);
    // Another house's car of the same numbers says nothing of this one.
    store.saveHallCars('aq', [{ sale: 1870, car: 12345, run: 3, up: null, done: '2026-12-16T15:12:00.000Z', bid: 9_000, green: true, greenBid: 9_000, lane: null }], '2026-12-16T15:12:05.000Z');
    assert.deepEqual(passes('2026-12-19T07:00:00.000Z'), [[first, second]]);
    // The light had turned green there, at a bid somebody saw.
    store.saveHallCars('mh', [{ sale: 1870, car: 12345, run: 3, up: null, done: '2026-12-16T15:12:00.000Z', bid: 16_000, green: true, greenBid: 15_500, lane: null }], '2026-12-16T15:12:05.000Z');
    assert.deepEqual(passes('2026-12-19T07:00:00.000Z'), [[{ ...first, bid: 16_000, green: true, greenBid: 15_500 }, second]]);
  } finally {
    store.close();
  }
});

test('what a sale to come lacks here is told by counts, with what keeps the cars its lists show out of it', () => {
  const store = openStore(':memory:');
  const NOW = '2026-12-18T10:00:00.000Z';
  const says = (at = NOW) => mhLacks(store, Date.parse(at));
  try {
    const sale = { id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: null, total: 12, runs: {} };
    store.saveMhSale(sale, NOW);
    const car = (id: number, over: object = {}) => {
      const permalink = `2016-nissan-rogue-${id}`;
      const read = readCar(carPage({ permalink }), permalink);
      assert.ok(read);
      store.saveMhCar({ ...read, saleId: 1874, saleDay: '2026-12-18', ...over }, null, NOW);
      return { id, permalink, saleDay: '2026-12-18' };
    };
    // Two are in it; one was sold in an earlier one, one is said to be sold already, one is in another sale, one left the site, one is not known.
    const list = [car(12341), car(12342), car(12343, { sold: true, saleId: 1870, saleDay: '2026-12-11' }), car(12348, { sold: true }), car(12344, { saleId: 1875, saleDay: '2026-12-19' }), car(12345), { id: 12346, permalink: '2016-nissan-rogue-12346', saleDay: '2026-12-18' }];
    store.mhCarGone(12345, NOW);
    store.saveMhList([...list, { id: 12347, permalink: '2016-nissan-rogue-12347', saleDay: '2026-12-19' }], NOW, true);
    assert.deepEqual(says(), ['sale 1874 is announced with 12 cars, and 2 are in it here; the lists show 7 on its day, some left out: 1 sold in another sale, 1 in no sale, or another, 1 its page gone, 1 not known here, 1 sold, by their page of that day']);
    assert.deepEqual(says('2026-12-18T14:45:00.000Z'), [], 'it has begun');
    store.saveMhSale({ ...sale, total: 2 }, NOW);
    assert.deepEqual(says(), [], 'they are all here');
  } finally {
    store.close();
  }
});

test('a car stays on the site through its sale, then 30 days with its sale over, unless it was withdrawn before', async () => {
  const { hallSalesOf, mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const store = openStore(':memory:');
  const index = indexListings([]);
  const at = (iso: string) => Date.parse(iso);
  try {
    // Tonight's sale: 18:45 to 02:00 in Dubai, past midnight.
    store.saveMhSale({ id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: '2026-12-18T22:00:00.000Z', branch: null, total: 154, runs: {} }, '2026-12-18T10:00:00.000Z');
    const rogue = readCar(carPage(), '2016-nissan-rogue-12345');
    const camry = readCar(carPage({ permalink: '2014-toyota-camry-23456', make_title: 'TOYOTA', model_title: 'CAMRY' }), '2014-toyota-camry-23456');
    assert.ok(rogue && camry);
    store.saveMhCar(rogue, null, '2026-12-18T10:00:00.000Z');
    store.saveMhCar(camry, null, '2026-12-18T10:00:00.000Z');
    store.saveMhList([{ id: 12345, permalink: rogue.permalink, saleDay: '2026-12-18' }, { id: 23456, permalink: camry.permalink, saleDay: '2026-12-18' }], '2026-12-18T10:00:00.000Z', true);
    // The Camry is withdrawn before its sale: its page is gone.
    store.mhCarGone(23456, '2026-12-18T12:00:00.000Z');
    const shown = (iso: string) => mhShownLots(store, index, undefined, at(iso)).map(({ view }) => [view.id, view.sale?.left ?? null]);

    assert.deepEqual(shown('2026-12-18T13:00:00.000Z'), [[12345, null]], 'before the sale');
    assert.deepEqual(shown('2026-12-18T20:30:00.000Z'), [[12345, null]], 'half past midnight in Dubai: the sale goes on, the car stays');
    store.saveMhList([], '2026-12-18T22:15:00.000Z', true);
    assert.deepEqual(shown('2026-12-18T22:30:00.000Z'), [[12345, null]], 'past the announced end the sale may run on: its cars still selling');
    // A full reading of the lists, while the sale may run on, no longer shows the Rogue: it left them, sold or withdrawn.
    assert.deepEqual(shown('2026-12-19T00:30:00.000Z'), [[12345, '2026-12-18T22:15:00.000Z']], 'the sale surely over: it left the lists');
    assert.deepEqual(shown('2027-01-17T23:00:00.000Z'), [[12345, '2026-12-18T22:15:00.000Z']], 'still kept 30 days after its sale');
    assert.deepEqual(shown('2027-01-18T01:00:00.000Z'), [], 'and no longer after');

    // The sales the site lists: those to come and under way, whatever the day in Dubai.
    const lots = mhShownLots(store, index, undefined, at('2026-12-18T20:30:00.000Z')).map(({ view }) => view);
    const during = hallSalesOf(store.mhSales(), lots, null, at('2026-12-18T20:30:00.000Z'));
    assert.deepEqual([during.sales.map((s) => s.id), during.cars], [[1874], 1]);
    const late = hallSalesOf(store.mhSales(), mhShownLots(store, index, undefined, at('2026-12-18T23:30:00.000Z')).map(({ view }) => view), null, at('2026-12-18T23:30:00.000Z'));
    assert.deepEqual([late.sales.map((s) => s.id), late.cars], [[1874], 1], 'past its announced end, while it may run on');
    const after = hallSalesOf(store.mhSales(), mhShownLots(store, index, undefined, at('2026-12-19T10:00:00.000Z')).map(({ view }) => view), null, at('2026-12-19T10:00:00.000Z'));
    assert.deepEqual([after.sales.map((s) => s.id), after.cars], [[], 0], 'a sale over is not listed, nor its cars counted');
  } finally {
    store.close();
  }
});

test('a sale’s run list, linked from the join page, gives its cars their run numbers; it is read again only when its link changes', async () => {
  const { mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const { runListPdf } = await import('./pdfs.ts');
  const store = openStore(':memory:');
  const camry = '2014-toyota-camry-23456';
  const cars: Site['cars'] = {
    '2016-nissan-rogue-12345': { html: page('2016-nissan-rogue-12345'), lastmod: '2026-12-17T00:00:00.000Z' },
    [camry]: { html: page(camry, { year: 2014, make_title: 'TOYOTA', model_title: 'CAMRY', exterior_color: 'BLACK', bid_starting: 14500 }), lastmod: '2026-12-17T00:00:00.000Z' },
  };
  const list: Site['list'] = [
    { permalink: '2016-nissan-rogue-12345', day: '2026-12-18' },
    { permalink: camry, day: '2026-12-18' },
  ];
  const join = (file: string) =>
    `<html><body><a href="/auctions/live/1874">View Vehicles</a><a href="/auctions/view-run-list?file=uploads%2Fauction%2F${file}&amp;title=Latest%20Run%20List">Run List</a></body></html>`;
  const tonight = runListPdf('Auction List Friday December 18th - 7:00 PM', [
    [1, 2014, 'TOYOTA', 'CAMRY', 'BLACK', '000001', 'AED 14500'],
    [2, 2016, 'NISSAN', 'ROGUE', 'WHITE', '000002', 'AED 0'],
    // A car Raynlens does not have.
    [3, 2019, 'KIA', 'K5', 'RED', '000003', 'AED 9000'],
  ]);
  const files = (file: string, pdf: Uint8Array) => ({ [`${B}/auctions/live/join`]: join(file), [`https://cdn.marhabaauctions.com/uploads/auction/${file}`]: pdf });
  const index = indexListings([]);
  const runs = () => mhShownLots(store, index, undefined, Date.parse('2026-12-18T10:00:00.000Z')).map(({ view }) => [view.id, view.sale?.run ?? null]);
  try {
    const first = await readAt(store, { cars, list, sales: SALES, files: files('Run1874.pdf', tonight) }, '2026-12-18T09:00:00.000Z');
    assert.equal(first.res.runLists, 1);
    const sale = store.mhSales().find((s) => s.id === 1874);
    assert.equal(sale?.runList, 'uploads/auction/Run1874.pdf');
    assert.equal(sale?.runRows.length, 3);
    assert.doesNotMatch(JSON.stringify(store.mhSales()), /000001|000002|000003/, 'no VIN end is kept');
    assert.deepEqual(runs(), [
      [12345, 2],
      [23456, 1],
    ]);

    // The same link: the list is not read again.
    const again = await readAt(store, { cars, list, sales: SALES, files: files('Run1874.pdf', tonight) }, '2026-12-18T09:40:00.000Z');
    assert.equal(again.res.runLists, 0);
    assert.ok(!again.seen.some((u) => u.includes('cdn.marhabaauctions.com')));

    // A new link to a list of another day: kept without its rows, and the cars lose the numbers it would have given.
    const other = runListPdf('Auction List Saturday December 19th - 5:00 PM', [[1, 2016, 'NISSAN', 'ROGUE', 'WHITE', '000002', 'AED 0']]);
    const third = await readAt(store, { cars, list, sales: SALES, files: files('Run1874_b.pdf', other) }, '2026-12-18T10:20:00.000Z');
    assert.equal(third.res.runLists, 1);
    assert.deepEqual(store.mhSales().find((s) => s.id === 1874)?.runRows, []);
    assert.deepEqual(runs(), [
      [12345, null],
      [23456, null],
    ]);
  } finally {
    store.close();
  }
});

test('a run list with no row Raynlens can read is read again while its sale runs, though the join page no longer links it', async () => {
  const { openStore } = await import('../src/store.ts');
  const { pdfOf, runListPdf } = await import('./pdfs.ts');
  const store = openStore(':memory:');
  const cars: Site['cars'] = { '2016-nissan-rogue-12345': { html: page('2016-nissan-rogue-12345'), lastmod: '2026-12-17T00:00:00.000Z' } };
  const list: Site['list'] = [{ permalink: '2016-nissan-rogue-12345', day: '2026-12-18' }];
  const linked = '<html><body><a href="/auctions/live/1874">View Vehicles</a><a href="/auctions/view-run-list?file=uploads%2Fauction%2FRun1874.pdf&amp;title=Run">Run List</a></body></html>';
  const file = 'https://cdn.marhabaauctions.com/uploads/auction/Run1874.pdf';
  const site = (join: string, pdf: Uint8Array) => ({ cars, list, sales: SALES, files: { [`${B}/auctions/live/join`]: join, [file]: pdf } });
  const odd = pdfOf([{ x: 60, y: 800, text: 'A list of cars' }]);
  const plain = runListPdf('Auction List Friday December 18th - 7:00 PM', [[7, 2016, 'NISSAN', 'ROGUE', 'WHITE', '000002', 'AED 0']]);
  const rows = () => store.mhSales().find((s) => s.id === 1874)?.runRows.map((r) => r.run);
  try {
    await readAt(store, site(linked, odd), '2026-12-18T14:00:00.000Z');
    assert.deepEqual(rows(), []);
    // The sale runs, the link is gone: the file is read again, where it was.
    const during = await readAt(store, site('<html></html>', plain), '2026-12-18T16:00:00.000Z');
    assert.equal(during.res.runListsLinked, 0);
    assert.deepEqual(rows(), [7]);
    // Read: not again.
    const later = await readAt(store, site('<html></html>', plain), '2026-12-18T16:30:00.000Z');
    assert.ok(!later.seen.includes(file));
  } finally {
    store.close();
  }
});

test('a sale held in Oman is left aside with its cars, until they come back in a sale in the UAE', async () => {
  const { hallSalesOf, mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const { runListPdf } = await import('./pdfs.ts');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'mh-oman-'));
  const db = join(dir, 'a.db');
  const index = indexListings([]);
  const rogue = '2016-nissan-rogue-12345';
  const named = Array.from({ length: 6 }, (_, i) => `2016-nissan-rogue-${12345 + i}`);
  const list = (day: string, over: Record<string, unknown> = {}): Site['list'] => named.map((permalink) => ({ permalink, day, car: { ...LISTED, ...over } }));
  /** The six cars, in the sale of that number and day. */
  const cars = (sale: number, day: string, over: Record<string, unknown>): Site['cars'] =>
    Object.fromEntries(named.map((p) => [p, { html: page(p, { auction_index: sale, auction_date: day, ...over }), lastmod: `${day}T00:00:00.000Z` }]));
  const rows = (o: Record<string, unknown>) => JSON.stringify(named.map((permalink, i) => ({ _id: `o${i}`, permalink, orderNo: i + 1, ...o })));
  const sales = (data: string) => ({ ...SALES, 1874: salePage('<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>', data) });
  const linked = '<html><body><a href="/auctions/live/1874">View Vehicles</a><a href="/auctions/view-run-list?file=uploads%2Fauction%2FRun1874.pdf&amp;title=Run">Run List</a></body></html>';
  const file = 'https://cdn.marhabaauctions.com/uploads/auction/Run1874.pdf';
  const inRials = runListPdf('Auction List Friday December 18th - 7:00 PM', [[1, 2016, 'NISSAN', 'ROGUE', 'WHITE', '000002', 'OMR 1,250']]);
  let store = openStore(db);
  const look = (iso: string) => {
    const lots = mhShownLots(store, index, undefined, Date.parse(iso)).map(({ view }) => view);
    return { cars: lots.length, passes: lots.map((l) => l.sale?.passes?.length ?? 0), sales: hallSalesOf(store.mhSales(), lots, null, Date.parse(iso)).sales.map((s) => s.id) };
  };
  try {
    // Its page says nothing of the place: shown, until its run list turns out to be in rials.
    const quiet = { cars: cars(1874, '2026-12-18', { bid_starting: 1250 }), list: list('2026-12-18'), sales: sales(`{"totalCount":6,"initialData":${rows({})}}`) };
    await readAt(store, quiet, '2026-12-18T09:00:00.000Z');
    assert.deepEqual(look('2026-12-18T10:00:00.000Z'), { cars: 6, passes: [0, 0, 0, 0, 0, 0], sales: [1874, 1875] });
    const priced = { ...quiet, files: { [`${B}/auctions/live/join`]: linked, [file]: inRials } };
    const read = await readAt(store, priced, '2026-12-18T10:30:00.000Z');
    assert.equal(read.res.runLists, 1);
    assert.deepEqual(look('2026-12-18T11:00:00.000Z'), { cars: 0, passes: [], sales: [1875] });
    const again = await readAt(store, priced, '2026-12-18T11:00:00.000Z');
    assert.ok(!again.seen.includes(file), 'its list has nothing more to give');

    // A sale read before Raynlens kept the place, its page and its list saying nothing: by the step of its cars' bids.
    store.db.exec("UPDATE mh_sales SET abroad = NULL, run_list_currency = NULL; UPDATE mh_cars SET oman = NULL, car = json_set(car, '$.step', 50)");
    assert.equal(look('2026-12-18T11:00:00.000Z').cars, 6);
    store.close();
    store = openStore(db);
    assert.deepEqual(look('2026-12-18T11:00:00.000Z'), { cars: 0, passes: [], sales: [1875] });

    // Its page says it is in the UAE after all, before it begins: taken.
    await readAt(store, { ...quiet, list: list('2026-12-18', { market_region: 'uae' }), sales: sales(`{"totalCount":6,"initialData":${rows({ market_region: 'uae' })}}`) }, '2026-12-18T12:00:00.000Z', { lists: true });
    assert.equal(look('2026-12-18T12:00:00.000Z').cars, 6);
    await readAt(store, { ...quiet, sales: sales(`{"totalCount":6,"initialData":${rows({ market_region: 'oman' })}}`) }, '2026-12-18T12:30:00.000Z');
    assert.equal(look('2026-12-18T12:30:00.000Z').cars, 0);

    // Not sold there, the cars come back in a sale in the UAE: shown, their price in rials never told as an earlier one.
    const uae = salePage('<span>Sun, 20 Dec 2026</span><span>05:00 PM (UAE)</span>', `{"totalCount":80,"initialData":${rows({ market_region: 'uae', display_currency: 'AED' })}}`);
    const back = { cars: cars(1875, '2026-12-20', { bid_starting: 14500 }), list: list('2026-12-20'), sales: { ...quiet.sales, 1875: uae } };
    await readAt(store, back, '2026-12-19T12:00:00.000Z');
    assert.deepEqual(look('2026-12-19T12:30:00.000Z'), { cars: 6, passes: [0, 0, 0, 0, 0, 0], sales: [1875] });
    assert.equal(mhShownLots(store, index, undefined, Date.parse('2026-12-19T12:30:00.000Z')).find(({ view }) => view.url.endsWith(rogue))?.view.price, 14500);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('where a sale is held: as the calendar says for that day, else its place, else its page, but not against most of the cars known in it', async () => {
  const { hallSalesOf } = await import('../src/view.ts');
  const store = openStore(':memory:');
  const sale = (over: Record<string, unknown> = {}) => ({ id: 1875, startsAt: '2026-12-20T13:00:00.000Z', endsAt: null, branch: null, total: 80, runs: {}, abroad: null, ...over });
  const calendar = (country: string, day = '2026-12-20') => readCalendar(calendarPage(onCalendar(1875, day, '17:00', { country })))!;
  const held = (over: Record<string, unknown>, all = calendar('UAE').slice(1)) => heldAbroad(store, sale(over), all);
  try {
    assert.deepEqual([held({}), held({ abroad: false }), held({ abroad: true })], [null, false, true], 'as its page says');
    const at = (branch: string, abroad: boolean) => held({ branch, abroad });
    assert.deepEqual([at('12 Some Road, Industrial Area-2, Sharjah, UAE', true), at('Oman Street, Ajman', true)], [false, false]);
    assert.deepEqual([at('Dubai Street, Muscat, Oman', false), at('Main Branch', true), at('Main Branch', false)], [true, true, false]);
    assert.deepEqual([held({ abroad: true, branch: 'Muscat, Oman' }, calendar('UAE')), held({ branch: 'Dubai, UAE' }, calendar('Oman'))], [false, true], 'the calendar first');
    assert.deepEqual([held({ abroad: true }, calendar('UAE', '2026-12-21')), held({ abroad: true }, calendar(''))], [true, true], 'of another day, or without a country');

    // The cars its page shows wait in Oman; most of those known in it are priced in dirhams.
    const know = (n: number, step: number) => {
      const permalink = `2016-nissan-rogue-${n}`;
      store.saveMhCar({ ...readCar(page(permalink, { auction_index: 1875, auction_date: '2026-12-20' }), permalink)!, step }, null, '2026-12-18T09:00:00.000Z');
    };
    for (const n of [12341, 12342, 12343, 12344]) know(n, 500);
    assert.equal(held({ abroad: true }), true, 'too few to tell');
    know(12345, 50);
    assert.equal(held({ abroad: true }), false);
    assert.equal(held({ abroad: true, startsAt: '2026-12-21T13:00:00.000Z' }), true, 'they are of another day');
    for (const n of [12346, 12347, 12348, 12349]) know(n, 50);
    assert.equal(held({ abroad: true }), true);

    // Kept as the calendar says: told when a sale changes sides, not when it was only unsaid.
    const kept = () => store.mhSales().map((s) => s.abroad);
    store.saveMhSale(sale({ abroad: true }), '2026-12-18T09:00:00.000Z');
    assert.deepEqual([countriesBy(store, calendar('UAE', '2026-12-21')), countriesBy(store, calendar('')), kept()], [[], [], [true]]);
    assert.deepEqual([countriesBy(store, calendar('UAE')), kept(), countriesBy(store, calendar('UAE'))], [[{ id: 1875, abroad: false }], [false], []]);
    assert.deepEqual([countriesBy(store, calendar('Oman')), kept()], [[{ id: 1875, abroad: true }], [true]]);
    store.db.exec('UPDATE mh_sales SET abroad = NULL');
    assert.deepEqual([countriesBy(store, calendar('UAE')), kept()], [[], [false]]);

    // One of which nothing is known but its hour is not told: it may be held anywhere.
    const told = (over: Record<string, unknown>) => hallSalesOf([sale(over)], [], null, Date.parse('2026-12-19T06:00:00.000Z')).sales.length;
    assert.deepEqual([told({ total: null }), told({ total: 0 }), told({ abroad: true })], [0, 0, 0]);
    assert.deepEqual([told({}), told({ total: null, branch: 'Main Branch' }), told({ total: null, abroad: false })], [1, 1, 1]);
  } finally {
    store.close();
  }
});

test('the price a car had in rials, in a sale known by its cars only, is not told as an earlier one', async () => {
  const { mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'mh-oman-'));
  let store = openStore(join(dir, 'a.db'));
  const passes = () => mhShownLots(store, indexListings([]), undefined, Date.parse('2026-12-18T12:00:00.000Z')).map(({ view }) => view.sale?.passes ?? []);
  try {
    // Offered in rials on the 10th, in a sale whose page was never read; then in a sale in the UAE, its step left as it was.
    const at = (sale: number, day: string, start: number) => {
      const car = readCar(carPage({ auction_index: sale, auction_date: day, bid_starting: start }), '2016-nissan-rogue-12345');
      assert.ok(car);
      store.saveMhCar(car, null, `${day}T06:00:00.000Z`);
    };
    at(901, '2026-12-10', 1250);
    at(1874, '2026-12-18', 14500);
    store.db.exec("UPDATE mh_cars SET car = json_set(car, '$.step', 50)");
    store.saveMhSale({ id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: null, total: 154, runs: {}, abroad: false }, '2026-12-18T06:00:00.000Z');
    assert.deepEqual(passes(), [[{ at: '2026-12-10T08:00:00.000Z', start: 1250 }]]);
    store.close();
    store = openStore(join(dir, 'a.db'));
    assert.deepEqual(passes(), [[]]);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a car seen in the hall during its sale: its place on the block, when it came up, and that its turn is over', async () => {
  const { mhShownLots } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const store = openStore(':memory:');
  const index = indexListings([]);
  const T = '2026-12-18T10:00:00.000Z';
  try {
    store.saveMhSale({ id: 1874, startsAt: '2026-12-18T14:45:00.000Z', endsAt: null, branch: null, total: 154, runs: { '12345': { run: 7, yard: null } } }, T);
    const rogue = readCar(carPage(), '2016-nissan-rogue-12345');
    const camry = readCar(carPage({ permalink: '2014-toyota-camry-23456', make_title: 'TOYOTA', model_title: 'CAMRY' }), '2014-toyota-camry-23456');
    assert.ok(rogue && camry);
    for (const c of [rogue, camry]) store.saveMhCar(c, null, T);
    const seen = () => {
      const lots = mhShownLots(store, index, undefined, Date.parse('2026-12-18T15:20:00.000Z')).map(({ view }) => view);
      return lots.map(({ id, sale }) => [id, sale?.run, sale?.up ?? null, sale?.done ?? null, sale?.bid ?? null, sale?.green ?? null, sale?.greenBid ?? null]).sort();
    };
    store.saveHallCars('mh', [{ sale: 1874, car: 12345, run: 9, up: '2026-12-18T15:10:00.000Z', done: null, bid: 14_500, green: false, greenBid: null, lane: null }], '2026-12-18T15:10:05.000Z');
    // The same number in another house's hall, and in another sale: not this one.
    store.saveHallCars('aq', [{ sale: 1874, car: 23456, run: 11, up: '2026-12-18T15:14:00.000Z', done: null, bid: 9_000, green: true, greenBid: 9_000, lane: null }], '2026-12-18T15:14:05.000Z');
    store.saveHallCars('mh', [{ sale: 1875, car: 23456, run: 12, up: '2026-12-18T15:14:00.000Z', done: null, bid: 9_500, green: true, greenBid: 9_250, lane: null }], '2026-12-18T15:14:05.000Z');
    assert.deepEqual(seen(), [
      [12345, 9, '2026-12-18T15:10:00.000Z', null, 14_500, false, null],
      [23456, null, null, null, null, null, null],
    ]);
    // The hall went on to the next car, and no longer lists the other one, which was not seen on the block: no place, no time.
    store.saveHallCars(
      'mh',
      [
        { sale: 1874, car: 12345, run: 9, up: '2026-12-18T15:10:00.000Z', done: '2026-12-18T15:12:00.000Z', bid: 15_250, green: true, greenBid: 15_000, lane: null },
        { sale: 1874, car: 23456, run: null, up: null, done: '2026-12-18T15:12:05.000Z', bid: null, green: null, greenBid: null, lane: null },
      ],
      '2026-12-18T15:12:05.000Z',
    );
    assert.deepEqual(seen(), [
      [12345, 9, '2026-12-18T15:10:00.000Z', '2026-12-18T15:12:00.000Z', 15_250, true, 15_000],
      [23456, null, null, '2026-12-18T15:12:05.000Z', null, null, null],
    ]);
    // The house puts it back in its list: it is for sale again.
    store.saveHallCars('mh', [{ sale: 1874, car: 23456, run: null, up: null, done: null, bid: null, green: null, greenBid: null, lane: null }], '2026-12-18T15:15:00.000Z');
    assert.deepEqual(seen()[1], [23456, null, null, null, null, null, null]);
  } finally {
    store.close();
  }
});

test('the page of a sale to come gives all its cars, by its own filters: those the lists lack are put in it, each with its run number', async () => {
  const store = openStore(':memory:');
  const FRIDAY = '<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>';
  /** Thirty cars of five years; the ninth stands in Oman. */
  const its = Array.from({ length: 30 }, (_, i): Hall['cars'][number] => ({
    permalink: `2016-nissan-rogue-${12341 + i}`,
    run: i + 1,
    car: { year: 2014 + (i % 5), warehouse_name: i === 8 ? 'Oman Yard' : 'Example Yard', ...(i % 5 === 2 && { year: 2016 }) },
  }));
  const extra = { permalink: '2020-kia-optima-22222', run: 31, car: { year: 2020, make_title: 'KIA', model_title: 'OPTIMA', body_type: 'SEDAN' } };
  /** One Raynlens knows in the sale of two days before, where it was not sold: its own page still says so. */
  const late = its[20]!.permalink;
  const old = page(late, { auction_date: '2026-12-16', auction_index: 1870 });
  /** The first one has its own page, which says it is in the sale, whatever happens. */
  const one = its[0]!.permalink;
  const site = (cars: Hall['cars'], over: Partial<Site> = {}): Site => ({
    cars: { [late]: { html: old, lastmod: '2026-12-16T00:00:00.000Z' }, [one]: { html: page(one) } },
    // The lists know the first eighteen, and nothing of the others.
    list: its.slice(0, 18).map(({ permalink, car }) => ({ permalink, day: '2026-12-18', car: { ...LISTED, ...car } })),
    sales: SALES,
    halls: { 1874: { words: FRIDAY, cars } },
    ...over,
  });
  const parts = (seen: string[]) => seen.filter((u) => u.includes('/auctions/live/1874?')).length;
  const runs = () => Object.fromEntries(Object.entries(store.mhSales().find((s) => s.id === 1874)!.runs).map(([id, r]) => [id, r.run]));
  const inIt = () => [...store.mhKnown()].filter(([, k]) => k.saleId === 1874 && k.saleDay === '2026-12-18' && !k.gone).length;
  const said: string[] = [];
  const say = (msg: string) => void (/its own page/.test(msg) && said.push(msg.replace(/\(\d+ s\)/, '')));
  try {
    await readAt(store, { ...site([]), list: [{ permalink: late, day: '2026-12-16' }], sales: { 1870: salePage('<span>Wed, 16 Dec 2026</span><span>06:45 PM (UAE)</span>', '{"totalCount":0,"initialData":[]}') }, halls: {} }, '2026-12-16T08:00:00Z');
    assert.equal(store.mhKnown().get(12361)?.saleDay, '2026-12-16');

    const first = await readAt(store, site(its), '2026-12-18T08:00:00Z', { say });
    assert.ok(parts(first.seen) >= 3 && parts(first.seen) <= 8, `${parts(first.seen)} parts`);
    assert.equal(new Set(first.seen.filter((u) => u.includes('?'))).size, parts(first.seen), 'none twice');
    assert.equal(inIt(), 30);
    assert.deepEqual(runs(), Object.fromEntries(its.map(({ permalink, run }) => [permalink.split('-').at(-1), run])));
    assert.match(said[0]!, /^marhaba: the cars of sale 1874, by its own page: 30 of 30, on \d more pages ; 11 not known here, 1 known elsewhere; 0 have left it$/);
    const shown = await shownAt(store, '2026-12-18T08:30:00Z');
    assert.equal(shown.length, 29, 'all but the one in Oman');
    assert.deepEqual(shown.map((v) => v.sale?.run).sort((a, b) => a! - b!), its.map((c) => c.run).filter((run) => run !== 9));
    assert.equal(shown.find((v) => v.id === 12361)?.sale?.run, 21);
    holdsNoSecret(store);

    // Half an hour later, as many cars: nothing more is asked. One more is announced: all are asked for again.
    assert.equal(parts((await readAt(store, site(its), '2026-12-18T08:30:00Z')).seen), 0);
    assert.equal(inIt(), 30);
    // The first car left, and the others moved up: the page shows its first twelve at once, the others follow with the whole reading.
    const next = [...its.slice(1), extra].map((c, i) => ({ ...c, run: i + 1 }));
    const more = await readAt(store, site(next), '2026-12-18T09:00:00Z', { say });
    assert.equal(parts(more.seen), 0, 'as many as before');
    assert.equal(Object.values(runs()).filter((run) => run === 12).length, 1, 'no number stands for two cars');
    const grown = [...next, { permalink: '2020-kia-optima-22223', run: 31, car: extra.car }];
    assert.ok(parts((await readAt(store, site(grown), '2026-12-18T09:30:00Z', { say })).seen) >= 3);
    assert.deepEqual([runs()['12342'], runs()['12370'], runs()['22222'], runs()['22223'], runs()['12341']], [1, 29, 30, 31, undefined]);
    assert.match(said.at(-1)!, /31 of 31, .* 2 not known here, 0 known elsewhere; 1 have left it/);
    // It is in no sale any more, though the lists and its own page go on saying so; nor was that a turn it had.
    const gone = async (when: string) => {
      const k = store.mhKnown().get(12341)!;
      assert.deepEqual([k.saleId, k.saleDay, store.mhRuns().get(12341) ?? null], [null, null, null], when);
      assert.ok(!(await shownAt(store, when)).some((v) => v.id === 12341));
    };
    assert.equal(inIt(), 31);
    await gone('2026-12-18T09:40:00Z');

    // An hour later, the lists still show the first one there, and a car of the sale in a later one; another's page still names the sale
    // before: its page has said better. Nor do they leave it, those neither the lists nor the sitemaps name.
    const price = store.mhCar(12361)!.startBid;
    const lists = await readAt(
      store,
      site(grown, {
        cars: { [late]: { html: page(late, { auction_date: '2026-12-16', auction_index: 1870, bid_starting: 7000, odometer: 90000 }), lastmod: '2026-12-18T10:00:00.000Z' }, [one]: { html: page(one) } },
        list: [...site([]).list!, { permalink: its[22]!.permalink, day: '2026-12-20' }],
      }),
      '2026-12-18T10:10:00Z',
      { lists: true },
    );
    assert.deepEqual([parts(lists.seen), lists.carPagesRead().includes(one), lists.carPagesRead().includes(late)], [0, true, true]);
    await gone('2026-12-18T10:10:00Z');
    assert.equal(inIt(), 31);
    const stays = store.mhCar(12361)!;
    assert.deepEqual([stays.saleDay, stays.saleId, stays.odometer, stays.startBid], ['2026-12-18', 1874, 90000, price]);
    assert.ok(price !== null && price !== 7000);

    // Once more just before it starts, then never: its page shows its room.
    assert.ok(parts((await readAt(store, site(grown), '2026-12-18T14:25:00Z')).seen) >= 3);
    const during = await readAt(store, { ...site(grown), halls: { 1874: { words: '<span>Fri, 18 Dec 2026</span><span>06:50 PM (UAE)</span>', cars: [] } } }, '2026-12-18T15:20:00Z');
    assert.equal(parts(during.seen), 0);
    assert.equal(runs()['22222'], 30, 'they stay');
    await gone('2026-12-18T15:20:00Z');
    assert.equal(inIt(), 31);
  } finally {
    store.close();
  }
});

test('a page that shows its room, or lacks many of its cars at once, empties no sale; one put off to another day takes its cars back', async () => {
  const store = openStore(':memory:');
  const words = (day: string) => `<span>${day}</span><span>06:45 PM - 02:00 AM (UAE)</span>`;
  const its = Array.from({ length: 24 }, (_, i): Hall['cars'][number] => ({ permalink: `2016-nissan-rogue-${12341 + i}`, run: i + 1, car: { year: 2010 + (i % 4), warehouse_name: 'Example Yard' } }));
  const list = (day: string) => its.map(({ permalink, car }) => ({ permalink, day, car: { ...LISTED, ...car } }));
  const site = (cars: Hall['cars'], over: Partial<Site> = {}): Site => ({ cars: {}, list: list('2026-12-18'), sales: SALES, halls: { 1874: { words: words('Fri, 18 Dec 2026'), cars } }, ...over });
  const parts = (seen: string[]) => seen.filter((u) => u.includes('/auctions/live/1874?')).length;
  const noted = (s: typeof store) => (JSON.parse(s.meta('mh-wholes')!) as Record<string, { day: string; total: number | null; whole: boolean }>)[1874]!;
  const inIt = () => [...store.mhKnown()].filter(([, k]) => k.saleId === 1874 && k.saleDay === '2026-12-18' && !k.gone).length;
  const last = () => store.mhSales().find((s) => s.id === 1874)!;
  const said: string[] = [];
  const say = (msg: string) => void (/the cars of sale 1874, by its own page/.test(msg) && said.push(msg));
  try {
    await readAt(store, site(its), '2026-12-18T06:00:00Z', { say });
    assert.deepEqual([inIt(), Object.keys(last().runs).length], [24, 24]);

    // Three cars alone, four hours later: they come up first, and nobody leaves.
    await readAt(store, site(its.slice(3, 6).map((c, i) => ({ ...c, run: i + 1 }))), '2026-12-18T10:00:00Z', { say });
    assert.match(said.at(-1)!, /3 of 3, .* 0 have left it; WARNING it lacks too many of the 24 known here at once: they stay$/);
    assert.equal(inIt(), 24);
    assert.deepEqual([last().runs['12344']?.run, last().runs['12341'], last().runs['12350']?.run], [1, undefined, 10]);
    // An hour later, all of them again: believed at once.
    await readAt(store, site(its), '2026-12-18T11:00:00Z', { say });
    assert.match(said.at(-1)!, /24 of 24, .* 0 have left it$/);
    // Its room is open: its page says nothing of the sale. Nor does one that shows no car. What it said before stands.
    const open = its.map((c) => ({ ...c, car: { ...c.car, is_in_live: '1' } }));
    for (const [when, cars] of [['2026-12-18T14:05:00Z', open], ['2026-12-18T14:35:00Z', []]] as const) {
      assert.equal(parts((await readAt(store, site([...cars]), when, { say })).seen), 0);
      assert.equal(said.length, 3, when);
      assert.equal(inIt(), 24);
      assert.equal(noted(store).whole, true);
    }
  } finally {
    store.close();
  }

  // Two cars leave a sale, which is put off to the next day with all of them: its page and the lists say so.
  const other = openStore(':memory:');
  try {
    await readAt(other, site(its), '2026-12-18T06:00:00Z');
    await readAt(other, site(its.slice(2)), '2026-12-18T09:10:00Z');
    const known = () => [...other.mhKnown()].filter(([, k]) => k.saleId === 1874 && !k.gone).length;
    assert.equal(known(), 22);
    const moved: Site = { cars: {}, list: list('2026-12-19'), sales: SALES, halls: { 1874: { words: words('Sat, 19 Dec 2026'), cars: its.map((c) => ({ ...c, car: { ...c.car, auction_date: '2026-12-19' } })) } } };
    // Its page is read whole at once, that of the day it had being none for this one.
    assert.ok(parts((await readAt(other, moved, '2026-12-18T09:30:00Z')).seen) > 0);
    assert.equal(known(), 24);
    assert.equal(parts((await readAt(other, moved, '2026-12-18T10:00:00Z')).seen), 0);
    assert.equal(known(), 24);

    // While its page is read, its calendar announces more cars: what it says is kept, and those are asked for next.
    const sale = () => other.mhSales().find((s) => s.id === 1874)!;
    const meanwhile = (over: Partial<Parameters<typeof other.saveMhSale>[0]>) => (url: string) => void (url.includes('/auctions/live/1874?') && other.saveMhSale({ ...sale(), ...over }, '2026-12-18T13:10:00.000Z'));
    said.length = 0;
    await readAt(other, { ...moved, asked: meanwhile({ total: 30 }) }, '2026-12-18T13:10:00Z', { say });
    assert.deepEqual([sale().total, noted(other).total, known(), said.length], [30, 24, 24, 1]);
    // Then it is put off, as the page is read once more: that reading says nothing of its new day.
    const put = await readAt(other, { ...moved, asked: meanwhile({ startsAt: '2026-12-22T14:45:00.000Z' }) }, '2026-12-18T16:20:00Z', { say });
    assert.deepEqual([parts(put.seen) > 0, said.length, sale().startsAt], [true, 1, '2026-12-22T14:45:00.000Z']);
  } finally {
    other.close();
  }
});

test('the page of a sale to come is read whole at first, when it has more cars, every three hours, and once more just before it starts', async () => {
  const { wholeDue } = await import('../src/marhaba.ts');
  const START = '2026-12-18T14:45:00.000Z';
  const sale = (over: { startsAt?: string | null; total?: number; abroad?: boolean; off?: string } = {}) => ({ id: 1874, startsAt: START, endsAt: null, branch: null, total: 90, runs: {}, abroad: false, off: null, ...over });
  const due = (time: string, s: ReturnType<typeof sale>, last?: { at: string; total: number; day?: string; whole?: boolean; none?: true }) =>
    wholeDue(
      {
        mhSales: () => [s] as never,
        meta: () => (last ? JSON.stringify({ 1874: { rules: 3, day: '2026-12-18', whole: true, out: [], ...last, at: `2026-12-18T${last.at}:00.000Z` } }) : null),
      } as never,
      Date.parse(`2026-12-18T${time}:00.000Z`),
    ).map((x) => [x.more, x.before]);
  assert.deepEqual(due('08:00', sale()), [[true, null]], 'never read');
  const read = { at: '08:00', total: 90 };
  assert.deepEqual(due('08:10', sale({ total: 95 }), read), [], 'too soon');
  assert.deepEqual(due('08:25', sale({ total: 95 }), read), [[true, 90]]);
  assert.deepEqual(due('08:25', sale({ total: 88 }), read), [[false, 90]], 'fewer cars');
  assert.deepEqual(due('10:59', sale(), read), []);
  assert.deepEqual(due('11:00', sale(), read), [[false, 90]]);
  assert.deepEqual([due('08:59', sale(), { ...read, whole: false }), due('09:00', sale(), { ...read, whole: false })], [[], [[false, 90]]], 'some were not found');
  assert.deepEqual([due('08:24', sale(), { ...read, none: true }), due('08:25', sale(), { ...read, none: true })], [[], [[false, 90]]], 'it showed none');
  assert.deepEqual(due('14:19', sale(), { at: '14:00', total: 90 }), []);
  assert.deepEqual(due('14:20', sale(), { at: '14:00', total: 90 }), [[false, 90]], 'just before it starts');
  assert.deepEqual(due('14:40', sale(), { at: '14:20', total: 90 }), []);
  assert.deepEqual(due('14:45', sale({ total: 95 }), read), [], 'it has begun');
  assert.deepEqual(due('08:10', sale(), { ...read, day: '2026-12-11' }), [[true, null]], 'the same number, given to another sale');
  for (const none of [sale({ abroad: true }), sale({ off: START }), sale({ startsAt: null })]) assert.deepEqual(due('08:00', none), []);
});

test('once the hour of a sale has come, its page gives the order of its cars again, until one comes up or its room opens; none leaves the sale then', async () => {
  const words = '<span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>';
  const its = Array.from({ length: 24 }, (_, i): Hall['cars'][number] => ({ permalink: `2016-nissan-rogue-${12341 + i}`, run: i + 1, car: { year: 2010 + (i % 4), warehouse_name: 'Example Yard' } }));
  // The other way round, without the first one.
  const back = its.slice(1).map((c, i) => ({ ...c, run: 23 - i }));
  const list = its.map(({ permalink, car }) => ({ permalink, day: '2026-12-18', car: { ...LISTED, ...car } }));
  const site = (cars: Hall['cars'], over: Partial<Site> = {}): Site => ({ cars: {}, list, sales: SALES, halls: { 1874: { words, cars } }, ...over });
  const said: string[] = [];
  const say = (msg: string) => void (/the cars of sale 1874, by its own page/.test(msg) && said.push(msg));
  const parts = (seen: string[]) => seen.filter((u) => u.includes('/auctions/live/1874?')).length;
  const open = back.map((c) => ({ ...c, car: { ...c.car, is_in_live: '1' } }));
  const runs = (store: ReturnType<typeof openStore>) => ['12341', '12342', '12364'].map((id) => store.mhSales().find((s) => s.id === 1874)!.runs[id]?.run);
  const inIt = (store: ReturnType<typeof openStore>) => [...store.mhKnown()].filter(([, k]) => k.saleId === 1874 && !k.gone).length;
  const store = openStore(':memory:');
  try {
    await readAt(store, site(its), '2026-12-18T14:25:00Z', { say });
    assert.deepEqual(runs(store), [1, 2, 24]);
    assert.equal(parts((await readAt(store, site(back), '2026-12-18T14:46:00Z', { say })).seen), 0, 'read twenty minutes ago');
    await readAt(store, site(back), '2026-12-18T14:55:00Z', { say });
    assert.match(said.at(-1)!, /23 of 23, .* its hour has come: none is taken out of it$/);
    assert.deepEqual([runs(store), inIt(store)], [[undefined, 23, 1], 24]);

    // Its hall opens while its page is read: that reading says nothing.
    const asked = (halls: Site['halls']) => (url: string) => void (url.includes('/auctions/live/1874?') && (halls![1874]!.cars = open));
    const during = site(its);
    assert.ok(parts((await readAt(store, { ...during, asked: asked(during.halls) }, '2026-12-18T15:25:00Z', { say })).seen) > 0);
    assert.deepEqual([said.length, runs(store), inIt(store)], [2, [undefined, 23, 1], 24]);
    // It is open: its page shows its room.
    assert.equal(parts((await readAt(store, site(open), '2026-12-18T15:55:00Z', { say })).seen), 0);
    // It looks closed again, but somebody saw a car come up.
    const up = (at: string | null) => store.saveHallCars('mh', [{ sale: 1874, car: 12364, run: 1, up: at, done: null, bid: null, green: null, greenBid: null, lane: null }], '2026-12-18T16:00:00.000Z');
    up('2026-12-18T16:00:00.000Z');
    assert.equal(parts((await readAt(store, site(its), '2026-12-18T16:25:00Z', { say })).seen), 0);
    // Nobody did, but its hour is long past.
    up(null);
    assert.ok(parts((await readAt(store, site(its), '2026-12-18T16:55:00Z', { say })).seen) > 0);
    assert.equal(parts((await readAt(store, site(its), '2026-12-18T17:45:00Z', { say })).seen), 0);
    assert.deepEqual([said.length, runs(store), inIt(store)], [3, [1, 2, 24], 24]);
  } finally {
    store.close();
  }
});

test('a page not filled in yet is completed by what the lists, and the page of its sale, show of its car', async () => {
  const store = openStore(':memory:');
  const [one, two] = ['2016-nissan-rogue-12345', '2016-nissan-rogue-12346'] as const;
  const empty = { featured_image: null, other_images: [], odometer: null, odometer_type: null, body_type: null, primary_damage: null, secondary_damage: null };
  const site = (first: Record<string, unknown>, rows: (Record<string, unknown> | undefined)[]): Site => ({
    cars: { [one]: { html: page(one, first) }, [two]: { html: page(two, empty) } },
    list: [one, two].map((permalink, i) => ({ permalink, day: '2026-12-18', car: rows[i] })),
    sales: SALES,
  });
  const facts = (id: number) => {
    const c = store.mhCar(id)!;
    return [c.photos.length, c.odometer, c.unit, c.body, c.damage.join(), c.listed];
  };
  try {
    // The lists show all of the first one before its page is read, and of the second one two hours later.
    await readAt(store, site(empty, [LISTED, undefined]), '2026-12-18T08:00:00Z');
    assert.deepEqual([12345, 12346].map(facts), [[1, 81_250, 'mi', 'SUV', 'Front End', undefined], [0, null, null, null, '', undefined]]);
    await readAt(store, site(empty, [{}, LISTED]), '2026-12-18T10:05:00Z');
    assert.deepEqual([12345, 12346].map(facts), [[1, 81_250, 'mi', 'SUV', 'Front End', undefined], [1, 81_250, 'mi', 'SUV', 'Front End', undefined]], 'what was known stays');
    // Once it is filled in, its own page alone counts.
    await readAt(store, site({ odometer: '50,000', odometer_type: 'KM', primary_damage: null, secondary_damage: null }, [LISTED, LISTED]), '2026-12-18T11:05:00Z');
    assert.deepEqual(facts(12345), [2, 50_000, 'km', 'SUV', '', undefined]);
    await readAt(store, site({}, [LISTED, LISTED]), '2026-12-18T12:10:00Z');
    assert.deepEqual(facts(12345), [2, 50_000, 'km', 'SUV', '', undefined]);
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('the page of a car just added, without a photo or its mileage yet, is read again within the hour, and sooner before its sale', async () => {
  const store = openStore(':memory:');
  const [full, bare, short] = ['2016-nissan-rogue-12345', '2016-nissan-rogue-12346', '2016-nissan-rogue-12347'] as const;
  const read = async (time: string, photo = false) => {
    const cars = { [full]: { html: page(full) }, [bare]: { html: page(bare, photo ? {} : { featured_image: null, other_images: [] }) }, [short]: { html: page(short, { odometer: null }) } };
    const list = [full, bare, short].map((permalink) => ({ permalink, day: '2026-12-18' }));
    return (await readAt(store, { cars, list, sales: SALES }, `2026-12-18T${time}:00Z`)).carPagesRead().sort();
  };
  try {
    assert.deepEqual(await read('08:00'), [full, bare, short]);
    assert.deepEqual(await read('08:30'), []);
    assert.deepEqual(await read('09:00'), [bare, short]);
    // Its photos have come.
    assert.deepEqual(await read('10:00', true), [bare, short]);
    assert.equal(store.mhCar(12346)?.photos.length, 2);
    assert.deepEqual(await read('11:00', true), [short]);
    // The hour before the sale begins, at 14:45.
    assert.deepEqual(await read('13:50', true), [short]);
    assert.deepEqual(await read('14:15', true), [full, short]);
    assert.deepEqual(await read('14:30', true), []);
    assert.deepEqual(await read('14:50', true), [], 'it has begun');
  } finally {
    store.close();
  }
});
