import { useState } from 'react';
import { CAR_BY_ID } from '../lib/data';
import { cx, isPaid, PRICING_HREF, useApp, type Offer, type ProFeature } from '../lib/app';
import { foundersLeft, isFounderOffer, isPass, PRICE, priceOf } from '../lib/plans';
import { RuleSheet } from './RuleSheet';
import { Icon } from './bits';
import { Sheet } from './chrome';

// ---------------------------------------------------------------- the prototype switch (not part of the product)

export function DemoBar() {
  const { t, account, viewAs } = useApp();
  const now = account.plan === 'visitor' ? 'visitor' : account.plan === 'free' ? 'free' : 'pro';
  return (
    <aside className="demo" aria-labelledby="demo-k">
      <div className="wrap demo__in">
        <span className="demo__k" id="demo-k">
          {t('demo.label')}
        </span>
        <span className="demo__as d-only" aria-hidden="true">
          {t('demo.as')}
        </span>
        <div className="demo__seg" role="group" aria-label={t('demo.as')}>
          {(['visitor', 'free', 'pro'] as const).map((p) => (
            <button key={p} type="button" aria-pressed={now === p} onClick={() => viewAs(p)}>
              <span aria-hidden="true">{t(`demo.${p}S`)}</span>
              <span className="sr">{t(`demo.${p}`)}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- dialogs: sign up, checkout, account

export function Dialogs() {
  const { dialog } = useApp();
  if (!dialog) return null;
  if (dialog.kind === 'signup') return <SignUp car={dialog.car} />;
  if (dialog.kind === 'checkout') return <Checkout offer={dialog.offer} />;
  if (dialog.kind === 'pro') return <ProSheet feature={dialog.feature} />;
  if (dialog.kind === 'rule') return <RuleSheet rule={dialog.rule} />;
  return <AccountSheet />;
}

/** Alerts and price history come with Pro: what Pro adds, and the way to it. */
function ProSheet({ feature }: { feature: ProFeature }) {
  const { t, f, account, open } = useApp();
  const founder = foundersLeft(account) > 0;
  const pass = account.plan === 'day' || account.plan === 'week';
  return (
    <Sheet id="pro" kind="modal" title={t(`pro.${feature}.t`)} onClose={() => open(null)}>
      <div className="dlg">
        <p className="dlg__lead">{t(`pro.${feature}.d`)}</p>
        <ul className="ticks">
          {(['pl.pro.f1', 'pl.pro.f2', 'pl.pro.f3'] as const).map((k) => (
            <li key={k}>
              <Icon name="check" size={18} />
              {t(k)}
            </li>
          ))}
        </ul>
        {pass && <p className="dlg__line">{t('pro.pass')}</p>}
        <button type="button" className="btn btn--pri btn--block" onClick={() => open({ kind: 'checkout', offer: { plan: 'pro', billing: 'month' } })}>
          {founder ? t('pro.founder', { aed: f.aed(PRICE.founder) }) : t('pro.choose', { aed: f.aed(PRICE.pro) })}
        </button>
        <a className="btn btn--text btn--block" href={PRICING_HREF} onClick={() => open(null)}>
          {t('pro.plans')}
        </a>
      </div>
    </Sheet>
  );
}

function SignUp({ car }: { car?: string }) {
  const { t, open, signUp, soon } = useApp();
  const [email, setEmail] = useState('');
  return (
    <Sheet id="signup" kind="modal" title={t(car ? 'acc.titleCar' : 'acc.title')} onClose={() => open(null)}>
      <form
        className="dlg"
        onSubmit={(e) => {
          e.preventDefault();
          signUp(car);
        }}
      >
        <ul className="ticks">
          {(['acc.b1', 'acc.b2', 'acc.b3'] as const).map((k) => (
            <li key={k}>
              <Icon name="check" size={18} />
              {t(k)}
            </li>
          ))}
        </ul>
        <label className="field" htmlFor="su-email">
          <span className="field__l">{t('acc.email')}</span>
          <input
            id="su-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t('acc.emailPh')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn--pri btn--block">
          {t(car ? 'acc.createCar' : 'acc.create')}
        </button>
        <p className="dlg__alt">
          {t('acc.have')}{' '}
          <button type="button" className="link" onClick={soon}>
            {t('nav.login')}
          </button>
        </p>
        <p className="dlg__proto">{t('acc.proto')}</p>
      </form>
    </Sheet>
  );
}

function Checkout({ offer }: { offer: Offer }) {
  const { t, f, account, buy, open } = useApp();
  const price = priceOf(offer, account);
  const founder = isFounderOffer(offer, account);
  const pass = isPass(offer.plan);
  const yearly = offer.plan === 'pro' && offer.billing === 'year';
  const name = offer.plan === 'pro' ? `${t('plan.pro')} · ${t(yearly ? 'pl.yearly' : 'pl.monthly')}` : t(`plan.${offer.plan}`);
  const per = pass ? t('pl.once') : yearly ? t('pl.year') : t('pl.month');
  const terms = pass ? t('pay.once') : yearly ? t('pay.yearly') : t('pay.monthly');

  return (
    <Sheet id="checkout" kind="modal" title={t('pay.title')} onClose={() => open(null)}>
      <div className="dlg">
        <div className="order">
          <div className="order__row">
            <span className="order__name">{name}</span>
            <span className="order__price num">
              {founder && <s>{f.aed(PRICE.pro)}</s>}
              <b>{f.aed(price)}</b>
              <small>{per}</small>
            </span>
          </div>
          {founder && (
            <p className="order__perk">
              <Icon name="star" size={16} />
              {t('pay.founder')}
            </p>
          )}
          {yearly && (
            <p className="order__perk">
              <Icon name="check" size={16} />
              {t('pl.save')} · {t('pl.perMonth', { aed: f.aed(Math.round(PRICE.proYear / 12)) })}
            </p>
          )}
          <p className="order__terms">{terms}</p>
          <div className="order__total">
            <span>{t('pay.total')}</span>
            <b className="num">{f.aed(price)}</b>
          </div>
        </div>

        <div className="pay d-only">
          <button type="button" className="btn btn--pri btn--block" onClick={() => buy(offer)}>
            <Icon name="card" size={18} />
            {t('pay.card', { aed: f.aed(price) })}
          </button>
          <p className="dlg__note">{t('pay.cardNote')}</p>
        </div>
        <div className="pay m-only">
          <p className="lbl">{t('pay.app')}</p>
          <button type="button" className="btn btn--pri btn--block" onClick={() => buy(offer)}>
            {t('pay.apple')}
          </button>
          <button type="button" className="btn btn--line btn--block" onClick={() => buy(offer)}>
            {t('pay.google')}
          </button>
          <p className="dlg__note">{t('pay.appNote')}</p>
        </div>
        <p className="dlg__proto">{t('pay.proto')}</p>
      </div>
    </Sheet>
  );
}

function AccountSheet() {
  const { t, f, account, open, logOut } = useApp();
  const freeCar = account.freeCar ? CAR_BY_ID.get(account.freeCar) : undefined;
  const paid = isPaid(account.plan);
  const plan = t(`plan.${account.plan}`) + (account.plan === 'pro' && account.billing === 'year' ? ` · ${t('pl.yearly')}` : '');
  return (
    <Sheet id="acct" kind="modal" title={t('acc.sheet')} onClose={() => open(null)}>
      <div className="dlg">
        <dl className="acctbox">
          <div>
            <dt className="lbl">{t('acc.plan')}</dt>
            <dd className={cx('acctbox__plan', paid && 'is-paid')}>{plan}</dd>
          </div>
        </dl>
        <p className="dlg__line">{paid ? t('acc.allOpen') : freeCar ? t('acc.freeOn', { name: freeCar.name }) : t('acc.freeLeft')}</p>
        {account.founder && <p className="dlg__line">{t('acc.founder', { aed: f.aed(PRICE.founder) })}</p>}
        <a className="btn btn--line btn--block" href={PRICING_HREF} onClick={() => open(null)}>
          {t('acc.seePlans')}
        </a>
        <button type="button" className="btn btn--text btn--block" onClick={logOut}>
          {t('acc.logout')}
        </button>
      </div>
    </Sheet>
  );
}
