import { useState, type ReactNode } from 'react';
import { cx, FOUNDERS, useApp, type Billing, type Paid, type Plan } from '../lib/app';
import type { Key } from '../lib/i18n';
import { foundersLeft, PRICE } from '../lib/plans';
import { Icon } from '../components/bits';

// The plans, shared by the home page and the pricing page.

type Shown = Exclude<Plan, 'visitor'>;
const ORDER: Shown[] = ['free', 'day', 'week', 'pro', 'merchant'];
const FEATURES: Record<Shown, Key[]> = {
  free: ['pl.free.f1', 'pl.free.f2'],
  day: ['pl.day.f1', 'pl.day.f2'],
  week: ['pl.week.f1', 'pl.week.f2'],
  pro: ['pl.pro.f1', 'pl.pro.f2', 'pl.pro.f3', 'xs.name'],
  merchant: ['pl.merchant.f1', 'pl.merchant.f2', 'pl.merchant.f3'],
};

export function PlanCards({ idp }: { idp: string }) {
  const [billing, setBilling] = useState<Billing>('month');
  return (
    <ul className="pcards">
      {ORDER.map((p) => (
        <PlanCard key={p} plan={p} idp={idp} billing={billing} setBilling={setBilling} />
      ))}
    </ul>
  );
}

function PlanCard({ plan, idp, billing, setBilling }: { plan: Shown; idp: string; billing: Billing; setBilling(b: Billing): void }) {
  const { t, f, account, open } = useApp();
  const pro = plan === 'pro';
  const yearly = pro && billing === 'year';
  const mine = account.plan === plan && (!pro || account.billing === billing);
  const id = `${idp}-${plan}`;

  const price =
    plan === 'free' ? 0 : plan === 'day' ? PRICE.day : plan === 'week' ? PRICE.week : plan === 'merchant' ? PRICE.merchant : yearly ? PRICE.proYear : PRICE.pro;
  const per = plan === 'free' ? t('pl.forever') : plan === 'day' || plan === 'week' ? t('pl.once') : yearly ? t('pl.year') : t('pl.month');

  const buy = (p: Paid) => open({ kind: 'checkout', offer: { plan: p, billing: p === 'pro' ? billing : 'month' } });
  let cta: ReactNode;
  if (mine) {
    cta = (
      <p className="pcard__mine">
        <Icon name="check" size={16} />
        {t('pl.current')}
      </p>
    );
  } else if (plan === 'free') {
    cta =
      account.plan === 'visitor' ? (
        <button type="button" className="btn btn--line btn--block" onClick={() => open({ kind: 'signup' })}>
          {t('pl.cta.free')}
        </button>
      ) : (
        <p className="pcard__mine">{t('pl.included')}</p>
      );
  } else {
    const label: Key =
      plan === 'day'
        ? 'pl.cta.day'
        : plan === 'week'
          ? 'pl.cta.week'
          : plan === 'merchant'
            ? 'pl.cta.merchant'
            : yearly
              ? 'pl.cta.pro'
              : foundersLeft(account) > 0
                ? 'pl.cta.founder'
                : 'pl.cta.proMonth';
    cta = (
      <button type="button" className={cx('btn btn--block', pro ? 'btn--pri' : 'btn--line')} onClick={() => buy(plan)}>
        {t(label)}
      </button>
    );
  }

  return (
    <li className={cx('pcard', `pcard--${plan}`, pro && 'is-pro', mine && 'is-mine')} aria-labelledby={id}>
      {pro && <p className="pcard__tag">{t('pl.pro.tag')}</p>}
      <h3 className="pcard__name" id={id}>
        {t(`plan.${plan}`)}
      </h3>
      <p className="pcard__for">{t(`pl.${plan}.for`)}</p>

      {pro && (
        <div className="bill" role="group" aria-label={t('pl.billing')}>
          <button type="button" aria-pressed={billing === 'month'} onClick={() => setBilling('month')}>
            {t('pl.monthly')}
          </button>
          <button type="button" aria-pressed={billing === 'year'} onClick={() => setBilling('year')}>
            {t('pl.yearly')}
          </button>
        </div>
      )}

      <p className="pcard__price num">
        <b>{f.aed(price)}</b>
        <small>{per}</small>
      </p>
      {pro && (
        <p className={cx('pcard__sub num', yearly && 'is-save')} aria-live="polite">
          {yearly
            ? `${t('pl.save')} · ${t('pl.perMonth', { aed: f.aed(Math.round(PRICE.proYear / 12)) })}`
            : t('pl.founderLine', { aed: f.aed(PRICE.founder) })}
        </p>
      )}

      <ul className="pcard__feats">
        {FEATURES[plan].map((k) => (
          <li key={k}>
            <Icon name="check" size={16} />
            {t(k)}
          </li>
        ))}
      </ul>
      <div className="pcard__cta">{cta}</div>
    </li>
  );
}

/** The launch offer: the first 50 Pro subscribers keep 149 AED a month. */
export function Founders() {
  const { t, f, account, open } = useApp();
  const left = foundersLeft(account);
  const taken = FOUNDERS.max - left;
  return (
    <section className="fm" aria-labelledby="fm-t">
      <div className="fm__main">
        <p className="fm__k lbl">
          <Icon name="star" size={14} filled />
          {t('fm.k')}
        </p>
        <h2 className="fm__t" id="fm-t">
          {t('fm.t', { aed: f.aed(PRICE.founder), was: f.aed(PRICE.pro) })}
        </h2>
        <p className="fm__d">{t('fm.d')}</p>
      </div>
      <div className="fm__side">
        <div
          className="fm__meter"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={FOUNDERS.max}
          aria-valuenow={taken}
          aria-label={t('fm.taken', { n: taken, max: FOUNDERS.max })}
        >
          <i style={{ width: `${(taken / FOUNDERS.max) * 100}%` }} />
        </div>
        <p className="fm__left num">{t('fm.left', { n: left, max: FOUNDERS.max })}</p>
        {account.founder ? (
          <p className="fm__yours">
            <Icon name="check" size={16} />
            {t('fm.yours')}
          </p>
        ) : (
          <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'checkout', offer: { plan: 'pro', billing: 'month' } })}>
            {t('fm.cta')}
          </button>
        )}
      </div>
    </section>
  );
}

/** "Pro costs less than a single car inspection." */
export function Inspect({ action }: { action?: ReactNode }) {
  const { t, f } = useApp();
  return (
    <aside className="insp">
      <span className="insp__ic">
        <Icon name="gauge" size={22} />
      </span>
      <div className="insp__main">
        <p className="insp__t">{t('ins.t')}</p>
        <p className="insp__d">{t('ins.d', { aed: f.aed(PRICE.pro) })}</p>
      </div>
      {action}
    </aside>
  );
}

/** Card on the website, App Store or Google Play in the app. */
export function PayInfo() {
  const { t } = useApp();
  return (
    <section className="payinfo" aria-labelledby="pay-t">
      <h2 className="sec__title" id="pay-t">
        {t('pr.pay.t')}
      </h2>
      <ul className="payinfo__list">
        <li>
          <Icon name="card" size={22} />
          <p>{t('pr.pay.web')}</p>
        </li>
        <li>
          <Icon name="phone" size={22} />
          <p>{t('pr.pay.app')}</p>
        </li>
        <li>
          <Icon name="check" size={22} />
          <p>
            {t('pr.pay.passes')} {t('pr.pay.subs')}
          </p>
        </li>
      </ul>
    </section>
  );
}

/** What each plan includes, side by side (computer only; the cards carry the same on a phone). */
export function CompareTable() {
  const { t, f, account } = useApp();
  const yes = (
    <>
      <Icon name="check" size={18} className="cmp__yes" />
      <span className="sr">{t('cmp.yes')}</span>
    </>
  );
  const no = (
    <>
      <span className="cmp__no" aria-hidden="true">
        —
      </span>
      <span className="sr">{t('cmp.no')}</span>
    </>
  );
  const rows: [Key, ReactNode[]][] = [
    ['cmp.scores', [yes, yes, yes, yes, yes]],
    ['cmp.analyses', [t('cmp.one'), t('cmp.day'), t('cmp.week'), t('cmp.unlimited'), t('cmp.unlimited')]],
    ['cmp.detail', [t('cmp.firstOnly'), yes, yes, yes, yes]],
    ['cmp.alerts', [no, no, no, yes, yes]],
    ['cmp.history', [no, no, no, yes, yes]],
    ['xs.name', [no, no, no, yes, yes]],
    ['cmp.accounts', ['1', '1', '1', '1', '3']],
    ['cmp.export', [no, no, no, no, yes]],
  ];
  const prices = [f.aed(0), f.aed(PRICE.day), f.aed(PRICE.week), `${f.aed(PRICE.pro)} ${t('pl.month')}`, `${f.aed(PRICE.merchant)} ${t('pl.month')}`];
  return (
    <section className="cmp d-only" aria-labelledby="cmp-t">
      <h2 className="sec__title" id="cmp-t">
        {t('cmp.title')}
      </h2>
      <table className="cmp__tbl">
        <thead>
          <tr>
            <th scope="col" className="lbl">
              {t('cmp.feature')}
            </th>
            {ORDER.map((p) => (
              <th key={p} scope="col" className={cx(p === 'pro' && 'is-pro', account.plan === p && 'is-mine')}>
                {t(`plan.${p}`)}
                <small className="num">{prices[ORDER.indexOf(p)]}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, cells]) => (
            <tr key={k}>
              <th scope="row">{t(k)}</th>
              {cells.map((c, i) => (
                <td key={i} className={cx('num', ORDER[i] === 'pro' && 'is-pro')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

