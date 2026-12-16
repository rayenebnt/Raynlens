import { useEffect, useRef, useState, type ReactNode } from 'react';
import { adviceOf, checks, watchOuts, type Car } from '../../lib/data';
import { cx, useApp } from '../../lib/app';
import { BandIcon, Countdown, Icon, ScoreBadge, SpecsTag } from '../../components/bits';
import { CarArt, VIEWS } from '../../components/CarArt';
import { niceTicks, spread, textW, Tip, useWidth } from '../../components/charts';
import { ActionBar, alertOf, CarBars, CompsTable, Deposit, Facts, Ladder, SalesTable, ShareButton, watchText } from './parts';

// D · a report read from top to bottom: each heading states its finding, each chart has its table underneath.

type Sec = 'verdict' | 'resale' | 'likely' | 'costs' | 'watch' | 'car';
const SECS: Sec[] = ['verdict', 'resale', 'likely', 'costs', 'watch', 'car'];

export function CarReport({ car }: { car: Car }) {
  const { t, f } = useApp();
  const advice = adviceOf(car);
  const [cur, setCur] = useState<Sec>('verdict');
  const items = watchOuts(car);
  const ok = checks(car);

  // the section in the reading zone is the current one in the menu
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCur(e.target.id.slice(3) as Sec);
      },
      { rootMargin: '-30% 0px -60% 0px' },
    );
    for (const k of SECS) {
      const el = document.getElementById(`rp-${k}`);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const go = (k: Sec) => {
    const el = document.getElementById(`rp-${k}`);
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    setCur(k);
  };

  const sentence = {
    good: () => t('adv.good', { max: f.aed(car.maxBid), likely: f.aed(car.likely), profit: f.aed(car.profit) }),
    thin: () => t('adv.thin', { max: f.aed(car.maxBid), likely: f.aed(car.likely), profit: f.aed(car.profit) }),
    above: () => t('adv.above', { max: f.aed(car.maxBid) }),
    loss: () => t('adv.loss', { likely: f.aed(car.likely), loss: f.aed(-car.profit) }),
    over: () => t('adv.over', { max: f.aed(car.maxBid) }),
  }[advice]();

  const head = (k: Sec, text: ReactNode) => (
    <>
      <p className="lbl rpsec__k">{t(`rp.n.${k}`)}</p>
      <h2 className="rpsec__h num" id={`rp-${k}-h`} tabIndex={-1}>
        {text}
      </h2>
    </>
  );

  return (
    <main id="main" className="car car--d">
      <CarBars car={car} />

      <header className="rphead">
        <div className="wrap rphead__in">
          <p className="lbl num">{t('rp.kicker', { id: car.id })}</p>
          <h1 id="page-title" tabIndex={-1}>
            {car.name}
          </h1>
          <p className="ctitle__meta num">
            <span>{car.year}</span>
            <span aria-hidden="true">·</span>
            <span>{f.km(car.km)}</span>
            <span aria-hidden="true">·</span>
            <SpecsTag specs={car.specs} />
            <span aria-hidden="true">·</span>
            <span>{t('car.endsAt', { time: f.time(car.endsAt) })}</span>
          </p>
        </div>
      </header>

      <nav className="rpnav" aria-label={t('rp.nav')}>
        <div className="wrap rpnav__in">
          {SECS.map((k) => (
            <button key={k} type="button" aria-current={cur === k ? 'true' : undefined} onClick={() => go(k)}>
              {t(`rp.n.${k}`)}
            </button>
          ))}
        </div>
      </nav>

      <div className="wrap rpgrid">
        <Summary car={car} />

        <div className="rpbody">
          <section className="rpsec" id="rp-verdict" aria-labelledby="rp-verdict-h">
            {head('verdict', t(`rp.h.${advice}`, { max: f.aed(car.maxBid), loss: f.aed(-car.profit) }))}
            <div className="rpverdict">
              <div className="rpverdict__main">
                <p className="rpsec__lead">{sentence}</p>
                <Ladder car={car} />
              </div>
              <div>
                <dl className="math num">
                  <div>
                    <dt>{t('m.resale')}</dt>
                    <dd>{f.aed(car.resale)}</dd>
                  </div>
                  <div>
                    <dt>− {t('m.likely')}</dt>
                    <dd>{f.aed(-car.likely)}</dd>
                  </div>
                  <div>
                    <dt>− {t('m.costs')}</dt>
                    <dd>{f.aed(-car.costs)}</dd>
                  </div>
                  <div className={cx('math__res', car.profit < 0 && 'is-neg')}>
                    <dt>= {t('m.profit')}</dt>
                    <dd>
                      {f.aed(car.profit, true)}
                      <small>{f.pct(car.margin)}</small>
                    </dd>
                  </div>
                </dl>
                <p className="rpsec__note">{t('m.rule', { aed: f.aed(car.maxBid) })}</p>
              </div>
            </div>
          </section>

          <section className="rpsec" id="rp-resale" aria-labelledby="rp-resale-h">
            {head('resale', t('rp.h.resale', { aed: f.aed(car.resale) }))}
            <p className="rpsec__lead">{t('b.resaleHow', { n: car.compsTotal })}</p>
            <CompsPlot car={car} />
            <CompsTable car={car} id="rp-comps" />
          </section>

          <section className="rpsec" id="rp-likely" aria-labelledby="rp-likely-h">
            {head('likely', t('rp.h.likely', { aed: f.aed(car.likely) }))}
            <p className="rpsec__lead">{t('b.likelyHow', { n: car.salesTotal })}</p>
            <SalesPlot car={car} />
            <SalesTable car={car} id="rp-sales" />
          </section>

          <section className="rpsec" id="rp-costs" aria-labelledby="rp-costs-h">
            {head('costs', t('rp.h.costs', { aed: f.aed(car.costs) }))}
            <Fees car={car} />
            <p className="rpsec__note">{t('rp.costsNote')}</p>
            <Deposit car={car} />
          </section>

          <section className="rpsec" id="rp-watch" aria-labelledby="rp-watch-h">
            {head(
              'watch',
              items.length === 0 ? t('rp.h.watch0') : items.length === 1 ? t('rp.h.watch1') : t('rp.h.watch', { n: items.length }),
            )}
            {items.length > 0 && (
              <ul className="wouts">
                {items.map((w) => (
                  <li key={w.key} className={cx('wout', `is-${w.level}`)}>
                    <BandIcon band={w.level} size={10} />
                    <div>
                      <h3 className="wout__t">{t(`w.${w.key}.t`)}</h3>
                      <p className="wout__d">{watchText(car, w, t, f)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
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

          <section className="rpsec" id="rp-car" aria-labelledby="rp-car-h">
            {head('car', `${car.year} · ${f.km(car.km)} · ${t(`specs.${car.specs}`)}`)}
            <ul className="dshots">
              {VIEWS.map((v) => (
                <li key={v}>
                  <CarArt car={car} view={v} label={t('car.photoLabel', { name: car.name, view: t(`g.${v}`) })} />
                </li>
              ))}
            </ul>
            <Facts car={car} />
          </section>
        </div>
      </div>

      <ActionBar car={car} />
    </main>
  );
}

// ---------------------------------------------------------------- the summary card, beside the report on a computer

function Summary({ car }: { car: Car }) {
  const { t, f, say, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  const alert = alertOf(car, t, f);
  return (
    <div className="rpside">
      <div className={cx('rpcard', `is-${car.band}`)}>
        <div className="rpcard__img">
          <CarArt car={car} />
        </div>
        <div className="rpcard__score">
          <ScoreBadge car={car} />
          <p>
            <b>{t(`band.${car.band}`)}</b>
            <span className="muted">
              {t('v.conf')} · {t(`conf.${car.conf}`)}
            </span>
          </p>
        </div>
        <dl className="rpcard__nums">
          <div className="rpcard__max">
            <dt className="lbl">{t('v.maxBid')}</dt>
            <dd className="num">{f.aed(car.maxBid)}</dd>
          </div>
          <div>
            <dt className="lbl">{t('v.profit')}</dt>
            <dd className={cx('num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>
              {f.aed(car.profit, true)}
              <small>{f.pct(car.margin)}</small>
            </dd>
          </div>
          <div>
            <dt className="lbl">{t('car.currentBid')}</dt>
            <dd className="num">{f.aed(car.bid)}</dd>
          </div>
          <div>
            <dt className="lbl">{t('car.endsIn')}</dt>
            <dd>
              <Countdown endsAt={car.endsAt} />
            </dd>
          </div>
        </dl>
        <div className="rpcard__act d-only">
          <button type="button" className="btn btn--pri" onClick={() => say(alert.done)}>
            <Icon name="bell" size={18} />
            {alert.label}
          </button>
          <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
            <Icon name="star" filled={on} size={18} />
            {on ? t('car.watching') : t('car.watch')}
          </button>
          <div className="rpcard__links">
            <ShareButton label={t('rp.share')} />
            <button type="button" className="btn btn--text btn--sm" onClick={() => say(t('act.openToast'))}>
              {t('act.open')}
              <Icon name="ext" size={16} />
            </button>
          </div>
        </div>
        <p className="acts__note">{t('foot.legal')}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- costs: every line, largest first

function Fees({ car }: { car: Car }) {
  const { t, f } = useApp();
  const transportHint =
    car.city === 'dubai' ? t('fee.transportLocal') : t('fee.transportHint', { city: t(`city.${car.city}`) });
  const rows = [
    { k: 'fee', label: t('fee.auction'), hint: t('fee.auctionHint'), v: car.auctionFee },
    ...car.repairs.map((r) => ({ k: r.key, label: t(`rep.${r.key}`), hint: t('fee.repairs'), v: r.amount })),
    { k: 'trf', label: t('fee.transfer'), hint: t('fee.transferHint'), v: car.transfer },
    { k: 'trp', label: t('fee.transport'), hint: transportHint, v: car.transport },
  ].sort((a, b) => b.v - a.v);
  const top = Math.max(1, rows[0].v);
  return (
    <ul className="fees">
      {rows.map((r) => (
        <li key={r.k} className="fee">
          <span className="fee__l">
            {r.label}
            <small>{r.hint}</small>
          </span>
          <span className="fee__bar" aria-hidden="true">
            <i style={{ width: `${(r.v / top) * 100}%` }} />
          </span>
          <b className="fee__v num">{f.aed(r.v)}</b>
        </li>
      ))}
      <li className="fee fee--total">
        <span className="fee__l">{t('fee.total')}</span>
        <b className="fee__v num">{f.aed(car.costs)}</b>
      </li>
    </ul>
  );
}

// ---------------------------------------------------------------- the two charts

const DAY = 86_400_000;
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The comparable listings by mileage and price, with this car's mileage and its estimated value. */
function CompsPlot({ car }: { car: Car }) {
  const { t, f } = useApp();
  const kms = [...car.comps.map((c) => c.km), car.km];
  const k0 = Math.min(...kms);
  const k1 = Math.max(...kms);
  const pad = Math.max(3000, (k1 - k0) * 0.08);
  const lo = k0 - pad;
  const hi = k1 + pad;
  return (
    <Scatter
      x={{ lo, hi, ticks: (n) => niceTicks(lo, hi, n).map((v) => ({ v, label: f.k(v) })) }}
      xTitle={t('rp.km')}
      aria={t('rp.compsAria', { n: car.comps.length, km: f.km(car.km), v: f.aed(car.resale) })}
      pts={car.comps.map((c, i) => ({
        k: `c${i}`,
        x: c.km,
        y: c.price,
        tip: (
          <>
            <p className="tip__name">
              {c.trim} · {c.year}
            </p>
            <p className="tip__meta num">
              {f.km(c.km)} · {t(`city.${c.city}`)} · {t(`seller.${c.seller}`)}
            </p>
            <dl className="tip__rows num">
              <div>
                <dt>{t('th.listed')}</dt>
                <dd>{t('b.days', { n: c.days })}</dd>
              </div>
              <div>
                <dt>{t('th.price')}</dt>
                <dd>{f.aed(c.price)}</dd>
              </div>
            </dl>
          </>
        ),
      }))}
      vref={{ v: car.km, label: t('rp.thisCar', { km: f.km(car.km) }) }}
      est={{ x: car.km, y: car.resale, label: t('rp.est', { v: f.k(car.resale) }) }}
    />
  );
}

/** The similar past sales by date and hammer price, with the likely price and the max bid. */
function SalesPlot({ car }: { car: Car }) {
  const { t, f } = useApp();
  const days = car.sales.map((s) => Date.parse(`${s.date}T00:00:00Z`));
  const lo = Math.min(...days) - 5 * DAY;
  const hi = Math.max(...days) + 5 * DAY;
  const ticks = (n: number) => {
    const out: number[] = [];
    const d = new Date(lo);
    for (let y = d.getUTCFullYear(), m = d.getUTCMonth(); Date.UTC(y, m, 1) <= hi; m++) {
      for (const day of [1, 15]) {
        const ms = Date.UTC(y, m, day);
        if (ms >= lo && ms <= hi) out.push(ms);
      }
    }
    const firsts = out.filter((ms) => new Date(ms).getUTCDate() === 1);
    const keep = out.length <= n ? out : firsts.length >= 2 ? firsts : out.filter((_, i) => i % 2 === 0);
    return keep.map((v) => ({ v, label: f.date(isoOf(v)) }));
  };
  const prices = car.sales.map((s) => s.price);
  return (
    <Scatter
      x={{ lo, hi, ticks }}
      xTitle={t('rp.date')}
      aria={t('rp.salesAria', {
        n: car.sales.length,
        a: f.aed(Math.min(...prices)),
        b: f.aed(Math.max(...prices)),
        v: f.aed(car.likely),
      })}
      pts={car.sales.map((s, i) => ({
        k: s.lot + s.date,
        x: days[i],
        y: s.price,
        tip: (
          <>
            <p className="tip__name num">
              {f.date(s.date)} · {t('th.lot')} {s.lot}
            </p>
            <p className="tip__meta num">
              {s.year} · {f.km(s.km)}
            </p>
            <dl className="tip__rows num">
              <div>
                <dt>{t('th.hammer')}</dt>
                <dd>{f.aed(s.price)}</dd>
              </div>
            </dl>
          </>
        ),
      }))}
      hrefs={[
        { v: car.likely, label: t('rp.refLikely', { v: f.k(car.likely) }), tone: 'likely' },
        { v: car.maxBid, label: t('rp.refMax', { v: f.k(car.maxBid) }), tone: 'max' },
      ]}
    />
  );
}

interface Pt { k: string; x: number; y: number; tip: ReactNode }

/** A small scatter chart in AED, with reference lines named on the chart and a hover card per point. */
function Scatter({
  pts,
  x,
  xTitle,
  aria,
  vref,
  hrefs = [],
  est,
}: {
  pts: Pt[];
  x: { lo: number; hi: number; ticks(n: number): { v: number; label: string }[] };
  xTitle: string;
  aria: string;
  vref?: { v: number; label: string };
  hrefs?: { v: number; label: string; tone: 'likely' | 'max' }[];
  est?: { x: number; y: number; label: string };
}) {
  const { t, f } = useApp();
  const [box, w] = useWidth<HTMLDivElement>();
  const [on, setOn] = useState<string | null>(null);
  const pointer = useRef('mouse');

  const narrow = w < 520;
  const H = narrow ? 240 : 290;
  const P = { l: 44, r: 12, t: 34, b: 44 };
  const iw = Math.max(1, w - P.l - P.r);
  const ih = H - P.t - P.b;

  const ys = [...pts.map((p) => p.y), ...hrefs.map((r) => r.v), ...(est ? [est.y] : [])];
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const ypad = Math.max(1000, (y1 - y0) * 0.14);
  const ylo = y0 - ypad;
  const yhi = y1 + ypad;
  const sx = (v: number) => P.l + ((v - x.lo) / (x.hi - x.lo)) * iw;
  const sy = (v: number) => P.t + (1 - (v - ylo) / (yhi - ylo)) * ih;
  const yTicks = niceTicks(ylo, yhi, narrow ? 3 : 4).filter((v) => v >= ylo && v <= yhi);
  const xTicks = x
    .ticks(narrow ? 3 : 5)
    .filter((tk) => tk.v >= x.lo && tk.v <= x.hi)
    .map((tk) => ({ ...tk, px: sx(tk.v) }))
    .filter((tk) => tk.px - textW(tk.label) / 2 >= P.l - 8 && tk.px + textW(tk.label) / 2 <= w);

  const placed = pts.map((p) => ({ ...p, px: sx(p.x), py: sy(p.y) }));
  const act = placed.find((p) => p.k === on);

  const nearest = (e: { currentTarget: Element; clientX: number; clientY: number }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    let best: string | null = null;
    let bd = 24 * 24;
    for (const p of placed) {
      const d = (p.px - mx) ** 2 + (p.py - my) ** 2;
      if (d < bd) {
        bd = d;
        best = p.k;
      }
    }
    return best;
  };

  // labels on top: the unit at the start, the vertical line's name centred on it
  const unit = t('rp.price');
  const top = spread(
    [{ c: textW(unit, 11) / 2, w: textW(unit, 11) }, ...(vref ? [{ c: sx(vref.v), w: textW(vref.label) }] : [])],
    w,
    12,
  );
  // horizontal lines: the higher one named above, the lower one below when they are close
  const lines = [...hrefs].sort((a, b) => b.v - a.v);
  const estRight = est ? sx(est.x) + 12 + textW(est.label) <= w - P.r : true;

  return (
    <div className="plot" ref={box}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={aria}
          onPointerDown={(e) => {
            pointer.current = e.pointerType;
            if (e.pointerType !== 'mouse') setOn(nearest(e));
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') setOn(nearest(e));
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setOn(null);
          }}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line className="g-grid" x1={P.l} x2={w - P.r} y1={sy(v)} y2={sy(v)} />
              <text className="g-tick" x={P.l - 8} y={sy(v)} textAnchor="end" dominantBaseline="middle">
                {f.k(v)}
              </text>
            </g>
          ))}
          {xTicks.map((tk) => (
            <text key={tk.v} className="g-tick" x={tk.px} y={P.t + ih + 18} textAnchor="middle">
              {tk.label}
            </text>
          ))}
          <line className="g-axisline" x1={P.l} x2={w - P.r} y1={P.t + ih} y2={P.t + ih} />
          <text className="g-axis" x={top[0]} y={14}>
            {unit}
          </text>
          <text className="g-axis" x={w - P.r} y={H - 6} textAnchor="end">
            {xTitle}
          </text>

          {vref && (
            <>
              <line className="g-ref" x1={sx(vref.v)} x2={sx(vref.v)} y1={22} y2={P.t + ih} />
              <text className="g-reflbl" x={top[1]} y={14}>
                {vref.label}
              </text>
            </>
          )}
          {lines.map((r, i) => {
            const y = sy(r.v);
            const above = i === 0 || y - sy(lines[i - 1].v) > 24;
            return (
              <g key={r.tone}>
                <line className={cx('g-hl', `is-${r.tone}`)} x1={P.l} x2={w - P.r} y1={y} y2={y} />
                <text className="g-reflbl" x={w - P.r} y={above ? y - 7 : y + 16} textAnchor="end">
                  {r.label}
                </text>
              </g>
            );
          })}

          {placed.map((p) => (
            <circle key={p.k} className="g-dot" cx={p.px} cy={p.py} r={5} />
          ))}
          {act && <circle className="g-dot g-dot--on" cx={act.px} cy={act.py} r={7} />}

          {est && (
            <>
              <circle className="g-est" cx={sx(est.x)} cy={sy(est.y)} r={7} />
              <text
                className="g-estlbl"
                x={sx(est.x) + (estRight ? 12 : -12)}
                y={sy(est.y) + 4}
                textAnchor={estRight ? 'start' : 'end'}
              >
                {est.label}
              </text>
            </>
          )}
        </svg>
      )}
      {act && (
        <Tip x={act.px} y={act.py} width={w} w={narrow ? 188 : 216}>
          {act.tip}
        </Tip>
      )}
    </div>
  );
}
