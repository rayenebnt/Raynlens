// The auction houses' own words, in the reader's language.

import { heavyOf, type Car } from '../../lib/data';
import { siteWord, untranslated } from '../../lib/ea';
import type { Lang } from '../../lib/i18n';

/** A word of the lot page in the reader's language; in its own direction run when it stays in English. */
export function SiteWord({ lang, value }: { lang: Lang; value: string }) {
  const shown = siteWord(lang, value);
  return untranslated(lang, value) ? <bdi lang="en">{shown}</bdi> : <>{shown}</>;
}

/** The heavy damage a house declares, or its photos alone show, in the reader's language: "Burn, Stripped". */
export const heavyWords = (car: Car, lang: Lang) =>
  heavyOf(car)
    .map((w) => siteWord(lang, w))
    .join(', ');
