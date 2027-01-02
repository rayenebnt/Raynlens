// Gulf Cars Auction: what its public answers give of its sales and of their cars, how a hall is followed by them, and what the site shows of
// all that. Its service is a stand-in here, with made-up cars.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';

process.env.GC_GAP_MS = '1';
process.env.RETRY_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too.
const START = Date.parse('2027-01-05T13:30:00.000Z');
const MIN = 60_000;
mock.timers.enable({ apis: ['Date'], now: START - 24 * 60 * MIN });
const { createEngine } = await import('../src/engine.ts');
const { askCars, askOffered, carOf, GC_LIST, gcPageOf, isOver, lookAt, pullGulf, readCars, readOffered, readSales, turnsOf, underWay } = await import('../src/gulf.ts');
const { indexListings } = await import('../src/compare.ts');
const { TYPICAL_MIN } = await import('../src/repairs.ts');
const { gcPhotoName } = await import('../src/sheets.ts');
const { openStore } = await import('../src/store.ts');
const { GC_DEPOSIT, GC_FEES, gcLinked, gcLotView, gcSalesOf, gcShownLots, NO_FEE, repairBookOf, withDamage } = await import('../src/view.ts');
const { costLines } = await import('../../prototype/src/lib/money.ts');
type GcCar = import('../src/gulf.ts').GcCar;
type GcHall = import('../src/gulf.ts').GcHall;
type Store = ReturnType<typeof openStore>;

const API = 'https://backend.gulfcarauction.com/api/v1';
const PHOTOS = 'https://gca-storage.s3.ap-south-1.amazonaws.com/uploads';
const lotOf = (n: number) => `TEST${String(n).padStart(7, '0')}`;
const idOf = (n: number) => 7_100_000 + n;
const iso = (ms: number) => new Date(ms).toISOString();

/** What its answers hold besides the car: none of these may come out of the reader. */
const PRIVATE = {
  vin: 'SECRET-VIN',
  vin_mask: 'SECRET-VIN-MASK',
  seller: 'SECRET-SELLER',
  note: 'SECRET-NOTE',
  my_max_bid: 'SECRET-BID',
  bid_status_name: 'SECRET-STATUS',
  is_watched: true,
  eligible: true,
};
/** A car as its lists write it, the n-th of the sale. */
const row = (n: number, over: Record<string, unknown> = {}) => ({
  ...PRIVATE,
  id: idOf(n),
  title: '2019 TOYOTA CAMRY',
  lot_number: lotOf(n),
  year: '2019',
  make: 'TOYOTA',
  model: 'CAMRY',
  color: 'White',
  start_bid_amount: 12_000,
  current_bid_amount: null,
  next_bid_amount: '12500',
  currency: 'AED',
  item_number: n,
  odometer: '50,000 Km',
  mileage_type: 'ACTUAL',
  highlight: 'Run & Drive',
  primary_damage: 'Front End',
  secondary_damage: 'Unknown',
  body_style: 'Sedan',
  fuel_type: 'Petrol',
  transmission: 'Automatic',
  keys: 'Yes',
  vehicle_images: [1, 2].map((k) => ({ url: `${PHOTOS}/vehicles/made-up-${n}-${k}.jpg`, thumbnail_url: `${PHOTOS}/vehicles/made-up-${n}-${k}.jpg` })),
  auction_id: 7001,
  ...over,
});
type Row = ReturnType<typeof row>;
const car = (n: number, over: Record<string, unknown> = {}): GcCar => carOf(row(n, over))!;
/** A sale as its calendar writes it. */
const sale = (id: number, when: string, total: number, over: Record<string, unknown> = {}) => ({
  id,
  total_vehicles: total,
  location_name: 'Emirates Industrial City',
  auction_yard_name: 'Al Sajaa, Sharjah',
  auction_at: when,
  auction_type_name: 'Online',
  status: 7,
  status_name: 'Running',
  ...over,
});
const TUESDAY = sale(7001, '05/01/2027 05:30 pm', 30);

/** Its service: its calendar, the cars of each sale, the page of each car as long as it is in one. `between` runs before a page after the first. */
function service() {
  const it = {
    calendar: { '05/01/2027': [TUESDAY] } as unknown,
    cars: new Map<number, Row[]>([[7001, [row(1), row(2), row(3)]]]),
    status: 200,
    between: null as (() => void) | null,
    asked: [] as string[],
    /** What was asked since the last time, shortened. */
    since: () => it.asked.splice(0),
    /** All the cars it offers, in a sale or not. */
    offers: [] as Row[],
    /** The turn of these cars is over: they are gone. */
    pass: (...ns: number[]) => it.cars.forEach((all, id) => it.cars.set(id, all.filter((c) => !ns.includes(c.id - 7_100_000)))),
  };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(`${url.origin}/api/v1`, API, 'nothing else is asked');
    const path = url.pathname.slice('/api/v1'.length);
    const answer = (body: unknown, status = 200) => new Response(init?.method === 'HEAD' ? null : JSON.stringify(body), { status });
    const lot = /^\/lot-details\/(\w+)$/.exec(path)?.[1];
    const list = path === '/lot/search/vehicles' ? 'all' : /^\/lot\/in-auction-vehicles\/(\d+)$/.exec(path)?.[1];
    it.asked.push(path === '/auctions/calendar' ? 'calendar' : lot ? `${init?.method} ${Number(lot.slice(4))}` : `cars ${list} ${url.searchParams.get('page')}`);
    if (it.status !== 200) return answer({ message: 'no' }, it.status);
    if (path === '/auctions/calendar') return answer(it.calendar);
    if (lot) return answer({}, [...it.cars.values(), it.offers].flat().some((c) => c.lot_number === lot) ? 200 : 404);
    assert.ok(list, `never asked: ${path}`);
    assert.deepEqual([url.searchParams.get('order_by_column'), url.searchParams.get('order_by')], ['id', 'ASC'], 'its own order changes from one page to the next');
    const [page, limit] = [Number(url.searchParams.get('page')), Number(url.searchParams.get('limit'))];
    if (page > 1) it.between?.();
    const all = [...(list === 'all' ? it.offers : (it.cars.get(Number(list)) ?? []))].sort((a, b) => a.id - b.id);
    return answer({ data: all.slice((page - 1) * limit, page * limit), meta: { current_page: page, last_page: Math.max(1, Math.ceil(all.length / limit)), per_page: limit, total: all.length } });
  }) as typeof fetch;
  return it;
}
const holdsNoSecret = (store: Store) =>
  assert.doesNotMatch(['gc_cars', 'gc_sales'].map((t) => JSON.stringify(store.db.prepare(`SELECT * FROM ${t}`).all())).join(''), /SECRET/);

test('its calendar gives the sales held in the Emirates, at the hour of Dubai; an answer of another form is told from an empty one', () => {
  assert.deepEqual(
    readSales({
      '08/01/2027': [sale(7002, '08/01/2027 05:30 pm', 80)],
      '05/01/2027': [TUESDAY, sale(7003, '05/01/2027 12:05 am', 0, { auction_yard_name: null, total_vehicles: '?' })],
    }),
    [
      { id: 7003, startsAt: '2027-01-04T20:05:00.000Z', branch: null, total: null },
      { id: 7001, startsAt: '2027-01-05T13:30:00.000Z', branch: 'Al Sajaa, Sharjah', total: 30 },
      { id: 7002, startsAt: '2027-01-08T13:30:00.000Z', branch: 'Al Sajaa, Sharjah', total: 80 },
    ],
  );
  assert.deepEqual([readSales([]), readSales({}), readSales({ '05/01/2027': [] })], [[], [], []], 'none is announced');
  // Out of the Emirates, by its yard or by its place: never.
  assert.deepEqual(readSales({ '05/01/2027': [sale(7004, '05/01/2027 05:30 pm', 9, { auction_yard_name: 'Barka, Oman' }), sale(7005, '05/01/2027 05:30 pm', 9, { location_name: 'Muscat' })] }), []);
  for (const other of [null, 'closed', [TUESDAY], { message: 'no' }, { '05/01/2027': [sale(7001, 'tomorrow', 3)] }]) assert.equal(readSales(other), null);
});

test("a car: its own facts and its photos, by name; never its chassis number, its seller, the house's notes nor what is the visitor's own", () => {
  const read = car(1, { odometer: '31,250 Mi', mileage_type: 'NOT ACTUAL', fuel_type: 'HYBRID ENGINE', secondary_damage: 'Hail', keys: 'No' });
  assert.deepEqual(read, {
    id: 7_100_001,
    lot: 'TEST0000001',
    year: 2019,
    make: 'TOYOTA',
    model: 'CAMRY',
    odometer: 31_250,
    unit: 'mi',
    wrong: true,
    body: 'Sedan',
    color: 'White',
    fuel: 'Hybrid',
    gearbox: 'Automatic',
    keys: false,
    damage: ['Front End', 'Hail'],
    state: ['Run & Drive'],
    run: 1,
    start: 12_000,
    photo: `${PHOTOS}/vehicles/made-up-1-1.jpg`,
    photos: 2,
    views: [`${PHOTOS}/vehicles/made-up-1-1.jpg`, `${PHOTOS}/vehicles/made-up-1-2.jpg`],
  });
  // A meter that was not read, a price not set yet, a sale without its order yet, no word on its key.
  const bare = car(2, { odometer: '1 Mi', start_bid_amount: null, item_number: null, keys: '', model: null, fuel_type: 'Gas' });
  assert.deepEqual([bare.odometer, bare.unit, bare.wrong, bare.start, bare.run, bare.keys, bare.model, bare.fuel], [null, null, false, null, null, null, null, 'Petrol']);
  // A file of another folder is a document, not a photo of the car.
  const papers = car(3, { vehicle_images: [{ url: `${PHOTOS}/documents/made-up-3.jpg` }, { url: 'https://example.com/made-up.jpg' }, { url: `${PHOTOS}/vehicles/made-up-3-2.jpg` }] });
  assert.deepEqual([papers.photo, papers.photos], [`${PHOTOS}/vehicles/made-up-3-2.jpg`, 1]);
  assert.deepEqual([car(4, { vehicle_images: null }).photo, car(4, { vehicle_images: [] }).photos], [null, 0]);
  // Nothing leads to a car without its reference; one of another form is not one of its references.
  assert.deepEqual([{ lot_number: null }, { lot_number: 'JTTEST12345678901' }, { id: 0 }, { make: '' }].map((x) => carOf(row(5, x))), [null, null, null, null]);
});

test('what it declares: the damage of a car, that it has none, or that the house does not know', () => {
  const said = (primary: string | null, secondary: string | null, highlight = 'Run & Drive') => {
    const { damage, state } = car(1, { primary_damage: primary, secondary_damage: secondary, highlight });
    return [damage, state];
  };
  assert.deepEqual(said('Side Damage', 'Side Damage'), [['Side Damage'], ['Run & Drive']], 'said twice, counted once');
  assert.deepEqual(said('As Is', 'Rear End'), [['Rear End'], ['Run & Drive']]);
  assert.deepEqual(said('Ready', 'As Is'), [[], ['Run & Drive', 'Ready']], 'none is declared');
  assert.deepEqual(said('No Damage Records', 'Unknown', 'No Info'), [[], ['No Damage Records']]);
  assert.deepEqual(said('As Is', 'As Is', 'Un Known'), [[], []], 'every car there is sold as is');
  assert.deepEqual(said('Unknown', null), [null, ['Run & Drive']], 'the house does not know');
  assert.deepEqual(said('Un Known', 'Unknown', 'Un Known'), [null, []]);
});

test('all the cars of a sale are read page after page; a list that changes meanwhile is read again; one that is gone holds no car', async () => {
  const site = service();
  site.cars.set(7001, Array.from({ length: 230 }, (_, i) => row(i + 1)));
  assert.equal((await askCars(7001))?.length, 230);
  assert.deepEqual(site.since(), ['cars 7001 1', 'cars 7001 2', 'cars 7001 3']);
  // One leaves between two pages: the car after it would be missed.
  let left = 1;
  site.between = () => void (left && ((left -= 1), site.pass(3)));
  assert.equal((await askCars(7001))?.length, 229);
  assert.deepEqual(site.since(), ['cars 7001 1', 'cars 7001 2', 'cars 7001 1', 'cars 7001 2', 'cars 7001 3']);
  left = Infinity;
  let n = 10;
  site.between = () => site.pass((n += 1));
  assert.equal(await askCars(7001), null, 'it never held still: nothing is said of it');
  assert.equal(site.since().length, 6);
  site.between = null;
  site.cars.set(7001, []);
  assert.deepEqual(await askCars(7001), []);
  site.status = 404;
  assert.deepEqual(await askCars(7001), []);
  // Rows none of which is a car, or an answer of another form.
  assert.deepEqual([readCars({ data: [{ id: 1 }], meta: { total: 1, last_page: 1 } }), readCars({ data: [] }), readCars([row(1)])], [null, null, null]);
  site.status = 500;
  await assert.rejects(askCars(7001), /answered 500/);
});

test('its sales and their cars are kept: read when they are announced, after a change and every half hour; not those whose hall is followed', async () => {
  const store = openStore(':memory:');
  const site = service();
  let now = START - 5 * 60 * MIN;
  const pull = async (followed: number[] = []) => {
    const { news } = await pullGulf(store, { now: () => now, followed: (id) => followed.includes(id) });
    return [site.since(), news];
  };
  try {
    assert.deepEqual(await pull(), [['calendar', 'cars 7001 1'], ['sale 7001 announced: 2027-01-05T13:30:00.000Z, 30 cars', 'sale 7001: 3 new cars · 0 changed · 0 had their turn · 0 withdrawn']]);
    now += 10 * MIN;
    assert.deepEqual(await pull(), [['calendar'], []], 'its cars are known, and nothing changed');
    assert.equal(store.lastGcAt(), iso(now));
    // A fourth car, a price: the calendar tells of the first one, the half hour of the other.
    site.calendar = { '05/01/2027': [{ ...TUESDAY, total_vehicles: 31 }] };
    site.cars.set(7001, [row(1), row(2), row(3), row(4)]);
    now += 10 * MIN;
    assert.deepEqual(await pull(), [['calendar', 'cars 7001 1'], ['sale 7001 changed: 2027-01-05T13:30:00.000Z, 31 cars', 'sale 7001: 1 new cars · 0 changed · 0 had their turn · 0 withdrawn']]);
    site.cars.set(7001, [row(1, { start_bid_amount: 9_000 }), row(2), row(4)]);
    now += 20 * MIN;
    assert.deepEqual(await pull(), [['calendar'], []]);
    now += 10 * MIN;
    assert.deepEqual(await pull(), [['calendar', 'cars 7001 1'], ['sale 7001: 0 new cars · 1 changed · 0 had their turn · 1 withdrawn']]);
    assert.deepEqual(store.gcShownCars(iso(0)).map((c) => [c.id, c.start, !!c.goneAt, c.withdrawn]), [[idOf(1), 9_000, false, false], [idOf(2), 12_000, false, false], [idOf(3), 12_000, true, true], [idOf(4), 12_000, false, false]]);
    // Under way: its hall is followed; without that, once is enough.
    now = START + 40 * MIN;
    assert.deepEqual(await pull([7001]), [['calendar'], []]);
    site.pass(1);
    assert.deepEqual(await pull(), [['calendar'], []], 'it was read since the calendar changed it');
    // The calendar forgets it once it is over: its list is read one last time.
    site.calendar = [];
    site.pass(1, 2, 4);
    now = START + 6 * 60 * MIN;
    assert.deepEqual(await pull(), [['calendar', 'cars 7001 1'], ['sale 7001 of 2027-01-05T13:30:00.000Z no longer announced', 'sale 7001: 0 new cars · 0 changed · 3 had their turn · 0 withdrawn']]);
    now += 10 * MIN;
    assert.deepEqual(await pull(), [['calendar'], []]);
    assert.deepEqual(store.gcSales().map((s) => [s.id, s.off]), [[7001, false]], 'its cars had their turn: it was held');
    holdsNoSecret(store);
  } finally {
    store.close();
  }
});

test('a sale moved, taken off or put back: the site follows its calendar', async () => {
  const store = openStore(':memory:');
  const site = service();
  let now = START - 48 * 60 * MIN;
  const pull = () => pullGulf(store, { now: () => now });
  const shown = () => store.gcShownCars(iso(0)).length;
  try {
    await pull();
    assert.equal(store.gcDays(), '7001 2027-01-05T13:30:00.000Z 30');
    site.calendar = { '06/01/2027': [sale(7001, '06/01/2027 05:30 pm', 30)] };
    assert.deepEqual((await pull()).news, ['sale 7001 moved from 2027-01-05T13:30:00.000Z: 2027-01-06T13:30:00.000Z, 30 cars']);
    // Gone before its day: taken off, and its cars with it.
    site.calendar = [];
    site.since();
    assert.deepEqual((await pull()).news, ['sale 7001 of 2027-01-06T13:30:00.000Z no longer announced']);
    assert.deepEqual([site.since(), store.gcDays(), shown()], [['calendar'], '', 0]);
    site.calendar = { '06/01/2027': [sale(7001, '06/01/2027 05:30 pm', 30)] };
    assert.deepEqual((await pull()).news, ['sale 7001 announced again: 2027-01-06T13:30:00.000Z, 30 cars']);
    assert.deepEqual([store.gcDays(), shown()], ['7001 2027-01-06T13:30:00.000Z 30', 3]);
    // Two days after its hour, nobody looks at it any more.
    now = START + 80 * 60 * MIN;
    site.calendar = { '06/01/2027': [sale(7001, '06/01/2027 05:30 pm', 31)] };
    site.since();
    await pull();
    assert.deepEqual(site.since(), ['calendar']);
  } finally {
    store.close();
  }
});

test('a sale of a few cars is a try of its house: its cars are not even asked for, and nothing of it is shown; with more it is one like any other, for good', async () => {
  const store = openStore(':memory:');
  const site = service();
  let now = START - 60 * MIN;
  const pull = async () => {
    const { news } = await pullGulf(store, { now: () => now });
    now += 10 * MIN;
    return [site.since(), news];
  };
  const counts = (total: number) => (site.calendar = { '05/01/2027': [{ ...TUESDAY, total_vehicles: total }] });
  /** Whether its hall is followed, what the site is told of it, and how many of its cars are shown. */
  const told = () => [underWay(store.gcSales(), START + MIN).length, gcSalesOf(store, [], now)!.sales.length, store.gcDays() !== '', store.gcShownCars(iso(0)).length];
  try {
    for (const few of [3, 9, 0]) {
      counts(few);
      assert.deepEqual(await pull(), [['calendar'], [`sale 7001 ${few === 3 ? 'announced' : 'changed'}: 2027-01-05T13:30:00.000Z, ${few} cars, too few for a real one: left out`]]);
      assert.deepEqual(told(), [0, 0, false, 0], `${few} cars`);
    }
    // The house was filling it.
    site.cars.set(7001, Array.from({ length: 10 }, (_, i) => row(i + 1)));
    counts(10);
    assert.deepEqual(await pull(), [['calendar', 'cars 7001 1'], ['sale 7001 changed: 2027-01-05T13:30:00.000Z, 10 cars', 'sale 7001: 10 new cars · 0 changed · 0 had their turn · 0 withdrawn']]);
    assert.deepEqual(told(), [1, 1, true, 10]);
    // A real one stays one, even if the calendar counted the cars it has left.
    counts(2);
    assert.deepEqual((await pull())[1], ['sale 7001 changed: 2027-01-05T13:30:00.000Z, 2 cars']);
    assert.deepEqual(told(), [1, 1, true, 10]);
  } finally {
    store.close();
  }
});

test('the cars of such a try, when they were read: shown nowhere, not looked for after it, and not said to come back from it', () => {
  const store = openStore(':memory:');
  const friday = START + 3 * 24 * 60 * MIN;
  const announce = (...sales: [number, number, number | null][]) => store.keepGcSales(sales.map(([id, at, total]) => ({ id, startsAt: iso(at), branch: null, total })), iso(START - 60 * MIN));
  try {
    // Of the other one, the calendar does not tell how many it has.
    announce([7001, START, 3], [7002, friday, null]);
    store.keepGcCars(7001, [car(1), car(2), car(3)], iso(START - 60 * MIN));
    store.keepGcCars(7001, [], iso(START + 30 * MIN));
    assert.deepEqual([store.gcShownCars(iso(0)), store.gcPast(iso(0))], [[], []]);
    store.keepGcCars(7002, [car(1), car(4)], iso(START + 60 * MIN));
    assert.deepEqual(store.gcShownCars(iso(0)).map((c) => [c.id, c.sale.id, c.before]), [[idOf(1), 7002, []], [idOf(4), 7002, []]]);
  } finally {
    store.close();
  }
});

test('a car no longer in the list had its turn, a little before its place too; one gone while many others were to come before it was withdrawn', () => {
  const store = openStore(':memory:');
  const known = () => store.gcShownCars(iso(0)).map((c) => (c.goneAt ? (c.withdrawn ? 'withdrawn' : 'over') : 'in'));
  /** The list has the cars of these numbers left. */
  const keep = (at: number, upTo: number | null, ...ns: number[]) => store.keepGcCars(7001, ns.map((n) => car(n)), iso(at), upTo);
  try {
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: null, total: 16 }], iso(START - 60 * MIN));
    keep(START - 60 * MIN, null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16);
    // The hall is at the third: the first two had their turn, the last one never will.
    assert.deepEqual(keep(START + 6 * MIN, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15), { added: 0, changed: 0, over: 2, withdrawn: 1 });
    assert.deepEqual([known()[1], known()[2], known()[15]], ['over', 'in', 'withdrawn']);
    // The sixth was called before its place; the fifteenth has more to come before it.
    assert.deepEqual(keep(START + 7 * MIN, 3, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14), { added: 0, changed: 0, over: 1, withdrawn: 1 });
    assert.deepEqual([known()[5], known()[14]], ['over', 'withdrawn']);
    // The third was left aside, the others went, and it is called at the end: they had their turn all the same.
    assert.deepEqual(keep(START + 22 * MIN, 14, 3, 14), { added: 0, changed: 0, over: 9, withdrawn: 0 });
    assert.deepEqual(keep(START + 24 * MIN, 3, 3), { added: 0, changed: 0, over: 1, withdrawn: 0 }, 'the last ones may come up in any order');
    assert.deepEqual(keep(START + 26 * MIN, null), { added: 0, changed: 0, over: 1, withdrawn: 0 });
    // One of them is back in that same sale: it is for sale again.
    assert.deepEqual(keep(START + 28 * MIN, 6, 16), { added: 0, changed: 1, over: 0, withdrawn: 0 });
    assert.equal(known()[15], 'in');
  } finally {
    store.close();
  }
});

test('a car said withdrawn before that was looked at had its turn, when few others were to come before it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'gulf-'));
  const ns = Array.from({ length: 14 }, (_, i) => i + 1);
  let store = openStore(join(folder, 'base.db'));
  try {
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: null, total: 14 }], iso(START - 60 * MIN));
    store.keepGcCars(7001, ns.map((n) => car(n)), iso(START - 60 * MIN));
    const gone = (n: number, at: number, withdrawn = 0) => store.db.prepare('UPDATE gc_cars SET gone_at = ?, withdrawn = ? WHERE id = ?').run(iso(at), withdrawn, idOf(n));
    for (const n of ns) gone(n, START + 2 * n * MIN);
    gone(14, START + 3 * MIN, 1);
    gone(7, START + 9 * MIN, 1);
    gone(12, START - 10 * MIN, 1);
    store.close();
    store = openStore(join(folder, 'base.db'));
    assert.deepEqual(store.gcShownCars(iso(0)).filter((c) => c.withdrawn).map((c) => c.id), [idOf(12), idOf(14)]);
  } finally {
    store.close();
    rmSync(folder, { recursive: true });
  }
});

test('after a sale, its cars are looked for among all those its house offers: offered again, no longer there, or still there days later', async () => {
  const store = shopOf([car(1), car(2), car(3), car(4), car(5)]);
  const end = START + 60 * MIN;
  let now = START + 30 * MIN;
  let asked: string[] = [];
  let offers: number[] | null = [];
  let pages: number[] = [];
  /** Looks after so long; what was asked, and what it says. */
  const look = async (after: number, has = offers, there = has ?? []) => {
    [now, asked, offers, pages] = [now + after, [], has, there];
    const res = await readOffered(store, {
      now: () => now,
      ask: { offered: async () => (asked.push('all'), offers && new Set([900, 901, ...offers.map(idOf)])), there: async (lot) => (asked.push(String(Number(lot.slice(4)))), pages.includes(Number(lot.slice(4)))) },
    });
    return [asked.join(' '), res && [res.back, res.left, res.kept]];
  };
  /** What the site is told of each car. */
  const said = () =>
    gcShownLots(store, indexListings([]), undefined, now).map(({ view: { sale: s } }) => (s!.kept ? 'kept' : s!.back ? 'back' : s!.left ? `left ${(Date.parse(s!.left) - end) / MIN}` : s!.withdrawn ? 'withdrawn' : null));
  try {
    store.keepGcCars(7001, [car(5)], iso(START + 40 * MIN), 5);
    assert.deepEqual(await look(20 * MIN), ['', null], 'one is still to come: the sale goes on');
    store.keepGcCars(7001, [], iso(end));
    assert.deepEqual(await look(14 * MIN), ['', null], 'its house has yet to close it');
    // It has not, five minutes later: none of its cars is there, and nothing is said of them.
    assert.deepEqual(await look(MIN), ['all', [0, 0, 0]]);
    assert.deepEqual(said(), [null, null, null, null, null]);
    assert.deepEqual(await look(4 * MIN), ['', null], 'every five minutes');
    // Closed: three of them are back. The two others may still come.
    assert.deepEqual(await look(MIN, [2, 3, 5]), ['all', [3, 0, 0]]);
    assert.deepEqual(said(), [null, 'back', 'back', null, 'back']);
    // They have not: the page of each says so, or that the list has missed one. It left with its turn.
    assert.deepEqual(await look(5 * MIN, [2, 3, 5], [2, 3, 4, 5]), ['all 1 4', [1, 1, 0]]);
    assert.deepEqual(said(), [`left -20`, 'back', 'back', 'back', 'back']);
    // All is known: every two hours from then on. One leaves, sold after all, and comes back when its buyer did not pay.
    assert.deepEqual(await look(119 * MIN), ['', null]);
    assert.deepEqual(await look(MIN, [2, 4, 5]), ['all 3', [0, 1, 0]]);
    assert.equal(said()[2], 'left 135');
    assert.deepEqual(await look(120 * MIN, null), ['all', null], 'the list could not be read: at the next look');
    assert.deepEqual(await look(5 * MIN, [2, 3, 5]), ['all 4', [1, 1, 0]]);
    assert.deepEqual(said(), ['left -20', 'back', 'back', 'left 260', 'back']);
    // Four days after their turn: they were not sold there, whatever comes next. Nothing more is asked.
    assert.deepEqual(await look(4 * 24 * 60 * MIN, [2, 3, 5]), ['all', [0, 0, 3]]);
    assert.deepEqual(said(), ['left -20', 'kept', 'kept', 'left 260', 'kept']);
    assert.deepEqual(await look(120 * MIN, [2]), ['', null]);
    assert.deepEqual(said(), ['left -20', 'kept', 'kept', 'left 260', 'kept']);
    // Put in a later sale: it is to come there, and nothing is known of what follows.
    store.keepGcSales([{ id: 7002, startsAt: iso(START + 7 * 24 * 60 * MIN), branch: null, total: 30 }], iso(now));
    store.keepGcCars(7002, [car(2)], iso(now));
    const again = store.gcShownCars(iso(0)).find((c) => c.id === idOf(2))!;
    assert.deepEqual([again.sale.id, again.before.length, again.goneAt, again.listedAt, again.leftAt], [7002, 1, null, null, null]);
  } finally {
    store.close();
  }
});

test('all the cars it offers are read page after page, of which their numbers alone; a list that is gone, or of another form, says nothing', async () => {
  const site = service();
  site.offers = Array.from({ length: 130 }, (_, i) => row(i + 1));
  const all = await askOffered();
  assert.deepEqual([site.since(), all!.size, all!.has(idOf(130))], [['cars all 1', 'cars all 2'], 130, true]);
  site.status = 404;
  await assert.rejects(askOffered(), /not one we know/);
});

test('a car back in a later sale keeps the earlier one, when it was held there; not one it was withdrawn from', () => {
  const store = openStore(':memory:');
  const friday = START + 3 * 24 * 60 * MIN;
  try {
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: null, total: 30 }, { id: 7002, startsAt: iso(friday), branch: null, total: 30 }], iso(START - 60 * MIN));
    store.keepGcCars(7001, [car(1), car(2), car(3)], iso(START - 60 * MIN));
    store.keepGcCars(7001, [car(1), car(2)], iso(START - 10 * MIN));
    store.keepGcCars(7001, [car(2)], iso(START + 5 * MIN), 2);
    store.keepGcCars(7001, [], iso(START + 60 * MIN));
    store.keepGcCars(7002, [car(1, { item_number: 8, start_bid_amount: 10_000 }), car(3, { item_number: 9 })], iso(START + 24 * 60 * MIN));
    const [two, one, three] = store.gcShownCars(iso(0));
    assert.deepEqual([one!.id, one!.sale.id, one!.run, one!.goneAt, one!.before], [idOf(1), 7002, 8, null, [{ sale: 7001, at: iso(START), start: 12_000 }]]);
    assert.deepEqual([two!.id, two!.sale.id, !!two!.goneAt], [idOf(2), 7001, true]);
    assert.deepEqual([three!.id, three!.sale.id, three!.before], [idOf(3), 7002, []], 'withdrawn from the first one: it never came up there');
  } finally {
    store.close();
  }
});

/** A sale's hall, looked at as the server does, on a clock of its own. Each look gives the numbers of the cars left in its order, and what was asked. */
function hallOf(ns: number[], from = 0) {
  const it = { now: START, there: new Set(ns), added: [] as [number, number][], asked: [] as string[], empty: false, hall: null as GcHall | null, look, wait };
  const list = () => (it.empty ? [] : [...it.there].map((n) => car(n, { item_number: it.added.find(([id]) => id === n)?.[1] ?? n })));
  async function look() {
    it.asked = [];
    const got = await lookAt(7001, it.hall, from, () => it.now, {
      there: async (lot) => (it.asked.push(String(Number(lot.slice(4)))), it.there.has(Number(lot.slice(4)))),
      cars: async () => (it.asked.push('all'), list()),
    });
    it.hall = got?.hall ?? null;
    return [it.hall?.left.map((t) => t.id - 7_100_000), it.asked];
  }
  function wait(ms: number) {
    it.now += ms;
    return look();
  }
  return it;
}

test('its hall: the first car still there is on the block; the next one as soon as it is gone', async () => {
  const h = hallOf([1, 2, 3, 4, 5, 6]);
  assert.deepEqual(await h.look(), [[1, 2, 3, 4, 5, 6], ['all']], 'all of them, to begin with');
  assert.deepEqual(h.hall!.left[0], { id: idOf(1), lot: lotOf(1), run: 1, name: 'TOYOTA CAMRY', year: 2019 });
  assert.deepEqual(await h.wait(10_000), [[1, 2, 3, 4, 5, 6], ['1']], 'then one light question');
  h.there.delete(1);
  assert.deepEqual(await h.wait(10_000), [[2, 3, 4, 5, 6], ['1', '2']]);
  assert.equal(h.hall!.since, START + 20_000, 'since when it is on the block');
  h.there.delete(2);
  h.there.delete(3);
  assert.deepEqual(await h.wait(10_000), [[4, 5, 6], ['1', '2', '3', '4']]);
  // One withdrawn far ahead is found with the whole list, every five minutes.
  h.there.delete(6);
  assert.deepEqual(await h.wait(1.5 * MIN), [[4, 5, 6], ['4']]);
  assert.deepEqual(await h.wait(3.5 * MIN), [[4, 5], ['all']]);
  assert.equal(h.hall!.since, START + 30_000, 'the one on the block did not change');
});

test('its hall: a car left aside, one added late, many gone at once, and cars without a place yet', async () => {
  const h = hallOf([1, 2, 3, 4, 5, 6, 7, 8]);
  await h.look();
  // The hall goes past the first one, which stays in the list: seen once its turn has lasted, when two after it are gone.
  h.there.delete(2);
  assert.deepEqual(await h.wait(10_000), [[1, 2, 3, 4, 5, 6, 7, 8], ['1']]);
  assert.deepEqual(await h.wait(3 * MIN), [[1, 3, 4, 5, 6, 7, 8], ['1', '2', 'all']], 'one withdrawn after it says nothing');
  assert.deepEqual(h.hall!.aside, []);
  h.there.delete(3);
  assert.deepEqual(await h.wait(10_000), [[4, 5, 6, 7, 8], ['1', '3', 'all']]);
  assert.deepEqual(h.hall!.aside, [idOf(1)]);
  // One is added with a number the hall is past: after the others.
  h.there.add(20);
  h.added = [[20, 2]];
  assert.deepEqual(await h.wait(5 * MIN), [[4, 5, 6, 7, 8, 20], ['all']]);
  // Four gone at one look: all are asked for.
  for (const n of [4, 5, 6, 7]) h.there.delete(n);
  assert.deepEqual(await h.wait(10_000), [[8, 20], ['4', '5', '6', '7', 'all']]);
  // The one left aside is called at the end.
  h.there.delete(8);
  h.there.delete(20);
  assert.deepEqual(await h.wait(1.5 * MIN), [[1], ['8', '20', 'all']]);
  assert.deepEqual(await h.wait(1.5 * MIN), [[1], ['1']]);

  const early = hallOf([]);
  early.there = new Set([1]);
  early.added = [[1, 0]];
  assert.deepEqual(await early.look(), [[], ['all']], 'its cars have no place yet');
  assert.equal(early.hall!.none, null);
  assert.deepEqual(await early.wait(10_000), [[], []]);
  early.added = [];
  assert.deepEqual(await early.wait(MIN), [[1], ['all']], 'asked for again every minute');
});

test('its hall goes back to a car it has just gone past: it is on the block again, before those after it', async () => {
  const h = hallOf([1, 2, 3, 4, 5]);
  await h.look();
  h.there.delete(1);
  assert.deepEqual(await h.wait(10_000), [[2, 3, 4, 5], ['1', '2']]);
  h.there.delete(2);
  assert.deepEqual(await h.wait(30_000), [[3, 4, 5], ['1', '2', '3']]);
  h.there.add(1);
  assert.deepEqual(await h.wait(30_000), [[1, 3, 4, 5], ['1', '2']]);
  assert.equal(h.hall!.since, h.now, 'since then');
  // The second one is back too, a minute later: after the first.
  h.there.add(2);
  assert.deepEqual(await h.wait(MIN - 1), [[1, 2, 3, 4, 5], ['1', '2']]);
  h.there.delete(1);
  assert.deepEqual(await h.wait(MIN), [[2, 3, 4, 5], ['1', '2']]);
  // Past a minute and a half, one that is back is there to be sold again after others.
  h.there.delete(2);
  assert.deepEqual(await h.wait(10_000), [[3, 4, 5], ['1', '2', '3']]);
  h.there.add(2);
  assert.deepEqual((await h.wait(1.5 * MIN))[0], [3, 4, 5]);
  assert.deepEqual(await h.wait(5 * MIN), [[3, 4, 5, 2], ['all']]);
  // One it was taken to go back to is left aside like any other when those after it go.
  h.there.delete(3);
  assert.deepEqual((await h.wait(10_000))[0], [4, 5, 2]);
  h.there.add(3);
  assert.deepEqual((await h.wait(10_000))[0], [3, 4, 5, 2]);
  h.there.delete(4);
  h.there.delete(5);
  assert.deepEqual(await h.wait(4 * MIN), [[2], ['3', '4', 'all']]);
  assert.deepEqual([h.hall!.aside, h.hall!.went], [[idOf(3)], []]);
  // The last of them all goes, then is back: the sale is not over.
  const last = hallOf([1]);
  await last.look();
  last.there.delete(1);
  await last.wait(30 * MIN);
  await last.wait(MIN);
  assert.equal(isOver(last.hall!, iso(START), last.now), true);
  last.there.add(1);
  assert.deepEqual((await last.wait(10_000))[0], [1]);
  assert.equal(isOver(last.hall!, iso(START), last.now), false);
});

test('its hall, followed from the middle of a sale: a car put back with a number it is past comes after the others', async () => {
  const h = hallOf([3, 8, 9, 10], 7);
  assert.deepEqual(await h.look(), [[8, 9, 10, 3], ['all']]);
  // The one on the block goes as the whole list is asked for: the next one comes all the same, not the one put back.
  h.there.delete(8);
  assert.deepEqual(await h.wait(5 * MIN), [[9, 10, 3], ['all']]);
  h.there.delete(9);
  h.there.delete(10);
  assert.deepEqual((await h.wait(10_000))[0], [3]);
  const store = openStore(':memory:');
  try {
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: null, total: 12 }], iso(START - 60 * MIN));
    const cars = Array.from({ length: 12 }, (_, i) => car(i + 1));
    store.keepGcCars(7001, cars, iso(START - 60 * MIN));
    assert.equal(store.gcReached(7001), 0);
    // The eleventh one was called while the hall was at the third.
    store.keepGcCars(7001, cars.filter((c) => c.run! >= 3 && c.run !== 11), iso(START + 10 * MIN), 3);
    assert.equal(store.gcReached(7001), 2);
    store.keepGcCars(7001, cars.filter((c) => c.run! >= 9 && c.run !== 11), iso(START + 20 * MIN), 9);
    assert.equal(store.gcReached(7001), 8);
  } finally {
    store.close();
  }
});

test('its hall is over once its list has had no car for a minute, and not in its first twenty minutes', async () => {
  const h = hallOf([1, 2]);
  await h.look();
  h.now = START + 60 * MIN;
  await h.look();
  // Once empty, then not: a slip of its service.
  h.there.delete(1);
  h.empty = true;
  assert.deepEqual(await h.wait(5 * MIN), [[], ['all']]);
  assert.equal(isOver(h.hall!, iso(START), h.now), false);
  h.empty = false;
  assert.deepEqual(await h.wait(1.5 * MIN), [[2], ['all']]);
  assert.equal(h.hall!.none, null);
  h.there.clear();
  assert.deepEqual(await h.wait(10_000), [[], ['2', 'all']]);
  const at = h.now;
  assert.equal(h.hall!.none, at);
  await h.wait(30_000);
  assert.deepEqual([h.hall!.none, isOver(h.hall!, iso(START), h.now)], [at, false]);
  assert.deepEqual(await h.wait(30_000), [[], ['2', 'all']]);
  assert.equal(isOver(h.hall!, iso(START), h.now), true);
  assert.equal(isOver(h.hall!, iso(h.now - 19 * MIN), h.now), false, 'a list may come late');
  // Which halls are followed: a little before their hour, until they are over.
  const kept = { id: 7001, startsAt: iso(START), branch: null, total: 30, offAt: null, readAt: null, off: false, few: false };
  const on = (now: number, over = {}, ended = false) => underWay([{ ...kept, ...over }], now, () => ended).length;
  assert.deepEqual([on(START - 3 * MIN), on(START - MIN), on(START + 6 * 60 * MIN), on(START + 11 * 60 * MIN), on(START + MIN, { off: true }), on(START + MIN, {}, true)], [0, 1, 1, 0, 0, 0]);
  assert.deepEqual(turnsOf([car(3), car(1), car(2, { item_number: null })]).map((t) => t.run), [1, 3]);
});

test('the collector follows a sale from its hour to its end, says when its cars change, and stops for half an hour when it is refused', async () => {
  const store = openStore(':memory:');
  const site = service();
  const log: string[] = [];
  const seen: string[] = [];
  let told = 0;
  const engine = createEngine(
    store,
    { gulf: () => void (told += 1), gulfHall: ({ left, none }) => void seen.push(left.map((t) => t.run).join(' ') || (none === null ? 'waits' : 'over')) },
    (m) => void log.push(m.replace(/ \(\d+ s\)$/, '')),
  );
  /** What was asked at that moment, the halls told and the words of the log. */
  const look = async (at: number) => {
    mock.timers.setTime(at);
    await engine.lookGulf();
    return [site.since(), seen.splice(0), log.splice(0)];
  };
  try {
    mock.timers.setTime(START - 60 * MIN);
    await engine.pullGulf();
    assert.deepEqual([site.since(), log.splice(0), told], [['calendar', 'cars 7001 1'], ['gulf: 1 sales announced · 3 cars read · sale 7001 announced: 2027-01-05T13:30:00.000Z, 30 cars · sale 7001: 3 new cars · 0 changed · 0 had their turn · 0 withdrawn'], 1]);
    assert.deepEqual(await look(START - 10 * MIN), [[], [], []], 'its hall is not open');
    assert.deepEqual(await look(START), [['cars 7001 1'], ['1 2 3'], []]);
    assert.deepEqual(await look(START + 10_000), [['HEAD 1'], ['1 2 3'], []], 'nothing of the page itself is downloaded');
    site.pass(1);
    assert.deepEqual(await look(START + 20_000), [['HEAD 1', 'HEAD 2'], ['2 3'], []]);
    // The calendar is read meanwhile: the cars of a sale that is followed are not asked for twice.
    mock.timers.setTime(START + 25_000);
    await engine.pullGulf();
    assert.deepEqual(site.since(), ['calendar']);
    assert.deepEqual(await look(START + 6 * MIN), [['cars 7001 1'], ['2 3'], ['gulf: sale 7001: 0 new cars · 0 changed · 1 had their turn · 0 withdrawn · 2 to come']]);
    assert.equal(told, 2);

    // Its service fails: twice as long each time before the next look. Refused, or told that it asks too much: half an hour.
    site.status = 503;
    assert.deepEqual(await look(START + 7 * MIN), [['HEAD 2', 'HEAD 2'], [], ['error while reading Gulf Cars Auction: backend.gulfcarauction.com answered 503']]);
    assert.deepEqual(await look(START + 7 * MIN + 19_000), [[], [], []]);
    site.status = 429;
    const [asked, , said] = (await look(START + 7 * MIN + 21_000)) as string[][];
    assert.deepEqual([asked!.length, said!.length], [2, 1]);
    assert.match(said![0]!, /^REFUSED while reading Gulf Cars Auction: .* answered 429\. Its reading waits 30 minutes\./);
    assert.equal(engine.state().gulfPausedUntil, iso(START + 37 * MIN + 21_000));
    site.status = 200;
    mock.timers.setTime(START + 20 * MIN);
    await engine.pullGulf();
    assert.deepEqual(await look(START + 20 * MIN), [[], [], []]);
    site.pass(2, 3);
    assert.deepEqual(await look(START + 38 * MIN), [['cars 7001 1'], [], []], 'an empty list is believed once it stays so');
    assert.deepEqual(await look(START + 38 * MIN + 10_000), [['HEAD 2', 'cars 7001 1'], [], []]);
    assert.deepEqual(await look(START + 39 * MIN), [['HEAD 2', 'cars 7001 1'], ['over'], ['gulf: sale 7001: 0 new cars · 0 changed · 2 had their turn · 0 withdrawn · 0 to come', 'gulf: sale 7001 is over: no car is left in it']]);
    assert.deepEqual(await look(START + 40 * MIN), [[], [], []]);
    // Minutes later, what became of its cars: one is offered again. Its service refuses for a while, then tells that the other is not.
    const after = async (at: number) => {
      mock.timers.setTime(at);
      told = 0;
      await engine.afterGulf();
      return [site.since(), told, log.splice(0)];
    };
    site.offers = [row(2), row(8), row(9)];
    assert.deepEqual(await after(START + 43 * MIN), [[], 0, []]);
    assert.deepEqual(await after(START + 45 * MIN), [['cars all 1'], 1, ['gulf: of the cars of its last sales, 1 are offered again · 0 no longer are · 0 still are, days later']]);
    site.status = 503;
    assert.deepEqual(await after(START + 50 * MIN), [['cars all 1', 'cars all 1'], 0, ['error while reading Gulf Cars Auction: backend.gulfcarauction.com answered 503']]);
    site.status = 200;
    assert.deepEqual(await after(START + 51 * MIN), [[], 0, []], 'ten minutes later');
    assert.deepEqual(await after(START + 60 * MIN), [['cars all 1', 'HEAD 1', 'HEAD 3'], 1, ['gulf: of the cars of its last sales, 0 are offered again · 2 no longer are · 0 still are, days later']]);
    assert.deepEqual(await after(START + 70 * MIN), [[], 0, []]);
    holdsNoSecret(store);
  } finally {
    store.close();
    mock.timers.setTime(START - 24 * 60 * MIN);
  }
});

/** A store with one sale of these cars, announced since the day before. */
function shopOf(cars: GcCar[], startsAt = iso(START)) {
  const store = openStore(':memory:');
  store.keepGcSales([{ id: 7001, startsAt, branch: 'Al Sajaa, Sharjah', total: 30 }], iso(START - 24 * 60 * MIN));
  store.keepGcCars(7001, cars, iso(START - 24 * 60 * MIN));
  return store;
}

test('on the site: a car with its price, its place in the sale, what it is declared with, and what its house asks', () => {
  const store = shopOf([car(1, { odometer: '50,000 Mi' }), car(2, { primary_damage: 'Unknown', secondary_damage: 'Unknown', keys: '' }), car(3, { body_style: 'Motorcycle', make: 'YAMAHA', model: 'R1' })]);
  try {
    const kept = store.gcShownCars(iso(0));
    const index = indexListings([]);
    const [one, two, bike] = kept.map((c) => gcLotView(c, index, undefined, new Date(START - 60 * MIN)));
    assert.equal(bike, null, 'a motorbike is no car');
    assert.deepEqual(
      (({ id, house, title, make, model, year, km, specs, color, keys, price, bids, step, endsAt, yard, city, vat, photos, url, ref, conditions, declared }) => ({ id, house, title, make, model, year, km, specs, color, keys, price, bids, step, endsAt, yard, city, vat, photos, url, ref, conditions, declared }))(one!),
      {
        id: idOf(1),
        house: 'gc',
        title: '2019 Toyota Camry',
        make: 'Toyota',
        model: 'Camry',
        year: 2019,
        km: 80_467,
        specs: null,
        color: 'White',
        keys: 'Yes',
        price: 12_000,
        bids: 0,
        step: null,
        endsAt: iso(START),
        yard: 'Al Sajaa, Sharjah',
        city: 'sharjah',
        vat: true,
        photos: 2,
        url: `${GC_LIST}/TEST0000001`,
        ref: 'TEST0000001',
        conditions: ['To be Sold As Is Where Is', NO_FEE],
        declared: { damage: ['Front End'], state: ['Run & Drive'] },
      },
    );
    assert.deepEqual([one!.fees, one!.deposit], [GC_FEES, GC_DEPOSIT]);
    assert.deepEqual(one!.sale, { id: 7001, at: iso(START), endsAt: null, branch: 'Al Sajaa, Sharjah', run: 1, cars: 30, start: 12_000, prebid: null });
    assert.deepEqual([two!.keys, two!.declared], [null, { damage: [], state: ['Run & Drive'] }]);
    assert.match(gcPhotoName(one!.id, kept[0]!.photo!), /^gc-7100001-[0-9a-f]{10}\.jpg$/);
    assert.equal(gcPageOf('TEST0000001'), one!.url);
  } finally {
    store.close();
  }
});

test('its value and its costs: one whose meter reads in miles is worth an imported one; one whose damage the house does not know is counted as its others', () => {
  /** Eight cars of the same kind for sale, of some 50,000 km: as sure a value as there is. */
  const listings = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
    source: 'cars24' as const, id: `c${i}`, make: 'TOYOTA', model: 'CAMRY', year: 2019, variant: null, fuel: 'Petrol', km: 50_000 + i * 137, price: 50_000, priceBefore: null, specs: 'gcc' as const,
    city: 'Dubai', siteStatus: 'AVAILABLE', url: `https://example.com/c${i}`, image: null,
  }));
  const index = indexListings(listings, null, new Date(START));
  const miles = Math.round(50_000 / 1.609344).toLocaleString('en-US');
  const plain = (n: number, over: Record<string, unknown> = {}) => car(n, { primary_damage: 'Ready', secondary_damage: 'Ready', ...over });
  const known = Array.from({ length: TYPICAL_MIN }, (_, i) => car(100 + i));
  const store = shopOf([plain(1), plain(2, { odometer: `${miles} Mi` }), plain(3, { mileage_type: 'NOT ACTUAL' }), plain(4, { primary_damage: 'Unknown', secondary_damage: '' }), car(5), ...known]);
  try {
    const now = START - 60 * MIN;
    const book = withDamage(repairBookOf(new Map(), []), store, now);
    const [gcc, american, turned, untold, hit] = gcShownLots(store, index, book, now).map((c) => c.view);
    assert.deepEqual([gcc!.resale.value, gcc!.resale.conf, gcc!.flags], [50_000, 'high', []]);
    assert.ok(american!.resale.value! < 45_000 && american!.specs === null, 'said to be imported by nobody: valued as such, and not shown as such');
    assert.deepEqual([turned!.flags, turned!.resale.conf === 'high'], [['wrong_odometer'], false]);
    assert.deepEqual([hit!.flags, hit!.repairs?.basis, hit!.repairs?.unread], [['accident'], 'damage', undefined]);
    assert.deepEqual([untold!.repairs?.unread, untold!.repairs?.of, untold!.resale.conf], ['house', store.gcShownCars(iso(0)).length - 1, 'low']);
    assert.ok(untold!.repairs!.cost > (gcc!.repairs?.cost ?? 0) && untold!.repairs!.cost <= hit!.repairs!.cost, 'most of them were hit');
    // 5 % VAT, and no fee of its own.
    const { fees, vat, city, repairs } = gcc!;
    assert.deepEqual(costLines({ fees: fees!, vat: vat!, city, repairs: repairs?.cost ?? null }, 20_000).filter((c) => c.key !== 'transfer' && c.key !== 'transport').map((c) => [c.key, c.amount]), [['vat', 1000]]);
  } finally {
    store.close();
  }
});

test('on the site: a car whose turn is over leads to the list of its house; one withdrawn during the sale says so; one before it is left out', () => {
  const others = [21, 22, 23, 24, 25, 26, 27, 28, 29].map((n) => car(n, { item_number: 2 }));
  const store = shopOf([car(1), car(2), car(3), car(4), ...others]);
  const at = (now: number) => new Map(gcShownLots(store, indexListings([]), undefined, now).map(({ view }) => [view.id - 7_100_000, view]));
  try {
    store.keepGcCars(7001, [car(1), car(2), car(3), ...others], iso(START - 60 * MIN));
    assert.deepEqual([...at(START - 30 * MIN).keys()].filter((n) => n < 20), [1, 2, 3], 'the fourth was never for sale there');
    store.keepGcCars(7001, [car(2), ...others], iso(START + 5 * MIN), 1);
    const lots = at(START + 6 * MIN);
    assert.deepEqual([1, 2, 3].map((n) => [lots.get(n)!.sale!.done ?? null, lots.get(n)!.sale!.withdrawn ?? null, lots.get(n)!.url === GC_LIST]), [[iso(START + 5 * MIN), null, true], [null, null, false], [iso(START + 5 * MIN), true, true]]);
    // Its hall was seen: the moment it was, and not later. While the list still has it, its hall alone says that its turn is over.
    const inHall = (n: number, up: number, done: number | null) => ({ sale: 7001, car: idOf(n), run: n, up: iso(up), done: done && iso(done), bid: null, green: null, greenBid: null, lane: null });
    store.saveHallCars('gc', [inHall(1, START, null), inHall(2, START + 4 * MIN, START + 7 * MIN)] as never, iso(START + 7 * MIN));
    const seen = at(START + 8 * MIN);
    assert.deepEqual([seen.get(1)!.sale!.up, seen.get(1)!.sale!.done, seen.get(1)!.url], [iso(START), iso(START + 5 * MIN), GC_LIST], 'the server was away as its turn ended: its house tells it');
    assert.deepEqual([seen.get(2)!.sale!.done, seen.get(2)!.url], [iso(START + 7 * MIN), GC_LIST]);
    // A lot of another house keeps its link.
    assert.equal(gcLinked({ house: 'cp', url: 'https://example.com/1', ref: 'x', sale: { ...seen.get(2)!.sale! } }).url, 'https://example.com/1');
    // A month later, they are gone.
    assert.equal(at(START + 32 * 24 * 60 * MIN).size, 0);
  } finally {
    store.close();
  }
});

test('its sales to come, for the calendar of the site: those announced, whether their cars are known or not', () => {
  const store = openStore(':memory:');
  try {
    assert.equal(gcSalesOf(store, [], START), undefined, 'never read yet');
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: 'Al Sajaa, Sharjah', total: 30 }, { id: 7002, startsAt: iso(START + 3 * 24 * 60 * MIN), branch: null, total: 80 }], iso(START - 60 * MIN));
    store.keepGcCars(7001, [car(1), car(2), car(3)], iso(START - 60 * MIN));
    const now = START - 30 * MIN;
    const sales = gcSalesOf(store, gcShownLots(store, indexListings([]), undefined, now).map((c) => c.view), now)!;
    assert.deepEqual([sales.name, sales.at, sales.cars], ['Gulf Cars Auction', iso(START - 60 * MIN), 3]);
    assert.deepEqual(sales.sales.map((s) => [s.id, s.at, s.branch, s.cars, s.shown]), [[7001, iso(START), 'Al Sajaa, Sharjah', 30, 3], [7002, iso(START + 3 * 24 * 60 * MIN), null, 80, 0]]);
    // Taken off: it is not one any more.
    store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: 'Al Sajaa, Sharjah', total: 30 }], iso(START - 40 * MIN));
    assert.deepEqual(gcSalesOf(store, [], now)!.sales.map((s) => s.id), [7001]);
  } finally {
    store.close();
  }
});
