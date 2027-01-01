// The pages of Al Qaryah's cars that are still to be read. Its lists do not say what is wrong with a car, only the car's own page does, and
// its site lets no program in: the browser of someone of the team opens these pages by itself, one after the other, slowly
// (../../prototype/src/extension/carpages.ts). Until the page of a car is read, its repairs are counted as the house's cars usually need
// (../../collector/src/repairs.ts houseRepairs).
//
// Here: which pages, and which ones first. The same list for everyone, and nothing is kept of who asks.
import { AQ_LIST } from '../../collector/src/alqaryah.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';

/** The pages still to be read. */
export interface Unread {
  /** Their addresses, the first to open first. */
  pages: string[];
  /** How many more have no known address: the list of the cars of their sale gives it. */
  lost: number;
}

type Car = Pick<SnapshotLot, 'house' | 'url' | 'status' | 'detailsAt' | 'photos'> & { sale?: Pick<NonNullable<SnapshotLot['sale']>, 'id' | 'at' | 'run' | 'lane' | 'up' | 'done'> | null };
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
 * earlier sale: their own page says more of them. Last of each, the cars the hall seems to have gone past.
 */
export function unreadOf(lots: Iterable<Car>): Unread {
  const cars = [...lots].filter((l): l is Coming => l.house === 'aq' && !!l.sale);
  const { place, past } = placesOf(cars);
  const keyOf = (c: Coming) => [c.detailsAt === null ? 0 : 1, past.has(c) ? 1 : 0, Date.parse(c.sale.at), place.get(c)!] as const;
  const left = cars
    .filter((c) => isToCome(c) && (c.detailsAt === null || !c.photos))
    .map((c) => ({ c, key: keyOf(c) }))
    .sort((a, b) => a.key.map((n, i) => n - b.key[i]!).find((d) => d) ?? (a.c.sale.lane ?? '').localeCompare(b.c.sale.lane ?? ''));
  const pages = left.flatMap(({ c }) => (c.url === AQ_LIST ? [] : [c.url]));
  return { pages, lost: left.length - pages.length };
}
