// The words of the iPhone's bar (bar.ts), in the language of the Raynlens site: those of the script and of the page about it alone, not the
// whole app's.

import { AR_IP } from '../lib/i18n-ar-phone';
import { FR_IP } from '../lib/i18n-fr-phone';
import { EN_IP, type IpKey } from '../lib/i18n-phone';
import { makeFmt, type Fmt } from '../lib/fmt';
import { browserLang, filler, frenchText, LANGS, type Lang, type Vars } from '../lib/lang';
import { kept } from './gm';

const WORDS: Record<Lang, Record<IpKey, string>> = { en: EN_IP, fr: FR_IP, ar: AR_IP };
export type Say = (key: IpKey, vars?: Vars) => string;
export interface Words {
  lang: Lang;
  say: Say;
  f: Fmt;
}

export async function words(): Promise<Words> {
  const chosen = (await kept('lang').catch(() => null)) as Lang;
  const lang = LANGS.includes(chosen) ? chosen : browserLang();
  const fill = filler(lang);
  return { lang, say: (key, vars) => fill(lang === 'fr' ? frenchText(WORDS.fr[key]) : WORDS[lang][key], vars), f: makeFmt(lang) };
}
