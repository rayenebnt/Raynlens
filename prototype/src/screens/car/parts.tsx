import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { adviceOf, checks, DAMAGE, topSale, watchOuts, type Car, type Comp, type PastSale, type Watch } from '../../lib/data';
import { cx, isPro, METHOD_HREF, SALE_HREF, useApp } from '../../lib/app';
import type { Fmt, T } from '../../lib/i18n';
import { BandChip, BandIcon, Countdown, Icon, SpecsTag } from '../../components/bits';
import { CarArt, VIEWS } from '../../components/CarArt';
import { Hide, Tpl, useLocked } from '../../components/lock';
import { Unlock } from './Unlock';

// The pieces of the car analysis (screen 4). Inside <Locked on>, the paid figures blur and the advice
// gives way to the free analysis and the offers (screen 5).

/** Back to the sale, lot number and share: a sticky bar on a phone, a thin bar on a computer. */
export function CarBars({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <>
      <div className="dhead m-only">
        <a className="ib" href={SALE_HREF} aria-label={t('car.back')}>
          <Icon name="left" />
        </a>
        <span className="dhead__lot lbl num">{t('car.lot', { id: car.id })}</span>
        <ShareButton iconOnly />
      </div>
      <div className="subbar d-only">
        <div className="wrap subbar__in">
          <a className="back" href={SALE_HREF}>
            <Icon name="left" size={16} />
            <span className="sr">{t('car.back')}: </span>
            {t('car.backShort')}
          </a>
          <span className="lbl num">{t('car.lot', { id: car.id })}</span>
          <ShareButton />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- photos

export function Gallery({ car }: { car: Car }) {
  const { t } = useApp();
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const n = VIEWS.length;

  const go = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(n - 1, i));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dir = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollTo({ left: dir * next * el.clientWidth, behavior: still ? 'auto' : 'smooth' });
    setAt(next);
  }, [n]);

  // back to the first photo when another car opens
  useEffect(() => {
    track.current?.scrollTo({ left: 0 });
    setAt(0);
  }, [car.id]);

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    setAt(Math.max(0, Math.min(n - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth))));
  };
  const onKey = (e: KeyboardEvent) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    if (e.key === 'ArrowRight') go(at + (rtl ? -1 : 1));
    else if (e.key === 'ArrowLeft') go(at + (rtl ? 1 : -1));
    else return;
    e.preventDefault();
  };

  return (
    <div className="gal">
      <div className="gal__stage">
        <div className="gal__track" ref={track} onScroll={onScroll} onKeyDown={onKey} tabIndex={0} aria-label={t('g.label')}>
          {VIEWS.map((v, i) => (
            <figure key={v} className="gal__slide" aria-hidden={i !== at}>
              <CarArt car={car} view={v} hero label={t('car.photoLabel', { name: car.name, view: t(`g.${v}`) })} />
            </figure>
          ))}
        </div>
        <span className="gal__specs">
          <SpecsTag specs={car.specs} />
        </span>
        <span className="gal__count num" aria-hidden="true">
          {t('g.count', { i: at + 1, n })}
        </span>
        <button type="button" className="gal__nav gal__nav--prev" aria-label={t('g.prev')} disabled={at === 0} onClick={() => go(at - 1)}>
          <Icon name="left" />
        </button>
        <button type="button" className="gal__nav gal__nav--next" aria-label={t('g.next')} disabled={at === n - 1} onClick={() => go(at + 1)}>
          <Icon name="right" />
        </button>
      </div>
      <ul className="gal__thumbs d-only">
        {VIEWS.map((v, i) => (
          <li key={v}>
            <button type="button" aria-current={i === at} aria-label={t('g.show', { view: t(`g.${v}`) })} onClick={() => go(i)}>
              <CarArt car={car} view={v} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- bid and countdown

export function LiveBox({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t('car.currentBid')}</dt>
        <dd>
          <b className="num">{f.aed(car.bid)}</b>
          <small className="num">{t('car.bidSteps', { n: car.bids, aed: f.aed(car.step) })}</small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t('car.endsIn')}</dt>
        <dd>
          <Countdown endsAt={car.endsAt} className="livebox__cd" />
          <small className="num">{t('car.endsAt', { time: f.time(car.endsAt) })}</small>
        </dd>
      </div>
    </dl>
  );
}

// ---------------------------------------------------------------- the verdict

export function Verdict({ car }: { car: Car }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const advice = adviceOf(car);
  const sentence = {
    good: () => t('adv.good', { max: f.aed(car.maxBid), likely: f.aed(car.likely), profit: f.aed(car.profit) }),
    thin: () => t('adv.thin', { max: f.aed(car.maxBid), likely: f.aed(car.likely), profit: f.aed(car.profit) }),
    above: () => t('adv.above', { max: f.aed(car.maxBid) }),
    loss: () => t('adv.loss', { likely: f.aed(car.likely), loss: f.aed(-car.profit) }),
    over: () => t('adv.over', { max: f.aed(car.maxBid) }),
  }[advice]();
  const room = car.maxBid - car.bid;
  const lit = Math.max(1, Math.round(car.score / 10));
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];

  return (
    <section className={cx('verdict', `is-${car.band}`)} aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band={car.band} />
      </header>

      <dl className="kpis">
        <div className="kpi kpi--max">
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd>
            <b className="num">
              <Hide>{f.aed(car.maxBid)}</Hide>
            </b>
            <small>{t('v.maxHint')}</small>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('v.profit')}</dt>
          <dd>
            <b className={cx('num', !locked && (car.profit >= 0 ? 'is-pos' : 'is-neg'))}>
              <Hide>{f.aed(car.profit, true)}</Hide>
            </b>
            <small className="num">
              <Hide>{f.pct(car.margin)}</Hide> · <Tpl text={t('v.profitAt')} parts={{ aed: <Hide>{f.aedK(car.likely)}</Hide> }} />
            </small>
          </dd>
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
            <small className="num">{t('v.confHint', { c: car.compsTotal, s: car.salesTotal })}</small>
          </dd>
        </div>
      </dl>

      {locked ? (
        <Unlock car={car} />
      ) : (
        <>
          <p className="advice">{sentence}</p>
          <Ladder car={car} />
          <p className={cx('room num', room < 0 && 'is-neg', room === 0 && 'is-zero')}>
            {room > 0 ? t('v.room', { aed: f.aed(room) }) : room === 0 ? t('v.atMax') : t('v.overMax', { aed: f.aed(-room) })}
          </p>
        </>
      )}
    </section>
  );
}

type Mark = 'bid' | 'max' | 'likely' | 'resale';

/** Bid, max bid, likely price and resale value on one line; labels pushed apart when they meet. */
export function Ladder({ car }: { car: Car }) {
  const { t, f } = useApp();
  const track = useRef<HTMLDivElement>(null);
  const labels = useRef<Partial<Record<Mark, HTMLSpanElement | null>>>({});
  const [width, setWidth] = useState(0);
  const [place, setPlace] = useState<Partial<Record<Mark, number>>>({});

  const value: Record<Mark, number> = { bid: car.bid, max: car.maxBid, likely: car.likely, resale: car.resale };
  const low = Math.min(car.bid, car.likely, car.maxBid);
  const span = Math.max(1, car.resale - low);
  const lo = low - span * 0.3;
  const hi = car.resale + span * 0.05;
  const at = (v: number) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const pct = (v: number) => `${(at(v) * 100).toFixed(2)}%`;

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!width) return;
    const out: Partial<Record<Mark, number>> = {};
    const gap = 10;
    const clampTo = (x: number, w: number) => Math.max(0, Math.min(width - w, x));
    for (const pair of [['bid', 'max'], ['likely', 'resale']] as [Mark, Mark][]) {
      const [a, b] = pair
        .map((k) => ({ k, c: at(value[k]) * width, w: labels.current[k]?.offsetWidth ?? 0 }))
        .sort((x, y) => x.c - y.c);
      let sa = clampTo(a.c - a.w / 2, a.w);
      let sb = clampTo(b.c - b.w / 2, b.w);
      if (sa + a.w + gap > sb) {
        // first label ends at its mark, second starts at its mark
        sa = clampTo(a.c - a.w, a.w);
        sb = clampTo(b.c, b.w);
      }
      if (sa + a.w + gap > sb) {
        // still touching (both near an edge): set them side by side
        const total = a.w + gap + b.w;
        sa = Math.max(0, Math.min(width - total, (a.c + b.c) / 2 - total / 2));
        sb = sa + a.w + gap;
      }
      out[a.k] = sa;
      out[b.k] = sb;
    }
    setPlace(out);
    // the labels change width with the language
  }, [width, car.id, f]); // eslint-disable-line react-hooks/exhaustive-deps

  const label = (k: Mark) => (
    <span
      key={k}
      ref={(el) => {
        labels.current[k] = el;
      }}
      className={cx('lad', `lad--${k}`)}
      style={{ insetInlineStart: place[k] ?? 0, visibility: place[k] == null ? 'hidden' : undefined }}
    >
      <span className="lad__k">{t(`lad.${k}`)}</span>
      <span className="lad__v num">{f.k(value[k])}</span>
    </span>
  );

  const over = car.bid > car.maxBid;
  const zoneFrom = at(Math.min(car.bid, car.maxBid));
  const zoneTo = at(Math.max(car.bid, car.maxBid));

  return (
    <div className="ladder">
      <p className="lbl ladder__title">{t('v.ladder')}</p>
      <div
        className="ladder__fig"
        role="img"
        aria-label={t('v.ladderAria', { bid: f.aed(car.bid), max: f.aed(car.maxBid), likely: f.aed(car.likely), resale: f.aed(car.resale) })}
      >
        <div className="ladder__labels">{(['bid', 'max'] as Mark[]).map(label)}</div>
        <div className="ladder__track" ref={track}>
          <span
            className={cx('ladder__zone', over && 'is-over')}
            style={{ insetInlineStart: `${zoneFrom * 100}%`, width: `${(zoneTo - zoneFrom) * 100}%` }}
          />
          {(['likely', 'resale', 'max', 'bid'] as Mark[]).map((k) => (
            <span key={k} className={cx('ladder__mark', `ladder__mark--${k}`)} style={{ insetInlineStart: pct(value[k]) }} />
          ))}
        </div>
        <div className="ladder__labels ladder__labels--low">{(['likely', 'resale'] as Mark[]).map(label)}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- actions

/** The bid alert of this car: Pro sets it here; other plans see that it comes with Pro. Short in the phone bar. */
function AlertButton({ car, short = false }: { car: Car; short?: boolean }) {
  const { t, f, account, alerts, toggleCarAlert } = useApp();
  const pro = isPro(account.plan);
  const on = pro && alerts.cars.includes(car.id);
  // Once the bid has passed the max bid, the alert gives the final price instead.
  const ended = car.bid >= car.maxBid;
  const aed = f.aedK(car.maxBid);
  const label = short
    ? t(on ? 'act.alertOnShort' : 'act.alertShort')
    : on
      ? ended
        ? t('act.alertEndOn')
        : t('act.alertOn', { aed })
      : ended
        ? t('act.alertEnd')
        : t('act.alert', { aed });
  return (
    <button
      type="button"
      className={cx('btn', on ? 'btn--line is-on' : 'btn--pri')}
      aria-pressed={pro ? on : undefined}
      onClick={() => toggleCarAlert(car.id)}
    >
      {pro ? <Icon name="bell" size={18} filled={on} /> : <span className="protag">{t('tag.pro')}</span>}
      <span className="btn__t">{label}</span>
    </button>
  );
}

export function Actions({ car }: { car: Car }) {
  const { t, say, watched, toggleWatch } = useApp();
  const locked = useLocked();
  const on = watched.has(car.id);
  return (
    <div className="acts">
      <div className={cx('acts__row d-only', locked && 'acts__row--one')}>
        <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled={on} size={18} />
          {on ? t('car.watching') : t('car.watch')}
        </button>
        {!locked && <AlertButton car={car} />}
      </div>
      <button type="button" className="btn btn--text" onClick={() => say(t('act.openToast'))}>
        {t('act.open')}
        <Icon name="ext" size={16} />
      </button>
      <p className="acts__note">{t('foot.legal')}</p>
    </div>
  );
}

export function ActionBar({ car }: { car: Car }) {
  const { t, watched, toggleWatch, account, spendFree } = useApp();
  const locked = useLocked();
  const on = watched.has(car.id);
  const freeLeft = !account.freeCar;
  const toOffers = () => {
    const box = document.getElementById('unlock');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    box?.focus({ preventScroll: true });
  };
  return (
    <div className="abar m-only">
      <div className="abar__in">
        <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled={on} size={18} />
          {on ? t('car.watching') : t('car.watch')}
        </button>
        {!locked ? (
          <AlertButton car={car} short />
        ) : freeLeft ? (
          <button type="button" className="btn btn--pri" onClick={() => spendFree(car.id)}>
            {t('lock.free')}
          </button>
        ) : (
          <button type="button" className="btn btn--pri" onClick={toOffers}>
            <Icon name="lock" size={18} />
            {t('lock.bar')}
          </button>
        )}
      </div>
    </div>
  );
}

export function ShareButton({ iconOnly = false, label }: { iconOnly?: boolean; label?: string }) {
  const { t, say } = useApp();
  const share = () => {
    try {
      navigator.clipboard.writeText(window.location.href).then(
        () => say(t('car.copied')),
        () => say(t('car.copyFail')),
      );
    } catch {
      say(t('car.copyFail'));
    }
  };
  return iconOnly ? (
    <button type="button" className="ib" aria-label={t('car.share')} onClick={share}>
      <Icon name="share" />
    </button>
  ) : (
    <button type="button" className="btn btn--text btn--sm" onClick={share}>
      <Icon name="share" size={16} />
      {label ?? t('car.share')}
    </button>
  );
}

// ---------------------------------------------------------------- watch-outs

/** The sentence that explains one watch-out. */
export function watchText(car: Car, w: Watch, t: T, f: Fmt): string {
    switch (w.key) {
      case 'above':
        return t('w.above.d', { likely: f.aed(car.likely), max: f.aed(car.maxBid) });
      case 'km':
        return t('w.km.d', { km: f.km(car.km) });
      case 'damage':
        return t('w.damage.d', {
          list: car.repairs
            .filter((r) => DAMAGE.has(r.key))
            .map((r) => t(`rpt.${r.key}`))
            .join(' '),
        });
      case 'tyres':
        return t('w.tyres.d', { aed: f.aed(car.repairs.find((r) => r.key === 'tyres')?.amount ?? 0) });
      case 'climb': {
        const s = topSale(car);
        return s ? t('w.climb.d', { aed: f.aed(s.price), date: f.date(s.date) }) : '';
      }
      case 'conf':
        return t('w.conf.d', { c: car.compsTotal, s: car.salesTotal });
      default:
        return t(`w.${w.key}.d`);
    }
}

/** Facts from the listing anyone can read; the other watch-outs come from the paid analysis. */
const PUBLIC_WATCH: ReadonlySet<Watch['key']> = new Set(['us', 'import', 'km', 'damage', 'service', 'conf']);

export function WatchOuts({ car }: { car: Car }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const items = watchOuts(car);
  const shown = locked ? items.filter((w) => PUBLIC_WATCH.has(w.key)) : items;
  const hidden = items.length - shown.length;
  const ok = checks(car);
  const text = (w: Watch) => watchText(car, w, t, f);

  return (
    <section className="sec" aria-labelledby="w-title">
      <h2 className="sec__title" id="w-title">
        {t('w.title')}
        {items.length > 0 && <span className="sec__n num">{items.length}</span>}
      </h2>
      {shown.length > 0 && (
        <ul className="wouts">
          {shown.map((w) => (
            <li key={w.key} className={cx('wout', `is-${w.level}`)}>
              <BandIcon band={w.level} size={10} />
              <div>
                <h3 className="wout__t">{t(`w.${w.key}.t`)}</h3>
                <p className="wout__d">{text(w)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <p className="lockline">
          <Icon name="lock" size={16} />
          {hidden === 1 ? t('lock.watch1') : t('lock.watch', { n: hidden })}
        </p>
      )}
      {!items.length && <p className="muted">{t('w.none')}</p>}
      {ok.length > 0 && (
        <div className="oks">
          <h3 className="lbl">{t('ok.title')}</h3>
          <ul>
            {ok.map((k) => (
              <li key={k}>
                <Icon name="check" size={16} />
                {t(`ok.${k}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- car details

export function Details({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <section className="sec" aria-labelledby="d-title">
      <h2 className="sec__title" id="d-title">
        {t('d.title')}
      </h2>
      <Facts car={car} />
    </section>
  );
}

/** The car's facts and the condition report, without a section around them. */
export function Facts({ car }: { car: Car }) {
  const { t, f } = useApp();
  const facts: [string, ReactNode][] = [
    [t('d.year'), car.year],
    [t('d.km'), f.km(car.km)],
    [t('d.specs'), t(`specs.${car.specs}`)],
    // <bdi>: a Latin code ("V8 5.6L", "SUV") must not pull the number after it into its run in Arabic.
    [t('d.engine'), <><bdi>{car.engine}</bdi> · {t('d.hp', { n: car.hp })}</>],
    [t('d.gearbox'), t('d.auto')],
    [t('d.drive'), t(`drive.${car.drive}`)],
    [t('d.body'), <><bdi>{t(`body.${car.body}`)}</bdi> · {t('d.seats', { n: car.seats })}</>],
    [t('d.paint'), t(`paint.${car.paint}`)],
    [t('d.owners'), car.owners],
    [t('d.service'), t(`service.${car.service}`)],
    [t('d.keys'), car.keys],
    [t('d.location'), t('d.yard', { city: t(`city.${car.city}`) })],
  ];
  return (
    <>
      <dl className="facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="lbl">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="report">
        <h3 className="lbl">{t('d.report')}</h3>
        {car.repairs.length ? (
          <ul>
            {car.repairs.map((r) => (
              <li key={r.key}>{t(`rpt.${r.key}`)}</li>
            ))}
          </ul>
        ) : (
          <p>{t('d.reportNone')}</p>
        )}
        <p className="muted">{t('d.reportSrc')}</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- how we got these numbers

const FIRST_ROWS = 5;
/** Rows of the comparables and past sales left to see in a locked analysis. */
const LOCKED_ROWS = 3;

export function useMore(total: number) {
  const [all, setAll] = useState(false);
  return { all, rows: all ? total : Math.min(total, FIRST_ROWS), toggle: () => setAll(!all), extra: total - FIRST_ROWS };
}

export function MoreButton({ more, controls }: { more: ReturnType<typeof useMore>; controls: string }) {
  const { t } = useApp();
  if (more.extra <= 0) return null;
  return (
    <button type="button" className="btn btn--text btn--sm more" aria-expanded={more.all} aria-controls={controls} onClick={more.toggle}>
      {more.all ? t('b.less') : t('b.more', { n: more.extra })}
      <Icon name="down" size={16} className={cx(more.all && 'up')} />
    </button>
  );
}

export function Breakdown({ car }: { car: Car }) {
  const { t, f } = useApp();
  const locked = useLocked();
  return (
    <section className="sec" aria-labelledby="b-title">
      <div className="sec__head">
        <h2 className="sec__title" id="b-title">
          {t('b.title')}
        </h2>
        <a className="link sec__link" href={METHOD_HREF}>
          {t('me.carLink')}
          <Icon name="right" size={14} />
        </a>
      </div>

      <div className="blk">
        <div className="blk__head">
          <h3 className="lbl">{t('b.resale')}</h3>
          <b className="blk__v num">
            <Hide>{f.aed(car.resale)}</Hide>
          </b>
        </div>
        <p className="blk__how">{t('b.resaleHow', { n: car.compsTotal })}</p>
        <CompsTable car={car} />
      </div>

      <div className="blk">
        <div className="blk__head">
          <h3 className="lbl">{t('b.likely')}</h3>
          <b className="blk__v num">
            <Hide>{f.aed(car.likely)}</Hide>
          </b>
        </div>
        <p className="blk__how">{t('b.likelyHow', { n: car.salesTotal })}</p>
        <SalesTable car={car} />
      </div>

      <div className="blk2">
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('b.costs')}</h3>
            <b className="blk__v num">
              <Hide>{f.aed(car.costs)}</Hide>
            </b>
          </div>
          <CostsList car={car} />
        </div>

        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('b.math')}</h3>
          </div>
          <dl className="math num">
            <div>
              <dt>{t('m.resale')}</dt>
              <dd>
                <Hide>{f.aed(car.resale)}</Hide>
              </dd>
            </div>
            <div>
              <dt>− {t('m.likely')}</dt>
              <dd>
                <Hide>{f.aed(-car.likely)}</Hide>
              </dd>
            </div>
            <div>
              <dt>− {t('m.costs')}</dt>
              <dd>
                <Hide>{f.aed(-car.costs)}</Hide>
              </dd>
            </div>
            <div className={cx('math__res', locked ? 'is-locked' : car.profit < 0 && 'is-neg')}>
              <dt>= {t('m.profit')}</dt>
              <dd>
                <Hide>{f.aed(car.profit, true)}</Hide>
                <small>
                  <Hide>{f.pct(car.margin)}</Hide>
                </small>
              </dd>
            </div>
          </dl>
          <p className="blk__how">
            <Tpl text={t('m.rule')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          </p>
          <Deposit car={car} />
        </div>
      </div>
    </section>
  );
}

export function Deposit({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <div className="deposit">
      <div className="blk__head">
        <h3 className="lbl">{t('b.deposit')}</h3>
        <b className="blk__v num">{f.aed(car.deposit)}</b>
      </div>
      <p className="blk__how">{t('b.depositHow')}</p>
    </div>
  );
}

/** The comparable listings, five rows then the rest on demand. */
export function CompsTable({ car, id = 't-comps', all = false }: { car: Car; id?: string; all?: boolean }) {
  const { t } = useApp();
  const locked = useLocked();
  const comps = useMore(car.comps.length);
  const rows = locked ? LOCKED_ROWS : all ? car.comps.length : comps.rows;
  return (
    <>
      <table className="tbl tbl--comps" id={id}>
        <caption className="sr">{t('b.compsCap')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('th.listing')}</th>
            <th scope="col">{t('th.year')}</th>
            <th scope="col">{t('th.km')}</th>
            <th scope="col">{t('th.listed')}</th>
            <th scope="col" className="ta-e">
              {t('th.price')}
            </th>
          </tr>
        </thead>
        <tbody>
          {car.comps.slice(0, rows).map((c, i) => (
            <CompRow key={i} c={c} />
          ))}
        </tbody>
      </table>
      {locked ? (
        <p className="lockline">
          <Icon name="lock" size={16} />
          {t('lock.comps', { n: car.compsTotal })}
        </p>
      ) : (
        !all && <MoreButton more={comps} controls={id} />
      )}
    </>
  );
}

/** The similar past sales, five rows then the rest on demand. */
export function SalesTable({ car, id = 't-sales', all = false }: { car: Car; id?: string; all?: boolean }) {
  const { t } = useApp();
  const locked = useLocked();
  const sales = useMore(car.sales.length);
  const rows = locked ? LOCKED_ROWS : all ? car.sales.length : sales.rows;
  return (
    <>
      <table className="tbl tbl--sales" id={id}>
        <caption className="sr">{t('b.salesCap')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('th.date')}</th>
            <th scope="col">{t('th.lot')}</th>
            <th scope="col">{t('th.year')}</th>
            <th scope="col">{t('th.km')}</th>
            <th scope="col" className="ta-e">
              {t('th.hammer')}
            </th>
          </tr>
        </thead>
        <tbody>
          {car.sales.slice(0, rows).map((s) => (
            <SaleRow key={s.lot + s.date} s={s} />
          ))}
        </tbody>
      </table>
      {locked ? (
        <p className="lockline">
          <Icon name="lock" size={16} />
          {t('lock.sales', { n: car.salesTotal })}
        </p>
      ) : (
        !all && <MoreButton more={sales} controls={id} />
      )}
    </>
  );
}

/** Every cost to plan, with the repairs detailed. */
export function CostsList({ car }: { car: Car }) {
  const { t, f } = useApp();
  const transportHint =
    car.city === 'dubai' ? t('fee.transportLocal') : t('fee.transportHint', { city: t(`city.${car.city}`) });
  return (
    <ul className="costs">
      <li>
        <span>
          {t('fee.auction')}
          <small>{t('fee.auctionHint')}</small>
        </span>
        <b className="num">
          <Hide>{f.aed(car.auctionFee)}</Hide>
        </b>
      </li>
      <li>
        <span>
          {t('fee.repairs')}
          {car.repairs.length ? (
            <ul className="costs__sub">
              {car.repairs.map((r) => (
                <li key={r.key}>
                  <span>{t(`rep.${r.key}`)}</span>
                  <span className="num">
                    <Hide>{f.aed(r.amount)}</Hide>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <small>{t('fee.repairsNone')}</small>
          )}
        </span>
        <b className="num">
          <Hide>{f.aed(car.repairsTotal)}</Hide>
        </b>
      </li>
      <li>
        <span>
          {t('fee.transfer')}
          <small>{t('fee.transferHint')}</small>
        </span>
        <b className="num">
          <Hide>{f.aed(car.transfer)}</Hide>
        </b>
      </li>
      <li>
        <span>
          {t('fee.transport')}
          <small>{transportHint}</small>
        </span>
        <b className="num">
          <Hide>{f.aed(car.transport)}</Hide>
        </b>
      </li>
      <li className="costs__total">
        <span>{t('fee.total')}</span>
        <b className="num">
          <Hide>{f.aed(car.costs)}</Hide>
        </b>
      </li>
    </ul>
  );
}

export function CompRow({ c }: { c: Comp }) {
  const { t, f } = useApp();
  return (
    <tr>
      <td className="c-name">
        <b>{c.trim}</b>
        <small>
          {t(`city.${c.city}`)} · {t(`seller.${c.seller}`)}
        </small>
      </td>
      <td className="c-year num">{c.year}</td>
      <td className="c-km num">{f.km(c.km)}</td>
      <td className="c-days num">{t('b.days', { n: c.days })}</td>
      <td className="c-price num ta-e">
        <Hide>{f.aed(c.price)}</Hide>
      </td>
    </tr>
  );
}

export function SaleRow({ s }: { s: PastSale }) {
  const { t, f } = useApp();
  return (
    <tr>
      <td className="c-date num">{f.date(s.date)}</td>
      <td className="c-lot num" data-label={t('th.lot')}>
        {s.lot}
      </td>
      <td className="c-year num">{s.year}</td>
      <td className="c-km num">{f.km(s.km)}</td>
      <td className="c-price num ta-e">
        <Hide>{f.aed(s.price)}</Hide>
      </td>
    </tr>
  );
}
