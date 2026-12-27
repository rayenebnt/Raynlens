// The repairs of a car in two groups, as the site and the extension tell them (prototype/src/lib/car.ts): those it needs
// to pass the technical inspection of the Emirates, which its costs count, and the others, told apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairsOf } from '../../collector/src/repairs.ts';
import { fixesOf, repairGroups, repairsSay } from '../../prototype/src/lib/car.ts';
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
  // The same from the damage a house declares, and the usual repairs of cars like it.
  const as = (r: Repairs, basis: Repairs['basis']): Repairs => ({ ...r, basis });
  assert.equal(says(as(said(['Front Tyre', 'EXPIRED']), 'damage')), 'tc.repDamageOne');
  assert.equal(says(as(said(['Paint', 'FADED']), 'damage')), 'tc.repDamageTest0');
  assert.equal(says(as(said(['Paint', 'OK']), 'damage')), 'tc.repDamageNone');
  assert.equal(says(as(said(['Paint', 'OK']), 'typical')), 'tc.repTypical');
});
