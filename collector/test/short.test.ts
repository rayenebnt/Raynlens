import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromDetail, fromListItem } from '../src/normalize.ts';
import type { ResaleListing, ResaleSource } from '../src/resale.ts';
import { carsShort } from '../src/short.ts';
import { openStore } from '../src/store.ts';
import type { RawDetail, RawListItem } from '../src/types.ts';

const T1 = '2026-12-17T08:00:00.000Z';
const NOW = new Date('2026-12-17T09:00:00.000Z');

/** A made-up lot of Emirates Auction, and the page that says which car it is. */
interface Car {
  id: number;
  make: string;
  model: string;
  year: number;
  km: number | null;
  end: string;
  title?: string;
}
const item = ({ id, year, km, end, title }: Car): RawListItem => ({
  Id: id,
  Title: title ?? `${year} Example Car ${id}`,
  Year: year,
  Odometer: km,
  Tags: [{ TagName: 'GCC specs' }],
  CurrentPriceStr: '10,000',
  Bids: 1,
  EndDate: end,
  MinIncrement: 100,
});
function storeWith(...cars: Car[]) {
  const store = openStore(':memory:');
  store.applyList(cars.map((c) => ({ core: fromListItem(item(c)), raw: item(c) })), T1);
  for (const { id, make, model } of cars) {
    const page: RawDetail = { Data: { Id: id, Sections: [{ ViewTypeId: 2, OptionGroups: [{ Title: 'Make', Value: make }, { Title: 'Model', Value: model }] }] } };
    store.saveDetail(id, fromDetail(page), page, T1);
  }
  return store;
}

const ad = (source: ResaleSource, id: string, make: string, model: string, year: number, km: number, price: number): ResaleListing => ({
  source, id, make, model, year, variant: null, fuel: null, km, price, priceBefore: null, specs: null, city: 'Dubai', siteStatus: null,
  url: `https://example.com/${id}`, image: null, ...(source === 'okcom' ? { posted: '2026-06-01T00:00:00.000Z' } : {}),
});
const put = (store: ReturnType<typeof openStore>, ...ads: ResaleListing[]) => {
  for (const l of ads) store.applyResale(l.source, [{ listing: l, raw: null }], T1, 1, false);
};

const KNOWN = new Set(['NISSAN|PATROL', 'KIA|RIO', 'FORD|FOCUS', 'TOYOTA|HILUX']);
const patrol = (id: number, over: Partial<Car> = {}): Car => ({ id, make: 'Nissan', model: 'Patrol', year: 2012, km: 180_000, end: '2026-12-20T18:00:00', ...over });

test('the cars that lack cars for sale, the soonest sold first', () => {
  const store = storeWith(
    patrol(1, { end: '2026-12-22T18:00:00' }),
    patrol(2, { make: 'Kia', model: 'Rio', year: 2015, end: '2026-12-19T18:00:00' }),
    // No ad of a Granta anywhere; a car sold for parts has no resale value; a Focus has enough cars for sale.
    patrol(3, { make: 'Lada', model: 'Granta' }),
    patrol(4, { title: '2012 Nissan Patrol (scrap)' }),
    patrol(5, { make: 'Ford', model: 'Focus', year: 2016 }),
  );
  put(store, ...[1, 2, 3].map((n) => ad('cars24', `f${n}`, 'FORD', 'FOCUS', 2016, 170_000 + n * 1_000, 20_000)));
  assert.deepEqual(carsShort(store, KNOWN, NOW), [
    { key: 'KIA|RIO', year: 2015 },
    { key: 'NISSAN|PATROL', year: 2012 },
  ]);
  store.close();
});

test('a forecast on one price, on another engine, on prices far apart, or on cars far in age, is short too', () => {
  const short = (...ads: ResaleListing[]) => {
    const store = storeWith(patrol(1));
    put(store, ...ads);
    const cars = carsShort(store, KNOWN, NOW);
    store.close();
    return cars.length === 1;
  };
  const p = (id: string, year: number, price = 60_000, km = 100_000) => ad('carswitch', id, 'NISSAN', 'PATROL', year, km, price);
  assert.equal(short(), true);
  assert.equal(short(p('a', 2013)), true, 'one car');
  assert.equal(short(p('a', 2013), p('b', 2013, 64_000)), false);
  assert.equal(short(p('a', 2013, 30_000), p('b', 2013, 90_000)), true, 'the lower of two prices');
  assert.equal(short(p('a', 2015), p('b', 2016)), false, 'three years');
  assert.equal(short(p('a', 2016), p('b', 2016, 64_000)), true, 'four years');
});

test('the republished ads held already do not count: all those worth reading for the car are read', () => {
  const store = storeWith(patrol(1));
  put(store, ...[1, 2, 3, 4].map((n) => ad('okcom', `o${n}`, 'NISSAN', 'PATROL', 2012, 180_000, 50_000)));
  assert.deepEqual(carsShort(store, KNOWN, NOW), [{ key: 'NISSAN|PATROL', year: 2012 }]);
  store.close();
});

test('a car named after another writing is looked for under the name the ads know', () => {
  const store = storeWith(patrol(1, { make: 'Nissan', model: 'Rogue', year: 2016 }), patrol(2, { make: 'Nissan', model: 'Rogue', year: 2010 }));
  assert.deepEqual(carsShort(store, new Set(['NISSAN|XTRAIL']), NOW), [{ key: 'NISSAN|XTRAIL', year: 2016 }], 'a Rogue is an X-Trail from 2014 on');
  store.close();
});
