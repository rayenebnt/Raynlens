import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  autoOf, closedIn, heardIn, houseOf, isAuto, laneToTry, loadedAgain, NO_AUTO, noteOfWrong, NOTHING_OPENED, openedWith, planOf, RESTS, tabFor, toOpen, visited, visitsOf, waiting, withLanes,
  type Auto, type Opened, type OwnTab, type Page, type Plan, type Room, type Seen, type Shown, type Situation, type Visits,
} from '../../prototype/src/extension/opening.ts';
import type { HallAhead } from '../../prototype/src/extension/passing.ts';
import type { LiveHouse, LiveSaleAhead } from '../../prototype/src/extension/remind.ts';

// The live rooms the team's browser opens by itself: which page, when, loaded again how often, closed when, and what the reader is told.
// What the browser does with it is in prototype/src/extension/opener.ts.

const SEC = 1_000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
/** 17:00 in the UAE. */
const START = Date.parse('2027-01-14T13:00:00.000Z');
const ALL: Auto = { mh: true, aq: true, gc: true, cp: true };
const NUMBER = 'a1b2'.repeat(6);

const mh = (id = 1874, over: Partial<LiveSaleAhead> = {}): LiveSaleAhead => ({ house: 'mh', id, at: START, endsAt: START + 6 * HOUR, branch: 'Sharjah Al Sajaa Branch', cars: 120, ...over });
const aq = (over: Partial<LiveSaleAhead> = {}): LiveSaleAhead => ({ house: 'aq', id: 20270114, at: START, endsAt: null, branch: 'ACA - Al Sajaa', cars: 90, room: NUMBER, ...over });
/** Gulf Cars Auction's, whose room is known by the number of the sale (remind.ts). */
const gc = (over: Partial<LiveSaleAhead> = {}): LiveSaleAhead => ({ house: 'gc', id: 7001, at: START, endsAt: null, branch: 'Al Sajaa, Sharjah', cars: 60, room: '7001', ...over });
/** Copart's, online, on several lanes: none is known before somebody is there. */
const cp = (over: Partial<LiveSaleAhead> = {}): LiveSaleAhead => ({ house: 'cp', id: 202701140, at: START, endsAt: null, branch: null, cars: 160, lanes: [], more: true, ...over });
const CP = 'cp-202701140';
/** One announced long enough ahead for the calendar not to be asked. */
const LATER = aq({ id: 20270118, at: START + 4 * 24 * HOUR, cars: 0 });
const hall = (sale: string, empty: number | null, lane: string | null = null, alone: number | null = null): HallAhead<LiveHouse> => ({
  key: `${sale}${lane ? `-${lane}` : ''}`, house: houseOf(sale), sale, lane, empty, alone, pause: null, soon: [], left: [], unknown: 0,
});
const room = (sale: string, lane: string | null = null): Page => ({ purpose: 'room', house: houseOf(sale), sale, lane });
const THERE: Seen = { spot: 'there', front: false };
const nameOf = (p: Page) => (p.purpose === 'room' ? `${p.sale}${p.lane ? `-${p.lane}` : ''}` : p.purpose === 'list' ? `list ${p.sale}` : p.house === 'aq' ? p.purpose : `${p.purpose} ${p.house}`);

/** The calendars were read an hour ago, and no list yet. */
const VISITS: Visits = { lists: {}, calendar: { aq: START - HOUR, cp: START - HOUR }, refused: {} };
/** Nothing was opened yet, but Copart's calendar. */
const NEVER: Visits = { ...visitsOf(null, START), calendar: { cp: START } };
const plan = (over: Partial<Situation> = {}): Plan =>
  planOf({ now: START + 5 * SEC, auto: ALL, sales: [mh()], known: true, halls: [], opened: NOTHING_OPENED, seen: new Map(), theirs: new Set(), within: new Set(), visits: VISITS, ...over });

/** An evening in a browser: at each look the plan is carried out, as opener.ts does. */
function evening(world: { sales?: LiveSaleAhead[] | ((now: number) => LiveSaleAhead[]); within?: (now: number) => string[]; lanes?: (t: OwnTab, now: number, tabs: OwnTab[]) => string[]; auto?: Auto; halls?: (now: number, tabs: OwnTab[]) => HallAhead<LiveHouse>[] | null; seen?: (t: OwnTab, now: number) => Seen; page?: (t: OwnTab, now: number, tabs: OwnTab[]) => { rooms: Shown[]; theirs: Room[] }; heard?: (t: OwnTab, now: number) => string | null; quiet?: (now: number) => boolean; theirs?: Situation['theirs']; visits?: Visits }) {
  let opened: Opened = NOTHING_OPENED;
  let visits = world.visits ?? NEVER;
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
          const page = t.purpose === 'room' ? world.page?.(t, now, opened.tabs) : undefined;
          const lanes = t.house === 'cp' ? world.lanes?.(t, now, opened.tabs) : undefined;
          if (lanes) opened = { ...opened, tabs: opened.tabs.map((o) => (o.tab === t.tab ? withLanes(o, lanes, now - SEC) : o)) };
          if (page) opened = { ...opened, tabs: heardIn(opened.tabs, t.tab, page.rooms, now - SEC, page.theirs) };
          else if (shows !== null) opened = { ...opened, tabs: heardIn(opened.tabs, t.tab, [{ sale: t.sale, lane: t.lane, shows }], now - SEC) };
          else if (t.purpose === 'room' && world.quiet?.(now)) opened = { ...opened, tabs: opened.tabs.map((o) => (o.tab === t.tab ? { ...o, quiet: 'all' } : o)) };
          else if (t.purpose !== 'room') opened = { ...opened, tabs: opened.tabs.map((o) => (o.tab === t.tab ? { ...o, heard: o.loaded + 9 * SEC } : o)) };
        }
        const seen = new Map(opened.tabs.map((t) => [t.tab, world.seen?.(t, now) ?? THERE]));
        for (const t of opened.tabs) if (seen.get(t.tab)!.spot === 'refused' && RESTS.includes(t.house)) visits = { ...visits, refused: { ...visits.refused, [t.house]: now } };
        const p = planOf({
          now, auto: world.auto ?? ALL, sales: typeof world.sales === 'function' ? world.sales(now) : (world.sales ?? [mh(), LATER]), known: true, halls: world.halls?.(now, opened.tabs) ?? [], opened,
          seen, theirs: world.theirs ?? new Set(), within: new Set(world.within?.(now)), visits,
        });
        for (const page of p.open) {
          say(now, `open ${nameOf(page)}`);
          visits = visited(visits, page, now);
          opened = openedWith(opened, page, ++last, now);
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
  // Kept by a version that knew two houses: the others are off until the reader turns them on.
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
  const left = (h: HallAhead<LiveHouse>) => plan({ now: START + 10 * MIN, sales: [gc()], halls: [h], opened: { ...NOTHING_OPENED, left: { 'gc-7001': START + MIN } } });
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
  const at = (halls: HallAhead<LiveHouse>[], minutes: number, over: Partial<Opened> = {}) => plan({ now: START + minutes * MIN, halls, opened: { ...left, ...over } });
  const both = at([hall('mh-1874', START), hall('mh-1875', START)], 3);
  assert.deepEqual([both.open.map(nameOf), both.warn], [['mh-1875'], [{ house: 'mh', sale: 'mh-1874', why: 'closed' }]]);
  // Once; and until somebody follows it, or it is over.
  const wrong = { 'mh-1874': 'closed' } as const;
  const told = at([hall('mh-1874', START)], 4, { wrong });
  assert.deepEqual([told.open, told.warn, told.fine, told.resumed], [[], [], [], []]);
  assert.deepEqual([at([], 60, { wrong }).fine, at([], 60, { wrong }).resumed], [['mh-1874'], []]);
});

test('a sale whose tab the reader had closed opens by itself again once somebody has followed it since', () => {
  const at = (halls: HallAhead<LiveHouse>[], seconds: number) =>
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
  const look = (spot: Seen['spot'], minutes: number, halls: HallAhead<LiveHouse>[], opened: Partial<Opened> = {}) =>
    plan({ now: START + minutes * MIN, halls, opened: { ...NOTHING_OPENED, tabs: [mine], ...opened }, seen: new Map([[7, { spot, front: false }]]) });
  assert.deepEqual([look('there', 1, [alone()]).load, look('there', 2, [alone()]).load], [[], [7]]);
  for (const [spot, why] of [['away', 'away'], ['refused', 'refused'], ['there', 'empty']] as const) {
    assert.deepEqual(look(spot, 20, [hall('mh-1874', START)]).warn.map((w) => w.why), [why]);
    assert.deepEqual(look(spot, 20, [alone()]).warn, []);
    // What was told is no longer so.
    assert.deepEqual(look(spot, 20, [alone()], { wrong: { 'mh-1874': why } }).fine, ['mh-1874']);
  }

  // The reader closed it: no other opens for that sale, as long as only the server follows it.
  const left = (halls: HallAhead<LiveHouse>[]) => plan({ now: START + 20 * MIN, halls, opened: { ...NOTHING_OPENED, left: { 'mh-1874': START } } });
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
  const at = (seen: Seen, halls: HallAhead<LiveHouse>[] | null = []) => {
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
  const visits: Visits = { ...VISITS, refused: { aq: START - 2 * HOUR } };
  const q = plan({ sales: [aq()], halls: [hall('aq-20270114', START)], visits });
  assert.deepEqual([q.open, q.warn.map((w) => w.why)], [[], ['refused']]);
  assert.equal(plan({ sales: [aq()], halls: [hall('aq-20270114', START, 'a'), hall('aq-20270114', START, 'b')], visits }).warn.length, 1, 'told for the sale, not for each of its lanes');
  const before = (refused: Visits['refused']) => plan({ now: START - 30 * MIN, sales: [aq()], visits: { ...NEVER, refused } }).open.map(nameOf);
  assert.deepEqual([before({}), before({ aq: START - 2 * HOUR }), before({ cp: START - 2 * HOUR })], [['list aq-20270114'], [], ['list aq-20270114']], 'another house has nothing to do with it');
  assert.deepEqual(plan({ sales: [aq()], halls: [hall('aq-20270114', START)], visits, now: START + 11 * HOUR }).open.map(nameOf), ['aq-20270114']);
});

test("Al Qaryah's list is opened once in the hour before its sale, and a few times during it; earlier that day too, while the site has none of its cars", () => {
  const opens = (sale: LiveSaleAhead, from: number, to: number) => {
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
  const at = (opened: Opened) => plan({ now: START - 30 * MIN, sales: [aq()], opened, seen: new Map([[7, THERE]]), visits: { ...VISITS, calendar: { ...VISITS.calendar, aq: calendar.at } } }).open.map(nameOf);
  assert.deepEqual([at(NOTHING_OPENED), at({ ...NOTHING_OPENED, tabs: [calendar] })], [['list aq-20270114'], []]);
  // The number of its room is still missing at the hour.
  assert.deepEqual(opens(aq({ room: undefined }), START, START + 90 * MIN).filter((d) => d.includes('open')).length, 4);
});

test("Al Qaryah's list is opened again once two cars in a row are not known to the site, and that of a later sale waits for the end of this one", () => {
  const opens = (sales: LiveSaleAhead[], unknown: (now: number) => number, to: number, lists: Visits['lists'] = { 'aq-20270114': [START - HOUR] }) => {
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
  assert.deepEqual(plan({ sales: [], visits: NEVER }).open.map(nameOf), ['calendar']);
  assert.deepEqual(plan({ sales: [LATER], visits: NEVER }).open, []);
  assert.deepEqual(plan({ sales: [], visits: NEVER, auto: { ...ALL, aq: false } }).open, []);
  assert.deepEqual(plan({ sales: [], visits: NEVER, known: false }).open, [], 'the server did not answer: what it has is not known');
});

test("Copart's calendar is opened once a day, whatever is known of its sales, and once more in the last hour before one", () => {
  const auto = { ...NO_AUTO, cp: true };
  const opens = (sale: LiveSaleAhead | null, from: number, to: number, visits = visitsOf(null, START)) => {
    const world = evening({ auto, visits, sales: sale ? [sale] : [], halls: (now) => (now < START ? [] : [hall(CP, null)]) });
    world.until(from, to);
    return world.did;
  };
  assert.deepEqual(opens(null, START - 48 * HOUR, START), ['-2880 open calendar cp', '-2879 close calendar cp', '-1679 open calendar cp', '-1678 close calendar cp', '-478 open calendar cp', '-477 close calendar cp']);
  assert.deepEqual(opens(cp({ at: START + 200 * HOUR }), START - HOUR, START), ['-60 open calendar cp', '-59 close calendar cp'], 'a sale is known for the week after');
  // One put on another day since the morning is not waited for.
  assert.deepEqual(opens(cp(), START - 8 * HOUR, START + 4 * HOUR), ['-480 open calendar cp', '-479 close calendar cp', '-59 open calendar cp', '-58 close calendar cp']);
  assert.deepEqual(opens(cp(), START - 40 * MIN, START), ['-40 open calendar cp', '-39 close calendar cp'], 'the browser was closed until then');
  assert.deepEqual(opens(cp(), START - 3 * HOUR, START).filter((d) => d.includes('open')), ['-180 open calendar cp'], 'read two hours before');
  const read = { ...visitsOf(null, START), calendar: { cp: START - 5 * HOUR } };
  const soon = (sales: LiveSaleAhead[]) => plan({ now: START - 30 * MIN, auto: { ...ALL, aq: false }, sales, visits: read }).open.map(nameOf);
  assert.deepEqual([soon([cp()]), soon([mh(), gc()]), soon([cp({ at: START + 3 * HOUR })])], [['calendar cp'], [], []], 'before a sale of its own');
});

test("Copart's calendar waits: for its live pages, for its sale, for its site after a refusal, and for another page to close", () => {
  const visits = visitsOf(null, START);
  const now = START - 30 * MIN;
  const opens = (over: Partial<Situation> = {}) => plan({ now, sales: [cp()], visits, auto: { ...ALL, aq: false }, ...over }).open.map(nameOf);
  assert.deepEqual([opens(), opens({ auto: NO_AUTO }), opens({ auto: { ...ALL, aq: false, cp: false } }), opens({ known: false })], [['calendar cp'], [], [], []]);
  assert.deepEqual([opens({ theirs: new Set<LiveHouse>(['cp']) }), opens({ theirs: new Set<LiveHouse>(['mh']) })], [[], ['calendar cp']], 'the reader may be bidding there');
  const own = tabFor(room(CP), 7, now - 30 * MIN);
  assert.deepEqual(opens({ opened: { ...NOTHING_OPENED, tabs: [own] }, seen: new Map([[7, THERE]]) }), []);
  assert.deepEqual([opens({ now: START + 30 * MIN }), opens({ now: START + 11 * HOUR })], [[], ['calendar cp']], 'under way, as far as is known');
  const refused = (ago: number) => opens({ visits: { ...visits, refused: { cp: now - ago } } });
  assert.deepEqual([refused(11 * HOUR), refused(12 * HOUR)], [[], ['calendar cp']]);
  // One page at a time: Al Qaryah's list first.
  assert.deepEqual(opens({ auto: ALL, sales: [aq(), cp()] }), ['list aq-20270114']);
  const list = tabFor({ purpose: 'list', house: 'aq', sale: 'aq-20270114', lane: null }, 8, now - 5 * SEC);
  assert.deepEqual(opens({ auto: ALL, sales: [aq(), cp()], opened: { ...NOTHING_OPENED, tabs: [list] }, seen: new Map([[8, THERE]]), visits: { ...visits, lists: { 'aq-20270114': [list.at] } } }), []);
  // Turned down, it says so of the whole house, whose pages then rest; read or not, it is closed.
  const world = evening({ auto: { ...NO_AUTO, cp: true }, visits, sales: [cp()], seen: () => ({ spot: 'refused', front: false }), halls: (at) => (at < START ? [] : [hall(CP, START)]) });
  world.until(now, START + 30 * MIN);
  assert.deepEqual(short(world.did), ['-30 open calendar cp', '-29 close calendar cp', '0 cp refused']);
  const kept = { ...visits, calendar: { aq: 5, cp: 6 } };
  assert.deepEqual(visited(kept, { purpose: 'calendar', house: 'cp', sale: '', lane: null }, 9).calendar, { aq: 5, cp: 9 });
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
  assert.deepEqual(v, { lists: { 'aq-20270114': [START] }, calendar: { aq: START + MIN }, refused: {} });
  assert.equal(visited(v, room('aq-20270114'), START), v);
  assert.deepEqual(visitsOf(v, START + 47 * HOUR), v);
  assert.deepEqual(visitsOf(v, START + 48 * HOUR), { ...v, lists: {} });
  // Kept by a version for which Al Qaryah's was the only calendar, and for which it alone could turn a page down.
  assert.deepEqual([visitsOf({ ...v, calendar: START }, START).calendar, visitsOf({ ...v, calendar: null }, START).calendar], [{ aq: START }, {}]);
  assert.deepEqual([visitsOf({ ...v, refused: START }, START).refused, visitsOf({ ...v, refused: null }, START).refused], [{ aq: START }, {}]);
});

// ---------------------------------------------------------------- Copart: one page a lane

type Lanes = Record<string, [from: number, to: number]>;
/**
 * A sale of Copart's, as its site shows it and as the server then knows it. `lanes`: from which minute to which each has a car on its block.
 * `stands`: from which minute their pages have them; `pages`: how many tabs its site lets one account follow at once, the last loaded; `shown`:
 * the lanes that a page opened for one has.
 */
function copart(lanes: Lanes, { stands = 0, pages = 99, shown = (lane: string, _now: number): string[] => [lane] } = {}) {
  /** When the server last heard of each. */
  const news = new Map<string, number>();
  const minute = (now: number) => (now - START) / MIN;
  const has = (t: OwnTab, now: number, tabs: OwnTab[]) =>
    minute(now) >= stands && [...tabs].sort((a, b) => b.loaded - a.loaded).findIndex((o) => o.tab === t.tab) < pages
      ? shown(t.lane ?? 'a', now).filter((lane) => lanes[lane] && minute(now) < lanes[lane][1])
      : [];
  return {
    sales: (now: number) => [cp({ lanes: [...news.keys()].sort(), more: minute(now) >= 0 && Object.keys(lanes).some((lane) => !news.has(lane)) })],
    lanes: has,
    page: (t: OwnTab, now: number, tabs: OwnTab[]) => {
      const up = has(t, now, tabs).filter((lane) => minute(now) >= lanes[lane]![0]);
      for (const lane of up) news.set(lane, now - SEC);
      return { rooms: up.map((lane) => ({ sale: CP, lane, shows: String(now) })), theirs: [] };
    },
    halls: (now: number) => {
      if (now < START) return [];
      if (!news.size) return [hall(CP, START)];
      return [...news].filter(([lane]) => minute(now) < lanes[lane]![1]).map(([lane, at]) => hall(CP, now - at > 100 * SEC ? at : null, lane));
    },
  };
}
/** Five lanes of one length. */
const FIVE: Lanes = { a: [0, 200], b: [0, 200], c: [0, 200], d: [0, 200], e: [0, 200] };
/** Only Copart's pages open by themselves in that browser. */
const online = (world: Parameters<typeof evening>[0]) => evening({ auto: { ...NO_AUTO, cp: true }, ...world });
const short = (did: string[]) => did.map((d) => d.replaceAll(CP, 'cp'));

test("Copart: each lane of a sale has its own page, opened a minute apart, until one shows nothing", () => {
  const world = online(copart(FIVE));
  world.until(START - 30 * MIN, START + 150 * MIN);
  assert.deepEqual(short(world.did), ['0 open cp', '1 open cp-b', '2 open cp-c', '3 open cp-d', '4 open cp-e', '5 open cp-f', '8 close cp-f']);
  // Over, each is closed five minutes later, and nothing more is looked for.
  world.until(START + 150 * MIN, START + 400 * MIN);
  assert.deepEqual(short(world.did).slice(7), ['204 close cp-a', '204 close cp-b', '204 close cp-c', '204 close cp-d', '204 close cp-e']);
  // A lane alone, the next one looked for once.
  const one = online(copart({ a: [0, 60] }));
  one.until(START, START + 3 * HOUR);
  assert.deepEqual(short(one.did), ['0 open cp', '1 open cp-b', '4 close cp-b', '64 close cp-a']);
});

test("Copart: the lane that is over loses its page, the others go on; one that falls silent is loaded again", () => {
  const world = online(copart({ a: [0, 30], b: [0, 200] }));
  world.until(START, START + 100 * MIN);
  assert.deepEqual(short(world.did), ['0 open cp', '1 open cp-b', '2 open cp-c', '5 close cp-c', '34 close cp-a']);
  // Its page stops at the fiftieth minute, until it is loaded again.
  const sale = copart({ a: [0, 200], b: [0, 200] });
  const cut = (t: OwnTab, now: number) => t.lane === 'b' && now >= START + 50 * MIN && t.loaded < START + 50 * MIN;
  const again = online({ ...sale, page: (t, now, tabs) => (cut(t, now) ? { rooms: [], theirs: [] } : sale.page(t, now, tabs)) });
  again.until(START, START + 100 * MIN);
  assert.deepEqual(short(again.did).slice(4), ['51 load cp-b']);
  // One that stops now and then, twenty minutes after each load, never waits for longer than the first time.
  const third = copart({ a: [0, 300], b: [0, 300] });
  const often = online({ ...third, page: (t, now, tabs) => (t.lane === 'b' && now - t.loaded >= 20 * MIN ? { rooms: [], theirs: [] } : third.page(t, now, tabs)) });
  often.until(START, START + 200 * MIN);
  assert.deepEqual(short(often.did).slice(4), [22, 43, 64, 85, 106, 127, 148, 169, 190].map((m) => `${m} load cp-b`));
});

test('Copart: a sale that starts late loses none of its lanes', () => {
  // Its pages have their lanes from the start: they are left as they are for a quarter of an hour, and nothing is told as wrong.
  const waiting = online(copart({ a: [12, 200], b: [13, 200], c: [12, 200] }));
  waiting.until(START, START + 100 * MIN);
  assert.deepEqual(short(waiting.did), ['0 open cp', '1 open cp-b', '2 open cp-c', '3 open cp-d', '6 close cp-d']);
  // They have none before it starts: what was opened by then says nothing of the lanes.
  const none = online(copart({ a: [30, 200], b: [30, 200], c: [30, 200] }, { stands: 30 }));
  none.until(START, START + 100 * MIN);
  const did = short(none.did);
  assert.deepEqual(did.filter((d) => !/ (?:load|close) /.test(d)), ['0 open cp', '7 open cp-b', '13 open cp-c', '15 cp empty', '27 open cp-b', '30 open cp-c', '30 cp fine', '31 open cp-d']);
  assert.deepEqual(none.opened.tabs.map((t) => t.lane).sort(), ['a', 'b', 'c']);
  assert.ok(did.filter((d) => d.includes('load')).length <= 3, 'few pages');
});

test('Copart: the computer starts after the first lane is over: the others are found all the same', () => {
  const world = online(copart({ a: [0, 60], b: [0, 300], c: [0, 300] }));
  world.until(START + 120 * MIN, START + 250 * MIN);
  assert.deepEqual(short(world.did), ['120 open cp', '123 open cp-b', '124 open cp-c', '124 close cp', '125 open cp-d', '128 open cp-a', '128 close cp-d', '131 close cp-a', '145 open cp-d', '148 close cp-d'], 'nor is any said to be missing: it may be over');
  // The browser starts again: the server knows the lanes, which come back one by one.
  const sale = copart(FIVE);
  const before = online(sale);
  before.until(START, START + 30 * MIN);
  const after = online(sale);
  after.until(START + 40 * MIN, START + 60 * MIN);
  assert.deepEqual(short(after.did), ['40 open cp-a', '41 open cp-b', '42 open cp-c', '43 open cp-d', '44 open cp-e', '45 open cp-f', '48 close cp-f']);
});

test('Copart: pages that all show the same lane: one is left, and the reader is told to add the others in it', () => {
  let added = false;
  const world = online(copart(FIVE, { shown: (lane) => (added && lane === 'a' ? ['a', 'b', 'c', 'd', 'e'] : ['a']) }));
  world.until(START, START + 60 * MIN);
  assert.deepEqual(short(world.did), ['0 open cp', '1 open cp-b', '2 close cp-b', '3 cp lanes', '21 open cp-b', '22 close cp-b']);
  added = true;
  world.until(START + 61 * MIN, START + 90 * MIN);
  assert.deepEqual(short(world.did).slice(6), ['61 open cp-f', '61 cp fine', '62 close cp-f'], 'they did');
});

test('Copart: pages that cut one another are not loaded again and again', () => {
  // One page an account: the second lane cuts the first, which cuts it in turn.
  const one = online(copart({ a: [0, 200], b: [0, 200], c: [0, 200] }, { pages: 1 }));
  one.until(START, START + 150 * MIN);
  assert.deepEqual(short(one.did), ['0 open cp', '1 open cp-b', '4 load cp-a', '6 cp lanes']);
  // Two: the third one cuts the first.
  const two = online(copart({ a: [0, 200], b: [0, 200], c: [0, 200] }, { pages: 2 }));
  two.until(START, START + 150 * MIN);
  assert.deepEqual(short(two.did), ['0 open cp', '1 open cp-b', '2 open cp-c', '4 load cp-a', '6 cp lanes']);
});

test('Copart: a site that turns a page down is left alone, and one that asks to sign in opens no other lane', () => {
  const sale = copart(FIVE);
  const refused = online({ ...sale, page: () => ({ rooms: [], theirs: [] }), lanes: () => [], seen: () => ({ spot: 'refused', front: false }) });
  refused.until(START, START + 4 * HOUR);
  assert.deepEqual(short(refused.did), ['0 open cp', '0 cp refused']);
  // The second lane's page alone: the first one goes on, and the reader adds the others there.
  const second = online({ ...sale, seen: (t) => ({ spot: t.lane === 'b' ? 'refused' : 'there', front: false }), page: (t, now, tabs) => (t.lane === 'b' ? { rooms: [], theirs: [] } : sale.page(t, now, tabs)), lanes: (t, now, tabs) => (t.lane === 'b' ? [] : sale.lanes(t, now, tabs)) });
  second.until(START, START + 3 * HOUR);
  assert.deepEqual(short(second.did), ['0 open cp', '1 open cp-b', '4 close cp-b', '5 cp lanes']);
  // Its site asks to sign in until the fortieth minute.
  const fresh = copart(FIVE);
  const out = (now: number) => now < START + 40 * MIN;
  const signs = online({ ...fresh, seen: (_, now) => ({ spot: out(now) ? 'away' : 'there', front: false }), page: (t, now, tabs) => (out(now) ? { rooms: [], theirs: [] } : fresh.page(t, now, tabs)), lanes: (t, now, tabs) => (out(now) ? [] : fresh.lanes(t, now, tabs)) });
  signs.until(START, START + 50 * MIN);
  assert.deepEqual(short(signs.did), ['0 open cp', '1 cp away', '5 load cp', '15 load cp', '35 load cp', '40 open cp-b', '40 cp fine', '41 open cp-c', '42 open cp-d', '43 open cp-e', '44 open cp-f', '47 close cp-f']);
  // Turned down earlier that day.
  const p = plan({ sales: [cp()], halls: [hall(CP, START)], visits: { ...VISITS, refused: { cp: START - 2 * HOUR } } });
  assert.deepEqual([p.open, p.warn.map((w) => w.why)], [[], ['refused']]);
  assert.deepEqual(plan({ sales: [cp()], halls: [hall(CP, START)], visits: { ...VISITS, refused: { aq: START - 2 * HOUR } } }).open, [room(CP)], 'another house did');
});

test('Copart: while the reader follows its sale in a tab of their own, nothing of it opens by itself', () => {
  const lost = [hall(CP, null, 'a'), hall(CP, START + 10 * MIN, 'b')];
  const at = { now: START + 30 * MIN, sales: [cp({ lanes: ['a', 'b'] })], halls: lost };
  assert.deepEqual(plan({ ...at, within: new Set([CP]), theirs: new Set(['cp'] as const) }), { ...plan({ ...at, within: new Set([CP]) }), open: [], load: [], warn: [] });
  assert.deepEqual(plan(at).open, [room(CP, 'b')]);
  // One of its own tabs is there, silent: it is not loaded again either, nor is the next lane looked for.
  const own = { ...NOTHING_OPENED, tabs: [{ ...tabFor(room(CP, 'b'), 7, START), heard: START + 10 * MIN, shown: START + MIN }] };
  const there = { ...at, opened: own, seen: new Map([[7, THERE]]) };
  assert.deepEqual([plan({ ...there, within: new Set([CP]) }).load, plan(there).load], [[], [7]]);
  assert.deepEqual([plan({ ...there, halls: [hall(CP, null, 'a')], within: new Set([CP]) }).open, plan({ ...there, halls: [hall(CP, null, 'a')] }).open], [[], [room(CP, 'c')]]);
  // Their page is there but follows nothing: it has four minutes.
  const idle = (minutes: number) => plan({ now: START + minutes * MIN, sales: [cp()], halls: [hall(CP, START)], theirs: new Set(['cp'] as const) }).open.length;
  assert.deepEqual([idle(3), idle(4)], [0, 1]);
});

test('Copart: the reader closes the page of a lane: no other opens, and they are told once', () => {
  const world = online(copart(FIVE));
  world.until(START, START + 20 * MIN);
  const c = world.opened.tabs.find((t) => t.lane === 'c')!;
  world.change((o) => closedIn(o, c.tab, START + 20 * MIN));
  world.until(START + 21 * MIN, START + 60 * MIN);
  assert.deepEqual(short(world.did).slice(7), ['21 cp closed']);
  assert.deepEqual(world.opened.tabs.map((t) => t.lane ?? 'a'), ['a', 'b', 'd', 'e']);
});

test('Copart: a server that starts again, or somebody else in a lane, changes nothing for the pages that go on', () => {
  const t = (lane: string, over: Partial<OwnTab> = {}, n = lane.charCodeAt(0)) => ({ ...tabFor(room(CP, lane), n, START), heard: START + 30 * MIN - SEC, shown: START + MIN, ...over });
  const seen = new Map([97, 98].map((n) => [n, THERE]));
  const at = (halls: HallAhead<LiveHouse>[], tabs: OwnTab[], tried = {}) => plan({ now: START + 30 * MIN, sales: [cp({ lanes: ['a', 'b'], more: false })], halls, opened: { ...NOTHING_OPENED, tabs, tried: { [CP]: { c: [START + 2 * MIN], ...tried } } }, seen });
  const restarted = at([hall(CP, START + 29 * MIN, 'a'), hall(CP, START + 29 * MIN, 'b')], [t('a'), t('b')]);
  assert.deepEqual([restarted.load, restarted.open, restarted.close], [[], [], []], 'they are heard: the server will be too');
  // Silent for five minutes, while somebody else follows its lane.
  const theirs = at([hall(CP, null, 'a'), hall(CP, null, 'b')], [t('a'), t('b', { heard: START + 24 * MIN })]);
  assert.deepEqual([theirs.load, theirs.close], [[], [98]]);
  // Its lane is nobody's: it is loaded again.
  const nobody = at([hall(CP, null, 'a'), hall(CP, START + 24 * MIN, 'b')], [t('a'), t('b', { heard: START + 24 * MIN })]);
  assert.deepEqual([nobody.load, nobody.close], [[98], []]);
});

test('Copart: which lane is looked for next', () => {
  const next = (known: string, tried: Record<string, number[]> = {}, { open = known, more = true, now = START + HOUR } = {}) => laneToTry(new Set(known), new Set(open), tried, more, now);
  assert.deepEqual([next(''), next('', { a: [START] }, { open: 'a' }), next('', { a: [START], b: [START], c: [START] }, { open: 'a', now: START + 10 * MIN })], ['a', 'b', null], 'none is known: one of the first three');
  assert.deepEqual([next('a'), next('ab'), next('ac'), next('abcde'), next('abcdefgh')], ['b', 'c', 'd', 'f', null]);
  // Twice, twenty minutes apart, while the cars say that there are more; else once.
  const at = (minutes: number[], now: number, more = true) => next('ab', { c: minutes.map((m) => START + m * MIN) }, { more, now: START + now * MIN });
  assert.deepEqual([at([2], 21), at([2], 22), at([2], 22, false), at([2, 22], 200)], [null, 'c', null, null]);
  // One left out before the last: after the next one, and once.
  assert.deepEqual([next('ac', {}, { open: 'acd' }), next('ac', { b: [START] }, { open: 'acd' })], ['b', null]);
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
  // Copart sells online alone: no hall there, but lanes.
  const online = (['away', 'empty', 'refused', 'closed', 'lanes'] as const).map((why) => noteOfWrong({ house: 'cp', why }, 'fr'));
  assert.deepEqual(online.map((n) => [n.title, n.button].map((s) => s.replace(/\s/g, ' '))), [
    ["Copart : la vente ne s'affiche pas", "Voir l'onglet"],
    ["Copart : la vente ne s'affiche pas", "Voir l'onglet"],
    ["Copart : la vente ne s'affiche pas", "Voir l'onglet"],
    ['Copart : voie fermée', 'Rouvrir la voie'],
    ['Copart : voies à ajouter', "Voir l'onglet"],
  ]);
  assert.ok(!online.some((n) => /salle/.test(n.title + n.message + n.button)));
  for (const lang of ['en', 'fr', 'ar'] as const)
    for (const house of ['mh', 'aq', 'gc', 'cp'] as const)
      for (const why of ['away', 'empty', 'refused', 'unknown', 'closed', 'cars', 'lanes'] as const) {
        const n = noteOfWrong({ house, why }, lang);
        assert.ok(n.title.length <= 42 && n.message.length <= 110 && !/[{}]/.test(n.title + n.message + n.button), `${lang} ${house} ${why}: ${n.title} ${n.message}`);
      }
  // Marhaba's and Al Qaryah's hall is no longer followed; the server still follows Gulf Cars Auction's, without its bids.
  const closed = (['mh', 'aq', 'gc'] as const).map((house) => noteOfWrong({ house, why: 'closed' }, 'fr').message);
  assert.deepEqual([closed[0] === closed[1], closed[0] === closed[2], /enchères/.test(closed[2]!)], [true, false, true]);
});
