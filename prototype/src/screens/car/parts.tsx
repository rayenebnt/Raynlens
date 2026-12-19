import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  adviceOf,
  afterSale,
  hallOver,
  basisOf,
  checks,
  DATA_AT,
  depositAt,
  depositPrice,
  fixesOf,
  GONE,
  heavyOf,
  isEarly,
  isSealed,
  isValued,
  TENDER_DAYS,
  repairsSay,
  watchOuts,
  type Car,
  type Comp,
  type Valued,
  type Watch,
} from '../../lib/data';
import { costLines, costsAt, marginAt, outlayAt, profitAt, VAT_RATE, type CostKey } from '../../lib/money';
import { siteWord, untranslated } from '../../lib/ea';
import { cx, isPro, METHOD_HREF, SALE_HREF, useApp } from '../../lib/app';
import { useLive } from '../../lib/live';
import type { Fmt, Lang, T } from '../../lib/i18n';
import { BandChip, BandIcon, BidAmount, CarTime, Countdown, HouseMark, Icon, SpecsTag, WayTags } from '../../components/bits';
import { PriceAmount } from '../list/model';
import { useNow } from '../../lib/time';
import { CarPhoto } from '../../components/CarPhoto';
import { Hide, Tpl, useLocked } from '../../components/lock';
import { Roll, RollHide, useFx } from '../../components/fx';
import { Unlock } from './Unlock';
import { againText, branchText, houseName, lotText, priceKey } from '../../lib/house';
import { identicalTo, RESALE_NAMES } from '../../lib/snapshot';

// The pieces of the car analysis (screen 4), from the lot page at its auction house and the identical cars for sale on the
// resale sites (Cars24, CarSwitch).
// Inside <Locked on>, the paid figures blur and the advice gives way to the free analysis and the offers (screen 5).
// A car without a resale value has no analysis to lock: its page shows the lot's facts, fees and deposit.

/** Back to the sale, lot number and share: a sticky bar on a phone, a thin bar on a computer. */
export function CarBars({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <>
      <div className="dhead m-only">
        <a className="ib" href={SALE_HREF} aria-label={t('car.back')}>
          <Icon name="left" />
        </a>
        <span className="dhead__lot lbl num">{lotText(car, t)}</span>
        <ShareButton iconOnly />
      </div>
      <div className="subbar d-only">
        <div className="wrap subbar__in">
          <a className="back" href={SALE_HREF}>
            <Icon name="left" size={16} />
            <span className="sr">{t('car.back')}: </span>
            {t('sale.nameAll')}
          </a>
          <span className="lbl num">{lotText(car, t)}</span>
          <ShareButton />
        </div>
      </div>
    </>
  );
}

/**
 * Where the car is sold, under its name: the house's marker and name, how bids are made (online; or in person in the
 * hall, and online), when and where, and the listing on the house's own site.
 */
export function HouseStrip({ car }: { car: Car }) {
  const { t, f } = useApp();
  const h = car.hall;
  const parts: string[] = [];
  if (h) {
    const where = car.yard && /\boman\b/i.test(car.yard) ? t('h.oman') : branchText(h.branch, t);
    if (where) parts.push(where);
    parts.push(t('h.dayTime', { day: f.day(h.at), time: f.time(h.at) }));
    if (h.run) parts.push(t('h.run', { n: h.run }));
    if (h.passes.length) parts.push(againText(h.passes.length + 1, t));
  } else if (car.tender) {
    // Al Wataneya: sealed offers, closing together on a day, or an online auction (the tags say which).
    parts.push(t('t.closesOn', { day: f.day(car.endsAt), time: f.time(car.endsAt) }));
    if (car.city) parts.push(t(`city.${car.city}`));
    if (car.tender.government) parts.push(t('t.gov'));
  } else {
    parts.push(t('h.eaWhat'));
    if (car.city) parts.push(t(`city.${car.city}`));
  }
  const said = parts.join(' · ');
  return (
    <div className="hstrip">
      <HouseMark house={car.house} said={false} className="hs--lg" />
      <p className="hstrip__t">
        <b>{houseName(car.house, t)}</b>
        <WayTags hall={!!h} sealed={!!car.tender?.sealed} />
        <span className="hstrip__d">{said.charAt(0).toLocaleUpperCase() + said.slice(1)}</span>
      </p>
      <a className="hstrip__a" href={car.url} target="_blank" rel="noopener noreferrer" aria-label={t('h.seeOn', { house: houseName(car.house, t) })}>
        {t('h.see')}
        <Icon name="ext" size={14} />
      </a>
    </div>
  );
}

/** A link that opens on the other site, in a new tab. */
export function Out({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon name="ext" size={14} />
    </a>
  );
}

// ---------------------------------------------------------------- photo

/** The lot's main photo; the others are on the auction house's page. */
export function Photo({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <div className="gal">
      <div className="gal__stage">
        <div className="gal__slide">
          <CarPhoto car={car} hero label={t('car.photoOf', { name: car.name })} />
        </div>
        {car.specs !== 'NA' && (
          <span className="gal__specs">
            <SpecsTag specs={car.specs} />
          </span>
        )}
      </div>
      {car.photos > 0 && (
        <Out className="link gal__all" href={car.url}>
          {t('car.allPhotos', { n: car.photos, house: houseName(car.house, t) })}
        </Out>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- bid and countdown

/** "At the current bid of …", or for a live sale at the price Marhaba gives: its starting price or an online pre-bid. */
const costsAtKey = (car: Car) => (!car.hall ? 'b.costsAt' : priceKey(car) === 'h.prebid' ? 'b.costsAtPrebid' : 'b.costsAtStart');

export function LiveBox({ car }: { car: Car }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const gone = GONE.has(car.id);
  if (car.hall)
    return (
      <>
        <HallBox car={car} />
        <HallAfter car={car} />
        <HallPasses car={car} />
      </>
    );
  if (car.tender?.sealed)
    return (
      <>
        <TenderBox car={car} />
        <TenderAfter car={car} />
      </>
    );
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t('car.currentBid')}</dt>
        <dd>
          <BidAmount car={car} className="num" />
          <small className="num">
            {t('car.bidSteps', { n: car.bids, aed: f.aed(car.step) })} ·{' '}
            {state === 'live' ? t('car.seenLive') : t('car.seenAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}
          </small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t('car.endsIn')}</dt>
        <dd>
          {gone ? <span className="cd cd--closed livebox__cd">—</span> : <Countdown endsAt={car.endsAt} className="livebox__cd" />}
          <small className="num">{gone ? t('car.gone', { house: houseName(car.house, t) }) : t('car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}</small>
        </dd>
      </div>
    </dl>
  );
}

/**
 * Al Wataneya's sealed offers: none is shown, the buyers' own included, until they close together; then when they close,
 * or when they open for a vehicle still to come.
 */
function TenderBox({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const s = car.tender!;
  const opens = s.upcoming && s.opens !== null && s.opens > now ? s.opens : null;
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t('t.offersLbl')}</dt>
        <dd>
          <b className="muted">{t('t.hiddenBig')}</b>
          <small>{t('t.hiddenNote')}</small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t(opens !== null ? 't.opensLbl' : 't.closesLbl')}</dt>
        <dd>
          {opens !== null ? (
            <b className="livebox__cd num">{f.day(opens)}</b>
          ) : (
            <CarTime car={car} className="livebox__cd" />
          )}
          <small className="num">{t('car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}</small>
        </dd>
      </div>
    </dl>
  );
}

/**
 * Sealed offers once closed. Al Wataneya publishes no result: it approves the highest offer, then tells the bidders.
 * While the vehicle stays on its lists, that is still to come; once it leaves them, Al Wataneya does not say whether it
 * was sold.
 */
function TenderAfter({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const s = car.tender!;
  if (now < car.endsAt) return null;
  const left = s.left !== null;
  const title = t(left ? 't.left' : 't.review');
  return (
    <section className="hpass" aria-label={title}>
      <p className="hpass__t">
        <Icon name={left ? 'gavel' : 'clock'} size={16} />
        <b>{title}</b>
      </p>
      <p className="hpass__d">
        {left ? t('t.leftNote', { day: f.day(s.left!) }) : t('t.reviewNote', { day: f.day(car.endsAt), min: TENDER_DAYS.min, max: TENDER_DAYS.max })}
      </p>
      <small>{t('t.keptNote')}</small>
    </section>
  );
}

/**
 * A car of a live sale: its price before the sale (the starting price, or a bid placed online), and when the sale starts.
 * In the hall the bids are not followed: the car comes up at its turn, the cars one after another.
 */
function HallBox({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const h = car.hall!;
  const key = priceKey(car);
  const note = key === 'h.prebid' ? 'h.prebidNote' : key === 'h.noStart' ? 'h.noStartNote' : 'h.startNote';
  // Under way, and past its announced end while it may run on. Once it is over, when it was: the box below says what
  // became of the car.
  const when =
    now < h.at || now >= hallOver(h)
      ? t('h.saleAt', { day: f.day(h.at), time: f.time(h.at) })
      : now < h.endsAt
        ? t('h.saleNow')
        : t('h.saleRunsOn', { time: f.time(h.endsAt) });
  // A countdown only in the last day before the sale; before that, the day and time.
  const soon = now < h.at && h.at - now < 86_400_000;
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t(key)}</dt>
        <dd>
          <PriceAmount car={car} />
          <small>
            {t(note)}
            {car.bid > 0 && car.stepKnown && <span className="num"> · {t('h.step', { aed: f.aed(car.step) })}</span>}
          </small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{soon ? t('h.startsIn') : t('h.saleLbl')}</dt>
        <dd>
          {soon ? <Countdown endsAt={h.at} className="livebox__cd" /> : <CarTime car={car} className="livebox__cd" />}
          <small className="num">
            {when}
            {h.run && now < hallOver(h) ? ` · ${t('h.runOf', { n: h.run })}` : ''}
          </small>
        </dd>
      </div>
    </dl>
  );
}

/**
 * A car whose live sale is over. Marhaba publishes no result: while the car stays on its lists, its result is still to
 * come (back in a later sale, it shows again here with its new date); once it leaves them, it was sold or withdrawn.
 */
function HallAfter({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const h = car.hall!;
  const after = afterSale(h, now);
  if (!after) return null;
  const title = t(after === 'left' ? 'h.left' : 'h.pending');
  return (
    <section className="hpass" aria-label={title}>
      <p className="hpass__t">
        <Icon name={after === 'left' ? 'gavel' : 'clock'} size={16} />
        <b>{title}</b>
      </p>
      <p className="hpass__d">{after === 'left' ? t('h.leftNote', { day: f.day(h.left!) }) : t('h.pendingNote', { day: f.day(h.at) })}</p>
      <small>{t('h.keptNote')}</small>
    </section>
  );
}

/**
 * A car back in a sale after an earlier one: when it was offered and not sold, at what starting price, and how its
 * starting price moved since. Its final bids are not known: Marhaba does not publish them.
 */
function HallPasses({ car }: { car: Car }) {
  const { t, f } = useApp();
  const h = car.hall!;
  const last = h.passes[h.passes.length - 1];
  if (!last) return null;
  const moved = last.start !== null && h.start !== null ? h.start - last.start : null;
  return (
    <section className="hpass" aria-label={againText(h.passes.length + 1, t)}>
      <p className="hpass__t">
        <Icon name="gavel" size={16} />
        <b>{againText(h.passes.length + 1, t)}</b>
      </p>
      <ul className="hpass__l num">
        {h.passes.map((p) => (
          <li key={p.at}>{p.start !== null ? t('h.unsoldAt', { day: f.day(p.at), aed: f.aed(p.start) }) : t('h.unsoldOn', { day: f.day(p.at) })}</li>
        ))}
      </ul>
      {moved !== null && (
        <p className="hpass__m num">
          {moved < 0 ? t('h.startDown', { aed: f.aed(-moved) }) : moved > 0 ? t('h.startUp', { aed: f.aed(moved) }) : t('h.startSame')}
        </p>
      )}
      <small>{t('h.beforeNote')}</small>
    </section>
  );
}

// ---------------------------------------------------------------- what the car costs in all

type Part = 'price' | 'fees' | 'repairs';
const PARTS: Part[] = ['price', 'fees', 'repairs'];
const PART_LABEL: Record<Part, 'tc.price' | 'tc.fees' | 'fee.repairs'> = { price: 'tc.price', fees: 'tc.fees', repairs: 'fee.repairs' };

/** Brings the repairs detail of the analysis into view. */
function toRepairs() {
  const box = document.getElementById('repairs');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  box?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  document.getElementById('rp-title')?.focus({ preventScroll: true });
}

/** The heavy damage a house declares, in the reader's language: "All Over, Burn". */
export const heavyWords = (car: Car, lang: Lang) =>
  heavyOf(car)
    .map((w) => siteWord(lang, w))
    .join(', ');

/**
 * What the buyer pays in all if they win the car: its price, the fees, and the repairs, which the bar and the type bring
 * forward. At an opening bid, at the max bid, as in the breakdown. Locked, the figures blur and the bar, which would give
 * their shares away, is not drawn.
 */
export function TotalCost({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const locked = useLocked();
  const [hot, setHot] = useState<Part | null>(null);
  const early = isEarly(car);
  // Sealed offers (Al Wataneya): what the car costs at the highest offer to make, a paid figure.
  const offer = isSealed(car) && car.later.maxBid > 0 ? car.later.maxBid : null;
  // A car of a live sale with no price yet (Marhaba), or sealed offers with no offer worth making: the costs that do not
  // depend on the price, and the bid to add.
  const noPrice = (!!car.hall || !!car.tender?.sealed) && !car.bid && offer === null;
  const price = offer ?? (early && isValued(car) ? car.maxBid : car.bid);
  const o = outlayAt(basisOf(car), price);
  // Heavy damage declared (Marhaba): no repair price covers it, so the total leaves the repairs out and says why.
  const heavy = heavyOf(car).length > 0;
  const r = heavy ? null : car.repairs;
  const typical = r?.basis === 'typical';
  const amount: Record<Part, number> = { price: o.price, fees: o.sale + o.road, repairs: o.repairs ?? 0 };
  const total = Math.max(1, o.total);
  const aedOf = (p: Part) => (p === 'repairs' && typical ? '≈\u00a0' : '') + f.aed(amount[p]);
  // Where each part starts along the bar and how wide it is, as shares of the total: for the tip over the bar.
  const spans = PARTS.reduce<Record<Part, [number, number]>>(
    (acc, p, i) => {
      const from = i ? acc[PARTS[i - 1]][0] + acc[PARTS[i - 1]][1] : 0;
      acc[p] = [from, amount[p] / total];
      return acc;
    },
    { price: [0, 0], fees: [0, 0], repairs: [0, 0] },
  );
  const tipAt = hot ? spans[hot][0] + spans[hot][1] / 2 : 0;
  const shareOf = (p: Part) => f.share(amount[p] / total);

  const priceText = noPrice ? t('tc.toAdd') : early || offer !== null ? <Hide>{f.aed(price)}</Hide> : f.aed(price);
  const at =
    offer !== null
      ? 't.tcAtOffer'
      : GONE.has(car.id)
        ? 'tc.atLast'
        : early
          ? 'tc.atMax'
          : car.hall
            ? priceKey(car) === 'h.prebid'
              ? 'tc.atPrebid'
              : 'tc.atStart'
            : 'tc.at';
  const n = r ? fixesOf(r) : 0;
  const range = r ? { low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> } : {};
  const repHow = heavy ? (
    t('tc.repDamageHeavy', { words: heavyWords(car, lang) })
  ) : r ? (
    <Tpl text={t(repairsSay(r.basis, n, r.lines.length), { n, low: '{low}', high: '{high}' })} parts={range} />
  ) : (
    t('fee.repairsNA')
  );
  const hover = (p: Part) => ({ onMouseEnter: () => setHot(p), onMouseLeave: () => setHot(null) });

  return (
    <section className="tc" aria-labelledby="tc-title">
      <header className="tc__head">
        <h2 className="lbl" id="tc-title">
          {t('tc.title')}
        </h2>
      </header>
      <p className="tc__total num">
        <Hide>{(typical ? '≈\u00a0' : '') + f.aed(o.total)}</Hide>
        {noPrice && <span className="tc__plus"> {t('tc.plusPrice')}</span>}
      </p>
      <p className="tc__at">
        {noPrice ? t(car.tender ? 't.tcNoOffer' : 'tc.atNoPrice') : <Tpl text={t(at, { aed: '{aed}' })} parts={{ aed: priceText }} />}
        {!r && ` ${t('tc.noRep')}`}
      </p>

      {!locked && o.total > 0 && !noPrice && (
        <div className="tc__fig">
          <div
            className="tc__bar"
            role="img"
            aria-label={t('tc.barAria', {
              price: `${f.aed(amount.price)} (${shareOf('price')})`,
              fees: `${f.aed(amount.fees)} (${shareOf('fees')})`,
              repairs: r ? `${aedOf('repairs')} (${shareOf('repairs')})` : t('fee.repairsNA'),
            })}
          >
            {PARTS.map(
              (p) =>
                amount[p] > 0 && (
                  <i key={p} className={cx('tc__seg', `is-${p}`, hot && hot !== p && 'is-dim')} style={{ flexGrow: amount[p] }} {...hover(p)} />
                ),
            )}
          </div>
          {hot && (
            // Over its part, but kept inside the card near either end.
            <span
              className={cx('tc__tip num', tipAt < 0.35 ? 'is-start' : tipAt > 0.65 && 'is-end')}
              style={{ insetInlineStart: tipAt < 0.35 ? 0 : tipAt > 0.65 ? undefined : `${tipAt * 100}%` }}
              aria-hidden="true"
            >
              {t('tc.tip', { name: t(PART_LABEL[hot]), aed: aedOf(hot), pct: shareOf(hot) })}
            </span>
          )}
        </div>
      )}

      <ul className="tc__parts">
        <li className={cx('tc__part', hot === 'price' && 'is-hot')} {...hover('price')}>
          <i className="tc__key is-price" aria-hidden="true" />
          <span className="tc__name">{t('tc.price')}</span>
          <b className="tc__v num">{priceText}</b>
        </li>
        <li className={cx('tc__part', hot === 'fees' && 'is-hot')} {...hover('fees')}>
          <i className="tc__key is-fees" aria-hidden="true" />
          <span className="tc__name">{t('tc.fees')}</span>
          <b className="tc__v num">
            <Hide>{f.aed(amount.fees)}</Hide>
          </b>
          <small className="tc__sub">
            <Tpl
              text={
                noPrice && car.vat
                  ? t('tc.feesDNoPrice', { rate: f.share(VAT_RATE), road: '{road}' })
                  : t('tc.feesD', { sale: '{sale}', road: '{road}' })
              }
              parts={{ sale: <Hide>{f.aed(o.sale)}</Hide>, road: <Hide>{f.aed(o.road)}</Hide> }}
            />
          </small>
        </li>
        <li className={cx('tc__part tc__part--rep', hot === 'repairs' && 'is-hot')} {...hover('repairs')}>
          <i className="tc__key is-repairs" aria-hidden="true" />
          <span className="tc__name">
            {t('fee.repairs')}
            {r && !noPrice && amount.repairs / total >= 0.005 && (
              <small className="tc__pct num">
                <Tpl text={t('tc.share', { pct: '{pct}' })} parts={{ pct: <Hide>{shareOf('repairs')}</Hide> }} />
              </small>
            )}
          </span>
          <b className="tc__v num">{r ? <Hide>{aedOf('repairs')}</Hide> : '—'}</b>
          <small className="tc__sub">
            {repHow}
            {r && (
              <>
                {' '}
                <button type="button" className="link tc__more" onClick={toRepairs}>
                  {t(r.basis !== 'typical' && r.lines.length ? 'tc.seeRep' : 'tc.seeHow')}
                  <Icon name="down" size={12} />
                </button>
              </>
            )}
          </small>
        </li>
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- the verdict

/** The verdict. Without `profit`, where the sum above it already ends on the profit (the extension's side panel). */
export function Verdict({ car, profit = true }: { car: Valued; profit?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const advice = adviceOf(car);
  // A car of a live sale is judged at its starting price: the bidding is still to come, at the sale.
  const hall = !!car.hall;
  const sentence = {
    good: () => t(hall ? 'adv.goodHall' : 'adv.good', { max: f.aed(car.maxBid), profit: f.aed(car.profit) }),
    thin: () => t(hall ? 'adv.thinHall' : 'adv.thin', { max: f.aed(car.maxBid), profit: f.aed(car.profit) }),
    loss: () => t(car.repairs?.basis === 'report' ? 'adv.lossRep' : car.repairs?.basis === 'typical' ? 'adv.lossTyp' : 'adv.loss'),
    over: () => t(hall ? 'adv.overHall' : 'adv.over', { max: f.aed(car.maxBid) }),
    unsure: () => t('adv.unsure', { max: f.aed(car.maxBid) }),
    early: () => t(hall ? 'adv.earlyHall' : 'adv.early', { max: f.aed(car.maxBid) }),
  }[advice]();
  const room = car.maxBid - car.bid;
  const lit = Math.max(1, Math.round(car.score / 10));
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];
  // The discreet reveal: the profit and the score settle to their value, the score fills, and a good deal on a value of
  // some confidence gets a green edge. A value resting on few comparables shows at once, without any of it.
  const { on, moving } = useFx();
  const calm = car.conf === 'low';
  const win = car.band === 'good' && !calm && !isEarly(car);
  const from = (v: number) => (calm ? v : 0);

  return (
    <section className={cx('verdict', `is-${car.band}`, moving && !calm && 'is-reveal', win && !locked && on && 'is-win')} aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band={car.band} />
      </header>

      {!locked && car.bid > car.maxBid && on && (
        <p className="stopline">
          <Icon name="stop" size={20} />
          <span>{t('fx.stop', { max: f.aed(car.maxBid) })}</span>
        </p>
      )}

      <dl className={cx('kpis', !profit && 'kpis--3')}>
        <div className="kpi kpi--max">
          <dt className="lbl">{t('v.maxBid')}</dt>
          <dd>
            <b className="num">
              <Hide>{f.aed(car.maxBid)}</Hide>
            </b>
            <small>{t(car.repairs ? 'v.maxHintRep' : 'v.maxHint')}</small>
          </dd>
        </div>
        {profit && (
          <div className="kpi">
            <dt className="lbl">{t('v.profit')}</dt>
            {isEarly(car) ? (
              // An opening bid: a profit at that bid would be the best case, not a figure to bid on.
              <dd>
                <b>{t('v.early')}</b>
                <small>{t(car.hall ? 'v.earlyHintHall' : 'v.earlyHint')}</small>
              </dd>
            ) : (
              <dd>
                <b className={cx('num', !locked && (car.profit >= 0 ? 'is-pos' : 'is-neg'))}>
                  <RollHide value={car.profit} format={(n) => f.aed(n, true)} from={from(car.profit)} />
                </b>
                <small className="num">
                  <Hide>{f.pct(car.margin)}</Hide> · {t('v.profitAt', { aed: f.aedK(car.bid) })}
                </small>
              </dd>
            )}
          </div>
        )}
        <div className="kpi">
          <dt className="lbl">{t('v.score')}</dt>
          <dd>
            <b className="num">
              <Roll value={car.score} format={String} from={from(car.score)} />
              <span className="kpi__of">/100</span>
            </b>
            <span className="segs" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={cx(i < lit && 'on')} style={{ ['--i' as string]: i }} />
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
            <small className="num">{t('v.confHint', { n: car.compsTotal })}</small>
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

/**
 * In place of the verdict, for sealed offers (Al Wataneya): no price to judge, the others' offers staying hidden, so the
 * highest offer to make, and the profit it leaves if it wins. `car` is the car at that offer (atOffer).
 */
export function OfferVerdict({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const none = car.maxBid <= 0;
  const bars = { high: 3, medium: 2, low: 1 }[car.conf];
  return (
    <section className="verdict is-none verdict--offer" aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('t.vTitle')}
        </h2>
        <BandChip band="none" label={t('band.sealed')} />
      </header>
      <dl className="kpis kpis--3">
        <div className="kpi kpi--max">
          <dt className="lbl">{t('t.maxOffer')}</dt>
          <dd>
            <b className="num">{none ? '—' : <Hide>{f.aed(car.maxBid)}</Hide>}</b>
            <small>{t(car.repairs ? 'v.maxHintRep' : 'v.maxHint')}</small>
          </dd>
        </div>
        <div className="kpi">
          <dt className="lbl">{t('t.profitLbl')}</dt>
          <dd>
            <b className={cx('num', !locked && (car.profit >= 0 ? 'is-pos' : 'is-neg'))}>
              <Hide>{f.aed(car.profit, true)}</Hide>
            </b>
            <small className="num">
              <Hide>{f.pct(car.margin)}</Hide> · {t(none ? 't.profitAtZero' : 't.profitAtMax')}
            </small>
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
            <small className="num">{t('v.confHint', { n: car.compsTotal })}</small>
          </dd>
        </div>
      </dl>
      {locked ? (
        <Unlock car={car} />
      ) : (
        <>
          <p className="advice">{none ? t('t.advNone') : t('t.adv', { max: f.aed(car.maxBid) })}</p>
          <p className="verdict__next">{t('t.rules', { min: TENDER_DAYS.min, max: TENDER_DAYS.max })}</p>
        </>
      )}
    </section>
  );
}

/** The reason a car has no resale value, in a sentence: for too few identical cars, which ones were looked for. */
export function noValueText(car: Car, t: T, f: Fmt, lang: Lang): string {
  if (car.none === 'not_comparable' && heavyOf(car).length > 0) return t('nv.heavyMh', { words: heavyWords(car, lang) });
  if (car.none === 'not_enough') return t('nv.not_enough', { ...sameAs(car, f), n: car.compsTotal });
  return t(`nv.${car.none ?? 'no_km'}`);
}

/** In place of the verdict, for a car without a resale value: why, the one identical car for sale if there is one, and what the page still gives. */
export function NoValue({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const alone = car.none === 'not_enough' ? car.comps : [];
  return (
    <section className="verdict is-none" aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band="none" label={car.none === 'no_price' ? t('band.noPrice') : undefined} />
      </header>
      <p className="advice">{noValueText(car, t, f, lang)}</p>
      {alone.length > 0 && (
        <ul className="nv-comps" aria-label={t('nv.aloneCap')}>
          {alone.map((c) => (
            <li key={`${c.source}-${c.id}`}>
              <Out className="c-link" href={c.url}>
                <b>{[c.model, c.year, f.km(c.km)].filter(Boolean).join(' · ')}</b>
              </Out>
              <span className="num">
                <Hide>{f.aed(c.price)}</Hide>
              </span>
              <small>{[RESALE_NAMES[c.source], c.city, goneText(c, t)].filter(Boolean).join(' · ')}</small>
            </li>
          ))}
        </ul>
      )}
      <p className="verdict__next">{t(car.hall && !car.bid ? 'nv.nextHall' : 'nv.next')}</p>
    </section>
  );
}

type Mark = 'bid' | 'max' | 'resale';

/** Bid, max bid and resale value on one line; the two upper labels pushed apart when they meet. */
export function Ladder({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const track = useRef<HTMLDivElement>(null);
  const labels = useRef<Partial<Record<Mark, HTMLSpanElement | null>>>({});
  const [width, setWidth] = useState(0);
  const [place, setPlace] = useState<Partial<Record<Mark, number>>>({});

  const value: Record<Mark, number> = { bid: car.bid, max: car.maxBid, resale: car.resale };
  const low = Math.min(car.bid, car.maxBid);
  const span = Math.max(1, car.resale - low);
  const lo = low - span * 0.3;
  const hi = Math.max(car.resale, car.bid) + span * 0.05;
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
    const [a, b] = (['bid', 'max'] as Mark[])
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
    const r = labels.current.resale?.offsetWidth ?? 0;
    out.resale = clampTo(at(car.resale) * width - r / 2, r);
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
        aria-label={t('v.ladderAria', { bid: f.aed(car.bid), max: f.aed(car.maxBid), resale: f.aed(car.resale) })}
      >
        <div className="ladder__labels">{(['bid', 'max'] as Mark[]).map(label)}</div>
        <div className="ladder__track" ref={track}>
          <span
            className={cx('ladder__zone', over && 'is-over')}
            style={{ insetInlineStart: `${zoneFrom * 100}%`, width: `${(zoneTo - zoneFrom) * 100}%` }}
          />
          {(['resale', 'max', 'bid'] as Mark[]).map((k) => (
            <span key={k} className={cx('ladder__mark', `ladder__mark--${k}`)} style={{ insetInlineStart: pct(value[k]) }} />
          ))}
        </div>
        <div className="ladder__labels ladder__labels--low">{label('resale')}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- actions

/** The bid alert of this car: Pro sets it here; other plans see that it comes with Pro. Short in the phone bar. */
export function AlertButton({ car, short = false }: { car: Valued; short?: boolean }) {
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
  const { t, watched, toggleWatch } = useApp();
  const locked = useLocked();
  const on = watched.has(car.id);
  const alert = !locked && isValued(car);
  return (
    <div className="acts">
      <div className={cx('acts__row d-only', !alert && 'acts__row--one')}>
        <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled={on} size={18} />
          {on ? t('car.watching') : t('car.watch')}
        </button>
        {alert && <AlertButton car={car} />}
      </div>
      <Out className="btn btn--text" href={car.url}>
        {t('act.open', { house: houseName(car.house, t) })}
      </Out>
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
        {!isValued(car) ? (
          <Out className="btn btn--pri" href={car.url}>
            {houseName(car.house, t)}
          </Out>
        ) : !locked ? (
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
    case 'km':
      return t('w.km.d', { km: car.km !== null ? f.km(car.km) : '' });
    case 'conf':
      // What made the confidence low: two identical cars only, or the car itself.
      return car.valueNotes.includes('flood') || car.valueNotes.includes('no_start')
        ? t(car.house === 'mh' ? 'w.conf.declared' : 'w.conf.report')
        : car.valueNotes.includes('few')
          ? t('w.conf.d', { c: car.compsTotal })
          : t('w.conf.other');
    case 'noReport':
      if (car.repairs?.basis === 'damage') return t('w.noReport.damage');
      return car.repairs?.of ? t('w.noReport.d', { n: car.repairs.of }) : t('w.noReport.none');
    case 'early':
      return t(car.hall ? 'w.early.hall' : 'w.early.d');
    case 'over':
      return t(car.hall ? 'w.over.hall' : 'w.over.d');
    default:
      return t(`w.${w.key}.d`);
  }
}

/** Facts from the lot page anyone can read; the other watch-outs come from the paid analysis. */
const PAID_WATCH: ReadonlySet<Watch['key']> = new Set(['over', 'conf']);

export function WatchOuts({ car }: { car: Car }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const items = watchOuts(car);
  const shown = locked ? items.filter((w) => !PAID_WATCH.has(w.key)) : items;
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

/** A word of the lot page in the reader's language; in its own direction run when it stays in English. */
export function SiteWord({ lang, value }: { lang: Lang; value: string }) {
  const shown = siteWord(lang, value);
  return untranslated(lang, value) ? <bdi lang="en">{shown}</bdi> : <>{shown}</>;
}

/** The car's facts as the lot page gives them, with its notes, defects, features and sale conditions. */
export function Facts({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const na = <span className="muted">{t('d.na')}</span>;
  const word = (v: string | null) => (v ? <SiteWord lang={lang} value={v} /> : na);
  const facts: [string, ReactNode][] = [
    [t('d.year'), car.year ?? na],
    [t('d.km'), car.km !== null ? f.km(car.km) : na],
    [t('d.specs'), t(`specs.${car.specs}`)],
  ];
  // What the site often leaves empty is shown only when it says it.
  const optional: [string, string | null][] = [
    [t('d.body'), car.body],
    [t('d.gearbox'), car.gearbox],
    [t('d.fuel'), car.fuel],
    [t('d.paint'), car.color],
    [t('d.doors'), car.doors],
    [t('d.seatsL'), car.seats],
    [t('d.origin'), car.origin],
  ];
  for (const [k, v] of optional) if (v) facts.push([k, word(v)]);
  // Al Wataneya says whether the vehicle served a government fleet; it gives no keys.
  if (car.tender?.government) facts.push([t('t.govLbl'), t('t.govYes')]);
  if (car.house !== 'aw' || car.keys) facts.push([t('d.keys'), word(car.keys)]);
  facts.push([
    t('d.location'),
    car.yard ? (
      <>
        <bdi>{car.yard}</bdi>
        {car.city && <> · {t(`city.${car.city}`)}</>}
      </>
    ) : (
      na
    ),
  ]);
  const lists: [string, string[]][] = [
    [t('d.declaredDamage'), car.declared?.damage ?? []],
    [t('d.declaredState'), car.declared?.state ?? []],
    [t('d.notes'), car.notes],
    [t('d.defects'), car.defects],
    [t('d.features'), car.features],
    [t('d.conditions'), car.conditions],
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
      {lists.some(([, xs]) => xs.length > 0) && (
        <div className="flists">
          {lists.map(
            ([k, xs]) =>
              xs.length > 0 && (
                <div key={k} className="flist">
                  <h3 className="lbl">{k}</h3>
                  <ul>
                    {xs.map((x) => (
                      <li key={x}>
                        <SiteWord lang={lang} value={x} />
                      </li>
                    ))}
                  </ul>
                </div>
              ),
          )}
        </div>
      )}
      <div className="report">
        <h3 className="lbl">{t('d.report')}</h3>
        {car.report ? (
          <p>
            <Out className="link" href={car.report}>
              {t('d.reportOpen')}
            </Out>
          </p>
        ) : (
          <p>{t(car.house === 'aw' ? 't.reportNone' : car.house === 'mh' ? 'd.reportNoneMh' : 'd.reportNone')}</p>
        )}
        <p className="muted">
          {car.detailed ? t(car.house === 'aw' ? 't.reportSrc' : car.house === 'mh' ? 'd.reportSrcMh' : 'd.reportSrc') : t(car.house === 'aw' ? 't.notRead' : 'd.notRead')}
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- how we got these numbers

const FIRST_ROWS = 5;
/** Rows of the comparables left to see in a locked analysis. */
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

export function Breakdown({ car, offer = false }: { car: Valued; offer?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  // At an opening bid, the costs and the profit are worked out at the max bid: the price that keeps the target margin.
  // Sealed offers (`offer`) are the same: `car` is already at the highest offer to make (atOffer).
  const early = !offer && isEarly(car);
  const atMax = early || offer;
  const price = early ? car.maxBid : car.bid;
  const basis = basisOf(car);
  const costs = early ? costsAt(basis, price) : car.costs;
  const profit = early ? profitAt(basis, car.resale, price) : car.profit;
  const margin = early ? marginAt(basis, car.resale, price) : car.margin;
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
        <p className="blk__how">
          <Tpl
            text={t('b.resaleHow', { n: car.compsTotal, ...sameAs(car, f), low: '{low}', high: '{high}' })}
            parts={{ low: <Hide>{f.aed(car.low)}</Hide>, high: <Hide>{f.aed(car.high)}</Hide> }}
          />
        </p>
        {car.valueNotes.length > 0 && (
          <ul className="vnotes">
            {car.valueNotes.map((n) => (
              // Marhaba declares a flood or an engine that does not start: no inspection saw it.
              <li key={n}>{t(car.house === 'mh' && (n === 'flood' || n === 'no_start') ? `vn.${n}.mh` : `vn.${n}`)}</li>
            ))}
          </ul>
        )}
        <CompsTable car={car} />
        <p className="blk__src muted">{t('b.compsSrc')}</p>
      </div>

      <RepairsBlock car={car} />

      <div className="blk2">
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('b.costs')}</h3>
            <b className="blk__v num">
              <Hide>{f.aed(costs)}</Hide>
            </b>
          </div>
          <p className="blk__how">
            {atMax ? (
              <Tpl text={t(offer ? 't.costsAtOffer' : 'b.costsAtMax')} parts={{ aed: <Hide>{f.aed(price)}</Hide> }} />
            ) : (
              t(costsAtKey(car), { aed: f.aed(price) })
            )}
          </p>
          <CostsList car={car} price={price} />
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
              <dt>− {t(offer ? 't.maxOffer' : early ? 'm.maxBid' : car.hall ? priceKey(car) : 'm.bid')}</dt>
              <dd>{atMax ? <Hide>{f.aed(-price)}</Hide> : f.aed(-price)}</dd>
            </div>
            <div>
              <dt>− {t('m.costs')}</dt>
              <dd>
                <Hide>{f.aed(-costs)}</Hide>
              </dd>
            </div>
            <div className={cx('math__res', locked ? 'is-locked' : profit < 0 && 'is-neg')}>
              <dt>= {t(offer ? 't.profitAtOffer' : early ? 'm.profitMax' : 'm.profit')}</dt>
              <dd>
                <Hide>{f.aed(profit, true)}</Hide>
                <small>
                  <Hide>{f.pct(margin)}</Hide>
                </small>
              </dd>
            </div>
          </dl>
          <p className="blk__how">
            <Tpl text={t(offer ? 't.rule' : 'm.rule')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          </p>
          <Deposit car={car} />
        </div>
      </div>
    </section>
  );
}

/** For a car without a resale value: what it costs on top of its price, and the deposit. */
export function Costs({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <section className="sec" aria-labelledby="b-title">
      <h2 className="sec__title" id="b-title">
        {t('b.costs')}
      </h2>
      <RepairsBlock car={car} />
      <div className="blk2">
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('fee.total')}</h3>
            <b className="blk__v num">{f.aed(car.costs)}</b>
          </div>
          <p className="blk__how">{car.hall && !car.bid ? t('b.costsNoPrice') : t(costsAtKey(car), { aed: f.aed(car.bid) })}</p>
          <CostsList car={car} price={car.bid} />
        </div>
        <div className="blk">
          <Deposit car={car} />
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- repairs

const qtyOf = ([lo, hi]: [number, number]) => (hi <= 1 ? '' : lo === hi ? `×${hi}` : `×${lo}–${hi}`);
/** The worst case each repair to check stands for; the others depend on the cause. */
const WORST: ReadonlySet<string> = new Set(['engine', 'gearbox', 'ac', 'cooling', 'head_gasket', 'brakes']);

/** The inspector's words, in English as the report writes them, after the item they are about. */
function Said({ code, item, words }: { code?: string; item: string; words: string }) {
  const { t, lang } = useApp();
  if (!words) return null;
  // What the house declares (Marhaba): our label in the reader's language, the house's words translated when known.
  if (code === 'damage' || code === 'state')
    return (
      <span className="said">
        <b>{t(code === 'damage' ? 'rp.said.damage' : 'rp.said.state')}</b> <SiteWord lang={lang} value={words} />
      </span>
    );
  return (
    <span className="said" lang="en" dir="ltr">
      {item && <b>{item}</b>} {words}
    </span>
  );
}

function SaidAll({ said }: { said: { code: string; item: string; words: string }[] }) {
  return (
    <>
      {said.map((x, i) => (
        <Said key={`${x.code}-${i}`} code={x.code} item={x.item} words={x.words} />
      ))}
    </>
  );
}

/**
 * What the car needs repaired: each repair of its inspection report with the inspector's words and its price for its class,
 * then what is to check, and the remarks not counted. Without a report: the typical repairs of inspected cars like it.
 */
export function RepairsBlock({ car }: { car: Car }) {
  const { t, f, lang } = useApp();
  const r = car.repairs;
  const fixes = r?.lines.filter((l) => l.kind === 'fix') ?? [];
  const toCheck = r?.lines.filter((l) => l.kind === 'check') ?? [];
  const range = (low: number, high: number) => (
    <>
      <Hide>{f.aed(low)}</Hide> – <Hide>{f.aed(high)}</Hide>
    </>
  );
  let how: ReactNode;
  if (!r) how = t('rp.unknown');
  else if (r.basis === 'damage') {
    const n = fixes.filter((l) => l.op !== 'diagnosis').length;
    how = heavyOf(car).length ? (
      t('rp.damageHeavy', { words: heavyWords(car, lang) })
    ) : !r.lines.length ? (
      t('rp.damageNone')
    ) : (
      <Tpl
        text={t(n === 1 ? 'rp.damageOne' : 'rp.damage', { n, low: '{low}', high: '{high}' })}
        parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
      />
    );
  } else if (r.basis === 'typical')
    how = <Tpl text={t('rp.typical', { n: r.of ?? 0, low: '{low}', high: '{high}' })} parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }} />;
  else {
    const date = r.inspectedAt ? f.long(Date.parse(r.inspectedAt)) : '—';
    const n = fixes.filter((l) => l.op !== 'diagnosis').length;
    how = !r.lines.length ? (
      t('rp.howNone', { date })
    ) : (
      <Tpl
        text={t(n === 1 ? 'rp.howOne' : 'rp.how', { date, n, low: '{low}', high: '{high}' })}
        parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
      />
    );
  }
  return (
    <div className="blk rep" id="repairs">
      <div className="blk__head">
        <h3 className="lbl" id="rp-title" tabIndex={-1}>
          {t('rp.title')}
        </h3>
        <b className="blk__v num">{r ? <Hide>{(r.basis === 'typical' ? '≈ ' : '') + f.aed(r.cost)}</Hide> : '—'}</b>
      </div>
      <p className="blk__how">{how}</p>
      {r && r.risks.some((k) => k !== 'no_engine') && (
        <ul className="vnotes">
          {r.risks
            .filter((k): k is 'flood' | 'no_start' => k !== 'no_engine')
            .map((k) => (
              <li key={k}>{t(`rp.risk.${k}`)}</li>
            ))}
        </ul>
      )}
      {fixes.length > 0 && (
        <table className="tbl tbl--rep">
          <caption className="sr">{t('rp.title')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('rp.th.repair')}</th>
              <th scope="col">{t('rp.th.report')}</th>
              <th scope="col" className="ta-e">
                {t('rp.th.range')}
              </th>
              <th scope="col" className="ta-e">
                {t('rp.th.counted')}
              </th>
            </tr>
          </thead>
          <tbody>
            {fixes.map((l) => (
              <tr key={l.op}>
                <td className="r-name">
                  <b>{t(`rp.op.${l.op}`)}</b> {qtyOf(l.qty) && <span className="num muted">{qtyOf(l.qty)}</span>}
                </td>
                <td className="r-said">{l.op === 'diagnosis' ? <span className="muted">{t('rp.diagWhy')}</span> : <SaidAll said={l.said} />}</td>
                <td className="r-range num ta-e" data-label={t('rp.th.range')}>
                  {range(l.low, l.high)}
                </td>
                <td className="r-cost num ta-e">
                  <Hide>{f.aed(l.cost)}</Hide>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {toCheck.length > 0 && (
        <>
          <h4 className="lbl rep__sub">{t('rp.check')}</h4>
          <p className="blk__how">{t('rp.checkD')}</p>
          <table className="tbl tbl--rep">
            <caption className="sr">{t('rp.check')}</caption>
            <tbody>
              {toCheck.map((l) => (
                <tr key={l.op}>
                  <td className="r-name">
                    <b>{t(`rp.op.${l.op}`)}</b>
                    <small>{WORST.has(l.op) ? t(`rp.worst.${l.op as 'engine'}`) : t('rp.byCause')}</small>
                  </td>
                  <td className="r-said">
                    <SaidAll said={l.said} />
                  </td>
                  <td className="r-range num ta-e" data-label={t('rp.th.range')}>
                    {l.high > 0 ? <Tpl text={t('rp.upTo', { aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(l.high)}</Hide> }} /> : t('rp.byCause')}
                  </td>
                  <td className="r-cost num ta-e muted">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {r && r.noted.length > 0 && (
        <details className="rep__noted">
          <summary>{r.noted.length === 1 ? t('rp.notedOne') : t('rp.noted', { n: r.noted.length })}</summary>
          <ul>
            {r.noted.map((n, i) => (
              <li key={`${n.code}-${i}`}>
                <Said code={n.code} item={n.item} words={n.words} /> <small className="muted">· {t(`rp.why.${n.why}`)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="blk__src muted">
        {r && `${t('rp.class', { class: t(`rp.class.${r.class}`) })} `}
        {t('rp.src')}{' '}
        {car.report && (
          <Out className="link" href={car.report}>
            {t('rp.pdf')}
          </Out>
        )}
      </p>
    </div>
  );
}

export function Deposit({ car }: { car: Car }) {
  const { t, f } = useApp();
  const price = depositPrice(car);
  const r = car.depositRule;
  return (
    <div className="deposit">
      <div className="blk__head">
        <h3 className="lbl">{t('b.deposit')}</h3>
        <b className="blk__v num">
          <Hide>{f.aed(depositAt(car, price))}</Hide>
        </b>
      </div>
      {car.house === 'aw' && r.tiers ? (
        <>
          <p className="blk__how">
            <Tpl
              text={t('t.depositHow', {
                tiers: r.tiers
                  .map((x) => (x.upTo === null ? t('t.tierAbove', { dep: f.aed(x.deposit) }) : t('t.tierUpTo', { dep: f.aed(x.deposit), upTo: f.aed(x.upTo) })))
                  .join(' · '),
                aed: '{aed}',
              })}
              parts={{ aed: <Hide>{f.aed(price)}</Hide> }}
            />
          </p>
          <p className="blk__how">{t('t.pay', { late: f.aed(car.fees.latePerDay ?? 0) })}</p>
        </>
      ) : car.house === 'mh' ? (
        <>
          <p className="blk__how">{t('b.depositMh', { aed: f.aed(r.min) })}</p>
          <p className="blk__how">{t('b.payMh')}</p>
        </>
      ) : (
        <p className="blk__how">
          <Tpl
            text={t('b.depositHow', { pct: f.share(r.percent / 100), min: f.aed(r.min), max: f.aed(r.max), aed: '{aed}' })}
            parts={{ aed: <Hide>{f.aed(price)}</Hide> }}
          />
        </p>
      )}
    </div>
  );
}

/** What "identical" meant for this car, for a sentence: its name, the years and the band of mileage compared. */
export function sameAs(car: Pick<Car, 'name' | 'year' | 'km'>, f: Fmt) {
  if (car.year === null || car.km === null) return { name: car.name, y1: '', y2: '', k1: '', k2: '' };
  const { y1, y2, k1, k2 } = identicalTo(car.year, car.km);
  return { name: car.name, y1, y2, k1: f.num(k1), k2: f.num(k2) };
}

/** The identical cars for sale (Cars24, CarSwitch) this value comes from, closest first; each opens its listing. */
export function CompsTable({ car, id = 't-comps', all = false }: { car: Valued; id?: string; all?: boolean }) {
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
            <th scope="col" className="ta-e">
              {t('th.price')}
            </th>
            <th scope="col" className="ta-e">
              {t('th.adjusted')}
            </th>
          </tr>
        </thead>
        <tbody>
          {car.comps.slice(0, rows).map((c) => (
            <CompRow key={c.id} c={c} />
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

const COST_LABEL: Record<CostKey, 'fee.admin' | 'fee.vat' | 'fee.loading' | 'fee.possession' | 'fee.transfer' | 'fee.transport' | 'fee.repairs'> = {
  admin: 'fee.admin',
  vat: 'fee.vat',
  loading: 'fee.loading',
  possession: 'fee.possession',
  transfer: 'fee.transfer',
  transport: 'fee.transport',
  repairs: 'fee.repairs',
};

/** Every cost on top of the price: the lot's own fees and VAT, then the estimates, repairs last. */
export function CostsList({ car, price }: { car: Car; price: number }) {
  const { t, f } = useApp();
  const lines = costLines(basisOf(car), price);
  const hint = (k: CostKey) =>
    k === 'admin'
      ? t(car.house === 'aw' ? 't.adminHint' : 'fee.adminHint')
      : k === 'vat'
        ? t('fee.vatHint')
        : k === 'transfer'
          ? t('fee.transferHint')
          : k === 'transport'
            ? car.city === null
              ? t('fee.transportNA')
              : car.city === 'dubai'
                ? t('fee.transportLocal')
                : t('fee.transportHint', { city: t(`city.${car.city}`) })
            : k === 'repairs'
              ? t(car.repairs?.basis === 'report' ? 'fee.repairsReport' : car.repairs?.basis === 'damage' ? 'fee.repairsDamage' : 'fee.repairsTypical')
              : t('fee.termsHint');
  return (
    <ul className="costs">
      {lines.map((x) => (
        <li key={x.key}>
          <span>
            {t(COST_LABEL[x.key])}
            <small>{hint(x.key)}</small>
          </span>
          <b className="num">
            <Hide>{f.aed(x.amount)}</Hide>
          </b>
        </li>
      ))}
      {!car.repairs && (
        <li>
          <span>
            {t('fee.repairs')}
            <small>{t('fee.repairsNA')}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      {car.house === 'mh' && (
        <li>
          <span>
            {t('fee.commission')}
            <small>{t('fee.commissionNA')}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      {car.conditions.some((x) => /buyer fee applies/i.test(x)) && (
        <li>
          <span>
            {t('fee.buyerFee')}
            <small>{t('fee.buyerFeeNA')}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      <li className="costs__total">
        <span>{t('fee.total')}</span>
        <b className="num">
          <Hide>{f.aed(lines.reduce((s, x) => s + x.amount, 0))}</Hide>
        </b>
      </li>
    </ul>
  );
}

/** An identical car no longer for sale: marked sold by its site, or gone from it. */
const goneText = (c: Comp, t: T) => (c.sold ? t('b.compSold') : c.gone ? t('b.compGone') : null);

export function CompRow({ c }: { c: Comp }) {
  const { t, f } = useApp();
  // Its site and city; a listing that left the site says so. The same car under another name says that name first.
  const site = RESALE_NAMES[c.source];
  const name = [c.model, c.variant].filter(Boolean).join(' · ') || site;
  const where = [site, c.city, goneText(c, t)].filter(Boolean).join(' · ');
  return (
    <tr className={cx(c.gone && 'is-gone')}>
      <td className="c-name">
        <Out className="c-link" href={c.url}>
          <b>{name}</b>
        </Out>
        {where && <small>{where}</small>}
      </td>
      <td className="c-year num">{c.year}</td>
      <td className="c-km num">{f.km(c.km)}</td>
      <td className="c-price num ta-e" data-label={t('th.price')}>
        <Hide>{f.aed(c.price)}</Hide>
      </td>
      <td className="c-adj num ta-e" data-label={t('th.adjusted')}>
        <Hide>{f.aed(c.adjusted)}</Hide>
      </td>
    </tr>
  );
}
