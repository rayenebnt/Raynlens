import { useState, type ReactNode } from 'react';
import { adviceOf, byEarly, CARS, isEarly, isValued, VALUED, type Band, type Valued } from '../lib/data';
import { cx, emailOf, EXTENSION_HREF, isPro, load, lotHref, PRICING_HREF, save, SAMPLE_LOT, useApp } from '../lib/app';
import { dayIdOf } from '../lib/sales';
import type { Key } from '../lib/i18n';
import { foundersLeft, PRICE } from '../lib/plans';
import { BandChip, BandIcon, Icon, Logo, ScoreBadge, type IconName } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Hide, Locked } from '../components/lock';
import { TotalCost } from './car/parts';

// The browser extension: what it shows on Emirates Auction, and the way to add it. It comes with the subscriptions
// (Pro and Merchant): their accounts add it from here, the other plans see what it takes. Adding it is simulated: in the
// real product the button opens its page on the Chrome Web Store, where it is unlisted (reached only by this page's link),
// and it connects to the account the person is signed in with.

/** Emirates Auction's cars, for the button of a connected extension. */
const EA_MOTORS = 'https://www.emiratesauction.com/motors';
const MH_CARS = 'https://marhabaauctions.com/vehicles';

const EXT_KEY = 'raynlens.ext';

/** The extension as the site sees it (simulated): connected to this account or not. It keeps the address it was added with. */
export function useExtension() {
  const { account } = useApp();
  const [linked, setLinked] = useState<string | null>(() => load<string | null>(EXT_KEY, null));
  const email = emailOf(account);
  const set = (v: string | null) => {
    setLinked(v);
    save(EXT_KEY, v);
  };
  return {
    /** Added from a Pro or Merchant account, and still connected to it. */
    on: isPro(account.plan) && linked === email,
    connect: () => set(email),
    disconnect: () => set(null),
  };
}

/** The example car of the site: open to every plan, so its figures can show here. */
const sample = (): Valued => VALUED.find((c) => c.id === SAMPLE_LOT) ?? VALUED[0];

export function ExtensionPage() {
  const { t } = useApp();
  const car = sample();
  return (
    <main id="main" className="xsp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('xs.k')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('xs.title')}
            </h1>
            <p className="cal__lead">{t('xs.lead')}</p>
            <ul className="xsmeta">
              <li>
                <Icon name="puzzle" size={16} />
                {t('xs.m1')}
              </li>
              <li>
                <Icon name="check" size={16} />
                {t('xs.m2')}
              </li>
              <li>
                <Icon name="shield" size={16} />
                {t('x.legal')}
              </li>
            </ul>
          </div>
        </div>
      </section>

      <div className="wrap albody xsbody">
        <div className="almain">
          <Feature n={1}>
            <BadgeShot car={car} />
          </Feature>
          <Feature n={2}>
            <BoxShot car={car} />
          </Feature>
          <Feature n={3}>
            <PanelShot />
          </Feature>
          <How />
          <Faq />
        </div>
        <aside className="alside xsside" aria-label={t('xs.acc.k')}>
          <Access />
        </aside>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- what it shows

function Feature({ n, children }: { n: 1 | 2 | 3; children: ReactNode }) {
  const { t } = useApp();
  return (
    <section className="xsf" aria-labelledby={`xsf-${n}`}>
      <div className="xsf__vis">{children}</div>
      <div className="xsf__txt">
        <p className="lbl">{t(`xs.f${n}.k` as Key)}</p>
        <h2 className="xsf__t" id={`xsf-${n}`}>
          {t(`xs.f${n}.t` as Key)}
        </h2>
        <p className="xsf__d">{t(`xs.f${n}.d` as Key)}</p>
      </div>
    </section>
  );
}

/** The mark the extension pins on a car's photo: score, verdict, max bid. */
function XBadge({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const label = `${t('score.aria', { score: car.score, band: t(`band.${car.band}`) })} · ${t('v.maxBid')} ${f.aed(car.maxBid)}`;
  return (
    <span className={cx('xsb', `is-${car.band}`)} role="img" aria-label={label}>
      <Logo size={14} />
      <span className="xsb__sc num">
        <BandIcon band={car.band} />
        {car.score}
      </span>
      <span className="xsb__lb">{t(`bandShort.${car.band}`)}</span>
      <span className="xsb__mx num">
        <small>{t('x.max')}</small> {f.k(car.maxBid)}
      </span>
    </span>
  );
}

/** A car's photo as on a list of Emirates Auction, with the extension's mark. */
export function BadgeShot({ car }: { car: Valued }) {
  return (
    <figure className="xshot">
      <CarPhoto car={car} />
      <span className="xshot__pin">
        <XBadge car={car} />
      </span>
      <figcaption className="xshot__cap">
        <b>{car.name}</b>
        <span className="num">{car.year ?? ''}</span>
      </figcaption>
    </figure>
  );
}

/** The box the extension adds under the bid of a lot's page, as it shows for the example car. */
function BoxShot({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const lit = Math.max(1, Math.round(car.score / 10));
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];
  const max = f.aed(car.maxBid);
  const advice = {
    good: () => t('adv.good', { max, profit: f.aed(car.profit) }),
    thin: () => t('adv.thin', { max, profit: f.aed(car.profit) }),
    loss: () => t(car.repairs?.basis === 'report' ? 'adv.lossRep' : car.repairs?.basis === 'typical' ? 'adv.lossTyp' : 'adv.loss'),
    over: () => t('adv.over', { max }),
    unsure: () => t('adv.unsure', { max }),
    early: () => t('adv.early', { max }),
  }[adviceOf(car)]();
  return (
    <section className={cx('verdict xsbox', `is-${car.band}`)} aria-label={t('x.boxLabel')}>
      <header className="verdict__head">
        <span className="xsbox__brand">
          <Logo size={22} />
          Raynlens
        </span>
        <BandChip band={car.band} />
      </header>
      <TotalCost car={car} more={false} />
      <dl className="kpis">
        <div className="kpi kpi--max">
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd>
            <b className="num">{max}</b>
            <small>{t(car.repairs ? 'v.maxHintRep' : 'v.maxHint')}</small>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.profit')}</dt>
          {isEarly(car) ? (
            <dd>
              <b>{t('v.early')}</b>
              <small>{t('v.earlyHint')}</small>
            </dd>
          ) : (
            <dd>
              <b className={cx('num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>{f.aed(car.profit, true)}</b>
              <small className="num">
                {f.pct(car.margin)} · {t('v.profitAt', { aed: f.aedK(car.bid) })}
              </small>
            </dd>
          )}
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.score')}</dt>
          <dd>
            <b className="num">
              {car.score}
              <span className="kpi__of">/100</span>
            </b>
            <span className="segs" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={cx(i < lit && 'on')} />
              ))}
            </span>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.conf')}</dt>
          <dd>
            <b className="kpi__conf">
              {t(`conf.${car.conf}`)}
              <span className={cx('cbars', `c${bars}`)} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </b>
            <small className="num">{t('v.confHint', { n: car.compsTotal })}</small>
          </dd>
        </div>
      </dl>
      <p className="advice">{advice}</p>
      <p className="xsbox__live num">
        <i className="xsdot" aria-hidden="true" />
        {t('x.live', { aed: f.aed(car.bid) })}
      </p>
      <a className="btn btn--pri btn--block" href={lotHref(car.id)}>
        {t('x.open')}
        <Icon name="right" size={18} />
      </a>
    </section>
  );
}

const RANK: Record<Band, number> = { good: 0, fair: 1, risky: 2, none: 3 };

/** The browser with the side panel open beside a list: the button's count of good deals, then the list's best cars. */
function PanelShot() {
  const { t, f, canSee } = useApp();
  // A list as Emirates Auction shows it: the cars of the first day of the sale.
  // A page of Emirates Auction: the extension marks its lots only.
  const ea = CARS.filter((c) => c.house === 'ea');
  const first = dayIdOf(Math.min(...ea.map((c) => c.endsAt)));
  const page = ea.filter((c) => dayIdOf(c.endsAt) === first);
  const good = page.filter((c) => c.band === 'good').length;
  const top = page
    .filter(isValued)
    .sort((a, b) => RANK[a.band] - RANK[b.band] || byEarly(a, b) || b.score - a.score)
    .slice(0, 3);
  return (
    <div className="xsweb">
      <div className="xsweb__bar" aria-hidden="true">
        <span className="xsweb__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="xsweb__url" />
        <span className="xsweb__ext">
          <Icon name="puzzle" size={16} />
        </span>
        <span className="xsweb__me">
          <Logo size={18} />
          {good > 0 && <b className="num">{good}</b>}
        </span>
      </div>
      <div className="xsweb__body">
        <div className="xsweb__page" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="xsweb__card">
              <i />
              <i />
            </span>
          ))}
        </div>
        <div className="xsweb__side">
          <p className="xsweb__brand">
            <Logo size={16} />
            <b lang="en">RAYNLENS</b>
          </p>
          <p className="xsweb__h">{t('x.listTitle')}</p>
          <p className="xsweb__sub">{t('x.listSub', { n: page.length, good })}</p>
          <ul className="xsweb__rows">
            {top.map((c) => (
              <li key={c.id}>
                <Locked on={!canSee(c.id)}>
                  <ScoreBadge car={c} />
                  <span className="xsweb__name">{c.name}</span>
                  <span className="xsweb__max num">
                    <small>{t('x.max')}</small> <Hide>{f.k(c.maxBid)}</Hide>
                  </span>
                </Locked>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- how to get it, questions

const STEPS: [IconName, string][] = [
  ['card', 'xs.s1'],
  ['puzzle', 'xs.s2'],
  ['gavel', 'xs.s3'],
];

function How() {
  const { t } = useApp();
  return (
    <section className="xshow" aria-labelledby="xshow-t">
      <h2 className="home__t" id="xshow-t">
        {t('xs.how')}
      </h2>
      <ol className="steps">
        {STEPS.map(([icon, k]) => (
          <li key={k} className="step">
            <span className="step__ic">
              <Icon name={icon} size={24} />
            </span>
            <h3 className="step__t">{t(`${k}.t` as Key)}</h3>
            <p className="step__d">{t(`${k}.d` as Key)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Faq() {
  const { t } = useApp();
  return (
    <section className="faq xsfaq" aria-labelledby="xsfaq-t">
      <h2 className="home__t" id="xsfaq-t">
        {t('faq.t')}
      </h2>
      <div className="faq__list">
        {[1, 2, 3, 4, 5].map((n) => (
          <details key={n} className="qa">
            <summary>
              {t(`xs.q${n}` as Key)}
              <Icon name="down" size={18} />
            </summary>
            <p>{t(`xs.a${n}` as Key)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the way to add it, by plan

function Access() {
  const { account } = useApp();
  return isPro(account.plan) ? <Included /> : <Reserved />;
}

/** Pro and Merchant: add it (simulated), then the connected state. */
function Included() {
  const { t, account, say } = useApp();
  const ext = useExtension();
  const email = emailOf(account);
  const plan = t(`plan.${account.plan}`);
  if (ext.on) {
    return (
      <section className="alcard xsacc is-on" aria-labelledby="xsacc-t">
        <header className="xsacc__head">
          <p className="lbl">{t('xs.acc.k')}</p>
          <span className="xsacc__chip is-on">
            <i className="xsdot" aria-hidden="true" />
            {t('xs.onChip')}
          </span>
        </header>
        <div>
          <h2 className="alcard__t" id="xsacc-t">
            {t('xs.onT')}
          </h2>
          <p className="alcard__sub">{t('xs.onD', { email })}</p>
        </div>
        <a className="btn btn--pri btn--block" href={EA_MOTORS} target="_blank" rel="noopener noreferrer">
          {t('xs.openEa')}
          <Icon name="ext" size={18} />
        </a>
        <a className="btn btn--block" href={MH_CARS} target="_blank" rel="noopener noreferrer">
          {t('xs.openMh')}
          <Icon name="ext" size={18} />
        </a>
        <button
          type="button"
          className="btn btn--text btn--block"
          onClick={() => {
            ext.disconnect();
            say(t('xs.offDone'));
          }}
        >
          {t('xs.off')}
        </button>
      </section>
    );
  }
  return (
    <section className="alcard xsacc" aria-labelledby="xsacc-t">
      <header className="xsacc__head">
        <p className="lbl">{t('xs.acc.k')}</p>
        <span className="xsacc__chip">
          <Icon name="check" size={14} />
          {t('xs.acc.in', { plan })}
        </span>
      </header>
      <div>
        <h2 className="alcard__t" id="xsacc-t">
          {t('xs.acc.t')}
        </h2>
        <p className="alcard__sub">{t('xs.acc.d')}</p>
      </div>
      <div className="xsacc__do d-only">
        <button
          type="button"
          className="btn btn--pri btn--block btn--lg"
          onClick={() => {
            ext.connect();
            say(t('xs.added'));
          }}
        >
          <Icon name="puzzle" size={20} />
          {t('xs.add')}
        </button>
        <p className="xsacc__small">{t('xs.browsers')}</p>
      </div>
      <div className="xsacc__do m-only">
        <p className="xsacc__small">{t('xs.mobile')}</p>
        <button type="button" className="btn btn--pri btn--block" onClick={() => say(t('xs.mailed', { email }))}>
          <Icon name="mail" size={18} />
          {t('xs.mail')}
        </button>
      </div>
      <p className="dlg__proto d-only">{t('xs.proto')}</p>
      <p className="dlg__proto m-only">{t('xs.protoMail')}</p>
    </section>
  );
}

/** The other plans: what it takes, and the way to Pro. */
function Reserved() {
  const { t, f, account, open } = useApp();
  const founder = foundersLeft(account) > 0;
  const plan = account.plan;
  const why = plan === 'visitor' ? 'xs.lock.visitor' : plan === 'free' ? 'xs.lock.free' : 'xs.lock.pass';
  return (
    <section className="alcard xsacc is-lock" aria-labelledby="xsacc-t">
      <span className="prolock__ic">
        <Icon name="lock" size={22} />
      </span>
      <div>
        <h2 className="alcard__t" id="xsacc-t">
          {t('xs.lock.t')}
        </h2>
        <p className="alcard__sub">{t(why)}</p>
      </div>
      <ul className="ticks">
        {(['xs.name', 'pl.pro.f1', 'pl.pro.f2'] as const).map((k) => (
          <li key={k}>
            <Icon name="check" size={18} />
            {t(k)}
          </li>
        ))}
      </ul>
      <div className="xsacc__do">
        <button type="button" className="btn btn--pri btn--block" onClick={() => open({ kind: 'checkout', offer: { plan: 'pro', billing: 'month' } })}>
          {founder ? t('pro.founder', { aed: f.aed(PRICE.founder) }) : t('pro.choose', { aed: f.aed(PRICE.pro) })}
        </button>
        <a className="btn btn--line btn--block" href={PRICING_HREF}>
          {t('pro.plans')}
        </a>
        {plan === 'visitor' && (
          <button type="button" className="btn btn--text btn--block" onClick={() => open({ kind: 'login' })}>
            {t('xs.login')}
          </button>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the band of the home page

export function ExtensionBand() {
  const { t } = useApp();
  return (
    <section className="home__sec" aria-labelledby="xsband-t">
      <div className="wrap">
        <div className="xsband">
          <div className="xsband__txt">
            <p className="lbl xsband__k">
              <Icon name="puzzle" size={16} />
              {t('xs.k')}
            </p>
            <h2 className="home__t" id="xsband-t">
              {t('xs.home.t')}
            </h2>
            <p className="home__lead">{t('xs.home.d')}</p>
            <a className="btn btn--line" href={EXTENSION_HREF}>
              {t('xs.home.cta')}
              <Icon name="right" size={18} />
            </a>
          </div>
          <div className="xsband__vis">
            <BadgeShot car={sample()} />
          </div>
        </div>
      </div>
    </section>
  );
}
