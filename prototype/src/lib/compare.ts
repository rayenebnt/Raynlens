import { CAR_BY_ID } from './data';

// « Comparer des voitures »: two or three cars side by side (screens/Compare.tsx), chosen on their page or among the
// cars followed. Kept on this device, with or without an account, in the order the cars were added.

export const COMPARE_MAX = 3;
export const COMPARE_KEY = 'raynlens.compare';

/** The cars to compare, as stored: known cars only, each once, the last three at most. */
export function parseCompare(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const ids = [...new Set(v.filter((x): x is string => typeof x === 'string' && CAR_BY_ID.has(x)))];
  return ids.slice(-COMPARE_MAX);
}

/** The comparison with this car added at its end; past three cars, the first added leaves (`out`). */
export function withCar(ids: readonly string[], id: string): { ids: string[]; out: string | null } {
  if (ids.includes(id)) return { ids: [...ids], out: null };
  const next = [...ids, id];
  const out = next.length > COMPARE_MAX ? next.shift()! : null;
  return { ids: next, out };
}
