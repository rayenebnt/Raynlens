import { FX_LEVELS, MESSAGES_HREF, PRICING_HREF, useApp, type DemoPlan, type Offer, type ProFeature } from '../lib/app';
import { foundersLeft, isFounderOffer, isPass, PRICE, priceOf } from '../lib/plans';
import { RuleSheet } from './RuleSheet';
import { AuthSheet } from './auth';
import { Icon } from './bits';
import { chime } from '../lib/fx';
import { Sheet } from './chrome';

// ---------------------------------------------------------------- the prototype switch (not part of the product)

const DEMO: DemoPlan[] = ['visitor', 'free', 'pro', 'merchant'];

export function DemoBar() {
  const { t, account, viewAs, fx, setFx, sound, setSound } = useApp();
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
        {/* The reward effects, to compare: none (the site before), Terminal (sober) and Jackpot (festive). */}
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
          {fx === 'jackpot' && (
            <button
              type="button"
              className="demo__sound"
              aria-pressed={sound}
              aria-label={t('fx.sound')}
              title={t('fx.sound')}
              onClick={() => {
                // Turning the sound on plays it once: the person hears what they chose, and the browser, asked by a
                // click, lets the page play it later.
                if (!sound) chime();
                setSound(!sound);
              }}
            >
              <Icon name={sound ? 'sound' : 'mute'} size={18} />
            </button>
          )}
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
  const { dialog } = useApp();
  if (!dialog) return null;
  if (dialog.kind === 'signup') return <AuthSheet start="signup" car={dialog.car} />;
  if (dialog.kind === 'login') return <AuthSheet start="login" />;
  if (dialog.kind === 'checkout') return <Checkout offer={dialog.offer} />;
  if (dialog.kind === 'pro') return <ProSheet feature={dialog.feature} />;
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
      </div>
    </Sheet>
  );
}
