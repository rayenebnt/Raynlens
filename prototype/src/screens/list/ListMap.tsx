import { useMemo, useRef, useState } from 'react';
import type { Band, Car } from '../../lib/data';
import { cx, lotHref, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { BandIcon, Countdown, Icon, ScoreBadge } from '../../components/bits';
import { pctTick, shapePath, Tip, useWidth } from '../../components/charts';
import { EmptyList, MobileControls, QuickBar, TagList, type ListModel } from './model';

// D · the whole sale on one chart: likely price (or closing time) across, estimated margin up.
// The table under the chart lists the same cars, so nothing depends on the chart alone.

type Axis = 'price' | 'time';
const DRAW: Band[] = ['risky', 'fair', 'good'];
const LEGEND: Band[] = ['good', 'fair', 'risky'];
const FIRST_ROWS = 20;

export function ListMap({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const [axis, setAxis] = useState<Axis>('price');
  const [active, setActive] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const byMargin = useMemo(() => m.shown.slice().sort((a, b) => b.margin - a.margin), [m.shown]);
  const picked = active ? (m.shown.find((c) => c.id === active) ?? null) : null;
  const rows = all ? byMargin : byMargin.slice(0, FIRST_ROWS);

  return (
    <section className="wrap lmap" aria-labelledby="results-title">
      <h2 className="sr" id="results-title">
        {t('list.label')}
      </h2>
      <QuickBar m={m} sort={false} />
      <div className="lcards__tags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />

      {!m.shown.length ? (
        <EmptyList m={m} />
      ) : (
        <>
          <div className="mapc">
            <div className="mapc__head">
              <ul className="legend">
                {LEGEND.map((b) => (
                  <li key={b} className={`is-${b}`}>
                    <BandIcon band={b} size={10} />
                    {t(`bandShort.${b}`)}
                  </li>
                ))}
              </ul>
              <div className="seg seg--sm" role="group" aria-label={t('mp.axis')}>
                <button type="button" aria-pressed={axis === 'price'} onClick={() => setAxis('price')}>
                  {t('mp.axPrice')}
                </button>
                <button type="button" aria-pressed={axis === 'time'} onClick={() => setAxis('time')}>
                  {t('mp.axTime')}
                </button>
              </div>
            </div>
            <DealMap cars={m.shown} axis={axis} active={active} setActive={setActive} />
            <p className="mapc__hint d-only">
              {t('mp.hint')}
              {axis === 'time' && ` ${t('mp.closedOff')}`}
            </p>
            <div className="mapc__pick m-only" aria-live="polite">
              {picked ? <PickedCar car={picked} /> : <p className="muted">{t('mp.tap')}</p>}
            </div>
          </div>

          <div className="mtable">
            <h3 className="lbl" id="mt-title">
              {t('mp.table')}
            </h3>
            <table className="mtbl" aria-labelledby="mt-title">
              <thead>
                <tr>
                  <th scope="col">{t('th.car')}</th>
                  <th scope="col" className="ta-e">
                    {t('th.likely')}
                  </th>
                  <th scope="col" className="ta-e">
                    {t('th.margin')}
                  </th>
                  <th scope="col" className="ta-e">
                    {t('th.profit')}
                  </th>
                  <th scope="col" className="ta-c">
                    {t('th.score')}
                  </th>
                  <th scope="col" className="ta-e">
                    {t('th.ends')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    className={cx(active === c.id && 'is-on')}
                    onMouseEnter={() => setActive(c.id)}
                    onMouseLeave={() => setActive(null)}
                  >
                    <td className="mt-car">
                      <a className="mt-link" href={lotHref(c.id)}>
                        {c.name}
                      </a>
                      <small className="num">
                        {c.year} · {f.km(c.km)} · {t('list.lot', { id: c.id })}
                      </small>
                    </td>
                    <td className="mt-likely num ta-e" data-label={t('th.likely')}>{f.aed(c.likely)}</td>
                    <td className={cx('mt-margin num ta-e', c.margin < 0 && 'is-neg')} data-label={t('th.margin')}>{f.pct(c.margin)}</td>
                    <td className={cx('mt-profit num ta-e', c.profit < 0 && 'is-neg')} data-label={t('th.profit')}>{f.aed(c.profit, true)}</td>
                    <td className="mt-score ta-c">
                      <span className={cx('sc num', `is-${c.band}`)} aria-label={t('score.aria', { score: c.score, band: t(`band.${c.band}`) })}>
                        <BandIcon band={c.band} />
                        {c.score}
                      </span>
                    </td>
                    <td className="mt-ends ta-e" data-label={t('th.ends')}>
                      <Countdown endsAt={c.endsAt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {byMargin.length > FIRST_ROWS && (
              <button type="button" className="btn btn--text btn--sm more" aria-expanded={all} onClick={() => setAll(!all)}>
                {all ? t('b.less') : t('b.more', { n: byMargin.length - FIRST_ROWS })}
                <Icon name="down" size={16} className={cx(all && 'up')} />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the chart

const H_HOUR = 3600_000;
const UAE = 4 * H_HOUR; // UTC+4 all year
const LOG_LO = Math.log(15_000);
const LOG_HI = Math.log(250_000);
const Y_LO = -0.1;
const Y_HI = 0.175;
const Y_TICKS = [-0.1, -0.05, 0, 0.05, 0.1, 0.15];

function hourTicks(from: number, to: number): number[] {
  const out: number[] = [];
  for (let tk = Math.ceil((from + UAE) / H_HOUR) * H_HOUR - UAE; tk <= to; tk += H_HOUR) out.push(tk);
  return out;
}

function DealMap({ cars, axis, active, setActive }: { cars: Car[]; axis: Axis; active: string | null; setActive(id: string | null): void }) {
  const { t, f, lang } = useApp();
  const [box, w] = useWidth<HTMLDivElement>();
  const now = useEvery(15_000);
  const pointer = useRef<string>('mouse');

  const narrow = w < 640;
  const H = narrow ? 300 : 430;
  const P = { l: narrow ? 42 : 54, r: narrow ? 10 : 18, t: 30, b: 46 };
  const iw = Math.max(1, w - P.l - P.r);
  const ih = H - P.t - P.b;

  const pts = axis === 'price' ? cars : cars.filter((c) => c.endsAt > now);
  const last = Math.max(now + H_HOUR, ...pts.map((c) => c.endsAt));
  const sx = (v: number) =>
    P.l + (axis === 'price' ? (Math.log(v) - LOG_LO) / (LOG_HI - LOG_LO) : (v - now) / (last - now)) * iw;
  const sy = (v: number) => P.t + (1 - (Math.max(Y_LO, Math.min(Y_HI, v)) - Y_LO) / (Y_HI - Y_LO)) * ih;

  const xTicks =
    axis === 'price'
      ? (narrow ? [20_000, 50_000, 100_000, 200_000] : [20_000, 30_000, 50_000, 70_000, 100_000, 150_000, 200_000]).map((v) => ({
          x: sx(v),
          label: f.k(v),
        }))
      : hourTicks(now, last)
          .filter((_, i, all) => !narrow || all.length <= 4 || i % 2 === 0)
          .map((ms) => ({ x: sx(ms), label: f.time(ms) }))
          .filter((tk) => tk.x - P.l > 16);

  const placed = pts.map((c) => ({ c, x: sx(axis === 'price' ? c.likely : c.endsAt), y: sy(c.margin) }));
  const on = placed.find((p) => p.c.id === active);

  const nearest = (e: { currentTarget: Element; clientX: number; clientY: number }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let best: (typeof placed)[number] | null = null;
    let bd = 24 * 24;
    for (const p of placed) {
      const d = (p.x - px) ** 2 + (p.y - py) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  };

  const axisName = t(axis === 'price' ? 'mp.axPrice' : 'mp.axTime').toLowerCase();

  return (
    <div className="dmap" ref={box}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={t('mp.aria', { n: pts.length, axis: axisName })}
          onPointerDown={(e) => {
            pointer.current = e.pointerType;
            if (e.pointerType !== 'mouse') setActive(nearest(e)?.c.id ?? null);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') setActive(nearest(e)?.c.id ?? null);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setActive(null);
          }}
          onClick={(e) => {
            if (pointer.current !== 'mouse') return;
            const p = nearest(e);
            if (p) window.location.hash = lotHref(p.c.id);
          }}
          className={cx(on && 'is-hover')}
        >
          {Y_TICKS.map((v) => (
            <g key={v}>
              <line className="g-grid" x1={P.l} x2={w - P.r} y1={sy(v)} y2={sy(v)} />
              <text className="g-tick" x={P.l - 8} y={sy(v)} textAnchor="end" dominantBaseline="middle">
                {pctTick(v, lang)}
              </text>
            </g>
          ))}
          {xTicks.map((tk) => (
            <g key={tk.label}>
              <line className="g-grid g-grid--x" x1={tk.x} x2={tk.x} y1={P.t} y2={P.t + ih} />
              <text className="g-tick" x={tk.x} y={P.t + ih + 18} textAnchor="middle">
                {tk.label}
              </text>
            </g>
          ))}
          <line className="g-ref" x1={P.l} x2={w - P.r} y1={sy(0)} y2={sy(0)} />
          <text className="g-reflbl" x={w - P.r} y={sy(0) - 7} textAnchor="end">
            {t('mp.ref0')}
          </text>
          <line className="g-ref" x1={P.l} x2={w - P.r} y1={sy(0.1)} y2={sy(0.1)} />
          <text className="g-reflbl" x={w - P.r} y={sy(0.1) - 7} textAnchor="end">
            {t('mp.ref10')}
          </text>
          <text className="g-axis" x={P.l} y={14}>
            {t('mp.y')}
          </text>
          <text className="g-axis" x={w - P.r} y={H - 6} textAnchor="end">
            {t(axis === 'price' ? 'mp.xPrice' : 'mp.xTime')}
          </text>
          {DRAW.map((b) =>
            placed
              .filter((p) => p.c.band === b)
              .map((p) => <path key={p.c.id} className={cx('g-pt', `is-${b}`)} d={shapePath(b, p.x, p.y, 5.5)} />),
          )}
          {on && <path className={cx('g-pt g-pt--on', `is-${on.c.band}`)} d={shapePath(on.c.band, on.x, on.y, 9)} />}
        </svg>
      )}
      {on && pointer.current === 'mouse' && (
        <Tip x={on.x} y={on.y} width={w}>
          <MapTip car={on.c} />
        </Tip>
      )}
    </div>
  );
}

function MapTip({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <>
      <p className="tip__name">{car.name}</p>
      <p className="tip__meta num">
        {car.year} · {f.km(car.km)} · {t('list.lot', { id: car.id })}
      </p>
      <dl className="tip__rows num">
        <div>
          <dt>{t('th.likely')}</dt>
          <dd>{f.aed(car.likely)}</dd>
        </div>
        <div>
          <dt>{t('th.margin')}</dt>
          <dd>{f.pct(car.margin)}</dd>
        </div>
        <div>
          <dt>{t('th.profit')}</dt>
          <dd>{f.aed(car.profit, true)}</dd>
        </div>
        <div>
          <dt>{t('th.score')}</dt>
          <dd>
            <span className={cx('sc', `is-${car.band}`)}>
              <BandIcon band={car.band} />
              {car.score}
            </span>
          </dd>
        </div>
        <div>
          <dt>{t('th.ends')}</dt>
          <dd>
            <Countdown endsAt={car.endsAt} />
          </dd>
        </div>
      </dl>
    </>
  );
}

function PickedCar({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <div className="picked">
      <div className="picked__head">
        <div>
          <p className="picked__name">{car.name}</p>
          <p className="tip__meta num">
            {car.year} · {f.km(car.km)} · {t('list.lot', { id: car.id })}
          </p>
        </div>
        <ScoreBadge car={car} />
      </div>
      <dl className="picked__nums num">
        <div>
          <dt className="lbl">{t('th.likely')}</dt>
          <dd>{f.aed(car.likely)}</dd>
        </div>
        <div>
          <dt className="lbl">{t('th.margin')}</dt>
          <dd className={cx(car.margin < 0 && 'is-neg')}>{f.pct(car.margin)}</dd>
        </div>
        <div>
          <dt className="lbl">{t('th.ends')}</dt>
          <dd>
            <Countdown endsAt={car.endsAt} />
          </dd>
        </div>
      </dl>
      <a className="btn btn--pri picked__go" href={lotHref(car.id)}>
        {t('mp.open')}
        <Icon name="right" size={16} />
      </a>
    </div>
  );
}
