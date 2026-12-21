// Payments through Stripe, on Stripe's own pages: the site never sees a card. Stripe takes the payment (card, Apple
// Pay, Google Pay), renews the subscriptions, sends the receipts and lets a subscriber change plan, card or cancel in
// its customer portal. The server asks Stripe for those pages, and learns what was paid from Stripe's notices
// (webhooks), checked by their signature, and from the payment page itself when the buyer comes back to the site.
// With only STRIPE_SECRET_KEY and PUBLIC_URL set, the server makes on Stripe what it needs, once: the products and
// their prices in AED (prototype/src/lib/prices.ts), the customer portal's settings, and the address of the notices.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PRICE } from '../../prototype/src/lib/prices.ts';
import { FOUNDERS_MAX, type Account, type Accounts, type Billing, type Lang, type PassPlan, type SubPlan } from './accounts.ts';

/** The version of Stripe's API the server speaks: the shape of what it sends and reads, notices included. */
export const STRIPE_VERSION = '2024-06-20';

export type OfferKey = 'day' | 'week' | 'pro_month' | 'pro_year' | 'pro_founder' | 'merchant_month';
interface OfferDef {
  plan: PassPlan | SubPlan;
  /** AED's hundredths. */
  amount: number;
  interval: Billing | null;
}
/** What Raynlens sells, as on the site: the passes, paid once, and the subscriptions. */
export const OFFERS: Record<OfferKey, OfferDef> = {
  day: { plan: 'day', amount: PRICE.day * 100, interval: null },
  week: { plan: 'week', amount: PRICE.week * 100, interval: null },
  pro_month: { plan: 'pro', amount: PRICE.pro * 100, interval: 'month' },
  pro_year: { plan: 'pro', amount: PRICE.proYear * 100, interval: 'year' },
  pro_founder: { plan: 'pro', amount: PRICE.founder * 100, interval: 'month' },
  merchant_month: { plan: 'merchant', amount: PRICE.merchant * 100, interval: 'month' },
};
const OFFER_KEYS = Object.keys(OFFERS) as OfferKey[];
/** The name each product has on Stripe's pages and receipts. */
const PRODUCTS: Record<PassPlan | SubPlan, string> = {
  day: 'Raynlens Pass 24 h',
  week: 'Raynlens Pass 7 days',
  pro: 'Raynlens Pro',
  merchant: 'Raynlens Merchant',
};
const lookupOf = (k: OfferKey) => `raynlens_${k}`;
const offerOfLookup = (lookup: unknown): OfferKey | null =>
  typeof lookup === 'string' && lookup.startsWith('raynlens_') && (OFFER_KEYS as string[]).includes(lookup.slice(9)) ? (lookup.slice(9) as OfferKey) : null;

/** The notices the server listens to. */
const EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];
/** A notice signed longer ago than this is refused: it may be an old one sent again. */
const TOLERANCE_S = 300;

export class StripeError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly param: string | null;
  constructor(status: number, message: string, code: string | null, param: string | null) {
    super(message);
    this.status = status;
    this.code = code;
    this.param = param;
  }
}

/** What the server asks a page for. */
export interface Wanted {
  plan: PassPlan | SubPlan;
  billing: Billing;
}

/** Stripe's form encoding: nested objects and lists as a[b][0]=c. */
export function formOf(params: Record<string, unknown>): string {
  const out: [string, string][] = [];
  const put = (value: unknown, key: string) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((v, i) => put(v, `${key}[${i}]`));
    else if (typeof value === 'object') for (const [k, v] of Object.entries(value)) put(v, key ? `${key}[${k}]` : k);
    else out.push([key, String(value)]);
  };
  put(params, '');
  return new URLSearchParams(out).toString();
}

/**
 * Whether a notice comes from Stripe: its Stripe-Signature header holds the time it was signed and the signature of
 * that time and the body, with the secret of the notices' address.
 */
export function signedByStripe(body: Buffer, header: string | undefined, secret: string, nowS = Date.now() / 1000): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('=') as [string, string]);
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!Number.isFinite(t) || Math.abs(nowS - t) > TOLERANCE_S) return false;
  const expected = createHmac('sha256', secret).update(`${t}.`).update(body).digest();
  return parts.some(([k, v]) => k === 'v1' && /^[0-9a-f]{64}$/.test(v) && timingSafeEqual(Buffer.from(v, 'hex'), expected));
}

/** A signature as Stripe makes it: for the tests. */
export function signLikeStripe(body: string, secret: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

type Json = Record<string, any>;

export interface StripeOptions {
  /** STRIPE_SECRET_KEY: sk_live_… for real payments, sk_test_… for Stripe's test ones. */
  key: string;
  /** PUBLIC_URL: the site's address, where Stripe sends the buyer back and its notices. */
  publicUrl: string;
  accounts: Accounts;
  log: (msg: string) => void;
  /** STRIPE_WEBHOOK_SECRET: the secret of a notices' address made by hand on Stripe; without it, the server makes one. */
  webhookSecret?: string;
  /** Stripe's API address: another one for the tests. */
  base?: string;
  now?: () => number;
}

export const isLiveKey = (key: string) => /^(sk|rk)_live_/.test(key);

export function createStripe(o: StripeOptions) {
  const base = (o.base ?? 'https://api.stripe.com').replace(/\/$/, '');
  const site = o.publicUrl.replace(/\/$/, '');
  const now = o.now ?? Date.now;
  const mode = isLiveKey(o.key) ? 'live' : 'test';
  /** The settings the server made on Stripe, kept per mode: test and real payments are two worlds at Stripe. */
  const settingKey = (name: string) => `stripe_${mode}_${name}`;

  async function call(method: 'GET' | 'POST' | 'DELETE', path: string, params: Record<string, unknown> = {}): Promise<Json> {
    const query = method === 'POST' ? '' : formOf(params);
    const res = await fetch(`${base}${path}${query ? `?${query}` : ''}`, {
      method,
      headers: {
        Authorization: `Bearer ${o.key}`,
        'Stripe-Version': STRIPE_VERSION,
        'User-Agent': 'raynlens-server',
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: method === 'POST' ? formOf(params) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let data: Json = {};
    try {
      data = text ? (JSON.parse(text) as Json) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      const e = (data.error ?? {}) as Json;
      throw new StripeError(res.status, String(e.message ?? `Stripe answered ${res.status}`), e.code ?? null, e.param ?? null);
    }
    return data;
  }

  // ---------------------------------------------------------------- what the server makes on Stripe, once

  interface Made {
    /** Each offer's price at Stripe, and its product. */
    prices: Record<OfferKey, { price: string; product: string }>;
    /** The customer portal's settings: null when Stripe refused them (its default ones then). */
    portal: string | null;
    /** The secret that signs the notices. */
    secret: string;
  }
  let made: Promise<Made> | null = null;

  /** The products and prices: found by their lookup key, made when missing or when the amount changed. */
  async function ensurePrices(): Promise<Made['prices']> {
    const found = await call('GET', '/v1/prices', { active: true, limit: 100, lookup_keys: OFFER_KEYS.map(lookupOf) });
    const byLookup = new Map<string, Json>((found.data as Json[]).map((p) => [p.lookup_key as string, p]));
    const products = new Map<string, string>();
    for (const p of byLookup.values()) {
      const k = offerOfLookup(p.lookup_key);
      if (k) products.set(OFFERS[k].plan, typeof p.product === 'string' ? p.product : p.product.id);
    }
    const out = {} as Made['prices'];
    for (const k of OFFER_KEYS) {
      const def = OFFERS[k];
      const p = byLookup.get(lookupOf(k));
      const same =
        p &&
        p.unit_amount === def.amount &&
        p.currency === 'aed' &&
        (def.interval === null ? p.type === 'one_time' : p.recurring?.interval === def.interval);
      if (p && same) {
        out[k] = { price: p.id, product: typeof p.product === 'string' ? p.product : p.product.id };
        continue;
      }
      let product = products.get(def.plan);
      if (!product) {
        product = (await call('POST', '/v1/products', { name: PRODUCTS[def.plan], metadata: { raynlens_plan: def.plan } })).id as string;
        products.set(def.plan, product);
      }
      const price = await call('POST', '/v1/prices', {
        product,
        currency: 'aed',
        unit_amount: def.amount,
        lookup_key: lookupOf(k),
        // A new amount takes the key from the old price, which stays for the subscriptions already on it.
        transfer_lookup_key: true,
        ...(def.interval ? { recurring: { interval: def.interval } } : {}),
        metadata: { raynlens_offer: k },
      });
      out[k] = { price: price.id as string, product };
      o.log(`stripe: price ${lookupOf(k)} made (${def.amount / 100} AED)`);
    }
    return out;
  }

  /**
   * The customer portal: invoices, card, cancellation at the end of the period, and a change between Pro (monthly or
   * yearly) and Merchant. Made again when the prices change.
   */
  async function ensurePortal(prices: Made['prices']): Promise<string | null> {
    const sig = [prices.pro_month.price, prices.pro_year.price, prices.merchant_month.price].join(',');
    const known = o.accounts.setting(settingKey('portal'));
    if (known) {
      const [id, was] = known.split('|');
      if (id && was === sig) {
        const c = await call('GET', `/v1/billing_portal/configurations/${id}`).catch(() => null);
        if (c?.active) return id;
      }
    }
    try {
      const c = await call('POST', '/v1/billing_portal/configurations', {
        business_profile: { headline: 'Raynlens' },
        features: {
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          customer_update: { enabled: false },
          subscription_cancel: { enabled: true, mode: 'at_period_end' },
          subscription_update: {
            enabled: true,
            default_allowed_updates: ['price'],
            proration_behavior: 'create_prorations',
            products: [
              { product: prices.pro_month.product, prices: [prices.pro_month.price, prices.pro_year.price] },
              { product: prices.merchant_month.product, prices: [prices.merchant_month.price] },
            ],
          },
        },
        metadata: { raynlens: '1' },
      });
      o.accounts.setSetting(settingKey('portal'), `${c.id}|${sig}`);
      return c.id as string;
    } catch (err) {
      o.log(`stripe: the customer portal's settings were refused (${(err as Error).message}): Stripe's default ones are used`);
      return null;
    }
  }

  /** The address of the notices, and its secret: given (STRIPE_WEBHOOK_SECRET), or made once and kept. */
  async function ensureWebhook(): Promise<string> {
    if (o.webhookSecret) return o.webhookSecret;
    const url = `${site}/api/stripe/webhook`;
    const known = o.accounts.setting(settingKey('webhook'));
    if (known) {
      const w = JSON.parse(known) as { id: string; secret: string; url: string };
      if (w.url === url) {
        const e = await call('GET', `/v1/webhook_endpoints/${w.id}`).catch(() => null);
        if (e && e.url === url && e.status === 'enabled') return w.secret;
      }
    }
    // Addresses of earlier runs whose secret is lost go: their notices could not be checked.
    const list = await call('GET', '/v1/webhook_endpoints', { limit: 100 });
    for (const e of list.data as Json[]) if (e.url === url) await call('DELETE', `/v1/webhook_endpoints/${e.id}`);
    const e = await call('POST', '/v1/webhook_endpoints', {
      url,
      enabled_events: EVENTS,
      api_version: STRIPE_VERSION,
      description: 'Raynlens: payments and subscriptions',
    });
    o.accounts.setSetting(settingKey('webhook'), JSON.stringify({ id: e.id, secret: e.secret, url }));
    o.log(`stripe: notices address made (${url})`);
    return e.secret as string;
  }

  /** Everything the server needs on Stripe; tried again at the next payment when Stripe could not be reached. */
  function ready(): Promise<Made> {
    made ??= (async () => {
      const prices = await ensurePrices();
      const portal = await ensurePortal(prices);
      const secret = await ensureWebhook();
      o.log(`stripe: ready (${mode})`);
      return { prices, portal, secret };
    })().catch((err: unknown) => {
      made = null;
      throw err;
    });
    return made;
  }

  // ---------------------------------------------------------------- the account's customer

  async function customerOf(a: Account, lang: Lang): Promise<string> {
    if (a.customer) return a.customer;
    const c = await call('POST', '/v1/customers', {
      email: a.email,
      preferred_locales: [lang],
      metadata: { raynlens_account: String(a.id) },
    });
    o.accounts.setCustomer(a.id, c.id as string);
    return c.id as string;
  }

  // ---------------------------------------------------------------- what Stripe says was paid

  /** A subscription as Stripe gives it, recorded on its account. */
  function takeSubscription(sub: Json, hint?: Account | null): void {
    const item = (sub.items?.data ?? [])[0] as Json | undefined;
    const price = (item?.price ?? {}) as Json;
    const k = offerOfLookup(price.lookup_key) ?? offerOfLookup(price.metadata?.raynlens_offer ? `raynlens_${price.metadata.raynlens_offer}` : null);
    if (!k) return o.log(`stripe: subscription ${sub.id} is on a price Raynlens does not sell: left`);
    const def = OFFERS[k];
    if (def.plan !== 'pro' && def.plan !== 'merchant') return;
    const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
    const byMeta = Number(sub.metadata?.raynlens_account);
    const account = hint ?? (Number.isInteger(byMeta) && byMeta > 0 ? o.accounts.byId(byMeta) : null) ?? (customer ? o.accounts.byCustomer(customer) : null);
    if (!account) return o.log(`stripe: subscription ${sub.id} belongs to no account here: left`);
    // The period: on the subscription in this version of the API, on its item in later ones.
    const end = Number(sub.current_period_end ?? item?.current_period_end);
    o.accounts.putSubscription({
      id: String(sub.id),
      account: account.id,
      plan: def.plan,
      billing: price.recurring?.interval === 'year' ? 'year' : 'month',
      founder: k === 'pro_founder',
      status: String(sub.status),
      periodEnd: Number.isFinite(end) && end > 0 ? end * 1000 : null,
      cancelAtEnd: sub.cancel_at_period_end === true || (typeof sub.cancel_at === 'number' && sub.status !== 'canceled'),
      started: Number(sub.start_date ?? sub.created) * 1000 || now(),
    });
  }

  /** A payment page done: a pass from then, or the subscription it made. `at`: when it was paid. */
  async function takeCheckout(s: Json, at: number): Promise<{ plan: PassPlan | SubPlan } | null> {
    const ref = Number(s.client_reference_id);
    const customer = typeof s.customer === 'string' ? s.customer : s.customer?.id;
    const account = (Number.isInteger(ref) && ref > 0 ? o.accounts.byId(ref) : null) ?? (customer ? o.accounts.byCustomer(customer) : null);
    if (!account) {
      o.log(`stripe: payment page ${s.id} belongs to no account here: left`);
      return null;
    }
    const k = OFFER_KEYS.includes(s.metadata?.raynlens_offer) ? (s.metadata.raynlens_offer as OfferKey) : null;
    if (s.mode === 'payment') {
      if (s.payment_status !== 'paid' || (k !== 'day' && k !== 'week')) return null;
      o.accounts.addPass(String(s.id), account.id, k, at);
      return { plan: k };
    }
    if (s.mode === 'subscription' && s.subscription) {
      const sub = typeof s.subscription === 'string' ? await call('GET', `/v1/subscriptions/${s.subscription}`) : (s.subscription as Json);
      takeSubscription(sub, account);
      const def = k ? OFFERS[k] : null;
      return def ? { plan: def.plan } : null;
    }
    return null;
  }

  /** The founding places left. */
  const foundersLeft = () => Math.max(0, FOUNDERS_MAX - o.accounts.foundersTaken());

  /** Stripe's customer portal: invoices, card, plan, cancellation. */
  async function portal(a: Account, back = '#account'): Promise<{ url: string }> {
    const m = await ready();
    const customer = o.accounts.byId(a.id)?.customer ?? a.customer;
    if (!customer) throw new StripeError(409, 'Nothing was paid yet.', 'no_customer', null);
    const s = await call('POST', '/v1/billing_portal/sessions', {
      customer,
      return_url: `${site}/${back || '#account'}`,
      ...(m.portal ? { configuration: m.portal } : {}),
    });
    return { url: String(s.url) };
  }

  return {
    mode,

    /** Makes ready what the server needs on Stripe; a failure is told, and tried again at the next payment. */
    start(): void {
      ready().catch((err: unknown) => o.log(`stripe: not ready yet (${(err as Error).message}): tried again at the next payment`));
    },

    foundersLeft,
    portal,

    /**
     * Stripe's payment page for an offer: its address. `back`: where on the site the buyer goes back to once paid
     * (a hash such as #lot-123), and where they started if they leave the page. A subscriber who wants another plan
     * is sent to the customer portal instead, where Stripe counts the change.
     */
    async checkout(a: Account, want: Wanted, lang: Lang, back: string): Promise<{ url: string; portal?: true }> {
      const m = await ready();
      const standing = o.accounts.standing(a.id);
      const subscribed = standing.plan === 'pro' || standing.plan === 'merchant';
      if (subscribed && (want.plan === 'pro' || want.plan === 'merchant')) return { ...(await portal(a, back)), portal: true };
      if (subscribed) throw new StripeError(409, 'A subscription already opens every analysis.', 'subscribed', null);
      const k: OfferKey =
        want.plan === 'day' || want.plan === 'week'
          ? want.plan
          : want.plan === 'merchant'
            ? 'merchant_month'
            : want.billing === 'year'
              ? 'pro_year'
              : foundersLeft() > 0
                ? 'pro_founder'
                : 'pro_month';
      const def = OFFERS[k];
      const params = {
        mode: def.interval ? 'subscription' : 'payment',
        client_reference_id: String(a.id),
        line_items: [{ price: m.prices[k].price, quantity: 1 }],
        success_url: `${site}/api/pay/done?session_id={CHECKOUT_SESSION_ID}&back=${encodeURIComponent(back)}`,
        cancel_url: `${site}/${back || '#pricing'}`,
        // Stripe's page speaks French or English; in Arabic, the browser's language.
        locale: lang === 'fr' ? 'fr' : lang === 'en' ? 'en' : 'auto',
        metadata: { raynlens_account: String(a.id), raynlens_offer: k },
        ...(def.interval
          ? { subscription_data: { metadata: { raynlens_account: String(a.id), raynlens_offer: k } } }
          : { invoice_creation: { enabled: true }, payment_intent_data: { metadata: { raynlens_account: String(a.id), raynlens_offer: k } } }),
      };
      const make = async () => call('POST', '/v1/checkout/sessions', { ...params, customer: await customerOf(o.accounts.byId(a.id) ?? a, lang) });
      let s: Json;
      try {
        s = await make();
      } catch (err) {
        // A customer Stripe no longer has (deleted on Stripe): a new one.
        if (!(err instanceof StripeError) || err.param !== 'customer') throw err;
        o.accounts.setCustomer(a.id, (await call('POST', '/v1/customers', { email: a.email, metadata: { raynlens_account: String(a.id) } })).id);
        s = await make();
      }
      return { url: String(s.url) };
    },

    /** The payment page the buyer comes back from: recorded at once, before Stripe's notice. */
    async done(a: Account, sessionId: string): Promise<{ plan: PassPlan | SubPlan } | null> {
      if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(sessionId)) return null;
      const s = await call('GET', `/v1/checkout/sessions/${sessionId}`);
      if (String(s.client_reference_id) !== String(a.id)) return null;
      return takeCheckout(s, now());
    },

    /**
     * A notice from Stripe: true once handled (or of no concern), false when its signature is wrong. Each notice counts
     * once; one whose handling fails is forgotten, so that Stripe's next try counts.
     */
    async webhook(body: Buffer, signature: string | undefined): Promise<boolean> {
      const m = await ready();
      if (!signedByStripe(body, signature, m.secret, now() / 1000)) return false;
      const event = JSON.parse(body.toString('utf8')) as Json;
      if (typeof event.id !== 'string' || !o.accounts.firstEvent(event.id)) return true;
      try {
        const obj = (event.data?.object ?? {}) as Json;
        if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
          await takeCheckout(obj, Number(event.created) * 1000 || now());
        } else if (String(event.type).startsWith('customer.subscription.')) {
          // The notices may come out of order: the subscription as it stands now.
          takeSubscription(await call('GET', `/v1/subscriptions/${obj.id}`).catch(() => obj));
        }
        return true;
      } catch (err) {
        o.accounts.forgetEvent(event.id);
        throw err;
      }
    },

    /** The account's subscriptions read again from Stripe when their period is past: a renewal whose notice was lost. */
    async refresh(a: Account): Promise<void> {
      const stale = o.accounts
        .subscriptions(a.id)
        .filter((s) => ['active', 'trialing', 'past_due'].includes(s.status) && s.periodEnd !== null && s.periodEnd < now());
      for (const s of stale) takeSubscription(await call('GET', `/v1/subscriptions/${s.id}`), a);
    },

    /** Whether the account still has a subscription on, at Stripe: deleting the account waits for its end. */
    hasLiveSubscription(a: Account): boolean {
      return o.accounts.subscriptions(a.id).some((s) => ['active', 'trialing', 'past_due', 'incomplete', 'unpaid'].includes(s.status));
    },
  };
}

export type Stripe = ReturnType<typeof createStripe>;
