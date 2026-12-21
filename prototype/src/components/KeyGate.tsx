// Where the site asks for its server's access code, before the data come (main.tsx). The form goes to the server
// (/?key=…), which keeps a right code in a cookie and comes back to the site, or comes back with ?wrong=1. Its own words,
// in the visitor's language: the app's dictionaries come with the data.

type Lang = 'en' | 'fr' | 'ar';

const WORDS: Record<Lang, { text: string; label: string; enter: string; wrong: string }> = {
  en: { text: 'Enter your access code to see the cars.', label: 'Access code', enter: 'Enter', wrong: 'That code is not the right one.' },
  fr: { text: "Entrez votre code d'accès pour voir les voitures.", label: "Code d'accès", enter: 'Entrer', wrong: "Ce code n'est pas le bon." },
  ar: { text: 'أدخل رمز الدخول لرؤية السيارات.', label: 'رمز الدخول', enter: 'دخول', wrong: 'هذا الرمز غير صحيح.' },
};

/** The language the visitor chose on the site before, else English, as the site itself (lib/app.tsx). */
function langOf(): Lang {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem('raynlens.lang') ?? 'null');
    if (kept === 'en' || kept === 'fr' || kept === 'ar') return kept;
  } catch {
    // Nothing kept: English.
  }
  return 'en';
}

export function KeyGate() {
  const lang = langOf();
  const w = WORDS[lang];
  const wrong = new URLSearchParams(location.search).has('wrong');
  return (
    <main className="gate" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <form className="gate__card" method="get" action="/">
        <h1 className="gate__brand">Raynlens</h1>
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
