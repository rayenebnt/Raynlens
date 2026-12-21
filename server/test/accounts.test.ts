import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CODE_GAP_MS, CODE_MS, CODES_PER_HOUR, emailOf, openAccounts, PASS_MS, SESSION_MS } from '../src/accounts.ts';

const DAY = 86_400_000;

/** Accounts on a clock the test moves. */
function at(start = Date.parse('2026-12-21T08:00:00Z'), live = false) {
  const clock = { t: start };
  const accounts = openAccounts(':memory:', { now: () => clock.t, live });
  return { clock, accounts };
}

test('an address as typed: trimmed, in lower case, or refused', () => {
  assert.equal(emailOf('  Rayen@Example.COM '), 'rayen@example.com');
  for (const bad of ['', 'rayen', 'rayen@', '@example.com', 'a b@example.com', 'x@example', 42, null, `${'a'.repeat(250)}@example.com`]) {
    assert.equal(emailOf(bad), null, String(bad));
  }
});

test('a code: six digits, right once, for ten minutes', () => {
  const { clock, accounts } = at();
  const made = accounts.newCode('a@example.com');
  assert.ok('code' in made && /^\d{6}$/.test(made.code));
  const code = (made as { code: string }).code;
  assert.equal(accounts.checkCode('a@example.com', code === '000000' ? '000001' : '000000'), 'wrong');
  assert.equal(accounts.checkCode('b@example.com', code), 'expired', 'another address has no code');
  assert.equal(accounts.checkCode('a@example.com', ` ${code.slice(0, 3)} ${code.slice(3)} `), 'ok', 'spaces do not count');
  assert.equal(accounts.checkCode('a@example.com', code), 'expired', 'used up');

  clock.t += CODE_GAP_MS;
  const late = accounts.newCode('a@example.com') as { code: string };
  clock.t += CODE_MS;
  assert.equal(accounts.checkCode('a@example.com', late.code), 'expired');
  accounts.close();
});

test('a code: five wrong tries end it; codes are spaced out and counted per hour', () => {
  const { clock, accounts } = at();
  const { code } = accounts.newCode('a@example.com') as { code: string };
  const wrong = code === '123456' ? '654321' : '123456';
  for (let i = 0; i < 4; i++) assert.equal(accounts.checkCode('a@example.com', wrong), 'wrong');
  assert.equal(accounts.checkCode('a@example.com', wrong), 'tries');
  assert.equal(accounts.checkCode('a@example.com', code), 'tries', 'even the right one, once tried too often');

  const soon = accounts.newCode('a@example.com');
  assert.ok('wait' in soon && soon.wait > 0 && soon.wait <= CODE_GAP_MS);
  for (let i = 1; i < CODES_PER_HOUR; i++) {
    clock.t += CODE_GAP_MS;
    assert.ok('code' in accounts.newCode('a@example.com'), `code ${i + 1}`);
  }
  clock.t += CODE_GAP_MS;
  const hour = accounts.newCode('a@example.com');
  assert.ok('wait' in hour && hour.wait > CODE_GAP_MS, 'the hour is full');
  assert.ok('code' in accounts.newCode('b@example.com'), 'another address is not held back');
  accounts.close();
});

test('an account: made once per address; a session opens it, for 90 days renewed by use', () => {
  const { clock, accounts } = at();
  const first = accounts.accountFor('a@example.com', 'fr');
  assert.equal(first.created, true);
  assert.equal(first.account.lang, 'fr');
  assert.equal(accounts.accountFor('a@example.com', 'en').created, false);

  const token = accounts.newSession(first.account.id, 'web');
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(accounts.session(token)?.account.email, 'a@example.com');
  assert.equal(accounts.session(token)?.kind, 'web');
  assert.equal(accounts.session('x'.repeat(43)), null);

  // Used after 60 days, it starts again; left 90 days, it is over.
  clock.t += 60 * DAY;
  assert.ok(accounts.session(token));
  clock.t += SESSION_MS - DAY;
  assert.ok(accounts.session(token), 'renewed at its last use');
  clock.t += SESSION_MS;
  assert.equal(accounts.session(token), null);

  const ext = accounts.newSession(first.account.id, 'ext');
  const web = accounts.newSession(first.account.id, 'web');
  accounts.endOtherSessions(first.account.id, web);
  assert.equal(accounts.session(ext), null);
  assert.ok(accounts.session(web));
  accounts.endSession(web);
  assert.equal(accounts.session(web), null);
  accounts.close();
});

test('the free analysis is spent once', () => {
  const { accounts } = at();
  const { account } = accounts.accountFor('a@example.com', 'en');
  assert.equal(accounts.setFreeCar(account.id, '123'), true);
  assert.equal(accounts.setFreeCar(account.id, '456'), false);
  assert.equal(accounts.byId(account.id)?.freeCar, '123');
  accounts.close();
});

test('what an account has: nothing, a pass, passes one after the other, a subscription', () => {
  const { clock, accounts } = at();
  const { account } = accounts.accountFor('a@example.com', 'en');
  assert.equal(accounts.standing(account.id).plan, 'free');

  const t0 = clock.t;
  accounts.addPass('cs_1', account.id, 'day', t0);
  assert.deepEqual(accounts.addPass('cs_1', account.id, 'day', t0 + 1000).ends, t0 + PASS_MS.day, 'a payment page counts once');
  const week = accounts.addPass('cs_2', account.id, 'week', t0 + 3_600_000);
  assert.equal(week.starts, t0 + PASS_MS.day, 'the second pass follows the first');
  let s = accounts.standing(account.id);
  assert.equal(s.plan, 'day');
  assert.equal(s.until, t0 + PASS_MS.day + PASS_MS.week);
  clock.t = t0 + PASS_MS.day + 1;
  assert.equal(accounts.standing(account.id).plan, 'week');
  clock.t = t0 + PASS_MS.day + PASS_MS.week;
  assert.equal(accounts.standing(account.id).plan, 'free', 'over');

  const sub = { id: 'sub_1', account: account.id, plan: 'pro' as const, billing: 'month' as const, founder: true, status: 'active', periodEnd: clock.t + 30 * DAY, cancelAtEnd: false, started: clock.t };
  accounts.putSubscription(sub);
  s = accounts.standing(account.id);
  assert.deepEqual([s.plan, s.founder, s.ends, s.late, s.subscription], ['pro', true, false, false, 'sub_1']);
  accounts.putSubscription({ ...sub, status: 'past_due' });
  assert.equal(accounts.standing(account.id).late, true, 'a failed payment keeps the plan, late');
  accounts.putSubscription({ ...sub, id: 'sub_2', plan: 'merchant', founder: false, started: clock.t + 1 });
  assert.equal(accounts.standing(account.id).plan, 'merchant', 'Merchant before Pro');
  accounts.putSubscription({ ...sub, id: 'sub_2', plan: 'merchant', founder: false, status: 'canceled' });
  accounts.putSubscription({ ...sub, status: 'canceled' });
  assert.equal(accounts.standing(account.id).plan, 'free');
  assert.equal(accounts.foundersTaken(), 1, 'a founding place stays taken');
  assert.deepEqual(accounts.counts(), { accounts: 1, paying: 0 });
  accounts.close();
});

test("Stripe's test payments and its real ones are two worlds", () => {
  const clock = { t: Date.parse('2026-12-21T08:00:00Z') };
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-accounts-'));
  const path = join(dir, 'accounts.db');
  const test = openAccounts(path, { now: () => clock.t, live: false });
  const { account } = test.accountFor('a@example.com', 'en');
  test.setCustomer(account.id, 'cus_test');
  test.addPass('cs_test_1', account.id, 'week', clock.t);
  test.putSubscription({ id: 'sub_t', account: account.id, plan: 'pro', billing: 'month', founder: true, status: 'active', periodEnd: null, cancelAtEnd: false, started: clock.t });
  assert.equal(test.standing(account.id).plan, 'pro');
  test.close();

  const live = openAccounts(path, { now: () => clock.t, live: true });
  const same = live.accountFor('a@example.com', 'en');
  assert.equal(same.created, false, 'the account is the same');
  assert.equal(same.account.customer, null, 'but not its customer');
  assert.equal(live.standing(account.id).plan, 'free', 'nor what it paid in tests');
  assert.equal(live.foundersTaken(), 0);
  live.close();
  rmSync(dir, { recursive: true, force: true });
});

test('deleting an account takes its sessions and payments with it', () => {
  const { clock, accounts } = at();
  const { account } = accounts.accountFor('a@example.com', 'en');
  const token = accounts.newSession(account.id, 'web');
  accounts.addPass('cs_1', account.id, 'day', clock.t);
  accounts.deleteAccount(account.id);
  assert.equal(accounts.session(token), null);
  assert.equal(accounts.byId(account.id), null);
  assert.equal(accounts.standing(account.id).plan, 'free');
  assert.equal(accounts.accountFor('a@example.com', 'en').created, true, 'the address can start again');
  accounts.close();
});

test("each Stripe notice counts once, unless its handling failed", () => {
  const { accounts } = at();
  assert.equal(accounts.firstEvent('evt_1'), true);
  assert.equal(accounts.firstEvent('evt_1'), false);
  accounts.forgetEvent('evt_1');
  assert.equal(accounts.firstEvent('evt_1'), true);
  accounts.close();
});
