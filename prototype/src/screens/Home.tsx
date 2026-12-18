import { VALUED, type Valued } from '../lib/data';
import { discountOf, NEGOTIATION } from '../lib/money';
import { dayIdOf, firstDay, noonOf } from '../lib/sales';
import { CALENDAR_HREF, cx, lotHref, METHOD_HREF, PRICING_HREF, SALE_HREF, SAMPLE_LOT, useApp } from '../lib/app';
import type { Key } from '../lib/i18n';
import { BandChip, Icon, Logo, type IconName } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Inspect, PlanCards } from './plans';
import { RoomMeter } from './list/ListPicks';
import { CarMeta } from './list/model';
import { ExtensionBand } from './Extension';
import { GainTape, Podium } from './Gain';
import { Roll } from '../components/fx';

// Screen 1: the promise, how it works, an example analysis, the extension, the plans, the questions, and the way in.

export function Home() {
  const { t, account, open } = useApp();
  const ex = VALUED.find((c) => c.id === SAMPLE_LOT) ?? VALUED[0];
  const visitor = account.plan === 'visitor';
  const signUp = () => open({ kind: 'signup' });

  return (
    <main id="main" className="home">
      <GainTape scope="next" />
      <section className="hero" aria-labelledby="page-title">
        <div className="wrap hero__in">
          <div className="hero__text">
            <p className="hero__brand">
              <Logo size={40} />
              <span className="hero__word">RAYNLENS</span>
              <span className="hero__slogan">{t('foot.tag')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('h.title')}
            </h1>
            <p className="hero__lead">{t('h.lead')}</p>
            <div className="hero__ctas">
              {visitor ? (
                <button type="button" className="btn btn--pri btn--lg" onClick={signUp}>
                  {t('h.cta')}
                </button>
              ) : (
                <a className="btn btn--pri btn--lg" href={CALENDAR_HREF}>
                  {t('cal.title')}
                </a>
              )}
              <a className="btn btn--line btn--lg" href={SALE_HREF}>
                {t('h.cta2')}
                <Icon name="right" size={18} />
              </a>
            </div>
            <p className="hero__note">{visitor ? t('h.note') : <SaleNote />}</p>
          </div>
          <ExampleCard car={ex} />
        </div>
      </section>

      <Podium />

      <section className="how" aria-labelledby="how-t">
        <div className="wrap">
          <h2 className="home__t" id="how-t">
            {t('how.t')}
          </h2>
          <ol className="steps">
            {(
              [
                ['calendar', 'how.1'],
                ['gauge', 'how.2'],
                ['gavel', 'how.3'],
              ] as [IconName, string][]
            ).map(([icon, k]) => (
              <li key={k} className="step">
                <span className="step__ic">
                  <Icon name={icon} size={24} />
                </span>
                <h3 className="step__t">{t(`${k}.t` as Key)}</h3>
                <p className="step__d">{t(`${k}.d` as Key)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <ExampleMath car={ex} />

      <ExtensionBand />

      <section className="home__sec" aria-label={t('ins.t')}>
        <div className="wrap">
          <Inspect
            action={
              <a className="btn btn--line" href={PRICING_HREF}>
                {t('ins.cta')}
              </a>
            }
          />
        </div>
      </section>

      <section className="home__sec" aria-labelledby="hp-t">
        <div className="wrap">
          <header className="home__head">
            <h2 className="home__t" id="hp-t">
              {t('hp.t')}
            </h2>
            <p className="home__lead">{t('hp.lead')}</p>
          </header>
          <PlanCards idp="hp" />
          <p className="home__more">
            <a className="btn btn--text" href={PRICING_HREF}>
              {t('hp.all')}
              <Icon name="right" size={16} />
            </a>
          </p>
        </div>
      </section>

      <section className="home__sec" aria-labelledby="faq-t">
        <div className="wrap faq">
          <h2 className="home__t" id="faq-t">
            {t('faq.t')}
          </h2>
          <div className="faq__list">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <details key={n} className="qa">
                <summary>
                  {t(`faq.${n}.q` as Key)}
                  <Icon name="down" size={18} />
                </summary>
                <p>{t(`faq.${n}.a` as Key)}</p>
              </details>
            ))}
            <p className="faq__more">
              <a className="btn btn--text" href={METHOD_HREF}>
                {t('me.faqLink')}
                <Icon name="right" size={16} />
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="endcta" aria-labelledby="end-t">
        <div className="wrap endcta__in">
          <div>
            <h2 className="endcta__t" id="end-t">
              {t('end.t')}
            </h2>
            <p className="endcta__d">{t('end.d')}</p>
          </div>
          {visitor ? (
            <button type="button" className="btn btn--pri btn--lg" onClick={signUp}>
              {t('h.cta')}
            </button>
          ) : (
            <a className="btn btn--pri btn--lg" href={CALENDAR_HREF}>
              {t('cal.title')}
            </a>
          )}
        </div>
      </section>
    </main>
  );
}

/** The verdict of the example car, as on its analysis page. */
function ExampleCard({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];
  return (
    <aside className="excard" aria-labelledby="ex-card-t">
      <header className="excard__head">
        <p className="lbl" id="ex-card-t">
          {t('h.ex')}
        </p>
        <BandChip band={car.band} />
      </header>
      <div className="excard__car">
        <div className="excard__img">
          <CarPhoto car={car} />
        </div>
        <div className="excard__id">
          <p className="excard__name">{car.name}</p>
          <p className="excard__meta num">
            <CarMeta car={car} />
          </p>
          <p className="excard__meta num">{t('h.exLot', { id: car.id, city: car.city ? t(`city.${car.city}`) : t('house') })}</p>
        </div>
      </div>
      <dl className="kpis">
        <div className="kpi kpi--max">
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd>
            <b className="num">{f.aed(car.maxBid)}</b>
            <small>{t('v.maxHint')}</small>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.profit')}</dt>
          <dd>
            <b className={cx('num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>
              <Roll value={car.profit} format={(n) => f.aed(n, true)} />
            </b>
            <small className="num">{f.pct(car.margin)}</small>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.score')}</dt>
          <dd>
            <b className="num">
              <Roll value={car.score} format={String} />
              <span className="kpi__of">/100</span>
            </b>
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
          </dd>
        </div>
      </dl>
      <a className="btn btn--text btn--sm excard__more" href={lotHref(car.id)}>
        {t('ex.open')}
        <Icon name="right" size={16} />
      </a>
    </aside>
  );
}

/** Resale value = buyer's discount + current bid + costs + profit, then the max bid that keeps the margin. */
function ExampleMath({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const discount = discountOf(car.resale);
  const whole = Math.max(car.resale, discount + car.bid + car.costs);
  const part = (v: number) => `${(Math.max(0, v) / whole) * 100}%`;
  return (
    <section className="home__sec exm" aria-labelledby="exm-t">
      <div className="wrap">
        <header className="home__head">
          <h2 className="home__t" id="exm-t">
            {t('ex.t')}
          </h2>
          <p className="home__lead">{t('ex.lead', { id: car.id, name: car.name })}</p>
        </header>
        <div className="exm__grid">
          <div className="exm__calc">
            <div
              className="split"
              role="img"
              aria-label={t('ex.fig', { bid: f.aed(car.bid), neg: f.aed(discount), costs: f.aed(car.costs), profit: f.aed(car.profit) })}
            >
              <i className="split__neg" style={{ width: part(discount) }} />
              <i className="split__likely" style={{ width: part(car.bid) }} />
              <i className="split__costs" style={{ width: part(car.costs) }} />
              <i className="split__profit" style={{ width: part(car.profit) }} />
            </div>
            <dl className="exm__rows">
              <div className="exm__row is-total">
                <dt>
                  {t('ex.resale')}
                  <small>{t('ex.resaleD', { n: car.compsTotal })}</small>
                </dt>
                <dd className="num">{f.aed(car.resale)}</dd>
              </div>
              <div className="exm__row">
                <dt>
                  <i className="sw sw--neg" aria-hidden="true" />− {t('ex.neg')}
                  <small>{t('ex.negD', { pct: f.share(NEGOTIATION) })}</small>
                </dt>
                <dd className="num">{f.aed(-discount)}</dd>
              </div>
              <div className="exm__row">
                <dt>
                  <i className="sw sw--likely" aria-hidden="true" />− {t('ex.likely')}
                  <small>{t('ex.likelyD')}</small>
                </dt>
                <dd className="num">{f.aed(-car.bid)}</dd>
              </div>
              <div className="exm__row">
                <dt>
                  <i className="sw sw--costs" aria-hidden="true" />− {t('ex.costs')}
                  <small>{t('ex.costsD')}</small>
                </dt>
                <dd className="num">{f.aed(-car.costs)}</dd>
              </div>
              <div className={cx('exm__row is-profit', car.profit < 0 && 'is-loss')}>
                <dt>
                  <i className="sw sw--profit" aria-hidden="true" />= {t('ex.profit')}
                </dt>
                <dd className="num">
                  {f.aed(car.profit, true)}
                  <small>{f.pct(car.margin)}</small>
                </dd>
              </div>
            </dl>
          </div>
          <div className="exm__max">
            <p className="lbl">{t('ex.max')}</p>
            <p className="exm__maxv num">{f.aed(car.maxBid)}</p>
            <p className="exm__maxd">{t('ex.maxD')}</p>
            <div className="exm__now">
              <p className="exm__bid">
                <span>{t('car.currentBid')}</span>
                <b className="num">{f.aed(car.bid)}</b>
              </p>
              <RoomMeter car={car} />
            </div>
            <a className="btn btn--line" href={lotHref(car.id)}>
              {t('ex.open')}
              <Icon name="right" size={16} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Signed in: today's sales, every house's, or the next day's when nothing is left today. */
function SaleNote() {
  const { t, f } = useApp();
  const now = Date.now();
  const sale = firstDay(now);
  if (!sale) return <>{t('h.note')}</>;
  const vars = { n: sale.cars, good: sale.good, day: f.day(noonOf(sale.id)) };
  return <>{sale.id === dayIdOf(now) ? t('h.today', vars) : t('h.nextSale', vars)}</>;
}
