// What the extension makes of the server's answer for a page of Marhaba (prototype/src/extension/mh.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mhSaleIdOf, mhSiteOf } from '../../prototype/src/extension/mh.ts';

test('the answer for a page of Marhaba is taken as numbers and times, its sales the soonest first', () => {
  const said = {
    on: 18,
    sales: [{ id: 1875, at: '2026-12-20T13:00:00.000Z', cars: 12 }, { id: 1874, at: '2026-12-18T14:45:00.000Z', cars: 78, total: 80 }],
    news: { cars: 2, sales: 1 },
    reading: true,
    readAt: '2026-12-18T06:00:00.000Z',
  };
  assert.deepEqual(mhSiteOf(said, 24), {
    all: 24,
    on: 18,
    fresh: 2,
    sales: [{ at: Date.parse('2026-12-18T14:45:00.000Z'), cars: 78, total: 80 }, { at: Date.parse('2026-12-20T13:00:00.000Z'), cars: 12, total: 12 }],
    freshSales: 1,
    reading: true,
    readAt: Date.parse('2026-12-18T06:00:00.000Z'),
  });
  assert.deepEqual(mhSiteOf({ on: 0, sales: [{ at: 'soon' }], readAt: null }, 3), { all: 3, on: 0, fresh: 0, sales: [], freshSales: 0, reading: false, readAt: null });
  for (const odd of [null, 'x', {}, { on: 1 }, { sales: [] }, { on: -1, sales: [] }, { on: '3', sales: [] }]) assert.equal(mhSiteOf(odd, 3), null, JSON.stringify(odd));
});

test('a sale is known by the address of its page, in English or Arabic, not by that of its live room', () => {
  assert.equal(mhSaleIdOf('https://marhabaauctions.com/auctions/live/1875'), 1875);
  assert.equal(mhSaleIdOf('https://www.marhabaauctions.com/ar/auctions/live/1875/'), 1875);
  assert.equal(mhSaleIdOf('https://marhabaauctions.com/auctions/live/join'), null);
  assert.equal(mhSaleIdOf(`https://marhabaauctions.com/auctions/live/join/${'a1b2'.repeat(6)}`), null);
  assert.equal(mhSaleIdOf('https://example.com/auctions/live/1875'), null);
});
