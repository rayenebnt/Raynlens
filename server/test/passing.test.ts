// The extension's alert of a car's turn in the hall (prototype/src/extension/passing.ts): when it tells of a car its reader follows,
// once, when it tells again, and what it says; against the halls as this server gives them (GET /api/passing), and made-up ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aheadIn, aheadOf, lookAt, LOOK_MS, NEAR_MS, nextLookAt, noteOfCar, noteOfRoom, NOTHING_TOLD, type HallAhead, type Look, type Told } from '../../prototype/src/extension/passing.ts';
import { LIVE_HOUSES } from '../../prototype/src/extension/remind.ts';
import { frenchText } from '../../prototype/src/lib/lang.ts';
import type { HallAhead as Said } from '../src/halls.ts';

const T0 = Date.parse('2027-01-14T08:00:00.000Z');
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** A hall as the server says it: the car `on` its block and those that follow, numbered one after another. */
const said = (on: number, over: Partial<Said> = {}, cars = 40): Said => ({
  house: 'mh',
  sale: 1874,
  lane: null,
  branch: 'Example Branch',
  empty: null,
  pause: null,
  soon: Array.from({ length: Math.min(11, cars - on + 1) }, (_, n) => ({ id: on + n, n, run: on + n, name: 'Kia Rio', year: 2020, max: 12_000 })),
  left: Array.from({ length: cars - on }, (_, i) => on + i + 1),
  ...over,
});
const hallsOf = (...halls: Said[]): HallAhead[] => aheadOf(JSON.parse(JSON.stringify({ halls, next: null })))!.halls;

/** A reader who follows these cars, asking once a minute what there is to tell. */
function reader(...followed: string[]) {
  let told: Told = NOTHING_TOLD;
  const it = {
    at: T0,
    cars: new Set(followed),
    fresh: new Set<string>(),
    /** A click on a car's star. */
    follow(key: string) {
      it.cars.add(key);
      it.fresh.add(key);
    },
    look(...halls: Said[]): Look {
      it.at += LOOK_MS;
      const look = lookAt(hallsOf(...halls), it.cars, told, it.at, it.fresh);
      it.fresh.clear();
      // As the browser keeps it.
      told = JSON.parse(JSON.stringify(look.told)) as Told;
      return look;
    },
    /** What is told, in short: the cars with their count, those told once more, the rooms, and what may stay on screen. */
    see(...halls: Said[]) {
      const { tell, last, rooms, stay } = it.look(...halls);
      const short = (list: Look['tell']) => list.map(({ car }) => [car.key, car.n]);
      return { tell: short(tell), last: short(last), rooms: rooms.map(({ hall, n }) => [hall.key, n]), stay: [...stay] };
    },
  };
  return it;
}
const none = { tell: [], last: [], rooms: [], stay: [] };

test('a car followed is told five cars before its turn, once more as it is next; its notification goes after its turn', () => {
  const me = reader('mh-20', 'mh-39');
  assert.deepEqual(me.see(said(13)), none, 'seven cars before it');
  assert.deepEqual(me.see(said(14)), none);
  assert.deepEqual(me.see(said(15)), { ...none, tell: [['mh-20', 5]], stay: ['mh-20'] });
  for (const on of [15, 16, 17, 18]) assert.deepEqual(me.see(said(on)), { ...none, stay: ['mh-20'] }, 'not twice');
  assert.deepEqual(me.see(said(19)), { ...none, last: [['mh-20', 1]], stay: ['mh-20'] });
  for (const on of [19, 20, 20]) assert.deepEqual(me.see(said(on)), { ...none, stay: ['mh-20'] });
  assert.deepEqual(me.see(said(21)), none, 'its turn is over');
  assert.deepEqual(me.see(said(34)), { ...none, tell: [['mh-39', 5]], stay: ['mh-39'] });
  // The sale is over: the hall is no longer there.
  assert.deepEqual(me.see().stay, ['mh-39']);
  assert.deepEqual(me.see(), none);
});

test('told with the count of the moment: a car just followed, a browser opened late, one on the block already', () => {
  const me = reader('mh-20', 'mh-21', 'mh-23', 'mh-26');
  // The nearest last: its notification comes on top.
  assert.deepEqual(me.see(said(20)), { ...none, tell: [['mh-23', 3], ['mh-21', 1], ['mh-20', 0]], stay: ['mh-20', 'mh-21', 'mh-23'] });
  assert.deepEqual(me.see(said(21)), { ...none, tell: [['mh-26', 5]], stay: ['mh-21', 'mh-23', 'mh-26'] });
  // On the block, when it was three cars away a look before: that is said.
  assert.deepEqual(me.see(said(23)), { ...none, last: [['mh-23', 0]], stay: ['mh-23', 'mh-26'] });
  // A car whose turn came and went between two looks: its notification goes at the second one.
  assert.deepEqual(me.see(said(27)), { ...none, stay: ['mh-26'] });
  assert.deepEqual(me.see(said(27)), none);
  // Followed as it stands on the block: its reader is looking at it. As it is about to come up, it is told.
  me.follow('mh-30');
  me.follow('mh-33');
  assert.deepEqual(me.see(said(30)), { ...none, tell: [['mh-33', 3]], stay: ['mh-30', 'mh-33'] });
  assert.deepEqual(me.see(said(30)), { ...none, stay: ['mh-30', 'mh-33'] }, 'nor later');
});

test('a car called back after its turn, or given another number further on, is told again; one its room stops listing for a moment is not', () => {
  const me = reader('mh-20');
  me.see(said(16));
  me.see(said(20));
  for (const on of [21, 22, 23]) assert.deepEqual(me.see(said(on)).tell, []);
  // On the block once more, out of its order.
  const back = said(24);
  back.soon.unshift({ id: 20, n: 0, run: 20, name: 'Kia Rio', year: 2020, max: 12_000 });
  assert.deepEqual(me.see(back).tell, [['mh-20', 0]]);

  const moved = reader('mh-20');
  assert.deepEqual(moved.see(said(18)).tell, [['mh-20', 2]]);
  // Nine cars away now: near still, nothing to tell; then far, for a while.
  const as = (n: number, on: number) => said(on, { soon: [{ id: 20, n, run: on + n, name: 'Kia Rio', year: 2020 }] });
  assert.deepEqual(moved.see(as(9, 19)), { ...none, stay: ['mh-20'] });
  assert.deepEqual(moved.see(as(5, 23)), { ...none, stay: ['mh-20'] });
  for (const on of [24, 25, 26, 27]) moved.see(said(on, { soon: [] }));
  assert.deepEqual(moved.see(as(8, 28)), none, 'not near enough yet');
  assert.deepEqual(moved.see(as(5, 31)).tell, [['mh-20', 5]]);

  const blink = reader('mh-20');
  blink.see(said(16));
  assert.deepEqual(blink.see(said(17, { soon: [] })), { ...none, stay: ['mh-20'] }, 'its notification stays');
  assert.deepEqual(blink.see(said(17)), { ...none, stay: ['mh-20'] });
  assert.deepEqual(blink.see(said(18, { soon: [] })), { ...none, stay: ['mh-20'] }, 'counted anew');
  assert.deepEqual(blink.see(said(18)), { ...none, stay: ['mh-20'] });
});

test('the same car in a later sale is told anew; one followed no more loses its notification', () => {
  const me = reader('mh-20', 'mh-22');
  assert.deepEqual(me.see(said(17)).tell, [['mh-22', 5], ['mh-20', 3]]);
  me.cars.delete('mh-22');
  assert.deepEqual(me.see(said(18)), { ...none, stay: ['mh-20'] });
  me.at += 86_400_000;
  assert.deepEqual(me.see(said(18, { sale: 1875 })), { ...none, tell: [['mh-20', 2]], stay: ['mh-20'] });
});

test('two lanes: each its own cars, and a lane nobody is in does not hold those of the other', () => {
  const me = reader('aq-900020', 'aq-900052');
  const lane = (lane: string, on: number, over: Partial<Said> = {}) =>
    said(on, { house: 'aq', sale: 20270114, lane, soon: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ id: 900_000 + on + n, n, run: on + n, name: 'Kia Rio', year: 2020 })), left: [900_052], ...over });
  assert.deepEqual(me.see(lane('a', 10), lane('b', 47)), { ...none, tell: [['aq-900052', 5]], stay: ['aq-900052'] });
  assert.deepEqual(me.see(lane('a', 15), lane('b', 47)), { ...none, tell: [['aq-900020', 5]], stay: ['aq-900020', 'aq-900052'] });
  // Nobody in the second lane any more: where its car stands is not known. The other's turn comes, and goes.
  const dark = lane('b', 47, { empty: iso(me.at), soon: [] });
  assert.deepEqual(me.see(lane('a', 20), dark), { ...none, last: [['aq-900020', 0]], stay: ['aq-900020', 'aq-900052'] });
  assert.deepEqual(me.see(lane('a', 21), dark), { ...none, stay: ['aq-900052'] });

  // Called on the block of the other lane: it is there, whatever its own still says of it.
  const other = reader('aq-900052');
  const there = lane('a', 22, { soon: [{ id: 900_052, n: 0, run: 52, name: 'Kia Rio', year: 2020 }] });
  assert.deepEqual(other.see(there, lane('b', 49)).tell, [['aq-900052', 0]]);
});

test('a car told is remembered from the first time on, for two days', () => {
  const me = reader('mh-20');
  const kept = (...halls: Said[]) => Object.entries(me.look(...halls).told.cars).map(([key, m]) => [key, m.at]);
  assert.deepEqual(kept(said(14)), []);
  const first = [['mh-20', me.at + LOOK_MS]];
  for (const on of [15, 16, 19, 20, 21]) assert.deepEqual(kept(said(on)), first);
  me.at += 86_400_000;
  assert.deepEqual(kept(), first);
  me.at += 86_400_000;
  assert.deepEqual(kept(), []);
});

test('nobody in the room of a car followed still to come: told after a while, once, until somebody is back', () => {
  const me = reader('mh-20', 'mh-30', 'mh-3');
  me.see(said(10));
  const left = me.at;
  const dark = said(10, { empty: iso(left), soon: [] });
  for (let i = 0; i < 4; i++) assert.deepEqual(me.see(dark), none);
  assert.deepEqual(me.see(dark), { ...none, rooms: [['mh-1874', 2]], stay: ['room-mh-1874'] });
  for (let i = 0; i < 30; i++) assert.deepEqual(me.see(dark), { ...none, stay: ['room-mh-1874'] });
  assert.deepEqual(me.see(said(12)), none, 'somebody is back');
  // Empty again, further on in the sale: told again.
  const again = said(25, { empty: iso(me.at), soon: [] });
  for (let i = 0; i < 4; i++) assert.deepEqual(me.see(again), none);
  assert.deepEqual(me.see(again).rooms, [['mh-1874', 1]]);
  // None of the cars followed is to come there any more.
  assert.deepEqual(me.see({ ...again, left: [31, 32] }), none);

  // A sale under way for hours without anybody, as the browser opens: it may be over by now.
  const late = reader('mh-20');
  assert.deepEqual(late.see(said(1, { empty: iso(T0 - 4 * 3_600_000), soon: [] })), none);
  // Nobody follows any of its cars.
  const other = reader('mh-999');
  assert.deepEqual(other.see(said(1, { empty: iso(T0 - 20 * MIN), soon: [] })), none);
});

test('the server follows a hall by itself, by the page of its house: the cars are told as they come up, and nobody is missing there', () => {
  const me = reader('mh-20');
  const alone = (on: number) => said(on, { alone: iso(T0) });
  assert.equal(hallsOf(alone(3))[0]!.alone, T0);
  for (let i = 0; i < 10; i++) assert.deepEqual(me.see(alone(3)), none);
  assert.deepEqual(me.see(alone(15)), { ...none, tell: [['mh-20', 5]], stay: ['mh-20'] });
});

test('the hall of Gulf Cars Auction, which the server follows by itself from its hour on: nothing is told until it knows where it stands', () => {
  const me = reader('gc-20');
  const at = (on: number, over: Partial<Said> = {}) => said(on, { house: 'gc', sale: 7001, alone: iso(T0), ...over });
  const first = at(1, { soon: [], left: Array.from({ length: 40 }, (_, i) => i + 1) });
  assert.deepEqual([hallsOf(first)[0]!.sale, hallsOf(first)[0]!.alone], ['gc-7001', T0]);
  for (let i = 0; i < 10; i++) assert.deepEqual(me.see(first), none, 'nor that nobody is there');
  assert.deepEqual(me.see(at(15)), { ...none, tell: [['gc-20', 5]], stay: ['gc-20'] });
  assert.deepEqual(me.see(at(19)), { ...none, last: [['gc-20', 1]], stay: ['gc-20'] });
});

test('asked again a minute later while a sale is under way, sooner once a car is near, else as the next sale starts, or in a quarter of an hour', () => {
  const later = (halls: HallAhead[], next: number | null, near = false) => (nextLookAt({ halls, next }, near, T0) - T0) / MIN;
  assert.equal(later(hallsOf(said(1)), T0 + 5 * MIN), 1);
  assert.equal(later(hallsOf(said(1)), null, true) * MIN, NEAR_MS);
  assert.equal(later([], null), 15);
  assert.equal(later([], T0 + 8 * MIN), 8);
  assert.equal(later([], T0 + 90 * MIN), 15);
  // The computer's clock runs ahead of the server's: the sale has not started there.
  assert.equal(later([], T0 - 10_000), 1);
});

test('what the server says is taken as far as it makes sense', () => {
  assert.equal(aheadOf(null), null);
  assert.equal(aheadOf({ error: 'key' }), null);
  assert.deepEqual(aheadOf({ halls: [], next: iso(T0) }), { halls: [], next: T0 });
  assert.deepEqual(aheadOf({ halls: [{ house: 'aq', sale: 20270114, unknown: 2 }, { house: 'aq', sale: 20270114, unknown: -1 }] })!.halls.map((h) => h.unknown), [2, 0]);
  const odd = aheadOf({
    next: 'soon',
    halls: [null, { house: 'ea', sale: 1 }, { house: 'mh' }, { house: 'mh', sale: 1874, soon: [{ id: 'x', n: 1, run: 2, name: 'Kia Rio' }, { id: 5, n: 1, run: 2, name: 'Kia Rio', year: null, max: -3 }], left: [5, 'x'], unknown: 'two' }],
  });
  assert.deepEqual(odd, {
    next: null,
    halls: [{ key: 'mh-1874', house: 'mh', sale: 'mh-1874', lane: null, empty: null, alone: null, pause: null, soon: [{ key: 'mh-5', n: 1, run: 2, name: 'Kia Rio', max: undefined, about: false }], left: ['mh-5'], unknown: 0 }],
  });
});

test("Copart's lanes are read by what opens its pages alone: none of its cars is told", () => {
  const answer = JSON.parse(JSON.stringify({ next: null, halls: [{ ...said(3), house: 'cp', sale: 202701140, lane: 'b', empty: iso(T0), soon: [] }, said(5)] })) as unknown;
  assert.deepEqual(aheadOf(answer)!.halls.map((h) => h.key), ['mh-1874']);
  assert.deepEqual(aheadIn(answer, LIVE_HOUSES)!.halls.map((h) => [h.key, h.house, h.sale, h.lane, h.empty]), [['cp-202701140-b', 'cp', 'cp-202701140', 'b', T0], ['mh-1874', 'mh', 'mh-1874', null, null]]);
});

test('the words of the alert, in the three languages: the count first, then the max bid, the hall and its pause', () => {
  const [hall] = hallsOf(said(15, { soon: [0, 1, 2, 5].map((n) => ({ id: 15 + n, n, run: 15 + n, name: 'Kia Sportage', year: 2020, max: 31_500 })) }));
  const note = (n: number, lang: 'en' | 'fr' | 'ar', over: object = {}, on: Partial<HallAhead> = {}, straight = true) =>
    noteOfCar({ car: { ...hall!.soon.find((c) => c.n === n)!, ...over }, hall: { ...hall!, ...on } }, lang, straight);
  const plain = (s: string) => s.replace(/\u00a0/g, ' ');
  assert.deepEqual(note(5, 'fr'), {
    title: frenchText('Dans 5 voitures : Kia Sportage 2020'),
    message: 'Enchère max\u00a0: 31\u00a0500\u00a0AED\nMarhaba · N°\u00a020',
    buttons: ['Ouvrir la salle', "Voir l'analyse"],
  });
  assert.deepEqual([1, 0].map((n) => plain(note(n, 'fr').title)), ['La suivante : Kia Sportage 2020', 'Passe maintenant : Kia Sportage 2020']);
  assert.deepEqual([5, 1, 0].map((n) => note(n, 'en').title), ['In 5 cars: Kia Sportage 2020', 'Next up: Kia Sportage 2020', 'Selling now: Kia Sportage 2020']);
  assert.deepEqual([5, 2, 1].map((n) => note(n, 'ar').title), ['بعد 5 سيارات: Kia Sportage 2020', 'بعد سيارتين: Kia Sportage 2020', 'التالية: Kia Sportage 2020']);
  // A browser cuts a title at about forty letters: how many cars are left always shows.
  assert.ok(note(5, 'fr').title.length <= 40);
  // Its max bid, or what there is to say of it; nothing for a plan that does not show it.
  const first = (over: object) => plain(note(5, 'fr', over).message).split('\n')[0];
  assert.deepEqual([{ about: true }, { max: null }, { max: 0 }, { max: undefined }].map(first), ['Enchère max : ≈ 31 500 AED', 'Pas de prévision', 'Aucun profit possible', 'Marhaba · N° 20']);
  // On a lane, during a pause.
  const lane = { house: 'aq' as const, lane: 'b', pause: { until: Date.parse('2027-01-14T09:15:00.000Z') } };
  assert.equal(plain(note(5, 'fr', { max: null }, lane).message), 'Pas de prévision\nAl Qaryah · Voie B · N° 20\nLa vente est en pause, reprise vers 13:15.');
  assert.equal(plain(note(5, 'en', { max: null }, { ...lane, pause: { until: null } }).message), 'No forecast\nAl Qaryah · Lane B · No. 20\nThe sale is paused.');
  // Al Qaryah's room, while nobody knows its number: a click opens its site.
  assert.deepEqual([false, true].map((straight) => note(5, 'fr', {}, lane, straight).buttons[0]), ['Ouvrir le site', 'Ouvrir la salle']);
  assert.equal(plain(noteOfCar({ car: hall!.soon[3]!, hall: hall! }, 'fr', true, true).title), 'Exemple · Dans 5 voitures : Kia Sportage 2020');
});

test('the words when nobody is in the room: what to open, and why', () => {
  const [mh, aq] = hallsOf(said(1), said(1, { house: 'aq', sale: 20270114, lane: 'b' }));
  const plain = (s: string) => s.replace(/\u00a0/g, ' ');
  // The team, whose room open brings the alerts back.
  const fr = noteOfRoom({ hall: mh!, n: 2 }, 'fr', true, true);
  assert.deepEqual(
    [plain(fr.title), plain(fr.message), fr.buttons],
    ['Marhaba : ouvrez la salle', "Sans elle, pas d'alerte : 2 voitures que vous suivez doivent encore passer.\nCliquez pour ouvrir la salle, puis laissez la page ouverte.", ['Ouvrir la salle']],
  );
  assert.equal(noteOfRoom({ hall: mh!, n: 1 }, 'en', true, true).message.split('\n')[0], 'No alert without it: one car you follow is still to come.');
  const there = noteOfRoom({ hall: aq!, n: 1 }, 'fr', false, true);
  assert.deepEqual([plain(there.title), there.buttons, plain(there.message).includes('« Join Auction »')], ['Al Qaryah : ouvrez la voie B', ['Ouvrir le site'], true]);
  assert.deepEqual(noteOfRoom({ hall: aq!, n: 1 }, 'fr', true, true).buttons, ['Ouvrir la salle']);
  assert.equal(noteOfRoom({ hall: aq!, n: 1 }, 'ar', false, true).title, 'القرية: افتح المسار B');
  // Anyone else goes on without them.
  const alone = noteOfRoom({ hall: mh!, n: 2 }, 'fr', true, false);
  assert.deepEqual(
    [plain(alone.title), plain(alone.message), alone.buttons],
    ['Marhaba : suivez la vente vous-même', "Pas d'alerte pour l'instant : 2 voitures que vous suivez doivent encore passer.\nCliquez pour ouvrir la salle en direct.", ['Ouvrir la salle']],
  );
  const lane = (['en', 'fr', 'ar'] as const).map((lang) => noteOfRoom({ hall: aq!, n: 1 }, lang, false, false));
  assert.deepEqual(lane.map((n) => plain(n.title)), ['Al Qaryah: follow lane B yourself', 'Al Qaryah : suivez la voie B vous-même', 'القرية: تابع المسار B بنفسك']);
  assert.equal(lane[0]!.message, 'No alert for now: one car you follow is still to come.\nClick to open the site, then its green “Join Auction” button.');
  for (const { title } of [alone, ...lane]) assert.ok(title.length <= 41, title);
});
