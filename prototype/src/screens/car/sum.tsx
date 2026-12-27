// The sum of a valued car, line by line as on a receipt: its resale value, less the price, the auction's fees and VAT,
// transfer and transport, and the repairs one by one, gives the profit. While the bid is far below the max bid, the sum is
// made at the max bid, and the profit is what the max bid keeps. The same sum as the extension's box (content.ts), in its
// side panel.

import { cx, useApp } from '../../lib/app';
import { useDetails } from '../../lib/details';
import { basisOf, fixesOf, GONE, heavyOf, isEarly, isOpen, isRough, repairGroups, repairsSay, type Valued } from '../../lib/data';
import { hallPriceOf, houseShort, ownFee, type HallPrice } from '../../lib/house';
import { costLines, outlayAt, TARGET_MARGIN, type CostKey, type CostLine } from '../../lib/money';
import type { RepairLine } from '../../lib/snapshot';
import { Hide, Tpl, useLocked } from '../../components/lock';
import { RollHide } from '../../components/fx';
import { basisText } from '../../components/average';

/** The short name of each cost, for the details under its line. */
const FEE_SHORT = {
  admin: 'cx.admin',
  agent: 'cx.agent',
  vat: 'cx.vat',
  loading: 'fee.loading',
  possession: 'fee.possession',
  transfer: 'cx.transfer',
  transport: 'fee.transport',
  repairs: 'fee.repairs',
} as const;
const SALE: CostKey[] = ['admin', 'agent', 'vat', 'loading', 'possession'];
const ROAD: CostKey[] = ['transfer', 'transport'];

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
/** The price the sum of a car of a live sale is made at. */
const HALL_AT = { bid: 'tc.at', last: 'tc.atLast', prebid: 'tc.atPrebid', start: 'tc.atStart' } as const satisfies Record<HallPrice, string>;

export function Sum({ car, box = false }: { car: Valued; box?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  // At an opening bid, or with no price yet (atMaxBid): at the max bid.
  const early = isEarly(car) || car.atMax === true;
  const price = early ? car.maxBid : car.bid;
  const basis = basisOf(car);
  const lines = costLines(basis, price);
  const o = outlayAt(basis, price);
  const profit = car.resale - o.total;
  const rate = profit / Math.max(1, o.total);
  const r = useDetails(car).d?.repairs;
  const rough = isRough(r);
  const at = GONE.has(car.id)
    ? 'tc.atLast'
    : car.fixed
      ? 'pl.costsAt'
      : early
        ? 'tc.atMax'
        : car.hall
          ? HALL_AT[hallPriceOf(car)]
          : isOpen(car, Date.now())
            ? 'tc.at'
            : 'tc.atLast';
  const priceText = early ? <Hide>{f.aed(price)}</Hide> : f.aed(price);
  // Half of the value of a car sold as a total loss is no sum of repairs; what its declared damage takes, when that is what counts, is
  // counted whole.
  const reps = r?.totalled ? { test: r.totalled === 'half' ? [] : r.lines, others: [] } : repairGroups(r?.lines ?? []);
  const parts = (keys: CostKey[]) => {
    const shown = lines.filter((x) => keys.includes(x.key));
    return shown.map((x: CostLine, i) => (
      <span key={x.key}>
        {i > 0 && ' · '}
        {t(ownFee(car.house, x.key) ?? FEE_SHORT[x.key])} {x.estimate && '≈\u00a0'}
        <Hide>{f.num(x.amount)}</Hide>
      </span>
    ));
  };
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
          <small className="sum__sub">{basisText(car, t)}</small>
        </li>
        <li className="sum__row">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t(car.fixed ? 'pl.fixed' : 'tc.price')}</span>
          <b className="sum__v num">{priceText}</b>
        </li>
        {o.sale > 0 && (
          <li className="sum__row">
            <i className="sum__op" aria-hidden="true">
              −
            </i>
            <span className="sum__name">{t(car.fixed ? 'pl.sale' : lines.some((x) => x.key === 'vat') ? 'cx.sale' : 'cx.saleOnly')}</span>
            <b className="sum__v num">
              <Hide>{f.aed(o.sale)}</Hide>
            </b>
            <small className="sum__sub num">{parts(SALE)}</small>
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
          <small className="sum__sub num">{parts(ROAD)}</small>
        </li>
        <li className="sum__row sum__row--rep">
          <i className="sum__op" aria-hidden="true">
            −
          </i>
          <span className="sum__name">{t('fee.repairs')}</span>
          <b className="sum__v num">{r ? <Hide>{(rough ? '≈\u00a0' : '') + f.aed(o.repairs ?? 0)}</Hide> : '—'}</b>
          <small className="sum__sub">
            {r ? (
              <Tpl
                text={t(repairsSay(r), { n: fixesOf(r), house: houseShort(car.house, t), low: '{low}', high: '{high}' })}
                parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
              />
            ) : (
              t('fee.repairsNA')
            )}
          </small>
          <RepairList lines={reps.test} box={box} />
          {r?.other && (
            <>
              <p className="lbl sum__chk sum__oth">
                <span>{t('rp.others')}</span>
                <b className="num">
                  <Hide>{(rough ? '≈\u00a0' : '') + f.num(r.other.cost)}</Hide>
                </b>
              </p>
              <RepairList lines={reps.others} box={box} />
            </>
          )}
        </li>
        <li className="sum__row sum__row--profit">
          <i className="sum__op" aria-hidden="true">
            =
          </i>
          <span className="sum__name">{t('v.profit')}</span>
          <b className={cx('sum__v num', !locked && (profit < 0 ? 'is-neg' : rate < TARGET_MARGIN ? 'is-thin' : 'is-pos'))}>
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

/**
 * The repairs of a group one by one: what each costs, then the points to check with how dear they may be. With `box`, as the
 * extension's box lists them (past eight, the first six and how many more); without, every one.
 */
export function RepairList({ lines, box = false }: { lines: RepairLine[]; box?: boolean }) {
  const { t, f } = useApp();
  const fixes = lines.filter((l) => l.kind === 'fix');
  const checks = lines.filter((l) => l.kind === 'check');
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
  return (
    <>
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
    </>
  );
}
