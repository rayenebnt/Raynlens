import { createContext, useContext, type ReactNode } from 'react';
import { CAR_BY_ID, isUsual, type Car } from '../../lib/data';
import { lotHref, PRICING_HREF, useApp, type Paid } from '../../lib/app';
import { priceOf } from '../../lib/plans';
import { Icon } from '../../components/bits';

// Screen 5: what a visitor or a free account sees in place of the advice. The free analysis first, then the offers.

/** Elsewhere than on the site (the extension's panel), what shows in place of the offers. */
export const UnlockAs = createContext<((car: Car) => ReactNode) | null>(null);

export function Unlock({ car }: { car: Car }) {
  const other = useContext(UnlockAs);
  return other ? <>{other(car)}</> : <Offers car={car} />;
}

function Offers({ car }: { car: Car }) {
  const { t, account, spendFree } = useApp();
  const usedOn = account.freeCar && account.freeCar !== car.id ? CAR_BY_ID.get(account.freeCar) : undefined;
  const visitor = account.plan === 'visitor';

  return (
    <div className="unlock" id="unlock" tabIndex={-1}>
      <div className="unlock__head">
        <span className="unlock__ic">
          <Icon name="lock" size={18} />
        </span>
        <div>
          <h3 className="unlock__t">{t('lock.title')}</h3>
          <p className="unlock__lead">{t(isUsual(car) ? 'us.lead' : 'lock.lead')}</p>
        </div>
      </div>

      {usedOn ? (
        <p className="unlock__used">
          {t('lock.used', { name: usedOn.name })} <a href={lotHref(usedOn.id)}>{t('lock.openUsed')}</a>
        </p>
      ) : (
        <div className="unlock__free">
          <button type="button" className="btn btn--pri" onClick={() => spendFree(car.id)}>
            {t('lock.free')}
          </button>
          <p className="unlock__note">{t(visitor ? 'lock.freeNoteVisitor' : 'lock.freeNote')}</p>
        </div>
      )}

      <p className="unlock__or lbl">{t('lock.or')}</p>
      <ul className="offers">
        <OfferRow plan="day" text={t('lock.day')} />
        <OfferRow plan="week" text={t('lock.week')} />
        <OfferRow plan="pro" text={t('lock.pro')} />
      </ul>
      <a className="btn btn--text btn--sm unlock__all" href={PRICING_HREF}>
        {t('lock.compare')}
        <Icon name="right" size={16} />
      </a>
    </div>
  );
}

function OfferRow({ plan, text }: { plan: Paid; text: string }) {
  const { t, f, account, open } = useApp();
  const offer = { plan, billing: 'month' as const };
  const price = priceOf(offer, account);
  const pro = plan === 'pro';
  return (
    <li>
      <button type="button" className={`offer${pro ? ' is-pro' : ''}`} onClick={() => open({ kind: 'checkout', offer })}>
        <span className="offer__main">
          <span className="offer__name">
            {t(`plan.${plan}`)}
            {pro && <span className="offer__tag">{t('pl.pro.tag')}</span>}
          </span>
          <span className="offer__d">{text}</span>
        </span>
        <span className="offer__price num">
          <b>{f.aed(price)}</b>
          <small>{pro ? t('pl.month') : t('pl.once')}</small>
        </span>
      </button>
    </li>
  );
}
