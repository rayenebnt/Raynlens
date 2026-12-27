// « Développeur » as the Raynlens site remembers it in its team's browser (../../prototype/src/extension/remembered.ts), for an extension
// put in the place of one that was removed. The code is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stepOf, type Category } from '../../prototype/src/extension/remembered.ts';

const NONE: Category = { code: '', hallsOff: false, auto: undefined };
const TEAM: Category = { code: 'TEST-CODE', hallsOff: false, auto: { mh: true, aq: false } };
/** As the site's storage gives it back. */
const kept = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

test('without a code nor a copy, there is nothing to do', () => {
  assert.equal(stepOf(NONE, false, null), null);
  assert.equal(stepOf(NONE, true, null), null);
});

test('the site remembers the code and what was turned on with it, again as soon as one of them changes', () => {
  assert.deepEqual(stepOf(TEAM, false, null), { write: TEAM });
  assert.equal(stepOf(TEAM, false, kept(TEAM)), null);
  for (const change of [{ code: 'TEST-CODA' }, { hallsOff: true }, { auto: { mh: true, aq: true } }]) {
    assert.deepEqual(stepOf({ ...TEAM, ...change }, false, kept(TEAM)), { write: { ...TEAM, ...change } });
  }
  // Nothing was ever turned on.
  const bare = { ...TEAM, auto: undefined };
  assert.equal(stepOf(bare, false, kept(bare)), null);
});

test('an extension without a code gets it back, with what was turned on', () => {
  assert.deepEqual(stepOf(NONE, false, kept(TEAM)), { give: TEAM });
  assert.deepEqual(stepOf(NONE, false, kept({ ...TEAM, hallsOff: true })), { give: { ...TEAM, hallsOff: true } });
  // Whatever stands in the copy, the switch is one.
  assert.deepEqual(stepOf(NONE, false, { code: 'TEST-CODE', hallsOff: 'no' }), { give: { code: 'TEST-CODE', hallsOff: false, auto: undefined } });
});

test('once the category was closed, or its code refused, the site forgets it and does not give it back', () => {
  assert.equal(stepOf(NONE, true, kept(TEAM)), 'forget');
  // Another code was typed since: it is remembered in its place.
  assert.deepEqual(stepOf({ ...TEAM, code: 'TEST-CODA' }, true, kept(TEAM)), { write: { ...TEAM, code: 'TEST-CODA' } });
});

test('what is no copy is forgotten', () => {
  for (const copy of ['TEST-CODE', 12, [], {}, { code: '' }, { code: 12 }]) assert.equal(stepOf(NONE, false, copy), 'forget');
});
