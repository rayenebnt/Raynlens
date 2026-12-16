import { useState } from 'react';
import { breakEvenOf, costsAt, feeAt, marginAt, maxBidFor, profitAt, type Band, type Car } from '../../lib/data';
import { cx, useApp } from '../../lib/app';
import { BandIcon, Icon, SpecsTag } from '../../components/bits';
import { CarArt } from '../../components/CarArt';
import { MarkRow } from '../../components/charts';
import { ActionBar, alertOf, CarBars, CompsTable, Deposit, Details, Gallery, LiveBox, SalesTable, WatchOuts } from './parts';

// C · try your own price: the profit, margin and verdict follow the slider, bid step by bid step.

const STEP = 500;
const TARGETS = [0.05, 0.1, 0.15, 0.2];
const down = (v: number) => Math.floor(v / STEP) * STEP;
const up = (v: number) => Math.ceil(v / STEP) * STEP;

export function CarSim({ car }: { car: Car }) {
  const { t, f, say, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  const alert = alertOf(car, t, f);

  return (
    <main id="main" className="car car--c">
      <CarBars car={car} />

      <div className="wrap simw">
        <header className="simhead">
          <div className="simhead__img">
            <CarArt car={car} />
          </div>
          <div className="simhead__t">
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
              <span>{t('car.lot', { id: car.id })}</span>
            </p>
          </div>
          <LiveBox car={car} />
          <div className="simhead__act d-only">
            <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
              <Icon name="star" filled={on} size={18} />
              {on ? t('car.watching') : t('car.watch')}
            </button>
            <button type="button" className="btn btn--pri" onClick={() => say(alert.done)}>
              <Icon name="bell" size={18} />
              {alert.label}
            </button>
          </div>
        </header>

        <Simulator car={car} />

        <div className="simmore">
          <div className="simmore__col">
            <section className="cgal" aria-label={t('g.label')}>
              <Gallery car={car} />
            </section>
            <Details car={car} />
          </div>
          <div className="simmore__col">
            <WatchOuts car={car} />
            <section className="sec" aria-labelledby="b-title">
              <h2 className="sec__title" id="b-title">
                {t('b.title')}
              </h2>
              <div className="blk">
                <div className="blk__head">
                  <h3 className="lbl">{t('b.resale')}</h3>
                  <b className="blk__v num">{f.aed(car.resale)}</b>
                </div>
                <p className="blk__how">{t('b.resaleHow', { n: car.compsTotal })}</p>
                <CompsTable car={car} />
              </div>
              <div className="blk">
                <div className="blk__head">
                  <h3 className="lbl">{t('b.likely')}</h3>
                  <b className="blk__v num">{f.aed(car.likely)}</b>
                </div>
                <p className="blk__how">{t('b.likelyHow', { n: car.salesTotal })}</p>
                <SalesTable car={car} />
              </div>
              <Deposit car={car} />
            </section>
          </div>
        </div>
      </div>

      <ActionBar car={car} />
    </main>
  );
}

function Simulator({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const [target, setTarget] = useState(0.1);
  const lo = down(Math.min(car.bid, car.likely, maxBidFor(car, 0.2)) * 0.9);
  const even = breakEvenOf(car);
  const hi = up(Math.max(even, car.likely, car.bid) * 1.06);
  const keep = (p: number) => Math.max(lo, Math.min(hi, p));
  const [price, setPrice] = useState(() => keep(up(car.likely)));

  const max = maxBidFor(car, target);
  const fee = feeAt(car, price);
  const costs = costsAt(car, price);
  const profit = profitAt(car, price);
  const margin = marginAt(car, price);
  const zone: Band = price <= max ? 'good' : price <= even ? 'fair' : 'risky';
  const at = (v: number) => (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
  const pct = (v: number) => `${(at(v) * 100).toFixed(2)}%`;
  const tgt = (m: number) => `${Math.round(m * 100)}${lang === 'fr' ? ' %' : '%'}`;

  const top = [
    { k: 'bid', v: car.bid, label: t('sim.p.bid'), cls: 'is-bid' },
    { k: 'max', v: max, label: t('sim.p.max'), cls: 'is-max' },
  ];
  const bottom = [
    { k: 'likely', v: car.likely, label: t('sim.p.likely'), cls: 'is-likely' },
    { k: 'even', v: even, label: t('sim.p.even'), cls: 'is-even' },
  ];
  const row = (xs: typeof top) =>
    xs.map((m) => ({
      k: m.k,
      at: at(m.v),
      cls: m.cls,
      node: (
        <>
          <span className="mrow__k">{m.label}</span>
          <span className="mrow__v num">{f.k(m.v)}</span>
        </>
      ),
    }));
  const sig = `${lang}|${lo}|${hi}|${max}`;
  const jumps = [...top, ...bottom].sort((a, b) => a.v - b.v);

  return (
    <section className={cx('simp', `is-${zone}`)} aria-labelledby="sim-t">
      <div className="simp__ctl">
        <h2 className="simp__t" id="sim-t">
          {t('sim.title')}
        </h2>
        <p className="lbl" id="sim-if">
          {t('sim.if')}
        </p>
        <div className="simp__price">
          <button
            type="button"
            className="ib sbtn"
            aria-label={t('sim.down', { aed: f.aed(car.step) })}
            disabled={price <= lo}
            onClick={() => setPrice(keep(price - car.step))}
          >
            <Icon name="minus" />
          </button>
          <output className="simp__v num" htmlFor="sim-r" aria-live="off">
            {f.aed(price)}
          </output>
          <button
            type="button"
            className="ib sbtn"
            aria-label={t('sim.up', { aed: f.aed(car.step) })}
            disabled={price >= hi}
            onClick={() => setPrice(keep(price + car.step))}
          >
            <Icon name="plus" />
          </button>
        </div>

        <div className="strk">
          <MarkRow items={row(top)} sig={sig} className="strk__marks" />
          <div className="strk__bar">
            <div className="strk__rail">
              <i className="strk__z is-good" style={{ insetInlineStart: 0, width: pct(max) }} />
              <i className="strk__z is-fair" style={{ insetInlineStart: pct(max), width: `calc(${pct(even)} - ${pct(max)})` }} />
              <i className="strk__z is-risky" style={{ insetInlineStart: pct(even), width: `calc(100% - ${pct(even)})` }} />
              {[...top, ...bottom].map((m) => (
                <i key={m.k} className={cx('strk__tick', m.cls)} style={{ insetInlineStart: pct(m.v) }} />
              ))}
            </div>
            <input
              id="sim-r"
              type="range"
              min={lo}
              max={hi}
              step={STEP}
              value={price}
              aria-labelledby="sim-if"
              aria-valuetext={t('sim.valuetext', { aed: f.aed(price), verdict: t(`sim.v.${zone}`), profit: f.aed(profit, true) })}
              onChange={(e) => setPrice(keep(Number(e.target.value)))}
            />
          </div>
          <MarkRow items={row(bottom)} sig={sig} className="strk__marks strk__marks--low" />
        </div>

        <ul className="strk__legend">
          {(['good', 'fair', 'risky'] as Band[]).map((b) => (
            <li key={b} className={`is-${b}`}>
              <BandIcon band={b} size={10} />
              {t(`sim.v.${b}`)}
            </li>
          ))}
        </ul>

        <div className="simp__row">
          <span className="lbl">{t('sim.jump')}</span>
          <div className="chips">
            {jumps.map((j) => (
              <button key={j.k} type="button" className="chip" aria-pressed={price === j.v} onClick={() => setPrice(keep(j.v))}>
                {j.label}
                <small className="num">{f.k(j.v)}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="simp__row">
          <span className="lbl" id="sim-tg">
            {t('sim.target')}
          </span>
          <div className="chips" role="group" aria-labelledby="sim-tg">
            {TARGETS.map((m) => (
              <button key={m} type="button" className="chip num" aria-pressed={target === m} onClick={() => setTarget(m)}>
                {tgt(m)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="simout">
        <div className="simout__head">
          <span className={cx('bchip num', `is-${zone}`)}>
            <BandIcon band={zone} />
            {t(`sim.v.${zone}`)}
          </span>
        </div>
        <p className="simout__p num">
          <b className={profit >= 0 ? 'is-pos' : 'is-neg'}>{f.aed(profit, true)}</b>
          <small>{f.pct(margin)}</small>
        </p>
        <dl className="simcalc num">
          <div>
            <dt>{t('sim.range')}</dt>
            <dd>{f.aed(price)}</dd>
          </div>
          <div>
            <dt>
              + {t('fee.auction')}
              <small>{t('sim.feeHint')}</small>
            </dt>
            <dd>{f.aed(fee)}</dd>
          </div>
          <div>
            <dt>+ {t('fee.repairs')}</dt>
            <dd>{f.aed(car.repairsTotal)}</dd>
          </div>
          <div>
            <dt>+ {t('fee.transfer')}</dt>
            <dd>{f.aed(car.transfer)}</dd>
          </div>
          <div>
            <dt>+ {t('fee.transport')}</dt>
            <dd>{f.aed(car.transport)}</dd>
          </div>
          <div className="simcalc__sum">
            <dt>= {t('sim.cost')}</dt>
            <dd>{f.aed(price + costs)}</dd>
          </div>
          <div>
            <dt>{t('m.resale')}</dt>
            <dd>{f.aed(car.resale)}</dd>
          </div>
          <div className={cx('simcalc__res', profit < 0 && 'is-neg')}>
            <dt>= {t('m.profit')}</dt>
            <dd>{f.aed(profit, true)}</dd>
          </div>
        </dl>
        <p className="simout__note num">{t('sim.maxAt', { pct: tgt(target), aed: f.aed(max) })}</p>
        <p className="simout__note num">{t('sim.even', { aed: f.aed(even) })}</p>
      </div>
    </section>
  );
}
