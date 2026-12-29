// Every car of a sale whose page shows twelve at most, asked for part by part. All its cars are made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allCars, partQuery, SHOWN, type Part, type Shown, type Told } from '../src/mhparts.ts';

interface Car {
  id: number;
  run: number;
  car: Told;
}
const car = (n: number, year: number | null, body: string | null, make: string | null, model: string | null): Car => ({ id: 1000 + n, run: n, car: { year, body, make, model } });

/** A made-up sale's page: it counts the cars its filters let through, and shows the first twelve in the order they come up. It knows the names
 *  of its own cars alone, in capitals: it leaves another one aside, as if it were not asked. `odd`: those it shows in a way that cannot be read. */
function salePage(cars: Car[], { unknown = [], lost = () => false, odd = [], leave }: { unknown?: string[]; lost?: (p: Part) => boolean; odd?: number[]; leave?: { after: number; ids: number[] } } = {}) {
  const asked: string[] = [];
  const names = (k: 'body' | 'make' | 'model') => new Set(cars.flatMap((c) => (c.car[k] && !unknown.includes(c.car[k]!.toUpperCase()) ? [c.car[k]!.toUpperCase()] : [])));
  const known = { body: names('body'), make: names('make'), model: names('model') };
  const show = (p: Partial<Part>): Shown<Car> => {
    const those = cars.filter(
      ({ car: c }) =>
        (p.from === undefined || (c.year !== null && c.year >= p.from && c.year <= p.to!)) &&
        (['body', 'make', 'model'] as const).every((k) => !p[k] || !known[k].has(p[k]) || c[k]?.toUpperCase() === p[k]),
    );
    const shown = [...those].sort((a, b) => a.run - b.run).slice(0, SHOWN);
    return { total: those.length, rows: shown.length, cars: shown.filter((c) => !odd.includes(c.id)) };
  };
  const ask = (p: Part | null) => {
    asked.push(p ? partQuery(p) : '');
    // Some leave the sale once so many pages have been read.
    if (leave && asked.length === leave.after) cars = cars.filter((c) => !leave.ids.includes(c.id));
    return Promise.resolve(p && lost(p) ? null : show(p ?? {}));
  };
  return { first: show({}), ask, asked };
}
const ids = (cars: { id: number }[]) => cars.map((c) => c.id).sort((a, b) => a - b);
const told = (cars: Car[]) => cars.map((c) => ({ id: c.id, ...c.car }));

const BODIES = ['Sedan', 'SUV', 'Pickup', 'Coupe'];
const MAKES = ['Toyota', 'Nissan', 'Ford', 'Land Rover', 'Kia'];
/** A hundred and forty cars of twelve years, more of the years in the middle. */
const MANY = Array.from({ length: 140 }, (_, i) => {
  const make = MAKES[(i * 7) % 5]!;
  return car(i + 1, 2012 + ((i % 12) + (i % 5)) % 12, BODIES[(i * i) % 4]!, make, `${make} ${i % 3}`);
});

test('every car of a sale is found by parts its page shows whole, none asked for twice', async () => {
  const page = salePage(MANY);
  const got = await allCars(page.first, { here: told(MANY.slice(0, 110)), all: told(MANY.slice(0, 110)), year: 2026 }, page.ask);
  assert.deepEqual(ids(got.cars), ids(MANY));
  assert.equal(got.whole, true);
  assert.equal(got.pages, page.asked.length);
  assert.equal(new Set(page.asked).size, page.asked.length);
  // Twelve pages at least: some more.
  assert.ok(got.pages <= 40, `${got.pages} pages`);
  // The first car of the page is its own, with its run number.
  assert.equal(got.cars.find((c) => c.id === 1140)?.run, 140);

  // Nothing known of them before: all the same, on more pages.
  const blind = salePage(MANY);
  const all = await allCars(blind.first, { here: [], all: [], year: 2026 }, blind.ask);
  assert.deepEqual(ids(all.cars), ids(MANY));
  assert.ok(all.pages <= 60, `${all.pages} pages`);
});

test('cars of one year and one body are told apart by their make, then by their model', async () => {
  const twins = [...Array(30).keys()].map((i) => car(i + 1, 2020, 'SEDAN', 'TOYOTA', i % 2 ? 'CAMRY' : i % 4 ? 'COROLLA' : 'YARIS'));
  const others = [...Array(9).keys()].map((i) => car(i + 31, 2020, 'SEDAN', 'KIA', 'RIO'));
  const page = salePage([...twins, ...others]);
  const got = await allCars(page.first, { here: [], all: told([...twins, ...others]), year: 2026 }, page.ask);
  // Fifteen Camrys: the last three are out of reach.
  assert.equal(got.whole, false);
  assert.deepEqual(ids(got.cars), ids([...twins.filter((c) => c.car.model !== 'CAMRY' || c.run <= 24), ...others]));
  assert.ok(page.asked.includes('yearFrom=2020&yearTo=2020&bodyType=SEDAN&make=TOYOTA&model=CAMRY'));
  assert.deepEqual(got.lacks, ['yearFrom=2020&yearTo=2020: 36 of 39']);
  assert.ok(got.pages < 40, `${got.pages} pages`);
});

test('a name its page does not know, or a car without one, does not hide the others', async () => {
  // Fourteen of a year: some of a body the page leaves aside, one whose body is not said.
  const cars = [...Array(14).keys()].map((i) => car(i + 1, 2018, i === 13 ? null : i % 2 ? 'SUV' : 'Crew Cab', i % 3 ? 'FORD' : 'NISSAN', 'A'));
  const page = salePage(cars, { unknown: ['CREW CAB'] });
  const got = await allCars(page.first, { here: told(cars.slice(0, 5)), all: told(cars), year: 2026 }, page.ask);
  assert.deepEqual(ids(got.cars), ids(cars));
  assert.equal(got.whole, true);

  // One whose year is not said: all but that one.
  const odd = salePage([...cars.map((c) => ({ ...c, run: c.run + 1 })), car(40, null, 'SUV', 'FORD', 'A')]);
  const rest = await allCars(odd.first, { here: [], all: told(cars), year: 2026 }, odd.ask);
  assert.deepEqual([rest.cars.length, rest.whole], [14, false]);
});

test('cars that leave the sale while its page is read are not missed: the others are all there is', async () => {
  const known = { here: told(MANY), all: told(MANY), year: 2026 };
  const gone = MANY.slice(20, 29).map((c) => c.id);
  const page = salePage(MANY, { leave: { after: 1, ids: gone } });
  const got = await allCars(page.first, known, page.ask);
  assert.deepEqual([got.cars.length, got.whole], [131, true]);
  assert.equal(page.asked.filter((q) => q === '').length, 1, 'the page itself once more');
  // One whose year is not said is missed all the same, and is said to be.
  const odd = salePage([...MANY, car(200, null, 'SUV', 'FORD', 'A')], { leave: { after: 1, ids: gone } });
  assert.equal((await allCars(odd.first, known, odd.ask)).whole, false);
});

test('cars it shows in a way that cannot be read are not looked for without end: the others are all there is', async () => {
  const [known, odd] = [{ here: told(MANY), all: told(MANY), year: 2026 }, [1007, 1060]];
  const page = salePage(MANY, { odd });
  const got = await allCars(page.first, known, page.ask);
  assert.deepEqual(ids(got.cars), ids(MANY).filter((id) => !odd.includes(id)));
  assert.equal(got.whole, true);
  assert.ok(got.pages <= 50, `${got.pages} pages`);
  assert.ok(new Set(page.asked).size >= got.pages - 2, 'hardly any twice');
  // In a small one too.
  const few = salePage(MANY.slice(0, 9), { odd });
  const rest = await allCars(few.first, { here: [], all: [], year: 2026 }, few.ask);
  assert.deepEqual([rest.cars.length, rest.whole, rest.pages], [8, true, 0]);
});

test('a small sale is all on its first page; one that shows none of its cars is not asked for them', async () => {
  const few = salePage(MANY.slice(0, 12));
  assert.deepEqual(await allCars(few.first, { here: [], all: [], year: 2026 }, few.ask), { cars: few.first.cars, pages: 0, whole: true, lacks: [] });
  const room = await allCars({ total: 90, rows: 0, cars: [] }, { here: told(MANY), all: told(MANY), year: 2026 }, few.ask);
  assert.deepEqual([room.cars.length, room.pages, room.whole], [0, 0, false]);
  assert.deepEqual(few.asked, []);
  // One that counts five and shows two does not show them all, whatever it is asked.
  const two = { total: 5, rows: 2, cars: MANY.slice(0, 2) };
  assert.equal((await allCars(two, { here: [], all: [], year: 2026 }, () => Promise.resolve(two))).whole, false);
});

test('a page that does not come leaves its cars out; the reading stops at its limit, or when told to', async () => {
  const known = { here: told(MANY), all: told(MANY), year: 2026 };
  const page = salePage(MANY, { lost: (p) => p.from === 2015 });
  const got = await allCars(page.first, known, page.ask);
  assert.equal(got.whole, false);
  assert.ok(got.cars.length >= MANY.length - MANY.filter((c) => c.car.year === 2015).length);

  const short = salePage(MANY);
  assert.equal((await allCars(short.first, known, short.ask, { most: 5 })).pages, 5);
  const stopped = salePage(MANY);
  const some = await allCars(stopped.first, known, stopped.ask, { stopping: () => stopped.asked.length >= 3 });
  assert.deepEqual([some.pages, some.whole], [3, false]);
});
