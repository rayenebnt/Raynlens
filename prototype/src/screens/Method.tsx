import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { basisOf, RECORDING_SINCE, VALUED, type Conf, type RepairOp, type Valued } from '../lib/data';
import { CLASSES, FAMILIES, type CarClass, type RepairFamily } from '../lib/repair-ops';
import { useDetails, useRepairPrices } from '../lib/details';
import { outlayAt } from '../lib/money';
import { cx, lotHref, SAMPLE_LOT, useApp } from '../lib/app';
import { BUCKETS, BY_CONF, isWithin10, latestResults, MEDIAN_GAP, shareOf, TRACK_SINCE, TRACK_TOTAL, WITHIN_10, type Bucket } from '../lib/track';
import type { Fmt, Key, T } from '../lib/i18n';
import type { RepairPrices } from '../lib/snapshot';
import { Icon, More, type IconName } from '../components/bits';
import { Tpl } from '../components/lock';
import { AVERAGE_CREDIT, CREDIT_KEYS } from '../components/average';
import { priceOfCost } from './car/parts';
import { repairName } from './car/repairs';

// Method and accuracy: what each number of an analysis means, on a real lot; how close our likely price will come
// to the final hammer price (sample figures until the recorded results); and where the data comes from. What a reader
// needs first is in view; the rest waits behind « Voir le détail ».

type Def = 'verdict' | 'max' | 'total' | 'profit' | 'resale' | 'match' | 'fc' | 'costs' | 'likely' | 'recent' | 'conf';
/** The verdict and its three figures, in the car page's order, then what the resale value rests on. */
const MAIN: Def[] = ['verdict', 'max', 'total', 'profit', 'resale'];
/** The rest, behind « Voir le détail »: how cars are matched first, then the costs and what else a reader may check. */
const DETAIL: Def[] = ['match', 'fc', 'costs', 'likely', 'recent', 'conf'];
const BARS: Record<Conf, number> = { high: 3, medium: 2, low: 1 };

export function MethodPage() {
  const { t } = useApp();
  const car = VALUED.find((c) => c.id === SAMPLE_LOT) ?? VALUED[0];
  return (
    <main id="main" className="mep">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('me.kicker')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('me.title')}
            </h1>
            <p className="cal__lead">{t('me.lead')}</p>
          </div>
        </div>
      </section>
      <div className="wrap albody mebody">
        <div className="almain">
          {car && <Numbers car={car} />}
          <RepairTable />
          <Accuracy />
        </div>
        <aside className="alside">
          <Sources />
        </aside>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- the numbers of an analysis

function here(k: Def, car: Valued, t: T, f: Fmt) {
  const v = (s: string) => <b className="num">{s}</b>;
  // The total cost and the profit as the car page counts them.
  const total = outlayAt(basisOf(car), priceOfCost(car).price).total;
  switch (k) {
    case 'verdict':
      return <Tpl text={t('me.verdict.s')} parts={{ band: <b>{t(`band.${car.band}`)}</b> }} />;
    case 'total':
      return <Tpl text={t('me.total.s')} parts={{ aed: v(f.aed(total)) }} />;
    case 'resale':
      return <Tpl text={t(car.forecast ? 'fc.me' : car.average ? 'av.me' : 'me.resale.s', { n: car.compsTotal, aed: '{aed}' })} parts={{ aed: v(f.aed(car.resale)) }} />;
    case 'likely':
      return t('me.likely.s');
    case 'recent':
      return <RecentHere car={car} />;
    case 'costs':
      return <Tpl text={t('me.costs.s')} parts={{ aed: v(f.aed(car.costs)) }} />;
    case 'profit':
      return (
        <Tpl text={t('me.profit.s')} parts={{ aed: v(f.aed(car.resale - total, true)), pct: v(f.pct((car.resale - total) / Math.max(1, total))) }} />
      );
    case 'max':
      return <Tpl text={t('me.max.s')} parts={{ aed: v(f.aed(car.maxBid)) }} />;
    case 'conf':
      return <Tpl text={t('me.conf.s')} parts={{ conf: <b>{t(`conf.${car.conf}`)}</b> }} />;
    case 'match':
    case 'fc':
      return null;
  }
}

/** The recent sales of cars identical to it, which come with its details (lib/details.ts). */
function RecentHere({ car }: { car: Valued }) {
  const { t } = useApp();
  const { d } = useDetails(car);
  return d && <>{t('me.recent.s', { r: d.past?.all ?? 0, d: d.recent?.departuresAll ?? 0 })}</>;
}

function Numbers({ car }: { car: Valued }) {
  const { t } = useApp();
  return (
    <section className="alsec" aria-labelledby="me-num">
      <div>
        <h2 className="alsec__t" id="me-num">
          {t('me.numT')}
        </h2>
        <p className="alsec__sub">
          <Tpl
            text={t('me.numSub')}
            parts={{
              id: car.id,
              name: (
                <a className="link" href={lotHref(car.id)}>
                  {car.name}
                </a>
              ),
            }}
          />
        </p>
      </div>
      <ol className="medefs">
        {MAIN.map((k, i) => (
          <DefItem key={k} k={k} n={i + 1} car={car} />
        ))}
      </ol>
      <More>
        <ol className="medefs" start={MAIN.length + 1}>
          {DETAIL.map((k, i) => (
            <DefItem key={k} k={k} n={MAIN.length + i + 1} car={car} />
          ))}
        </ol>
      </More>
    </section>
  );
}

function DefItem({ k, n, car }: { k: Def; n: number; car: Valued }) {
  const { t, f } = useApp();
  return (
    <li className="medef">
      <h3 className="medef__t">
        <span className="medef__n num" aria-hidden="true">
          {String(n).padStart(2, '0')}
        </span>
        {t(`me.${k}.t`)}
      </h3>
      <div className="medef__b">
        <p>{t(`me.${k}.d`, { date: f.long(RECORDING_SINCE) })}</p>
        {k !== 'match' && k !== 'fc' && <p className="medef__here">{here(k, car, t, f)}</p>}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- repairs

/** Cars of each class, as their makers name them. */
const EXAMPLES: Record<CarClass, string> = {
  A: 'Nissan Sunny, Toyota Corolla',
  B: 'Toyota Camry, Nissan X-Trail',
  C: 'Toyota Land Cruiser, Nissan Patrol',
  E: 'Ford, Volkswagen',
  D: 'Lexus, Infiniti, Cadillac',
  G: 'Mercedes, BMW, Volvo',
  L: 'Range Rover, Porsche, BMW M, AMG',
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
type Source = RepairPrices['prices'][RepairOp]['sources'][number];
/** The sources of a price by site: the site's name links its first page, numbers its other pages. */
function bySite(sources: Source[]): [string, Source[]][] {
  const sites = new Map<string, Source[]>();
  for (const s of sources) sites.set(host(s.url), [...(sites.get(host(s.url)) ?? []), s]);
  return [...sites];
}

/** What says which repairs the vehicle test asks for: what the RTA checks, and why cars fail it. */
const TEST_SOURCES = {
  rta: 'https://rta.ae/wps/wcm/connect/rta/cd2510db-ec7e-42a7-a58d-30a4abd73386/VIMS.pdf?MOD=AJPERES&useDefaultText=0&useDefaultDesc=0',
  gulf: 'https://gulfnews.com/uae/transport/25-of-vehicles-in-dubai-fail-annual-test-1.1700831',
  why: 'https://www.emirates247.com/news/emirates/why-1-in-5-cars-fails-rta-test-2015-08-10-1.599736',
} as const;
function TestSource({ of }: { of: keyof typeof TEST_SOURCES }) {
  const { t } = useApp();
  return (
    <a className="link" href={TEST_SOURCES[of]} target="_blank" rel="noreferrer">
      {t(`me.rep.src.${of}`)}
    </a>
  );
}

/** How the repairs are found and counted, and the price of each by part of the car, for the type of car chosen, with its sources. */
function RepairTable() {
  const { t, f } = useApp();
  const rp = useRepairPrices();
  const [cls, setCls] = useState<CarClass>('B');
  if (!rp) return null;
  return (
    <section className="alsec" aria-labelledby="me-rep" id="repairs">
      <div>
        <h2 className="alsec__t" id="me-rep">
          {t('me.rep.t')}
        </h2>
        <p className="alsec__sub">{t('me.rep.short')}</p>
      </div>
      <More>
        <div className="merep__txt">
          <p>{t('me.rep.test')}</p>
          <p>
            <Tpl
              text={t('me.rep.testSrc', { rta: '{rta}', gulf: '{gulf}', why: '{why}' })}
              parts={{
                rta: <TestSource of="rta" />,
                gulf: <TestSource of="gulf" />,
                why: <TestSource of="why" />,
              }}
            />
          </p>
          <p>{t('me.rep.d', { years: rp.tyreLifeYears })}</p>
          <p>{t('me.rep.hit', { n: f.num(rp.inspected) })}</p>
          {rp.seen !== undefined && <p>{t('me.rep.seen', { n: f.num(rp.seen) })}</p>}
          <p>{t('me.rep.check')}</p>
        </div>
        <div className="merep__prices">
          <h3 className="merep__cap">{t('me.rep.table')}</h3>
          <div className="fld merep__cls">
            <label className="fld__l" htmlFor="me-cls">
              {t('me.rep.cls')}
            </label>
            <span className="sel">
              <select id="me-cls" value={cls} onChange={(e) => setCls(e.target.value as CarClass)}>
                {CLASSES.map((c) => (
                  <option value={c} key={c}>
                    {`${capital(t(`rp.class.${c}`))} (${EXAMPLES[c]})`}
                  </option>
                ))}
              </select>
              <Icon name="down" size={16} />
            </span>
          </div>
          <div className="rparts">
            {(Object.keys(FAMILIES) as RepairFamily[]).map((family) => (
              <PricesOf key={family} family={family} cls={cls} prices={rp.prices} />
            ))}
          </div>
        </div>
        <p className="alsec__sub">{t('me.rep.note')}</p>
      </More>
    </section>
  );
}

/** The prices of a part of the car for a class: those its cost counts first. */
function PricesOf({ family, cls, prices }: { family: RepairFamily; cls: CarClass; prices: RepairPrices['prices'] }) {
  const { t, f } = useApp();
  const ops = FAMILIES[family].filter((op) => prices[op]?.sources.length > 0).sort((a, b) => Number(!!prices[a].other) - Number(!!prices[b].other));
  return (
    <details className="rpart">
      <summary>
        <Icon name="down" size={16} />
        <span className="rpart__n">
          <b>{t(`rp.fam.${family}`)}</b>
        </span>
        <span className="rpart__v num muted">{ops.length}</span>
      </summary>
      <ul className="rpart__all">
        {ops.map((op) => {
          const p = prices[op];
          const [low, usual, high] = p[cls];
          return (
            <li key={op}>
              <span className="rpart__n">
                {repairName(t, op)}
                <small>{[t('me.rep.per', { unit: t(`rp.unit.${p.unit}`) }), ...(p.other ? [t('me.rep.apart')] : [])].join(' · ')}</small>
                <small className="merep__src">
                  <span>{t('me.rep.th.src')}</span>
                  {bySite(p.sources).map(([site, pages]) => (
                    <span key={site} className="merep__site">
                      {pages.map((s, i) => (
                        <a key={s.url} className="link" href={s.url} target="_blank" rel="noreferrer" title={s.quote}>
                          {i === 0 ? site : i + 1}
                        </a>
                      ))}
                    </span>
                  ))}
                </small>
              </span>
              <span className="rpart__v num">
                <span className="sr">{t('me.rep.th.price')} </span>
                {(p.published.includes(cls) ? '' : '≈\u00a0') + f.aed(usual)}
                <small>{t('me.rep.range', { low: f.num(low), high: f.num(high) })}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

// ---------------------------------------------------------------- accuracy

function SampleTag() {
  const { t } = useApp();
  return <span className="samptag">{t('me.sample')}</span>;
}

function Accuracy() {
  const { t, f } = useApp();
  return (
    <section className="alsec" aria-labelledby="me-track">
      <div>
        <h2 className="alsec__t" id="me-track">
          {t('me.trackT')} <SampleTag />
        </h2>
        <p className="alsec__sub">{t('me.trackSub')}</p>
      </div>
      <p className="sample sample--info">
        <Icon name="info" size={18} />
        <span>{t('me.sampleD', { date: f.long(RECORDING_SINCE) })}</span>
      </p>
      <dl className="mekpis">
        <div>
          <dt className="lbl">{t('me.k1')}</dt>
          <dd className="mekpis__v num">{f.num(TRACK_TOTAL)}</dd>
          <dd className="mekpis__s">{t('me.k1s', { date: f.long(TRACK_SINCE) })}</dd>
        </div>
        <div>
          <dt className="lbl">{t('me.k2')}</dt>
          <dd className="mekpis__v num">{f.rate(MEDIAN_GAP)}</dd>
          <dd className="mekpis__s">{t('me.k2s')}</dd>
        </div>
        <div>
          <dt className="lbl">{t('me.k3')}</dt>
          <dd className="mekpis__v num">{f.share(WITHIN_10)}</dd>
          <dd className="mekpis__s">{t('me.k3s')}</dd>
        </div>
      </dl>
      <div className="acard">
        <h3 className="acard__t">{t('me.missT')}</h3>
        <ul className="memiss">
          {(['me.miss1', 'me.miss2', 'me.miss3', 'me.miss4'] as const).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </div>
      <More>
        <Distribution />
        <ByConfidence />
        <Latest />
      </More>
    </section>
  );
}

function bucketName(b: Bucket, t: T, f: Fmt): string {
  if (b.from === null) return t('me.bucketLo', { to: f.spct(b.to ?? 0) });
  if (b.to === null) return t('me.bucketHi', { from: f.spct(b.from) });
  return t('me.bucket', { from: f.spct(b.from), to: f.spct(b.to) });
}

function Distribution() {
  const { t } = useApp();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <div className="acard mefig">
      <header className="mefig__head">
        <div>
          <h3 className="acard__t">
            {t('me.distT')} <SampleTag />
          </h3>
          <p className="acard__sub">{t('me.distSub')}</p>
        </div>
        <div className="seg" role="group" aria-label={t('ph.view')}>
          {(['chart', 'table'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {t(`ph.${v}`)}
            </button>
          ))}
        </div>
      </header>
      {view === 'chart' ? <Histogram /> : <DistTable />}
    </div>
  );
}

const HM = { t: 40, r: 8, b: 30, l: 40 };
const TOP = 0.35;
const TICKS = [0, 0.1, 0.2, 0.3];

/** A bar with its data end rounded and its base square on the axis. */
function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  const k = Math.max(0, Math.min(r, w / 2, h));
  return `M${x} ${y + h}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h}Z`;
}

function Histogram() {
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

  const n = BUCKETS.length;
  const wide = w >= 520;
  const h = wide ? 280 : 236;
  const iw = Math.max(1, w - HM.l - HM.r);
  const ih = h - HM.t - HM.b;
  const bw = iw / n;
  const x = (i: number) => HM.l + bw * i;
  const y = (v: number) => HM.t + ih - (v / TOP) * ih;
  const inside = BUCKETS.map((b, i) => (isWithin10(b) ? i : -1)).filter((i) => i >= 0);
  const first = inside[0];
  const last = inside[inside.length - 1];
  const peak = Math.max(...inside.map((i) => shareOf(BUCKETS[i])));
  const by = y(peak) - 12;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - HM.l) / bw);
    setKeys(false);
    setAt(i >= 0 && i < n ? i : null);
  };
  const onKey = (e: KeyboardEvent) => {
    const from = at ?? Math.floor(n / 2);
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') return setAt(null);
    if (next === undefined) return;
    e.preventDefault();
    setKeys(true);
    setAt(Math.min(n - 1, Math.max(0, next)));
  };
  const tip = (b: Bucket) => t('me.tip', { share: f.share(shareOf(b)), n: f.num(b.n) });

  return (
    <div
      className="hgram"
      ref={box}
      tabIndex={0}
      role="group"
      aria-label={t('me.distAria', { share: f.share(WITHIN_10) })}
      onKeyDown={onKey}
      onFocus={() => {
        if (at === null) setAt(Math.floor(n / 2) - 1);
      }}
      onBlur={() => {
        setAt(null);
        setKeys(false);
      }}
    >
      <div className="hgram__plot" style={{ height: h }}>
        {w > 0 && (
          <svg width={w} height={h} aria-hidden="true" onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
            <g className="pchart__grid">
              {TICKS.map((v) => (
                <g key={v}>
                  <line x1={HM.l} x2={HM.l + iw} y1={y(v)} y2={y(v)} />
                  <text x={HM.l - 8} y={y(v)} dy="0.32em" textAnchor="end">
                    {f.share(v)}
                  </text>
                </g>
              ))}
            </g>
            <g className="hgram__bracket">
              <path d={`M${x(first) + 1} ${by + 6}V${by}H${x(last + 1) - 1}V${by + 6}`} />
              <text x={(x(first) + x(last + 1)) / 2} y={by - 8} textAnchor="middle">
                {t('me.band10', { share: f.share(WITHIN_10) })}
              </text>
            </g>
            {BUCKETS.map((b, i) => (
              <path key={i} className={cx('hgram__bar', i === at && 'is-on')} d={barPath(x(i) + 1, y(shareOf(b)), bw - 2, y(0) - y(shareOf(b)))} />
            ))}
            <line className="hgram__base" x1={HM.l} x2={HM.l + iw} y1={y(0)} y2={y(0)} />
            <g className="pchart__x">
              {BUCKETS.slice(1).map((b, i) =>
                // On a narrow chart, every other edge: −10%, 0, +10%.
                bw >= 46 || Math.round((b.from ?? 0) * 100) % 10 === 0 ? (
                  <text key={i} x={x(i + 1)} y={h - 10} textAnchor="middle" className={cx(b.from === 0 && 'is-zero')}>
                    {f.spct(b.from ?? 0)}
                  </text>
                ) : null,
              )}
            </g>
          </svg>
        )}
        {wide && at !== null && (
          <div
            className="ptip ptip--float hgram__tip"
            style={{ left: Math.min(w - 96, Math.max(96, x(at) + bw / 2)), top: y(shareOf(BUCKETS[at])) - 10 }}
            aria-hidden="true"
          >
            <b className="ptip__m">{bucketName(BUCKETS[at], t, f)}</b>
            <small className="num">{tip(BUCKETS[at])}</small>
          </div>
        )}
      </div>
      {!wide && at !== null && (
        <div className="ptip ptip--dock" aria-hidden="true">
          <b className="ptip__m">{bucketName(BUCKETS[at], t, f)}</b>
          <small className="num">{tip(BUCKETS[at])}</small>
        </div>
      )}
      <p className="sr" aria-live="polite">
        {keys && at !== null ? `${bucketName(BUCKETS[at], t, f)}: ${tip(BUCKETS[at])}.` : ''}
      </p>
    </div>
  );
}

function DistTable() {
  const { t, f } = useApp();
  return (
    <table className="mtbl">
      <caption className="sr">{t('me.distT')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('me.gapCol')}</th>
          <th scope="col" className="ta-e">
            {t('me.shareCol')}
          </th>
          <th scope="col" className="ta-e">
            {t('me.nCol')}
          </th>
        </tr>
      </thead>
      <tbody>
        {BUCKETS.map((b, i) => (
          <tr key={i} className={cx(isWithin10(b) && 'is-in')}>
            <th scope="row">{bucketName(b, t, f)}</th>
            <td className="ta-e num">{f.share(shareOf(b))}</td>
            <td className="ta-e num">{f.num(b.n)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ByConfidence() {
  const { t, f } = useApp();
  const max = Math.max(...BY_CONF.map((c) => c.gap));
  return (
    <div className="acard mefig">
      <header>
        <h3 className="acard__t">
          {t('me.confT')} <SampleTag />
        </h3>
        <p className="acard__sub">{t('me.confSub')}</p>
      </header>
      <ul className="mebars">
        {BY_CONF.map((c) => (
          <li key={c.conf}>
            <span className="mebars__l">
              <span className={cx('cbars', `c${BARS[c.conf]}`)} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {t(`conf.${c.conf}`)}
            </span>
            <span className="mebars__track" aria-hidden="true">
              <i style={{ inlineSize: `${(c.gap / max) * 100}%` }} />
            </span>
            <span className="mebars__v">
              <b className="num">{f.rate(c.gap)}</b>
              <small>{t('me.confN', { n: f.num(c.n) })}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Latest() {
  const { t, f } = useApp();
  const rows = useMemo(latestResults, []);
  return (
    <div className="acard mefig">
      <header>
        <h3 className="acard__t">
          {t('me.lastT')} <SampleTag />
        </h3>
        <p className="acard__sub">{t('me.lastSub')}</p>
      </header>
      <table className="mtbl mtbl--last">
        <caption className="sr">{t('me.lastT')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('me.c.car')}</th>
            <th scope="col">{t('me.c.sale')}</th>
            <th scope="col" className="ta-e">
              {t('me.c.ours')}
            </th>
            <th scope="col" className="ta-e">
              {t('me.c.final')}
            </th>
            <th scope="col" className="ta-e">
              {t('me.c.gap')}
            </th>
            <th scope="col">{t('col.conf')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.date}-${r.lot}`}>
              <th scope="row" className="mtbl__car">
                <b>
                  {r.make} {r.model}
                </b>
                <small className="num">
                  {r.year} · {t('car.lot', { id: r.lot })}
                </small>
              </th>
              <td className="mtbl__date num">{f.date(r.date)}</td>
              <td className="ta-e num mtbl__ours" data-l={t('me.c.ours')}>
                {f.aed(r.ours)}
              </td>
              <td className="ta-e num mtbl__final" data-l={t('me.c.final')}>
                {f.aed(r.price)}
              </td>
              <td className={cx('ta-e num mtbl__gap', Math.abs(r.gap) > 0.1 && 'is-miss')}>{f.pct(r.gap)}</td>
              <td className="mtbl__conf">
                <span className={cx('cbars', `c${BARS[r.conf]}`)} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {t(`conf.${r.conf}`)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- sources

function Sources() {
  const { t, f } = useApp();
  const items: [IconName, Key, Key][] = [
    ['gavel', 'me.src1t', 'me.src1d'],
    ['tag', 'me.src2t', 'me.src2d'],
    ['tag', 'av.srcT', 'av.srcD'],
    ['doc', 'me.src3t', 'me.src3d'],
    ['doc', 'me.src4t', 'me.src4d'],
  ];
  return (
    <>
      <section className="alcard" aria-labelledby="me-src">
        <h2 className="alcard__t" id="me-src">
          {t('me.srcT')}
        </h2>
        <ul className="mesrc">
          {items.map(([icon, title, d]) => (
            <li key={title}>
              <span className="mesrc__ic" aria-hidden="true">
                <Icon name={icon} size={18} />
              </span>
              <span>
                <b>{t(title)}</b>
                <small>
                  <Tpl text={t(d, { date: f.long(RECORDING_SINCE), ...CREDIT_KEYS })} parts={AVERAGE_CREDIT} />
                </small>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="alcard meindep" aria-label={t('me.srcT')}>
        <span className="mesrc__ic" aria-hidden="true">
          <Icon name="shield" size={18} />
        </span>
        <p>{t('me.indep')}</p>
      </section>
    </>
  );
}
