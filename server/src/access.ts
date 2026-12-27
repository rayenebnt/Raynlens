// What a viewer without a paid plan gets of the analyses, once accounts are on (src/accounts.ts). The server works each
// car's analysis out itself, with the site's own rules (prototype/src/lib/car.ts), then sends such a viewer the lots
// without their figures: no resale value, no comparable listing, so no max bid and no profit. A car with no resale value
// whose max bid comes from other auctions (collector recent.ts, UsualPrice) goes out without that amount, only with how
// many cars it rests on. What anyone may know comes with each lot instead (lib/lot.ts, Pub): its verdict in words, how sure
// it is, whether its bid is still early, its place in the lists, and whether it counts among the good deals; and for the
// site's counters, their total (Teaser). The example car goes out whole to everyone, and the car of a free account's free
// analysis to that account.
import { carOf, isEarly, isOpen, isValued, sampleOf, type Car } from '../../prototype/src/lib/car.ts';
import { dealsAmong, totalOf } from '../../prototype/src/lib/deals.ts';
import { saleKeyOf, type Pub, type Teaser } from '../../prototype/src/lib/lot.ts';
import type { Snapshot, SnapshotLot } from '../../collector/src/view.ts';
import { ALONE, keyOf, type Change, type Feed, type FeedEvent } from './feed.ts';

/** A lot as a viewer without a paid plan gets it: with what anyone may know of its analysis, maybe without its figures. */
export type PubLot = SnapshotLot & { pub?: Pub };
/** A change as such a viewer gets it: a bid, online or in the hall, with what anyone may know of the car at its new price. */
type Bid = Extract<Change, { type: 'bid' | 'hallbid' }>;
export type PubChange = Exclude<Change, Bid> | (Bid & { pub?: Pub });

/** The lot without the amount of its usual price at auction, a max bid too: how many cars it rests on stays. */
const withoutUsual = (l: SnapshotLot): SnapshotLot =>
  l.recent?.usual ? { ...l, recent: { ...l.recent, usual: { ...l.recent.usual, price: null } } } : l;

/** What the analyses say now, once per change of the sale and per minute (the deals close with time). */
interface View {
  key: string;
  pubs: Map<string, Pub>;
  sample: string;
  teaser: Teaser;
}

/** The analyses are seen again at least this often: a good deal that closes leaves the counters. */
const VIEW_MS = 60_000;
/**
 * A total of the counters holds at least this many deals whose figures are hidden: a viewer knows at most one more, the
 * car of their free analysis, and two left together give neither profit away.
 */
const TEASED_MIN = 3;
/** The counters' totals go to the thousand below: a deal coming or going does not give its profit to the dirham. */
const TEASED_STEP = 1_000;
/** AED: an amount with the length of a real one. */
const STAND_IN = 10_000;

export function createAccess(feed: Feed, now = () => Date.now()) {
  /** Each lot's analysis, once per version of the lot (the feed puts a new object in place of a lot that changed). */
  const cars = new WeakMap<SnapshotLot, Car>();
  const carOfLot = (l: SnapshotLot): Car => {
    let c = cars.get(l);
    if (!c) {
      c = carOf(l, ALONE);
      cars.set(l, c);
    }
    return c;
  };
  /** The example cars of this run: the one now, and those before it, which stay whole for the visits that opened them. */
  const samples = new Set<string>();
  let sample = '';
  let view: View | null = null;
  let full: { key: string; snap: Snapshot & { sample: string } } | null = null;
  let locked: { key: string; snap: Snapshot & { sample: string; teaser: Teaser } } | null = null;
  const lockedEvents = new WeakMap<FeedEvent, PubChange>();

  function viewNow(): View {
    const at = now();
    const key = `${feed.cursor}@${Math.floor(at / VIEW_MS)}`;
    if (view?.key === key) return view;
    const all = feed.snapshot().lots.map(carOfLot);
    // The order of the lists within a verdict (screens/list/model.tsx): the best score first, then the soonest to close.
    const ranked = all.filter((c) => c.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.endsAt - b.endsAt);
    const rank = new Map(ranked.map((c, i) => [c.id, i]));
    const deals = dealsAmong(all, at);
    const deal = new Map(deals.map((d, i) => [d.car.id, i]));
    // The example stays the same while it is open, so that a visit keeps it; a new one once it closes.
    const current = all.find((c) => c.id === sample);
    if (!current || !isValued(current) || !isOpen(current, at)) {
      sample = sampleOf(all.filter((c) => isOpen(c, at)), at);
      if (sample) samples.add(sample);
    }
    const pubs = new Map<string, Pub>();
    for (const c of all) {
      pubs.set(c.id, {
        band: c.band,
        conf: c.conf ?? c.later?.conf ?? null,
        early: isEarly(c),
        rank: rank.get(c.id) ?? null,
        deal: deal.get(c.id) ?? null,
      });
    }
    // The counters: every sale's total and each sale's, from enough hidden deals (the examples are seen by all).
    const bySale = new Map<string, { hidden: number; sum: number }>();
    for (const d of deals) {
      const k = saleKeyOf(d.car.house, d.car.endsAt);
      const s = bySale.get(k) ?? { hidden: 0, sum: 0 };
      s.sum += d.profit;
      if (!samples.has(d.car.id)) s.hidden += 1;
      bySale.set(k, s);
    }
    const teased = (n: number, sum: number) => (n >= TEASED_MIN ? Math.floor(sum / TEASED_STEP) * TEASED_STEP : null);
    const sales: Record<string, number> = {};
    for (const [k, s] of bySale) {
      const v = teased(s.hidden, s.sum);
      if (v !== null) sales[k] = v;
    }
    const grab = teased(deals.filter((d) => !samples.has(d.car.id)).length, totalOf(deals));
    view = { key, pubs, sample, teaser: { grab, sales } };
    return view;
  }

  /** A lot without its figures, unless the viewer may see them (`open`). */
  function lotFor(l: SnapshotLot, v: View, open: ReadonlySet<string>): PubLot {
    const key = keyOf(l);
    const pub = v.pubs.get(key) ?? carPub(l);
    if (open.has(key) || samples.has(key)) return { ...l, pub };
    if (l.resale.value === null) return { ...withoutUsual(l), pub };
    const { average } = l.resale;
    const resale = {
      ...l.resale,
      value: null,
      low: null,
      high: null,
      conf: null,
      comps: [],
      // The average price of its model gives the value too: only where it comes from stays. That the value is a forecast,
      // and on how many cars, stays too (`forecast` holds no amount).
      ...(average ? { average: { ...average, price: null, adjusted: null } } : {}),
    };
    // The repairs of a car sold as a total loss are half of its value (collector repairs.ts totalLoss): a stand-in, never shown.
    const repairs = l.repairs?.totalled === 'half' ? { ...l.repairs, cost: STAND_IN, low: STAND_IN, high: STAND_IN } : l.repairs;
    return { ...l, resale, repairs, pub: { ...pub, hidden: true } };
  }

  /** A lot the view does not hold yet (it came with this very change): its analysis alone. */
  function carPub(l: SnapshotLot): Pub {
    const c = carOfLot(l);
    return { band: c.band, conf: c.conf ?? c.later?.conf ?? null, early: isEarly(c), rank: null, deal: null };
  }

  return {
    /** The example car now. */
    sample(): string {
      return viewNow().sample;
    },

    /** Every lot whole, with the example: for a paid plan. Once per change of the sale or of the example. */
    full(): { key: string; snap: Snapshot & { sample: string } } {
      const v = viewNow();
      const key = `${feed.cursor}~${v.sample}`;
      if (full?.key !== key) full = { key, snap: { ...feed.snapshot(), sample: v.sample } };
      return full;
    },

    /** Every lot without its figures but the example's, with the counters' total. Once per change and per minute. */
    locked(): { key: string; snap: Snapshot & { sample: string; teaser: Teaser } } {
      const v = viewNow();
      if (locked?.key !== v.key) {
        const snap = feed.snapshot();
        locked = { key: v.key, snap: { ...snap, lots: snap.lots.map((l) => lotFor(l, v, samples)), sample: v.sample, teaser: v.teaser } };
      }
      return locked;
    },

    /** One lot whole, with what anyone may know of it: the car of a free analysis. Undefined when the sale has no such lot. */
    whole(key: string): PubLot | undefined {
      const l = feed.lot(key);
      return l ? lotFor(l, viewNow(), new Set([key])) : undefined;
    },

    /** Lots as a viewer without a paid plan gets them: without their figures, but those it may see (`open`). */
    seen(lots: SnapshotLot[], open: ReadonlySet<string>): PubLot[] {
      const v = viewNow();
      return lots.map((l) => lotFor(l, v, open));
    },

    /** A car the sale does not hold, estimated for the extension (feed.estimate): without its figures. */
    estimated(l: SnapshotLot): PubLot {
      return lotFor(l, viewNow(), new Set());
    },

    /**
     * A change as a viewer without a paid plan gets it: lots without their figures, but those it may see (`open`); a bid
     * with what anyone may know of the car at its new price.
     */
    change(e: FeedEvent, open: ReadonlySet<string> = new Set()): PubChange {
      const own = e.change.type === 'lots' && e.change.lots.some((l) => open.has(keyOf(l)));
      const cached = own ? undefined : lockedEvents.get(e);
      if (cached) return cached;
      const v = viewNow();
      let out: PubChange;
      if (e.change.type === 'lots') out = { ...e.change, lots: e.change.lots.map((l) => lotFor(l, v, open)) };
      else if (e.change.type === 'bid' || e.change.type === 'hallbid') {
        const l = feed.lot(String(e.change.id));
        out = l ? { ...e.change, pub: v.pubs.get(keyOf(l)) ?? carPub(l) } : e.change;
      } else out = e.change;
      if (!own) lockedEvents.set(e, out);
      return out;
    },

    /** The counters' total now. */
    teaser(): Teaser {
      return viewNow().teaser;
    },
  };
}

export type Access = ReturnType<typeof createAccess>;
