// Al Qaryah's calendar as the extension understands it (prototype/src/extension/aq-days.ts), and as the server takes it
// (collector/src/alqaryah.ts aqCalendarOf): the days are sure, or nothing is said.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aqCalendarOf } from '../../collector/src/alqaryah.ts';
import { calendarOf, hourIn, runOf, yardIn } from '../../prototype/src/extension/aq-days.ts';

// Monday the 4th of January 2027, 14:00 in the Emirates.
const NOW = Date.parse('2027-01-04T10:00:00.000Z');
const at = (day: string) => Date.parse(`${day}T10:00:00.000Z`);
const SAJAA = 'ACA - Al Sajaa';
const IND2 = 'ACA - Ind 2';

interface Cell {
  n: number;
  weekday: number;
  lines: string[];
}
/** The cells of a page, from a day on: what is written under each day, by its date. */
const page = (from: string, days: number, said: Record<string, string[]> = {}): Cell[] =>
  Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.parse(from) + i * 86_400_000);
    return { n: date.getUTCDate(), weekday: date.getUTCDay(), lines: said[date.toISOString().slice(0, 10)] ?? [] };
  });
const read = (cells: Cell[], now = NOW) => {
  const calendar = calendarOf(
    runOf(cells, now).map(({ mark, day }) => ({ day, lines: mark.lines })),
    now,
  );
  // What it says, the server takes as it is.
  if (calendar) assert.deepEqual(aqCalendarOf(calendar, now), calendar);
  return calendar;
};

test('the calendar runs from today on, over the end of the month', () => {
  assert.deepEqual(read(page('2027-01-04', 35, { '2027-01-04': [SAJAA], '2027-01-05': [IND2], '2027-02-01': [SAJAA, 'Live'] })), {
    from: '2027-01-04',
    to: '2027-02-07',
    sales: [
      { day: '2027-01-04', place: SAJAA, time: null },
      { day: '2027-01-05', place: IND2, time: null },
      { day: '2027-02-01', place: SAJAA, time: null },
    ],
  });
});

test('the hour of a sale is told when the page gives it', () => {
  const calendar = read(page('2027-01-04', 14, { '2027-01-05': [IND2, 'Onsite & Online Auction (Tuesday)', '17:15:00'], '2027-01-06': [`${SAJAA} 5:45 PM`] }));
  assert.deepEqual(calendar?.sales, [
    { day: '2027-01-05', place: IND2, time: '17:15' },
    { day: '2027-01-06', place: SAJAA, time: '17:45' },
  ]);
  assert.deepEqual(['12:30 am', '12:30 PM', '9:05', '00:00:00', '25:10', '2027-01-04', 'Ind 2'].map(hourIn), ['00:30', '12:30', '09:05', null, null, null, null]);
});

test('a yard is known by its names, or kept as written; the rest is no sale', () => {
  assert.deepEqual(
    ['ACA - Al Sajaa', "Al Sajja'a", 'السجعة', 'ACA - Ind 2', 'Industrial Area 2', 'Ind. No. 2', 'ACA – Example Yard 18:00'].map(yardIn),
    [SAJAA, SAJAA, SAJAA, IND2, IND2, IND2, 'ACA - Example Yard'],
  );
  assert.deepEqual(['Holiday', 'Live', 'Onsite & Online Auction (Friday)', '2', 'call 050 123 4567'].map(yardIn), [null, null, null, null, null]);
});

test('the page may count its days on the clock of its visitor, begin with the next sale, or show the whole month', () => {
  const said = { '2027-01-02': [IND2], '2027-01-03': [SAJAA], '2027-01-08': [SAJAA] };
  assert.equal(read(page('2027-01-03', 28, said))?.from, '2027-01-03');
  assert.equal(read(page('2027-01-05', 28, said))?.from, '2027-01-05');
  assert.equal(read(page('2027-01-08', 28, said))?.from, '2027-01-08');
  // What is before yesterday is over: the server is told nothing of it.
  const days = (cells: Cell[]) => read(cells)?.sales.map((s) => s.day);
  assert.deepEqual(days(page('2027-01-01', 31, said)), ['2027-01-03', '2027-01-08']);
  assert.deepEqual(days(page('2026-12-27', 42, said)), ['2027-01-03', '2027-01-08']);
});

test('another month is not taken for this one', () => {
  const said = { '2026-12-08': [SAJAA], '2027-01-08': [SAJAA], '2027-02-08': [SAJAA], '2027-03-08': [SAJAA] };
  assert.ok(read(page('2027-01-01', 31, said)));
  assert.equal(read(page('2027-02-01', 28, said)), null);
  assert.equal(read(page('2026-12-01', 31, said)), null);
  // February 2027 and March begin on the same day of the week: the page of the one, looked at in the other.
  assert.equal(read(page('2027-02-01', 28, said), at('2027-03-05')), null);
  assert.equal(read(page('2027-03-01', 31, said), at('2027-02-10')), null);
  assert.deepEqual(read(page('2027-02-01', 28, said), at('2027-02-05'))?.sales, [{ day: '2027-02-08', place: SAJAA, time: null }]);
  assert.deepEqual(read(page('2027-03-01', 31, said), at('2027-03-05'))?.sales, [{ day: '2027-03-08', place: SAJAA, time: null }]);
});

test('days that are not sure say nothing', () => {
  const said = { '2027-01-08': [SAJAA], '2027-01-20': [IND2] };
  const good = page('2027-01-04', 28, said);
  // Under the wrong days of the week.
  assert.equal(read(good.map((c) => ({ ...c, weekday: (c.weekday + 1) % 7 }))), null);
  // A few numbers in a row.
  assert.equal(read(good.slice(0, 13)), null);
  // One day that does not read: the run on one side of it alone is told, and says where it begins.
  assert.deepEqual(read(good.filter((_, i) => i !== 6)), { from: '2027-01-11', to: '2027-01-31', sales: [{ day: '2027-01-20', place: IND2, time: null }] });
  assert.equal(read(good.filter((_, i) => i !== 13)), null);
});

test('other numbers of the page do not count', () => {
  const said = { '2027-01-08': [SAJAA], '2027-01-20': [IND2] };
  const good = page('2027-01-04', 35, said);
  const alone = read(good);
  const some = { n: 3, weekday: 2, lines: [] };
  assert.deepEqual(read([some, ...good.flatMap((c, i) => (i % 5 ? [c] : [c, { ...some, weekday: c.weekday }])), some]), alone);
  // The same calendar twice over, as a page made for two sizes of screen may hold it.
  assert.deepEqual(read([...good, ...good]), alone);
});

test('a calendar without a sale is not told: it would call off those already announced', () => {
  assert.equal(read(page('2027-01-04', 28)), null);
  assert.equal(read(page('2027-01-04', 28, { '2027-01-08': ['Holiday'] })), null);
});

test('no further ahead than the server looks', () => {
  const calendar = read(page('2027-01-04', 120, { '2027-01-08': [SAJAA], '2027-04-20': [IND2] }));
  assert.deepEqual([calendar?.to, calendar?.sales.length], ['2027-03-25', 1]);
});
