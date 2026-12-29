// The sales Marhaba's calendar shows ahead of their number, on made-up pages: made-up yards, days and hours.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.MH_GAP_MS = '1';
const NOW = Date.parse('2027-01-10T08:00:00.000Z');
mock.timers.enable({ apis: ['Date'], now: NOW });
const { createEngine } = await import('../src/engine.ts');
const { MH_PLAN, planAfter, plannedOf, readMonth } = await import('../src/mhweek.ts');
const { openStore } = await import('../src/store.ts');
const { mhSalesOf } = await import('../src/view.ts');
type DrawnDay = import('../src/mhweek.ts').DrawnDay;

const DAY = 86_400_000;
const after = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A sale as the page draws it, once for each size of screen. */
const card = (hour: string, title: string, number?: number) =>
  `<a class="group block" href="https://marhabaauctions.com/auctions/live${number ? `/${number}` : ''}"><div class="md:hidden"><span>${hour}</span><p title="${title}">${title}</p><p>${hour}</p></div>` +
  `<div class="hidden md:block"><img alt="${title}" src="/x.webp"/><span class="absolute">${hour}</span><p class="truncate" title="${title}">${title}</p>${number ? '<span><svg></svg>120</span>' : ''}</div></a>`;
/** The calendar of the month `title`, its first box on that day, with so many boxes and the sales `on` gives each. */
const month = (title: string, first: string, boxes: number, on: (day: string) => string[], over: { names?: string[]; before?: string; after?: string } = {}) =>
  `<html><body><main>${over.before ?? ''}<h2 class="text-xl">${title}</h2><button>Jump to today</button><div class="grid grid-cols-7">` +
  (over.names ?? NAMES).map((n) => `<div class="border-b"><span class="sm:hidden">${n[0]}</span><span class="hidden sm:inline">${n}</span></div>`).join('') +
  Array.from({ length: boxes }, (_, i) => after(first, i)).map((d) => `<div class="flex min-h-[72px]"><div class="mb-1 text-xs">${Number(d.slice(8))}</div><div class="space-y-1">${on(d).join('')}</div></div>`).join('') +
  `</div>${over.after ?? ''}</main><footer><div>31</div>${card('9:00 PM', 'Foot Yard — Dubai')}</footer></body></html>`;

/** Its week, made up: two yards on Tuesdays, one of them in the evening; nothing on Mondays; one abroad on Fridays. */
const WEEK: Record<number, string[]> = {
  0: [card('4:15 PM', 'North Yard — Ajman')],
  2: [card('4:15 PM', 'North Yard — Ajman'), card('8:05 PM', 'East Yard — Dubai')],
  3: [card('11:30 AM', 'South &amp; Co — Dubai')],
  4: [card('12:30 PM', 'North Yard — Ajman')],
  5: [card('5:00 PM', 'Oman Branch'), card('8:05 PM', 'East Yard — Dubai')],
  6: [card('4:15 PM', 'North Yard — Ajman')],
};
/** January 2027 as it draws it on a day: nothing up to that day, its sales for the thirty days after. */
const january = (today: string, on: Record<string, string[]> = {}, over = {}) =>
  month('January 2027', '2026-12-27', 42, (d) => (d <= today || d > after(today, 30) ? (on[d] ?? []) : (on[d] ?? WEEK[weekday(d)] ?? [])), over);
const on = (days: DrawnDay[] | null, day: string) => days?.find((d) => d.day === day)?.sales.map((s) => `${s.time} ${s.place}${s.numbered ? ' #' : ''}`);

test('the month it draws, box by box: the hour and the yard of each sale, those that have their number told apart, none abroad', () => {
  const days = readMonth(january('2027-01-10', { '2027-01-10': [card('4:15 PM', 'North Yard — Ajman', 1901)], '2027-01-12': [card('5:00 PM', 'Big sale — East Yard — Dubai', 1902), card('6:00 PM', 'Some Yard')] }));
  assert.deepEqual([days?.length, days?.[0]?.day, days?.at(-1)?.day], [42, '2026-12-27', '2027-02-06']);
  assert.deepEqual(on(days, '2027-01-09'), [], 'a day past has none left');
  assert.deepEqual(on(days, '2027-01-10'), ['16:15 North Yard, Ajman #']);
  assert.deepEqual(on(days, '2027-01-11'), []);
  assert.deepEqual(on(days, '2027-01-12'), ['17:00 Big sale, East Yard, Dubai #'], 'one whose yard does not say its country is left out');
  assert.deepEqual(on(days, '2027-01-13'), ['11:30 South & Co, Dubai']);
  assert.deepEqual(on(days, '2027-01-14'), ['12:30 North Yard, Ajman']);
  assert.deepEqual(on(days, '2027-01-15'), ['20:05 East Yard, Dubai'], 'not the one in Oman');
  assert.deepEqual(on(days, '2027-01-19'), ['16:15 North Yard, Ajman', '20:05 East Yard, Dubai']);
  assert.deepEqual(on(days, '2027-02-06'), ['16:15 North Yard, Ajman'], 'the last week goes on in the month after; the foot of the page is not in it');
});

test('a month whose weeks start on another day, or told by another title above; a page that is not made so is not read', () => {
  const monday = [...NAMES.slice(1), 'Sunday'];
  const days = readMonth(month('February 2027', '2027-02-01', 28, (d) => WEEK[weekday(d)] ?? [], { names: monday, before: '<h1>Car sales</h1><p>January 2027</p>' }));
  assert.deepEqual([days?.length, days?.[0]?.day, on(days, '2027-02-03')], [28, '2027-02-01', ['11:30 South & Co, Dubai']]);
  const drawn = january('2027-01-10');
  for (const [why, html] of Object.entries({
    'no title': drawn.replace('January 2027', 'This month'),
    'no names of days': drawn.replace(/Sunday|Monday/g, 'Day'),
    'another first day': month('January 2027', '2026-12-28', 42, () => []),
    'too few boxes': month('January 2027', '2026-12-27', 20, () => []),
    'the words in its data alone': `<html><body><script>${drawn.replace(/<\/?html>|<\/?body>/g, '')}</script></body></html>`,
    'another page': '<html><body><h2>No Live Auctions</h2></body></html>',
  }))
    assert.equal(readMonth(html), null, why);
  assert.equal(readMonth(january('2027-01-10', {}, { after: '<div>12</div><div>13</div>' }))?.length, 42, 'what comes after the last box is not one');
});

const said = (plan: ReturnType<typeof planAfter>, from: string, to = from) => plan?.days.filter(([d]) => d >= from && d <= to).map((d) => d.join(' '));

test('the sales to come: as drawn, then, after the month it shows, as the last ones of the same days of the week', () => {
  assert.equal(planAfter(null, null, NOW), null, 'nothing before it was read');
  const late = { '2027-01-31': [card('6:30 PM', 'North Yard — Ajman')], '2027-02-02': [card('4:15 PM', 'North Yard — Ajman', 1903)] };
  const plan = planAfter(null, readMonth(january('2027-01-10', late)), NOW);
  assert.deepEqual([plan?.read, plan?.days[0]?.[0], plan?.days.at(-1)?.[0]], ['2027-01-10', '2027-01-12', '2027-02-09'], 'thirty days, the day itself aside');
  assert.deepEqual(said(plan, '2027-01-12', '2027-01-13'), ['2027-01-12 16:15 North Yard, Ajman', '2027-01-12 20:05 East Yard, Dubai', '2027-01-13 11:30 South & Co, Dubai']);
  assert.deepEqual(said(plan, '2027-02-02'), [], 'one that has its number is no longer one of them');
  assert.deepEqual(said(plan, '2027-02-07', '2027-02-08'), ['2027-02-07 18:30 North Yard, Ajman'], 'the last Sunday drawn, not those before; no sale on Mondays');
  assert.deepEqual(said(plan, '2027-02-09'), ['2027-02-09 16:15 North Yard, Ajman', '2027-02-09 20:05 East Yard, Dubai'], 'a Tuesday as usual: not as the last one, whose sale has its number');
});

test('in the last days of a month, the days it does not draw are as those last seen, or as it publishes its week', () => {
  const eve = Date.parse('2027-01-30T08:00:00.000Z'); // a Saturday: the last week it draws goes to 6 February
  const few = readMonth(january('2027-01-30'));
  const published: [string, string][][] = [[['10:00', 'A, Dubai']], [['10:10', 'B, Dubai']], [['10:20', 'C, Dubai']], [['10:30', 'D, Dubai']], [['10:40', 'E, Dubai']], [], [['10:50', 'F, Dubai']]];
  // Everything was drawn once: nothing is taken from what it publishes.
  const known = planAfter(planAfter(null, readMonth(january('2027-01-10')), NOW), few, eve, published);
  assert.deepEqual(said(known, '2027-02-07', '2027-02-09'), ['2027-02-07 16:15 North Yard, Ajman', '2027-02-09 16:15 North Yard, Ajman', '2027-02-09 20:05 East Yard, Dubai']);
  // A Friday, first read then: that week it still draws two days, and says nothing of the others.
  const friday = Date.parse('2027-01-01T08:00:00.000Z');
  const two = readMonth(month('December 2026', '2026-11-29', 35, (d) => (d > '2027-01-01' ? WEEK[weekday(d)]! : [])));
  const first = planAfter(null, two, friday, published);
  assert.deepEqual(said(first, '2027-01-01', '2027-01-04'), ['2027-01-02 16:15 North Yard, Ajman', '2027-01-03 10:00 A, Dubai', '2027-01-04 10:10 B, Dubai']);
  assert.deepEqual(said(first, '2027-01-08', '2027-01-09'), ['2027-01-09 16:15 North Yard, Ajman'], 'the Saturday it drew, not the published one');
  // The last day of a month that ends its week: no day to come is drawn, and that is as it should be.
  const none = planAfter(first, readMonth(month('January 2028', '2027-12-26', 42, () => [])), Date.parse('2028-02-05T08:00:00.000Z'), published);
  assert.equal(none?.read, '2028-02-05');
});

test('a day without a sale may be a holiday: its day of the week is as before, unless it goes on', () => {
  const plan = (off: Record<string, string[]>) => planAfter(null, readMonth(january('2027-01-10', off)), NOW);
  const holiday = plan({ '2027-02-04': [] }); // the last Thursday it draws
  assert.deepEqual([said(holiday, '2027-02-04'), planAfter(holiday, readMonth(january('2027-01-12', { '2027-02-04': [] })), NOW + 2 * DAY)?.days.filter(([d]) => d === '2027-02-11').length], [[], 1]);
  const over = plan({ '2027-01-26': [], '2027-02-02': [] }); // no longer on Tuesdays
  assert.deepEqual(['2027-01-19', '2027-01-26', '2027-02-02', '2027-02-09'].map((d) => said(over, d)?.length), [2, 0, 0, 0]);
});

test('its own day may be the one before still: what it draws of today stays until then', () => {
  const night = Date.parse('2027-01-11T21:30:00.000Z'); // 12 January in Dubai, 11 where the page is drawn
  assert.deepEqual(said(planAfter(null, readMonth(january('2027-01-11')), night), '2027-01-12'), ['2027-01-12 16:15 North Yard, Ajman', '2027-01-12 20:05 East Yard, Dubai']);
  assert.deepEqual(said(planAfter(null, readMonth(january('2027-01-12')), night + 5 * 3_600_000), '2027-01-12'), []);
  // By its own clock, the last days of its month have nothing yet: those are not days without a sale.
  const last = planAfter(null, readMonth(january('2027-01-04')), Date.parse('2027-01-05T21:30:00.000Z'));
  assert.deepEqual(said(last, '2027-02-04', '2027-02-05'), ['2027-02-04 12:30 North Yard, Ajman', '2027-02-05 20:05 East Yard, Dubai']);
});

test('a calendar no longer drawn as we know it changes nothing for two weeks, then adds no day more', () => {
  const plan = planAfter(null, readMonth(january('2027-01-10')), NOW);
  for (const drawn of [null, readMonth(month('January 2027', '2026-12-27', 42, () => []))]) {
    const later = planAfter(plan, drawn, NOW + 10 * DAY);
    assert.deepEqual([later?.read, later?.week], ['2027-01-10', plan?.week]);
    assert.deepEqual(said(later, '2027-01-20', '2027-01-21'), ['2027-01-21 12:30 North Yard, Ajman'], 'of the day itself, only what is drawn');
    assert.equal(later?.days.at(-1)?.[0], '2027-02-19');
    assert.equal(planAfter(later, drawn, NOW + 15 * DAY), later);
  }
});

test('a sale planned leaves its place to the one that takes its number, and goes at its hour', () => {
  const plan = { days: [['2027-01-12', '16:15', 'Main Branch, Ind. Area 2, Sharjah'], ['2027-01-12', '20:05', 'Al Sajaa, Sharjah'], ['2027-01-13', '16:15', 'East Yard, Dubai']] as [string, string, string][], week: [], read: '2027-01-10' };
  const sale = (startsAt: string, branch: string | null, over = {}) => ({ startsAt, branch, abroad: false, ...over });
  const left = (sales: Parameters<typeof plannedOf>[1], now = NOW) => plannedOf(plan, sales, now).map((s) => `${s.at.slice(5, 16)} ${s.branch?.split(',')[0]}`);
  assert.deepEqual(plannedOf(plan, [], NOW)[0], { id: 202701120, at: '2027-01-12T12:15:00.000Z', endsAt: null, branch: 'Main Branch, Ind. Area 2, Sharjah', cars: null, shown: 0, planned: true });
  assert.equal(new Set(plannedOf(plan, [], NOW).map((s) => s.id)).size, 3);
  const all = ['01-12T12:15 Main Branch', '01-12T16:05 Al Sajaa', '01-13T12:15 East Yard'];
  assert.deepEqual(left([]), all);
  assert.deepEqual(left([sale('2027-01-12T15:00:00.000Z', '12 Some Road, Industrial Area-2, Sharjah, UAE')]), all.slice(1), 'its yard, at another hour');
  assert.deepEqual(left([sale('2027-01-12T12:15:00.000Z', 'Sharjah Al Sajaa Branch')]), [all[0], all[2]], 'the other yard, at the hour of the first');
  assert.deepEqual(left([sale('2027-01-12T15:30:00.000Z', null)]), [all[0], all[2]], 'one whose place is not known, by its hour');
  assert.deepEqual(left([sale('2027-01-13T12:15:00.000Z', 'East Yard, Dubai'), sale('2027-01-14T12:15:00.000Z', 'Al Sajaa')]), all.slice(0, 2), 'on its day alone');
  assert.deepEqual(left([sale('2027-01-12T12:15:00.000Z', null, { abroad: true }), sale('2027-01-12T16:05:00.000Z', 'Al Sajaa', { off: '2027-01-10T00:00:00.000Z' })]), all, 'neither one abroad nor one taken off');
  assert.deepEqual(left([], Date.parse('2027-01-12T12:15:00.000Z')), all.slice(1));
  assert.deepEqual(plannedOf(null, [], NOW), []);
});

test('the collector reads it with the calendar, keeps it, and tells it when it changes', async () => {
  const store = openStore(':memory:');
  const log: string[] = [];
  let told = 0;
  let page = january('2027-01-10');
  const data = (sales: object[]) => `<script>self.__next_f.push([1,${JSON.stringify(`7:["$","$L2a",null,{"initialAuctions":${JSON.stringify(sales)}}]\n`)}])</script>`;
  globalThis.fetch = (async (input: string | URL | Request) =>
    String(input).endsWith('/auctions/calendar') ? new Response(page + data([]), { status: 200 }) : new Response('no', { status: 404 })) as typeof fetch;
  const engine = createEngine(store, { marhaba: () => void (told += 1) }, (m) => log.push(m));
  const read = async (at: number) => {
    mock.timers.setTime(at);
    await engine.marhabaCalendar();
    return log.splice(0).filter((m) => /its calendar (?:shows \d+ sales more|is not drawn)/.test(m));
  };
  assert.deepEqual(await read(NOW), ['marhaba: its calendar shows 30 sales more ahead of their number, from 2027-01-12 to 2027-02-09']);
  assert.equal(told, 1);
  assert.deepEqual([await read(NOW + 11 * 60_000), told], [[], 1], 'the same: nothing to tell');
  const sales = () => mhSalesOf(store, [], Date.now()).sales;
  assert.deepEqual([sales().length, sales()[0]?.planned, sales()[0]?.at], [30, true, '2027-01-12T12:15:00.000Z']);
  // Tomorrow's has its number: known by it, it is one of the others.
  store.saveMhSale({ id: 1901, startsAt: '2027-01-12T12:15:00.000Z', endsAt: null, branch: 'North Yard, Ajman', total: 80, runs: {} }, new Date().toISOString());
  assert.deepEqual(sales().slice(0, 2).map((s) => [s.id, s.planned]), [[1901, undefined], [202701121, true]]);
  page = january('2027-01-11');
  assert.deepEqual([await read(NOW + DAY), told], [['marhaba: its calendar shows 31 sales more ahead of their number, from 2027-01-12 to 2027-02-10'], 2]);
  // A page made otherwise is said once, and what was known stays.
  page = '<html><body><h2>Calendar</h2></body></html>';
  const odd = await read(NOW + DAY + 11 * 60_000);
  assert.equal(odd.length, 1);
  assert.match(odd[0]!, /the month of its calendar is not drawn as Raynlens knows it/);
  page = '<html><body><h2>Calendar</h2><p>Another day</p></body></html>';
  assert.deepEqual([await read(NOW + DAY + 22 * 60_000), told, JSON.parse(store.meta(MH_PLAN)!).days.length], [[], 2, 31]);
  engine.stop();
});
