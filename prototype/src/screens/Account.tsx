import { useState } from 'react';
import { CAR_BY_ID } from '../lib/data';
import { ACCOUNTS_ON, goPortal } from '../lib/account';
import {
  accountErrKey,
  ALERTS_HREF,
  cx,
  emailOf,
  EXTENSION_HREF,
  isPaid,
  isPro,
  load,
  lotHref,
  MERCHANT_HREF,
  PRICING_HREF,
  save,
  useApp,
  type Account,
  type Billing,
  type Paid,
} from '../lib/app';
import { hasCriteria } from '../lib/criteria';
import { LANGS, type T } from '../lib/i18n';
import { loadSaleNews, NEWS_CHANNELS, saveSaleNews } from '../lib/news';
import { foundersLeft, paymentsOf, periodEnd, planPrice, PRICE, priceOf } from '../lib/plans';
import { useEvery } from '../lib/time';
import { Icon, LANG_NAME } from '../components/bits';
import { Sheet } from '../components/chrome';
import { useHold } from '../components/motion';
import { useExtension } from './Extension';
import { countMine, MineAlert, MineSummary } from './list/Mine';

// The account: the plan and its renewal, the invoices, the preferences.
// A subscription bought in the app is managed by Apple or Google: the page says so and shows the way,
// it does not change it.
// With real accounts (lib/account.ts), Stripe's customer portal holds the invoices, the card, the change of plan and the
// cancellation: the page leads there.

/** Stripe's customer portal: the browser goes there; a refusal shows as a message. */
function usePortal(): { busy: boolean; go(): void } {
  const { t, say } = useApp();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    go: () => {
      if (busy) return;
      setBusy(true);
      goPortal().catch((err: unknown) => {
        setBusy(false);
        say(t(accountErrKey(err)));
      });
    },
  };
}

/** Pro · Monthly, Merchant, 24-hour pass… */
export function planName(a: Account, t: T): string {
  if (a.plan === 'pro') return `${t('plan.pro')} · ${t(a.billing === 'year' ? 'pl.yearly' : 'pl.monthly')}`;
  return t(`plan.${a.plan}`);
}

/** 23 hours · 6 days · 40 min */
function leftOf(ms: number, t: T): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  if (min < 60) return t('ac.mins', { n: min });
  if (min < 48 * 60) return t('ac.hours', { n: Math.floor(min / 60) });
  return t('ac.days', { n: Math.floor(min / (24 * 60)) });
}

export function AccountPage() {
  const { t, account } = useApp();
  const visitor = account.plan === 'visitor';
  return (
    <main id="main" className="acp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <h1 id="page-title" tabIndex={-1}>
              {t('acc.sheet')}
            </h1>
            <p className="cal__lead">{visitor ? t('ac.leadOut') : emailOf(account)}</p>
          </div>
        </div>
      </section>
      {visitor ? <SignedOut /> : <AccountBody />}
    </main>
  );
}

function SignedOut() {
  const { t, open } = useApp();
  return (
    <div className="wrap albody albody--lock">
      <section className="prolock" aria-labelledby="ac-out">
        <span className="prolock__ic" aria-hidden="true">
          <Icon name="user" size={22} />
        </span>
        <div className="prolock__body">
          <h2 className="prolock__t" id="ac-out">
            {t('ac.outT')}
          </h2>
          <p className="prolock__d">{t('ac.outD')}</p>
          <div className="prolock__acts">
            <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'signup' })}>
              {t('nav.signup')}
            </button>
            <button type="button" className="btn btn--line" onClick={() => open({ kind: 'login' })}>
              {t('nav.login')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function AccountBody() {
  const { account } = useApp();
  const now = useEvery(60_000);
  return (
    <div className="wrap albody acbody">
      <div className="almain">
        <PlanCard now={now} />
        <MineCard />
        {ACCOUNTS_ON ? account.portal && <InvoicesReal /> : isPaid(account.plan) && <Invoices now={now} />}
      </div>
      <aside className="alside">
        <Prefs />
        <ExtCard />
        <AccountCard />
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- « Mes critères »

/** What the person looks for: the car lists open with it. */
function MineCard() {
  const { t, f, criteria, open } = useApp();
  const set = hasCriteria(criteria);
  return (
    <section className="acard acmine" aria-labelledby="ac-mine-t">
      <header>
        <h2 className="acard__t" id="ac-mine-t">
          <Icon name="sliders" size={18} />
          {t('mine.title')}
        </h2>
        <p className="acard__sub">{set ? t('mine.sub') : t('mine.empty')}</p>
      </header>
      {set && (
        <>
          <MineSummary c={criteria} />
          <p className="acmine__n num">{t('mine.count', { n: f.num(countMine(criteria)) })}</p>
        </>
      )}
      <div className="acplan__acts">
        <button type="button" className={cx('btn', set ? 'btn--line' : 'btn--pri')} onClick={() => open({ kind: 'mine' })}>
          {t(set ? 'mine.edit' : 'mine.choose')}
        </button>
        {set && <MineAlert wide />}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the plan

type SheetKind = 'cancel' | 'toPro' | 'store' | null;

function PlanCard({ now }: { now: number }) {
  const { t, f, account: a, open, setEnds, setToPro, say } = useApp();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const portal = usePortal();
  const paid = isPaid(a.plan);
  const pass = a.plan === 'day' || a.plan === 'week';
  const sub = a.plan === 'pro' || a.plan === 'merchant';
  const store = paid && a.via !== 'card';
  const end = paid ? periodEnd(a, now) : 0;
  const date = f.long(end);
  const word = t(`plan.${a.plan}`);
  const price = f.aed(planPrice(a));
  const freeCar = a.freeCar ? CAR_BY_ID.get(a.freeCar) : undefined;
  const checkout = (plan: Paid, billing: Billing = 'month') => open({ kind: 'checkout', offer: { plan, billing } });
  const proCta =
    foundersLeft(a) > 0 ? t('pro.founder', { aed: f.aed(PRICE.founder) }) : t('pro.choose', { aed: f.aed(PRICE.pro) });

  let status = t('ac.st.active');
  let tone: 'ok' | 'warn' | 'off' = 'ok';
  if (pass) {
    const left = end - now;
    status = left > 0 ? t('ac.st.left', { left: leftOf(left, t) }) : t('ac.st.over');
    tone = left > 0 ? 'warn' : 'off';
  } else if (sub && a.ends) {
    status = t('ac.st.ends', { date });
    tone = 'warn';
  } else if (a.plan === 'merchant' && a.toPro) {
    status = t('ac.st.toPro', { date });
    tone = 'warn';
  }
  if (sub && a.late) {
    status = t('rx.late');
    tone = 'warn';
  }

  const lines: string[] = [];
  if (a.plan === 'free') lines.push(t('ac.free'));
  if (pass) lines.push(t('ac.passPaid', { aed: price, date: f.long(a.since) }));
  if (sub) {
    const each = a.plan === 'pro' && a.billing === 'year' ? t('ac.perYear', { aed: price }) : t('ac.perMonth', { aed: price });
    const extra = a.plan === 'merchant' ? t('ac.seatsLine') : '';
    lines.push(extra ? `${each} · ${extra}` : each);
    if (a.ends) lines.push(t('ac.endsD', { plan: word, date }));
    else if (a.plan === 'merchant' && a.toPro)
      lines.push(t('ac.toProD', { date, aed: f.aed(priceOf({ plan: 'pro', billing: 'month' }, a)) }));
    else lines.push(t('ac.next', { date }));
    if (a.late) lines.push(t('rx.lateD', { plan: word }));
  }

  const merchantLink = (
    <a className="btn btn--pri" href={MERCHANT_HREF}>
      <Icon name="users" size={18} />
      {t('ac.openMerchant')}
    </a>
  );
  const cancel = (
    <button type="button" className="btn btn--text btn--quiet" onClick={() => setSheet('cancel')}>
      {t('ac.cancel', { plan: word })}
    </button>
  );
  let acts = null;
  let note: string | null = null;
  // Real accounts: Stripe's portal changes, cancels or renews a subscription.
  const manage = (
    <button type="button" className="btn btn--line" data-send={portal.busy ? 'busy' : undefined} aria-busy={portal.busy || undefined} onClick={portal.go}>
      <Icon name="card" size={18} />
      {t(a.late ? 'rx.lateBtn' : 'rx.manage')}
    </button>
  );
  if (ACCOUNTS_ON && sub) {
    acts = (
      <>
        {a.plan === 'merchant' && merchantLink}
        {manage}
      </>
    );
    note = t('rx.manageD');
  } else if (!paid) {
    acts = (
      <>
        <button type="button" className="btn btn--pri" onClick={() => checkout('pro')}>
          {proCta}
        </button>
        <button type="button" className="btn btn--line" onClick={() => checkout('day')}>
          {t('ac.dayPass', { aed: f.aed(PRICE.day) })}
        </button>
        <a className="btn btn--text" href={PRICING_HREF}>
          {t('acc.seePlans')}
        </a>
      </>
    );
  } else if (pass) {
    acts = (
      <>
        <button type="button" className="btn btn--pri" onClick={() => checkout('pro')}>
          {proCta}
        </button>
        <a className="btn btn--text" href={PRICING_HREF}>
          {t('acc.seePlans')}
        </a>
      </>
    );
  } else if (store) {
    acts = (
      <>
        {a.plan === 'merchant' && merchantLink}
        <button type="button" className="btn btn--line" onClick={() => setSheet('store')}>
          {t(a.via === 'apple' ? 'ac.manageApple' : 'ac.manageGoogle')}
        </button>
      </>
    );
    note = t('ac.storeNote');
  } else if (a.ends) {
    acts = (
      <button
        type="button"
        className="btn btn--pri"
        onClick={() => {
          setEnds(false);
          say(t('ac.resumed', { plan: word }));
        }}
      >
        {t('ac.resume', { plan: word })}
      </button>
    );
    if (a.founder && a.plan === 'pro') note = t('ac.resumeFounder');
  } else if (a.plan === 'merchant') {
    acts = (
      <>
        {merchantLink}
        {a.toPro ? (
          <button
            type="button"
            className="btn btn--line"
            onClick={() => {
              setToPro(false);
              say(t('ac.toProOff'));
            }}
          >
            {t('ac.keepMerchant')}
          </button>
        ) : (
          <button type="button" className="btn btn--line" onClick={() => setSheet('toPro')}>
            {t('ac.downPro')}
          </button>
        )}
        {!a.toPro && cancel}
      </>
    );
  } else {
    acts = (
      <>
        {a.billing === 'month' && !a.founder && (
          <button type="button" className="btn btn--line" onClick={() => checkout('pro', 'year')}>
            {t('ac.toYear')}
          </button>
        )}
        <button type="button" className="btn btn--line" onClick={() => checkout('merchant')}>
          {t('ac.toMerchant')}
        </button>
        {cancel}
      </>
    );
  }

  return (
    <section className="acard acplan" aria-labelledby="ac-plan-t">
      <header className="acplan__head">
        <div>
          <p className="lbl">{t('ac.planT')}</p>
          <h2 className="acplan__name" id="ac-plan-t">
            {planName(a, t)}
          </h2>
        </div>
        <span className={cx('pill', `pill--${tone}`)}>{status}</span>
      </header>
      {a.plan === 'pro' && a.founder && (
        <p className="acplan__tag">
          <Icon name="star" size={16} filled />
          {t('ac.founderTag')}
        </p>
      )}
      <div className="acplan__lines">
        {lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {a.plan === 'free' && (
          <p>
            {freeCar ? (
              <a className="acplan__car" href={lotHref(freeCar.id)}>
                {t('acc.freeOn', { name: freeCar.name })}
              </a>
            ) : (
              t('acc.freeLeft')
            )}
          </p>
        )}
      </div>
      {paid && ACCOUNTS_ON && (
        <p className="acplan__via">
          <Icon name="card" size={18} />
          <span>{t('rx.viaCard')}</span>
        </p>
      )}
      {paid && !ACCOUNTS_ON && (
        <p className="acplan__via">
          <Icon name={a.via === 'card' ? 'card' : 'phone'} size={18} />
          <span>{t(a.via === 'card' ? 'ac.viaCard' : a.via === 'apple' ? 'ac.viaApple' : 'ac.viaGoogle')}</span>
          {a.via === 'card' && (
            <button type="button" className="link" onClick={() => say(t('ac.cardToast'))}>
              {t('ac.card')}
            </button>
          )}
        </p>
      )}
      <div className="acplan__acts">{acts}</div>
      {note && <p className="acplan__note">{note}</p>}
      {sheet === 'cancel' && <CancelSheet end={end} onClose={() => setSheet(null)} />}
      {sheet === 'toPro' && <ToProSheet end={end} onClose={() => setSheet(null)} />}
      {sheet === 'store' && <StoreSheet onClose={() => setSheet(null)} />}
    </section>
  );
}

function CancelSheet({ end, onClose }: { end: number; onClose(): void }) {
  const { t, f, account: a, setEnds, say } = useApp();
  const word = t(`plan.${a.plan}`);
  const date = f.long(end);
  const lose = a.plan === 'merchant' ? (['ac.lose1', 'ac.lose2', 'ac.lose3'] as const) : (['ac.lose1', 'ac.lose2'] as const);
  return (
    <Sheet id="cancel" kind="modal" title={t('ac.cancelT', { plan: word })} onClose={onClose}>
      <div className="dlg">
        <p className="dlg__lead">{t('ac.cancelD', { plan: word, date })}</p>
        <ul className="ticks ticks--minus">
          {lose.map((k) => (
            <li key={k}>
              <Icon name="minus" size={18} />
              {t(k)}
            </li>
          ))}
        </ul>
        {a.plan === 'pro' && a.founder && <p className="warnbox">{t('ac.loseFounder', { aed: f.aed(PRICE.founder) })}</p>}
        <button type="button" className="btn btn--pri btn--block" onClick={onClose}>
          {t('ac.resume', { plan: word })}
        </button>
        <button
          type="button"
          className="btn btn--danger btn--block"
          onClick={() => {
            setEnds(true);
            onClose();
            say(t('ac.cancelled', { plan: word, date }));
          }}
        >
          {t('ac.cancelYes')}
        </button>
      </div>
    </Sheet>
  );
}

function ToProSheet({ end, onClose }: { end: number; onClose(): void }) {
  const { t, f, account: a, setToPro, say } = useApp();
  const date = f.long(end);
  return (
    <Sheet id="topro" kind="modal" title={t('ac.toProT', { date })} onClose={onClose}>
      <div className="dlg">
        <ul className="ticks">
          <li>
            <Icon name="check" size={18} />
            {t('ac.toPro1', { date })}
          </li>
          <li>
            <Icon name="check" size={18} />
            {t('ac.toPro2', { aed: f.aed(priceOf({ plan: 'pro', billing: 'month' }, a)) })}
          </li>
        </ul>
        <ul className="ticks ticks--minus">
          <li>
            <Icon name="minus" size={18} />
            {t('ac.toPro3')}
          </li>
        </ul>
        <button type="button" className="btn btn--pri btn--block" onClick={onClose}>
          {t('ac.keepMerchant')}
        </button>
        <button
          type="button"
          className="btn btn--line btn--block"
          onClick={() => {
            setToPro(true);
            onClose();
            say(t('ac.toProSet', { date }));
          }}
        >
          {t('ac.downPro')}
        </button>
      </div>
    </Sheet>
  );
}

function StoreSheet({ onClose }: { onClose(): void }) {
  const { t, account: a } = useApp();
  const apple = a.via === 'apple';
  return (
    <Sheet id="store" kind="modal" title={t(apple ? 'ac.storeApple' : 'ac.storeGoogle')} onClose={onClose}>
      <div className="dlg">
        <ol className="ssteps">
          <li>{t(apple ? 'ac.apple1' : 'ac.google1')}</li>
          <li>{t(apple ? 'ac.apple2' : 'ac.google2')}</li>
          <li>{t('ac.store3')}</li>
        </ol>
        <p className="dlg__note">{t('ac.storeApp')}</p>
        <button type="button" className="btn btn--pri btn--block" onClick={onClose}>
          {t('ac.ok')}
        </button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- invoices

/** Real accounts: the invoices are on Stripe's secure page. */
function InvoicesReal() {
  const { t } = useApp();
  const portal = usePortal();
  return (
    <section className="acard" aria-labelledby="ac-inv">
      <header>
        <h2 className="acard__t" id="ac-inv">
          {t('ac.invT')}
        </h2>
      </header>
      <p className="acard__d">{t('rx.invD')}</p>
      <div className="acplan__acts">
        <button type="button" className="btn btn--line" data-send={portal.busy ? 'busy' : undefined} aria-busy={portal.busy || undefined} onClick={portal.go}>
          <Icon name="doc" size={18} />
          {t('rx.invSee')}
        </button>
      </div>
    </section>
  );
}

function Invoices({ now }: { now: number }) {
  const { t, f, account: a, say } = useApp();
  const pays = paymentsOf(a, now);
  return (
    <section className="acard" aria-labelledby="ac-inv">
      <header>
        <h2 className="acard__t" id="ac-inv">
          {t('ac.invT')}
        </h2>
        <p className="acard__sub">{planName(a, t)}</p>
      </header>
      {a.via !== 'card' ? (
        <p className="acard__d">{t(a.via === 'apple' ? 'ac.invApple' : 'ac.invGoogle')}</p>
      ) : pays.length ? (
        <table className="inv">
          <thead>
            <tr>
              <th scope="col">{t('ac.invDate')}</th>
              <th scope="col" className="inv__amt">
                {t('ac.invAmount')}
              </th>
              <th scope="col" className="inv__st">
                <span className="sr">{t('ac.invPaid')}</span>
              </th>
              <th scope="col">
                <span className="sr">PDF</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pays.map((p) => (
              <tr key={p.at}>
                <th scope="row">{f.long(p.at)}</th>
                <td className="inv__amt num">{f.aed(p.amount)}</td>
                <td className="inv__st">
                  <span className="pill pill--ok">{t('ac.invPaid')}</span>
                </td>
                <td className="inv__pdf">
                  <button type="button" className="btn btn--text btn--sm" aria-label={t('ac.invPdfAria', { date: f.long(p.at) })} onClick={() => say(t('ac.invToast'))}>
                    <Icon name="doc" size={16} />
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="acard__d">{t('ac.invNone')}</p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the side column

function Prefs() {
  const { t, lang, setLang, account, say } = useApp();
  const [news, setNews] = useState(() => load('raynlens.news', true));
  const [sales, setSales] = useState(loadSaleNews);
  return (
    <section className="alcard" aria-labelledby="ac-prefs">
      <h2 className="alcard__t" id="ac-prefs">
        {t('ac.prefs')}
      </h2>
      <div className="alrow">
        <span className="alrow__l" id="ac-lang">
          {t('lang.label')}
        </span>
        <div className="seg seg--fit" role="group" aria-labelledby="ac-lang">
          {LANGS.map((l) => (
            <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {LANG_NAME[l]}
            </button>
          ))}
        </div>
      </div>
      <ul className="switches">
        <li>
          <label className="switch switch--row">
            <span className="switch__t">
              {t('wc.newsSw')}
              <small>{t('wc.newsD')}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={sales.on}
              onChange={() => {
                const next = { on: !sales.on, channels: sales.channels.length ? sales.channels : NEWS_CHANNELS };
                setSales(next);
                saveSaleNews(next);
                say(t(sales.on ? 'wc.off' : 'wc.on'));
              }}
            />
          </label>
        </li>
        <li>
          <label className="switch switch--row">
            <span className="switch__t">
              {t('ac.news')}
              <small>{t('ac.newsD')}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={news}
              onChange={() => {
                setNews(!news);
                save('raynlens.news', !news);
                say(t(news ? 'ac.newsOff' : 'ac.newsOn'));
              }}
            />
          </label>
        </li>
      </ul>
      {isPro(account.plan) && (
        <a className="arow" href={ALERTS_HREF}>
          <Icon name="bell" size={18} />
          <span>{t('ac.alerts')}</span>
          <Icon name="right" size={16} />
        </a>
      )}
    </section>
  );
}

/** The extension, the one place to go next from the account: the plan card leads to Merchant, the footer to the method. */
function ExtCard() {
  const { t, account } = useApp();
  const ext = useExtension();
  return (
    <section className="alcard" aria-label={t('xs.link')}>
      <a className="arow arow--big" href={EXTENSION_HREF}>
        <Icon name="puzzle" size={20} />
        <span>
          <b>{t('xs.link')}</b>
          <small>{ext.on ? t('xs.rowOn') : isPro(account.plan) ? t('xs.rowIn') : t('xs.rowLock')}</small>
        </span>
        <Icon name="right" size={16} />
      </a>
    </section>
  );
}

const AUTH_KEY = { email: 'au.byEmail', apple: 'au.byApple', google: 'au.byGoogle' } as const;

function AccountCard() {
  const { t, account: a, logOut, deleteAccount } = useApp();
  const [asking, setAsking] = useState(false);
  // With the effects, the delete is held down: it fills, and empties if let go too soon.
  const hold = useHold(deleteAccount);
  const store = isPaid(a.plan) && a.via !== 'card';
  // Real accounts: a subscription stops first (Stripe's portal); the account goes once its paid period is over.
  const subscribed = ACCOUNTS_ON && (a.plan === 'pro' || a.plan === 'merchant');
  return (
    <section className="alcard" aria-labelledby="ac-acct">
      <h2 className="alcard__t" id="ac-acct">
        {t('ac.acctT')}
      </h2>
      <dl className="achow">
        <dt className="lbl">{t('au.howT')}</dt>
        <dd>
          {t(AUTH_KEY[a.auth], { email: emailOf(a) })}
          <small>{t('au.same')}</small>
        </dd>
      </dl>
      <div className="acacts">
        <button type="button" className="btn btn--line" onClick={logOut}>
          <Icon name="out" size={18} />
          {t('acc.logout')}
        </button>
        <button type="button" className="btn btn--text btn--quiet" onClick={() => setAsking(true)}>
          {t('ac.delete')}
        </button>
      </div>
      {asking && (
        <Sheet id="delete" kind="modal" title={t('ac.deleteT')} onClose={() => setAsking(false)}>
          <div className="dlg">
            <p className="dlg__lead">{t('ac.deleteD')}</p>
            {isPaid(a.plan) && (
              <p className={store || subscribed ? 'warnbox' : 'dlg__line'}>
                {store
                  ? t('ac.deleteStore', { store: a.via === 'apple' ? 'App Store' : 'Google Play' })
                  : subscribed
                    ? t('rx.deleteSub')
                    : ACCOUNTS_ON
                      ? t('rx.deletePass')
                      : t('ac.deleteSub')}
              </p>
            )}
            <button type="button" className="btn btn--pri btn--block" onClick={() => setAsking(false)}>
              {t('ac.keep')}
            </button>
            {!subscribed && (
              <button type="button" {...hold.props} className={cx('btn btn--danger btn--block', hold.props.className)}>
                {t(hold.holds ? 'fx.hold' : 'ac.deleteYes')}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
