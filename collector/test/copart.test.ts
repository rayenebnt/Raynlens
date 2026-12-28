import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminFee, costsAt, maxBidFor, type CostBasis } from '../../prototype/src/lib/money.ts';
import { indexListings } from '../src/compare.ts';
import { CP_LIST, CP_MAX_CARS, cpCarOf, cpCarsOf, cpFeesOf, cpPageOf, cpSaleId, isTotalled, type CpCar } from '../src/copart.ts';
import { TOTAL_LOSS, totalLoss, type Repairs } from '../src/repairs.ts';
import type { ResaleListing } from '../src/resale.ts';
import { cpLotView, repairBookOf } from '../src/view.ts';

const NOW = Date.parse('2027-01-15T08:00:00.000Z');
/** A Monday sale, at 17:00 in the Emirates. */
const MON = '2027-01-18T13:00:00.000Z';

/** A car as the extension sends it from its own page: one an insurer gave up. */
const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  lot: 12345678,
  name: '2020 TOYOTA COROLLA',
  km: 80_000,
  category: 'M',
  note: 'INSURANCE FULL TITLE-DUBAI',
  body: 'SEDAN 4 DOOR',
  color: 'WHITE',
  keys: true,
  damage: ['FRONT END'],
  state: ['Run and Drive'],
  vat: true,
  bid: 9_000,
  at: MON,
  place: 'DUBAI INDUSTRIAL CITY - DUBAI',
  photos: 12,
  delivered: false,
  page: true,
  ...over,
});
const car = (over: Record<string, unknown> = {}) => cpCarOf(sent(over), NOW)!;
/** The same as its row in a list shows it. */
const row = (over: Record<string, unknown> = {}) =>
  car({ note: null, body: null, color: null, damage: ['Front End Damage'], vat: null, photos: 0, page: false, ...over });
/** One a bank or a court sells, on a Tuesday. */
const used = (over: Record<string, unknown> = {}) => car({ category: 'Q', note: 'COURT-BANK VEHICLE', damage: [], vat: false, ...over });

const listing = (i: number, over: Partial<ResaleListing> = {}): ResaleListing => ({
  source: 'cars24',
  id: `c${i}`,
  make: 'TOYOTA',
  model: 'COROLLA',
  year: 2020,
  variant: null,
  fuel: 'Petrol',
  // Each its own: the same meter twice is one car listed twice.
  km: 80_000 + i * 137,
  price: 50_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/c${i}`,
  image: null,
  ...over,
});
/** Eight Corollas of some 80,000 km at 50,000 AED: as sure a value as there is. */
const index = indexListings([1, 2, 3, 4, 5, 6, 7, 8].map((i) => listing(i)), null, new Date(NOW));
const book = repairBookOf(new Map(), []);
const view = (c: CpCar) => cpLotView(c, index, book, new Date(NOW))!;
const basisOf = (l: ReturnType<typeof view>): CostBasis => ({ fees: l.fees!, vat: l.vat!, city: l.city, repairs: l.repairs?.cost ?? null });

test('only the cars it sells in the Emirates, which their category tells', () => {
  assert.deepEqual([car()?.category, used()?.category], ['M', 'Q']);
  // The letters of Oman and Bahrain, and what is no letter of its lists.
  for (const category of ['N', 'O', 'R', 'S', 'T', 'm', '', 'SALVAGE VEHICLE', 1, null, undefined]) assert.equal(cpCarOf(sent({ category }), NOW), null, String(category));
  assert.deepEqual(cpCarsOf({ cars: [sent({ category: 'R' }), sent()] }, NOW)?.map((c) => c.lot), [12345678]);
});

test('what the extension sends is checked field by field', () => {
  assert.deepEqual(car(), {
    lot: 12345678,
    year: 2020,
    make: 'TOYOTA',
    model: 'COROLLA',
    km: 80_000,
    category: 'M',
    note: 'INSURANCE FULL TITLE-DUBAI',
    body: 'SEDAN 4 DOOR',
    color: 'WHITE',
    keys: true,
    damage: ['FRONT END'],
    state: ['Run and Drive'],
    vat: true,
    bid: 9_000,
    at: MON,
    place: 'DUBAI INDUSTRIAL CITY - DUBAI',
    photos: 12,
    delivered: false,
    page: true,
  });
  for (const bad of [null, 'text', [], {}, sent({ lot: '12345678' }), sent({ lot: 12 }), sent({ lot: 12345678.5 }), sent({ name: null }), sent({ name: '2020 TOYOTA' })])
    assert.equal(cpCarOf(bad, NOW), null, JSON.stringify(bad));
  const odd = car({ km: -5, bid: 1.5, keys: 'Yes', photos: 9_999, body: 'N/A', color: 'x'.repeat(31), vat: 1, delivered: 'yes', page: 1, state: 'Run and Drive' });
  assert.deepEqual([odd.km, odd.bid, odd.keys, odd.photos, odd.body, odd.color, odd.vat, odd.delivered, odd.page, odd.state], [null, null, null, 0, null, null, null, false, false, []]);
  // A meter its pages give as 0 or 1 was not read.
  assert.deepEqual([car({ km: 0 }).km, car({ km: 1 }).km, car({ km: 2 }).km], [null, null, 2]);
  assert.equal(car({ bid: 0 }).bid, 0, 'none yet');
});

test('its damage in the same words from its row and from its page; none, or not known', () => {
  assert.deepEqual(row().damage, ['Front End']);
  assert.deepEqual(car({ damage: ['ALL OVER', 'Water/Flood Damage'] }).damage, ['ALL OVER', 'Water/Flood']);
  assert.deepEqual(car({ damage: ['No Damage'] }).damage, []);
  assert.deepEqual(car({ damage: ['Not Damaged', 'Rear End Damages'] }).damage, ['Rear End']);
  assert.deepEqual(car({ damage: [] }).damage, []);
  assert.equal(car({ damage: undefined }).damage, null);
});

test('nothing private gets through, whatever field it comes in', () => {
  const SECRET = ['JTTEST12345678901', '1HGCM*******04352', '+971 50 000 0000', '0500000000', 'secret@example.com', 'https://example.com/me', 'Dubai plate A 12345'];
  for (const s of SECRET) {
    const c = cpCarOf(sent({ note: s, body: s, color: s, place: s, damage: [s, `Front End ${s}`], state: [s] }), NOW)!;
    assert.deepEqual([c.note, c.body, c.color, c.place, c.damage, c.state], [null, null, null, null, [], []], s);
    assert.equal(cpCarOf(sent({ name: `2020 TOYOTA COROLLA ${s}` }), NOW), null, s);
  }
  // Fields it does not know are not there at all.
  const extra = JSON.stringify(cpCarOf(sent({ vin: 'SECRET-VIN', buyer: 'SECRET-NAME', maxBid: 999_999 }), NOW));
  assert.doesNotMatch(extra, /SECRET|999999/);
});

test('when its sale starts, or nothing', () => {
  assert.equal(car({ at: '2027-01-18T17:00:00+04:00' }).at, MON);
  for (const at of ['2020-01-01T00:00:00.000Z', '2028-01-01T00:00:00.000Z', 'Monday', 5, null, undefined]) assert.equal(car({ at }).at, null, String(at));
  // One sale a day, by its day in Dubai.
  assert.deepEqual([cpSaleId(MON), cpSaleId('2027-01-18T19:59:00.000Z'), cpSaleId('2027-01-18T20:00:00.000Z')], [20270118, 20270118, 20270119]);
});

test('the cars of a request', () => {
  assert.deepEqual(cpCarsOf({ cars: [sent(), { lot: 'x' }, sent({ lot: 70000001 }), sent({ bid: 12_000 })] }, NOW)?.map((c) => [c.lot, c.bid]), [
    [12345678, 12_000],
    [70000001, 9_000],
  ]);
  for (const bad of [null, [], {}, { cars: [] }, { cars: 'x' }, { cars: Array.from({ length: CP_MAX_CARS + 1 }, () => sent()) }]) assert.equal(cpCarsOf(bad, NOW), null);
  assert.deepEqual(cpCarsOf({ cars: [{}] }, NOW), [], 'a request, without a car');
});

test('what it charges its buyers, as its fees page gives it, VAT included', () => {
  const all = (price: number) => adminFee(cpFeesOf(car()), price) * 1.05;
  // By price: the fee of a member who buys few cars and pays by bank transfer, with that of a bid placed online.
  for (const [price, fee, online] of [
    [500, 240.35, 70], [1_000, 303.6, 85], [1_499, 303.6, 85], [1_500, 344.99, 85], [4_999, 469.2, 85], [5_000, 634.79, 85], [9_999, 786.6, 85],
    [10_000, 977.5, 150], [29_999, 1_725, 150], [30_000, 1_983.75, 195], [49_999, 2_242.5, 195],
  ] as const) assert.ok(Math.abs(all(price) - fee - online) < 0.02, `${price}: ${all(price)}`);
  // From 50,000 AED, a share of the price, VAT on top.
  for (const price of [50_000, 60_000, 200_000]) assert.ok(Math.abs(all(price) - price * 0.0583 * 1.05 - 250) < 1, `${price}: ${all(price)}`);
  // Out of the yard, and the papers of a car that comes with a full title.
  assert.deepEqual([cpFeesOf(car()).loading, cpFeesOf(car()).possession], [350, 210]);
  // A court's car has none; a list does not say, and those of the cars insurers gave up are counted.
  assert.deepEqual([cpFeesOf(used()).possession, cpFeesOf(row({ category: 'Q' })).possession, cpFeesOf(row()).possession], [null, null, 210]);
  // The page is what says that a car comes without them.
  assert.equal(cpFeesOf(car({ note: null })).possession, null);
  // So its row in a list leads to the bid of its own page.
  const best = (c: CpCar) => maxBidFor(basisOf(view(c)), 50_000, 500);
  assert.deepEqual([best(row()), best(row({ category: 'Q', damage: [] }))], [best(car()), best(used({ vat: true }))]);
});

test('a used car: valued and priced as at the other houses', () => {
  const l = view(used());
  assert.deepEqual([l.house, l.id, l.title, l.km, l.city, l.price, l.endsAt, l.url], ['cp', 12345678, '2020 Toyota Corolla', 80_000, 'dubai', 9_000, MON, cpPageOf(12345678)]);
  assert.deepEqual([l.flags, l.defects, l.vat, l.keys, l.deposit, l.report], [[], [], false, 'Yes', null, null]);
  assert.equal(l.repairs, null, 'nothing declared, and no inspected car to tell what one of its age needs');
  assert.deepEqual([l.resale.value, l.resale.conf, l.resale.notes?.includes('totalled')], [50_000, 'high', false]);
  assert.deepEqual(l.sale, { id: 20270118, at: MON, endsAt: null, branch: l.yard, run: null, cars: null, start: null, prebid: 9_000 });
  assert.deepEqual(l.declared, { damage: [], state: ['Run and Drive'] });
  // The bid to make keeps a tenth of what the car costs in all.
  const max = maxBidFor(basisOf(l), 50_000, 500);
  const costs = costsAt(basisOf(l), max);
  assert.ok(50_000 - max - costs >= 0.1 * (max + costs) && max > 40_000 && max < 45_000, `${max} ${costs}`);
  assert.deepEqual([view(used({ bid: 0 })).price, view(used({ bid: 0 })).sale?.prebid, view(used({ bid: null })).price], [null, null, null], 'no bid yet');
  // Its hour not known: said so, and never shown.
  assert.deepEqual([view(used({ at: null })).sale?.id, view(used({ at: null })).sale?.undated], [0, true]);
  // VAT, when its page was not read: counted.
  assert.deepEqual([view(row()).vat, view(row()).detailsAt], [true, null]);
  assert.ok(view(used({ delivered: true })).conditions.some((c) => /company recovery/i.test(c)));
});

test('a car sold as a total loss: half of its value goes into its repairs, and nothing of it is sure', () => {
  assert.deepEqual([isTotalled(car()), isTotalled(row()), isTotalled(used()), isTotalled(car({ note: 'COURT-BANK VEHICLE' }))], [true, true, false, false]);
  const l = view(car());
  assert.deepEqual([l.flags, l.resale.value, l.resale.conf], [['totalled'], 50_000, 'low']);
  assert.ok(l.resale.notes?.includes('totalled'));
  assert.deepEqual([l.repairs?.cost, l.repairs?.low, l.repairs?.totalled, l.repairs?.basis, l.repairs?.other], [25_000, 25_000, 'half', 'damage', undefined]);
  assert.ok(l.repairs!.lines.some((x) => x.op === 'headlight'), 'what its front end takes is still said');
  // With no damage declared, or none known, the same.
  assert.deepEqual([view(car({ damage: [] })).repairs?.cost, view(car({ damage: null })).repairs?.cost], [25_000, 25_000]);
  const max = maxBidFor(basisOf(l), 50_000, 500);
  assert.ok(max > 10_000 && max < 20_000, `${max}`);
  // The same car sold by a bank among them is repaired for what shows.
  const bank = view(car({ note: 'COURT-BANK VEHICLE' }));
  assert.deepEqual([bank.flags, bank.repairs?.totalled], [['accident'], undefined]);
  assert.ok(bank.repairs!.cost < 25_000);
});

test('the repairs of a total loss: never less than its declared damage takes', () => {
  const declared: Repairs = {
    basis: 'damage', class: 'A', inspectedAt: null, cost: 6_000, low: 4_000, high: 9_000, other: { cost: 1_000, low: 500, high: 2_000 },
    lines: [], noted: [], risks: [],
  };
  assert.equal(TOTAL_LOSS, 0.5);
  const half = totalLoss(declared, 40_000)!;
  assert.deepEqual([half.cost, half.low, half.high, half.totalled, 'other' in half], [20_000, 20_000, 20_000, 'half', false]);
  const least = totalLoss(declared, 10_000)!;
  assert.deepEqual([least.cost, least.low, least.high, least.totalled, 'other' in least], [7_000, 4_500, 11_000, 'least', false]);
  assert.equal(totalLoss(declared, null)?.totalled, 'least', 'a car without a value');
  assert.equal(totalLoss({ ...declared, cost: 0, low: 0, high: 0, other: undefined }, null), null, 'nothing says what it takes');
  assert.equal(declared.other?.cost, 1_000, 'left as it was');
});

test('a car hit all over is priced; damage no price covers, and a car sold for its parts: no value', () => {
  const all = view(car({ damage: ['ALL OVER'] }));
  assert.deepEqual([all.defects, all.resale.value, all.flags, all.repairs?.totalled], [[], 50_000, ['totalled'], 'half']);
  // The same of a used car: its value is no firm one either, and at least half of it goes into its repairs.
  const used_ = view(used({ damage: ['ALL OVER'] }));
  assert.deepEqual([used_.flags, used_.resale.conf, used_.resale.notes?.includes('wreck'), used_.repairs?.totalled], [['accident', 'wreck'], 'low', true, 'half']);
  const burnt = view(car({ damage: ['BURN'], state: ['NO START'] }));
  assert.deepEqual([burnt.defects, burnt.resale.value, burnt.resale.none, burnt.flags], [['BURN'], null, 'not_comparable', []]);
  assert.deepEqual([burnt.repairs?.cost, burnt.repairs?.lines, burnt.repairs?.risks, burnt.repairs?.totalled], [0, [], ['no_start'], undefined], 'nothing counted, and what is known said');
  for (const note of ['SCRAP', 'EXPORT ONLY', 'PARTS ONLY', 'NO TITLE']) {
    const l = view(car({ note }));
    assert.deepEqual([l.flags, l.resale.value, l.resale.none, l.repairs?.totalled], [['salvage'], null, 'not_comparable', undefined], note);
  }
});

test('what is no car gets no view', () => {
  assert.equal(cpLotView(car({ name: '2019 YAMAHA R1', body: 'MOTORCYCLE' }), index, book, new Date(NOW)), null);
  assert.match(CP_LIST, /^https:\/\/www\.copartmea\.com\//);
});
