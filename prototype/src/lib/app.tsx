import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CAR_BY_ID, figuresOut, maxBidOf, publish, SAMPLE_LOT, SAMPLE_WATCH, takeLots, type House } from './data';
import {
  AccountError,
  ACCOUNTS_ON,
  deleteAccount as deleteServerAccount,
  logOut as logOutServer,
  readAccount,
  setServerAccount,
  spendFreeCar,
  takePaid,
  useServerAccount,
  type ServerAccount,
  type Verified,
} from './account';
import { renewLive } from './live';
import { DEFAULT_ALERTS, parseRules, withMineOn, type AlertRule, type AlertsState, type Reminders } from './alerts';
import { hasCriteria, NO_CRITERIA, parseCriteria, type Criteria } from './criteria';
import { buyOf, gainOf, parseBuys, undoFrom, type Buys, type Resale, type StepKey } from './buys';
import { COMPARE_KEY, parseCompare, withCar } from './compare';
import { addWords, hasWords, isRtl, makeFmt, makeT, type Fmt, type Key, type Lang, type T, type Vars } from './i18n';
import { load, save } from './saved';
import { wayNow, wayOf, type Way } from './sales';
import { savedWatch, saveWatch, sayWatch } from './watch';
import { readWords } from './words';

export { load, save } from './saved';

// ---------------------------------------------------------------- the account
// Real when the server has accounts on (lib/account.ts): it says what the account has, and Stripe takes the payments.
// Otherwise simulated in the browser, as in the prototype: no server, no payment.

export type Plan = 'visitor' | 'free' | 'day' | 'week' | 'pro' | 'merchant';
export type Paid = Exclude<Plan, 'visitor' | 'free'>;
export type Billing = 'month' | 'year';
/** Where a plan was bought: by card on the site, or in the app through Apple or Google. */
export type Via = 'card' | 'apple' | 'google';
/** How the person logs in: a code sent by e-mail, or their Apple or Google account. */
export type Auth = 'email' | 'apple' | 'google';
export interface Account {
  plan: Plan;
  billing: Billing;
  /** Pro at the founding members' price. */
  founder: boolean;
  /** The car opened with the free analysis of the signup. */
  freeCar: string | null;
  via: Via;
  /** When the paid plan started: a pass runs from it, a subscription renews on its day. */
  since: number;
  /** Cancelled: the plan stays on until the end of the paid period. */
  ends: boolean;
  /** Merchant moving down to Pro at the end of the paid period. */
  toPro: boolean;
  /** The address given at signup, if any. */
  email: string;
  auth: Auth;
  /** Real accounts: when a pass ends, or a subscription renews (or stops, cancelled). */
  until?: number | null;
  /** Real accounts: a payment of the subscription failed, Stripe tries again. */
  late?: boolean;
  /** Real accounts: something was paid, Stripe's customer portal has the invoices. */
  portal?: boolean;
}
/** What a checkout sells. */
export interface Offer { plan: Paid; billing: Billing }
/** What a checkout also does once paid: turn on the alert on « Mes critères », asked for before Pro. */
export type Then = 'mine';

const VISITOR: Account = { plan: 'visitor', billing: 'month', founder: false, freeCar: null, via: 'card', since: 0, ends: false, toPro: false, email: '', auth: 'email' };
const DAY = 86_400_000;
const PLANS: Plan[] = ['visitor', 'free', 'day', 'week', 'pro', 'merchant'];
export const isPaid = (p: Plan): p is Paid => p !== 'visitor' && p !== 'free';
/** Alerts and price history come with Pro and Merchant only, not with the passes. */
export const isPro = (p: Plan) => p === 'pro' || p === 'merchant';

/** The plans of the prototype switch. */
export type DemoPlan = 'visitor' | 'free' | 'pro' | 'merchant';

/** Founding members: the first 50 Pro subscribers (the server says how many places are taken). */
export { FOUNDERS } from './account';

/** The account as the server gives it, in the shape the screens read. */
const fromServer = (s: ServerAccount): Account => ({
  plan: s.plan,
  billing: s.billing,
  founder: s.founder,
  freeCar: s.freeCar,
  via: 'card',
  since: s.since,
  ends: s.ends,
  toPro: false,
  email: s.email,
  auth: 'email',
  until: s.until,
  late: s.late,
  portal: s.portal,
});

/** Real accounts: the address last logged in with on this browser. Its purchases and criteria stay on the browser. */
const OWNER_KEY = 'raynlens.owner';

/** Back from Stripe's payment page: read once, before the app draws (the address loses its ?paid=). */
const PAID = ACCOUNTS_ON ? takePaid() : null;

/** A refusal of the server, in words (lib/i18n-pay.ts). */
export function accountErrKey(err: unknown): Key {
  const code = err instanceof AccountError ? err.code : 'network';
  if (code === 'email') return 'au.emailBad';
  if (code === 'wait') return 'rx.wait';
  if (code === 'mail') return 'rx.mail';
  if (code === 'wrong') return 'au.codeWrong';
  if (code === 'expired') return 'rx.codeExpired';
  if (code === 'tries') return 'rx.codeTries';
  if (code === 'code') return 'au.codeShort';
  if (code === 'spent') return 'rx.spent';
  if (code === 'car') return 'rx.carGone';
  if (code === 'subscribed') return 'rx.subscribed';
  if (code === 'no_customer') return 'rx.noCustomer';
  if (code === 'signed_out') return 'rx.signedOut';
  if (code === 'payment' || code === 'plan') return 'rx.payDown';
  return 'rx.net';
}

/** How long to wait, for 'rx.wait': 30 s · 12 min. */
export function waitVars(err: unknown, t: T): Vars {
  const ms = err instanceof AccountError && err.wait ? err.wait : 60_000;
  const s = Math.max(1, Math.ceil(ms / 1000));
  return { left: s < 60 ? t('rx.secs', { n: s }) : t('ac.mins', { n: Math.ceil(s / 60) }) };
}

/** The example analysis of the home page: open to everyone, so a visitor can read a whole analysis first. */
export { SAMPLE_LOT };

/** Shown when the account has no address: made with the prototype switch, or with Apple hiding the address. */
export const DEMO_EMAIL = 'you@example.com';
export const emailOf = (a: Account) => a.email || DEMO_EMAIL;

/** A saved account, checked field by field (the browser may hold an older shape). */
function parseAccount(a: Partial<Account>): Account {
  const plan = PLANS.includes(a.plan as Plan) ? (a.plan as Plan) : 'visitor';
  const freeCar = typeof a.freeCar === 'string' && CAR_BY_ID.has(a.freeCar) ? a.freeCar : null;
  return {
    plan,
    billing: a.billing === 'year' ? 'year' : 'month',
    founder: a.founder === true,
    freeCar,
    via: a.via === 'apple' || a.via === 'google' ? a.via : 'card',
    since: typeof a.since === 'number' ? a.since : Date.now(),
    ends: a.ends === true,
    toPro: a.toPro === true,
    email: typeof a.email === 'string' ? a.email.slice(0, 120) : '',
    auth: a.auth === 'apple' || a.auth === 'google' ? a.auth : 'email',
  };
}
const startAccount = () => parseAccount(load<Partial<Account>>('raynlens.account', {}));

/** The account last logged out of, on this browser: logging in brings it back. */
function startLast(): Account | null {
  const a = parseAccount(load<Partial<Account> | null>('raynlens.last', null) ?? {});
  return a.plan === 'visitor' ? null : a;
}

/** The dialogs any screen can open. */
export type Dialog =
  | null
  /** With an offer (real accounts): the checkout comes back once the account is there. */
  | { kind: 'signup'; car?: string; why?: 'criteria' | 'buy'; offer?: Offer; then?: Then }
  | { kind: 'login' }
  | { kind: 'checkout'; offer: Offer; then?: Then }
  | { kind: 'pro'; feature: ProFeature }
  | { kind: 'rule'; rule?: AlertRule }
  | { kind: 'mine' }
  /** « I won it »: the price and the result of a car won, or a purchase to change. */
  | { kind: 'won'; car: string }
  /** « I resold it »: the resale price, its day and the costs after the purchase, or a resale to change. */
  | { kind: 'sold'; car: string };
/** What a Pro upsell is about: alerts, or the alert on « Mes critères ». */
export type ProFeature = 'alerts' | 'mine';

// ---------------------------------------------------------------- the gain effects (the prototype compares them)

/** How the site marks a gain: not at all (the site before), or discreetly. */
export type Fx = 'off' | 'on';
export const FX_LEVELS: Fx[] = ['off', 'on'];
function startFx(): Fx {
  // The levels of an earlier version, sober and festive, are the discreet effects now.
  return load<string>('raynlens.fx', 'on') === 'off' ? 'off' : 'on';
}

/**
 * The cars the person won (« Mes achats »), saved with the account. Before them, the watchlist kept only the price of a
 * car won: its result is then taken as the end of its sale.
 */
const NO_BUYS: Buys = {};
function startBuys(): Buys {
  const saved = load<unknown>('raynlens.buys', null);
  if (saved) return parseBuys(saved);
  const wins = load<Record<string, unknown> | null>('raynlens.wins', null) ?? {};
  const old: Record<string, unknown> = {};
  for (const [id, price] of Object.entries(wins)) {
    const car = CAR_BY_ID.get(id);
    if (car && typeof price === 'number' && price > 0 && price < 100_000_000) old[id] = buyOf(car, price, car.endsAt);
  }
  return parseBuys(old);
}

function startAlerts(): AlertsState {
  const a = load<Partial<AlertsState>>('raynlens.alerts', {});
  return {
    rules: parseRules(a.rules) ?? DEFAULT_ALERTS.rules,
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
  /**
   * Creates the free account, then shows the first steps; with a car, opens its analysis with the free one; with a car
   * won (`won`), asks its price and result for « Mes achats ».
   */
  signUp(car?: string, email?: string, auth?: Auth, won?: string): void;
  /**
   * Logs in: back to the account last logged out of on this browser, or a new free account for a new address. With a
   * car won (`won`, from its « I won it »), asks its price and result next.
   */
  logIn(email: string, auth: Auth, won?: string): void;
  /** The address of the account last logged out of, to fill in the log-in form. */
  lastEmail: string;
  /**
   * Real accounts: the code was right, the account is open. Then what the person was doing: the free analysis on a car,
   * a car won to note (`won`), or the checkout of an offer.
   */
  signedIn(r: Verified, ask: { car?: string; won?: string; offer?: Offer; then?: Then }): void;
  /** Spends the free analysis on this car (asks to sign up first). */
  spendFree(id: string): void;
  buy(offer: Offer, via?: Via): void;
  /** The prototype switch: see the site as a visitor, a free account, Pro or Merchant. */
  viewAs(plan: DemoPlan): void;
  logOut(): void;
  /** Cancels the subscription at the end of the paid period, or takes the cancellation back. */
  setEnds(ends: boolean): void;
  /** Merchant: moves down to Pro at the end of the paid period, or keeps Merchant. */
  setToPro(on: boolean): void;
  deleteAccount(): void;
  dialog: Dialog;
  open(d: Dialog): void;
  alerts: AlertsState;
  saveRule(rule: AlertRule): void;
  deleteRule(id: string): void;
  toggleRule(id: string): void;
  /** The alert on « Mes critères » (Pro): made, or turned back on. Other plans see what Pro adds. */
  alertMine(): void;
  setReminders(r: Reminders): void;
  /** The bid alert of one car, from its analysis (Pro). */
  toggleCarAlert(id: string): void;
  /** When the alerts were last read: newer ones count as unread. */
  alertsSeen: number;
  markAlertsSeen(): void;
  /** The gain effects shown (prototype switch). */
  fx: Fx;
  setFx(fx: Fx): void;
  /** The cars won (« Mes achats »): none without an account. */
  buys: Buys;
  /** Records a car won at this price, its result at `at`; for a car already there, changes its price and result. */
  setBuy(id: string, price: number, at: number): void;
  /** Marks a step of a purchase done, now or at `at` (the day the person gives), or to do again (with the steps that wait for it). */
  markStep(id: string, step: StepKey, done: boolean, at?: number): void;
  /** Takes a car out of « Mes achats ». */
  dropBuy(id: string): void;
  /** Records the resale of a car bought, or takes it away (null). */
  setSold(id: string, sale: Resale | null): void;
  /** What the person looks for, saved with the account: the car lists open with it (none without an account). */
  criteria: Criteria;
  setCriteria(c: Criteria): void;
  /** The cars to compare (« Comparer »), three at most, in the order they were added; on this device, account or not. */
  compare: string[];
  /** Adds a car to the comparison; past three, the first added leaves (a message says which). */
  addCompare(id: string): void;
  dropCompare(id: string): void;
}

const Ctx = createContext<AppValue | null>(null);

/** `lang`: the language it opens in, whose texts are there: another tab may have chosen another one since. */
export function AppProvider({ lang: first, children }: { lang: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(first);
  const [watched, setWatched] = useState<ReadonlySet<string>>(
    () => {
      // Cars of an older sale are gone: a list left with none of its cars starts again from the sample.
      const saved = savedWatch() ?? SAMPLE_WATCH;
      const kept = saved.filter((id) => CAR_BY_ID.has(id));
      return new Set(kept.length || !saved.length ? kept : SAMPLE_WATCH);
    },
  );
  const [alerts, setAlertsState] = useState<AlertsState>(startAlerts);
  const [alertsSeen, setAlertsSeen] = useState(() => Date.now() - 2 * 3_600_000);
  const [toast, setToast] = useState<Toast | null>(null);
  const [simAccount, setAccountState] = useState<Account>(startAccount);
  const server = useServerAccount();
  const realAccount = useMemo(() => (server ? fromServer(server) : VISITOR), [server]);
  const account = ACCOUNTS_ON ? realAccount : simAccount;
  const [last, setLastState] = useState<Account | null>(startLast);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [fx, setFxState] = useState<Fx>(startFx);
  const [buys, setBuysState] = useState<Buys>(startBuys);
  const [criteria, setCriteriaState] = useState<Criteria>(() => parseCriteria(load<unknown>('raynlens.criteria', null)));
  const [compare, setCompareState] = useState<string[]>(() => parseCompare(load<unknown>(COMPARE_KEY, [])));
  const timer = useRef<number | undefined>(undefined);

  const setAccount = useCallback((a: Account) => {
    setAccountState(a);
    save('raynlens.account', a);
  }, []);
  const setLast = useCallback((a: Account | null) => {
    setLastState(a);
    save('raynlens.last', a);
  }, []);
  const setAlerts = useCallback((a: AlertsState) => {
    setAlertsState(a);
    save('raynlens.alerts', a);
    sayWatch();
  }, []);
  const keepCriteria = useCallback((c: Criteria) => {
    setCriteriaState(c);
    save('raynlens.criteria', c);
  }, []);
  const keepBuys = useCallback((b: Buys) => {
    setBuysState(b);
    save('raynlens.buys', b);
  }, []);
  const keepCompare = useCallback((ids: string[]) => {
    setCompareState(ids);
    save(COMPARE_KEY, ids);
  }, []);

  const t = useMemo(() => makeT(lang), [lang]);
  const f = useMemo(() => makeFmt(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
  }, [lang]);

  // The effects switch, for the styles: the green edges and the tints follow it.
  useEffect(() => {
    document.documentElement.dataset.fx = fx;
    save('raynlens.fx', fx);
  }, [fx]);

  const say = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // A language chosen for the first time: its texts are read (lib/words.ts), and the interface keeps its own until then. Kept as it
  // is chosen, not as the page opens: another tab may have chosen another one meanwhile.
  const chosen = useRef(lang);
  const setLang = useCallback(
    (next: Lang) => {
      chosen.current = next;
      const take = () => {
        setLangState(next);
        save('raynlens.lang', next);
      };
      if (hasWords(next)) return take();
      readWords(next).then(
        (words) => {
          addWords(next, words);
          if (chosen.current === next) take();
        },
        () => say(t('rx.net')),
      );
    },
    [say, t],
  );

  // Back from Stripe's payment page: the plan is on, or turns on as soon as Stripe's notice reaches the server.
  useEffect(() => {
    if (!PAID) return;
    const done = (plan: Plan) => {
      const word = t(`plan.${plan}`);
      if (PAID.then === 'mine' && isPro(plan)) {
        setAlerts(withMineOn(alerts));
        return say(t('rx.paidMine', { plan: word }));
      }
      say(t('rx.paid', { plan: word }));
    };
    if (PAID.plan !== 'wait') return done(PAID.plan as Plan);
    say(t('rx.payWait'));
    let stop = false;
    let tries = 0;
    let wait: number | undefined;
    const poll = async () => {
      const r = await readAccount().catch(() => null);
      if (stop) return;
      if (r?.account && isPaid(r.account.plan)) {
        renewLive();
        return done(r.account.plan);
      }
      if (++tries < 20) wait = window.setTimeout(() => void poll(), 2_000);
      else say(t('rx.payLate'));
    };
    wait = window.setTimeout(() => void poll(), 1_500);
    return () => {
      stop = true;
      window.clearTimeout(wait);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<AppValue>(() => {
    const signUp = (car?: string, email?: string, auth: Auth = 'email', won?: string) => {
      if (account.plan === 'visitor') {
        keepCriteria(NO_CRITERIA);
        keepBuys(NO_BUYS);
      }
      setAccount({
        ...(account.plan === 'visitor' ? { ...VISITOR, since: Date.now() } : account),
        plan: account.plan === 'visitor' ? 'free' : account.plan,
        freeCar: car ?? (account.plan === 'visitor' ? null : account.freeCar),
        email: email?.trim().slice(0, 120) || (account.plan === 'visitor' ? '' : account.email),
        auth,
      });
      // A car won: its price and result next, on its page.
      if (won && CAR_BY_ID.has(won)) {
        setDialog({ kind: 'won', car: won });
        return say(t('by.welcome'));
      }
      setDialog(null);
      const name = car ? CAR_BY_ID.get(car)?.name : undefined;
      if (name) return say(t('acc.welcomeCar', { name }));
      // No car chosen yet: the first steps help pick the free analysis and the messages.
      window.location.hash = WELCOME_HREF;
      say(t('acc.welcome'));
    };
    /** Real accounts: the free analysis on a car, whose figures the server then sends. */
    const spendReal = async (id: string, created: boolean) => {
      try {
        const { account: a, lot } = await spendFreeCar(id);
        takeLots([lot], []);
        publish();
        setServerAccount(a);
        const name = CAR_BY_ID.get(id)?.name ?? '';
        say(t(created ? 'acc.welcomeCar' : 'acc.freeUsed', { name }));
      } catch (err) {
        say(t(accountErrKey(err)));
      }
    };
    return {
      lang,
      setLang,
      t,
      f,
      watched,
      toggleWatch: (id) => {
        const next = new Set(watched);
        const adding = !next.has(id);
        if (adding) next.add(id);
        else next.delete(id);
        setWatched(next);
        saveWatch(next);
        say(t(adding ? 'watch.added' : 'watch.removed'));
      },
      toast,
      say,
      sayKey: (key, vars) => say(t(key, vars)),
      soon: () => say(t('soon')),
      account,
      // A car the server sent without its figures stays closed until they come (after a payment, the lots read again).
      canSee: (id) => {
        const car = CAR_BY_ID.get(id);
        return (isPaid(account.plan) || account.freeCar === id || id === SAMPLE_LOT) && !(car && figuresOut(car));
      },
      signUp,
      logIn: (email, auth, won) => {
        const typed = email.trim().toLowerCase();
        // A car won: once logged in, its price and result, as after a sign-up.
        const then: Dialog = won && CAR_BY_ID.has(won) ? { kind: 'won', car: won } : null;
        // The same account comes back when the address matches, or with Apple or Google (they say who you are).
        if (last && (auth !== 'email' || !typed || typed === emailOf(last).toLowerCase())) {
          setAccount({ ...last, auth });
          setLast(null);
          setDialog(then);
          return say(t('au.back'));
        }
        // A new address: the code proved it is theirs, so the free account is made at once.
        signUp(undefined, email, auth, won);
        if (!then) say(t('au.newAcc'));
      },
      lastEmail: ACCOUNTS_ON ? load<string>(OWNER_KEY, '') : last ? emailOf(last) : '',
      signedIn: (r, ask) => {
        // Another person on this browser: the purchases and criteria kept here are not theirs.
        if (load<string>(OWNER_KEY, '') !== r.account.email) {
          keepCriteria(NO_CRITERIA);
          keepBuys(NO_BUYS);
          save(OWNER_KEY, r.account.email);
        }
        renewLive();
        if (ask.won && CAR_BY_ID.has(ask.won)) {
          setDialog({ kind: 'won', car: ask.won });
          return say(t('by.welcome'));
        }
        if (ask.offer) {
          setDialog({ kind: 'checkout', offer: ask.offer, then: ask.then });
          return say(t(r.created ? 'acc.welcome' : 'au.back'));
        }
        setDialog(null);
        if (ask.car && r.account.plan === 'free' && !r.account.freeCar) return void spendReal(ask.car, r.created);
        if (!r.created) return say(t('au.back'));
        // No car chosen yet: the first steps help pick the free analysis and the messages.
        window.location.hash = WELCOME_HREF;
        say(t('acc.welcome'));
      },
      spendFree: (id) => {
        if (account.plan === 'visitor') return setDialog({ kind: 'signup', car: id });
        if (account.freeCar || isPaid(account.plan)) return;
        if (ACCOUNTS_ON) return void spendReal(id, false);
        setAccount({ ...account, freeCar: id });
        say(t('acc.freeUsed', { name: CAR_BY_ID.get(id)?.name ?? '' }));
      },
      buy: (offer, via = 'card') => {
        const then = dialog?.kind === 'checkout' ? dialog.then : undefined;
        setAccount({
          ...account,
          plan: offer.plan,
          billing: offer.billing,
          founder: offer.plan === 'pro' && offer.billing === 'month',
          via,
          since: Date.now(),
          ends: false,
          toPro: false,
        });
        setDialog(null);
        if (then === 'mine' && isPro(offer.plan)) {
          setAlerts(withMineOn(alerts));
          return say(t('mine.alertPro', { plan: t(`plan.${offer.plan}`) }));
        }
        say(t('pay.done', { plan: t(`plan.${offer.plan}`) }));
      },
      viewAs: (plan) => {
        // Seeing the site as a visitor is logging out: logging in brings the account back.
        if (plan === 'visitor' && account.plan !== 'visitor') setLast(account);
        // Paid plans start a few months back, so the account shows past invoices and a coming renewal.
        const since = Date.now() - (plan === 'merchant' ? 71 : 112) * DAY;
        const base = { ...VISITOR, email: account.email, auth: account.auth, since };
        if (plan === 'pro') setAccount({ ...base, plan, founder: true, freeCar: account.freeCar });
        else if (plan === 'merchant') setAccount({ ...base, plan });
        else setAccount({ ...base, plan });
        say(t('demo.now', { who: t(`demo.${plan}`) }));
      },
      logOut: () => {
        if (ACCOUNTS_ON) {
          return void logOutServer().then(
            () => {
              renewLive();
              setDialog(null);
              say(t('acc.loggedOut'));
            },
            (err: unknown) => say(t(accountErrKey(err))),
          );
        }
        setLast(account);
        setAccount(VISITOR);
        setDialog(null);
        say(t('acc.loggedOut'));
      },
      setEnds: (ends) => setAccount({ ...account, ends, toPro: false }),
      setToPro: (on) => setAccount({ ...account, toPro: on, ends: false }),
      deleteAccount: () => {
        if (ACCOUNTS_ON) {
          return void deleteServerAccount().then(
            () => {
              keepCriteria(NO_CRITERIA);
              keepBuys(NO_BUYS);
              save(OWNER_KEY, '');
              renewLive();
              setDialog(null);
              say(t('rx.deleted'));
            },
            (err: unknown) => say(t(err instanceof AccountError && err.code === 'subscribed' ? 'rx.deleteSub' : accountErrKey(err))),
          );
        }
        keepCriteria(NO_CRITERIA);
        keepBuys(NO_BUYS);
        setLast(null);
        setAccount(VISITOR);
        setDialog(null);
        say(t('ac.deleted'));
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
      alertMine: () => {
        if (!isPro(account.plan)) return setDialog({ kind: 'pro', feature: 'mine' });
        setAlerts(withMineOn(alerts));
        setDialog(null);
        say(t('mine.alertOn'));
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
          saveWatch(next);
        }
        const max = car ? maxBidOf(car) : null;
        if (on) say(t('al.carOff'));
        else if (car && max !== null && car.bid < max) say(t('act.alertSet', { aed: f.aed(max) }));
        else say(t('act.alertEndSet'));
      },
      alertsSeen,
      markAlertsSeen: () => setAlertsSeen(Date.now()),
      fx,
      setFx: (level) => {
        setFxState(level);
        say(t('fx.now', { level: t(`fx.${level}`) }));
      },
      buys: account.plan === 'visitor' ? NO_BUYS : buys,
      setBuy: (id, price, at) => {
        const car = CAR_BY_ID.get(id);
        const old = buys[id];
        // A car that left the data keeps its fees: they cannot be worked out again. Its resale stays.
        if (car) keepBuys({ ...buys, [id]: { ...buyOf(car, price, at, old?.done), ...(old?.sold ? { sold: old.sold } : {}) } });
        else if (old) keepBuys({ ...buys, [id]: { ...old, price: Math.round(price), at } });
      },
      markStep: (id, step, done, at) => {
        const b = buys[id];
        if (!b) return;
        const next = { ...b.done };
        if (done) next[step] = at ?? Date.now();
        else for (const k of undoFrom(b.car.house, step)) delete next[k];
        keepBuys({ ...buys, [id]: { ...b, done: next } });
        say(t(!done ? 'by.undone' : at === undefined ? 'by.marked' : 'by.dated'));
      },
      dropBuy: (id) => {
        const next = { ...buys };
        delete next[id];
        keepBuys(next);
        say(t('by.dropped'));
      },
      setSold: (id, sale) => {
        const b = buys[id];
        if (!b) return;
        const next = { ...b };
        if (sale) next.sold = sale;
        else delete next.sold;
        keepBuys({ ...buys, [id]: next });
        if (!sale) return say(t('rs.cleared'));
        if (b.sold) return say(t('rs.changed'));
        const gain = gainOf(next)!;
        say(t(gain >= 0 ? 'rs.savedGain' : 'rs.savedLoss', { aed: f.aed(Math.abs(gain)) }));
      },
      criteria: account.plan === 'visitor' ? NO_CRITERIA : criteria,
      setCriteria: (c) => {
        keepCriteria(c);
        setDialog(null);
        say(t(hasCriteria(c) ? 'mine.saved' : 'mine.cleared'));
      },
      compare,
      addCompare: (id) => {
        if (compare.includes(id) || !CAR_BY_ID.has(id)) return;
        const { ids, out } = withCar(compare, id);
        keepCompare(ids);
        const name = out ? CAR_BY_ID.get(out)?.name : undefined;
        say(name ? t('cmp.full', { name }) : t('cmp.added'));
      },
      dropCompare: (id) => keepCompare(compare.filter((x) => x !== id)),
    };
  }, [lang, setLang, t, f, watched, toast, say, account, setAccount, last, setLast, dialog, alerts, setAlerts, alertsSeen, fx, buys, keepBuys, criteria, keepCriteria, compare, keepCompare]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

// ---------------------------------------------------------------- routes
// #home, #calendar (#calendar-hall, #calendar-online: one of its two parts; #calendar-cp: one house's sales),
// #sale, #sale-2026-12-18 (the cars closing that day), #sale-mh-2026-12-18 (one house's cars that day),
// #lot-588657 (Emirates Auction), #lot-mh-4327 (Marhaba), #lot-aw-111559 (Al Wataneya), #lot-aq-204100 (Al Qaryah),
// #lot-pl-41012345678 (PLC Auction), #lot-cp-12345678 (Copart), #lot-gc-7100001 (Gulf Cars Auction), #pricing, #watchlist, #alerts,
// #account, #merchant, #method, #welcome, #extension, #guide (#guide-mh: open on one house's rules), #bought (the
// watchlist's « Achetées »: the cars won), #compare (the cars side by side),
// #messages, and #messages-wa or #messages-invite to open one channel or one email.
// Older addresses with a layout letter (#sale-c, #lot-1042-a) still open.

export type Route =
  | { name: 'home' }
  /** The sales in a hall, or those online; of one house alone. */
  | { name: 'calendar'; way: Way; house?: House }
  | { name: 'sale'; day?: string; house?: House }
  | { name: 'pricing' }
  /** The cars followed, or (tab 'bought') the cars won. */
  | { name: 'watchlist'; tab?: 'bought' }
  | { name: 'alerts' }
  | { name: 'account' }
  | { name: 'merchant' }
  | { name: 'method' }
  | { name: 'welcome' }
  | { name: 'extension' }
  | { name: 'phone' }
  | { name: 'guide'; house?: House }
  | { name: 'messages'; msg?: string }
  | { name: 'compare' }
  | { name: 'lot'; id: string };

function parse(hash: string): Route {
  const lot = /^#?lot-((?:mh-|aw-|aq-|pl-|cp-|gc-)?\d+)(?:-[a-d])?$/.exec(hash);
  if (lot && CAR_BY_ID.has(lot[1])) return { name: 'lot', id: lot[1] };
  if (/^#?sale(?:-[a-d])?$/.test(hash)) return { name: 'sale' };
  const day = /^#?sale-(?:(ea|mh|aw|aq|pl|cp|gc)-)?(\d{4}-\d{2}-\d{2})$/.exec(hash);
  if (day) return { name: 'sale', day: day[2], house: day[1] as House | undefined };
  const sales = /^#calendar(?:-(hall|online)|-(ea|mh|aw|aq|pl|cp|gc))?$/.exec(hash);
  if (sales) {
    const house = sales[2] as House | undefined;
    return { name: 'calendar', way: house ? wayOf({ house }) : ((sales[1] as Way | undefined) ?? wayNow(Date.now())), house };
  }
  if (hash === '#pricing') return { name: 'pricing' };
  if (hash === '#watchlist') return { name: 'watchlist' };
  if (hash === '#bought') return { name: 'watchlist', tab: 'bought' };
  if (hash === '#alerts') return { name: 'alerts' };
  if (hash === '#account') return { name: 'account' };
  if (hash === '#merchant') return { name: 'merchant' };
  if (hash === '#method') return { name: 'method' };
  if (hash === '#welcome') return { name: 'welcome' };
  if (hash === '#extension') return { name: 'extension' };
  if (hash === PHONE_HREF) return { name: 'phone' };
  if (hash === COMPARE_HREF) return { name: 'compare' };
  const guide = /^#guide(?:-(ea|mh|aw|aq|pl|cp|gc))?$/.exec(hash);
  if (guide) return { name: 'guide', house: guide[1] as House | undefined };
  const msg = /^#messages(?:-([a-z]+))?$/.exec(hash);
  if (msg) return { name: 'messages', msg: msg[1] };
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
/** The sales page, open on the sales in a hall, on those online, or on those of one house. */
export const calendarHref = (of: Way | House) => `${CALENDAR_HREF}-${of}`;
export const SALE_HREF = '#sale';
/** The sale list, with the cars closing on one day (yyyy-mm-dd in Dubai), of one house or of all. */
export const saleDayHref = (day: string, house?: House) => (house ? `#sale-${house}-${day}` : `#sale-${day}`);
export const PRICING_HREF = '#pricing';
export const WATCHLIST_HREF = '#watchlist';
/** « Mes achats »: the cars won, with their deadlines. */
export const BOUGHT_HREF = '#bought';
export const ALERTS_HREF = '#alerts';
export const ACCOUNT_HREF = '#account';
export const MERCHANT_HREF = '#merchant';
export const METHOD_HREF = '#method';
export const WELCOME_HREF = '#welcome';
export const EXTENSION_HREF = '#extension';
/** « Raynlens on iPhone », for the team: the address it types on the phone. */
export const PHONE_HREF = '#iphone';
export const GUIDE_HREF = '#guide';
/** The beginner's guide, open on one house's rules. */
export const guideHref = (house?: House) => (house ? `#guide-${house}` : GUIDE_HREF);
export const MESSAGES_HREF = '#messages';
/** « Comparer des voitures »: the cars chosen, side by side. */
export const COMPARE_HREF = '#compare';
export const messageHref = (id: string) => `#messages-${id}`;

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
