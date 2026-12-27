// The ads of dubizzle and YallaMotor: their sites let no program in, so the browser extension reads those of the pages someone of
// the team has open there, by hand or with its one button (../../prototype/src/extension/ads.ts, gather.ts), and they become cars
// to compare with, as those of the sites the collector reads (../../collector/src/ads.ts). Facts of the cars only, and never who
// opened the page.
//
// The values they move go out together, a little after the first page, then every two minutes while more come: whoever goes
// through twenty pages in a row has every car of the sale valued again a few times, not twenty.
import { carKey } from '../../collector/src/compare.ts';
import { dubaiDay } from '../../collector/src/marhaba.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import type { Store } from '../../collector/src/store.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';

/** The values are worked out again this long after the first ads that change them, and this long at least after the last time:
 *  all the cars of the sale take the server a second or two, and those that change go to every browser that follows them. */
export const VALUES_AFTER_MS = 30_000;
export const VALUES_APART_MS = 2 * 60_000;

export function createAds(o: {
  store: Pick<Store, 'applyResale'>;
  refresh: () => void;
  log: (msg: string) => void;
  wait?: number;
  apart?: number;
  now?: () => string;
}) {
  const now = o.now ?? (() => new Date().toISOString());
  let timer: NodeJS.Timeout | null = null;
  let fresh = 0;
  /** When the values were last worked out. */
  let last = -Infinity;

  function values() {
    timer = null;
    const n = fresh;
    fresh = 0;
    const from = Date.now();
    last = from;
    o.refresh();
    o.log(`ads: ${n} read by the extension, new or at another price; the values follow (${Date.now() - from} ms)`);
  }

  return {
    /** Keeps the ads of a page; how many are new, or ask another price than when they were last seen. */
    take(ads: ResaleListing[]): number {
      const at = now();
      let n = 0;
      for (const source of new Set(ads.map((l) => l.source))) {
        const items = ads.filter((l) => l.source === source).map((listing) => ({ listing, raw: null }));
        // A page is no full reading of its site: none of the others is gone for that.
        const { added, repriced } = o.store.applyResale(source, items, at, 1, false);
        n += added + repriced;
      }
      fresh += n;
      if (n) timer ??= setTimeout(values, Math.max(o.wait ?? VALUES_AFTER_MS, last + (o.apart ?? VALUES_APART_MS) - Date.now()));
      return n;
    },

    stop(): void {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}

export type Ads = ReturnType<typeof createAds>;

/** The ads that would help the most cars to come: those of a model, of the years they were built in or a year apart. */
export interface Wanted {
  make: string;
  model: string;
  /** The first and the last of those years. */
  from: number;
  to: number;
  /** The cars to come they would stand beside. */
  cars: number;
}

/** A page to open for them: a model, built this year or a year apart, and the cars to come it would serve that no page before
 *  it does. */
export interface WantedPage {
  make: string;
  model: string;
  year: number;
  cars: number;
}

/** The pages to open, and how many cars wait for them. `pages`: for the cars that need ads the most (needOf), those first;
 *  `later`: for the others, whose value the ads would only make surer, or that hardly have any. In both, a model that was
 *  never seen for sale comes last: the two sites have hardly any of these, or no page for them. */
export interface WantedPages {
  cars: number;
  pages: WantedPage[];
  later: WantedPage[];
}

interface Waiting {
  make: string;
  model: string;
  cars: SnapshotLot[];
}

/** The cars to come that wait for ads (compare.ts ResaleValue.wants), by model. */
function waiting(lots: Iterable<SnapshotLot>): Waiting[] {
  const models = new Map<string, Waiting>();
  for (const lot of lots) {
    const { make, year, status, resale } = lot;
    const k = resale.wants && status !== 'closed' ? carKey(make, resale.wants, year) : null;
    if (!k || !make || year === null) continue;
    const of = models.get(k) ?? { make, model: resale.wants!, cars: [] };
    of.cars.push(lot);
    models.set(k, of);
  }
  return [...models.values()];
}

/**
 * What to look at first on dubizzle and YallaMotor, for the extension to say there, the same for all: the models of the most
 * cars to come that wait for ads. One car alone is left to who looks at it: the side panel leads from it to the ads of its
 * model.
 */
export function wantedAds(lots: Iterable<SnapshotLot>, most = 24): Wanted[] {
  return waiting(lots)
    .filter((w) => w.cars.length > 1)
    .sort((a, b) => b.cars.length - a.cars.length)
    .slice(0, most)
    .map(({ make, model, cars }) => {
      const years = cars.map((c) => c.year!);
      return { make, model, from: Math.min(...years) - 1, to: Math.max(...years) + 1, cars: cars.length };
    });
}

/** A forecast beside this many cars holds nearly as well as beside identical ones (compare.ts CLOSEST). */
const ENOUGH = 4;
/** The two sites hardly have a car older than this, in years: one page in twenty served one. */
const OLD = 20;

/** How much a car needs ads: it has no value at all, and is sold today or tomorrow (3), or later (2); it is sold by then on an
 *  average price, or beside too few cars (1). The others may wait (0), and the old ones, for which there are hardly any. */
function needOf({ year, endsAt, resale }: SnapshotLot, tomorrow: string): number {
  if (year! < Number(tomorrow.slice(0, 4)) - OLD) return 0;
  const soon = !!endsAt && dubaiDay(new Date(endsAt)) <= tomorrow;
  if (resale.value === null) return soon ? 3 : 2;
  return soon && (!!resale.average || (resale.comps?.length ?? 0) < ENOUGH) ? 1 : 0;
}

/**
 * All there is to look at there, for the extension's one button (../../prototype/src/extension/gather.ts), the same for all:
 * the cars that wait, and the pages to open for them. A list of these sites shows some twenty ads: a model is taken a year at
 * a time, as a car is compared with those built a year apart at most. `seen`: whether any car of a model was seen for sale.
 */
export function wantedPages(
  lots: Iterable<SnapshotLot>,
  now: Date,
  { seen = () => true, most = 800 }: { seen?: (make: string, model: string, year: number) => boolean; most?: number } = {},
): WantedPages {
  const tomorrow = dubaiDay(new Date(now.getTime() + 86_400_000));
  const models = waiting(lots);
  const taken = models.flatMap(({ make, model, cars }) => {
    let left = cars.map((c) => ({ year: c.year!, need: needOf(c, tomorrow) }));
    const pages: (WantedPage & { need: number; rare: boolean })[] = [];
    while (left.length) {
      // The cars that need ads first, then the others. The year that serves the most of them, then of all; as many: the one
      // more of them were built in, then the latest, of which more are for sale.
      const first = left.some((c) => c.need) ? left.filter((c) => c.need) : left;
      const near = (of: typeof left, y: number, apart = 1) => of.filter((c) => Math.abs(c.year - y) <= apart);
      const order = (a: number, b: number) =>
        near(first, b).length - near(first, a).length || near(left, b).length - near(left, a).length || near(first, b, 0).length - near(first, a, 0).length || b - a;
      const year = [...new Set(first.flatMap((c) => [c.year - 1, c.year, c.year + 1]))].sort(order)[0]!;
      const served = near(left, year);
      pages.push({ make, model, year, cars: served.length, need: Math.max(...served.map((c) => c.need)), rare: !seen(make, model, year) });
      left = left.filter((c) => !served.includes(c));
    }
    return pages;
  });
  taken.sort((a, b) => Number(a.rare) - Number(b.rare) || b.need - a.need || b.cars - a.cars || b.year - a.year);
  const list = (of: typeof taken) => of.slice(0, most).map(({ need: _, rare: __, ...page }) => page);
  return {
    cars: models.reduce((n, m) => n + m.cars.length, 0),
    pages: list(taken.filter((p) => p.need > 0)),
    later: list(taken.filter((p) => p.need === 0)),
  };
}
