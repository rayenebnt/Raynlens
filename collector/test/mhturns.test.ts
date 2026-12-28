// When a sale of Marhaba is over, by the cars its lists say still wait for their turn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOK_MS, STILL_MS, stillOn, turnsAfter, turnsDue, waitsBy, type MhTurns } from '../src/mhturns.ts';

const day = (time: string) => `2026-12-18T${time}:00.000Z`;
const at = (time: string) => Date.parse(day(time));
const SALE = { id: 1874, startsAt: day('14:45') };
const from = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Whole readings of the lists, one after another: when, the cars they show, those that wait. What each says, and since when. */
function readings(...all: [time: string, shown: number[], waiting: number[]][]) {
  let turns: MhTurns | undefined;
  return all.map(([time, shown, waiting]) => {
    const read = turnsAfter(turns, SALE, shown.map((id) => ({ id, waits: waiting.includes(id) })), day(time));
    turns = read?.turns ?? turns;
    return read && (read.says ? `${read.says} ${read.since.slice(11, 16)}` : null);
  });
}

test('a car waits for its turn while its list says « Participating », however it is written', () => {
  assert.deepEqual(['Participating', 'PARTICIPATING - LIVE', 'Listed-Ready', 'Not participating', null].map(waitsBy), [true, true, false, false, false]);
});

test('a sale goes on while cars had their turn between two readings, and is over once none waits any more', () => {
  const all = from(1, 20);
  assert.deepEqual(
    readings(
      ['14:20', all, []],
      ['14:30', all, all],
      ['14:45', all, all],
      ['15:10', all, from(5, 20)],
      ['15:35', all, from(9, 20)],
      ['16:00', all, from(10, 20)],
      ['16:25', all, []],
      ['16:50', all, []],
    ),
    [null, null, null, 'on 14:45', 'on 15:10', null, 'over 16:25', 'over 16:25'],
    'one car alone may have been withdrawn; the end stays that of the first reading without any',
  );
});

test('it opens again when others come to wait; one or two do not count', () => {
  const all = from(1, 30);
  const sale = (more: number[]) => readings(['14:30', all, from(1, 20)], ['15:10', all, from(11, 20)], ['15:35', all, []], ['16:00', all, more], ['16:25', all, []]);
  assert.deepEqual(sale(from(21, 30)), [null, 'on 14:30', 'over 15:35', 'on 15:35', 'over 16:25']);
  assert.deepEqual(sale([21, 22]).slice(2), ['over 15:35', null, 'over 16:25']);
});

test('that word is believed only once it was seen to follow the turns', () => {
  const few = from(1, 20);
  assert.deepEqual(readings(['14:50', few, few], ['15:00', few, few], ['15:10', few, []], ['15:35', few, []]), [null, null, null, null], 'all at once, as the sale runs: no turn was seen');
  assert.deepEqual(readings(['14:20', few, few], ['14:40', few, from(4, 20)], ['15:10', few, []]), [null, null, null], 'cars withdrawn before the sale are no turns');
  const all = from(1, 200);
  assert.deepEqual(
    readings(['14:45', all, all], ['15:10', all, from(21, 200)], ['15:35', all, []], ['16:00', all, []]),
    [null, 'on 14:45', null, null],
    'far more of them in twenty-five minutes than a hall can sell: the lists no longer say it',
  );
  assert.deepEqual(readings(['14:20', all, all], ['14:40', all, from(4, 200)]), [null, null], 'nothing before the sale has begun');
});

test('few cars left that nobody calls up: over once nothing has moved for a while; longer with more of them; never with most still there', () => {
  const all = from(1, 100);
  const left = (n: number) => readings(['14:45', all, all], ['15:10', all, from(41, 100)], ['16:00', all, from(101 - n, 100)], ['16:40', all, from(101 - n, 100)], ['16:45', all, from(101 - n, 100)], ['17:30', all, from(101 - n, 100)]).slice(3);
  assert.deepEqual(left(5), [null, 'over 16:00', 'over 16:00'], 'forty-five minutes for five of them');
  assert.deepEqual(left(20), [null, null, 'over 16:00'], 'an hour and a half for twenty');
  assert.deepEqual(readings(['14:45', all, all], ['15:10', all, from(41, 100)], ['17:30', all, from(41, 100)]), [null, 'on 14:45', null], 'sixty of a hundred: a long break');
});

test('lists that show the cars of a sale no more say nothing of it; those sold and gone were not waiting', () => {
  const all = from(1, 100);
  assert.deepEqual(readings(['14:45', all, all], ['15:10', all, from(21, 100)], ['15:35', from(91, 100), []]), [null, 'on 14:45', null], 'dropped, after midnight say');
  assert.deepEqual(
    readings(['14:45', all, all], ['15:10', from(9, 100), from(21, 100)], ['15:35', from(17, 100), from(41, 100)], ['16:50', from(30, 100), []]),
    [null, 'on 14:45', 'on 15:10', 'over 16:50'],
  );
});

test('the pages where cars waited are looked at again between two whole readings, while the sale runs and is not over', () => {
  const turns = (over: Partial<MhTurns> = {}): MhTurns => ({ sale: 1874, at: day('15:10'), waiting: [5, 6], most: 20, turned: true, movedAt: day('15:10'), ...over });
  const due = (time: string, { sale = {}, its = {}, ends = [], looked = [] }: { sale?: object; its?: Partial<MhTurns>; ends?: [number, string][]; looked?: [number, number][] } = {}) =>
    turnsDue([{ ...SALE, abroad: false, ...sale }], new Map([[1874, turns(its)]]), new Map(ends), new Map(looked), at(time)).map((t) => t.sale);
  assert.deepEqual([due('15:14'), due('15:15')], [[], [1874]]);
  assert.equal(LOOK_MS, at('15:15') - at('15:10'));
  assert.deepEqual([due('15:20', { looked: [[1874, at('15:16')]] }), due('15:21', { looked: [[1874, at('15:16')]] })], [[], [1874]]);
  assert.deepEqual(due('15:30', { its: { waiting: [] } }), [], 'none waits');
  assert.deepEqual(due('15:30', { its: { turned: false } }), [], 'that word was not seen to follow the turns');
  assert.deepEqual([due('16:39'), due('16:40')], [[1874], []], 'nothing has moved for an hour and a half');
  assert.deepEqual([due('15:30', { ends: [[1874, day('15:20')]] }), due('15:30', { ends: [[1874, day('23:00')]] })], [[], [1874]], 'over; or put off');
  assert.deepEqual([due('15:30', { sale: { abroad: true } }), due('15:30', { sale: { off: day('15:00') } })], [[], []]);
  assert.deepEqual(due('15:30', { sale: { startsAt: day('15:45') } }), [], 'not begun');
  assert.deepEqual([stillOn(undefined, at('15:30')), stillOn(turns(), at('15:10') + STILL_MS - 1), stillOn(turns(), at('15:10') + STILL_MS)], [false, true, false]);
});
