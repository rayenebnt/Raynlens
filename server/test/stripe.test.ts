import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { FOUNDERS_MAX, openAccounts, type Accounts } from '../src/accounts.ts';
import { createStripe, OFFERS, signedByStripe, signLikeStripe, StripeError, type Stripe } from '../src/stripe.ts';
import { fakeStripe, type FakeStripe } from './fake-stripe.ts';

const SITE = 'https://raynlens.example';
let fake: FakeStripe;
let accounts: Accounts;
let stripe: Stripe;
const logs: string[] = [];

const make = (over: Partial<Parameters<typeof createStripe>[0]> = {}) =>
  createStripe({ key: 'sk_test_abc', publicUrl: SITE, accounts, log: (m) => logs.push(m), base: fake.base, ...over });
const account = (email: string) => accounts.accountFor(email, 'en').account;
const posts = (path: string) => fake.calls.filter((c) => c.method === 'POST' && c.path === path);

before(async () => {
  fake = await fakeStripe();
  accounts = openAccounts(':memory:');
  stripe = make();
});
after(async () => {
  await fake.close();
  accounts.close();
});

test("a notice's signature: Stripe's own, recent", () => {
  const body = Buffer.from('{"id":"evt_1"}');
  const t = Math.floor(Date.now() / 1000);
  assert.equal(signedByStripe(body, signLikeStripe(body.toString(), 'whsec_a', t), 'whsec_a'), true);
  assert.equal(signedByStripe(body, signLikeStripe(body.toString(), 'whsec_b', t), 'whsec_a'), false, 'another secret');
  assert.equal(signedByStripe(Buffer.from('{"id":"evt_2"}'), signLikeStripe(body.toString(), 'whsec_a', t), 'whsec_a'), false, 'another body');
  assert.equal(signedByStripe(body, signLikeStripe(body.toString(), 'whsec_a', t - 600), 'whsec_a'), false, 'too old');
  assert.equal(signedByStripe(body, undefined, 'whsec_a'), false);
  assert.equal(signedByStripe(body, `t=${t},v1=zz`, 'whsec_a'), false);
});

test('what the server makes on Stripe, once: the prices in AED, the portal, the notices address', async () => {
  const a = account('first@example.com');
  await stripe.checkout(a, { plan: 'day', billing: 'month' }, 'en', '');
  assert.equal(posts('/v1/products').length, 4, 'Pass 24 h, Pass 7 days, Pro, Merchant');
  const made = posts('/v1/prices').map((c) => c.params);
  assert.equal(made.length, Object.keys(OFFERS).length);
  for (const p of made) {
    assert.equal(p.currency, 'aed');
    assert.equal(p.transfer_lookup_key, 'true');
  }
  const byKey = Object.fromEntries(made.map((p) => [p.lookup_key, p]));
  assert.equal(byKey.raynlens_day.unit_amount, '1900');
  assert.equal(byKey.raynlens_day.recurring, undefined);
  assert.equal(byKey.raynlens_week.unit_amount, '6900');
  assert.deepEqual([byKey.raynlens_pro_month.unit_amount, byKey.raynlens_pro_month.recurring.interval], ['19900', 'month']);
  assert.deepEqual([byKey.raynlens_pro_year.unit_amount, byKey.raynlens_pro_year.recurring.interval], ['199000', 'year']);
  assert.deepEqual([byKey.raynlens_pro_founder.unit_amount, byKey.raynlens_pro_founder.recurring.interval], ['14900', 'month']);
  assert.equal(byKey.raynlens_merchant_month.unit_amount, '69900');
  assert.equal(byKey.raynlens_pro_month.product, byKey.raynlens_pro_year.product, 'one product, Pro, for its three prices');

  const [portal] = posts('/v1/billing_portal/configurations').map((c) => c.params);
  assert.equal(portal?.features.subscription_cancel.mode, 'at_period_end');
  assert.equal(portal?.features.invoice_history.enabled, 'true');
  assert.equal(portal?.features.subscription_update.products.length, 2);

  const [hook] = posts('/v1/webhook_endpoints').map((c) => c.params);
  assert.equal(hook?.url, `${SITE}/api/stripe/webhook`);
  assert.equal(hook?.api_version, '2024-06-20');
  assert.ok(hook?.enabled_events.includes('checkout.session.completed'));
  for (const c of fake.calls) assert.equal(c.headers['stripe-version'], '2024-06-20');

  // Another run of the server finds them all, and makes nothing again.
  const before = fake.calls.length;
  await make().checkout(a, { plan: 'week', billing: 'month' }, 'en', '');
  const again = fake.calls.slice(before);
  assert.deepEqual(
    again.filter((c) => c.method === 'POST').map((c) => c.path),
    ['/v1/checkout/sessions'],
    'only the payment page (the customer is known)',
  );
});

test('a new amount makes a new price, which takes the key from the old one', async () => {
  const day = [...fake.prices.values()].find((p) => p.lookup_key === 'raynlens_day')!;
  day.unit_amount = 1500;
  await make().checkout(account('first@example.com'), { plan: 'day', billing: 'month' }, 'en', '');
  const fresh = [...fake.prices.values()].find((p) => p.lookup_key === 'raynlens_day')!;
  assert.notEqual(fresh.id, day.id);
  assert.equal(fresh.unit_amount, 1900);
  assert.equal(day.lookup_key, null);
});

test("a pass: Stripe's page for a payment with its invoice, recorded once when the buyer comes back", async () => {
  const a = account('pass@example.com');
  const page = await stripe.checkout(a, { plan: 'day', billing: 'month' }, 'fr', '#lot-123');
  assert.match(page.url, /^https:\/\/checkout\.stripe\.test\//);
  const p = posts('/v1/checkout/sessions').at(-1)!.params;
  assert.equal(p.mode, 'payment');
  assert.equal(p.invoice_creation.enabled, 'true');
  assert.equal(p.locale, 'fr');
  assert.equal(p.client_reference_id, String(a.id));
  assert.equal(p.metadata.raynlens_offer, 'day');
  assert.equal(p.success_url, `${SITE}/api/pay/done?session_id={CHECKOUT_SESSION_ID}&back=%23lot-123`);
  assert.equal(p.cancel_url, `${SITE}/#lot-123`);
  const customer = fake.customers.get(p.customer)!;
  assert.equal(customer.email, 'pass@example.com');
  assert.equal(accounts.byId(a.id)?.customer, customer.id);

  const id = [...fake.sessions.keys()].at(-1)!;
  assert.equal(await stripe.done(a, id), null, 'not paid yet');
  fake.pay(id);
  assert.deepEqual(await stripe.done(a, id), { plan: 'day' });
  assert.deepEqual(await stripe.done(a, id), { plan: 'day' });
  assert.equal(accounts.standing(a.id).plan, 'day');
  // Stripe's notice of the same payment comes after: the pass counts once.
  const n = fake.notice('checkout.session.completed', fake.sessions.get(id)!);
  assert.equal(await stripe.webhook(Buffer.from(n.body), n.signature), true);
  const s = accounts.standing(a.id);
  assert.ok(s.until! - Date.now() <= 24 * 3_600_000 && s.until! - Date.now() > 23 * 3_600_000, 'one day, not two');
  assert.equal(await stripe.done(account('other@example.com'), id), null, "another account's page");
  assert.equal(await stripe.done(a, 'nope'), null);
});

test('Pro: the founding price while places remain, then the portal for any change; no pass on top', async () => {
  const a = account('pro@example.com');
  await stripe.checkout(a, { plan: 'pro', billing: 'month' }, 'en', '#pricing');
  let p = posts('/v1/checkout/sessions').at(-1)!.params;
  assert.equal(p.mode, 'subscription');
  assert.equal(fake.prices.get(p.line_items[0].price)?.lookup_key, 'raynlens_pro_founder');
  assert.equal(p.subscription_data.metadata.raynlens_account, String(a.id));
  assert.equal(p.invoice_creation, undefined, 'a subscription has its invoices already');
  const id = [...fake.sessions.keys()].at(-1)!;
  fake.pay(id);
  assert.deepEqual(await stripe.done(a, id), { plan: 'pro' });
  const s = accounts.standing(a.id);
  assert.deepEqual([s.plan, s.founder, s.billing, s.ends], ['pro', true, 'month', false]);
  assert.equal(stripe.foundersLeft(), FOUNDERS_MAX - 1);

  const again = await stripe.checkout(a, { plan: 'merchant', billing: 'month' }, 'en', '#pricing');
  assert.equal(again.portal, true);
  assert.match(again.url, /^https:\/\/billing\.stripe\.test\//);
  const portal = posts('/v1/billing_portal/sessions').at(-1)!.params;
  assert.equal(portal.return_url, `${SITE}/#pricing`);
  assert.ok(portal.configuration?.startsWith('bpc_'));
  await assert.rejects(stripe.checkout(a, { plan: 'week', billing: 'month' }, 'en', ''), (e) => e instanceof StripeError && e.status === 409 && e.code === 'subscribed');

  // Yearly, when asked.
  const b = account('year@example.com');
  await stripe.checkout(b, { plan: 'pro', billing: 'year' }, 'en', '');
  p = posts('/v1/checkout/sessions').at(-1)!.params;
  assert.equal(fake.prices.get(p.line_items[0].price)?.lookup_key, 'raynlens_pro_year');
  assert.equal(p.locale, 'en');
});

test("Stripe's notices: only signed ones, each once; a subscription cancelled, then over", async () => {
  const a = account('notices@example.com');
  await stripe.checkout(a, { plan: 'merchant', billing: 'month' }, 'ar', '');
  assert.equal(posts('/v1/checkout/sessions').at(-1)!.params.locale, 'auto', "Stripe's page has no Arabic: the browser's language");
  const id = [...fake.sessions.keys()].at(-1)!;
  const session = fake.pay(id);

  const forged = fake.notice('checkout.session.completed', session, 'whsec_wrong');
  assert.equal(await stripe.webhook(Buffer.from(forged.body), forged.signature), false);
  assert.equal(accounts.standing(a.id).plan, 'free');
  const old = fake.notice('checkout.session.completed', session, undefined, Math.floor(Date.now() / 1000) - 3600);
  assert.equal(await stripe.webhook(Buffer.from(old.body), old.signature), false);

  const n = fake.notice('checkout.session.completed', session);
  assert.equal(await stripe.webhook(Buffer.from(n.body), n.signature), true);
  assert.equal(accounts.standing(a.id).plan, 'merchant');

  const sub = fake.subscriptions.get(session.subscription)!;
  sub.cancel_at_period_end = true;
  const cancelled = fake.notice('customer.subscription.updated', { id: sub.id, object: 'subscription' });
  assert.equal(await stripe.webhook(Buffer.from(cancelled.body), cancelled.signature), true);
  let s = accounts.standing(a.id);
  assert.deepEqual([s.plan, s.ends], ['merchant', true], 'on until the end of the period');

  // The same notice again does nothing; the subscription read from Stripe wins over the notice's copy.
  sub.status = 'canceled';
  assert.equal(await stripe.webhook(Buffer.from(cancelled.body), cancelled.signature), true);
  assert.equal(accounts.standing(a.id).plan, 'merchant', 'counted once');
  const over = fake.notice('customer.subscription.deleted', { ...sub, status: 'active' });
  assert.equal(await stripe.webhook(Buffer.from(over.body), over.signature), true);
  s = accounts.standing(a.id);
  assert.equal(s.plan, 'free');
  assert.equal(stripe.hasLiveSubscription(accounts.byId(a.id)!), false);
});

test("a notice whose handling failed counts at Stripe's next try", async () => {
  const a = account('retry@example.com');
  await stripe.checkout(a, { plan: 'pro', billing: 'year' }, 'en', '');
  const session = fake.pay([...fake.sessions.keys()].at(-1)!);
  const n = fake.notice('checkout.session.completed', session);
  fake.failNext(`/v1/subscriptions/${session.subscription}`, 500, { type: 'api_error', message: 'try later' });
  await assert.rejects(stripe.webhook(Buffer.from(n.body), n.signature));
  assert.equal(accounts.standing(a.id).plan, 'free');
  assert.equal(await stripe.webhook(Buffer.from(n.body), n.signature), true);
  assert.deepEqual([accounts.standing(a.id).plan, accounts.standing(a.id).billing], ['pro', 'year']);
});

test('a customer Stripe no longer has: a new one', async () => {
  const a = account('lost@example.com');
  accounts.setCustomer(a.id, 'cus_gone');
  const page = await stripe.checkout(accounts.byId(a.id)!, { plan: 'week', billing: 'month' }, 'en', '');
  assert.ok(page.url);
  const now = accounts.byId(a.id)!.customer!;
  assert.notEqual(now, 'cus_gone');
  assert.ok(fake.customers.has(now));
});

test('a renewal whose notice was lost: read again from Stripe once its period is past', async () => {
  const a = account('renew@example.com');
  await stripe.checkout(a, { plan: 'pro', billing: 'month' }, 'en', '');
  const session = fake.pay([...fake.sessions.keys()].at(-1)!);
  await stripe.done(a, session.id);
  const sub = fake.subscriptions.get(session.subscription)!;
  // Recorded with a period already past (the notice of the renewal never came)…
  const known = accounts.subscription(sub.id)!;
  accounts.putSubscription({ ...known, periodEnd: Date.now() - 1000 });
  // …while at Stripe it renewed.
  sub.current_period_end = Math.floor(Date.now() / 1000) + 30 * 86_400;
  await stripe.refresh(accounts.byId(a.id)!);
  assert.equal(accounts.subscription(sub.id)?.periodEnd, sub.current_period_end * 1000);
});

test('once the founding places are taken, Pro is at its usual price', async () => {
  const left = stripe.foundersLeft();
  const holder = account('holder@example.com');
  for (let i = 0; i < left; i++) {
    accounts.putSubscription({ id: `sub_f${i}`, account: holder.id, plan: 'pro', billing: 'month', founder: true, status: 'canceled', periodEnd: null, cancelAtEnd: false, started: Date.now() });
  }
  assert.equal(stripe.foundersLeft(), 0);
  await stripe.checkout(account('late@example.com'), { plan: 'pro', billing: 'month' }, 'en', '');
  const p = posts('/v1/checkout/sessions').at(-1)!.params;
  assert.equal(fake.prices.get(p.line_items[0].price)?.lookup_key, 'raynlens_pro_month');
});

test('Stripe unreachable: told, and tried again at the next payment', async () => {
  const down = createStripe({ key: 'sk_test_abc', publicUrl: SITE, accounts: openAccounts(':memory:'), log: (m) => logs.push(m), base: 'http://127.0.0.1:9' });
  down.start();
  await new Promise((ok) => setTimeout(ok, 200));
  assert.ok(logs.some((l) => l.startsWith('stripe: not ready yet')));
  await assert.rejects(down.checkout(account('x@example.com'), { plan: 'day', billing: 'month' }, 'en', ''));
});
