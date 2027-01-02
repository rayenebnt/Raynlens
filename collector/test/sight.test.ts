import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRICES } from '../src/repair-prices.ts';
import { ANSWER, ANSWER_AGAIN, ASKED, ASKED_AGAIN, eaViews, MOST_PHOTOS, PARTS, ruleOf, shows, showsAll, sightOf, someOf, toldBy } from '../src/sight.ts';
import type { Part, Sight } from '../src/sight.ts';

/** An answer about a car whose photos show it all around, with nothing wrong, but for what a test says. */
const answer = (over: Record<string, unknown> = {}) => ({ subject: 'car', seen: ['front', 'rear', 'left', 'right'], hits: [], parts: [], airbags: 0, signs: [], ...over });
const read = (over: Record<string, unknown> = {}, sharp = false): Sight => {
  const s = sightOf(answer(over), 6, sharp);
  assert.ok(s);
  return s;
};

test('the photos to look at: the first ones, which go around the car, and some of the others, spread among them', () => {
  const photos = Array.from({ length: 30 }, (_, i) => `${i + 1}.jpg`);
  assert.deepEqual(someOf(photos.slice(0, 7)), photos.slice(0, 7), 'all of them when they are few');
  assert.deepEqual(someOf(photos).map((p) => parseInt(p)), [1, 2, 3, 4, 5, 6, 10, 16, 22, 28]);
  assert.deepEqual(someOf(photos.slice(0, 11)).length, MOST_PHOTOS);
  assert.equal(new Set(someOf(photos.slice(0, 11))).size, MOST_PHOTOS, 'never the same one twice');
  assert.deepEqual(someOf([]), []);
});

test("Emirates Auction's photos are chosen by their titles, and those that show the chassis number are never among them", () => {
  const titled = (...titles: string[]) => titles.map((title, i) => ({ title, url: `${i}-${title}` }));
  const all = titled('VIN on Frame', 'Keys', 'Odometer Reading', 'Scratch', 'Engine Bay', 'Full Front View', 'General', 'Rear View', 'Full Front View', 'Dent', 'Dent', 'Left Full View');
  assert.deepEqual(
    eaViews(all).map((u) => u.replace(/^\d+-/, '')),
    ['Full Front View', 'Rear View', 'Left Full View', 'Engine Bay', 'Dent', 'Scratch', 'General', 'Full Front View', 'Dent'],
  );
  assert.equal(eaViews(all)[0], '5-Full Front View', 'the first of a title: the next one may be the sheet stuck on the windscreen');
  assert.equal(eaViews(titled(...Array.from({ length: 25 }, () => 'General'))).length, MOST_PHOTOS);
  assert.deepEqual(eaViews(titled('VIN on Frame', 'Keys')), []);
  // Its cabin, its tyres and its engine, and not one side of it: they would be taken for a car without a scratch.
  assert.deepEqual(eaViews(titled('Engine Bay', 'General', 'Full Dashboard View', 'Front Left Tyre', 'VIN on Frame')), []);
  assert.deepEqual(eaViews(titled('Keys', 'General', '', 'VIN on Frame')), ['1-General', '2-'], 'no title says what they show: they may show it all');
});

test('an answer holds words of the lists given and numbers, no text of its own: nothing a plate or a paper says can come out', () => {
  const walk = (at: string, node: unknown): void => {
    const x = node as { type?: string; enum?: unknown[]; properties?: Record<string, unknown>; items?: unknown; additionalProperties?: unknown; required?: string[] };
    if (x.type === 'string') assert.ok(x.enum && x.enum.length > 0, `${at}: a free text`);
    else if (x.type === 'object') {
      assert.equal(x.additionalProperties, false, at);
      assert.deepEqual(x.required, Object.keys(x.properties!), at);
      for (const [k, v] of Object.entries(x.properties!)) walk(`${at}.${k}`, v);
    } else if (x.type === 'array') walk(`${at}[]`, x.items);
    else assert.equal(x.type, 'integer', at);
  };
  walk('answer', ANSWER);
  walk('second answer', ANSWER_AGAIN);
});

test('each part asked about calls for repairs that have a price, and the instructions explain each list', () => {
  for (const part of Object.keys(PARTS) as Part[]) {
    const { op, most, name } = ruleOf(part);
    assert.ok(most > 0 && name.length > 0 && Object.values(op).length > 0, part);
    for (const x of Object.values(op)) assert.ok(PRICES[x], `${part}: ${x}`);
  }
  const fields = (answer: unknown) => Object.keys((answer as { properties: Record<string, unknown> }).properties);
  for (const field of fields(ANSWER)) assert.ok(ASKED.includes(`\n${field}:`), field);
  for (const field of fields(ANSWER_AGAIN)) assert.ok(ASKED_AGAIN.includes(`\n${field}:`), field);
});

test('what the photos of a car show, as the answer says it', () => {
  const s = read({
    seen: ['left', 'front', 'somewhere'],
    hits: [{ place: 'front', force: 'light' }, { place: 'above', force: 'hard' }, { place: 'rear', force: 'awful' }],
    parts: [{ part: 'front_bumper', state: 'broken', count: 1 }, { part: 'headlight', state: 'broken', count: 9 }, { part: 'wing', state: 'broken', count: 1 }, { part: 'door', state: 'ugly', count: 1 }, 'bonnet'],
    signs: ['rust', 'plate 12345'],
  });
  assert.deepEqual(s, {
    photos: 6,
    sharp: false,
    seen: ['front', 'left'],
    hits: [{ place: 'front', force: 'light' }],
    parts: [{ part: 'front_bumper', state: 'broken', n: 1 }, { part: 'headlight', state: 'broken', n: 2 }],
    airbags: 0,
    signs: ['rust'],
  });
});

test('the second look says what each photo shows, and tells a scratch from a dent: it is read into the same words, and known for what it is', () => {
  const s = sightOf(
    {
      subject: 'car',
      views: ['front_left', 'rear', 'close', 'other', 'cabin', 'from above'],
      parts: [{ part: 'door', state: 'scratched', count: 1, photo: 1 }, { part: 'bonnet', state: 'dented', count: 1, photo: 1 }, { part: 'grille', state: 'broken', count: 1, photo: 1 }, { part: 'boot', state: 'bent', count: 1, photo: 2 }],
      airbags: 0,
      hits: [{ place: 'front', force: 'light' }],
      signs: [],
    },
    5,
    true,
  );
  assert.deepEqual(s, {
    photos: 5,
    sharp: true,
    seen: ['front', 'rear', 'left', 'cabin'],
    hits: [{ place: 'front', force: 'light' }],
    parts: [{ part: 'door', state: 'marked', n: 1 }, { part: 'bonnet', state: 'marked', n: 1 }, { part: 'grille', state: 'broken', n: 1 }],
    airbags: 0,
    signs: [],
    sure: true,
  });
  const corners = (...views: string[]) => sightOf({ subject: 'car', views }, 1, false)!.seen;
  assert.deepEqual(corners('front_right', 'rear_left'), ['front', 'rear', 'left', 'right'], 'two corners go around the car');
  assert.deepEqual(corners('engine', 'close'), ['engine'], 'a wheel from near shows no side of it');
  assert.equal(read().sure, undefined);
});

test('no car in the photos, or no answer: nothing is known', () => {
  for (const x of [answer({ subject: 'other_vehicle' }), answer({ subject: 'nothing' }), {}, null, 'car', [], undefined]) assert.equal(sightOf(x, 3, true), null);
  // An answer whose lists are missing says nothing of them.
  assert.deepEqual(sightOf({ subject: 'car' }, 1, false), { photos: 1, sharp: false, seen: [], hits: [], parts: [], airbags: 0, signs: [] });
});

test('a part told twice counts once: as many as both say, in the worse of the two states', () => {
  const doors = (...parts: [state: string, count: number][]) => read({ parts: parts.map(([state, count]) => ({ part: 'door', state, count })) }).parts;
  assert.deepEqual(doors(['marked', 1], ['broken', 1]), [{ part: 'door', state: 'broken', n: 2 }]);
  assert.deepEqual(doors(['missing', 3], ['loose', 3]), [{ part: 'door', state: 'missing', n: 4 }], 'never more than a car has');
  assert.deepEqual(doors(['marked', 0]), [{ part: 'door', state: 'marked', n: 1 }], 'one at least');
});

test('both sides hit are one place, hit twice, as hard as the harder of the two', () => {
  const sides = (left: string, right: string) => read({ hits: [{ place: 'left', force: left }, { place: 'right', force: right }] }).hits;
  assert.deepEqual(sides('light', 'hard'), [{ place: 'side', force: 'hard', n: 2 }]);
  assert.deepEqual(sides('light', 'light'), [{ place: 'side', force: 'light', n: 2 }]);
  assert.deepEqual(read({ hits: [{ place: 'right', force: 'hard' }, { place: 'right', force: 'light' }] }).hits, [{ place: 'side', force: 'hard' }]);
});

test('what an answer says of a part makes the hit it comes with a hard one: metal bent behind a bumper, an airbag that went off', () => {
  const behind = read({ hits: [{ place: 'rear', force: 'light' }], parts: [{ part: 'rear_structure', state: 'broken', count: 1 }] });
  assert.deepEqual(behind.hits, [{ place: 'rear', force: 'hard' }]);
  assert.deepEqual(read({ parts: [{ part: 'front_structure', state: 'missing', count: 1 }] }).hits, [{ place: 'front', force: 'hard' }]);
  assert.deepEqual(read({ seen: ['cabin'], airbags: 2 }).hits, [{ place: 'front', force: 'hard' }]);
  assert.deepEqual(read({ hits: [{ place: 'left', force: 'light' }], airbags: 1 }).hits, [{ place: 'side', force: 'hard' }]);
  assert.equal(read({ airbags: 99 }).airbags, 8);
});

test('which ends and sides the photos tell of', () => {
  // Seen from one corner: the other one may be torn off.
  const corner = read({ seen: ['front', 'left'] });
  assert.deepEqual([shows(corner, 'front'), shows(corner, 'rear'), shows(corner, 'side'), shows(corner, 'roof'), showsAll(corner)], [false, false, false, false, false]);
  assert.equal(shows(read({ seen: ['front', 'right'] }), 'front'), false);
  const front = read({ seen: ['front', 'left', 'right'] });
  assert.deepEqual([shows(front, 'front'), shows(front, 'rear'), shows(front, 'side'), shows(front, 'roof'), showsAll(front)], [true, false, true, false, false]);
  assert.deepEqual([shows(read({ seen: ['left', 'right'] }), 'front'), shows(read({ seen: ['roof'] }), 'roof')], [false, true]);
  // A hit that shows is told, from wherever it is seen; and one side is not both of them.
  assert.equal(shows(read({ seen: ['front', 'left'], hits: [{ place: 'front', force: 'light' }] }), 'front'), true);
  assert.equal(shows(read({ seen: ['front'], hits: [{ place: 'left', force: 'light' }] }), 'side'), true);
  const all = read();
  assert.deepEqual([shows(all, 'front'), shows(all, 'rear'), shows(all, 'side'), showsAll(all)], [true, true, true, true]);
});

test('the repairs photos tell of by themselves: those of the sides they show, and small marks only when they are sharp', () => {
  const front = new Set(toldBy(read({ seen: ['front'] })));
  assert.deepEqual([front.has('headlight'), front.has('bonnet'), front.has('headlight_restore'), front.has('door_new'), front.has('panel_paint')], [true, true, false, false, false]);
  const around = new Set(toldBy(read()));
  assert.deepEqual([around.has('door_new'), around.has('bumper_new'), around.has('panel_paint'), around.has('seat')], [true, true, false, false]);
  const sharp = new Set(toldBy(read({ seen: ['front', 'rear', 'left', 'right', 'cabin'] }, true)));
  assert.deepEqual([sharp.has('panel_paint'), sharp.has('headlight_restore'), sharp.has('seat'), sharp.has('airbag')], [true, true, true, true]);
  // What is under the car, or wears out of sight, no photo tells.
  for (const op of ['tyre', 'arm_bushes', 'oil_leak', 'brake_fluid', 'gearbox', 'chassis'] as const) assert.equal(sharp.has(op), false, op);
  assert.deepEqual(toldBy(read({ seen: [] })), []);
});
