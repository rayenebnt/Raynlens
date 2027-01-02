// What a car of a live sale is judged at before the sale and during it, and what the site and the extension then say of it
// (prototype/src/lib/car.ts); and how both show a car of Copart sold as a total loss (collector copart.ts), from the server's
// view of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexListings } from '../../collector/src/compare.ts';
import { aqCarOf, aqTold } from '../../collector/src/alqaryah.ts';
import { cpCarOf } from '../../collector/src/copart.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import type { Sight } from '../../collector/src/sight.ts';
import { aqLotView, cpLotView, repairBookOf } from '../../collector/src/view.ts';
import { carOf, checks, declares, heavyOf, heavySay, ifHardHit, isAbout, isRough, isValued, judgedIn, repairsSay, sayOf, usOverKey, watchOuts, winKeyOf } from '../../prototype/src/lib/car.ts';
import { siteWord, untranslated } from '../../prototype/src/lib/ea.ts';
import { AR_SEEN } from '../../prototype/src/lib/i18n-ar-seen.ts';
import { FR_SEEN } from '../../prototype/src/lib/i18n-fr-seen.ts';
import { EN_SEEN, type SeenKey } from '../../prototype/src/lib/i18n-seen.ts';
import { ALONE } from '../src/feed.ts';

const NOW = Date.parse('2027-01-15T08:00:00.000Z');
/** A Monday sale, at 17:00 in the Emirates. */
const MON = '2027-01-18T13:00:00.000Z';

const listing = (i: number): ResaleListing => ({
  source: 'cars24',
  id: `c${i}`,
  make: 'TOYOTA',
  model: 'COROLLA',
  year: 2020,
  variant: null,
  fuel: 'Petrol',
  km: 80_000 + i * 137,
  price: 50_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/c${i}`,
  image: null,
});
const index = indexListings([1, 2, 3, 4, 5, 6, 7, 8].map(listing), null, new Date(NOW));
const book = repairBookOf(new Map(), []);

/** A made-up car of Copart, one an insurer gave up unless told otherwise, as the site's rules take it from the server; `sight`: what its
 *  photos show, once they were looked at. */
function car(over: Record<string, unknown> = {}, sight: Sight | null = null) {
  const sent = {
    lot: 12345678,
    name: '2020 TOYOTA COROLLA',
    km: 80_000,
    category: 'M',
    note: 'INSURANCE FULL TITLE-DUBAI',
    keys: true,
    damage: ['FRONT END'],
    state: ['Run and Drive'],
    vat: true,
    bid: 9_000,
    at: MON,
    place: 'DUBAI INDUSTRIAL CITY - DUBAI',
    photos: 12,
    page: true,
    ...over,
  };
  const seen = new Map(sight ? [[`cp-${sent.lot}`, sight]] : []);
  const view = cpLotView(cpCarOf(sent, NOW)!, index, { ...book, sights: seen }, new Date(NOW))!;
  return carOf({ ...view, photo: null, status: 'open' }, ALONE);
}

test('a car of a live sale is judged at its starting price, then at the best online bid, then at the bid in the hall', () => {
  assert.equal(judgedIn(null), null);
  assert.equal(judgedIn({ start: 9_000, prebid: null, bid: null }), 'before');
  // An online bid counts once it reaches the starting price, or when there is none.
  assert.equal(judgedIn({ start: 9_000, prebid: 8_500, bid: null }), 'before');
  assert.equal(judgedIn({ start: 9_000, prebid: 9_000, bid: null }), 'online');
  assert.equal(judgedIn({ start: null, prebid: 9_000, bid: null }), 'online');
  assert.equal(judgedIn({ start: null, prebid: null, bid: null }), 'before');
  // Nobody has bid on it yet, but it is on the block.
  assert.equal(judgedIn({ start: 9_000, prebid: 9_500, bid: 0 }), 'block');
});

test('what is said of it names what it is judged at', () => {
  const said = (at: Parameters<typeof sayOf>[3]) =>
    [sayOf('good', 9_000, 12_000, at, 'report'), sayOf('thin', 9_000, 12_000, at, 'report'), sayOf('over', 15_000, 12_000, at, 'report'), sayOf('early', 9_000, 12_000, at, 'report')].map((s) => s.key);
  assert.deepEqual(said('before'), ['say.goodHall', 'say.thinHall', 'say.overHall', 'say.earlyHall']);
  assert.deepEqual(said('online'), ['say.goodOnline', 'say.thinOnline', 'say.overOnline', 'say.earlyOnline']);
  assert.deepEqual(said('block'), ['say.good', 'say.thin', 'say.over', 'say.earlyBlock']);
  assert.deepEqual(said(null), ['say.good', 'say.thin', 'say.over', 'say.early']);
  // How far under or above the max bid it stands, and whether to stop there.
  assert.deepEqual([sayOf('thin', 9_000, 12_000, 'online', 'report').aed, sayOf('over', 15_000, 12_000, 'online', 'report')], [3_000, { key: 'say.overOnline', aed: 3_000, stop: true }]);
  // Once the sale is over, whatever the advice was.
  assert.equal(sayOf('over', 15_000, 12_000, 'online', 'report', true).key, 'say.endedOnline');
  assert.deepEqual([usOverKey(false, 'before'), usOverKey(false, 'online'), usOverKey(undefined, 'block'), usOverKey(undefined, null), usOverKey(true, null)], ['us.overHall', 'us.overOnline', 'us.over', 'us.over', 'pl.usOver']);
});

test('a car of Copart sold as a total loss: its figures are rough ones, and it says so', () => {
  const c = car();
  assert.ok(isValued(c));
  const repairs = c.details?.repairs;
  assert.deepEqual([c.resale, c.conf, c.repairs?.cost, c.repairs?.totalled], [50_000, 'low', 25_000, 'half']);
  assert.deepEqual([isRough(c.repairs), isAbout(c), declares(c), winKeyOf(c)], [true, true, true, 'cp']);
  assert.equal(repairs && repairsSay(repairs), 'tc.repHalf');
  // Never a good deal: nothing says for sure what it takes, nor what it sells for once repaired.
  assert.notEqual(c.band, 'good');
  assert.equal(judgedIn(c.hall), 'online');
  const keys = watchOuts(c).map((w) => w.key);
  assert.ok(keys.includes('totalled') && !keys.includes('noReport') && !keys.includes('accident'), keys.join());
  assert.deepEqual(checks(c), ['keys', 'runs']);
});

test('one a court sells is valued as any other car, and one with no bid yet has only a bid to make', () => {
  const c = car({ category: 'Q', note: 'COURT-BANK VEHICLE', damage: [], vat: false });
  assert.ok(isValued(c));
  assert.deepEqual([c.resale, c.repairs?.totalled, isRough(c.repairs), isAbout(c)], [50_000, undefined, false, false]);
  assert.ok(!watchOuts(c).some((w) => w.key === 'totalled'));
  const none = car({ bid: 0 });
  assert.deepEqual([none.bid, judgedIn(none.hall), isValued(none)], [0, 'before', false]);
});

test('where it was hit is declared, not how hard: a light hit is counted, and what a hard one would take and leave to bid is told', () => {
  const COURT = { category: 'Q', note: 'COURT-BANK VEHICLE', vat: false };
  const c = car(COURT);
  assert.ok(isValued(c));
  const hard = ifHardHit(c)!;
  assert.ok(hard.repairs > c.repairs!.cost);
  // A margin is kept on the repairs too: a dirham more of them takes a dirham off the bid, but for the fees and the step.
  const off = c.maxBid - hard.maxBid!;
  assert.ok(Math.abs(off - (hard.repairs - c.repairs!.cost)) < 1_000, `${off}`);
  // One point says it, in place of the accident and of the missing report.
  const keys = watchOuts(c).map((w) => w.key);
  assert.ok(keys.includes('hit') && !keys.includes('accident') && !keys.includes('noReport'), keys.join());
  // No bid yet: from the value that waits for the first price.
  assert.deepEqual(ifHardHit(car({ ...COURT, bid: 0 })), hard);
  // Without a value, the repairs alone; worth too little, no bid at all.
  assert.deepEqual(ifHardHit({ ...c, resale: null, later: null }), { repairs: hard.repairs, maxBid: null });
  assert.deepEqual(ifHardHit({ ...c, resale: 5_000 }), { repairs: hard.repairs, maxBid: 0 });
  // A total loss counts as hit hard already; and nobody says that the other was hit.
  for (const x of [car(), car({ ...COURT, damage: [] })]) {
    assert.equal(ifHardHit(x), null);
    assert.ok(!watchOuts(x).some((w) => w.key === 'hit'));
  }
});

test('once its photos were looked at, what they show is said in place of what nobody knew', () => {
  const COURT = { category: 'Q', note: 'COURT-BANK VEHICLE', vat: false };
  /** The whole of a made-up car, untouched unless told otherwise. */
  const sight = (over: Partial<Sight> = {}): Sight => ({ photos: 8, sharp: true, seen: ['front', 'rear', 'left', 'right', 'cabin'], hits: [], parts: [], airbags: 0, signs: [], ...over });
  const points = (c: ReturnType<typeof car>) => watchOuts(c).filter((w) => /^(?:seen|hit|accident|noReport|totalled)/.test(w.key)).map((w) => `${w.key} ${w.level}`);
  assert.deepEqual(points(car(COURT)), ['hit fair']);

  // A hard hit: counted as one, and said, in place of the doubt on its force and of the missing report.
  const hard = car(COURT, sight({ hits: [{ place: 'front', force: 'hard' }] }));
  assert.deepEqual([points(hard), ifHardHit(hard), checks(hard)], [['seenHard risky'], null, ['keys', 'runs']]);
  assert.ok(hard.repairs!.cost > car(COURT).repairs!.cost);
  assert.equal(repairsSay(hard.details!.repairs!), 'tc.repSeen');
  // A light one: nothing to add, but that there is no report.
  const light = car(COURT, sight({ hits: [{ place: 'front', force: 'light' }] }));
  assert.deepEqual([points(light), ifHardHit(light), light.repairs!.cost < hard.repairs!.cost], [['accident fair', 'noReport fair'], null, true]);

  // The hit it declares is not to be seen: not counted, and to be checked. That is one point, not one for it and one against.
  const none = car(COURT, sight());
  assert.deepEqual([points(none), none.repairs!.seen!.intact, none.repairs!.cost < light.repairs!.cost], [['seenNone fair'], ['front'], true]);
  assert.ok(!checks(none).includes('sound'));
  // Nothing declared, nothing seen: in its favour, as long as they show it all around.
  const UNHURT = { ...COURT, damage: [], keys: false };
  assert.ok(checks(car(UNHURT, sight())).includes('sound'));
  assert.ok(!checks(car(UNHURT, sight({ seen: ['front', 'left'] }))).includes('sound'));
  // They do not show where it declares a hit: its force stays unknown.
  const back = car({ ...COURT, damage: ['REAR END'] }, sight({ seen: ['front', 'left', 'right'] }));
  assert.deepEqual([points(back), back.repairs!.seen!.unseen, ifHardHit(back) !== null], [['hit fair'], ['rear'], true]);
  // Nor when they show that end from one corner only: counted and told as if they were not there.
  const corner = car(COURT, sight({ photos: 1, seen: ['front', 'left'] }));
  assert.deepEqual([points(corner), corner.repairs!.seen!.unseen, ifHardHit(corner)], [['hit fair'], ['front'], ifHardHit(car(COURT))]);
  assert.equal(corner.repairs!.cost, car(COURT).repairs!.cost);

  // A total loss says more than they do.
  assert.deepEqual(points(car({}, sight({ hits: [{ place: 'front', force: 'hard' }] }))), ['totalled risky']);
});

test('a car its photos show burnt has no price for its repairs, and it is they that say so, unless its house declares it too', () => {
  const burnt: Sight = { photos: 8, sharp: true, seen: ['front', 'rear', 'left', 'right'], hits: [], parts: [], airbags: 0, signs: ['burnt'] };
  const COURT = { category: 'Q', note: 'COURT-BANK VEHICLE', vat: false };
  const seen = car({ ...COURT, damage: [] }, burnt);
  assert.deepEqual([heavyOf(seen), heavySay('cost', heavyOf(seen)), seen.none, isValued(seen)], [['Burnt, in its photos'], 'tc.repSeenHeavy', 'not_comparable', false]);
  for (const lang of ['fr', 'ar'] as const) for (const word of ['Burnt, in its photos', 'Stripped of its parts, in its photos']) assert.ok(!untranslated(lang, word), `${lang}: ${word}`);
  const both = car({ ...COURT, damage: ['BURN'] }, burnt);
  assert.deepEqual([heavyOf(both), heavySay('value', heavyOf(both))], [['BURN'], 'nv.heavyMh']);
  // It is a point to watch, whoever says it; and the only one of its damage.
  for (const c of [seen, both, car({ ...COURT, damage: ['BURN'] })]) assert.deepEqual(watchOuts(c).filter((w) => !/^(?:km|conf|early|buyerFee|approval)/.test(w.key)), [{ key: 'heavy', level: 'risky' }]);
  assert.ok(!checks(seen).includes('sound'));
});

test('what is said of the photos has the same blanks in every language', () => {
  const blanks = (text: string) => [...new Set(text.match(/\{(?!n\|)\w+\}|\{n\|/g))].sort();
  for (const key of Object.keys(EN_SEEN) as SeenKey[])
    for (const words of [FR_SEEN, AR_SEEN]) {
      assert.deepEqual(blanks(words[key]), blanks(EN_SEEN[key]), key);
      assert.ok(words[key].length > 0 && words[key] !== EN_SEEN[key], key);
    }
});

/** A made-up car of Al Qaryah whose page says that of it. */
function said(...damage: string[]) {
  const sent = { lot: 900_001, name: '2020 TOYOTA COROLLA', odometer: 50_000, unit: 'mi', damage, state: ['RUN & DRIVE'], start: 9_000, sale: { at: MON, place: 'ACA - Ind 2', own: true }, run: 5 };
  return carOf({ ...aqLotView(aqCarOf(sent, NOW)!, index, book, new Date(NOW))!, photo: null, status: 'open' }, ALONE);
}

test('what Al Qaryah writes among the damage of a car is told where it counts, in the words of the reader', () => {
  const points = (...damage: string[]) => watchOuts(said(...damage)).map((w) => `${w.key} ${w.level}`);
  assert.ok(points('ONLY FOR EXPORT').includes('export risky'));
  assert.ok(points('MILEAGE NOT ACTUAL').includes('odometer fair'));
  // Said to be imported, it is no longer only counted as such; made for the region, it is neither.
  const [nothing, korean, gulf] = [points('HAYAZA'), points('KOREAN SPECS'), points('HAYAZA (GCC)')];
  assert.deepEqual([nothing, korean, gulf].map((p) => p.filter((x) => /^(?:as)?import|^export|^odometer/i.test(x))), [['asImport fair'], ['import fair'], []]);
  assert.ok(checks(said('GCC')).includes('gcc') && !checks(said('HAYAZA')).includes('gcc'));
  const all = aqTold({
    damage: ['HAYAZA', 'CLEAN TITLE', 'NON ACCIDENTAL', 'RTA PASSED', 'EXPORT ONLY', 'ELECTRIC CAR', 'HYDROGEN', ...['AMERICAN', 'KOREAN', 'CANADIAN', 'JAPANESE', 'EUROPEAN', 'CHINESE'].map((x) => `${x} SPECS`), 'Unkown'],
    state: [],
  });
  assert.equal(all.state.length, 13);
  for (const word of [...all.damage, ...all.state]) for (const lang of ['fr', 'ar'] as const) assert.ok(!untranslated(lang, word), `${lang}: ${word}`);
  assert.equal(siteWord('fr', 'MINOR DENT / SCRATCHES'), siteWord('fr', 'Minor Dent/Scratches'));
});

test('a flood or an engine that does not start, declared by the house, is told', () => {
  assert.ok(watchOuts(car({ damage: ['WATER/FLOOD'] })).some((w) => w.key === 'flood' && w.level === 'risky'));
  assert.ok(watchOuts(car({ keys: false })).some((w) => w.key === 'noKeys'));
});
