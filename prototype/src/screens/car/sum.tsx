// The sum of a valued car, line by line as on a receipt: its resale value, less the buyer's discount, the price, the
// auction's fees and VAT, transfer, insurance and transport, the repairs one by one and the costs of selling it again,
// gives the profit. While the bid is far below the max bid, the sum is made at the max bid, and the profit is what the max
// bid keeps. The same sum as the extension's box (content.ts), in its side panel and in the site's picture of the box.

import { cx, useApp } from '../../lib/app';
import { basisOf, FEE_SHORT, fixesOf, GONE, heavyOf, isEarly, repairsSay, type Valued } from '../../lib/data';
import { priceKey } from '../../lib/house';
import { COST_GROUPS, costLines, discountOf, NEGOTIATION, outlayAt, type CostKey, type CostLine } from '../../lib/money';
import type { RepairLine } from '../../lib/snapshot';
import { Hide, Tpl, useLocked } from '../../components/lock';
import { RollHide } from '../../components/fx';

/** A repair's units: ×4, ×1–2; nothing for one. */
const unitsOf = ([lo, hi]: [number, number]) => (hi <= 1 ? '' : lo === hi ? `×${hi}` : `×${lo}–${hi}`);
/** As the box lists the repairs: every one up to this many; past it, the first six and how many more. */
const BOX_ALL = 8;
const BOX_FIRST = 6;

/**
 * A car whose sum can be made: valued, with a price to make it at (a car of a live sale may have none yet), and no heavy
 * damage declared that no repair price covers (the total cost says why it leaves the repairs out).
 */
export const hasSum = (car: Valued) => !(car.hall && !car.bid && !isEarly(car)) && !heavyOf(car).length;

/**
 * The sum. With `box`, the repairs are listed as the extension's box lists them, the others left to the full analysis;
 * without, every one.
 */
export function Sum({ car, box = false }: { car: Valued; box?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const early = isEarly(car);
  const price = early ? car.maxBid : car.bid;
  const basis = basisOf(car);
  const lines = costLines(basis, price);
  const o = outlayAt(basis, price);
  const discount = discountOf(car.resale);
  const profit = car.resale - discount - o.total;
  const rate = profit / Math.max(1, o.total);
  const r = car.repairs;
  const typical = r?.basis === 'typical';
  const at = GONE.has(car.id)
    ? 'tc.atLast'
    : early
      ? 'tc.atMax'
      : car.hall
        ? priceKey(car) === 'h.prebid'
          ? 'tc.atPrebid'
          : 'tc.atStart'
        : 'tc.at';
  const priceText = early ? <Hide>{f.aed(price)}</Hide> : f.aed(price);
  const n = r ? fixesOf(r) : 0;
  const parts = (keys: readonly CostKey[]) => {
    const shown = lines.filter((x) => keys.includes(x.key));
    return shown.map((x: CostLine, i) => (
      <span key={x.key}>
        {i > 0 && ' · '}
        {t(FEE_SHORT[x.key])} {x.estimate && '≈\u00a0'}
        <Hide>{f.num(x.amount)}</Hide>
      </span>
    ));
  };
  const fixes = r?.lines.filter((l) => l.kind === 'fix') ?? [];
  const checks = r?.lines.filter((l) => l.kind === 'check') ?? [];
  const shown = box && fixes.length > BOX_ALL ? BOX_FIRST : fixes.length;
  const name = (l: RepairLine) => (
    <span>
      {t(`rp.op.${l.op}`)}
      {unitsOf(l.qty) && (
        <>
          {' '}
          <small className="num" dir="ltr">
            {unitsOf(l.qty)}
          </small>
        </>
      )}
    </span>
  );
  // The first time, the profit settles to its value, as in the verdict; a value of low confidence shows at once.
  const from = car.conf === 'low' ? profit : 0;

  return (
    <section className="sum" aria-labelledby="sum-title">
      <h2 className="lbl" id="sum-title">
        {t('cx.title')}
      </h2>
      <p className="sum__at">
        <Tpl text={t(at, { aed: '{aed}' })} parts={{ aed: priceText }} />
      </p>
      <ul className="sum__rows">
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true" />
          <span className="sum__name">{t('b.resale')}</span>
          <b className="sum__v num">
            <Hide>{f.aed(car.resale)}</Hide>
          </b>
          <small className="sum__sub">{t('v.confHint', { n: car.compsTotal })}</small>
        </li>
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('cx.neg')}</span>
          <b className="sum__v num">
            ≈&nbsp;<Hide>{f.aed(discount)}</Hide>
          </b>
          <small className="sum__sub">
            <Tpl
              text={t('cx.negD', { pct: '{pct}', aed: '{aed}' })}
              parts={{ pct: f.share(NEGOTIATION), aed: <Hide>{f.aed(car.resale - discount)}</Hide> }}
            />
          </small>
        </li>
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('tc.price')}</span>
          <b className="sum__v num">{priceText}</b>
        </li>
        {o.sale > 0 && (
          <li className="sum__row">
            <i className="sum__op" aria-hidden="true">
              −
            </i>
            <span className="sum__name">{t(lines.some((x) => x.key === 'vat') ? 'cx.sale' : 'cx.saleOnly')}</span>
            <b className="sum__v num">
              <Hide>{f.aed(o.sale)}</Hide>
            </b>
            <small className="sum__sub num">{parts(COST_GROUPS.sale)}</small>
          </li>
        )}
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('cx.road')}</span>
          <b className="sum__v num">
            ≈&nbsp;<Hide>{f.aed(o.road)}</Hide>
          </b>
          <small className="sum__sub num">{parts(COST_GROUPS.road)}</small>
        </li>
        <li className="sum__row sum__row--rep">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('fee.repairs')}</span>
          <b className="sum__v num">{r ? <Hide>{(typical ? '≈\u00a0' : '') + f.aed(o.repairs ?? 0)}</Hide> : '—'}</b>
          <small className="sum__sub">
            {r ? (
              <Tpl
                text={t(repairsSay(r.basis, n, r.lines.length), { n, low: '{low}', high: '{high}' })}
                parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
              />
            ) : (
              t('fee.repairsNA')
            )}
          </small>
          {fixes.length > 0 && (
            <ul className="sum__reps">
              {fixes.slice(0, shown).map((l) => (
                <li key={l.op}>
                  {name(l)}
                  <b className="num">
                    <Hide>{f.num(l.cost)}</Hide>
                  </b>
                </li>
              ))}
              {shown < fixes.length && <li className="is-more">{t('cx.more', { n: fixes.length - shown })}</li>}
            </ul>
          )}
          {checks.length > 0 && (
            <>
              <p className="lbl sum__chk">{t('cx.check')}</p>
              <ul className="sum__reps">
                {checks.map((l) => (
                  <li key={l.op}>
                    {name(l)}
                    <small className="num">
                      {l.high > 0 ? <Tpl text={t('rp.upTo', { aed: '{aed}' })} parts={{ aed: <Hide>{f.num(l.high)}</Hide> }} /> : t('rp.byCause')}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </li>
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('fee.selling')}</span>
          <b className="sum__v num">
            ≈&nbsp;<Hide>{f.aed(o.selling)}</Hide>
          </b>
          <small className="sum__sub num">{parts(COST_GROUPS.selling)}</small>
        </li>
        <li className="sum__row sum__row--profit">
          <i className="sum__op" aria-hidden="true">
            =
          </i>
          <span className="sum__name">{t('v.profit')}</span>
          <b className={cx('sum__v num', !locked && (profit >= 0 ? 'is-pos' : 'is-neg'))}>
            <RollHide value={profit} format={(v) => f.aed(v, true)} from={from} />
          </b>
          <small className="sum__sub num">
            <Tpl
              text={t('cx.margin', { pct: '{pct}', aed: '{aed}' })}
              parts={{ pct: <Hide>{rate >= 0 ? f.share(rate) : f.spct(rate)}</Hide>, aed: <Hide>{f.aed(o.total)}</Hide> }}
            />
          </small>
        </li>
      </ul>
    </section>
  );
}
