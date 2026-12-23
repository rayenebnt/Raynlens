import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRICES } from '../src/repair-prices.ts';
import type { RepairOp } from '../src/repair-prices.ts';
import { classOf, damageRepairs, repairsOf, typicalOf, typicalRepairs, TYPICAL_MIN } from '../src/repairs.ts';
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
    { op: 'bumper', share: 0.5, cost: 900 },
    { op: 'oil_leak', share: 0.33, cost: 900 },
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
  // A flood is a risk, and an engine that does not start too.
  assert.deepEqual(damageRepairs(['Water/Flood'], ['NO START'], car).repairs.risks.sort(), ['flood', 'no_start']);
});
