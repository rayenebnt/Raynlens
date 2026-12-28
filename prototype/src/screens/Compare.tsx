import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { ALL_CARS, atMaxBid, basisOf, CAR_BY_ID, hasAnalysis, heavyOf, isNoBid, isOpen, isRough, isValued, maxBidOf, openUntil, type Car, type Valued } from '../lib/data';
import { outlayAt, TARGET_MARGIN } from '../lib/money';
import { COMPARE_HREF, cx, lotHref, PRICING_HREF, SALE_HREF, useApp } from '../lib/app';
import { COMPARE_MAX } from '../lib/compare';
import { saleLabel } from '../lib/house';
import { looseAed as loose } from '../lib/i18n';
import { useEvery } from '../lib/time';
import { approx, CarTime, HouseMark, Icon, VerdictTag } from '../components/bits';
import { CarPhoto } from '../components/CarPhoto';
import { Hide, Locked } from '../components/lock';
import { CarMeta, PriceAmount, priceLabel } from './list/model';
import { priceOfCost } from './car/parts';
import { heavyWords } from './car/words';

// « Comparer des voitures »: two or three cars side by side, with the figures of each car's page (verdict, max bid,
// repairs, total cost, profit) and the one with the best estimated profit said in a line and marked. A car whose analysis
// is locked shows its figures blurred and keeps the best from being said: the page says how many are hidden instead. A
// car whose sale is over stays in view but cannot be the best. The same view in the extension's side panel (Panel.tsx),
// without the photos.

/** What one car brings to the comparison, worked out as on its page. */
interface Figs {
  car: Car;
  /** The car the figures are made on: itself when valued; with no price yet, the car at its max bid (atMaxBid). */
  fig: Valued | null;
  /** Its max bid, the one that comes from other auctions too (lib/car.ts Usual); null when there is none to give. */
  max: number | null;
  noBid: boolean;
  locked: boolean;
  cost: ReturnType<typeof priceOfCost>;
  total: number;
  /** The repairs counted, or null: not known, or left out for heavy damage. */
  repairs: number | null;
  /** The other repairs, those the vehicle test does not ask for: not counted. */
  others: number;
  /** The repairs at a typical price for what the report says: « ≈ ». */
  about: boolean;
  heavy: boolean;
  profit: number | null;
  rate: number;
}

function figsOf(car: Car, locked: boolean): Figs {
  const noBid = isNoBid(car);
  const fig = noBid ? atMaxBid(car) : isValued(car) ? car : null;
  const base = fig ?? car;
  const cost = priceOfCost(base);
  const o = outlayAt(basisOf(base), cost.price);
  const heavy = heavyOf(car).length > 0;
  const r = heavy ? null : car.repairs;
  const profit = fig ? fig.resale - o.total : null;
  return {
    car,
    fig,
    max: maxBidOf(car),
    noBid,
    locked,
    cost,
    total: o.total,
    repairs: r ? (o.repairs ?? 0) : null,
    others: r?.other ?? 0,
    about: isRough(r),
    heavy,
    profit,
    rate: profit === null ? 0 : profit / Math.max(1, o.total),
  };
}

const ABOUT = '\u2248\u00a0';

export function ComparePage() {
  const { t } = useApp();
  return (
    <main id="main" className="cmp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <h1 id="page-title" tabIndex={-1}>
              {t('cmp.title')}
            </h1>
            <p className="cal__lead">{t('cmp.lead')}</p>
          </div>
        </div>
      </section>
      <div className="wrap cmpbody">
        <CompareView />
      </div>
    </main>
  );
}

/**
 * The comparison itself, on the site and in the side panel (`panel`: no photos, no way out to the sales). `sees`: whose
 * figures show, the panel's rule in place of the site's.
 */
export function CompareView({ panel = false, sees }: { panel?: boolean; sees?: (id: string) => boolean }) {
  const { t, f, lang, compare, canSee, watched } = useApp();
  const shown = sees ?? canSee;
  const now = useEvery(15_000);
  const cars = compare.flatMap((id) => {
    const c = CAR_BY_ID.get(id);
    return c ? [c] : [];
  });
  const figs = cars.map((c) => figsOf(c, hasAnalysis(c) && !shown(c.id)));
  const hidden = figs.filter((x) => x.locked).length;
  // The best: among the cars still for sale whose figures are open, and only when none is hidden.
  const inPlay = figs.filter((x) => x.profit !== null && !x.locked && isOpen(x.car, now));
  const top = !hidden && inPlay.length >= 2 ? inPlay.reduce((a, b) => (b.profit! > a.profit! ? b : a)) : null;
  const bestId = top && top.profit! > 0 ? top.car.id : null;

  if (!cars.length)
    return (
      <>
        <div className="wlempty">
          <span className="wlempty__ic" aria-hidden="true">
            <Icon name="compare" size={26} />
          </span>
          <h2 className="wlempty__t">{t('cmp.emptyT')}</h2>
          <p className="wlempty__d">{t('cmp.emptyD')}</p>
          {!panel && !watched.size && (
            <a className="btn btn--pri" href={SALE_HREF}>
              {t('by.emptyCta')}
              <Icon name="right" size={16} />
            </a>
          )}
        </div>
        {watched.size > 0 && <Picker panel={panel} />}
      </>
    );

  const row = (label: string, cell: (x: Figs) => ReactNode) => <Row label={label} figs={figs} bestId={bestId} cell={cell} />;
  const note = (text: string) => <small className="cmpt__n">{text}</small>;

  return (
    <>
      {cars.length === 1 ? (
        <p className="cmpsum">
          <Icon name="info" size={18} />
          <span>{t('cmp.one')}</span>
        </p>
      ) : hidden > 0 ? (
        <p className="cmpsum is-locked">
          <Icon name="lock" size={18} />
          <span>{t(panel ? 'cmp.lockedX' : 'cmp.locked', { n: hidden })}</span>
          <a className="btn btn--text btn--sm" href={PRICING_HREF}>
            {t(panel ? 'x.subBtn' : 'lock.bar')}
            <Icon name="right" size={16} />
          </a>
        </p>
      ) : top ? (
        <p className={cx('cmpsum', bestId ? 'is-best' : 'is-none')}>
          <Icon name={bestId ? 'trophy' : 'info'} size={18} />
          <span>{bestId ? t('cmp.best', { name: top.car.name, aed: f.aed(top.profit!) }) : t('cmp.noneGood')}</span>
        </p>
      ) : null}

      <div className={cx('cmpt', panel && 'cmpt--panel')} style={{ '--n': cars.length } as CSSProperties}>
        <ul className="cmpt__cars" aria-label={t('cmp.title')}>
          {figs.map((x, i) => (
            <Head key={x.car.id} car={x.car} best={x.car.id === bestId} photo={!panel} index={i} />
          ))}
        </ul>
        {row(t('v.title'), (x) => (
          <VerdictTag car={x.car} max={false} />
        ))}
        {row(t('cmp.price'), (x) => (
          <>
            <span className="cmpt__a num">
              <PriceAmount car={x.car} loose />
            </span>
            {(x.car.hall || x.car.tender) && note(priceLabel(x.car, t))}
          </>
        ))}
        {row(t('cmp.when'), (x) => (
          <>
            {isOpen(x.car, now) && note(t(x.car.hall ? saleLabel(x.car.house) : x.car.tender ? 't.closesLbl' : 'car.endsIn'))}
            <CarTime car={x.car} />
          </>
        ))}
        {row(t('v.maxBid'), (x) =>
          x.max === null || x.max <= 0 ? (
            <b className="muted">{'\u2014'}</b>
          ) : (
            <>
              <b className={cx('cmpt__a num', !x.locked && !x.noBid && x.car.bid > x.max && 'is-neg')}>
                <Hide>{approx(x.car) + loose(f.aed(x.max))}</Hide>
              </b>
            </>
          ),
        )}
        {row(t('fee.repairs'), (x) =>
          x.heavy ? (
            <>
              <b>{t('cmp.heavy')}</b>
              {note(heavyWords(x.car, lang))}
            </>
          ) : x.repairs === null ? (
            <>
              <b className="muted">{'\u2014'}</b>
              {note(t('cmp.unknown'))}
            </>
          ) : (
            <b className="cmpt__a num">
              <Hide>{(x.about ? ABOUT : '') + loose(f.aed(x.repairs))}</Hide>
            </b>
          ),
        )}
        {figs.some((x) => x.others > 0) &&
          row(t('rp.others'), (x) => (
            <span className="cmpt__a num">{x.others > 0 ? <Hide>{(x.about ? ABOUT : '') + loose(f.aed(x.others))}</Hide> : '\u2014'}</span>
          ))}
        {row(t('fig.cost'), (x) => (
          <>
            <b className="cmpt__a num">
              <Hide>{(x.about ? ABOUT : '') + loose(f.aed(x.total))}</Hide>
            </b>
            {x.cost.none
              ? note(t('tc.plusPrice'))
              : x.cost.at === 'fig.atMax'
                ? note(t('cmp.atMax'))
                : null}
          </>
        ))}
        {row(t('v.profit'), (x) =>
          x.profit === null ? (
            <b className="muted">{'\u2014'}</b>
          ) : (
            <b className={cx('cmpt__a cmpt__big num', !x.locked && (x.profit < 0 ? 'is-neg' : x.rate < TARGET_MARGIN ? 'is-thin' : 'is-pos'))}>
              <Hide>{loose(f.aed(x.profit, true))}</Hide>
            </b>
          ),
        )}
      </div>
      <p className="cmpfoot">{t('cmp.foot')}</p>

      <Picker panel={panel} />
    </>
  );
}

/** One line of the comparison: its name, then the value of each car, each car's figures hidden when its analysis is locked. */
function Row({ label, figs, bestId, cell }: { label: string; figs: Figs[]; bestId: string | null; cell: (x: Figs) => ReactNode }) {
  return (
    <section className="cmpt__row">
      <h2 className="cmpt__k lbl">{label}</h2>
      <ul className="cmpt__vals">
        {figs.map((x) => (
          <li key={x.car.id} className={cx('cmpt__v', x.car.id === bestId && 'is-best')}>
            <span className="sr">{x.car.name}: </span>
            <Locked on={x.locked}>{cell(x)}</Locked>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A car at the top of its column: photo, house, name to its page, year and mileage, and the button to take it out. */
function Head({ car, best, photo, index }: { car: Car; best: boolean; photo: boolean; index: number }) {
  const { t, dropCompare } = useApp();
  const drop = () => {
    dropCompare(car.id);
    // Focus goes to the next car's button, or the page's title once none is left.
    requestAnimationFrame(() => {
      const xs = document.querySelectorAll<HTMLButtonElement>('.cmpc__x');
      (xs[Math.min(index, xs.length - 1)] ?? document.getElementById('page-title'))?.focus();
    });
  };
  return (
    <li className={cx('cmpc', best && 'is-best', !photo && 'cmpc--nophoto')}>
      {photo && (
        <span className="cmpc__img">
          <CarPhoto car={car} />
        </span>
      )}
      <p className="cmpc__name">
        <HouseMark house={car.house} />
        <a className="cmpc__link" href={lotHref(car.id)}>
          {car.name}
        </a>
      </p>
      <p className="cmpc__meta num">
        <CarMeta car={car} />
      </p>
      {best && (
        <p className="cmpc__best">
          <Icon name="trophy" size={14} />
          {t('cmp.bestTag')}
        </p>
      )}
      <button type="button" className="cmpc__x" aria-label={t('cmp.drop', { name: car.name })} onClick={drop}>
        <Icon name="close" size={16} />
      </button>
    </li>
  );
}

/** The cars followed (star) that are not in the comparison yet, those still for sale first, to add in one tap. */
function Picker({ panel }: { panel: boolean }) {
  const { t, watched, compare, addCompare } = useApp();
  const now = useEvery(60_000);
  if (compare.length >= COMPARE_MAX)
    return (
      <p className="cmpsum cmpsum--full" id="cmp-pick" tabIndex={-1}>
        <Icon name="info" size={18} />
        <span>{t('cmp.pickFull')}</span>
      </p>
    );
  const followed = ALL_CARS.filter((c) => watched.has(c.id) && !compare.includes(c.id));
  const open = followed.filter((c) => isOpen(c, now)).sort((a, b) => a.endsAt - b.endsAt);
  const over = followed.filter((c) => !isOpen(c, now)).sort((a, b) => openUntil(b) - openUntil(a));
  const cars = [...open, ...over].slice(0, 8);
  const add = (id: string) => {
    addCompare(id);
    // The car leaves the list: focus goes back to its title.
    requestAnimationFrame(() => document.getElementById('cmp-pick')?.focus());
  };
  return (
    <section className="cmpp" aria-labelledby="cmp-pick">
      <h2 className="cmpp__t" id="cmp-pick" tabIndex={-1}>
        {t('cmp.pickT')}
      </h2>
      {cars.length ? (
        <ul className="cmpp__list">
          {cars.map((c) => (
            <li key={c.id} className="cmpp__row">
              {!panel && (
                <span className="cmpp__img">
                  <CarPhoto car={c} />
                </span>
              )}
              <span className="cmpp__id">
                <b className="cmpp__name">
                  <HouseMark house={c.house} />
                  {c.name}
                </b>
                <small className="num">
                  <CarMeta car={c} />
                </small>
              </span>
              <VerdictTag car={c} max={false} className="cmpp__vt" />
              <button type="button" className="btn btn--line btn--sm" aria-label={t('cmp.pickAddL', { name: c.name })} onClick={() => add(c.id)}>
                <Icon name="plus" size={16} />
                {t('cmp.pickAdd')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cmpp__none">{t('cmp.pickNone')}</p>
      )}
    </section>
  );
}

/**
 * « Comparer » on a car's page and in the side panel: adds the car (a message confirms it), then leads to the comparison.
 * Once added, focus stays on the button, now the way to the comparison.
 */
export function CompareButton({ car, className }: { car: Car; className?: string }) {
  const { t, compare, addCompare } = useApp();
  const on = compare.includes(car.id);
  const link = useRef<HTMLAnchorElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!on || !moved.current) return;
    moved.current = false;
    link.current?.focus();
  }, [on]);
  if (on)
    return (
      <a ref={link} className={cx('btn btn--line', className)} href={COMPARE_HREF}>
        <Icon name="compare" size={18} />
        {t('cmp.see', { n: compare.length })}
      </a>
    );
  return (
    <button
      type="button"
      className={cx('btn btn--line', className)}
      onClick={() => {
        moved.current = true;
        addCompare(car.id);
      }}
    >
      <Icon name="compare" size={18} />
      {t('cmp.add')}
    </button>
  );
}
