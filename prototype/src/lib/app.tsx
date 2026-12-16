import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAR_BY_ID } from './data';
import { DEFAULT_ALERTS, type AlertRule, type AlertsState, type Reminders } from './alerts';
import { isRtl, LANGS, makeFmt, makeT, type Fmt, type Key, type Lang, type T, type Vars } from './i18n';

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

// ---------------------------------------------------------------- the account (simulated: no server, no payment)

export type Plan = 'visitor' | 'free' | 'day' | 'week' | 'pro' | 'merchant';
export type Paid = Exclude<Plan, 'visitor' | 'free'>;
export type Billing = 'month' | 'year';
export interface Account {
  plan: Plan;
  billing: Billing;
  /** Pro at the founding members' price. */
  founder: boolean;
  /** The car opened with the free analysis of the signup. */
  freeCar: string | null;
}
/** What a checkout sells. */
export interface Offer { plan: Paid; billing: Billing }

const VISITOR: Account = { plan: 'visitor', billing: 'month', founder: false, freeCar: null };
const PLANS: Plan[] = ['visitor', 'free', 'day', 'week', 'pro', 'merchant'];
export const isPaid = (p: Plan): p is Paid => p !== 'visitor' && p !== 'free';
/** Alerts and price history come with Pro and Merchant only, not with the passes. */
export const isPro = (p: Plan) => p === 'pro' || p === 'merchant';

/** Founding members: the first 50 Pro subscribers. Sample figure for the prototype. */
export const FOUNDERS = { max: 50, taken: 13 };

/** The example analysis of the home page: open to everyone, so a visitor can read a whole analysis first. */
export const SAMPLE_LOT = '1042';

function startAccount(): Account {
  const a = load<Partial<Account>>('raynlens.account', {});
  const plan = PLANS.includes(a.plan as Plan) ? (a.plan as Plan) : 'visitor';
  const freeCar = typeof a.freeCar === 'string' && CAR_BY_ID.has(a.freeCar) ? a.freeCar : null;
  return { plan, billing: a.billing === 'year' ? 'year' : 'month', founder: a.founder === true, freeCar };
}

/** The dialogs any screen can open. */
export type Dialog =
  | null
  | { kind: 'signup'; car?: string }
  | { kind: 'checkout'; offer: Offer }
  | { kind: 'account' }
  | { kind: 'pro'; feature: ProFeature }
  | { kind: 'rule'; rule?: AlertRule };
/** What a Pro upsell is about. */
export type ProFeature = 'alerts' | 'history';

/** A first visit starts with a few followed cars, so the watchlist shows what it does. */
const SAMPLE_WATCH = ['1008', '1042', '0928', '1107', '1189'];

function startAlerts(): AlertsState {
  const a = load<Partial<AlertsState>>('raynlens.alerts', {});
  return {
    rules: Array.isArray(a.rules) ? a.rules : DEFAULT_ALERTS.rules,
    reminders: { ...DEFAULT_ALERTS.reminders, ...(a.reminders ?? {}) },
    cars: Array.isArray(a.cars) ? a.cars.filter((id) => CAR_BY_ID.has(id)) : DEFAULT_ALERTS.cars,
  };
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
  account: Account;
  /** Whether the full analysis of this car is open: a paid plan, the car of the free analysis, or the example. */
  canSee(id: string): boolean;
  /** Creates the free account; with a car, opens its analysis with the free one. */
  signUp(car?: string): void;
  /** Spends the free analysis on this car (asks to sign up first). */
  spendFree(id: string): void;
  buy(offer: Offer): void;
  /** The prototype switch: see the site as a visitor, a free account or a paid plan. */
  viewAs(plan: 'visitor' | 'free' | 'pro'): void;
  logOut(): void;
  dialog: Dialog;
  open(d: Dialog): void;
  alerts: AlertsState;
  saveRule(rule: AlertRule): void;
  deleteRule(id: string): void;
  toggleRule(id: string): void;
  setReminders(r: Reminders): void;
  /** The bid alert of one car, from its analysis (Pro). */
  toggleCarAlert(id: string): void;
  /** When the alerts were last read: newer ones count as unread. */
  alertsSeen: number;
  markAlertsSeen(): void;
}

const Ctx = createContext<AppValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const l = load<string>('raynlens.lang', 'en');
    return LANGS.includes(l as Lang) ? (l as Lang) : 'en';
  });
  const [watched, setWatched] = useState<ReadonlySet<string>>(
    () => new Set(load<string[]>('raynlens.watch', SAMPLE_WATCH).filter((id) => CAR_BY_ID.has(id))),
  );
  const [alerts, setAlertsState] = useState<AlertsState>(startAlerts);
  const [alertsSeen, setAlertsSeen] = useState(() => Date.now() - 2 * 3_600_000);
  const [toast, setToast] = useState<Toast | null>(null);
  const [account, setAccountState] = useState<Account>(startAccount);
  const [dialog, setDialog] = useState<Dialog>(null);
  const timer = useRef<number | undefined>(undefined);

  const setAccount = useCallback((a: Account) => {
    setAccountState(a);
    save('raynlens.account', a);
  }, []);
  const setAlerts = useCallback((a: AlertsState) => {
    setAlertsState(a);
    save('raynlens.alerts', a);
  }, []);

  const t = useMemo(() => makeT(lang), [lang]);
  const f = useMemo(() => makeFmt(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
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
      account,
      canSee: (id) => isPaid(account.plan) || account.freeCar === id || id === SAMPLE_LOT,
      signUp: (car) => {
        const next: Account = { ...account, plan: account.plan === 'visitor' ? 'free' : account.plan, freeCar: car ?? account.freeCar };
        setAccount(next);
        setDialog(null);
        const name = car ? CAR_BY_ID.get(car)?.name : undefined;
        say(name ? t('acc.welcomeCar', { name }) : t('acc.welcome'));
      },
      spendFree: (id) => {
        if (account.plan === 'visitor') return setDialog({ kind: 'signup', car: id });
        if (account.freeCar || isPaid(account.plan)) return;
        setAccount({ ...account, freeCar: id });
        say(t('acc.freeUsed', { name: CAR_BY_ID.get(id)?.name ?? '' }));
      },
      buy: (offer) => {
        setAccount({ ...account, plan: offer.plan, billing: offer.billing, founder: offer.plan === 'pro' && offer.billing === 'month' });
        setDialog(null);
        say(t('pay.done', { plan: t(`plan.${offer.plan}`) }));
      },
      viewAs: (plan) => {
        setAccount(plan === 'pro' ? { plan, billing: 'month', founder: true, freeCar: account.freeCar } : { ...VISITOR, plan });
        say(t('demo.now', { who: t(`demo.${plan}`) }));
      },
      logOut: () => {
        setAccount(VISITOR);
        setDialog(null);
        say(t('acc.loggedOut'));
      },
      dialog,
      open: setDialog,
      alerts,
      saveRule: (rule) => {
        const exists = alerts.rules.some((r) => r.id === rule.id);
        setAlerts({ ...alerts, rules: exists ? alerts.rules.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...alerts.rules] });
        setDialog(null);
        say(t(exists ? 'al.saved' : 'al.created'));
      },
      deleteRule: (id) => {
        setAlerts({ ...alerts, rules: alerts.rules.filter((r) => r.id !== id) });
        say(t('al.deleted'));
      },
      toggleRule: (id) => {
        const rule = alerts.rules.find((r) => r.id === id);
        if (!rule) return;
        setAlerts({ ...alerts, rules: alerts.rules.map((r) => (r.id === id ? { ...r, on: !r.on } : r)) });
        say(t(rule.on ? 'al.paused' : 'al.resumed'));
      },
      setReminders: (r) => setAlerts({ ...alerts, reminders: r }),
      toggleCarAlert: (id) => {
        if (!isPro(account.plan)) return setDialog({ kind: 'pro', feature: 'alerts' });
        const car = CAR_BY_ID.get(id);
        const on = alerts.cars.includes(id);
        setAlerts({ ...alerts, cars: on ? alerts.cars.filter((c) => c !== id) : [...alerts.cars, id] });
        if (!on && !watched.has(id)) {
          const next = new Set(watched).add(id);
          setWatched(next);
          save('raynlens.watch', [...next]);
        }
        if (on) say(t('al.carOff'));
        else if (car && car.bid >= car.maxBid) say(t('act.alertEndSet'));
        else say(t('act.alertSet', { aed: car ? f.aed(car.maxBid) : '' }));
      },
      alertsSeen,
      markAlertsSeen: () => setAlertsSeen(Date.now()),
    }),
    [lang, t, f, watched, toast, say, account, setAccount, dialog, alerts, setAlerts, alertsSeen],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

// ---------------------------------------------------------------- routes
// #home, #calendar, #sale, #lot-1042, #pricing, #watchlist, #alerts. Older addresses with a layout letter (#sale-c, #lot-1042-a) still open.

export type Route =
  | { name: 'home' }
  | { name: 'calendar' }
  | { name: 'sale' }
  | { name: 'pricing' }
  | { name: 'watchlist' }
  | { name: 'alerts' }
  | { name: 'lot'; id: string };

function parse(hash: string): Route {
  const lot = /^#?lot-(\d{4})(?:-[a-d])?$/.exec(hash);
  if (lot && CAR_BY_ID.has(lot[1])) return { name: 'lot', id: lot[1] };
  if (/^#?sale(?:-[a-d])?$/.test(hash)) return { name: 'sale' };
  if (hash === '#calendar') return { name: 'calendar' };
  if (hash === '#pricing') return { name: 'pricing' };
  if (hash === '#watchlist') return { name: 'watchlist' };
  if (hash === '#alerts') return { name: 'alerts' };
  return { name: 'home' };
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
export const HOME_HREF = '#home';
export const CALENDAR_HREF = '#calendar';
export const SALE_HREF = '#sale';
export const PRICING_HREF = '#pricing';
export const WATCHLIST_HREF = '#watchlist';
export const ALERTS_HREF = '#alerts';

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
