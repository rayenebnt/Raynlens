// When Marhaba's lists are read around a sale in the hall, by the collector's own clock.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
// Set before anything is asked: the gap between two requests is counted on this clock too.
const at = (time: string) => Date.parse(`2026-12-18T${time}:00.000Z`);
mock.timers.enable({ apis: ['Date'], now: at('10:00') });
const { createEngine } = await import('../src/engine.ts');
const { openStore } = await import('../src/store.ts');

const B = 'https://marhabaauctions.com';
const data = (text: string) => `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>`;
/** A made-up site: one sale, from 18:45 to 02:00 in Dubai, and one car in it, which the lists alone show. */
const PAGES: Record<string, string> = {
  [`${B}/sitemap.xml`]: `<sitemapindex><sitemap><loc>${B}/sitemap-auctions.xml</loc></sitemap><sitemap><loc>${B}/sitemap-vehicles-1.xml</loc></sitemap></sitemapindex>`,
  [`${B}/sitemap-auctions.xml`]: `<urlset><url><loc>${B}/auctions/live/1874</loc></url></urlset>`,
  [`${B}/sitemap-vehicles-1.xml`]: '<urlset></urlset>',
  [`${B}/auctions/live/1874`]: `<html><body><span>Fri, 18 Dec 2026</span><span>06:45 PM - 02:00 AM (UAE)</span>${data('6:["$","div",null,{"totalCount":1,"initialData":[]}]')}</body></html>`,
  [`${B}/vehicles`]: `<html><body>${data('5:["$","div",null,{"vehicles":[{"_id":"a","permalink":"2016-nissan-rogue-12345","auction_date":"2026-12-18","year":2016,"make_title":"NISSAN","model_title":"ROGUE"}]}]')}</body></html>`,
};

test('the lists are read just before a sale, as it runs, and when its room shows a car nobody knows: once for each, ten minutes apart', async () => {
  const store = openStore(':memory:');
  const asked: string[] = [];
  let open = true;
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked.push(String(input));
    const page = PAGES[String(input)];
    return open ? new Response(page ?? 'not found', { status: page ? 200 : 404 }) : new Response('no', { status: 403 });
  }) as typeof fetch;
  let told = 0;
  const engine = createEngine(store, { marhaba: () => void (told += 1) }, () => undefined);
  /** How many times the lists were read so far, once what is asked for at a moment is done. */
  const read = async (time: string, what: () => unknown) => {
    mock.timers.setTime(at(time));
    what();
    for (let n = -1; n !== asked.length; await new Promise((r) => setTimeout(r, 40))) n = asked.length;
    return asked.filter((u) => u === `${B}/vehicles`).length;
  };
  try {
    assert.equal(await read('10:00', () => engine.pullMarhaba()), 1);
    assert.equal(told, 3, 'told as the sale is new, once the lists have put their car in it, and at the end');
    assert.equal(await read('14:15', engine.marhabaAround), 1);
    assert.equal(await read('14:21', engine.marhabaAround), 2, 'just before the sale');
    assert.equal(await read('14:40', engine.marhabaAround), 2);
    assert.equal(await read('14:46', engine.marhabaAround), 3, 'as it runs');
    // The room shows a car nobody knows.
    assert.equal(await read('14:55', () => engine.marhabaLists([99999])), 3, 'too soon');
    assert.equal(await read('14:57', () => engine.marhabaLists([99999])), 4);
    assert.equal(await read('15:08', () => engine.marhabaLists([99999])), 4, 'asked for already');
    assert.equal(await read('15:09', () => engine.marhabaLists([99999, 88888])), 5);
    assert.equal(await read('15:30', engine.marhabaAround), 5, 'read less than twenty-five minutes ago');
    assert.equal(await read('15:35', engine.marhabaAround), 6);
    open = false;
    const before = asked.length;
    await read('16:05', engine.marhabaAround);
    assert.equal(asked.length, before + 1, 'refused: it stops there');
    await read('16:20', () => engine.marhabaLists([77777]));
    await read('16:30', engine.marhabaAround);
    assert.equal(asked.length, before + 1, 'and nothing is asked for half an hour');
  } finally {
    store.close();
  }
});
