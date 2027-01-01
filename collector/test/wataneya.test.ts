import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ResaleListing } from '../src/resale.ts';
import { pdfOf } from './pdfs.ts';

// Pages read without waiting between requests: the site is a stand-in here.
process.env.AW_GAP_MS = '1';
process.env.RETRY_MS = '1';
const { awDataDue, awKm, awTime, pullWataneya, readData, readDataResource, readListed, readListPage, readTabs } = await import('../src/wataneya.ts');
const { readTasjeel, tasjeelDay } = await import('../src/awreport.ts');
const { openStore } = await import('../src/store.ts');
const { readFindings } = await import('../src/repair-rules.ts');

/** Stand-ins for what Al Wataneya's answers hold besides the vehicle: none of these may come out of the readers. */
const PRIVATE = ['SECRET-OWNER', 'SECRETCHASSIS0001', 'SECRET-BIDDER', 'SECRET-NOTE', 'SECRET-SIMILAR', 'SECRET-DOC', 'SECRET-RSA'];

const OBJ = '7c1b2a3d-2b92-4f04-8b2a-0123456789ab';
const AUC = '9d8e7f6a-82db-4e02-91d3-0123456789ab';
const PHOTO = (k: string) => `https://prod-hcltx.et.ae/dx/api/dam/v1/collections/11111111-e0ef-4be0-8272-000000000000/items/${k}?binary=true`;
const REPORT = 'https://prod-hcltx.et.ae/dx/api/dam/v1/collections/22222222-9557-4592-bdde-000000000000/items/33333333-c98d-4615-9416-000000000000?binary=true';

const record = (over: Record<string, unknown> = {}) => ({
  ID: '111559',
  object_id: OBJ,
  auction_id: AUC,
  auction_type_id: '4',
  category_name: 'Toyota',
  sub_category_name: 'Corolla',
  title: 'Toyota Corolla',
  year: '2017',
  milage: '142718',
  location: 'Mussafah Yard',
  time_remaining: '2026-12-21 17:00:00.0',
  auction_started_on: '2026-12-16 05:41:47.057',
  bids: '0',
  min_bid_amount: '0.0',
  max_bid_amount: '0.0',
  total_pages: '1',
  thumbnail_url: PHOTO('aaaaaaaa-5383-4724-9c2a-000000000000'),
  is_favourite: 'false',
  is_user_bid: 'false',
  // What a list never says, here only to check it is not read.
  owner_name: 'SECRET-OWNER',
  chassis_number: 'SECRETCHASSIS0001',
  ...over,
});

const listAnswer = (records: unknown[]) => JSON.stringify({ CategoryCounts: [], response: JSON.stringify({ records, opstatus: 0, httpStatusCode: 200 }), status: 'ok' });

const dataAnswer = (meta: Record<string, unknown> = {}, files: Record<string, unknown>[] = [], tecreport: string | null = REPORT) =>
  JSON.stringify({
    reponce: {
      fleet_images: files.length
        ? files
        : [
            { category: 'Documents', file_url: REPORT, file_name: 'SECRETCHASSIS0001.pdf', thumbnail_image: 'false', file_description: 'SECRET-DOC' },
            { category: 'Images', file_url: PHOTO('bbbbbbbb-5690-4c28-b217-000000000000'), file_name: 'IMG_1.jpg', thumbnail_image: 'false' },
            { category: 'Images', file_url: PHOTO('aaaaaaaa-5383-4724-9c2a-000000000000'), file_name: 'IMG_2.jpg', thumbnail_image: 'true' },
            { category: 'Images', file_url: 'https://elsewhere.example.com/photo.jpg', thumbnail_image: 'false' },
          ],
      meta_data: [
        {
          title: 'Toyota Corolla',
          vehicle: 'Government Vehicle',
          year_make: '2017',
          milage: '142718 KM',
          mileage_type: 'KM',
          body_type: 'Light',
          fuel_type: '..',
          transmission_type: 'Unknown',
          no_of_cylinders: '4',
          no_of_doors: '--',
          colors: 'White',
          location: 'Mussafah Yard',
          lot_no: '111559',
          bid_close_date: '2026-12-21 17:00:00',
          buyer_expense: '750.00',
          tax_added: '5% VAT will be applied to the final auction price',
          general_specification: '',
          ownership: 'SECRET-OWNER',
          chassis_number: 'SECRETCHASSIS0001',
          highest_bidder: 'SECRET-BIDDER',
          note_en: 'SECRET-NOTE',
          rsa: 'SECRET-RSA',
          ...meta,
        },
      ],
      opstatus: 0,
    },
    similerCar: { records: [{ title: 'SECRET-SIMILAR' }] },
    bids: { records: [{ bid_amount: 5000, bid_by: 'SECRET-BIDDER' }] },
    tecreport,
  });

const noSecret = (what: unknown) => {
  const text = JSON.stringify(what);
  for (const s of PRIVATE) assert.ok(!text.includes(s), `${s} came out`);
};

test('the times and mileages Al Wataneya gives', () => {
  assert.equal(awTime('2026-12-21 17:00:00.0'), '2026-12-21T17:00:00.000Z');
  assert.equal(awTime('2026-12-21 17:15:00'), '2026-12-21T17:15:00.000Z');
  assert.equal(awTime(''), null);
  assert.equal(awKm('142718'), 142718);
  assert.equal(awKm('142718 KM', 'KM'), 142718);
  assert.equal(awKm('0 KM', 'KM'), null);
  assert.equal(awKm('1000', 'Miles'), 1609);
  assert.equal(awKm('unknown'), null);
});

test('an auction page gives where its lists are read from', () => {
  const html = `<html><head><base href="https://alwataneya.ae/seller-buyer/all-auction/silent-auctions/!ut/p/z1/04_abc/"></head>
    <script>const tabToResourceUrl = {"current-auctions-tab": "p0/IZ7_AAA=CZ6_BBB=NJcurrent-auctions=/", "upcoming-auctions-tab": "p0/IZ7_AAA=CZ6_BBB=NJupcoming-auctions=/"};</script>`;
  assert.deepEqual(readTabs(html), {
    base: 'https://alwataneya.ae/seller-buyer/all-auction/silent-auctions/!ut/p/z1/04_abc/',
    current: 'p0/IZ7_AAA=CZ6_BBB=NJcurrent-auctions=/',
    upcoming: 'p0/IZ7_AAA=CZ6_BBB=NJupcoming-auctions=/',
  });
  assert.equal(readTabs('<html></html>'), null);
  const details = `<base href="https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_xyz/"><script>
    fetch("p0/IZ7_M0K=CZ6_M0K=NJaccessToken-refereshToken-without=/", { body: 'object_id=' + encodeURIComponent(objId) })</script>`;
  assert.equal(readDataResource(details), 'https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_xyz/p0/IZ7_M0K=CZ6_M0K=NJaccessToken-refereshToken-without=/');
});

test('a vehicle of a list: its own facts only', () => {
  const page = readListPage(listAnswer([record()]));
  assert.equal(page?.pages, 1);
  const car = readListed(page?.records[0], false);
  assert.deepEqual(car, {
    lot: 111559,
    objectId: OBJ,
    auctionId: AUC,
    upcoming: false,
    title: 'Toyota Corolla',
    make: 'Toyota',
    model: 'Corolla',
    year: 2017,
    km: 142718,
    yard: 'Mussafah Yard',
    endsAt: '2026-12-21T17:00:00.000Z',
    startsAt: '2026-12-16T05:41:47.000Z',
    minBid: null,
    highBid: null,
    bids: 0,
    photo: PHOTO('aaaaaaaa-5383-4724-9c2a-000000000000'),
  });
  noSecret(car);
  // An online auction shows its bids.
  const online = readListed(record({ auction_type_id: '1', bids: '3', min_bid_amount: '5000', max_bid_amount: '7250.0' }), false);
  assert.equal(online?.highBid, 7250);
  assert.equal(online?.minBid, 5000);
  assert.equal(online?.bids, 3);
  // No ids, no vehicle.
  assert.equal(readListed(record({ object_id: 'x' }), false), null);
  assert.equal(readListed(record({ ID: '' }), false), null);
});

test("a vehicle's data: its facts, its photos, the link of its report, nothing about anyone", () => {
  const data = readData(JSON.parse(dataAnswer()));
  assert.deepEqual(data, {
    government: true,
    body: 'Light',
    fuel: null,
    gearbox: null,
    cylinders: 4,
    doors: null,
    color: 'White',
    spec: null,
    km: 142718,
    buyerFee: 750,
    vat: true,
    // The one the site shows first, first; none from another server.
    photos: [PHOTO('aaaaaaaa-5383-4724-9c2a-000000000000'), PHOTO('bbbbbbbb-5690-4c28-b217-000000000000')],
    report: REPORT,
    generic: false,
    // Of the bids, the amount only.
    highBid: 5000,
    bids: 1,
    closesAt: '2026-12-21T17:00:00.000Z',
  });
  noSecret(data);
  // The highest bid and how many, as the vehicle's own data give them.
  const bid = readData(JSON.parse(dataAnswer({ max_bid_amount: '41250.0', no_of_bids: '7' })));
  assert.deepEqual([bid?.highBid, bid?.bids], [41250, 7]);
  const none = JSON.parse(dataAnswer({ max_bid_amount: '0.00', no_of_bids: '0' }));
  none.bids = { records: [] };
  assert.deepEqual([readData(none)?.highBid, readData(none)?.bids], [null, 0]);
  // An amount no car comes near is not a bid.
  assert.equal(readData(JSON.parse(dataAnswer({ max_bid_amount: '99999999' })))?.highBid, 5000);
  // An answer that says nothing of bids, or counts bids without their amount: the highest bid is unknown, not none.
  const silent = JSON.parse(dataAnswer());
  delete silent.bids;
  assert.equal('highBid' in (readData(silent) ?? {}), false);
  const hidden = JSON.parse(dataAnswer({ max_bid_amount: '0.00', no_of_bids: '3' }));
  hidden.bids = { records: [] };
  assert.equal('highBid' in (readData(hidden) ?? {}), false);
  assert.equal(readData(hidden)?.bids, 3);
  const generic = readData(
    JSON.parse(dataAnswer({ tax_added: 'No tax', vehicle: '' }, [{ category: 'Documents', file_url: REPORT, file_name: 'Test certificate new.pdf' }])),
  );
  assert.equal(generic?.generic, true);
  assert.equal(generic?.vat, false);
  assert.equal(generic?.government, false);
  assert.deepEqual(generic?.photos, []);
  assert.equal(readData({}), null);
});

/** A Tasjeel report as its first page lays it out: the grid of fields, then the condition table, then the footer. */
function tasjeelPdf(): Uint8Array {
  const cells: { x: number; y: number; text: string }[] = [];
  const pair = (x: number, y: number, label: string, value: string) => {
    cells.push({ x, y, text: label }, { x: x + 114, y: y - 1.5, text: ':' }, { x: x + 128, y: y - 7, text: value });
  };
  pair(38, 655, 'Legal Entity Name', 'SECRET-OWNER');
  pair(318, 655, 'Vehicle Year Model', '2019');
  pair(38, 622, 'Tester ID(1)', 'SECRET-BIDDER');
  pair(318, 622, 'Vehicle Make/Model', 'TOYOTA RUSH');
  pair(38, 606, 'Test Date And Time', '15-Dec-2026 10:15:32');
  pair(318, 606, 'Vehicle Type', 'SALOON');
  pair(38, 465, 'Plate Number', 'SECRET-RSA');
  pair(318, 465, 'Fuel Type', 'PETROL');
  pair(38, 449, 'Engine Number', 'SECRET-NOTE');
  pair(318, 449, 'GCC', 'Yes');
  pair(38, 433, 'Chassis Number', 'SECRETCHASSIS0001');
  pair(318, 433, 'Odometers', '106258');
  cells.push(
    { x: 38, y: 412, text: 'Statement of Vehicle Condition.' },
    { x: 50, y: 392.6, text: 'Defect' },
    { x: 187, y: 392.6, text: 'Result' },
    { x: 231, y: 392.6, text: 'Remarks' },
    { x: 373, y: 392.6, text: 'Test Value' },
    { x: 37, y: 374.7, text: 'VISUAL TEST:' },
    { x: 47, y: 355.2, text: 'Lights' },
    { x: 46.4, y: 335, text: 'Tail Lights' },
    { x: 231.7, y: 335, text: 'LENS CRACKED, BROKEN OR FADED' },
    { x: 47, y: 318.4, text: 'Body' },
    { x: 46.4, y: 298.2, text: 'Paint' },
    { x: 231.7, y: 298.2, text: 'MINOR BODY DENTS & SCRATCHES' },
    { x: 46.4, y: 281.7, text: 'Exhaust System' },
    { x: 231.7, y: 281.7, text: 'LEAKING' },
    { x: 47, y: 260, text: 'Remarks' },
    { x: 46.4, y: 240, text: 'Others' },
    { x: 231.7, y: 240, text: 'THE STEERING WHEEL AND FRONT LEFT' },
    { x: 231.7, y: 229.5, text: 'SEAT ARE DAMAGED' },
    { x: 34.9, y: 77.7, text: 'This report shows the condition of the vehicle on the day of the test by SECRET-DOC' },
  );
  return pdfOf(cells);
}

test('a Tasjeel report: its condition table and three fields, nothing of its header or footer', async () => {
  const report = await readTasjeel(tasjeelPdf());
  assert.ok(report);
  assert.equal(report.inspectedAt, '2026-12-15');
  assert.equal(report.gcc, true);
  assert.equal(report.km, 106258);
  assert.deepEqual(
    report.items.map((i) => [i.section, i.item, i.remark]),
    [
      ['Lights', 'Tail Lights', 'LENS CRACKED, BROKEN OR FADED'],
      ['Body', 'Paint', 'MINOR BODY DENTS & SCRATCHES'],
      ['Body', 'Exhaust System', 'LEAKING'],
      ['Remarks', 'Others', 'THE STEERING WHEEL AND FRONT LEFT SEAT ARE DAMAGED'],
    ],
  );
  noSecret(report);
  // Its remarks as repairs: a tail light, the exhaust, a seat, and the leather of the steering wheel, not what steers; the minor dents
  // are wear.
  const { found, noted } = readFindings(report);
  assert.deepEqual(found.map((f) => f.op).sort(), ['exhaust', 'seat', 'steering_wheel', 'taillight']);
  assert.deepEqual(noted.map((n) => [n.item, n.why]), [['Paint', 'wear']]);
  // A generic certificate is no report.
  assert.equal(await readTasjeel(pdfOf([{ x: 54, y: 585, text: 'TEST CERTIFICATE' }, { x: 59, y: 460, text: 'The vehicle is sold in its current condition' }])), null);
  assert.equal(tasjeelDay('17/12/2026 10:00'), '2026-12-17');
});

/** A stand-in for Al Wataneya: its two auction pages, their lists, a vehicle page, the data and the files. */
function site(lists: { silent: unknown[]; upcoming?: unknown[]; vehicles?: unknown[] }, files: Record<string, Uint8Array> = {}, data = (_obj: string) => dataAnswer()) {
  const seen: string[] = [];
  const page = (path: string) =>
    `<base href="https://alwataneya.ae${path}/!ut/p/z1/04_${path.length}/"><script>const tabToResourceUrl = {"current-auctions-tab": "p0/IZ7_A=CZ6_B=NJcurrent-auctions=/", "upcoming-auctions-tab": "p0/IZ7_A=CZ6_B=NJupcoming-auctions=/"};</script>`;
  const silent = '/seller-buyer/all-auction/silent-auctions';
  const vehicles = '/seller-buyer/all-auction/vehicles';
  const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    seen.push(url);
    const form = typeof init?.body === 'string' ? new URLSearchParams(init.body) : null;
    const ok = (body: string | Uint8Array) => new Response(body, { status: 200 });
    if (url === `https://alwataneya.ae${silent}`) return ok(page(silent));
    if (url === `https://alwataneya.ae${vehicles}`) return ok(page(vehicles));
    for (const [path, current, upcoming] of [
      [silent, lists.silent, lists.upcoming ?? []],
      [vehicles, lists.vehicles ?? [], []],
    ] as const) {
      const base = `https://alwataneya.ae${path}/!ut/p/z1/04_${path.length}/`;
      if (url === `${base}p0/IZ7_A=CZ6_B=NJcurrent-auctions=/`) return ok(listAnswer(form?.get('page') === '1' ? [...current] : []));
      if (url === `${base}p0/IZ7_A=CZ6_B=NJupcoming-auctions=/`) return ok(listAnswer(form?.get('page') === '1' ? [...upcoming] : []));
    }
    if (url.startsWith('https://alwataneya.ae/seller-buyer/vehicle-details?')) {
      return ok(`<base href="https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_d/"><script>fetch("p0/IZ7_D=CZ6_D=NJaccessToken-refereshToken-without=/")</script>`);
    }
    if (url === 'https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_d/p0/IZ7_D=CZ6_D=NJaccessToken-refereshToken-without=/') {
      return ok(data(form?.get('object_id') ?? ''));
    }
    const file = files[url];
    return file ? ok(file) : new Response('not found', { status: 404 });
  }) as typeof fetch;
  return { seen, fetchStub };
}

async function readAt(store: ReturnType<typeof openStore>, s: ReturnType<typeof site>, when: string, maxAgeH?: number) {
  const real = globalThis.fetch;
  globalThis.fetch = s.fetchStub;
  try {
    return await pullWataneya(store, { now: () => new Date(when), ...(maxAgeH ? { maxAgeH } : {}) });
  } finally {
    globalThis.fetch = real;
  }
}

const OBJ2 = '7c1b2a3d-2b92-4f04-8b2a-0000000000b2';
const AUC2 = '9d8e7f6a-82db-4e02-91d3-0000000000b2';
const OBJ3 = '7c1b2a3d-2b92-4f04-8b2a-0000000000b3';
const AUC3 = '9d8e7f6a-82db-4e02-91d3-0000000000b3';

test('a reading keeps the vehicles, reads their data and reports once, and closes those the lists no longer show', async () => {
  const store = openStore(':memory:');
  const second = record({ ID: '111600', object_id: OBJ2, auction_id: AUC2, title: 'Nissan Patrol', category_name: 'Nissan', sub_category_name: 'Patrol' });
  const third = record({ ID: '111700', object_id: OBJ3, auction_id: AUC3, time_remaining: '2026-12-28 17:00:00.0' });
  const s1 = site({ silent: [record(), second], upcoming: [third] }, { [REPORT]: tasjeelPdf() }, (obj) =>
    obj === OBJ2
      ? dataAnswer({}, [{ category: 'Documents', file_url: REPORT, file_name: 'As It IS New.pdf' }])
      : dataAnswer(),
  );
  const r1 = await readAt(store, s1, '2026-12-19T08:00:00Z');
  assert.equal(r1.listed, 3);
  assert.equal(r1.added, 3);
  assert.equal(r1.read, 3);
  assert.equal(r1.complete, true);
  // The real report is read for the two vehicles that link it; the generic certificate is not downloaded.
  assert.equal(r1.reports, 2);
  assert.equal(s1.seen.filter((u) => u === REPORT).length, 2);
  assert.equal(store.awReportOf(111600)?.status, 'generic');
  assert.equal(store.awReportOf(111559)?.status, 'read');
  const shown = store.awShownCars('2026-12-01T00:00:00Z');
  assert.equal(shown.length, 3);
  const first = shown.find((c) => c.listed.lot === 111559);
  assert.equal(first?.report?.items.length, 4);
  assert.equal(first?.data?.buyerFee, 750);
  assert.equal(shown.find((c) => c.listed.lot === 111700)?.listed.upcoming, true);
  noSecret(shown);

  // Half an hour later, nothing changed: no vehicle's data are read again, no report.
  const s2 = site({ silent: [record(), second], upcoming: [third] }, { [REPORT]: tasjeelPdf() });
  const r2 = await readAt(store, s2, '2026-12-19T08:30:00Z');
  assert.equal(r2.read, 0);
  assert.equal(r2.reports, 0);
  assert.equal(r2.withBid, 3, 'every vehicle the fixture gives a bid');
  // An hour later, the two on offer are read again for their highest bid; the one whose offers are not open yet is not.
  const r2b = await readAt(store, site({ silent: [record(), second], upcoming: [third] }, { [REPORT]: tasjeelPdf() }), '2026-12-19T09:00:00Z');
  assert.equal(r2b.read, 2);
  assert.equal(r2b.reports, 0);
  assert.equal(r2.added, 0);
  assert.equal(r2.changed, 0);
  // A day later, the vehicles still on offer are read again.
  const r3 = await readAt(store, site({ silent: [record(), second], upcoming: [third] }, { [REPORT]: tasjeelPdf() }), '2026-12-20T09:30:00Z');
  assert.equal(r3.read, 3);
  assert.equal(r3.reports, 0);

  // After the close: the two vehicles of the 21st are gone from the lists, closed; the one of the 28th was taken out.
  const r4 = await readAt(store, site({ silent: [] }), '2026-12-21T19:00:00Z');
  assert.equal(r4.closed, 2);
  assert.equal(r4.withdrawn, 1);
  assert.equal(r4.read, 0);
  const after = store.awShownCars('2026-12-01T00:00:00Z');
  assert.deepEqual(after.map((c) => [c.listed.lot, c.status]).sort(), [[111559, 'closed'], [111600, 'closed']]);
});

test("a vehicle's data are read again every hour while it is on offer", () => {
  const at = (iso: string) => Date.parse(iso);
  const what = { make: 'Toyota', model: 'Corolla', body: 'Light', buyerFee: 750 };
  const car = (dataAt: string | null, upcoming = false) => ({ endsAt: '2026-12-22T17:00:00.000Z', dataAt, upcoming, ...what });
  const due = (k: ReturnType<typeof car>, now: string) => awDataDue(k, at(now), 60, 24);
  assert.equal(due(car(null), '2026-12-22T08:00:00Z'), true, 'never read');
  assert.equal(due(car('2026-12-22T08:00:00Z'), '2026-12-22T08:40:00Z'), false);
  assert.equal(due(car('2026-12-22T08:00:00Z'), '2026-12-22T08:55:00Z'), true, 'an hour, read a little early');
  assert.equal(due(car('2026-12-22T14:30:00Z'), '2026-12-22T14:55:00Z'), false, 'its last hours: its bid is read on its own (awcloses.test.ts)');
  assert.equal(due(car('2026-12-22T16:40:00Z'), '2026-12-22T17:00:00Z'), false, 'never once closed');
  assert.equal(due(car(null), '2026-12-22T17:30:00Z'), false);
  assert.equal(due(car('2026-12-22T08:00:00Z', true), '2026-12-22T10:00:00Z'), false, 'offers not open yet: a day');
  assert.equal(due(car('2026-12-21T08:00:00Z', true), '2026-12-22T08:00:00Z'), true);
  assert.equal(awDataDue({ ...car(null), endsAt: null }, at('2026-12-22T08:00:00Z'), 60, 24), false, 'no closing time');
  // The site shows no motorbike nor bus, by its name or its fee: once, for what it is, then a day later.
  for (const other of [{ make: 'Motor Cycle', model: 'Other' }, { buyerFee: 1500 }]) {
    assert.equal(due({ ...car(null), ...other }, '2026-12-22T08:00:00Z'), true);
    assert.equal(due({ ...car('2026-12-22T08:00:00Z'), ...other }, '2026-12-22T16:30:00Z'), false);
    assert.equal(due({ ...car('2026-12-21T08:00:00Z'), ...other }, '2026-12-22T08:00:00Z'), true);
  }
});

test('a vehicle that does not answer is left for the next reading; a site that no longer answers ends it, and what was read stays', async () => {
  const store = openStore(':memory:');
  const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const cars = Array.from({ length: 9 }, (_, i) => record({ ID: String(111801 + i), object_id: guid(i + 1), auction_id: guid(i + 101) }));
  const s = site({ silent: cars }, { [REPORT]: tasjeelPdf() });
  const read = (when: string, mute: (url: string, lot: number) => boolean) => {
    const asked: number[] = [];
    const stub = (async (input: string | URL | Request, init?: RequestInit) => {
      const lot = 111800 + Number(new URLSearchParams(String(init?.body)).get('object_id')?.slice(-12) ?? Number.NaN);
      if (lot) asked.push(lot);
      if (mute(String(input), lot)) throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      return s.fetchStub(input, init);
    }) as typeof fetch;
    return readAt(store, { seen: s.seen, fetchStub: stub }, when).then((r) => ({ r, asked }));
  };
  const bidsRead = () => store.awDue().filter((k) => k.dataAt !== null).map((k) => k.lot);

  // The third does not answer: asked for twice, then the others are read.
  const one = await read('2026-12-19T08:00:00Z', (_, lot) => lot === 111803);
  assert.deepEqual(one.asked, [111801, 111802, 111803, 111803, 111804, 111805, 111806, 111807, 111808, 111809]);
  assert.deepEqual([one.r.read, one.r.left, one.r.failed, one.r.stopped, one.r.reports], [8, 1, 1, false, 8]);
  assert.match(String(one.r.error), /timeout/);
  assert.equal(bidsRead().includes(111803), false);

  // An hour later, first the one left; then the site stops answering: five in a row, and the reading ends there.
  const two = await read('2026-12-19T09:00:00Z', (_, lot) => lot > 111802 && lot !== 111803);
  assert.deepEqual(two.asked, [111803, 111801, 111802, ...[4, 5, 6, 7, 8].flatMap((n) => [111800 + n, 111800 + n])]);
  assert.deepEqual([two.r.read, two.r.left, two.r.failed, two.r.stopped, two.r.withBid], [3, 6, 5, true, 9]);

  // Half an hour later, it answers again: the ones left are read.
  const three = await read('2026-12-19T09:30:00Z', () => false);
  assert.deepEqual([three.asked, three.r.failed], [[111804, 111805, 111806, 111807, 111808, 111809], 0]);
  store.close();
});

test("the reports' server not answering holds back no bid, and its reports wait for the next reading", async () => {
  const store = openStore(':memory:');
  const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const cars = Array.from({ length: 7 }, (_, i) => record({ ID: String(111801 + i), object_id: guid(i + 1), auction_id: guid(i + 101) }));
  const s = site({ silent: cars }, { [REPORT]: tasjeelPdf() });
  const broken = (async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) !== REPORT) return s.fetchStub(input, init);
    s.seen.push(REPORT);
    return new Response('', { status: 503 });
  }) as typeof fetch;
  const r = await readAt(store, { seen: s.seen, fetchStub: broken }, '2026-12-19T08:00:00Z');
  assert.deepEqual([r.read, r.left, r.reports, r.failed, r.stopped], [7, 0, 0, 3, false]);
  assert.equal(s.seen.filter((u) => u === REPORT).length, 6, 'three reports, asked for twice');
  const again = await readAt(store, s, '2026-12-19T09:00:00Z');
  assert.deepEqual([again.read, again.reports, again.failed], [7, 7, 0]);
  store.close();
});

test('a list that does not answer closes nothing', async () => {
  const store = openStore(':memory:');
  await readAt(store, site({ silent: [record()] }), '2026-12-19T08:00:00Z');
  const broken = site({ silent: [] });
  const real = broken.fetchStub;
  const failing = (async (input: string | URL | Request, init?: RequestInit) =>
    String(input).includes('NJcurrent-auctions') ? new Response('not found', { status: 404 }) : real(input, init)) as typeof fetch;
  const r = await readAt(store, { seen: broken.seen, fetchStub: failing }, '2026-12-21T19:00:00Z');
  assert.equal(r.complete, false);
  assert.equal(r.closed, 0);
  assert.equal(store.awShownCars('2026-12-01T00:00:00Z')[0]?.status, 'open');
});

test('a vehicle as the site shows it: its highest bid, its fees, deposit, yard and report; no motorbike, bus or truck', async () => {
  const { awLotView, awShownLots, tenderSalesOf, AW_DEPOSIT } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  const { isCar } = await import('../src/normalize.ts');
  const index = indexListings([]);
  const listed = readListed(record(), false);
  const data = readData(JSON.parse(dataAnswer()));
  assert.ok(listed && data);
  const report = await readTasjeel(tasjeelPdf());
  assert.ok(report);
  const now = new Date('2026-12-19T08:00:00Z');
  const car = { listed, data, report, status: 'open' as const, seenAt: '2026-12-19T07:30:00Z', dataAt: '2026-12-19T07:00:00Z', closedAt: null, result: null };
  const v = awLotView(car, index, undefined, now);
  assert.ok(v);
  assert.equal(v.house, 'aw');
  assert.equal(v.id, 111559);
  assert.equal(v.title, '2017 Toyota Corolla');
  assert.equal(v.price, 5000, 'its highest bid, from its data');
  assert.equal(v.bids, 0, 'its data name the highest bid alone, so "one" is no number of bids');
  assert.equal(awLotView({ ...car, data: { ...data, bids: 7 } }, index, undefined, now)?.bids, 7);
  assert.equal(v.endsAt, '2026-12-21T17:00:00.000Z');
  assert.equal(v.status, undefined);
  assert.deepEqual(v.tender, { opens: '2026-12-16T05:41:47.000Z', upcoming: false, min: null, government: true, bidAt: '2026-12-19T07:00:00Z' });
  // No bid yet: no price, and when that was read.
  const noBid = awLotView({ ...car, data: { ...data, highBid: null, bids: 0 } }, index, undefined, now);
  assert.equal(noBid?.price, null);
  assert.equal(noBid?.bids, 0);
  assert.equal(noBid?.tender?.bidAt, '2026-12-19T07:00:00Z');
  // The lowest bid the sale accepts is nobody's: it is no price.
  const floor = awLotView({ ...car, listed: { ...listed, minBid: 5000 }, data: { ...data, highBid: null, bids: 0 } }, index, undefined, now);
  assert.deepEqual([floor?.price, floor?.tender?.min], [null, 5000]);
  // Data read before the highest bid was kept: none known, nor when.
  const before = awLotView({ ...car, data: { ...data, highBid: undefined, bids: undefined } }, index, undefined, now);
  assert.equal(before?.price, null);
  assert.equal(before?.tender?.bidAt, null);
  assert.equal(v.body, null, '"Light" is a class of vehicle, not a body');
  assert.equal(v.city, 'abudhabi');
  assert.equal(v.km, 142718);
  assert.deepEqual(v.fees?.admin, [{ min: 0, max: null, fee: 750, percent: null }]);
  assert.equal(v.fees?.latePerDay, 100);
  assert.equal(v.vat, true);
  assert.deepEqual(v.deposit, AW_DEPOSIT);
  assert.equal(v.specs, 'gcc', 'its report says GCC');
  assert.equal(v.repairs?.basis, 'report');
  assert.equal(v.report, REPORT);
  assert.equal(v.url, `https://alwataneya.ae/seller-buyer/vehicle-details?obj=${OBJ}&auction_id=${AUC}`);
  assert.equal(v.photos, 2);
  noSecret(v);

  // Without its data nor a report: the light vehicle's fee, VAT, no repairs known (no inspected cars here).
  const bare = awLotView({ ...car, data: null, report: null }, index, undefined, now);
  assert.deepEqual(bare?.fees?.admin, [{ min: 0, max: null, fee: 750, percent: null }]);
  assert.equal(bare?.vat, true);
  assert.equal(bare?.report, null);
  assert.equal(bare?.specs, null);
  assert.equal(bare?.photos, 1);
  // "No tax": no VAT on the price.
  assert.equal(awLotView({ ...car, data: { ...data, vat: false } }, index, undefined, now)?.vat, false);
  // An online auction: its highest bid is its price.
  const online = readListed(record({ auction_type_id: '1', bids: '3', min_bid_amount: '5000', max_bid_amount: '7250.0' }), false);
  assert.ok(online);
  const onlineView = awLotView({ ...car, listed: online }, index, undefined, now);
  assert.equal(onlineView?.price, 7250, 'the higher of its list and its data');
  assert.equal(onlineView?.bids, 3);
  assert.equal(onlineView?.tender?.bidAt, '2026-12-19T07:30:00Z', 'read with the list');
  // After its close it is shown closed.
  assert.equal(awLotView(car, index, undefined, new Date('2026-12-21T18:00:00Z'))?.status, 'closed');

  // Motorbikes, buses, trucks and tankers: by their names, or by their fee (200 a motorbike, 1,000 a heavy vehicle).
  for (const [make, model] of [['Motor Cycle', 'Other'], ['SUNWIN', 'BUS'], ['Toyota', 'Coaster'], ['Mitsubishi', 'FUZO'], ['Hyundai', 'AERO CITY'], ['TANKER', 'Other'], ['Ashok Leyland', 'Falcon'], ['Man', 'Truck']] as const) {
    const other = readListed(record({ category_name: make, sub_category_name: model, title: `${make} ${model}` }), false);
    assert.ok(other);
    assert.equal(awLotView({ ...car, listed: other, data: null, report: null }, index, undefined, now), null, `${make} ${model}`);
  }
  assert.equal(awLotView({ ...car, data: { ...data, buyerFee: 200 } }, index, undefined, now), null, 'a motorbike, by its fee');
  assert.equal(awLotView({ ...car, data: { ...data, buyerFee: 1000 } }, index, undefined, now), null, 'a bus or a truck, by its fee');
  assert.equal(awLotView({ ...car, data: { ...data, buyerFee: 1000, body: 'SUV' } }, index, undefined, now)?.body, 'SUV', 'not when its body is that of a car');
  assert.equal(awLotView({ ...car, data: { ...data, buyerFee: 1000, body: 'Pick Up' } }, index, undefined, now), null, 'some small trucks are said to be pick-ups');
  assert.equal(isCar({ body: null, title: '2018 Toyota Hiace', make: 'Toyota', model: 'Hiace' }), true, 'a van stays');

  // Kept 30 days after the close, then no longer; the closing times to come, with their cars.
  const store = openStore(':memory:');
  try {
    store.saveAwList([listed], '2026-12-19T07:00:00Z', true);
    store.saveAwData(listed.lot, data, '2026-12-19T07:00:00Z');
    const lots = awShownLots(store, index, { reports: new Map(), typical: () => null, untried: {}, inspected: 0, unread: {}, sights: new Map() }, now.getTime()).map(({ view }) => view);
    assert.deepEqual(lots.map((l) => l.id), [111559]);
    assert.deepEqual(tenderSalesOf(lots, 1, null, now.getTime()), { name: 'Al Wataneya Auctions', at: null, open: 1, cars: 1, closes: [{ at: '2026-12-21T17:00:00.000Z', cars: 1 }] });
    store.saveAwList([], '2026-12-21T19:00:00Z', true);
    const later = (iso: string) => awShownLots(store, index, { reports: new Map(), typical: () => null, untried: {}, inspected: 0, unread: {}, sights: new Map() }, Date.parse(iso)).map(({ view }) => [view.id, view.status, view.tender?.left]);
    assert.deepEqual(later('2026-12-22T08:00:00Z'), [[111559, 'closed', '2026-12-21T19:00:00Z']]);
    assert.deepEqual(later('2027-01-20T16:00:00Z'), [[111559, 'closed', '2026-12-21T19:00:00Z']], 'still kept 30 days after its close');
    assert.deepEqual(later('2027-01-20T18:00:00Z'), [], 'and no longer after');
    assert.deepEqual(tenderSalesOf([], 0, null, Date.parse('2026-12-22T08:00:00Z')).closes, []);
  } finally {
    store.close();
  }
});

test("the yards give their emirate, and a pickup is not valued as the SUV of the same name", async () => {
  const { cityOf } = await import('../src/normalize.ts');
  const { modelFor } = await import('../src/view.ts');
  const { indexListings } = await import('../src/compare.ts');
  for (const [yard, city] of [
    ['Juwaizaa Sharjah', 'sharjah'],
    ['Sharjah Juwaizaa other yard', 'sharjah'],
    ['Mussafah Yard', 'abudhabi'],
    ['Mussafah Industrial area', 'abudhabi'],
    ['ABU DHABI AL ADLA', 'abudhabi'],
    ['Abu Dhabi - Bida Zayed', 'abudhabi'],
    ['Western Region - Madinat Zayed', 'abudhabi'],
    ['Western Region -Ghayathi', 'abudhabi'],
    ['Al Ain - Al Foah Station', 'alain'],
    ['ET Station Al Hiyar', 'alain'],
    ['Dubai', 'dubai'],
    ['Ras Al Khaimah', 'rak'],
  ] as const)
    assert.equal(cityOf(yard), city, yard);
  const listing = (model: string): ResaleListing => ({ source: 'cars24', id: model, make: 'NISSAN', model, year: 2020, variant: null, fuel: null, km: 50_000, price: 100_000, priceBefore: null, specs: null, city: null, siteStatus: null, url: '', image: null });
  const index = indexListings([listing('PATROL'), listing('NAVARA')]);
  assert.equal(modelFor(index, 'Nissan', 'Patrol Pickup'), 'Patrol Pickup', 'a Patrol pickup is no Patrol');
  assert.equal(modelFor(index, 'Nissan', 'Navara Pickup'), 'Navara', 'a Navara is a pickup');
  assert.equal(modelFor(index, 'Nissan', 'Patrol XE'), 'Patrol', 'other words name a version');
});
