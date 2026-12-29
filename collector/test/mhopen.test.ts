// When Marhaba's page of its live rooms is read around its sales, and which of its pages, by the collector's own clock.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too.
const at = (time: string) => Date.parse(`2026-12-18T${time}.000Z`);
mock.timers.enable({ apis: ['Date'], now: at('14:30:00') });
const { createEngine } = await import('../src/engine.ts');
const { openStore } = await import('../src/store.ts');
type MhRoom = import('../src/mhrooms.ts').MhRoom;

const B = 'https://marhabaauctions.com';
const JOIN = '/auctions/live/join';
/** Made-up numbers of rooms. */
const ONE = 'a1b2'.repeat(6);
const TWO = 'c3d4'.repeat(6);
const data = (text: string) => `<html><body><script>self.__next_f.push([1,${JSON.stringify(text)}])</script></body></html>`;
const listOf = (...sales: object[]) => data(`7:["$","$L2a",null,{"auctions":${JSON.stringify(sales)}}]\n`);
const sale = (id: string, number: number, run: number, place: string | null = null) => ({ _id: id, new_index: number, order: run, permalink: '2016-nissan-rogue-12345', vehicle_bids: [{ bid_amount: 12000 }], approval_status: 2, is_paused: 1, is_live: 1, location_id: place });
const leadsTo = (id: string) => data(`10:E{"digest":"NEXT_REDIRECT;replace;${JOIN}/${id};307;"}\n`);
const roomOf = (id: string, number: number, run: number) =>
  data(`8:["$","$L2b",null,{"initialDetails":{"auction":{"_id":"${id}","new_index":${number},"is_live":1,"is_paused":1,"location_id":null}},"initialVehicle":{"auction_vehicle":{"permalink":"2016-nissan-rogue-12345","current_vehicle":{"new_index":${run},"approval_status":2,"vehicle_bids":[{"bid_amount":12000}]}}}}]\n`);
const NONE = '<html><body><h2>No Live Auctions</h2></body></html>';

/** A collector whose site has these pages, by their address; it hears of the rooms, and is asked for them again `every` so long. */
function collector(sales: { id: number; from: string; to: string | null; abroad?: boolean }[]) {
  const store = openStore(':memory:');
  for (const s of sales)
    store.saveMhSale({ id: s.id, startsAt: new Date(at(s.from)).toISOString(), endsAt: s.to && new Date(at(s.to)).toISOString(), branch: null, total: 80, runs: {}, ...(s.abroad && { abroad: true }) }, '2026-12-18T10:00:00.000Z');
  const pages: Record<string, string> = {};
  const asked: string[] = [];
  const log: string[] = [];
  const it = { store, pages, log, every: 60_000, status: 200, heard: null as MhRoom[] | null, told: 0, go };
  globalThis.fetch = (async (input: string | URL | Request) => {
    const path = String(input).slice(B.length);
    asked.push(path);
    return new Response(it.status === 200 ? (pages[path] ?? 'not found') : 'no', { status: it.status === 200 && !(path in pages) ? 404 : it.status });
  }) as typeof fetch;
  const engine = createEngine(
    store,
    {
      marhaba: () => void (it.told += 1),
      marhabaRooms: (open) => {
        it.heard = open;
        return it.every;
      },
    },
    (m) => log.push(m),
  );
  /** Which pages it reads at that time, and the runs it then says, by sale; null when it says nothing. */
  async function go(time: string) {
    mock.timers.setTime(at(time));
    const before = asked.length;
    it.heard = null;
    await engine.marhabaRooms();
    return [asked.slice(before).map((p) => p.slice(JOIN.length) || 'all'), it.heard && (it.heard as MhRoom[]).map((r) => [r.sale, r.run])];
  }
  return it;
}
const NOTHING = [[], null];

test('its live rooms are read from a little before a sale, as often as the server asks for it, and the only one open straight', async () => {
  const c = collector([
    { id: 1874, from: '14:45:00', to: '22:00:00' },
    { id: 1875, from: '16:00:00', to: null },
  ]);
  assert.deepEqual(await c.go('14:31:00'), NOTHING, 'no sale is near');
  c.pages[JOIN] = NONE;
  assert.deepEqual(await c.go('14:40:30'), [['all'], []], 'five minutes before the first one: no room is open');
  assert.deepEqual(await c.go('14:41:20'), NOTHING);
  c.pages[JOIN] = leadsTo(ONE);
  c.pages[`${JOIN}/${ONE}`] = roomOf(ONE, 1874, 1);
  c.every = 10_000;
  assert.deepEqual(await c.go('14:41:32'), [['all', `/${ONE}`], [[1874, 1]]], 'one is: the page leads to it');
  assert.deepEqual(await c.go('14:41:40'), NOTHING);
  c.pages[`${JOIN}/${ONE}`] = roomOf(ONE, 1874, 2);
  assert.deepEqual(await c.go('14:41:43'), [[`/${ONE}`], [[1874, 2]]], 'read straight');
  assert.deepEqual(await c.go('14:42:20'), [[`/${ONE}`], [[1874, 2]]]);
  assert.deepEqual(await c.go('14:42:33'), [['all', `/${ONE}`], [[1874, 2]]], 'and the page of them all once a minute, for one that opens since');
  assert.deepEqual(
    c.log,
    [
      'marhaba: the sales to come its join page announces: none',
      'marhaba: that page says: No Live Auctions |',
      'marhaba: its live rooms open now: none',
      'marhaba: its live rooms open now: of sale 1874 at run 1',
    ],
    'said when it changes',
  );
  c.every = 60_000;
  assert.deepEqual(await c.go('14:42:44'), [[`/${ONE}`], [[1874, 2]]]);
  assert.deepEqual(await c.go('14:43:43'), NOTHING, 'less often from then on');
  assert.deepEqual(await c.go('14:43:45'), [['all', `/${ONE}`], [[1874, 2]]]);
  c.every = 10_000;

  // Two at once: the page shows both, and where the first one takes place, which its own page does not say.
  c.log.length = 0;
  c.pages[JOIN] = listOf(sale(TWO, 1875, 1), sale(ONE, 1874, 60, 'Sharjah Al Sajaa Branch'));
  assert.deepEqual(await c.go('16:05:00'), [['all'], [[1874, 60], [1875, 1]]]);
  assert.equal(c.told, 1, 'the site hears of that place');
  assert.deepEqual(c.store.mhSales().map((s) => [s.id, s.branch]), [[1874, 'Sharjah Al Sajaa Branch'], [1875, null]]);
  assert.deepEqual(await c.go('16:05:11'), [['all'], [[1874, 60], [1875, 1]]]);
  assert.equal(c.told, 1);
  assert.deepEqual(c.log, ['marhaba: its live rooms open now: of sale 1874 at run 60, of sale 1875 at run 1']);

  // The room is gone while it was read straight: the page of them all says what is open.
  c.pages[JOIN] = leadsTo(ONE);
  await c.go('16:05:22');
  c.pages[JOIN] = NONE;
  delete c.pages[`${JOIN}/${ONE}`];
  assert.deepEqual(await c.go('16:05:33'), [[`/${ONE}`, 'all'], []]);
  c.store.close();
});

test('it is read until some time after the end of the last sale, as its hall or its house gave it; never for a sale abroad', async () => {
  const c = collector([
    { id: 1874, from: '17:00:00', to: '18:00:00' },
    { id: 1876, from: '16:10:00', to: '23:00:00', abroad: true },
  ]);
  c.pages[JOIN] = NONE;
  assert.deepEqual(await c.go('16:40:00'), NOTHING);
  assert.deepEqual(await c.go('16:55:30'), [['all'], []]);
  assert.deepEqual(await c.go('19:50:00'), [['all'], []], 'its cars may come up well after its announced end');
  c.store.saveHallEnd('mh', 1874, new Date(at('19:40:00')).toISOString());
  assert.deepEqual(await c.go('19:55:00'), [['all'], []], 'it may go on after all');
  assert.deepEqual(await c.go('20:00:30'), NOTHING);
  // Seen to go on past it: until then at least.
  c.store.saveHallEnd('mh', 1874, new Date(at('20:30:00')).toISOString());
  assert.deepEqual(await c.go('20:20:00'), [['all'], []]);
  assert.deepEqual(await c.go('20:51:00'), NOTHING);
  c.store.close();
});

test('a page that is not known says nothing; a refusal stops the readings for half an hour', async () => {
  const c = collector([{ id: 1874, from: '21:00:00', to: '23:50:00' }]);
  c.pages[JOIN] = '<html><body><h1>Something else</h1></body></html>';
  assert.deepEqual(await c.go('21:00:00'), [['all'], null]);
  assert.match(c.log.join(), /the page of its live rooms is not one we know: \d+ characters/);
  assert.deepEqual([await c.go('21:02:05'), c.log.length], [[['all'], null], 1], 'said once');
  // The only room, whose own page is not known: it is open, and nothing more is said of it.
  c.pages[JOIN] = leadsTo(ONE);
  c.pages[`${JOIN}/${ONE}`] = '<html><body>Loading</body></html>';
  assert.deepEqual(await c.go('21:04:30'), [['all', `/${ONE}`], [[null, null]]]);
  assert.deepEqual(c.heard?.map((r) => r.room), [ONE]);
  c.log.length = 0;
  assert.deepEqual(await c.go('21:05:40'), [['all', `/${ONE}`], [[null, null]]]);
  assert.deepEqual(c.log, [], 'said once');

  // It had come without its car for a moment: read again as soon as the ones before it, a few times in a row.
  c.pages[`${JOIN}/${ONE}`] = roomOf(ONE, 1874, 7);
  c.every = 10_000;
  assert.deepEqual(await c.go('21:07:00'), [['all', `/${ONE}`], [[1874, 7]]]);
  c.pages[`${JOIN}/${ONE}`] = '<html><body>Loading</body></html>';
  c.every = 60_000;
  assert.deepEqual(await c.go('21:07:11'), [[`/${ONE}`, 'all', `/${ONE}`], [[null, null]]]);
  assert.deepEqual(await c.go('21:07:20'), NOTHING);
  c.pages[`${JOIN}/${ONE}`] = roomOf(ONE, 1874, 8);
  c.every = 10_000;
  assert.deepEqual(await c.go('21:07:22'), [['all', `/${ONE}`], [[1874, 8]]]);
  c.pages[`${JOIN}/${ONE}`] = '<html><body>Loading</body></html>';
  c.every = 60_000;
  assert.deepEqual(await c.go('21:07:33'), [[`/${ONE}`, 'all', `/${ONE}`], [[null, null]]]);
  for (const time of ['21:07:44', '21:07:55', '21:08:06', '21:08:17']) assert.deepEqual(await c.go(time), [['all', `/${ONE}`], [[null, null]]], time);
  assert.deepEqual(await c.go('21:08:28'), [['all', `/${ONE}`], [[null, null]]], 'the last one so soon');
  assert.deepEqual(await c.go('21:08:39'), NOTHING);
  assert.deepEqual(await c.go('21:09:27'), NOTHING);
  assert.deepEqual(await c.go('21:09:29'), [['all', `/${ONE}`], [[null, null]]], 'a minute later: as often as it is asked for');
  // The page of them all too.
  c.pages[`${JOIN}/${ONE}`] = roomOf(ONE, 1874, 9);
  c.every = 10_000;
  assert.deepEqual(await c.go('21:10:30'), [['all', `/${ONE}`], [[1874, 9]]]);
  c.pages[JOIN] = '<html><body><h1>Something else</h1></body></html>';
  delete c.pages[`${JOIN}/${ONE}`];
  assert.deepEqual(await c.go('21:10:41'), [[`/${ONE}`, 'all'], null]);
  for (const time of ['21:10:52', '21:11:03', '21:11:14', '21:11:25', '21:11:36']) assert.deepEqual(await c.go(time), [['all'], null], time);
  assert.deepEqual(await c.go('21:13:35'), NOTHING);
  assert.deepEqual(await c.go('21:13:37'), [['all'], null]);
  // It is one we know again: they are counted anew.
  c.pages[JOIN] = listOf(sale(TWO, 1875, 1), sale(ONE, 1874, 10));
  assert.deepEqual(await c.go('21:15:38'), [['all'], [[1874, 10], [1875, 1]]]);
  c.pages[JOIN] = '<html><body><h1>Something else</h1></body></html>';
  for (const time of ['21:15:49', '21:16:00']) assert.deepEqual(await c.go(time), [['all'], null], time);
  c.pages[JOIN] = leadsTo(ONE);
  c.pages[`${JOIN}/${ONE}`] = '<html><body>Loading</body></html>';

  c.status = 403;
  assert.deepEqual(await c.go('21:16:11'), [['all'], null]);
  c.status = 200;
  assert.deepEqual(await c.go('21:29:00'), NOTHING);
  assert.deepEqual(await c.go('21:47:00'), [['all', `/${ONE}`], [[null, null]]]);
  c.store.close();
});
