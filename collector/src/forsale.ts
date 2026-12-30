import { gapsOf, indexListings } from './compare.ts';
import type { ImportedGaps, ListingIndex } from './compare.ts';
import { keptAverages } from './gccdeals.ts';
import type { Store } from './store.ts';

/** Where the store keeps how much less the imported cars are asked for, from one reading of the ads to the next. */
const GAPS = 'imported_gaps';

/**
 * The cars for sale that the store holds, ready to compare the auctions' cars with: with the average prices of the models, and with
 * how much less the imported ones are asked for, measured on them again (compare.ts gapsOf).
 */
export function carsForSale(store: Pick<Store, 'valueListings' | 'meta' | 'setMeta'>, now = new Date()): ListingIndex {
  const index = indexListings(store.valueListings(), keptAverages(store), now);
  const kept = store.meta(GAPS);
  const gaps = gapsOf(index, now, kept === null ? null : (JSON.parse(kept) as ImportedGaps));
  const text = JSON.stringify(gaps);
  if (gaps && text !== kept) store.setMeta(GAPS, text);
  return { ...index, gaps };
}
