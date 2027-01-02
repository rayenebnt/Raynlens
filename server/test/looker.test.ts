import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Refused } from '../../collector/src/http.ts';
import type { Sight } from '../../collector/src/sight.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import type { House, SnapshotLot } from '../../collector/src/view.ts';
import { Rest, type Eyes, type Look, type ToSee } from '../src/eyes.ts';
import { createLooker } from '../src/looker.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.parse('2027-01-15T08:00:00.000Z');

/** A made-up car of the site, whose sale begins `hours` from now: over when it is below 0. */
const car = (id: number, house: House, hours: number, over: Partial<SnapshotLot> = {}) =>
  ({
    id,
    ...(house === 'ea' ? {} : { house }),
    status: hours < 0 ? 'closed' : 'open',
    endsAt: new Date(NOW + hours * HOUR).toISOString(),
    photo: { sheet: 'photos/lot/made-up.jpg', x: 0, y: 0 },
    photos: 8,
    ...over,
  }) as SnapshotLot;
const key = (l: SnapshotLot) => (l.house ? `${l.house}-${l.id}` : String(l.id));
/** The addresses of a car's photos. */
const shots = (l: SnapshotLot, n: number, from = 1) => Array.from({ length: n }, (_, i) => `https://cdn.example/${key(l)}/${i + from}.jpg`);

const SOUND = { subject: 'car', seen: ['front', 'rear', 'left', 'right'], hits: [], parts: [], airbags: 0, signs: [] };
const HARD = { ...SOUND, hits: [{ place: 'front', force: 'hard' }] };
const BURNT = { ...SOUND, signs: ['burnt', 'rust'] };
/** The same, as the second look says it. */
const second = ({ seen: views, ...said }: typeof SOUND) => ({ ...said, views });

interface Setup {
  cars: SnapshotLot[];
  /** The photos of each car, by its key. */
  photos?: Record<string, string[]>;
  store?: Store;
  usd?: number;
  /** The names of the copies the extension sent, by the car's key. */
  copies?: Record<string, string>;
}
/** The second look at a car, among those that were sent: its first photo's address after this. */
const AGAIN = 'again: ';

/**
 * A looker over made-up cars, whose clock the test moves. Its photos are the bytes of their own addresses, and what it is told of a car is
 * what `says` holds for the first address, or that it is sound; of a second look, what it holds for that address after AGAIN, or the same.
 */
function setup({ cars, photos = {}, store = openStore(':memory:'), usd = 20, copies = {} }: Setup) {
  let at = NOW;
  const asked: string[] = [];
  /** What was sent to be looked at: one car on its own, or several. */
  const went: string[][] = [];
  const told: [string, Sight][] = [];
  const logs: string[] = [];
  const says = new Map<string, unknown>();
  const batches = new Map<string, string[]>();
  const state = { ended: false, lost: false, fails: null as Error | null, refuses: '' };
  const nameOf = (c: ToSee) => `${c.again ? AGAIN : ''}${Buffer.from(c.data[0]!)}`;
  function lookOf(name: string, share = 1): Look {
    const first = name.replace(AGAIN, '');
    if (first === name) return { answer: says.has(first) ? says.get(first) : SOUND, usd: 0.001 * share };
    return { answer: says.has(name) ? says.get(name) : second((says.get(first) as typeof SOUND | undefined) ?? SOUND), usd: 0.02 * share };
  }
  const eyes: Eyes = {
    look: async (c) => {
      if (state.fails) throw state.fails;
      went.push([nameOf(c)]);
      return lookOf(nameOf(c));
    },
    send: async (list) => {
      if (state.fails) throw state.fails;
      went.push(list.map(nameOf));
      const id = `batch_${went.length}`;
      batches.set(id, list.map(nameOf));
      return id;
    },
    answers: async (id) => {
      if (state.lost) throw new Error('not found');
      return state.ended ? new Map(batches.get(id)!.map((name, i) => [i, lookOf(name, 0.5)])) : null;
    },
  };
  const made = { cars, photos, copies };
  const looker = createLooker({
    store: { ...store, photosToSee: (house: string, id: number) => made.photos[house === 'ea' ? String(id) : `${house}-${id}`] ?? [] },
    feed: { cars: () => made.cars, lot: (k) => made.cars.find((l) => key(l) === k), sighted: (list) => void told.push(...list) },
    eyes,
    sentPhoto: (house, id) => {
      const name = made.copies[`${house}-${id}`];
      return name ? { name, read: () => Buffer.from(name) } : null;
    },
    download: async (url) => {
      asked.push(url);
      if (state.refuses && url.includes(state.refuses)) throw new Refused('403');
      return { data: Buffer.from(url) };
    },
    shrink: async (file) => {
      const name = Buffer.from(file).toString();
      if (name.endsWith('.pdf')) return null;
      return { data: name.endsWith('huge.jpg') ? Buffer.alloc(41_000_000) : Buffer.from(file), width: 800, height: 600, from: 1_600 };
    },
    usd,
    log: (m) => logs.push(m),
    now: () => at,
  });
  return {
    looker, store, asked, went, told, logs, says, state, made,
    /** Goes on until there is nothing left to do for now. */
    async all(): Promise<void> {
      for (let i = 0; i < 200; i += 1) if ((await looker.turn()) > 0) return;
      throw new Error('it never rests');
    },
    later: (ms: number) => (at += ms),
  };
}

test('a car whose sale is near is looked at at once, those further away together, and those of past sales last', async () => {
  const [soon, next, far, past] = [car(1, 'mh', 1), car(2, 'mh', 30), car(3, 'gc', 20), car(4, 'mh', -5)];
  const s = setup({ cars: [past, next, far, soon], photos: Object.fromEntries([soon, next, far, past].map((l) => [key(l), shots(l, 4)])) });
  await s.all();
  assert.deepEqual(s.went, [[shots(soon, 1)[0]], [far, next, past].map((l) => shots(l, 1)[0])]);
  assert.deepEqual(s.asked, [soon, far, next, past].flatMap((l) => shots(l, 4)), 'one photo after the other, each once');
  assert.deepEqual(s.told.map(([k]) => k), ['mh-1']);
  assert.deepEqual([s.told[0]![1].photos, s.told[0]![1].sharp], [4, true]);

  // Their answers come later; nothing else is asked for meanwhile.
  s.later(3 * MIN);
  await s.all();
  assert.equal(s.told.length, 1);
  s.state.ended = true;
  s.later(3 * MIN);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['mh-1', 'gc-3', 'mh-2', 'mh-4']);
  assert.deepEqual(s.store.sightBatches(), []);
  assert.deepEqual([...s.store.sights().keys()].sort(), ['gc-3', 'mh-1', 'mh-2', 'mh-4']);
  assert.deepEqual([s.looker.stats().known, s.looker.stats().waiting, s.looker.stats().sound], [4, 0, 4]);

  // Once each: nothing is asked again, the day after either.
  s.later(24 * HOUR);
  await s.all();
  assert.equal(s.asked.length, 16);
  assert.equal(s.went.length, 2);
});

test('what was seen of a car is checked against its photos, as they are looked at', async () => {
  const [one, other] = [car(1, 'mh', 1), car(2, 'mh', 30)];
  const s = setup({ cars: [one, other], photos: { 'mh-1': shots(one, 4), 'mh-2': shots(other, 3) } });
  s.says.set(shots(one, 1)[0]!, HARD);
  assert.deepEqual(s.looker.seen('mh-1'), { photos: 4 }, 'not looked at yet');
  await s.looker.turn();
  const said = s.looker.seen('mh-1')!;
  assert.deepEqual([said.photos, said.sight?.hits, said.tries, 'of' in said], [4, [{ place: 'front', force: 'hard' }], 0, false]);
  assert.equal(s.looker.seen('mh-3'), null, 'the site does not have it');
  const text = async (k: string, i: number) => { const d = await s.looker.photo(k, i); return d && Buffer.from(d).toString(); };
  assert.deepEqual([await text('mh-1', 0), await text('mh-1', 3)], [shots(one, 4)[0], shots(one, 4)[3]]);
  assert.deepEqual([await text('mh-1', 4), await text('mh-3', 0)], [null, null]);
  // Its house turned one down: none is asked for, for a while.
  s.state.refuses = 'mh-2/2';
  assert.equal(await text('mh-2', 1), null);
  const asked = s.asked.length;
  assert.deepEqual([await text('mh-1', 0), s.asked.length], [null, asked]);
  s.later(31 * MIN);
  assert.equal(await text('mh-1', 0), shots(one, 1)[0]);
});

test('a photo of Emirates Auction is asked for at the size it is looked at', async () => {
  const s = setup({ cars: [car(1, 'ea', 1)], photos: { 1: ['https://cdn.example/media/1/t_,w_[w],h_[h]/images.jpg'] } });
  await s.all();
  assert.deepEqual(s.asked, ['https://cdn.example/media/1/t_,w_800,h_600/images.jpg']);
});

test('the cars sent together are found again after a restart, and looked at again when their answers are lost', async () => {
  const l = car(1, 'mh', 30);
  const photos = { [key(l)]: shots(l, 5) };
  const before = setup({ cars: [l], photos });
  await before.all();
  assert.equal(before.store.sightBatches().length, 1);

  const again = setup({ cars: [l], photos, store: before.store });
  await again.all();
  assert.deepEqual([again.asked, again.went], [[], []], 'its answer is waited for');
  again.state.lost = true;
  again.later(3 * MIN);
  await again.all();
  assert.equal(again.went.length, 1);
  assert.equal(again.store.sightBatches().length, 1);
  again.state.lost = false;
  again.later(3 * MIN);
  await again.all();
  // A day and more without an answer: given up.
  again.later(27 * HOUR);
  await again.all();
  assert.equal(again.went.length, 2);
});

test('a car whose sale comes near while its answer is late is looked at on its own', async () => {
  const l = car(1, 'mh', 4);
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 5) } });
  await s.all();
  s.later(1.5 * HOUR);
  await s.all();
  assert.equal(s.told.length, 0, 'near, but not late yet');
  s.later(HOUR);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), [key(l)]);
});

test('a house that refuses a photo is left alone for half an hour, and the car it is of an hour more; the others are not', async () => {
  const [mh, next, gc] = [car(1, 'mh', 1), car(3, 'mh', 2), car(2, 'gc', 2)];
  const s = setup({ cars: [mh, next, gc], photos: Object.fromEntries([mh, next, gc].map((l) => [key(l), shots(l, 4)])) });
  s.state.refuses = 'mh-1';
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['gc-2']);
  assert.equal(s.asked.filter((u) => u.includes('mh-')).length, 1, 'not one more');
  assert.ok(s.logs.some((m) => m.includes('REFUSED') && m.includes('mh-1')));
  s.state.refuses = '';
  s.later(29 * MIN);
  await s.all();
  assert.equal(s.told.length, 1);
  s.later(2 * MIN);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['gc-2', 'mh-3'], 'the other cars of the house do not wait behind it');
  s.later(HOUR);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['gc-2', 'mh-3', 'mh-1']);
});

test('a photo that is refused twice is done without: the car is looked at on the others', async () => {
  const l = car(1, 'mh', 20);
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 5) } });
  s.state.refuses = 'mh-1/2';
  s.state.ended = true;
  for (let i = 0; i < 4; i += 1) {
    await s.all();
    s.later(91 * MIN);
  }
  await s.all();
  assert.deepEqual([s.told.length, s.told[0]?.[1].photos], [1, 4]);
  assert.equal(s.asked.filter((u) => u === shots(l, 2)[1]).length, 2);
  assert.equal(s.logs.filter((m) => m.includes('REFUSED')).length, 2);
});

test('a look that says nothing is made three times at most; photos that show no car, once', async () => {
  const [dumb, bike] = [car(1, 'mh', 2), car(2, 'mh', 2.5)];
  const s = setup({ cars: [dumb, bike], photos: { [key(dumb)]: shots(dumb, 4), [key(bike)]: shots(bike, 4) } });
  s.says.set(shots(dumb, 1)[0]!, null);
  s.says.set(shots(bike, 1)[0]!, { ...SOUND, subject: 'other_vehicle' });
  const looks = () => s.went.flat().filter((u) => u.includes('mh-1')).length;
  await s.all();
  assert.equal(looks(), 1);
  s.later(50 * MIN);
  await s.all();
  assert.equal(looks(), 1, 'an hour later');
  s.later(15 * MIN);
  await s.all();
  assert.equal(looks(), 2);
  for (let i = 0; i < 6; i += 1) {
    s.later(2 * HOUR);
    await s.all();
  }
  assert.equal(looks(), 3);
  assert.equal(s.went.flat().filter((u) => u.includes('mh-2')).length, 1);
  assert.deepEqual([s.told.length, s.store.sights().size], [0, 0]);
  assert.deepEqual(s.logs, ['eyes: no car in the photos of mh-2']);
  // Other photos are another chance.
  s.made.photos[key(dumb)] = shots(dumb, 4, 20);
  s.made.cars = [{ ...dumb, photos: 12 }, bike];
  s.later(HOUR);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['mh-1']);
});

/** The month's money for the second looks, all of it spent, and of the first ones a little. */
const poor = () => {
  const store = openStore(':memory:');
  store.setMeta('sight.usd', JSON.stringify({ month: '2027-01', usd: 10.5, again: 10 }));
  return store;
};

test('a hard hit, an airbag, or a declared hit that does not show: looked at a second time by the better eyes, whose word stands', async () => {
  const cars = [car(1, 'mh', 30), car(2, 'mh', 31), car(3, 'mh', 32), car(4, 'mh', 33), car(5, 'mh', 34, { repairs: { seen: { intact: ['front'] } } } as Partial<SnapshotLot>)];
  const first = (n: number) => shots(cars[n - 1]!, 1)[0]!;
  const s = setup({ cars, photos: Object.fromEntries(cars.map((l) => [key(l), shots(l, 4)])) });
  s.says.set(first(1), HARD);
  s.says.set(first(2), { ...SOUND, hits: [{ place: 'rear', force: 'light' }] });
  s.says.set(first(4), { ...SOUND, airbags: 1 });
  for (const n of [1, 4]) s.says.set(AGAIN + first(n), second(SOUND));
  s.says.set(AGAIN + first(5), second(HARD as typeof SOUND));
  s.state.ended = true;
  await s.all();
  s.later(3 * MIN);
  await s.all();
  assert.deepEqual(s.went, [[1, 2, 3, 4, 5].map(first), [1, 4, 5].map((n) => AGAIN + first(n))], 'not a light hit, nor a sound car nothing is declared of');
  assert.equal(s.asked.length, 20, 'their photos are at hand');
  assert.deepEqual(s.told.length, 5, 'what the first look said stands meanwhile');
  assert.deepEqual([s.looker.stats().doubtful, s.looker.stats().sure], [3, 0]);

  s.later(3 * MIN);
  await s.all();
  const now = new Map(s.told);
  assert.deepEqual([now.get('mh-1')!.hits, now.get('mh-5')!.hits], [[], [{ place: 'front', force: 'hard' }]]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => now.get(`mh-${n}`)!.sure === true), [true, false, false, true, true]);
  assert.deepEqual(s.store.sights().get('mh-1'), now.get('mh-1'));
  const { looked, again, harder, softer, doubtful, sure } = s.looker.stats();
  assert.deepEqual([looked, again, harder, softer, doubtful, sure], [5, 3, 1, 2, 0, 3]);
  assert.deepEqual(JSON.parse(s.store.meta('sight.usd')!), { month: '2027-01', usd: 0.0325, again: 0.03 });
  assert.ok(s.logs.some((m) => m.includes('a second time: 1')));

  s.later(24 * HOUR);
  await s.all();
  assert.equal(s.went.length, 2, 'twice, and no more');
});

test('no hit where its house declares one: looked at a second time where the photos show that end, even from one corner, and not where they do not', async () => {
  const unseen = (id: number, ...places: string[]) => car(id, 'aq', 30, { repairs: { seen: { unseen: places } } } as Partial<SnapshotLot>);
  const cars = [unseen(1, 'front'), unseen(2, 'rear'), unseen(3, 'side'), unseen(4, 'rear', 'front')];
  const s = setup({ cars, photos: Object.fromEntries(cars.map((l) => [key(l), shots(l, 1)])) });
  for (const l of cars) s.says.set(shots(l, 1)[0]!, { ...SOUND, seen: ['front', 'left'] });
  s.state.ended = true;
  for (let i = 0; i < 3; i += 1) {
    await s.all();
    s.later(3 * MIN);
  }
  assert.deepEqual(s.went.flat().filter((name) => name.startsWith(AGAIN)), [1, 4].map((n) => AGAIN + shots(cars[n - 1]!, 1)[0]));
  assert.deepEqual([s.looker.stats().sure, s.looker.stats().doubtful], [2, 0]);
});

test('the second look: at once when the sale is near, after the first of every car of it, and never once it is over', async () => {
  const [near, other, past] = [car(1, 'mh', 1), car(3, 'mh', 1), car(2, 'mh', -5)];
  const s = setup({ cars: [near, other, past], photos: Object.fromEntries([near, other, past].map((l) => [key(l), shots(l, 4)])) });
  for (const l of [near, past]) s.says.set(shots(l, 1)[0]!, HARD);
  s.state.ended = true;
  await s.all();
  s.later(3 * MIN);
  await s.all();
  s.later(3 * MIN);
  await s.all();
  const name = shots(near, 1)[0]!;
  assert.deepEqual(s.went, [[name], [shots(other, 1)[0]], [AGAIN + name], [shots(past, 1)[0]]]);
  assert.equal(s.asked.length, 12);
  assert.equal(s.looker.stats().doubtful, 0);
});

test('the second look goes by the photos of the day, should they have changed since the first', async () => {
  const l = car(1, 'aq', 40, { photos: 1 });
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 1) } });
  s.says.set(shots(l, 1)[0]!, HARD);
  await s.all();
  s.made.photos[key(l)] = shots(l, 7);
  s.made.cars = [{ ...l, photos: 7 }];
  s.state.ended = true;
  for (let i = 0; i < 2; i += 1) {
    s.later(3 * MIN);
    await s.all();
  }
  assert.equal(s.asked.length, 8);
  assert.deepEqual([s.looker.seen('aq-1')!.sight!.photos, s.looker.seen('aq-1')!.sight!.sure], [7, true]);
});

test('what the second look says is believed at once: a fire the first did not see', async () => {
  const l = car(1, 'mh', 40);
  const name = shots(l, 1)[0]!;
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 4) } });
  s.says.set(name, HARD);
  s.says.set(AGAIN + name, second(BURNT as typeof SOUND));
  s.state.ended = true;
  for (let i = 0; i < 4; i += 1) {
    await s.all();
    s.later(3 * MIN);
  }
  assert.deepEqual(s.went, [[name], [AGAIN + name]]);
  assert.deepEqual(s.told.at(-1)![1].signs, ['burnt', 'rust']);
});

test('the second looks keep to their part of the money, a little more of it each day, for the nearest sales', async () => {
  const cars = Array.from({ length: 6 }, (_, i) => car(i + 1, 'mh', 200 - i * 10, { photos: 4 }));
  const photos = Object.fromEntries(cars.map((l) => [key(l), shots(l, 4)]));
  const start = (usd: number, spent: number) => {
    const store = openStore(':memory:');
    store.setMeta('sight.usd', JSON.stringify({ month: '2027-01', usd: spent, again: spent }));
    const s = setup({ cars, photos, store, usd });
    for (const l of cars) s.says.set(shots(l, 1)[0]!, HARD);
    s.state.ended = true;
    return s;
  };
  const again = (s: ReturnType<typeof setup>) => s.went.flat().filter((n) => n.startsWith(AGAIN)).map((n) => Number(/mh-(\d)/.exec(n)![1]));
  // The 15th at 8:00: ten dollars of the twenty are theirs, 46 % of the month is gone, a tenth more is at hand: 5.62.
  const s = start(20, 5.6);
  await s.all();
  s.later(3 * MIN);
  await s.all();
  assert.deepEqual(again(s), [6, 5, 4]);
  await s.all();
  assert.deepEqual(again(s), [6, 5, 4], 'those sent count before they are answered');
  s.later(3 * MIN);
  await s.all();
  s.later(1.5 * HOUR);
  await s.all();
  assert.deepEqual(again(s), [6, 5, 4, 3, 2], 'as the day goes');
  s.later(24 * HOUR);
  await s.all();
  assert.deepEqual(again(s), [6, 5, 4, 3, 2, 1]);
  // What is over the ten dollars of the first looks is theirs, and never less than half.
  const all = [6, 5, 4, 3, 2, 1];
  for (const [usd, spent, sent] of [[50, 22, all], [50, 23, []], [12, 3, all], [12, 4, []]] as const) {
    const t = start(usd, spent);
    await t.all();
    t.later(3 * MIN);
    await t.all();
    assert.deepEqual(again(t), sent, `${spent} of ${usd}`);
  }
});

test('a second look that says nothing is made three times at most: what the first said stays', async () => {
  const l = car(1, 'mh', 40);
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 4) } });
  const name = shots(l, 1)[0]!;
  s.says.set(name, HARD);
  s.says.set(AGAIN + name, null);
  s.state.ended = true;
  for (let i = 0; i < 10; i += 1) {
    await s.all();
    s.later(3 * HOUR);
  }
  assert.deepEqual(s.went, [[name], [AGAIN + name], [AGAIN + name], [AGAIN + name]]);
  assert.equal(s.told.length, 1);
  assert.deepEqual(s.looker.seen('mh-1')!.sight!.hits, [{ place: 'front', force: 'hard' }]);
});

test("the first look's answer, come after the second's, changes nothing", async () => {
  const l = car(1, 'mh', 4);
  const name = shots(l, 1)[0]!;
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 4) } });
  s.says.set(name, HARD);
  s.says.set(AGAIN + name, second(SOUND));
  await s.all();
  s.later(2.5 * HOUR);
  await s.all();
  assert.deepEqual(s.went, [[name], [name], [AGAIN + name]], 'its sale came near before the answer');
  s.state.ended = true;
  s.later(3 * MIN);
  await s.all();
  assert.deepEqual(s.told.map(([, x]) => x.hits.length), [1, 0]);
  assert.equal(s.went.length, 3);
});

test('a second look under way is found again after a restart', async () => {
  const l = car(1, 'mh', 40);
  const photos = { [key(l)]: shots(l, 4) };
  const before = setup({ cars: [l], photos });
  before.says.set(shots(l, 1)[0]!, HARD);
  before.state.ended = true;
  await before.all();
  before.later(3 * MIN);
  await before.all();
  assert.deepEqual(before.store.sightBatches().map((b) => b.cars.map((c) => c.again)), [[true]]);

  const after = setup({ cars: [l], photos, store: before.store });
  after.later(4 * MIN);
  await after.all();
  assert.deepEqual([after.asked, after.went], [[], []], 'its answer is waited for');
});

test('other photos of a car looked at twice go to the better eyes, and wait while they cannot be paid for', async () => {
  const l = car(1, 'aq', 40, { photos: 1 });
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 1) } });
  const name = shots(l, 1)[0]!;
  s.says.set(name, HARD);
  s.state.ended = true;
  const settled = async () => {
    for (let i = 0; i < 3; i += 1) {
      await s.all();
      s.later(3 * MIN);
    }
  };
  await settled();
  assert.deepEqual(s.went, [[name], [AGAIN + name]]);
  const money = s.store.meta('sight.usd')!;
  s.store.setMeta('sight.usd', JSON.stringify({ month: '2027-01', usd: 10.5, again: 10 }));
  s.made.photos[key(l)] = shots(l, 9);
  s.made.cars = [{ ...l, photos: 9 }];
  await settled();
  assert.equal(s.went.length, 2);
  assert.equal(s.looker.seen('aq-1')!.sight!.photos, 1, 'what was seen of it stays');
  s.store.setMeta('sight.usd', money);
  s.later(11 * MIN);
  await settled();
  assert.deepEqual(s.went.slice(2), [[AGAIN + name]]);
  assert.deepEqual([s.looker.seen('aq-1')!.sight!.photos, s.looker.seen('aq-1')!.sight!.sure], [9, true]);
});

test('the photos kept at hand for a second look have a limit: the oldest are asked for again', async () => {
  const cars = [car(1, 'mh', 40), car(2, 'mh', 41)];
  const s = setup({ cars, photos: Object.fromEntries(cars.map((l) => [key(l), [...shots(l, 2), `https://cdn.example/${key(l)}/huge.jpg`]])) });
  for (const l of cars) s.says.set(shots(l, 1)[0]!, HARD);
  await s.all();
  assert.equal(s.asked.length, 6);
  s.state.ended = true;
  s.later(3 * MIN);
  await s.all();
  assert.equal(s.went.flat().filter((n) => n.startsWith(AGAIN)).length, 2);
  assert.deepEqual(s.asked.slice(6), s.made.photos['mh-1'], 'those of the first car only');
});

test('burnt, or stripped of its parts: believed once the better eyes see it too', async () => {
  const l = car(1, 'mh', 30);
  const first = shots(l, 1)[0]!;
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 5) } });
  s.says.set(first, BURNT);
  s.state.ended = true;
  for (let i = 0; i < 3; i += 1) {
    await s.all();
    s.later(3 * MIN);
  }
  assert.deepEqual(s.went, [[first], [AGAIN + first]]);
  assert.deepEqual(s.told.map(([, x]) => x.signs), [['rust'], ['burnt', 'rust']]);
  assert.equal(JSON.parse(s.store.meta('sight.usd')!).again, 0.01, 'with others, for half the price');
});

test('burnt, or stripped of its parts, with no money for the better eyes: believed once it is seen twice', async () => {
  const l = car(1, 'mh', 30);
  const first = shots(l, 1)[0]!;
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 5) }, store: poor() });
  s.says.set(first, BURNT);
  s.state.ended = true;
  await s.all();
  s.later(3 * MIN);
  await s.all();
  assert.deepEqual(s.went, [[first], [first]], 'looked at again at once, on its own');
  assert.deepEqual(s.told.map(([, x]) => x.signs), [['rust'], ['burnt', 'rust']]);
  s.later(24 * HOUR);
  await s.all();
  assert.equal(s.went.length, 2, 'and no more');
  // Once there is money again, the better eyes check it all the same: such a car is left without a price.
  s.store.setMeta('sight.usd', JSON.stringify({ month: '2027-01', usd: 1, again: 0 }));
  s.later(11 * MIN);
  await s.all();
  assert.deepEqual(s.went.slice(2), [[AGAIN + first]]);

  const other = car(2, 'mh', 1);
  const t = setup({ cars: [other], photos: { [key(other)]: shots(other, 5) }, store: poor() });
  t.says.set(shots(other, 1)[0]!, BURNT);
  await t.looker.turn();
  t.says.delete(shots(other, 1)[0]!);
  await t.all();
  assert.deepEqual(t.told.map(([, x]) => x.signs), [['rust'], []], 'seen once only: not believed');
});

test('a car is looked at again when it has more photos, or others, and not otherwise', async () => {
  const l = car(1, 'mh', 1, { photos: 3 });
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 3) } });
  const turnTo = async (n: number, from = 1) => {
    s.made.photos[key(l)] = shots(l, n, from);
    s.made.cars = [{ ...l, photos: n }];
    s.later(11 * MIN);
    await s.all();
    return s.went.length;
  };
  assert.equal(await turnTo(3), 1);
  assert.equal(await turnTo(5), 1, 'two more do not call for it');
  assert.equal(await turnTo(6), 2);
  assert.equal(await turnTo(10), 3);
  assert.equal(await turnTo(10), 3);
});

test('Copart and PLC Auction: the copy the extension sent is looked at, nothing is asked of their servers', async () => {
  const [near, far, none] = [car(1, 'cp', 1), car(2, 'cp', 30), car(3, 'pl', 1)];
  const s = setup({
    cars: [near, far, none],
    photos: { 'cp-1': ['https://cdn.example/never.jpg'], 'cp-2': ['https://cdn.example/never.jpg'], 'pl-3': ['https://cdn.example/never.jpg'] },
    copies: { 'cp-1': 'cp-1-s.jpg', 'cp-2': 'cp-2-s.jpg' },
  });
  s.state.ended = true;
  await s.all();
  s.later(11 * MIN);
  await s.all();
  assert.deepEqual(s.went, [['cp-1-s.jpg'], ['cp-2-s.jpg']]);
  // Larger ones come in their place.
  s.made.copies['cp-1'] = 'cp-1.jpg';
  s.made.copies['cp-2'] = 'cp-2.jpg';
  s.later(11 * MIN);
  await s.all();
  assert.deepEqual(s.went.slice(2), [['cp-1.jpg'], ['cp-2.jpg']]);
  s.later(11 * MIN);
  await s.all();
  assert.deepEqual([s.went.length, s.asked], [4, []]);
});

test('a car of Marhaba waits for the photos of its own page, and for those put in place of its card', async () => {
  const [listed, carded] = [car(1, 'mh', 30, { photos: 1 }), car(2, 'mh', 30, { photo: null })];
  const s = setup({ cars: [listed, carded], photos: { [key(listed)]: shots(listed, 1), [key(carded)]: shots(carded, 6) } });
  await s.all();
  assert.deepEqual(s.asked, []);
  s.later(28 * HOUR);
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['mh-1'], 'the one it has is looked at once the sale is near; a card never is');
});

test('a document among the photos is not looked at, nor counted', async () => {
  const l = car(1, 'aw', 2);
  const [a, b, c] = shots(l, 3);
  const s = setup({ cars: [l], photos: { [key(l)]: [a!, b!.replace('.jpg', '.pdf'), c!] } });
  await s.all();
  assert.equal(s.told[0]![1].photos, 2);
});

test("Al Wataneya's server is left alone around the hour its vehicles close", async () => {
  const [closing, other] = [car(1, 'aw', 0.25), car(2, 'aw', 40)];
  const s = setup({ cars: [closing, other], photos: { [key(closing)]: shots(closing, 4), [key(other)]: shots(other, 4) } });
  await s.all();
  assert.deepEqual(s.asked, []);
  s.made.cars = [{ ...closing, status: 'closed' }, other];
  s.later(50 * MIN);
  await s.all();
  assert.equal(s.asked.length, 8);
});

test("once the month's money is spent, nothing more is looked at before the next one", async () => {
  const cars = Array.from({ length: 5 }, (_, i) => car(i + 1, 'mh', 1 + i / 10));
  const s = setup({ cars, photos: Object.fromEntries(cars.map((l) => [key(l), shots(l, 4)])), usd: 0.002 });
  await assert.rejects(s.all(), (err) => err instanceof Rest && err.why === 'spent');
  assert.equal(s.told.length, 2);
  s.later(17 * 24 * HOUR);
  s.made.cars = cars.map((l) => ({ ...l, status: 'closed' }));
  s.state.ended = true;
  await s.all();
  assert.equal(s.went.flat().length, 5, 'February');
});

test('without an answer from Claude, the photos at hand are kept for the next time', async () => {
  const l = car(1, 'mh', 1);
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 4) } });
  s.state.fails = new Rest('busy');
  await assert.rejects(s.all(), Rest);
  s.state.fails = null;
  s.later(MIN);
  await s.all();
  assert.equal(s.asked.length, 4);
  assert.equal(s.told.length, 1);
});

test('cars not taken together are looked at one by one', async () => {
  const cars = [car(1, 'mh', 30), car(2, 'mh', 31)];
  const s = setup({ cars, photos: Object.fromEntries(cars.map((l) => [key(l), shots(l, 4)])) });
  s.state.fails = new Error('one of them is no image');
  await assert.rejects(s.all(), /no image/);
  s.state.fails = null;
  await s.all();
  assert.deepEqual(s.went, cars.map((l) => [shots(l, 1)[0]]));
});

test('run: the reason of a rest is told once, and a stop ends it at once', async () => {
  const l = car(1, 'mh', 1);
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 4) } });
  s.state.fails = new Rest('credit');
  const running = s.looker.run();
  for (let i = 0; i < 50 && s.looker.stats().resting === null; i += 1) await new Promise((done) => setTimeout(done, 2));
  assert.equal(s.looker.stats().resting, 'credit');
  assert.deepEqual(s.logs.filter((m) => m.includes('credit')).length, 1);
  s.looker.stop();
  await running;
  assert.equal(s.told.length, 0);
});
