// All the cars of a Marhaba sale, from the page of that sale. It shows the first twelve only, in the order they come up; but asked for a part
// of them by its own filters (years, body, make, model), it says how many cars that part has, and shows its first twelve. So it is asked for
// parts it should show whole, by the cars already known; those that are larger are asked for by smaller ones. The pages themselves are read in
// marhaba.ts.

/** Cars the page shows at most. */
export const SHOWN = 12;
/** Cars a part is made of at most, by those known: there may be a few more. */
const ROOM = 10;
/** Pages read at most for one sale. */
const PAGES_MOST = 150;
/** No car on sale is older. */
const FIRST_YEAR = 1950;

/** What tells a car from the others of its sale, for the page's filters. */
export interface Told {
  year: number | null;
  body: string | null;
  make: string | null;
  model: string | null;
}

/** A part of a sale's cars: those of these years, both included, and of one body, make or model when it names one. */
export interface Part {
  from: number;
  to: number;
  body?: string;
  make?: string;
  model?: string;
}

/** What the page shows: how many cars it has, and the first ones. `rows`: how many it shows, those that cannot be read included. */
export interface Shown<T> {
  total: number;
  rows: number;
  cars: T[];
}
/** It shows as many as it should: all of them, or the first twelve. */
const full = (s: Shown<unknown>) => s.rows >= Math.min(s.total, SHOWN);

const NAMES = ['body', 'make', 'model'] as const;
type Name = (typeof NAMES)[number];

/** As the page's filters want a name: in capitals. It leaves aside the ones it does not know. */
const named = (name: string | null | undefined) => (name ?? '').trim().toUpperCase();

const isIn = (c: Told, p: Part): boolean => c.year !== null && c.year >= p.from && c.year <= p.to && NAMES.every((k) => p[k] === undefined || named(c[k]) === p[k]);

/** The address of a part, after that of the sale's page. */
export function partQuery(p: Part): string {
  const q = new URLSearchParams({ yearFrom: String(p.from), yearTo: String(p.to) });
  if (p.body) q.set('bodyType', p.body);
  if (p.make) q.set('make', p.make);
  if (p.model) q.set('model', p.model);
  return q.toString();
}

/**
 * Every car of a sale whose page first shows `first`. `here`: the cars known to be in it, to make parts of a good size from the start; `all`:
 * those known at the house, for the names its filters take. `ask` reads a part, or the page itself again, null when it did not come.
 * `whole`: all the cars it can show were found; one that counts none says nothing. `lacks`: in which parts some were not found, and which
 * parts did not come, or came as something else, for the log.
 */
export async function allCars<T extends { id: number; car: Told }>(
  first: Shown<T>,
  { here, all: house, year }: { here: ({ id: number } & Told)[]; all: Told[]; year: number },
  ask: (part: Part | null) => Promise<Shown<T> | null>,
  { most = PAGES_MOST, stopping = () => false }: { most?: number; stopping?: () => boolean } = {},
): Promise<{ cars: T[]; pages: number; whole: boolean; lacks: string[] }> {
  const cars = new Map<number, T>();
  const known = new Map<number, Told>(here.map((c) => [c.id, c]));
  let pages = 0;
  const keep = (those: T[]) => {
    for (const c of those) {
      cars.set(c.id, c);
      known.set(c.id, c.car);
    }
  };
  /** All are found, or no more is to be asked. */
  const over = () => cars.size >= first.total || pages >= most || stopping();
  const found = (p: Part) => [...cars.values()].filter((c) => isIn(c.car, p)).length;

  const lacks: string[] = [];
  const others: string[] = [];
  /** A part as the page shows it. Null when it shows something else, as it left one of its filters aside: those are cars of the sale all the same. */
  const read = async (p: Part): Promise<Shown<T> | null> => {
    pages += 1;
    const got = await ask(p);
    if (got) keep(got.cars);
    const odd = got?.cars.filter((c) => !isIn(c.car, p)).length;
    if (got && !odd) return got;
    others.push(`${partQuery(p)}: ${got ? `${odd} of ${got.cars.length} are not of it` : 'no page'}`);
    return null;
  };

  /** The names the cars of a part may have: those of the cars known in it first, then the others of the house, the commonest first. */
  const namesOf = (by: Name, p: Part): string[] => {
    const often = new Map<string, number>();
    const add = (c: Told, n: number) => {
      const name = named(c[by]);
      if (name) often.set(name, (often.get(name) ?? 0) + n);
    };
    for (const c of known.values()) if (isIn(c, p)) add(c, house.length + 1);
    for (const c of house) if (by !== 'model' || !p.make || named(c.make) === p.make) add(c, 1);
    return [...often].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  };

  /** The cars of a part of one year that has more than the page shows: by their make; those of one make still too many, by their model. */
  const byName = async (p: Part, total: number, [by, ...next]: readonly Name[]): Promise<void> => {
    if (!by) return;
    let left = total;
    const done = () => over() || left <= 0 || found(p) >= total;
    for (const name of namesOf(by, p)) {
      if (done()) return;
      const its: Part = { ...p, [by]: name };
      const got = await read(its);
      if (!got) continue;
      left -= got.total;
      if (got.total > got.cars.length) await byName(its, got.total, next);
    }
    if (!done()) await byName(p, total, next);
  };

  /** The years of the cars known in a part, in order. */
  const yearsOf = (p: Part): number[] => [...known.values()].flatMap((c) => (isIn(c, p) ? [c.year!] : [])).sort((a, b) => a - b);

  /** The cars of a part: as the page shows it when that is all of them, or all are found already; else by as many parts of its years as they
   *  should fill, by the cars known; and those of one year by the names it does not say. */
  const part = async (p: Part): Promise<void> => {
    if (over()) return;
    const got = await read(p);
    if (!got || got.total <= SHOWN || found(p) >= got.total) return;
    // Bodies have been asked for already.
    if (p.from === p.to) return byName(p, got.total, ['make', 'model']);
    const [those, n] = [yearsOf(p), Math.ceil(got.total / ROOM)];
    const cuts = new Set(Array.from({ length: n - 1 }, (_, i) => Math.min(those[Math.floor(((i + 1) * those.length) / n)] ?? (p.from + p.to) >> 1, p.to - 1)));
    let from = p.from;
    for (const cut of cuts) {
      await part({ ...p, from, to: cut });
      from = cut + 1;
    }
    await part({ ...p, from });
  };

  /** The same, by as many years at a time as the page should show whole. `each`: how many cars of the sale there are for one that is known. */
  const byYears = async (p: Part, each: number): Promise<void> => {
    let [from, n] = [p.from, 0];
    const years = yearsOf(p);
    for (const y of new Set(years)) {
      const those = years.filter((x) => x === y).length * each;
      if (n && n + those > ROOM) {
        await part({ ...p, from, to: y - 1 });
        [from, n] = [y, 0];
      }
      n += those;
    }
    await part({ ...p, from });
  };

  /** The cars of a part not found yet, though the page counts so many there: by halves of its years, wherever that is more than were found.
   *  `shown`: what the page has just shown of it. Returns false when some may be out of reach: a page did not come, or too many are alike. */
  const missing = async (p: Part, total: number, shown?: Shown<T>): Promise<boolean> => {
    if (cars.size >= first.total || found(p) >= total) return true;
    if (over()) return false;
    let sure: boolean;
    if (total <= SHOWN) {
      // So few are shown at once: one that is not found then is written in a way that cannot be read.
      const got = shown ?? (await read(p));
      sure = !!got && full(got);
    } else if (p.from === p.to) {
      await byName(p, total, ['make', 'model']);
      sure = found(p) >= total;
    } else {
      const those = yearsOf(p);
      const half: Part = { ...p, to: Math.min(those[those.length >> 1] ?? (p.from + p.to) >> 1, p.to - 1) };
      const rest: Part = { ...p, from: half.to + 1 };
      const got = await read(half);
      const left = got ? null : await read(rest);
      // One page that does not come does not hide the other half.
      const one = got ? await missing(half, got.total, got) : left ? await missing(half, total - left.total) : false;
      const two = got ? await missing(rest, total - got.total) : left ? await missing(rest, left.total, left) : false;
      return one && two;
    }
    if (!sure || found(p) < total) lacks.push(`${partQuery(p)}: ${found(p)} of ${total}`);
    return sure;
  };

  keep(first.cars);
  let sure = first.cars.length > 0 && first.total <= SHOWN && full(first);
  // One that shows no car, though it counts some, says nothing of them.
  if (first.cars.length && !sure) {
    const all: Part = { from: FIRST_YEAR, to: year + 1 };
    const each = Math.max(1, first.total / known.size);
    // By their body, those known in this sale first; then those left, whose body is not said.
    for (const body of namesOf('body', all)) if (!over()) await byYears({ ...all, body }, each);
    const got = over() ? null : await read(all);
    if (got && (await missing(all, got.total, got))) {
      const reached = got.total + [...cars.values()].filter((c) => c.car.year === null).length;
      // Fewer than at first: some have left the sale meanwhile, or their year is not said.
      const now = reached < first.total && !over() ? await ask(null) : first;
      if (now !== first) pages += 1;
      sure = !!now && reached >= now.total;
    }
  }
  return { cars: [...cars.values()], pages, whole: first.total > 0 && (sure || cars.size >= first.total), lacks: [...lacks, ...others] };
}
