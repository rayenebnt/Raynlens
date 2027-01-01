// A made-up service in place of Claude's: it answers what the tests tell it to, and keeps what it was sent.
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

/** One answer: a status, a body, and the headers that matter. */
export interface Reply {
  status?: number;
  body: unknown;
  headers?: Record<string, string>;
}
interface Call {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: any;
}

/** A message as the service gives it, after a little thinking; `over`: what differs. */
export const message = (said: unknown, over: Record<string, unknown> = {}) => ({
  id: 'msg_made_up',
  type: 'message',
  role: 'assistant',
  model: 'made-up',
  content: [
    { type: 'thinking', thinking: '', signature: 'made-up' },
    { type: 'text', text: typeof said === 'string' ? said : JSON.stringify(said) },
  ],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 1_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 2_000, output_tokens: 400 },
  ...over,
});

/** An error as the service gives it; the library is told not to try again by itself. */
export const failed = (status: number, type: string, text: string, headers: Record<string, string> = {}): Reply => ({
  status,
  body: { type: 'error', error: { type, message: text } },
  headers: { 'x-should-retry': 'false', ...headers },
});

export async function fakeClaude() {
  const calls: Call[] = [];
  /** What each address answers next, the last one for good. */
  const replies = new Map<string, Reply[]>();
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const path = req.url ?? '';
      const text = Buffer.concat(chunks).toString('utf8');
      calls.push({ method: req.method ?? '', path, headers: req.headers, body: text ? JSON.parse(text) : null });
      const next = replies.get(`${req.method} ${path}`);
      const { status = 200, body, headers } = (next && (next.length > 1 ? next.shift() : next[0])) ?? failed(404, 'not_found_error', 'nothing here');
      res.writeHead(status, { 'content-type': typeof body === 'string' ? 'application/x-jsonl' : 'application/json', ...headers });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    base,
    calls,
    on: (what: string, ...answers: Reply[]) => void replies.set(what, answers),
    /** A batch as the service gives it. */
    batch: (id: string, ended: boolean) => ({
      id,
      type: 'message_batch',
      processing_status: ended ? 'ended' : 'in_progress',
      request_counts: { processing: 0, succeeded: 0, errored: 0, canceled: 0, expired: 0 },
      created_at: '2027-01-15T08:00:00Z',
      expires_at: '2027-01-16T08:00:00Z',
      ended_at: ended ? '2027-01-15T08:20:00Z' : null,
      archived_at: null,
      cancel_initiated_at: null,
      results_url: ended ? `${base}/v1/messages/batches/${id}/results` : null,
    }),
    close: () => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))),
  };
}

export type FakeClaude = Awaited<ReturnType<typeof fakeClaude>>;
