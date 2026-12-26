// How the collector finds that a sale of Marhaba is over, by its lists, on its own clock: between two whole readings, it looks again at the
// pages where cars waited for their turn.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too, which only goes forward.
let day = 18;
const at = (time: string) => Date.parse(`2026-12-${day}T${time}:00.000Z`);
mock.timers.enable({ apis: ['Date'], now: at('10:00') });
const { createEngine } = await import('../src/engine.ts');
const { openStore } = await import('../src/store.ts');

const B = 'https://marhabaauctions.com';
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
/** A made-up site: one sale, from 18:45 to 02:00 in Dubai, of eight cars, two on each page of the lists; those from the nth on wait. `empty`:
 *  the page that comes without any. */
function pageOf(url: string, from: number, empty: number): string | undefined {
  const list = /\/vehicles(?:\/page\/(\d))?$/.exec(url);
  if (list) {
    const n = Number(list[1] ?? 1);
    const cars = (n === empty ? [] : [2 * n - 1, 2 * n]).map((i) => ({
      _id: `a${i}`,
      permalink: `2016-nissan-rogue-${12_340 + i}`,
      auction_date: `2026-12-${day}`,
      year: 2016,
      make_title: 'NISSAN',
      model_title: 'ROGUE',
      v_status: i >= from ? 'Participating' : 'Listed-Ready',
    }));
    return `<html><body>${[2, 3, 4].map((p) => `<a href="/vehicles/page/${p}">${p}</a>`).join('')}${data(`5:["$","div",null,{"vehicles":${JSON.stringify(cars)}}]`)}</body></html>`;
  }
  return {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-vehicles-1.xml`]: '<urlset></urlset>',
    [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url></urlset>`,
    [`${B}/auctions/live/1874`]: `<html><body><span>${day === 18 ? 'Fri' : 'Sat'}, ${day} Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>${data('6:["$","div",null,{"totalCount":8,"initialData":[]}]')}</body></html>`,
  }[url];
}

/** A collector over that site, from ten o'clock that day: `go` moves its clock, and says what it asked for then and what it told. */
function collector(on: number, hook: boolean) {
  day = on;
  mock.timers.setTime(at('10:00'));
  const store = openStore(':memory:');
  const asked: string[] = [];
  const said: string[] = [];
  let open = true;
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    const page = pageOf(String(input), from, empty);
    return open ? new Response(page ?? 'not found', { status: page ? 200 : 404 }) : new Response('no', { status: 403 });
  }) as typeof fetch;
  let from = 99;
  let empty = 0;
  const engine = createEngine(
    store,
    // The server keeps the end of a sale by itself (../../server/src/halls.ts); so does the store when nobody listens.
    hook
      ? {
          marhabaTurns: (sale, says, since) => {
            said.push(`${sale} ${says} ${since.slice(11, 16)}`);
            store.saveHallEnd('mh', sale, says === 'over' ? since : null);
          },
        }
      : {},
    () => undefined,
  );
  const go = async (time: string, waits: number, what: () => unknown = engine.marhabaAround, without = 0) => {
    mock.timers.setTime(at(time));
    from = waits;
    empty = without;
    const before = asked.length;
    said.length = 0;
    what();
    for (let n = -1; n !== asked.length; await new Promise((r) => setTimeout(r, 40))) n = asked.length;
    const urls = asked.slice(before).map((u) => u.slice(B.length));
    const lists = urls.filter((u) => /^\/vehicles(\/page\/\d)?$/.test(u));
    return [lists.length === urls.length ? lists.join(' ') : `all, ${lists.length} of the lists`, ...said];
  };
  return { store, engine, go, refuse: (no: boolean) => void (open = !no) };
}
const LISTS = '/vehicles /vehicles/page/2 /vehicles/page/3 /vehicles/page/4';

test('a sale is over as soon as no car waits on the pages where some did, once the whole lists say it too', async () => {
  const { store, engine, go } = collector(18, true);
  try {
    assert.deepEqual(await go('10:00', 99, () => engine.pullMarhaba()), ['all, 4 of the lists']);
    assert.deepEqual(await go('14:21', 1), ['all, 4 of the lists'], 'just before the sale');
    assert.deepEqual(await go('14:46', 4), ['all, 4 of the lists', '1874 on 14:21'], 'as it runs: three cars had their turn');
    // Cars 4 to 8 wait: the second page has one of them, the third and the fourth two.
    assert.deepEqual(await go('14:55', 6), [''], 'too soon');
    assert.deepEqual(await go('14:56', 6), ['/vehicles/page/3'], 'one that waits is enough');
    assert.deepEqual(await go('15:00', 7), ['']);
    assert.deepEqual(await go('15:01', 99, undefined, 4), ['/vehicles/page/3 /vehicles/page/4'], 'a page that comes empty says nothing');
    assert.deepEqual(await go('15:06', 99), [`/vehicles/page/3 /vehicles/page/4 /vehicles/page/2 ${LISTS}`, '1874 over 15:06']);
    // It may go on all the same: the lists are read once more, twenty-five minutes later, then no more.
    assert.deepEqual(await go('15:30', 99), ['']);
    assert.deepEqual(await go('15:31', 99), ['all, 4 of the lists', '1874 over 15:06']);
    assert.deepEqual(await go('16:10', 99), ['']);
  } finally {
    store.close();
  }
});

test('without anyone to tell, the end is kept, and taken back when cars come up after it; a refusal stops all of it', async () => {
  const { store, engine, go, refuse } = collector(19, false);
  const over = () => store.hallEnds('mh').get(1874);
  try {
    await go('10:00', 99, () => engine.pullMarhaba());
    await go('14:21', 1);
    await go('14:46', 4);
    assert.equal(over(), undefined);
    await go('15:01', 99);
    assert.equal(over(), '2026-12-19T15:01:00.000Z');
    await go('15:26', 4);
    assert.equal(over(), undefined, 'five came to wait again');
    refuse(true);
    assert.deepEqual(await go('15:36', 4), ['/vehicles/page/3']);
    assert.deepEqual([await go('15:41', 4), await go('16:05', 4)], [[''], ['']], 'nothing is asked for half an hour');
    refuse(false);
    assert.deepEqual(await go('16:06', 4), ['all, 4 of the lists']);
    // Seen to end since then: cars that had their turn before that say nothing against it.
    store.saveHallEnd('mh', 1874, '2026-12-19T16:10:00.000Z');
    assert.deepEqual([await go('16:35', 7), over()], [['all, 4 of the lists'], '2026-12-19T16:10:00.000Z']);
  } finally {
    store.close();
  }
});
