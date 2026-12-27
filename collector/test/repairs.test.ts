import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRICES } from '../src/repair-prices.ts';
import type { RepairOp } from '../src/repair-prices.ts';
import { classOf, damageRepairs, OTHERS, repairsOf, typicalOf, typicalRepairs, TYPICAL_MIN } from '../src/repairs.ts';
import type { RepairSample } from '../src/repairs.ts';
import type { Report } from '../src/report.ts';

const report = (items: [section: string, item: string, remark: string][], inspectedAt = '2026-12-11'): Report => ({
  inspectedAt,
  items: items.map(([section, item, remark], i) => ({ code: `0${i}.A`, section, item, remark })),
});
const SUNNY = { make: 'Nissan', model: 'Sunny', body: 'Sedan' };
const round50 = (n: number) => Math.round(n / 50) * 50;
const mid = (op: RepairOp, qty = 1) => round50(((PRICES[op].A[0] + PRICES[op].A[1]) / 2) * qty);

test('every repair has a price for each class, low to high, with its sources', () => {
  for (const [op, p] of Object.entries(PRICES)) {
    for (const c of ['A', 'B', 'C', 'D'] as const) {
      const [lo, hi] = p[c];
      assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo >= 0 && lo <= hi, `${op} ${c}: ${lo}-${hi}`);
    }
    // Only the repairs priced by their cause have no price and no source.
    if (op === 'warning' || op === 'electrical') assert.deepEqual([p.A, p.sources.length], [[0, 0], 0], op);
    else assert.ok(p.sources.length > 0 && p.sources.every((s) => s.url.startsWith('https://') && s.quote.length > 0), op);
  }
});

test('the class of a car', () => {
  assert.equal(classOf({ make: 'BMW', model: 'X5', body: 'SUV' }), 'D');
  assert.equal(classOf({ make: 'Toyota', model: 'Land Cruiser', body: 'SUV' }), 'C');
  assert.equal(classOf({ make: 'Toyota', model: 'Hiace', body: 'Pick-up' }), 'C');
  assert.equal(classOf(SUNNY), 'A');
  assert.equal(classOf({ make: 'Toyota', model: 'Camry', body: 'Sedan' }), 'B');
});

test('tyres five years old or more are replaced, two per axle unless one side is named', () => {
  const r = repairsOf(
    report([
      ['Tires and Rims Condition', 'Front Tyre', 'BOTH SIDE 2021'],
      ['Tires and Rims Condition', 'Rear Tyre', 'LEFT SIDE 2020, RIGHT SIDE 2023'],
      ['Tires and Rims Condition', 'Spare Tire &Tools', 'MISSING'],
    ]),
    SUNNY,
  );
  // 2021 is five years before the inspection: replaced. The spare tyre is not counted.
  assert.deepEqual(
    r.lines.map((l) => [l.op, l.kind, l.qty]),
    [['tyre', 'fix', [3, 3]]],
  );
  assert.equal(r.lines[0]?.cost, mid('tyre', 3));
  assert.equal(repairsOf(report([['Tires and Rims Condition', 'Front Tyre', 'BOTH SIDE 2023']]), SUNNY).lines.length, 0);
  assert.deepEqual(repairsOf(report([['Tires and Rims Condition', 'Rear Tyre', 'LEFT SIDE 2019 & RIGHT SIDE 2020']]), SUNNY).lines[0]?.qty, [2, 2]);
  // The dry cracks of a younger tyre are age; cracks are not.
  const dry = repairsOf(report([['Tires and Rims Condition', 'Front Tyre', '2024 DRY CRACK']]), SUNNY);
  assert.deepEqual([dry.lines.length, dry.noted[0]?.why], [0, 'wear']);
  assert.equal(repairsOf(report([['Tires and Rims Condition', 'Front Tyre', 'BOTH SIDE 2024 CRACKED']]), SUNNY).lines[0]?.qty[0], 2);
});

test('bushes and links by the pair, joints by the side', () => {
  const r = repairsOf(
    report([
      ['Suspension', 'Arms', 'BOTH SIDE ARM BUSH TORN'],
      ['Suspension', 'Ball Joints', 'BOTH SIDE BOOT TORN'],
      ['Suspension', 'Stabilizer', 'FRONT & REAR LINK BOOT TORN'],
      ['Suspension', 'Tie Rod', 'DRY CRACK'],
      ['Suspension', 'Shock Absorbers', 'FRONT & REAR OIL LEAK'],
    ]),
    SUNNY,
  );
  const qty = Object.fromEntries(r.lines.map((l) => [l.op, l.qty]));
  assert.deepEqual(qty, { arm_bushes: [1, 1], ball_joint: [2, 2], link_rods: [2, 2], shocks: [2, 2] });
  // Dry cracks are age: shown, not counted.
  assert.deepEqual(
    r.noted.map((n) => [n.item, n.why]),
    [['Tie Rod', 'wear']],
  );
});

test('what was not checked counts a diagnosis, and its worst case only in the high end', () => {
  const r = repairsOf(
    report([
      ['Engine', 'Engine Visual', 'ENGINE NOT START'],
      ['Transmission', 'Gear Box Visual', 'NOT CHECKED, OIL LEAK'],
      ['A/C', 'AC Cooling', 'NOT CHECKED'],
    ]),
    SUNNY,
  );
  assert.deepEqual(r.risks, ['no_start']);
  const engine = r.lines.find((l) => l.op === 'engine');
  assert.deepEqual([engine?.kind, engine?.low, engine?.cost, engine?.high], ['check', 0, 0, round50(PRICES.engine.A[1])]);
  const diagnosis = r.lines.filter((l) => l.op === 'diagnosis');
  assert.equal(diagnosis.length, 1);
  assert.equal(diagnosis[0]?.cost, mid('diagnosis'));
  // The gearbox leak is a repair; the gearbox itself is a check.
  assert.deepEqual(
    r.lines.filter((l) => l.op.startsWith('gearbox')).map((l) => [l.op, l.kind]),
    [
      ['gearbox_leak', 'fix'],
      ['gearbox', 'check'],
    ],
  );
  // A gearbox not checked may need another one: its worst case is a used gearbox, fitted.
  assert.equal(r.lines.find((l) => l.op === 'gearbox')?.high, round50(PRICES.gearbox.worst!.A));
  // Counted: the repairs and the diagnosis, never a worst case.
  assert.equal(r.cost, mid('gearbox_leak') + mid('diagnosis'));
  assert.ok(r.high > r.cost);
});

test('a leaking caliper is replaced; brakes that do not work are checked, up to the ABS unit', () => {
  const r = repairsOf(
    report([
      ['Brakes', 'Caliber Brake', 'REAR LEFT SIDE FLUID LEAKING.'],
      ['Brakes', 'Brake Pedal', 'NOT WORKING'],
    ]),
    SUNNY,
  );
  const caliper = r.lines.find((l) => l.op === 'caliper');
  assert.deepEqual([caliper?.kind, caliper?.qty, caliper?.cost], ['fix', [1, 1], mid('caliper')]);
  const brakes = r.lines.find((l) => l.op === 'brakes');
  assert.deepEqual([brakes?.kind, brakes?.cost, brakes?.high], ['check', 0, round50(PRICES.brakes.A[1])]);
  assert.equal(r.cost, mid('caliper') + mid('diagnosis'));
});

test('a check the report also asks to repair is counted once, as a repair', () => {
  const r = repairsOf(
    report([
      ['A/C', 'AC Cooling', 'NOT COOLING'],
      ['A/C', 'AC Function', 'NOT CHECKED'],
    ]),
    SUNNY,
  );
  assert.deepEqual(
    r.lines.map((l) => [l.op, l.kind]),
    [['ac', 'fix']],
  );
});

test('the repairs the technical inspection asks for are counted, the others priced and told apart', () => {
  const r = repairsOf(
    report([
      ['Exterior', 'Paint', 'FADED'],
      ['Exterior', 'Bumpers', 'FRONT BUMPER MISSING'],
      ['A/C', 'AC Cooling', 'NOT COOLING'],
      ['Interior', 'Seats', 'DRIVER SEAT TORN'],
      ['Tyres', 'Front Tyre', 'EXPIRED'],
      ['Suspension', 'Shock Absorbers', 'FRONT OIL LEAK'],
    ]),
    SUNNY,
  );
  // Those counted come first; in each group, the dearest first.
  assert.deepEqual(r.lines.map((l) => [l.op, l.other ?? false]), [
    ['bumper_new', false],
    ['shocks', false],
    ['tyre', false],
    ['ac', true],
    ['faded_paint', true],
    ['seat', true],
  ]);
  assert.equal(r.cost, mid('bumper_new') + mid('shocks') + mid('tyre', 2));
  assert.equal(r.other?.cost, mid('ac') + mid('faded_paint') + mid('seat'));
  const range = (ops: RepairOp[], i: 0 | 1) => ops.reduce((s, op) => s + round50(PRICES[op].A[i]), 0);
  assert.deepEqual([r.other?.low, r.other?.high], [range(['ac', 'faded_paint', 'seat'], 0), range(['ac', 'faded_paint', 'seat'], 1)]);

  // Nothing but the others: nothing is counted. Nothing of them: none is told.
  const paint = repairsOf(report([['Exterior', 'Paint', 'FADED']]), SUNNY);
  assert.deepEqual([paint.cost, paint.low, paint.high, paint.other?.cost], [0, 0, 0, mid('faded_paint')]);
  assert.equal('other' in repairsOf(report([['Tyres', 'Front Tyre', 'EXPIRED']]), SUNNY), false);

  // What keeps a car from driving through the lanes is counted, and all that has to do with stopping and steering.
  for (const op of ['tyre', 'brakes', 'caliper', 'steering_rack', 'tie_rod_ends', 'headlight', 'windshield', 'engine', 'gearbox', 'bumper_new'] as const)
    assert.equal(OTHERS.has(op), false, op);
});

test('one diagnosis: counted as soon as one of the points to check is, else among the others', () => {
  const alone = repairsOf(report([['A/C', 'AC Cooling', 'NOT CHECKED']]), SUNNY);
  assert.deepEqual(alone.lines.map((l) => [l.op, l.kind, l.other]), [
    ['diagnosis', 'fix', true],
    ['ac', 'check', true],
  ]);
  assert.deepEqual([alone.cost, alone.other?.cost], [0, mid('diagnosis')]);
  const both = repairsOf(
    report([
      ['A/C', 'AC Cooling', 'NOT CHECKED'],
      ['Transmission', 'Gear Box Visual', 'NOT CHECKED'],
    ]),
    SUNNY,
  );
  assert.deepEqual(both.lines.map((l) => [l.op, l.kind, l.other]), [
    ['diagnosis', 'fix', undefined],
    ['gearbox', 'check', undefined],
    ['ac', 'check', true],
  ]);
  assert.deepEqual([both.cost, both.other?.cost], [mid('diagnosis'), 0]);
  assert.equal(both.other?.high, round50(PRICES.ac.A[1]), 'its worst case stays with the others');
});

test('a bent, cracked or holed chassis is a risk, with no price; repaired, dented or rusty, it is history', () => {
  const of = (remark: string, item = 'Chassis') => {
    const r = repairsOf(report([['Chassis Condition', item, remark]]), SUNNY);
    return [r.risks, r.noted.map((n) => n.why), r.cost];
  };
  const bad = [['chassis'], ['unpriced'], 0];
  assert.deepEqual(of('FRONT LEFT SIDE END BEND'), bad);
  assert.deepEqual(of('REPAIRED , DENT , KINK'), bad);
  assert.deepEqual(of('PORTION RUSTY HOLE'), bad);
  assert.deepEqual(of('CRACKED', 'Chassis Extension'), bad);
  assert.deepEqual(of('FRONT BENT', 'Suspension Subframe'), bad);
  // Straightened already, marked, or only a part that hangs on it.
  assert.deepEqual(of('FRONT BOTH SIDE REPAIRED'), [[], ['past'], 0]);
  assert.deepEqual(of('PORTION DENT GETTING RUSTY'), [[], ['wear'], 0]);
  assert.deepEqual(of('REAR LEFT SIDE BRACKET BEND , RUSTY'), [[], ['wear'], 0]);
  assert.deepEqual(of('FRONT SLIGHTLY BEND'), [[], ['wear'], 0]);
  assert.deepEqual(of('VISIBLE AREA / OK'), [[], [], 0]);
  // Tasjeel says it in a sentence of its remarks; the chassis number is not the chassis.
  const words = (remark: string) => repairsOf(report([['Remarks', 'Others', remark]]), SUNNY);
  assert.deepEqual(words('THE SEAT IS DIRTY. THE CHASSIS IS BENT AT THE FRONT.').noted.map((n) => n.why), ['unpriced']);
  assert.deepEqual(words('THE FRONT BUMPER IS CRACKED. THE CHASSIS HAS A HOLE.').risks, ['chassis']);
  assert.deepEqual(words('THE CHASSIS NUMBER IS DAMAGED').risks, []);
});

test('signs of a flood and a missing engine are risks, not prices', () => {
  const r = repairsOf(
    report([
      ['Interior', 'Other', 'SIGN OF FLOODED'],
      ['Engine', 'Engine Visual', 'ENGINE MISSING'],
    ]),
    SUNNY,
  );
  assert.deepEqual(r.risks.sort(), ['flood', 'no_engine']);
  assert.equal(r.cost, 0);
});

test('lots without a report get the median of inspected cars like them', () => {
  const samples: RepairSample[] = [];
  // Class A, 10 to 14 years old: 1 000 to 2 400.
  for (let i = 0; i < TYPICAL_MIN; i++) samples.push({ cls: 'A', age: 12, cost: 1000 + i * 127 });
  // Class A, newer: too few for a band of their own.
  for (let i = 0; i < 3; i++) samples.push({ cls: 'A', age: 2, cost: 300 });
  const typical = typicalRepairs(samples);
  const old = typicalOf(typical, { ...SUNNY, year: 2014 }, 2026);
  assert.equal(old?.basis, 'typical');
  assert.equal(old?.of, TYPICAL_MIN);
  assert.equal(old?.cost, round50(1000 + 5.5 * 127));
  // The new car falls back to every class A car.
  const recent = typicalOf(typical, { ...SUNNY, year: 2024 }, 2026);
  assert.equal(recent?.of, TYPICAL_MIN + 3);
  // Too few cars of class D anywhere: every inspected car.
  assert.equal(typicalOf(typical, { make: 'BMW', model: 'X5', body: 'SUV', year: 2014 }, 2026)?.of, TYPICAL_MIN + 3);
  assert.equal(typicalRepairs([])('A', 3), null);
});

test('lots without a report: the middle of what is counted, and that of the others', () => {
  // 3 000 to 4 100 counted; nothing else on the first three cars, then 900 to 1 700.
  const samples: RepairSample[] = Array.from({ length: TYPICAL_MIN }, (_, i) => ({ cls: 'A' as const, age: 12, cost: 3000 + i * 100, other: i < 3 ? 0 : 600 + i * 100 }));
  const r = typicalOf(typicalRepairs(samples), { ...SUNNY, year: 2014 }, 2026);
  assert.deepEqual([r?.cost, r?.low, r?.high], [3550, 3300, 3850]);
  assert.deepEqual(r?.other, { cost: 1150, low: 700, high: 1450 });
  const none = typicalOf(typicalRepairs(samples.map(({ other: _, ...s }) => s)), { ...SUNNY, year: 2014 }, 2026);
  assert.equal(none && 'other' in none, false);
});

test('lots without a report: what inspected cars like them needed most often', () => {
  // Twelve cars: tyres on nine, a bumper on six, a gearbox on two only, an oil leak on four.
  const samples: RepairSample[] = Array.from({ length: TYPICAL_MIN }, (_, i) => ({
    cls: 'A' as const,
    age: 12,
    cost: 5000,
    fixes: [
      ...(i < 9 ? [{ op: 'tyre' as const, cost: i < 8 ? 1350 : 2700 }] : []),
      ...(i < 6 ? [{ op: 'bumper' as const, cost: 900 }] : []),
      ...(i < 2 ? [{ op: 'gearbox' as const, cost: 3100 }] : []),
      ...(i < 4 ? [{ op: 'oil_leak' as const, cost: 900 }] : []),
    ],
  }));
  const r = typicalOf(typicalRepairs(samples), { ...SUNNY, year: 2014 }, 2026);
  assert.deepEqual(r?.usual, [
    { op: 'tyre', share: 0.75, cost: 1350 },
    { op: 'oil_leak', share: 0.33, cost: 900 },
    { op: 'bumper', share: 0.5, cost: 900, other: true },
  ]);
  assert.deepEqual(r?.lines, [], 'they are not its own repairs');
  // Nothing known of what each car needed: the figure alone.
  const bare = typicalOf(typicalRepairs(samples.map(({ fixes: _, ...s }) => s)), { ...SUNNY, year: 2014 }, 2026);
  assert.equal(bare?.cost, 5000);
  assert.equal(bare && 'usual' in bare, false);
});

test('declared damage: each place a phrase names counts, both sides take two panels, heavy damage has no price', () => {
  const car = { make: 'Nissan', model: 'Rogue', body: 'SUV' };
  const qty = (damage: string[]) => Object.fromEntries(damageRepairs(damage, ['RUN & DRIVE'], car).repairs.lines.map((l) => [l.op, l.qty]));
  // Front and rear: both bumpers, the lights at both ends.
  const both = qty(['FRONT & REAR']);
  assert.deepEqual(both.bumper_new, [2, 2]);
  assert.deepEqual(both.panel_paint, [2, 4]);
  assert.ok(both.headlight && both.taillight);
  assert.deepEqual(qty(['FRONT & REAR']), qty(['Front End', 'Rear End']));
  // One side, then both.
  assert.deepEqual(qty(['Left Side']).panel_paint, [1, 3]);
  assert.deepEqual(qty(['Left & Right Side']).panel_paint, [2, 4]);
  // Normal wear: nothing to repair. Damage all over: no price covers it.
  assert.deepEqual(qty(['NORMAL WARE']), {});
  const all = damageRepairs(['All Over'], [], car);
  assert.deepEqual(all.heavy, ['All Over']);
  assert.equal(all.repairs.cost, 0);
  // A damaged side is dents and paint: told, not counted. At the front, the bumper and the lights are counted.
  const side = damageRepairs(['Left Side'], [], car).repairs;
  assert.deepEqual([side.cost, side.other?.cost, side.lines.map((l) => l.other)], [0, round50((PRICES.panel_paint.B[0] + PRICES.panel_paint.B[1] * 3) / 2), [true]]);
  const front = damageRepairs(['Front End'], [], car).repairs;
  assert.deepEqual(front.lines.map((l) => [l.op, l.other ?? false]), [
    ['bumper_new', false],
    ['headlight', false],
    ['diagnosis', false],
    ['cooling', false],
    ['panel_paint', true],
  ]);
  // A flood is a risk, and an engine that does not start too.
  assert.deepEqual(damageRepairs(['Water/Flood'], ['NO START'], car).repairs.risks.sort(), ['flood', 'no_start']);
});
