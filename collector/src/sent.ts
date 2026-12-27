/**
 * What the browser extension sends of the cars on a page its visitor has open, at the houses whose sites let no program in
 * (alqaryah.ts, plc.ts, copart.ts): each word and each figure is checked here before anything is made of it. Facts of the cars only:
 * words that look like a chassis number, a phone number or an address are turned down, whatever field they come in.
 */

/** A chassis number, a plate, a phone number, an e-mail or web address: never a fact Raynlens needs. */
const PRIVATE = /\d{5,}|(?:\d[\s().-]*){8,}|\bplates?\b|@|https?:|www\.|\b(?=[a-z0-9*]*\d)(?=[a-z0-9*]*[a-z])[a-z0-9*]{11,}\b/i;

/** Words of the page, or null when there are none, too many, or not of the car. */
export const words = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s && s.length <= max && !/^(?:n\/?a|none|null|undefined|-+)$/i.test(s) && !PRIVATE.test(s) ? s : null;
};
export const wordsOf = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.slice(0, 8).flatMap((x) => words(x, max) ?? []))] : [];
export const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** Makes of more than one word: the first word alone would leave the rest in the model. */
const LONG_MAKES =
  /^(?:land\s*rover|range\s*rover|alfa\s*romeo|aston\s*martin|rolls[\s-]*royce|mercedes[\s-]*benz|great\s*wall|am\s*general|harley[\s-]*davidson|can[\s-]*am|dong\s*feng|li\s*auto|lynk\s*(?:&|and)\s*co|ssang\s*yong)(?=\s|$)/i;

/** "2023 LAND ROVER Range Rover Velar": its year, its make, its model. Null without a make and a model. */
export function nameOf(name: string): { year: number | null; make: string; model: string } | null {
  const [, y, rest] = /^(?:((?:19|20)\d\d)\s+)?(.+)$/.exec(name) ?? [];
  const make = LONG_MAKES.exec(rest ?? '')?.[0] ?? /^\S+/.exec(rest ?? '')?.[0];
  const model = rest?.slice(make?.length ?? 0).trim();
  return make && model ? { year: y ? Number(y) : null, make, model } : null;
}
