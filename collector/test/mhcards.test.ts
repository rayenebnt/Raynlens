// How soon Raynlens sees a sale Marhaba adds, or puts on another day, by the page that announces them, by the collector's own clock.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too.
const at = (time: string) => Date.parse(`2026-12-18T${time}:00.000Z`);
mock.timers.enable({ apis: ['Date'], now: at('06:00') });
const { createEngine } = await import('../src/engine.ts');
const { openStore } = await import('../src/store.ts');

const B = 'https://marhabaauctions.com';
const JOIN = `${B}/auctions/live/join`;
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
/** A sale on that page, and its own page. */
const card = (id: number, day: string) => `<div><b>80</b> Vehicles<p>${day}</p><p>05:00 PM - 11:00 PM (UAE)</p><address>12 Some Road, Some Area, Dubai, UAE</address><a href="/auctions/live/${id}">View Vehicles</a></div>`;
const cards = (...all: string[]) => `<html><body><h2>Live Auctions</h2><p>No live auction is running at the moment.</p>${all.join('')}</body></html>`;
const salePage = (day: string) => `<html><body><span>${day}</span><span>05:00 PM - 11:00 PM (UAE)</span>${data('6:["$","div",null,{"totalCount":80,"initialData":[]}]')}</body></html>`;

test('the page that announces the sales is read every ten minutes, whatever the hour: a sale added, or put on another day, has Marhaba read at once', async () => {
  const pages: Record<string, string> = {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url></urlset>`,
    [`${B}/sitemap-vehicles-1.xml`]: '<urlset></urlset>',
    [`${B}/auctions/live/1874`]: salePage('Fri, 11 Dec 2026'),
    [`${B}/vehicles`]: `<html><body>${data('5:["$","div",null,{"vehicles":[]}]')}</body></html>`,
    [JOIN]: cards(),
  };
  const store = openStore(':memory:');
  const asked: string[] = [];
  const log: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    const page = pages[String(input)];
    return new Response(page ?? 'not found', { status: page === undefined ? 404 : 200 });
  }) as typeof fetch;
  const engine = createEngine(store, {}, (m) => log.push(m));
  /** What it asks for at that time: how many times that page, how many the lists, and which sales' pages. */
  const read = async (time: string, what: () => unknown = engine.marhabaCards) => {
    mock.timers.setTime(at(time));
    const before = asked.length;
    what();
    for (let n = -1; n !== asked.length; await new Promise((r) => setTimeout(r, 40))) n = asked.length;
    const now = asked.slice(before).map((u) => u.slice(B.length));
    return [now.filter((u) => u === '/auctions/live/join').length, now.filter((u) => u === '/vehicles').length, now.filter((u) => /live\/\d+$/.test(u)).map((u) => Number(u.split('/').at(-1)))];
  };
  const days = () => store.mhSales().map((s) => [s.id, s.startsAt?.slice(0, 10), s.branch]);
  try {
    assert.deepEqual(await read('06:00', () => engine.pullMarhaba()), [1, 1, [1874]]);
    assert.deepEqual(await read('06:01'), [1, 0, []], 'nothing announced');
    assert.deepEqual(await read('06:10'), [0, 0, []], 'read nine minutes ago');
    assert.deepEqual(await read('06:11'), [1, 0, []]);

    // A sale nobody knew.
    pages[JOIN] = cards(card(1901, 'Mon, 21 Dec 2026'));
    pages[`${B}/auctions/live/1901`] = salePage('Mon, 21 Dec 2026');
    assert.deepEqual(await read('06:21'), [2, 1, [1901]], 'its page and the lists are read at once, and that page with them');
    assert.deepEqual(days(), [[1874, '2026-12-11', null], [1901, '2026-12-21', '12 Some Road, Some Area, Dubai, UAE']]);
    assert.deepEqual(await read('06:32'), [1, 0, []], 'known now');

    // The number of one long over, given to another day; the sitemap still names it.
    pages[JOIN] = cards(card(1874, 'Sat, 19 Dec 2026'), card(1901, 'Mon, 21 Dec 2026'));
    pages[`${B}/auctions/live/1874`] = salePage('Sat, 19 Dec 2026');
    assert.deepEqual(await read('06:43'), [2, 1, [1874, 1901]]);
    assert.deepEqual(days().map(([id, day]) => [id, day]), [[1874, '2026-12-19'], [1901, '2026-12-21']]);

    // One put on another day by its card, while its own page still gives the former one: read again now and then, not at each reading.
    pages[JOIN] = cards(card(1874, 'Sun, 20 Dec 2026'), card(1901, 'Mon, 21 Dec 2026'));
    assert.deepEqual((await read('06:54')).slice(0, 2), [2, 1]);
    assert.deepEqual(await read('07:05'), [1, 0, []]);
    assert.deepEqual((await read('08:55')).slice(0, 2), [2, 1]);
    pages[`${B}/auctions/live/1874`] = salePage('Sun, 20 Dec 2026');
    await read('09:20', () => engine.pullMarhaba());
    assert.deepEqual(days().map(([id, day]) => [id, day]), [[1874, '2026-12-20'], [1901, '2026-12-21']]);
    assert.deepEqual(log.filter((m) => m.includes('announces')), [
      'marhaba: the sales to come its join page announces: none',
      'marhaba: the sales to come its join page announces: sale 1901 on 2026-12-21T13:00',
      'marhaba: the sales to come its join page announces: sale 1874 on 2026-12-19T13:00; sale 1901 on 2026-12-21T13:00',
      'marhaba: the sales to come its join page announces: sale 1874 on 2026-12-20T13:00; sale 1901 on 2026-12-21T13:00',
    ]);
  } finally {
    store.close();
  }
});

test('a sale that page does not announce any more leaves the site, whatever its own page says; it is back once it is announced again, or its room opens', async () => {
  const LIVE = 'a1b2'.repeat(6);
  const leadsTo = `<html><body>${data(`10:E{"digest":"NEXT_REDIRECT;replace;/auctions/live/join/${LIVE};307;"}\n`)}</body></html>`;
  const room = `<html><body>${data(`8:["$","$L2b",null,{"initialDetails":{"auction":{"_id":"${LIVE}","new_index":1875,"is_live":1,"is_paused":1,"location_id":null}},"initialVehicle":{"auction_vehicle":{"permalink":"2016-nissan-rogue-12345","current_vehicle":{"new_index":1,"approval_status":2,"vehicle_bids":[{"bid_amount":12000}]}}}}]\n`)}</body></html>`;
  const pages: Record<string, string> = { [JOIN]: cards(card(1875, 'Fri, 18 Dec 2026'), card(1901, 'Mon, 21 Dec 2026')) };
  const store = openStore(':memory:');
  const log: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const page = pages[String(input)];
    return new Response(page ?? 'not found', { status: page === undefined ? 404 : 200 });
  }) as typeof fetch;
  for (const [id, day] of [[1875, 18], [1901, 21]]) store.saveMhSale({ id: id!, startsAt: `2026-12-${day}T13:00:00.000Z`, endsAt: null, branch: 'Example Branch', total: 80, runs: {} }, '2026-12-18T09:00:00.000Z');
  let told = 0;
  let heard: (number | null)[] = [];
  const hooks = { marhaba: () => void (told += 1), marhabaRooms: (open: { sale: number | null }[]) => ((heard = open.map((r) => r.sale)), 60_000) };
  let engine = createEngine(store, hooks, (m) => log.push(m));
  const off = () => store.mhSales().filter((s) => s.off).map((s) => s.id);
  const read = async (time: string, what: () => Promise<void> | null = () => engine.marhabaCards()) => {
    mock.timers.setTime(at(time));
    await what();
    return [off(), told];
  };
  try {
    assert.deepEqual(await read('10:00'), [[], 0]);
    pages[JOIN] = cards(card(1901, 'Mon, 21 Dec 2026'));
    assert.deepEqual(await read('10:10'), [[], 0]);
    assert.deepEqual(await read('10:20'), [[], 0]);
    // The server starts again: what was seen before still counts.
    engine = createEngine(store, hooks, (m) => log.push(m));
    assert.deepEqual(await read('10:30'), [[1875], 1]);
    assert.deepEqual(await read('10:40'), [[1875], 1], 'said once');
    pages[JOIN] = cards(card(1875, 'Fri, 18 Dec 2026'), card(1901, 'Mon, 21 Dec 2026'));
    assert.deepEqual(await read('10:50'), [[], 2], 'announced again');
    // Its hour has come, and its room does not open.
    pages[JOIN] = cards(card(1901, 'Mon, 21 Dec 2026'));
    for (let m = 1; m < 60; m += 4) assert.deepEqual(await read(`13:${String(m).padStart(2, '0')}`, () => engine.marhabaRooms()), [[], 2], `13:${m}`);
    assert.deepEqual(await read('14:01', () => engine.marhabaRooms()), [[1875], 3]);
    // It opens after all: the site has the sale back before it hears of its room.
    pages[JOIN] = leadsTo;
    pages[`${JOIN}/${LIVE}`] = room;
    assert.deepEqual(await read('14:05', () => engine.marhabaRooms()), [[], 4]);
    assert.deepEqual(heard, [1875]);
    assert.deepEqual(log.filter((m) => /sale 1875 is/.test(m)), [
      'marhaba: sale 1875 is off: its join page does not announce it any more, and its room has not opened',
      'marhaba: sale 1875 is on after all: its join page announces it',
      'marhaba: sale 1875 is off: its join page does not announce it any more, and its room has not opened',
      'marhaba: sale 1875 is on after all: its room is open',
    ]);
  } finally {
    store.close();
  }
});
