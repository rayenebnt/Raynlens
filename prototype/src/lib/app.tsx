import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAR_BY_ID } from './data';
import { DEFAULT_FONT, isFontId, type FontId } from './fonts';
import { makeFmt, makeT, type Fmt, type Key, type Lang, type T, type Vars } from './i18n';

// ---------------------------------------------------------------- saved preferences (may be unavailable)

function load<V>(key: string, fallback: V): V {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as V) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or blocked storage: the prototype works without it */
  }
}

// ---------------------------------------------------------------- app state

interface Toast { id: number; text: string }

interface AppValue {
  lang: Lang;
  setLang(lang: Lang): void;
  t: T;
  f: Fmt;
  watched: ReadonlySet<string>;
  toggleWatch(id: string): void;
  font: FontId;
  setFont(id: FontId): void;
  toast: Toast | null;
  say(text: string): void;
  sayKey(key: Key, vars?: Vars): void;
  soon(): void;
}

const Ctx = createContext<AppValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (load<string>('raynlens.lang', 'en') === 'fr' ? 'fr' : 'en'));
  const [watched, setWatched] = useState<ReadonlySet<string>>(() => new Set(load<string[]>('raynlens.watch', [])));
  const [toast, setToast] = useState<Toast | null>(null);
  const [font, setFont] = useState<FontId>(() => {
    const saved = load<string>('raynlens.font', DEFAULT_FONT);
    return isFontId(saved) ? saved : DEFAULT_FONT;
  });
  const timer = useRef<number | undefined>(undefined);

  const t = useMemo(() => makeT(lang), [lang]);
  const f = useMemo(() => makeFmt(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = 'ltr';
    save('raynlens.lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.font = font;
    save('raynlens.font', font);
  }, [font]);

  const say = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const value = useMemo<AppValue>(
    () => ({
      lang,
      setLang: setLangState,
      t,
      f,
      watched,
      toggleWatch: (id) => {
        const next = new Set(watched);
        const adding = !next.has(id);
        if (adding) next.add(id);
        else next.delete(id);
        setWatched(next);
        save('raynlens.watch', [...next]);
        say(t(adding ? 'watch.added' : 'watch.removed'));
      },
      font,
      setFont,
      toast,
      say,
      sayKey: (key, vars) => say(t(key, vars)),
      soon: () => say(t('soon')),
    }),
    [lang, t, f, watched, font, toast, say],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

// ---------------------------------------------------------------- routes: #sale and #lot-1042

export type Route = { name: 'sale' } | { name: 'lot'; id: string } | { name: 'fonts' };

function parse(hash: string): Route {
  if (/^#?fonts$/.test(hash)) return { name: 'fonts' };
  const m = /^#?lot-(\d{4})$/.exec(hash);
  if (m && CAR_BY_ID.has(m[1])) return { name: 'lot', id: m[1] };
  return { name: 'sale' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const lotHref = (id: string) => `#lot-${id}`;
export const SALE_HREF = '#sale';
export const FONTS_HREF = '#fonts';

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
