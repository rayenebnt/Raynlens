import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexListings } from '../src/compare.ts';
import { AED_PER_USD, aedOf, PL_FEE, PL_LIST, PL_MAX_CARS, PL_NAME, plAuction, plBidRead, plCarOf, plCarsOf, plId, plKeeps, plRef, plSeenAgain, type PlCar } from '../src/plc.ts';
import { TYPICAL_MIN } from '../src/repairs.ts';
import type { ResaleListing } from '../src/resale.ts';
import { openStore } from '../src/store.ts';
import { PL_FEES, plLotView, plOfEa, plOfOwn, plOwnLot, plSalesOf, plShownLots, repairBookOf, SALE_FEE, withDamage, type SnapshotLot } from '../src/view.ts';

const NOW = Date.parse('2026-12-20T08:00:00.000Z');
const AT = new Date(NOW).toISOString();
const PAGE = 'https://plc.auction/auction/lot/toyota-corolla-2020-41-12345678';
/** The end of one of its auctions. */
const WED = '2026-12-23T14:00:00.000Z';
const SAT = '2026-12-26T14:00:00.000Z';

/** A car as the extension sends it from its own page: one of Copart's, in Dubai. */
const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  from: 41,
  ref: '12345678',
  country: 'AE',
  name: '2020 Toyota Corolla',
  km: 80_000,
  fuel: 'Gasoline',
  body: 'Sedan',
  gearbox: 'Automatic',
  color: 'White',
  keys: true,
  damage: [],
  state: [],
  bid: 1_000,
  price: null,
  endsAt: WED,
  over: false,
  house: 'Copart UAE',
  place: 'Dubai',
  photos: 12,
  page: true,
  url: PAGE,
  ...over,
});
const car = (over: Record<string, unknown> = {}) => plCarOf(sent(over), NOW)!;
/** The same as its card in a list shows it. */
const card = (over: Record<string, unknown> = {}) =>
  car({ fuel: null, body: null, gearbox: null, color: null, keys: null, damage: undefined, photos: 1, page: false, ...over });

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
const view = (c: Parameters<typeof plLotView>[0], now = NOW) => plLotView(c, index, book, new Date(now))!;

test('only the cars the page shows in the Emirates', () => {
  // Wherever PLC Auction has them from: its own (52) are in several countries.
  for (const from of [41, 42, 43, 44, 45, 47, 48, 52]) assert.equal(car({ from, url: null })?.from, from);
  for (const country of ['US', 'PL', 'ae', 'UAE', '', 41, true, null, undefined]) assert.equal(plCarOf(sent({ from: 52, url: null, country }), NOW), null, String(country));
  // What is no number of its addresses.
  for (const from of [0, 141, '41', null, undefined]) assert.equal(plCarOf(sent({ from }), NOW), null, String(from));
  assert.deepEqual(plCarsOf({ cars: [sent({ country: 'US' }), sent()] }, NOW)?.map(plRef), ['41-12345678']);
});

test('what the extension sends is checked field by field', () => {
  assert.deepEqual(car(), {
    from: 41,
    ref: '12345678',
    year: 2020,
    make: 'Toyota',
    model: 'Corolla',
    km: 80_000,
    fuel: 'Gasoline',
    body: 'Sedan',
    gearbox: 'Automatic',
    color: 'White',
    keys: true,
    damage: [],
    state: [],
    bid: 1_000,
    price: null,
    endsAt: WED,
    over: false,
    house: 'Copart',
    place: 'Dubai',
    photos: 12,
    page: true,
    url: PAGE,
  });
  const HEX = '0123456789abcdef01234567';
  for (const ref of ['1234', '123456789', HEX, `${HEX}89abcdef`]) assert.equal(car({ ref, url: null }).ref, ref);
  for (const bad of [null, 'text', {}, sent({ ref: 12345678 }), sent({ ref: '123' }), sent({ ref: '1234567890' }), sent({ ref: `${HEX}8` }), sent({ ref: HEX.toUpperCase() }), sent({ name: null }), sent({ name: '2020 Toyota' })])
    assert.equal(plCarOf(bad, NOW), null);
  const odd = car({ km: -5, bid: 1.5, price: 0, keys: 'Yes', photos: 9_999, fuel: 'N/A', color: 'x'.repeat(31), over: 'yes', page: 1 });
  assert.deepEqual([odd.km, odd.bid, odd.price, odd.keys, odd.photos, odd.fuel, odd.color, odd.over, odd.page], [null, null, null, null, 0, null, null, false, false]);
  assert.equal(car({ damage: undefined }).damage, null, 'a card may not show the damage');
  assert.deepEqual(car({ damage: ['Not Damaged'] }).damage, [], 'said to have none');
  assert.deepEqual(car({ damage: ['Front End', 'Front End', '-', 7, 'Minor Dent/Scratches'] }).damage, ['Front End', 'Minor Dent/Scratches']);
  assert.deepEqual([car({ name: '2021 Infinity QX80' }).make, car({ name: '2021 INFINITI QX80' }).make], ['Infiniti', 'INFINITI']);
  // The house that sells the car: known by its number; the words of the page for the others.
  assert.deepEqual([car({ from: 48, url: null, house: null }).house, car({ from: 52, url: null, house: null }).house], ['Khaleej Auction', null]);
  assert.deepEqual([car({ from: 44, url: null }).house, car({ from: 47, url: null, house: 'Some Auctions' }).house, car({ from: 47, url: null, house: undefined }).house], ['Emirates Auction', 'Some Auctions', null]);
});

test('nothing private gets through, whatever field it comes in', () => {
  const SECRET = ['JTTEST12345678901', '1HGCM*******04352', '+971 50 000 0000', '0500000000', 'secret@example.com', 'https://example.com/me', 'Dubai plate A 12345', 'PLATE 777'];
  for (const s of SECRET) {
    const c = plCarOf(sent({ from: 47, url: null, fuel: s, body: s, gearbox: s, color: s, place: s, house: s, damage: [s, `Front End ${s}`], state: [s] }), NOW)!;
    assert.deepEqual([c.fuel, c.body, c.gearbox, c.color, c.place, c.house, c.damage, c.state], [null, null, null, null, null, null, [], []], s);
    assert.equal(plCarOf(sent({ name: `2020 Toyota Corolla ${s}` }), NOW), null, s);
  }
  // Fields it does not know are not there at all.
  const extra = JSON.stringify(plCarOf(sent({ vin: 'SECRET-VIN', seller: 'SECRET-NAME', user: 'SECRET-USER', deposit: 999_999 }), NOW));
  assert.doesNotMatch(extra, /SECRET|999999/);
});

test("the address of the car's own page, never one with its chassis number", () => {
  const at = (path: string) => `https://plc.auction${path}`;
  for (const url of [PAGE, at('/es/auction/lot/toyota-corolla-2020-41-12345678'), at('/auction/lot/41-12345678')]) assert.equal(car({ url }).url, url);
  // The first eleven characters are shared by every car of its model, year and plant: Copart shows no more.
  const shared = at('/auction/lot/toyota-corolla-2020-1hgcm82633a-41-12345678');
  assert.equal(car({ url: shared }).url, shared);
  for (const url of [
    at('/auction/lot/toyota-corolla-2020-1hgcm82633a004352-41-12345678'),
    at('/auction/lot/toyota-corolla-2020-1hgcm82633a0-41-12345678'),
    at('/auction/lot/toyota-corolla-2020-12345678901234567-41-12345678'),
    // Another car's, another site's, or no address of a car.
    at('/auction/lot/toyota-corolla-2020-41-12345679'), at('/auction/lot/toyota-corolla-2020-44-12345678'), PAGE.replace('plc.auction', 'example.com'),
    PAGE.replace('https', 'http'), `${PAGE}?a=1`, `${PAGE}"x`, PL_LIST, 'javascript:alert(1)', 7, null,
  ]) assert.equal(car({ url }).url, null, String(url));
  // At the others, no piece of a chassis number is let through: the link then leads to the list.
  const other = car({ from: 47, ref: '0123456789abcdef01234567', url: at('/auction/lot/toyota-corolla-2020-1hgcm82633a-47-0123456789abcdef01234567') });
  assert.equal(other.url, null);
  assert.equal(view(other).url, PL_LIST);
  assert.equal(view(car()).url, PAGE);
});

test('the end of its auction, or nothing', () => {
  assert.equal(car({ endsAt: '2026-12-23T18:00:00+04:00' }).endsAt, WED);
  for (const endsAt of ['2020-01-01T00:00:00.000Z', '2028-01-01T00:00:00.000Z', 'tomorrow', 5, null, undefined]) assert.equal(car({ endsAt }).endsAt, null, String(endsAt));
});

test("the cars' numbers on the site: whole, and never the same for two cars", () => {
  const HEX = '0123456789abcdef01234567';
  const ids = [{ from: 41, ref: '12345678' }, { from: 44, ref: '12345678' }, { from: 45, ref: '123456789' }, { from: 45, ref: HEX }, { from: 47, ref: HEX }].map(plId);
  assert.equal(ids[0], 41_012_345_678);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(Number.isSafeInteger(id) && id > 0, String(id));
  assert.equal(plId({ from: 45, ref: HEX }), plId({ from: 45, ref: HEX }));
});

test('the cars of a request', () => {
  assert.deepEqual(plCarsOf({ cars: [sent(), { ref: 'x' }, sent({ ref: '87654321', url: null }), sent({ bid: 2_000 })] }, NOW)?.map((c) => [c.ref, c.bid]), [
    ['12345678', 2_000],
    ['87654321', 1_000],
  ]);
  for (const bad of [null, [], {}, { cars: [] }, { cars: 'x' }, { cars: Array.from({ length: PL_MAX_CARS + 1 }, () => sent()) }]) assert.equal(plCarsOf(bad, NOW), null);
  assert.deepEqual(plCarsOf({ cars: [{}] }, NOW), [], 'a request, without a car');
});

test('its price in dirhams, its end and its costs', () => {
  assert.deepEqual([AED_PER_USD, aedOf(1_000), aedOf(10), PL_FEE], [3.6725, 3_670, 40, 1_836]);
  const l = view(car());
  assert.deepEqual([l.house, l.id, l.ref, l.from, l.title, l.km, l.city, l.price, l.endsAt], ['pl', 41_012_345_678, '41-12345678', 'Copart', '2020 Toyota Corolla', 80_000, 'dubai', 3_670, WED]);
  assert.deepEqual([l.fees, l.vat, l.deposit, l.status, l.fixed, l.same], [PL_FEES, true, null, undefined, undefined, undefined]);
  assert.ok(l.conditions.includes(SALE_FEE), 'the fee of the house that sells it, whose amount its page does not say');
  assert.deepEqual(l.tender, { opens: null, upcoming: false, min: null, government: false, bidAt: null });
  assert.ok(l.resale.value! > 40_000, `${l.resale.value}`);
  assert.equal(view(car({ bid: 0 })).price, null, 'no bid yet');
  assert.equal(view(car({ bid: null })).price, null);
  // Over: at its end, or when its page says so.
  assert.equal(view(car(), Date.parse(WED)).status, 'closed');
  assert.equal(view(car({ over: true })).status, 'closed');
});

test("a dealer's car has a fixed price and no auction", () => {
  const c = car({ from: 42, ref: '1234567', url: null, bid: 5, price: 12_000 });
  assert.deepEqual([plAuction(c), plAuction(car())], [false, true]);
  const l = view(c);
  assert.deepEqual([l.fixed, l.price, l.endsAt, l.tender, l.status], [true, 44_070, null, undefined, undefined]);
  assert.ok(!l.conditions.includes(SALE_FEE));
  // Its page says it is sold.
  assert.equal(view({ ...c, over: true }).status, 'closed');
});

test('a car at auction with a price to buy it at once, and one with that price alone', () => {
  const both = car({ price: 9_000 });
  assert.deepEqual([plAuction(both), plKeeps(both)], [true, true]);
  const l = view(both);
  assert.deepEqual([l.fixed, l.price, l.endsAt], [undefined, 3_670, WED], 'its bid, not that price');
  // Before the first bid, and with a bid whose end is not known.
  assert.equal(plAuction(car({ bid: null, price: 9_000 })), true);
  assert.equal(plAuction(car({ endsAt: null, price: 9_000 })), true);
  const alone = car({ from: 52, url: null, bid: null, endsAt: null, price: 9_000 });
  assert.deepEqual([plAuction(alone), plKeeps(alone)], [false, false]);
  assert.deepEqual([view(alone).fixed, view(alone).price], [true, 33_050]);
  // Said to be sold, its card shows that price alone: the car kept from its auction is over, by now.
  const sold = card({ bid: null, endsAt: null, price: 9_000, over: true });
  assert.equal(plKeeps(sold), true);
  const known = plSeenAgain(car(), sold, AT);
  assert.deepEqual([known.over, known.endsAt, known.bid, view(known).status, view(known).fixed], [true, AT, 1_000, 'closed', undefined]);
  // Never a dealer's car, nor one of Emirates Auction's: the site has it already.
  assert.deepEqual([42, 43, 44].map((from) => plKeeps(car({ from, url: null, over: true }))), [false, false, false]);
});

test('its repairs come from the damage its page declares; a card may not know it', () => {
  const none = view(car());
  assert.deepEqual([none.repairs, none.defects, none.flags], [null, [], []]);
  assert.ok(none.detailsAt);
  const front = view(car({ damage: ['Front End'], state: ['Run & Drive'] }));
  assert.equal(front.repairs?.basis, 'damage');
  assert.ok(front.repairs!.cost > 0);
  assert.deepEqual([front.flags, front.declared], [['accident'], { damage: ['Front End'], state: ['Run & Drive'] }]);
  const unknown = view(card());
  assert.equal(unknown.detailsAt, null);
  assert.notEqual(unknown.repairs?.basis, 'damage');
  // Words no rule knows: what they take is not known, as when nothing is said. Beside words that are known, those count.
  assert.notEqual(view(car({ damage: ['REJECTED REPAINT JOB'] })).repairs?.basis, 'damage');
  assert.equal(view(car({ damage: ['REJECTED REPAINT JOB', 'Front End'] })).repairs?.cost, front.repairs!.cost);
  const burnt = view(car({ damage: ['Burn'] }));
  assert.deepEqual([burnt.defects, burnt.resale.value, burnt.resale.none], [['Burn'], null, 'not_comparable']);
});

test('a car at auction whose card says nothing of its damage is counted as the others are; a car of a dealer is a used car', () => {
  const store = openStore(':memory:');
  try {
    store.keepPlCars(Array.from({ length: TYPICAL_MIN }, (_, i) => car({ ref: String(12345600 + i), url: null, damage: ['Front End'] })), AT);
    const known = withDamage(book, store, NOW);
    const at = (c: PlCar) => plLotView(c, index, known, new Date(NOW))!;
    const [hit, unread] = [at(car({ damage: ['Front End'] })), at(card())];
    assert.deepEqual([unread.repairs?.unread, unread.repairs?.cost, unread.resale.conf], ['house', hit.repairs!.cost, 'low']);
    const dealer = at(card({ from: 42, ref: '1234567', url: null, bid: null, price: 12_000 }));
    assert.deepEqual([dealer.fixed, dealer.repairs], [true, null]);
  } finally {
    store.close();
  }
});

test('what is no car gets no view', () => {
  assert.equal(plLotView(car({ name: '2019 Yamaha R1', body: 'Motorcycle' }), index, book, new Date(NOW)), null);
});

test('a car of Emirates Auction: its own lot, with the fee of PLC Auction on top', () => {
  const own: SnapshotLot = { ...view(car({ from: 45, url: null })), id: 7_000, house: 'ea', price: 9_000, photo: null, fees: { admin: [{ min: 0, max: null, fee: 300, percent: null }], loading: 100, possession: null, latePerDay: 50 }, deposit: { percent: 10, min: 500, max: 5_000 } } as SnapshotLot;
  const c = car({ from: 44, ref: '7000', url: null, bid: 3_000 });
  const l = plOfEa(c, own);
  assert.deepEqual([l.house, l.id, l.ref, l.from, l.same, l.price, l.deposit, l.url], ['pl', 44_000_007_000, '44-7000', 'Emirates Auction', '7000', 11_020, null, PL_LIST]);
  assert.deepEqual(l.fees, { ...own.fees, agent: PL_FEE });
  assert.deepEqual(l.resale, own.resale);
  assert.equal(plOfEa({ ...c, bid: null }, own).price, 9_000, 'the bid the site knows');
  assert.equal(own.fees?.agent, undefined, 'that lot itself is left as it is');
});

test('a car another house sells in its hall: known by its make, its year and its mileage, and shown there alone', () => {
  const c = car({ from: 45, ref: 'aaaabbbbccccddddeeeeffff', url: null, km: 80_001 });
  const own: SnapshotLot = {
    ...view(car()), id: 12_345, house: 'mh', make: 'TOYOTA', specs: 'us', city: 'sharjah', yard: 'Sharjah', km: 80_000, photo: null, status: 'open', endsAt: SAT, from: undefined, ref: undefined,
    declared: { damage: ['Front End'], state: ['RUN & DRIVE'] },
  };
  assert.equal(plOwnLot(c, [own]), own, 'a kilometre apart: read in miles, rounded elsewhere');
  const over: SnapshotLot = { ...own, id: 1, status: 'closed', endsAt: '2027-01-02T14:00:00.000Z' };
  assert.equal(plOwnLot(c, [over, own]), own, 'the one still for sale first');
  assert.equal(plOwnLot(c, [over]), over);
  for (const [why, other] of [
    ['another year', { year: 2019 }],
    ['another make', { make: 'Honda' }],
    ['another mileage', { km: 80_004 }],
    ['no mileage', { km: null }],
    ['its own', { house: 'pl' as const }],
  ] as const)
    assert.equal(plOwnLot(c, [{ ...own, ...other }]), null, why);
  assert.equal(plOwnLot({ ...c, km: 12 }, [{ ...own, km: 12 }]), null, 'a new car: too few kilometres to tell');
  assert.equal(plOwnLot({ make: 'Land Rover', year: 2020, km: 80_000 }, [{ ...own, make: 'Range Rover' }])?.id, 12_345);

  // On PLC Auction's page: its auction, its price and its fee, for the car as its own house describes it.
  const here: SnapshotLot = { ...view(c), photo: null, status: 'open' };
  const l = plOfOwn(here, own);
  assert.deepEqual([l.house, l.id, l.ref, l.from, l.same, l.price, l.endsAt, l.fees, l.tender], ['pl', here.id, here.ref, 'Marhaba Auctions', 'mh-12345', 3_670, WED, PL_FEES, here.tender]);
  assert.deepEqual([l.specs, l.city, l.km, l.declared, l.resale, l.repairs], ['us', 'sharjah', 80_000, own.declared, own.resale, own.repairs]);

  // On the site, the house's own lot alone.
  const store = openStore(':memory:');
  store.keepPlCars([c, car({ km: 60_000 })], AT);
  const shown = (others: SnapshotLot[]) => plShownLots(store, index, book, NOW, others).map((x) => x.view.ref);
  assert.deepEqual(shown([]), ['41-12345678', plRef(c)]);
  assert.deepEqual(shown([{ ...own, km: 80_002 }]), ['41-12345678']);
});

test('a car seen again: its card never takes away what its page said', () => {
  const page = car({ damage: ['Front End'], state: ['Run & Drive'] });
  assert.deepEqual(plSeenAgain(page, card({ bid: 1_500, url: null }), AT), { ...page, bid: 1_500 });
  // The other way round, the page adds to the card.
  assert.deepEqual(plSeenAgain(card({ bid: 500 }), page, AT), page);
  // A later end is the one that holds; a list without a date takes none away.
  assert.equal(plSeenAgain(page, card({ endsAt: SAT }), AT).endsAt, SAT);
  assert.equal(plSeenAgain(page, card({ endsAt: null }), AT).endsAt, WED);
  // Over once, over still, until a new end is announced.
  const over = car({ over: true });
  assert.deepEqual([plSeenAgain(over, card({ endsAt: null }), AT).over, plSeenAgain(over, card({ endsAt: SAT }), AT).over], [true, false]);
});

test('an auction over before its announced end ended when its page said so', () => {
  const later = '2026-12-21T08:00:00.000Z';
  const over = (endsAt: string | null, at = AT) => plCarOf(sent({ over: true, endsAt }), Date.parse(at))!;
  assert.equal(over(WED).endsAt, AT);
  assert.equal(over('2026-12-19T14:00:00.000Z').endsAt, '2026-12-19T14:00:00.000Z', 'an end already past is the real one');
  assert.equal(over(null).endsAt, null, 'never known: it is not made up');
  // Its page gives no date any more: the end known until then does not hold.
  const first = plSeenAgain(car(), over(null), AT);
  assert.deepEqual([first.over, first.endsAt], [true, AT]);
  // Opened again the next day, with the announced end or without: it had ended the day before.
  for (const endsAt of [null, WED]) assert.equal(plSeenAgain(first, over(endsAt, later), later).endsAt, AT);
  // Put up for auction again: the new end, not over.
  const again = plSeenAgain(first, card({ endsAt: SAT }), later);
  assert.deepEqual([again.over, again.endsAt], [false, SAT]);
});

test('a page left open past the end shows an old bid', () => {
  const at = '2026-12-23T15:00:00.000Z';
  const c = (over: Partial<PlCar>) => ({ bid: 1_000, endsAt: WED, over: false, ...over });
  assert.deepEqual(
    [plBidRead(c({}), '2026-12-23T13:59:00.000Z'), plBidRead(c({}), at), plBidRead(c({ over: true }), at), plBidRead(c({ endsAt: null }), at), plBidRead(c({ bid: null }), at)],
    [true, false, true, true, false],
  );
});

test('the cars kept: until their end, and a month after', () => {
  const store = openStore(':memory:');
  const T = '2026-12-20T08:00:00.000Z';
  const shown = (now: string) => plShownLots(store, index, book, Date.parse(now), []).map((x) => x.view);
  assert.equal(plSalesOf([], store.lastPlSeenAt(), NOW), undefined, 'nothing read yet');
  const other = car({ ref: '87654321', url: null, endsAt: SAT, bid: 2_000 });
  const kept = store.keepPlCars([other, car(), card({ ref: '11112222', url: null, endsAt: null })], T);
  assert.deepEqual(kept.map((c) => [c.ref, c.bidAt, c.pageAt]), [['87654321', T, T], ['12345678', T, T], ['11112222', T, null]]);
  assert.deepEqual(shown(T).map((l) => [l.ref, l.price, l.tender?.bidAt]), [['41-12345678', 3_670, T], ['41-87654321', 7_350, T]], 'the soonest first; a car without a known end waits');
  assert.deepEqual(plSalesOf(shown(T), store.lastPlSeenAt(), NOW), {
    name: PL_NAME,
    at: T,
    open: 2,
    cars: 2,
    closes: [{ at: WED, cars: 1 }, { at: SAT, cars: 1 }],
  });

  // Its page still open after the end: the bid it shows is not a new one, and the car is over.
  const LATE = '2026-12-23T16:00:00.000Z';
  store.keepPlCars([car({ bid: 9_000 })], LATE);
  const after = shown(LATE).find((l) => l.ref === '41-12345678')!;
  assert.deepEqual([after.price, after.tender?.bidAt, after.status], [3_670, T, 'closed']);
  // Opened again, its page says so and gives the last bid.
  store.keepPlCars([car({ bid: 4_000, over: true })], LATE);
  assert.deepEqual(shown(LATE).find((l) => l.ref === '41-12345678')!.price, aedOf(4_000));
  assert.equal(plSalesOf(shown(LATE), store.lastPlSeenAt(), Date.parse(LATE))?.open, 1);
  // A month later, both have left.
  assert.equal(shown('2027-01-24T08:00:00.000Z').length, 1);
  assert.equal(shown('2027-01-27T08:00:00.000Z').length, 0);
  store.close();
});
