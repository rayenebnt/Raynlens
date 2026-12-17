import assert from 'node:assert/strict';
import { test } from 'node:test';

// Pages read without waiting between requests: the site is a stand-in here.
process.env.MH_GAP_MS = '1';
process.env.MH_PHOTO_GAP_MS = '1';
const { dubaiDay, idOf, pullMarhaba, readCar, readSale, readSitemap } = await import('../src/marhaba.ts');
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
  bid_increment: 50,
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
  const data = `4:["$","div",null,{"vehicle":${JSON.stringify(carObject(over))},"related":[{"_id":"b2","permalink":"2015-nissan-rogue-99999","year":2015}],"auctionDetails":{"auction_date":"2026-12-18","auction_time":"18:45","_id":"x","finalP":"SECRET-FINAL"}}]`;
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
  assert.equal(car.step, 50);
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

// ---------------------------------------------------------------- a whole reading, against a stand-in of the site

const B = 'https://marhabaauctions.com';
const lastmods: Record<string, string> = {
  '2016-nissan-rogue-12345': '2026-12-17T00:00:00.000Z',
  '2015-kia-optima-22222': '2026-12-16T00:00:00.000Z',
  '2009-toyota-camry-33333': '2026-03-02T00:00:00.000Z',
  '2012-lexus-is-250-44444': '2026-02-01T00:00:00.000Z',
};
/** The newest pages have no date in the sitemap yet. */
const NEW = '2025-kia-k5-55555';
function site(cars: Record<string, string>) {
  const seen: string[] = [];
  const pages: Record<string, string> = {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap><sitemap><loc>${B}/sitemap-sold.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url><url><loc>${B}/auctions/live/1870</loc></url></urlset>`,
    [`${B}/sitemap-vehicles-1.xml`]: `<urlset>${Object.keys(cars)
      .map((p) => `<url><loc>${B}/vehicles/${p}</loc>${lastmods[p] ? `<lastmod>${lastmods[p]}</lastmod>` : ''}</url>`)
      .join('')}</urlset>`,
    [`${B}/auctions/live/1874`]: salePage(
      '<span>Fri, 18 Dec 2026</span><span>06:45 PM (UAE)</span>',
      `{"totalCount":3,"initialData":[{"_id":"a","permalink":"2012-lexus-is-250-44444","orderNo":1,"warehouse_name":"Saja auction yard"}]}`,
    ),
    [`${B}/auctions/live/1870`]: salePage('<span>Fri, 11 Dec 2026</span><span>06:45 PM (UAE)</span>', '{"totalCount":200,"initialData":[]}'),
    ...Object.fromEntries(Object.entries(cars).map(([p, html]) => [`${B}/vehicles/${p}`, html])),
  };
  const fetchStub = (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    const body = pages[url];
    return body === undefined ? new Response('not found', { status: 404 }) : new Response(body, { status: 200 });
  }) as typeof fetch;
  return { seen, fetchStub };
}

test('a reading takes the sales, then the new car pages, recent or first in a sale, and notices cars that left', async () => {
  const store = openStore(':memory:');
  const page = (permalink: string, over: Record<string, unknown> = {}) => carPage({ permalink, ...over });
  const cars = {
    '2016-nissan-rogue-12345': page('2016-nissan-rogue-12345'),
    '2015-kia-optima-22222': page('2015-kia-optima-22222', { sold: [{ payment_name: 'SECRET' }] }),
    '2009-toyota-camry-33333': page('2009-toyota-camry-33333'),
    '2012-lexus-is-250-44444': page('2012-lexus-is-250-44444'),
    [NEW]: page(NEW),
  };
  const real = globalThis.fetch;
  const now = () => new Date('2026-12-17T22:30:00Z');
  try {
    const one = site(cars);
    globalThis.fetch = one.fetchStub;
    const res = await pullMarhaba(store, { now, recentDays: 30 });
    assert.equal(res.sales, 2);
    assert.equal(res.listed, 5);
    assert.equal(res.read, 4, 'the old page is read only when a sale shows it first');
    assert.ok(!one.seen.includes(`${B}/vehicles/2009-toyota-camry-33333`));
    const at = (p: string) => one.seen.indexOf(`${B}/vehicles/${p}`);
    assert.ok(at('2012-lexus-is-250-44444') < at(NEW) && at(NEW) < at('2016-nissan-rogue-12345'), 'cars a sale shows first, then the newest pages');
    assert.ok(!one.seen.some((u) => /sitemap-sold|\/api\//.test(u)), 'no sold-car sitemap, no API');
    assert.equal(res.added, 4);
    assert.equal(res.upcoming, 3, 'the sold car is not to come');
    assert.deepEqual(
      store.mhCars('2026-12-18').map((c) => c.id),
      [12345, 44444, 55555],
    );
    const sales = store.mhSales();
    assert.deepEqual(
      sales.map((s) => [s.id, s.startsAt]),
      [
        [1870, '2026-12-11T14:45:00.000Z'],
        [1874, '2026-12-18T14:45:00.000Z'],
      ],
    );

    // Read again an hour later: nothing changed on the site, nothing to read; then a car leaves the site.
    const two = site(cars);
    globalThis.fetch = two.fetchStub;
    const again = await pullMarhaba(store, { now: () => new Date('2026-12-17T23:30:00Z'), recentDays: 30 });
    assert.equal(again.read, 0, 'nothing changed: nothing to read');
    const { ['2016-nissan-rogue-12345']: _left, ...rest } = cars;
    globalThis.fetch = site(rest).fetchStub;
    const third = await pullMarhaba(store, { now: () => new Date('2026-12-17T23:45:00Z'), recentDays: 30 });
    assert.equal(third.gone, 1);
    assert.deepEqual(
      store.mhCars('2026-12-18').map((c) => c.id),
      [44444, 55555],
    );
    // Hours later, the cars still to be sold are read again (the sitemaps give the day of a change, not its hour).
    const later = site(rest);
    globalThis.fetch = later.fetchStub;
    const fourth = await pullMarhaba(store, { now: () => new Date('2026-12-18T06:00:00Z'), recentDays: 30, maxAgeH: 6 });
    assert.equal(fourth.read, 2);
    assert.ok(later.seen.includes(`${B}/vehicles/2012-lexus-is-250-44444`));
    const raw = JSON.stringify(store.db.prepare('SELECT * FROM mh_cars').all()) + JSON.stringify(store.db.prepare('SELECT * FROM mh_sales').all());
    assert.doesNotMatch(raw, /SECRET/, 'the store holds nothing but the cars');
  } finally {
    globalThis.fetch = real;
    store.close();
  }
});
