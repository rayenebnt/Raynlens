import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Refused } from '../../collector/src/http.ts';
import type { Sight } from '../../collector/src/sight.ts';
import { openStore, type Store } from '../../collector/src/store.ts';
import type { House, SnapshotLot } from '../../collector/src/view.ts';
import { Rest, type Eyes, type Look } from '../src/eyes.ts';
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

interface Setup {
  cars: SnapshotLot[];
  /** The photos of each car, by its key. */
  photos?: Record<string, string[]>;
  store?: Store;
  usd?: number;
  /** The copies the extension sent, by the car's key. */
  copies?: Record<string, { name: string; small: boolean }>;
}

/**
 * A looker over made-up cars, whose clock the test moves. Its photos are the bytes of their own addresses, and what it is told of a car is
 * what `says` holds for the first address, or that it is sound.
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
  const nameOf = (list: readonly Uint8Array[]) => Buffer.from(list[0]!).toString();
  const lookOf = (first: string, price: number): Look => ({ answer: says.has(first) ? says.get(first) : SOUND, usd: price });
  const eyes: Eyes = {
    look: async (list) => {
      if (state.fails) throw state.fails;
      went.push([nameOf(list)]);
      return lookOf(nameOf(list), 0.001);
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
      return state.ended ? new Map(batches.get(id)!.map((first, i) => [i, lookOf(first, 0.0005)])) : null;
    },
  };
  const made = { cars, photos, copies };
  const looker = createLooker({
    store: { ...store, photosToSee: (house: string, id: number) => made.photos[house === 'ea' ? String(id) : `${house}-${id}`] ?? [] },
    feed: { cars: () => made.cars, lot: (k) => made.cars.find((l) => key(l) === k), sighted: (list) => void told.push(...list) },
    eyes,
    sentPhoto: (house, id) => {
      const copy = made.copies[`${house}-${id}`];
      return copy ? { ...copy, read: () => Buffer.from(copy.name) } : null;
    },
    download: async (url) => {
      asked.push(url);
      if (state.refuses && url.includes(state.refuses)) throw new Refused('403');
      return { data: Buffer.from(url) };
    },
    shrink: async (file) => (Buffer.from(file).toString().endsWith('.pdf') ? null : { data: Buffer.from(file), width: 800, height: 600, from: 1_600 }),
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

test('a house that refuses a photo is left alone for half an hour; the others are not', async () => {
  const [mh, gc] = [car(1, 'mh', 1), car(2, 'gc', 2)];
  const s = setup({ cars: [mh, gc], photos: { [key(mh)]: shots(mh, 4), [key(gc)]: shots(gc, 4) } });
  s.state.refuses = 'mh-1';
  await s.all();
  assert.deepEqual(s.told.map(([k]) => k), ['gc-2']);
  assert.equal(s.asked.filter((u) => u.includes('mh-1')).length, 1, 'not one more');
  assert.ok(s.logs.some((m) => m.includes('REFUSED')));
  s.state.refuses = '';
  s.later(29 * MIN);
  await s.all();
  assert.equal(s.told.length, 1);
  s.later(2 * MIN);
  await s.all();
  assert.equal(s.told.length, 2);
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

test('burnt, or stripped of its parts: believed once it is seen twice', async () => {
  const l = car(1, 'mh', 30);
  const first = shots(l, 1)[0]!;
  const s = setup({ cars: [l], photos: { [key(l)]: shots(l, 5) } });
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

  const other = car(2, 'mh', 1);
  const t = setup({ cars: [other], photos: { [key(other)]: shots(other, 5) } });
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
    copies: { 'cp-1': { name: 'cp-1-s.jpg', small: true }, 'cp-2': { name: 'cp-2-s.jpg', small: true } },
  });
  await s.all();
  assert.deepEqual(s.went, [['cp-1-s.jpg']], 'a small copy waits for a larger one, unless the sale is near');
  s.made.copies['cp-1'] = { name: 'cp-1.jpg', small: false };
  s.made.copies['cp-2'] = { name: 'cp-2.jpg', small: false };
  s.later(11 * MIN);
  await s.all();
  assert.deepEqual(s.went.slice(1), [['cp-1.jpg'], ['cp-2.jpg']]);
  assert.deepEqual(s.asked, []);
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
