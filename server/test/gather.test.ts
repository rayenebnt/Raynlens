// The extension's one button that gathers the ads of dubizzle and YallaMotor (prototype/src/extension/gather.ts): which page
// comes next on each site, and when a site is over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addressOn, AGAIN_MS, begin, DOWN_MS, heard, lately, LATE_MS, leftOn, listOf, nextLookAt, nextOn, overAt, PACE_MS, paceOf, REST_MS, restOf, totalOf, waited,
  type Gathered, type Gathering, type GatherPage, type SiteRun,
} from '../../prototype/src/extension/gather.ts';
import type { AdsPage } from '../../prototype/src/extension/ads.ts';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const page = (model: string, year: number, cars = 1): GatherPage => ({ make: 'Nissan', model, year, cars });
const SUNNY = page('Sunny', 2016, 5);
const ALTIMA = page('Altima', 2019, 3);
const TIIDA = page('Tiida', 2010, 1);
const LIST = { cars: 9, pages: [SUNNY, ALTIMA, TIIDA] };
const news = (over: Partial<AdsPage> = {}): AdsPage => ({
  kind: 'ads', url: addressOn('dubizzle', SUNNY), site: 'dubizzle', state: 'done', doc: 'one', taken: 20, fresh: 12, ...over,
});
const asked = (over: Partial<SiteRun> = {}): SiteRun => ({ ...begin(LIST, null, NOW).sites.dubizzle, tab: 7, page: addressOn('dubizzle', SUNNY), at: NOW, ...over });

test('each page has its address: a year on dubizzle, the years beside it too on YallaMotor', () => {
  assert.equal(addressOn('dubizzle', SUNNY), 'https://uae.dubizzle.com/motors/used-cars/nissan/sunny/s/year/2016/');
  assert.equal(addressOn('yallamotor', SUNNY), 'https://uae.yallamotor.com/used-cars/nissan/sunny/yr_2015_2017');
});

test('the two sites share the pages: one opened on neither first, then those the other opened', () => {
  const opened: Gathered = {};
  const order: string[] = [];
  for (let i = 0; i < 8; i++) {
    const site = i % 2 ? 'yallamotor' : 'dubizzle';
    const next = nextOn(site, LIST.pages, opened);
    order.push(next ? `${site[0]} ${next.model}` : `${site[0]} -`);
    if (next) opened[addressOn(site, next)] = NOW;
  }
  assert.deepEqual(order, ['d Sunny', 'y Altima', 'd Tiida', 'y Sunny', 'd Altima', 'y Tiida', 'd -', 'y -']);
  // A page whose cars no longer wait is off the list: it is not opened again on the other site.
  assert.equal(nextOn('yallamotor', [ALTIMA], { [addressOn('dubizzle', SUNNY)]: NOW })?.model, 'Altima');
});

test('a page opened lately is left alone, then opened again after three days', () => {
  const url = addressOn('dubizzle', SUNNY);
  assert.deepEqual(lately({ [url]: NOW - 1_000, old: NOW - AGAIN_MS, odd: 'x', ahead: NOW + 1 }, NOW), { [url]: NOW - 1_000 });
  assert.deepEqual(lately(undefined, NOW), {});
});

test('what a page says of itself', () => {
  const site = asked();
  assert.equal(heard(site, news({ state: 'reading' })), site, 'not read yet');
  const read = heard(site, news());
  assert.deepEqual([read.page, read.pages, read.ads, read.empty, read.end, read.doc], [null, 1, 12, 0, null, 'one']);
  // The page before speaks again while the next one comes.
  const next = { ...read, page: addressOn('dubizzle', ALTIMA), at: NOW + PACE_MS };
  assert.equal(heard(next, news({ fresh: 14 })), next);
  assert.equal(heard(next, news({ doc: 'two', fresh: 3 })).ads, 15);
  // Between two pages, nothing is waited for.
  assert.equal(heard(read, news({ doc: 'two' })), read);

  const refused = heard(next, news({ doc: 'two', state: 'refused', taken: 0, fresh: 0 }));
  assert.deepEqual([refused.end, refused.page, refused.pages], ['refused', next.page, 1], 'over at once; its page is still to be read');
  assert.equal(heard(next, news({ doc: 'two', state: 'off', taken: 0, fresh: 0 })).end, 'stopped');
});

test('a site whose pages show no car, one after the other, is left; a car starts the count again', () => {
  const none = news({ state: 'none', taken: 0, fresh: 0 });
  let site = asked();
  for (let i = 0; i < 11; i++) site = { ...heard(site, { ...none, doc: `d${i}` }), page: 'x' };
  assert.deepEqual([site.empty, site.end], [11, null]);
  assert.equal(heard(site, news({ doc: 'full' })).empty, 0);
  assert.equal(heard(site, { ...none, doc: 'last' }).end, 'empty');
});

test('a page that does not come is given up, and the site after three', () => {
  let site = asked();
  assert.equal(waited(site, NOW + LATE_MS - 1), site);
  site = waited(site, NOW + LATE_MS);
  assert.deepEqual([site.page, site.late, site.end], [null, 1, null]);
  assert.equal(waited(site, NOW + LATE_MS * 9), site, 'nothing is waited for');
  site = waited({ ...site, page: 'x' }, NOW + LATE_MS);
  assert.equal(waited({ ...site, page: 'x' }, NOW + LATE_MS).end, 'late');
  assert.equal(heard({ ...site, page: 'x' }, news()).late, 0, 'one that comes starts the count again');
  // The Raynlens server does not answer: its page asks again by itself, and is waited for longer.
  const down = heard(asked(), news({ state: 'down' }));
  assert.equal(heard(down, news({ state: 'down' })), down);
  assert.equal(waited(down, NOW + LATE_MS), down);
  assert.deepEqual([waited(down, NOW + DOWN_MS).end, waited(down, NOW + DOWN_MS).page], ['server', down.page]);
  assert.equal(heard(down, news()).down, false);
});

test('when to look at a site again', () => {
  assert.equal(nextLookAt(asked()), NOW + LATE_MS);
  assert.equal(nextLookAt(asked({ down: true })), NOW + DOWN_MS);
  assert.equal(nextLookAt(asked({ page: null })), NOW + PACE_MS);
  assert.equal(nextLookAt(asked({ end: 'done' })), null);
});

test('it begins on both sites, but one that refused a page lately, and ends when both do', () => {
  const g = begin(LIST, null, NOW);
  assert.deepEqual([g.over, g.waited, g.cars, g.sites.dubizzle.end, g.sites.yallamotor.end], [null, 9, 9, null, null]);
  // In turn: the second site half a pace after the first, at once when it is alone.
  assert.ok(nextLookAt(g.sites.dubizzle)! <= NOW);
  assert.equal(nextLookAt(g.sites.yallamotor), NOW + PACE_MS / 2);
  assert.ok(nextLookAt(begin(LIST, { dubizzle: NOW + 60_000 }, NOW).sites.yallamotor)! <= NOW);
  const rest = { yallamotor: NOW + 60_000 };
  assert.equal(restOf(rest, 'yallamotor', NOW), NOW + 60_000);
  assert.equal(restOf(rest, 'dubizzle', NOW), null);
  assert.equal(restOf(rest, 'yallamotor', NOW + 60_000), null);
  // The computer's clock was put back.
  assert.equal(restOf({ dubizzle: NOW + REST_MS * 3 }, 'dubizzle', NOW), null);
  const one = begin(LIST, rest, NOW);
  assert.deepEqual([one.over, one.sites.dubizzle.end, one.sites.yallamotor.end], [null, null, 'refused']);
  assert.equal(overAt({ ...one, sites: { ...one.sites, dubizzle: { ...one.sites.dubizzle, end: 'done' } } }, NOW + 5).over, NOW + 5);
  // The Raynlens server does not answer.
  const none = begin(null, null, NOW);
  assert.deepEqual([none.over, none.sites.dubizzle.end], [NOW, 'server']);
});

test('about how long it takes', () => {
  const both = ['dubizzle', 'yallamotor'] as const;
  const many = Array.from({ length: 300 }, (_, i) => page(`Model${i}`, 2015));
  // 300 pages on one site or the other, and four in ten on both: 420, two at a time, eight seconds each.
  assert.deepEqual(leftOn(both, many, {}, NOW), { pages: 420, minutes: 28 });
  assert.deepEqual(leftOn(['dubizzle'], many, {}, NOW), { pages: 300, minutes: 40 });
  assert.equal(leftOn(both, many, {}, NOW, 12_000).minutes, 42, 'at the pace the pages really come');
  const all = (site: 'dubizzle' | 'yallamotor', at: number) => Object.fromEntries(many.map((p) => [addressOn(site, p), at]));
  assert.equal(leftOn(both, many, all('dubizzle', NOW - 3_600_000), NOW).pages, 300, 'still wanted after one site: opened on the other');
  assert.equal(leftOn(both, many, all('dubizzle', NOW - 60_000), NOW).pages, 120, 'just opened: some of them only');
  assert.deepEqual(leftOn(both, many, { ...all('dubizzle', NOW - 1), ...all('yallamotor', NOW - 1) }, NOW), { pages: 0, minutes: 0 });
  assert.equal(leftOn(both, [SUNNY], {}, NOW).minutes, 1);
});

test('its pace and what it brought', () => {
  const g: Gathering = begin(LIST, null, NOW);
  assert.deepEqual(paceOf(g, NOW + 1_000), { sites: ['dubizzle', 'yallamotor'], pace: PACE_MS });
  const some: Gathering = { ...g, sites: { dubizzle: { ...g.sites.dubizzle, pages: 10, ads: 120 }, yallamotor: { ...g.sites.yallamotor, pages: 6, ads: 40, end: 'refused' } } };
  assert.deepEqual(paceOf(some, NOW + 100_000), { sites: ['dubizzle'], pace: 10_000 });
  assert.deepEqual(totalOf(some), { pages: 16, ads: 160 });
});

test("the server's list, as it may be used", () => {
  assert.deepEqual(listOf({ wanted: [], ...LIST }), LIST);
  assert.deepEqual(listOf({ cars: 2, pages: [SUNNY, { make: 'Kia' }, null, { ...ALTIMA, year: '2019' }] }), { cars: 2, pages: [SUNNY] });
  for (const odd of [null, {}, { wanted: [] }, { cars: 3 }, 'x']) assert.equal(listOf(odd), null);
});
