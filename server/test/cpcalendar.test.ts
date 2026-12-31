// Copart's calendar as the extension understands it (prototype/src/extension/cp-days.ts), and as the server takes it
// (collector/src/copart.ts cpCalendarOf): days and hours that are sure, or nothing is said.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpCalendarOf } from '../../collector/src/copart.ts';
import { calendarOf, clockOf, datesIn, hourOf, instantOf, isItsHour, linkOf, weekOf, yardOf, type Named } from '../../prototype/src/extension/cp-days.ts';
import { CP_CALENDAR, isCpCalendar } from '../../prototype/src/extension/cp.ts';

/** Friday the 15th of January 2027, noon in the Emirates. */
const NOW = Date.parse('2027-01-15T08:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (iso: string) => Date.parse(iso);
const iso = (ms: number) => new Date(ms).toISOString();
const DIC = 'DUBAI INDUSTRIAL CITY - Dubai';
const COURTS = 'Bank Repo Court Vehicles';
const day = (d: string) => at(`${d}T00:00:00.000Z`) / DAY;

/** What a page says, and that the server takes it as it is. */
const read = (named: Named[], span: Parameters<typeof calendarOf>[1] = { from: NOW - 4 * DAY, to: NOW + 17 * DAY }) => {
  const calendar = calendarOf(named, span);
  if (calendar) {
    const { house: _, ...said } = calendar;
    assert.deepEqual(cpCalendarOf({ ...calendar, now: 5, read: 5 }, NOW), { readAt: iso(NOW), from: null, to: null, ...said });
  }
  return calendar;
};

test('the address of the calendar, in its two languages', () => {
  const pages = [CP_CALENDAR, 'https://www.copartmea.com/ar/auctionCalendar', 'https://copartmea.com/auctioncalendar/?x=1', 'https://www.copartmea.com/auctionCalendars', 'https://www.copartmea.com/auctionDashboard', 'https://example.com/auctionCalendar', undefined];
  assert.deepEqual(pages.map(isCpCalendar), [true, true, true, false, false, false, false]);
});

test('the days of a week, whichever of the day and the month comes first', () => {
  const week = (from: string, way: (d: string, m: string, y: string) => string) =>
    Array.from({ length: 7 }, (_, i) => {
      const [y, m, d] = iso(at(`${from}T00:00:00.000Z`) + i * DAY).slice(0, 10).split('-') as [string, string, string];
      return way(d, m, y);
    });
  for (const from of ['2027-01-11', '2027-01-04', '2027-02-01', '2026-12-28'])
    for (const way of [(d: string, m: string, y: string) => `Monday ${d}/${m}/${y}`, (d: string, m: string, y: string) => `${Number(m)}/${Number(d)}/${y}`, (d: string, m: string, y: string) => `${d}.${m}.${y}`, (d: string, m: string, y: string) => `${y}-${m}-${d}`])
      assert.equal(weekOf(week(from, way)), day(from), `${from} ${way('1', '2', '2027')}`);
  const good = week('2027-01-11', (d, m, y) => `${d}/${m}/${y}`);
  // Too few of them; one that does not follow; one that is no day.
  assert.deepEqual([weekOf(good.slice(1)), weekOf([...good.slice(0, 6), '18/01/2027']), weekOf([...good.slice(0, 6), 'Sunday']), weekOf([])], [null, null, null, null]);
  assert.deepEqual([datesIn('31/02/2027'), datesIn('Monday'), datesIn('Lot 12/34/56789')], [[null, null], null, null]);
});

test('the hours of the table, by the clock it names', () => {
  assert.deepEqual(['02:00 PM', '2:00 pm', '12:00 AM', '12:30 p.m.', '14:00', '14:00:00', '9:15 AM'].map(hourOf), [840, 840, 0, 750, 840, 840, 555]);
  assert.deepEqual(['25:00', '13:00 PM', '02:00 PM sale', 'Auction 02:00 PM', '2 PM', '14:60', ''].map(hourOf), [null, null, null, null, null, null, null]);
  assert.deepEqual(['CET', 'cest', 'GST', 'GMT+4', 'UTC+05:30', '+03', 'GMT-1', 'GMT', 'Local', 'Gulf Standard Time'].map(clockOf), [60, 120, 240, 240, 330, 180, -60, 0, null, null]);
  const monday = day('2027-01-18');
  assert.deepEqual([instantOf(monday, 840, 60, NOW), instantOf(monday, 1020, 240, NOW), instantOf(monday, 780, -60, NOW)].map(iso), ['2027-01-18T13:00:00.000Z', '2027-01-18T13:00:00.000Z', '2027-01-18T14:00:00.000Z']);
  // By this browser's own clock, when the page names it, or one Raynlens does not know: its summer time comes on the last Sunday of March.
  const zone = process.env.TZ;
  try {
    process.env.TZ = 'Europe/Paris';
    const summer = day('2027-03-29');
    assert.deepEqual([instantOf(monday, 840, 60, NOW), instantOf(monday, 840, null, NOW), instantOf(summer, 900, 60, NOW), instantOf(summer, 900, 180, NOW)].map(iso), [
      '2027-01-18T13:00:00.000Z', '2027-01-18T13:00:00.000Z', '2027-03-29T13:00:00.000Z', '2027-03-29T12:00:00.000Z',
    ]);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test('an hour no sale starts at was misread', () => {
  const hours = ['2027-01-18T03:00', '2027-01-18T02:45', '2027-01-18T18:00', '2027-01-18T18:15', '2027-01-18T13:07', '2027-01-18T10:15'].map((t) => isItsHour(at(`${t}:00.000Z`)));
  assert.deepEqual(hours, [true, false, true, false, false, true]);
  assert.equal(isItsHour(NaN), false);
});

test('the address of the list of a sale says its yard and its start', () => {
  const start = at('2027-01-18T13:00:00.000Z');
  const list = `/saleListResult/470/2027-01-18?location=${encodeURIComponent(DIC)}&saleDate=${start}&qId=0`;
  assert.deepEqual([linkOf(list), linkOf(`https://www.copartmea.com${list}`), linkOf(`.${list}`), linkOf(list.slice(1))], Array.from({ length: 4 }, () => ({ yard: '470', at: start })));
  // No start, or one at an hour it cannot be: the yard alone.
  assert.deepEqual([linkOf('/saleListResult/472/2027-01-19'), linkOf(`/saleListResult/472/2027-01-19?saleDate=${start + 5 * 60_000}`), linkOf('/saleListResult/472/2027-01-19?saleDate=17')], Array.from({ length: 3 }, () => ({ yard: '472', at: null })));
  assert.deepEqual([linkOf('/salesListResult'), linkOf('/lot/70000001/x'), linkOf('')], [null, null, null]);
});

test('a yard is known by its number, or by its name; those of Oman and Bahrain are not kept', () => {
  assert.deepEqual([yardOf(DIC, null), yardOf(DIC, '470')], [{ place: DIC, yard: 470 }, { place: DIC, yard: 470 }]);
  assert.deepEqual([yardOf(COURTS, null), yardOf('Kizad - Abu Dhabi', null)], [{ place: COURTS, yard: 472 }, { place: 'Kizad - Abu Dhabi', yard: 471 }]);
  // The browser translates the page: the number tells, and the name is the house's own.
  assert.deepEqual(yardOf('CITÉ INDUSTRIELLE DE DUBAÏ', '470'), { place: DIC, yard: 470 });
  // Another yard, in an emirate its name tells; one that nothing places.
  assert.deepEqual([yardOf('EXAMPLE YARD - Sharjah', null), yardOf('EXAMPLE YARD - Sharjah', '473')], [{ place: 'EXAMPLE YARD - Sharjah', yard: null }, { place: 'EXAMPLE YARD - Sharjah', yard: 473 }]);
  assert.deepEqual([yardOf('Example Yard', null), yardOf('Example Yard', '473')], [null, null]);
  for (const [name, yard] of [['HALBAN - The Sultanate Of Oman', null], ['SAAR - Kingdom Of Bahrain', null], ['Example Yard', '475'], [DIC, '480'], ['Example Yard - Muscat', '491']] as const) assert.equal(yardOf(name, yard), 'abroad', name);
});

test('what a page announces, in the order of its sales, each once; the rest left out', () => {
  const [monday, tuesday, wednesday] = ['2027-01-18T13:00:00.000Z', '2027-01-19T10:15:00.000Z', '2027-01-20T10:15:00.000Z'].map(at) as [number, number, number];
  const said = [
    { name: COURTS, yard: null, at: wednesday },
    { name: DIC, yard: '470', at: monday },
    { name: DIC, yard: '470', at: monday },
    { name: 'HALBAN - The Sultanate Of Oman', yard: null, at: tuesday },
    { name: 'SAAR - Kingdom Of Bahrain', yard: null, at: null },
  ];
  const sales = [{ at: iso(monday), place: DIC, yard: 470 }, { at: iso(wednesday), place: COURTS, yard: 472 }];
  const [from, to] = [iso(NOW - 4 * DAY), iso(NOW + 17 * DAY)];
  assert.deepEqual(read(said), { house: 'cp', from, to, sales, unsure: [] });
  // Its list, without its days.
  assert.deepEqual(read(said, null), { house: 'cp', sales, unsure: [] });
  // A yard not known: the start of its sale is told, for its day to be left alone.
  assert.deepEqual(read([...said, { name: 'Example Yard', yard: null, at: tuesday }]), { house: 'cp', from, to, sales, unsure: [iso(tuesday)] });
  // One whose hour is not known, or cannot be: others may be missing, for all the page says.
  for (const lost of [null, monday + 5 * 60_000]) assert.deepEqual(read([...said, { name: DIC, yard: null, at: lost }]), { house: 'cp', sales, unsure: [] });
  assert.deepEqual([read([]), read([said[3]!]), read([{ name: 'Example Yard', yard: null, at: tuesday }])], [null, null, null], 'none in the Emirates');
});
