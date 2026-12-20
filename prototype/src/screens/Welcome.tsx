import { useMemo, useState } from 'react';
import { CAR_BY_ID, CARS, isOpen, isValued, VALUED, type Valued } from '../lib/data';
import { lotText } from '../lib/house';
import { ACCOUNT_HREF, emailOf, isPaid, isPro, lotHref, PRICING_HREF, SALE_HREF, SAMPLE_LOT, useApp } from '../lib/app';
import { loadSaleNews, NEWS_CHANNELS, saveSaleNews, type SaleNews } from '../lib/news';
import { HouseMark, Icon, VerdictTag } from '../components/bits';
import { CarMeta } from './list/model';

// First steps, right after the sign-up: choose the free analysis among today's best deals,
// and say how to hear about each new sale. Both can wait: the sale is one click away.

export function WelcomePage() {
  const { t, account } = useApp();
  const visitor = account.plan === 'visitor';
  return (
    <main id="main" className="wcp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <h1 id="page-title" tabIndex={-1}>
              {t('wc.title')}
            </h1>
            <p className="cal__lead">{visitor ? t('wc.outD') : account.plan === 'free' ? t('wc.lead') : emailOf(account)}</p>
          </div>
        </div>
      </section>
      {visitor ? (
        <SignedOut />
      ) : (
        <div className="wrap wcbody">
          <FreeStep />
          <NewsStep />
          <div className="wcgo">
            <a className="btn btn--pri btn--lg" href={SALE_HREF}>
              {t('wc.go')}
            </a>
            <a className="link" href={ACCOUNT_HREF}>
              {t('wc.acct')}
            </a>
          </div>
        </div>
      )}
    </main>
  );
}

function SignedOut() {
  const { t, open } = useApp();
  return (
    <div className="wrap albody albody--lock">
      <section className="prolock" aria-labelledby="wc-out">
        <span className="prolock__ic" aria-hidden="true">
          <Icon name="user" size={22} />
        </span>
        <div className="prolock__body">
          <h2 className="prolock__t" id="wc-out">
            {t('wc.outT')}
          </h2>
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

function StepHead({ n, id, title, sub }: { n: number; id: string; title: string; sub: string }) {
  const { t } = useApp();
  return (
    <header className="wcstep__head">
      <span className="wcstep__n num">{t('wc.step', { n })}</span>
      <h2 className="acard__t" id={id}>
        {title}
      </h2>
      <p className="acard__sub">{sub}</p>
    </header>
  );
}

function FreeStep() {
  const { t, account, spendFree } = useApp();
  // The three best scores still open, the free example aside (everyone can read it already). The same three for the
  // whole visit, with their figures of the moment.
  const ids = useMemo(() => {
    const now = Date.now();
    return VALUED.filter((c) => c.id !== SAMPLE_LOT && isOpen(c, now))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((c) => c.id);
  }, []);
  const picks = ids.map((id) => CAR_BY_ID.get(id)).filter((c): c is Valued => !!c && isValued(c));
  const chosen = account.freeCar ? CARS.find((c) => c.id === account.freeCar) : undefined;

  return (
    <section className="acard wcstep" aria-labelledby="wc-free">
      <StepHead n={1} id="wc-free" title={t('wc.freeT')} sub={t('wc.freeD')} />
      {isPaid(account.plan) ? (
        <p className="wcdone">
          <Icon name="check" size={18} />
          <span>{t('wc.paid')}</span>
        </p>
      ) : chosen ? (
        <p className="wcdone">
          <Icon name="check" size={18} />
          <span>
            {t('wc.done', { name: chosen.name })}{' '}
            <a className="link" href={lotHref(chosen.id)}>
              {t('wc.reopen')}
            </a>
          </span>
        </p>
      ) : (
        <>
          <h3 className="lbl">{t('wc.picks')}</h3>
          <ul className="wcpicks">
            {picks.map((c) => (
              <li key={c.id} className="wcpick">
                <div className="wcpick__body">
                  <b>
                    <HouseMark house={c.house} />
                    {c.name}
                  </b>
                  <small className="num">
                    <CarMeta car={c} /> · <span>{lotText(c, t)}</span>
                  </small>
                  <VerdictTag car={c} max={false} />
                </div>
                <button
                  type="button"
                  className="btn btn--line btn--sm"
                  aria-label={t('wc.chooseAria', { name: c.name })}
                  onClick={() => {
                    spendFree(c.id);
                    window.location.hash = lotHref(c.id);
                  }}
                >
                  {t('wc.choose')}
                </button>
              </li>
            ))}
          </ul>
          <a className="link wcall" href={SALE_HREF}>
            {t('wc.all', { n: CARS.filter((c) => isOpen(c, Date.now())).length })}
          </a>
        </>
      )}
    </section>
  );
}

function NewsStep() {
  const { t, account, say } = useApp();
  const [news, setNews] = useState<SaleNews>(loadSaleNews);
  const update = (n: SaleNews) => {
    setNews(n);
    saveSaleNews(n);
  };
  return (
    <section className="acard wcstep" aria-labelledby="wc-news">
      <StepHead n={2} id="wc-news" title={t('wc.newsT')} sub={t('wc.newsD')} />
      <ul className="switches">
        <li>
          <label className="switch switch--row">
            <span className="switch__t">{t('wc.newsSw')}</span>
            <input
              type="checkbox"
              role="switch"
              checked={news.on}
              onChange={() => {
                // Turned back on with no way to reach them: both ways again, as in the account preferences.
                update({ on: !news.on, channels: !news.on && !news.channels.length ? NEWS_CHANNELS : news.channels });
                say(t(news.on ? 'wc.off' : 'wc.on'));
              }}
            />
          </label>
        </li>
      </ul>
      {news.on && (
        <fieldset className="alby" aria-describedby={news.channels.length ? undefined : 'wc-need'}>
          <legend className="lbl">{t('wc.by')}</legend>
          <ul className="checks checks--row">
            {NEWS_CHANNELS.map((c) => (
              <li key={c}>
                <label>
                  <input
                    type="checkbox"
                    checked={news.channels.includes(c)}
                    onChange={() =>
                      update({
                        ...news,
                        channels: NEWS_CHANNELS.filter((x) => (x === c ? !news.channels.includes(c) : news.channels.includes(x))),
                      })
                    }
                  />
                  <span>{t(`ch.${c}`)}</span>
                </label>
              </li>
            ))}
          </ul>
          {news.channels.length === 0 && (
            <p className="fielderr" id="wc-need" role="alert">
              {t('wc.needCh')}
            </p>
          )}
        </fieldset>
      )}
      {!isPro(account.plan) && (
        <p className="wcpro">
          <Icon name="bell" size={16} />
          <span>
            {t('wc.pro')}{' '}
            <a className="link" href={PRICING_HREF}>
              {t('wc.proLink')}
            </a>
          </span>
        </p>
      )}
    </section>
  );
}
