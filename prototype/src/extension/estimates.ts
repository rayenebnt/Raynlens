/// <reference types="chrome" />
// What the cars read on the visitor's pages are worth, at the houses whose sites let no program in (Al Qaryah, PLC Auction,
// Copart): asked of the Raynlens server by the worker, a page of cars at a time. The answers are kept for the browser's session
// only, where the side panel finds them too. The server is sent the facts of the cars (aq-read.ts, pl-read.ts, cp-read.ts), never
// anything of the visitor. It keeps them for its site when they come with the team's code (dev.ts), and then says which photos it
// has, or lacks.

import { accountNow } from './account-now';
import { devHeaders } from './dev';
import { readDev, readSession } from './keep';
import { keyOf } from '../lib/car';
import { isKept, type Out } from '../lib/late';
import { REPAIRS_PARAM } from '../lib/repair-ops';
import { EXTENSION_SERVER, keyHeaders, type SnapshotLot } from '../lib/snapshot';

/** The cars of a house, as its pages show them. */
export interface Kind<Seen> {
  /** Where the browser's session keeps them. */
  store: string;
  /** What the request says besides the cars; `team`: it goes with the team's code (dev.ts). */
  with?(team: boolean): Record<string, string | number>;
  /** A car as anybody else's browser sends it: without what serves the Raynlens site alone. */
  forAll?(seen: Seen): Seen;
  /** The most cars asked for at once: those of a page. */
  most: number;
  /** A car's name in the store. */
  nameOf(seen: Seen): string;
  /** The same, of a lot the server answers. */
  lotName(lot: SnapshotLot): string;
  /** The page shows the car's photo, whose address goes with its facts; left out at a house whose photos go apart (`wants`). */
  hasPhoto?(seen: Seen): boolean;
  /** What a page shows of a car, with what was known of it. */
  whole(seen: Seen, was: Seen, now: number): Seen;
}

/** A car estimated. */
interface Kept {
  /** What is known of it, as sent: its estimate rests on it. As text, for the browser's storage changes the order of an
   *  object's fields: the same facts would look new. */
  facts: string;
  /** When it was estimated, ms. */
  at: number;
  /** Its estimate, as a lot of the data; null when it is not a car. */
  lot: SnapshotLot | null;
  /** The Raynlens site does not have it. */
  off?: true;
  /** The Raynlens site has a photo of it; left out when the server does not say. */
  pic?: boolean;
  /** The Raynlens site shows it without a photo, or with a small one its page would better: it takes one from the extension (photos.ts). */
  want?: true;
}
interface Store {
  /** The account they were estimated for, whose plan may leave the figures out, and whether with the team's code. */
  who: string;
  /** By name (Kind.nameOf), the last asked for at the end. */
  cars: Record<string, Kept>;
}
const NONE: Store = { who: '', cars: {} };

/** The estimates kept, as the storage gives them: for the side panel. */
export function lotsKept(v: unknown): SnapshotLot[] {
  const cars = (v as Partial<Store> | undefined)?.cars;
  return cars && typeof cars === 'object' ? Object.values(cars).flatMap((k) => k.lot ?? []) : [];
}

/** An estimate is asked again after this long: resale prices move by the hour. */
const FRESH_MS = 10 * 60_000;
/** Cars kept, at most: a few sales. */
const KEEP = 900;
/** As many as the server takes at once (collector/src/alqaryah.ts AQ_MAX_CARS, plc.ts PL_MAX_CARS, copart.ts CP_MAX_CARS). */
const AT_ONCE = 150;

/** What the server answers: the cars as lots, and which of them its site has, has a photo of, or wants one of (their numbers). */
interface Answer {
  lots: SnapshotLot[];
  site?: number[];
  photos?: number[];
  wants?: number[];
}

/** The server's answer; without one, why: it does not answer, or no longer takes this version of the extension. */
async function ask(request: unknown, headers: Record<string, string>): Promise<Answer | Exclude<Out, 'old'>> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/estimate?${REPAIRS_PARAM}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok ? ((await res.json()) as Answer) : res.status === 401 ? 'key' : 'none';
  } catch {
    return 'none';
  }
}

/** Cars as estimated: their lots, and those the Raynlens site has a photo of, by key; null when the server does not say.
 *  `off`: those it does not have, by key. `wants`: the lots it wants a photo of. `at`: when the first of them was estimated (a page's own car comes first). `out`:
 *  the server did not give them now, these are the last it gave, if any (lib/late.ts). */
export interface Estimated {
  lots: SnapshotLot[];
  pics: string[] | null;
  off: string[];
  wants: SnapshotLot[];
  at: number;
  out?: Out;
}
const answerOf = (of: (Kept | undefined)[]): Estimated => ({
  at: of.find((k) => k)?.at ?? Date.now(),
  lots: of.flatMap((k) => k?.lot ?? []),
  pics: of.some((k) => k?.pic !== undefined) ? of.flatMap((k) => (k?.pic && k.lot ? [keyOf(k.lot)] : [])) : null,
  off: of.flatMap((k) => (k?.off && k.lot ? [keyOf(k.lot)] : [])),
  wants: of.flatMap((k) => (k?.want && k.lot) || []),
});

export function estimates<Seen>(kind: Kind<Seen>) {
  async function readStore(): Promise<Store> {
    const v = ((await chrome.storage.session.get(kind.store)) as Record<string, Partial<Store> | undefined>)[kind.store];
    return v && typeof v.who === 'string' && v.cars && typeof v.cars === 'object' ? { who: v.who, cars: v.cars } : NONE;
  }

  async function estimate(cars: Seen[], again: boolean): Promise<Estimated | null> {
    if (!EXTENSION_SERVER || !cars.length) return null;
    const [token, code] = await Promise.all([readSession().catch(() => ''), readDev().catch(() => '')]);
    const headers = { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const account = token ? await accountNow(headers) : null;
    const who = `${token ? `${token} ${account?.plan ?? ''}` : ''}${code ? ' team' : ''}`;
    const old = await readStore();
    const kept = old.who === who ? old.cars : {};
    const now = Date.now();
    const all = cars.slice(0, kind.most).map((given) => {
      const read = (!code && kind.forAll?.(given)) || given;
      const name = kind.nameOf(read);
      const had = kept[name] as Kept | undefined;
      const seen = had ? kind.whole(read, JSON.parse(had.facts) as Seen, now) : read;
      return { name, had, seen, facts: JSON.stringify(seen) };
    });
    const lacks = (c: (typeof all)[number]) => c.had?.pic === false && !!kind.hasPhoto?.(c.seen);
    const due = all.filter((c) => !c.had || c.had.facts !== c.facts || now - c.had.at > FRESH_MS || (again && lacks(c)));
    const next: Record<string, Kept> = { ...kept };
    let out: Exclude<Out, 'old'> | null = null;
    for (let i = 0; i < due.length; i += AT_ONCE) {
      const some = due.slice(i, i + AT_ONCE);
      const answer = await ask({ ...kind.with?.(!!code), cars: some.map((c) => c.seen) }, { ...headers, ...devHeaders(code) });
      // No answer: what was known of these cars, if anything, holds a while.
      if (typeof answer === 'string') {
        out = answer;
        break;
      }
      const lots = new Map(answer.lots.map((l) => [kind.lotName(l), l]));
      const pics = kind.hasPhoto && answer.photos && new Set(answer.photos);
      const wants = new Set(answer.wants);
      const site = answer.site && new Set(answer.site);
      for (const c of some) {
        const lot = lots.get(c.name) ?? null;
        next[c.name] = {
          facts: c.facts,
          at: now,
          lot,
          ...(lot && site && !site.has(lot.id) ? { off: true } : {}),
          ...(pics ? { pic: lot !== null && pics.has(lot.id) } : {}),
          ...(lot && wants.has(lot.id) ? { want: true } : {}),
        };
      }
    }
    const known = all.map(({ name }) => ({ name, k: next[name] as Kept | undefined }));
    if (due.length) {
      // Written anew at the end: the last asked for are the last to go.
      for (const { name, k } of known) {
        delete next[name];
        if (k) next[name] = k;
      }
      const store: Store = { who, cars: Object.fromEntries(Object.entries(next).slice(-KEEP)) };
      await chrome.storage.session.set({ [kind.store]: store }).catch(() => {});
    }
    if (!out) return known.some(({ k }) => k) ? answerOf(known.map(({ k }) => k)) : null;
    const held = out === 'key' ? [] : known.map(({ k }) => (k && isKept(k.at, now) ? k : undefined));
    return { ...answerOf(held), out: held.some((k) => k) ? 'old' : out };
  }

  let turn: Promise<unknown> = Promise.resolve();
  return {
    /**
     * What these cars are worth, as lots of the data (what is not a car left out); null without a server to ask. When it does
     * not answer, what it last said of them, and that it does not. One page of cars after another: two tabs never write over
     * each other's. `again`: the photos its site lacks are sent once more, however recently they were.
     */
    estimated(cars: Seen[], again = false): Promise<Estimated | null> {
      const mine = turn.then(() => estimate(cars, again));
      turn = mine.catch(() => {});
      return mine;
    },
    /** The estimates known now of these cars, by their key: for the mark of the toolbar button. */
    async known(keys: string[]): Promise<SnapshotLot[]> {
      const among = new Set(keys);
      return lotsKept(await readStore()).filter((l) => among.has(keyOf(l)));
    },
  };
}
