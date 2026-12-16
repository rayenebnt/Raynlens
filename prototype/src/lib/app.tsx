import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAR_BY_ID } from './data';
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

// ---------------------------------------------------------------- layout proposals (A to D) for screens 3 and 4

export type V = 'a' | 'b' | 'c' | 'd';
export const VS: V[] = ['a', 'b', 'c', 'd'];
export type Screen = 'list' | 'lot';
type Vs = Record<Screen, V>;

const isV = (x: unknown): x is V => typeof x === 'string' && (VS as string[]).includes(x);

function startVs(): Vs {
  const saved = load<Partial<Vs>>('raynlens.v', {});
  const out: Vs = { list: isV(saved.list) ? saved.list : 'a', lot: isV(saved.lot) ? saved.lot : 'a' };
  const r = parse(window.location.hash);
  if (r.v) out[r.name === 'lot' ? 'lot' : 'list'] = r.v;
  return out;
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
  toast: Toast | null;
  say(text: string): void;
  sayKey(key: Key, vars?: Vars): void;
  soon(): void;
  /** The proposal shown for each screen. */
  vs: Vs;
  setV(screen: Screen, v: V): void;
}

const Ctx = createContext<AppValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (load<string>('raynlens.lang', 'en') === 'fr' ? 'fr' : 'en'));
  const [watched, setWatched] = useState<ReadonlySet<string>>(() => new Set(load<string[]>('raynlens.watch', [])));
  const [toast, setToast] = useState<Toast | null>(null);
  const [vs, setVs] = useState<Vs>(startVs);
  const timer = useRef<number | undefined>(undefined);

  const setV = useCallback((screen: Screen, v: V) => {
    setVs((old) => {
      if (old[screen] === v) return old;
      const next = { ...old, [screen]: v };
      save('raynlens.v', next);
      return next;
    });
  }, []);

  const t = useMemo(() => makeT(lang), [lang]);
  const f = useMemo(() => makeFmt(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = 'ltr';
    save('raynlens.lang', lang);
  }, [lang]);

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
      toast,
      say,
      sayKey: (key, vars) => say(t(key, vars)),
      soon: () => say(t('soon')),
      vs,
      setV,
    }),
    [lang, t, f, watched, toast, say, vs, setV],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

// ---------------------------------------------------------------- routes: #sale and #lot-1042
// A letter at the end picks a layout proposal: #sale-b, #lot-1042-c.

export type Route = { name: 'sale'; v?: V } | { name: 'lot'; id: string; v?: V };

function parse(hash: string): Route {
  const lot = /^#?lot-(\d{4})(?:-([abcd]))?$/.exec(hash);
  if (lot && CAR_BY_ID.has(lot[1])) return { name: 'lot', id: lot[1], v: lot[2] as V | undefined };
  const sale = /^#?sale-([abcd])$/.exec(hash);
  return { name: 'sale', v: sale?.[1] as V | undefined };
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
/** The address of a screen with its proposal letter, to share or reload it as shown. */
export const hrefWith = (route: Route, v: V) => (route.name === 'lot' ? `#lot-${route.id}-${v}` : `#sale-${v}`);

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
