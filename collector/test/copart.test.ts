import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { adminFee, costsAt, maxBidFor, type CostBasis } from '../../prototype/src/lib/money.ts';
import { indexListings } from '../src/compare.ts';
import {
  CP_LIST, CP_MAX_CARS, cpCalendarOf, cpCarOf, cpCarsOf, cpDated, cpFeesOf, cpNotHeld, cpOverAt, cpPageOf, cpSaid, cpSaleId, cpSeenAgain, isTotalled,
  type CpCalendar, type CpCar, type CpKnownDay,
} from '../src/copart.ts';
import { TOTAL_LOSS, totalLoss, TYPICAL_MIN, type Repairs } from '../src/repairs.ts';
import type { ResaleListing } from '../src/resale.ts';
import { openStore } from '../src/store.ts';
import { CP_AFTER_DAYS, cpLotView, cpSalesAt, cpSalesOf, cpShownLots, plOwnLot, repairBookOf, withDamage } from '../src/view.ts';

const NOW = Date.parse('2027-01-15T08:00:00.000Z');
/** A Monday sale, at 17:00 in the Emirates; the Tuesday's, at 19:00; and the Monday after. */
const MON = '2027-01-18T13:00:00.000Z';
const TUE = '2027-01-19T15:00:00.000Z';
const NEXT = '2027-01-25T13:00:00.000Z';
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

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
  run: null,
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
    run: null,
    lane: null,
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
  // Its place in the order of the sale: 0 until Copart sets it.
  assert.deepEqual([1, 12, 0, '12', 1.5, 9_999, undefined].map((run) => car({ run }).run), [1, 12, null, null, null, null, null]);
});

test('the page of a live sale names its lane, and gives no date', () => {
  assert.deepEqual(['lane-a', 'lane-e', 'Lane C', 'c', 'lane-abc', '', 5, null, undefined].map((lane) => car({ lane }).lane), ['a', 'e', 'c', null, null, null, null, null, null]);
  const live = cpCarOf(sent({ live: true, lane: 'lane-c', run: 12, bid: 2_000 }), NOW)!;
  assert.deepEqual([live.live, live.at, live.lane, live.run, live.bid], [true, null, 'c', 12, 2_000], 'whatever date comes with it');
  assert.deepEqual([cpCarOf(sent({ live: 'yes' }), NOW)!.live, car({ live: 1 }).at], [undefined, MON]);
  // It is in the sale under way, unless the site has it in one lately begun or to come. Its mark goes no further.
  const at = (known: string | null, now: number) => cpDated(live, TUE, known, now).at;
  const later = Date.parse(TUE) + HOUR;
  assert.deepEqual([at(null, later), at(MON, later), at(NEXT, later)], [TUE, null, null]);
  assert.equal(at('2027-01-11T13:00:00.000Z', later), TUE, 'the one of the week before is over');
  assert.equal('live' in cpDated(live, TUE, null, later), false);
  assert.deepEqual(cpDated(car() as CpCar, TUE, null, later), car(), 'read elsewhere, it keeps its own');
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
  assert.deepEqual([cpSaleId(MON), cpSaleId('2027-01-18T19:59:00.000Z'), cpSaleId('2027-01-18T20:00:00.000Z')], [202701180, 202701180, 202701190]);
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
  assert.deepEqual(l.sale, { id: 202701180, at: MON, endsAt: null, branch: null, run: null, cars: null, start: null, prebid: 9_000 });
  assert.deepEqual([l.yard, view(used({ run: 12 })).sale?.run], ['Dubai Industrial City - Dubai', 12], 'the yard is its own: the others of the sale may stand elsewhere');
  const kizad = view(car({ place: 'KIZAD - ABU DHABI' }));
  assert.deepEqual([kizad.yard, kizad.city], ['Kizad - Abu Dhabi', 'abudhabi']);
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

test('a name it cuts is given whole, and the car valued as the one it is', () => {
  const ads = (make: string, model: string, price: number) => [1, 2, 3, 4, 5, 6].map((i) => listing(i, { id: `${model}${i}`, make, model, year: 2021, price: price + i * 100 }));
  const market = indexListings(
    [
      ...ads('TOYOTA', 'LAND CRUISER', 200_000),
      ...ads('MITSUBISHI', 'PAJERO', 60_000),
      ...ads('MITSUBISHI', 'MONTERO SPORT', 40_000),
      ...ads('LAND ROVER', 'RANGE ROVER', 300_000),
      ...ads('LAND ROVER', 'RANGE ROVER SPORT', 150_000),
      ...ads('TESLA', 'MODEL Y', 100_000),
    ],
    null,
    new Date(NOW),
  );
  const its = (name: string) => {
    const { make, model, title, resale } = cpLotView(used({ name }), market, book, new Date(NOW))!;
    return [make, model, title, resale.value && Math.round(resale.value / 10_000)];
  };
  // Ten signs of the model, and no more.
  assert.deepEqual(its('2021 TOYOTA LAND CRUIS'), ['Toyota', 'Land Cruiser', '2021 Toyota Land Cruiser', 20]);
  assert.deepEqual(its('2021 MITSUBISHI PAJERO'), ['Mitsubishi', 'Pajero', '2021 Mitsubishi Pajero', 6]);
  for (const name of ['2021 MITSUBISHI MONTERO SP', '2021 MITSUBISHI PAJERO SPO']) assert.equal(its(name)[3], 4, `${name}: the Montero Sport is no Pajero`);
  // Four letters of some makes, and the model that says the make again.
  assert.deepEqual(its('2021 TESL MODEL Y'), ['Tesla', 'Model Y', '2021 Tesla Model Y', 10]);
  assert.deepEqual(its('2021 RANG SPORT').slice(3), [15]);
  assert.deepEqual(
    ['2021 HNGQ H5', '2021 GREA WINGLE', '2021 rabd rabdan one', '2021 JEEP GRAND CHER', '2021 FORD EXPEDITION'].map((name) => its(name)[2]),
    ['2021 Hongqi H5', '2021 Great Wall Wingle', '2021 Rabdan One', '2021 Jeep Grand Cherokee', '2021 Ford Expedition'],
  );
  // Any of the four Range Rovers: no value rather than another car's.
  assert.deepEqual(its('2021 LAND ROVER RANGE ROVE').slice(1), ['Range Rove', '2021 Land Rover Range Rove', null]);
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

test('a used car of a live sale, before its turn: its damage is not known, and it is counted as the others are', () => {
  const store = openStore(':memory:');
  try {
    // Total losses are told by their value: they say nothing of a used car.
    store.keepCpCars(Array.from({ length: TYPICAL_MIN }, (_, i) => car({ lot: 70000100 + i })), iso(NOW));
    assert.equal(withDamage(book, store, NOW).unread.cp, undefined);
    store.keepCpCars(Array.from({ length: TYPICAL_MIN }, (_, i) => used({ lot: 70000200 + i, damage: i % 2 ? ['REAR END'] : [] })), iso(NOW));
    const known = withDamage(book, store, NOW);
    const at = (c: CpCar) => cpLotView(c, index, known, new Date(NOW))!;
    const [ahead, hit] = [at(used({ damage: null })), at(used({ damage: ['REAR END'] }))];
    assert.deepEqual([ahead.repairs?.unread, ahead.repairs?.of, ahead.resale.conf], ['house', TYPICAL_MIN, 'low']);
    assert.ok(ahead.repairs!.cost > 0 && ahead.repairs!.cost < hit.repairs!.cost, 'half of them were hit');
    const lost = at(car({ damage: null }));
    assert.deepEqual([lost.repairs?.totalled, lost.repairs?.unread], ['half', undefined]);
    assert.equal(at(used({ damage: null, note: 'PARTS ONLY' })).repairs?.unread, undefined);
  } finally {
    store.close();
  }
});

test('a car seen again: what its page said stays, with the bid, the checks and the sale seen last', () => {
  const again = (was: CpCar, seen: CpCar) => cpSeenAgain(was, seen, iso(NOW));
  const c = again(car(), row({ bid: 12_000, run: 14, state: ['Engine Start Program'], keys: null }));
  assert.deepEqual(c, { ...car(), bid: 12_000, run: 14, state: ['Engine Start Program'] });
  assert.deepEqual(again(row({ run: 14 }), car()), { ...car(), run: 14 }, 'from its row to its page');
  assert.deepEqual(again(car(), row({ state: [], at: null, place: null })), car(), 'a row that says less');
  const seen = again(car(), row({ at: null, run: 14, lane: 'lane-b' }));
  assert.deepEqual([seen.lane, seen.run, seen.at, again(seen, row()).lane, again(seen, row({ lane: 'lane-c' })).lane], ['b', 14, MON, 'b', 'c'], 'its lane, once it is known');
  // In one sale, bids only go up: a page opened earlier shows an older one, and a page without one says nothing of it.
  const bids = (was: number | null, seen: number | null) => again(car({ bid: was }), car({ bid: seen })).bid;
  assert.deepEqual([bids(9_000, 12_000), bids(12_000, 9_000), bids(9_000, null), bids(9_000, 0), bids(null, null), bids(null, 0), bids(0, 4_000)], [12_000, 12_000, 9_000, 9_000, null, 0, 4_000]);
});

test('a car put in the sale of another day: its bids start anew, and the sale it came back from is said', () => {
  const was = car({ run: 14, lane: 'lane-b' });
  const seen = car({ at: NEXT, bid: null });
  const early = cpSeenAgain(was, seen, iso(NOW));
  assert.deepEqual([early.at, early.bid, early.run, early.lane, early.before], [NEXT, null, null, null, undefined], 'taken out before its sale: it was in none');
  const back = cpSeenAgain(was, seen, '2027-01-19T08:00:00.000Z');
  assert.deepEqual([back.at, back.bid, back.run, back.before], [NEXT, null, null, [MON]]);
  assert.deepEqual(view(back).sale?.passes, [{ at: MON, start: null }]);
  assert.equal(view(early).sale?.passes, undefined);
  // What is known of its earlier sales stays, whatever is read next.
  assert.deepEqual(cpSeenAgain(back, car({ at: NEXT, bid: 1_000 }), '2027-01-20T08:00:00.000Z').before, [MON]);
  // Another hour of the same day is the same sale; and an older page takes it back to none.
  assert.equal(cpSeenAgain(was, { ...was, at: '2027-01-18T13:30:00.000Z' }, '2027-01-18T14:00:00.000Z').before, undefined);
  assert.equal(cpSeenAgain(car({ at: NEXT }), was, '2027-01-26T08:00:00.000Z').before, undefined);
  // Each of these moves is noted, with when it was read; an older page read in turn with a newer one says the sale it left once.
  assert.deepEqual(early.moved, [{ from: MON, at: iso(NOW) }]);
  const stale = cpSeenAgain(cpSeenAgain(back, was, '2027-01-19T09:00:00.000Z'), seen, '2027-01-19T10:00:00.000Z');
  assert.deepEqual([stale.at, stale.before, stale.moved!.map((m) => m.from)], [NEXT, [MON], [MON, NEXT, MON]]);
});

/** Cars of a sale, `n` of them, last read then; those `to` another one, since then. */
const kept = (n: number, at: string, datedAt: string, moved?: CpCar['moved'], lane: string | null = null) =>
  Array.from({ length: n }, () => ({ at, lane, datedAt, ...(moved ? { moved } : {}) }));

test('a sale Copart moved to another day was not held: nearly all its cars are in the other one', () => {
  const [read, since] = [iso(NOW), '2027-01-18T10:00:00.000Z'];
  const off = (left: number, stay: number, held = false, over: Partial<{ read: string; since: string }> = {}) =>
    [...cpNotHeld([...kept(left, NEXT, over.since ?? since, [{ from: MON, at: over.since ?? since }]), ...kept(stay, MON, over.read ?? read)], () => held)];
  const ID = cpSaleId(MON);
  assert.deepEqual([off(18, 2), off(18, 6), off(18, 7), off(5, 0), off(4, 0)], [[ID], [ID], [], [ID], []], 'most of those known, and enough of them');
  assert.deepEqual(off(18, 2, false, { since: '2027-01-18T16:00:00.000Z' }), [ID], 'once its hour has passed too: a held one sells some');
  assert.deepEqual(off(18, 2, true), [], 'somebody followed it live');
  const live = [...kept(18, NEXT, since, [{ from: MON, at: since }]), ...kept(1, MON, read), ...kept(1, MON, '2027-01-18T13:20:00.000Z', undefined, 'a')];
  assert.deepEqual([...cpNotHeld(live, () => false)], [], 'one of its cars was on its live page');
  // The cars left in it, read there once the others had gone, say that it still stands; not once its hour has passed.
  assert.deepEqual([off(18, 2, false, { read: '2027-01-18T11:00:00.000Z' }), off(18, 2, false, { read: '2027-01-18T14:00:00.000Z' })], [[], [ID]]);
  // Nor when one car had left long before the others.
  const early = [...kept(1, NEXT, read, [{ from: MON, at: read }]), ...kept(17, NEXT, since, [{ from: MON, at: since }]), ...kept(2, MON, '2027-01-16T08:00:00.000Z')];
  assert.deepEqual([...cpNotHeld(early, () => false)], [ID]);
  // One taken out by itself since then changes nothing of it.
  const one = [...kept(18, NEXT, since, [{ from: MON, at: since }]), ...kept(1, NEXT, '2027-01-18T12:30:00.000Z', [{ from: MON, at: '2027-01-18T12:30:00.000Z' }]), ...kept(2, MON, '2027-01-18T11:00:00.000Z')];
  assert.deepEqual([...cpNotHeld(one, () => false)], []);
  // Back in it: none left it. Each car counts once, however many times it went.
  const back = [{ from: MON, at: read }, { from: NEXT, at: since }];
  assert.deepEqual([...cpNotHeld(kept(20, MON, since, back), () => false)], [cpSaleId(NEXT)]);
  assert.deepEqual([...cpNotHeld([...kept(8, NEXT, since, [{ from: MON, at: since }]), ...kept(3, MON, '2027-01-18T14:00:00.000Z', back)], () => false)], []);
  assert.deepEqual([...cpNotHeld(kept(3, NEXT, since, [...back, { from: MON, at: since }]), () => false)], []);
  assert.deepEqual([...cpNotHeld([], () => false)], []);
});

test('the site leaves out a sale that was not held, with the cars left in it, and says no pass of the others', () => {
  const store = openStore(':memory:');
  try {
    const lot = (i: number) => 70000100 + i;
    const cars = (n: number, over: Record<string, unknown> = {}) => Array.from({ length: n }, (_, i) => row({ lot: lot(i), ...over }));
    store.keepCpCars(cars(20), iso(NOW));
    const shown = (now: number) => cpShownLots(store, index, book, now).map((x) => x.view);
    const sales = (now: number) => cpSalesOf(shown(now), MON, now)!.sales.map((s) => [s.id, s.shown]);
    assert.deepEqual(sales(NOW), [[202701180, 20]]);
    // Read in the next one an hour after the first should have started.
    const then = Date.parse(MON) + HOUR;
    store.keepCpCars(cars(18, { at: NEXT, bid: 0 }), iso(then));
    assert.deepEqual([...cpSalesAt(store, then).off], [202701180]);
    assert.deepEqual(sales(then), [[202701250, 18]]);
    assert.ok(shown(then).every((l) => l.sale!.passes === undefined));
    // One of those left is read again: in the next sale too, or in this one still, for all the site knows.
    store.keepCpCars([row({ lot: lot(18), at: NEXT })], iso(then + HOUR));
    assert.deepEqual(sales(then + HOUR), [[202701250, 19]]);
    // Followed live, it was held: they were in it.
    store.saveHallCars('cp', [{ sale: 202701180, car: lot(0), run: 1, up: iso(then), done: null, bid: null, green: null, greenBid: null, lane: 'a' }], iso(then));
    assert.deepEqual(sales(then + HOUR), [[202701180, 1], [202701250, 19]]);
    assert.ok(shown(then + HOUR).filter((l) => l.sale!.at === NEXT).every((l) => l.sale!.passes?.length === 1));
    // Its last cars seen to have come up: the same.
    store.saveHallCars('cp', [{ sale: 202701180, car: lot(0), run: 1, up: null, done: null, bid: null, green: null, greenBid: null, lane: 'a' }], '2026-01-01T00:00:00.000Z');
    assert.deepEqual([...cpSalesAt(store, then + HOUR).off], [202701180]);
    store.saveHallEnd('cp', 202701180, iso(then + HOUR));
    assert.deepEqual([...cpSalesAt(store, then + HOUR).off], []);
  } finally {
    store.close();
  }
});

test('what a page says of a sale was true as it opened: how long ago, by the clock of its own browser', () => {
  const clock = NOW - 3 * HOUR;
  const read = (over: Record<string, unknown>) => cpCarsOf({ house: 'cp', now: clock, cars: [sent(over)] }, NOW)![0]!.readAt;
  assert.deepEqual([read({ read: clock - HOUR }), read({ read: clock }), read({ read: clock + 5_000 })], [iso(NOW - HOUR), iso(NOW), iso(NOW)]);
  assert.equal(read({ read: clock - 90 * 24 * HOUR }), iso(NOW - 30 * 24 * HOUR));
  // An older extension does not say it; nor has a page anything to date that does not say the sale.
  assert.deepEqual([read({}), read({ read: String(clock) }), read({ read: clock, at: null }), read({ read: clock, live: true })], [undefined, undefined, undefined, undefined]);
  assert.equal(cpCarsOf({ house: 'cp', cars: [sent({ read: clock })] }, NOW)![0]!.readAt, undefined);
  assert.equal('readAt' in car(), false);
});

test('a page left open since before a car was put in another sale does not put it back, nor its bid', () => {
  const store = openStore(':memory:');
  const keep = (over: Record<string, unknown>, read: number, now = read) => store.keepCpCars([{ ...row(over), readAt: iso(read) }], iso(now))[0]!;
  try {
    const first = keep({ bid: 9_000, run: 12 }, NOW - HOUR, NOW);
    assert.deepEqual([first.datedAt, 'readAt' in first], [iso(NOW - HOUR), false]);
    keep({ at: NEXT, bid: 0, run: 3 }, NOW + HOUR);
    const moves = [{ from: MON, at: iso(NOW + HOUR) }];
    const old = keep({ bid: 9_500, run: 12 }, NOW, NOW + 2 * HOUR);
    assert.deepEqual([old.at, old.bid, old.run, old.moved, old.datedAt], [NEXT, 0, 3, moves, iso(NOW + HOUR)]);
    assert.deepEqual([store.cpShownCars('').length, store.cpShownCars(NEXT).length], [1, 1]);
    // What anyone else reads is judged the same way.
    const [known] = store.knownCpCars([{ ...row({ bid: 9_500 }), readAt: iso(NOW) }], iso(NOW + 2 * HOUR));
    assert.deepEqual([known!.at, known!.bid], [NEXT, 0]);
    // One opened since says that it is back.
    const back = keep({ bid: 9_500, run: 12 }, NOW + 3 * HOUR);
    assert.deepEqual([back.at, back.bid, back.run, back.moved!.length, back.datedAt], [MON, 9_500, 12, 2, iso(NOW + 3 * HOUR)]);
    // Another hour the same day: the older page is wrong on it, not on the bids, which only go up in one sale.
    const AN_HOUR_LATER = iso(Date.parse(MON) + HOUR);
    keep({ at: AN_HOUR_LATER, bid: 9_600 }, NOW + 5 * HOUR);
    const same = keep({ bid: 9_800, run: 14 }, NOW + 4 * HOUR, NOW + 6 * HOUR);
    assert.deepEqual([same.at, same.bid, same.run, same.moved!.length, same.datedAt], [AN_HOUR_LATER, 9_800, 14, 2, iso(NOW + 5 * HOUR)]);
    // An older extension does not say since when its page is open: read as it comes.
    const [plain] = store.keepCpCars([row({ at: NEXT })], iso(NOW + 7 * HOUR));
    assert.deepEqual([plain!.at, plain!.datedAt], [NEXT, iso(NOW + 7 * HOUR)]);
    // A page that gives no date tells nothing of it.
    const [undated] = store.keepCpCars([row({ at: null })], iso(NOW + 8 * HOUR));
    assert.deepEqual([undated!.at, undated!.datedAt], [NEXT, iso(NOW + 7 * HOUR)]);
  } finally {
    store.close();
  }
});

const DIC = { place: 'DUBAI INDUSTRIAL CITY - Dubai', yard: 470 };
const COURTS = { place: 'Bank Repo Court Vehicles', yard: 472 };
/** Four weeks of its calendar, from a Monday on, by the clock of a browser an hour west of the Emirates' three. */
const [FROM, TO] = ['2027-01-10T23:00:00.000Z', '2027-02-07T23:00:00.000Z'];
const asSent = (over: Record<string, unknown> = {}) => ({
  house: 'cp', now: 9_000_000, read: 9_000_000, from: FROM, to: TO, sales: [{ at: TUE, ...COURTS }, { at: MON, ...DIC }], unsure: [], ...over,
});

test('its calendar, as the extension sends it: checked, and left when anything of it cannot be', () => {
  const days = [{ at: MON, ...DIC }, { at: TUE, ...COURTS }];
  assert.deepEqual(cpCalendarOf(asSent({ read: 9_000_000 - 60_000 }), NOW), { readAt: iso(NOW - 60_000), from: FROM, to: TO, sales: days, unsure: [] });
  // A page that may not show them all; a yard whose number is not known; what it could not place.
  assert.deepEqual(cpCalendarOf(asSent({ from: undefined, to: undefined, unsure: undefined }), NOW), { readAt: iso(NOW), from: null, to: null, sales: days, unsure: [] });
  assert.deepEqual(cpCalendarOf(asSent({ sales: [{ at: MON, place: 'Some Yard - Dubai' }], unsure: [NEXT, 'x'] }), NOW), {
    readAt: iso(NOW), from: FROM, to: TO, sales: [{ at: MON, place: 'Some Yard - Dubai', yard: null }], unsure: [NEXT],
  });
  // Weeks that are over, or that begin later, are not whole ones; it says nothing beyond three months.
  for (const over of [{ from: TO, to: FROM }, { to: iso(NOW - HOUR) }, { from: iso(NOW + HOUR) }, { from: 5 }]) assert.deepEqual([cpCalendarOf(asSent(over), NOW)!.from, cpCalendarOf(asSent(over), NOW)!.to], [null, null]);
  assert.equal(cpCalendarOf(asSent({ to: '2028-01-01T00:00:00.000Z' }), NOW)!.to, iso(NOW + 90 * 24 * HOUR));
  // Two yards that sell from the same hour: one sale here, at the first of their numbers.
  for (const sales of [[COURTS, DIC], [DIC, COURTS], [{ place: 'Some Yard - Dubai' }, DIC]]) assert.deepEqual(cpCalendarOf(asSent({ sales: sales.map((s) => ({ at: MON, ...s })) }), NOW)!.sales, [days[0]]);
  // Those over, or too far, are left out.
  assert.deepEqual(cpCalendarOf(asSent({ sales: [{ at: iso(NOW - 72 * HOUR), ...DIC }, { at: MON, ...DIC }, { at: '2027-06-01T13:00:00.000Z', ...DIC }] }), NOW)!.sales, [days[0]]);
  for (const over of [
    { house: 'aq' }, { read: undefined }, { now: undefined }, { sales: undefined }, { sales: [] }, { sales: [{ at: MON }] }, { sales: [null] }, { unsure: 'x' },
    // At an hour no sale of its starts: the clock of the page was misread.
    { sales: [{ at: '2027-01-18T13:07:00.000Z', ...DIC }] }, { sales: [{ at: '2027-01-18T01:00:00.000Z', ...DIC }] }, { sales: [{ at: '2027-01-18T19:00:00.000Z', ...DIC }] },
    { sales: Array.from({ length: 101 }, () => ({ at: MON, ...DIC })) },
  ])
    assert.equal(cpCalendarOf(asSent(over), NOW), null, JSON.stringify(over).slice(0, 90));
  assert.deepEqual([cpCalendarOf(null, NOW), cpCalendarOf('no', NOW)], [null, null]);
});

/** Its calendar read then, with these sales. */
const read = (at: number, sales: [string, typeof DIC][], over: Record<string, unknown> = {}): CpCalendar =>
  cpCalendarOf(asSent({ sales: sales.map(([start, where]) => ({ at: start, ...where })), ...over }), at)!;

test('a sale its calendar adds is on the site before any of its cars; one it no longer has leaves, with its cars', () => {
  const store = openStore(':memory:');
  const cars = (n: number, at = MON) => Array.from({ length: n }, (_, i) => row({ lot: 70000100 + i, at }));
  const sales = (now: number) => {
    const lots = cpShownLots(store, index, book, now).map((x) => x.view);
    return cpSalesOf(lots, store.lastCpSeenAt(), now, cpSalesAt(store, now).days)?.sales.map((s) => [s.id, s.branch, s.yard, s.shown]);
  };
  const [mon, tue, next] = [MON, TUE, NEXT].map(cpSaleId);
  try {
    assert.equal(sales(NOW), undefined);
    store.keepCpCars(cars(20), iso(NOW));
    assert.deepEqual(sales(NOW), [[mon, null, undefined, 20]], 'by its cars alone');
    store.keepCpDays(read(NOW + HOUR, [[MON, DIC], [TUE, COURTS]]));
    assert.deepEqual(sales(NOW + HOUR), [[mon, DIC.place, 470, 20], [tue, COURTS.place, 472, 0]]);
    // The next day: both were put off.
    const off = NOW + 24 * HOUR;
    store.keepCpDays(read(off, [[NEXT, DIC]]));
    assert.deepEqual([sales(off), [...cpSalesAt(store, off).off]], [[[next, DIC.place, 470, 0]], [mon, tue]]);
    // A page read before that one, sent since, says nothing of it.
    store.keepCpDays(read(off - HOUR, [[MON, DIC], [TUE, COURTS]]));
    assert.deepEqual(sales(off), [[next, DIC.place, 470, 0]]);
    // It is still known once their day has passed, which the calendar then says nothing of.
    const past = Date.parse(TUE) + 24 * HOUR;
    store.keepCpDays(read(past, [[NEXT, DIC]]));
    assert.deepEqual([...cpSalesAt(store, past).off], [mon, tue]);
    // Cars read in it since, before its hour: it stands after all.
    store.keepCpCars(cars(1), iso(off + HOUR));
    assert.deepEqual(sales(off + HOUR), [[mon, DIC.place, 470, 20], [next, DIC.place, 470, 0]]);
  } finally {
    store.close();
  }
});

test('its calendar may drop a sale before its hour: one a day away at most is left, until it is seen to keep one that long', () => {
  const store = openStore(':memory:');
  const off = (now: number) => [...cpSalesAt(store, now).off];
  try {
    store.keepCpCars([row(), used({ lot: 70000001, at: TUE }), row({ lot: 70000002, at: NEXT })], iso(NOW));
    const day = Date.parse(MON) - 24 * HOUR;
    store.keepCpDays(read(day + 1, [[TUE, COURTS], [NEXT, DIC]]));
    assert.deepEqual(off(day + 1), [], 'a day before, less a moment');
    // The one of the Tuesday is still there two hours before: from then on, one gone earlier than that is off.
    store.keepCpDays(read(Date.parse(TUE) - 2 * HOUR, [[TUE, COURTS], [NEXT, DIC]]));
    const three = Date.parse(NEXT) - 3 * HOUR;
    const LATER = '2027-02-01T13:00:00.000Z';
    store.keepCpDays(read(three, [[LATER, DIC]]));
    assert.deepEqual(off(three), [cpSaleId(NEXT)]);
    // Back in it since; and an hour before, too close to say.
    store.keepCpDays(read(three + HOUR / 2, [[NEXT, DIC], [LATER, DIC]]));
    store.keepCpDays(read(three + 2 * HOUR, [[LATER, DIC]]));
    assert.deepEqual(off(three + 2 * HOUR), []);
  } finally {
    store.close();
  }
});

test('what a page of its calendar does not show, or could not be told, is not called off', () => {
  const run = (calendar: CpCalendar, cars: CpCar[] = [row(), row({ lot: 70000001, at: NEXT })]) => {
    const store = openStore(':memory:');
    try {
      store.keepCpCars(cars, iso(NOW - HOUR));
      store.keepCpDays(calendar);
      const { off, days } = cpSalesAt(store, NOW);
      return [[...off], days.map((d) => d.at)];
    } finally {
      store.close();
    }
  };
  const [mon, next] = [MON, NEXT].map(cpSaleId);
  assert.deepEqual(run(read(NOW, [[TUE, COURTS]])), [[mon, next], [TUE]]);
  assert.deepEqual(run(read(NOW, [[TUE, COURTS]], { from: undefined })), [[], [TUE]], 'its list, which may not show them all');
  assert.deepEqual(run(read(NOW, [[TUE, COURTS]], { to: '2027-01-24T23:00:00.000Z' })), [[mon], [TUE]], 'beyond its weeks');
  assert.deepEqual(run(read(NOW, [[TUE, COURTS]], { unsure: ['2027-01-18T07:00:00.000Z'] })), [[next], [TUE]], 'a yard not known, that day');
  // Its page a car was read in this sale on, since.
  assert.deepEqual(run(read(NOW - 2 * HOUR, [[TUE, COURTS]])), [[], [TUE]]);
});

test('what its calendar said is not undone by a shorter one, by the hour that passes, nor by a page open since before', () => {
  const store = openStore(':memory:');
  const days = (now: number) => cpSalesAt(store, now).days.map((d) => [d.at, d.seenAt]);
  const at = (h: number) => iso(Date.parse(MON) + h * HOUR);
  try {
    // Announced beyond the weeks that a later page shows.
    store.keepCpDays(read(NOW, [[MON, DIC], [NEXT, DIC]]));
    store.keepCpDays(read(NOW + HOUR, [[MON, DIC]], { to: '2027-01-24T23:00:00.000Z' }));
    assert.deepEqual(days(NOW + HOUR), [[MON, iso(NOW + HOUR)], [NEXT, iso(NOW)]]);
    // Its list, read since, has them; a page of its weeks, open since before, comes after: neither is seen any earlier.
    const later = NOW + 5 * HOUR;
    store.keepCpDays(read(later, [[MON, DIC], [NEXT, DIC]], { from: undefined }));
    store.keepCpDays(read(NOW + 3 * HOUR, [[MON, DIC], [NEXT, DIC]]));
    assert.deepEqual(days(later), [[MON, iso(later)], [NEXT, iso(later)]]);
    // Two that day: the first under way is no longer there, the second is still to come. The day began with the first all the same.
    store.keepCpDays(read(later + HOUR, [[MON, DIC], [at(5), COURTS], [NEXT, DIC]]));
    const between = Date.parse(MON) + 2 * HOUR;
    store.keepCpDays(read(between, [[at(5), COURTS], [NEXT, DIC]]));
    assert.deepEqual(days(between).map(([start]) => start), [MON, at(5), NEXT]);
    assert.deepEqual(cpSalesOf([], null, between, cpSalesAt(store, between).days)!.sales.map((s) => [s.at, s.yard]), [[MON, 470], [NEXT, 470]]);
  } finally {
    store.close();
  }
});

test('the hour its calendar gives a sale is that of its cars, read there before; not of one read since, nor when it has two that day', () => {
  const store = openStore(':memory:');
  const hours = () => cpShownLots(store, index, book, NOW).map(({ view }) => [view.id, view.sale!.at]);
  const at = (h: number) => iso(Date.parse(MON) + h * HOUR);
  try {
    store.keepCpCars([row({ lot: 70000001 }), row({ lot: 70000002 })], iso(NOW - 5 * HOUR));
    store.keepCpDays(read(NOW - 4 * HOUR, [[MON, DIC]]));
    assert.deepEqual(hours(), [[70000001, MON], [70000002, MON]]);
    store.keepCpDays(read(NOW - 3 * HOUR, [[at(1), DIC]]));
    assert.deepEqual(hours(), [[70000001, at(1)], [70000002, at(1)]]);
    assert.deepEqual([[...cpSalesAt(store, NOW).off], cpSalesAt(store, NOW).days.map((d) => d.at)], [[], [at(1)]], 'the same sale, at its new hour');
    store.keepCpCars([row({ lot: 70000002, at: at(2) })], iso(NOW - 2 * HOUR));
    assert.deepEqual(hours(), [[70000001, at(1)], [70000002, at(2)]]);
    store.keepCpDays(read(NOW - HOUR, [[at(3), DIC], [at(5), COURTS]]));
    assert.deepEqual(hours(), [[70000001, MON], [70000002, at(2)]]);
    const lots = cpShownLots(store, index, book, NOW).map((x) => x.view);
    assert.deepEqual(cpSalesOf([], null, NOW, cpSalesAt(store, NOW).days)!.sales.map((s) => [s.at, s.branch, s.yard]), [[at(3), DIC.place, 470]], 'the first to start');
    assert.deepEqual(cpSalesOf(lots, null, NOW, cpSalesAt(store, NOW).days)!.sales.map((s) => [s.at, s.branch, s.shown]), [[MON, DIC.place, 2]]);
  } finally {
    store.close();
  }
});

test('what is known last of a sale decides: its calendar, or the cars that left it', () => {
  const ID = cpSaleId(MON);
  const since = '2027-01-18T06:00:00.000Z';
  const gone = [...kept(18, NEXT, since, [{ from: MON, at: since }]), ...kept(2, MON, iso(NOW))];
  const day = (seenAt: string | null, offAt: string | null = null, at = MON): CpKnownDay => ({ at, ...DIC, seenAt, offAt });
  const off = (days: CpKnownDay[], cars = gone, held = false) => [...cpNotHeld(cars, () => held, days)];
  const [before, after] = [iso(NOW), '2027-01-18T09:00:00.000Z'];
  assert.deepEqual([off([]), off([day(before)]), off([day(after)])], [[ID], [ID], []], 'its cars left; its calendar had it before, or still has it since');
  // The calendar alone: what it said last.
  const all = kept(20, MON, before);
  assert.deepEqual([off([day(null, after)], all), off([day(before, after)], all), off([day(after, before)], all)], [[ID], [ID], []]);
  assert.deepEqual([off([day(before, after)], all, true), off([day(before, after)], kept(20, MON, before, undefined, 'a'))], [[], []], 'followed live, it was held');
  assert.deepEqual(off([day(before, after)], kept(20, MON, '2027-01-18T10:00:00.000Z')), [], 'read there since');
  assert.deepEqual(off([day(before, after)], kept(20, MON, '2027-01-18T14:00:00.000Z')), [ID], 'read there once its hour had passed: a page left open');
  assert.deepEqual(off([day(before, after)], []), [ID], 'none of its cars known');
  // Another day of its calendar says nothing of this one.
  assert.deepEqual([off([day(null, after, NEXT)], all), cpSaid(ID, [day(after, null, NEXT)])], [[cpSaleId(NEXT)], null]);
  assert.deepEqual(cpSaid(ID, [day(before, null, MON), day(null, after, '2027-01-18T15:00:00.000Z')]), { is: false, on: after });
});

test('the cars put in another sale before their moves were kept: the last one is known by the sale they came back from', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cp-'));
  try {
    const path = join(dir, 'base.db');
    const first = openStore(path);
    const then = iso(Date.parse(MON) + HOUR);
    first.keepCpCars([...Array.from({ length: 6 }, (_, i) => row({ lot: 70000100 + i })), row({ lot: 70000106 })], iso(NOW));
    first.keepCpCars(Array.from({ length: 6 }, (_, i) => row({ lot: 70000100 + i, at: NEXT })), then);
    first.close();
    const db = new DatabaseSync(path);
    db.exec("UPDATE cp_cars SET car = json_remove(car, '$.moved'), dated_at = NULL");
    db.close();
    const again = openStore(path);
    const [car0] = again.cpShownCars(NEXT);
    assert.deepEqual([car0!.before, car0!.moved], [[MON], [{ from: MON, at: then }]]);
    assert.deepEqual([...cpSalesAt(again, Date.parse(then)).off], [202701180]);
    assert.equal(again.cpShownCars(MON).find((c) => c.lot === 70000106)!.moved, undefined);
    again.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the cars the team sends are kept, and shown from the day their sale is known to a month after it', () => {
  const store = openStore(':memory:');
  try {
    assert.equal(store.lastCpSeenAt(), null);
    const [first, later] = [iso(NOW), iso(NOW + HOUR)];
    store.keepCpCars([row(), used({ lot: 70000001, at: null }), car({ lot: 70000002, name: '2019 YAMAHA R1', body: 'MOTORCYCLE' })], first);
    assert.equal(store.lastCpSeenAt(), first);
    const lots = (now: number, among?: Set<number>) => cpShownLots(store, index, book, now, among).map((x) => x.view);
    const ids = (now: number, among?: Set<number>) => lots(now, among).map((l) => l.id);
    assert.deepEqual(ids(NOW), [12345678], 'neither one whose sale is not known, nor what is no car');
    assert.deepEqual([lots(NOW)[0]!.detailsAt, lots(NOW)[0]!.sale!.bidAt], [null, first]);
    // Its page, opened before the list was: the bid read last stays, with its hour.
    const [kept] = store.keepCpCars([car({ bid: 4_000 })], later);
    assert.deepEqual([kept!.bid, kept!.bidAt, kept!.pageAt], [9_000, first, later]);
    assert.deepEqual([lots(NOW)[0]!.detailsAt, lots(NOW)[0]!.price, lots(NOW)[0]!.sale!.bidAt], [later, 9_000, first]);
    // Anyone else's page is joined to what is known, and changes nothing.
    const [known] = store.knownCpCars([row({ bid: 12_000 })], later);
    assert.deepEqual([known!.bid, known!.bidAt, known!.note, known!.pageAt], [12_000, later, 'INSURANCE FULL TITLE-DUBAI', later]);
    assert.equal(lots(NOW)[0]!.price, 9_000);
    // Its sale comes to be known; only those asked for.
    store.keepCpCars([used({ lot: 70000001, at: TUE })], later);
    assert.deepEqual([ids(NOW), ids(NOW, new Set([70000001]))], [[12345678, 70000001], [70000001]]);
    const month = CP_AFTER_DAYS * 24 * HOUR;
    assert.deepEqual([ids(Date.parse(MON) + month), ids(Date.parse(MON) + month + 1), ids(Date.parse(TUE) + month + 1)], [[12345678, 70000001], [70000001], []]);
  } finally {
    store.close();
  }
});

test('its sales, one a day: under way for a few hours, as nothing says when one ends', () => {
  const lots = [view(used({ lot: 70000002, at: TUE })), view(car()), view(row({ lot: 70000001 }))];
  const day = { endsAt: null, branch: null, cars: null };
  assert.deepEqual(cpSalesOf(lots, MON, NOW), {
    name: 'Copart',
    at: MON,
    cars: 3,
    sales: [{ id: 202701180, at: MON, ...day, shown: 2 }, { id: 202701190, at: TUE, ...day, shown: 1 }],
  });
  assert.equal(cpOverAt(MON), Date.parse('2027-01-18T18:00:00.000Z'));
  const count = (now: number) => cpSalesOf(lots, MON, now)!;
  assert.deepEqual([count(cpOverAt(MON) - 1).cars, count(cpOverAt(MON)).cars], [3, 1]);
  assert.deepEqual([count(cpOverAt(MON)).sales.length, count(Date.parse(TUE)).sales.length], [2, 1], 'its day over, it leaves');
  assert.equal(cpSalesOf([], null, NOW), undefined, 'nothing read yet');
});

test('a car PLC Auction sells for Copart is known by its number, whatever its page says of it', () => {
  const own = [view(used({ lot: 70000001 })), view(car())];
  const pl = { from: 41, ref: '12345678', make: 'Toyota', year: null, km: null };
  assert.equal(plOwnLot(pl, own)?.id, 12345678);
  assert.equal(plOwnLot({ ...pl, ref: '70000009' }, own), null);
  // The number of another house's car is not one of Copart's.
  assert.equal(plOwnLot({ ...pl, from: 45 }, own), null);
  // Without its number, by its make, its year and its mileage.
  assert.equal(plOwnLot({ make: 'TOYOTA', year: 2020, km: 80_001 }, [view(car())])?.id, 12345678);
});

test('what is no car gets no view', () => {
  assert.equal(cpLotView(car({ name: '2019 YAMAHA R1', body: 'MOTORCYCLE' }), index, book, new Date(NOW)), null);
  assert.match(CP_LIST, /^https:\/\/www\.copartmea\.com\//);
});
