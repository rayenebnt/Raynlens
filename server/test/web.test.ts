import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { aqCarOf } from '../../collector/src/alqaryah.ts';
import { cpCarOf, cpSaleId } from '../../collector/src/copart.ts';
import type { MhCar } from '../../collector/src/marhaba.ts';
import { GRID_H, GRID_W } from '../../collector/src/sheets.ts';
import { carLike, painted } from '../../collector/test/pictures.ts';
import { fromListItem } from '../../collector/src/normalize.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawListItem } from '../../collector/src/types.ts';
import { createFeed } from '../src/feed.ts';
import { createHalls } from '../src/halls.ts';
import { lightOf, unpack, type LightSnapshot, type PackedLots } from '../../prototype/src/lib/light.ts';
import { HOUSES_PARAM } from '../../prototype/src/lib/lot.ts';
import { REPAIRS_PARAM } from '../../prototype/src/lib/repair-ops.ts';
import { createPhotos } from '../src/photos.ts';
import { createWeb } from '../src/web.ts';

// A small photo (16 x 12), as the photo server would send it.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSgBBwcHCggKEwoKEygaFhooKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKP/AABEIAAwAEAMBEQACEQEDEQH/xAGiAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/ALNfBH2wUAFABQB//9k=',
  'base64',
);

const item = (id: number, over: Partial<RawListItem> = {}): RawListItem => ({
  Id: id,
  Title: `2020 Example Car ${id}`,
  Year: 2020,
  Odometer: 50000,
  Tags: [],
  CurrentPriceStr: '10,000',
  Bids: 1,
  EndDate: '2026-12-20T18:00:00',
  MinIncrement: 100,
  MainImage: `https://cdn.example/${id}/[w]x[h].jpg`,
  ...over,
});

const store = openStore(':memory:');
store.applyList([item(1), item(2)].map((raw) => ({ core: fromListItem(raw), raw })), '2026-12-17T08:00:00.000Z');
const root = mkdtempSync(join(tmpdir(), 'raynlens-web-'));
const site = join(root, 'site');
mkdirSync(join(site, 'assets'), { recursive: true });
writeFileSync(join(site, 'index.html'), '<!DOCTYPE html><html><head><title>Raynlens</title></head><body></body></html>');
writeFileSync(join(site, 'assets', 'app-abc.js'), `console.log(${JSON.stringify('x'.repeat(4000))});`);
writeFileSync(join(site, '.secret'), 'no');
writeFileSync(join(root, 'outside.txt'), 'no');
const asked: string[] = [];
const photos = createPhotos(
  join(root, 'photos'),
  (id) => [store.getLot(id)?.image ?? []].flat(),
  () => {},
  async (url) => {
    asked.push(url);
    return { status: 200, data: new Uint8Array(JPEG) };
  },
);
const feed = createFeed(store, photos.spotOf);
const web = createWeb({ feed, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
let base = '';

before(async () => {
  const at = await web.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${at.port}`;
});
after(async () => {
  await web.close();
  store.close();
});

/** A request with the path sent exactly as written (fetch would tidy up "..", as browsers do). */
function raw(path: string, method = 'GET', headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((ok, fail) => {
    const req = request(`${base}${path}`, { method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => ok({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', fail);
    req.end();
  });
}

/** Reads a stream of server-sent events until `until` holds, then closes it. */
async function events(path: string, until: (text: string) => boolean, headers: Record<string, string> = {}, then?: () => void) {
  const ctl = new AbortController();
  const res = await fetch(`${base}${path}`, { headers, signal: ctl.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let text = '';
  let fired = false;
  while (!until(text)) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value);
    if (!fired && then && text.includes('event: status')) {
      fired = true;
      then();
    }
  }
  ctl.abort();
  return text;
}

test('the site, told that its data are live', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<meta name="raynlens:api" content="api\/">\n<\/head>/);
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('its scripts, compressed and kept for good', async () => {
  const res = await raw('/assets/app-abc.js', 'GET', { 'Accept-Encoding': 'gzip' });
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-encoding'], 'gzip');
  assert.equal(res.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.match(gunzipSync(res.body).toString(), /^console\.log/);
});

test("the iPhone's script, with the address it is asked at in the place of the made-up one", async () => {
  const path = '/raynlens.user.js';
  const text = (host: string, origin: string) => `// @match ${origin}/*\n// @connect ${host}\n// @connect elsewhere.example\nconst SITE = '${origin}/';\n`;
  assert.equal((await raw(path)).status, 404, 'not built');
  writeFileSync(join(site, 'raynlens.user.js'), text('raynlens.invalid', 'https://raynlens.invalid'));
  // Behind the host's https proxy.
  const there = { Host: 'cars.example', 'X-Forwarded-Proto': 'https' };
  const res = await raw(path, 'GET', there);
  assert.deepEqual([res.status, res.body.toString()], [200, text('cars.example', 'https://cars.example')]);
  assert.match(String(res.headers['content-type']), /javascript/);
  assert.equal(res.headers['cache-control'], 'no-store', 'a new version is seen at once');
  const packed = await raw(path, 'GET', { ...there, 'Accept-Encoding': 'gzip' });
  assert.deepEqual([packed.headers['content-encoding'], gunzipSync(packed.body).toString()], ['gzip', text('cars.example', 'https://cars.example')]);
  // On one's own machine: its port belongs to the address, not to the host's name.
  assert.equal((await raw(path, 'GET', { Host: '127.0.0.1:8787' })).body.toString(), text('127.0.0.1', 'http://127.0.0.1:8787'));
  // What is no address is never written in it.
  for (const Host of ['cars.example/x', "cars.example'", 'cars example', '[::1]', '-cars.example', 'cars.example:123456']) assert.equal((await raw(path, 'GET', { Host })).status, 404, Host);
});

test('nothing outside the site, nothing hidden, nothing but reading', async () => {
  for (const path of ['/../outside.txt', '/%2e%2e/outside.txt', '/assets/..%2f..%2foutside.txt', '/.secret', '/missing.js']) {
    assert.equal((await raw(path)).status, 404, path);
  }
  assert.equal((await raw('/%00')).status, 400);
  const post = await raw('/api/lots', 'POST');
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});

test('the lots, with the cursor to follow them, and not sent again when unchanged', async () => {
  const res = await fetch(`${base}/api/lots`);
  assert.equal(res.status, 200);
  const snap = (await res.json()) as ReturnType<typeof feed.snapshot>;
  assert.equal(snap.lots.length, 2);
  assert.equal(snap.live?.seq, 0);
  assert.match(snap.lots[0]?.photo?.sheet ?? '', /^photos\/lot\/1-[0-9a-f]{10}\.jpg$/);
  const etag = res.headers.get('etag')!;
  assert.equal((await raw('/api/lots', 'GET', { 'If-None-Match': etag })).status, 304);
  assert.equal((await fetch(`${base}/api/status`).then((r) => r.json()) as { ok: boolean }).ok, true);
});

test('for the site, the lots light: the same cars, without what their own pages show', async () => {
  const snap = (await (await fetch(`${base}/api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`)).json()) as ReturnType<typeof feed.snapshot>;
  const res = await fetch(`${base}/api/lots?light=1&${REPAIRS_PARAM}&${HOUSES_PARAM}`);
  const light = (await res.json()) as LightSnapshot;
  assert.deepEqual(unpack(light.lots), JSON.parse(JSON.stringify(snap.lots.map(lightOf))));
  // The rest as it was, but the repair prices, which the method page asks for. (Nothing read yet: the date is that of the answer.)
  const { lots, repairPrices, ...rest } = snap;
  assert.deepEqual({ ...light, at: null, lots: null }, { ...rest, at: null, lots: null });
  // Its own copy in the browser, not that of the whole lots.
  const etag = res.headers.get('etag')!;
  assert.match(etag, /^"light-/);
  assert.equal((await raw(`/api/lots?light=1&${REPAIRS_PARAM}&${HOUSES_PARAM}`, 'GET', { 'If-None-Match': etag })).status, 304);
  assert.equal((await raw(`/api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`, 'GET', { 'If-None-Match': etag })).status, 200);
  assert.deepEqual(await (await fetch(`${base}/api/repair-prices?${REPAIRS_PARAM}`)).json(), JSON.parse(JSON.stringify(repairPrices)));
});

test('the details of a car: its lot whole, asked for without an address that names it', async () => {
  const ask = (body: string) => fetch(`${base}/api/details?${REPAIRS_PARAM}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  const whole = JSON.parse(JSON.stringify(feed.whole('2')));
  const res = await ask(JSON.stringify({ ids: ['2', 'mh-2', '99999'] }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { lots: [whole] });
  const small = await new Promise<{ encoding: unknown; body: Buffer }>((ok, fail) => {
    const req = request(`${base}/api/details`, { method: 'POST', headers: { 'Accept-Encoding': 'br' } }, (r) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c)).on('end', () => ok({ encoding: r.headers['content-encoding'], body: Buffer.concat(chunks) }));
    });
    req.on('error', fail);
    req.end('{"ids":["1"]}');
  });
  assert.equal(small.encoding, 'br');
  assert.equal((JSON.parse(brotliDecompressSync(small.body).toString()) as { lots: { id: number }[] }).lots[0]!.id, 1);
  const many = Array.from({ length: 41 }, (_, i) => String(i + 1));
  for (const bad of ['', 'null', '[]', '{"ids":"1"}', '{"ids":[1]}', '{"ids":["1; x"]}', '{"ids":["zz-1"]}', JSON.stringify({ ids: many })]) {
    assert.equal((await ask(bad)).status, 400, bad.slice(0, 20));
  }
  assert.equal((await ask(JSON.stringify({ ids: ['1'], more: 'x'.repeat(3_000) }))).status, 413);
  assert.equal((await raw('/api/details')).status, 404);
});

test('the extension may read the data; other sites may not', async () => {
  const ext = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
  assert.equal((await raw('/api/lots', 'GET', { Origin: ext })).headers['access-control-allow-origin'], ext);
  // The iPhone's script asks from the Safari app that runs it.
  const safari = 'safari-web-extension://01234567-89AB-CDEF-0123-456789ABCDEF';
  assert.equal((await raw('/api/lots', 'GET', { Origin: safari })).headers['access-control-allow-origin'], safari);
  for (const other of ['https://elsewhere.example', `${safari}.elsewhere.example`, 'safari-web-extension://elsewhere.example', `https://${safari}`])
    assert.equal((await raw('/api/lots', 'GET', { Origin: other })).headers['access-control-allow-origin'], undefined, other);
});

test('the live changes: a bid as it comes, a replay from a cursor, a reload when the cursor is lost', async () => {
  const cursor = feed.cursor;
  const bid = { id: 1, price: 12_000, bids: 4, endsAt: '2026-12-20T14:03:00.000Z', approved: null };
  const live = await events(`/api/live?since=${cursor}`, (t) => t.includes('event: bid'), {}, () => {
    store.applyBid(bid, '2026-12-17T08:01:00.000Z');
    feed.bid(bid);
  });
  assert.match(live, /^retry: 3000/);
  assert.match(live, /event: status\ndata: \{"ok":true\}/);
  assert.match(live, /id: [0-9a-z]+\.1\nevent: bid\ndata: \{"id":1,"price":12000,"bids":4,"endsAt":"2026-12-20T14:03:00.000Z"\}/);

  // Back after losing the connection: the browser gives the last event it saw, and gets what it missed.
  const replay = await events('/api/live', (t) => t.includes('event: status'), { 'Last-Event-ID': cursor });
  assert.match(replay, /event: bid/);
  assert.doesNotMatch(replay, /event: reload/);

  const lost = await events('/api/live?since=old.3', (t) => t.includes('event: status'));
  assert.match(lost, /event: reload/);
});

test('a browser back after hours is not sent more changes than a reading of the lots: it reads them again, once', async () => {
  const all = openStore(':memory:');
  const at = (n: number) => new Date(Date.UTC(2026, 11, 17, 8, n)).toISOString();
  const read = (n: number, lots = 150) => all.applyList(Array.from({ length: lots }, (_, i) => item(i + 1, { Bids: n })).map((raw) => ({ core: fromListItem(raw), raw })), at(n));
  read(1);
  const busy = createFeed(all, () => null);
  const again = (n: number, lots?: number) => (read(n, lots), busy.refresh());
  const there = createWeb({ feed: busy, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await there.listen(0, '127.0.0.1');
  const ctl = new AbortController();
  const follow = async (since: string, light: string, until: (text: string) => boolean, then = () => {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/live?since=${since}${light}&${REPAIRS_PARAM}&${HOUSES_PARAM}`, { signal: ctl.signal });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (let told = false; ; ) {
      const { value, done } = await reader.read();
      assert.ok(!done, 'the stream goes on');
      text += value;
      if (!told && text.includes('event: status')) told = (then(), true);
      if (until(text)) return text;
    }
  };
  const names = (text: string) => [...text.matchAll(/^event: (\w+)$/gm)].map((m) => m[1]);
  try {
    const cursor = busy.cursor;
    for (let n = 2; n <= 40; n++) again(n);
    for (const [light, price] of [['', 12_000], ['&light=1', 13_000]] as const) {
      const now = busy.cursor;
      // Then the changes, one by one, on the same connection.
      const text = await follow(cursor, light, (t) => t.includes('event: bid'), () => busy.bid({ id: 1, price, bids: 50, endsAt: null, approved: null }));
      assert.deepEqual(names(text), ['reload', 'status', 'bid'], light);
      assert.ok(text.includes(`id: ${now}\nevent: reload\n`), 'and goes on from there');
    }
    // Not for a few changes; at once when the lots are to be read again whatever comes with it.
    const last = busy.cursor;
    const missed = async (light: string) => names(await follow(last, light, (t) => t.includes('event: status')));
    again(41);
    assert.deepEqual([await missed(''), await missed('&light=1')], [['lots', 'status'], ['lots', 'status']]);
    again(42, 250);
    again(43);
    assert.deepEqual([await missed(''), await missed('&light=1')], [['reload', 'status'], ['reload', 'status']]);
  } finally {
    ctl.abort();
    await there.close();
    all.close();
  }
});

test('the live changes for the site: its lots light; for the extension, whole', async () => {
  const cursor = feed.cursor;
  store.applyList([item(1), item(2, { Title: '2021 Example Car 2', Year: 2021 })].map((r) => ({ core: fromListItem(r), raw: r })), '2026-12-17T08:02:00.000Z');
  feed.refresh();
  const lotsIn = (text: string) => JSON.parse(/event: lots\ndata: (.+)/.exec(text)![1]!) as { lots: unknown; drop: unknown[] };
  const has = (t: string) => /event: lots\ndata: .+\n/.test(t);
  const whole = lotsIn(await events(`/api/live?since=${cursor}&${REPAIRS_PARAM}&${HOUSES_PARAM}`, has));
  const light = lotsIn(await events(`/api/live?since=${cursor}&light=1&${REPAIRS_PARAM}&${HOUSES_PARAM}`, has));
  const changed = feed.lot('2')!;
  assert.ok((whole.lots as { id: number }[]).some((l) => l.id === 2 && JSON.stringify(l) === JSON.stringify(changed)));
  assert.deepEqual(unpack(light.lots as PackedLots).find((l) => l.id === 2), JSON.parse(JSON.stringify(lightOf(changed))));
  assert.deepEqual(light.drop, whole.drop);
});

test('the photos: downloaded once, at the site shape, under an address that changes with the photo', async () => {
  // Lot 1 by its id: the bid above moved its end, so it is no longer first in the list.
  const name = feed.snapshot().lots.find((l) => l.id === 1)!.photo!.sheet.slice('photos/lot/'.length);
  const first = await raw(`/photos/lot/${name}`);
  assert.equal(first.status, 200);
  assert.equal(first.headers['content-type'], 'image/jpeg');
  assert.equal(first.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.deepEqual(asked, ['https://cdn.example/1/320x240.jpg']);
  assert.equal((await raw(`/photos/lot/${name}`)).status, 200);
  assert.equal(asked.length, 1, 'kept after the first time');
  assert.equal((await raw('/photos/lot/1-0000000000.jpg')).status, 404, 'not the photo the lot has now');
  assert.equal((await raw('/photos/lot/..%2f..%2foutside.txt')).status, 404);
});

/** A car of Al Qaryah, as the extension reads it on the page its visitor has open. */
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
const ask = (body: string, headers: Record<string, string> = {}, at = base) =>
  fetch(`${at}/api/estimate`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });

test("Al Qaryah's cars, read by the extension: estimated as lots, and nothing kept on an open site", async () => {
  const before = { ...feed.state() };
  const ext = `chrome-extension://${'a'.repeat(32)}`;
  const sale = { at: new Date(Date.now() + 86_400_000).toISOString(), read: Date.now(), place: 'ACA - Ind 2', own: true };
  const res = await ask(JSON.stringify({ cars: [aqCar(701, { vin: 'SECRET-VIN', seller: 'SECRET-NAME' }), aqCar(702, { damage: null, sale }), { lot: 'x' }] }), { Origin: ext });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), ext);
  const text = await res.text();
  assert.doesNotMatch(text, /SECRET/);
  const { lots } = JSON.parse(text) as { lots: ReturnType<typeof feed.estimate> };
  assert.deepEqual(lots.map((l) => [l.house, l.id, l.price, l.km, l.status, l.photo]), [
    ['aq', 701, 12_000, 80_467, 'open', null],
    ['aq', 702, 12_000, 80_467, 'open', null],
  ]);
  assert.deepEqual([lots[0]!.repairs?.basis, lots[0]!.sale?.undated, lots[1]!.sale?.undated], ['damage', true, undefined]);
  assert.deepEqual([lots[0]!.resale.value, lots[0]!.resale.none], [null, 'not_enough'], 'no car for sale here to compare it with');
  // Neither in the sale nor in the store, and the followers are told nothing.
  assert.deepEqual(feed.state(), before);
  assert.equal(feed.snapshot().lots.length, 2);
  assert.equal(feed.lot('aq-702'), undefined);
  assert.equal(feed.snapshot().alqaryah, undefined);
});

/** A car of PLC Auction, as the extension reads it on the page its visitor has open. */
const plCar = (over: Record<string, unknown> = {}) => ({
  from: 41,
  country: 'AE',
  ref: '12345678',
  name: '2020 EXAMPLE Car',
  km: 50_000,
  damage: ['Front End'],
  bid: 1_000,
  endsAt: new Date(Date.now() + 86_400_000).toISOString(),
  house: 'Copart',
  place: 'Dubai',
  page: true,
  url: 'https://plc.auction/auction/lot/example-car-2020-41-12345678',
  ...over,
});

test("PLC Auction's cars, read by the extension: those of the Emirates estimated as lots, and nothing kept on an open site", async () => {
  const before = { ...feed.state() };
  const cars = [plCar({ vin: 'SECRET-VIN', user: 'SECRET-NAME' }), plCar({ from: 1, ref: '87654321', country: 'US' }), plCar({ from: 44, ref: '0001', url: null }), { ref: 'x' }];
  const res = await ask(JSON.stringify({ house: 'pl', cars }), { Origin: `chrome-extension://${'a'.repeat(32)}` });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.doesNotMatch(text, /SECRET/);
  const { lots, photos } = JSON.parse(text) as { lots: ReturnType<typeof feed.estimatePl>; photos?: unknown };
  assert.deepEqual(lots.map((l) => [l.house, l.ref, l.price, l.km, l.status, l.photo && l.photo.sheet.split('-')[0], l.same]), [
    ['pl', '41-12345678', 3_670, 50_000, 'open', null, undefined],
    // One of Emirates Auction's, which the site has.
    ['pl', '44-0001', 3_670, 50_000, lots[1]?.status, 'photos/lot/1', '1'],
  ]);
  assert.equal(photos, undefined);
  assert.deepEqual([feed.state(), feed.snapshot().plc], [before, undefined]);
  for (const body of ['{"house":"pl"}', '{"house":"pl","cars":[]}', JSON.stringify({ house: 'pl', cars: Array.from({ length: 151 }, () => plCar()) })])
    assert.equal((await ask(body)).status, 400);
  assert.deepEqual(await (await ask('{"house":"pl","cars":[{"ref":"x"}]}')).json(), { lots: [], site: [] });
  // Al Qaryah's cars have no house in their request: one of theirs is none of PLC Auction's, and the other way round.
  assert.deepEqual(await (await ask(JSON.stringify({ house: 'pl', cars: [aqCar(1)] }))).json(), { lots: [], site: [] });
  assert.deepEqual(await (await ask(JSON.stringify({ cars: [plCar()] }))).json(), { lots: [], site: [] });
});

/** A car of Copart as the extension sends it: one of a Monday sale. */
const cpCar = (over: Record<string, unknown> = {}) => ({
  lot: 12345678,
  name: '2020 EXAMPLE CAR',
  km: 50_000,
  category: 'M',
  note: 'INSURANCE FULL TITLE-DUBAI',
  damage: ['FRONT END'],
  state: ['Run and Drive'],
  vat: true,
  bid: 4_000,
  at: new Date(Date.now() + 86_400_000).toISOString(),
  place: 'DUBAI INDUSTRIAL CITY - DUBAI',
  page: true,
  ...over,
});

test("Copart's cars, read by the extension: those of the Emirates estimated as lots, and nothing kept", async () => {
  const before = { ...feed.state() };
  const cars = [cpCar({ vin: 'SECRET-VIN', buyer: 'SECRET-NAME' }), cpCar({ lot: 70000001, category: 'R' }), cpCar({ lot: 70000002, category: 'Q', note: 'COURT-BANK VEHICLE', bid: 0 }), { lot: 'x' }];
  const ext = `chrome-extension://${'a'.repeat(32)}`;
  const res = await ask(JSON.stringify({ house: 'cp', cars }), { Origin: ext });
  assert.deepEqual([res.status, res.headers.get('access-control-allow-origin')], [200, ext]);
  const text = await res.text();
  assert.doesNotMatch(text, /SECRET/);
  const { lots, ...rest } = JSON.parse(text) as { lots: ReturnType<typeof feed.estimateCp> };
  assert.deepEqual(lots.map((l) => [l.house, l.id, l.price, l.km, l.status, l.photo, l.flags]), [
    ['cp', 12345678, 4_000, 50_000, 'open', null, ['totalled']],
    ['cp', 70000002, null, 50_000, 'open', null, ['accident']],
  ]);
  assert.deepEqual([rest, feed.state(), feed.snapshot().lots.some((l) => l.house === 'cp')], [{ site: [] }, before, false]);
  for (const body of ['{"house":"cp"}', '{"house":"cp","cars":[]}', JSON.stringify({ house: 'cp', cars: Array.from({ length: 151 }, () => cpCar()) })])
    assert.equal((await ask(body)).status, 400);
  assert.deepEqual(await (await ask('{"house":"cp","cars":[{"lot":"x"}]}')).json(), { lots: [], site: [] });
  // A car of another house is none of Copart's, and the other way round.
  assert.deepEqual(await (await ask(JSON.stringify({ house: 'cp', cars: [aqCar(1), plCar()] }))).json(), { lots: [], site: [] });
  assert.deepEqual(await (await ask(JSON.stringify({ house: 'pl', cars: [cpCar()] }))).json(), { lots: [], site: [] });
});

test('an estimate asks for cars, a page of them at most', async () => {
  for (const body of ['', 'cars', '[]', '{}', '{"cars":[]}', JSON.stringify({ cars: Array.from({ length: 151 }, (_, i) => aqCar(i + 1)) })]) {
    const res = await ask(body);
    assert.deepEqual([res.status, await res.json()], [400, { error: 'body' }], body.slice(0, 20));
  }
  assert.deepEqual(await (await ask('{"cars":[{"lot":"x"}]}')).json(), { lots: [], site: [] }, 'what is no car is left out');
  const big = await ask(JSON.stringify({ cars: [aqCar(1)], more: 'x'.repeat(210_000) }));
  assert.deepEqual([big.status, await big.json()], [413, { error: 'too_large' }]);
  // Without the accounts, reading is all the other addresses take, and this one has nothing to read.
  assert.equal((await raw('/api/estimate', 'PUT')).status, 405);
  assert.equal((await raw('/api/estimate')).status, 404);
  const pre = await raw('/api/estimate', 'OPTIONS', { Origin: `chrome-extension://${'a'.repeat(32)}` });
  assert.match(String(pre.headers['access-control-allow-methods']), /POST/);
  assert.match(String(pre.headers['access-control-allow-headers']), /Content-Type/);
});

test("with the site's access code, the cars the extension reads are kept, and join the site's", async () => {
  const own = openStore(':memory:');
  const photoOf = (c: { lot: number; photo: string | null }) => (c.photo && !c.photo.includes('/13/') ? { sheet: `photos/lot/aq-${c.lot}.jpg`, x: 0, y: 0 } : null);
  const sale = createFeed(own, () => null, undefined, undefined, undefined, photoOf, photos.spotOfPl, photos.spotOfCp);
  const said: string[] = [];
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, siteDir: site, log: (m) => said.push(m), status: () => ({ ok: true }) });
  const at = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${at.port}`;
  const told: unknown[] = [];
  sale.subscribe((e) => told.push(e.change));
  try {
    const cars = [aqCar(701, { vin: 'SECRET-VIN', sale: { at: new Date(Date.now() + 86_400_000).toISOString(), read: Date.now(), place: 'ACA - Ind 2', own: true } }), aqCar(702)];
    assert.equal((await ask(JSON.stringify({ cars }), {}, there)).status, 401);
    assert.equal(own.lastAqSeenAt(), null, 'without the code, nothing is kept');
    const first = await ask(JSON.stringify({ cars }), { 'X-Raynlens-Key': 'K7QM-2XPF' }, there);
    assert.equal(first.status, 200);
    assert.deepEqual(((await first.json()) as { photos: number[] }).photos, [], 'none has a photo yet');
    const res = await fetch(`${there}/api/lots`, { headers: { 'X-Raynlens-Key': 'K7QM-2XPF' } });
    const text = await res.text();
    assert.doesNotMatch(text, /SECRET/);
    const snap = JSON.parse(text) as ReturnType<typeof sale.snapshot>;
    assert.deepEqual(snap.lots.map((l) => [l.house, l.id]), [['aq', 701]], 'a car whose sale is not known waits');
    assert.deepEqual([snap.alqaryah?.cars, snap.alqaryah?.sales.length], [1, 1]);
    assert.equal(told.length, 1);
    // Their photos, seen later: the answer says which cars the site has one of. The address of another host is not taken, its
    // shape told once; a file found to be no photo does not count.
    const photo = (path: string) => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/400x225/assets/2026/12/${path}.jpeg`;
    const seen = [aqCar(701, { photo: photo('19/701') }), aqCar(702, { photo: photo('13/702') }), aqCar(703, { photo: 'https://cdn.example/703.png' }), aqCar(704)];
    for (let i = 0; i < 2; i++) {
      const again = await ask(JSON.stringify({ cars: seen }), { 'X-Raynlens-Key': 'K7QM-2XPF' }, there);
      assert.deepEqual(((await again.json()) as { photos: number[] }).photos, [701]);
    }
    assert.deepEqual(said, ['web: a photo address of Al Qaryah that is not taken: https://cdn.example/999.png']);
    // How many of its photos a car's own page gives: told of the first pages read only.
    const views = [photo('19/701'), photo('19/702')];
    for (let i = 0; i < 7; i++) await (await ask(JSON.stringify({ cars: [aqCar(701, { photos: 9, views })] }), { 'X-Raynlens-Key': 'K7QM-2XPF' }, there)).text();
    assert.deepEqual(said.slice(1), Array(5).fill('web: the page of a car of Al Qaryah gives 2 of its 9 photos'));
    assert.deepEqual(own.photosToSee('aq', 701), views, 'they are looked at');
    // PLC Auction's the same way: one the site has no lot of joins it.
    assert.equal((await ask(JSON.stringify({ house: 'pl', cars: [plCar()] }), {}, there)).status, 401);
    assert.equal(own.lastPlSeenAt(), null, 'without the code, nothing is kept');
    const kept = await ask(JSON.stringify({ house: 'pl', cars: [plCar({ vin: 'SECRET-VIN' })] }), { 'X-Raynlens-Key': 'K7QM-2XPF' }, there);
    const answer = (await kept.json()) as { photos?: number[]; wants: number[] };
    assert.deepEqual([answer.photos, answer.wants], [undefined, [41_012_345_678]], 'the site wants its photo');
    const now = await (await fetch(`${there}/api/lots`, { headers: { 'X-Raynlens-Key': 'K7QM-2XPF' } })).text();
    assert.doesNotMatch(now, /SECRET/);
    const plc = JSON.parse(now) as ReturnType<typeof sale.snapshot>;
    assert.deepEqual([plc.lots.map((l) => [l.house, l.id]), plc.plc?.open], [[['aq', 701], ['pl', 41_012_345_678]], 1]);

    // The extension then sends it a small copy of the photo its visitor sees: with the code only, and for a car of the site.
    const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
    const shot = painted(carLike(GRID_W * GRID_H));
    const send = (car: string, body: Uint8Array | string = shot, headers: Record<string, string> = code) =>
      fetch(`${there}/api/photo/${car}`, { method: 'POST', body, headers: { 'Content-Type': 'image/jpeg', ...headers } });
    assert.equal((await send('pl-41012345678', undefined, {})).status, 401);
    for (const car of ['pl-41012345679', 'cp-41012345678', 'aq-701', '1', 'pl-', 'pl-41012345678.jpg']) assert.equal((await send(car)).status, 404, car);
    assert.equal((await send('pl-41012345678', new Uint8Array(200_001))).status, 413);
    assert.equal((await send('pl-41012345678', '<svg xmlns="http://www.w3.org/2000/svg"/>')).status, 415);
    const lotOf = () => sale.lot('pl-41012345678')!;
    assert.equal(lotOf().photo, null);
    const heard: string[] = [];
    const quiet = sale.subscribe((e) => heard.push(JSON.stringify(e.change)));
    assert.deepEqual([(await send('pl-41012345678')).status, heard.length], [200, 1]);
    const { sheet } = lotOf().photo!;
    assert.match(sheet, /^photos\/lot\/pl-41012345678-[0-9a-f]{10}\.jpg$/);
    const served = await fetch(`${there}/${sheet}`);
    assert.deepEqual([served.status, served.headers.get('content-type')], [200, 'image/jpeg']);
    // The first one stays, and the site wants no other.
    assert.deepEqual([(await send('pl-41012345678')).status, lotOf().photo!.sheet, heard.length], [200, sheet, 1]);
    quiet();
    const again = await ask(JSON.stringify({ house: 'pl', cars: [plCar()] }), code, there);
    assert.deepEqual(((await again.json()) as { wants: number[] }).wants, []);

    // Copart's: the small photo of its lists is taken, then the larger one of the car's own page.
    const wants = async (...rows: unknown[]) => ((await (await ask(JSON.stringify({ house: 'cp', cars: rows }), code, there)).json()) as { wants: number[] }).wants;
    const [page, row] = [cpCar({ vin: 'SECRET-VIN' }), cpCar({ note: null, page: false })];
    assert.equal((await ask(JSON.stringify({ house: 'cp', cars: [page] }), {}, there)).status, 401);
    assert.equal(own.lastCpSeenAt(), null, 'without the code, nothing is kept');
    assert.deepEqual(await wants(row, cpCar({ lot: 70000001, at: null })), [12345678], 'one whose sale is not known is not on the site');
    const car = () => sale.lot('cp-12345678')!;
    assert.deepEqual([car().photo, sale.lot('cp-70000001')], [null, undefined]);
    assert.equal((await send('cp-12345678', new Uint8Array(JPEG))).status, 200);
    const little = car().photo!.sheet;
    assert.match(little, /^photos\/lot\/cp-12345678-s[0-9a-f]{10}\.jpg$/);
    assert.deepEqual([await wants(row), await wants(page)], [[], [12345678]]);
    assert.equal((await send('cp-12345678')).status, 200);
    assert.notEqual(car().photo!.sheet, little);
    assert.deepEqual([await wants(page), (await fetch(`${there}/${car().photo!.sheet}`)).status, (await fetch(`${there}/${little}`)).status], [[], 200, 404]);
    const last = await (await fetch(`${there}/api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`, { headers: code })).text();
    assert.doesNotMatch(last, /SECRET/);
    const all = JSON.parse(last) as ReturnType<typeof sale.snapshot>;
    assert.deepEqual([all.lots.filter((l) => l.house === 'cp').map((l) => l.id), all.copart?.cars, all.copart?.sales.length], [[12345678], 1, 1]);
  } finally {
    await locked.close();
    own.close();
  }
});

test('estimates asked too often from one address of the network wait; the access code holds for them too', async () => {
  const locked = createWeb({ key: 'K7QM-2XPF', feed, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const at = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${at.port}`;
  const body = JSON.stringify({ cars: [aqCar(1)] });
  try {
    assert.equal((await ask(body, {}, there)).status, 401);
    const one = { 'X-Raynlens-Key': 'K7QM-2XPF', 'X-Forwarded-For': '192.0.2.1' };
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) seen.push(...(await Promise.all(Array.from({ length: 101 }, () => ask(body, one, there).then(async (r) => (await r.text(), r.status))))));
    assert.equal(seen.filter((s) => s === 200).length, 1_200);
    assert.equal(seen.filter((s) => s === 429).length, 12);
    assert.equal((await ask(body, { ...one, 'X-Forwarded-For': '192.0.2.2' }, there)).status, 200, 'another address does not wait');
  } finally {
    await locked.close();
  }
});

test('the car on the block of a hall is sent by the extension with the access code, and told to all who follow', async () => {
  const at = Date.now();
  const own = openStore(':memory:');
  const start = new Date(at - 60 * 60_000).toISOString();
  own.keepAqCars([aqCarOf(aqCar(900001, { run: 5, sale: { at: start, read: at, place: 'Al Sajaa', own: true } }), at)!], start);
  const sale = createFeed(own, () => null);
  const halls = createHalls({ feed: sale, store: own, log: () => {} });
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${port}`;
  const tell = (body: string, headers: Record<string, string> = { 'X-Raynlens-Key': 'K7QM-2XPF' }) =>
    fetch(`${there}/api/hall`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers } });
  const said = JSON.stringify({ house: 'aq', blocks: [{ run: 5, lot: 900001, age: 12_000 }] });
  const bid = JSON.stringify({ house: 'aq', page: 'k3x9ab', blocks: [{ run: 5, lot: 900001, age: 13_000, bid: 21_500, bidAge: 100 }] });
  const ctl = new AbortController();
  try {
    assert.equal((await tell(said, {})).status, 401);
    assert.equal((await tell('{')).status, 400);
    assert.equal((await tell(JSON.stringify({ house: 'ea', blocks: [{ run: 5, age: 0 }] }))).status, 400);
    assert.equal((await tell(JSON.stringify({ house: 'aq', blocks: 'x'.repeat(31_000) }))).status, 413);
    // What the boxes on the cars' own pages ask for: one list, the same for all, for who has the access code.
    const seen = async (headers: Record<string, string> = { 'X-Raynlens-Key': 'K7QM-2XPF' }) => {
      const r = await fetch(`${there}/api/hall`, { headers });
      return [r.status, r.headers.get('cache-control'), await r.json()];
    };
    assert.deepEqual(await seen({}), [401, 'no-store', { error: 'key' }]);
    assert.deepEqual(await seen(), [200, 'no-store', { cars: {} }]);

    const live = await fetch(`${there}/api/live?key=K7QM-2XPF`, { signal: ctl.signal });
    const reader = live.body!.getReader();
    const dec = new TextDecoder();
    let text = '';
    const until = async (re: RegExp) => {
      while (!re.test(text)) text += dec.decode((await reader.read()).value);
    };
    await until(/event: halls\ndata: \{"halls":\[\],"rooms":\{\}\}\n\n/);
    const res = await tell(said);
    assert.deepEqual([res.status, await res.json()], [200, { taken: 1, halls: [{ sale: sale.hallSales()[0]!.id, lane: null }] }]);
    assert.deepEqual((await seen())[2], { cars: { 'aq-900001': { bid: null, on: true, done: false } } });
    // What the extension's alert asks for: the cars about to come up, one answer for all, with the access code.
    const ahead = await fetch(`${there}/api/passing`, { headers: { 'X-Raynlens-Key': 'K7QM-2XPF' } });
    const { halls: near, next } = (await ahead.json()) as { halls: { soon: Record<string, unknown>[]; left: number[] }[]; next: string | null };
    assert.deepEqual([ahead.status, ahead.headers.get('cache-control'), near.length, near[0]!.left, next], [200, 'no-store', 1, [], null]);
    assert.deepEqual([near[0]!.soon[0]!.id, near[0]!.soon[0]!.n, near[0]!.soon[0]!.run, 'max' in near[0]!.soon[0]!], [900001, 0, 5, true]);
    assert.equal((await fetch(`${there}/api/passing`)).status, 401);
    await until(/event: halls\ndata: \{"halls":\[\{"house":"aq",.*"run":5,"id":900001,.*"lost":false,"next":\[\],"pause":null\}\],"rooms":\{\}\}\n\n/);
    // The number of its room, which is in the address of its page: for a link that leads straight there.
    const room = 'a1b2'.repeat(6);
    assert.equal((await tell(JSON.stringify({ house: 'aq', page: 'k3x9ab', room, blocks: [{ run: 5, lot: 900001, age: 12_500 }] }))).status, 200);
    await until(new RegExp(`event: halls\\ndata: \\{"halls":\\[\\{"house":"aq",.*\\],"rooms":\\{"aq-\\d{8}":"${room}"\\}\\}\\n\\n`));
    const { sales } = (await (await fetch(`${there}/api/sales`, { headers: { 'X-Raynlens-Key': 'K7QM-2XPF' } })).json()) as { sales: { house: string; room?: string }[] };
    assert.deepEqual(sales.map((s) => [s.house, s.room]), [['aq', room]]);
    // Its bids go to the same followers, and to who comes after.
    assert.equal((await tell(bid)).status, 200);
    await until(/event: hallbid\ndata: \{"id":"aq-900001","bid":21500\}\n\n/);
    const lots = (await (await fetch(`${there}/api/lots?key=K7QM-2XPF`)).json()) as { lots: { id: number; sale?: { bid?: number } }[] };
    assert.equal(lots.lots.find((l) => l.id === 900001)?.sale?.bid, 21_500);
    assert.deepEqual((await seen())[2], { cars: { 'aq-900001': { bid: 21_500, on: true, done: false } } });
    // A room of no sale the site has: nothing changes.
    assert.deepEqual(await (await tell(JSON.stringify({ house: 'mh', blocks: [{ run: 5, age: 0 }] }))).json(), { taken: 0, halls: [null] });
  } finally {
    ctl.abort();
    halls.stop();
    await locked.close();
    own.close();
  }
  // Without an access code, a server takes nothing.
  assert.equal((await fetch(`${base}/api/hall`, { method: 'POST', body: said })).status, 404);
});

const mhCar = (id: number, saleId: number, at: string): MhCar => ({
  id,
  permalink: `2020-kia-rio-${id}`,
  url: `https://marhabaauctions.com/vehicles/2020-kia-rio-${id}`,
  lot: String(90_000_000 + id),
  saleId,
  saleDay: new Date(Date.parse(at) + 4 * 3_600_000).toISOString().slice(0, 10),
  saleTime: null,
  year: 2020,
  make: 'KIA',
  model: 'RIO',
  engine: null,
  gearbox: 'Automatic',
  fuel: 'PETROL',
  drive: null,
  body: 'SEDAN',
  cylinders: '4',
  color: 'WHITE',
  interior: null,
  odometer: 50_000,
  unit: 'km',
  spec: 'GCC',
  damage: [],
  tags: [],
  keys: true,
  testDrive: false,
  warranty: false,
  startBid: 12_000,
  step: 500,
  prebid: 0,
  buyerFee: false,
  status: 'Listed-Ready',
  sold: false,
  type: 1,
  photos: [],
});

test('a hall sale that has ended before its hour is said over by its room, or by its house; the site and the reminder let it go', async () => {
  const at = Date.now();
  const own = openStore(':memory:');
  const iso = (min: number) => new Date(at + min * 60_000).toISOString();
  own.saveMhSale({ id: 1870, startsAt: iso(-90), endsAt: iso(120), branch: 'Sharjah Al Sajaa Branch', total: 80, runs: {} }, iso(-600));
  own.saveMhSale({ id: 1874, startsAt: iso(-20), endsAt: iso(300), branch: 'Sharjah Al Sajaa Branch', total: 80, runs: {} }, iso(-600));
  for (const [id, saleId] of [[1, 1870], [2, 1874]] as const) own.saveMhCar(mhCar(id, saleId, iso(-20)), null, iso(-600));
  const sale = createFeed(own, () => null);
  const halls = createHalls({ feed: sale, store: own, log: () => {} });
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
  const tell = (body: unknown) => fetch(`http://127.0.0.1:${port}/api/hall`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...code } });
  const listed = async () => ((await (await fetch(`http://127.0.0.1:${port}/api/sales`, { headers: code })).json()) as { sales: { id: number }[] }).sales.map((s) => s.id);
  try {
    // Only Marhaba's pages say it, and a word that is none says nothing.
    for (const bad of [{ house: 'aq', blocks: [], ended: 'all' }, { house: 'mh', blocks: [] }, { house: 'mh', blocks: [], ended: 'yes' }]) assert.equal((await tell(bad)).status, 400, JSON.stringify(bad));
    assert.deepEqual(await listed(), [1870, 1874]);
    const room = 'a1b2'.repeat(6);
    assert.deepEqual(await (await tell({ house: 'mh', page: 'k3x9ab', room, blocks: [], ended: 'room' })).json(), { taken: 0 }, 'a room of a sale nobody has followed: whose, nobody knows');
    assert.deepEqual(await (await tell({ house: 'mh', page: 'k3x9ab', blocks: [], ended: 'all' })).json(), { taken: 1 }, 'the one that has just started may be late');
    assert.deepEqual(await listed(), [1874]);
  } finally {
    halls.stop();
    await locked.close();
    own.close();
  }
});

test('the sales in the hall to come are listed for the extension, the same for all, with the access code', async () => {
  const at = Date.now();
  const own = openStore(':memory:');
  const iso = (min: number) => new Date(at + min * 60_000).toISOString();
  own.keepAqCars([aqCarOf(aqCar(900001, { run: 5, sale: { at: iso(-60), read: at, place: 'ACA - Ind 2', own: true } }), at)!], iso(-120));
  const sale = (id: number, start: number, over: { endsAt?: string | null; abroad?: boolean } = {}) =>
    own.saveMhSale({ id, startsAt: iso(start), endsAt: null, branch: 'Sharjah Al Sajaa Branch', total: 80, runs: {}, ...over }, iso(-600));
  sale(901, 30);
  sale(1870, -90, { endsAt: iso(120) });
  sale(1874, -14 * 60);
  sale(1875, 90, { abroad: true });
  const locked = createWeb({ key: 'K7QM-2XPF', feed: createFeed(own, () => null), photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const ask = (headers: Record<string, string>) => fetch(`http://127.0.0.1:${port}/api/sales`, { headers });
  try {
    assert.equal((await ask({})).status, 401);
    const r = await ask({ 'X-Raynlens-Key': 'K7QM-2XPF' });
    assert.deepEqual([r.status, r.headers.get('cache-control')], [200, 'no-store']);
    const { sales } = (await r.json()) as { sales: { house: string; id: number; at: string; endsAt: string | null; branch: string; cars: number }[] };
    // The first to start first; not the one long over, nor the one held abroad.
    assert.deepEqual(
      sales.map((s) => [s.house, s.id === 901 || s.id === 1870 ? s.id : 'its day', s.at, s.endsAt, s.branch, s.cars]),
      [
        ['mh', 1870, iso(-90), iso(120), 'Sharjah Al Sajaa Branch', 80],
        ['aq', 'its day', sales[1]?.at, null, 'ACA - Ind 2', 1],
        ['mh', 901, iso(30), null, 'Sharjah Al Sajaa Branch', 80],
      ],
    );
  } finally {
    await locked.close();
    own.close();
  }
});

test("Al Qaryah's calendar is sent by the extension with the access code; the site and the reminder have its sales", async () => {
  const own = openStore(':memory:');
  const sale = createFeed(own, () => null);
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${port}`;
  const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
  const say = (body: string, headers: Record<string, string> = code) => fetch(`${there}/api/sales`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers } });
  const day = (n: number) => new Date(Date.now() + 4 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
  const calendar = JSON.stringify({ from: day(0), to: day(20), sales: [{ day: day(1), place: 'ACA - Al Sajaa' }, { day: day(3), place: 'ACA - Ind 2', time: '18:30' }] });
  const told: unknown[] = [];
  sale.subscribe((e) => told.push(e.change));
  try {
    assert.equal((await say(calendar, {})).status, 401);
    for (const bad of ['no', '{}', JSON.stringify({ from: day(-5), to: day(3), sales: [] })]) assert.equal((await say(bad)).status, 400);
    assert.equal((await say(' '.repeat(40_000))).status, 413);
    assert.deepEqual([told, sale.snapshot().alqaryah], [[], undefined]);
    const r = await say(calendar);
    assert.deepEqual([r.status, await r.json()], [200, { kept: 2 }]);
    assert.deepEqual(told, [{ type: 'reload' }], 'the open pages read the sales again');
    await say(calendar);
    assert.equal(told.length, 1, 'the same calendar changes nothing');
    const lots = (await (await fetch(`${there}/api/lots`, { headers: code })).json()) as ReturnType<typeof sale.snapshot>;
    assert.deepEqual(lots.alqaryah?.sales.map((s) => [s.at, s.branch, s.shown, s.usual]), [
      [new Date(`${day(1)}T17:15:00+04:00`).toISOString(), 'ACA - Al Sajaa', 0, true],
      [new Date(`${day(3)}T18:30:00+04:00`).toISOString(), 'ACA - Ind 2', 0, undefined],
    ]);
    const { sales } = (await (await fetch(`${there}/api/sales`, { headers: code })).json()) as { sales: { house: string; branch: string; cars: number }[] };
    assert.deepEqual(sales.map((s) => [s.house, s.branch, s.cars]), [['aq', 'ACA - Al Sajaa', 0], ['aq', 'ACA - Ind 2', 0]]);
  } finally {
    await locked.close();
    own.close();
  }
  assert.equal((await fetch(`${base}/api/sales`, { method: 'POST', body: calendar })).status, 404, 'an open site keeps nothing of just anyone');
});

test("Copart's calendar is sent by the extension with the access code, once whole, and once from its list, which only adds", async () => {
  const own = openStore(':memory:');
  const sale = createFeed(own, () => null);
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${port}`;
  const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
  const say = (body: string, headers: Record<string, string> = code) => fetch(`${there}/api/sales`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers } });
  const DAY = 86_400_000;
  // Noon in the Emirates, days away.
  const noon = (n: number) => new Date(Math.floor(Date.now() / DAY) * DAY + n * DAY + 8 * 3_600_000).toISOString();
  const first = { at: noon(3), place: 'DUBAI INDUSTRIAL CITY - Dubai', yard: 470 };
  const second = { at: noon(5), place: 'Bank Repo Court Vehicles', yard: 472 };
  const whole = (...sales: unknown[]) => JSON.stringify({ house: 'cp', now: Date.now(), read: Date.now(), from: noon(-3), to: noon(20), sales, unsure: [] });
  const told: unknown[] = [];
  sale.subscribe((e) => told.push(e.change));
  const sales = async () => {
    const said = (await (await fetch(`${there}/api/sales`, { headers: code })).json()) as { sales: { house: string; at: string; branch: string; cars: number; yard?: number }[] };
    return said.sales.map((s) => [s.house, s.at, s.branch, s.cars, s.yard]);
  };
  try {
    assert.equal((await say(whole(first), {})).status, 401);
    for (const bad of ['{"house":"cp"}', whole(), whole({ ...first, place: '' })]) assert.equal((await say(bad)).status, 400);
    assert.deepEqual([told, sale.snapshot().copart], [[], undefined]);
    const r = await say(whole(first, second));
    assert.deepEqual([r.status, await r.json(), told], [200, { kept: 2 }, [{ type: 'reload' }]]);
    assert.deepEqual(await sales(), [['cp', first.at, first.place, 0, 470], ['cp', second.at, second.place, 0, 472]]);
    const third = { at: noon(9), place: first.place, yard: 470 };
    assert.equal((await say(JSON.stringify({ house: 'cp', now: Date.now(), read: Date.now(), sales: [third] }))).status, 200);
    assert.deepEqual([(await sales()).length, told.length], [3, 2]);
    await say(whole(second));
    assert.deepEqual([(await sales()).map((s) => s[1]), told.length], [[second.at], 3]);
  } finally {
    await locked.close();
    own.close();
  }
});

test('a sale of Marhaba followed by its own page, and one whose room is not open: the site is told of both, and of the way there', async () => {
  const own = openStore(':memory:');
  const from = Date.now() - 20 * 60_000;
  const car = { url: 'https://example.com', lot: null, saleDay: new Date(from + 4 * 3_600_000).toISOString().slice(0, 10), saleTime: null, engine: null, gearbox: null, fuel: null, drive: null, body: null, cylinders: null, color: null, interior: null, odometer: null, unit: null, spec: null, damage: [], tags: [], keys: null, testDrive: false, warranty: false, startBid: 9000, step: 500, prebid: 0, buyerFee: false, status: 'Participating', sold: false, type: 1, photos: [] };
  for (const [id, first] of [[1874, 1], [1875, 11]] as const) {
    own.saveMhSale({ id, startsAt: new Date(from).toISOString(), endsAt: null, branch: null, total: 80, runs: { [first]: { run: 1, yard: null } } }, new Date(from).toISOString());
    own.saveMhCar({ ...car, id: first, permalink: `2020-kia-rio-${first}`, saleId: id, year: 2020, make: 'KIA', model: 'RIO' }, null, new Date(from).toISOString());
  }
  const sale = createFeed(own, () => null);
  const halls = createHalls({ feed: sale, store: own, log: () => {} });
  const locked = createWeb({ feed: sale, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${port}`;
  const ctl = new AbortController();
  try {
    const reader = (await fetch(`${there}/api/live`, { signal: ctl.signal })).body!.getReader();
    const dec = new TextDecoder();
    let text = '';
    const until = async (re: RegExp) => {
      while (!re.test(text)) text += dec.decode((await reader.read()).value);
    };
    await until(/event: halls\ndata: \{"halls":\[\],"rooms":\{\}\}\n\n/);
    const room = 'a1b2'.repeat(6);
    halls.opened([{ room, sale: 1874, place: null, run: 1, car: 1, name: 'KIA RIO', year: 2020, bid: 9000, green: false, paused: false }]);
    await until(new RegExp(`event: halls\\ndata: \\{"halls":\\[\\{"house":"mh","sale":1874,.*"pause":null,"every":10\\}\\],"rooms":\\{"mh-1874":"${room}"\\},"shut":\\["mh-1875"\\]\\}\\n\\n`));
    const { sales } = (await (await fetch(`${there}/api/sales`)).json()) as { sales: { id: number; room?: string }[] };
    assert.deepEqual(sales.map((s) => [s.id, s.room]), [[1874, undefined], [1875, undefined]], 'one address leads to all those that are open');
    const { halls: ahead } = (await (await fetch(`${there}/api/passing`)).json()) as { halls: { sale: number; empty: string | null; alone?: string }[] };
    assert.deepEqual(ahead.map((h) => [h.sale, h.empty, typeof h.alone]), [[1874, null, 'string'], [1875, null, 'undefined']]);
  } finally {
    ctl.abort();
    halls.stop();
    await locked.close();
    own.close();
  }
});

test('the numbers of Al Qaryah’s live rooms, as its lists of cars give them, lead there from the site and the reminder', async () => {
  const own = openStore(':memory:');
  const sale = createFeed(own, () => null);
  const halls = createHalls({ feed: sale, store: own, log: () => {} });
  const locked = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const there = `http://127.0.0.1:${port}`;
  const code = { 'X-Raynlens-Key': 'K7QM-2XPF' };
  const say = (body: unknown, headers: Record<string, string> = code) => fetch(`${there}/api/sales`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers } });
  const day = (n: number) => new Date(Date.now() + 4 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
  const [one, two] = ['a1b2'.repeat(6), 'c3d4'.repeat(6)];
  const ctl = new AbortController();
  try {
    assert.equal((await say({ rooms: [{ day: day(1), room: one }] }, {})).status, 401);
    for (const bad of [{ rooms: 'none' }, { rooms: Array(101).fill({}) }]) assert.equal((await say(bad)).status, 400);
    assert.deepEqual(await (await say({ rooms: [{ day: 'Friday', room: one }, { day: day(2), room: 'no' }, null] })).json(), { kept: 0 });
    await say({ from: day(0), to: day(20), sales: [{ day: day(1), place: 'ACA - Al Sajaa' }, { day: day(3), place: 'ACA - Ind 2' }] });
    const live = await fetch(`${there}/api/live`, { headers: code, signal: ctl.signal });
    const reader = live.body!.getReader();
    const dec = new TextDecoder();
    let text = '';
    const until = async (told: string) => {
      while (!text.includes(told)) text += dec.decode((await reader.read()).value);
    };
    await until('event: halls\ndata: {"halls":[],"rooms":{}}\n\n');
    assert.deepEqual(await (await say({ rooms: [{ day: day(1), room: one }, { day: day(5), room: two }] })).json(), { kept: 2 });
    const id = (n: number) => `aq-${day(n).replaceAll('-', '')}`;
    await until(`event: halls\ndata: ${JSON.stringify({ halls: [], rooms: { [id(1)]: one, [id(5)]: two } })}\n\n`);
    const { sales } = (await (await fetch(`${there}/api/sales`, { headers: code })).json()) as { sales: { branch: string; room?: string }[] };
    assert.deepEqual(sales.map((s) => [s.branch, s.room]), [['ACA - Al Sajaa', one], ['ACA - Ind 2', undefined]]);
  } finally {
    ctl.abort();
    halls.stop();
    await locked.close();
    own.close();
  }
});

test("Copart's sales are listed for the pages that open by themselves, with the lanes known of the one under way", async () => {
  const own = openStore(':memory:');
  const now = Date.now();
  // One that began ten minutes ago, and one in three days.
  const [on, later] = [now - 10 * 60_000, now + 3 * 86_400_000].map((ms) => new Date(Math.floor(ms / 60_000) * 60_000).toISOString()) as [string, string];
  const car = (n: number, over: Record<string, unknown>) => cpCarOf({ lot: 70_000_300 + n, name: '2020 TOYOTA COROLLA', km: 80_000, category: 'M', state: [], bid: null, run: n, photos: 1, ...over }, now)!;
  own.keepCpCars([1, 2, 3, 4].map((n) => ({ ...car(n, { at: on }), lane: null })).concat({ ...car(5, { at: later }), lane: null }), new Date(now).toISOString());
  const sale = createFeed(own, () => null);
  const halls = createHalls({ feed: sale, store: own, log: () => {} });
  const at = createWeb({ key: 'K7QM-2XPF', feed: sale, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await at.listen(0, '127.0.0.1');
  const ask = async <T>(path: string) => (await (await fetch(`http://127.0.0.1:${port}${path}`, { headers: { 'X-Raynlens-Key': 'K7QM-2XPF' } })).json()) as T;
  const listed = async () => (await ask<{ sales: { house: string; id: number; at: string; cars: number; lanes?: string[]; more?: boolean }[] }>('/api/sales')).sales.map((s) => [s.house, s.id, s.at, s.cars, s.lanes, s.more]);
  try {
    assert.deepEqual(await listed(), [['cp', cpSaleId(on), on, 4, [], true], ['cp', cpSaleId(later), later, 1, undefined, undefined]]);
    // Its first lane's page lists all its cars.
    sale.estimateCp([2, 3, 4].map((n) => car(n, { at: null, lane: 'lane-a', live: true })), true);
    halls.report('cp', [{ branch: null, lane: 'a', run: 2, lot: 70_000_302, name: 'TOYOTA COROLLA', year: 2020, age: 0, bid: null, bidAge: 0, green: false, greenBid: null, next: [70_000_303, 70_000_304], whole: true, pause: null }], 'pa');
    assert.deepEqual((await listed())[0], ['cp', cpSaleId(on), on, 4, ['a'], false]);
    const { halls: ahead } = await ask<{ halls: { house: string; lane: string | null; empty: string | null; left: number[] }[] }>('/api/passing');
    assert.deepEqual(ahead.map((h) => [h.house, h.lane, h.empty, h.left]), [['cp', 'a', null, [70_000_303, 70_000_304]]]);
  } finally {
    halls.stop();
    await at.close();
    own.close();
  }
});

test('with an access code, the data need it; the site keeps it in a cookie once typed in', async () => {
  mkdirSync(join(site, 'data'), { recursive: true });
  writeFileSync(join(site, 'data', 'lots.json'), '{"lots":[]}');
  const locked = createWeb({ key: 'K7QM-2XPF', feed, photos, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const at = await locked.listen(0, '127.0.0.1');
  const get = (path: string, headers: Record<string, string> = {}) =>
    fetch(`http://127.0.0.1:${at.port}${path}`, { headers, redirect: 'manual' });
  try {
    assert.equal((await get('/api/lots')).status, 401);
    assert.equal((await get('/api/status')).status, 401);
    assert.equal((await get('/api/live')).status, 401);
    assert.equal((await get('/api/lots?light=1')).status, 401);
    assert.equal((await get('/api/repair-prices')).status, 401);
    assert.equal((await fetch(`http://127.0.0.1:${at.port}/api/details`, { method: 'POST', body: '{"ids":["1"]}' })).status, 401);
    assert.equal((await get('/api/lots', { 'X-Raynlens-Key': 'nope' })).status, 401);
    // The code as typed: case and spaces do not count.
    assert.equal((await get('/api/lots', { 'X-Raynlens-Key': ' k7qm-2xpf ' })).status, 200);
    assert.equal((await get('/api/status?key=K7QM-2XPF')).status, 200);
    // The site, its photos and the host's check stay open; the site's own copy of the data does not.
    assert.equal((await get('/')).status, 200);
    assert.equal((await get('/health')).status, 200);
    assert.equal((await get('/data/lots.json')).status, 404);
    assert.equal((await raw('/data/lots.json')).status, 200, 'without a code, the copy is served as before');

    // Typed in the site: a wrong code goes back to the site, told so, without a cookie.
    const wrong = await get('/?key=AAAA-BBBB');
    assert.equal(wrong.status, 303);
    assert.equal(wrong.headers.get('location'), '/?wrong=1');
    assert.equal(wrong.headers.get('set-cookie'), null);
    // The right one: kept a year, for the data's addresses only, out of the page's reach.
    const right = await get('/?key=k7qm-2xpf');
    assert.equal(right.status, 303);
    assert.equal(right.headers.get('location'), '/');
    const cookie = right.headers.get('set-cookie') ?? '';
    assert.match(cookie, /^raynlens_key=K7QM-2XPF; Path=\/api; Max-Age=31536000; HttpOnly; SameSite=Strict$/);
    assert.equal((await get('/api/lots', { Cookie: cookie.split(';')[0]! })).status, 200);
    assert.equal((await get('/api/lots', { Cookie: 'raynlens_key=AAAA' })).status, 401);
    // Behind the host's https proxy, the cookie travels over https only.
    const secure = await get('/?key=K7QM-2XPF', { 'X-Forwarded-Proto': 'https' });
    assert.match(secure.headers.get('set-cookie') ?? '', /; Secure$/);
    // The extension's preflight may send the code's header.
    const pre = await fetch(`http://127.0.0.1:${at.port}/api/lots`, {
      method: 'OPTIONS',
      headers: { Origin: `chrome-extension://${'a'.repeat(32)}`, 'Access-Control-Request-Headers': 'x-raynlens-key' },
    });
    assert.match(pre.headers.get('access-control-allow-headers') ?? '', /X-Raynlens-Key/);
  } finally {
    await locked.close();
  }
});

test('the cards of a list of Al Qaryah: the halls hear which cars it shows, not the one whose own page this is', async () => {
  const at = Date.now();
  const own = openStore(':memory:');
  const start = new Date(at - 60 * 60_000).toISOString();
  const sale = { at: start, read: at, place: 'Al Sajaa', own: true };
  const on = (time: number) => ({ at: new Date(time).toISOString(), place: null, own: false });
  const card = (lot: number, over: Record<string, unknown> = {}) => aqCar(lot, { damage: null, url: null, run: lot - 900_000, lane: 'a', sale: on(Date.parse(start)), ...over });
  own.keepAqCars([1, 2, 3, 4, 5].map((n) => aqCarOf(card(900_000 + n, { sale }), at)!), start);
  const feed2 = createFeed(own, () => null);
  const heard: number[][] = [];
  const halls = { ...createHalls({ feed: feed2, store: own, log: () => {} }), listed: (lots: number[]) => void heard.push(lots) };
  const locked = createWeb({ key: 'K7QM-2XPF', feed: feed2, photos, halls, siteDir: site, log: () => {}, status: () => ({ ok: true }) });
  const { port } = await locked.listen(0, '127.0.0.1');
  const send = async (cars: unknown[], headers: Record<string, string> = { 'X-Raynlens-Key': 'K7QM-2XPF' }) =>
    (await ask(JSON.stringify({ cars }), headers, `http://127.0.0.1:${port}`)).status;
  try {
    // A list: every card says its run number and its lane, or it is none; one car's own page was opened before.
    assert.equal(await send([card(900_001), card(900_002, { damage: ['Front End'] }), card(900_003, { lane: null }), card(900_004, { run: null })]), 200);
    // A car's own page, with the cars shown under it; and the room, with the one on its block.
    assert.equal(await send([card(900_005, { damage: [], sale }), card(900_004)]), 200);
    assert.equal(await send([card(900_005, { room: true }), card(900_003, { room: true, damage: [] })]), 200);
    assert.deepEqual(heard, [[900_001, 900_002], [900_004], []]);
    // A list of days before shows some of the same cars; so may one whose sale nobody can tell. The one that names the sale under way counts.
    const named = (day: number) => ({ room: 'a1b2'.repeat(6), title: `Auction (${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.parse(start) + (4 + 24 * day) * 3_600_000).getUTCDay()]})` });
    for (const over of [{ sale: on(at - 72 * 3_600_000) }, { sale: null }, { sale: null, list: named(5) }, { sale: null, list: named(0) }])
      assert.equal(await send([card(900_001, over), card(900_002, over)]), 200);
    assert.deepEqual(heard.slice(3), [[], [], [], [900_001, 900_002]]);
    assert.equal(await send([card(900_001)], {}), 401);
    assert.equal(heard.length, 7);
  } finally {
    halls.stop();
    await locked.close();
    own.close();
  }
});
