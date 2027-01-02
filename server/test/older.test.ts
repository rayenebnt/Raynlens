// The cars for a version of the extension from before the repairs of December 2026 (server/src/older.ts): the same amounts, and
// nothing it has no name for. What asks with REPAIRS_PARAM gets them whole.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aqCarOf } from '../../collector/src/alqaryah.ts';
import { cpCarOf } from '../../collector/src/copart.ts';
import type { GcCar } from '../../collector/src/gulf.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import { openStore } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { unpack, type PackedLots } from '../../prototype/src/lib/light.ts';
import { HOUSES_PARAM } from '../../prototype/src/lib/lot.ts';
import { REPAIRS_PARAM } from '../../prototype/src/lib/repair-ops.ts';
import type { Ads } from '../src/ads.ts';
import { createFeed } from '../src/feed.ts';
import { createHalls } from '../src/halls.ts';
import { older } from '../src/older.ts';
import type { Photos } from '../src/photos.ts';
import { createWeb } from '../src/web.ts';

const HOUR = 60 * 60_000;
/** The sale of its cars, on a page opened now. */
const SALE = { at: new Date(Date.now() + HOUR).toISOString(), read: Date.now(), place: 'Al Sajaa', own: true };
/** A car as the extension reads it on Al Qaryah's pages: a luxury one by its make, hit as said. */
const aqCar = (lot: number, over: Record<string, unknown> = {}) => ({
  lot,
  name: '2020 PORSCHE Example',
  body: 'SUV',
  odometer: 50_000,
  unit: 'km',
  damage: ['Front End'],
  state: ['NO START'],
  start: 12_000,
  url: 'https://alqaryahauction.com/vehicle-details/example/car/2020-0123456789abcdef01234567',
  sale: SALE,
  ...over,
});

/** What such cars are on sale for, so that each has a value. */
const listing = (i: number): ResaleListing => ({
  source: 'cars24',
  id: `c${i}`,
  make: 'PORSCHE',
  model: 'EXAMPLE',
  year: 2020,
  variant: null,
  fuel: 'Petrol',
  km: 50_000 + i * 137,
  price: 200_000,
  priceBefore: null,
  specs: 'gcc',
  city: 'Dubai',
  siteStatus: 'AVAILABLE',
  url: `https://example.com/c${i}`,
  image: null,
});

async function server() {
  const store = openStore(':memory:');
  const now = Date.now();
  store.applyResale('cars24', [1, 2, 3, 4].map((i) => ({ listing: listing(i), raw: {} })), new Date(now).toISOString());
  store.keepAqCars([900001, 900002].map((lot) => aqCarOf(aqCar(lot, lot === 900002 ? { damage: ['ALL OVER'] } : {}), now)!), new Date(now).toISOString());
  const feed = createFeed(store, () => null);
  const halls = createHalls({ feed, store, log: () => {} });
  const web = createWeb({
    key: '',
    feed,
    photos: { spotOf: () => null, get: async () => null, keepSent: () => false, small: () => false } as unknown as Photos,
    halls,
    ads: { take: () => 0 } as unknown as Ads,
    siteDir: '.',
    log: () => {},
    status: () => ({}),
  });
  const { port } = await web.listen(0, '127.0.0.1');
  const at = `http://127.0.0.1:${port}/api/`;
  return { store, feed, halls, at, close: async () => (await web.close(), store.close()) };
}
type Lot = SnapshotLot;
const ops = (l: Pick<Lot, 'repairs'>) => l.repairs!.lines.map((x) => x.op as string);

test('a car for a version that knows fewer repairs: the same amounts, the repairs, the class and the notes it has names for', async () => {
  const s = await server();
  try {
    const [front, all] = ['aq-900001', 'aq-900002'].map((k) => s.feed.lot(k)!);
    assert.equal(front!.repairs!.class, 'L');
    for (const op of ['bumper_new', 'airbag', 'chassis', 'start']) assert.ok(ops(front!).includes(op), op);
    const was = older(front!);
    assert.equal(was.repairs!.class, 'D');
    assert.ok(ops(was).includes('bumper_new') && !['airbag', 'chassis', 'start'].some((op) => ops(was).includes(op)));
    const { lines: _, class: __, ...rest } = front!.repairs!;
    const { lines: ___, class: ____, ...same } = was.repairs!;
    assert.deepEqual(same, rest, 'nothing else changes, the amounts first');
    assert.deepEqual({ ...was, repairs: null }, { ...front, repairs: null });
    // The reason why a value is not a firm one, in the words it has.
    assert.ok(all!.resale.notes.includes('wreck'));
    assert.ok(!older(all!).resale.notes.includes('wreck') && older(all!).resale.notes.includes('condition'));
    assert.equal(older({ ...front!, repairs: null }).repairs, null);
    // The car itself is left as it is.
    assert.ok(ops(front!).includes('airbag'));
  } finally {
    await s.close();
  }
});

test('whoever does not say that it knows the new repairs gets the former ones, at every address', async () => {
  const s = await server();
  const car = s.feed.lot('aq-900001')!;
  const [now, before] = [car, older(car)].map((l) => JSON.parse(JSON.stringify(l.repairs)) as Lot['repairs']);
  const get = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${s.at}${path}`, init);
    return { status: res.status, etag: res.headers.get('etag'), body: res.status === 200 ? ((await res.json()) as { lots: Lot[] }) : null };
  };
  const asked = (path: string, body: unknown) => get(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const first = (r: { body: { lots: Lot[] } | null }) => r.body!.lots.find((l) => l.id === 900001)!.repairs;
  try {
    const [lots, lotsWas] = [await get(`lots?${REPAIRS_PARAM}`), await get('lots')];
    assert.deepEqual([first(lots), first(lotsWas)], [now, before]);
    // Two copies for a browser: one never stands for the other.
    assert.notEqual(lots.etag, lotsWas.etag);
    assert.deepEqual(
      await Promise.all([get(`lots?${REPAIRS_PARAM}`, { headers: { 'If-None-Match': lotsWas.etag! } }), get('lots', { headers: { 'If-None-Match': lotsWas.etag! } })]).then((r) => r.map((x) => x.status)),
      [200, 304],
    );
    const details = [await asked(`details?${REPAIRS_PARAM}`, { ids: ['aq-900001'] }), await asked('details', { ids: ['aq-900001'] })];
    assert.deepEqual(details.map(first), [now, before]);
    const estimate = [await asked(`estimate?${REPAIRS_PARAM}`, { cars: [aqCar(900001)] }), await asked('estimate', { cars: [aqCar(900001)] })];
    assert.deepEqual(estimate.map((r) => ops(r.body!.lots[0]!).includes('airbag')), [true, false]);
    // The page that shows the prices has another table now: a page left open goes without it.
    assert.deepEqual([(await get(`repair-prices?${REPAIRS_PARAM}`)).status, (await get('repair-prices')).status], [200, 404]);
    // The light lots of the site, and the cars that change while a page is open.
    const lightOf = async (path: string) => unpack(((await (await fetch(`${s.at}${path}`)).json()) as { lots: PackedLots }).lots).find((l) => l.id === 900002)!;
    assert.ok((await lightOf(`lots?light=1&${REPAIRS_PARAM}`)).resale.notes!.includes('wreck'));
    assert.ok(!(await lightOf('lots?light=1')).resale.notes!.includes('wreck'));
    let start = 12_000;
    const live = async (path: string) => {
      const ctl = new AbortController();
      const res = await fetch(`${s.at}${path}`, { signal: ctl.signal });
      const reader = res.body!.getReader();
      let text = '';
      setTimeout(() => s.feed.estimate([aqCarOf(aqCar(900001, { start: (start += 500) }), Date.now())!], true), 20);
      while (!/event: lots\ndata: .+\n/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
      ctl.abort();
      return (JSON.parse(/event: lots\ndata: (.+)/.exec(text)![1]!) as { lots: Lot[] }).lots[0]!.repairs;
    };
    const since = `since=${encodeURIComponent(s.feed.cursor)}`;
    assert.deepEqual(await live(`live?${since}&${REPAIRS_PARAM}`), now);
    assert.deepEqual(await live(`live?since=${encodeURIComponent(s.feed.cursor)}`), before);
  } finally {
    await s.close();
  }
});

test("a version from before Gulf Cars Auction's cars were on the site gets those of the other houses, and hears of their halls alone", async () => {
  const s = await server();
  const START = Date.now() - HOUR;
  const iso = (ms: number) => new Date(ms).toISOString();
  const gcCar = (n: number): GcCar => ({
    id: 7_100_000 + n, lot: `TEST000000${n}`, year: 2020, make: 'PORSCHE', model: 'EXAMPLE', odometer: 50_000, unit: 'km', wrong: false, body: 'SUV', color: null, fuel: 'Petrol', gearbox: null,
    keys: true, damage: [], state: ['Run & Drive'], run: n, start: 12_000, photo: null, photos: 0,
  });
  try {
    s.store.keepGcSales([{ id: 7001, startsAt: iso(START), branch: 'Al Sajaa, Sharjah', total: 30 }], iso(START - HOUR));
    s.store.keepGcCars(7001, [1, 2, 3].map(gcCar), iso(START - HOUR));
    s.feed.refresh();
    const read = async (path: string) => (await (await fetch(`${s.at}${path}`)).json()) as { lots: Lot[] & PackedLots };
    const count = (lots: { house?: string | undefined }[]) => lots.filter((l) => l.house === 'gc').length;
    for (const [asks, gets] of [[`${REPAIRS_PARAM}&${HOUSES_PARAM}`, 3], [`${REPAIRS_PARAM}&houses=6`, 0], [REPAIRS_PARAM, 0], ['', 0]] as const) {
      assert.deepEqual([count((await read(`lots?${asks}`)).lots), count(unpack((await read(`lots?light=1&${asks}`)).lots))], [gets, gets], asks);
    }
    s.halls.gulf({ sale: 7001, left: [{ id: 7_100_001, lot: 'TEST0000001', run: 1, name: 'PORSCHE EXAMPLE', year: 2020 }], aside: [], since: START, none: null });
    const followed = async (path: string) => {
      const ctl = new AbortController();
      const reader = (await fetch(`${s.at}live?${path}`, { signal: ctl.signal })).body!.getReader();
      let text = '';
      while (!/event: halls\ndata: .+\n/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
      ctl.abort();
      return (JSON.parse(/event: halls\ndata: (.+)/.exec(text)![1]!) as { halls: { house: string }[] }).halls.map((h) => h.house);
    };
    assert.deepEqual([await followed(`${REPAIRS_PARAM}&${HOUSES_PARAM}`), await followed(`${REPAIRS_PARAM}&houses=6`), await followed('')], [['gc'], [], []]);
  } finally {
    s.halls.stop();
    await s.close();
  }
});

test("a version from before Copart's cars were on the site gets the others", async () => {
  const s = await server();
  const cpCar = (lot: number, over: Record<string, unknown> = {}) =>
    cpCarOf({ lot, name: '2020 EXAMPLE CAR', km: 50_000, category: 'Q', damage: [], bid: 1_000, at: new Date(Date.now() + 24 * HOUR).toISOString(), page: true, ...over }, Date.now())!;
  const read = async (path: string) => (await (await fetch(`${s.at}${path}`)).json()) as { lots: Lot[] & PackedLots };
  try {
    s.feed.estimateCp([cpCar(70000001)], true);
    const houses = (lots: { house?: string | undefined }[]) => [...new Set(lots.map((l) => l.house))].sort();
    // As today's versions ask, as those of the new repairs did, and as those of before them.
    const all = `${REPAIRS_PARAM}&${HOUSES_PARAM}`;
    for (const [asks, gets] of [[all, ['aq', 'cp']], [REPAIRS_PARAM, ['aq']], ['', ['aq']]] as const) {
      assert.deepEqual(houses((await read(`lots?${asks}`)).lots), gets, asks);
      assert.deepEqual(houses(unpack((await read(`lots?light=1&${asks}`)).lots)), gets, asks);
    }
    // One of the new repairs gets the others whole.
    assert.deepEqual((await read(`lots?${REPAIRS_PARAM}`)).lots, (await read(`lots?${all}`)).lots.filter((l) => l.house !== 'cp'));
    // As they change: nothing of them, and the page goes on from there.
    const live = async (path: string, change: () => void) => {
      const ctl = new AbortController();
      const res = await fetch(`${s.at}${path}since=${encodeURIComponent(s.feed.cursor)}`, { signal: ctl.signal });
      const reader = res.body!.getReader();
      let text = '';
      setTimeout(change, 20);
      while (!/id: .+\nevent: lots\ndata: .+\n/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
      ctl.abort();
      const [, id, data] = /id: (.+)\nevent: lots\ndata: (.+)/.exec(text)!;
      return { id, lots: (JSON.parse(data!) as { lots: Lot[] & PackedLots }).lots };
    };
    const bid = (n: number) => () => s.feed.estimateCp([cpCar(70000001, { bid: n })], true);
    assert.deepEqual((await live(`live?${all}&`, bid(2_000))).lots.map((l) => [l.house, l.price]), [['cp', 2_000]]);
    for (const [asks, amount] of [['live?', 3_000], [`live?${REPAIRS_PARAM}&`, 3_500]] as const) {
      const old = await live(asks, bid(amount));
      assert.deepEqual([old.lots, old.id], [[], s.feed.cursor]);
    }
    assert.deepEqual(unpack((await live('live?light=1&', bid(4_000))).lots), []);
    // Its sale as it goes on, a lane followed: they do not hear of it.
    s.feed.estimateCp([cpCar(70000002, { at: new Date(Date.now() - HOUR).toISOString(), lane: 'lane-a', run: 12 })], true);
    s.halls.report(
      'cp',
      [{ branch: null, lane: 'a', run: 12, lot: 70000002, name: 'EXAMPLE CAR', year: 2020, age: 0, bid: null, bidAge: 0, next: [], whole: false }],
      'pa',
    );
    const followed = async (path: string) => {
      const ctl = new AbortController();
      const reader = (await fetch(`${s.at}live?${path}`, { signal: ctl.signal })).body!.getReader();
      let text = '';
      while (!/event: halls\ndata: .+\n/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
      ctl.abort();
      return (JSON.parse(/event: halls\ndata: (.+)/.exec(text)![1]!) as { halls: { house: string }[] }).halls.map((h) => h.house);
    };
    assert.deepEqual([await followed(all), await followed(REPAIRS_PARAM), await followed('')], [['cp'], [], []]);
  } finally {
    await s.close();
  }
});
