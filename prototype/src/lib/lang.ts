// The languages, and what a text goes through before it shows, without the texts themselves (i18n.ts): the extension's worker
// loads this with the few it needs (extension/remind.ts), not those of the whole app.

export type Lang = 'en' | 'fr' | 'ar';
export const LANGS: Lang[] = ['en', 'fr', 'ar'];

/** Arabic as written in the UAE, with Latin digits. */
export const LOCALE: Record<Lang, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-AE-u-nu-latn' };

/** The language chosen on the site before, kept in the browser; else English. */
export function keptLang(): Lang {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem('raynlens.lang') ?? 'null');
    if (LANGS.includes(kept as Lang)) return kept as Lang;
  } catch {
    // Storage blocked, or something else in it.
  }
  return 'en';
}

/** The browser's language when it is one of Raynlens's, else English. */
export function browserLang(): Lang {
  const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGS.includes(l as Lang) ? (l as Lang) : 'en';
}

/** French: "e-mail" never breaks after its hyphen (a word joiner holds the two halves), and : ; ? ! never start a line (a
 *  no-break space holds them to the word before). */
export const frenchText = (s: string): string =>
  s
    .replace(/([Ee])-mail/g, '$1-\u2060mail')
    .replace(/ ([:;?!»])/g, '\u00a0$1')
    // 10 %, 200 000 km
    .replace(/(\d) (?=%|\d{3}(?!\d))/g, '$1\u00a0')
    .replace(/« /g, '«\u00a0');

export type Vars = Record<string, string | number>;

/** {n|one:…|two:…|few:…|many:…|other:…}: the form for the count n, # standing for n.
 *  A zero form, where a string has one, is used for 0 in every language ("no good deals"). */
const PLURAL = /\{(\w+)\|([^{}]*)\}/g;

/** Puts the values in a text of this language: {n|one:…|other:…} its form for the count, {name} the value itself. */
export function filler(lang: Lang): (s: string, vars?: Vars) => string {
  const rules = new Intl.PluralRules(LOCALE[lang]);
  return (s, vars) => {
    if (!vars) return s;
    return s
      .replace(PLURAL, (_, k: string, body: string) => {
        const v = vars[k] ?? '';
        const forms = new Map(body.split('|').map((p) => [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)]));
        const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.]/g, ''));
        const form = n === 0 && forms.has('zero') ? 'zero' : rules.select(n);
        return (forms.get(form) ?? forms.get('other') ?? '').replace(/#/g, String(v));
      })
      .replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
  };
}
