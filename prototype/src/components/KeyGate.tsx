// Where the site asks for its server's access code, before the data come (main.ts). The form goes to the server
// (/?key=…), which keeps a right code in a cookie and comes back to the site, on the page asked for, or comes back with
// ?wrong=1. Its own words, in the visitor's language: those of the app are not needed yet.

import { keptLang, type Lang } from '../lib/lang';
import { Logo } from './Logo';

const WORDS: Record<Lang, { text: string; label: string; enter: string; wrong: string }> = {
  en: { text: 'Enter your access code to see the cars.', label: 'Access code', enter: 'Enter', wrong: 'That code is not the right one.' },
  fr: { text: "Entrez votre code d'accès pour voir les voitures.", label: "Code d'accès", enter: 'Entrer', wrong: "Ce code n'est pas le bon." },
  ar: { text: 'أدخل رمز الدخول لرؤية السيارات.', label: 'رمز الدخول', enter: 'دخول', wrong: 'هذا الرمز غير صحيح.' },
};

export function KeyGate() {
  const lang = keptLang();
  const w = WORDS[lang];
  const wrong = new URLSearchParams(location.search).has('wrong');
  return (
    <main className="gate" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <form className="gate__card" method="get" action={`/${location.hash}`}>
        <h1 className="gate__brand">
          <Logo size={28} />
        </h1>
        <p className="gate__text">{w.text}</p>
        <div className="field">
          <label className="field__l" htmlFor="gate-key">
            {w.label}
          </label>
          <input
            id="gate-key"
            name="key"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            dir="ltr"
            autoFocus
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? 'gate-err' : undefined}
          />
          {wrong && (
            <p className="fielderr" id="gate-err" role="alert">
              {w.wrong}
            </p>
          )}
        </div>
        <button type="submit" className="btn btn--pri btn--block">
          {w.enter}
        </button>
      </form>
    </main>
  );
}
