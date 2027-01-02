import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byFamily, CLASSES, FAMILIES, familyOf, isRepairOp, ofTen, usualParts } from '../../prototype/src/lib/repair-ops.ts';
import { PRICES } from '../src/repair-prices.ts';
import type { CarClass, RepairOp } from '../src/repair-prices.ts';
import { readable } from '../src/repair-words.ts';
import { classOf, damageRepairs, houseRepairs, OTHERS, repairsOf, sampleOf, totalLoss, typicalRepairs, TYPICAL_MIN, untriedOf, withUsual } from '../src/repairs.ts';
import type { Repairs, RepairSample } from '../src/repairs.ts';
import { readFindings } from '../src/repair-rules.ts';
import type { Report } from '../src/report.ts';
import type { Sight } from '../src/sight.ts';

type Items = [section: string, item: string, remark: string][];
const report = (items: Items, inspectedAt = '2026-12-11'): Report => ({
  inspectedAt,
  items: items.map(([section, item, remark], i) => ({ code: `0${i}.A`, section, item, remark })),
});
const SUNNY = { make: 'Nissan', model: 'Sunny', body: 'Sedan' };
const ALTIMA = { make: 'Nissan', model: 'Altima', body: 'Sedan' };
const round50 = (n: number) => (n <= 0 ? 0 : Math.max(50, Math.round(n / 50) * 50));
/** What a repair usually costs on a car of a class, so many units of it. */
const usual = (op: RepairOp, qty = 1, cls: CarClass = 'A') => round50(PRICES[op][cls][1] * qty);
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
/** The repairs of a Sunny whose report says this: each with its units. */
const found = (...items: Items) => repairsOf(report(items), SUNNY).lines.map((l) => [l.op, l.kind, l.qty]);
const ops = (r: Repairs) => r.lines.map((l) => l.op);

test('every repair has a price for each class: what a cheap garage asks, the usual one, a dear one; and its sources', () => {
  const named = Object.values(FAMILIES).flat() as RepairOp[];
  assert.deepEqual(Object.keys(PRICES).sort(), [...named].sort(), 'the same repairs as the site names, each under one part of the car');
  for (const op of named) {
    const p = PRICES[op];
    for (const c of CLASSES) {
      const [low, typical, high] = p[c];
      assert.ok(low > 0 && low < typical && typical < high, `${op} ${c}: ${low} ${typical} ${high}`);
    }
    assert.ok([...p.published].every((c) => (CLASSES as readonly string[]).includes(c)), op);
    // A sun visor is priced from its hours: nobody publishes one.
    assert.ok(op === 'sun_visor' || p.sources.length > 0, op);
    assert.ok(p.sources.every((s) => /^https:\/\/\S+$/.test(s.url) && s.quote.length > 0 && s.title.length > 0), op);
  }
});

test('the class of a car', () => {
  const of = (make: string, model: string, body = 'SUV') => classOf({ make, model, body });
  assert.equal(of('Porsche', 'Cayenne'), 'L');
  assert.equal(of('Land Rover', 'Discovery'), 'L');
  assert.equal(of('BMW', 'X5'), 'G');
  assert.equal(of('Lexus', 'RX350'), 'D');
  assert.equal(of('Toyota', 'Land Cruiser'), 'C');
  assert.equal(of('Toyota', 'Hiace', 'Pick-up'), 'C');
  assert.equal(of('Ford', 'Edge'), 'E');
  // A small one of an American make is a small car first, as its large pick-ups are large.
  assert.equal(of('Ford', 'Figo', 'Sedan'), 'A');
  assert.equal(of('Ford', 'F-150', 'Pick-up'), 'C');
  assert.equal(classOf(SUNNY), 'A');
  assert.equal(classOf(ALTIMA), 'B');
  assert.equal(classOf({ make: null, model: null, body: null }), 'B');
});

test('a sports version, or the largest model, of a premium European make is priced as a luxury car; one that is only dressed as such is not', () => {
  const of = (make: string, ...models: string[]) => [...new Set(models.map((model) => classOf({ make, model, body: 'Sedan' })))];
  assert.deepEqual(of('BMW', 'M4', 'M4 Competition Xdrive', 'M2', 'M 5', 'X5 M', 'X6 M Competition', 'X3M', 'XM', 'X7 XDRIVE40I', 'i7 XDRIVE60', 'I8', '7 Series', '7-Series', '740LI', '760 Li', 'M760LI', 'M850I', '8 Series'), ['L']);
  assert.deepEqual(of('BMW', '430I', '320 I', 'M340I', 'M235i', 'M 135i', 'X5', 'X5 M50I', 'X5 M Sport', 'X3 M40I', 'X3 M Sport', 'Z4', 'i4 M50', 'IX', '528I', '5 Series'), ['G']);
  assert.deepEqual(of('Mercedes-Benz', 'C 43 AMG', 'C63S', 'AMG C 43 4MATIC', 'A45', 'AMG CLA 35', 'GLA 45 AMG', 'E 53', 'CLS 53 4MATIC', 'AMG GLE 53', 'AMG G63', 'AMG GT', 'AMG GT 53', 'GT 63 S', 'S 63 AMG 4MATIC'), ['L']);
  assert.deepEqual(of('Mercedes Benz', 'S 550', 'S500', 'S-Class', 'S Class', 'G 500', 'G-Class', 'GLS 450 4MATIC', 'GLS', 'EQS 450+', 'SL 500', 'SL550', 'SLS AMG', 'CL 500', 'S 580 Maybach'), ['L']);
  assert.deepEqual(of('Mercedes', 'C 200', 'C 200 AMG', 'C300', 'C 350', 'E 350 4MATIC', 'E-550', 'GLE 350', 'GLC 300 Coupe 4MATIC', 'GLB 250', 'CLA 250', 'CLS 450', 'SLK200', 'SLC 300', 'GL 450', 'ML 350', 'EQE 350', 'EQB 300', 'V250', 'Sprinter', 'A220'), ['G']);
  assert.deepEqual(of('Audi', 'RS3', 'RS 6 Avant', 'RSQ8', 'RS Q8', 'TT RS', 'R8', 'A8', 'A8 L', 'A8L', 'S8', 'e-tron GT', 'RS e-tron GT'), ['L']);
  assert.deepEqual(of('Audi', 'A3', 'A6', 'S3', 'S5', 'SQ5', 'Q7', 'Q8', 'e-tron', 'TT'), ['G']);
  // The supercars of ordinary makes, and the makes that sell nothing else.
  assert.deepEqual([of('Nissan', 'GT-R', 'GTR'), of('Chevrolet', 'Corvette', 'Corvette Z06 2LZ'), of('Dodge', 'Viper'), of('Lexus', 'LFA'), of('Mercedes-AMG', 'C 43'), of('Rivian', 'R1T'), of('Lucid', 'Air')].flat(), Array(7).fill('L'));
  assert.deepEqual([of('Nissan', 'Maxima'), of('Chevrolet', 'Malibu'), of('Dodge', 'Charger'), of('Lexus', 'LS 500')].flat(), ['B', 'E', 'E', 'D']);
});

test('a large four-wheel drive is one whatever its version', () => {
  const of = (make: string, ...models: string[]) => [...new Set(models.map((model) => classOf({ make, model, body: 'SUV' })))];
  assert.deepEqual(of('Jeep', 'Wrangler', 'Wrangler Unlimited Sahara', 'Grand Cherokee L', 'Grand Wagoneer'), ['C']);
  assert.deepEqual(of('GMC', 'Yukon', 'Yukon XL', 'Sierra 1500'), ['C']);
  assert.deepEqual(of('Nissan', 'Patrol', 'Patrol Platinum', 'Navara Pickup', 'Pathfinder SL'), ['C']);
  assert.deepEqual(of('Ford', 'F150', 'F-150 Supercrew', 'F 350', 'Expedition MAX', 'Bronco'), ['C']);
  assert.deepEqual([of('Ram', '1500'), of('Toyota', '4RUNNER SR5'), of('Mitsubishi', 'Pajero Sport')].flat(), ['C', 'C', 'C']);
  // Small ones whose name begins as a large one's.
  assert.deepEqual([of('Mitsubishi', 'Pajero Mini'), of('Ford', 'Bronco Sport')].flat(), ['A', 'E']);
});

test('the slips of the finger in a remark are put right, and the words that are right left alone', () => {
  assert.equal(readable('left mirorr  brokn'), 'LEFT MIRROR BROKEN');
  assert.equal(readable('MIRRORBROKEN'), 'MIRROR BROKEN');
  assert.equal(readable('OILLEAK'), 'OIL LEAK');
  assert.equal(readable('2019EXPIRED'), '2019 EXPIRED');
  assert.equal(readable('REMOVE COVERS'), 'REMOVE COVERS');
});

test('tyres five years old or more are replaced, two per axle unless one side is named', () => {
  const tyre = (item: string, remark: string) => found(['Tires and Rims Condition', item, remark]);
  // 2021 is five years before the inspection: replaced; so is the one side that is as old. The missing spare is told apart.
  const r = repairsOf(
    report([
      ['Tires and Rims Condition', 'Front Tyre', 'BOTH SIDE 2021'],
      ['Tires and Rims Condition', 'Rear Tyre', 'LEFT SIDE 2020, RIGHT SIDE 2023'],
      ['Tires and Rims Condition', 'Spare Tire &Tools', 'MISSING'],
    ]),
    SUNNY,
  );
  assert.deepEqual(r.lines.map((l) => [l.op, l.qty, !!l.other]), [
    ['tyre', [3, 3], false],
    ['spare_wheel', [1, 1], true],
  ]);
  assert.equal(r.cost, usual('tyre', 3));
  assert.deepEqual(tyre('Front Tyre', 'BOTH SIDE 2023'), []);
  assert.deepEqual(tyre('Rear Tyre', 'LEFT SIDE 2019 & RIGHT SIDE 2020'), [['tyre', 'fix', [2, 2]]]);
  assert.deepEqual(tyre('Front Tyre', 'BOTH SIDE 2024 CRACKED'), [['tyre', 'fix', [2, 2]]]);
  // The dry cracks of a younger tyre are age; cracks are not.
  const dry = repairsOf(report([['Tires and Rims Condition', 'Front Tyre', '2024 DRY CRACK']]), SUNNY);
  assert.deepEqual([dry.lines.length, dry.noted[0]?.why], [0, 'wear']);
});

test('bushes and links by the pair, joints by the side; then the wheels are aligned', () => {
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
  assert.deepEqual(qty, { arm_bushes: [1, 1], ball_joint: [2, 2], link_rods: [2, 2], shocks: [2, 2], alignment: [1, 1] });
  assert.deepEqual(r.lines.find((l) => l.op === 'alignment')?.said, [], 'no remark asks for it: it goes with the others');
  // Dry cracks are age: shown, not counted.
  assert.deepEqual(r.noted.map((n) => [n.item, n.why]), [['Tie Rod', 'wear']]);
  // Links alone ask for no alignment.
  assert.deepEqual(found(['Suspension', 'Stabilizer', 'LINK BOOT TORN']), [['link_rods', 'fix', [1, 1]]]);
  // A German or a luxury make rides on air: the same low car, another repair.
  const low = report([['Suspension', 'Shock Absorbers', 'REAR LEVEL LOW']]);
  assert.deepEqual(ops(repairsOf(low, SUNNY)), ['shocks', 'alignment']);
  assert.deepEqual(ops(repairsOf(low, { make: 'Audi', model: 'Q7', body: 'SUV' })), ['air_suspension', 'alignment']);
});

test('a bumper or a panel: painted when damaged, changed when missing or gone too far; its small parts apart', () => {
  const of = (item: string, remark: string) => found(['Exterior', item, remark]).map(([op, , qty]) => [op, qty]);
  assert.deepEqual(of('Bumper', 'FRONT PORTION DAMAGED'), [['bumper', [1, 1]]]);
  assert.deepEqual(of('Bumper', 'FRONT MISSING'), [['bumper_new', [1, 1]]]);
  assert.deepEqual(of('Bumper', 'REAR MISALIGNED'), [['bumper_refit', [1, 1]]]);
  assert.deepEqual(of('Bumper', 'FRONT TOW HOOK COVER MISSING'), [['trim', [1, 1]]]);
  assert.deepEqual(of('Bumper', 'FRONT REPAINTED'), []);
  assert.deepEqual(of('Fenders', 'FRONT LEFT DENT'), [['panel_paint', [1, 1]]]);
  assert.deepEqual(of('Fenders', 'FRONT BOTH SIDE BADLY DAMAGED'), [['fender', [2, 2]]]);
  // The rear wing is welded, not bolted.
  assert.deepEqual(of('Fenders', 'REAR RIGHT BADLY DAMAGED'), [['quarter_panel', [1, 1]]]);
  assert.deepEqual(of('Doors', 'FRONT LEFT, REAR BOTH SIDE DENTS'), [['panel_paint', [3, 3]]]);
  assert.deepEqual(of('Bonnet', 'MINOR DENT'), []);
  // The Paint item speaks of the whole body: the same dents as those of the panels, not more of them.
  const both = repairsOf(
    report([
      ['Exterior', 'Paint', 'BODY DENTS'],
      ['Exterior', 'Fenders', 'LEFT DENT'],
      ['Exterior', 'Doors', 'RIGHT DENT'],
    ]),
    SUNNY,
  );
  assert.deepEqual(both.lines.map((l) => [l.op, l.qty, l.said.length]), [['panel_paint', [2, 2], 3]]);
});

test('airbags that opened: the bags, and the unit that fired them; belts and lights by the side named', () => {
  assert.deepEqual(found(['Safety', 'Air Bag', 'BOTH SIDE CURTAIN OPENED']), [
    ['airbag', 'fix', [2, 2]],
    ['srs', 'fix', [1, 1]],
  ]);
  assert.deepEqual(found(['Safety', 'Air Bag', 'OK']), []);
  assert.deepEqual(found(['Lights', 'Head Light', 'LEFT CRACKED']), [['headlight', 'fix', [1, 1]]]);
  assert.deepEqual(found(['Lights', 'Head Light', 'BOTH SIDE FADED']), [['headlight_restore', 'fix', [1, 1]]]);
  assert.deepEqual(found(['Lights', 'Tail Light', 'RIGHT NOT WORKING']), [['bulb', 'fix', [1, 1]]]);
  assert.deepEqual(found(['Lights', 'Warning Lights', 'AIR BAG LIGHT ON']), [['srs', 'fix', [1, 1]]]);
  assert.deepEqual(found(['Seats Condition', 'Seat Belt', 'DRIVER SIDE STUCK']), [['seat_belt', 'fix', [1, 1]]]);
});

test('what nobody could try counts for the part of such cars that need it', () => {
  const items: Items = [
    ['Engine', 'Engine Visual', 'ENGINE NOT START'],
    ['Transmission', 'Gear Box Visual', 'NOT CHECKED, OIL LEAK'],
    ['A/C', 'AC Cooling', 'NOT CHECKED'],
  ];
  const r = repairsOf(report(items), SUNNY);
  assert.deepEqual(r.risks, ['no_start']);
  // Something keeps it from starting, that is sure: the average of what it may be, from a battery to an engine.
  const start = r.lines.find((l) => l.op === 'start')!;
  assert.deepEqual([start.kind, start.odds, start.cost, start.low > 0], ['check', undefined, usual('start'), true]);
  // Its gearbox leaks: a repair. Whether it works is not known: one in four, or more in a class whose cars say so.
  const gearbox = (x: Repairs) => x.lines.find((l) => l.op === 'gearbox')!;
  assert.deepEqual(r.lines.filter((l) => l.op === 'gearbox_leak').map((l) => [l.kind, l.cost]), [['fix', usual('gearbox_leak')]]);
  assert.deepEqual([gearbox(r).odds, gearbox(r).cost, gearbox(r).full, gearbox(r).low], [0.25, usual('gearbox', 0.25), usual('gearbox'), 0]);
  // At worst, another gearbox.
  assert.equal(gearbox(r).high, usual('gearbox_new'));
  const more = repairsOf(report(items), SUNNY, { gearbox: 0.4 });
  assert.deepEqual([gearbox(more).odds, gearbox(more).cost], [0.4, usual('gearbox', 0.4)]);
  // One look at a garage for all of it.
  const look = r.lines.filter((l) => l.op === 'diagnosis');
  assert.deepEqual(look.map((l) => [l.cost, l.said, l.other]), [[usual('diagnosis'), [], undefined]]);
  // The total is that of its lines; those that are not needed for the technical inspection have theirs.
  const [test, others] = [r.lines.filter((l) => !l.other), r.lines.filter((l) => l.other)];
  assert.deepEqual([r.cost, r.other?.cost], [sum(test.map((l) => l.cost)), sum(others.map((l) => l.cost))]);
  assert.deepEqual(others.map((l) => [l.op, l.odds]), [['ac', 0.25]]);
  assert.ok(r.low < r.cost && r.cost < r.high && r.low > 0);
});

test('how often what nobody could try needs a repair: on the cars where it was tried', () => {
  const tried = (remark: string) => readFindings(report([['Transmission', 'Gear Box Visual', remark]]));
  const cars = [...Array.from({ length: 24 }, () => tried('OK')), ...Array.from({ length: 6 }, () => tried('JERKING')), ...Array.from({ length: 9 }, () => tried('NOT CHECKED'))];
  assert.deepEqual(untriedOf(cars), { gearbox: 0.2 });
  assert.deepEqual(untriedOf(cars.slice(1)), {}, 'too few cars to tell');
});

test('an oil leak is repaired; what only seeps may stay as it is', () => {
  const of = (remark: string) => {
    const r = repairsOf(report([['Engine', 'Engine Visual', remark]]), SUNNY);
    return r.lines.map((l) => [l.op, l.odds]);
  };
  assert.deepEqual(of('OIL LEAK'), [['oil_leak', undefined]]);
  // One in two; and no garage has to look for its cause.
  assert.deepEqual(of('MINOR OIL LEAK'), [['oil_leak', 0.5]]);
  assert.deepEqual(of('SIGN OF OIL LEAK'), [['oil_leak', 0.5]]);
  assert.deepEqual(of('OIL WET'), [['oil_leak', 0.5]]);
  assert.deepEqual(of('OK'), []);
});

test('a repair takes care of those it goes with', () => {
  // Another engine comes with its seals, its ignition and its cooling.
  const engine = repairsOf(
    report([
      ['Engine', 'Engine Visual', 'ENGINE MISSING'],
      ['Engine', 'Coolant', 'TANK BROKEN'],
      ['Engine', 'Smoke', 'BLACK'],
    ]),
    SUNNY,
  );
  assert.deepEqual([ops(engine), engine.risks], [['engine'], ['no_engine']]);
  // What is repaired is not looked at besides.
  assert.deepEqual(
    found(['A/C', 'AC Cooling', 'NOT COOLING'], ['A/C', 'AC Function', 'NOT CHECKED']),
    [['ac', 'fix', [1, 1]]],
  );
  assert.deepEqual(
    found(['Transmission', 'Gear Box Visual', 'MINOR JERK'], ['Transmission', 'Gear Box', 'DELAY']),
    [['gearbox', 'fix', [1, 1]]],
  );
});

test('a leaking caliper is replaced, on the side named; brakes that do not work are repaired', () => {
  assert.deepEqual(found(['Brakes', 'Caliber Brake', 'REAR LEFT SIDE FLUID LEAKING.'], ['Brakes', 'Brake Pedal', 'NOT WORKING']), [
    ['brakes', 'fix', [1, 1]],
    ['caliper', 'fix', [1, 1]],
  ]);
  assert.deepEqual(found(['Brakes', 'Hand Brake', 'WEAK']), [['hand_brake', 'fix', [1, 1]]]);
  assert.deepEqual(found(['Brakes', 'Disc&Drum', 'RUSTY']), []);
});

test('a car sold without a key: its key is counted, once, whatever the report says', () => {
  const r = repairsOf(report([['Interior', 'Seats', 'OK']]), SUNNY, {}, true);
  assert.deepEqual(r.lines.map((l) => [l.op, l.cost, l.said[0]?.words]), [['key', usual('key'), 'No Keys']]);
  const said = repairsOf(report([['Engine', 'Engine Visual', 'KEY NOT FOUND']]), SUNNY, {}, true);
  assert.deepEqual(said.lines.map((l) => [l.op, l.said.map((s) => s.item)]), [['key', ['Engine Visual']]]);
  // That key may be all that keeps it from starting.
  const items: Items = [['Engine', 'Engine Visual', 'NOT START']];
  assert.equal(repairsOf(report(items), SUNNY).lines.find((l) => l.op === 'start')?.odds, undefined);
  assert.equal(repairsOf(report(items), SUNNY, {}, true).lines.find((l) => l.op === 'start')?.odds, 0.5);
  // With no report either.
  assert.deepEqual(ops(damageRepairs([], [], SUNNY, { noKey: true }).repairs), ['key']);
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
  const group = (other: boolean) => r.lines.filter((l) => !!l.other === other);
  assert.deepEqual(group(false).map((l) => l.op).sort(), ['alignment', 'bumper_new', 'shocks', 'tyre']);
  assert.deepEqual(group(true).map((l) => l.op).sort(), ['ac', 'faded_paint', 'seat']);
  assert.deepEqual(r.lines, [...group(false), ...group(true)]);
  for (const g of [group(false), group(true)]) assert.deepEqual(g.map((l) => l.cost), g.map((l) => l.cost).sort((a, b) => b - a));
  assert.equal(r.cost, usual('bumper_new') + usual('shocks') + usual('tyre', 2) + usual('alignment'));
  assert.equal(r.other?.cost, usual('ac') + usual('faded_paint') + usual('seat'));
  // The range of several repairs is no wider than all of them at their cheapest, then all at their dearest.
  assert.ok(r.low > sum(group(false).map((l) => l.low)) && r.high < sum(group(false).map((l) => l.high)));
  assert.ok(r.low < r.cost && r.cost < r.high);

  // Nothing but the others: nothing is counted. Nothing of them: none is told.
  const paint = repairsOf(report([['Exterior', 'Paint', 'FADED']]), SUNNY);
  assert.deepEqual([paint.cost, paint.low, paint.high, paint.other?.cost], [0, 0, 0, usual('faded_paint')]);
  assert.equal('other' in repairsOf(report([['Tyres', 'Front Tyre', 'EXPIRED']]), SUNNY), false);

  // What keeps a car from driving through the lanes is counted, and all that has to do with stopping, steering and an accident.
  const needed = ['tyre', 'brakes', 'caliper', 'steering_rack', 'tie_rod_ends', 'headlight', 'windshield', 'engine', 'gearbox', 'bumper_new', 'airbag', 'seat_belt', 'chassis', 'key', 'start'] as const;
  for (const op of needed) assert.equal(OTHERS.has(op), false, op);
  for (const op of ['full_paint', 'rim_paint', 'audio', 'sunroof', 'interior_clean', 'condenser'] as const) assert.equal(OTHERS.has(op), true, op);
});

test('one look at a garage: counted as soon as one of the points to check is, else among the others', () => {
  const alone = repairsOf(report([['A/C', 'AC Cooling', 'NOT CHECKED']]), SUNNY);
  assert.deepEqual(alone.lines.map((l) => [l.op, l.kind, l.other]), [
    ['diagnosis', 'fix', true],
    ['ac', 'check', true],
  ]);
  assert.deepEqual([alone.cost, alone.other?.cost], [0, usual('diagnosis') + usual('ac', 0.25)]);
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
});

test('a bent, cracked or holed chassis is a risk, and priced; repaired, dented or rusty, it is history', () => {
  const of = (remark: string, item = 'Chassis') => {
    const r = repairsOf(report([['Chassis Condition', item, remark]]), SUNNY);
    return [r.risks, r.lines.flatMap((l) => (l.op === 'chassis' ? [l.odds ?? 1] : [])), r.noted.map((n) => n.why)];
  };
  const bad = [['chassis'], [1], []];
  assert.deepEqual(of('FRONT LEFT SIDE END BEND'), bad);
  assert.deepEqual(of('PORTION RUSTY HOLE'), bad);
  assert.deepEqual(of('CRACKED', 'Chassis Extension'), bad);
  // Repaired, and yet bent; slightly bent: it may pass as it is.
  assert.deepEqual(of('REPAIRED , DENT , KINK'), [['chassis'], [0.5], []]);
  assert.deepEqual(of('FRONT SLIGHTLY BEND'), [['chassis'], [0.25], []]);
  // Straightened already, marked, or only a part that hangs on it.
  assert.deepEqual(of('FRONT BOTH SIDE REPAIRED'), [[], [], ['past']]);
  assert.deepEqual(of('PORTION DENT GETTING RUSTY'), [[], [], ['wear']]);
  assert.deepEqual(of('REAR LEFT SIDE BRACKET BEND , RUSTY'), [[], [], ['wear']]);
  assert.deepEqual(of('VISIBLE AREA / OK'), [[], [], []]);
  // What carries the suspension is not the chassis.
  assert.deepEqual(ops(repairsOf(report([['Chassis Condition', 'Suspension Subframe', 'FRONT BENT']]), SUNNY)), ['subframe', 'alignment']);
  // Tasjeel says it in a sentence of its remarks; the chassis number is not the chassis.
  const words = (remark: string) => repairsOf(report([['Remarks', 'Others', remark]]), SUNNY);
  assert.deepEqual(words('THE SEAT IS DIRTY. THE CHASSIS IS BENT AT THE FRONT.').risks, ['chassis']);
  assert.deepEqual(ops(words('THE FRONT BUMPER IS CRACKED. THE CHASSIS HAS A HOLE.')).sort(), ['bumper', 'chassis']);
  assert.deepEqual(words('THE CHASSIS NUMBER IS DAMAGED').risks, []);
});

test('signs of a flood are a risk; a missing engine is one, and another engine counted', () => {
  const r = repairsOf(
    report([
      ['Interior', 'Other', 'SIGN OF FLOODED'],
      ['Engine', 'Engine Visual', 'ENGINE MISSING'],
    ]),
    SUNNY,
  );
  assert.deepEqual([...r.risks].sort(), ['flood', 'no_engine']);
  assert.equal(r.cost, usual('engine'));
});

// ---------------------------------------------------------------- cars without a report

const sure = (op: RepairOp, units = 1) => ({ op, units, sure: true });
const sample = (needs: RepairSample['needs'], over: Partial<RepairSample> = {}): RepairSample => ({ cls: 'A', age: 12, drives: true, needs, ...over });
const times = <T>(n: number, of: (i: number) => T) => Array.from({ length: n }, (_, i) => of(i));

test('an inspected car as a sample: what it needed in units, without its key, which each house tells of its own cars', () => {
  const items: Items = [
    ['Tyres', 'Front Tyre', 'EXPIRED'],
    ['Transmission', 'Gear Box Visual', 'OK'],
    ['Engine', 'Engine Visual', 'MINOR OIL LEAK'],
  ];
  const s = sampleOf(report(items), { ...SUNNY, year: 2014 }, {}, true);
  assert.deepEqual([s.cls, s.age, s.drives], ['A', 12, true]);
  assert.deepEqual(s.needs, [
    { op: 'tyre', units: 2, sure: true },
    { op: 'oil_leak', units: 0.5, sure: false },
  ]);
  // It drives when its gearbox was tried without a fault, and its engine started.
  const drives = (...more: Items) => sampleOf(report(more), { ...SUNNY, year: 2014 }).drives;
  assert.equal(drives(['Transmission', 'Gear Box Visual', 'NOT CHECKED']), false);
  assert.equal(drives(['Transmission', 'Gear Box Visual', 'JERKING']), false);
  assert.equal(drives(['Transmission', 'Gear Box Visual', 'OK'], ['Engine', 'Engine Visual', 'NOT START']), false);
});

test('lots without a report get what inspected cars of their age needed on average, at the prices of their class', () => {
  // Twelve cars of 10 to 14 years: one tyre to six; three newer ones, too few for an age of their own.
  const typical = typicalRepairs([...times(TYPICAL_MIN, (i) => sample([sure('tyre', 1 + Math.floor(i / 2))])), ...times(3, () => sample([sure('tyre', 1)], { age: 2 }))]);
  const old = typical('A', 12)!;
  assert.deepEqual([old.of, old.cost], [TYPICAL_MIN, usual('tyre', 3.5)]);
  assert.ok(old.low < old.cost && old.cost < old.high);
  // The same needs, at the prices of another class: a tyre of a Range Rover is not that of a Sunny.
  assert.equal(typical('L', 12)?.cost, usual('tyre', 3.5, 'L'));
  // The newer car falls back to every age.
  assert.equal(typical('A', 2)?.of, TYPICAL_MIN + 3);
  assert.equal(typicalRepairs([])('A', 3), null);
});

test('lots without a report: the cars that drive only, when their house says that they do, and the class alone when it has enough', () => {
  const needs = (i: number) => [sure('tyre', 2), ...(i % 2 ? [sure('gearbox')] : [])];
  const typical = typicalRepairs([...times(40, (i) => sample(needs(i), { drives: i % 2 === 0 })), ...times(12, () => sample([sure('tyre', 4)], { cls: 'G' }))]);
  assert.deepEqual([typical('A', 12)?.of, typical('A', 12, { drives: true })?.of], [40, 20 + 12]);
  assert.equal(typical('A', 12, { drives: true })?.cost, usual('tyre', (20 * 2 + 12 * 4) / 32));
  // Without what the car is known to need: its tyres are not counted twice.
  assert.equal(typical('A', 12, { drives: true, without: new Set<RepairOp>(['tyre']) })?.cost, 0);
});

test('lots without a report: what is counted on average, and the others; what those cars needed most often', () => {
  // Twelve cars: tyres on nine, a bumper on six, a gearbox on two only, an oil leak on four.
  const samples = times(TYPICAL_MIN, (i) =>
    sample([...(i < 9 ? [sure('tyre', i < 8 ? 4 : 6)] : []), ...(i < 6 ? [sure('bumper')] : []), ...(i < 2 ? [sure('gearbox')] : []), ...(i < 4 ? [sure('oil_leak')] : [])]),
  );
  const r = typicalRepairs(samples)('A', 12)!;
  assert.deepEqual(r.usual, [
    { op: 'tyre', share: 0.75, cost: usual('tyre', (8 * 4 + 6) / 9) },
    { op: 'oil_leak', share: 0.33, cost: usual('oil_leak') },
    { op: 'bumper', share: 0.5, cost: usual('bumper'), other: true },
  ]);
  assert.equal(r.other?.cost, round50(PRICES.bumper.A[1] / 2), 'half of them needed one');
  assert.equal('other' in typicalRepairs(times(TYPICAL_MIN, () => sample([sure('tyre')])))('A', 12)!, false);
  // None that often: the first two, so that an amount never comes without a word.
  const rare = typicalRepairs(times(TYPICAL_MIN, (i) => sample([sure((['seat', 'ac', 'window', 'sunroof', 'audio', 'mats'] as const)[i % 6]!)])))('A', 12)!;
  assert.deepEqual(rare.usual.map((u) => [u.op, u.share, u.other]), [
    ['ac', 0.17, true],
    ['audio', 0.17, true],
  ]);
});

test('the usual repairs add up: each counts for how often it is needed, then the rarer ones together', () => {
  // Twelve cars: tyres on nine, an oil leak on six, another gearbox on one. Most needed no gearbox, and yet one costs more than the rest.
  const needs = (i: number) => [...(i < 9 ? [sure('tyre', 4)] : []), ...(i < 6 ? [sure('oil_leak')] : []), ...(i < 1 ? [sure('gearbox_new')] : [])];
  const r = typicalRepairs(times(TYPICAL_MIN, (i) => sample(needs(i))))('A', 12)!;
  assert.equal(r.cost, round50((9 * 4 * PRICES.tyre.A[1] + 6 * PRICES.oil_leak.A[1] + PRICES.gearbox_new.A[1]) / 12));
  assert.ok(r.low <= r.cost && r.cost <= r.high, 'its range holds it');
  const { rows, rest } = usualParts(r.usual, r.cost);
  assert.deepEqual(rows, [
    { op: 'tyre', inTen: 8, cost: usual('tyre', 4), adds: round50(0.8 * usual('tyre', 4)) },
    { op: 'oil_leak', inTen: 5, cost: usual('oil_leak'), adds: round50(0.5 * usual('oil_leak')) },
  ]);
  assert.equal(sum(rows.map((x) => x.adds)) + rest, r.cost);
  assert.ok(rest > 0, 'the gearbox');
  assert.deepEqual(r.rarer, { counted: [familyOf('gearbox_new')], others: [] }, 'and the part of the car it is of');
  // Rounded to a car out of ten, a share may pass the total: the exact one then. Never more than the total, and never a line of nothing.
  const tyre = (share: number, cost: number) => ({ op: 'tyre' as const, share, cost });
  assert.deepEqual([usualParts([tyre(0.35, 1000)], 350).rows[0]!.adds, usualParts([tyre(0.35, 1000)], 350).rest], [350, 0]);
  assert.deepEqual([usualParts([tyre(0.5, 1000), tyre(0.5, 1000)], 600).rows.map((x) => x.adds), usualParts([tyre(0.5, 1000)], 0).rows], [[300, 300], []]);
  assert.deepEqual([0.01, 0.36, 0.97, 1].map(ofTen), [1, 4, 9, 10]);
});

// ---------------------------------------------------------------- the damage a house declares

const ROGUE = { make: 'Nissan', model: 'Rogue', body: 'SUV' };
const declared = (damage: string[], state = ['RUN & DRIVE'], more: Parameters<typeof damageRepairs>[3] = {}) => damageRepairs(damage, state, ROGUE, more);
const parts = (damage: string[], state?: string[]) => Object.fromEntries(declared(damage, state).repairs.lines.map((l) => [l.op, l.cost]));

test('declared damage: the parts such a hit takes, each for how often it takes it', () => {
  const front = declared(['Front End']).repairs;
  assert.equal(front.basis, 'damage');
  // The bumper goes with every front hit; the rest with some of them, and says so.
  const bumper = front.lines.find((l) => l.op === 'bumper_new')!;
  assert.deepEqual([bumper.cost, bumper.odds, bumper.said[0]?.words], [usual('bumper_new', 1, 'B'), undefined, 'Front End']);
  const radiator = front.lines.find((l) => l.op === 'radiator')!;
  assert.ok(radiator.odds! > 0 && radiator.odds! < 1);
  assert.deepEqual([radiator.full, radiator.cost], [usual('radiator', 1, 'B'), round50(PRICES.radiator.B[1] * radiator.odds!)]);
  for (const op of ['headlight', 'bonnet', 'fender'] as const) assert.ok(ops(front).includes(op), op);
  // A front hit comes to what the body shops of the Emirates announce for a light one.
  assert.ok(front.cost > 2_000 && front.cost < 8_000, String(front.cost));
  assert.equal(front.cost, sum(front.lines.filter((l) => !l.other).map((l) => l.cost)));
});

test('declared damage: each place a phrase names counts, and both sides are two hits', () => {
  assert.deepEqual(parts(['FRONT & REAR']), parts(['Front End', 'Rear End']));
  const both = parts(['FRONT & REAR']);
  assert.equal(both.bumper_new, usual('bumper_new', 2, 'B'));
  assert.ok(both.headlight && both.taillight);
  // A corner of the front is no side.
  assert.deepEqual(parts(['LEFT FRONT']), parts(['Front End']));
  const [one, two] = [parts(['Left Side']), parts(['Left & Right Side'])];
  assert.equal(two.panel_paint, usual('panel_paint', 3, 'B'));
  assert.equal(one.panel_paint, usual('panel_paint', 1.5, 'B'));
  assert.ok(two.door_new! > one.door_new!);
  // Normal wear, or damage repaired already: nothing to repair.
  assert.deepEqual([parts(['NORMAL WARE']), parts(['REPAIRED IN UAE'])], [{}, {}]);
  assert.deepEqual(declared(['REPAIRED IN UAE']).repairs.noted.map((n) => n.why), ['past']);
  // Words no rule knows are told, not priced.
  assert.deepEqual(declared(['Something Else']).unknown, ['Something Else']);
  // A gearbox, by each of its names.
  for (const words of ['GEAR ISSUE', 'Gearbox', 'Transmission']) assert.deepEqual(ops(declared([words]).repairs).sort(), ['gearbox', 'gearbox_new'], words);
});

test('declared damage: a car that no longer starts was hit hard', () => {
  const [light, hard] = [declared(['Front End']), declared(['Front End'], ['NO START'])];
  assert.ok(hard.repairs.cost > light.repairs.cost * 1.8);
  for (const op of ['airbag', 'chassis', 'start'] as const) assert.deepEqual([ops(light.repairs).includes(op), ops(hard.repairs).includes(op)], [false, true], op);
  assert.deepEqual([light.drives, hard.drives, hard.repairs.risks], [true, false, ['no_start']]);
  // So was one its house gives up as a total loss.
  assert.ok(ops(declared(['Front End'], [], { severe: true }).repairs).includes('airbag'));
  assert.deepEqual([...declared(['Water/Flood'], ['NO START']).repairs.risks].sort(), ['flood', 'no_start']);
  assert.ok(ops(declared(['Water/Flood']).repairs).includes('flood'));
});

test('declared damage: where the car was hit, not how hard: what a hard hit would take is told beside the light one counted', () => {
  const front = declared(['Front End'], ['RUN & DRIVE'], { noKey: true });
  // That of a car given up as a total loss, with all the rest of what is known of this one.
  assert.deepEqual(front.hard, declared(['Front End'], ['RUN & DRIVE'], { noKey: true, severe: true }).repairs);
  assert.ok(front.hard!.cost > front.repairs.cost * 1.8);
  assert.deepEqual([ops(front.hard!).includes('key'), front.drives], [true, true], 'it runs and drives all the same');
  // Two places hit: both of them hard. A small dent beside is no hit.
  const [both, dent] = [declared(['FRONT & REAR']), declared(['Front End', 'Minor Dent/Scratches'])];
  assert.deepEqual(both.hard, declared(['FRONT & REAR'], ['RUN & DRIVE'], { severe: true }).repairs);
  const [light, hard] = [dent.repairs, dent.hard!].map((r) => r.lines.find((l) => l.op === 'panel_paint')!.cost);
  assert.equal(light, hard);
  // Nothing is left unsaid: no hit, a car that no longer starts, a total loss, one hit all over, burnt, or repaired since.
  const none = [[], ['Minor Dent/Scratches'], ['Hail'], ['All Over'], ['Front End', 'Burn'], ['FRONT REPAIRED'], ['Something Else']].map((damage) => declared(damage));
  for (const x of [...none, declared(['Front End'], ['NO START']), declared(['Front End'], [], { severe: true })]) assert.equal(x.hard, undefined);
});

test('declared damage: a car hit all over is priced, and more than what shows; a fire has no price', () => {
  const all = declared(['All Over']);
  assert.deepEqual([all.wreck, all.heavy], [true, []]);
  assert.ok(all.repairs.cost > declared(['Front End', 'Rear End']).repairs.cost);
  assert.equal(declared(['Rollover']).wreck, true);
  assert.equal(declared(['Front End']).wreck, false);
  for (const words of ['Burn', 'Burn - Engine', 'Stripped', 'ONLY FOR SCRAP', 'Missing/Altered VIN', 'Biohazard/Chemical']) assert.deepEqual(declared([words]).heavy, [words]);
});

test('declared damage, and what inspected cars of that age need besides', () => {
  // Every inspected car needed tyres, half of them a front bumper besides, and a seat.
  const typical = typicalRepairs(times(TYPICAL_MIN, (i) => sample([sure('tyre', 2), sure('seat'), ...(i % 2 ? [sure('bumper_new')] : [])], { cls: 'B' })));
  const own = declared(['Front End']).repairs;
  const r = withUsual(own, typical, { year: 2014 }, 2026, true)!;
  // The bumper of the front hit is not counted again.
  assert.equal(r.cost, own.cost + usual('tyre', 2, 'B'));
  assert.equal(r.other?.cost, (own.other?.cost ?? 0) + usual('seat', 1, 'B'));
  assert.deepEqual(r.parts, { own: { cost: own.cost, other: own.other?.cost ?? 0 }, usual: { cost: usual('tyre', 2, 'B'), other: usual('seat', 1, 'B') } });
  assert.deepEqual([r.basis, r.of, r.usual?.map((u) => u.op), 'weights' in r], ['damage', TYPICAL_MIN, ['tyre', 'seat'], false]);
  assert.ok(r.low < r.cost && r.cost < r.high);
  // Nothing declared but wear: the usual repairs alone, said so. A missing key is known of the car, and yet no damage.
  const worn = withUsual(declared(['NORMAL WEAR']).repairs, typical, { year: 2014 }, 2026, true)!;
  assert.deepEqual([worn.basis, worn.parts, worn.lines], ['typical', undefined, []]);
  const key = withUsual(declared([], [], { noKey: true }).repairs, typical, { year: 2014 }, 2026, false)!;
  assert.deepEqual([key.basis, key.parts?.own.cost, ops(key)], ['typical', usual('key', 1, 'B'), ['key']]);
  // No inspected car to tell the usual needs: what is known alone, or nothing.
  const none = typicalRepairs([]);
  assert.equal(withUsual(own, none, { year: 2014 }, 2026, true), own);
  assert.equal(withUsual(declared([]).repairs, none, { year: 2014 }, 2026, true), null);
});

test('a car whose damage nobody read yet: counted as the cars of its house whose damage is known', () => {
  const typical = typicalRepairs(times(TYPICAL_MIN, () => sample([sure('tyre', 2), sure('seat')], { cls: 'B' })));
  const own = damageRepairs(['Front End'], [], 'B').repairs;
  // Three cars out of four were hit at the front, and all of them need tyres. A burnt one has no price: it tells nothing of another.
  const known = [{ damage: ['Front End'], cars: 9 }, { damage: [], cars: 3 }, { damage: ['Burn'], cars: 5 }];
  const r = houseRepairs(known, typical)('B', 12, { drives: true })!;
  assert.deepEqual([r.of, r.cost], [12, round50(own.cost * 0.75) + usual('tyre', 2, 'B')]);
  assert.equal(r.other?.cost, round50((own.other?.cost ?? 0) * 0.75) + usual('seat', 1, 'B'));
  assert.ok(r.low <= r.cost && r.cost < r.high);
  const told = r.usual.filter((u) => !u.other);
  assert.deepEqual(told.slice(0, 2).map((u) => [u.op, u.share, u.cost]), [['tyre', 1, usual('tyre', 2, 'B')], ['bumper_new', 0.75, usual('bumper_new', 1, 'B')]]);
  const { rows, rest } = usualParts(told, r.cost);
  assert.equal(sum(rows.map((x) => x.adds)) + rest, r.cost);
  // The rarer ones: the parts of the car a front hit takes besides, none of them the tyres everybody needs.
  assert.ok(r.rarer!.counted.includes('glass') && !r.rarer!.counted.includes('wheels'), JSON.stringify(r.rarer));
  // What the car itself is known to need is not counted twice, whichever of them needed it.
  const less = houseRepairs(known, typical)('B', 12, { without: new Set<RepairOp>(['tyre', 'bumper_new']) })!;
  assert.equal(less.cost, round50((own.cost - usual('bumper_new', 1, 'B')) * 0.75));
  assert.ok(!less.usual.some((u) => u.op === 'tyre' || u.op === 'bumper_new'));
  // All of what a car hit all over needs is counted.
  const over = damageRepairs(['All Over'], [], 'B').repairs;
  const wrecks = houseRepairs([{ damage: ['All Over'], cars: TYPICAL_MIN }], typicalRepairs([]))('B', 12)!;
  assert.deepEqual([wrecks.cost, wrecks.other], [over.cost + (over.other?.cost ?? 0), undefined]);
  // Too few of them known: they tell nothing.
  assert.equal(houseRepairs([{ damage: ['Front End'], cars: TYPICAL_MIN - 1 }], typical)('B', 12), null);
});

test('a total loss: half of the value at least, or all the car is known to need when that is more', () => {
  const known = declared(['All Over'], [], { severe: true }).repairs;
  const all = known.cost + (known.other?.cost ?? 0);
  const half = totalLoss(known, 200_000)!;
  assert.deepEqual([half.totalled, half.cost, half.low, half.other], ['half', 100_000, 100_000, undefined]);
  assert.deepEqual(half.lines, known.lines, 'its parts are told all the same');
  // A cheap car: its parts come to more than half of it. One without a value: what is known of it.
  for (const value of [10_000, null]) {
    const least = totalLoss(known, value)!;
    assert.deepEqual([least.totalled, least.cost, least.other], ['least', all, undefined]);
  }
  assert.equal(totalLoss(declared([]).repairs, null), null);
});

test('the repairs add up by part of the car, the dearest part first, and in it the dearest repair', () => {
  const line = (op: RepairOp, cost: number) => ({ op, cost });
  const rows = byFamily([line('tyre', 900), line('headlight', 500), line('bonnet', 700), line('bumper_new', 1300), line('radiator', 400)]);
  assert.deepEqual(rows.map((r) => [r.family, r.cost, r.lines.map((l) => l.op)]), [
    ['body', 2000, ['bumper_new', 'bonnet']],
    ['wheels', 900, ['tyre']],
    ['glass', 500, ['headlight']],
    ['engine', 400, ['radiator']],
  ]);
  assert.deepEqual([familyOf('airbag'), isRepairOp('airbag'), isRepairOp('something_new')], ['safety', true, false]);
});

// ---------------------------------------------------------------- what its photos show

/** Photos that show a car all around and inside, and nothing wrong with it, but for what a test says. */
const sight = (over: Partial<Sight> = {}): Sight => ({ photos: 8, sharp: true, seen: ['front', 'rear', 'left', 'right', 'cabin'], hits: [], parts: [], airbags: 0, signs: [], ...over });
const HARD_FRONT: Sight['hits'] = [{ place: 'front', force: 'hard' }];
const LIGHT_FRONT: Sight['hits'] = [{ place: 'front', force: 'light' }];
const costs = (r: Repairs) => Object.fromEntries(r.lines.map((l) => [l.op, l.cost]));
const lineOf = (r: Repairs, op: RepairOp) => r.lines.find((l) => l.op === op);

test('photos: a hit its house declares, and that they do not show, is counted for nothing, and told as repaired since', () => {
  const r = declared(['Front End'], ['RUN & DRIVE'], { sight: sight() });
  assert.deepEqual([r.repairs.cost, r.repairs.lines, r.hard, r.hit], [0, [], undefined, undefined]);
  assert.deepEqual(r.repairs.noted.map((n) => [n.words, n.why]), [['Front End', 'past']]);
  assert.deepEqual(r.repairs.seen, { photos: 8, hits: [], around: true, intact: ['front'] });
  // One end intact, the other hit: each tells of itself.
  const both = declared(['FRONT & REAR'], ['RUN & DRIVE'], { sight: sight({ hits: [{ place: 'rear', force: 'light' }] }) });
  assert.deepEqual([both.repairs.seen?.intact, ops(both.repairs).includes('taillight'), ops(both.repairs).includes('headlight')], [['front'], true, false]);
  // Said to be hit all over, and nothing of it left: no total loss.
  const all = declared(['All Over'], ['RUN & DRIVE'], { sight: sight() });
  assert.deepEqual([all.wreck, all.repairs.cost, all.repairs.seen?.intact], [false, 0, ['front', 'rear', 'side']]);
});

test('photos: a hard hit takes what hard hits take, whether its house declares it or not', () => {
  // The cabin is not seen: nobody knows whether its airbags went off.
  const outside = sight({ seen: ['front', 'rear', 'left', 'right'], hits: HARD_FRONT });
  const said = declared(['Front End'], ['RUN & DRIVE'], { sight: outside });
  assert.deepEqual(costs(said.repairs), costs(declared(['Front End'], [], { severe: true }).repairs));
  assert.deepEqual([said.hit, said.hard, said.drives], [true, undefined, true], 'nothing is left unsaid');
  assert.deepEqual(costs(declared([], [], { sight: outside }).repairs), costs(said.repairs));
  assert.deepEqual(said.repairs.seen, { photos: 8, hits: HARD_FRONT, around: true, declared: ['Front End'] });
  assert.deepEqual([lineOf(said.repairs, 'radiator')?.said[0]?.words, lineOf(said.repairs, 'radiator')?.said[0]?.see], ['a hard hit at the front', 'front:hard']);
  // The cabin seen without one: none is counted.
  const inside = ops(declared([], [], { sight: sight({ hits: HARD_FRONT }) }).repairs);
  for (const op of ['airbag', 'srs', 'seat_belt'] as const) assert.deepEqual([ops(said.repairs).includes(op), inside.includes(op)], [true, false], op);
  // And one that went off is, whatever such hits usually take.
  const bags = declared([], [], { sight: sight({ hits: HARD_FRONT, airbags: 3 }) }).repairs;
  assert.deepEqual([costs(bags).airbag, costs(bags).srs, costs(bags).seat_belt], [usual('airbag', 3, 'B'), usual('srs', 1, 'B'), usual('seat_belt', 2, 'B')]);
});

test('photos: the parts seen damaged are counted as seen, those behind them as often as such a hit takes them', () => {
  const parts: Sight['parts'] = [{ part: 'front_bumper', state: 'missing', n: 1 }, { part: 'headlight', state: 'broken', n: 2 }, { part: 'bonnet', state: 'marked', n: 1 }];
  const hard = declared([], [], { sight: sight({ hits: HARD_FRONT, parts }) }).repairs;
  assert.deepEqual([costs(hard).bumper_new, costs(hard).headlight, costs(hard).panel_paint], [usual('bumper_new', 1, 'B'), usual('headlight', 2, 'B'), usual('panel_paint', 1, 'B')]);
  assert.deepEqual([lineOf(hard, 'headlight')?.odds, lineOf(hard, 'headlight')?.qty, lineOf(hard, 'headlight')?.said.map((s) => [s.code, s.words, s.see])], [undefined, [2, 2], [['photo', 'headlight', 'headlight']]]);
  const all = declared([], [], { severe: true, sight: null, usual: ['Front End'] }).repairs;
  assert.equal(costs(hard).radiator, costs(all).radiator);
  // A part such a hit takes that is not named: half as often.
  assert.equal(costs(hard).fender, round50(PRICES.fender.B[1] * 1.3 * 0.5));
  // Of a light hit, no other part that shows than those named.
  const light = declared([], [], { sight: sight({ hits: LIGHT_FRONT, parts: [{ part: 'front_bumper', state: 'broken', n: 1 }] }) }).repairs;
  assert.deepEqual([ops(light).includes('headlight'), ops(light).includes('fender'), ops(light).includes('crash_bar')], [false, false, true]);
  assert.ok(light.cost < declared(['Front End']).repairs.cost);
  // One that only left marks took nothing behind them.
  const marks = declared(['Front End'], [], { sight: sight({ hits: LIGHT_FRONT, parts: [{ part: 'front_bumper', state: 'marked', n: 1 }] }) }).repairs;
  assert.deepEqual(costs(marks), { bumper: usual('bumper', 1, 'B') });
});

test('photos: what they do not show is counted as its house declares it, and its force left unsaid', () => {
  const r = declared(['Front End', 'Rear End'], ['RUN & DRIVE'], { sight: sight({ seen: ['front', 'left'], hits: HARD_FRONT }) });
  const rear = costs(declared(['Rear End']).repairs);
  assert.deepEqual(r.repairs.seen?.unseen, ['rear']);
  for (const op of ['taillight', 'boot_lid', 'rear_panel'] as const) assert.equal(costs(r.repairs)[op], rear[op], op);
  // Both bumpers, one seen and one declared.
  assert.equal(costs(r.repairs).bumper_new, usual('bumper_new', 2, 'B'));
  // Only the force of the one they do not show is unknown: what they show is the same in both counts.
  assert.ok(r.hard && r.hard.cost > r.repairs.cost);
  assert.equal(costs(r.hard).radiator, costs(r.repairs).radiator);
  // A car said to be hit all over, its rear unseen: still more than what shows.
  const all = declared(['All Over'], ['RUN & DRIVE'], { sight: sight({ seen: ['front', 'left', 'right'] }) });
  assert.deepEqual([all.wreck, all.repairs.seen?.intact, all.repairs.seen?.unseen, ops(all.repairs).includes('taillight'), ops(all.repairs).includes('headlight')], [true, ['front', 'side'], ['rear'], true, false]);
});

test('photos: an end seen from one of its corners is not said intact: the hit its house declares there stays counted, and its force unsaid', () => {
  const corner = sight({ photos: 1, sharp: false, seen: ['front', 'left'] });
  const [r, without] = [declared(['Front End'], ['RUN & DRIVE'], { sight: corner }), declared(['Front End'], ['RUN & DRIVE'])];
  assert.deepEqual([costs(r.repairs), r.hard?.cost, r.repairs.noted], [costs(without.repairs), without.hard?.cost, []]);
  assert.deepEqual(r.repairs.seen, { photos: 1, hits: [], unseen: ['front'] });
  // Both corners seen, they tell; and a hit that shows from one of them is told as they show it.
  assert.deepEqual(declared(['Front End'], [], { sight: sight({ seen: ['front', 'left', 'right'] }) }).repairs.seen?.intact, ['front']);
  const light = declared(['Front End'], [], { sight: { ...corner, hits: LIGHT_FRONT } });
  assert.deepEqual([light.repairs.seen, light.hard], [{ photos: 1, hits: LIGHT_FRONT, declared: ['Front End'] }, undefined]);
  // Said to be hit all over, and seen from one corner: still a total loss, each end of it counted.
  const all = declared(['All Over'], ['RUN & DRIVE'], { sight: corner });
  assert.deepEqual([all.wreck, all.repairs.seen?.intact, all.repairs.seen?.unseen], [true, undefined, ['front', 'rear', 'side']]);
});

test('photos: dents its house declares and dents they show are the same ones: the more of the two', () => {
  const paint = (damage: string[], n: number) => costs(declared(damage, [], { sight: sight({ parts: n ? [{ part: 'door', state: 'marked', n }] : [] }) }).repairs).panel_paint;
  assert.equal(paint(['Minor Dent/Scratches'], 0), usual('panel_paint', 1.5, 'B'));
  assert.equal(paint(['Minor Dent/Scratches'], 1), usual('panel_paint', 1.5, 'B'));
  assert.equal(paint(['Minor Dent/Scratches'], 3), usual('panel_paint', 3, 'B'));
  assert.equal(paint([], 2), usual('panel_paint', 2, 'B'));
  // Nor does a car that rolled over lose its sides twice.
  const over = declared(['Rollover'], [], { sight: sight({ hits: [{ place: 'roof', force: 'hard' }, { place: 'side', force: 'hard', n: 2 }] }) });
  assert.deepEqual([costs(over.repairs), over.wreck], [costs(declared(['Rollover'], []).repairs), true]);
});

test('photos: what is told of them, once they show the body of the car', () => {
  const told = (damage: string[], over: Partial<Sight>) => declared(damage, ['RUN & DRIVE'], { sight: sight(over) }).repairs.seen;
  assert.deepEqual(told(['Front End', 'Minor Dent/Scratches'], { hits: HARD_FRONT, airbags: 2 }), { photos: 8, hits: HARD_FRONT, around: true, airbags: 2, declared: ['Front End'] });
  // No hit, but a scratched door.
  assert.deepEqual(told([], { parts: [{ part: 'door', state: 'marked', n: 1 }] }), { photos: 8, hits: [], around: true, marks: true });
  // One phrase names both ends: one of them was hit, the other is intact.
  assert.deepEqual(told(['FRONT & REAR'], { hits: HARD_FRONT }), { photos: 8, hits: HARD_FRONT, around: true, declared: ['FRONT & REAR'], intact: ['rear'] });
  // Not seen all around: nothing says that it was not hit on the other side.
  assert.deepEqual(told([], { seen: ['front', 'rear', 'left'] }), { photos: 8, hits: [] });
  // Of its cabin or its engine alone, nothing can be said of a hit.
  assert.equal(told(['Front End'], { seen: ['cabin', 'engine'] }), undefined);
  assert.equal(repairsOf(report([['Tyres', 'Front Tyre', 'EXPIRED']]), ROGUE, {}, false, sight({ seen: ['cabin'] })).seen, undefined);
});

test('photos: a burnt car, or one stripped of its parts, has no price', () => {
  for (const sign of ['burnt', 'stripped'] as const) assert.equal(declared([], [], { sight: sight({ signs: [sign] }) }).heavy.length, 1, sign);
  const worn = declared([], [], { sight: sight({ signs: ['rust', 'faded_paint'] }) });
  assert.deepEqual([worn.heavy, ops(worn.repairs).sort()], [[], ['faded_paint', 'rust']]);
});

test('photos beside a report: it stands, and a hard hit adds the parts it leaves out', () => {
  const said = report([['Exterior', 'Bumper', 'FRONT MISSING'], ['Exterior', 'Doors', 'FRONT LEFT DENT']]);
  const alone = repairsOf(said, ROGUE);
  assert.ok(ops(alone).includes('bumper_new'));
  // Nothing of a light hit, nor of a mark: an inspector saw more of them.
  const light = sight({ hits: LIGHT_FRONT, parts: [{ part: 'headlight', state: 'broken', n: 1 }, { part: 'boot', state: 'marked', n: 1 }], signs: ['rust'] });
  assert.deepEqual(repairsOf(said, ROGUE, {}, false, light), { ...alone, seen: { photos: 8, hits: LIGHT_FRONT, around: true } }, 'told, not counted');
  // A hard one: the lamp and the bonnet he left out; but what is behind the bumper, he looked at.
  const hard = repairsOf(said, ROGUE, {}, false, sight({ hits: HARD_FRONT, parts: [{ part: 'headlight', state: 'broken', n: 2 }, { part: 'boot', state: 'marked', n: 1 }] }));
  assert.deepEqual([costs(hard).headlight, costs(hard).bumper_new, ops(hard).includes('bonnet'), ops(hard).includes('radiator'), hard.seen], [usual('headlight', 2, 'B'), costs(alone).bumper_new, true, false, { photos: 8, hits: HARD_FRONT, around: true }]);
  assert.equal(costs(hard).panel_paint, costs(alone).panel_paint);
  // A report that tells of no part of it: all that such a hit takes.
  const silent = repairsOf(report([['Tyres', 'Front Tyre', 'EXPIRED']]), ROGUE, {}, false, sight({ hits: HARD_FRONT }));
  assert.ok(ops(silent).includes('radiator') && ops(silent).includes('bumper_new') && ops(silent).includes('tyre'));
});

test('photos: what they show sound is left out of what cars of its age usually need', () => {
  // Every inspected car needed tyres and a headlight; and, which no technical inspection asks for, two panels painted and a seat.
  const typical = typicalRepairs(times(TYPICAL_MIN, () => sample([sure('tyre', 2), sure('headlight'), sure('panel_paint', 2), sure('seat')], { cls: 'B' })));
  const of = (x: Sight | null) => withUsual(declared([], [], { sight: x }).repairs, typical, { year: 2014 }, 2026, true, x)!;
  const [tyres, lamp, paint, seat] = [usual('tyre', 2, 'B'), usual('headlight', 1, 'B'), usual('panel_paint', 2, 'B'), usual('seat', 1, 'B')];
  assert.deepEqual([of(null).cost, of(null).other?.cost], [tyres + lamp, paint + seat]);
  const clean = of(sight());
  assert.deepEqual([clean.cost, clean.other, clean.basis, clean.seen], [tyres, undefined, 'typical', { photos: 8, hits: [], around: true }]);
  // Small photos show a broken lamp, not a scratch nor a torn seat.
  assert.deepEqual([of(sight({ sharp: false })).cost, of(sight({ sharp: false })).other?.cost], [tyres, paint + seat]);
  // What they show is counted in its place, once.
  const marked = of(sight({ parts: [{ part: 'door', state: 'marked', n: 1 }] }));
  assert.deepEqual([marked.cost, marked.other?.cost, marked.basis], [tyres, usual('panel_paint', 1, 'B'), 'damage']);
});
