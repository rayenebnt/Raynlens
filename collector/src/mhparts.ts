// All the cars of a Marhaba sale, from the page of that sale. It shows the first twelve only, in the order they come up; but asked for a part
// of them by its own filters (years, body, make, model), it says how many cars that part has, and shows its first twelve. So the parts are
// made smaller and smaller, until each is shown whole. The pages themselves are read in marhaba.ts.

/** Cars the page shows at most. */
export const SHOWN = 12;
/** Pages read at most for one sale: three times as many as its cars fill, for the largest sales. */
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

/** What the page shows: how many cars it has, and the first ones. */
export interface Shown<T> {
  total: number;
  cars: T[];
}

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
 * those known at the house, for the names its filters take. `ask` reads a part, null when its page did not come.
 * `whole`: as many cars were found as the page counts.
 */
export async function allCars<T extends { id: number; car: Told }>(
  first: Shown<T>,
  { here, all, year }: { here: ({ id: number } & Told)[]; all: Told[]; year: number },
  ask: (part: Part) => Promise<Shown<T> | null>,
  { most = PAGES_MOST, stopping = () => false }: { most?: number; stopping?: () => boolean } = {},
): Promise<{ cars: T[]; pages: number; whole: boolean }> {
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

  /** A part as the page shows it. Null when it shows something else: it left one of its filters aside. */
  const read = async (p: Part): Promise<Shown<T> | null> => {
    pages += 1;
    const got = await ask(p);
    if (!got || !got.cars.every((c) => isIn(c.car, p))) return null;
    keep(got.cars);
    return got;
  };

  /** The names the cars of a part may have: those of the cars known in it first, then the others of the house, the commonest first. */
  const namesOf = (by: Name, p: Part): string[] => {
    const often = new Map<string, number>();
    const add = (c: Told, n: number) => {
      const name = named(c[by]);
      if (name) often.set(name, (often.get(name) ?? 0) + n);
    };
    for (const c of known.values()) if (isIn(c, p)) add(c, all.length + 1);
    for (const c of all) if (by !== 'model' || !p.make || named(c.make) === p.make) add(c, 1);
    return [...often].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  };

  /** The cars of a part that has more than the page shows: by their body; those of one body still too many, by their make, then their model.
   *  So are those whose body has no name here. */
  const byName = async (p: Part, total: number, [by, ...next]: readonly Name[]): Promise<void> => {
    if (!by) return;
    let left = total;
    const done = () => over() || left <= 0 || found(p) >= total;
    for (const name of namesOf(by, p)) {
      if (done()) return;
      const part: Part = { ...p, [by]: name };
      const got = await read(part);
      if (!got) continue;
      left -= got.total;
      if (got.total > got.cars.length) await byName(part, got.total, next);
    }
    if (!done()) await byName(p, total, next);
  };

  const yearsKnown = (from: number, to: number): number[] =>
    [...known.values()].flatMap(({ year: y }) => (y !== null && y >= from && y <= to ? [y] : [])).sort((a, b) => a - b);

  /** The cars of these years, by halves while they are too many. When more of them are known than the page shows, they are at once. */
  const byYear = async (from: number, to: number): Promise<void> => {
    if (over()) return;
    if (from === to || yearsKnown(from, to).length <= SHOWN) {
      const got = await read({ from, to });
      if (!got || got.total <= got.cars.length) return;
      if (from === to) return byName({ from, to }, got.total, NAMES);
    }
    const those = yearsKnown(from, to);
    const cut = Math.min(those[those.length >> 1] ?? (from + to) >> 1, to - 1);
    await byYear(from, cut);
    await byYear(cut + 1, to);
  };

  keep(first.cars);
  // One that shows no car, though it counts some, says nothing of them.
  if (first.cars.length) await byYear(FIRST_YEAR, year + 1);
  return { cars: [...cars.values()], pages, whole: cars.size >= first.total };
}
