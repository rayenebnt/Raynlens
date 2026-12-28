// What the interface says: the texts (one file per topic and per language), the numbers and the dates, in English (default),
// French and Arabic (right to left). The site loads the texts of the reader's language alone (lib/words.ts); the extension
// carries the three (extension/words.ts).
// Rubik covers Arabic (styles/fonts-ar.css); the layout uses logical CSS properties, so it mirrors without rewriting.
// Arabic keeps Latin digits, as UAE apps do; counts take Arabic plural forms: {n|one:…|two:…|few:…|many:…|other:…}.

import type { EN } from './i18n-en';
import { filler, type Lang, type Vars } from './lang';

export { looseAed, makeFmt, type Fmt } from './fmt';
export { LANGS, type Lang, type Vars } from './lang';
export const isRtl = (lang: Lang) => lang === 'ar';

export type Key = keyof typeof EN;
/** Every text of a language. */
export type Words = Readonly<Record<Key, string>>;

const WORDS = new Map<Lang, Words>();
/** The texts of a language are there. */
export const addWords = (lang: Lang, words: Words) => void WORDS.set(lang, words);
export const hasWords = (lang: Lang) => WORDS.has(lang);

export type T = (key: Key, vars?: Vars) => string;

export function makeT(lang: Lang): T {
  const words = WORDS.get(lang);
  if (!words) throw new Error(`The texts are not there: ${lang}.`);
  const fill = filler(lang);
  // A word a newer server sends, that this version does not know, is left out.
  return (key, vars) => fill(words[key] ?? '', vars);
}
