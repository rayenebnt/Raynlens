import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isValued, SAMPLE_LOT, VALUED, type Valued } from '../lib/data';
import { DEFAULT_ALERTS, matchesOf } from '../lib/alerts';
import { NO_CRITERIA } from '../lib/criteria';
import { dubaiMidnight, goodIn, noonOf, openSales, SALES } from '../lib/sales';
import { latestResults } from '../lib/track';
import { cx, emailOf, useApp } from '../lib/app';
import { PRICE } from '../lib/plans';
import type { Fmt, Key, T } from '../lib/i18n';
import { Icon, type IconName } from '../components/bits';
import { AppIcon, Logo, Mark } from '../components/Logo';
import { Tpl } from '../components/lock';
import { ruleName } from './Alerts';
import { houseName, lotText } from '../lib/house';
import { buyOf, stepsOf } from '../lib/buys';

// A prototype page, outside the product: what Raynlens sends, by app notification, WhatsApp and email.
// Every example is built from the collected lots, so the figures match the rest of the prototype; the final price is a sample.
// #messages-wa opens a channel, #messages-invite one email.

type Tab = 'app' | 'wa' | 'email';
type Mail = 'code' | 'welcome' | 'match' | 'due' | 'receipt' | 'pass' | 'renew' | 'invite' | 'export';
const TABS: Tab[] = ['app', 'wa', 'email'];
const MAILS: Mail[] = ['code', 'welcome', 'match', 'due', 'receipt', 'pass', 'renew', 'invite', 'export'];
const TAB_ICON: Record<Tab, IconName> = { app: 'phone', wa: 'chat', email: 'mail' };
const DAY = 86_400_000;
const MIN = 60_000;
/** The code of the log-in email, as the prototype shows it. */
const CODE = '482913';

/** Whether the data hold what the examples are made of: a sale, and a car with a value. */
const hasSamples = () => SALES.length > 0 && VALUED.length > 0;

/** The sample cars and sales behind every message. */
function useSamples() {
  return useMemo(() => {
    const now = Date.now();
    const today = dubaiMidnight(now);
    // The next closing day online with good deals, else the next one, else the last of the data.
    const open = openSales(now).filter((s) => s.house === 'ea');
    const online = SALES.filter((s) => s.house === 'ea');
    const sale = open.find((s) => goodIn(s, now) > 0) ?? open[0] ?? online[online.length - 1] ?? SALES[SALES.length - 1];
    const saleAt = noonOf(sale.id);
    const good = goodIn(sale, now);
    const rule = DEFAULT_ALERTS.rules[0];
    // The examples follow lots online, whose bids move and close: Emirates Auction's. Without any there now, the other houses' cars.
    const ea = VALUED.filter((c) => c.house === 'ea');
    const valued = ea.length ? ea : VALUED;
    const matches = matchesOf(rule, NO_CRITERIA).filter(isValued).filter((c) => !ea.length || c.house === 'ea');
    const best = [...valued].sort((a, b) => b.score - a.score);
    const match = matches[0] ?? best[0];
    const close = valued.find((c) => c.id === SAMPLE_LOT) ?? best[0];
    const near = valued.find((c) => c.bid >= c.maxBid * 0.9 && c.bid <= c.maxBid && c.id !== close.id && c.id !== match.id) ?? close;
    const over = valued.find((c) => c.bid > c.maxBid && c.id !== match.id) ?? close;
    const result = latestResults()[0];
    // A car of « Mes achats »: won at its bid, approved a day ago, so its payment is due tomorrow (48 h after).
    const won = buyOf(close, close.bid, now - DAY);
    const wonDue = stepsOf(won)[0].due ?? now + DAY;
    return { now, today, sale, saleAt, good, rule, matches: matches.length ? matches : best.slice(0, 3), match, close, near, over, result, won, wonDue };
  }, []);
}
type Samples = ReturnType<typeof useSamples>;

/** The words of a car in the alert texts (the same as in the alerts page). */
const carVars = (c: Valued, t: T, f: Fmt) => ({
  name: c.name,
  id: c.num,
  lot: lotText(c, t),
  year: c.year ?? '',
  bid: f.aed(c.bid),
  max: f.aed(c.maxBid),
  pct: f.share(c.bid / Math.max(1, c.maxBid)),
  band: t(`band.${c.band}`),
  n: 10,
});

export function MessagesPage({ msg }: { msg?: string }) {
  const { t } = useApp();
  const firstMail = MAILS.includes(msg as Mail) ? (msg as Mail) : 'code';
  const [tab, setTab] = useState<Tab>(TABS.includes(msg as Tab) ? (msg as Tab) : MAILS.includes(msg as Mail) ? 'email' : 'app');
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // Arrow keys move between the tabs, in the reading direction; Home and End go to the ends.
  const onKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const rtl = document.documentElement.dir === 'rtl';
    const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : step ? (i + step + TABS.length) % TABS.length : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next]);
    tabs.current[next]?.focus();
  };

  return (
    <main id="main" className="msp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="mskick">{t('demo.label')}</p>
            <h1 id="page-title" tabIndex={-1}>
              {t('ms.title')}
            </h1>
            <p className="cal__lead">{t('ms.lead')}</p>
          </div>
        </div>
      </section>
      <div className="wrap msbody">
        <div className="mstabs" role="tablist" aria-label={t('ms.tabs')}>
          {TABS.map((k, i) => (
            <button
              key={k}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`ms-tab-${k}`}
              aria-selected={tab === k}
              aria-controls={tab === k ? `ms-panel-${k}` : undefined}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => setTab(k)}
              onKeyDown={onKey}
            >
              <Icon name={TAB_ICON[k]} size={18} />
              {t(`ms.tab.${k}`)}
            </button>
          ))}
        </div>
        <section className={cx('mspanel', `mspanel--${tab}`)} id={`ms-panel-${tab}`} role="tabpanel" aria-labelledby={`ms-tab-${tab}`}>
          {hasSamples() ? (
            <>
              {tab === 'app' && <AppPanel />}
              {tab === 'wa' && <WaPanel />}
              {tab === 'email' && <MailPanel first={firstMail} />}
            </>
          ) : (
            <div className="wlempty">
              <p className="wlempty__d">{t('ms.none')}</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

/** "For": every account, Pro, Merchant… */
function Who({ children, pro = false }: { children: ReactNode; pro?: boolean }) {
  return <span className={cx('mswho', pro && 'mswho--pro')}>{children}</span>;
}

// ---------------------------------------------------------------- app notifications

function AppPanel() {
  const { t, f } = useApp();
  const s = useSamples();
  const r = s.result;
  const notes: { k: string; mins: number; title: string; body: string }[] = [
    { k: 'close', mins: 0, title: t('fd.close.t', { n: 10 }), body: t('fd.close.d', carVars(s.close, t, f)) },
    {
      k: 'due',
      mins: 3,
      title: t('by.n.t', { time: f.time(s.wonDue) }),
      body: t('by.n.d', { name: s.won.car.name, lot: lotText(s.close, t), aed: f.aed(s.won.price + s.won.fees), house: houseName(s.won.car.house, t) }),
    },
    { k: 'near', mins: 6, title: t('fd.near.t'), body: t('fd.near.d', carVars(s.near, t, f)) },
    { k: 'over', mins: 14, title: t('fd.over.t'), body: t('fd.over.d', carVars(s.over, t, f)) },
    {
      k: 'final',
      mins: 38,
      title: t('ms.n.final.t', { name: `${r.make} ${r.model}` }),
      body: t('ms.n.final.d', { id: r.lot, final: f.aed(r.price), ours: f.aed(r.ours), gap: f.pct(r.gap) }),
    },
    { k: 'match', mins: 72, title: t('fd.match.t', { rule: ruleName(s.rule, t) }), body: t('fd.match.d', carVars(s.match, t, f)) },
    {
      k: 'sale',
      mins: 125,
      title: t('ms.n.sale.t', { day: f.day(s.saleAt) }),
      body: t('ms.n.sale.d', { kind: t('kind.online'), n: s.sale.cars, good: s.good }),
    },
  ];
  const ago = (m: number) => (m < 1 ? t('ago.now') : m < 60 ? t('ago.min', { n: m }) : t('ago.h', { n: Math.floor(m / 60) }));
  const types: { k: string; when: Key; pro: boolean }[] = [
    { k: 'sale', when: 'ms.w.sale', pro: false },
    { k: 'due', when: 'ms.w.due', pro: false },
    { k: 'match', when: 'ms.w.match', pro: true },
    { k: 'close', when: 'ms.w.close', pro: true },
    { k: 'near', when: 'al.near', pro: true },
    { k: 'over', when: 'al.over', pro: true },
    { k: 'final', when: 'ms.w.final', pro: true },
  ];

  return (
    <>
      <div className="phone" role="group" aria-label={t('ms.phone')}>
        <div className="phone__top" aria-hidden="true">
          <span className="phone__time num">{f.time(s.now)}</span>
          <span className="phone__date">{f.day(s.now)}</span>
        </div>
        <ul className="notifs">
          {notes.map((n) => (
            <li key={n.k} className="notif">
              <AppIcon size={32} />
              <div className="notif__body">
                <p className="notif__head">
                  <span lang="en">Raynlens</span>
                  <span className="num">{ago(n.mins)}</span>
                </p>
                <p className="notif__t">{n.title}</p>
                <p className="notif__d">{n.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="msside">
        <header>
          <h2 className="acard__t">{t('ms.types')}</h2>
          <p className="acard__sub">{t('ms.appD')}</p>
        </header>
        <ul className="mstypes">
          {types.map((x) => (
            <li key={x.k}>
              <b>{t(`ms.k.${x.k}` as Key)}</b>
              <Who pro={x.pro}>{x.pro ? t('plan.pro') : t('ms.all')}</Who>
              <span className="mstypes__w">{t(x.when)}</span>
            </li>
          ))}
        </ul>
        <p className="msnote">
          <Icon name="info" size={18} />
          <span>{t('ms.appNote')}</span>
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- WhatsApp

function WaPanel() {
  const { t, f } = useApp();
  const s = useSamples();
  const [tpl, setTpl] = useState(false);
  const r = s.result;
  const msgs: { k: string; name: string; text: Key; vals: string[]; at: number }[] = [
    {
      k: 'match',
      name: 'raynlens_match',
      text: 'ms.wa.match',
      vals: [ruleName(s.rule, t), s.match.name, s.match.id, t(`band.${s.match.band}`), f.aed(s.match.maxBid), t('ago.day', { day: f.day(s.match.endsAt), time: f.time(s.match.endsAt) })],
      at: s.now - 72 * MIN,
    },
    { k: 'close', name: 'raynlens_closing', text: 'ms.wa.close', vals: [s.close.name, s.close.id, '10', f.aed(s.close.bid), f.aed(s.close.maxBid)], at: s.now - 20 * MIN },
    { k: 'over', name: 'raynlens_over_max', text: 'ms.wa.over', vals: [s.over.name, s.over.id, f.aed(s.over.bid), f.aed(s.over.maxBid)], at: s.now - 14 * MIN },
    { k: 'final', name: 'raynlens_final_price', text: 'ms.wa.final', vals: [`${r.make} ${r.model}`, r.lot, f.aed(r.price), f.aed(r.ours)], at: s.now - 2 * MIN },
  ];

  return (
    <>
      <div className="wa" role="group" aria-label={t('ms.tab.wa')}>
        <div className="wa__head">
          <span className="wa__av" aria-hidden="true">
            <Mark size={20} />
          </span>
          <span className="wa__who">
            <b lang="en">Raynlens</b>
            <small>{t('ms.waBiz')}</small>
          </span>
        </div>
        <ol className="wa__list">
          {msgs.map((m) => (
            <li key={m.k} className="wa__msg">
              {tpl && <p className="wa__tpl">{t('ms.waName', { name: m.name })}</p>}
              <div className="wa__bubble">
                <p>
                  <Tpl
                    text={t(m.text)}
                    parts={Object.fromEntries(
                      m.vals.map((v, i) => [
                        String(i + 1),
                        tpl ? (
                          <span className="wavar num" dir="ltr">{`{{${i + 1}}}`}</span>
                        ) : (
                          <b>{v}</b>
                        ),
                      ]),
                    )}
                  />
                </p>
                <time className="num">{f.time(m.at)}</time>
              </div>
              <div className="wa__btns">
                <span>
                  <Icon name="ext" size={16} />
                  {t('ms.waOpen')}
                </span>
                <span>{t('ms.waStop')}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="msside">
        <div className="seg seg--fit msview" role="group" aria-label={t('ms.waView')}>
          {[false, true].map((v) => (
            <button key={String(v)} type="button" aria-pressed={tpl === v} onClick={() => setTpl(v)}>
              {t(v ? 'ms.waTpl' : 'ms.waEx')}
            </button>
          ))}
        </div>
        <h2 className="acard__t">{t('ms.waT')}</h2>
        <ul className="msrules">
          {(['ms.wa1', 'ms.wa2', 'ms.wa3', 'ms.wa4'] as const).map((k) => (
            <li key={k}>
              <Icon name="check" size={18} />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- emails

interface MailView {
  subject: string;
  preview: string;
  when: string;
  who: string;
  pro: boolean;
  body: ReactNode;
}

function MailPanel({ first }: { first: Mail }) {
  const { t, f, account } = useApp();
  const s = useSamples();
  const [sel, setSel] = useState<Mail>(first);
  const reader = useRef<HTMLDivElement>(null);
  const mails = useMemo(() => {
    const out = {} as Record<Mail, MailView>;
    for (const k of MAILS) out[k] = mailOf(k, s, t, f, emailOf(account));
    return out;
  }, [s, t, f, account]);
  const m = mails[sel];

  return (
    <>
      <ul className="mailbox" aria-label={t('ms.inbox')}>
        {MAILS.map((k) => (
          <li key={k}>
            <button
              type="button"
              className="mailrow"
              aria-pressed={sel === k}
              onClick={() => {
                setSel(k);
                // On a phone the email opens below the list: bring it into view.
                if (window.innerWidth < 1100) reader.current?.scrollIntoView({ block: 'start' });
              }}
            >
              <span className="mailrow__top">
                <b lang="en">Raynlens</b>
                <Who pro={mails[k].pro}>{mails[k].who}</Who>
              </span>
              <span className="mailrow__s">{mails[k].subject}</span>
              <span className="mailrow__p">{mails[k].preview}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mailview" ref={reader}>
        <dl className="mailview__meta">
          <div>
            <dt>{t('ms.when')}</dt>
            <dd>{m.when}</dd>
          </div>
          <div>
            <dt>{t('ms.who')}</dt>
            <dd>
              <Who pro={m.pro}>{m.who}</Who>
            </dd>
          </div>
        </dl>
        <article className="em" aria-labelledby="em-s">
          <header className="em__head">
            <h2 className="em__s" id="em-s">
              {m.subject}
            </h2>
            <dl className="em__meta">
              <div>
                <dt>{t('ms.from')}</dt>
                <dd lang="en">Raynlens</dd>
              </div>
              <div>
                <dt>{t('ms.to')}</dt>
                <dd dir="ltr">{sel === 'invite' ? 'sara@example.com' : emailOf(account)}</dd>
              </div>
            </dl>
          </header>
          <div className="em__paper">
            <div className="em__brand">
              <Logo size={18} />
            </div>
            <div className="em__body">{m.body}</div>
            <footer className="em__foot">
              <p>
                {t('ms.e.foot')} <span className="em__a">{t('ms.e.prefs')}</span>
              </p>
              <p>{t('foot.legal')}</p>
            </footer>
          </div>
        </article>
      </div>
    </>
  );
}

/** A button of the email: a picture of one, not a link of this page. */
const Cta = ({ children }: { children: ReactNode }) => <span className="em__btn">{children}</span>;
const Attach = ({ name }: { name: string }) => {
  const { t } = useApp();
  return (
    <p className="em__att">
      <Icon name="clip" size={16} />
      <span className="sr">{t('ms.attach')}: </span>
      <span dir="ltr">{name}</span>
    </p>
  );
};

function mailOf(k: Mail, s: Samples, t: T, f: Fmt, owner: string): MailView {
  const year = new Date(s.now).getUTCFullYear();
  const iso = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 10);
  switch (k) {
    case 'code':
      return {
        subject: t('ms.e.code.s', { code: CODE }),
        preview: t('ms.e.code.p'),
        when: t('ms.w.code'),
        who: t('ms.all'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('ms.e.code.h')}</p>
            <p className="em__code num" dir="ltr">
              {`${CODE.slice(0, 3)} ${CODE.slice(3)}`}
            </p>
            <p>{t('ms.e.code.d')}</p>
            <p className="em__small">{t('ms.e.code.n')}</p>
          </>
        ),
      };
    case 'welcome':
      return {
        subject: t('wc.title'),
        preview: t('ms.e.welcome.p'),
        when: t('ms.w.welcome'),
        who: t('ms.all'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('ms.e.welcome.h')}</p>
            <p>{t('ms.e.welcome.d')}</p>
            <ol className="em__steps">
              {(['ms.e.welcome.1', 'ms.e.welcome.2', 'ms.e.welcome.3'] as const).map((x) => (
                <li key={x}>{t(x)}</li>
              ))}
            </ol>
            <Cta>{t('wc.go')}</Cta>
          </>
        ),
      };
    case 'match': {
      const rule = ruleName(s.rule, t);
      const cars = s.matches.slice(0, 3);
      return {
        subject: t('ms.e.match.s', { n: s.matches.length, rule }),
        preview: t('ms.e.match.p', { day: f.day(s.today) }),
        when: t('ms.w.matchE'),
        who: t('plan.pro'),
        pro: true,
        body: (
          <>
            <p className="em__h">{t('ms.e.match.h')}</p>
            <p>{t('ms.e.match.p', { day: f.day(s.today) })}</p>
            <ul className="em__cars">
              {cars.map((c) => (
                <li key={c.id}>
                  <b>{c.name}</b>
                  <span className="num">
                    {[c.year, c.km !== null ? f.km(c.km) : null, lotText(c, t)].filter((x) => x !== null).join(' · ')}
                  </span>
                  <span className="num">
                    {t(`band.${c.band}`)} · {t('ms.e.max', { aed: f.aed(c.maxBid) })}
                  </span>
                </li>
              ))}
            </ul>
            <Cta>{t('ms.e.match.cta')}</Cta>
          </>
        ),
      };
    }
    case 'due': {
      const b = s.won;
      const house = houseName(b.car.house, t);
      const total = f.aed(b.price + b.fees);
      const due = t('by.dueAt', { day: f.day(s.wonDue), time: f.time(s.wonDue) });
      return {
        subject: t('by.e.s', { name: b.car.name }),
        preview: t('by.e.p', { aed: total, house, day: f.day(s.wonDue), time: f.time(s.wonDue) }),
        when: t('ms.w.due'),
        who: t('ms.all'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('by.e.h')}</p>
            <p>{t('by.e.d', { name: b.car.name, lot: lotText(s.close, t), day: f.day(b.at), house })}</p>
            <table className="em__tbl">
              <tbody>
                <tr>
                  <th scope="row">{t('by.e.price')}</th>
                  <td className="num">{f.aed(b.price)}</td>
                </tr>
                <tr>
                  <th scope="row">{t('by.e.fees')}</th>
                  <td className="num">{f.aed(b.fees)}</td>
                </tr>
                <tr>
                  <th scope="row">{t('by.e.due')}</th>
                  <td className="num">{due}</td>
                </tr>
                <tr className="em__total">
                  <th scope="row">{t('by.e.total')}</th>
                  <td className="num">{total}</td>
                </tr>
              </tbody>
            </table>
            <Cta>{t('by.e.cta')}</Cta>
          </>
        ),
      };
    }
    case 'receipt': {
      const from = s.today + 12 * 3_600_000;
      const to = new Date(from);
      to.setMonth(to.getMonth() + 1);
      const plan = `${t('plan.pro')} · ${t('pl.monthly')}`;
      const aed = f.aed(PRICE.founder);
      const no = `RL-${year}-01207`;
      return {
        subject: t('ms.e.receipt.s', { plan, aed }),
        preview: t('ms.e.receipt.p'),
        when: t('ms.w.receipt'),
        who: t('ms.paid'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('ms.e.receipt.h')}</p>
            <table className="em__tbl">
              <tbody>
                <tr>
                  <th scope="row">{t('acc.plan')}</th>
                  <td>{plan}</td>
                </tr>
                <tr>
                  <th scope="row">{t('ms.e.r.period')}</th>
                  <td>{t('ms.e.r.range', { from: f.long(from), to: f.long(to.getTime()) })}</td>
                </tr>
                <tr>
                  <th scope="row">{t('ms.e.r.card')}</th>
                  <td>{t('ms.e.r.visa')}</td>
                </tr>
                <tr>
                  <th scope="row">{t('ms.e.r.no')}</th>
                  <td className="num" dir="ltr">
                    {no}
                  </td>
                </tr>
                <tr className="em__total">
                  <th scope="row">{t('ms.e.r.total')}</th>
                  <td className="num">{aed}</td>
                </tr>
              </tbody>
            </table>
            <Attach name={`invoice-${no}.pdf`} />
            <p className="em__small">{t('ms.e.receipt.n')}</p>
          </>
        ),
      };
    }
    case 'pass': {
      const end = s.now + DAY;
      const vars = { date: f.long(end), time: f.time(end) };
      return {
        subject: t('ms.e.pass.s'),
        preview: t('ms.e.pass.p', vars),
        when: t('ms.w.pass'),
        who: t('plan.week'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('ms.e.pass.h')}</p>
            <p>{t('ms.e.pass.d', vars)}</p>
            <p>{t('ms.e.pass.o', { aed: f.aed(PRICE.pro) })}</p>
            <Cta>{t('wc.proLink')}</Cta>
          </>
        ),
      };
    }
    case 'renew': {
      const date = f.long(s.today + 7 * DAY + 12 * 3_600_000);
      const aed = f.aed(PRICE.proYear);
      return {
        subject: t('ms.e.renew.s', { date }),
        preview: t('ms.e.renew.p', { aed }),
        when: t('ms.w.renew'),
        who: `${t('plan.pro')} · ${t('pl.yearly')}`,
        pro: true,
        body: (
          <>
            <p className="em__h">{t('ms.e.renew.h')}</p>
            <p>{t('ms.e.renew.d', { date, aed })}</p>
            <p className="em__small">{t('ms.e.renew.n')}</p>
            <Cta>{t('ms.e.renew.cta')}</Cta>
          </>
        ),
      };
    }
    case 'invite':
      return {
        subject: t('ms.e.invite.s'),
        preview: t('ms.e.invite.p', { owner }),
        when: t('ms.w.invite'),
        who: t('ms.invitee'),
        pro: false,
        body: (
          <>
            <p className="em__h">{t('ms.e.invite.h')}</p>
            <p>
              <Tpl text={t('ms.e.invite.p')} parts={{ owner: <b dir="ltr">{owner}</b> }} />
            </p>
            <p>{t('ms.e.invite.d')}</p>
            <p className="em__small">
              <Tpl text={t('ms.e.invite.n')} parts={{ owner: <span dir="ltr">{owner}</span> }} />
            </p>
            <Cta>{t('ms.e.invite.cta')}</Cta>
          </>
        ),
      };
    case 'export': {
      const day = f.day(s.saleAt);
      return {
        subject: t('ms.e.export.s', { day, n: s.sale.cars }),
        preview: t('ms.e.export.p'),
        when: t('ms.w.export'),
        who: t('plan.merchant'),
        pro: true,
        body: (
          <>
            <p className="em__h">{t('ms.e.export.h')}</p>
            <p>{t('ms.e.export.d', { kind: t('kind.online'), day, n: s.sale.cars })}</p>
            <Attach name={`raynlens-${iso(s.saleAt)}.xlsx`} />
            <Cta>{t('ms.e.export.cta')}</Cta>
          </>
        ),
      };
    }
  }
}
