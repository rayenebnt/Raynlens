import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { RECORDING_SINCE, REPAIR_PRICES, VALUED, type Conf, type RepairOp, type Valued } from '../lib/data';
import { INSURANCE, NEGOTIATION, SELLING } from '../lib/money';
import { cx, lotHref, SAMPLE_LOT, useApp } from '../lib/app';
import { BUCKETS, BY_CONF, isWithin10, latestResults, MEDIAN_GAP, shareOf, TRACK_SINCE, TRACK_TOTAL, WITHIN_10, type Bucket } from '../lib/track';
import type { Fmt, T } from '../lib/i18n';
import { Icon, type IconName } from '../components/bits';
import { Tpl } from '../components/lock';

// Method and accuracy: what each number of an analysis means, on a real lot; the price of repairs and the costs of
// selling the car again, each with its sources; how close our likely price will come to the final hammer price
// (sample figures until the recorded results); and where the data comes from.

type Def = 'resale' | 'likely' | 'costs' | 'profit' | 'max' | 'score' | 'conf';
const DEFS: Def[] = ['resale', 'likely', 'costs', 'profit', 'max', 'score', 'conf'];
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
          <RepairPrices />
          <ResaleCosts />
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
  switch (k) {
    case 'resale':
      return <Tpl text={t('me.resale.s')} parts={{ n: f.num(car.compsTotal), aed: v(f.aed(car.resale)) }} />;
    case 'likely':
      return t('me.likely.s');
    case 'costs':
      return <Tpl text={t('me.costs.s')} parts={{ aed: v(f.aed(car.costs)) }} />;
    case 'profit':
      return <Tpl text={t('me.profit.s')} parts={{ aed: v(f.aed(car.profit, true)), pct: v(f.pct(car.margin)) }} />;
    case 'max':
      return <Tpl text={t('me.max.s')} parts={{ aed: v(f.aed(car.maxBid)) }} />;
    case 'score':
      return <Tpl text={t('me.score.s')} parts={{ score: v(String(car.score)), band: t(`band.${car.band}`) }} />;
    case 'conf':
      return <Tpl text={t('me.conf.s')} parts={{ conf: <b>{t(`conf.${car.conf}`)}</b> }} />;
  }
}

function Numbers({ car }: { car: Valued }) {
  const { t, f } = useApp();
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
        {DEFS.map((k, i) => (
          <li key={k} className="medef">
            <h3 className="medef__t">
              <span className="medef__n num" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              {t(`me.${k}.t`)}
            </h3>
            <div className="medef__b">
              <p>{t(`me.${k}.d`, { date: f.long(RECORDING_SINCE) })}</p>
              <p className="medef__here">{here(k, car, t, f)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- repairs

const CLASSES = ['A', 'B', 'C', 'D'] as const;
/** Repairs that are only ever checked: their range is the repair a check may lead to, named under the repair. */
/** A label whose hyphenated words do not break at the hyphen ("pick-up"). */
const keepHyphens = (s: string) => s.split(/(\S*-\S*)/).map((part, i) => (i % 2 ? <span key={i} className="merep__nobr">{part}</span> : part));
const CHECK_ONLY: ReadonlySet<RepairOp> = new Set<RepairOp>(['engine', 'cooling', 'brakes']);
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
/** A page a figure comes from, and what it says, shown on hover. */
interface Cite {
  url: string;
  quote?: string;
}
/** The sources of a price by site: the site's name links its first page, numbers its other pages. */
function bySite(sources: readonly Cite[]): [string, Cite[]][] {
  const sites = new Map<string, Cite[]>();
  for (const s of sources) sites.set(host(s.url), [...(sites.get(host(s.url)) ?? []), s]);
  return [...sites];
}

/** The sources of a figure, by site, after the word "Sources". */
function Sourced({ sources }: { sources: readonly Cite[] }) {
  const { t } = useApp();
  return (
    <div className="merep__src">
      <span className="merep__srclbl">{t('me.rep.th.src')}</span>
      {bySite(sources).map(([site, pages]) => (
        <span key={site} className="merep__site">
          {pages.map((s, i) => (
            <a key={s.url} className="link" href={s.url} target="_blank" rel="noreferrer" title={s.quote}>
              {i === 0 ? site : i + 1}
            </a>
          ))}
        </span>
      ))}
    </div>
  );
}

/** How the repairs are read from the inspection reports, and the price of each repair by class of car, with its sources. */
function RepairPrices() {
  const { t, f } = useApp();
  const rp = REPAIR_PRICES;
  if (!rp) return null;
  const ops = (Object.keys(rp.prices) as RepairOp[]).filter((op) => rp.prices[op].sources.length > 0);
  return (
    <section className="alsec" aria-labelledby="me-rep" id="repairs">
      <div>
        <h2 className="alsec__t" id="me-rep">
          {t('me.rep.t')}
        </h2>
        <div className="merep__txt">
          <p>{t('me.rep.d', { years: rp.tyreLifeYears })}</p>
          <p>{t('me.rep.check')}</p>
          <p>{t('me.rep.typ', { n: f.num(rp.inspected) })}</p>
        </div>
      </div>
      <div className="merep__scroll">
        <table className="tbl tbl--prices">
          <caption className="merep__cap">{t('me.rep.table')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('me.rep.th.op')}</th>
              {CLASSES.map((c) => (
                <th scope="col" className="ta-e" key={c}>
                  {keepHyphens(t(`rp.class.${c}`))}
                </th>
              ))}
            </tr>
          </thead>
          {ops.map((op) => {
            const p = rp.prices[op];
            return (
              <tbody key={op}>
                <tr>
                  <th scope="row">
                    {t(`rp.op.${op}`)}
                    <small>{t('me.rep.per', { unit: t(`rp.unit.${p.unit}`) })}</small>
                    {CHECK_ONLY.has(op) && <small>{t(`rp.worst.${op as 'engine'}`)}</small>}
                  </th>
                  {CLASSES.map((c) => (
                    <td className="num ta-e" key={c} data-label={t(`rp.class.${c}`)}>
                      <span>{p[c][0] === p[c][1] ? f.num(p[c][0]) : `${f.num(p[c][0])}–${f.num(p[c][1])}`}</span>
                      {p.worst && <small className="merep__worst">{t('me.rep.worst', { aed: f.num(p.worst[c]) })}</small>}
                    </td>
                  ))}
                </tr>
                <tr className="merep__srcrow">
                  <td colSpan={CLASSES.length + 1}>
                    <Sourced sources={p.sources} />
                  </td>
                </tr>
              </tbody>
            );
          })}
        </table>
      </div>
      <p className="alsec__sub">{t('me.rep.note')}</p>
    </section>
  );
}

// ---------------------------------------------------------------- selling the car again

type SellItem = 'neg' | 'prep' | 'listing' | 'test' | 'seller' | 'insurance';
const CARSWITCH_TRANSFER = 'https://carswitch.com/newsroom/transferring-a-used-car-in-dubai-fees-and-steps';
const YALLA_COSTS = 'https://www.yallamotor.com/news/used-car-costs-uae-2026-56003';
/**
 * The pages behind each estimate of lib/money.ts (NEGOTIATION, SELLING, INSURANCE), read in December 2026. A quote
 * is the page's own words, where the page itself was read; the insurance figures come from search results.
 */
const SELL_SOURCES: Record<SellItem, readonly Cite[]> = {
  neg: [
    {
      url: 'https://carswitch.com/newsroom/how-to-negotiate-a-used-car-deal-in-dubai/',
      quote: 'the typical buyer gets about 8% off asking. The sharpest negotiators land closer to 13%.',
    },
  ],
  prep: [
    {
      url: 'https://www.toyota.ae/en/owners/service-plan-and-products/detailing-and-polishing',
      quote: 'Interior Cleaning & Exterior Polishing– 529 AED (Inc. VAT) · Interior Cleaning & Exterior Polishing– 599 AED (Inc. VAT)',
    },
  ],
  listing: [
    {
      url: 'https://www.dubizzle.com/blog/cars/sell-your-car-dubizzle/',
      quote: 'The normal ad posting fee is AED 599 for 30 days without using managed services by dubizzle Cars.',
    },
  ],
  test: [{ url: CARSWITCH_TRANSFER, quote: 'The test fee is AED 200 at most RTA-authorised centres.' }, { url: YALLA_COSTS }],
  seller: [{ url: YALLA_COSTS, quote: 'The seller pays about AED 50 plus Knowledge and Innovation fees.' }, { url: CARSWITCH_TRANSFER }],
  insurance: [{ url: 'https://www.policybazaar.ae/car-insurance/' }, { url: 'https://insurancemarket.ae/car-insurance/car-insurance-costs/' }],
};
/** What a dealer offers, below a private sale: guides disagree, from 10 to 30%. */
const DEALER_SOURCES: readonly Cite[] = [
  { url: 'https://www.zigwheels.ae/car-news/trading-in-vs-private-sale-where-uae-sellers-lose-the-most-money' },
  { url: 'https://www.uaeexperthub.com/how-to-sell-car-uae-private-vs-dealer/' },
  { url: 'https://www.yallamotor.com/news/trade-in-car-uae-ksa-what-dealers-pay-vs-private-sale-55561' },
];

/** The buyer's discount, the costs of selling the car again and its insurance: each amount, how it is set, and its sources. */
function ResaleCosts() {
  const { t, f } = useApp();
  // Two amounts with one unit: AED 529 / 599 · 529 / 599 AED.
  const two = (a: number, b: number) => f.aed(b).replace(f.num(b), `${f.num(a)} / ${f.num(b)}`);
  const { car, large } = SELLING.prep;
  const items: [SellItem, string, string, string][] = [
    ['neg', t('cx.neg'), t('me.sell.negV', { pct: f.share(NEGOTIATION) }), t('me.sell.negD')],
    ['prep', t('fee.prep'), two(car, large), t('me.sell.prepD', { car: f.num(car), large: f.num(large) })],
    ['listing', t('fee.listing'), f.aed(SELLING.listing), t('me.sell.listD')],
    ['test', t('fee.test'), f.aed(SELLING.test), t('me.sell.testD')],
    ['seller', t('fee.seller'), f.aed(SELLING.seller), t('me.sell.sellerD')],
    ['insurance', t('fee.insurance'), f.aed(INSURANCE), t('me.sell.insD')],
  ];
  return (
    <section className="alsec" aria-labelledby="me-sell" id="resale">
      <div>
        <h2 className="alsec__t" id="me-sell">
          {t('me.sell.t')}
        </h2>
        <div className="merep__txt">
          <p>{t('me.sell.d')}</p>
        </div>
      </div>
      <div className="merep__scroll">
        <table className="tbl tbl--prices tbl--sell">
          <caption className="merep__cap">{t('me.sell.table')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('me.sell.th.item')}</th>
              <th scope="col" className="ta-e">
                {t('me.sell.th.amount')}
              </th>
            </tr>
          </thead>
          {items.map(([k, name, amount, how]) => (
            <tbody key={k}>
              <tr>
                <th scope="row">
                  {name}
                  <small>{how}</small>
                </th>
                <td className="num ta-e" data-label={t('me.sell.th.amount')}>
                  <span>{amount}</span>
                </td>
              </tr>
              <tr className="merep__srcrow">
                <td colSpan={2}>
                  <Sourced sources={SELL_SOURCES[k]} />
                </td>
              </tr>
            </tbody>
          ))}
        </table>
      </div>
      <div className="mesell__not">
        <p className="alsec__sub">{t('me.sell.not')}</p>
        <Sourced sources={DEALER_SOURCES} />
      </div>
    </section>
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
      <Distribution />
      <ByConfidence />
      <Latest />
      <div className="acard">
        <h3 className="acard__t">{t('me.missT')}</h3>
        <ul className="memiss">
          {(['me.miss1', 'me.miss2', 'me.miss3', 'me.miss4'] as const).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </div>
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
  const items: [IconName, 'me.src1t' | 'me.src2t' | 'me.src3t' | 'me.src4t', 'me.src1d' | 'me.src2d' | 'me.src3d' | 'me.src4d'][] = [
    ['gavel', 'me.src1t', 'me.src1d'],
    ['tag', 'me.src2t', 'me.src2d'],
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
                <small>{t(d, { date: f.long(RECORDING_SINCE) })}</small>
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
