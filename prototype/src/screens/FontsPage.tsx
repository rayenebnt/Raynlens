import { useRef, useState } from 'react';
import { cx, lotHref, SALE_HREF, useApp } from '../lib/app';
import { CAR_BY_ID } from '../lib/data';
import { fontOf, FONTS, RECOMMENDED_FONT, type FontOption } from '../lib/fonts';
import { Countdown, Icon, Logo, ScoreBadge, SpecsTag } from '../components/bits';

/** Every card shows the same car, so only the typefaces change from one card to the next. */
const SAMPLE_ID = '1042';
const SAMPLE = CAR_BY_ID.get(SAMPLE_ID)!;

export function FontsPage() {
  const { t, font } = useApp();
  const cur = fontOf(font);
  const track = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(0);

  // Phones swipe through one row of cards: follow which card sits at the start.
  const onScroll = () => {
    const el = track.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const x = Math.abs(el.scrollLeft);
    const step = first.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0');
    const atEnd = x >= el.scrollWidth - el.clientWidth - 2;
    setShown(atEnd ? FONTS.length - 1 : Math.round(x / step));
  };
  // Scroll the row only (scrollIntoView would also move the page to the card's top).
  const go = (i: number) => {
    const el = track.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (!el || !card) return;
    const css = getComputedStyle(el);
    const pad = parseFloat(css.scrollPaddingInlineStart) || 0;
    const box = el.getBoundingClientRect();
    const at = card.getBoundingClientRect();
    el.scrollBy({ left: css.direction === 'rtl' ? at.right - box.right + pad : at.left - box.left - pad });
    setShown(i);
  };

  return (
    <main id="main" className="fpage">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('fonts.kicker')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('fonts.title')}
            </h1>
            <p className="fpage__intro">{t('fonts.intro')}</p>
          </div>
          <div className="fnow">
            <p className="lbl">{t('fonts.inUse')}</p>
            <p className="fnow__v">
              {cur.letter} · {t(`fo.${cur.id}.name`)}
            </p>
            <p className="fnow__see">
              {t('fonts.see')} <a href={SALE_HREF}>{t('fonts.seeList')}</a> {t('fonts.or')}{' '}
              <a href={lotHref(SAMPLE_ID)}>{t('fonts.seeCar')}</a>
            </p>
          </div>
        </div>
      </section>
      <div className="wrap">
        <div className="fjump">
          <div className="fjump__in" role="group" aria-label={t('fonts.jump')}>
            {FONTS.map((o, i) => (
              <button
                key={o.id}
                type="button"
                aria-current={i === shown ? 'true' : undefined}
                aria-label={`${o.letter} · ${t(`fo.${o.id}.name`)}`}
                onClick={() => go(i)}
              >
                {o.letter}
              </button>
            ))}
          </div>
          <p>{t('fonts.swipe')}</p>
        </div>
        <ul className="fcards" ref={track} onScroll={onScroll}>
          {FONTS.map((o) => (
            <FontCard key={o.id} o={o} />
          ))}
        </ul>
      </div>
    </main>
  );
}

function FontCard({ o }: { o: FontOption }) {
  const { t, f, font, setFont, sayKey } = useApp();
  const on = font === o.id;
  const car = SAMPLE;
  const name = t(`fo.${o.id}.name`);
  return (
    <li className={cx('fcard', on && 'is-on')} data-font={o.id}>
      <div className="fc__head">
        <span className="fc__letter" aria-hidden="true">
          {o.letter}
        </span>
        <h2 className="fc__name">
          <span className="sr">{o.letter} · </span>
          {name}
        </h2>
        {o.id === RECOMMENDED_FONT && (
          <p className="fc__tags">
            <span className="ftag">{t('fonts.pick')}</span>
          </p>
        )}
      </div>

      <dl className="fc__roles">
        <div>
          <dt className="lbl">{t('fonts.rTitle')}</dt>
          <dd className="fc__rt">{o.title}</dd>
        </div>
        <div>
          <dt className="lbl">{t('fonts.rText')}</dt>
          <dd>{o.text}</dd>
        </div>
        <div>
          <dt className="lbl">{t('fonts.rNum')}</dt>
          <dd className="num">{o.num}</dd>
        </div>
      </dl>

      <div className="fc__brand">
        <Logo size={26} />
        <p>
          <b className="fc__word">RAYNLENS</b>
          <span className="lbl">{t('foot.tag')}</span>
        </p>
      </div>

      <div className="fc__sale">
        <p className="lbl">{t('sale.kicker')}</p>
        <p className="fc__h">{t('sale.name')}</p>
      </div>

      <div className="fc__car">
        <div>
          <p className="fc__carname">{car.name}</p>
          <p className="row__meta num">
            <span>{car.year}</span>
            <span aria-hidden="true">·</span>
            <span>{f.km(car.km)}</span>
          </p>
          <p className="fc__tagline">
            <SpecsTag specs={car.specs} />
            <span className="lbl">{t('list.lot', { id: car.id })}</span>
          </p>
        </div>
        <ScoreBadge car={car} />
      </div>

      <dl className="fc__kpis">
        <div className="is-max">
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd className="num">{f.aed(car.maxBid)}</dd>
        </div>
        <div className="is-good">
          <dt className="lbl">{t('v.profit')}</dt>
          <dd className="num">
            {f.aed(car.profit, true)} <small>{f.pct(car.margin)}</small>
          </dd>
        </div>
        <div>
          <dt className="lbl">{t('col.bid')}</dt>
          <dd className="num">{f.aed(car.bid)}</dd>
        </div>
        <div>
          <dt className="lbl">{t('col.time')}</dt>
          <dd>
            <Countdown endsAt={car.endsAt} />
          </dd>
        </div>
      </dl>

      <p className="fc__adv">
        {t('adv.good', { max: f.aed(car.maxBid), likely: f.aed(car.likely), profit: f.aed(car.profit) })}
      </p>

      <div className="fc__gl">
        <p className="lbl">{t('fonts.glyphs')}</p>
        <p>
          <span>Il1 O0 S5 B8</span>
          <small>{t('fonts.rText')}</small>
        </p>
        <p>
          <span className="num">Il1 O0 S5 B8</span>
          <small>{t('fonts.rNum')}</small>
        </p>
      </div>

      <div className="fc__ar">
        <p className="lbl">{t('fonts.ar')}</p>
        <div className="fc__arbox" lang="ar" dir="rtl">
          <p className="fc__arh">مزاد سيارات الخميس</p>
          <p>أقصى مزايدة موصى بها</p>
        </div>
        <p className="fc__arname">{o.arabic}</p>
      </div>

      <ul className="fc__notes" aria-label={t('fonts.notes')}>
        <li>{t(`fo.${o.id}.n1`)}</li>
        <li>{t(`fo.${o.id}.n2`)}</li>
        <li>{t(`fo.${o.id}.n3`)}</li>
      </ul>

      <div className="fc__foot">
        <button
          type="button"
          className={cx('btn btn--line fc__use', on && 'is-on')}
          aria-pressed={on}
          onClick={() => {
            if (on) return;
            setFont(o.id);
            sayKey('fonts.applied', { l: `${o.letter} · ${name}` });
          }}
        >
          {on && <Icon name="check" size={18} />}
          {t(on ? 'fonts.inUse' : 'fonts.use')}
        </button>
      </div>
    </li>
  );
}
