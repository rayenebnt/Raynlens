import { config } from './config.ts';

/** The site refused us (403). We stop and wait: we never try to get around a refusal. */
export class Refused extends Error {}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// One queue per host, so that requests to a host go one at a time, at least `config.gapMs` apart.
const queues = new Map<string, Promise<unknown>>();
const lastCall = new Map<string, number>();

function paced<T>(host: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(host) ?? Promise.resolve();
  const run = previous.then(async () => {
    const wait = (lastCall.get(host) ?? 0) + (config.gapByHost[host] ?? config.gapMs) - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await task();
    } finally {
      lastCall.set(host, Date.now());
    }
  });
  queues.set(
    host,
    run.catch(() => undefined),
  );
  return run;
}

export interface RequestOptions {
  /** HEAD: only whether the page is there. */
  method?: 'GET' | 'POST' | 'HEAD';
  headers?: Record<string, string>;
  /** Sent as JSON. */
  body?: unknown;
  /** Sent as a form (application/x-www-form-urlencoded), as written: "page=1&pageSize=100". */
  form?: string;
  /** Tries again at most this many times after a failure, when waiting longer would be too late (default: every wait of RETRY_MS). */
  retries?: number;
  /** How long an answer may take, in milliseconds (default: thirty seconds). */
  timeoutMs?: number;
}

export interface Answer<T> {
  status: number;
  /** null when the page does not exist (404). */
  data: T | null;
}

/** Waits after a failure (network error, 429 or 5xx): 2, 5, 15 and 60 seconds. Past the last one, we give up until the next cycle. */
const RETRY_MS = [1, 2.5, 7.5, 30].map((n) => n * config.retryMs);

async function request<T>(url: string, opts: RequestOptions, read: (res: Response) => Promise<T>): Promise<Answer<T>> {
  const host = new URL(url).host;
  const waits = opts.retries === undefined ? RETRY_MS : RETRY_MS.slice(0, opts.retries);
  for (let attempt = 0; ; attempt += 1) {
    let res: Response;
    try {
      res = await paced(host, () =>
        fetch(url, {
          method: opts.method ?? 'GET',
          headers: {
            'User-Agent': config.userAgent,
            ...(opts.form !== undefined
              ? { 'Content-Type': 'application/x-www-form-urlencoded' }
              : opts.body === undefined
                ? {}
                : { 'Content-Type': 'application/json' }),
            ...opts.headers,
          },
          body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
        }),
      );
    } catch (err) {
      const wait = waits[attempt];
      if (wait === undefined) throw err;
      await sleep(wait);
      continue;
    }
    if (res.ok) return { status: res.status, data: await read(res) };
    await res.body?.cancel().catch(() => undefined);
    if (res.status === 404) return { status: 404, data: null };
    if (res.status === 401 || res.status === 403) throw new Refused(`${host} refused the request (${res.status})`);
    const wait = waits[attempt];
    if ((res.status === 429 || res.status >= 500) && wait !== undefined) {
      const after = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 600) * 1000 : wait);
      continue;
    }
    throw new Error(`${host} answered ${res.status}`);
  }
}

export const getJson = <T>(url: string, opts: RequestOptions = {}) =>
  request<T>(url, { ...opts, headers: { Accept: 'application/json', ...opts.headers } }, (res) => res.json() as Promise<T>);

export const getText = (url: string, opts: RequestOptions = {}) => request<string>(url, opts, (res) => res.text());

/** Whether a page is there, by its status alone (404: it is not): nothing of the page itself is sent. */
export const getStatus = async (url: string, opts: RequestOptions = {}): Promise<number> => (await request(url, { ...opts, method: 'HEAD' }, async () => null)).status;

export const getBytes = (url: string, opts: RequestOptions = {}) =>
  request<Uint8Array>(url, opts, async (res) => new Uint8Array(await res.arrayBuffer()));
