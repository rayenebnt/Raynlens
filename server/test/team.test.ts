// What feeds the site is taken from the team only: those who have its code, which their extension sends besides the access code, and the
// iPhone's script by itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aqCarOf } from '../../collector/src/alqaryah.ts';
import type { MhOnPage } from '../../collector/src/marhaba.ts';
import { openStore } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';
import { REPAIRS_PARAM } from '../../prototype/src/lib/repair-ops.ts';
import type { Ads } from '../src/ads.ts';
import { createFeed } from '../src/feed.ts';
import { createHalls } from '../src/halls.ts';
import type { Looker } from '../src/looker.ts';
import type { Photos } from '../src/photos.ts';
import { createWeb } from '../src/web.ts';

const KEY = 'K7QM-2XPF';
const TEAM = 'TEST-CODE';
const HOUR = 3_600_000;

const aqCar = (lot: number, over: Record<string, unknown> = {}) => ({
  lot,
  name: '2020 EXAMPLE Car',
  odometer: 50_000,
  unit: 'mi',
  damage: ['Front End'],
  state: [],
  start: 12_000,
  url: 'https://alqaryahauction.com/vehicle-details/example/car/2020-0123456789abcdef01234567',
  ...over,
});
const plCar = () => ({
  from: 41,
  country: 'AE',
  ref: '12345678',
  name: '2020 EXAMPLE Car',
  km: 50_000,
  damage: ['Front End'],
  bid: 1_000,
  endsAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  house: 'Copart',
  place: 'Dubai',
  page: true,
  url: 'https://plc.auction/auction/lot/example-car-2020-41-12345678',
});

/** A server with a sale of Al Qaryah under way, and what it takes in. */
async function server(over: { devKey?: string; devFrom?: number; key?: string; looker?: Pick<Looker, 'seen' | 'photo'> } = {}) {
  const store = openStore(':memory:');
  const now = Date.now();
  const start = new Date(now - HOUR).toISOString();
  store.keepAqCars([aqCarOf(aqCar(900001, { run: 5, sale: { at: start, read: now, place: 'Al Sajaa', own: true } }), now)!], start);
  const feed = createFeed(store, () => null);
  const halls = createHalls({ feed, store, log: () => {} });
  const ads: unknown[] = [];
  const photos = { spotOf: () => null, get: async () => null, keepSent: () => false, small: () => false } as unknown as Photos;
  const taker = { take: (some: unknown[]) => ads.push(...some) } as unknown as Ads;
  const shown: MhOnPage[] = [];
  const marhaba = (page: MhOnPage) => (shown.push(page), { cars: page.cars.slice(1), sales: [], reading: true, readAt: null });
  const web = createWeb({ key: KEY, feed, photos, halls, ads: taker, marhaba, siteDir: '.', log: () => {}, status: () => ({}), ...over });
  const { port } = await web.listen(0, '127.0.0.1');
  const at = `http://127.0.0.1:${port}/api/`;
  /** The status of the answer, and what it says. */
  const call = async (path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const access: Record<string, string> = over.key === '' ? {} : { 'X-Raynlens-Key': KEY };
    const res = await fetch(`${at}${path}${path.includes('?') ? '&' : '?'}${REPAIRS_PARAM}`, { headers: { ...access, ...headers }, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }) });
    return [res.status, (await res.json()) as Record<string, unknown>] as const;
  };
  const day = (n: number) => new Date(now + 4 * HOUR + n * 24 * HOUR).toISOString().slice(0, 10);
  /** What the extension of the team says, by the address it goes to. */
  const said = {
    hall: { house: 'aq', blocks: [{ run: 5, lot: 900001, age: 12_000 }] },
    sales: { from: day(0), to: day(9), sales: [{ day: day(3), place: 'ACA - Al Sajaa' }] },
    listings: { ads: [{ url: 'https://uae.dubizzle.com/motors/used-cars/nissan/altima/2026/12/1/a-car-1---0000000000000000000000000000000a/', year: 2019, km: 90_000, price: 40_000 }] },
    'photo/pl-41012345678': 'x',
    marhaba: { cars: [12345], sales: [1875] },
  };
  const close = async () => {
    await web.close();
    store.close();
  };
  return { store, feed, halls, ads, shown, call, said, at, close };
}
/** Its answer to who tells it of the hall of that sale. */
const heard = ({ feed }: Awaited<ReturnType<typeof server>>) => [200, { taken: 1, halls: [{ sale: feed.hallSales()[0]!.id, lane: null }] }];

test("with the team's code set, what feeds the site is taken with it only", async () => {
  const s = await server({ devKey: TEAM });
  try {
    for (const [path, body] of Object.entries(s.said)) assert.deepEqual(await s.call(path, body), [403, { error: 'dev' }], path);
    assert.deepEqual(await s.call('wanted'), [403, { error: 'dev' }]);
    assert.deepEqual([s.halls.bids(), s.ads, s.shown, s.feed.hallSales().length], [{}, [], [], 1], 'nothing was taken');
    // A wrong code, a little later.
    const from = Date.now();
    assert.deepEqual(await s.call('hall', s.said.hall, { 'X-Raynlens-Dev': 'TEST-CODA' }), [403, { error: 'dev' }]);
    assert.ok(Date.now() - from >= 790, 'a wrong code is answered late');
    assert.deepEqual(s.halls.bids(), {});

    // The right one, as typed: its case and spaces do not count.
    const team = { 'X-Raynlens-Dev': 'test- code' };
    assert.deepEqual(await s.call('hall', s.said.hall, team), heard(s));
    assert.deepEqual(await s.call('sales', s.said.sales, team), [200, { kept: 1 }]);
    assert.deepEqual([(await s.call('listings', s.said.listings, team))[0], s.ads.length], [200, 1]);
    assert.deepEqual(await s.call('marhaba', s.said.marhaba, team), [200, { on: 0, sales: [], news: { cars: 0, sales: 0 }, reading: true, readAt: null }]);
    assert.deepEqual(s.shown, [s.said.marhaba]);
    assert.deepEqual(await s.call('marhaba', { cars: ['12345'], sales: [] }, team), [400, { error: 'body' }]);
    assert.equal((await s.call('wanted', undefined, team))[0], 200);
    assert.deepEqual(await s.call('photo/pl-41012345678', 'x', team), [404, { error: 'not_found' }], 'the site has no such car');
    // By itself too: the iPhone's script has no access code.
    assert.deepEqual(await s.call('hall', s.said.hall, { ...team, 'X-Raynlens-Key': 'no' }), heard(s));
  } finally {
    await s.close();
  }
});

test('the cars any reader has valued are answered, and kept from the team only', async () => {
  const s = await server({ devKey: TEAM });
  const cars = [aqCar(900002, { sale: { at: new Date(Date.now() + 24 * HOUR).toISOString(), read: Date.now(), place: 'ACA - Ind 2', own: true } })];
  const known = () => s.feed.snapshot().lots.map((l) => l.id);
  try {
    const [status, answer] = await s.call('estimate', { cars });
    assert.deepEqual([status, (answer.lots as { id: number }[]).map((l) => l.id), 'photos' in answer], [200, [900002], false]);
    const [, pl] = await s.call('estimate', { house: 'pl', cars: [plCar()] });
    assert.deepEqual([(pl.lots as { id: number }[]).map((l) => l.id), 'wants' in pl, pl.site], [[41_012_345_678], false, []]);
    assert.deepEqual(known(), [900001], 'not one of them joins the site');
    const team = { 'X-Raynlens-Dev': TEAM };
    assert.deepEqual((await s.call('estimate', { cars }, team))[1].photos, []);
    assert.deepEqual((await s.call('estimate', { house: 'pl', cars: [plCar()] }, team))[1].wants, [41_012_345_678]);
    assert.deepEqual(known().sort((a, b) => a - b), [900001, 900002, 41_012_345_678]);
    // Copart's too.
    const cp = { house: 'cp', cars: [{ lot: 70000001, name: '2020 EXAMPLE CAR', km: 50_000, category: 'Q', damage: [], bid: 1_000, at: new Date(Date.now() + 24 * HOUR).toISOString(), page: true }] };
    const [is, said] = await s.call('estimate', cp);
    assert.deepEqual([is, (said.lots as { house: string; id: number }[]).map((l) => [l.house, l.id]), said.site, 'wants' in said], [200, [['cp', 70000001]], [], false]);
    assert.equal(known().length, 3);
    const [, kept] = await s.call('estimate', cp, team);
    assert.deepEqual([kept.wants, kept.site], [[70000001], [70000001]]);
    assert.ok(s.feed.lot('cp-70000001'));
    // Any reader is then told that the site has it.
    assert.deepEqual((await s.call('estimate', cp))[1].site, [70000001]);
  } finally {
    await s.close();
  }
});

test('a list of Al Qaryah that does not say when its sale is: the server finds out; from the team, its cars join the site and its number leads to the room', async () => {
  const s = await server({ devKey: TEAM });
  const day = new Date(Date.now() + 28 * HOUR).toISOString().slice(0, 10);
  const title = `Onsite & Online Auction (${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(day).getUTCDay()]})`;
  const list = { room: 'a1b2'.repeat(6), title };
  const cars = [900002, 900003].map((lot) => aqCar(lot, { damage: null, sale: null, run: lot - 900000, lane: 'a', list }));
  const at = `${day}T13:15:00.000Z`;
  const answered = async (headers?: Record<string, string>) => {
    const [status, { lots }] = await s.call('estimate', { cars }, headers);
    return [status, (lots as SnapshotLot[]).map((l) => [l.id, l.sale?.at, l.sale?.undated])];
  };
  const found = [200, [[900002, at, undefined], [900003, at, undefined]]];
  try {
    assert.deepEqual(await answered(), found);
    assert.deepEqual([s.feed.snapshot().lots.length, s.halls.rooms()], [1, {}]);
    assert.deepEqual(await answered({ 'X-Raynlens-Dev': TEAM }), found);
    assert.deepEqual([s.feed.snapshot().lots.map((l) => l.id).sort(), s.halls.rooms()], [[900001, 900002, 900003], { [`aq-${day.replaceAll('-', '')}`]: list.room }]);
    assert.doesNotMatch(JSON.stringify(s.feed.snapshot()), /a1b2a1b2|Onsite/);
  } finally {
    await s.close();
  }
});

test("a car the site has is worth the same to any reader: their page is joined to what is known of it", async () => {
  const s = await server({ devKey: TEAM });
  const team = { 'X-Raynlens-Dev': TEAM };
  const soon = new Date(Date.now() + 24 * HOUR).toISOString();
  const worth = async (body: unknown) => {
    const [, answer] = await s.call('estimate', body);
    const [lot] = answer.lots as SnapshotLot[];
    return lot!;
  };
  /** Without the moment its bid was read, which goes with each reading. */
  const plain = (lot: unknown) => JSON.parse(JSON.stringify(lot, (key, value: unknown) => (key === 'bidAt' ? undefined : value))) as Record<string, unknown>;
  /** As a list shows it: without its mileage, its damage nor its sale. */
  const card = aqCar(900003, { odometer: null, damage: null });
  try {
    const before = await worth({ cars: [card] });
    assert.equal(before.sale!.undated, true, 'a list does not say when it is sold');
    await s.call('estimate', { cars: [aqCar(900003, { sale: { at: soon, read: Date.now(), place: 'ACA - Ind 2', own: true } })] }, team);
    const site = s.feed.lot('aq-900003')!;
    const after = await worth({ cars: [card] });
    assert.deepEqual(plain(after), { ...plain(site), photo: null });
    assert.notDeepEqual(before, after);
    // PLC Auction's: its list says no more of the damage.
    const own = plCar();
    await s.call('estimate', { house: 'pl', cars: [own] }, team);
    const pl = await worth({ house: 'pl', cars: [{ ...own, page: false, damage: [], km: null }] });
    assert.deepEqual(plain(pl), { ...plain(s.feed.lot('pl-41012345678')), photo: null });
    // Copart's, once its page and its row in a list were read.
    const cp = { lot: 70000001, name: '2020 EXAMPLE CAR', km: 50_000, category: 'M', note: 'INSURANCE FULL TITLE-DUBAI', damage: ['Front End'], bid: 1_000, at: soon, run: 12, page: true };
    await s.call('estimate', { house: 'cp', cars: [cp] }, team);
    const row = await worth({ house: 'cp', cars: [{ ...cp, note: null, damage: null, run: null, page: false }] });
    assert.deepEqual(plain(row), { ...plain(s.feed.lot('cp-70000001')), photo: null });
    // And nothing was written on the way: the card alone, from the team, would have been.
    const seen = s.store.lastAqSeenAt();
    await worth({ cars: [aqCar(900003, { start: 13_000 })] });
    assert.deepEqual([s.store.lastAqSeenAt(), s.feed.lot('aq-900003')!.sale!.start], [seen, 12_000]);
  } finally {
    await s.close();
  }
});

test('what the site tells its readers asks for no more than the access code', async () => {
  const s = await server({ devKey: TEAM });
  try {
    for (const path of ['hall', 'passing', 'sales', 'lots', 'status', 'repair-prices']) assert.equal((await s.call(path))[0], 200, path);
    assert.equal((await s.call('details', { ids: ['aq-900001'] }))[0], 200);
  } finally {
    await s.close();
  }
});

test('until the hour set, an extension from before the code goes on feeding the site; a wrong code does not', async () => {
  const s = await server({ devKey: TEAM, devFrom: Date.now() + HOUR });
  try {
    assert.deepEqual(await s.call('hall', s.said.hall), heard(s));
    assert.equal((await s.call('wanted'))[0], 200);
    assert.equal((await s.call('hall', s.said.hall, { 'X-Raynlens-Dev': KEY }))[0], 403);
    assert.deepEqual(await s.call('developer'), [403, { error: 'dev' }], 'the category does not open without the code');
    // One that has the category says when it is not open: at once refused, and what it reads is not kept.
    const from = Date.now();
    assert.equal((await s.call('hall', s.said.hall, { 'X-Raynlens-Dev': 'no' }))[0], 403);
    const [status, answer] = await s.call('estimate', { cars: [aqCar(900002)] }, { 'X-Raynlens-Dev': 'no' });
    assert.deepEqual([status, 'photos' in answer], [200, false]);
    assert.ok(Date.now() - from < 700, 'without waiting');
  } finally {
    await s.close();
  }
  const past = await server({ devKey: TEAM, devFrom: Date.now() - 1 });
  try {
    assert.equal((await past.call('hall', past.said.hall))[0], 403);
  } finally {
    await past.close();
  }
});

test('the code typed in the extension is checked, so many times an hour at most', async () => {
  const s = await server({ devKey: TEAM });
  const from = (n: number) => ({ 'X-Forwarded-For': `192.0.2.${n}` });
  try {
    assert.deepEqual(await s.call('developer', undefined, { 'X-Raynlens-Dev': TEAM, ...from(1) }), [200, { ok: true }]);
    assert.deepEqual(await s.call('developer', undefined, { 'X-Raynlens-Dev': KEY, ...from(1) }), [403, { error: 'dev' }]);
    assert.deepEqual(await s.call('developer', undefined, { 'X-Raynlens-Dev': TEAM, 'X-Raynlens-Key': 'no', ...from(1) }), [200, { ok: true }]);
    const seen = await Promise.all(Array.from({ length: 121 }, () => s.call('developer', undefined, { 'X-Raynlens-Dev': TEAM, ...from(2) })));
    assert.deepEqual([seen.filter(([status]) => status === 200).length, seen.filter(([status]) => status === 429).length], [120, 1]);
  } finally {
    await s.close();
  }
});

test("without the access code, the team's opens the data; any other code does not, and is tried so many times an hour at most", async () => {
  const s = await server({ devKey: TEAM });
  const get = (path: string, dev?: string, n = 1) =>
    s.call(path, undefined, { 'X-Raynlens-Key': '', 'X-Forwarded-For': `192.0.2.${n}`, ...(dev === undefined ? {} : { 'X-Raynlens-Dev': dev }) });
  try {
    for (const path of ['lots', 'sales', 'status', 'wanted']) assert.equal((await get(path, TEAM))[0], 200, path);
    const from = Date.now();
    // None, or an extension that has none and says so: told at once.
    for (const none of [undefined, 'no']) assert.deepEqual(await get('lots', none), [401, { error: 'key' }]);
    assert.ok(Date.now() - from < 700, 'without waiting');
    assert.deepEqual(await get('lots', 'TEST-CODA'), [401, { error: 'key' }]);
    assert.ok(Date.now() - from >= 790, 'a wrong code is answered late');
    const seen = await Promise.all(Array.from({ length: 121 }, () => get('lots', 'TEST-CODA', 2)));
    assert.deepEqual([401, 429].map((status) => seen.filter(([is]) => is === status).length), [120, 1]);
    assert.equal((await get('lots', TEAM, 2))[0], 200, 'the right one is not counted');
  } finally {
    await s.close();
  }
});

test('asked to be brief, the server names the cars, without a figure of theirs', async () => {
  const s = await server({ devKey: TEAM });
  const at = new Date(Date.now() + 24 * HOUR).toISOString();
  const ask = async (body: unknown) => {
    const [status, answer] = await s.call('estimate?brief', body, { 'X-Raynlens-Dev': TEAM, 'X-Raynlens-Key': '' });
    assert.equal(status, 200);
    return answer;
  };
  try {
    // Al Qaryah's: one whose sale has its date, one without, which the site has nowhere to show.
    const cars = [aqCar(900002, { sale: { at, read: Date.now(), place: 'ACA - Ind 2', own: true } }), aqCar(900003)];
    assert.deepEqual(await ask({ cars }), { lots: [{ id: 900002 }, { id: 900003, undated: true }], site: [900002], photos: [] });
    // PLC Auction's go by their name there.
    assert.deepEqual(await ask({ house: 'pl', cars: [plCar()] }), { lots: [{ id: 41_012_345_678, ref: '41-12345678' }], site: [41_012_345_678], wants: [41_012_345_678] });
    const cp = { lot: 70000001, name: '2020 EXAMPLE CAR', km: 50_000, category: 'Q', damage: [], bid: 1_000, at, page: true };
    assert.deepEqual(await ask({ house: 'cp', cars: [cp] }), { lots: [{ id: 70000001 }], site: [70000001], wants: [70000001] });
  } finally {
    await s.close();
  }
});

test("without the team's code set, the access code is that code; an open site takes nothing", async () => {
  const s = await server();
  try {
    assert.deepEqual(await s.call('hall', s.said.hall), heard(s));
    assert.deepEqual(await s.call('developer', undefined, { 'X-Raynlens-Dev': KEY }), [200, { ok: true }]);
    assert.equal((await s.call('hall', s.said.hall, { 'X-Raynlens-Dev': TEAM }))[0], 403);
  } finally {
    await s.close();
  }
  const open = await server({ key: '' });
  try {
    for (const [path, body] of Object.entries(open.said)) assert.equal((await open.call(path, body))[0], 404, path);
    assert.equal((await open.call('developer', undefined, { 'X-Raynlens-Dev': TEAM }))[0], 404);
    assert.equal('photos' in (await open.call('estimate', { cars: [aqCar(900002)] }))[1], false);
  } finally {
    await open.close();
  }
});

test('what was seen of a car, and its photos, are shown to the team alone', async () => {
  const asked: [string, number][] = [];
  const looker = {
    seen: (key: string) => (key === 'mh-1' ? { photos: 2, version: 1 } : null),
    photo: async (key: string, i: number) => (asked.push([key, i]), key === 'mh-1' && i < 2 ? Buffer.from(`photo ${i}`) : null),
  };
  const s = await server({ devKey: TEAM, devFrom: 0, looker });
  const team = { 'X-Raynlens-Key': KEY, 'X-Raynlens-Dev': TEAM };
  const get = async (path: string, headers: Record<string, string>) => {
    const res = await fetch(`${s.at}eyes/${path}`, { headers });
    return [res.status, res.headers.get('content-type'), await res.text()] as const;
  };
  for (const path of ['mh-1', 'mh-1/0']) assert.equal((await get(path, { 'X-Raynlens-Key': KEY }))[0], 403, path);
  assert.equal((await get('mh-1/0', {}))[0], 401);
  assert.deepEqual(asked, []);
  assert.deepEqual(JSON.parse((await get('mh-1', team))[2]), { photos: 2, version: 1 });
  const [status, type, photo] = await get('mh-1/1', team);
  assert.deepEqual([status, type, photo], [200, 'image/jpeg', 'photo 1']);
  for (const path of ['mh-2', 'mh-2/0', 'mh-1/2', 'mh-1/', 'mh-1/x', 'mh-1/0/0', 'mh-1%2F0']) assert.equal((await get(path, team))[0], 404, path);
  await s.close();
});
