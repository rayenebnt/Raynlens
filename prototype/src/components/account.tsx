import { useState } from 'react';
import { accountErrKey, FX_LEVELS, MESSAGES_HREF, PRICING_HREF, useApp, type DemoPlan, type Offer, type ProFeature, type Then } from '../lib/app';
import { ACCOUNTS_ON, goPay } from '../lib/account';
import type { Key } from '../lib/i18n';
import { foundersLeft, isFounderOffer, isPass, PRICE, priceOf } from '../lib/plans';
import { MineSheet } from '../screens/list/Mine';
import { SoldSheet, WonSheet } from '../screens/Bought';
import { RuleSheet } from './RuleSheet';
import { AuthSheet } from './auth';
import { Icon } from './bits';
import { Sheet } from './chrome';

// ---------------------------------------------------------------- the prototype switch (not part of the product)

const DEMO: DemoPlan[] = ['visitor', 'free', 'pro', 'merchant'];

export function DemoBar() {
  // With real accounts, the site is no prototype: no switch.
  if (ACCOUNTS_ON) return null;
  return <DemoSwitch />;
}

function DemoSwitch() {
  const { t, account, viewAs, fx, setFx } = useApp();
  // A pass is none of the four: no button is pressed then.
  const now = account.plan;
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
          {DEMO.map((p) => (
            <button key={p} type="button" aria-pressed={now === p} onClick={() => viewAs(p)}>
              <span aria-hidden="true">{t(`demo.${p}S`)}</span>
              <span className="sr">{t(`demo.${p}`)}</span>
            </button>
          ))}
        </div>
        {/* The gain effects, to compare: none (the site before) or discreet. */}
        <div className="demo__fx">
          <span className="demo__as" id="demo-fx">
            {t('fx.label')}
          </span>
          <div className="demo__seg" role="group" aria-labelledby="demo-fx">
            {FX_LEVELS.map((l) => (
              <button key={l} type="button" aria-pressed={fx === l} onClick={() => setFx(l)}>
                {t(`fx.${l}`)}
              </button>
            ))}
          </div>
        </div>
        <a className="demo__link d-only" href={MESSAGES_HREF}>
          <Icon name="chat" size={16} />
          {t('ms.demoLink')}
        </a>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- dialogs: sign up or log in, checkout, Pro, alerts

export function Dialogs() {
  const { dialog, open } = useApp();
  if (!dialog) return null;
  if (dialog.kind === 'signup') return <AuthSheet start="signup" car={dialog.car} why={dialog.why} offer={dialog.offer} then={dialog.then} />;
  if (dialog.kind === 'login') return <AuthSheet start="login" />;
  if (dialog.kind === 'checkout') return <Checkout offer={dialog.offer} then={dialog.then} />;
  if (dialog.kind === 'pro') return <ProSheet feature={dialog.feature} />;
  if (dialog.kind === 'mine') return <MineSheet onClose={() => open(null)} />;
  if (dialog.kind === 'won') return <WonSheet id={dialog.car} />;
  if (dialog.kind === 'sold') return <SoldSheet id={dialog.car} />;
  return <RuleSheet rule={dialog.rule} />;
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
        <button
          type="button"
          className="btn btn--pri btn--block"
          onClick={() => open({ kind: 'checkout', offer: { plan: 'pro', billing: 'month' }, then: feature === 'mine' ? 'mine' : undefined })}
        >
          {founder ? t('pro.founder', { aed: f.aed(PRICE.founder) }) : t('pro.choose', { aed: f.aed(PRICE.pro) })}
        </button>
        <a className="btn btn--text btn--block" href={PRICING_HREF} onClick={() => open(null)}>
          {t('pro.plans')}
        </a>
      </div>
    </Sheet>
  );
}

function Checkout({ offer, then }: { offer: Offer; then?: Then }) {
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

        {ACCOUNTS_ON ? (
          <PayReal offer={offer} then={then} price={price} />
        ) : (
          <>
            <div className="pay d-only">
              <button type="button" className="btn btn--pri btn--block" onClick={() => buy(offer, 'card')}>
                <Icon name="card" size={18} />
                {t('pay.card', { aed: f.aed(price) })}
              </button>
              <p className="dlg__note">{t('pay.cardNote')}</p>
            </div>
            <div className="pay m-only">
              <p className="lbl">{t('pay.app')}</p>
              <button type="button" className="btn btn--pri btn--block" onClick={() => buy(offer, 'apple')}>
                {t('pay.apple')}
              </button>
              <button type="button" className="btn btn--line btn--block" onClick={() => buy(offer, 'google')}>
                {t('pay.google')}
              </button>
              <p className="dlg__note">{t('pay.appNote')}</p>
            </div>
            <p className="dlg__proto">{t('pay.proto')}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Real accounts: Stripe's secure page takes the payment (card, Apple Pay, Google Pay). A visitor makes their account
 * first, and comes back here. A subscriber who changes plan goes to Stripe's portal, which shows the difference to pay.
 */
function PayReal({ offer, then, price }: { offer: Offer; then?: Then; price: number }) {
  const { t, f, lang, account, open } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Key | ''>('');
  const subscribed = account.plan === 'pro' || account.plan === 'merchant';
  const mine = account.plan === offer.plan && (offer.plan !== 'pro' || account.billing === offer.billing);
  const changing = subscribed && !isPass(offer.plan);
  if (mine || (subscribed && isPass(offer.plan))) {
    return (
      <div className="pay">
        <p className="dlg__line">{t(mine ? 'rx.mine' : 'rx.subscribed')}</p>
        <button type="button" className="btn btn--line btn--block" onClick={() => open(null)}>
          {t('ac.ok')}
        </button>
      </div>
    );
  }
  const pay = async () => {
    if (account.plan === 'visitor') return open({ kind: 'signup', offer, then });
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      // The browser leaves for Stripe's page: the button stays busy until then.
      await goPay(offer, lang, then);
    } catch (e) {
      setBusy(false);
      setErr(accountErrKey(e));
    }
  };
  return (
    <div className="pay">
      <button
        type="button"
        className="btn btn--pri btn--block"
        data-send={busy ? 'busy' : undefined}
        aria-busy={busy || undefined}
        onClick={() => void pay()}
      >
        <Icon name="card" size={18} />
        {changing ? t('rx.change') : t('rx.pay', { aed: f.aed(price) })}
      </button>
      {err && (
        <p className="fielderr" role="alert">
          {t(err)}
        </p>
      )}
      <p className="dlg__note">{t(changing ? 'rx.changeNote' : 'rx.payNote')}</p>
    </div>
  );
}
