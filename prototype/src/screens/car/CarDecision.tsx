import { adviceOf, checks, watchOuts, type Car } from '../../lib/data';
import { cx, useApp } from '../../lib/app';
import { BandChip, BandIcon, Countdown, Icon, SpecsTag } from '../../components/bits';
import { CarArt, VIEWS } from '../../components/CarArt';
import { spread, textW, useWidth } from '../../components/charts';
import { ActionBar, alertOf, CarBars, CompsTable, CostsList, Deposit, Facts, SalesTable, watchText } from './parts';

// B · the answer first: how high to bid, where the profit comes from, and the evidence behind it.

export function CarDecision({ car }: { car: Car }) {
  const { t, f, say, watched, toggleWatch } = useApp();
  const advice = adviceOf(car);
  const vars = {
    max: f.aed(car.maxBid),
    likely: f.aed(car.likely),
    profit: f.aed(car.profit),
    loss: f.aed(-car.profit),
    bid: f.aed(car.bid),
  };
  const on = watched.has(car.id);
  const alert = alertOf(car, t, f);
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];

  return (
    <main id="main" className="car car--b">
      <CarBars car={car} />

      <div className="wrap dec">
        <section className={cx('dhero', `is-${car.band}`)} aria-labelledby="page-title">
          <div className="dhero__car">
            <div className="dhero__img">
              <CarArt car={car} hero label={t('car.photoLabel', { name: car.name, view: t('g.side') })} />
              <span className="gal__specs">
                <SpecsTag specs={car.specs} />
              </span>
            </div>
            <h1 id="page-title" tabIndex={-1}>
              {car.name}
            </h1>
            <p className="ctitle__meta num">
              <span>{car.year}</span>
              <span aria-hidden="true">·</span>
              <span>{f.km(car.km)}</span>
              <span aria-hidden="true">·</span>
              <span>{t('car.lot', { id: car.id })}</span>
            </p>
          </div>

          <div className="dhero__ans">
            <p className="dhero__k">
              <span className="lbl">{t('dec.k')}</span>
              <BandChip band={car.band} />
            </p>
            <h2 className="dhero__h num">{t(`dec.h.${advice}`, vars)}</h2>
            <p className="dhero__s">{t(`dec.s.${advice}`, vars)}</p>
            <dl className="dkpis">
              <div>
                <dt className="lbl">{t('v.profit')}</dt>
                <dd>
                  <b className={cx('num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>{f.aed(car.profit, true)}</b>
                  <small className="num">{f.pct(car.margin)}</small>
                </dd>
              </div>
              <div>
                <dt className="lbl">{t('v.score')}</dt>
                <dd>
                  <b className="num">
                    {car.score}
                    <span className="kpi__of">/100</span>
                  </b>
                </dd>
              </div>
              <div>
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
              <div>
                <dt className="lbl">{t('car.currentBid')}</dt>
                <dd>
                  <b className="num">{f.aed(car.bid)}</b>
                  <Countdown endsAt={car.endsAt} />
                </dd>
              </div>
            </dl>
          </div>

          <div className="dhero__act d-only">
            <button type="button" className="btn btn--pri" onClick={() => say(alert.done)}>
              <Icon name="bell" size={18} />
              {alert.label}
            </button>
            <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
              <Icon name="star" filled={on} size={18} />
              {on ? t('car.watching') : t('car.watch')}
            </button>
            <button type="button" className="btn btn--text" onClick={() => say(t('act.openToast'))}>
              {t('act.open')}
              <Icon name="ext" size={16} />
            </button>
            <p className="acts__note">{t('foot.legal')}</p>
          </div>
        </section>

        <div className="dgrid">
          <section className="sec" aria-labelledby="br-t">
            <h2 className="sec__title" id="br-t">
              {t('dec.bridge')}
            </h2>
            <Bridge car={car} />
          </section>
          <Reasons car={car} />
        </div>

        <section className="sec" aria-labelledby="pf-t">
          <h2 className="sec__title" id="pf-t">
            {t('dec.proof')}
          </h2>
          <div className="proofs">
            <Proof car={car} kind="resale" />
            <Proof car={car} kind="likely" />
          </div>
        </section>

        <section className="sec dmore">
          <details>
            <summary>
              <span>{t('b.costs')}</span>
              <b className="num">{f.aed(car.costs)}</b>
            </summary>
            <div className="dmore__in">
              <CostsList car={car} />
              <Deposit car={car} />
            </div>
          </details>
          <details>
            <summary>
              <span>{t('dec.photos', { n: VIEWS.length })}</span>
            </summary>
            <ul className="dshots">
              {VIEWS.map((v) => (
                <li key={v}>
                  <CarArt car={car} view={v} label={t('car.photoLabel', { name: car.name, view: t(`g.${v}`) })} />
                </li>
              ))}
            </ul>
          </details>
          <details>
            <summary>
              <span>{t('d.title')}</span>
            </summary>
            <div className="dmore__in">
              <Facts car={car} />
            </div>
          </details>
        </section>
      </div>

      <ActionBar car={car} />
    </main>
  );
}

// ---------------------------------------------------------------- where the profit comes from

/** A bridge from the gap between resale and likely price down to the profit, one row per cost. */
function Bridge({ car }: { car: Car }) {
  const { t, f } = useApp();
  const gap = car.resale - car.likely;
  const steps = [
    { k: 'fee', label: t('fee.auction'), v: car.auctionFee },
    { k: 'rep', label: t('fee.repairs'), v: car.repairsTotal },
    { k: 'trf', label: t('fee.transfer'), v: car.transfer },
    { k: 'trp', label: t('fee.transport'), v: car.transport },
  ];
  let run = gap;
  const rows = steps.map((s) => {
    const from = run;
    run -= s.v;
    return { ...s, from, to: run };
  });
  const lo = Math.min(0, car.profit, gap);
  const hi = Math.max(0, gap);
  const span = Math.max(1, hi - lo);
  const pos = (v: number) => ((v - lo) / span) * 100;
  const bar = (a: number, b: number) => ({
    insetInlineStart: `${pos(Math.min(a, b))}%`,
    width: `${Math.max(0.6, pos(Math.max(a, b)) - pos(Math.min(a, b)))}%`,
  });

  return (
    <div
      className="bridge"
      role="img"
      aria-label={t('br.aria', { gap: f.aed(gap), costs: f.aed(car.costs), profit: f.aed(car.profit, true) })}
    >
      <div className="bridge__row">
        <span className="bridge__l">
          {t('br.gap')}
          <small className="num">
            {f.aed(car.resale)} − {f.aed(car.likely)}
          </small>
        </span>
        <span className="bridge__track">
          <i className="bridge__zero" style={{ insetInlineStart: `${pos(0)}%` }} />
          <i className="bridge__bar is-gap" style={bar(0, gap)} />
        </span>
        <b className="bridge__v num">{f.aed(gap, true)}</b>
      </div>
      {rows.map((r) => (
        <div className="bridge__row" key={r.k}>
          <span className="bridge__l">{r.label}</span>
          <span className="bridge__track">
            <i className="bridge__zero" style={{ insetInlineStart: `${pos(0)}%` }} />
            <i className="bridge__bar is-cost" style={bar(r.from, r.to)} />
          </span>
          <b className="bridge__v num">{f.aed(-r.v)}</b>
        </div>
      ))}
      <div className="bridge__row bridge__row--sum">
        <span className="bridge__l">{t('m.profit')}</span>
        <span className="bridge__track">
          <i className="bridge__zero" style={{ insetInlineStart: `${pos(0)}%` }} />
          <i className={cx('bridge__bar', car.profit >= 0 ? 'is-pos' : 'is-neg')} style={bar(0, car.profit)} />
        </span>
        <b className={cx('bridge__v num', car.profit >= 0 ? 'is-pos' : 'is-neg')}>{f.aed(car.profit, true)}</b>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- what matters

function Reasons({ car }: { car: Car }) {
  const { t, f } = useApp();
  const minus = watchOuts(car).slice(0, 4);
  const plus = checks(car);
  return (
    <section className="sec" aria-labelledby="why-t">
      <h2 className="sec__title" id="why-t">
        {t('dec.why')}
      </h2>
      {minus.length > 0 && (
        <div className="why">
          <h3 className="lbl">{t('dec.watch')}</h3>
          <ul>
            {minus.map((w) => (
              <li key={w.key} className={cx('why__i', `is-${w.level}`)}>
                <BandIcon band={w.level} size={10} />
                <div>
                  <b>{t(`w.${w.key}.t`)}</b>
                  <span>{watchText(car, w, t, f)}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plus.length > 0 && (
        <div className="why">
          <h3 className="lbl">{t('dec.plus')}</h3>
          <ul className="why__ok">
            {plus.map((k) => (
              <li key={k}>
                <Icon name="check" size={16} />
                {t(`ok.${k}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!minus.length && !plus.length && <p className="muted">{t('w.none')}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- the evidence: every listing and sale on one line

interface StripMark { v: number; label: string; tone: 'resale' | 'likely' | 'max' }

function Proof({ car, kind }: { car: Car; kind: 'resale' | 'likely' }) {
  const { t, f } = useApp();
  const values = kind === 'resale' ? car.comps.map((c) => c.price) : car.sales.map((s) => s.price);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const marks: StripMark[] =
    kind === 'resale'
      ? [{ v: car.resale, label: t('pf.est', { v: f.k(car.resale) }), tone: 'resale' }]
      : [
          { v: car.likely, label: t('pf.likelyM', { v: f.k(car.likely) }), tone: 'likely' },
          { v: car.maxBid, label: t('pf.maxM', { v: f.k(car.maxBid) }), tone: 'max' },
        ];
  const aria =
    kind === 'resale'
      ? t('pf.compsAria', { n: values.length, a: f.aed(lo), b: f.aed(hi), v: f.aed(car.resale) })
      : t('pf.salesAria', { n: values.length, a: f.aed(lo), b: f.aed(hi), v: f.aed(car.likely), m: f.aed(car.maxBid) });

  return (
    <div className="proof">
      <h3 className="lbl">{kind === 'resale' ? t('pf.resale', { n: values.length }) : t('pf.likely', { n: values.length })}</h3>
      <DotStrip values={values} marks={marks} aria={aria} />
      <p className="proof__range num">{t('pf.range', { a: f.aed(lo), b: f.aed(hi) })}</p>
      <details className="proof__tbl">
        <summary>{kind === 'resale' ? t('pf.seeComps', { n: values.length }) : t('pf.seeSales', { n: values.length })}</summary>
        {kind === 'resale' ? <CompsTable car={car} id="pf-comps" all /> : <SalesTable car={car} id="pf-sales" all />}
      </details>
    </div>
  );
}

/** Each value as a dot on one price line, stacked where they meet, with the estimates marked above. */
function DotStrip({ values, marks, aria }: { values: number[]; marks: StripMark[]; aria: string }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const all = [...values, ...marks.map((m) => m.v)];
  const lo0 = Math.min(...all);
  const hi0 = Math.max(...all);
  const pad = Math.max(500, (hi0 - lo0) * 0.08);
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const R = 5;
  const sx = (v: number) => R + 2 + ((v - lo) / (hi - lo)) * Math.max(1, w - 2 * (R + 2));

  // stack dots that would touch
  const levels: number[][] = [];
  const dots = values
    .slice()
    .sort((a, b) => a - b)
    .map((v) => {
      const x = sx(v);
      let lv = 0;
      while ((levels[lv] ?? []).some((px) => Math.abs(px - x) < 2 * R + 2)) lv++;
      (levels[lv] ??= []).push(x);
      return { x, lv };
    });
  const depth = Math.max(1, levels.length);
  const base = 34 + depth * (2 * R + 1);
  const H = base + 10;
  const lefts = spread(
    marks.map((m) => ({ c: sx(m.v), w: textW(m.label, 12) })),
    w,
    12,
  );

  return (
    <div className="strip" ref={box}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={aria}>
          <line className="g-axisline" x1={0} x2={w} y1={base} y2={base} />
          {marks.map((m) => (
            <line key={`l${m.v}`} className={cx('strip__mark', `is-${m.tone}`)} x1={sx(m.v)} x2={sx(m.v)} y1={22} y2={base} />
          ))}
          {dots.map((d, i) => (
            <circle key={i} className="strip__dot" cx={d.x} cy={base - R - 2 - d.lv * (2 * R + 1)} r={R} />
          ))}
          {marks.map((m, i) => (
            <text key={`t${m.v}`} className={cx('strip__lbl', `is-${m.tone}`)} x={lefts[i]} y={13}>
              {m.label}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
