import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  autoOf, closedIn, heardIn, houseOf, isAuto, loadedAgain, NO_AUTO, noteOfWrong, NOTHING_OPENED, planOf, tabFor, toOpen, visited, visitsOf, waiting,
  type Auto, type Opened, type OwnTab, type Page, type Plan, type Room, type Seen, type Shown, type Situation, type Visits,
} from '../../prototype/src/extension/opening.ts';
import type { HallAhead } from '../../prototype/src/extension/passing.ts';
import type { HallSaleAhead } from '../../prototype/src/extension/remind.ts';

// The live rooms the team's browser opens by itself: which page, when, loaded again how often, closed when, and what the reader is told.
// What the browser does with it is in prototype/src/extension/opener.ts.

const SEC = 1_000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
/** 17:00 in the UAE. */
const START = Date.parse('2027-01-14T13:00:00.000Z');
const ALL: Auto = { mh: true, aq: true, gc: true };
const NUMBER = 'a1b2'.repeat(6);

const mh = (id = 1874, over: Partial<HallSaleAhead> = {}): HallSaleAhead => ({ house: 'mh', id, at: START, endsAt: START + 6 * HOUR, branch: 'Sharjah Al Sajaa Branch', cars: 120, ...over });
const aq = (over: Partial<HallSaleAhead> = {}): HallSaleAhead => ({ house: 'aq', id: 20270114, at: START, endsAt: null, branch: 'ACA - Al Sajaa', cars: 90, room: NUMBER, ...over });
/** Gulf Cars Auction's, whose room is known by the number of the sale (remind.ts). */
const gc = (over: Partial<HallSaleAhead> = {}): HallSaleAhead => ({ house: 'gc', id: 7001, at: START, endsAt: null, branch: 'Al Sajaa, Sharjah', cars: 60, room: '7001', ...over });
/** One announced long enough ahead for the calendar not to be asked. */
const LATER = aq({ id: 20270118, at: START + 4 * 24 * HOUR, cars: 0 });
const hall = (sale: string, empty: number | null, lane: string | null = null, alone: number | null = null): HallAhead => ({
  key: `${sale}${lane ? `-${lane}` : ''}`, house: houseOf(sale), sale, lane, empty, alone, pause: null, soon: [], left: [], unknown: 0,
});
const room = (sale: string, lane: string | null = null): Page => ({ purpose: 'room', house: houseOf(sale), sale, lane });
const THERE: Seen = { spot: 'there', front: false };
const nameOf = (p: Page) => (p.purpose === 'room' ? `${p.sale}${p.lane ? `-${p.lane}` : ''}` : p.purpose === 'list' ? `list ${p.sale}` : p.purpose);

/** The calendar was read an hour ago, and no list yet. */
const VISITS: Visits = { lists: {}, calendar: START - HOUR, refused: null };
const plan = (over: Partial<Situation> = {}): Plan =>
  planOf({ now: START + 5 * SEC, auto: ALL, sales: [mh()], known: true, halls: [], opened: NOTHING_OPENED, seen: new Map(), theirs: new Set(), visits: VISITS, ...over });

/** An evening in a browser: at each look the plan is carried out, as opener.ts does. */
function evening(world: { sales?: HallSaleAhead[]; auto?: Auto; halls?: (now: number, tabs: OwnTab[]) => HallAhead[] | null; seen?: (t: OwnTab, now: number) => Seen; page?: (t: OwnTab, now: number) => { rooms: Shown[]; theirs: Room[] }; heard?: (t: OwnTab, now: number) => string | null; quiet?: (now: number) => boolean; theirs?: Situation['theirs']; visits?: Visits }) {
  let opened: Opened = NOTHING_OPENED;
  let visits = world.visits ?? visitsOf(null, START);
  let last = 0;
  const did: string[] = [];
  const say = (now: number, what: string) => did.push(`${Math.round((now - START) / MIN)} ${what}`);
  return {
    did,
    get opened() {
      return opened;
    },
    change(f: (o: Opened) => Opened) {
      opened = f(opened);
    },
    until(from: number, to: number) {
      let looks = 0;
      for (let now = from; now <= to; ) {
        looks += 1;
        // What its rooms showed since the last look.
        for (const t of opened.tabs) {
          const shows = t.purpose === 'room' ? (world.heard?.(t, now) ?? null) : null;
          const page = t.purpose === 'room' ? world.page?.(t, now) : undefined;
          if (page) opened = { ...opened, tabs: heardIn(opened.tabs, t.tab, page.rooms, now - SEC, page.theirs) };
          else if (shows !== null) opened = { ...opened, tabs: heardIn(opened.tabs, t.tab, [{ sale: t.sale, lane: t.lane, shows }], now - SEC) };
          else if (t.purpose === 'room' && world.quiet?.(now)) opened = { ...opened, tabs: opened.tabs.map((o) => (o.tab === t.tab ? { ...o, quiet: 'all' } : o)) };
          else if (t.purpose !== 'room') opened = { ...opened, tabs: opened.tabs.map((o) => (o.tab === t.tab ? { ...o, heard: o.loaded + 9 * SEC } : o)) };
        }
        const p = planOf({
          now, auto: world.auto ?? ALL, sales: world.sales ?? [mh(), LATER], known: true, halls: world.halls?.(now, opened.tabs) ?? [], opened,
          seen: new Map(opened.tabs.map((t) => [t.tab, world.seen?.(t, now) ?? THERE])), theirs: world.theirs ?? new Set(), visits,
        });
        for (const page of p.open) {
          say(now, `open ${nameOf(page)}`);
          visits = visited(visits, page, now);
          opened = { ...opened, tabs: [...opened.tabs, tabFor(page, ++last, now)] };
        }
        for (const id of p.load) {
          say(now, `load ${nameOf(opened.tabs.find((t) => t.tab === id)!)}`);
          opened = { ...opened, tabs: opened.tabs.map((t) => (t.tab === id ? loadedAgain(t, now) : t)) };
        }
        for (const id of [...p.close, ...p.leave]) {
          say(now, `${p.close.includes(id) ? 'close' : 'leave'} ${nameOf(opened.tabs.find((t) => t.tab === id)!)}`);
          opened = { ...opened, tabs: opened.tabs.filter((t) => t.tab !== id) };
        }
        for (const w of p.warn) {
          say(now, `${w.sale} ${w.why}`);
          opened = { ...opened, wrong: { ...opened.wrong, [w.sale]: w.why } };
        }
        for (const sale of p.fine) {
          say(now, `${sale} fine`);
          const { [sale]: _, ...wrong } = opened.wrong;
          opened = { ...opened, wrong };
        }
        if (p.next === null) break;
        assert.ok(p.next > now, 'it never looks again at once');
        now = p.next;
      }
      return looks;
    },
  };
}

test('no room opens by itself before the reader asks for it, house by house', () => {
  // Kept by a version that knew two houses: the third is off until the reader turns it on.
  assert.deepEqual([autoOf(undefined), autoOf({ mh: true, aq: false }), autoOf({ mh: 1, aq: 'true', gc: 1 }), autoOf({ aq: true, ea: true }), autoOf(ALL)], [NO_AUTO, { ...NO_AUTO, mh: true }, NO_AUTO, { ...NO_AUTO, aq: true }, ALL]);
  assert.deepEqual([isAuto(NO_AUTO), isAuto({ ...NO_AUTO, gc: true })], [false, true]);
  const halls = [hall('mh-1874', START), hall('aq-20270114', START), hall('gc-7001', null, null, START)];
  const sales = [mh(), aq(), gc(), LATER];
  const visits: Visits = { ...VISITS, lists: { 'aq-20270114': [START - HOUR] } };
  const opens = (auto: Auto) => plan({ auto, halls, sales, visits }).open.map(nameOf);
  assert.deepEqual([NO_AUTO, { ...NO_AUTO, mh: true }, { ...NO_AUTO, aq: true }, { ...NO_AUTO, gc: true }, ALL].map(opens), [[], ['mh-1874'], ['aq-20270114'], ['gc-7001'], ['mh-1874', 'aq-20270114', 'gc-7001']]);
  assert.deepEqual([plan({ auto: NO_AUTO, halls, sales }).next, plan({ auto: NO_AUTO, halls, sales }).awake], [null, false], 'nor does it look, nor keep the computer awake');
});

test('the room opens as the sale starts, when nobody is in it; not before, nor a second time', () => {
  assert.deepEqual(plan({ now: START - 5 * MIN }).open, []);
  assert.deepEqual(plan({ halls: [hall('mh-1874', START)] }).open, [room('mh-1874')]);
  assert.deepEqual(plan({ halls: [hall('mh-1874', null)] }).open, [], 'somebody of the team is in it');
  assert.deepEqual(plan({ halls: null }).open, [], 'the server does not answer: nothing could be told of it');
  const world = evening({ halls: (now) => (now < START ? [] : [hall('mh-1874', now < START + 30 * SEC ? START : null)]), heard: (t, now) => String(now) });
  world.until(START - 40 * MIN, START + 90 * MIN);
  assert.deepEqual(world.did, ['0 open mh-1874']);
});

test('a page of Marhaba is loaded again until its sale starts, often at first, then less and less', () => {
  const world = evening({ halls: (now) => (now < START ? [] : [hall('mh-1874', START)]), quiet: () => true });
  const looks = world.until(START, START + 5 * HOUR);
  const at = world.did.filter((d) => d.endsWith('load mh-1874')).map((d) => Number(d.split(' ')[0]));
  assert.deepEqual(at.slice(0, 8), [2, 4, 6, 8, 10, 13, 16, 19]);
  assert.deepEqual([at.filter((m) => m <= 60).length, at.filter((m) => m > 60 && m <= 180).length, at.filter((m) => m > 180).length], [20, 12, 4]);
  assert.ok(looks <= 302, 'a look a minute');
  assert.deepEqual(world.did.filter((d) => !d.endsWith('load mh-1874')), ['0 open mh-1874'], 'a sale that starts late is nothing wrong');
  // It moves, then its page stops: loaded again soon, as at first.
  const [t] = heardIn(world.opened.tabs, 1, [{ ...room('mh-1874'), shows: '1:9000' }], START + 5 * HOUR);
  assert.equal(t!.again, 0);
  // The same car and the same bid as before it was loaded again: nothing has moved.
  assert.equal(heardIn([loadedAgain(t!, START + 6 * HOUR)], 1, [{ ...room('mh-1874'), shows: '1:9000' }], START + 6 * HOUR)[0]!.again, 1);
});

test('the page of a sale under way is left alone while somebody follows it, and while the reader looks at it', () => {
  const tab = tabFor(room('mh-1874'), 7, START);
  const now = START + 40 * MIN;
  const at = (empty: number | null, seen: Partial<Seen> = {}, its: Partial<OwnTab> = {}) =>
    plan({ now, opened: { ...NOTHING_OPENED, tabs: [{ ...tab, ...its }] }, halls: [hall('mh-1874', empty)], seen: new Map([[7, { ...THERE, ...seen }]]) }).load;
  assert.deepEqual([at(START), at(null), at(START, { front: true }), at(START, { spot: 'loading' }), at(START, { spot: 'refused' })], [[7], [], [], [], []]);
  // One that says no sale is live stays so until it is loaded again: they may have left the computer on it.
  assert.deepEqual(at(START, { front: true }, { quiet: 'all' }), [7]);
  assert.deepEqual(at(START, { front: true }, { quiet: 'own' }), [], 'it shows others: they may be watching one');
  assert.deepEqual(at(START, { front: true }, loadedAgain({ ...tab, quiet: 'all' }, START + 20 * MIN)), [], 'loaded again, it has not said so yet');
});

test('the page of a room of Al Qaryah, which starts by itself, is loaded again less and less, then every half hour', () => {
  const world = evening({ sales: [aq(), LATER], visits: { ...VISITS, lists: { 'aq-20270114': [START - HOUR] } }, halls: (now) => (now < START ? [] : [hall('aq-20270114', START)]) });
  world.until(START, START + 7 * HOUR);
  const did = world.did.filter((d) => !d.includes('list'));
  const later = [21, 41, ...Array.from({ length: 12 }, (_, i) => 71 + 30 * i)];
  assert.deepEqual(did, ['0 open aq-20270114', '4 load aq-20270114', '10 load aq-20270114', '15 aq-20270114 empty', ...later.map((m) => `${m} load aq-20270114`)]);
});

test('the room of Gulf Cars Auction opens at the hour of its sale, though the server follows the hall by itself; the reader is told when it does not show', () => {
  // The server says from its hour on that it follows it alone, then that somebody is there: this tab, once its room says where the hall stands.
  const over = START + 3 * HOUR;
  const going = (heard: boolean) => (now: number, tabs: OwnTab[]) =>
    now < START || now >= over ? [] : [hall('gc-7001', null, null, heard && tabs.some((t) => t.loaded < now - 20 * SEC) ? null : START)];
  const fine = evening({ sales: [gc(), LATER], halls: going(true), heard: (t, now) => (now < over ? String(now) : null) });
  fine.until(START - 2 * HOUR, START + 5 * HOUR);
  assert.deepEqual(fine.did, ['0 open gc-7001', '184 close gc-7001']);

  // Its room asks to sign in: told, when Marhaba's, whose bids the server has all the same, would not be.
  const away = evening({ sales: [gc(), LATER], halls: going(false), seen: () => ({ spot: 'away', front: false }) });
  away.until(START, START + 30 * MIN);
  assert.deepEqual(away.did, ['0 open gc-7001', '1 gc-7001 away', '5 load gc-7001', '15 load gc-7001']);
  // It shows no car: told as well, and loaded again.
  const empty = evening({ sales: [gc(), LATER], halls: going(false) });
  empty.until(START, START + 45 * MIN);
  assert.deepEqual(empty.did, ['0 open gc-7001', '4 load gc-7001', '10 load gc-7001', '15 gc-7001 empty', '20 load gc-7001', '40 load gc-7001']);
  // The page is turned down: told, and left alone until its next sale.
  const refused = evening({ sales: [gc(), LATER], halls: going(false), seen: () => ({ spot: 'refused', front: false }) });
  refused.until(START, START + 2 * HOUR);
  assert.deepEqual(refused.did, ['0 open gc-7001', '0 gc-7001 refused']);

  // The reader closed its tab: no other opens, and they are told that its bids are missing. No longer once somebody is there.
  const left = (h: HallAhead) => plan({ now: START + 10 * MIN, sales: [gc()], halls: [h], opened: { ...NOTHING_OPENED, left: { 'gc-7001': START + MIN } } });
  assert.deepEqual([left(hall('gc-7001', null, null, START)).open, left(hall('gc-7001', null, null, START)).warn], [[], [{ house: 'gc', sale: 'gc-7001', why: 'closed' }]]);
  assert.deepEqual([left(hall('gc-7001', null)).warn, left(hall('gc-7001', null)).resumed], [[], ['gc-7001']]);
  // In a room the reader opened themselves, nothing: theirs is given its four minutes.
  const theirs = new Set(['gc'] as const);
  assert.deepEqual([3, 4].map((m) => plan({ now: START + m * MIN, sales: [gc()], halls: [hall('gc-7001', null, null, START)], theirs }).open.length), [0, 1]);
  // The list of its cars and its calendar are the server's to read: neither opens here.
  assert.deepEqual(plan({ now: START - 30 * MIN, auto: { ...NO_AUTO, gc: true }, sales: [gc({ cars: 0 })], visits: visitsOf(null, START) }).open, []);
});

test('two sales of Marhaba the same evening: the second has its own tab, the first is not cut', () => {
  const second = mh(1875, { at: START + 90 * MIN });
  // Its page shows the sales under way as it was loaded: the first from ten minutes past its hour on, the second five minutes past its own.
  const shows = (t: OwnTab) => [...(t.loaded >= START + 10 * MIN ? ['mh-1874'] : []), ...(t.loaded >= START + 95 * MIN ? ['mh-1875'] : [])];
  const world = evening({
    sales: [mh(), second, LATER],
    halls: (now, tabs) =>
      [{ sale: 'mh-1874', at: START }, { sale: 'mh-1875', at: second.at }].flatMap(({ sale, at }) => (now < at ? [] : [hall(sale, tabs.some((t) => shows(t).includes(sale)) ? null : at)])),
    heard: (t, now) => (shows(t).includes(t.sale) ? String(now) : null),
    quiet: () => true,
  });
  world.until(START, START + 3 * HOUR);
  assert.deepEqual(world.did, ['0 open mh-1874', ...[2, 4, 6, 8, 10].map((m) => `${m} load mh-1874`), '90 open mh-1875', ...[92, 94, 96].map((m) => `${m} load mh-1875`)]);
});

test('two sales that start together: one page may show both, and what it leaves out a minute later has its own', () => {
  const halls = [hall('mh-1874', START), hall('mh-1875', START)];
  assert.deepEqual(plan({ halls }).open.map(nameOf), ['mh-1874']);
  const opened: Opened = { ...NOTHING_OPENED, tabs: [tabFor(room('mh-1874'), 7, START)] };
  const seen = new Map([[7, THERE]]);
  assert.deepEqual(plan({ now: START + 59 * SEC, halls, opened, seen }).open, []);
  assert.deepEqual(plan({ now: START + 60 * SEC, halls, opened, seen }).open.map(nameOf), ['mh-1875']);
  // Loaded again just now: it may show it.
  const both = plan({ now: START + 2 * MIN, halls, opened, seen });
  assert.deepEqual([both.load, both.open], [[7], []]);
});

test('a second sale that starts late, while the reader follows the first in a tab of theirs: one more tab, and nothing is told as wrong', () => {
  const second = mh(1875, { at: START + 90 * MIN });
  const from = START + 140 * MIN;
  const theirs = [room('mh-1874')];
  // Its page shows the first sale as soon as it is loaded, and the second one once it has begun.
  const world = evening({
    sales: [mh(), second, LATER],
    halls: (now, tabs) => [hall('mh-1874', null), ...(now < second.at ? [] : [hall('mh-1875', tabs.some((t) => t.loaded >= from) ? null : second.at)])],
    page: (t, now) => ({ rooms: ['mh-1874', ...(t.loaded >= from ? ['mh-1875'] : [])].map((sale) => ({ ...room(sale), shows: String(now) })), theirs }),
    theirs: new Set(['mh'] as const),
  });
  world.until(START + 60 * MIN, START + 4 * HOUR);
  assert.deepEqual(world.did, ['94 open mh-1875', ...[96, 98, 100, 102, 104, ...[...Array(12)].map((_, i) => 107 + 3 * i)].map((m) => `${m} load mh-1875`)]);
  assert.deepEqual(world.opened.tabs.map((t) => [t.sale, t.quiet]), [['mh-1875', null]]);
});

test("a page that shows another sale than its own becomes that one's tab, when it has none", () => {
  const first = tabFor(room('mh-1874'), 1, START);
  const later = { ...room('mh-1875'), shows: '3:9000' };
  const now = START + 95 * MIN;
  assert.deepEqual(heardIn([first], 1, [later], now).map((t) => [t.tab, t.sale, t.heard]), [[1, 'mh-1875', now]]);
  assert.deepEqual(heardIn([{ ...first, heard: now - SEC, shows: later.shows }], 1, [later], now).map((t) => t.sale), ['mh-1875'], 'at once, though it was just heard');
  // The other has its own: each keeps its sale, and the first still waits for its own.
  const two = [first, tabFor(room('mh-1875'), 2, START + 90 * MIN)];
  const waits = heardIn(two, 1, [later], now);
  assert.deepEqual(waits.map((t) => [t.tab, t.sale, t.heard, t.quiet]), [[1, 'mh-1874', null, 'own'], [2, 'mh-1875', null, null]], 'known to show others only');
  assert.equal(heardIn(waits, 1, [later], now + MIN), waits, 'and not written again');
  assert.equal(heardIn(waits, 1, [{ ...room('mh-1874'), shows: '1:500' }, later], now + MIN)[0]!.quiet, null);
  // So does a sale that the reader's own tab follows: it needs no other.
  assert.deepEqual(heardIn([first], 1, [later], now, [room('mh-1875')]).map((t) => [t.sale, t.heard, t.quiet]), [['mh-1874', null, 'own']]);
  assert.deepEqual(heardIn([first], 1, [later], now, [room('mh-1874')]).map((t) => t.sale), ['mh-1875']);
  assert.deepEqual(heardIn(two, 2, [later, { ...room('mh-1874'), shows: '1:500' }], now).map((t) => [t.tab, t.sale, t.heard]), [[1, 'mh-1874', null], [2, 'mh-1875', now]]);
  // A tab that is not one of its own, or not a room, or whose cars are of no sale known: nothing.
  assert.equal(heardIn(two, 1, [], now), two);
  assert.equal(heardIn(two, 9, [later], now), two);
  const list = [tabFor({ purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, 3, START)];
  assert.equal(heardIn(list, 3, [later], now), list);
});

test('what a room says every second is not written each time', () => {
  const now = START + 10 * MIN;
  const heard = heardIn([tabFor(room('mh-1874'), 1, START)], 1, [{ ...room('mh-1874'), shows: '1:9000' }], now);
  const says = (shows: string, after: number) => heardIn(heard, 1, [{ ...room('mh-1874'), shows }], now + after) !== heard;
  assert.deepEqual([says('1:9000', 9 * SEC), says('1:9000', 10 * SEC), says('1:9500', SEC)], [false, true, true]);
  assert.equal(heardIn([{ ...heard[0]!, quiet: 'all' }], 1, [{ ...room('mh-1874'), shows: '1:9000' }], now + SEC)[0]!.quiet, null);
});

test('a page of Al Qaryah shows the lanes of its sale: one it leaves out has its own', () => {
  const tabs = [tabFor(room('aq-20270114'), 1, START)];
  const sales = [aq(), LATER];
  const visits: Visits = { ...VISITS, lists: { 'aq-20270114': [START - HOUR] } };
  const now = START + 2 * MIN;
  // Opened on the first lane: "a" is its own.
  const heard = heardIn(tabs, 1, [{ sale: 'aq-20270114', lane: 'a', shows: '1:4000' }, { sale: 'aq-20270114', lane: 'b', shows: '41:500' }], now);
  assert.deepEqual(heard.map((t) => [t.lane, t.shows]), [['a', '1:4000']]);
  const at = (b: number | null, over: Partial<Situation> = {}) =>
    plan({ now: now + SEC, sales, visits, opened: { ...NOTHING_OPENED, tabs: heard }, halls: [hall('aq-20270114', null, 'a'), hall('aq-20270114', b, 'b')], seen: new Map([[1, THERE]]), ...over }).open.map(nameOf);
  assert.deepEqual([at(null), at(START)], [[], ['aq-20270114-b']]);
  assert.deepEqual(at(START, { opened: { ...NOTHING_OPENED, tabs } }), [], 'its page has shown nothing yet: neither lane may have started');
  // The first lane is over, the page goes on with the other: it is its tab from then on.
  assert.deepEqual(heardIn(heard, 1, [{ sale: 'aq-20270114', lane: 'b', shows: '60:7500' }], now + HOUR).map((t) => t.lane), ['b']);
});

test("the reader's own room comes first: another opens when it has followed nothing for four minutes", () => {
  const at = (now: number) => plan({ now, halls: [hall('mh-1874', START)], theirs: new Set(['mh'] as const) }).open.length;
  assert.deepEqual([at(START + 4 * MIN - 1), at(START + 4 * MIN)], [0, 1]);
  assert.equal(plan({ halls: [hall('mh-1874', START)], theirs: new Set(['aq'] as const) }).open.length, 1, 'that of another house says nothing of this one');
});

test('the reader closes a tab: no other opens for that sale, and they are told that nobody follows it', () => {
  const two = [tabFor(room('mh-1874'), 7, START), tabFor({ purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, 8, START)];
  const opened: Opened = { ...NOTHING_OPENED, tabs: two };
  const closed = closedIn(opened, 7, START + MIN);
  assert.deepEqual([closed.tabs.map((t) => t.tab), closed.left], [[8], { 'mh-1874': START + MIN }]);
  assert.deepEqual([closedIn(opened, 8, START).tabs.length, closedIn(opened, 8, START).left], [1, {}], 'the list of the cars has served');
  assert.equal(closedIn(opened, 9, START), opened);
  assert.deepEqual(closedIn({ ...opened, left: { 'mh-1875': START } }, 7, START + MIN).left, { 'mh-1875': START, 'mh-1874': START + MIN });

  const left = { ...closed, tabs: [] };
  const at = (halls: HallAhead[], minutes: number, over: Partial<Opened> = {}) => plan({ now: START + minutes * MIN, halls, opened: { ...left, ...over } });
  const both = at([hall('mh-1874', START), hall('mh-1875', START)], 3);
  assert.deepEqual([both.open.map(nameOf), both.warn], [['mh-1875'], [{ house: 'mh', sale: 'mh-1874', why: 'closed' }]]);
  // Once; and until somebody follows it, or it is over.
  const wrong = { 'mh-1874': 'closed' } as const;
  const told = at([hall('mh-1874', START)], 4, { wrong });
  assert.deepEqual([told.open, told.warn, told.fine, told.resumed], [[], [], [], []]);
  assert.deepEqual([at([], 60, { wrong }).fine, at([], 60, { wrong }).resumed], [['mh-1874'], []]);
});

test('a sale whose tab the reader had closed opens by itself again once somebody has followed it since', () => {
  const at = (halls: HallAhead[], seconds: number) =>
    plan({ now: START + seconds * SEC, halls, opened: { ...NOTHING_OPENED, left: { 'mh-1874': START }, wrong: { 'mh-1874': 'closed' } } });
  // The server takes a while to know that a tab is gone.
  assert.deepEqual([at([hall('mh-1874', null)], 149).resumed, at([hall('mh-1874', null)], 150).resumed], [[], ['mh-1874']]);
  assert.deepEqual(at([hall('mh-1874', null)], 150).fine, ['mh-1874']);
  // Of two lanes, one that nobody follows is still theirs to open.
  assert.deepEqual(at([hall('mh-1874', null, 'a'), hall('mh-1874', START, 'b')], 150).resumed, []);
});

test('the server follows a hall of Marhaba by itself: its room opens all the same, and nothing is told as wrong', () => {
  const alone = (sale = 'mh-1874', since = START) => hall(sale, null, null, since);
  assert.deepEqual(plan({ halls: [alone()] }).open.map(nameOf), ['mh-1874']);
  // One whose room is not open yet: there is nothing to open.
  assert.deepEqual(plan({ halls: [hall('mh-1874', null)] }).open, []);
  // The reader has a room of that house open: it has its four minutes there too.
  const theirs = new Set(['mh'] as const);
  assert.deepEqual([3, 4].map((m) => plan({ now: START + m * MIN, halls: [alone()], theirs }).open.length), [0, 1]);

  // Its tab is loaded again as any other; of one that asks to sign in, that is turned down or that shows nothing, the reader hears nothing.
  const mine = tabFor(room('mh-1874'), 7, START);
  const look = (spot: Seen['spot'], minutes: number, halls: HallAhead[], opened: Partial<Opened> = {}) =>
    plan({ now: START + minutes * MIN, halls, opened: { ...NOTHING_OPENED, tabs: [mine], ...opened }, seen: new Map([[7, { spot, front: false }]]) });
  assert.deepEqual([look('there', 1, [alone()]).load, look('there', 2, [alone()]).load], [[], [7]]);
  for (const [spot, why] of [['away', 'away'], ['refused', 'refused'], ['there', 'empty']] as const) {
    assert.deepEqual(look(spot, 20, [hall('mh-1874', START)]).warn.map((w) => w.why), [why]);
    assert.deepEqual(look(spot, 20, [alone()]).warn, []);
    // What was told is no longer so.
    assert.deepEqual(look(spot, 20, [alone()], { wrong: { 'mh-1874': why } }).fine, ['mh-1874']);
  }

  // The reader closed it: no other opens for that sale, as long as only the server follows it.
  const left = (halls: HallAhead[]) => plan({ now: START + 20 * MIN, halls, opened: { ...NOTHING_OPENED, left: { 'mh-1874': START } } });
  assert.deepEqual([left([alone()]).open, left([alone()]).warn, left([alone()]).resumed], [[], [], []]);
  assert.deepEqual(left([hall('mh-1874', null)]).resumed, ['mh-1874']);
});

test('once the sale is over its tab is closed, a little later; not the one the reader looks at, nor went elsewhere with', () => {
  const over = START + 3 * HOUR;
  const world = evening({ halls: (now) => (now < START || now >= over ? [] : [hall('mh-1874', null)]), heard: (t, now) => (now < over ? String(now) : null) });
  world.change((o) => ({ ...o, tabs: [tabFor(room('mh-1874'), 1, START)] }));
  world.until(START, START + 5 * HOUR);
  assert.deepEqual(world.did, ['184 close mh-1874']);

  const opened: Opened = { ...NOTHING_OPENED, tabs: [{ ...tabFor(room('mh-1874'), 7, START), looked: START + HOUR }] };
  const at = (seen: Seen, halls: HallAhead[] | null = []) => {
    const p = plan({ now: over, opened, halls, seen: new Map([[7, seen]]) });
    return [p.close, p.leave];
  };
  assert.deepEqual([at(THERE), at({ ...THERE, front: true }), at({ spot: 'away', front: false }), at(THERE, null)], [[[7], []], [[], []], [[], [7]], [[], []]]);
  // The switch turned off meanwhile: the tab is still closed at the end.
  assert.deepEqual(plan({ now: over, opened, auto: NO_AUTO, seen: new Map([[7, THERE]]) }).close, [7]);
});

test('a house that asks to sign in: the reader is told once, and the room opens once they have', () => {
  let signed = false;
  const world = evening({ halls: (now, tabs) => [hall('mh-1874', signed && tabs.some((t) => t.loaded > START + 30 * MIN) ? null : START)], seen: (t) => ({ spot: signed && t.loaded > START + 30 * MIN ? 'there' : 'away', front: false }) });
  world.until(START, START + 30 * MIN);
  assert.deepEqual(world.did, ['0 open mh-1874', '1 mh-1874 away', '5 load mh-1874', '15 load mh-1874']);
  // They sign in there, then come away from the tab.
  signed = true;
  world.change((o) => ({ ...o, tabs: o.tabs.map((t) => ({ ...t, looked: START + 31 * MIN })) }));
  world.did.length = 0;
  world.until(START + 31 * MIN, START + 60 * MIN);
  assert.deepEqual(world.did, ['34 load mh-1874', '35 mh-1874 fine'], 'not at once: they may be fetching a code');

  // They looked at it, and did not sign in: once more a little later, then seldom, as before.
  const unsigned = evening({ halls: () => [hall('mh-1874', START)], seen: () => ({ spot: 'away', front: false }) });
  unsigned.until(START, START + 30 * MIN);
  unsigned.change((o) => ({ ...o, tabs: o.tabs.map((t) => ({ ...t, looked: START + 31 * MIN })) }));
  unsigned.did.length = 0;
  unsigned.until(START + 31 * MIN, START + 80 * MIN);
  assert.deepEqual(unsigned.did, ['34 load mh-1874', '74 load mh-1874']);
});

test('a room that shows no car of a sale is told after a quarter of an hour, not when the house says that no sale is live', () => {
  const at = (over: Partial<OwnTab>, minutes: number) => {
    const t = { ...tabFor(room('mh-1874'), 7, START), loaded: START + (minutes - 1) * MIN, ...over };
    return plan({ now: START + minutes * MIN, opened: { ...NOTHING_OPENED, tabs: [t] }, halls: [hall('mh-1874', START)], seen: new Map([[7, THERE]]) }).warn.map((w) => w.why);
  };
  assert.deepEqual([at({}, 14), at({}, 15), at({ quiet: 'all' }, 15), at({ quiet: 'own' }, 15), at({ heard: START + MIN }, 60), at({ loaded: START + 15 * MIN - SEC }, 15)], [[], ['empty'], [], [], [], []]);
});

test('a house that turns the page down is left alone', () => {
  const opened: Opened = { ...NOTHING_OPENED, tabs: [tabFor(room('mh-1874'), 7, START)] };
  const p = plan({ now: START + HOUR, opened, halls: [hall('mh-1874', START)], seen: new Map([[7, { spot: 'refused', front: false }]]) });
  assert.deepEqual([p.load, p.open, p.warn], [[], [], [{ house: 'mh', sale: 'mh-1874', why: 'refused' }]]);
  // Al Qaryah turned its list down in the afternoon: neither its room nor another list is opened that evening.
  const visits: Visits = { ...VISITS, refused: START - 2 * HOUR };
  const q = plan({ sales: [aq()], halls: [hall('aq-20270114', START)], visits });
  assert.deepEqual([q.open, q.warn.map((w) => w.why)], [[], ['refused']]);
  assert.equal(plan({ sales: [aq()], halls: [hall('aq-20270114', START, 'a'), hall('aq-20270114', START, 'b')], visits }).warn.length, 1, 'told for the sale, not for each of its lanes');
  const before = (refused: number | null) => plan({ now: START - 30 * MIN, sales: [aq()], visits: { lists: {}, calendar: null, refused } }).open.map(nameOf);
  assert.deepEqual([before(null), before(START - 2 * HOUR)], [['list aq-20270114'], []]);
  assert.deepEqual(plan({ sales: [aq()], halls: [hall('aq-20270114', START)], visits, now: START + 11 * HOUR }).open.map(nameOf), ['aq-20270114']);
});

test("Al Qaryah's list is opened once in the hour before its sale, and a few times during it; earlier that day too, while the site has none of its cars", () => {
  const opens = (sale: HallSaleAhead, from: number, to: number) => {
    const world = evening({ sales: [sale, LATER], halls: (now) => (now < START ? [] : [hall('aq-20270114', null)]) });
    world.until(from, to);
    return world.did.filter((d) => d.includes('list'));
  };
  assert.deepEqual(opens(aq(), START - 30 * HOUR, START), ['-60 open list aq-20270114', '-59 close list aq-20270114']);
  assert.deepEqual(opens(aq(), START - 20 * MIN, START), ['-20 open list aq-20270114', '-19 close list aq-20270114'], 'the browser was closed until then');
  // The order of the cars changes while they sell.
  const during = (from: number) => opens(aq(), from, START + 9 * HOUR).filter((d) => d.includes('open')).map((d) => Number(d.split(' ')[0]));
  assert.deepEqual([during(START), during(START + 90 * MIN), during(START + 5 * HOUR)], [[20, 120, 240, 360], [90, 120, 240, 360], [300, 360]]);
  assert.deepEqual(opens(aq(), START + 11 * HOUR, START + 12 * HOUR), [], 'it is over');
  assert.deepEqual(opens(aq({ endsAt: START + 30 * MIN }), START + 3 * HOUR, START + 5 * HOUR), [], 'and so is one whose end is well past');
  const bare = opens(aq({ cars: 0 }), START - 30 * HOUR, START + 10 * MIN).filter((d) => d.includes('open')).map((d) => Number(d.split(' ')[0]));
  assert.deepEqual(bare, [-1200, -900, -600, -300, -60, -50, -40, -30]);
  // One page at a time: the calendar is still open.
  const calendar = tabFor({ purpose: 'calendar', house: 'aq', sale: '', lane: null }, 7, START - 30 * MIN - 5 * SEC);
  const at = (opened: Opened) => plan({ now: START - 30 * MIN, sales: [aq()], opened, seen: new Map([[7, THERE]]), visits: { ...VISITS, calendar: calendar.at } }).open.map(nameOf);
  assert.deepEqual([at(NOTHING_OPENED), at({ ...NOTHING_OPENED, tabs: [calendar] })], [['list aq-20270114'], []]);
  // The number of its room is still missing at the hour.
  assert.deepEqual(opens(aq({ room: undefined }), START, START + 90 * MIN).filter((d) => d.includes('open')).length, 4);
});

test("Al Qaryah's list is opened again once two cars in a row are not known to the site, and that of a later sale waits for the end of this one", () => {
  const opens = (sales: HallSaleAhead[], unknown: (now: number) => number, to: number, lists: Visits['lists'] = { 'aq-20270114': [START - HOUR] }) => {
    const world = evening({
      sales,
      halls: (now) => (now < START ? [] : [{ ...hall('mh-1874', null), unknown: 6 }, hall('aq-20270114', null, 'a'), { ...hall('aq-20270114', null, 'b'), unknown: unknown(now) }]),
      visits: { ...VISITS, lists },
    });
    world.until(START, to);
    return world.did.filter((d) => d.includes('open list')).map((d) => `${d.split(' ')[0]} ${d.split(' ').at(-1)}`);
  };
  const set = [20, 120, 240, 360].map((m) => `${m} aq-20270114`);
  const at = (from: number, to: number, n: number) => (now: number) => (now >= START + from * MIN && now < START + to * MIN ? n : 0);
  assert.deepEqual(opens([aq(), LATER], at(60, 80, 1), START + 9 * HOUR), set, 'one alone may not be on that list');
  assert.deepEqual(opens([aq(), LATER], at(60, 80, 2), START + 90 * MIN), ['20 aq-20270114', '60 aq-20270114']);
  assert.deepEqual(opens([aq(), LATER], at(30, 80, 2), START + 90 * MIN), ['20 aq-20270114', '50 aq-20270114'], 'half an hour after the last time');
  assert.deepEqual(opens([aq(), LATER], at(70, 125, 2), START + 130 * MIN), ['20 aq-20270114', '70 aq-20270114', '100 aq-20270114', '120 aq-20270114']);
  // Whatever comes up, so many times and no more.
  assert.equal(opens([aq(), LATER], () => 6, START + 9 * HOUR).length, 8);
  // It has begun a little before its hour.
  const early = (unknown: number) => plan({ now: START - 5 * MIN, sales: [aq()], halls: [{ ...hall('aq-20270114', null), unknown }], visits: { ...VISITS, lists: { 'aq-20270114': [START - HOUR] } } });
  assert.deepEqual([early(1).open, early(2).open.map(nameOf)], [[], ['list aq-20270114']]);

  // The page shows the sale under way: that of the next day is looked for once it is over.
  const next = aq({ id: 20270115, at: START + 24 * HOUR, cars: 0 });
  assert.deepEqual(opens([aq(), next, LATER], () => 0, START + 9 * HOUR), set);
  assert.deepEqual(opens([aq({ endsAt: START + HOUR }), next, LATER], () => 0, START + 7 * HOUR), ['20 aq-20270114', '120 aq-20270114', '240 aq-20270115']);
  assert.deepEqual(opens([mh(), next, LATER], () => 0, START + 5 * HOUR), ['240 aq-20270115'], 'a sale of another house is no matter');
  // Never past the hour before its own.
  const soon = aq({ id: 20270115, at: START + 5 * HOUR + 10 * MIN, cars: 0 });
  assert.equal(opens([aq(), soon, LATER], () => 0, START + 5 * HOUR).find((o) => o.endsWith('15')), '250 aq-20270115');
});

test('without the number of its room, or without its cars, a sale of Al Qaryah cannot be followed: the reader is told', () => {
  const visits: Visits = { ...VISITS, lists: { 'aq-20270114': [START - HOUR] } };
  const unknown = (now: number) => {
    const p = plan({ now, sales: [aq({ room: undefined })], halls: [hall('aq-20270114', START)], visits });
    return [p.open.filter((o) => o.purpose === 'room').length, p.warn.map((w) => w.why)];
  };
  assert.deepEqual([unknown(START + 14 * MIN), unknown(START + 15 * MIN)], [[0, []], [0, ['unknown']]]);

  const world = evening({ sales: [aq({ cars: 0 }), LATER] });
  world.until(START - HOUR, START + 15 * MIN);
  assert.deepEqual(world.did.filter((d) => !d.includes('close')), [...[-60, -50, -40, -30].map((m) => `${m} open list aq-20270114`), '-29 aq-20270114 cars'], 'told once, when nothing more is to be tried');
  // Not while its list is open once more, nor when the server has not said what it has.
  const list = tabFor({ purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, 7, START - 20 * MIN - 5 * SEC);
  const tried: Visits = { ...VISITS, lists: { 'aq-20270114': [START - HOUR, START - 50 * MIN, START - 40 * MIN, list.at] } };
  const told = (over: Partial<Situation> = {}) => plan({ now: START - 20 * MIN, sales: [aq({ cars: 0 })], visits: tried, ...over }).warn.map((w) => w.why);
  assert.deepEqual([told(), told({ opened: { ...NOTHING_OPENED, tabs: [list] }, seen: new Map([[7, THERE]]) }), told({ known: false })], [['cars'], [], []]);
  const wrong = { ...NOTHING_OPENED, wrong: { 'aq-20270114': 'cars' } } as const;
  const fine = (cars: number, over: Partial<Situation> = {}) => plan({ now: START - 20 * MIN, sales: [aq({ cars })], opened: wrong, visits, ...over }).fine;
  assert.deepEqual([fine(0), fine(90), fine(90, { known: false })], [[], ['aq-20270114'], []]);
});

test("Al Qaryah's calendar is opened when few of its sales are known, once a day at most", () => {
  const world = evening({ sales: [aq({ at: START + 40 * HOUR })] });
  world.until(START - 24 * HOUR, START + 19 * HOUR);
  assert.deepEqual(world.did.map((d) => d.split(' ').slice(1).join(' ')), ['open calendar', 'close calendar', 'open calendar', 'close calendar']);
  const never = visitsOf(null, START);
  assert.deepEqual(plan({ sales: [], visits: never }).open.map(nameOf), ['calendar']);
  assert.deepEqual(plan({ sales: [LATER], visits: never }).open, []);
  assert.deepEqual(plan({ sales: [], visits: never, auto: { ...ALL, aq: false } }).open, []);
  assert.deepEqual(plan({ sales: [], visits: never, known: false }).open, [], 'the server did not answer: what it has is not known');
});

test('a page of Al Qaryah that is never read is closed all the same, and so is one it turns down', () => {
  const list = tabFor({ purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, 7, START);
  const at = (after: number, over: Partial<OwnTab> = {}, spot: Seen['spot'] = 'there') =>
    plan({ now: START + after, sales: [aq(), LATER], opened: { ...NOTHING_OPENED, tabs: [{ ...list, ...over }] }, seen: new Map([[7, { spot, front: false }]]) }).close.length;
  assert.deepEqual([at(89 * SEC), at(90 * SEC), at(30 * SEC, { heard: START + 26 * SEC }), at(31 * SEC, { heard: START + 26 * SEC }), at(5 * SEC, {}, 'refused')], [0, 1, 0, 1, 1]);
});

test('it looks at the hour of each sale, every minute while one is under way, and seldom else', () => {
  const next = (over: Partial<Situation>) => (plan(over).next! - (over.now ?? START + 5 * SEC)) / SEC;
  assert.equal(next({ now: START - 5 * HOUR }), 15 * 60);
  assert.equal(next({ now: START - 5 * MIN }), 5 * 60 + 2, 'as the sale starts, by the clock of the server');
  assert.equal(next({ now: START - HOUR - 3 * MIN, sales: [aq(), LATER] }), 3 * 60, "as Al Qaryah's list is due");
  assert.equal(next({ now: START + HOUR, halls: [hall('mh-1874', null)] }), 60);
  assert.equal(next({ now: START + MIN, halls: [] }), 60, 'the server does not list it yet');
  assert.equal(next({ now: START + 11 * MIN, halls: [] }), 15 * 60, 'it never will');
  assert.equal(next({ now: START + 11 * MIN, halls: null }), 60, 'the server does not answer');
  assert.equal(next({ now: START - 3 * HOUR, sales: [aq({ cars: 0 }), LATER] }), 30, 'a page to close');
});

test('the computer is kept awake from half a day before a sale to its end', () => {
  const awake = (now: number, over: Partial<Situation> = {}) => plan({ now, ...over }).awake;
  assert.deepEqual([awake(START - 13 * HOUR), awake(START - 12 * HOUR), awake(START + 3 * HOUR), awake(START + 9 * HOUR)], [false, true, true, false]);
  assert.equal(awake(START, { auto: { ...ALL, mh: false } }), false, 'only for a house whose rooms open by themselves');
});

test('the panel says which room opens next, and which one waits for its sale', () => {
  const sales = [mh(), aq({ at: START + 15 * MIN }), LATER];
  assert.deepEqual([toOpen(ALL, sales, START - 1)?.id, toOpen(ALL, sales, START)?.id, toOpen({ ...ALL, aq: false }, sales, START), toOpen(NO_AUTO, sales, 0)], [1874, 20270114, null, null]);
  const t = tabFor(room('mh-1874'), 1, START);
  assert.deepEqual(waiting({ ...NOTHING_OPENED, tabs: [t, { ...t, tab: 2, heard: START }, tabFor({ ...room('aq-20270114'), purpose: 'list' }, 3, START)] }).map((w) => w.tab), [1]);
  assert.deepEqual(waiting({ ...NOTHING_OPENED, tabs: [t], wrong: { 'mh-1874': 'away' } }), []);
});

test('the times of the visits are kept two days', () => {
  const v = visited(visited(visitsOf(null, START), { purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, START), { purpose: 'calendar', house: 'aq', sale: '', lane: null }, START + MIN);
  assert.deepEqual(v, { lists: { 'aq-20270114': [START] }, calendar: START + MIN, refused: null });
  assert.equal(visited(v, room('aq-20270114'), START), v);
  assert.deepEqual(visitsOf(v, START + 47 * HOUR), v);
  assert.deepEqual(visitsOf(v, START + 48 * HOUR), { ...v, lists: {} });
});

test('the notification says what to do, in the three languages', () => {
  const said = (['away', 'empty', 'refused', 'unknown', 'closed', 'cars'] as const).map((why) => noteOfWrong({ house: 'aq', why }, 'fr'));
  assert.deepEqual(said.map((n) => [n.title, n.button].map((s) => s.replace(/\s/g, ' '))), [
    ["Al Qaryah : la salle ne s'affiche pas", "Voir l'onglet"],
    ["Al Qaryah : la salle ne s'affiche pas", "Voir l'onglet"],
    ["Al Qaryah : la salle ne s'affiche pas", "Voir l'onglet"],
    ["Al Qaryah : la salle ne s'affiche pas", 'Ouvrir le site'],
    ['Al Qaryah : salle fermée', 'Rouvrir la salle'],
    ['Al Qaryah : voitures manquantes', 'Ouvrir le site'],
  ]);
  for (const lang of ['en', 'fr', 'ar'] as const)
    for (const house of ['mh', 'aq', 'gc'] as const)
      for (const why of ['away', 'empty', 'refused', 'unknown', 'closed', 'cars'] as const) {
        const n = noteOfWrong({ house, why }, lang);
        assert.ok(n.title.length <= 42 && n.message.length <= 110 && !/[{}]/.test(n.title + n.message + n.button), `${lang} ${house} ${why}: ${n.title} ${n.message}`);
      }
  // Marhaba's and Al Qaryah's hall is no longer followed; the server still follows Gulf Cars Auction's, without its bids.
  const closed = (['mh', 'aq', 'gc'] as const).map((house) => noteOfWrong({ house, why: 'closed' }, 'fr').message);
  assert.deepEqual([closed[0] === closed[1], closed[0] === closed[2], /enchères/.test(closed[2]!)], [true, false, true]);
});
