// A small stand-in for Stripe's API, for the tests: what the server asks of it, answered the way Stripe does, and the
// buyer's side (paying on the page, a notice sent back) played by the test.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { signLikeStripe } from '../src/stripe.ts';

type Json = Record<string, any>;

export interface Call {
  method: string;
  path: string;
  /** The parameters, nested as Stripe reads them (a[b][0]=c). */
  params: Json;
  headers: Record<string, string | string[] | undefined>;
}

/** Stripe's form encoding read back into objects and lists. */
export function nested(form: URLSearchParams): Json {
  const out: Json = {};
  for (const [k, v] of form) {
    const parts = k.replace(/\]/g, '').split('[');
    let o = out;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) o[p] = v;
      else o = o[p] ??= {};
    });
  }
  const lists = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x;
    const o = x as Json;
    const keys = Object.keys(o);
    for (const k of keys) o[k] = lists(o[k]);
    return keys.length && keys.every((k, i) => k === String(i)) ? keys.map((k) => o[k]) : o;
  };
  return lists(out) as Json;
}

export async function fakeStripe(now = () => Date.now()) {
  const calls: Call[] = [];
  const prices = new Map<string, Json>();
  const products = new Map<string, Json>();
  const customers = new Map<string, Json>();
  const sessions = new Map<string, Json>();
  const subscriptions = new Map<string, Json>();
  const portals = new Map<string, Json>();
  const hooks = new Map<string, Json>();
  let n = 0;
  const idOf = (prefix: string) => `${prefix}_${(++n).toString(36).padStart(10, '0')}`;
  const s = () => Math.floor(now() / 1000);
  /** Answers the next call of this path with an error, once. */
  const failures = new Map<string, { status: number; error: Json }>();

  const missing = (what: string, param?: string) => ({
    status: param ? 400 : 404,
    body: { error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such ${what}`, ...(param ? { param } : {}) } },
  });

  function answer(method: string, path: string, p: Json): { status: number; body: Json } {
    let m: RegExpExecArray | null;
    if (method === 'GET' && path === '/v1/prices') {
      const keys = new Set<string>(p.lookup_keys ?? []);
      return { status: 200, body: { object: 'list', data: [...prices.values()].filter((x) => x.active && keys.has(x.lookup_key)), has_more: false } };
    }
    if (method === 'POST' && path === '/v1/products') {
      const product = { id: idOf('prod'), object: 'product', name: p.name, metadata: p.metadata ?? {} };
      products.set(product.id, product);
      return { status: 200, body: product };
    }
    if (method === 'POST' && path === '/v1/prices') {
      if (!products.has(p.product)) return missing('product', 'product');
      if (p.lookup_key && p.transfer_lookup_key === 'true') for (const x of prices.values()) if (x.lookup_key === p.lookup_key) x.lookup_key = null;
      const price = {
        id: idOf('price'),
        object: 'price',
        active: true,
        product: p.product,
        currency: p.currency,
        unit_amount: Number(p.unit_amount),
        lookup_key: p.lookup_key ?? null,
        type: p.recurring ? 'recurring' : 'one_time',
        recurring: p.recurring ? { interval: p.recurring.interval } : null,
        metadata: p.metadata ?? {},
      };
      prices.set(price.id, price);
      return { status: 200, body: price };
    }
    if ((m = /^\/v1\/billing_portal\/configurations\/([^/]+)$/.exec(path)) && method === 'GET') {
      const c = portals.get(m[1]!);
      return c ? { status: 200, body: c } : missing('configuration');
    }
    if (method === 'POST' && path === '/v1/billing_portal/configurations') {
      const c = { id: idOf('bpc'), object: 'billing_portal.configuration', active: true, features: p.features };
      portals.set(c.id, c);
      return { status: 200, body: c };
    }
    if (method === 'GET' && path === '/v1/webhook_endpoints') return { status: 200, body: { object: 'list', data: [...hooks.values()] } };
    if ((m = /^\/v1\/webhook_endpoints\/([^/]+)$/.exec(path))) {
      const h = hooks.get(m[1]!);
      if (!h) return missing('webhook endpoint');
      if (method === 'DELETE') {
        hooks.delete(h.id);
        return { status: 200, body: { id: h.id, deleted: true } };
      }
      const { secret: _secret, ...shown } = h;
      return { status: 200, body: shown };
    }
    if (method === 'POST' && path === '/v1/webhook_endpoints') {
      const h = { id: idOf('we'), object: 'webhook_endpoint', url: p.url, status: 'enabled', enabled_events: p.enabled_events, api_version: p.api_version, secret: `whsec_${idOf('s')}` };
      hooks.set(h.id, h);
      return { status: 200, body: h };
    }
    if (method === 'POST' && path === '/v1/customers') {
      const c = { id: idOf('cus'), object: 'customer', email: p.email, metadata: p.metadata ?? {} };
      customers.set(c.id, c);
      return { status: 200, body: c };
    }
    if (method === 'POST' && path === '/v1/checkout/sessions') {
      if (p.customer && !customers.has(p.customer)) return missing('customer', 'customer');
      const price = prices.get(p.line_items?.[0]?.price);
      if (!price) return missing('price', 'line_items[0][price]');
      const id = `cs_test_${idOf('a')}`;
      const session = {
        id,
        object: 'checkout.session',
        url: `https://checkout.stripe.test/c/pay/${id}`,
        mode: p.mode,
        customer: p.customer ?? null,
        client_reference_id: p.client_reference_id ?? null,
        metadata: p.metadata ?? {},
        subscription_data: p.subscription_data ?? null,
        payment_status: 'unpaid',
        status: 'open',
        subscription: null,
        success_url: p.success_url,
        cancel_url: p.cancel_url,
        locale: p.locale,
        price: price.id,
        invoice_creation: p.invoice_creation ?? null,
      };
      sessions.set(id, session);
      return { status: 200, body: session };
    }
    if ((m = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(path)) && method === 'GET') {
      const c = sessions.get(m[1]!);
      return c ? { status: 200, body: c } : missing('checkout.session');
    }
    if ((m = /^\/v1\/subscriptions\/([^/]+)$/.exec(path)) && method === 'GET') {
      const sub = subscriptions.get(m[1]!);
      return sub ? { status: 200, body: sub } : missing('subscription');
    }
    if (method === 'POST' && path === '/v1/billing_portal/sessions') {
      if (!customers.has(p.customer)) return missing('customer', 'customer');
      return { status: 200, body: { id: idOf('bps'), object: 'billing_portal.session', url: `https://billing.stripe.test/p/session/${idOf('x')}`, configuration: p.configuration ?? null, return_url: p.return_url } };
    }
    return { status: 404, body: { error: { type: 'invalid_request_error', message: `Unrecognized request URL (${method}: ${path})` } } };
  }

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://stripe.test');
      const form = req.method === 'POST' ? new URLSearchParams(Buffer.concat(chunks).toString('utf8')) : url.searchParams;
      const params = nested(form);
      calls.push({ method: req.method ?? 'GET', path: url.pathname, params, headers: req.headers });
      const failure = failures.get(url.pathname);
      let out: { status: number; body: Json };
      if (failure) {
        failures.delete(url.pathname);
        out = { status: failure.status, body: { error: failure.error } };
      } else if (!/^Bearer sk_(test|live)_/.test(String(req.headers.authorization ?? ''))) {
        out = { status: 401, body: { error: { type: 'invalid_request_error', message: 'Invalid API Key provided' } } };
      } else out = answer(req.method ?? 'GET', url.pathname, params);
      const body = JSON.stringify(out.body);
      res.writeHead(out.status, { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) });
      res.end(body);
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  /** A notice from Stripe, signed with the secret of the address it goes to (the only one there, or `secret`). */
  function notice(type: string, object: Json, secret?: string, t = s()) {
    const event = { id: idOf('evt'), object: 'event', api_version: '2024-06-20', created: t, type, data: { object } };
    const body = JSON.stringify(event);
    const key = secret ?? [...hooks.values()][0]?.secret;
    if (!key) throw new Error('no notices address yet');
    return { event, body, signature: signLikeStripe(body, key, t) };
  }

  return {
    base,
    calls,
    prices,
    products,
    customers,
    sessions,
    subscriptions,
    portals,
    hooks,
    /** The next call of this path fails, once. */
    failNext(path: string, status: number, error: Json) {
      failures.set(path, { status, error });
    },
    /** The buyer pays on the page: a pass is paid, a subscription starts (Stripe makes it, active, for a period). */
    pay(sessionId: string): Json {
      const c = sessions.get(sessionId);
      if (!c) throw new Error(`no session ${sessionId}`);
      c.status = 'complete';
      c.payment_status = 'paid';
      if (c.mode === 'subscription') {
        const price = prices.get(c.price)!;
        const start = s();
        const end = start + (price.recurring.interval === 'year' ? 365 : 30) * 86_400;
        const sub = {
          id: idOf('sub'),
          object: 'subscription',
          customer: c.customer,
          status: 'active',
          start_date: start,
          created: start,
          current_period_end: end,
          cancel_at_period_end: false,
          cancel_at: null,
          metadata: c.subscription_data?.metadata ?? {},
          items: { data: [{ id: idOf('si'), price, current_period_end: end }] },
        };
        subscriptions.set(sub.id, sub);
        c.subscription = sub.id;
      }
      return c;
    },
    notice,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}

export type FakeStripe = Awaited<ReturnType<typeof fakeStripe>>;
