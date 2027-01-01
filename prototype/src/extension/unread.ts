// The pages of Al Qaryah's cars that are still to be read, for what is wrong with each: which ones, and which ones first. The extension opens
// them one after the other (carpages.ts). Until the page of a car is read, its repairs are counted as the house's cars usually need
// (../../../collector/src/repairs.ts houseRepairs).
//
// Worked out from the cars of the Raynlens site, as it gives them to everyone (../lib/light.ts).

import { aqPageOf } from './aq.ts';
import type { Unread } from './carpages.ts';
import { unpack, type LightLot, type PackedLots } from '../lib/light.ts';

type Car = Pick<LightLot, 'house' | 'url' | 'status' | 'detailed' | 'photos' | 'reread'> & { sale?: Pick<NonNullable<LightLot['sale']>, 'id' | 'at' | 'run' | 'lane' | 'up' | 'done'> | null };
type Coming = Car & { sale: NonNullable<Car['sale']> };

/** The place of each car to come on its lane (0: the next one), those without a number last; `past`: the cars whose place the hall has gone
 *  past without anybody seeing them there, which count apart. */
function placesOf(cars: Coming[]): { place: Map<Coming, number>; past: Set<Coming> } {
  const lanes = new Map<string, Coming[]>();
  for (const c of cars) {
    const lane = `${c.sale.id}/${c.sale.lane ?? ''}`;
    lanes.set(lane, [...(lanes.get(lane) ?? []), c]);
  }
  const place = new Map<Coming, number>();
  const past = new Set<Coming>();
  for (const its of lanes.values()) {
    const at = Math.max(-1, ...its.map(({ sale }) => (sale.up ? (sale.run ?? -1) : -1)));
    const left = its.filter(isToCome).sort((a, b) => (a.sale.run ?? Infinity) - (b.sale.run ?? Infinity) || 0);
    for (const c of left) if (c.sale.run !== null && c.sale.run <= at) past.add(c);
    for (const some of [left.filter((c) => past.has(c)), left.filter((c) => !past.has(c))]) some.forEach((c, i) => place.set(c, i));
  }
  return { place, past };
}

const isToCome = ({ status, sale }: Coming): boolean => status !== 'closed' && !sale.up && !sale.done;

/**
 * Those of the cars to come whose damage is not known come first, as their turns will; then those whose damage was read in the hall of an
 * earlier sale, for their own page says more of them, and those whose page was read before the addresses of its photos were taken there
 * (`reread`). Last of each, the cars the hall seems to have gone past. Counted apart, those whose page has no known address: their cards in the
 * list of the cars of their sale give it (aq-read.ts).
 */
export function unreadOf(lots: Iterable<Car>): Omit<Unread, 'at'> {
  const cars = [...lots].filter((l): l is Coming => l.house === 'aq' && !!l.sale);
  const { place, past } = placesOf(cars);
  const keyOf = (c: Coming) => [c.detailed ? 1 : 0, past.has(c) ? 1 : 0, Date.parse(c.sale.at), place.get(c)!] as const;
  const left = cars
    .filter((c) => isToCome(c) && (!c.detailed || !c.photos || c.reread))
    .map((c) => ({ c, key: keyOf(c) }))
    .sort((a, b) => a.key.map((n, i) => n - b.key[i]!).find((d) => d) ?? (a.c.sale.lane ?? '').localeCompare(b.c.sale.lane ?? ''));
  const pages = left.flatMap(({ c: { url } }) => (url && aqPageOf(url) ? [url] : []));
  return { pages, lost: left.length - pages.length };
}

/** The same, of what the Raynlens server answered; null when it is not its cars. */
export function unreadIn(answer: unknown, now: number): Unread | null {
  const { lots } = (answer && typeof answer === 'object' ? answer : {}) as { lots?: PackedLots };
  if (!lots || typeof lots.n !== 'number' || !lots.of) return null;
  try {
    return { ...unreadOf(unpack(lots)), at: now };
  } catch {
    return null;
  }
}
