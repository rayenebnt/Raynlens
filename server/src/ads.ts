// The ads of dubizzle and YallaMotor: their sites let no program in, so the browser extension reads those of the pages its
// visitor has open there, by hand or with its one button (../../prototype/src/extension/ads.ts, gather.ts), and they become
// cars to compare with, as those of the sites the collector reads (../../collector/src/ads.ts). Facts of the cars only, and
// never who opened the page.
//
// The values they move go out together, a little after the first page, then every two minutes while more come: whoever goes
// through twenty pages in a row has every car of the sale valued again a few times, not twenty.
import { carKey } from '../../collector/src/compare.ts';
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

/** The models of the cars to come that wait for ads (compare.ts ResaleValue.wants), with how many wait by year. */
function waiting(lots: Iterable<SnapshotLot>): { make: string; model: string; years: Map<number, number>; cars: number }[] {
  const models = new Map<string, { make: string; model: string; years: Map<number, number>; cars: number }>();
  for (const { make, year, status, resale } of lots) {
    const k = resale.wants && status !== 'closed' ? carKey(make, resale.wants, year) : null;
    if (!k || !make || year === null) continue;
    const of = models.get(k) ?? { make, model: resale.wants!, years: new Map<number, number>(), cars: 0 };
    of.years.set(year, (of.years.get(year) ?? 0) + 1);
    of.cars += 1;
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
    .filter((w) => w.cars > 1)
    .sort((a, b) => b.cars - a.cars)
    .slice(0, most)
    .map(({ make, model, years, cars }) => ({ make, model, from: Math.min(...years.keys()) - 1, to: Math.max(...years.keys()) + 1, cars }));
}

/**
 * All there is to look at there, for the extension's one button (../../prototype/src/extension/gather.ts), the same for all:
 * the cars that wait, and the pages to open for them, those that serve the most first. A list of these sites shows some
 * twenty ads: a model is taken a year at a time, as a car is compared with those built a year apart at most.
 */
export function wantedPages(lots: Iterable<SnapshotLot>, most = 800): { cars: number; pages: WantedPage[] } {
  const models = waiting(lots);
  const pages = models.flatMap(({ make, model, years }) => {
    const left = new Map(years);
    const own = (y: number) => left.get(y) ?? 0;
    const served = (y: number) => own(y - 1) + own(y) + own(y + 1);
    const taken: WantedPage[] = [];
    while (left.size) {
      // The year that serves the most of those left; as many: the one more of them were built in, then the latest, of which
      // more are for sale.
      const [year] = [...new Set([...left.keys()].flatMap((y) => [y - 1, y, y + 1]))].sort((a, b) => served(b) - served(a) || own(b) - own(a) || b - a);
      taken.push({ make, model, year: year!, cars: served(year!) });
      for (const y of [year! - 1, year!, year! + 1]) left.delete(y);
    }
    return taken;
  });
  return { cars: models.reduce((n, m) => n + m.cars, 0), pages: pages.sort((a, b) => b.cars - a.cars).slice(0, most) };
}
