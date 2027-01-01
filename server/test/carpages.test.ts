// The pages of Al Qaryah's cars that the extension opens by itself, one after the other (prototype/src/extension/carpages.ts): which one
// comes next, how long after the one before, when one is given up, and when none opens.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AQ_CARS } from '../../prototype/src/extension/aq.ts';
import {
  countOf, DOWN_MS, heardIn, keptOf, keptOpen, LATE_MS, lateIn, NOT_READING, openedIn, PACE_MS, REST_MS, restFor, restOf, resumed, stepOf,
  type Kept, type Reading, type Said, type Step,
} from '../../prototype/src/extension/carpages.ts';
import { listUntil, visited, visitsOf } from '../../prototype/src/extension/opening.ts';

const NOW = Date.parse('2027-01-14T10:00:00.000Z');
const SEC = 1_000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const TAB = 7;
const idOf = (n: number) => String(n).padStart(24, '0');
const pageOf = (n: number) => `https://alqaryahauction.com/vehicle-details/example/car/2020-${idOf(n)}`;
const unread = (pages: number[], lost = 0, at = NOW) => ({ pages: pages.map(pageOf), lost, at });
const FRESH = keptOf(undefined, NOW);
const going = (pages: number[], over: Partial<Reading> = {}): Reading => ({ ...NOT_READING, unread: unread(pages), ...over });
/** What the page of that car says, its strip of other cars under it. */
const said = (n: number, over: Partial<Said> = {}): Said => ({ tab: TAB, url: pageOf(n), cars: [{ url: pageOf(n), damage: ['FRONT END'] }, { url: null, damage: null }], out: false, ...over });
/** That page opens in its tab. */
const open = (s: { r: Reading; k: Kept }, n: number, at: number) => ({ r: openedIn(s.r, TAB, idOf(n), at), k: keptOpen(s.k, pageOf(n), idOf(n), at) });
const opens = (n: number): Step => ({ open: pageOf(n), id: idOf(n) });

test('the pages come one after the other, ten seconds apart at least, those listed first first', () => {
  let s = { r: going([3, 1, 2]), k: FRESH };
  assert.deepEqual(stepOf(s.r, s.k, NOW), opens(3));
  s = open(s, 3, NOW);
  assert.deepEqual(stepOf(s.r, s.k, NOW + SEC), { wait: NOW + LATE_MS });
  assert.deepEqual(countOf(s.r, s.k, NOW), { read: 0, left: 3 }, 'the one under way is still to be read');
  s = heardIn(s.r, s.k, said(3), NOW + 2 * SEC);
  assert.deepEqual(countOf(s.r, s.k, NOW + 2 * SEC), { read: 1, left: 2 });
  assert.deepEqual(stepOf(s.r, s.k, NOW + 2 * SEC), { wait: NOW + PACE_MS });
  assert.deepEqual(stepOf(s.r, s.k, NOW + PACE_MS), opens(1));
  // One that took long is left a moment once it is read.
  s = open(s, 1, NOW + PACE_MS);
  s = heardIn(s.r, s.k, said(1), NOW + 2 * PACE_MS);
  assert.deepEqual(stepOf(s.r, s.k, NOW + 2 * PACE_MS), { wait: NOW + 2 * PACE_MS + 2 * SEC });
  assert.deepEqual(stepOf(s.r, s.k, NOW + 2 * PACE_MS + 2 * SEC), opens(2));
  s = open(s, 2, NOW + 23 * SEC);
  s = heardIn(s.r, s.k, said(2), NOW + 25 * SEC);
  assert.deepEqual(stepOf(s.r, s.k, NOW + 33 * SEC), { over: NOW + 10 * MIN });
  assert.deepEqual(countOf(s.r, s.k, NOW + 33 * SEC), { read: 3, left: 0 });
});

test('no page opens on an old list: the server is asked again every few minutes, less often while none is left', () => {
  const at = (r: Reading, ms: number) => stepOf(r, FRESH, NOW + ms);
  assert.equal(stepOf(NOT_READING, FRESH, NOW), 'ask');
  assert.deepEqual([at(going([1], { tab: TAB }), 150 * SEC - 1), at(going([1], { tab: TAB }), 150 * SEC)], [opens(1), 'ask']);
  assert.deepEqual([at(going([1]), 150 * SEC - 1), at(going([1]), 150 * SEC)], [opens(1), 'ask'], 'nor the first one');
  // Before its tab closes, it asks whether more came meanwhile; then only now and then.
  assert.deepEqual([at(going([], { tab: TAB }), 150 * SEC), at(going([]), 150 * SEC)], ['ask', { over: NOW + 10 * MIN }]);
  assert.equal(at(going([]), 10 * MIN), 'ask');
  // The computer's clock was put back.
  assert.equal(at(going([1]), -1), 'ask');
});

test('a page that says nothing is given up, and left for longer each time; the others go on', () => {
  let s = { r: going([1, 2]), k: FRESH };
  s = open(s, 1, NOW);
  assert.deepEqual([stepOf(s.r, s.k, NOW + LATE_MS - 1), stepOf(s.r, s.k, NOW + LATE_MS)], [{ wait: NOW + LATE_MS }, 'late']);
  s = lateIn(s.r, s.k, NOW + LATE_MS);
  assert.deepEqual(stepOf(s.r, s.k, NOW + LATE_MS), opens(2));
  assert.deepEqual(countOf(s.r, s.k, NOW + LATE_MS), { read: 0, left: 1 });
  let at = NOW + LATE_MS;
  for (const hours of [1, 4, 24, 24]) {
    const k = keptOf(s.k, at + hours * HOUR - 1);
    assert.deepEqual(stepOf({ ...going([1]), unread: unread([1], 0, at + hours * HOUR - 1) }, k, at + hours * HOUR - 1), { over: at + hours * HOUR - 1 + 10 * MIN }, `${hours} h`);
    at += hours * HOUR;
    s = { r: { ...going([1]), unread: unread([1], 0, at) }, k: keptOf(s.k, at) };
    assert.deepEqual(stepOf(s.r, s.k, at), opens(1), `after ${hours} h`);
    s = open(s, 1, at);
    at += LATE_MS;
    s = lateIn(s.r, s.k, at);
  }
});

test('after five pages in a row that say nothing none opens for an hour, then for two; one that is read starts the count again', () => {
  const miss = (s: { r: Reading; k: Kept }, n: number, at: number) => {
    const o = open(s, n, at);
    return lateIn(o.r, o.k, at + LATE_MS);
  };
  const pages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  let s = { r: going(pages), k: FRESH };
  for (const n of [1, 2, 3, 4]) s = miss(s, n, NOW);
  assert.equal(restOf(s.k, undefined, NOW), null);
  const other = open(s, 5, NOW);
  const read = heardIn(other.r, other.k, said(5), NOW + SEC);
  assert.equal(restOf(miss(read, 6, NOW).k, undefined, NOW), null);
  s = miss(s, 5, NOW);
  assert.deepEqual(restOf(s.k, undefined, NOW + LATE_MS), { until: NOW + LATE_MS + HOUR, why: 'late' });
  const later = NOW + 2 * HOUR;
  s = { r: s.r, k: keptOf(s.k, later) };
  assert.equal(restOf(s.k, undefined, later), null);
  for (const n of [6, 7, 8, 9, 10]) s = miss(s, n, later);
  assert.deepEqual(restOf(s.k, undefined, later), { until: later + LATE_MS + 2 * HOUR, why: 'late' }, 'twice as long');
  // What the reader stopped says nothing of the pages.
  assert.equal(restFor(restFor(FRESH, 'stopped', NOW), 'late', NOW).rest?.until, NOW + HOUR);
  // Half a day at most; and once one is read, an hour again.
  assert.equal(restFor({ ...FRESH, stalls: 9 }, 'late', NOW).rest?.until, NOW + 12 * HOUR);
  const back = open({ r: going([1]), k: { ...FRESH, stalls: 9 } }, 1, NOW);
  assert.equal(heardIn(back.r, back.k, said(1), NOW).k.stalls, 0);
});

test('a page read is not opened again that day, should it still be listed', () => {
  const o = open({ r: going([1]), k: FRESH }, 1, NOW);
  const { k } = heardIn(o.r, o.k, said(1), NOW);
  const at = (ms: number) => stepOf({ ...NOT_READING, unread: unread([1], 0, NOW + ms) }, keptOf(k, NOW + ms), NOW + ms);
  assert.deepEqual([at(24 * HOUR - 1), at(24 * HOUR)], [{ over: NOW + 24 * HOUR - 1 + 10 * MIN }, opens(1)]);
});

test('a page that shows its car but not what is wrong with it is waited for, then counts as read', () => {
  const s = open({ r: going([1, 2]), k: FRESH }, 1, NOW);
  const bare = heardIn(s.r, s.k, said(1, { cars: [{ url: pageOf(1), damage: null }] }), NOW + SEC);
  assert.deepEqual(stepOf(bare.r, bare.k, NOW + 20 * SEC), { wait: NOW + LATE_MS });
  const late = lateIn(bare.r, bare.k, NOW + LATE_MS);
  assert.deepEqual([late.r.read, late.r.late, late.k.shut[idOf(1)]], [1, 0, { until: NOW + LATE_MS + 24 * HOUR, late: 0 }]);
  // Its damage comes a moment later.
  assert.deepEqual(stepOf(heardIn(bare.r, bare.k, said(1), NOW + 3 * SEC).r, s.k, NOW + 3 * SEC), { wait: NOW + PACE_MS });
  // A car in good order: nothing is declared.
  assert.equal(heardIn(s.r, s.k, said(1, { cars: [{ url: pageOf(1), damage: [] }] }), NOW + SEC).r.read, 1);
  // The page does not say that its address is this car's: its damage is its own all the same.
  assert.equal(heardIn(s.r, s.k, said(1, { cars: [{ url: null, damage: [] }] }), NOW + SEC).r.read, 1);
});

test('while the Raynlens server does not answer for a page, it is waited for, and nothing is held against the page', () => {
  const s = open({ r: going([1, 2]), k: FRESH }, 1, NOW);
  const down = heardIn(s.r, s.k, said(1, { out: true }), NOW + SEC);
  assert.deepEqual([stepOf(down.r, down.k, NOW + DOWN_MS - 1), stepOf(down.r, down.k, NOW + DOWN_MS)], [{ wait: NOW + DOWN_MS }, 'late']);
  const late = lateIn(down.r, down.k, NOW + DOWN_MS);
  assert.deepEqual([late.r.late, late.k.shut, stepOf(late.r, late.k, NOW + DOWN_MS)], [0, {}, 'ask']);
  // It answers again.
  assert.equal(heardIn(down.r, down.k, said(1), NOW + MIN).r.read, 1);
});

test('only the page in its tab is heard', () => {
  const s = open({ r: going([1, 2]), k: FRESH }, 1, NOW);
  for (const other of [said(1, { tab: 8 }), said(2), said(1, { url: undefined }), said(1, { url: AQ_CARS }), said(1, { cars: [] }), said(1, { cars: [{ url: null, damage: null }] })]) {
    const { r, k } = heardIn(s.r, s.k, other, NOW + SEC);
    assert.deepEqual([r, k], [s.r, s.k], JSON.stringify(other).slice(0, 120));
  }
  // In Arabic, or said twice.
  const ar = heardIn(s.r, s.k, said(1, { url: pageOf(1).replace('.com/', '.com/ar/') }), NOW + SEC);
  assert.equal(ar.r.read, 1);
  assert.equal(heardIn(ar.r, ar.k, said(1), NOW + 2 * SEC).r, ar.r);
  assert.equal(heardIn(NOT_READING, FRESH, said(1), NOW).r, NOT_READING);
});

test('when only pages without a known address are left, the list of the cars opens, which gives them; every six hours at most', () => {
  assert.deepEqual(stepOf({ ...NOT_READING, unread: unread([1], 3) }, FRESH, NOW), opens(1), 'first those known');
  const r = { ...NOT_READING, unread: unread([], 3) };
  assert.deepEqual(stepOf(r, FRESH, NOW), { open: AQ_CARS, id: '' });
  let s = { r: openedIn(r, TAB, '', NOW), k: keptOpen(FRESH, AQ_CARS, '', NOW) };
  assert.deepEqual(countOf(s.r, s.k, NOW), { read: 0, left: 0 });
  const list = (over: Partial<Said> = {}): Said => ({ tab: TAB, url: AQ_CARS, cars: [{ url: pageOf(1), damage: null }], out: false, ...over });
  s = heardIn(s.r, s.k, list(), NOW + 8 * SEC);
  assert.deepEqual(stepOf(s.r, s.k, NOW + 17 * SEC), { wait: NOW + 18 * SEC });
  // It had the cars of an old sale at first, and its photos come last: it is waited for again each time it says more, for a minute at most.
  const more = heardIn(s.r, s.k, list(), NOW + 15 * SEC);
  assert.deepEqual([stepOf(more.r, more.k, NOW + 18 * SEC), stepOf(more.r, more.k, NOW + 25 * SEC)], [{ wait: NOW + 25 * SEC }, 'ask']);
  const on = heardIn(s.r, s.k, list(), NOW + 54 * SEC);
  assert.deepEqual([stepOf(on.r, on.k, NOW + 54 * SEC), stepOf(on.r, on.k, NOW + 55 * SEC)], [{ wait: NOW + 55 * SEC }, 'ask']);
  assert.equal(stepOf(s.r, s.k, NOW + 18 * SEC), 'ask', 'the server knows the addresses now');
  // What a car's page says there is not the list's.
  const listing = openedIn(r, TAB, '', NOW);
  assert.equal(heardIn(listing, FRESH, said(1), NOW + SEC).r, listing);
  assert.deepEqual(stepOf({ ...s.r, unread: unread([1, 2], 1, NOW + 18 * SEC) }, s.k, NOW + 18 * SEC), opens(1));
  // Some are still missing: in the list of another sale.
  const later = (ms: number) => stepOf({ ...NOT_READING, unread: unread([], 1, NOW + ms) }, keptOf(s.k, NOW + ms), NOW + ms);
  assert.deepEqual([later(6 * HOUR - 1), later(6 * HOUR)], [{ over: NOW + 6 * HOUR - 1 + 10 * MIN }, { open: AQ_CARS, id: '' }]);
  // It does not come: given up as a page is.
  const late = lateIn(openedIn(r, TAB, '', NOW), FRESH, NOW + LATE_MS);
  assert.deepEqual([late.r.late, late.k.shut], [1, {}]);
});

test('the list just opened for a sale gives the addresses that are missing: no other opens beside it', () => {
  const r = { ...NOT_READING, unread: unread([], 3) };
  const page = { purpose: 'list', house: 'aq', lane: null } as const;
  const visits = visited(visited(visitsOf(null, NOW), { ...page, sale: 'aq-20270114' }, NOW - 10 * SEC), { ...page, sale: 'aq-20270115' }, NOW - HOUR);
  const until = listUntil(visits, NOW);
  assert.equal(until, NOW + 80 * SEC);
  assert.deepEqual([stepOf(r, FRESH, NOW, until), stepOf(r, FRESH, until, until)], [{ wait: until }, { open: AQ_CARS, id: '' }], 'it gave none');
  assert.deepEqual(stepOf({ ...r, unread: unread([1], 3) }, FRESH, NOW, until), opens(1), 'the pages already known do not wait for it');
  // The server has its cars: what is left is asked for at once. It is not the list opened here, which may still open.
  const list: Said = { tab: 8, url: AQ_CARS, cars: [{ url: pageOf(1), damage: null }], out: false };
  const heard = heardIn(r, FRESH, list, NOW + SEC);
  assert.deepEqual([stepOf(heard.r, heard.k, NOW + SEC, until), heard.k], ['ask', FRESH]);
  // Nothing was missing, nothing is known yet, the server did not take it, or it is the page of a car.
  for (const [was, its] of [[going([1]), list], [NOT_READING, list], [r, { ...list, out: true }], [r, { ...said(1), tab: 8 }]] as const) assert.equal(heardIn(was, FRESH, its, NOW + SEC).r, was);
  // None was opened; or the computer's clock was put back since.
  for (const never of [listUntil(visitsOf(null, NOW), NOW), listUntil(visits, NOW - 2 * HOUR)]) assert.deepEqual(stepOf(r, FRESH, NOW, never), { open: AQ_CARS, id: '' });
});

test('the cars of a list whose sale nobody can tell are not on the site: the page of one of them comes first, which tells it for them all', () => {
  const undated = (n: number, over: object = {}) => ({ url: pageOf(n), damage: null, undated: true, ...over });
  const list = (cars: Said['cars'], over: Partial<Said> = {}): Said => ({ tab: TAB, url: AQ_CARS, cars, out: false, ...over });
  const r = { ...going([1], { unread: unread([1], 3) }), tab: TAB };
  // The list speaks, here in the tab of the pages: first its old cars, whose sale is known.
  let s = { r: openedIn(r, TAB, '', NOW), k: keptOpen(FRESH, AQ_CARS, '', NOW) };
  s = heardIn(s.r, s.k, list([{ url: pageOf(50), damage: null }]), NOW + SEC);
  assert.deepEqual(s.r.undated, []);
  s = heardIn(s.r, s.k, list([undated(9, { undated: false }), undated(4, { url: null }), undated(5), undated(6), undated(7), undated(8)]), NOW + 2 * SEC);
  assert.deepEqual(s.r.undated, [5, 6, 7].map(pageOf), 'a few of them');
  assert.equal(stepOf(s.r, s.k, NOW + 12 * SEC), 'ask', 'their photos may have come with their addresses');
  s = { ...s, r: { ...s.r, unread: unread([1], 0, NOW + 12 * SEC) } };
  assert.deepEqual([stepOf(s.r, s.k, NOW + 12 * SEC), countOf(s.r, s.k, NOW + 12 * SEC).left], [opens(5), 4]);
  // Its page is read: the server has those around it, and is asked at once what is left. No other page does that.
  s = open(s, 5, NOW + 12 * SEC);
  s = heardIn(s.r, s.k, said(5), NOW + 14 * SEC);
  assert.equal(stepOf(s.r, s.k, NOW + 22 * SEC), 'ask');
  s = { ...s, r: { ...s.r, unread: unread([8, 6, 7, 1], 0, NOW + 22 * SEC) } };
  assert.deepEqual([stepOf(s.r, s.k, NOW + 22 * SEC), countOf(s.r, s.k, NOW + 22 * SEC)], [opens(6), { read: 1, left: 4 }]);
  const other = heardIn(openedIn(s.r, TAB, idOf(8), NOW), s.k, said(8), NOW + SEC);
  assert.equal(other.r.unread, s.r.unread);
  // None of them said it: each is read once, and no more until a list says so again.
  let k = s.k;
  for (const n of [5, 6, 7]) k = heardIn(openedIn(s.r, TAB, idOf(n), NOW), k, said(n), NOW).k;
  assert.deepEqual(stepOf({ ...s.r, page: null, unread: unread([], 0, NOW + MIN) }, k, NOW + MIN), { over: NOW + 11 * MIN });

  // A list the reader opened says it too, before any tab is there or beside it; its last word is the right one.
  const theirs = heardIn(NOT_READING, FRESH, list([undated(5)], { tab: 8 }), NOW);
  assert.deepEqual([theirs.r, theirs.k], [{ ...NOT_READING, undated: [pageOf(5)], undatedAt: NOW }, FRESH]);
  assert.deepEqual(heardIn(theirs.r, FRESH, list([undated(5, { undated: false })], { tab: 8 }), NOW).r.undated, []);
  assert.deepEqual(heardIn(s.r, s.k, list([undated(1)], { tab: 8 }), NOW + 23 * SEC).r, { ...s.r, undated: [pageOf(1)], undatedAt: NOW + 23 * SEC }, 'the page under way goes on');
  // It may still be changing, from the cars of an old sale to those of now: nothing opens for them until it says the same for ten seconds.
  const at = (r: Reading, ms: number) => stepOf({ ...r, unread: unread([1]) }, FRESH, NOW + ms);
  assert.deepEqual([at(theirs.r, 0), at(theirs.r, 10 * SEC - 1), at(theirs.r, 10 * SEC)], [{ wait: NOW + 10 * SEC }, { wait: NOW + 10 * SEC }, opens(5)]);
  const same = heardIn(theirs.r, FRESH, list([undated(5)], { tab: 8 }), NOW + 4 * SEC);
  assert.equal(same.r, theirs.r);
  const changed = heardIn(theirs.r, FRESH, list([undated(6)], { tab: 8 }), NOW + 4 * SEC);
  assert.deepEqual([at(changed.r, 10 * SEC), at(changed.r, 14 * SEC)], [{ wait: NOW + 14 * SEC }, opens(6)]);
  assert.deepEqual(at(heardIn(theirs.r, FRESH, list([undated(6, { undated: false })], { tab: 8 }), NOW + 4 * SEC).r, 4 * SEC), opens(1), 'the site has them: the other pages do not wait');
  assert.deepEqual(at(theirs.r, -SEC), 'ask', "the computer's clock was put back");
  assert.deepEqual(stepOf({ ...theirs.r, unread: unread([1], 0, NOW - HOUR) }, FRESH, NOW - HOUR), opens(5), 'by an hour: not waited for');
  // Not while the Raynlens server does not answer, nor the cars under the page of another.
  for (const not of [list([undated(1)], { out: true }), list([undated(1)], { url: pageOf(1), tab: 8 })]) assert.equal(heardIn(theirs.r, FRESH, not, NOW).r, theirs.r);
});

test('none opens for a while once the house turned a page down, here or elsewhere; the reader may only go on with what they stopped', () => {
  for (const [why, hours] of [['refused', 12], ['stopped', 12], ['closed', 1], ['late', 1]] as const) {
    const k = restFor(FRESH, why, NOW);
    assert.equal(REST_MS[why], hours * HOUR);
    assert.deepEqual(restOf(keptOf(k, NOW + hours * HOUR - 1), undefined, NOW + hours * HOUR - 1), { until: NOW + hours * HOUR, why });
    assert.equal(restOf(keptOf(k, NOW + hours * HOUR), undefined, NOW + hours * HOUR), null);
    assert.equal(resumed(k).rest?.why, why === 'refused' ? 'refused' : undefined);
  }
  // The list may open again with them.
  assert.deepEqual([resumed(keptOpen(FRESH, AQ_CARS, '', NOW)).listAt, resumed(restFor(keptOpen(FRESH, AQ_CARS, '', NOW), 'refused', NOW)).listAt], [0, NOW]);
  // Another page that opened by itself was turned down (opener.ts).
  const house = { until: NOW + 12 * HOUR, why: 'refused' };
  assert.deepEqual(restOf(FRESH, NOW, NOW + HOUR), house);
  assert.deepEqual(restOf(restFor(FRESH, 'stopped', NOW + HOUR), NOW, NOW + HOUR), house, 'the way to go on is not offered');
  assert.equal(restOf(FRESH, NOW, NOW + 12 * HOUR), null);
  assert.equal(restOf(FRESH, NOW + 1, NOW), null, 'the clock was put back');
  // The later of the two.
  assert.deepEqual(restOf(restFor(FRESH, 'refused', NOW + HOUR), NOW, NOW + HOUR), { until: NOW + 13 * HOUR, why: 'refused' });
});

test('what is kept from one day to the next is taken as it may be used', () => {
  const k: Kept = { ...FRESH, shut: { a: { until: NOW + HOUR, late: 2 }, b: { until: NOW - HOUR, late: 1 } }, rest: { until: NOW + HOUR, why: 'stopped' }, stalls: 1, listAt: NOW - HOUR, open: pageOf(1) };
  assert.deepEqual(keptOf(k, NOW), k, 'one given up lately is known for a day: it is left for longer the next time');
  const none = { reads: FRESH.reads, shut: {}, rest: null, stalls: 0, listAt: 0, open: null };
  const odd = { shut: { a: { until: NOW + 25 * HOUR, late: 0 }, b: { until: NOW - 24 * HOUR, late: 1 }, c: null, d: { until: 'x' } }, rest: { until: NOW + 13 * HOUR, why: 'stopped' }, listAt: NOW + 1, open: AQ_CARS };
  for (const v of [undefined, null, 'x', {}, odd, { shut: 'x', rest: { until: NOW, why: 'late' }, listAt: 'x', open: 5 }, { rest: { until: NOW + HOUR, why: 'other' } }]) assert.deepEqual(keptOf(v, NOW), none, JSON.stringify(v));
});

test('a page read by a version of the extension that took less from it may open again; one that said nothing waits as it did', () => {
  const k: Kept = { ...FRESH, shut: { a: { until: NOW + HOUR, late: 0 }, b: { until: NOW + HOUR, late: 2 } } };
  assert.deepEqual(keptOf(k, NOW), k);
  const { reads: _, ...before } = k;
  for (const was of [before, { ...before, reads: 1 }]) assert.deepEqual(keptOf(was, NOW), { ...k, shut: { b: k.shut.b } });
});

test('a new tab starts the count again; the same one goes on', () => {
  const r = { ...going([1, 2]), tab: TAB, read: 5, seen: true };
  assert.deepEqual([openedIn(r, TAB, idOf(1), NOW).read, openedIn(r, TAB, idOf(1), NOW).seen, openedIn(r, 8, idOf(1), NOW).read, openedIn(r, 8, idOf(1), NOW).seen], [5, true, 0, false]);
});
