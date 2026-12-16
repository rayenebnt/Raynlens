import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Car } from '../../lib/data';
import { cx, isPro, SAMPLE_LOT, useApp } from '../../lib/app';
import { changeOf, historyOf, type Month } from '../../lib/history';
import { nowMs } from '../../lib/time';
import { Icon } from '../../components/bits';

// Price history (Pro): the monthly medians of the hammer price and the resale value over 12 months,
// as a chart or as a table. Other plans see it on the example car only; elsewhere a locked placeholder
// that draws no real figure.

type View = 'chart' | 'table';
type Series = 'resale' | 'hammer';
const SERIES: Series[] = ['resale', 'hammer'];

export function PriceHistory({ car }: { car: Car }) {
  const { t, f, account } = useApp();
  const pro = isPro(account.plan);
  const sample = !pro && car.id === SAMPLE_LOT;
  const [view, setView] = useState<View>('chart');
  const [now] = useState(nowMs);
  const months = useMemo(() => historyOf(car, now), [car, now]);
  const last = months[months.length - 1];
  const low = months.reduce((a, b) => (b.hammer < a.hammer ? b : a));
  const summer = [5, 6, 7, 8].includes(new Date(low.ms).getUTCMonth());

  return (
    <section className="sec hist" aria-labelledby="ph-title">
      <header className="hist__head">
        <div>
          <h2 className="sec__title" id="ph-title">
            {t('ph.title')}
            <span className="protag">{t('tag.pro')}</span>
          </h2>
          <p className="blk__how">{t('ph.sub', { model: `${car.make} ${car.model}`, years: `${car.year - 1}–${car.year + 1}` })}</p>
        </div>
        {(pro || sample) && (
          <div className="seg" role="group" aria-label={t('ph.view')}>
            {(['chart', 'table'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {t(`ph.${v}`)}
              </button>
            ))}
          </div>
        )}
      </header>

      {!pro && !sample ? (
        <HistoryLock />
      ) : (
        <>
          {sample && (
            <p className="sample">
              <Icon name="check" size={16} />
              <span>{t('ph.sample')}</span>
            </p>
          )}
          <ul className="hist__keys">
            {SERIES.map((s) => (
              <li key={s}>
                <i className={cx('hist__key', `is-${s}`)} aria-hidden="true" />
                <span className="hist__name">
                  {t(`ph.${s}`)} <small>· {t(`ph.${s}D`)}</small>
                </span>
                <b className="hist__val num">{f.aed(last[s])}</b>
                <span className="hist__chg num">{t('ph.chg', { pct: f.pct(changeOf(months.map((m) => m[s]))) })}</span>
              </li>
            ))}
          </ul>
          {view === 'chart' ? <Chart months={months} /> : <HistoryTable months={months} />}
          <p className="hist__sum">
            {t('ph.sum', {
              h: f.pct(changeOf(months.map((m) => m.hammer))),
              r: f.pct(changeOf(months.map((m) => m.resale))),
              gap: f.aed(last.resale - last.hammer),
            })}
          </p>
          {summer && <p className="blk__how">{t('ph.low', { month: f.monthYear(low.ms) })}</p>}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the chart

const M = { t: 12, r: 12, b: 30, l: 46 };

/** A round step for about four grid lines. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5]) if (m * p >= raw) return m * p;
  return 10 * p;
}

function Chart({ months }: { months: Month[] }) {
  const { t, f } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [keys, setKeys] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = months.length;
  const wide = w >= 520;
  const h = wide ? 260 : 210;
  const iw = Math.max(1, w - M.l - M.r);
  const ih = h - M.t - M.b;
  const values = months.flatMap((m) => [m.hammer, m.resale]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = niceStep((hi - lo) / 4);
  // Room under the lowest line for its label, and a little above the highest.
  const y0 = Math.floor((lo - (hi - lo) * 0.14) / step) * step;
  const y1 = Math.ceil((hi + (hi - lo) * 0.04) / step) * step;
  const ticks: number[] = [];
  for (let v = y0; v <= y1 + step / 2; v += step) ticks.push(v);
  const x = (i: number) => M.l + (iw * i) / (n - 1);
  const y = (v: number) => M.t + ih - ((v - y0) / (y1 - y0)) * ih;
  const line = (s: Series) => months.map((m, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(m[s]).toFixed(1)}`).join(' ');
  // Month labels: all of them when there is room, else every second or third, always ending on this month.
  const every = iw < 300 ? 3 : iw < 520 ? 2 : 1;
  const shown = at ?? (wide ? null : n - 1);

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - M.l) / iw) * (n - 1));
    setKeys(false);
    setAt(Math.min(n - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent) => {
    const from = at ?? n - 1;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') return setAt(null);
    if (next === undefined) return;
    e.preventDefault();
    setKeys(true);
    setAt(Math.min(n - 1, Math.max(0, next)));
  };
  const say = (m: Month) =>
    `${f.monthYear(m.ms)}. ${t('ph.resale')} ${f.aed(m.resale)}, ${t('ph.hammer')} ${f.aed(m.hammer)}, ${t('ph.gap')} ${f.aed(m.resale - m.hammer)}. ${t('ph.tipSales', { n: m.sales })}.`;

  return (
    <div
      className="pchart"
      ref={box}
      tabIndex={0}
      role="group"
      aria-label={t('ph.aria')}
      onKeyDown={onKey}
      onFocus={() => {
        if (at === null) setAt(n - 1);
      }}
      onBlur={() => {
        setAt(null);
        setKeys(false);
      }}
    >
      <div className="pchart__plot" style={{ height: h }}>
        {w > 0 && (
          <svg width={w} height={h} aria-hidden="true" onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
            <g className="pchart__grid">
              {ticks.map((v) => (
                <g key={v}>
                  <line x1={M.l} x2={M.l + iw} y1={y(v)} y2={y(v)} />
                  <text x={M.l - 8} y={y(v)} dy="0.32em" textAnchor="end">
                    {f.tick(v)}
                  </text>
                </g>
              ))}
            </g>
            <g className="pchart__x">
              {months.map((m, i) =>
                (n - 1 - i) % every === 0 || i === at ? (
                  <text key={m.ms} x={x(i)} y={h - 10} textAnchor="middle" className={cx(i === at && 'is-on')}>
                    {f.month(m.ms)}
                  </text>
                ) : null,
              )}
            </g>
            {at !== null && <line className="pchart__cross" x1={x(at)} x2={x(at)} y1={M.t} y2={M.t + ih} />}
            {SERIES.map((s) => (
              <path key={s} className={cx('pchart__line', `is-${s}`)} d={line(s)} />
            ))}
            {SERIES.map((s) => (
              <text key={s} className="pchart__end" x={x(n - 1) - 4} y={y(months[n - 1][s]) + 18} textAnchor="end">
                {t(`ph.${s}`)}
              </text>
            ))}
            {at !== null &&
              SERIES.map((s) => <circle key={s} className={cx('pchart__dot', `is-${s}`)} cx={x(at)} cy={y(months[at][s])} r={4.5} />)}
          </svg>
        )}
        {wide && at !== null && (
          <Readout m={months[at]} style={x(at) < w / 2 ? { left: x(at) + 14 } : { left: x(at) - 14, transform: 'translateX(-100%)' }} />
        )}
      </div>
      {!wide && shown !== null && <Readout m={months[shown]} docked />}
      <p className="sr" aria-live="polite">
        {keys && at !== null ? say(months[at]) : ''}
      </p>
    </div>
  );
}

/** The figures of one month: a tooltip beside the crosshair, or a row under the chart on a phone. */
function Readout({ m, docked = false, style }: { m: Month; docked?: boolean; style?: CSSProperties }) {
  const { t, f } = useApp();
  return (
    <div className={cx('ptip', docked ? 'ptip--dock' : 'ptip--float')} style={style} aria-hidden="true">
      <b className="ptip__m">{f.monthYear(m.ms)}</b>
      <dl>
        {SERIES.map((s) => (
          <div key={s}>
            <dt>
              <i className={cx('hist__key', `is-${s}`)} />
              {t(`ph.${s}`)}
            </dt>
            <dd className="num">{f.aed(m[s])}</dd>
          </div>
        ))}
        <div>
          <dt>{t('ph.gap')}</dt>
          <dd className="num">{f.aed(m.resale - m.hammer)}</dd>
        </div>
      </dl>
      <small className="num">{t('ph.tipSales', { n: m.sales })}</small>
    </div>
  );
}

function HistoryTable({ months }: { months: Month[] }) {
  const { t, f } = useApp();
  return (
    <table className="tbl tbl--hist">
      <caption className="sr">{t('ph.title')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('ph.month')}</th>
          <th scope="col" className="ta-e">
            {t('ph.resaleS')}
          </th>
          <th scope="col" className="ta-e">
            {t('ph.hammerS')}
          </th>
          <th scope="col" className="ta-e">
            {t('ph.gap')}
          </th>
          <th scope="col" className="ta-e">
            {t('ph.sales')}
          </th>
        </tr>
      </thead>
      <tbody>
        {[...months].reverse().map((m) => (
          <tr key={m.ms}>
            <th scope="row">
              {f.month(m.ms)} {new Date(m.ms).getUTCFullYear()}
            </th>
            <td className="ta-e num">{f.k(m.resale)}</td>
            <td className="ta-e num">{f.k(m.hammer)}</td>
            <td className="ta-e num">{f.k(m.resale - m.hammer)}</td>
            <td className="ta-e num">{m.sales}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** For other plans: a blurred shape that stands for no real figure, and the way to Pro. */
function HistoryLock() {
  const { t, open } = useApp();
  return (
    <div className="hist__lock">
      <svg className="hist__ghost" viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
        <path className="is-resale" d="M0 56 C 70 48 130 64 200 60 S 330 92 400 98 S 520 84 600 90" />
        <path className="is-hammer" d="M0 136 C 80 128 140 150 220 146 S 350 172 420 178 S 530 160 600 168" />
      </svg>
      <div className="hist__lockin">
        <span className="hist__lockic" aria-hidden="true">
          <Icon name="lock" size={20} />
        </span>
        <p className="hist__lockt">{t('ph.lockT')}</p>
        <p className="hist__lockd">{t('ph.lockD')}</p>
        <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'pro', feature: 'history' })}>
          {t('wl.seePro')}
        </button>
      </div>
    </div>
  );
}
