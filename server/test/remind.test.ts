import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dueOf, isOn, LATE_MS, LIVE_HOUSES, LOOK_MS, nextLook, nextSale, noteOf, saleKey, salesIn, salesOf, toldWith, underWay, type HallSaleAhead, type Told,
} from '../../prototype/src/extension/remind.ts';

// The extension's reminder of the sales in the hall: which sale is told, when, and in which words. What the browser does with
// them is in prototype/src/extension/reminder.ts.

const MIN = 60_000;
const HOUR = 60 * MIN;
/** 17:00 in the UAE. */
const START = Date.parse('2027-01-14T13:00:00.000Z');

const sale = (over: Partial<HallSaleAhead> = {}): HallSaleAhead => ({ house: 'mh', id: 901, at: START, endsAt: null, branch: 'Sharjah Al Sajaa Branch', cars: 120, ...over });

test('the sales the server lists are read with care, the first to start first', () => {
  assert.deepEqual(salesOf(null), []);
  assert.deepEqual(salesOf({ sales: [] }), []);
  const said = { house: 'mh', id: 901, at: '2027-01-14T13:00:00.000Z', endsAt: '2027-01-14T18:00:00.000Z', branch: 'Sharjah Al Sajaa Branch', cars: 120 };
  assert.deepEqual(
    salesOf([
      { ...said, id: 902, at: '2027-01-15T14:45:00.000Z', endsAt: null, branch: null, cars: null },
      said,
      null,
      'mh',
      { ...said, house: 'ea' },
      { ...said, id: '903' },
      { ...said, at: 'soon' },
      { ...said, house: 'aq', id: 20270114, at: '2027-01-14T06:00:00.000Z', endsAt: '2027-01-14T05:00:00.000Z', branch: 'x'.repeat(200), cars: -4 },
    ]),
    [
      { house: 'aq', id: 20270114, at: Date.parse('2027-01-14T06:00:00.000Z'), endsAt: null, branch: 'x'.repeat(60), cars: 0 },
      sale({ endsAt: Date.parse('2027-01-14T18:00:00.000Z') }),
      sale({ id: 902, at: Date.parse('2027-01-15T14:45:00.000Z'), branch: null, cars: 0 }),
    ],
  );
});

test('the number of the live room of a sale of Al Qaryah comes with it, written as it is; else none', () => {
  const aq = { house: 'aq', id: 20270114, at: '2027-01-14T13:15:00.000Z', endsAt: null, branch: null, cars: 126 };
  const room = 'a1b2'.repeat(6);
  assert.deepEqual([{ ...aq, room }, { ...aq, room: room.toUpperCase() }, { ...aq, room: `${room}&lane=lane-b` }, { ...aq, room: 12 }, aq].map((s) => salesOf([s])[0]!.room), [room, undefined, undefined, undefined, undefined]);
});

test('the live room of a sale of Gulf Cars Auction has the number of the sale, whatever else is said', () => {
  const gc = { house: 'gc', id: 7001, at: '2027-01-14T13:30:00.000Z', endsAt: null, branch: 'Al Sajaa, Sharjah', cars: 60 };
  assert.deepEqual([gc, { ...gc, room: 'a1b2'.repeat(6) }, { ...gc, room: null }].map((s) => salesOf([s])[0]!.room), ['7001', '7001', '7001']);
});

test("Copart's sales, online, are told by no reminder; what opens its pages reads them, with the lanes known", () => {
  const cp = { house: 'cp', id: 202701140, at: '2027-01-14T13:00:00.000Z', endsAt: null, branch: null, cars: 160 };
  const list = [{ ...cp, lanes: ['a', 'b', 'lane-c', 3], more: true }, { ...cp, id: 202701180, at: '2027-01-18T13:00:00.000Z' }, { ...cp, house: 'mh', id: 901, lanes: ['a'], more: true }];
  assert.deepEqual(salesOf(list).map(saleKey), ['mh-901']);
  assert.deepEqual(salesIn(list, LIVE_HOUSES).map((s) => [saleKey(s), s.lanes, s.more]), [['mh-901', undefined, undefined], ['cp-202701140', ['a', 'b'], true], ['cp-202701180', undefined, undefined]]);
});

test("a sale of Copart's comes with the number of its yard once its calendar gave it", () => {
  const cp = { house: 'cp', id: 202701140, at: '2027-01-14T13:00:00.000Z', endsAt: null, branch: 'Bank Repo Court Vehicles', cars: 0 };
  const yards = [{ ...cp, yard: 472 }, { ...cp, yard: '472' }, cp, { ...cp, yard: 4720 }, { ...cp, yard: 'x' }, { ...cp, yard: null }, { ...cp, house: 'mh', yard: 472 }];
  assert.deepEqual(yards.map((s) => salesIn([s], LIVE_HOUSES)[0]!.yard), ['472', '472', undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual(salesIn([cp], LIVE_HOUSES).map((s) => [s.cars, s.branch]), [[0, cp.branch]], 'without any car');
});

test('a sale is told once, as it starts; later too, while there is still time to go', () => {
  const s = sale();
  const none: Told = {};
  assert.deepEqual(dueOf([s], none, START - 1), []);
  assert.deepEqual(dueOf([s], none, START), [s]);
  assert.deepEqual(dueOf([s], none, START + LATE_MS - 1), [s], 'the browser was closed until now');
  assert.deepEqual(dueOf([s], none, START + LATE_MS), []);
  assert.deepEqual(dueOf([sale({ endsAt: START + HOUR })], none, START + HOUR), [], 'its house said it would be over');
  assert.deepEqual([isOn(s, START - 1), isOn(s, START), isOn(s, START + LATE_MS)], [false, true, false]);

  const told = toldWith(none, [s], START);
  assert.deepEqual(told, { 'mh-901': START });
  assert.deepEqual(dueOf([s], told, START + 20 * MIN), []);
  // Another house, another sale the same day: each its own.
  const others = [sale({ house: 'aq', id: 901 }), sale({ id: 902 })];
  assert.deepEqual(dueOf([s, ...others], told, START), others);
});

test('a sale put off is told again at its new hour; an hour read a little differently is not', () => {
  const told = toldWith({}, [sale()], START);
  assert.deepEqual(dueOf([sale({ at: START + 5 * MIN })], told, START + 10 * MIN), []);
  const later = sale({ at: START + 2 * HOUR });
  assert.deepEqual(dueOf([later], told, START + 10 * MIN), [], 'not before');
  assert.deepEqual(dueOf([later], told, later.at), [later]);
  assert.deepEqual(toldWith(told, [later], later.at), { 'mh-901': later.at });
});

test('what was told is forgotten after two days', () => {
  const told = toldWith({}, [sale()], START);
  assert.deepEqual(toldWith(told, [], START + 47 * HOUR), told);
  const next = sale({ house: 'aq', id: 20270116, at: START + 48 * HOUR });
  assert.deepEqual(toldWith(told, [next], next.at), { [saleKey(next)]: next.at });
});

test('a sale is under way from its start on, long after it was told, and as long as it may run', () => {
  const long = sale({ endsAt: START + 12 * HOUR });
  const aq = sale({ house: 'aq', id: 20270114, at: START + 4 * HOUR });
  const at = (now: number) => underWay([long, aq], now).map(saleKey);
  assert.deepEqual(at(START - 1), []);
  assert.deepEqual(at(START), ['mh-901']);
  assert.equal(isOn(long, START + 4 * HOUR), false, 'too late to announce it');
  assert.deepEqual(at(START + 4 * HOUR), ['mh-901', 'aq-20270114'], 'both houses sell at the same time');
  assert.deepEqual(at(START + 14 * HOUR - 1), ['mh-901', 'aq-20270114'], 'past its announced end, it may still run');
  assert.deepEqual(at(START + 14 * HOUR), [], 'a list of the day before: both are over');
});

test('the next look comes as the next sale starts, or in a quarter of an hour', () => {
  assert.equal(nextLook([], START), START + LOOK_MS);
  assert.equal(nextLook([sale()], START - 24 * HOUR), START - 24 * HOUR + LOOK_MS);
  assert.equal(nextLook([sale({ at: START + HOUR }), sale()], START - 4 * MIN), START);
  assert.equal(nextLook([sale()], START), START + LOOK_MS, 'the one just started is behind');
  assert.equal(nextSale([sale(), sale({ id: 902, at: START + HOUR })], START)?.id, 902);
  assert.equal(nextSale([sale()], START), null);
});

test("the notification says the house, the sale and what to do, in the reader's language", () => {
  const plain = (s: string) => s.replace(/[\u00a0\u202f\u2060]/g, ' ');
  const note = (s: HallSaleAhead, lang: 'en' | 'fr' | 'ar', now = s.at, feeds = false, sample = false) => {
    const { title, message, button } = noteOf(s, lang, now, feeds, sample);
    return [plain(title), ...plain(message).split('\n'), plain(button)];
  };
  assert.deepEqual(note(sale(), 'en'), ['Marhaba: the sale is starting', '120 cars · Al Sajaa (Sharjah)', 'Click to open the live room.', 'Open the live room']);
  const aq = sale({ house: 'aq', id: 20270114, branch: 'ACA - Ind 2', cars: 1 });
  assert.deepEqual(note(aq, 'fr'), [
    'Al Qaryah : la vente commence',
    '1 voiture · Zone industrielle 2 (Sharjah)',
    'Cliquez pour ouvrir le site, puis sur son bouton vert « Join Auction ».',
    'Ouvrir le site',
  ]);
  // The number of its room known, a click leads there.
  const known = { ...aq, room: 'a1b2'.repeat(6) };
  assert.deepEqual(note(known, 'fr').slice(2), ['Cliquez pour ouvrir la salle en direct.', 'Ouvrir la salle']);
  // The team, whose room feeds the site, leaves it open.
  assert.deepEqual([sale(), aq, known].map((s) => note(s, 'fr', s.at, true)[2]), [
    'Cliquez pour ouvrir la salle, puis laissez la page ouverte.',
    'Cliquez pour ouvrir le site, puis sur son bouton vert « Join Auction ». Laissez la salle ouverte.',
    'Cliquez pour ouvrir la salle, puis laissez la page ouverte.',
  ]);
  assert.deepEqual(note(sale({ cars: 3 }), 'ar').slice(0, 2), ['مرحبا: بدأ المزاد', '3 سيارات · الصجعة (الشارقة)']);
  // Gulf Cars Auction's: a click leads into its room, always.
  const gc = sale({ house: 'gc', id: 7001, branch: 'Al Sajaa, Sharjah', cars: 60, room: '7001' });
  assert.deepEqual(note(gc, 'fr'), ['Gulf Cars : la vente commence', '60 voitures · Al Sajaa (Sharjah)', 'Cliquez pour ouvrir la salle en direct.', 'Ouvrir la salle']);
  assert.deepEqual([note(gc, 'en')[0], note(gc, 'ar')[0]], ['Gulf Cars: the sale is starting', 'Gulf Cars: بدأ المزاد']);
  // Told late: since when, in the UAE's time.
  assert.deepEqual(note(sale(), 'fr', START + 40 * MIN).slice(0, 2), ['Marhaba : vente en cours', 'Depuis 17:00, heure des Émirats · Al Sajaa (Sharjah)']);
  // Neither its cars nor its place known: only what to do.
  assert.deepEqual(note(sale({ cars: 0, branch: null }), 'en').slice(1), ['Click to open the live room.', 'Open the live room']);
  assert.equal(note(sale(), 'fr', START, false, true)[0], 'Exemple · Marhaba : la vente commence');
});
