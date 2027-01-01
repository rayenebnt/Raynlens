import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  AQ_LIST, AQ_MAX_CARS, AQ_NAME, aqCalendarOf, aqCarOf, aqCarsOf, aqDayOf, aqOnBlock, aqPhotoIn, aqPhotoOdd, aqRoomsOf, aqSeenAgain, aqStartOf, aqTold, type AqCar, type AqDay,
} from '../src/alqaryah.ts';
import { indexListings } from '../src/compare.ts';
import { TYPICAL_MIN, typicalRepairs, type RepairSample } from '../src/repairs.ts';
import type { ResaleListing } from '../src/resale.ts';
import { aqPhotoName } from '../src/sheets.ts';
import { nameOf } from '../src/sent.ts';
import { openStore } from '../src/store.ts';
import { AQ_FEES, aqLotView, aqSalesOf, aqShownLots, DOC_FEE, noCars, repairBookOf, withDamage } from '../src/view.ts';

const NOW = Date.parse('2026-12-20T08:00:00.000Z');
const PAGE = 'https://alqaryahauction.com/vehicle-details/toyota/corolla/2020-0123456789abcdef01234567';
const PHOTO = 'https://d38ysq0a2r9nxs.cloudfront.net/fit-in/1200x675/assets/2026/12/19/100-myFile-200.jpeg';
/** Two of its sales, at 17:15 in Dubai. */
const WED = '2026-12-23T13:15:00.000Z';
const SAT = '2026-12-26T13:15:00.000Z';
const at = (sale: string, own = true) => ({ at: sale, place: 'ACA - Ind 2', own });

/** A car as the extension sends it from its own page. */
const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  lot: 123456,
  name: '2020 TOYOTA Corolla',
  odometer: 50_000,
  unit: 'mi',
  fuel: 'PETROL',
  body: 'SEDAN',
  gearbox: 'AUTOMATIC',
  color: 'WHITE',
  keys: true,
  damage: [],
  state: [],
  start: 12_000,
  prebid: null,
  sale: at(WED),
  run: 20,
  lane: 'a',
  photos: 12,
  photo: PHOTO,
  url: PAGE,
  ...over,
});
const car = (over: Record<string, unknown> = {}) => aqCarOf(sent(over), NOW)!;

const listing = (i: number, over: Partial<ResaleListing> = {}): ResaleListing => ({
  source: 'cars24',
  id: `c${i}`,
  make: 'TOYOTA',
  model: 'COROLLA',
  year: 2020,
  variant: null,
  fuel: 'Petrol',
  km: 80_000,
  price: 50_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/c${i}`,
  image: null,
  ...over,
});
/** Corollas of 80,000 km at 50,000 AED: the sites Raynlens compares with. */
const index = indexListings([1, 2, 3, 4].map((i) => listing(i)), null, new Date(NOW));
const book = repairBookOf(new Map(), []);
const view = (c: AqCar) => aqLotView(c, index, book, new Date(NOW))!;

test("a car's name: its year, its make of one or two words, its model", () => {
  assert.deepEqual(nameOf('2023 TESLA Model 3'), { year: 2023, make: 'TESLA', model: 'Model 3' });
  assert.deepEqual(nameOf('2019 LAND ROVER Range Rover Velar'), { year: 2019, make: 'LAND ROVER', model: 'Range Rover Velar' });
  assert.deepEqual(nameOf('MERCEDES-BENZ E 250'), { year: null, make: 'MERCEDES-BENZ', model: 'E 250' });
  assert.equal(nameOf('2020 TOYOTA'), null, 'no model, no car');
});

test('what the extension sends is checked field by field', () => {
  assert.deepEqual(car(), {
    lot: 123456,
    year: 2020,
    make: 'TOYOTA',
    model: 'Corolla',
    odometer: 50_000,
    unit: 'mi',
    fuel: 'PETROL',
    body: 'SEDAN',
    gearbox: 'AUTOMATIC',
    color: 'WHITE',
    keys: true,
    damage: [],
    state: [],
    start: 12_000,
    prebid: null,
    sale: { at: WED, place: 'ACA - Ind 2', own: true },
    run: 20,
    lane: 'a',
    photos: 12,
    photo: PHOTO,
    url: PAGE,
  });
  for (const bad of [null, 'text', {}, sent({ lot: '123456' }), sent({ lot: 0 }), sent({ name: null }), sent({ name: 'TOYOTA' })]) assert.equal(aqCarOf(bad, NOW), null);
  const odd = car({ odometer: -5, start: 1.5, prebid: '9000', keys: 'Yes', run: 0, photos: 9_999, fuel: 'N/A', color: 'x'.repeat(31), unit: 'miles' });
  assert.deepEqual([odd.odometer, odd.unit, odd.start, odd.prebid, odd.keys, odd.run, odd.photos, odd.fuel, odd.color], [null, null, null, null, null, null, 0, null, null]);
  assert.deepEqual([undefined, null, 2, 'lane-a', 'AB', 'b', '2'].map((lane) => car({ lane }).lane), [null, null, null, null, null, 'b', '2'], 'a lane is one letter or a number');
  assert.equal(car({ damage: undefined }).damage, null, 'a card does not show the damage');
  assert.deepEqual(car({ damage: ['NA', 'Front End', 'Front End', '-', 7, 'REPAIRED IN UAE'] }).damage, ['Front End', 'REPAIRED IN UAE']);
});

test('nothing private gets through, whatever field it comes in', () => {
  const SECRET = ['1HGCM82633A004352', '1HGCM*******04352', '+971 50 000 0000', '0500000000', 'secret@example.com', 'https://example.com/me', 'Dubai plate A 12345', 'PLATE 777'];
  for (const s of SECRET) {
    const c = aqCarOf(sent({ fuel: s, body: s, gearbox: s, color: s, sale: { ...at(WED), place: s }, damage: [s, `Front End ${s}`], state: [s] }), NOW)!;
    assert.deepEqual([c.fuel, c.body, c.gearbox, c.color, c.sale?.place, c.damage, c.state], [null, null, null, null, null, [], []], s);
    assert.equal(aqCarOf(sent({ name: `2020 TOYOTA Corolla ${s}` }), NOW), null, s);
  }
  // Fields it does not know are not there at all.
  const extra = JSON.stringify(aqCarOf(sent({ vin: 'SECRET-VIN', seller: 'SECRET-NAME', user: 'SECRET-USER', limit: 999_999 }), NOW));
  assert.doesNotMatch(extra, /SECRET|999999/);
});

test("the address of the car's own page, and the date of its sale, or nothing", () => {
  assert.equal(car({ url: PAGE.replace('.com/', '.com/ar/') }).url, PAGE.replace('.com/', '.com/ar/'));
  for (const url of ['https://example.com/vehicle-details/a/b/2020-0123456789abcdef01234567', 'javascript:alert(1)', 'https://alqaryahauction.com/vehicle', `${PAGE}?a=1`, `${PAGE}"x`, 7])
    assert.equal(car({ url }).url, null, String(url));
  for (const day of ['2020-01-01T00:00:00.000Z', '2028-01-01T00:00:00.000Z', 'tomorrow', 5]) assert.equal(car({ sale: { ...at(WED), at: day } }).sale, null, String(day));
  for (const sale of [undefined, WED, [], {}]) assert.equal(car({ sale }).sale, null);
  assert.equal(car({ sale: { at: WED } }).sale?.own, false, 'its own page does not say so: a list does');
});

test("the address of a car's photo, on the house's picture server only; another size is the same photo", () => {
  const small = PHOTO.replace('1200x675', '320x240');
  assert.equal(car({ photo: small }).photo, small);
  // As the room of a sale shows it too.
  assert.deepEqual([aqPhotoIn(small), aqPhotoIn(`${PHOTO}?x=1`), aqPhotoIn(PHOTO.replace('d38ysq0a2r9nxs', 'example')), aqPhotoIn('')], [small, null, null, null]);
  assert.equal(aqPhotoName(5, small), aqPhotoName(5, PHOTO));
  assert.equal(aqPhotoName(5, PHOTO.replace('fit-in/1200x675/', '')), aqPhotoName(5, PHOTO));
  assert.notEqual(aqPhotoName(5, PHOTO.replace('-200', '-201')), aqPhotoName(5, PHOTO));
  assert.match(aqPhotoName(5, PHOTO), /^aq-5-[0-9a-f]{10}\.jpg$/);
  for (const photo of [
    PHOTO.replace('https:', 'http:'), PHOTO.replace('d38ysq0a2r9nxs', 'example'), PHOTO.replace('.jpeg', '.svg'), `${PHOTO}?x=1`, PHOTO.replace('/2026/', '/../'), 'data:image/jpeg;base64,AA', 7,
    // What its site shows until a car's photo is loaded, or in its place.
    'https://alqaryahauction.com/assets/images/default-car123.jpg', PHOTO.replace('100-myFile-200', 'default-car123'),
  ]) assert.equal(car({ photo }).photo, null, String(photo));
  // The settings its picture server takes, whatever they are; the photo is the same.
  for (const settings of ['320x240', 'fit-in/0x300', 'fit-in/400x225/filters:quality(80)', 'fit-in/400x225/filters:format(webp):quality(75)', '300x200/smart'])
    assert.equal(aqPhotoName(5, car({ photo: PHOTO.replace('fit-in/1200x675', settings) }).photo!), aqPhotoName(5, PHOTO), settings);
  // Most of its photos are named without a file type; the day of the folder may have one figure.
  for (const photo of [PHOTO.replace('.jpeg', ''), PHOTO.replace('1200x675', '400x300').replace('/19/100-myFile-200.jpeg', '/9/1700000000001-myFile-1700000000002')])
    assert.equal(car({ photo }).photo, photo);
  assert.notEqual(aqPhotoName(5, PHOTO.replace('.jpeg', '')), aqPhotoName(5, PHOTO.replace('-200.jpeg', '-201')));
  // An address of it that names no photo.
  for (const photo of ['', '/', '/fit-in/400x300', '/fit-in/400x300/', '/assets/2026/12/19', '/assets/2026/12/19/', '/assets/2026/12/19/default-car1234567'])
    assert.equal(car({ photo: `https://d38ysq0a2r9nxs.cloudfront.net${photo}` }).photo, null, photo);
  // Another folder of it.
  const other = PHOTO.replace('assets/2026/12/19/100-myFile-200.jpeg', 'uploads/cars/A%20car%20(2).JPG');
  assert.equal(car({ photo: other }).photo, other);
});

test('a photo address that is not taken: only its shape is told', () => {
  const of = (...photos: unknown[]) => aqPhotoOdd({ cars: photos.map((photo) => sent({ photo })) });
  assert.equal(of(PHOTO, null, undefined, '', 7), null);
  assert.equal(of(PHOTO, 'https://cdn.example/2026/12/100-myFile.png?v=2'), 'https://cdn.example/9999/99/999-myFile.png?v=9');
  assert.equal(of('https://cdn.example/a/1HGCM82633A004352/front.webp'), 'https://cdn.example/a/x/front.webp');
  assert.equal(of(`https://cdn.example/${'a'.repeat(400)}`)?.length, 200);
  for (const data of [null, {}, { cars: 5 }, { cars: [null, 7, {}] }]) assert.equal(aqPhotoOdd(data), null);
});

test('the cars of a request', () => {
  assert.deepEqual(aqCarsOf({ cars: [sent(), { lot: 'x' }, sent({ lot: 2 }), sent({ start: 13_000 })] }, NOW)?.map((c) => [c.lot, c.start]), [
    [123456, 13_000],
    [2, 12_000],
  ]);
  for (const bad of [null, [], {}, { cars: [] }, { cars: 'x' }, { cars: Array.from({ length: AQ_MAX_CARS + 1 }, () => sent()) }]) assert.equal(aqCarsOf(bad, NOW), null);
  assert.deepEqual(aqCarsOf({ cars: [{}] }, NOW), [], 'a request, without a car');
});

test('a meter in miles: turned into km, valued as an imported car, not shown as one', () => {
  const l = view(car());
  assert.deepEqual([l.house, l.id, l.title, l.make, l.km, l.specs, l.city, l.yard], ['aq', 123456, '2020 Toyota Corolla', 'Toyota', 80_467, null, 'sharjah', 'ACA - Ind 2']);
  const km = view(car({ odometer: 80_467, unit: 'km' }));
  assert.equal(km.km, 80_467);
  assert.ok(!km.resale.notes.includes('imported'), 'a meter in km says nothing against it');
  assert.ok(l.resale.notes.includes('imported'));
  assert.ok(Math.abs(l.resale.value! / km.resale.value! - 0.85) < 0.01, `${l.resale.value} for ${km.resale.value}`);
  assert.equal(view(car({ unit: null })).km, null, 'a figure without its unit is no mileage');
});

test('its price, its sale and its costs', () => {
  const l = view(car());
  assert.deepEqual([l.price, l.sale?.start, l.sale?.prebid, l.sale?.at, l.endsAt, l.sale?.run, l.sale?.undated], [12_000, 12_000, null, WED, WED, 20, undefined]);
  assert.deepEqual([l.sale?.id, l.sale?.branch, l.sale?.endsAt, l.sale?.cars], [20261223, 'ACA - Ind 2', null, null]);
  assert.equal(view(car({ prebid: 15_500 })).price, 15_500, 'the highest bid placed online before the sale');
  assert.equal(view(car({ start: null })).price, null);
  assert.deepEqual([l.fees, l.vat, l.deposit, l.url], [AQ_FEES, true, null, PAGE]);
  assert.ok(l.conditions.includes(DOC_FEE), 'a fee its terms name, without its amount');
  const card = view(car({ damage: null, sale: null, url: null }));
  assert.equal(card.sale?.undated, true, 'a card gives no date');
  assert.ok(Date.parse(card.endsAt!) > NOW, 'the car is still for sale');
  assert.equal(card.url, AQ_LIST);
});

test('its repairs come from the damage its page declares; a card does not know it', () => {
  // Nothing declared, and no inspected car to tell what one of its age needs: nothing to say.
  const none = view(car());
  assert.deepEqual([none.repairs, none.defects, none.flags], [null, [], []]);
  assert.ok(none.detailsAt);
  const front = view(car({ damage: ['Front End'] }));
  assert.equal(front.repairs?.basis, 'damage');
  assert.ok(front.repairs!.cost > 0);
  assert.deepEqual(front.flags, ['accident']);
  assert.deepEqual(front.declared, { damage: ['Front End'], state: [] });
  // With them: their usual repairs, added to those of its damage.
  const samples: RepairSample[] = Array.from({ length: TYPICAL_MIN }, () => ({ cls: 'A', age: 6, drives: true, needs: [{ op: 'tyre', units: 2, sure: true }] }));
  const usual = { ...book, typical: typicalRepairs(samples) };
  const [worn, hit] = [car(), car({ damage: ['Front End'] })].map((c) => aqLotView(c, index, usual, new Date(NOW))!);
  assert.deepEqual([worn!.repairs?.basis, hit!.repairs?.basis], ['typical', 'damage']);
  assert.ok(worn!.repairs!.cost > 0);
  assert.equal(hit!.repairs?.cost, front.repairs!.cost + worn!.repairs!.cost);
  // Where it was hit is declared, not how hard: what a hard hit would take is told, its usual repairs with it.
  assert.ok(front.repairs!.ifHard! > front.repairs!.cost);
  assert.deepEqual([hit!.repairs?.ifHard, worn!.repairs?.ifHard], [front.repairs!.ifHard! + worn!.repairs!.cost, undefined]);
  // Repaired already: nothing left to count, but part of its history.
  for (const said of ['FRONT REPAIRED', 'REPAIRED IN UAE']) {
    const past = view(car({ damage: [said] }));
    assert.deepEqual([past.repairs?.cost, past.repairs?.ifHard, past.flags], [0, undefined, ['accident']], said);
  }
  assert.deepEqual(view(car({ damage: ['NOT REPAIRED'] })).flags, []);
  const card = view(car({ damage: null }));
  assert.equal(card.detailsAt, null);
  assert.notEqual(card.repairs?.basis, 'damage');
  assert.equal(card.repairs?.ifHard, undefined);
  const burnt = view(car({ damage: ['Burn'] }));
  assert.deepEqual([burnt.defects, burnt.resale.value, burnt.resale.none], [['Burn'], null, 'not_comparable']);
});

test('what a page writes among the damage without being any is told as what it is, however it is spelt', () => {
  const told = (...damage: string[]) => {
    const { damage: hurt, state, specs, wrong } = aqTold(car({ damage }));
    return [hurt, state, specs, wrong];
  };
  const PAPERS = 'Possession certificate (hayaza)';
  for (const x of ['HAYAZA', 'HAYZA', 'Hiyaza']) assert.deepEqual(told(x), [[], [PAPERS], null, false], x);
  for (const x of ['KOREAN SPECS', 'KOREAN SPEC', 'Koren Specs']) assert.deepEqual(told(x), [[], ['Korean specs'], 'imported', false], x);
  assert.deepEqual(told('AMERICAN SPECS'), [[], ['American specs'], 'us', false]);
  assert.deepEqual(told('CLEAN TITLE - NON ACCIDENTAL', 'RTA PASSED', 'AS IT IS'), [[], ['Clean title', 'No accident', 'RTA test passed'], null, false]);
  assert.deepEqual(told('ELECTRIC CAR', 'FOR EXPORT ONLY'), [[], ['Electric car', 'Export only'], null, false]);
  // Several in one phrase; what is left of it is the damage.
  assert.deepEqual(told('Hayaza & Gcc Specs'), [[], [PAPERS], 'gcc', false]);
  assert.deepEqual(told('HAYAZA - MILEAGE NOT ACTUAL'), [[], [PAPERS], null, true]);
  assert.deepEqual(told('Hayaza (Engine Issue)', 'FRONT END'), [['Engine Issue', 'FRONT END'], [PAPERS], null, false]);
  assert.deepEqual(told('HYDROGEN GAS (ONLY FOR EXPORT)'), [[], ['Export only', 'Hydrogen car'], null, false]);
  // The damage itself is left as the page words it.
  const own = ['LEFT & RIGHT', 'MINOR DENT / SCRATCHES', 'REPAIRED IN UAE', 'ELECTRICAL ISSUE', 'NOT REPAIRED'];
  assert.deepEqual(told(...own), [own, [], null, false]);
  // Not known, as its pages spell it: said when nothing else is.
  for (const x of ['Unkown', 'UNKNOWN']) {
    assert.deepEqual(told(x), [['Not specified'], [], null, false], x);
    assert.deepEqual(told('REAR END', x), [['REAR END'], [], null, false], x);
  }
  assert.deepEqual(told('Unkown', 'HAYAZA'), [['Not specified'], [PAPERS], null, false]);
  assert.deepEqual(aqTold(car({ damage: [], state: ['RUN & DRIVE', 'Unkown'] })).state, ['RUN & DRIVE']);
  assert.deepEqual(aqTold(car({ damage: null })).damage, [], 'a card says nothing of it');
});

test('the site has each of these words in its place: in the value, in the repairs, in what it shows', () => {
  const value = (over: Record<string, unknown>) => view(car(over)).resale.value!;
  const [gulf, imported] = [value({ odometer: 80_467, unit: 'km' }), value({})];
  assert.ok(imported < gulf);
  // Korean specs are an import's, whatever its meter; GCC specs are not, though its meter is given in miles.
  const korean = view(car({ damage: ['KOREAN SPECS'], odometer: 80_467, unit: 'km' }));
  assert.deepEqual([korean.specs, korean.resale.notes.includes('imported'), korean.declared], ['imported', true, { damage: [], state: ['Korean specs'] }]);
  assert.deepEqual([korean.resale.value, value({ damage: ['HAYAZA (GCC)'] }), value({ damage: ['HAYAZA'] })], [imported, gulf, imported]);
  assert.equal(view(car({ damage: ['HAYAZA (GCC)'] })).specs, 'gcc');
  assert.deepEqual([view(car({ damage: ['AMERICAN SPECS'] })).specs, value({ damage: ['AMERICAN SPECS'] })], ['us', imported]);
  // Its page says that its meter is wrong: its mileage counts for nothing.
  const wrong = view(car({ damage: ['MILEAGE NOT ACTUAL'] }));
  assert.deepEqual([wrong.flags, wrong.resale.notes.includes('no_km'), view(car()).resale.notes.includes('no_km')], [['wrong_odometer'], true, false]);
  // None of it is a hit, nor a repair; and a car whose page was read is no longer counted as those nobody read.
  const none = view(car({ damage: ['Unkown', 'HAYAZA'], state: ['RUN & DRIVE'] }));
  assert.deepEqual([none.flags, none.repairs, none.declared], [[], null, { damage: ['Not specified'], state: ['RUN & DRIVE', 'Possession certificate (hayaza)'] }]);
  assert.ok(none.detailsAt);
  // What is left is counted.
  const ops = (...damage: string[]) => view(car({ damage })).repairs!.lines.map((l) => l.op).sort();
  assert.deepEqual(ops('HAYAZA (Engine Issue)'), ops('ENGINE ISSUE'));
  assert.ok(ops('ENGINE ISSUE').includes('engine_repair'));
});

test('a car known by its card only is counted as the cars of the house whose damage is known, and nothing of it is sure', () => {
  const store = openStore(':memory:');
  try {
    const seen = new Date(NOW).toISOString();
    const hits = (n: number, from = 1) => Array.from({ length: n }, (_, i) => car({ lot: from + i, damage: ['Front End'] }));
    // Eight of them for sale, of as many mileages: its value is a firm one.
    const eight = indexListings([1, 2, 3, 4, 5, 6, 7, 8].map((i) => listing(i, { km: 80_000 + i * 137 })), null, new Date(NOW));
    const at = (among: ReturnType<typeof withDamage>, over: Record<string, unknown> = {}) =>
      aqLotView(car({ odometer: 80_000, unit: 'km', ...over }), eight, among, new Date(NOW))!;
    const typical = typicalRepairs(Array.from({ length: TYPICAL_MIN }, () => ({ cls: 'A' as const, age: 6, drives: true, needs: [{ op: 'tyre' as const, units: 2, sure: true }] })));
    const usual = { ...book, typical };
    // Too few cars whose damage is known: what is usual at its age, and said so.
    store.keepAqCars([...hits(TYPICAL_MIN - 1), car({ lot: 500, damage: null })], seen);
    const few = withDamage(usual, store, NOW);
    const alone = at(few, { damage: null }).repairs!;
    assert.deepEqual([alone.basis, alone.unread, alone.cost], ['typical', 'age', at(few).repairs!.cost]);
    // One more: it is counted as they are, front end included.
    store.keepAqCars(hits(1, 100), seen);
    const known = withDamage(usual, store, NOW, few);
    const [hit, card] = [at(known, { damage: ['Front End'] }), at(known, { damage: null })];
    assert.deepEqual([card.repairs?.basis, card.repairs?.unread, card.repairs?.of, card.repairs?.cost], ['typical', 'house', TYPICAL_MIN, hit.repairs!.cost]);
    assert.ok(card.repairs!.usual!.some((u) => u.op === 'bumper_new') && !card.repairs!.lines.length);
    const sound = at(known).resale;
    assert.deepEqual([sound.value, sound.conf, card.resale.value, card.resale.conf], [50_000, 'high', 50_000, 'low']);
    // Its missing key is its own: it comes on top.
    const key = at(known, { damage: null, keys: false }).repairs!;
    assert.deepEqual([key.lines.map((l) => l.op), key.unread, key.cost], [['key'], 'house', card.repairs!.cost + key.lines[0]!.cost]);
    // Its page says it has none: it is no longer counted as the others.
    assert.deepEqual([at(known).repairs?.unread, at(known).repairs?.cost], [undefined, alone.cost]);
    // A few more cars change nothing: the amounts of the others would move for nothing. Many do.
    const same = withDamage(usual, store, NOW, known);
    assert.equal(same.unread.aq, known.unread.aq);
    store.keepAqCars(Array.from({ length: TYPICAL_MIN }, (_, i) => car({ lot: 200 + i, damage: [] })), seen);
    const more = withDamage(usual, store, NOW, same);
    assert.equal(more.unread.aq?.cars, 2 * TYPICAL_MIN);
    assert.ok(at(more, { damage: null }).repairs!.cost < card.repairs!.cost);
  } finally {
    store.close();
  }
});

test('what is no car gets no view; a pick-up its house calls a truck does', () => {
  assert.equal(aqLotView(car({ name: '2019 YAMAHA R1', body: 'MOTORCYCLE' }), index, book, new Date(NOW)), null);
  assert.equal(aqLotView(car({ name: '2020 FORD F150', body: 'Pick-UP Truck' }), index, book, new Date(NOW))?.body, 'Pickup');
  assert.equal(aqLotView(car({ name: '2020 HYUNDAI PORTER', body: 'TRUCK' }), index, book, new Date(NOW)), null);
});

test('what the site leaves out, being no car, is named for the log', () => {
  const store = openStore(':memory:');
  try {
    store.keepAqCars([car({ lot: 900_001 }), car({ lot: 900_002, name: '2020 FORD F150', body: 'Pick-UP Truck' })], new Date(NOW).toISOString());
    assert.deepEqual(noCars(store, NOW), []);
    const bikes = [900_003, 900_004].map((lot) => car({ lot, name: '2019 YAMAHA R1', body: 'MOTORCYCLE' }));
    store.keepAqCars([...bikes, car({ lot: 900_005, name: '2018 TOYOTA COASTER', body: null })], new Date(NOW).toISOString());
    assert.deepEqual(noCars(store, NOW), ['Al Qaryah Auctions: 2 YAMAHA R1 (motorcycle); 1 TOYOTA COASTER (no body)']);
    assert.deepEqual(noCars(store, Date.parse(SAT)), [], 'their sale is over');
  } finally {
    store.close();
  }
});

/** A car as its card in the list of another car's page shows it. */
const card = (over: Record<string, unknown> = {}) =>
  car({ fuel: null, body: null, gearbox: null, color: null, keys: null, damage: null, run: null, lane: null, photos: 0, photo: null, url: null, sale: at(WED, false), ...over });

test('a car seen again: its card never takes away what its page said', () => {
  const page = car({ damage: ['Front End'], state: ['Run and Drive'], prebid: 13_000 });
  const again = aqSeenAgain(page, card({ start: 14_000, state: ['Stationary'], sale: at(WED, false) }), NOW);
  assert.deepEqual(again, { ...page, start: 14_000, state: ['Stationary'] });
  // The other way round, the page adds to the card.
  const { sale, ...known } = aqSeenAgain(card({ start: 9_000 }), page, NOW);
  assert.deepEqual({ ...known, sale }, page);
  // Its own page has the last word on its sale; a later list only once that sale has begun.
  const later = card({ sale: at(SAT, false), start: null });
  assert.equal(aqSeenAgain(page, later, NOW).sale?.at, WED);
  const back = aqSeenAgain(page, later, Date.parse(WED) + 3_600_000);
  assert.deepEqual([back.sale?.at, back.start, back.prebid, back.run, back.lane], [SAT, null, null, null, null], 'its price and place are those of the new sale');
  assert.deepEqual([back.damage, back.photo, back.url], [['Front End'], PHOTO, PAGE], 'the car is the same');
  assert.equal(aqSeenAgain(page, car({ sale: at(SAT) }), NOW).sale?.at, SAT, 'its page moved it');
  assert.equal(aqSeenAgain(page, card({ sale: null }), NOW).sale?.at, WED, 'a list without a date takes none away');
  // The lane goes with the place it was read with: a card that shows the place alone leaves it, another place takes it away.
  const placed = (run: number | null, lane: string | null) => aqSeenAgain(page, card({ run, lane }), NOW);
  assert.deepEqual([placed(20, null), placed(null, null), placed(21, null), placed(61, 'b')].map((c) => [c.run, c.lane]), [[20, 'a'], [20, 'a'], [21, null], [61, 'b']]);
  // Another car under the same number is not this one.
  const other = card({ name: '2018 HONDA Civic', odometer: 90_000 });
  assert.deepEqual(aqSeenAgain(page, other, NOW), other);
  assert.deepEqual(aqSeenAgain(page, card({ name: '2018 HONDA Civic', odometer: page.odometer }), NOW).damage, null, 'another year');
});

/** A photo of one of its stores, as its pages show it. */
const shot = (n: number, size = 'fit-in/1200x675') => `https://d38ysq0a2r9nxs.cloudfront.net/${size}/assets/2026/12/19/${n}-myFile-${n}.jpeg`;
const shots = (...numbers: number[]) => numbers.map((n) => shot(n));

test("the photos a car's own page gives: each once, on the house's picture server, none named after a chassis number", () => {
  const of = (views: unknown) => car({ views }).views;
  assert.deepEqual(of([shot(1), shot(2), shot(1), shot(2, 'fit-in/200x150')]), shots(1, 2), 'the same one at another size is one');
  const odd = ['https://cdn.example/2.jpg', 'javascript:alert(1)', null, 5, shot(3).replace('3-myFile-3', 'default-car'), shot(3).replace('3-myFile', 'JTTEST12345678901-myFile')];
  assert.deepEqual(of([...odd, shot(1)]), shots(1));
  assert.deepEqual(of([]), [], 'it was read there, and gives none');
  for (const not of [undefined, null, 'x', {}]) assert.ok(!('views' in car({ views: not })), 'its card, or its page read by an extension that did not take them');
  assert.equal(of(Array.from({ length: 50 }, (_, i) => shot(100 + i)))!.length, 30);
});

test('a car seen again: the photos its page gives now, and those it gave before while it gives fewer', () => {
  const again = (was: number[], seen: number[]) => aqSeenAgain(car({ views: shots(...was) }), car({ views: shots(...seen) }), NOW).views;
  assert.deepEqual(again([1], [1, 2, 3]), shots(1, 2, 3));
  assert.deepEqual(again([1, 2, 3], [1]), shots(1, 2, 3), 'the small ones are not loaded yet');
  assert.deepEqual(again([1, 2, 3], [4]), shots(4, 1, 2, 3));
  assert.deepEqual(again([1, 2], [3, 4]), shots(3, 4), 'its house put others in their place');
  const read = car({ views: shots(1, 2) });
  const known = (c: AqCar) => aqSeenAgain(read, c, NOW).views;
  assert.deepEqual([known(car({ damage: null, photos: 0 })), known(car()), aqOnBlock(read, car({ room: true, photos: 0, photo: null })).views], [read.views, read.views, read.views], 'nothing else takes them away');
  assert.deepEqual(aqSeenAgain(car(), read, NOW).views, read.views);
  assert.ok(!('views' in aqSeenAgain(car(), car(), NOW)));
  // The same facts are the same text: nothing changed.
  assert.equal(JSON.stringify(aqSeenAgain(read, read, NOW)), JSON.stringify(read));
  assert.equal(JSON.stringify(aqSeenAgain(read, car(), NOW)), JSON.stringify(read));
  assert.equal(known(car({ name: '2015 KIA Optima', odometer: 70_000 })), undefined, 'another car under its number');
});

test('a page read before the addresses of its photos were taken there is to be read once more, unless such pages give a single one', () => {
  const store = openStore(':memory:');
  const keep = (lot: number, over: Record<string, unknown> = {}) => store.keepAqCars([car({ lot, ...over })], new Date(NOW).toISOString());
  const again = (now = NOW) => aqShownLots(store, index, book, now).flatMap(({ view: v }) => (v.reread ? [v.id] : []));
  keep(1);
  keep(2, { views: shots(1) });
  assert.deepEqual(again(), [1], 'one page is too few to tell');
  keep(2, { views: shots(1, 2, 3) });
  keep(3, { damage: null, photos: 0 });
  keep(4, { photos: 1 });
  keep(5);
  keep(6, { damage: null });
  assert.deepEqual(again(), [1, 5], 'its card says nothing of them, the one photo of a car is known, and a page nobody has read is no page to read again');
  assert.deepEqual(again(Date.parse(WED)), [1, 5], 'its sale has begun');
  assert.deepEqual(again(Date.parse(WED) + 30 * 3_600_000), [], 'it is over');
  keep(5, { views: shots(1, 2) });
  assert.deepEqual(again(), [1]);
  // Five pages tell: half of them give several.
  for (const lot of [11, 12]) keep(lot, { views: shots(1) });
  assert.deepEqual(again(), [1], 'two of four');
  keep(13, { views: [] });
  assert.deepEqual(again(), [], 'two of five');
  keep(14, { views: shots(1, 2) });
  assert.deepEqual(again(), [1]);
  // A car that has one photo says nothing of it.
  for (const lot of [15, 16, 17]) keep(lot, { photos: 1, views: shots(1) });
  assert.deepEqual(again(), [1]);
});

test('the same car under two names: its page words it longer than its card, or its meter was corrected', () => {
  const page = car({ name: '2021 JEEP Cherokee Latitude', odometer: 30_000, damage: ['Front End'] });
  const short = card({ name: '2021 JEEP Cherokee', odometer: 30_000, sale: null });
  assert.deepEqual(aqSeenAgain(page, short, NOW), page, 'its card takes nothing away');
  assert.deepEqual(aqSeenAgain(short, page, NOW).damage, ['Front End']);
  assert.equal(aqSeenAgain(short, page, NOW).model, page.model);
  // The meter as it was read last, with its unit; two wordings, one meter.
  const mended = aqSeenAgain(page, card({ name: '2021 JEEP Cherokee', odometer: 31_000, sale: null }), NOW);
  assert.deepEqual([mended.odometer, mended.unit, mended.damage, mended.sale?.at], [31_000, 'mi', ['Front End'], WED]);
  assert.deepEqual(aqSeenAgain(page, card({ name: '2021 JEEP KL Limited', odometer: 30_000, sale: null }), NOW).damage, ['Front End']);
  assert.equal(aqSeenAgain(page, card({ name: '2021 JEEP Compass', odometer: 12_000, sale: null }), NOW).sale, null, 'neither is the same: another car');

  // On the site, it stays in its sale when a list without a date shows it again.
  const store = openStore(':memory:');
  const later = '2026-12-23T14:20:00.000Z';
  store.keepAqCars([card({ name: '2021 JEEP Cherokee', odometer: 30_000 })], '2026-12-23T08:00:00.000Z');
  store.keepAqCars([car({ name: '2021 JEEP Cherokee Latitude', odometer: 30_000, damage: ['Front End'], sale: null })], later);
  store.keepAqCars([short], later);
  assert.deepEqual(aqShownLots(store, index, book, Date.parse(later)).map(({ view: v }) => [v.sale?.at, v.declared?.damage]), [[WED, ['Front End']]]);
  store.close();
});

test('the cars kept: their sale, the sales before it, their photo', () => {
  const store = openStore(':memory:');
  const time = (iso: string) => Date.parse(iso);
  const shown = (now: string) => aqShownLots(store, index, book, time(now));
  const SEEN = '2026-12-23T08:00:00.000Z';
  const kept = store.keepAqCars([car({ lot: 1 }), card({ lot: 2, start: 20_000 }), card({ lot: 3, sale: null })], SEEN);
  assert.deepEqual(kept.map((c) => [c.lot, c.pageAt]), [[1, SEEN], [2, null], [3, null]]);
  assert.deepEqual(shown(SEEN).map(({ view: v }) => [v.id, v.price, v.detailsAt, v.sale?.id]), [[1, 12_000, SEEN, 20261223], [2, 20_000, null, 20261223]], 'a car without a sale waits');
  assert.equal(store.lastAqSeenAt(), SEEN);
  assert.deepEqual([store.aqPhotoOf(1), store.aqPhotoOf(2), store.aqPhotoOf(9)], [PHOTO, null, null]);
  // Its page looked at for a while says the same: nothing moves.
  store.keepAqCars([car({ lot: 1 })], '2026-12-23T08:20:00.000Z');
  assert.equal(shown(SEEN)[0]?.view.detailsAt, SEEN);

  const sales = (now: string) => aqSalesOf(shown(now).map((x) => x.view), store.lastAqSeenAt(), time(now))!;
  assert.deepEqual(sales(SEEN), {
    name: AQ_NAME,
    at: '2026-12-23T08:20:00.000Z',
    cars: 2,
    sales: [{ id: 20261223, at: WED, endsAt: null, branch: 'ACA - Ind 2', cars: null, shown: 2 }],
  });
  // After the sale the cars stay a month, whatever became of them; the sale is no longer to come the day after.
  assert.equal(shown('2026-12-25T08:00:00.000Z').length, 2);
  assert.deepEqual([sales('2026-12-25T08:00:00.000Z').cars, sales('2026-12-25T08:00:00.000Z').sales], [0, []]);
  assert.equal(shown('2027-01-25T08:00:00.000Z').length, 0);

  // Car 2 is back in the next sale, dearer or not: the site says it was in one before.
  store.keepAqCars([card({ lot: 2, start: 17_000, sale: at(SAT, false) })], '2026-12-24T08:00:00.000Z');
  const back = shown('2026-12-24T08:00:00.000Z').find((x) => x.car.lot === 2)!.view;
  assert.deepEqual([back.sale?.at, back.price, back.sale?.passes], [SAT, 17_000, [{ at: WED, start: 20_000 }]]);
  // Somebody had followed that sale in its room: how far the bids went, without the seller's yes.
  store.saveHallCars('aq', [{ sale: 20261223, car: 2, run: 8, up: WED, done: WED, bid: 21_500, green: false, greenBid: null, lane: null }], '2026-12-24T08:00:00.000Z');
  assert.deepEqual(shown('2026-12-24T08:00:00.000Z').find((x) => x.car.lot === 2)!.view.sale?.passes, [{ at: WED, start: 20_000, bid: 21_500, green: false }]);
  // Taken out of a sale before it began: that one does not count.
  store.keepAqCars([car({ lot: 2, sale: at('2026-12-28T13:15:00.000Z') })], '2026-12-24T09:00:00.000Z');
  assert.deepEqual(store.aqRuns().get(2)?.map((r) => r.at), [WED, '2026-12-28T13:15:00.000Z']);
  // Another car under the same number has no past.
  store.keepAqCars([card({ lot: 2, name: '2018 HONDA Civic', sale: at(SAT, false) })], '2026-12-24T10:00:00.000Z');
  assert.deepEqual(store.aqRuns().get(2)?.map((r) => r.at), [SAT]);
  assert.deepEqual(aqSalesOf([], null, NOW), undefined, 'nothing read yet');
  store.close();
});

test("a list's date is believed until the cars' own pages say otherwise", () => {
  const store = openStore(':memory:');
  const T = '2026-12-20T08:00:00.000Z';
  const cars = [1, 2, 3, 4, 5, 6, 7, 8].map((lot) => card({ lot }));
  store.keepAqCars(cars, T);
  const count = () => aqShownLots(store, index, book, NOW).length;
  store.keepAqCars([car({ lot: 1 })], T);
  store.keepAqCars([car({ lot: 2, sale: at(SAT) })], T);
  assert.equal(count(), 8, 'one car moved to another sale says nothing of the others');
  store.keepAqCars([car({ lot: 3, sale: at(SAT) })], T);
  assert.deepEqual(aqShownLots(store, index, book, NOW).map((x) => x.car.lot), [1, 2, 3], 'the lists mix the sales: only the pages are believed');
  store.close();
});

test('a list, or the page of another car, may come with a sale long over: it says nothing of the sale of a car', () => {
  const HOUR = 3_600_000;
  const START = Date.parse(WED);
  const by = (own: boolean, now: number) => aqCarOf(sent({ sale: at(WED, own) }), now)!.sale?.at;
  assert.deepEqual([by(false, START + 12 * HOUR - 1), by(false, START + 12 * HOUR)], [WED, undefined], 'its sale may still be on that night');
  assert.deepEqual([by(true, START + 48 * HOUR - 1), by(true, START + 48 * HOUR)], [WED, undefined], 'its own page tells where it was for two days');
  // Dated by lists alone, a car goes from one sale to another as they say, but from no sale to come to one that has begun.
  const store = openStore(':memory:');
  const list = (sale: object) => store.keepAqCars([card({ sale })], new Date(START - HOUR).toISOString())[0]!.sale;
  assert.deepEqual([list(at(WED, false)), list(at(SAT, false)), list(at(WED, false))], [at(WED, false), at(SAT, false), at(WED, false)], 'both are to come');
  const evening = new Date(START + HOUR).toISOString();
  const again = (sale: object) => store.keepAqCars([card({ sale })], evening)[0]!.sale;
  assert.deepEqual([again(at(SAT, false)), again(at(WED, false))], [at(SAT, false), at(SAT, false)], 'one has begun');
  // Nor does a list take it back from the sale its own page gave, once that one has begun.
  const late = new Date(Date.parse(SAT) + HOUR).toISOString();
  const passed = (own: boolean, sale: string) => store.keepAqCars([car({ lot: 77, sale: at(sale, own) })], late)[0]!.sale;
  const SUN = '2026-12-27T13:15:00.000Z';
  assert.deepEqual([passed(true, SAT), passed(false, WED), passed(false, SUN)], [at(SAT), at(SAT), at(SUN, false)], 'only to a later one');
  // A list that does not say the yard leaves the one known of that sale, and of no other.
  const bare = (sale: string) => ({ at: sale, place: null, own: false });
  assert.deepEqual([again(bare(SAT)), again(bare('2026-12-27T13:15:00.000Z'))], [at(SAT, false), bare('2026-12-27T13:15:00.000Z')]);
  store.close();
});

const [ONE, TWO] = ['a1b2'.repeat(6), 'c3d4'.repeat(6)];
test('the day of the sale a list shows without its date: by the pages of its cars, else by its number, else by the day of the week in its title', () => {
  // Friday 15 January 2027, two in the afternoon in the Emirates.
  const FRI = Date.parse('2027-01-15T10:00:00.000Z');
  const day = (title: string | null, { own = [], rooms = [], days = [], now = FRI }: { own?: string[]; rooms?: [string, string][]; days?: string[]; now?: number } = {}) =>
    aqDayOf({ room: ONE, title }, { own, rooms: new Map(rooms), days: days.map((d): AqDay => ({ day: d, place: null, time: null })) }, now)?.slice(8) ?? null;
  const titled = (word: string) => day(`Onsite & Online Auction (${word})`);
  assert.deepEqual(['Friday', 'saturday', 'SUNDAY', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'].map(titled), ['15', '16', '17', '18', null, null, null], 'of the days to come, not of a week ahead');
  // As a hand types them, in either language; not one that may be another.
  assert.deepEqual(['Firday', 'Saterday', 'Sundday', 'الجمعة', 'الأحد', 'الاحد', 'الإثنين'].map(titled), ['15', '16', '17', '15', '17', '17', '18']);
  assert.deepEqual(['Wensday', 'Wendesday', 'Thursay', 'Thusday', 'Tusday', 'Thuesday', 'Tursday'].map((word) => day(word, { now: FRI + 4 * 86_400_000 })), ['20', '20', null, '21', '19', null, null]);
  for (const none of [null, '', 'Online Auction', 'Friday & Saturday', 'Sanday', 'Suturday', 'Holiday', 'Someday']) assert.equal(day(none), null, String(none));
  // That evening it is still today's; its sale may go on after midnight, and is over in the morning.
  const at = (time: string) => day('Friday', { now: Date.parse(`2027-01-${time}:00.000Z`) });
  assert.deepEqual([at('15T19:00'), at('15T21:00'), at('16T07:59'), at('16T08:00')], ['15', '15', '15', null]);
  // Its calendar has no sale that day, and goes further: the title is wrong. One that stops before says nothing of it.
  assert.deepEqual([day('Saturday', { days: ['2027-01-17'] }), day('Saturday', { days: ['2027-01-16', '2027-01-17'] }), day('Saturday', { days: ['2027-01-15'] })], [null, '16', '16']);
  // The sale of that number is known, whatever its title says; not once it is over, nor another number.
  assert.deepEqual([day('Saturday', { rooms: [['2027-01-15', TWO], ['2027-01-17', ONE]] }), day('Saturday', { rooms: [['2027-01-14', ONE], ['2027-01-17', TWO]] }), day(null, { rooms: [['2027-01-15', ONE]] })], ['17', '16', '15']);
  // Before anything else, what the pages of more than half of its cars say; a few of them at least.
  const own = (...of: [string, number][]) => of.flatMap(([d, n]) => Array<string>(n).fill(`2027-01-${d}`));
  const rooms: [string, string][] = [['2027-01-17', ONE]];
  assert.deepEqual([day('Saturday', { rooms, own: own(['18', 3]) }), day('Saturday', { rooms, own: own(['18', 2]) })], ['18', '17']);
  assert.deepEqual([day('Saturday', { rooms, own: own(['16', 2], ['18', 3]) }), day('Saturday', { rooms, own: own(['16', 3], ['18', 3]) })], ['18', '17']);
});

test('the cars of a list that does not say when its sale is go to the one found out; nothing of that list is kept', () => {
  const store = openStore(':memory:');
  const now = Date.parse('2027-01-15T10:00:00.000Z');
  const T = new Date(now).toISOString();
  const list = { room: ONE, title: 'Onsite & Online Auction (Saturday)' };
  const listed = (lot: number, over: Record<string, unknown> = {}) => aqCarOf(sent({ lot, sale: null, damage: null, list, ...over }), now)!;
  const [d15, d16, d17] = ['15', '16', '17'].map((d) => `2027-01-${d}T13:15:00.000Z`);
  const on = (sale: string | undefined, place: string | null = null) => ({ at: sale, place, own: false });
  // The words of the list are checked as the others are.
  assert.deepEqual([listed(1).list, listed(1, { list: { ...list, title: 'Call 050 123 4567' } }).list, listed(1, { sale: at(d16!) }).list], [list, { room: ONE, title: null }, list]);
  for (const odd of [null, 'x', {}, { room: 'A1B2', title: 'Friday' }, { room: `${ONE}0` }, { title: 'Friday' }]) assert.ok(!('list' in listed(1, { list: odd })), JSON.stringify(odd));

  const first = store.aqListed([listed(1), listed(2), car({ lot: 3, sale: null })], T);
  assert.deepEqual([first.cars.map((c) => c.sale), first.room], [[on(d16), on(d16), null], { day: '2027-01-16', room: ONE }], 'the third was not in that list');
  assert.ok(first.cars.every((c) => !('list' in c)));
  // With the yard and the hour its calendar announces that day.
  store.keepAqDays(calendar([{ day: '2027-01-16', place: SAJAA, time: '18:00' }, { day: '2027-01-17', place: IND2 }])!, T);
  const known = store.aqListed([listed(1), listed(2)], T).cars;
  assert.deepEqual(known.map((c) => c.sale), Array(2).fill(on('2027-01-16T14:00:00.000Z', SAJAA)));
  store.keepAqCars(known, T);
  // The pages of three of its cars say another day: the whole list goes there. What is known of their sale stays when nothing tells.
  for (const lot of [5, 6, 7]) store.keepAqCars([aqCarOf(sent({ lot, sale: at(d17!) }), now)!], T);
  const moved = store.aqListed([1, 5, 6, 7].map((lot) => listed(lot)), T);
  assert.deepEqual([moved.cars.map((c) => c.sale), moved.room], [Array(4).fill(on(d17, IND2)), { day: '2027-01-17', room: ONE }]);
  // Not the pages of a sale that has begun, since when its cars may be in another; nor what lists alone have said of their sale.
  for (const lot of [11, 12, 13]) store.keepAqCars([aqCarOf(sent({ lot, sale: at('2027-01-14T13:15:00.000Z') }), now)!], T);
  for (const lot of [14, 15, 16]) store.keepAqCars([aqCarOf(sent({ lot, sale: at(d17!, false) }), now)!], T);
  for (const lots of [[11, 12, 13], [14, 15, 16]])
    assert.deepEqual(store.aqListed(lots.map((lot) => listed(lot)), T).cars.map((c) => c.sale), Array(3).fill(on('2027-01-16T14:00:00.000Z', SAJAA)), String(lots));
  const untold = { ...list, title: 'Online Auction' };
  const none = store.aqListed([listed(8, { list: untold }), listed(9, { list: untold, sale: at(d15!) })], T);
  assert.deepEqual([none.cars.map((c) => c.sale), none.room], [[null, at(d15!)], null]);
  // The number of a sale that a page gave with its day (../../server/src/halls.ts) tells it too; not once that sale is over.
  store.saveHallRoom('aq', 20270115, TWO);
  const by = (when: string) => store.aqListed([listed(8, { list: { room: TWO, title: null } })], when);
  assert.deepEqual([by('2027-01-16T01:14:59.000Z').cars[0]!.sale, by('2027-01-16T01:15:00.000Z')], [on(d15), { cars: [listed(8)].map(({ list: _, ...c }) => c), room: null }]);
  store.close();
});

test('when a sale starts: by the last page sure of it, else the earliest hour said, and never later than the hour expected', () => {
  const start = (...said: [at: string, read?: number][]) => aqStartOf('2026-12-23', said.map(([hour, read]) => ({ at: `2026-12-23T${hour}:00.000Z`, ...(read && { read }) })));
  const on = (hour: string, read?: number) => ({ at: `2026-12-23T${hour}:00.000Z`, ...(read && { read }) });
  assert.deepEqual(start(), on('13:15'), 'its usual hour, 17:15 in the Emirates');
  // The count of a page left in the background falls behind: the hour worked out from it comes later and later.
  assert.deepEqual([start(['13:40']), start(['13:50'], ['13:15']), start(['18:30'])], [on('13:15'), on('13:15'), on('13:15')]);
  assert.deepEqual(start(['12:30'], ['13:15']), on('12:30'), 'a count never runs ahead');
  // A page just opened, or whose house wrote the hour, is sure of it; one opened before the hour was changed is not believed any more.
  assert.deepEqual([start(['14:00', 5]), start(['14:00', 5], ['13:15']), start(['14:00', 5], ['12:00'])], [on('14:00', 5), on('14:00', 5), on('14:00', 5)]);
  assert.deepEqual([start(['14:00', 5], ['13:15', 9]), start(['13:15', 9], ['14:00', 5])], [on('13:15', 9), on('13:15', 9)]);
  // The hour the calendar gives is the one expected that day.
  const said = [on('14:20')];
  assert.deepEqual([aqStartOf('2026-12-23', said, '18:00'), aqStartOf('2026-12-23', said, null), aqStartOf('2026-12-23', [], '16:30')], [on('14:00'), on('13:15'), on('12:30')]);
});

test('since when a page says the hour of its sale: a moment gone by, or nothing', () => {
  const read = (v: unknown) => car({ sale: { ...at(WED), read: v } }).sale;
  assert.deepEqual(read(NOW - 60_000), { ...at(WED), read: NOW - 60_000 });
  assert.deepEqual(read(NOW + 60_000), { ...at(WED), read: NOW }, 'a clock ahead of ours');
  for (const odd of [undefined, null, 0, -5, 1.5, String(NOW), NOW + 365 * 86_400_000]) assert.deepEqual(read(odd), at(WED), String(odd));
});

test('all the cars of a sale have its hour: a count that falls behind moves none, a page sure of another hour moves them all', () => {
  const store = openStore(':memory:');
  const [T, NIGHT] = ['2026-12-22T14:00:00.000Z', '2026-12-22T21:00:00.000Z'];
  const hours = () => aqShownLots(store, index, book, Date.parse(NIGHT)).map(({ view: v }) => [v.id, v.sale!.at.slice(5, 16), v.price]);
  const LATE = '2026-12-23T17:40:00.000Z';
  const by = (sale: string, over: Record<string, unknown> = {}) => ({ ...at(sale), ...over });
  store.keepAqCars([car({ lot: 1 }), card({ lot: 2 }), card({ lot: 3, start: 9_000 }), card({ lot: 4, sale: at(SAT, false) })], T);
  const was = [[1, '12-23T13:15', 12_000], [2, '12-23T13:15', 12_000], [3, '12-23T13:15', 9_000], [4, '12-26T13:15', 12_000]];
  assert.deepEqual(hours(), was);
  // The page of the first one stayed open all evening, its cars below it: its count is hours behind.
  const kept = store.keepAqCars([car({ lot: 1, sale: by(LATE) }), card({ lot: 2, sale: by(LATE, { own: false }) })], NIGHT);
  assert.deepEqual([kept.map((c) => c.sale?.at), hours()], [[WED, WED], was]);
  assert.deepEqual(store.knownAqCars([car({ lot: 1, sale: by(LATE) })], NIGHT)[0]!.sale, by(WED), 'nor when nothing is kept');
  // A page opened a while ago said the same hour, and was sure of it: one that is not, earlier or later, changes nothing.
  const [MOVED, READ] = ['2026-12-23T14:00:00.000Z', Date.parse(NIGHT)];
  const opened = (lot: number, sale: object, start = 12_000) => aqCarOf(sent({ lot, start, sale }), READ + 60_000)!;
  store.keepAqCars([opened(1, by(WED, { read: READ - 7_200_000 }))], NIGHT);
  store.keepAqCars([card({ lot: 2, sale: by('2026-12-23T12:30:00.000Z', { own: false }) })], NIGHT);
  assert.deepEqual(hours(), was);
  // An answer alone, by a page opened now that says another hour, moves no car kept.
  assert.deepEqual([store.knownAqCars([opened(1, by(MOVED, { read: READ }))], NIGHT)[0]!.sale, hours()], [by(MOVED, { read: READ }), was]);
  // One opened now says another hour: the whole sale goes there, its other cars too, with what they were in; not the next sale.
  store.keepAqCars([opened(1, by(MOVED, { read: READ }))], NIGHT);
  const now = was.map(([lot, day, price]) => [lot, lot === 4 ? day : '12-23T14:00', price]);
  assert.deepEqual(hours(), now);
  assert.deepEqual([1, 2, 3, 4].map((lot) => store.aqRuns().get(lot)?.map((r) => r.at)), [[MOVED], [MOVED], [MOVED], [SAT]]);
  // What the pages opened before it say changes nothing any more, sure of it or not.
  store.keepAqCars([opened(2, by(WED, { read: READ - 1 })), card({ lot: 3, start: 9_000, sale: by(WED, { own: false }) })], NIGHT);
  assert.deepEqual(hours(), now);
  // Said again by a page opened since: nothing new for a car that had it.
  const before = JSON.stringify(store.aqShownCars(T));
  store.keepAqCars([opened(1, by(MOVED, { read: READ + 60_000 }))], '2026-12-22T21:05:00.000Z');
  assert.equal(JSON.stringify(store.aqShownCars(T)), before);
  store.close();
});

test('a server that starts puts the sales back at their hour, and counts anew the lists found wrong by a late one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aq-hours-'));
  const path = join(dir, 'raynlens.db');
  const first = openStore(path);
  first.keepAqCars([1, 2, 3, 4].map((lot) => card({ lot })), '2026-12-22T14:00:00.000Z');
  first.keepAqCars([card({ lot: 5, sale: at(SAT, false) }), card({ lot: 6, sale: at('2026-12-20T13:15:00.000Z', false) })], '2026-12-19T14:00:00.000Z');
  first.close();
  // As they were kept before a sale had one hour for all its cars: some later than others, and two lists taken for wrong.
  const db = new DatabaseSync(path);
  for (const [lot, sale] of [[1, '2026-12-23T13:50:00.000Z'], [2, '2026-12-23T13:50:00.000Z'], [3, '2026-12-23T17:40:00.000Z'], [6, '2026-12-20T15:00:00.000Z']] as const) {
    db.prepare("UPDATE aq_cars SET sale_at = ?, car = json_set(car, '$.sale.at', ?) WHERE lot = ?").run(sale, sale, lot);
    db.prepare('UPDATE aq_runs SET sale_at = ? WHERE lot = ?').run(sale, lot);
  }
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('aq.lists', ?)").run(JSON.stringify({ right: 1, wrong: 2 }));
  db.close();
  const store = openStore(path);
  const hours = () => aqShownLots(store, index, book, Date.parse('2026-12-22T21:00:00.000Z')).map(({ view: v }) => [v.id, v.sale!.at.slice(5, 16)]);
  assert.deepEqual(hours(), [], 'none is believed');
  store.settleAqSales('2026-12-22');
  assert.deepEqual(hours(), [[6, '12-20T15:00'], [1, '12-23T13:15'], [2, '12-23T13:15'], [3, '12-23T13:15'], [4, '12-23T13:15'], [5, '12-26T13:15']], 'a sale of the days before stays as it is');
  assert.deepEqual([1, 2, 3, 4].map((lot) => store.aqRuns().get(lot)), Array(4).fill([{ at: WED, start: 12_000 }]));
  // Once they are, nothing changes any more: what is counted since then stays.
  store.keepAqCars([car({ lot: 1, sale: at(SAT) }), car({ lot: 2, sale: at(SAT) })], '2026-12-22T21:00:00.000Z');
  assert.deepEqual(hours().map(([lot]) => lot), [1, 2], 'the lists were wrong twice');
  store.settleAqSales('2026-12-22');
  assert.deepEqual(hours().map(([lot]) => lot), [1, 2]);
  store.close();
  rmSync(dir, { recursive: true });
});

test('the car on the block of the live room: its sheet there gives its damage, the rest stays as it was known', () => {
  const store = openStore(':memory:');
  store.keepAqCars([card({ lot: 1, name: '2021 JEEP Cherokee', odometer: 30_000, run: 7, start: 20_000 })], '2026-12-23T08:00:00.000Z');
  // The room names the car shorter, and says neither its sale nor its prices.
  const seen = aqCarOf({ lot: 1, name: '2021 Jeep Cherokee Limited', odometer: 30_100, unit: 'km', damage: ['FRONT END'], state: ['Run and Drive'], run: 7, room: true }, Date.parse('2026-12-23T14:00:00.000Z'))!;
  const known = store.keepAqCars([seen], '2026-12-23T14:00:00.000Z')[0]!;
  assert.deepEqual([known.damage, known.state, known.odometer], [['FRONT END'], ['Run and Drive'], 30_100]);
  assert.deepEqual([known.make, known.model, known.start, known.run, known.sale?.at], ['JEEP', 'Cherokee', 20_000, 7, WED]);
  assert.equal('room' in known, false, 'the look itself is not kept');
  assert.equal(view(known).repairs?.basis, 'damage');
  // A card seen later knows nothing of the damage: it stays.
  const after = store.keepAqCars([card({ lot: 1, name: '2021 JEEP Cherokee', odometer: 30_000, run: 7 })], '2026-12-23T14:05:00.000Z')[0]!;
  assert.deepEqual(after.damage, ['FRONT END']);
  // A car the store does not have is answered, not kept: its sale is not told there.
  const other = store.keepAqCars([{ ...seen, lot: 2 }], '2026-12-23T14:10:00.000Z')[0]!;
  assert.deepEqual([other.lot, other.sale, 'room' in other], [2, null, false]);
  assert.equal(store.aqShownCars('2026-12-23T00:00:00.000Z').some((c) => c.lot === 2), false);
  store.close();
});

// ---------------------------------------------------------------- its calendar

/** 14:00 in the Emirates, on a Monday. */
const MON = Date.parse('2027-01-04T10:00:00.000Z');
const SAJAA = 'ACA - Al Sajaa';
const IND2 = 'ACA - Ind 2';
const calendar = (sales: unknown[], over: Record<string, unknown> = {}) => aqCalendarOf({ from: '2027-01-04', to: '2027-01-20', sales, ...over }, MON);

test('its calendar, checked day by day', () => {
  assert.deepEqual(calendar([{ day: '2027-01-06', place: IND2 }, { day: '2027-01-04', place: SAJAA, time: '17:15' }]), {
    from: '2027-01-04',
    to: '2027-01-20',
    sales: [
      { day: '2027-01-04', place: SAJAA, time: '17:15' },
      { day: '2027-01-06', place: IND2, time: null },
    ],
  });
  assert.deepEqual(calendar([])?.sales, [], 'a calendar without a sale is one');
  // A day outside it, a day said twice, an hour that is none, a place that could be a person's number.
  const odd = calendar([
    { day: '2027-01-21', place: SAJAA },
    { day: '2027-01-03', place: SAJAA },
    { day: '2027-01-05', place: SAJAA, time: '25:00' },
    { day: '2027-01-05', place: IND2 },
    { day: '2027-01-07', place: 'call 050 123 4567' },
    { day: 'Friday', place: SAJAA },
    null,
    7,
  ]);
  assert.deepEqual(odd?.sales, [
    { day: '2027-01-05', place: SAJAA, time: null },
    { day: '2027-01-07', place: null, time: null },
  ]);
  for (const over of [{ from: '2027-01-02' }, { to: '2027-09-01' }, { from: '2027-01-20', to: '2027-01-04' }, { from: 'today' }, { sales: 'none' }, { sales: Array(101).fill({}) }])
    assert.equal(calendar([], over), null, JSON.stringify(over));
  for (const bad of [null, 'text', 5, [], {}]) assert.equal(aqCalendarOf(bad, MON), null);
});

test('the numbers of its live rooms, a day at a time: one that is said two ways is said by nobody', () => {
  const [one, two] = ['a1b2'.repeat(6), 'c3d4'.repeat(6)];
  const rooms = (...said: unknown[]) => aqRoomsOf({ rooms: said }, MON);
  assert.deepEqual(rooms({ day: '2027-01-04', room: one, vin: 'SECRET-VIN' }, { day: '2027-01-06', room: two }, { day: '2027-01-04', room: one }), [
    { day: '2027-01-04', room: one },
    { day: '2027-01-06', room: two },
  ]);
  assert.deepEqual(rooms({ day: '2027-01-05', room: one }, { day: '2027-01-05', room: two }, { day: '2027-01-06', room: two }), [{ day: '2027-01-06', room: two }]);
  // Yesterday's sale may still be on after midnight; before it, and far ahead, there is none to lead to.
  assert.deepEqual(rooms(...['2027-01-02', '2027-01-03', '2027-04-04', '2027-04-05', '2027-02-30'].map((day) => ({ day, room: one })))?.map((r) => r.day), ['2027-01-03', '2027-04-04']);
  for (const room of [one.toUpperCase(), one.slice(1), `${one}0`, `${one}\n`, '../../', 12, null, undefined]) assert.deepEqual(rooms({ day: '2027-01-04', room }), [], String(room));
  for (const bad of [null, 'text', 5, [], {}, { rooms: 'none' }, { rooms: Array(101).fill({ day: '2027-01-04', room: one }) }]) assert.equal(aqRoomsOf(bad, MON), null);
});

test('the sales its calendar announces show before any of their cars; the cars then say more', () => {
  const store = openStore(':memory:');
  const SEEN = new Date(MON).toISOString();
  const salesAt = (now: number) => aqSalesOf(aqShownLots(store, index, book, now).map((l) => l.view), store.lastAqSeenAt(), now, store.aqDays(new Date(now + 4 * 3_600_000).toISOString().slice(0, 10)));
  assert.equal(salesAt(MON), undefined);
  assert.equal(store.keepAqDays(calendar([{ day: '2027-01-04', place: SAJAA }, { day: '2027-01-05', place: IND2 }, { day: '2027-01-06', place: SAJAA, time: '18:00' }])!, SEEN), true);
  assert.deepEqual(salesAt(MON), {
    name: AQ_NAME,
    at: null,
    cars: 0,
    sales: [
      // The calendar gives the day alone: the hour is the house's usual one, and said to be.
      { id: 20270104, at: '2027-01-04T13:15:00.000Z', endsAt: null, branch: SAJAA, cars: null, shown: 0, usual: true },
      { id: 20270105, at: '2027-01-05T13:15:00.000Z', endsAt: null, branch: IND2, cars: null, shown: 0, usual: true },
      { id: 20270106, at: '2027-01-06T14:00:00.000Z', endsAt: null, branch: SAJAA, cars: null, shown: 0 },
    ],
  });
  // A car of the second sale: its page says the hour.
  store.keepAqCars([aqCarOf(sent({ sale: { at: '2027-01-05T12:30:00.000Z', place: IND2, own: true } }), MON)!], SEEN);
  assert.deepEqual(salesAt(MON)?.sales.map((s) => [s.id, s.at, s.shown, s.usual]), [
    [20270104, '2027-01-04T13:15:00.000Z', 0, true],
    [20270105, '2027-01-05T12:30:00.000Z', 1, undefined],
    [20270106, '2027-01-06T14:00:00.000Z', 0, undefined],
  ]);
  // The next days, the sales of the days before go.
  assert.deepEqual(salesAt(Date.parse('2027-01-06T10:00:00.000Z'))?.sales.map((s) => s.id), [20270106]);
  store.close();
});

test('its calendar read again: a sale moved, called off, added; nothing changed says so', () => {
  const store = openStore(':memory:');
  const SEEN = new Date(MON).toISOString();
  const days = () => store.aqDays('2027-01-01').map((d) => [d.day.slice(8), d.place, d.time]);
  const first = [{ day: '2027-01-05', place: IND2, time: '17:15' }, { day: '2027-01-06', place: SAJAA }];
  assert.equal(store.keepAqDays(calendar(first)!, SEEN), true);
  assert.equal(store.keepAqDays(calendar(first)!, SEEN), false);
  // The hour known stays while the yard is the same.
  assert.equal(store.keepAqDays(calendar([{ day: '2027-01-05', place: IND2 }, first[1]])!, SEEN), false);
  assert.deepEqual(days(), [['05', IND2, '17:15'], ['06', SAJAA, null]]);
  assert.equal(store.keepAqDays(calendar([{ day: '2027-01-05', place: SAJAA }, { day: '2027-01-08', place: IND2 }])!, SEEN), true);
  assert.deepEqual(days(), [['05', SAJAA, null], ['08', IND2, null]]);
  // A shorter calendar says nothing of the days after it; a later one forgets the days before.
  assert.equal(store.keepAqDays(calendar([{ day: '2027-01-06', place: SAJAA }], { from: '2027-01-05', to: '2027-01-07' })!, SEEN), true);
  assert.deepEqual(days(), [['06', SAJAA, null], ['08', IND2, null]]);
  assert.equal(store.keepAqDays(calendar([{ day: '2027-01-08', place: IND2 }], { from: '2027-01-07' })!, SEEN), false);
  assert.deepEqual(days(), [['08', IND2, null]]);
  store.close();
});
