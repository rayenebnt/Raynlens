// How often an address of the network may ask for something in an hour. In memory only, and forgotten with the hour.
import type { IncomingMessage } from 'node:http';

export const HOUR = 3_600_000;

/** The address of the network a request comes from, through the host's proxy: its last hop. */
export const addressOf = (req: IncomingMessage): string => {
  const fwd = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return fwd.at(-1) ?? req.socket.remoteAddress ?? '?';
};

/** Counts the requests of each address: false past `max` of them in an hour. */
export function hourly(max: number, now: () => number = Date.now): (address: string) => boolean {
  const hits = new Map<string, number[]>();
  return (address) => {
    const at = now();
    const recent = (hits.get(address) ?? []).filter((t) => t > at - HOUR);
    if (recent.length >= max) return false;
    recent.push(at);
    hits.set(address, recent);
    // The addresses of the hour past go.
    if (hits.size > 5_000) for (const [k, v] of hits) if (!v.some((t) => t > at - HOUR)) hits.delete(k);
    return true;
  };
}
