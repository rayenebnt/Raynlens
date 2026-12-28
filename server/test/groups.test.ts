// The repairs of a car in two groups, as the site and the extension tell them (prototype/src/lib/car.ts): those it needs
// to pass the technical inspection of the Emirates, which its costs count, and the others, told apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairsOf } from '../../collector/src/repairs.ts';
import { fixesOf, isRough, repairGroups, repairsSay, wholeOf } from '../../prototype/src/lib/car.ts';
import type { Repairs } from '../../prototype/src/lib/lot.ts';

const NISSAN = { make: 'NISSAN', model: 'SUNNY', body: 'Sedan' };
/** The repairs of a made-up report, item by item with the inspector's words. */
const said = (...items: [string, string][]): Repairs =>
  repairsOf({ inspectedAt: '2026-12-01', items: items.map(([item, remark], i) => ({ code: String(i + 1), item, remark })) } as unknown as Parameters<typeof repairsOf>[0], NISSAN) as Repairs;

test('the counted repairs and the others are told apart, and only the first are said to be needed', () => {
  const both = said(['Front Tyre', 'EXPIRED'], ['Paint', 'FADED']);
  const { test: needed, others } = repairGroups(both.lines);
  assert.deepEqual([needed.map((l) => l.op), others.map((l) => l.op)], [['tyre'], ['faded_paint']]);
  assert.deepEqual([fixesOf(both), both.cost, both.other?.cost], [1, needed[0]!.cost, others[0]!.cost]);
  assert.ok(both.cost > 0 && both.other!.cost > 0);
});

test('the sentence that says where the repairs come from', () => {
  const says = (r: Repairs) => repairsSay(r);
  assert.equal(says(said(['Front Tyre', 'EXPIRED'], ['Paint', 'FADED'])), 'tc.repOne');
  assert.equal(says(said(['Front Tyre', 'EXPIRED'], ['Windshield', 'CRACKED'])), 'tc.rep');
  // Nothing the inspection asks for, but other repairs; then nothing at all.
  assert.equal(says(said(['Paint', 'FADED'])), 'tc.repTest0');
  assert.equal(says(said(['Paint', 'OK'])), 'tc.repNone');
  // Nothing sure, only what may need one.
  assert.equal(says(said(['Gear Box Visual', 'NOT CHECKED'])), 'tc.repCheck');
  // The damage a house declares, the usual repairs of cars like it, and a total loss.
  const as = (over: Partial<Repairs>): Repairs => ({ ...said(['Front Tyre', 'EXPIRED']), ...over });
  assert.equal(says(as({ basis: 'damage' })), 'tc.repDamage');
  assert.equal(says(as({ basis: 'typical', lines: [] })), 'tc.repTypical');
  // Damage nobody read yet, whatever else is known of the car.
  assert.deepEqual([says(as({ basis: 'typical', lines: [], unread: 'house' })), says(as({ basis: 'damage', unread: 'age' }))], ['tc.repUnread', 'tc.repUnreadAge']);
  assert.equal(says(as({ basis: 'damage', totalled: 'half' })), 'tc.repHalf');
  assert.equal(says(as({ basis: 'damage', totalled: 'least' })), 'tc.repLeast');
});

test('the whole repair: what is counted and the others; an estimate only when no inspector saw the car', () => {
  const both = said(['Front Tyre', 'EXPIRED'], ['Paint', 'FADED']);
  assert.deepEqual(wholeOf(both), { cost: both.cost + both.other!.cost, low: both.low + both.other!.low, high: both.high + both.other!.high });
  assert.deepEqual([isRough(both), isRough({ ...both, basis: 'damage' }), isRough({ ...both, totalled: 'half' }), isRough(null)], [false, true, true, false]);
  // What goes with the other repairs, and what the car may need, is not said to be sure.
  const more = said(['Shock Absorbers', 'FRONT OIL LEAK'], ['Gear Box Visual', 'NOT CHECKED']);
  assert.deepEqual([more.lines.map((l) => l.op).sort(), fixesOf(more)], [['alignment', 'diagnosis', 'gearbox', 'shocks'], 1]);
});
