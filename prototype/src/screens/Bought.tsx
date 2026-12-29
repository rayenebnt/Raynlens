import { useEffect, useRef, useState, type FormEvent } from 'react';
import { basisOf, CAR_BY_ID, GONE, isUnsold, isValued, onSite, type Car, type House } from '../lib/data';
import { marginAt, profitAt } from '../lib/money';
import { BOUGHT_HREF, cx, GUIDE_HREF, lotHref, SALE_HREF, useApp, type Dialog } from '../lib/app';
import {
  afterOf,
  canResell,
  fromDay,
  fromField,
  gainOf,
  nextOf,
  stateOf,
  stepsOf,
  toDay,
  toField,
  type Buy,
  type Step,
  type StepState,
} from '../lib/buys';
import { AQ_RULES, AW_RULES, CP_RULES, EA_RULES, GC_RULES, GUIDE_READ, GUIDE_TRANSFER, MH_RULES, PAY_DAYS, PL_RULES } from '../lib/guide';
import { gainText, statusText, stepTitle } from '../lib/buy-words';
import { useEvery } from '../lib/time';
import type { Fmt, T } from '../lib/i18n';
import { HouseMark, Icon, Out } from '../components/bits';
import { Sheet } from '../components/chrome';
import { CarPhoto } from '../components/CarPhoto';
import { Roll, useFx } from '../components/fx';
import { placeOf, useHalls } from '../lib/halls';
import { houseName, lotText } from '../lib/house';

// « Mes achats »: a car won is noted with its price and the day the house gave the result; then each step after the
// sale (pay, collect, papers, transfer) shows its deadline by the house's terms (lib/buys.ts), what it costs when late,
// and a « Done » button. The car page asks « Did you win this car? » once its sale is over, or under way in the hall unless
// its turn there is known to be now or still to come.
// Once collected, the car can be noted resold: its real gain shows on the car, and their total above the cars.

/** On the block of its hall, or to come there: nobody has won it yet. Not known when nobody follows the hall. */
const toSell = (c: Car) => {
  const p = placeOf(c)?.is;
  return p === 'now' || p === 'next';
};
/** Whether the car can have been won by now: its lot or its bids closed, or its live sale started, unless its turn is known not
 *  to be over, or that it was not sold. */
export const canWin = (c: Car, now: number) =>
  GONE.has(c.id) || ((c.hall ? now >= c.hall.at && !toSell(c) : now >= c.endsAt) && !isUnsold(c, now));

/** What « I won it » opens: the sign-up first for a visitor, the car's price and result for an account. */
export const wonDialog = (id: string, visitor: boolean): Dialog => (visitor ? { kind: 'signup', car: id, why: 'buy' } : { kind: 'won', car: id });

/** When the result most likely came: the close online, the sale in the hall; Al Wataneya's comes days later (now). */
function resultAt(car: Car | undefined, now: number): number {
  if (!car) return now;
  if (car.hall) return Math.min(car.hall.at, now);
  if (car.house === 'ea') return Math.min(car.endsAt, now);
  return now;
}

/**
 * The whole dirhams of an amount typed in any script, Arabic-Indic included: cents after a point or a comma
 * (« 25,000.00 », « 25 000,00 ») are dropped, not read as two more digits.
 */
const digitsOf = (v: string) =>
  v
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .trim()
    .replace(/[.,\u066b]\d{1,2}$/, '')
    .replace(/\D/g, '');

// ---------------------------------------------------------------- the dialog: price and result

export function WonSheet({ id }: { id: string }) {
  const { t, f, open, buys, setBuy, say, canSee } = useApp();
  const { on: fx } = useFx();
  const car = CAR_BY_ID.get(id);
  const old = buys[id];
  const house: House = car?.house ?? old?.car.house ?? 'ea';
  const name = car?.name ?? old?.car.name ?? '';
  const [price, setPrice] = useState(() => (old ? String(old.price) : car?.house === 'ea' && car.bid > 0 ? String(car.bid) : ''));
  const [at, setAt] = useState(() => toField(old?.at ?? resultAt(car, Date.now())));
  const [bad, setBad] = useState<{ price: boolean; at: boolean }>({ price: false, at: false });
  const priceRef = useRef<HTMLInputElement>(null);
  const atRef = useRef<HTMLInputElement>(null);
  if (!car && !old) return null;
  const lot = lotText({ house, num: car?.num ?? old!.car.num, hall: null }, t);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = Number(digitsOf(price));
    const when = fromField(at);
    const next = { price: !(p > 0 && p < 100_000_000), at: !(when > 0) || when > Date.now() + 60_000 };
    setBad(next);
    if (next.price) return priceRef.current?.focus();
    if (next.at) return atRef.current?.focus();
    setBuy(id, p, when);
    open(null);
    if (old) return say(t('by.changed'));
    // With the effects on, a car won says the profit it should leave, as the watchlist always did.
    if (fx && car && isValued(car) && canSee(id)) {
      const profit = profitAt(basisOf(car), car.resale, p);
      const line =
        p <= car.maxBid && profit > 0 ? t('pf.wonUnder', { aed: f.aed(profit, true) }) : t('pf.wonOver', { pct: f.pct(marginAt(basisOf(car), car.resale, p)) });
      return say(`${t('by.saved')} ${line}`);
    }
    say(t('by.saved'));
  };

  return (
    <Sheet id="won" kind="modal" title={t(old ? 'by.editT' : 'by.dlgT')} onClose={() => open(null)}>
      <form className="dlg wonf" noValidate onSubmit={submit}>
        <p className="wonf__car">
          <HouseMark house={house} />
          <b>{name}</b>
          <span className="num">{lot}</span>
        </p>
        <div className="field">
          <label className="field__l" htmlFor="won-price">
            {t(house === 'aw' ? 'by.priceAw' : 'by.price')}
          </label>
          <span className="wonf__aed">
            <input
              id="won-price"
              ref={priceRef}
              className="num"
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              value={price}
              aria-invalid={bad.price || undefined}
              aria-describedby={[house === 'ea' && !old ? 'won-price-h' : '', bad.price ? 'won-price-err' : ''].filter(Boolean).join(' ') || undefined}
              onChange={(e) => {
                setPrice(e.target.value);
                if (bad.price) setBad({ ...bad, price: false });
              }}
            />
            <span className="wonf__unit" aria-hidden="true">
              AED
            </span>
          </span>
          {house === 'ea' && !old && (
            <p className="field__h" id="won-price-h">
              {t('by.priceEa')}
            </p>
          )}
          {bad.price && (
            <p className="fielderr" id="won-price-err" role="alert">
              {t('by.errPrice')}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__l" htmlFor="won-at">
            {t(`by.at.${house}`)} · {t('by.uae')}
          </label>
          <input
            id="won-at"
            ref={atRef}
            type="datetime-local"
            dir="ltr"
            value={at}
            max={toField(Date.now())}
            aria-invalid={bad.at || undefined}
            aria-describedby={bad.at ? 'won-at-h won-at-err' : 'won-at-h'}
            onChange={(e) => {
              setAt(e.target.value);
              if (bad.at) setBad({ ...bad, at: false });
            }}
          />
          <p className="field__h" id="won-at-h">
            {t(`by.atD.${house}`, { h: house === 'aw' ? AW_RULES.payHours : EA_RULES.payHours, d: PAY_DAYS[house] ?? 0 })}
          </p>
          {bad.at && (
            <p className="fielderr" id="won-at-err" role="alert">
              {t('by.errAt')}
            </p>
          )}
        </div>
        <div className="wonf__acts">
          <button type="submit" className="btn btn--pri">
            {t('by.save')}
          </button>
          <button type="button" className="btn btn--line" onClick={() => open(null)}>
            {t('by.cancel')}
          </button>
        </div>
        <p className="dlg__proto">{t('by.proto')}</p>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the dialog: the resale

/** « I resold it »: the price, the day, and the costs after the purchase (Raynlens's estimate, to correct). */
export function SoldSheet({ id }: { id: string }) {
  const { t, f, open, buys, setSold } = useApp();
  const b = buys[id];
  const old = b?.sold;
  const [price, setPrice] = useState(() => (old ? String(old.price) : ''));
  const [day, setDay] = useState(() => toDay(old?.at ?? Date.now()));
  const [costs, setCosts] = useState(() => String(old?.costs ?? (b ? afterOf(CAR_BY_ID.get(id), b.price) : 0)));
  const [bad, setBad] = useState<{ price: boolean; day: boolean; costs: boolean }>({ price: false, day: false, costs: false });
  const priceRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const costsRef = useRef<HTMLInputElement>(null);
  if (!b) return null;
  const house = b.car.house;
  const lot = lotText({ house, num: b.car.num, hall: null }, t);
  const paid = b.price + b.fees;
  const p = Number(digitsOf(price));
  // An empty field is no cost.
  const c = Number(digitsOf(costs) || '0');
  const okPrice = p > 0 && p < 100_000_000;
  const okCosts = c < 100_000_000;
  const gain = okPrice && okCosts ? p - paid - c : null;
  // Days written yyyy-mm-dd compare as text: from the day of the purchase to today, in Dubai.
  const first = toDay(b.at);
  const today = toDay(Date.now());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const when = fromDay(day);
    const next = { price: !okPrice, day: !(when > 0) || day < first || day > today, costs: !okCosts };
    setBad(next);
    if (next.price) return priceRef.current?.focus();
    if (next.day) return dayRef.current?.focus();
    if (next.costs) return costsRef.current?.focus();
    setSold(id, { price: p, at: when, costs: c });
    open(null);
  };

  return (
    <Sheet id="sold" kind="modal" title={t(old ? 'rs.editT' : 'rs.dlgT')} onClose={() => open(null)}>
      <form className="dlg wonf" noValidate onSubmit={submit}>
        <p className="wonf__car">
          <HouseMark house={house} />
          <b>{b.car.name}</b>
          <span className="num">{lot}</span>
        </p>
        <div className="field">
          <label className="field__l" htmlFor="rs-price">
            {t('rs.price')}
          </label>
          <span className="wonf__aed">
            <input
              id="rs-price"
              ref={priceRef}
              className="num"
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              value={price}
              aria-invalid={bad.price || undefined}
              aria-describedby={bad.price ? 'rs-price-err' : undefined}
              onChange={(e) => {
                setPrice(e.target.value);
                if (bad.price) setBad({ ...bad, price: false });
              }}
            />
            <span className="wonf__unit" aria-hidden="true">
              AED
            </span>
          </span>
          {bad.price && (
            <p className="fielderr" id="rs-price-err" role="alert">
              {t('rs.errPrice')}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__l" htmlFor="rs-at">
            {t('rs.at')}
          </label>
          <input
            id="rs-at"
            ref={dayRef}
            type="date"
            dir="ltr"
            value={day}
            min={first}
            max={today}
            aria-invalid={bad.day || undefined}
            aria-describedby={bad.day ? 'rs-at-err' : undefined}
            onChange={(e) => {
              setDay(e.target.value);
              if (bad.day) setBad({ ...bad, day: false });
            }}
          />
          {bad.day && (
            <p className="fielderr" id="rs-at-err" role="alert">
              {t('rs.errAt')}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__l" htmlFor="rs-costs">
            {t('rs.costs')}
          </label>
          <span className="wonf__aed">
            <input
              id="rs-costs"
              ref={costsRef}
              className="num"
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              value={costs}
              aria-invalid={bad.costs || undefined}
              aria-describedby={bad.costs ? 'rs-costs-h rs-costs-err' : 'rs-costs-h'}
              onChange={(e) => {
                setCosts(e.target.value);
                if (bad.costs) setBad({ ...bad, costs: false });
              }}
            />
            <span className="wonf__unit" aria-hidden="true">
              AED
            </span>
          </span>
          <p className="field__h" id="rs-costs-h">
            {t('rs.costsH')}
          </p>
          {bad.costs && (
            <p className="fielderr" id="rs-costs-err" role="alert">
              {t('rs.errCosts')}
            </p>
          )}
        </div>
        {gain !== null && (
          <div className={cx('rsf__sum', gain < 0 && 'is-neg')}>
            <p className="rsf__gain num">{gainText(gain, t, f)}</p>
            <p className="rsf__how num">{t('rs.sum', { price: f.aed(p), paid: f.aed(paid), house: houseName(house, t), costs: f.aed(c) })}</p>
          </div>
        )}
        <div className="wonf__acts">
          <button type="submit" className="btn btn--pri">
            {t('by.save')}
          </button>
          <button type="button" className="btn btn--line" onClick={() => open(null)}>
            {t('by.cancel')}
          </button>
        </div>
        {old && (
          <button
            type="button"
            className="btn btn--text btn--sm rsf__drop"
            onClick={() => {
              setSold(id, null);
              open(null);
            }}
          >
            {t('rs.remove')}
          </button>
        )}
        <p className="dlg__proto">{t('rs.private')}</p>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the words of a step

/** The house's rule for a step, with its figures. */
function ruleText(house: House, s: Step, t: T, f: Fmt): string {
  switch (s.key) {
    case 'pay':
      if (house === 'mh') return t('by.rule.pay.mh', { d: MH_RULES.payDays, late: f.aed(MH_RULES.latePerDay), ld: MH_RULES.lateDays });
      if (house === 'aw') return t('by.rule.pay.aw', { h: AW_RULES.payHours, late: f.aed(AW_RULES.latePerDay) });
      if (house === 'aq') return t('by.rule.pay.aq', { pct: f.share(AQ_RULES.downShare), d: AQ_RULES.payDays });
      if (house === 'pl') return t('by.rule.pay.pl', { d: PL_RULES.payDays });
      if (house === 'cp') return t('by.rule.pay.cp', { d: CP_RULES.payDays, late: f.aed(CP_RULES.late) });
      if (house === 'gc')
        return t('by.rule.pay.gc', { pct: f.share(GC_RULES.downShare), d: GC_RULES.payDays, store: f.aed(GC_RULES.storagePerDay), more: GC_RULES.graceDays });
      return t('by.rule.pay.ea', { h: EA_RULES.payHours, late: f.aed(EA_RULES.latePerDay) });
    case 'collect':
      if (house === 'mh') return t('by.rule.collect.mh', { d: MH_RULES.collectDays, store: f.aed(MH_RULES.storagePerDay), tow: f.aed(MH_RULES.tow) });
      if (house === 'aw') return t('by.rule.collect.aw', { d: AW_RULES.collectDays, park: f.aed(AW_RULES.parkPerDay) });
      if (house === 'aq') return t('by.rule.collect.aq', { d: AQ_RULES.collectDays, store: f.aed(AQ_RULES.storagePerDay) });
      if (house === 'pl') return t('by.rule.collect.pl');
      if (house === 'cp') return t('by.rule.collect.cp', { d: CP_RULES.freeDays, store: f.aed(CP_RULES.storagePerDay) });
      if (house === 'gc') return t('by.rule.collect.gc', { d: GC_RULES.collectDays, store: f.aed(GC_RULES.storagePerDay) });
      return t('by.rule.collect.ea', { late: f.aed(EA_RULES.latePerDay) });
    case 'papers':
      return t('by.rule.papers.aw', { docs: AW_RULES.docsDays });
    case 'transfer':
      return house === 'aw'
        ? t('by.rule.transfer.aw', { tr: AW_RULES.transferDays, aed: f.aed(GUIDE_TRANSFER) })
        : t('by.rule.transfer', { aed: f.aed(GUIDE_TRANSFER) });
  }
}

// ---------------------------------------------------------------- the car page: « Did you win it? », or where it stands

export function BuyBox({ car }: { car: Car }) {
  const { t, f, account, buys, open } = useApp();
  const now = useEvery(30_000);
  useHalls();
  const b = buys[car.id];
  if (!onSite(car)) return null;
  if (!b) {
    if (!canWin(car, now)) return null;
    return (
      <section className="bbox" aria-labelledby="bbox-t">
        <div className="bbox__txt">
          <h2 className="bbox__t" id="bbox-t">
            {t('by.wonQ')}
          </h2>
          <p className="bbox__d">{t('by.wonQd')}</p>
        </div>
        <button type="button" className="btn btn--line btn--sm" onClick={() => open(wonDialog(car.id, account.plan === 'visitor'))}>
          <Icon name="trophy" size={16} />
          {t('by.iWon')}
        </button>
      </section>
    );
  }
  const link = (
    <a className="btn btn--text btn--sm" href={BOUGHT_HREF}>
      {t('by.title')}
      <Icon name="right" size={16} />
    </a>
  );
  const gain = gainOf(b);
  if (b.sold && gain !== null)
    return (
      <section className={cx('bbox is-bought is-sold', gain < 0 && 'is-neg')} aria-labelledby="bbox-t">
        <Icon name="trophy" size={18} />
        <div className="bbox__txt">
          <h2 className="bbox__t num" id="bbox-t">
            {t('rs.soldAt', { aed: f.aed(b.sold.price) })}
          </h2>
          <p className="bbox__d">
            <span className={cx('rsgain num', gain < 0 && 'is-neg')}>{gainText(gain, t, f)}</span>
          </p>
        </div>
        <div className="bbox__acts">{link}</div>
      </section>
    );
  const steps = stepsOf(b);
  const next = nextOf(steps, now);
  const status = next ? statusText(b.car.house, next.step, next.state, now, t, f) : null;
  return (
    <section className={cx('bbox is-bought', next && `is-${next.state}`)} aria-labelledby="bbox-t">
      <Icon name="trophy" size={18} />
      <div className="bbox__txt">
        <h2 className="bbox__t num" id="bbox-t">
          {t('by.boughtAt', { aed: f.aed(b.price) })}
        </h2>
        {next ? (
          <p className="bbox__d">
            <span className="bbox__k lbl">{t('by.next')}</span> <b className="num">{stepTitle(next.step, b, t, f)}</b>
            {status && <span className={cx('bbox__s num', `is-${next.state}`)}>{status}</span>}
          </p>
        ) : (
          <p className="bbox__d">{t('by.allDone')}</p>
        )}
      </div>
      <div className="bbox__acts">
        {canResell(b) && (
          <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'sold', car: car.id })}>
            <Icon name="tag" size={16} />
            {t('rs.iSold')}
          </button>
        )}
        {link}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the watchlist's « Achetées »

/** The cars won, the most urgent first: late, then the nearest deadline; those all done last. `photos`: without them in
 *  the extension's panel, which does not carry them. */
export function BoughtList({ photos = true }: { photos?: boolean }) {
  const { t, f, account, buys, open } = useApp();
  const now = useEvery(30_000);
  if (account.plan === 'visitor')
    return (
      <div className="wlempty">
        <span className="wlempty__ic" aria-hidden="true">
          <Icon name="trophy" size={26} />
        </span>
        <h2 className="wlempty__t">{t('by.emptyT')}</h2>
        <p className="wlempty__d">{t('by.visitorD')}</p>
        <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'signup' })}>
          {t('nav.signup')}
        </button>
      </div>
    );
  // A deadline first, then a step with none, then a car to resell; the cars resold last.
  const rank = (b: Buy) => {
    if (b.sold) return Number.MAX_SAFE_INTEGER;
    const next = nextOf(stepsOf(b), now);
    return next ? (next.step.due ?? Number.MAX_SAFE_INTEGER - 2) : Number.MAX_SAFE_INTEGER - 1;
  };
  const ids = Object.keys(buys).sort((a, b) => rank(buys[a]) - rank(buys[b]) || buys[b].at - buys[a].at);
  if (!ids.length)
    return (
      <div className="wlempty">
        <span className="wlempty__ic" aria-hidden="true">
          <Icon name="trophy" size={26} />
        </span>
        <h2 className="wlempty__t">{t('by.emptyT')}</h2>
        <p className="wlempty__d">{t('by.emptyD')}</p>
        <a className="btn btn--pri" href={SALE_HREF}>
          {t('by.emptyCta')}
          <Icon name="right" size={16} />
        </a>
      </div>
    );
  const sold = ids.filter((id) => buys[id].sold);
  const total = sold.reduce((s, id) => s + (gainOf(buys[id]) ?? 0), 0);
  // The day the oldest of these houses' terms was read.
  const read = ids.map((id) => GUIDE_READ[buys[id].car.house]).sort()[0];
  return (
    <>
      {sold.length > 0 && (
        <dl className="pf__tiles rsum">
          <div className={cx('pf__tile is-won', total < 0 && 'is-neg')}>
            <dt className="lbl">{t('rs.total')}</dt>
            <dd>
              <b className="num">
                <Roll value={total} format={(n) => f.aed(n, true)} />
              </b>
              <small>{t('rs.totalD', { n: sold.length })}</small>
            </dd>
          </div>
        </dl>
      )}
      <div className="wlnote">
        <Icon name="bell" size={18} />
        <p>{t('by.remind')}</p>
      </div>
      <ul className="buys">
        {ids.map((id) => (
          <BuyCard key={id} id={id} b={buys[id]} now={now} photo={photos} />
        ))}
      </ul>
      <p className="buys__terms">
        {t('by.terms', { date: f.long(Date.parse(`${read}T12:00:00+04:00`)) })}{' '}
        <a className="link" href={GUIDE_HREF}>
          {t('gd.link')}
        </a>
      </p>
    </>
  );
}

function BuyCard({ id, b, now, photo }: { id: string; b: Buy; now: number; photo: boolean }) {
  const { t, f, open, dropBuy, canSee } = useApp();
  const { on: fx } = useFx();
  const [asking, setAsking] = useState(false);
  const car = CAR_BY_ID.get(id);
  const steps = stepsOf(b);
  const house = b.car.house;
  const lot = lotText({ house, num: b.car.num, hall: null }, t);
  // With the effects on, the profit the car should leave at that price, when its analysis is open; once resold, the real gain says it.
  const profit = !b.sold && fx && car && isValued(car) && canSee(id) ? profitAt(basisOf(car), car.resale, b.price) : null;
  return (
    <li className={cx('buy', !photo && 'buy--nophoto')}>
      <header className="buy__head">
        {photo && (
          <div className="buy__img">
            <CarPhoto car={car ?? b.car} />
          </div>
        )}
        <div className="buy__id">
          <h3 className="buy__name">
            <HouseMark house={house} />
            {car ? <a href={lotHref(id)}>{b.car.name}</a> : b.car.name}
          </h3>
          <p className="buy__meta num">{[b.car.year, lot].filter((x) => x !== null).join(' · ')}</p>
          <p className="buy__won num">
            {t('by.wonOn', { day: f.day(b.at), aed: f.aed(b.price) })}
            {profit !== null && (
              <span className={cx('buy__profit', profit < 0 && 'is-neg')}>
                {' · '}
                <Roll value={profit} format={(n) => t('by.profit', { aed: f.aed(n, true) })} />
              </span>
            )}
          </p>
        </div>
        <div className="buy__acts">
          {asking ? (
            <>
              <span className="buy__q">{t('by.dropQ')}</span>
              <button type="button" className="btn btn--line btn--sm" onClick={() => dropBuy(id)}>
                {t('by.drop')}
              </button>
              <button type="button" className="btn btn--text btn--sm" onClick={() => setAsking(false)}>
                {t('by.cancel')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--text btn--sm" onClick={() => open({ kind: 'won', car: id })}>
                {t('by.edit')}
              </button>
              <button type="button" className="btn btn--text btn--sm" aria-label={t('by.dropL', { name: b.car.name })} onClick={() => setAsking(true)}>
                {t('by.drop')}
              </button>
            </>
          )}
        </div>
      </header>
      <ol className="bsteps">
        {/* Once resold, the steps are behind: the resale says what the car cost and gave. */}
        {!b.sold && steps.map((s, i) => <StepRow key={s.key} n={i + 1} id={id} b={b} s={s} steps={steps} state={stateOf(s, steps, now)} now={now} />)}
        <ResaleRow n={steps.length + 1} id={id} b={b} />
      </ol>
    </li>
  );
}

function StepRow({ n, id, b, s, steps, state, now }: { n: number; id: string; b: Buy; s: Step; steps: Step[]; state: StepState; now: number }) {
  const { t, f, markStep } = useApp();
  // « Done » notes today; the day can then be changed to the real one.
  const [dating, setDating] = useState(false);
  const house = b.car.house;
  const title = stepTitle(s, b, t, f);
  const status = statusText(house, s, state, now, t, f);
  return (
    <li className={cx('bstep', `is-${state}`)}>
      <span className="bstep__n num" aria-hidden="true">
        {state === 'done' ? <Icon name="check" size={16} /> : n}
      </span>
      <div className="bstep__body">
        <p className="bstep__t num">{title}</p>
        {s.key === 'pay' && <p className="bstep__d num">{t('by.payD', { price: f.aed(b.price), fees: f.aed(b.fees) })}</p>}
        <p className="bstep__d">
          {ruleText(house, s, t, f)}
          {house === 'ea' && s.key === 'collect' && b.car.url && (
            <>
              {' '}
              <Out className="link" href={b.car.url}>
                {t('by.atHouse', { house: houseName(house, t) })}
              </Out>
            </>
          )}
        </p>
      </div>
      <div className="bstep__end">
        {status && <span className={cx('bstep__s num', `is-${state}`)}>{status}</span>}
        {state === 'done' ? (
          dating ? (
            <DoneDay id={id} b={b} s={s} steps={steps} now={now} title={title} onClose={() => setDating(false)} />
          ) : (
            <span className="bstep__btns">
              <button type="button" className="btn btn--text btn--sm" aria-label={t('by.dateL', { step: title })} onClick={() => setDating(true)}>
                {t('by.dateEdit')}
              </button>
              <button type="button" className="btn btn--text btn--sm" aria-label={t('by.undoL', { step: title })} onClick={() => markStep(id, s.key, false)}>
                {t('by.undo')}
              </button>
            </span>
          )
        ) : (
          state !== 'wait' && (
            <button type="button" className="btn btn--line btn--sm" aria-label={t('by.markL', { step: title })} onClick={() => markStep(id, s.key, true)}>
              <Icon name="check" size={16} />
              {t(s.key === 'papers' ? 'by.markGot' : 'by.markDone')}
            </button>
          )
        )}
      </div>
    </li>
  );
}

/**
 * The real day a step was done, from the result (or the day of the step it waits for) to today: kept as noon of that
 * day in Dubai, like the day of a resale. The deadlines that follow it count from it.
 */
function DoneDay(props: { id: string; b: Buy; s: Step; steps: Step[]; now: number; title: string; onClose: () => void }) {
  const { id, b, s, steps, now, title, onClose } = props;
  const { t, f, markStep } = useApp();
  const from = (s.needs && steps.find((x) => x.key === s.needs)?.done) || b.at;
  const min = toDay(from);
  const max = toDay(now);
  const [day, setDay] = useState(() => toDay(s.done ?? now));
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const err = `bday-${id}-${s.key}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const at = fromDay(day);
    // Days written yyyy-mm-dd compare as text.
    if (!(at > 0) || day < min || day > max) {
      setBad(true);
      return ref.current?.focus();
    }
    markStep(id, s.key, true, at);
    onClose();
  };
  return (
    <form className="bstep__day" noValidate onSubmit={submit}>
      <span className="bstep__btns">
        <input
          ref={ref}
          type="date"
          className="bstep__date num"
          value={day}
          min={min}
          max={max}
          aria-label={t('by.dateL', { step: title })}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? err : undefined}
          onChange={(e) => {
            setDay(e.target.value);
            setBad(false);
          }}
        />
        <button type="submit" className="btn btn--line btn--sm">
          {t('by.dateOk')}
        </button>
        <button type="button" className="btn btn--text btn--sm" onClick={onClose}>
          {t('by.cancel')}
        </button>
      </span>
      {bad && (
        <p className="fielderr" id={err} role="alert">
          {t('by.dateBad', { from: f.day(from) })}
        </p>
      )}
    </form>
  );
}

/** The last step: resell the car once collected; once resold, its price, what it cost, and the real gain. */
function ResaleRow({ n, id, b }: { n: number; id: string; b: Buy }) {
  const { t, f, open } = useApp();
  const gain = gainOf(b);
  if (b.sold && gain !== null)
    return (
      <li className="bstep is-done is-resold">
        <span className="bstep__n num" aria-hidden="true">
          <Icon name="check" size={16} />
        </span>
        <div className="bstep__body">
          <p className="bstep__t num">{t('rs.soldAt', { aed: f.aed(b.sold.price) })}</p>
          <p className="bstep__d num">
            {t('rs.soldD', { day: f.day(b.sold.at), house: houseName(b.car.house, t), paid: f.aed(b.price + b.fees), costs: f.aed(b.sold.costs) })}
          </p>
        </div>
        <div className="bstep__end">
          <span className={cx('rsgain num', gain < 0 && 'is-neg')}>{gainText(gain, t, f)}</span>
          <button type="button" className="btn btn--text btn--sm" aria-label={t('rs.editT')} onClick={() => open({ kind: 'sold', car: id })}>
            {t('by.edit')}
          </button>
        </div>
      </li>
    );
  const ready = canResell(b);
  return (
    <li className={cx('bstep is-resale', ready ? 'is-free' : 'is-wait')}>
      <span className="bstep__n num" aria-hidden="true">
        {n}
      </span>
      <div className="bstep__body">
        <p className="bstep__t">{t('rs.step')}</p>
        <p className="bstep__d">{t('rs.stepD')}</p>
      </div>
      <div className="bstep__end">
        {ready ? (
          <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'sold', car: id })}>
            <Icon name="tag" size={16} />
            {t('rs.iSold')}
          </button>
        ) : (
          <span className="bstep__s num is-wait">{t('by.wait.collect')}</span>
        )}
      </div>
    </li>
  );
}
