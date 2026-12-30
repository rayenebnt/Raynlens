import { VALUED, type Valued } from '../lib/data';
import { dayIdOf, firstDay, noonOf } from '../lib/sales';
import { CALENDAR_HREF, EXTENSION_HREF, GUIDE_HREF, isPro, lotHref, METHOD_HREF, PRICING_HREF, SALE_HREF, SAMPLE_LOT, useApp } from '../lib/app';
import type { Key } from '../lib/i18n';
import { BandChip, Icon, type IconName } from '../components/bits';
import { Logo } from '../components/Logo';
import { CarPhoto } from '../components/CarPhoto';
import { PRICE } from '../lib/plans';
import { CarMeta } from './list/model';
import { CostFig, MaxFig, ProfitFig, ValueFrom } from './car/parts';
import { GainTape, Podium } from './Gain';
import { HomeLive } from './HomeLive';

// Screen 1: the sales under way, then the promise with an example verdict, the best deals of the next sale, how it works, the extension and the
// price in two short cards, and the questions.

export function Home() {
  const { t, f, account, open } = useApp();
  // None while no car of the site has a value: the page does without its example.
  const ex: Valued | undefined = VALUED.find((c) => c.id === SAMPLE_LOT) ?? VALUED[0];
  const visitor = account.plan === 'visitor';
  const signUp = () => open({ kind: 'signup' });

  return (
    <main id="main" className="home">
      <HomeLive />
      <GainTape scope="next" />
      <section className="hero" aria-labelledby="page-title">
        <div className="wrap hero__in">
          <div className="hero__text">
            <p className="hero__brand">
              <Logo size={30} />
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
          {ex && <ExampleCard car={ex} />}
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
          <p className="how__first">
            {t('gd.first')}
            <a className="btn btn--text btn--sm" href={GUIDE_HREF}>
              {t('gd.firstCta')}
              <Icon name="right" size={16} />
            </a>
          </p>
        </div>
      </section>

      <div className="home__sec">
        <div className="wrap duo">
          <Duo icon="puzzle" title={t('xs.home.t')} text={t('xs.home.d')} href={EXTENSION_HREF} cta={t('xs.home.cta')} />
          {/* The price, for those who have no Pro yet. */}
          {!isPro(account.plan) && <Duo icon="gauge" title={t('ins.t')} text={t('ins.d', { aed: f.aed(PRICE.pro) })} href={PRICING_HREF} cta={t('ins.cta')} />}
        </div>
      </div>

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
    </main>
  );
}

/** The verdict of the example car, as at the top of its analysis page: its word, then the three figures. */
function ExampleCard({ car }: { car: Valued }) {
  const { t } = useApp();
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
          <p className="excard__meta num">{t('h.exLot', { id: car.num, city: car.city ? t(`city.${car.city}`) : t('house') })}</p>
        </div>
      </div>
      <dl className="figs">
        <MaxFig car={car} />
        <CostFig car={car} />
        <ProfitFig car={car} />
      </dl>
      <ValueFrom car={car} more={false} />
      <a className="btn btn--text btn--sm excard__more" href={lotHref(car.id)}>
        {t('ex.open')}
        <Icon name="right" size={16} />
      </a>
    </aside>
  );
}

/** A short card: what it is, in a line, and the way to it. */
function Duo({ icon, title, text, href, cta }: { icon: IconName; title: string; text: string; href: string; cta: string }) {
  return (
    <aside className="duo__card">
      <span className="duo__ic">
        <Icon name={icon} size={22} />
      </span>
      <div className="duo__main">
        <h2 className="duo__t">{title}</h2>
        <p className="duo__d">{text}</p>
        <a className="btn btn--text btn--sm duo__more" href={href}>
          {cta}
          <Icon name="right" size={16} />
        </a>
      </div>
    </aside>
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
