// The server with the accounts on: who may see what of the analyses, the addresses of the accounts and payments, and
// Stripe's notices, with a stand-in for Stripe (fake-stripe.ts) and the codes caught instead of e-mailed.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { AqCar } from '../../collector/src/alqaryah.ts';
import type { CpCar } from '../../collector/src/copart.ts';
import type { PlCar } from '../../collector/src/plc.ts';
import type { ResaleValue } from '../../collector/src/compare.ts';
import { fromListItem } from '../../collector/src/normalize.ts';
import { openStore } from '../../collector/src/store.ts';
import type { RawListItem } from '../../collector/src/types.ts';
import type { Snapshot, SnapshotLot } from '../../collector/src/view.ts';
import { createAccess, type PubLot } from '../src/access.ts';
import { createAccountRoutes } from '../src/account-routes.ts';
import { openAccounts } from '../src/accounts.ts';
import { createFeed, keyOf, type Change, type Feed, type FeedEvent } from '../src/feed.ts';
import type { Lang } from '../src/accounts.ts';
import type { HallAhead, Halls } from '../src/halls.ts';
import { createPhotos } from '../src/photos.ts';
import { createStripe } from '../src/stripe.ts';
import { createWeb } from '../src/web.ts';
import { lightOf, unpack, type LightLot, type LightSnapshot } from '../../prototype/src/lib/light.ts';
import { HOUSES_PARAM } from '../../prototype/src/lib/lot.ts';
import { REPAIRS_PARAM } from '../../prototype/src/lib/repair-ops.ts';
import { fakeStripe, type FakeStripe } from './fake-stripe.ts';

const SITE = 'https://raynlens.example';
const KEY = 'TEST-CODE';
/** Dubai's time, as Emirates Auction writes its ends. */
const dubai = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 19);
const item = (id: number, hoursLeft: number, price: number): RawListItem => ({
  Id: id,
  Title: `2020 Example Car ${id}`,
  Year: 2020,
  Odometer: 50000,
  Tags: [],
  CurrentPriceStr: price.toLocaleString('en-US'),
  Bids: 3,
  EndDate: dubai(Date.now() + hoursLeft * 3_600_000),
  MinIncrement: 100,
  MainImage: `https://cdn.example/${id}/[w]x[h].jpg`,
});
const value = (v: number): ResaleValue =>
  ({
    value: v,
    low: Math.round(v * 0.93),
    high: Math.round(v * 1.07),
    count: 4,
    conf: 'high',
    none: null,
    notes: [],
    comps: [1, 2, 3, 4].map((i) => ({ source: 'cars24', id: `c${i}`, year: 2020, km: 50000, variant: null, city: 'Dubai', price: v, adjusted: v, url: `https://example.com/c${i}` })),
  }) as unknown as ResaleValue;

/** Hours from now to 18:00 tomorrow in Dubai: the good deals close that evening, in one sale, at whatever hour the tests run. */
const HOUR = 3_600_000;
const evening = 42 - ((Date.now() + 4 * HOUR) % (24 * HOUR)) / HOUR;

// The sale: lots 1 to 4, 6 and 7 valued (all but 4 good deals, cheap for their value), lot 5 without a value, but with a
// max bid from identical cars at auction.
const store = openStore(':memory:');
const raws = [item(1, evening, 10_000), item(2, evening + 0.5, 12_000), item(3, evening + 1, 9_000), item(4, evening + 30, 60_000), item(5, evening + 40, 8_000), item(6, evening + 1.5, 11_000), item(7, evening + 2, 10_500)];
store.applyList(raws.map((raw) => ({ core: fromListItem(raw), raw })), new Date().toISOString());
const root = mkdtempSync(join(tmpdir(), 'raynlens-accounts-web-'));
const siteDir = join(root, 'site');
mkdirSync(siteDir, { recursive: true });
writeFileSync(join(siteDir, 'index.html'), '<!DOCTYPE html><html><head><title>Raynlens</title></head><body></body></html>');
const photos = createPhotos(join(root, 'photos'), () => [], () => {});
const real = createFeed(store, photos.spotOf);
const VALUES: Record<string, number> = { '1': 40_000, '2': 45_000, '3': 38_000, '4': 50_000, '6': 42_000, '7': 41_000 };
const USUAL = { price: 9_200, count: 3 };
// The value of lot 6 rests on the average price of its model.
const AVERAGE = { price: 44_000, years: [2020], km: 100_000, cars: 9, day: '2026-11-20', adjusted: 42_000 };
// That of lot 7 is a forecast, its mileage not known.
const FORECAST = { cut: 0.2, km: 122_000 };
const RECENT: SnapshotLot['recent'] = { departures: [], departuresAll: 0, reservedAll: 0, soldAll: 0, usual: USUAL };
// The cars like lot 5 that went through an auction, which its details give.
const PAST: SnapshotLot['past'] = { same: [{ id: 900_001, year: 2020, km: 100_000, specs: 'gcc', price: 8_000, bids: 4, at: new Date().toISOString(), is: 'likely' }], all: 1, sold: 1, unsold: 0, low: 8_000, high: 8_000, near: [] };

// The repairs of a car sold as a total loss: half of the value of lot 1.
const HALF: NonNullable<SnapshotLot['repairs']> = { basis: 'damage', class: 'A', inspectedAt: null, cost: VALUES['1']! / 2, low: VALUES['1']! / 2, high: VALUES['1']! / 2, lines: [], noted: [], risks: [] };

/** The sale as a feed whose changes the test makes. */
function testFeed(base: Snapshot) {
  const run = 'test';
  let seq = 0;
  const lots = new Map<string, SnapshotLot>(
    base.lots.map((l) => {
      const v = VALUES[keyOf(l)];
      return [keyOf(l), v ? { ...l, resale: { ...l.resale, ...value(v), ...(keyOf(l) === '6' ? { average: AVERAGE } : {}), ...(keyOf(l) === '7' ? { forecast: FORECAST } : {}) } } : { ...l, resale: { ...l.resale, none: 'not_enough' }, recent: RECENT }];
    }),
  );
  const kept: FeedEvent[] = [];
  const listeners = new Set<(e: FeedEvent) => void>();
  const since = new Date().toISOString();
  const feed = {
    snapshot: (): Snapshot => ({ ...base, lots: [...lots.values()], live: { run, seq, since } }),
    get cursor() {
      return `${run}.${seq}`;
    },
    after(cursor: string) {
      const m = /^([0-9a-z]+)\.(\d+)$/.exec(cursor);
      if (!m || m[1] !== run) return null;
      return kept.filter((e) => e.seq > Number(m[2]));
    },
    lot: (key: string) => lots.get(key),
    whole: (key: string) => (key === '5' ? { ...lots.get(key)!, past: PAST } : lots.get(key)),
    subscribe(l: (e: FeedEvent) => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    state: () => ({ run, seq, since, lots: lots.size }),
    /** A car of Al Qaryah as the server would estimate it: the first lot's value, under its own number. */
    dated: (cars: AqCar[]) => ({ cars, room: null }),
    estimate: (cars: AqCar[]): SnapshotLot[] => cars.map((c) => ({ ...lots.get('1')!, id: c.lot, house: 'aq' as const })),
    pictured: (): number[] => [],
    /** The same for a car of PLC Auction. */
    estimatePl: (cars: PlCar[]): SnapshotLot[] => cars.map((c) => ({ ...lots.get('1')!, id: Number(c.ref), house: 'pl' as const, ref: `${c.from}-${c.ref}` })),
    unpictured: () => [],
    /** And for one of Copart sold as a total loss: half of that value is counted for its repairs. */
    estimateCp: (cars: CpCar[]): SnapshotLot[] =>
      cars.map((c) => ({ ...lots.get('1')!, id: c.lot, house: 'cp' as const, repairs: { ...HALF, totalled: c.category === 'M' ? 'half' : 'least' } })),
    hallSales: () => [],
    /** A change of the sale, as the collector would bring it. */
    emit(change: Change) {
      if (change.type === 'bid') {
        const l = lots.get(String(change.id))!;
        lots.set(String(change.id), { ...l, price: change.price, bids: change.bids });
      }
      if (change.type === 'lots') for (const l of change.lots) lots.set(keyOf(l), l);
      seq += 1;
      const e: FeedEvent = { id: `${run}.${seq}`, seq, at: new Date().toISOString(), change };
      kept.push(e);
      for (const l of listeners) l(e);
    },
  };
  return feed;
}
const feed = testFeed(real.snapshot());

/** A hall with one car about to come up. */
const AHEAD: HallAhead[] = [
  { house: 'mh', sale: 1874, lane: null, branch: 'Example Branch', empty: null, pause: null, soon: [{ id: 1, n: 3, run: 17, name: 'Kia Rio', year: 2020, max: 12_000 }], left: [1] },
];

let fake: FakeStripe;
const accounts = openAccounts(':memory:');
const codes = new Map<string, string>();
const logs: string[] = [];
let base = '';
let web: ReturnType<typeof createWeb>;

before(async () => {
  fake = await fakeStripe();
  const stripe = createStripe({ key: 'sk_test_abc', publicUrl: SITE, accounts, log: (m) => logs.push(m), base: fake.base });
  const access = createAccess(feed as unknown as Feed);
  const routes = createAccountRoutes({
    accounts,
    stripe,
    access,
    publicUrl: SITE,
    log: (m) => logs.push(m),
    mailer: { sendCode: async (to: string, code: string, _lang: Lang) => void codes.set(to, code) },
  });
  const halls = { now: () => [], rooms: () => ({}), shut: () => [], subscribe: () => () => {}, listed: () => {}, ahead: () => AHEAD } as Partial<Halls> as Halls;
  web = createWeb({ key: KEY, feed: feed as unknown as Feed, photos, halls, siteDir, log: (m) => logs.push(m), status: () => ({ ok: true }), accounts: { routes, access } });
  const at = await web.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${at.port}`;
});
after(async () => {
  await web.close();
  await fake.close();
  accounts.close();
  store.close();
});

const withKey = { 'X-Raynlens-Key': KEY };
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { ...withKey, Origin: SITE, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const lotsAs = async (headers: Record<string, string> = {}) =>
  (await (await fetch(`${base}/api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`, { headers: { ...withKey, ...headers } })).json()) as Snapshot & {
    sample: string;
    teaser?: { grab: number | null; sales: Record<string, number> };
  };

/** Signs in with a code caught on its way: the session's cookie, or the extension's token. */
async function signIn(email: string, kind: 'web' | 'ext' = 'web', from: Record<string, string> = {}): Promise<Record<string, string>> {
  assert.equal((await post('/api/auth/start', { email, lang: 'fr' }, from)).status, 200);
  const code = codes.get(email)!;
  const res = await post('/api/auth/verify', { email, code, lang: 'fr', kind }, from);
  assert.equal(res.status, 200);
  const data = (await res.json()) as { token?: string; account: { plan: string } };
  if (kind === 'ext') return { Authorization: `Bearer ${data.token}` };
  const cookie = String(res.headers.get('set-cookie')).split(';')[0]!;
  return { Cookie: cookie };
}

/** Reads the live channel until `until` holds. */
async function follow(headers: Record<string, string>, until: (events: { type: string; data: any }[]) => boolean, during?: () => void, more = '') {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/live?since=${encodeURIComponent(feed.cursor)}&${REPAIRS_PARAM}&${HOUSES_PARAM}${more}`, { headers: { ...withKey, ...headers }, signal: ac.signal });
  const events: { type: string; data: any }[] = [];
  const reader = res.body!.getReader();
  let text = '';
  let acted = false;
  const timer = setTimeout(() => ac.abort(), 5000);
  try {
    while (!until(events)) {
      const { value, done } = await reader.read();
      if (done) break;
      text += Buffer.from(value).toString('utf8');
      let i: number;
      while ((i = text.indexOf('\n\n')) >= 0) {
        const block = text.slice(0, i);
        text = text.slice(i + 2);
        const type = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (type && data) events.push({ type, data: JSON.parse(data) });
      }
      if (!acted && events.some((e) => e.type === 'status')) {
        acted = true;
        during?.();
      }
    }
  } finally {
    clearTimeout(timer);
    ac.abort();
  }
  return events;
}

test('a visitor gets the lots without their figures, but the example; the counters get their total', async () => {
  const s = await lotsAs();
  assert.ok(s.sample, 'an example car');
  assert.ok(s.teaser && s.teaser.grab !== null && s.teaser.grab > 0, 'the total of the good deals');
  assert.equal(s.teaser.grab % 1000, 0, 'to the thousand');
  const sales = Object.entries(s.teaser.sales);
  assert.ok(sales.length >= 1, "a sale's total");
  for (const [k, v] of sales) {
    assert.match(k, /^ea-\d{4}-\d{2}-\d{2}$/);
    assert.equal(v % 1000, 0);
  }
  const lots = s.lots as PubLot[];
  for (const l of lots) {
    const key = keyOf(l);
    assert.ok(l.pub, `lot ${key} says what anyone may know`);
    if (key === s.sample) {
      assert.equal(l.resale.value, VALUES[key], 'the example stays whole');
      assert.equal(l.pub.hidden, undefined);
    } else if (VALUES[key]) {
      assert.deepEqual([l.resale.value, l.resale.low, l.resale.high, l.resale.conf, l.resale.comps.length], [null, null, null, null, 0], `lot ${key}`);
      assert.equal(l.pub.hidden, true);
      assert.ok(['good', 'fair', 'risky'].includes(l.pub.band));
    } else assert.equal(l.pub.band, 'none');
  }
  const deals = lots.filter((l) => l.pub?.deal !== null).map((l) => [keyOf(l), l.pub!.deal]);
  assert.ok(deals.length >= 2, 'the good deals, in their order');
  assert.deepEqual(
    deals.map(([, d]) => d).sort(),
    deals.map((_, i) => i),
  );
  const res = await fetch(`${base}/api/lots?${REPAIRS_PARAM}&${HOUSES_PARAM}`, { headers: withKey });
  assert.equal(res.headers.get('cache-control'), 'private, no-cache');
  assert.match(String(res.headers.get('vary')), /Cookie/);
  assert.match(String(res.headers.get('etag')), /^"locked-/);
});

test('the lots light and the details of a car keep the same figures from a visitor', async () => {
  const lightAs = async (headers: Record<string, string> = {}) => {
    const res = await fetch(`${base}/api/lots?light=1&${REPAIRS_PARAM}&${HOUSES_PARAM}`, { headers: { ...withKey, ...headers } });
    return { etag: String(res.headers.get('etag')), snap: (await res.json()) as LightSnapshot };
  };
  const detailsAs = async (ids: string[], headers: Record<string, string> = {}) =>
    ((await (await post(`/api/details?${REPAIRS_PARAM}`, { ids }, headers)).json()) as { lots: PubLot[] }).lots;
  const s = await lotsAs();
  const { etag, snap } = await lightAs();
  assert.match(etag, /^"locked-light-/);
  assert.deepEqual(unpack(snap.lots), JSON.parse(JSON.stringify(s.lots.map(lightOf))));
  assert.deepEqual([snap.sample, snap.teaser], [s.sample, s.teaser]);
  // The details: as in the lots this viewer gets, so without the figures but the example's.
  const hidden = (s.lots as PubLot[]).filter((l) => l.pub?.hidden).map(keyOf);
  const seen = await detailsAs([hidden[0]!, hidden[1]!, s.sample]);
  assert.deepEqual(seen.map((l) => [keyOf(l), l.resale.value, l.resale.comps.length, l.pub?.hidden]), [
    [hidden[0], null, 0, true],
    [hidden[1], null, 0, true],
    [s.sample, VALUES[s.sample], 4, undefined],
  ]);
  // Its free analysis: that car whole, for its account only; a paid plan, every one.
  const me = await signIn('light@example.com', 'web', { 'X-Forwarded-For': '192.0.2.9' });
  const { id } = accounts.accountFor('light@example.com', 'en').account;
  accounts.setFreeCar(id, hidden[0]!);
  assert.deepEqual((await detailsAs(hidden.slice(0, 2), me)).map((l) => l.resale.value), [VALUES[hidden[0]!], null]);
  assert.equal((await detailsAs([hidden[0]!]))[0]!.resale.value, null);
  const free = await follow(me, (ev) => ev.some((e) => e.type === 'lots'), () => feed.emit({ type: 'lots', lots: [feed.lot(hidden[0]!)!, feed.lot(hidden[1]!)!], drop: [] }), '&light=1');
  assert.deepEqual(unpack(free.find((e) => e.type === 'lots')!.data.lots).map((l) => l.resale.value), [VALUES[hidden[0]!], null]);
  accounts.addPass('cs_light', id, 'week', Date.now());
  assert.deepEqual((await detailsAs(hidden.slice(0, 2), me)).map((l) => [l.resale.value, l.pub]), hidden.slice(0, 2).map((k) => [VALUES[k], undefined]));
  const paid = await lightAs(me);
  assert.match(paid.etag, /^"full-light-/);
  const valueOf = (l: LightLot) => VALUES[String(l.id)];
  assert.ok(unpack(paid.snap.lots).every((l) => l.pub === undefined && (!valueOf(l) || l.resale.value === valueOf(l))));
});

test('the site is told the accounts are on', async () => {
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /<meta name="raynlens:accounts" content="on">/);
});

test('the requests that change something come from the site or the extension, with JSON', async () => {
  const bare = await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { ...withKey, 'Content-Type': 'application/json' }, body: '{"email":"a@example.com"}' });
  assert.equal(bare.status, 403, 'no Origin');
  const other = await post('/api/auth/start', { email: 'a@example.com' }, { Origin: 'https://evil.example' });
  assert.equal(other.status, 403);
  const form = await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { ...withKey, Origin: SITE, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=a@example.com' });
  assert.equal(form.status, 403, 'a form from another site cannot pass for JSON');
  const ext = await post('/api/auth/start', { email: 'ext@example.com' }, { Origin: `chrome-extension://${'a'.repeat(32)}` });
  assert.equal(ext.status, 200);
  assert.equal(ext.headers.get('access-control-allow-origin'), `chrome-extension://${'a'.repeat(32)}`);
  const noKey = await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { Origin: SITE, 'Content-Type': 'application/json' }, body: '{"email":"a@example.com"}' });
  assert.equal(noKey.status, 401, 'the access code still holds');
  assert.equal((await post('/api/auth/start', { email: 'not-an-address' })).status, 400);
  assert.equal((await post('/api/nope', {})).status, 404);
  const put = await fetch(`${base}/api/lots`, { method: 'PUT', headers: withKey });
  assert.equal(put.status, 405);
  const pre = await fetch(`${base}/api/auth/start`, { method: 'OPTIONS', headers: { Origin: `chrome-extension://${'a'.repeat(32)}` } });
  assert.match(String(pre.headers.get('access-control-allow-methods')), /POST/);
  assert.match(String(pre.headers.get('access-control-allow-headers')), /Authorization/);
});

test('a code: a wrong one refused, the right one opens a session in a cookie only the server reads', async () => {
  assert.equal((await post('/api/auth/start', { email: 'Signup@Example.com', lang: 'ar' })).status, 200);
  const code = codes.get('signup@example.com')!;
  assert.match(code, /^\d{6}$/);
  assert.equal((await post('/api/auth/start', { email: 'signup@example.com' })).status, 429, 'not twice in 30 seconds');
  const wrong = await post('/api/auth/verify', { email: 'signup@example.com', code: code === '000000' ? '111111' : '000000' });
  assert.equal(wrong.status, 400);
  assert.deepEqual(await wrong.json(), { error: 'wrong' });
  const ok = await post('/api/auth/verify', { email: 'signup@example.com', code, lang: 'ar' });
  assert.equal(ok.status, 200);
  const data = (await ok.json()) as { account: { email: string; plan: string; freeCar: null }; created: boolean; token?: string };
  assert.deepEqual([data.account.email, data.account.plan, data.created, data.token], ['signup@example.com', 'free', true, undefined]);
  const cookie = String(ok.headers.get('set-cookie'));
  assert.match(cookie, /^raynlens_session=[A-Za-z0-9_-]{43}; Path=\/api; Max-Age=7776000; HttpOnly; SameSite=Lax; Secure$/);
  const me = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, Cookie: cookie.split(';')[0]! } })).json()) as { account: { email: string } };
  assert.equal(me.account.email, 'signup@example.com');
  const out = await post('/api/auth/logout', {}, { Cookie: cookie.split(';')[0]! });
  assert.match(String(out.headers.get('set-cookie')), /Max-Age=0/);
  const after = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, Cookie: cookie.split(';')[0]! } })).json()) as { account: null };
  assert.equal(after.account, null);
});

test('the free analysis: one car, whole, for its account only', async () => {
  const me = await signIn('free@example.com');
  const s = await lotsAs(me);
  const hidden = (s.lots as PubLot[]).find((l) => l.pub?.hidden)!;
  const key = keyOf(hidden);
  const res = await post('/api/account/free-car', { car: key }, me);
  assert.equal(res.status, 200);
  const data = (await res.json()) as { account: { freeCar: string }; lot: PubLot };
  assert.equal(data.account.freeCar, key);
  assert.equal(data.lot.resale.value, VALUES[key]);
  assert.equal(data.lot.pub?.hidden, undefined);
  assert.equal((await post('/api/account/free-car', { car: '5' }, me)).status, 409, 'once');
  const account = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, ...me } })).json()) as { lot: PubLot };
  assert.equal(account.lot.resale.value, VALUES[key], 'given again with the account');
  // The lots stay the same for everyone without a paid plan: the free car comes with the account.
  const again = (await lotsAs(me)).lots.find((l) => keyOf(l) === key) as PubLot;
  assert.equal(again.resale.value, null);
  assert.equal((await post('/api/account/free-car', { car: '999' }, await signIn('free2@example.com'))).status, 404);
});

test('a value that rests on an average price: where it comes from for everyone, its amounts for the paid plans only', async () => {
  const six = (lots: SnapshotLot[]) => lots.find((l) => keyOf(l) === '6')!.resale;
  const seen = six((await lotsAs()).lots);
  assert.equal(seen.value, null);
  assert.deepEqual(seen.average, { ...AVERAGE, price: null, adjusted: null });
  assert.deepEqual(AVERAGE.price, 44_000, 'the feed keeps its own');
  const paid = await signIn('average@example.com');
  accounts.addPass('cs_average', accounts.accountFor('average@example.com', 'en').account.id, 'day', Date.now());
  assert.deepEqual(six((await lotsAs(paid)).lots).average, AVERAGE);
});

test('a forecast: said as such to everyone, its amounts for the paid plans only', async () => {
  const seven = (lots: SnapshotLot[]) => lots.find((l) => keyOf(l) === '7')!.resale;
  const seen = seven((await lotsAs()).lots);
  assert.deepEqual([seen.value, seen.low, seen.high, seen.conf, seen.comps, seen.forecast], [null, null, null, null, [], FORECAST]);
  const paid = await signIn('forecast@example.com');
  accounts.addPass('cs_forecast', accounts.accountFor('forecast@example.com', 'en').account.id, 'day', Date.now());
  assert.deepEqual([seven((await lotsAs(paid)).lots).value, seven((await lotsAs(paid)).lots).forecast], [41_000, FORECAST]);
});

test('a max bid that comes from other auctions: its amount for the free analysis and the paid plans only', async () => {
  const usualIn = (lots: SnapshotLot[]) => lots.find((l) => keyOf(l) === '5')!.recent!;
  const seen = (await lotsAs()).lots as PubLot[];
  assert.deepEqual(usualIn(seen).usual, { price: null, count: 3 }, 'how many cars it rests on, not the amount');
  const details = await post(`/api/details?${REPAIRS_PARAM}`, { ids: ['5'] });
  assert.deepEqual(((await details.json()) as { lots: SnapshotLot[] }).lots[0]!.past, PAST, 'the sales themselves are for everyone');
  const pub = seen.find((l) => keyOf(l) === '5')!.pub!;
  assert.deepEqual([pub.band, pub.hidden], ['none', undefined], 'no made-up figure in a site or an extension that does not know it');

  // The free analysis opens it, for its account only; a change of the lot does not give it to the others.
  const me = await signIn('usual@example.com');
  const res = await post('/api/account/free-car', { car: '5' }, me);
  assert.equal(res.status, 200);
  assert.deepEqual(((await res.json()) as { lot: PubLot }).lot.recent?.usual, USUAL);
  assert.equal(usualIn((await lotsAs(me)).lots).usual?.price, null);
  const other = await signIn('usual2@example.com');
  const again = () => feed.emit({ type: 'lots', lots: [{ ...feed.lot('5')!, title: 'read again' }], drop: [] });
  const lotIn = (events: { type: string; data: any }[]) => events.find((e) => e.type === 'lots')!.data.lots[0] as PubLot;
  const some = (events: { type: string }[]) => events.some((e) => e.type === 'lots');
  assert.deepEqual(lotIn(await follow(other, some, again)).recent?.usual, { price: null, count: 3 });
  assert.deepEqual(lotIn(await follow(me, some, again)).recent?.usual, USUAL);

  // Paid: whole.
  accounts.addPass('cs_usual', accounts.accountFor('usual2@example.com', 'en').account.id, 'day', Date.now());
  assert.deepEqual(usualIn((await lotsAs(other)).lots).usual, USUAL);
});

test("Al Qaryah's cars, estimated for the extension: their figures for the paid plans only", async () => {
  const estimate = async (headers: Record<string, string> = {}) => {
    const res = await post(`/api/estimate?${REPAIRS_PARAM}`, { cars: [{ lot: 901, name: '2020 EXAMPLE Car' }] }, { Origin: `chrome-extension://${'a'.repeat(32)}`, ...headers });
    assert.equal(res.status, 200);
    return ((await res.json()) as { lots: PubLot[] }).lots[0]!;
  };
  const seen = await estimate();
  assert.deepEqual([seen.house, seen.id, seen.resale.value, seen.resale.comps.length, seen.pub?.hidden], ['aq', 901, null, 0, true]);
  // From an address of their own: the codes asked from one address are counted (last test).
  const from = { 'X-Forwarded-For': '192.0.2.7' };
  assert.equal((await estimate(await signIn('free-aq@example.com', 'ext', from))).resale.value, null, 'a free account sees no more');
  const paid = await signIn('pro-aq@example.com', 'ext', from);
  accounts.addPass('cs_aq', accounts.accountFor('pro-aq@example.com', 'en').account.id, 'day', Date.now());
  const whole = await estimate(paid);
  assert.deepEqual([whole.resale.value, whole.resale.comps.length, whole.pub], [VALUES['1'], 4, undefined]);
  const noKey = await fetch(`${base}/api/estimate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(noKey.status, 401, 'the access code still holds');
  // PLC Auction's the same way.
  const plc = async (headers: Record<string, string> = {}) => {
    const res = await post(`/api/estimate?${REPAIRS_PARAM}`, { house: 'pl', cars: [{ from: 41, ref: '9010', country: 'AE', name: '2020 EXAMPLE Car' }] }, { Origin: `chrome-extension://${'a'.repeat(32)}`, ...headers });
    return ((await res.json()) as { lots: PubLot[] }).lots[0]!;
  };
  const [some, all] = [await plc(), await plc(paid)];
  assert.deepEqual([some.house, some.ref, some.resale.value, some.pub?.hidden], ['pl', '41-9010', null, true]);
  assert.deepEqual([all.resale.value, all.pub], [VALUES['1'], undefined]);
  // Copart's too. The repairs of a car sold as a total loss are half of its value: they would give it away.
  const cp = async (headers: Record<string, string> = {}, category = 'M') => {
    const res = await post(`/api/estimate?${REPAIRS_PARAM}`, { house: 'cp', cars: [{ lot: 9_013_000, name: '2020 EXAMPLE CAR', category }] }, { Origin: `chrome-extension://${'a'.repeat(32)}`, ...headers });
    return ((await res.json()) as { lots: PubLot[] }).lots[0]!;
  };
  const [bare, full, least] = [await cp(), await cp(paid), await cp({}, 'Q')];
  assert.deepEqual([bare.house, bare.id, bare.resale.value, bare.pub?.hidden, bare.repairs?.totalled], ['cp', 9_013_000, null, true, 'half']);
  for (const key of ['cost', 'low', 'high'] as const) assert.notEqual(bare.repairs![key], HALF[key], key);
  assert.deepEqual([full.repairs?.cost, full.resale.value, full.pub], [HALF.cost, VALUES['1'], undefined]);
  assert.equal(least.repairs?.cost, HALF.cost, 'what its declared damage takes says nothing of its value');
  assert.ok(!logs.some((l) => /EXAMPLE|901/.test(l)), 'nothing of it in the log');
});

test('the cars about to come up in the hall: the same for all, their max bids for the paid plans only', async () => {
  const near = async (headers: Record<string, string> = {}) => ((await (await fetch(`${base}/api/passing`, { headers: { ...withKey, ...headers } })).json()) as { halls: HallAhead[] }).halls;
  const { max: _, ...bare } = AHEAD[0]!.soon[0]!;
  assert.deepEqual(await near(), [{ ...AHEAD[0], soon: [bare] }]);
  const from = { 'X-Forwarded-For': '192.0.2.8' };
  const me = await signIn('passing@example.com', 'ext', from);
  assert.equal('max' in (await near(me))[0]!.soon[0]!, false, 'a free account sees no more');
  accounts.addPass('cs_passing', accounts.accountFor('passing@example.com', 'en').account.id, 'day', Date.now());
  assert.deepEqual(await near(me), AHEAD);
});

test('the live changes: a bid with what anyone may know; the free car whole; a paid plan gets everything', async () => {
  const me = await signIn('live@example.com');
  const account = accounts.accountFor('live@example.com', 'en').account;
  const s = await lotsAs(me);
  const hidden = (s.lots as PubLot[]).filter((l) => l.pub?.hidden).map(keyOf);
  const [free, other] = [hidden[0]!, hidden[1]!];
  accounts.setFreeCar(account.id, free);
  const events = await follow(me, (ev) => ev.filter((e) => e.type === 'lots').length >= 1 && ev.some((e) => e.type === 'bid'), () => {
    feed.emit({ type: 'bid', id: Number(other), price: 11_000, bids: 4, endsAt: null });
    const lots = [feed.lot(free)!, feed.lot(other)!].map((l) => ({ ...l, title: `${l.title} (read again)` }));
    feed.emit({ type: 'lots', lots, drop: [] });
  });
  assert.ok(events.some((e) => e.type === 'teaser' && e.data.grab > 0 && typeof e.data.sales === 'object'), 'the counters’ totals');
  const bid = events.find((e) => e.type === 'bid')!;
  assert.equal(bid.data.id, Number(other));
  assert.ok(bid.data.pub && ['good', 'fair', 'risky'].includes(bid.data.pub.band));
  const lots = events.find((e) => e.type === 'lots')!.data.lots as PubLot[];
  assert.equal(lots.find((l) => keyOf(l) === free)?.resale.value, VALUES[free], 'the free car, whole');
  assert.equal(lots.find((l) => keyOf(l) === other)?.resale.value, null, 'the others without their figures');

  // Paid: everything, whole.
  accounts.addPass('cs_live', account.id, 'week', Date.now());
  const paid = await lotsAs(me);
  assert.ok((paid.lots as PubLot[]).every((l) => l.pub === undefined && (!VALUES[keyOf(l)] || l.resale.value === VALUES[keyOf(l)])));
  assert.equal(paid.teaser, undefined);
  const full = await follow(me, (ev) => ev.some((e) => e.type === 'bid'), () => feed.emit({ type: 'bid', id: Number(other), price: 11_500, bids: 5, endsAt: null }));
  assert.equal(full.find((e) => e.type === 'bid')!.data.pub, undefined);
  assert.ok(!full.some((e) => e.type === 'teaser'));
});

test('the extension signs in with a token, sent in its header', async () => {
  const token = await signIn('pro@example.com', 'ext');
  assert.match(String(token.Authorization), /^Bearer [A-Za-z0-9_-]{43}$/);
  const me = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, ...token } })).json()) as { account: { email: string; plan: string } };
  assert.deepEqual([me.account.email, me.account.plan], ['pro@example.com', 'free']);
  assert.ok(((await lotsAs(token)).lots as PubLot[]).some((l) => l.pub?.hidden));
});

test('paying: the payment page, the way back without the access code, then Stripe’s notice', async () => {
  const me = await signIn('buyer@example.com');
  const res = await post('/api/pay/checkout', { plan: 'pro', billing: 'month', lang: 'fr', back: '#lot-1' }, me);
  assert.equal(res.status, 200);
  const { url } = (await res.json()) as { url: string };
  assert.match(url, /^https:\/\/checkout\.stripe\.test\//);
  assert.equal((await post('/api/pay/checkout', { plan: 'gold' }, me)).status, 400);
  assert.equal((await post('/api/pay/checkout', { plan: 'day' })).status, 401, 'signed out');

  // Stripe sends the buyer back: from another site, so without the access code's cookie (SameSite=Strict).
  const id = [...fake.sessions.keys()].at(-1)!;
  fake.pay(id);
  const back = await fetch(`${base}/api/pay/done?session_id=${id}&back=%23lot-1`, { headers: me, redirect: 'manual' });
  assert.equal(back.status, 303);
  assert.equal(back.headers.get('location'), '/?paid=pro#lot-1');
  const account = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, ...me } })).json()) as { account: { plan: string; founder: boolean; portal: boolean } };
  assert.deepEqual([account.account.plan, account.account.founder, account.account.portal], ['pro', true, true]);
  assert.ok(((await lotsAs(me)).lots as PubLot[]).every((l) => !l.pub));
  const strange = await fetch(`${base}/api/pay/done?session_id=${id}&back=javascript:alert(1)`, { headers: me, redirect: 'manual' });
  assert.equal(strange.headers.get('location'), '/?paid=pro', 'back only to an address of the site');
  const signedOut = await fetch(`${base}/api/pay/done?session_id=${id}`, { redirect: 'manual' });
  assert.equal(signedOut.headers.get('location'), '/?paid=wait');

  // The portal, then deleting the account waits for the end of the subscription.
  const portal = await post('/api/pay/portal', { back: '#account' }, me);
  assert.match(((await portal.json()) as { url: string }).url, /^https:\/\/billing\.stripe\.test\//);
  const del = await post('/api/account/delete', {}, me);
  assert.equal(del.status, 409);

  // Stripe's notice comes without the access code, checked by its signature.
  const sub = fake.subscriptions.get(fake.sessions.get(id)!.subscription)!;
  sub.status = 'canceled';
  const n = fake.notice('customer.subscription.deleted', sub);
  const hook = await fetch(`${base}/api/stripe/webhook`, { method: 'POST', headers: { 'Stripe-Signature': n.signature, 'Content-Type': 'application/json' }, body: n.body });
  assert.equal(hook.status, 200);
  const forged = await fetch(`${base}/api/stripe/webhook`, { method: 'POST', headers: { 'Stripe-Signature': 't=1,v1=00', 'Content-Type': 'application/json' }, body: n.body });
  assert.equal(forged.status, 400);
  const now = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, ...me } })).json()) as { account: { plan: string } };
  assert.equal(now.account.plan, 'free');
  assert.equal((await post('/api/account/delete', {}, me)).status, 200);
  const gone = (await (await fetch(`${base}/api/account`, { headers: { ...withKey, ...me } })).json()) as { account: null };
  assert.equal(gone.account, null);
});

test('codes asked too often from one address of the network wait', async () => {
  let last = 0;
  for (let i = 0; i < 14; i++) last = (await post('/api/auth/start', { email: `many${i}@example.com` }, { 'X-Forwarded-For': '203.0.113.9' })).status;
  assert.equal(last, 429);
  assert.equal((await post('/api/auth/start', { email: 'elsewhere@example.com' }, { 'X-Forwarded-For': '203.0.113.10' })).status, 200);
});
