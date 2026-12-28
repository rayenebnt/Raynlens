// The details of the cars (lib/car.ts CarDetails). A car made from a whole lot has its own, as in the extension. From the
// server the site reads light lots, without them (lib/light.ts): a page that shows a car's details asks for them here, a few
// cars at once, and draws them as they come. They are kept for the visit. When a car changes, those of a page on screen are
// asked for again, the ones it shows staying until then; the others wait for the next page that shows them.
//
// Only what the lots leave out is taken from the answer: the bids come through lib/live.ts, which may already be ahead of it.

import { useEffect, useSyncExternalStore } from 'react';
import { detailsOf, keyOf, type Car, type CarDetails } from './car';
import { REPAIRS_PARAM } from './repair-ops';
import { apiBase, keyHeaders, snapshot, type RepairPrices, type SnapshotLot } from './snapshot';

/**
 * there  the car's details
 * wait   asked for, on their way
 * late   the server does not answer: asked for again in a moment
 * gone   the server no longer has this car
 */
export type Detail = { is: 'there'; d: CarDetails } | { is: 'wait' | 'late' | 'gone'; d: null };

/** At most so many cars in one request (server/src/web.ts takes as many). */
const AT_ONCE = 40;
/** The details kept, beyond those on screen. */
const KEPT = 200;
/** With no answer: tried again this long after, then twice as long each time, up to that. */
const RETRY_MS = 2_000;
const RETRY_MAX_MS = 30_000;
/** A request without an answer is given up after this. */
const PATIENCE_MS = 20_000;

interface Kept {
  /** Null: the server does not have this car any more. */
  d: CarDetails | null;
  /** The car changed since. */
  old: boolean;
}

/** By car, the last one asked for at the end. */
const kept = new Map<string, Kept>();
/** The cars whose details are on screen, and in how many places. */
const wanted = new Map<string, number>();
/** Asked for now; those that changed meanwhile, whose answer may be from before. */
const asked = new Set<string>();
const again = new Set<string>();
/** The requests that failed since the last answer. */
let failed = 0;
let timer: number | undefined;
/** Goes up when who looks changes (forgetDetails): an answer meant for the one before is left aside. */
let viewer = 0;

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const tell = () => {
  for (const l of listeners) l();
};

/** An answer waited for that long, no more. (Browsers without AbortSignal.timeout, as Safari before 16, wait on their own.) */
const patience = () => (typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(PATIENCE_MS) : null);

const lacking = () => [...wanted.keys()].filter((id) => !asked.has(id) && (kept.get(id)?.old ?? true));

function plan(ms = 0): void {
  if (timer !== undefined || !lacking().length) return;
  timer = window.setTimeout(() => void ask(), ms);
}

async function ask(): Promise<void> {
  timer = undefined;
  const api = apiBase();
  const ids = lacking().slice(0, AT_ONCE);
  if (!api || !ids.length) return;
  const mine = viewer;
  for (const id of ids) asked.add(id);
  try {
    const res = await fetch(`${api}details?${REPAIRS_PARAM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...keyHeaders() },
      body: JSON.stringify({ ids }),
      signal: patience(),
    });
    if (!res.ok) throw new Error(`details: ${res.status}`);
    const { lots } = (await res.json()) as { lots: SnapshotLot[] };
    if (mine !== viewer) return;
    const got = new Map(lots.map((l) => [keyOf(l), detailsOf(l)]));
    for (const id of ids) {
      // A car that left the sale while its page is open keeps the details it had.
      const was = kept.get(id)?.d ?? null;
      kept.delete(id);
      kept.set(id, { d: got.get(id) ?? was, old: again.delete(id) });
    }
    failed = 0;
    for (const id of kept.keys()) {
      if (kept.size <= KEPT) break;
      if (!wanted.has(id)) kept.delete(id);
    }
  } catch {
    if (mine === viewer) failed++;
  } finally {
    if (mine === viewer) for (const id of ids) asked.delete(id);
  }
  if (mine !== viewer) return;
  tell();
  plan(failed ? Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** (failed - 1)) : 0);
}

/** A page shows the details of this car: asked for unless they are known. Returns how to say that it no longer does. */
function want(id: string): () => void {
  wanted.set(id, (wanted.get(id) ?? 0) + 1);
  plan();
  return () => {
    const n = (wanted.get(id) ?? 1) - 1;
    if (n) wanted.set(id, n);
    else wanted.delete(id);
  };
}

/** These cars changed, or with none named, any of them may have (lib/data.ts). */
export function detailsChanged(ids: Iterable<string> = [...kept.keys(), ...asked]): void {
  for (const id of ids) {
    const k = kept.get(id);
    if (k) k.old = true;
    if (asked.has(id)) again.add(id);
  }
  plan();
}

/** Who looks changed (logged in or out, a payment, the free analysis): what they may see of each car too. */
export function forgetDetails(): void {
  viewer++;
  kept.clear();
  asked.clear();
  again.clear();
  failed = 0;
  tell();
  plan();
}

/** The details of a car on screen. */
export function useDetails(car: Pick<Car, 'id' | 'details'>): Detail {
  const id = car.details ? null : car.id;
  useEffect(() => (id === null ? undefined : want(id)), [id]);
  const d = useSyncExternalStore(subscribe, () => (id === null ? undefined : kept.get(id)?.d));
  const late = useSyncExternalStore(subscribe, () => failed > 0);
  const there = car.details ?? d;
  if (there) return { is: 'there', d: there };
  return { is: d === null ? 'gone' : late ? 'late' : 'wait', d: null };
}

/** The cars that come next in a sale being followed: their details are there when each one's turn comes. */
export function useAhead(cars: Pick<Car, 'id' | 'details'>[]): void {
  const ids = cars.flatMap((c) => (c.details ? [] : [c.id])).join(' ');
  useEffect(() => {
    const stops = ids ? ids.split(' ').map(want) : [];
    return () => {
      for (const stop of stops) stop();
    };
  }, [ids]);
}

/** The address of a car's page at its house; until it is known, none. */
export function usePageOf(car: Pick<Car, 'id' | 'details' | 'url'>): string | undefined {
  const { d } = useDetails(car);
  return car.url ?? d?.url;
}

// ---------------------------------------------------------------- the repair prices

/** The prices the repairs are counted at, with their sources: in whole data; else read once, when the method page shows them. */
let prices: RepairPrices | null = null;
let reading = false;

async function readPrices(): Promise<void> {
  const api = apiBase();
  if (prices || reading || !api) return;
  reading = true;
  try {
    const res = await fetch(`${api}repair-prices?${REPAIRS_PARAM}`, { headers: keyHeaders(), signal: patience() });
    if (res.ok) prices = (await res.json()) as RepairPrices;
  } catch {
    /* the page goes without them */
  }
  reading = false;
  tell();
}

export function useRepairPrices(): RepairPrices | null {
  const s = snapshot();
  const own = 'repairPrices' in s ? s.repairPrices : null;
  const read = useSyncExternalStore(subscribe, () => prices);
  useEffect(() => {
    if (!own) void readPrices();
  }, [own]);
  return own ?? read;
}
