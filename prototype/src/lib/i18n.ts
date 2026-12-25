// What the interface says: the texts (one file per topic and per language), the numbers and the dates, in English (default),
// French and Arabic (right to left). The site loads the texts of the reader's language alone (lib/words.ts); the extension
// carries the three (extension/words.ts).
// Rubik covers Arabic (styles/fonts-ar.css); the layout uses logical CSS properties, so it mirrors without rewriting.
// Arabic keeps Latin digits, as UAE apps do; counts take Arabic plural forms: {n|one:…|two:…|few:…|many:…|other:…}.

import type { EN } from './i18n-en';
import { filler, LOCALE, type Lang, type Vars } from './lang';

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
  return (key, vars) => fill(words[key], vars);
}

// ---------------------------------------------------------------- numbers and dates

export interface Fmt {
  num(n: number): string;
  /** AED 112,000 · 112 000 AED. With sign: +AED 17,900. */
  aed(n: number, sign?: boolean): string;
  km(n: number): string;
  pct(x: number): string;
  /** A plain share, unsigned and whole: 93% · 93 % */
  share(x: number): string;
  date(iso: string): string;
  /** 20:41, in UAE time */
  time(ms: number): string;
  /** Thu 17 Dec · jeu. 17 déc., in UAE time */
  day(ms: number): string;
  /** Fri 18:45 · ven 18:45, in UAE time: when a live sale starts, within the week */
  wdTime(ms: number): string;
  /** THU / 17 / DEC, for a date block */
  dayParts(ms: number): { wd: string; d: string; m: string };
  /** Aug · août (a month in UTC, for the price history) */
  month(ms: number): string;
  /** August 2026 · août 2026 */
  monthYear(ms: number): string;
  /** 16 January 2027 · 16 janvier 2027, in UAE time */
  long(ms: number): string;
  /** An unsigned rate with one decimal: 4.1% · 4,1 % */
  rate(x: number): string;
  /** A signed whole percent, for the axis of a chart: −10% · −10 % */
  spct(x: number): string;
  /** A signed number without its unit, for a table: +2,500 · −3,400 */
  signed(n: number): string;
  /** Names, as a sentence lists them: Cars24, CarSwitch and dubizzle · Cars24, CarSwitch et dubizzle */
  list(names: string[]): string;
}

/** An amount whose currency may go to the next line in a narrow column (« 14 755 » then « AED »), its figure never cut. */
export const looseAed = (s: string) => s.replace(/\u00a0(?=AED|درهم)|(?<=AED)\u00a0/g, ' ');

export function makeFmt(lang: Lang): Fmt {
  // French groups thousands with a narrow space, which Inter draws almost closed: use a full no-break space.
  const wide = (nfmt: Intl.NumberFormat) => ({ format: (n: number) => nfmt.format(n).replace(/\u202f/g, '\u00a0') });
  const nf = wide(new Intl.NumberFormat(LOCALE[lang]));
  const p1 = wide(new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const sh = wide(new Intl.NumberFormat(LOCALE[lang], { style: 'percent', maximumFractionDigits: 0 }));
  const df = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const tf = new Intl.DateTimeFormat(LOCALE[lang], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' });
  const dayf = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' });
  const wdf = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', timeZone: 'Asia/Dubai' });
  const dnf = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', timeZone: 'Asia/Dubai' });
  const mf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', timeZone: 'Asia/Dubai' });
  const monf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', timeZone: 'UTC' });
  const myf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const longf = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' });
  const lf = new Intl.ListFormat(LOCALE[lang], { type: 'conjunction' });
  const noDot = (x: string) => x.replace(/\.$/, '');
  const signOf = (n: number, sign?: boolean) => (n < 0 ? '−' : sign && n > 0 ? '+' : '');
  // In Arabic, a signed number or a percentage stays left to right inside the sentence (an isolate),
  // so that "+17,900" does not turn into "17,900+".
  const ar = lang === 'ar';
  const iso = (s: string) => (ar ? `\u2066${s.replace(/[\u200e\u200f\u061c]/g, '')}\u2069` : s);
  return {
    num: (n) => nf.format(n),
    aed: (n, sign) => {
      const s = signOf(n, sign) + nf.format(Math.abs(Math.round(n)));
      if (ar) return `${/^[−+]/.test(s) ? iso(s) : s} درهم`;
      return lang === 'fr' ? `${s} AED` : `${signOf(n, sign)}AED ${nf.format(Math.abs(Math.round(n)))}`;
    },
    km: (n) => `${nf.format(n)} ${ar ? 'كم' : 'km'}`,
    pct: (x) => {
      const v = x * 100;
      const s = signOf(v, true) + p1.format(Math.abs(v));
      return lang === 'fr' ? `${s} %` : iso(`${s}%`);
    },
    share: (x) => iso(sh.format(x)),
    date: (iso) => df.format(new Date(`${iso}T00:00:00Z`)),
    time: (ms) => tf.format(new Date(ms)),
    day: (ms) => dayf.format(new Date(ms)).replace(/\./g, ''),
    wdTime: (ms) => `${noDot(wdf.format(new Date(ms)))} ${tf.format(new Date(ms))}`,
    dayParts: (ms) => ({ wd: noDot(wdf.format(new Date(ms))), d: dnf.format(new Date(ms)), m: noDot(mf.format(new Date(ms))) }),
    month: (ms) => noDot(monf.format(new Date(ms))),
    monthYear: (ms) => myf.format(new Date(ms)),
    long: (ms) => longf.format(new Date(ms)),
    list: (names) => lf.format(names),
    rate: (x) => (lang === 'fr' ? `${p1.format(x * 100)} %` : iso(`${p1.format(x * 100)}%`)),
    signed: (n) => {
      const s = signOf(n, true) + nf.format(Math.abs(Math.round(n)));
      return ar ? iso(s) : s;
    },
    spct: (x) => {
      const v = Math.round(x * 100);
      const s = signOf(v, true) + nf.format(Math.abs(v));
      return lang === 'fr' ? `${s} %` : iso(`${s}%`);
    },
  };
}
