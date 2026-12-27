// How each Al Wataneya sale ended: when its cars are read near their close, and what is kept of it. Made-up vehicles,
// amounts and answers only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AwData, AwListed } from '../src/wataneya.ts';

// Pages read without waiting between requests: the site is a stand-in here.
process.env.AW_GAP_MS = '1';
process.env.RETRY_MS = '1';
const { awBidDue, awBidOf, awBidsDue, awCloseDue, awClosesDue, awKeepLastBids, awMovedClose, awPageOf, awShape, awToldBid, pullWataneya, readAwBids, readAwCloses } = await import(
  '../src/wataneya.ts'
);
const { openStore } = await import('../src/store.ts');
const { awLotView } = await import('../src/view.ts');
const { indexListings } = await import('../src/compare.ts');
const { pastSales, recentOf } = await import('../src/recent.ts');

const END = '2027-03-02T17:00:00.000Z';
/** A moment, in minutes from the close. */
const at = (min: number, from = END) => new Date(Date.parse(from) + min * 60_000).toISOString();
const ms = (min: number) => Date.parse(at(min));
const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const listed = (lot: number, o: Partial<AwListed> = {}): AwListed => ({
  lot,
  objectId: guid(lot),
  auctionId: guid(9000 + lot),
  upcoming: false,
  title: 'Toyota Corolla',
  make: 'Toyota',
  model: 'Corolla',
  year: 2019,
  km: 120_000,
  yard: 'Mussafah Yard',
  endsAt: END,
  startsAt: at(-7 * 24 * 60),
  minBid: null,
  highBid: null,
  bids: 0,
  photo: null,
  ...o,
});
const data = (o: Partial<AwData> = {}): AwData => ({
  government: false,
  body: 'Light',
  fuel: null,
  gearbox: null,
  cylinders: 4,
  doors: null,
  color: null,
  spec: null,
  km: 120_000,
  buyerFee: 750,
  vat: true,
  photos: [],
  report: null,
  generic: false,
  highBid: 20_000,
  bids: 1,
  closesAt: END,
  ...o,
});

/** An answer of the site for a vehicle's data; what it holds of anyone is here only to check that it is never kept. */
const answer = (meta: Record<string, unknown> = {}) =>
  JSON.stringify({
    reponce: {
      fleet_images: [],
      meta_data: [
        {
          title: 'Toyota Corolla',
          milage: '120000 KM',
          mileage_type: 'KM',
          body_type: 'Light',
          buyer_expense: '750.00',
          bid_close_date: '2027-03-02 17:00:00',
          no_of_bids: '1',
          max_bid_amount: '20000.0',
          ownership: 'SECRET-OWNER',
          chassis_number: 'SECRETCHASSIS0001',
          highest_bidder: 'SECRET-BIDDER',
          ...meta,
        },
      ],
    },
    bids: { records: [] },
    tecreport: null,
  });

const DATA = 'https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_d/p0/IZ7_D=CZ6_D=NJaccessToken-refereshToken-without=/';
const PAGE = '<base href="https://alwataneya.ae/seller-buyer/vehicle-details/!ut/p/z1/04_d/"><script>fetch("p0/IZ7_D=CZ6_D=NJaccessToken-refereshToken-without=/")</script>';

/**
 * A stand-in for the site while its cars close: `say` answers for a lot, or fails with a status. The clock moves by
 * `step` ms at each question, as reading takes time.
 */
function closing(start: string, say: (lot: number) => string | number, step = 3_000) {
  let clock = Date.parse(start);
  const asked: number[] = [];
  const pages: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://alwataneya.ae/seller-buyer/vehicle-details?')) {
      pages.push(url);
      return new Response(PAGE, { status: 200 });
    }
    assert.equal(url, DATA, 'nothing else is asked');
    clock += step;
    const lot = Number(new URLSearchParams(String(init?.body)).get('object_id')?.slice(-12));
    asked.push(lot);
    const said = say(lot);
    return typeof said === 'number' ? new Response('', { status: said }) : new Response(said, { status: 200 });
  }) as typeof fetch;
  return { asked, pages, now: () => new Date(clock), wait: (min: number) => void (clock += min * 60_000), at: (iso: string) => void (clock = Date.parse(iso)), done: () => void (globalThis.fetch = real) };
}

test('a close is read in the last minutes before it, and just after it until its last bid is told', () => {
  const car = (o: Partial<Parameters<typeof awCloseDue>[0]> = {}) => ({ endsAt: END, dataAt: at(-40), told: false, tries: 0, triedAt: null, ...o });
  // Twenty cars to read take a minute, and a minute more: two minutes before the close.
  assert.equal(awCloseDue(car(), 20, ms(-2.1)), null);
  assert.equal(awCloseDue(car(), 20, ms(-2)), 'before');
  assert.equal(awCloseDue(car({ dataAt: null }), 20, ms(-2)), 'before');
  // A large close starts earlier, ten minutes before at most.
  assert.equal(awCloseDue(car(), 84, ms(-5.2)), 'before');
  assert.equal(awCloseDue(car(), 900, ms(-10.1)), null);
  assert.equal(awCloseDue(car(), 900, ms(-10)), 'before');
  // Read since these minutes began: not again. Read just before them: again.
  assert.equal(awCloseDue(car({ dataAt: at(-1.9) }), 20, ms(-1)), null);
  assert.equal(awCloseDue(car({ dataAt: at(-2.1) }), 20, ms(-1)), 'before');
  // After it: a minute later, whether it was read before it or not.
  assert.equal(awCloseDue(car({ dataAt: at(-1) }), 20, ms(0)), null);
  assert.equal(awCloseDue(car({ dataAt: at(-1) }), 20, ms(0.9)), null);
  assert.equal(awCloseDue(car({ dataAt: at(-1) }), 20, ms(1)), 'after');
  assert.equal(awCloseDue(car({ told: true }), 20, ms(5)), null, 'its last bid is known');
  // Told nothing: ten minutes later again, three times in all.
  assert.equal(awCloseDue(car({ tries: 1, triedAt: at(1) }), 20, ms(8)), null);
  assert.equal(awCloseDue(car({ tries: 1, triedAt: at(1) }), 20, ms(11)), 'after');
  assert.equal(awCloseDue(car({ tries: 1, triedAt: at(6) }), 20, ms(11)), null, 'asked for late: later again');
  assert.equal(awCloseDue(car({ tries: 2, triedAt: at(11) }), 20, ms(21)), 'after');
  assert.equal(awCloseDue(car({ tries: 3, triedAt: at(21) }), 20, ms(60)), null);
  // The collector was stopped at the close: still asked for up to two days later.
  assert.equal(awCloseDue(car(), 20, ms(47 * 60)), 'after');
  assert.equal(awCloseDue(car(), 20, ms(48 * 60)), null);
});

test('what an answer near a close tells: an amount, no bid, a later close, or nothing', () => {
  assert.equal(awToldBid({ highBid: 21_000 }, 20_000), 21_000);
  assert.equal(awToldBid({ highBid: 20_000 }, 20_000), 20_000);
  assert.equal(awToldBid({ highBid: 5_000 }, null), 5_000);
  assert.equal(awToldBid({ highBid: null }, null), null, 'no bid at all');
  assert.equal(awToldBid({ highBid: null }, 20_000), undefined, 'a bid was read: the answer lost it');
  assert.equal(awToldBid({ highBid: 500 }, 20_000), undefined, 'a highest bid only rises');
  assert.equal(awToldBid({}, null), undefined);
  assert.equal(awToldBid(null, 20_000), undefined);
  // A late bid moves the close by minutes. Hours before it, or hours apart, the two times say something else.
  assert.equal(awMovedClose({ closesAt: at(5) }, END, ms(-1)), at(5));
  assert.equal(awMovedClose({ closesAt: at(5) }, END, ms(1)), at(5));
  assert.equal(awMovedClose({ closesAt: at(5) }, END, ms(-60)), null);
  assert.equal(awMovedClose({ closesAt: at(240) }, END, ms(-1)), null);
  assert.equal(awMovedClose({ closesAt: at(-5) }, END, ms(-1)), null);
  assert.equal(awMovedClose({ closesAt: END }, END, ms(-1)), null);
  assert.equal(awMovedClose({ closesAt: null }, END, ms(-1)), null);
  // For the log: the facts of the sale, nothing about anyone.
  const shape = awShape(JSON.parse(answer({ max_bid_amount: null, no_of_bids: '0' })));
  assert.equal(
    shape,
    'a vehicle, highest bid null, bids 0, close "2027-03-02T17:00:00.000Z", 0 bids listed, filled: ' +
      'title milage mileage_type body_type buyer_expense bid_close_date no_of_bids ownership chassis_number highest_bidder',
  );
  assert.ok(!shape.includes('SECRET'), 'the names of the fields, never what they hold');
  assert.ok(!awShape(JSON.parse(answer({ max_bid_amount: 'SECRET-BIDDER', no_of_bids: 'SECRET-BIDDER' }))).includes('SECRET'));
  assert.equal(awShape(null), 'no JSON');
  assert.equal(awShape({ reponce: null }), 'an answer without a vehicle (object)');
  assert.equal(awShape({ reponce: { meta_data: [] } }), '0 vehicles');
});

test('the highest bid known: of its lists, its data and its close, and never of an earlier sale', () => {
  const car = (o: object = {}) => ({ listed: listed(1), data: data(), seenAt: at(-30), dataAt: at(-20), result: null, ...o });
  assert.deepEqual(awBidOf(car()), { amount: 20_000, count: 0, at: at(-20) });
  const told = { bid: 26_500, readAt: at(1), after: true, tries: 0, triedAt: null };
  assert.deepEqual(awBidOf(car({ result: told })), { amount: 26_500, count: 0, at: at(1) });
  assert.deepEqual(awBidOf(car({ result: { ...told, bid: 20_000 } })), { amount: 20_000, count: 0, at: at(1) }, 'the same amount, read after the close');
  assert.deepEqual(awBidOf(car({ data: data({ highBid: null }), result: { ...told, bid: null } })), { amount: null, count: 0, at: at(1) }, 'no bid at all');
  // Asked for, told nothing: what was known before stays.
  assert.deepEqual(awBidOf(car({ result: { bid: null, readAt: null, after: false, tries: 3, triedAt: at(21) } })), { amount: 20_000, count: 0, at: at(-20) });
  // Back in a sale two weeks later: its data are of the first one until they are read again.
  assert.deepEqual(awBidOf(car({ listed: listed(1, { endsAt: at(14 * 24 * 60) }) })), { amount: null, count: 0, at: null });
});

test("the cars about to close are read just before, then for their last bid: the amount only, never anyone's name", async () => {
  const store = openStore(':memory:');
  const fleet = [listed(1), listed(2), listed(3), listed(4, { make: 'Motor Cycle', model: 'Other' }), listed(5, { endsAt: at(60) })];
  store.saveAwList(fleet, at(-60), true);
  for (const c of fleet) store.saveAwData(c.lot, data({ closesAt: c.endsAt, ...(c.lot === 3 ? { highBid: null, bids: 0 } : {}) }), at(-40));
  const amounts: Record<number, string> = { 1: '21500.0', 2: '20000.0', 3: '0.0' };
  const s = closing(at(-30), (lot) => answer({ max_bid_amount: amounts[lot], ...(lot === 3 ? { no_of_bids: '0' } : {}) }));
  try {
    // Half an hour before: nothing is asked.
    assert.equal(awClosesDue(store, s.now().getTime()).length, 0);
    assert.deepEqual((await readAwCloses(store, s)).before, 0);
    assert.deepEqual(s.asked, []);

    // A minute before: the three cars that close now, neither the motorbike nor the car that closes in an hour.
    s.at(at(-1));
    const before = await readAwCloses(store, s);
    assert.deepEqual(s.asked, [1, 2, 3]);
    assert.deepEqual([before.before, before.after, before.failed], [3, 0, { before: 0, after: 0 }]);
    assert.equal(s.pages.length, 1, 'one page, for where the data are read from');
    const kept = () => store.awShownCars(at(-24 * 60)).map((c) => [c.listed.lot, c.result?.bid, c.result?.after]);
    assert.deepEqual(kept().slice(0, 3), [[1, 21_500, false], [2, 20_000, false], [3, null, false]]);
    assert.equal((await readAwCloses(store, s)).before, 0, 'read once in these minutes');

    // After it: the last bids; the first rose again, the third never had one.
    amounts[1] = '26500.0';
    s.at(at(1));
    const after = await readAwCloses(store, s);
    assert.deepEqual([after.after, after.bids, after.noBids, after.silent, after.empty], [3, 2, 1, 0, 0]);
    assert.equal(s.pages.length, 1, 'asked where the last reading asked');
    assert.deepEqual(kept().slice(0, 3), [[1, 26_500, true], [2, 20_000, true], [3, null, true]]);
    s.wait(30);
    assert.equal((await readAwCloses(store, s)).after, 0, 'told once, not asked again');
    // A reading before the close, late to be kept, never replaces the last bid.
    store.saveAwResult(1, END, 21_500, at(-1), false);
    assert.deepEqual(kept()[0], [1, 26_500, true]);

    // On the site: its last bid is its price, read after its close.
    const car = store.awShownCars(at(-24 * 60)).find((c) => c.listed.lot === 1);
    assert.ok(car);
    const view = awLotView(car, indexListings([]), undefined, new Date(ms(2)));
    assert.deepEqual([view?.price, view?.status, view?.tender?.bidAt], [26_500, 'closed', at(1)]);
    const all = JSON.stringify(store.db.prepare('SELECT * FROM aw_cars').all()) + JSON.stringify(store.db.prepare('SELECT * FROM aw_results').all());
    assert.ok(!all.includes('SECRET'), 'nothing about anyone is kept');
  } finally {
    s.done();
    store.close();
  }
});

test('an answer that lost the bid erases nothing: asked three times, the bid read before stays', async () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(1), listed(2)], at(-60), true);
  for (const lot of [1, 2]) store.saveAwData(lot, data(), at(-40));
  const s = closing(at(-1), () => answer({ max_bid_amount: '23000.0' }));
  try {
    assert.equal((await readAwCloses(store, s)).before, 2);
    s.done();
    // Once closed, the site no longer gives the amount, or no longer gives the vehicle.
    const t = closing(at(1), (lot) => (lot === 1 ? answer({ max_bid_amount: '0.0' }) : JSON.stringify({ reponce: null })));
    try {
      for (const [i, min] of [1, 11, 21].entries()) {
        t.at(at(min));
        const res = await readAwCloses(store, t);
        assert.deepEqual([res.after, res.bids, res.silent, res.empty], [2, 0, 1, 1], `try ${i + 1}`);
        assert.match(res.shape ?? '', /^a vehicle, highest bid 0/);
      }
      t.at(at(45));
      assert.equal((await readAwCloses(store, t)).after, 0, 'three times, then no more');
      for (const c of store.awShownCars(at(-24 * 60))) {
        assert.deepEqual(awBidOf(c), { amount: 23_000, count: 0, at: c.result?.readAt }, 'the bid of the last minutes');
        assert.equal(c.result?.after, false);
        assert.ok((c.result?.readAt ?? '') < END);
      }
    } finally {
      t.done();
    }
  } finally {
    s.done();
    store.close();
  }
});

test('closed cars that the site empties and dates again keep the bid of their last minutes, and most are not asked for', async () => {
  const store = openStore(':memory:');
  const lots = Array.from({ length: 12 }, (_, i) => i + 1);
  store.saveAwList(lots.map((n) => listed(n)), at(-60), true);
  for (const lot of lots) store.saveAwData(lot, data(), at(-40));
  const s = closing(at(-1.5), (lot) => answer({ max_bid_amount: `${23_000 + lot}.0` }));
  const shown = () => store.awShownCars(at(-24 * 60));
  try {
    assert.equal((await readAwCloses(store, s)).before, 12);
    s.done();
    // As seen at its closes: a minute later, no bid any more, and the close dated again, just past.
    const t = closing(at(1.05), () => answer({ max_bid_amount: '0.0', no_of_bids: '0', bid_close_date: '2027-03-02 17:01:02' }));
    try {
      const res = await readAwCloses(store, t);
      assert.deepEqual([res.after, res.silent, res.spared, res.moved, res.bids, res.noBids], [5, 5, 7, 0, 0, 0]);
      assert.deepEqual(shown().map((c) => [c.listed.endsAt, c.result?.bid, c.result?.after, c.result?.tries]), lots.map((n) => [END, 23_000 + n, false, 1]));
      assert.equal(store.awEnded(at(-60), at(60)).length, 12, 'twelve sales that ended with a bid');
      t.at(at(12));
      assert.deepEqual([(await readAwCloses(store, t)).after, t.asked.length], [5, 10], 'a few again ten minutes later');
    } finally {
      t.done();
    }
    // If it gave the amounts again, every car would be asked for.
    const u = closing(at(23), () => answer({ max_bid_amount: '26000.0' }));
    try {
      const res = await readAwCloses(store, u);
      assert.deepEqual([res.after, res.bids, res.spared], [12, 12, 0]);
    } finally {
      u.done();
    }
  } finally {
    s.done();
    store.close();
  }
});

test('the lists that date a closed car again change nothing of how its sale ended; a close still to come moves it', () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(1), listed(2)], at(-60), true);
  for (const lot of [1, 2]) {
    store.saveAwData(lot, data({ highBid: 23_000 }), at(-4));
    store.saveAwResult(lot, END, 23_000, at(-4), false);
  }
  const redated = '2027-03-02T17:01:02.000Z';
  const res = store.saveAwList([listed(1, { endsAt: redated }), listed(2, { endsAt: at(40) })], at(30), true);
  assert.equal(res.changed, 1, 'the second alone: it is on offer again');
  const kept = store.awShownCars(at(-24 * 60)).map((c) => [c.listed.lot, c.listed.endsAt, c.dataAt, c.result?.bid]);
  assert.deepEqual(kept, [[1, END, at(-4), 23_000], [2, at(40), null, 23_000]]);
  assert.deepEqual(store.awEnded(at(-60), at(60)).map((e) => [e.listed.lot, e.endsAt]), [[1, END], [2, at(40)]], 'one sale each');
  // Back two weeks later: another sale, and the first one stays.
  store.saveAwList([listed(1, { endsAt: at(14 * 24 * 60) })], at(60), false);
  assert.equal(store.awEnded(at(-60), at(30)).length, 1);
  store.close();
});

test('a last bid dropped with its close is found again in the data read just before it', () => {
  const store = openStore(':memory:');
  store.saveAwList([1, 2, 3, 4, 5].map((n) => listed(n)), at(-60), true);
  store.saveAwData(1, data({ highBid: 23_000 }), at(-4));
  store.saveAwData(2, data({ highBid: 23_000 }), at(-40));
  store.saveAwData(3, data({ highBid: null, bids: 0 }), at(-4));
  store.saveAwData(4, data({ highBid: 23_000 }), at(-4));
  store.saveAwData(5, data({ highBid: 23_000 }), at(-4));
  // The first was dated again a minute later, and asked for since; the fourth's last bid is known; the fifth never closed yet.
  store.moveAwClose(1, END, at(1), at(1));
  store.awNotTold(1, at(1), at(2));
  store.saveAwResult(4, END, 25_000, at(1), true);
  store.saveAwList([listed(5, { endsAt: at(120) })], at(0), false);
  assert.equal(awKeepLastBids(store, new Date(ms(60))), 1);
  const kept = store.awShownCars(at(-24 * 60)).map((c) => [c.listed.lot, c.result?.bid ?? null, c.result?.readAt ?? null]);
  assert.deepEqual(kept.sort(), [[1, 23_000, at(-4)], [2, null, null], [3, null, null], [4, 25_000, at(1)], [5, null, null]]);
  assert.equal(awKeepLastBids(store, new Date(ms(60))), 0, 'once');
  store.close();
});

test('a site that drops the amounts of its closed cars does not make one without a bid', async () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(1), listed(2)], at(-60), true);
  store.saveAwData(1, data({ highBid: null, bids: 0 }), at(-40));
  store.saveAwData(2, data(), at(-40));
  const s = closing(at(1), () => answer({ max_bid_amount: '0.0', no_of_bids: '0' }));
  try {
    const res = await readAwCloses(store, s);
    assert.deepEqual([res.after, res.silent, res.noBids], [2, 2, 0]);
    assert.deepEqual(store.awShownCars(at(-24 * 60)).map((c) => [c.result?.after, c.result?.tries]), [[false, 1], [false, 1]]);
  } finally {
    s.done();
    store.close();
  }
});

test('a late bid that moves the close moves the reading of its end', async () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(1)], at(-60), true);
  store.saveAwData(1, data(), at(-40));
  let meta: Record<string, unknown> = { max_bid_amount: '24000.0' };
  const s = closing(at(-1), () => answer(meta));
  try {
    await readAwCloses(store, s);
    meta = { max_bid_amount: '24500.0', bid_close_date: '2027-03-02 17:05:00' };
    s.at(at(1));
    const moved = await readAwCloses(store, s);
    assert.deepEqual([moved.after, moved.moved, moved.bids], [1, 1, 0], 'still on offer: no last bid yet');
    const car = () => store.awShownCars(at(-24 * 60))[0];
    assert.equal(car()?.listed.endsAt, at(5));
    assert.deepEqual([car()?.result?.bid, car()?.result?.after], [24_500, false]);
    assert.equal(store.awEnded(at(-60), at(60)).length, 1, 'the earlier close is forgotten');
    meta = { ...meta, max_bid_amount: '25000.0' };
    s.at(at(6));
    assert.equal((await readAwCloses(store, s)).bids, 1);
    assert.deepEqual([car()?.result?.bid, car()?.result?.after], [25_000, true]);
    // The lists that say the same time change nothing.
    const again = store.saveAwList([listed(1, { endsAt: at(5) })], at(7), true);
    assert.equal(again.changed, 0);
  } finally {
    s.done();
    store.close();
  }
});

test('a request that fails leaves its car for later; three in a row stop the reading; a refusal is thrown', async () => {
  const store = openStore(':memory:');
  store.saveAwList([1, 2, 3, 4, 5].map((n) => listed(n)), at(-60), true);
  for (const lot of [1, 2, 3, 4, 5]) store.saveAwData(lot, data(), at(-40));
  store.setMeta('aw_data_from', DATA);
  let bad = new Set([2]);
  const s = closing(at(1), (lot) => (bad.has(lot) ? 404 : answer({ max_bid_amount: '23000.0' })));
  try {
    // A page not found is an answer without a vehicle, not a failure.
    const one = await readAwCloses(store, s);
    assert.deepEqual([one.after, one.bids, one.empty, one.failed], [5, 4, 1, { before: 0, after: 0 }]);
    assert.equal(s.pages.length, 0, 'where the data are read from is known, and the first answer held a vehicle');
  } finally {
    s.done();
  }
  store.saveAwList([6, 7, 8, 9].map((n) => listed(n, { endsAt: at(30) })), at(2), false);
  bad = new Set([6, 7, 8, 9]);
  const t = closing(at(31), () => 500, 0);
  try {
    // Each asked twice, two seconds apart, then the reading stops: the site is not answering. The car it answered without
    // comes round again with them.
    const down = await readAwCloses(store, t);
    assert.deepEqual([down.after, down.failed, down.stopped], [0, { before: 0, after: 3 }, 'alwataneya.ae answered 500']);
    assert.deepEqual(t.asked, [2, 2, 6, 6, 7, 7]);
    assert.equal(store.awShownCars(at(0)).filter((c) => c.result?.tries).length, 1, 'only the one the site answered without');
  } finally {
    t.done();
  }
  const u = closing(at(32), () => 403, 0);
  try {
    await assert.rejects(readAwCloses(store, u), /refused/);
    assert.equal(u.asked.length, 1);
  } finally {
    u.done();
    store.close();
  }
});

test('a car that does not answer while the others do delays nothing: just before its close it comes round again, after it ten minutes later', async () => {
  const store = openStore(':memory:');
  const lots = [1, 2, 3, 4, 5];
  store.saveAwList(lots.map((n) => listed(n)), at(-60), true);
  for (const lot of lots) store.saveAwData(lot, data(), at(-40));
  store.setMeta('aw_data_from', DATA);
  const tries = () => store.awShownCars(at(0)).filter((c) => c.result?.tries).map((c) => c.listed.lot);
  const bad = new Map<number, string | number>([[2, 500], [4, '{"error":"timeout"}']]);
  const s = closing(at(-1.2), (lot) => bad.get(lot) ?? answer({ max_bid_amount: '23000.0' }), 0);
  try {
    // One request each: the third one is not held back by the second, and the last request answered.
    const before = await readAwCloses(store, s);
    assert.deepEqual(s.asked, lots);
    assert.deepEqual([before.before, before.mute, before.failed, before.down], [3, 1, { before: 1, after: 0 }, { before: false, after: false }]);
    assert.match(String(before.shape), /without a vehicle/);
    // The two that told nothing come round again, alone: the last one failing, the next reading waits.
    bad.set(4, answer({ max_bid_amount: '24000.0' }));
    s.asked.length = 0;
    const again = await readAwCloses(store, s);
    assert.deepEqual([s.asked, again.before, again.down.before], [[2, 4], 1, false]);
    const alone = await readAwCloses(store, s);
    assert.deepEqual([alone.before, alone.failed.before, alone.down.before], [0, 1, true]);
    // Once closed, those that fail while others answer are asked for again ten minutes later, the last one too.
    s.at(at(1));
    bad.set(5, 500);
    s.asked.length = 0;
    const after = await readAwCloses(store, s);
    assert.deepEqual([s.asked, after.bids, after.failed.after], [[1, 2, 2, 3, 4, 5, 5], 3, 2]);
    assert.deepEqual(tries(), [2, 5]);
    s.at(at(5));
    assert.equal((await readAwCloses(store, s)).failed.after, 0, 'not asked again so soon');
  } finally {
    s.done();
    store.close();
  }
});

test('a site that fails for its closed cars does not hold back those about to close', async () => {
  const store = openStore(':memory:');
  const later = at(4);
  store.saveAwList([...[1, 2, 3, 4].map((n) => listed(n)), ...[5, 6].map((n) => listed(n, { endsAt: later }))], at(-60), true);
  for (const lot of [1, 2, 3, 4, 5, 6]) store.saveAwData(lot, data({ highBid: 20_000 }), at(-40));
  store.setMeta('aw_data_from', DATA);
  const s = closing(at(1), (lot) => (lot < 5 ? 500 : answer({ max_bid_amount: '23000.0', bid_close_date: later.slice(0, 19).replace('T', ' ') })), 0);
  try {
    // Three failures give up the closed cars; the two about to close are not due yet.
    const one = await readAwCloses(store, s);
    assert.deepEqual([one.before, one.failed], [0, { before: 0, after: 3 }]);
    // Once due, they are read while the closed ones wait, then before them.
    s.at(at(3));
    const two = await readAwCloses(store, { ...s, skip: ['after'] });
    assert.deepEqual([two.before, two.after, two.failed], [2, 0, { before: 0, after: 0 }]);
    assert.deepEqual(s.asked, [1, 1, 2, 2, 3, 3, 5, 6]);
    assert.deepEqual(
      store.awShownCars(at(0)).map((c) => [c.listed.lot, c.result?.bid ?? null]),
      [[1, null], [2, null], [3, null], [4, null], [5, 23_000], [6, 23_000]],
    );
  } finally {
    s.done();
    store.close();
  }
});

test("a car's highest bid is read again every ten minutes in its last three hours, every five in the last half hour", () => {
  const car = (dataAt: string | null) => ({ endsAt: END, dataAt });
  assert.equal(awBidDue(car(at(-240)), 20, ms(-181)), false, 'not in its last three hours yet');
  assert.equal(awBidDue(car(at(-240)), 20, ms(-180)), true);
  assert.equal(awBidDue(car(null), 20, ms(-180)), true);
  assert.equal(awBidDue(car(at(-100)), 20, ms(-90.1)), false);
  assert.equal(awBidDue(car(at(-100)), 20, ms(-90)), true);
  assert.equal(awBidDue(car(at(-31)), 20, ms(-26)), true, 'its last half hour');
  assert.equal(awBidDue(car(at(-31)), 20, ms(-26.1)), false);
  assert.equal(awBidDue(car(at(-10)), 20, ms(0)), false, 'never once closed');
  // Two hundred cars to read take ten minutes: they come round every twenty.
  assert.equal(awBidDue(car(at(-100)), 200, ms(-81)), false);
  assert.equal(awBidDue(car(at(-100)), 200, ms(-80)), true);
  // Asked for, and told nothing: its turn comes again as if it had been read.
  assert.equal(awBidDue(car(at(-100)), 20, ms(-85), ms(-90)), false);
  assert.equal(awBidDue(car(at(-100)), 20, ms(-80), ms(-90)), true);
});

test('the bids of the last hours are read car after car, the amount only, and each one that goes up is told at once', async () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(700001), listed(700002), listed(700003, { endsAt: at(24 * 60) })], at(-200), true);
  for (const lot of [700001, 700002, 700003]) store.saveAwData(lot, data(), at(-200));
  store.setMeta('aw_data_from', DATA);
  const bids = new Map([[700001, '20000.0'], [700002, '20000.0']]);
  const site = closing(at(-120), (lot) => answer({ max_bid_amount: bids.get(lot) }));
  const asked = new Map<number, number>();
  const seen: (number | null)[] = [];
  const first = (lot: number) => awBidOf(store.awShownCars(at(-3000)).find((c) => c.listed.lot === lot)!).amount;
  const read = () => readAwBids(store, { now: site.now, asked, onUp: () => seen.push(first(700001)) });
  try {
    assert.deepEqual(awBidsDue(store, ms(-120)).map((k) => k.lot), [700001, 700002], 'the one that closes tomorrow waits');
    assert.deepEqual(await read(), { read: 2, up: 0, mute: 0, failed: 0, stopped: null });
    assert.deepEqual(site.asked, [700001, 700002]);
    assert.equal((await read()).read, 0, 'just read');
    site.wait(10);
    bids.set(700001, '23500.0');
    const again = await read();
    assert.deepEqual([again.read, again.up], [2, 1]);
    assert.deepEqual(seen, [23_500], 'known when it is told');
    const kept = JSON.stringify(store.awShownCars(at(-3000)));
    assert.ok(!kept.includes('SECRET'), 'no owner, no chassis number, no bidder');
  } finally {
    site.done();
    store.close();
  }
});

test('an answer that lost its bid, or that fails, erases nothing and waits for its turn; three failures in a row stop the reading; a refusal is thrown', async () => {
  const store = openStore(':memory:');
  const lots = [700001, 700002, 700003, 700004, 700005];
  store.saveAwList(lots.map((n) => listed(n)), at(-200), true);
  for (const n of lots) store.saveAwData(n, data(), at(-200));
  store.setMeta('aw_data_from', DATA);
  let say = (lot: number): string | number => (lot === 700001 ? answer({ max_bid_amount: '0.0' }) : lot === 700002 ? 500 : answer({ max_bid_amount: '21000.0' }));
  const site = closing(at(-120), (lot) => say(lot));
  const asked = new Map<number, number>();
  const amount = (lot: number) => awBidOf(store.awShownCars(at(-3000)).find((c) => c.listed.lot === lot)!).amount;
  try {
    const res = await readAwBids(store, { now: site.now, asked });
    assert.deepEqual([res.read, res.up, res.mute, res.failed, res.stopped], [4, 3, 1, 1, null]);
    assert.deepEqual([amount(700001), amount(700002), amount(700003)], [20_000, 20_000, 21_000]);
    assert.equal((await readAwBids(store, { now: site.now, asked })).read, 0, 'they wait as the others');
    site.wait(11);
    say = () => 500;
    const down = await readAwBids(store, { now: site.now, asked });
    assert.equal(down.failed, 3);
    assert.ok(down.stopped);
    site.wait(11);
    say = () => 403;
    await assert.rejects(readAwBids(store, { now: site.now, asked }), /403/);
    assert.equal(amount(700003), 21_000);
  } finally {
    site.done();
    store.close();
  }
});

test('the closes due come before the bids to read again', async () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(700001), listed(700002, { endsAt: at(60) })], at(-200), true);
  for (const n of [700001, 700002]) store.saveAwData(n, data(), at(-200));
  store.setMeta('aw_data_from', DATA);
  const site = closing(at(-1), () => answer());
  try {
    const between = async () => void (await readAwCloses(store, { now: site.now }));
    const res = await readAwBids(store, { now: site.now, between });
    assert.deepEqual(site.asked, [700001, 700002], 'the one that closes in a minute, once, then the other');
    assert.equal(res.read, 1);
  } finally {
    site.done();
    store.close();
  }
});

test('within an ordinary reading, the closes come first, and a car closed or read meanwhile is not read again', async () => {
  const store = openStore(':memory:');
  const raw = (c: AwListed) => ({
    ID: String(c.lot),
    object_id: c.objectId,
    auction_id: c.auctionId,
    category_name: c.make,
    sub_category_name: c.model,
    title: c.title,
    year: String(c.year),
    milage: String(c.km),
    location: c.yard,
    time_remaining: String(c.endsAt).replace('T', ' ').replace('Z', ''),
    total_pages: '1',
  });
  const near = listed(1);
  const later = [listed(2, { endsAt: at(120) }), listed(3, { endsAt: at(120) })];
  const lists = (path: string) =>
    `<base href="https://alwataneya.ae${path}/!ut/p/z1/04_l/"><script>const tabToResourceUrl = {"current-auctions-tab": "p0/IZ7_A=CZ6_B=NJcurrent-auctions=/", "upcoming-auctions-tab": "p0/IZ7_A=CZ6_B=NJupcoming-auctions=/"};</script>`;
  const s = closing(at(-8), () => answer({ max_bid_amount: '22000.0', bid_close_date: '' }), 0);
  const inner = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (/all-auction\/(silent-auctions|vehicles)$/.test(url)) return new Response(lists(new URL(url).pathname), { status: 200 });
    if (/NJ(current|upcoming)-auctions/.test(url)) {
      const records = url.includes('silent') && url.includes('current') && String(init?.body).includes('page=1&') ? [near, ...later].map(raw) : [];
      return new Response(JSON.stringify({ response: JSON.stringify({ records }) }), { status: 200 });
    }
    return inner(input, init);
  }) as typeof fetch;
  try {
    let calls = 0;
    const res = await pullWataneya(store, {
      now: s.now,
      // The first call: the car about to close is read with the closes, then its close passes.
      between: async () => {
        calls += 1;
        if (calls > 1) return;
        s.at(at(-1));
        assert.equal((await readAwCloses(store, s)).before, 1);
        s.at(at(0.5));
      },
    });
    assert.equal(calls, 3, 'before each vehicle');
    assert.deepEqual(s.asked, [1, 2, 3], 'the car that closed is not read by the ordinary reading');
    assert.deepEqual([res.read, res.left], [2, 0]);
  } finally {
    s.done();
    store.close();
  }
});

test('a vehicle that leaves the lists in the minutes before its close closed; earlier, it was withdrawn', () => {
  const store = openStore(':memory:');
  store.saveAwList([listed(1), listed(2, { endsAt: at(60) })], at(-60), true);
  assert.deepEqual(store.saveAwList([], at(-2), true), { added: 0, changed: 0, closed: 1, withdrawn: 1 });
  store.close();
});

test("Al Wataneya's last bids are recent sales of identical cars, said to be its own", async () => {
  const store = openStore(':memory:');
  const NOW = new Date(ms(10));
  const cars: [AwListed, Partial<AwData>, number | null, boolean][] = [
    [listed(1), {}, 26_500, true],
    [listed(2, { year: 2020, km: 101_000 }), { km: 101_000 }, 31_000, false],
    [listed(3), {}, null, true],
    [listed(4, { make: 'Motor Cycle', model: 'Other' }), {}, 4_000, true],
    [listed(5, { model: 'Corolla XLI' }), {}, 24_000, true],
    [listed(6, { endsAt: at(60) }), { closesAt: at(60) }, 19_000, false],
    [listed(7, { km: 260_000 }), { km: 260_000 }, 9_000, true],
  ];
  store.saveAwList(cars.map(([c]) => c), at(-60), true);
  for (const [c, d, bid, after] of cars) {
    store.saveAwData(c.lot, data(d), at(-40));
    store.saveAwResult(c.lot, String(c.endsAt), bid, after ? at(1) : at(-3), after);
  }
  // The resale sites know the Corolla: Al Wataneya's "Corolla XLI" is one.
  const listing = { source: 'cars24' as const, id: 'a', make: 'Toyota', model: 'Corolla', year: 2019, variant: null, fuel: null, km: 90_000, price: 45_000, priceBefore: null, specs: 'gcc' as const, city: null, siteStatus: 'AVAILABLE', url: 'https://example.com/a', image: null, goneAt: null };
  const index = recentOf(store, NOW, [listing]);
  assert.equal(index.totals.results, 4, 'with a bid, closed, and a car');
  const like = { id: 1, house: 'ea' as const, make: 'TOYOTA', model: 'COROLLA', year: 2019, km: 118_000, specs: 'gcc' as const, comparable: true };
  const r = pastSales(like, index, NOW);
  assert.deepEqual(r?.same.map((x) => [x.house, x.id, x.price, x.atLeast, x.bids, x.is]), [
    ['aw', 1, 26_500, undefined, 0, 'waiting'],
    ['aw', 5, 24_000, undefined, 0, 'waiting'],
    ['aw', 2, 31_000, true, 0, 'waiting'],
  ]);
  assert.deepEqual([r?.all, r?.sold, r?.low, r?.high, r?.near.map((x) => x.id)], [3, 0, null, null, [7]], 'Al Wataneya has yet to approve them');
  // A car's own last bid is not a sale of a car like it; another house's car with the same number is.
  assert.deepEqual(pastSales({ ...like, house: 'aw' }, index, NOW)?.same.map((x) => x.id), [5, 2]);
  assert.equal(awPageOf(listed(1)).includes(guid(1)), true);
  store.close();
});
