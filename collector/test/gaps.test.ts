// How much less the imported cars are asked for: measured on the ads (compare.ts gapsOf), kept from one reading to the next (forsale.ts).
// Every car and every price here is made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bring, gapsOf, importedLess, indexListings, resaleValue } from '../src/compare.ts';
import type { LotToValue } from '../src/compare.ts';
import { carsForSale } from '../src/forsale.ts';
import type { ResaleListing } from '../src/resale.ts';
import { openStore } from '../src/store.ts';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const MAKES = ['TOYOTA', 'KIA', 'BMW', 'FORD'];

const ad = (id: string, make: string, year: number, km: number, price: number, specs: ResaleListing['specs'] = 'gcc'): ResaleListing => ({
  source: 'dubizzle', id, make, model: 'EXAMPLE', year, variant: null, fuel: null, km, price: Math.round(price), priceBefore: null, specs, city: null,
  siteStatus: null, url: `https://example.com/${id}`, image: null, seenAt: '2026-12-20T08:00:00.000Z',
});

/**
 * A made-up market: of each make, one model of every year from 2007 to 2026, three of them made for the Gulf and three imported. A new
 * one made for the Gulf asks 200,000, and an imported one less by `gap` for its age, in all but the American makes, where it is
 * `us` times as much.
 */
const market = (gap: (age: number) => number, us = 1) =>
  MAKES.flatMap((make) =>
    Array.from({ length: 20 }, (_, age) => age).flatMap((age) =>
      [0, 1, 2].flatMap((n) => {
        const at = { year: 2026 - age, km: 100_000 + n * 1_000 };
        const price = bring(`${make}|EXAMPLE`, 200_000, { year: 2026, km: 100_000 }, at);
        const id = `${make}-${age}-${n}`;
        return [
          ad(id, make, at.year, at.km, price),
          ad(`${id}-i`, make, at.year, at.km + 500, bring(`${make}|EXAMPLE`, price, at, { ...at, km: at.km + 500 }) * (1 - gap(age) * (make === 'FORD' ? us : 1)), 'imported'),
        ];
      }),
    ),
  );
/** Closes with age, nothing left at fifteen years. */
const closing = (age: number) => Math.max(0, 0.3 - 0.02 * age);

const lot = (over: Partial<LotToValue> = {}): LotToValue => ({
  make: 'Kia', model: 'Example', year: 2024, km: 101_000, specs: 'gcc', title: '2024 Kia Example', flags: [], notes: [], defects: [], ...over,
});
const less = (gaps: ReturnType<typeof gapsOf>, make: string, ...years: number[]) => years.map((year) => importedLess(gaps, `${make}|EXAMPLE`, year));

test('the gap of the imported cars is read on the ads: the widest for a new car, none left for an old one', () => {
  const gaps = gapsOf(indexListings(market(closing), null, NOW), NOW);
  assert.deepEqual(less(gaps, 'KIA', 2026, 2024, 2021, 2016, 2011, 2005), [30, 26, 20, 10, 0, 0]);
  assert.deepEqual(less(gaps, 'KIA', 2027), [30], "next year's model is as new as a car can be");
  assert.deepEqual(less(gaps, 'FORD', 2026, 2011), [30, 0], 'the same for every make, when their ads say so');
  // The makes whose imported cars lose more have a gap of their own, nearly as wide as their ads say: theirs are few.
  const wider = gapsOf(indexListings(market(closing, 1.3), null, NOW), NOW);
  const [ford = 0, kia = 0] = MAKES.filter((m) => m === 'FORD' || m === 'KIA').reverse().map((m) => less(wider, m, 2026)[0]);
  assert.equal(kia, 30);
  assert.ok(ford > 33 && ford <= 39, `${ford}, on the way to 39`);
  assert.deepEqual(less(wider, 'FORD', 2011), [0], 'and it closes as they do');
});

test('a value counts with the gap of the age, for the car itself and for the imported cars beside it', () => {
  const index = indexListings(market(closing), null, NOW);
  index.gaps = gapsOf(index, NOW);
  const of = (over: Partial<LotToValue>) => resaleValue(lot(over), index, NOW);
  for (const [year, share] of [[2024, 26], [2016, 10], [2010, 0]] as const) {
    const [gcc, imported] = [of({ year }), of({ year, specs: 'imported' })];
    assert.ok(gcc.comps.some((c) => c.imported) && gcc.comps.some((c) => !c.imported));
    assert.deepEqual([gcc.less, imported.less], [share, share]);
    assert.ok(Math.abs(imported.value! / gcc.value! - (1 - share / 100)) < 0.02, `${year}: ${imported.value} beside ${gcc.value}`);
    // Brought to a car made for the Gulf, the imported ads ask what the others do.
    const [theirs, ours] = [true, false].map((is) => gcc.comps.filter((c) => c.year === year && !!c.imported === is).map((c) => c.adjusted));
    assert.ok(Math.abs(Math.min(...theirs!) / Math.min(...ours!) - 1) < 0.02);
  }
  // A forecast counts with it too; a car with nothing to compare with says nothing of it.
  const alone = indexListings([ad('a', 'KIA', 2021, 60_000, 90_000), ad('b', 'KIA', 2020, 160_000, 70_000)], null, NOW);
  alone.gaps = index.gaps;
  const [gcc, imported] = [resaleValue(lot(), alone, NOW), resaleValue(lot({ specs: 'imported' }), alone, NOW)];
  assert.deepEqual([gcc.notes, imported.notes, imported.less], [['closest'], ['closest', 'imported'], 26]);
  assert.ok(Math.abs(imported.value! / gcc.value! - 0.74) < 0.01);
  assert.equal(resaleValue(lot({ model: 'Other' }), alone, NOW).less, undefined);
});

test('too few ads tell nothing: 15 % at every age, or the measure held before', () => {
  const few = market(closing).filter((l) => l.make === 'KIA');
  assert.equal(gapsOf(indexListings(few, null, NOW), NOW), null);
  assert.deepEqual(less(null, 'KIA', 2026, 2010), [15, 15]);
  assert.equal(resaleValue(lot({ specs: 'imported' }), indexListings(few, null, NOW), NOW).less, 15);
  const held = gapsOf(indexListings(market(closing), null, NOW), NOW);
  assert.equal(gapsOf(indexListings(few, null, NOW), NOW, held), held);
  // Nor do imported ads that stand alone, or beside a single one made for the Gulf: here, one for three years of a model.
  const single = market(closing).filter((l) => l.specs === 'imported' || (l.id.endsWith('-0') && (2026 - l.year!) % 3 === 0));
  assert.equal(gapsOf(indexListings(single, null, NOW), NOW), null);
  assert.equal(gapsOf(indexListings(single.filter((l) => l.specs === 'imported'), null, NOW), NOW), null);
});

test('the measure held stays while it is about as good, so that no value moves with every ad; a market that changed gives another one', () => {
  const held = gapsOf(indexListings(market(closing), null, NOW), NOW)!;
  // Prices are never that regular: each of these ads asks up to a fifth more or less than its car is worth.
  const rough = (gap: (age: number) => number, turn: number) => market(gap).map((l, i) => ({ ...l, price: Math.round(l.price! * (1 + (((i * 37 + turn * 11) % 41) - 20) / 100)) }));
  const first = gapsOf(indexListings(rough(closing, 0), null, NOW), NOW, held)!;
  for (const turn of [1, 2, 3, 4]) {
    const ads = [...rough(closing, 0).slice(turn * 5), ...rough(closing, turn).slice(0, turn * 5)];
    assert.equal(gapsOf(indexListings(ads, null, NOW), NOW, first), first, `reading ${turn}`);
  }
  const changed = gapsOf(indexListings(rough((age) => closing(age) / 3, 0), null, NOW), NOW, first)!;
  assert.notEqual(changed, first);
  assert.ok(less(changed, 'KIA', 2026)[0]! < 16);
  // A year later, the cars are a year older: the gap that closes with their age goes on closing once the ads say so.
  assert.deepEqual([held.from, less(held, 'KIA', 2021)], [2026, [20]]);
});

test('the store keeps it from one reading of the ads to the next, and from one start to the next', () => {
  const store = openStore(':memory:');
  const take = (...ads: ResaleListing[]) => store.applyResale('dubizzle', ads.map((listing) => ({ listing, raw: null })), '2026-12-20T08:00:00.000Z', 1, false);
  const [first, ...others] = market(closing);
  take(first!);
  assert.equal(carsForSale(store, NOW).gaps, null, 'too few ads');
  assert.equal(store.meta('imported_gaps'), null);
  take(...others);
  const { gaps } = carsForSale(store, NOW);
  assert.deepEqual(less(gaps, 'KIA', 2026, 2016), [30, 10]);
  assert.deepEqual(JSON.parse(store.meta('imported_gaps') ?? 'null'), gaps);
  // Six months later, none of these ads counts any more: what they told of the imported cars still does.
  assert.deepEqual(carsForSale(store, new Date('2027-08-01T00:00:00Z')).gaps, gaps);
  store.close();
});
