// What became of the cars that went through an auction, and the ones shown beside a car like them (../src/recent.ts, ../src/view.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AqCar } from '../src/alqaryah.ts';
import type { MhCar, MhSale } from '../src/marhaba.ts';
import { backForSale, hallResults, indexRecent, pastSales, resultOf, type LotToMatch } from '../src/recent.ts';
import type { AqKept, GcKept, HallCar, LotRow, MhRun, MhShownCar, Store } from '../src/store.ts';
import { mhAtSales } from '../src/view.ts';

const HOUR = 3_600_000;
const START = '2026-12-18T14:45:00.000Z';
const END = '2026-12-18T22:00:00.000Z';
/** So many hours after the start of the sale. */
const at = (hours: number) => new Date(Date.parse(START) + hours * HOUR).toISOString();
const on = (hours: number) => new Date(at(hours));

const row = (id: number, o: Partial<LotRow> = {}): LotRow => ({
  id,
  status: 'closed',
  title: 'NISSAN PATROL',
  year: 2019,
  make: 'NISSAN',
  model: 'PATROL',
  trim: null,
  vin: null,
  odometer_km: 120_000 + id,
  specs: 'gcc',
  flags: '[]',
  price: 95_000,
  bids: 7,
  min_increment: 500,
  ends_at: START,
  approved: null,
  url: `https://example.com/${id}`,
  image: `https://example.com/media/made${id}/t_,w_750/images.jpg?eTag=${id}`,
  detail: null,
  first_seen_at: at(-72),
  last_seen_at: at(-0.05),
  changed_at: START,
  detail_at: null,
  last_bid_at: null,
  closed_at: at(0.05),
  final_price: 95_000,
  ...o,
});
const patrol = (o: Partial<LotToMatch> = {}): LotToMatch => ({ id: 999, house: 'ea', make: 'NISSAN', model: 'PATROL', year: 2019, km: 110_000, specs: 'gcc', comparable: true, ...o });

test("an Emirates Auction car for sale again, under another number and with the same picture, was not sold", () => {
  const image = 'https://example.com/media/made1/t_,w_300/images.jpg?eTag=other';
  const closed = [row(1), row(2), row(3, { ends_at: null })];
  assert.deepEqual([...backForSale(closed, [row(51, { status: 'open', image, first_seen_at: at(28) })])], [1]);
  assert.deepEqual([...backForSale(closed, [row(51, { status: 'open', image, first_seen_at: at(-1) })])], [], 'two lots of one car at once');
  assert.deepEqual([...backForSale(closed, [row(51, { status: 'open', image, first_seen_at: at(28), year: 2020 })])], [], 'another car on the picture');
  assert.deepEqual([...backForSale([...closed, row(4, { image: null })], [row(52, { status: 'open', image: null, first_seen_at: at(28) })])], [], 'no picture');
  // It came back and closed again since.
  assert.deepEqual([...backForSale([...closed, row(51, { image, first_seen_at: at(28), ends_at: at(200) })], [])], [1]);

  const is = (hours: number, o: Partial<LotRow> = {}, again = false) => resultOf(row(1, o), on(hours), again)?.is;
  assert.deepEqual([is(1), is(47), is(48), is(29, {}, true), is(200, {}, true)], ['waiting', 'waiting', 'likely', 'unsold', 'unsold']);
  assert.equal(is(1, { bids: 0 }), 'unsold');
  // Its page asks for no approval: the highest bid wins. Cut down since, it no longer says so.
  const detail = (d: object) => JSON.stringify({ bodyType: 'SUV', notes: [], options: [], defects: [], conditions: [], photos: [], ...d });
  assert.equal(is(1, { detail: detail({ conditions: ['To be Sold As Is Where Is'] }) }), 'sold');
  assert.equal(is(1, { detail: detail({ conditions: ["Conditional on provider's approval"] }) }), 'waiting');
  assert.deepEqual([is(1, { detail: detail({ light: true }) }), is(60, { detail: detail({ light: true }) })], ['waiting', 'likely']);
});

test('beside a car: each car once at its latest result, its own passage apart, those of its kind first', () => {
  const now = on(300);
  const picture = 'https://example.com/media/made1/t_/images.jpg';
  const closed = [
    // One car, closed twice under two numbers.
    row(1, { odometer_km: 115_300, final_price: 80_000 }),
    row(51, { image: picture, odometer_km: 115_300, final_price: 88_000, first_seen_at: at(28), ends_at: at(200), last_seen_at: at(199.95), closed_at: at(200.05) }),
    row(2, { odometer_km: 104_000, final_price: 91_000 }),
    row(3, { odometer_km: 104_000, final_price: 92_000 }),
    row(4, { bids: 0, price: 1_000, final_price: null, odometer_km: 130_500 }),
    // Other years and mileages.
    row(5, { year: 2017, odometer_km: 190_100, final_price: 60_000 }),
    row(6, { year: 2016, odometer_km: 111_100, final_price: 50_000, specs: 'imported' }),
    row(7, { year: 2013, odometer_km: 111_200, final_price: 40_000 }),
  ];
  const index = indexRecent(closed, [], now);
  const r = pastSales(patrol(), index, now);
  assert.deepEqual(r?.same.map((x) => [x.id, x.price, x.is]), [[51, 88_000, 'likely'], [2, 91_000, 'likely'], [3, 92_000, 'likely'], [4, null, 'unsold']]);
  assert.deepEqual([r?.all, r?.sold, r?.unsold, r?.low, r?.high], [4, 3, 1, 88_000, 92_000], 'the mileage in round thousands is shared by two cars');
  assert.equal(r?.same[3]?.start, 1_000);
  assert.deepEqual(r?.near.map((x) => x.id), [5], 'one more to make up five: of its specs first, five years apart at most');
  assert.equal(r && 'own' in r, false);

  // The lot is that car, back once more: by its picture, or by its mileage at another house.
  for (const lot of [patrol({ km: null, pic: 'made1' }), patrol({ house: 'mh', make: 'Nissan', model: 'Patrol', km: 115_300, specs: null })]) {
    const own = pastSales(lot, index, now);
    assert.deepEqual([own?.own?.id, own?.own?.price, own?.own?.is], [51, 88_000, 'likely']);
    assert.equal([...(own?.same ?? []), ...(own?.near ?? [])].some((x) => x.id === 51 || x.id === 1), false, 'and not one like it');
  }
  assert.equal(pastSales(patrol({ km: 104_000 }), index, now)?.own, undefined, 'a mileage in round thousands says nothing');
  // A lot without a resale value: the cars its usual price rests on come first.
  const near = pastSales(patrol({ year: 2015, km: 60_000, short: true, specs: 'imported' }), indexRecent([...closed, row(8, { year: 2014, odometer_km: 160_700, final_price: 45_000, specs: 'imported' }), row(9, { year: 2015, odometer_km: 140_100, specs: 'us', bids: 0, price: 500 })], [], now), now);
  assert.deepEqual(near?.near.slice(0, 3).map((x) => x.id), [6, 8, 9], 'the bids it rests on, then a closer car that nobody bid on');
});

// ---------------------------------------------------------------- the halls

const mhCar = (id: number, o: Partial<MhShownCar> = {}): MhShownCar => ({
  id,
  permalink: `2020-nissan-altima-${id}`,
  url: `https://example.com/2020-nissan-altima-${id}`,
  lot: null,
  saleId: 1874,
  saleDay: '2026-12-18',
  saleTime: '18:45',
  year: 2020,
  make: 'NISSAN',
  model: 'ALTIMA',
  engine: null,
  gearbox: null,
  fuel: null,
  drive: null,
  body: 'Sedan',
  cylinders: null,
  color: null,
  interior: null,
  odometer: 50_000 + id,
  unit: 'mi',
  spec: 'AMERICAN',
  damage: ['Front End'],
  tags: ['RUN & DRIVE'],
  keys: true,
  testDrive: null,
  warranty: null,
  startBid: 4_000,
  step: 500,
  prebid: null,
  buyerFee: false,
  status: 'Listed-Ready',
  sold: false,
  type: 1,
  photos: [],
  readAt: at(-10),
  goneAt: null,
  leftAt: null,
  listedAt: at(-1),
  ...o,
} satisfies MhCar & Omit<MhShownCar, keyof MhCar>);
const mhSale = (o: Partial<MhSale> = {}): ReturnType<Store['mhSales']>[number] => ({ id: 1874, startsAt: START, endsAt: END, branch: null, total: 40, runs: {}, readAt: at(-10), runList: null, runRows: [], ...o });
const turn = (car: number, o: Partial<HallCar> = {}): HallCar => ({ sale: 1874, car, run: null, up: at(1), done: at(1.02), bid: null, green: null, greenBid: null, lane: null, ...o });
const aqCar = (lot: number, o: Partial<AqKept> = {}): AqKept => ({
  lot,
  year: 2020,
  make: 'NISSAN',
  model: 'ALTIMA',
  odometer: 60_000 + (lot % 1000),
  unit: 'mi',
  fuel: null,
  body: 'Sedan',
  gearbox: null,
  color: null,
  keys: null,
  damage: null,
  state: [],
  start: 9_000,
  prebid: null,
  sale: { at: START, place: null, own: true } as AqCar['sale'],
  run: null,
  lane: null,
  photos: 0,
  photo: null,
  url: null,
  pageAt: null,
  ...o,
});
/** A store of those cars, and of what was seen of them. */
const storeOf = (o: { mh?: MhShownCar[]; aq?: AqKept[]; gc?: GcKept[]; seen?: HallCar[]; aqSeen?: HallCar[]; gcSeen?: HallCar[]; runs?: [number, MhRun[]][]; aqRuns?: [number, { at: string; start: number | null }[]][]; sales?: ReturnType<typeof mhSale>[] }) => ({
  mhShownCars: () => o.mh ?? [],
  mhSales: () => o.sales ?? [mhSale()],
  mhRuns: () => new Map(o.runs ?? []),
  aqShownCars: () => o.aq ?? [],
  aqRuns: () => new Map(o.aqRuns ?? []),
  gcShownCars: () => o.gc ?? [],
  hallCars: (house: string) => (house === 'mh' ? o.seen : house === 'gc' ? o.gcSeen : o.aqSeen) ?? [],
  hallEnds: () => new Map<number, string>(),
});

test("Marhaba's lists after a turn: the cars sold leave them, the others are kept, a whole sale taken off says nothing", () => {
  const seen = [turn(1), turn(2), turn(3), turn(4, { done: null })];
  const after = (hours: number, mh: MhShownCar[]) => mhAtSales(storeOf({ mh, seen }), Date.parse(at(hours)), 30).cars.map((c) => [c.car.id, c.after]);
  // Its own turn is over, the sale goes on: the reading that no longer shows it says so at once. One still to come tells nothing.
  const left = [mhCar(1, { leftAt: at(2) }), mhCar(2), mhCar(4, { leftAt: at(2) })];
  assert.deepEqual(after(3, left), [[1, { left: at(2) }], [2, {}], [4, {}]]);
  assert.deepEqual(after(40, left)[2], [4, { left: at(2) }], 'and once the sale is over, for every car of it');
  // Four days after its turn, the lists still show it.
  assert.deepEqual(after(100, [mhCar(1, { listedAt: at(97.1) }), mhCar(2, { listedAt: at(96.9) }), mhCar(3, { listedAt: at(98), leftAt: at(99) })]), [[1, { kept: true }], [2, {}], [3, { kept: true }]]);
  // More than half of the sale gone at one reading; and as many, a few at a time.
  const all = (when: (n: number) => string) => Array.from({ length: 21 }, (_, n) => mhCar(n + 1, { leftAt: when(n) }));
  assert.deepEqual(after(40, all(() => at(20))).map(([, x]) => x), Array.from({ length: 21 }, () => ({})));
  assert.equal(after(40, all((n) => at(20 + (n % 3)))).filter(([, x]) => 'left' in (x as object)).length, 21);
  // A car gone before its sale was withdrawn; so is one of a sale held in Oman left out.
  assert.deepEqual(after(3, [mhCar(1, { goneAt: at(-2) })]), []);
  assert.deepEqual(mhAtSales(storeOf({ mh: [mhCar(1)], sales: [mhSale({ abroad: true })] }), Date.parse(at(3)), 30).cars, []);
});

test('the cars seen in the halls, each at the last turn whose bids were seen, sold or not', () => {
  const sales = [mhSale(), mhSale({ id: 1877, startsAt: at(96), endsAt: at(100) })];
  const later = { saleId: 1877, saleDay: '2026-12-22' };
  const store = storeOf({
    sales,
    mh: [
      mhCar(1), // green
      mhCar(2, { leftAt: at(3) }), // no light, then off the lists
      mhCar(3), // no light, still there
      mhCar(4), // nobody bid
      mhCar(5, later), // back in a later sale
      mhCar(6), // nobody was in the hall
      mhCar(7, { damage: ['Burn'] }), // no running car
      mhCar(8, { ...later, startBid: 9_000 }), // back, and passed once more, its bids not seen
      mhCar(9, later), // sold, then back in a later sale
      mhCar(10, later), // the same, but nothing was seen of its bids beyond its starting price
    ],
    runs: [
      [5, [{ saleDay: '2026-12-18', saleId: 1874, startBid: 4_000, prebid: null }, { saleDay: '2026-12-22', saleId: 1877, startBid: 9_000, prebid: null }]],
      [8, [{ saleDay: '2026-12-18', saleId: 1874, startBid: 4_000, prebid: null }, { saleDay: '2026-12-22', saleId: 1877, startBid: 9_000, prebid: null }]],
      ...[9, 10].map((id): [number, MhRun[]] => [id, [{ saleDay: '2026-12-18', saleId: 1874, startBid: 4_000, prebid: null, sold: true }, { saleDay: '2026-12-22', saleId: 1877, startBid: 9_000, prebid: null }]]),
    ],
    seen: [
      turn(1, { bid: 12_000, green: true, greenBid: 9_500 }),
      turn(2, { bid: 13_000, green: false }),
      turn(3, { bid: 14_000, green: false }),
      turn(4, { bid: 4_000, green: false }),
      turn(5, { bid: 8_500, green: false }),
      turn(6),
      turn(7, { bid: 9_000, green: true }),
      turn(8, { bid: 15_000, green: false }),
      { ...turn(8), sale: 1877, up: at(97), done: at(97.02) },
      turn(9, { bid: 16_000, green: false }),
      turn(10, { bid: 4_000, green: false }),
    ],
    aq: [
      aqCar(900_001), aqCar(900_002), aqCar(900_003), aqCar(900_004),
      aqCar(900_005, { sale: { at: at(200), place: null, own: true } as AqCar['sale'], start: 11_000 }),
    ],
    aqRuns: [[900_005, [{ at: START, start: 9_000 }, { at: at(200), start: 11_000 }]]],
    aqSeen: [
      { ...turn(900_001, { bid: 12_000, green: true }), sale: 20_261_218 },
      { ...turn(900_002, { bid: 13_000, green: false }), sale: 20_261_218 },
      { ...turn(900_003, { bid: 9_000, green: false }), sale: 20_261_218 },
      { ...turn(900_004, { bid: 14_000 }), sale: 20_261_218 },
      { ...turn(900_005, { bid: 14_500, green: false }), sale: 20_261_218 },
    ],
  });
  const results = (hours: number) => hallResults(store, on(hours)).map(({ r }) => [`${r.house}-${r.id}`, r.price, r.start, r.is]);
  assert.deepEqual(results(98), [
    ['mh-1', 12_000, undefined, 'sold'],
    ['mh-2', 13_000, undefined, 'likely'],
    ['mh-3', 14_000, undefined, 'waiting'],
    ['mh-4', null, 4_000, 'unsold'],
    ['mh-5', 8_500, undefined, 'unsold'],
    ['mh-8', 15_000, undefined, 'unsold'],
    ['mh-9', 16_000, undefined, 'sold'],
    ['aq-900001', 12_000, undefined, 'sold'],
    ['aq-900002', 13_000, undefined, 'unlikely'],
    ['aq-900003', null, 9_000, 'unlikely'],
    ['aq-900004', 14_000, undefined, undefined],
    ['aq-900005', 14_500, undefined, 'unsold'],
  ]);
  assert.equal(results(130)[2]?.[3], undefined, 'five days later, with no reading of the lists since: nothing tells');
  // On the block still: its turn is not over.
  assert.deepEqual(hallResults(storeOf({ mh: [mhCar(1)], seen: [turn(1, { bid: 12_000, green: true, done: null })] }), on(1.01)), []);
  const [first] = hallResults(store, on(98));
  assert.deepEqual(first, { r: { house: 'mh', id: 1, year: 2020, km: Math.round(50_001 * 1.609344), specs: 'us', accident: true, price: 12_000, bids: 0, at: START, is: 'sold' }, make: 'Nissan', model: 'Altima' });

  // Beside a car like them, in the words the other sites use for its model.
  const now = on(98);
  const index = indexRecent([], [], now, { halls: hallResults(store, now) });
  assert.equal(index.totals.results, 12);
  const r = pastSales(patrol({ house: 'mh', make: 'Nissan', model: 'Altima', year: 2020, km: 80_000, specs: 'us', accident: true }), index, now);
  assert.deepEqual([r?.all, r?.sold, r?.unsold, r?.low, r?.high, r?.same.length], [7, 3, 3, 12_000, 16_000, 5]);
  assert.equal(pastSales(patrol({ id: 1, house: 'mh', make: 'Nissan', model: 'Altima', year: 2020, km: 80_450, specs: 'us', accident: true }), index, now)?.all, 6, 'not the car itself');
});

/** A car of Gulf Cars Auction, whose turn in the hall is over. */
const gcCar = (n: number, o: Partial<GcKept> = {}): GcKept => ({
  id: 7_100_000 + n,
  lot: `TEST${String(n).padStart(7, '0')}`,
  year: 2020,
  make: 'NISSAN',
  model: 'ALTIMA',
  odometer: 60_000 + n,
  unit: 'km',
  wrong: false,
  body: 'Sedan',
  color: null,
  fuel: null,
  gearbox: null,
  keys: true,
  damage: ['Front End'],
  state: ['Run & Drive'],
  run: n,
  start: 9_000,
  photo: null,
  photos: 0,
  sale: { id: 7001, startsAt: START, branch: null, total: 40, off: false } as GcKept['sale'],
  before: [],
  changedAt: at(-10),
  goneAt: at(1.05),
  withdrawn: false,
  listedAt: null,
  leftAt: null,
  ...o,
});

test('the cars of Gulf Cars Auction somebody saw in its room are results too: sold there, or as its list tells after the sale; the others say nothing', () => {
  const seen = (n: number, o: Partial<HallCar> = {}, sale = 7001) => ({ ...turn(7_100_000 + n, { green: false, ...o }), sale });
  const store = storeOf({
    gc: [
      gcCar(1), // the room said it was sold
      gcCar(2), // no word of a sale, and it is no longer offered since
      gcCar(3, { listedAt: at(3) }), // offered again
      gcCar(4), // nobody bid, though its light was green from the start
      gcCar(5), // nobody was in the room
      gcCar(6, { goneAt: null }), // still to come
      gcCar(7, { withdrawn: true }),
      gcCar(8, { sale: { id: 7002, startsAt: at(72), branch: null, total: 40, off: false } as GcKept['sale'], goneAt: null, start: 8_000, before: [{ sale: 7001, at: START, start: 9_000 }] }), // back in a later sale
      gcCar(9, { damage: ['Burn'] }), // no running car
    ].map((c) => (c.id === 7_100_002 ? { ...c, leftAt: at(6) } : c)),
    gcSeen: [
      seen(1, { bid: 12_000, green: true, greenBid: 12_000 }),
      seen(2, { bid: 13_000 }),
      seen(3, { bid: 14_000 }),
      seen(4, { green: true }),
      seen(5, { green: null }),
      seen(6, { bid: 9_500, done: null }),
      seen(7),
      seen(8, { bid: 8_500 }),
      seen(9, { bid: 9_000, green: true }),
    ],
  });
  const results = hallResults(store, on(24)).map(({ r }) => [`${r.house}-${r.id - 7_100_000}`, r.price, r.start, r.is]);
  assert.deepEqual(results, [
    ['gc-1', 12_000, undefined, 'sold'],
    ['gc-2', 13_000, undefined, 'likely'],
    ['gc-3', 14_000, undefined, 'unlikely'],
    ['gc-4', null, 9_000, 'unsold'],
    ['gc-8', 8_500, undefined, 'unsold'],
  ]);
  // Beside a car like them.
  const index = indexRecent([], [], on(24), { halls: hallResults(store, on(24)) });
  const r = pastSales(patrol({ id: 7_100_020, house: 'gc', make: 'Nissan', model: 'Altima', year: 2020, km: 61_500, specs: null, accident: true }), index, on(24));
  assert.deepEqual([r?.all, r?.sold, r?.unsold, r?.low, r?.high], [5, 2, 3, 12_000, 13_000]);
});
