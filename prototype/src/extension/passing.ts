// The alert of a car's turn in the hall: a few cars before one its reader follows comes up on the block, the browser shows a
// notification, as nobody watches a sale of several hundred cars for a whole day. The Raynlens server says which cars are about to
// come up in each hall (GET /api/passing), in one answer, the same for everyone; the cars followed are looked for in it here, in the
// browser, and told to nobody. When nothing says where their sale stands, neither somebody of the team in its live room (dev.ts) nor, at
// Marhaba and Gulf Cars Auction, what the server reads by itself, no alert can come: that is told too. Here, without the browser: what to tell now, when to
// ask again, and the words. The rest is the worker's (passer.ts).

import { makeFmt } from '../lib/fmt.ts';
import { SOON_CARS } from '../lib/hall-now.ts';
import type { Lang } from '../lib/lang.ts';
import { clickText, HALL_HOUSES, LATE_MS, LOOK_MS as IDLE_MS, wordsIn, type HallHouse, type LiveHouse } from './remind.ts';

/** A car about to come up, or on the block (server/src/halls.ts HallCarAhead). */
export interface CarAhead {
  /** As the site names it: "mh-12345". */
  key: string;
  /** How many cars away its turn is: 1 just after the one on the block, 0 on it. */
  n: number;
  run: number;
  /** With its year. */
  name: string;
  /** AED: 0 when no bid leaves a profit, null without a forecast, undefined when the plan does not show it; `about`: more or less. */
  max?: number | null;
  about: boolean;
}

/** What is to come on a block (HallAhead there; times in ms): of a hall, or of one of Copart's lanes. */
export interface HallAhead<House extends LiveHouse = HallHouse> {
  /** The block: its sale, and its lane when the sale has several. */
  key: string;
  house: House;
  sale: string;
  lane: string | null;
  /** Since when nothing says where it stands; null while something does, and as long as its room is not open. */
  empty: number | null;
  /** Since when the server follows it by itself, by its house's page, some seconds behind the hall; null while somebody is in its room. */
  alone: number | null;
  /** Paused, and until when: null when the room does not say. */
  pause: { until: number | null } | null;
  /** The car on the block and the next ones, the first first; none while nobody is in the room. */
  soon: CarAhead[];
  /** Every car whose turn is still to come there. */
  left: string[];
  /** How many cars have come up there in a row that the site does not have, up to the one on the block. */
  unknown: number;
}

export interface Ahead<House extends LiveHouse = HallHouse> {
  halls: HallAhead<House>[];
  /** When the next sale starts; null when none is announced. */
  next: number | null;
}

const at = (iso: unknown): number | null => {
  const ms = typeof iso === 'string' ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? null : ms;
};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'object' && x !== null) : []);
const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** What the server says of these houses, as far as it makes sense; null when it does not. */
export function aheadIn<House extends LiveHouse>(answer: unknown, houses: readonly House[]): Ahead<House> | null {
  const { halls, next } = (answer ?? {}) as Record<string, unknown>;
  if (!Array.isArray(halls)) return null;
  return {
    next: at(next),
    halls: list(halls).flatMap((h): HallAhead<House>[] => {
      const { sale } = h;
      const house = houses.find((name) => name === h.house);
      if (!house || !count(sale)) return [];
      const lane = typeof h.lane === 'string' ? h.lane.slice(0, 10) : null;
      const pause = h.pause as Record<string, unknown> | null | undefined;
      return [
        {
          key: `${house}-${sale}${lane === null ? '' : `-${lane}`}`,
          house,
          sale: `${house}-${sale}`,
          lane,
          empty: at(h.empty),
          alone: at(h.alone),
          pause: pause ? { until: at(pause.until) } : null,
          soon: list(h.soon).flatMap(({ id, n, run, name, year, max, about }) =>
            count(id) && count(n) && count(run) && typeof name === 'string'
              ? [{ key: `${house}-${id}`, n, run, name: [name.slice(0, 60), year].filter(Boolean).join(' '), max: max === null || count(max) ? max : undefined, about: about === true }]
              : [],
          ),
          left: (Array.isArray(h.left) ? h.left : []).filter(count).map((id) => `${house}-${id}`),
          unknown: count(h.unknown) ? h.unknown : 0,
        },
      ];
    }),
  };
}
/** The same of the halls. */
export const aheadOf = (answer: unknown): Ahead | null => aheadIn(answer, HALL_HOUSES);

/** The server is asked this often while a sale is under way: five cars take some five minutes at least; and this often once a car
 *  followed is about to come up, to call the reader again as it is next. Else as the reminder of the sales looks (remind.ts), and as
 *  the next one starts. */
export const LOOK_MS = 60_000;
export const NEAR_MS = 30_000;
/** So near, its reader is called once more, if the notification is still there: its count was that of the moment it showed. */
const LAST_CARS = 1;
/** A car no longer about to come up is told again when it comes back after this long: its turn went by and the hall calls it back, or
 *  its house gave it another place. Sooner, its room had only stopped listing it for a moment. */
const AGAIN_MS = 3 * 60_000;
/** Nobody in a room for this long is told: a page read again, or a sale that has just started, is not. */
const EMPTY_MS = 5 * 60_000;
/** Told once, as long as it stays so: known by the looks that follow, unless the browser was closed meanwhile. */
const STILL_MS = 10 * 60_000;
/** The cars told are remembered this long. */
const TOLD_MS = 2 * 86_400_000;

/** What was told, kept from one look to the next. */
export interface Told {
  /** Of each car: in which sale, on which block and when; `last`: it was next, or on the block, when last told; `out`: since when it is
   *  no longer about to come up. */
  cars: Record<string, { sale: string; hall: string; at: number; last?: true; out?: number }>;
  /** Of each room with nobody in it: when it was last seen so. */
  rooms: Record<string, number>;
}
export const NOTHING_TOLD: Told = { cars: {}, rooms: {} };
/** A notification is named after its car, or after its room. */
export const roomName = (hall: Pick<HallAhead, 'key'>) => `room-${hall.key}`;

export interface Passing {
  car: CarAhead;
  hall: HallAhead;
}
export interface EmptyRoom {
  hall: HallAhead;
  /** How many of the cars followed are still to come there. */
  n: number;
}

export interface Look {
  /** The cars to tell now, the nearest last: the last notification comes on top. */
  tell: Passing[];
  /** Those told before that are now next, or on the block: told once more, if the reader has left their notification there. */
  last: Passing[];
  /** The rooms to tell now, with nobody in them. */
  rooms: EmptyRoom[];
  /** The names of the notifications that may stay: cars by their keys, rooms (roomName). */
  stay: Set<string>;
  told: Told;
}

/** `fresh`: the cars the reader has just started to follow. One on the block then is not told: they are looking at it. */
export function lookAt(halls: HallAhead[], followed: ReadonlySet<string>, before: Told, now: number, fresh: ReadonlySet<string> = new Set()): Look {
  const near = new Map<string, Passing>();
  for (const hall of halls) {
    for (const car of hall.soon) {
      if (followed.has(car.key) && car.n < (near.get(car.key)?.car.n ?? Infinity)) near.set(car.key, { car, hall });
    }
  }
  const cars = Object.fromEntries(Object.entries(before.cars).filter(([, m]) => now - m.at < TOLD_MS));
  const look: Look = { tell: [], last: [], rooms: [], stay: new Set(), told: { cars, rooms: {} } };

  for (const [key, p] of near) {
    const { car, hall } = p;
    const mark = cars[key];
    const told = mark?.sale === hall.sale && !(mark.out !== undefined && now - mark.out >= AGAIN_MS) ? mark : null;
    const last = car.n <= LAST_CARS;
    if (told || car.n <= SOON_CARS) look.stay.add(key);
    if (car.n > SOON_CARS) continue;
    if (!told && !(car.n === 0 && fresh.has(key))) look.tell.push(p);
    else if (told && last && !told.last) look.last.push(p);
    cars[key] = { sale: hall.sale, hall: hall.key, at: told?.at ?? now, ...((last || told?.last) && { last: true as const }) };
  }
  look.tell.sort((a, b) => b.car.n - a.car.n);

  // The others: their turn is over, or further away; not known while nobody is in their room. One that was next is gone by now;
  // another may only be missing from its room's list for a moment.
  const unseen = new Set(halls.flatMap((h) => (h.empty === null ? [] : [h.key])));
  for (const [key, mark] of Object.entries(cars)) {
    if (near.has(key)) continue;
    if (unseen.has(mark.hall)) look.stay.add(key);
    else if (mark.out === undefined) {
      cars[key] = { ...mark, out: now };
      if (!mark.last) look.stay.add(key);
    }
  }

  for (const hall of halls) {
    const n = hall.left.filter((key) => followed.has(key)).length;
    if (hall.empty === null || !n) continue;
    const told = now - (before.rooms[hall.key] ?? -Infinity) < STILL_MS;
    if (!told && (now - hall.empty < EMPTY_MS || now - hall.empty >= LATE_MS)) continue;
    if (!told) look.rooms.push({ hall, n });
    look.stay.add(roomName(hall));
    look.told.rooms[hall.key] = now;
  }
  // A car followed no more keeps its mark, not its notification.
  for (const key of look.stay) if (key in cars && !followed.has(key)) look.stay.delete(key);
  return look;
}

/** When to ask again. `near`: a car followed is about to come up. */
export const nextLookAt = ({ halls, next }: Ahead, near: boolean, now: number): number =>
  now + (near ? NEAR_MS : halls.length ? LOOK_MS : Math.min(IDLE_MS, Math.max(LOOK_MS, (next ?? Infinity) - now)));

export interface PassNote {
  title: string;
  message: string;
  buttons: string[];
}

/** The notification of a car about to come up. `straight`: a click shows the live room itself, in the reader's tab that follows it or by its
 *  address; else its house's site. `sample`: the one the panel shows on request, said to be an example. */
export function noteOfCar({ car, hall }: Passing, lang: Lang, straight: boolean, sample = false): PassNote {
  const t = wordsIn(lang);
  const f = makeFmt(lang);
  const title = t(car.n ? 'ps.in' : 'ps.now', { n: car.n, name: car.name });
  const max = car.max === undefined ? '' : car.max === null ? t('ps.noMax') : car.max === 0 ? t('ps.noProfit') : t('ps.max', { aed: (car.about ? '\u2248\u00a0' : '') + f.aed(car.max) });
  const place = [t(`h.${hall.house}Short`), hall.lane && t('ps.lane', { lane: hall.lane.toUpperCase() }), t('ps.run', { n: car.run })];
  const pause = hall.pause && (hall.pause.until === null ? t('ps.paused') : t('ps.pausedAt', { time: f.time(hall.pause.until) }));
  return {
    title: sample ? t('rm.sampleT', { title }) : title,
    message: [max, place.filter(Boolean).join(' · '), pause].filter(Boolean).join('\n'),
    buttons: [t(straight ? 'rm.openRoom' : 'rm.openSite'), t('ps.car')],
  };
}

/** The notification of a room with nobody in it. `feeds`: opened in this browser, it brings the alerts back, for everyone; elsewhere, the
 *  reader goes on without them. */
export function noteOfRoom({ hall, n }: EmptyRoom, lang: Lang, straight: boolean, feeds: boolean): PassNote {
  const t = wordsIn(lang);
  const words = feeds ? 'ps.room' : 'ps.alone';
  const house = t(`h.${hall.house}Short`);
  return {
    title: hall.lane === null ? t(words, { house }) : t(`${words}Lane`, { house, lane: hall.lane.toUpperCase() }),
    message: `${t(`${words}D`, { n })}\n${t(clickText(straight, feeds))}`,
    buttons: [t(straight ? 'rm.openRoom' : 'rm.openSite')],
  };
}
