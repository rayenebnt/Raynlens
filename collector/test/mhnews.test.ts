// What a page of Marhaba open in the team's browser shows that is new here, by the collector's own clock; and the sales that lack cars.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too.
const at = (time: string) => Date.parse(`2026-12-18T${time}:00.000Z`);
mock.timers.enable({ apis: ['Date'], now: at('06:00') });
const { createEngine } = await import('../src/engine.ts');
const { mhOnPageOf } = await import('../src/marhaba.ts');
const { openStore } = await import('../src/store.ts');

const B = 'https://marhabaauctions.com';
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
const car = (id: number, day: string | null) => ({
  _id: `c${id}`, permalink: `2016-nissan-rogue-${id}`, year: 2016, make_title: 'NISSAN', model_title: 'ROGUE', status: 'Listed-Ready', auction_date: day, currency: 'AED',
});
const lists = (...cars: ReturnType<typeof car>[]) => `<html><body>${data(`5:["$","div",null,{"vehicles":${JSON.stringify(cars)},"totalCount":${cars.length}}]`)}</body></html>`;
const salePage = (day: string, total: number) =>
  `<html><body><span>${day}</span><span>05:00 PM - 11:00 PM (UAE)</span>${data(`6:["$","div",null,{"totalCount":${total},"initialData":[]}]`)}</body></html>`;

test('what a page shows is taken as numbers, each once, and not too many', () => {
  assert.deepEqual(mhOnPageOf({ cars: [12345, 12345, 22222], sales: [] }), { cars: [12345, 22222], sales: [] });
  assert.deepEqual(mhOnPageOf({ cars: [], sales: [1875] }), { cars: [], sales: [1875] });
  for (const odd of [null, 'x', {}, { cars: [], sales: [] }, { cars: [1] }, { cars: ['12345'], sales: [] }, { cars: [1.5], sales: [] }, { cars: [0], sales: [] }, { cars: [], sales: [-1] }, { cars: Array.from({ length: 601 }, (_, i) => i + 1), sales: [] }])
    assert.equal(mhOnPageOf(odd), null, JSON.stringify(odd)?.slice(0, 40));
});

test("what a page of the team's browser shows and nobody knows here is read at once: once for each, ten minutes apart", async () => {
  const pages: Record<string, string> = {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url></urlset>`,
    [`${B}/sitemap-vehicles-1.xml`]: '<urlset></urlset>',
    [`${B}/auctions/live/1874`]: salePage('Sat, 19 Dec 2026', 1),
    [`${B}/vehicles`]: lists(car(12345, '2026-12-19'), car(22222, null)),
  };
  const store = openStore(':memory:');
  const log: string[] = [];
  let asked: string[] = [];
  let shut = false;
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    if (shut) return new Response('no', { status: 403 });
    const page = pages[String(input)];
    return new Response(page ?? 'not found', { status: page === undefined ? 404 : 200 });
  }) as typeof fetch;
  const engine = createEngine(store, {}, (m) => log.push(m));
  /** What it answers at that time, how often it then read the lists, and which sales' pages. */
  const shows = async (time: string, cars: number[], sales: number[] = []) => {
    mock.timers.setTime(at(time));
    asked = [];
    const said = engine.marhabaSeen({ cars, sales });
    for (let n = -1; n !== asked.length; await new Promise((r) => setTimeout(r, 40))) n = asked.length;
    return [said, asked.filter((u) => u === `${B}/vehicles`).length, asked.filter((u) => /live\/\d+$/.test(u)).map((u) => Number(u.split('/').pop()))];
  };
  const none = { cars: [], sales: [] };
  try {
    assert.deepEqual(await shows('06:00', [12345]), [{ cars: [12345], sales: [], reading: true, readAt: null }, 1, [1874]], 'nothing was read yet');
    // Those of the lists are known, with a sale to come or without one.
    assert.deepEqual(await shows('06:15', [12345, 22222], [1874]), [{ ...none, reading: false, readAt: '2026-12-18T06:00:00.000Z' }, 0, []]);
    assert.deepEqual((await shows('06:16', [], [1870])).slice(0, 2), [{ ...none, reading: false, readAt: '2026-12-18T06:00:00.000Z' }, 0], 'over long ago');

    // A sale and its car, both just added.
    pages[`${B}/auctions/live/1875`] = salePage('Sun, 20 Dec 2026', 1);
    pages[`${B}/vehicles`] = lists(car(12345, '2026-12-19'), car(22222, null), car(23456, '2026-12-20'));
    const news = { cars: [23456], sales: [1875] };
    assert.deepEqual(await shows('06:20', [12345, 23456], [1874, 1875]), [{ ...news, reading: true, readAt: '2026-12-18T06:00:00.000Z' }, 1, [1874, 1875]]);
    assert.deepEqual(await shows('06:21', [12345, 23456], [1874, 1875]), [{ ...none, reading: false, readAt: '2026-12-18T06:20:00.000Z' }, 0, []]);
    assert.deepEqual(store.mhSales().map((s) => s.id), [1874, 1875]);
    assert.equal(store.mhCar(23456)?.saleId, 1875);

    // One its lists do not show: not sooner than ten minutes after the last reading, and once.
    assert.deepEqual((await shows('06:25', [44444])).slice(0, 2), [{ cars: [44444], sales: [], reading: false, readAt: '2026-12-18T06:20:00.000Z' }, 0]);
    assert.deepEqual((await shows('06:31', [44444])).slice(0, 2), [{ cars: [44444], sales: [], reading: true, readAt: '2026-12-18T06:20:00.000Z' }, 1]);
    assert.deepEqual((await shows('06:45', [44444])).slice(0, 2), [{ ...none, reading: false, readAt: '2026-12-18T06:31:00.000Z' }, 0], 'looked for in vain: nothing more comes of it');
    assert.deepEqual(log.filter((m) => m.includes('does not know')), [
      "marhaba: a page open in the team's browser shows 1 cars Raynlens does not know: Marhaba is read again",
      "marhaba: a page open in the team's browser shows 1 cars and sale 1875 Raynlens does not know: Marhaba is read again",
      "marhaba: a page open in the team's browser shows 1 cars Raynlens does not know: Marhaba is read again",
    ]);

    // Marhaba refuses the server: it waits, whatever is shown.
    shut = true;
    assert.equal((await shows('07:00', [55555]))[1], 0, 'refused at its first page');
    asked = [];
    assert.deepEqual((await shows('07:15', [66666])).slice(0, 2), [{ cars: [66666], sales: [], reading: false, readAt: '2026-12-18T06:31:00.000Z' }, 0]);
    assert.equal(asked.length, 0);

    // Then it reads what has waited by itself, that of the reading that failed too, whatever becomes of the page: once.
    shut = false;
    /** How often it reads the lists by its own clock at that time. */
    const around = async (time: string) => {
      mock.timers.setTime(at(time));
      asked = [];
      engine.marhabaAround();
      for (let n = -1; n !== asked.length; await new Promise((r) => setTimeout(r, 40))) n = asked.length;
      return asked.filter((u) => u === `${B}/vehicles`).length;
    };
    assert.equal(await around('07:25'), 0, 'refused half an hour ago at the most');
    assert.equal(await around('07:31'), 1);
    assert.equal(log.filter((m) => m.includes('does not know')).at(-1), "marhaba: a page open in the team's browser shows 2 cars Raynlens does not know: Marhaba is read again");
    assert.equal(await around('07:45'), 0);

    // A car that another reading has brought meanwhile is not looked for again.
    assert.deepEqual((await shows('07:46', [12346])).slice(0, 2), [{ cars: [12346], sales: [], reading: true, readAt: '2026-12-18T07:31:00.000Z' }, 1]);
    assert.deepEqual((await shows('07:50', [12347])).slice(0, 2), [{ cars: [12347], sales: [], reading: false, readAt: '2026-12-18T07:46:00.000Z' }, 0]);
    pages[`${B}/vehicles`] = lists(car(12345, '2026-12-19'), car(12347, '2026-12-19'));
    mock.timers.setTime(at('07:57'));
    await engine.pullMarhaba({ lists: true });
    assert.equal(await around('08:08'), 0);
  } finally {
    store.close();
  }
});

test('a sale to come that lacks half of its cars once the whole lists are read is said in the log', async () => {
  const pages: Record<string, string> = {
    [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap></sitemapindex>`,
    [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url><url><loc>${B}/auctions/live/1875</loc></url><url><loc>${B}/auctions/live/1870</loc></url></urlset>`,
    [`${B}/sitemap-vehicles-1.xml`]: '<urlset></urlset>',
    [`${B}/auctions/live/1874`]: salePage('Sat, 19 Dec 2026', 12),
    [`${B}/auctions/live/1875`]: salePage('Sun, 20 Dec 2026', 12),
    // Too few cars for a share of them to say anything.
    [`${B}/auctions/live/1870`]: salePage('Mon, 21 Dec 2026', 9),
    [`${B}/vehicles`]: lists(...Array.from({ length: 5 }, (_, i) => car(12341 + i, '2026-12-19')), ...Array.from({ length: 6 }, (_, i) => car(22222 + i, '2026-12-20'))),
  };
  const store = openStore(':memory:');
  const log: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const page = pages[String(input)];
    return new Response(page ?? 'not found', { status: page === undefined ? 404 : 200 });
  }) as typeof fetch;
  const engine = createEngine(store, {}, (m) => log.push(m));
  try {
    mock.timers.setTime(at('08:00'));
    await engine.pullMarhaba({ lists: true });
    assert.deepEqual(log.filter((m) => m.includes('WARNING')), ['marhaba: WARNING sale 1874 is announced with 12 cars, and 5 are known here']);
  } finally {
    store.close();
  }
});
