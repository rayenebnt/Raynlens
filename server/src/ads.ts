// The ads of dubizzle and YallaMotor: their sites let no program in, so the browser extension reads those of the page its
// visitor has open there (../../prototype/src/extension/ads.ts), and they become cars to compare with, as those of the sites
// the collector reads (../../collector/src/ads.ts). Facts of the cars only, and never who opened the page.
//
// The values they move go out together, a little after the first page: whoever goes through twenty pages in a row has every
// car of the sale valued again a few times, not twenty.
import { carKey, displayModel, nameKey } from '../../collector/src/compare.ts';
import type { ListingIndex } from '../../collector/src/compare.ts';
import type { ResaleListing } from '../../collector/src/resale.ts';
import type { Store } from '../../collector/src/store.ts';
import { modelFor } from '../../collector/src/view.ts';
import type { SnapshotLot } from '../../collector/src/view.ts';

/** The values are worked out again this long after the first ads that change them. */
export const VALUES_AFTER_MS = 30_000;

export function createAds(o: { store: Pick<Store, 'applyResale'>; refresh: () => void; log: (msg: string) => void; wait?: number; now?: () => string }) {
  const now = o.now ?? (() => new Date().toISOString());
  let timer: NodeJS.Timeout | null = null;
  let fresh = 0;

  function values() {
    timer = null;
    const n = fresh;
    fresh = 0;
    const from = Date.now();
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
      if (n) timer ??= setTimeout(values, o.wait ?? VALUES_AFTER_MS);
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

/**
 * What to look at first on dubizzle and YallaMotor, for the extension to say there, the same for all: the models of the most
 * cars to come that wait for ads. One car alone is left to who looks at it: its own page leads to those of its model.
 */
export function wantedAds(lots: Iterable<SnapshotLot>, index: ListingIndex, most = 24): Wanted[] {
  const waiting = new Map<string, Wanted>();
  for (const l of lots) {
    if (!l.make || l.year === null || !waits(l, l.year)) continue;
    const model = l.house === 'ea' ? l.model : modelFor(index, l.make, l.model, l.year);
    const k = carKey(l.make, model, l.year);
    if (!k || !model) continue;
    const of = waiting.get(k) ?? { ...nameOf(index, k, l.make, model), from: Infinity, to: 0, cars: 0 };
    waiting.set(k, { ...of, from: Math.min(of.from, l.year - 1), to: Math.max(of.to, l.year + 1), cars: of.cars + 1 });
  }
  return [...waiting.values()]
    .filter((w) => w.cars > 1)
    .sort((a, b) => b.cars - a.cars)
    .slice(0, most);
}

/**
 * A car to come that ads of its model would serve (compare.ts): it has no price, or a forecast for want of two identical cars.
 * Without a mileage no car is identical to it, and only one built within a year would bring its forecast closer.
 */
function waits({ status, km, resale: { none, notes, comps } }: SnapshotLot, year: number): boolean {
  if (status === 'closed') return false;
  if (none === 'not_enough') return true;
  if (!notes.includes('closest') && !notes.includes('average')) return false;
  return (km !== null && !notes.includes('no_km')) || !comps.some((c) => Math.abs(c.year - year) <= 1);
}

/** A car as the sites of the UAE name it: an American Rogue is an X-Trail there. */
function nameOf(index: ListingIndex, k: string, make: string, model: string): { make: string; model: string } {
  const ad = (index.exact.get(k) ?? index.republished.get(k))?.[0];
  return { make, model: ad && nameKey(make, model) !== k ? displayModel(ad.model) : model };
}
