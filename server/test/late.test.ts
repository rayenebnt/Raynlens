// What the extension shows while the server does not answer (prototype/src/lib/late.ts): its last figures, with their age
// said once they are not of now, and none past a day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isKept, isLate } from '../../prototype/src/lib/late.ts';

const NOW = Date.parse('2027-01-04T08:00:00.000Z');
const ago = (minutes: number) => NOW - minutes * 60_000;

test('the last figures received are kept a day, and say their age after ten minutes', () => {
  // A server that starts again: nothing to say.
  assert.deepEqual([isKept(ago(2), NOW), isLate(ago(2), NOW)], [true, false]);
  assert.deepEqual([isKept(ago(10), NOW), isLate(ago(10), NOW)], [true, true]);
  assert.deepEqual([isKept(ago(23 * 60), NOW), isLate(ago(23 * 60), NOW)], [true, true]);
  assert.equal(isKept(ago(24 * 60), NOW), false);
  // Without a time, nothing is claimed.
  assert.deepEqual([isKept(NaN, NOW), isLate(NaN, NOW)], [false, false]);
});
