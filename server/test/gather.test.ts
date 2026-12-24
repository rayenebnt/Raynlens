// The extension's one button that gathers the ads of dubizzle and YallaMotor (prototype/src/extension/gather.ts): which page
// comes next on each site, how long after the one before, and when a site is over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addressOn, AGAIN_MS, begin, DOWN_MS, goingOn, heard, lately, LATE_MS, leftOn, listOf, NO_PAGE_MS, nextLookAt, nextOn, overAt, PACE_MOST_MS, PACE_MS, paceFor,
  readOf, REST_MS, restOf, slower, totalOf, waited, type Gathered, type Gathering, type GatherPage, type SiteRun,
} from '../../prototype/src/extension/gather.ts';
import type { AdSite, AdsPage } from '../../prototype/src/extension/ads.ts';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const page = (model: string, year: number, cars = 1): GatherPage => ({ make: 'Nissan', model, year, cars });
const SUNNY = page('Sunny', 2016, 5);
const ALTIMA = page('Altima', 2019, 3);
const TIIDA = page('Tiida', 2010, 1);
const PATROL = page('Patrol', 2021, 4);
const LIST = { cars: 13, pages: [SUNNY, ALTIMA, TIIDA], later: [PATROL] };
const news = (over: Partial<AdsPage> = {}): AdsPage => ({
  kind: 'ads', url: addressOn('dubizzle', SUNNY), site: 'dubizzle', state: 'done', doc: 'one', taken: 20, fresh: 12, ...over,
});
const asked = (over: Partial<SiteRun> = {}): SiteRun => ({ ...begin(LIST, {}, NOW).sites.dubizzle, tab: 7, page: addressOn('dubizzle', SUNNY), at: NOW, ...over });

test('each page has its address: a year on dubizzle, the years beside it too on YallaMotor', () => {
  assert.equal(addressOn('dubizzle', SUNNY), 'https://uae.dubizzle.com/motors/used-cars/nissan/sunny/s/year/2016/');
  assert.equal(addressOn('yallamotor', SUNNY), 'https://uae.yallamotor.com/used-cars/nissan/sunny/yr_2015_2017');
});

test('the two sites share the pages that matter first: each is opened once, on whichever is free', () => {
  const opened: Gathered = {};
  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    // YallaMotor's pages come more often.
    const site = i % 3 ? 'yallamotor' : 'dubizzle';
    const next = nextOn(site, { ...LIST, all: false }, opened, NOW);
    order.push(next ? `${site[0]} ${next.model}` : `${site[0]} -`);
    if (next) opened[addressOn(site, next)] = NOW;
  }
  assert.deepEqual(order, ['d Sunny', 'y Altima', 'y Tiida', 'd -', 'y -', 'y -'], 'none for later');
});

test('when the reader goes on: what one site had too little for, on the other, then the pages for later', () => {
  const all = { ...LIST, all: true };
  const on = (site: AdSite, p: GatherPage, ago: number) => ({ [addressOn(site, p)]: NOW - ago });
  const hour = 3_600_000;
  // Sunny and Tiida were opened on YallaMotor, and their cars wait all the same; Altima just was: its values may not follow yet.
  const opened = { ...on('yallamotor', SUNNY, hour), ...on('yallamotor', ALTIMA, 60_000), ...on('yallamotor', TIIDA, hour) };
  assert.equal(nextOn('dubizzle', all, opened, NOW)?.model, 'Sunny');
  assert.equal(nextOn('dubizzle', all, { ...opened, ...on('dubizzle', SUNNY, 0) }, NOW)?.model, 'Tiida');
  assert.equal(nextOn('dubizzle', all, { ...opened, ...on('dubizzle', SUNNY, 0), ...on('dubizzle', TIIDA, 0) }, NOW)?.model, 'Patrol');
  assert.equal(nextOn('yallamotor', all, opened, NOW)?.model, 'Patrol', 'it opened the first three itself');
  // One for later is opened once.
  assert.equal(nextOn('yallamotor', all, { ...opened, ...on('dubizzle', PATROL, hour) }, NOW), null);
  // One that matters and that neither opened comes before all these.
  assert.equal(nextOn('dubizzle', { ...all, pages: [...LIST.pages, page('Rogue', 2016)] }, opened, NOW)?.model, 'Rogue');
  // A page whose cars no longer wait is off the list: it is not opened on the other site.
  assert.equal(nextOn('dubizzle', { pages: [ALTIMA], later: [], all: true }, on('yallamotor', SUNNY, hour), NOW)?.model, 'Altima');
});

test('a page opened lately is left alone, then opened again after three days', () => {
  const url = addressOn('dubizzle', SUNNY);
  assert.deepEqual(lately({ [url]: NOW - 1_000, old: NOW - AGAIN_MS, odd: 'x', ahead: NOW + 1 }, NOW), { [url]: NOW - 1_000 });
  assert.deepEqual(lately(undefined, NOW), {});
  // One that gave nothing, until then; the computer's clock may have been put back since.
  const rare = { until: NOW + NO_PAGE_MS };
  assert.deepEqual(lately({ [url]: rare, over: { until: NOW }, far: { until: NOW + NO_PAGE_MS + 1 }, odd: { until: 'x' }, nil: null }, NOW), { [url]: rare });
});

test('what is kept of a page once read: a model that is not there is left for longer', () => {
  assert.equal(readOf(news(), NOW), NOW);
  assert.equal(readOf(news({ fresh: 0 }), NOW), NOW, 'its ads were known already');
  assert.deepEqual(readOf(news({ state: 'missing', taken: 0, fresh: 0 }), NOW), { until: NOW + NO_PAGE_MS });
  assert.deepEqual(readOf(news({ state: 'none', taken: 0, fresh: 0 }), NOW), { until: NOW + AGAIN_MS });
  assert.deepEqual(readOf(news({ url: 'https://uae.yallamotor.com/used-cars?filters=nissan%2Fsunny&message=no_results' }), NOW), { until: NOW + AGAIN_MS }, 'its ads are of other cars');
  for (const state of ['reading', 'down', 'off', 'refused'] as const) assert.equal(readOf(news({ state, taken: 0, fresh: 0 }), NOW), null, state);
});

test('a page that one site does not have is for the other, once the reader goes on', () => {
  const opened: Gathered = { [addressOn('yallamotor', SUNNY)]: { until: NOW + NO_PAGE_MS }, [addressOn('yallamotor', ALTIMA)]: NOW - 60_000 };
  assert.equal(nextOn('yallamotor', { ...LIST, all: false }, opened, NOW)?.model, 'Tiida');
  assert.equal(nextOn('dubizzle', { ...LIST, all: false }, opened, NOW)?.model, 'Tiida', 'each once: the run stays short');
  const last = { ...opened, [addressOn('yallamotor', TIIDA)]: NOW };
  assert.equal(nextOn('dubizzle', { ...LIST, all: false }, last, NOW), null);
  // At once: nothing is to come of it. The two others were just read, and their values may not follow yet.
  assert.equal(nextOn('dubizzle', { ...LIST, all: true }, last, NOW)?.model, 'Sunny');
  assert.equal(nextOn('yallamotor', { ...LIST, all: true }, last, NOW)?.model, 'Patrol');
  assert.equal(leftOn([{ site: 'dubizzle', pace: PACE_MS.dubizzle }], { pages: [SUNNY], later: [], all: true }, last, NOW).pages, 1);
  assert.equal(leftOn([{ site: 'yallamotor', pace: PACE_MS.yallamotor }], { pages: [SUNNY], later: [], all: true }, last, NOW).pages, 0);
});

test('what a page says of itself', () => {
  const site = asked();
  assert.equal(heard(site, news({ state: 'reading' })), site, 'not read yet');
  const read = heard(site, news());
  assert.deepEqual([read.page, read.pages, read.ads, read.empty, read.end, read.doc], [null, 1, 12, 0, null, 'one']);
  // The page before speaks again while the next one comes.
  const next = { ...read, page: addressOn('dubizzle', ALTIMA), at: NOW + PACE_MS.dubizzle };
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
  // Whether they are not there, or have none.
  for (let i = 0; i < 39; i++) site = { ...heard(site, { ...none, state: i % 2 ? 'none' : 'missing', doc: `d${i}` }), page: 'x' };
  assert.deepEqual([site.pages, site.empty, site.end], [39, 39, null]);
  assert.equal(heard(site, news({ doc: 'full' })).empty, 0);
  assert.equal(heard(site, { ...none, doc: 'last' }).end, 'empty');
});

test('a page that does not come is given up, and the site after five', () => {
  let site = asked();
  assert.equal(waited(site, NOW + LATE_MS - 1), site);
  site = waited(site, NOW + LATE_MS);
  assert.deepEqual([site.page, site.late, site.end], [null, 1, null]);
  assert.equal(waited(site, NOW + LATE_MS * 9), site, 'nothing is waited for');
  for (let i = 0; i < 3; i++) site = waited({ ...site, page: 'x' }, NOW + LATE_MS);
  assert.deepEqual([site.late, site.end], [4, null]);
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
  assert.equal(nextLookAt(asked({ page: null })), NOW + 30_000);
  assert.equal(nextLookAt(asked({ page: null, pace: 60_000 })), NOW + 60_000);
  assert.equal(nextLookAt(asked({ end: 'done' })), null);
});

test('it begins on both sites, but one that refused a page lately, and ends when both do', () => {
  const g = begin(LIST, {}, NOW);
  assert.deepEqual([g.over, g.all, g.waited, g.cars, g.later, g.sites.dubizzle.end, g.sites.yallamotor.end], [null, false, 13, 13, [PATROL], null, null]);
  assert.equal(begin(LIST, { all: true }, NOW).all, true);
  // In turn: the second site a little after the first, at once when it is alone.
  assert.ok(nextLookAt(g.sites.dubizzle)! <= NOW);
  assert.equal(nextLookAt(g.sites.yallamotor), NOW + PACE_MS.yallamotor / 2);
  assert.ok(nextLookAt(begin(LIST, { rest: { dubizzle: NOW + 60_000 } }, NOW).sites.yallamotor)! <= NOW);
  const rest = { yallamotor: NOW + 60_000 };
  assert.equal(restOf(rest, 'yallamotor', NOW), NOW + 60_000);
  assert.equal(restOf(rest, 'dubizzle', NOW), null);
  assert.equal(restOf(rest, 'yallamotor', NOW + 60_000), null);
  // The computer's clock was put back.
  assert.equal(restOf({ dubizzle: NOW + REST_MS * 3 }, 'dubizzle', NOW), null);
  const one = begin(LIST, { rest }, NOW);
  assert.deepEqual([one.over, one.sites.dubizzle.end, one.sites.yallamotor.end], [null, null, 'refused']);
  assert.equal(overAt({ ...one, sites: { ...one.sites, dubizzle: { ...one.sites.dubizzle, end: 'done' } } }, NOW + 5).over, NOW + 5);
  // The Raynlens server does not answer.
  const none = begin(null, {}, NOW);
  assert.deepEqual([none.over, none.sites.dubizzle.end], [NOW, 'server']);
});

test('a site that refused a page gets the next ones half as often, never more often than the others do', () => {
  assert.deepEqual([paceFor(undefined, 'dubizzle'), paceFor({}, 'yallamotor'), paceFor({ yallamotor: 'x' }, 'yallamotor')], [30_000, 8_000, 8_000]);
  assert.deepEqual([slower(8_000), slower(16_000), slower(40_000), slower(PACE_MOST_MS)], [16_000, 32_000, 60_000, 60_000]);
  const paces = { yallamotor: slower(8_000), dubizzle: 1 };
  assert.deepEqual([paceFor(paces, 'yallamotor'), paceFor(paces, 'dubizzle'), paceFor({ yallamotor: 1e9 }, 'yallamotor')], [16_000, 30_000, PACE_MOST_MS]);
  const g = begin(LIST, { paces }, NOW);
  assert.deepEqual([g.sites.yallamotor.pace, g.sites.dubizzle.pace], [16_000, 30_000]);
});

test('about how long it takes', () => {
  const both = (['dubizzle', 'yallamotor'] as const).map((site) => ({ site, pace: PACE_MS[site] }));
  const alone = [both[1]!];
  const many = Array.from({ length: 190 }, (_, i) => page(`Model${i}`, 2015));
  const some = Array.from({ length: 95 }, (_, i) => page(`Other${i}`, 2015));
  const short = { pages: many, later: some, all: false };
  // In a minute, two pages on dubizzle and seven and a half on YallaMotor.
  assert.deepEqual(leftOn(both, short, {}, NOW), { pages: 190, minutes: 20 });
  assert.deepEqual(leftOn(alone, short, {}, NOW), { pages: 190, minutes: 25 });
  assert.equal(leftOn([{ site: 'yallamotor', pace: 16_000 }], short, {}, NOW).minutes, 51, 'at the pace the pages really come');
  const all = (site: AdSite, at: number) => Object.fromEntries(many.map((p) => [addressOn(site, p), at]));
  assert.deepEqual(leftOn(both, short, all('yallamotor', NOW - 3_600_000), NOW), { pages: 0, minutes: 0 }, 'each once');
  // The rest: those of YallaMotor whose cars still wait are for dubizzle, and those for later for both.
  const rest = { ...short, all: true };
  assert.deepEqual(leftOn(both, rest, all('yallamotor', NOW - 3_600_000), NOW), { pages: 285, minutes: 95 });
  assert.deepEqual(leftOn(both, rest, all('yallamotor', NOW - 60_000), NOW), { pages: 171, minutes: 38 }, 'just opened: some of them only');
  assert.deepEqual(leftOn(alone, rest, all('yallamotor', NOW - 3_600_000), NOW), { pages: 95, minutes: 13 });
  assert.deepEqual(leftOn(both, { ...rest, later: [] }, { ...all('dubizzle', NOW - 1), ...all('yallamotor', NOW - 1) }, NOW), { pages: 0, minutes: 0 });
  assert.deepEqual(leftOn([], short, {}, NOW), { pages: 0, minutes: 0 }, 'both left alone');
  assert.equal(leftOn(both, { pages: [SUNNY], later: [], all: false }, {}, NOW).minutes, 1);
});

test('its real pace and what it brought', () => {
  const g: Gathering = begin(LIST, {}, NOW);
  assert.deepEqual(goingOn(g, NOW + 1_000), [{ site: 'dubizzle', pace: 30_000 }, { site: 'yallamotor', pace: 8_000 }]);
  const some: Gathering = { ...g, sites: { dubizzle: { ...g.sites.dubizzle, pages: 10, ads: 120, end: 'refused' }, yallamotor: { ...g.sites.yallamotor, pages: 6, ads: 40 } } };
  assert.deepEqual(goingOn(some, NOW + 60_000), [{ site: 'yallamotor', pace: 10_000 }]);
  assert.deepEqual(goingOn(some, NOW + 40_000), [{ site: 'yallamotor', pace: 8_000 }], 'never sooner than it may');
  assert.deepEqual(totalOf(some), { pages: 16, ads: 160 });
});

test("the server's list, as it may be used", () => {
  assert.deepEqual(listOf({ wanted: [], ...LIST }), LIST);
  assert.deepEqual(listOf({ cars: 2, pages: [SUNNY, { make: 'Kia' }, null, { ...ALTIMA, year: '2019' }] }), { cars: 2, pages: [SUNNY], later: [] });
  for (const odd of [null, {}, { wanted: [] }, { cars: 3 }, 'x']) assert.equal(listOf(odd), null);
});
