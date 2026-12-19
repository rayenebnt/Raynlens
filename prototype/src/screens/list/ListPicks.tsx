import { Fragment, useState } from 'react';
import { atOffer, byEarly, isEarly, isOpen, isSealed, isValued, type Band, type Car, type Later, type Valued } from '../../lib/data';
import { cx, isPaid, lotHref, PRICING_HREF, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { houseName, lotText, priceKey } from '../../lib/house';
import { BandIcon, BidAmount, CarTime, Countdown, HouseMark, Icon, ScoreBadge } from '../../components/bits';
import { CarPhoto } from '../../components/CarPhoto';
import { Hide, Locked, Tpl, useLocked } from '../../components/lock';
import { BANDS, CarMeta, CarRow, EmptyList, MobileControls, PriceAmount, QuickBar, RepAmount, TagList, type ListModel } from './model';

// Raynlens sorts the sale: the best deals, what closes within the hour (online lots: a car of a live sale does not close,
// it comes up during its sale), then every car by verdict. Sealed offers (Al Wataneya) have no price to score: their own
// group gives each car's max offer, the surest values first, and a sale of sealed offers alone opens on the offers to make.
// Scores are free for everyone; max bids and profits stay blurred until the car's analysis is open.

const HOUR = 3600_000;

export function ListPicks({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const open = m.shown.filter((c) => isOpen(c, now));
  const online = open.filter((c) => !c.hall);
  const valued = open.filter(isValued);
  // Without a likely hammer price yet, the best picks are the good deals whose bid has already climbed, then those
  // closest to their close: their bid is nearest the final price.
  const top = valued
    .filter((c) => c.band === 'good')
    .sort((a, b) => byEarly(a, b) || a.endsAt - b.endsAt || b.score - a.score)
    .slice(0, 3);
  const soon = valued
    .filter((c) => !c.hall && c.band !== 'risky' && c.endsAt - now <= HOUR)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 6);
  const next = online.reduce((min, c) => Math.min(min, c.endsAt), Infinity);
  const sealed = surest(m.shown.filter(isSealed));
  const offers = sealed.filter((c) => isOpen(c, now) && c.later.maxBid > 0).slice(0, 3);
  // Only sealed offers in view: no deal to score, nothing that closes on its own bid.
  const sealedOnly = m.shown.length > 0 && m.shown.every((c) => !!c.tender?.sealed);

  return (
    <div className="wrap lpicks">
      <QuickBar m={m} sort={false} bands={false} />
      <div className="ltags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />
      <Upsell />

      {!m.shown.length ? (
        <EmptyList m={m} />
      ) : (
        <>
          {sealedOnly ? (
            <section className="pk" aria-labelledby="pk-offers">
              <header className="pk__head">
                <h2 className="pk__t" id="pk-offers">
                  {t('t.pkTop')}
                </h2>
                <p className="pk__sub">{t('t.pkTopSub')}</p>
              </header>
              {offers.length ? (
                <ul className="picks">
                  {offers.map((c) => (
                    <OfferPick key={c.id} car={c} />
                  ))}
                </ul>
              ) : (
                <p className="pk__none">{t('pk.groupNone')}</p>
              )}
            </section>
          ) : (
            <>
              <section className="pk" aria-labelledby="pk-top">
                <header className="pk__head">
                  <h2 className="pk__t" id="pk-top">
                    {t('pk.top')}
                  </h2>
                  <p className="pk__sub">{t(`pk.topSub${wayOf(open)}`)}</p>
                </header>
                {top.length ? (
                  <ul className="picks">
                    {top.map((c) => (
                      <PickCard key={c.id} car={c} />
                    ))}
                  </ul>
                ) : (
                  <p className="pk__none">{t('pk.topNone')}</p>
                )}
              </section>

              <section className="pk" aria-labelledby="pk-soon">
                <header className="pk__head">
                  <h2 className="pk__t" id="pk-soon">
                    {t('pk.soon')}
                    {soon.length > 0 && <span className="sec__n num">{soon.length}</span>}
                  </h2>
                  <p className="pk__sub">{t('pk.soonSub')}</p>
                </header>
                {soon.length ? (
                  <ul className="soon">
                    {soon.map((c) => (
                      <SoonRow key={c.id} car={c} />
                    ))}
                  </ul>
                ) : (
                  <p className="pk__none">{Number.isFinite(next) ? t('pk.soonNone', { time: f.time(next) }) : t('pk.soonDone')}</p>
                )}
              </section>
            </>
          )}

          <section className="pk" aria-labelledby="pk-all">
            <header className="pk__head">
              <h2 className="pk__t" id="pk-all">
                {t('pk.all')}
              </h2>
            </header>
            {BANDS.filter((b) => !sealedOnly || b === 'none').map((b) => {
              const cars = m.shown.filter((c) => c.band === b && !isSealed(c));
              return (
                <Fragment key={b}>
                  {b === 'none' && sealed.length > 0 && <Group band="none" sealed cars={sealed} />}
                  {(!sealedOnly || cars.length > 0) && (
                    <Group band={b} cars={cars.sort((x, y) => byEarly(x, y) || (y.score ?? 0) - (x.score ?? 0) || x.endsAt - y.endsAt)} />
                  )}
                </Fragment>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

function PickCard({ car }: { car: Valued }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <PickBody car={car} />
    </Locked>
  );
}

function PickBody({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  return (
    <li className={cx('pick', locked && 'is-locked')}>
      <div className="pick__img">
        <CarPhoto car={car} />
        <HouseMark house={car.house} said={false} className="hs--over" />
      </div>
      <div className="pick__body">
        <div className="pick__head">
          <div className="pick__title">
            <h3 className="pick__name">
              <span className="sr">{houseName(car.house, t)}, </span>
              <a className="stretch" href={lotHref(car.id)}>
                {car.name}
              </a>
            </h3>
            <p className="pick__meta num">
              <CarMeta car={car} /> · {lotText(car, t)}
            </p>
          </div>
          <ScoreBadge car={car} />
        </div>
        <p className="pick__bid num">
          <Tpl text={t('pk.bidUpTo')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          {locked && <Icon name="lock" size={16} className="pick__lock" />}
        </p>
        {isEarly(car) ? (
          <p className="pick__profit is-early">{t(car.hall ? 'pk.earlyHall' : 'pk.early')}</p>
        ) : (
          <p className="pick__profit num">
            <Tpl
              text={t(car.hall ? 'pk.profitHall' : 'pk.profit')}
              parts={{ aed: <Hide>{f.aed(car.profit)}</Hide>, pct: <Hide>{f.pct(car.margin).replace(/^\+/, '')}</Hide> }}
            />
          </p>
        )}
        {car.repairs && (
          <p className="pick__rep num">
            {t(car.repairs.basis === 'typical' ? 'rep.typical' : 'fee.repairs')} <RepAmount car={car} />
          </p>
        )}
        <p className="pick__live num">
          <span>
            {car.hall ? t(priceKey(car)) : t('car.currentBid')} <PriceAmount car={car} />
          </span>
          <span className="pick__cd">
            <Icon name="clock" size={14} />
            <CarTime car={car} />
          </span>
        </p>
      </div>
    </li>
  );
}

type SealedCar = Car & { later: Later };
const CONF_RANK = { high: 3, medium: 2, low: 1 } as const;

/** Sealed offers, the surest values first, then the biggest profit if the max offer wins, then the soonest to close. */
function surest(cars: SealedCar[]): SealedCar[] {
  const profit = new Map(cars.map((c) => [c.id, atOffer(c).profit]));
  return cars.sort(
    (a, b) => CONF_RANK[b.later.conf] - CONF_RANK[a.later.conf] || (profit.get(b.id) ?? 0) - (profit.get(a.id) ?? 0) || a.endsAt - b.endsAt,
  );
}

/** A sealed offer worth making: the most to offer, and the profit if it wins. */
function OfferPick({ car }: { car: SealedCar }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <OfferPickBody car={car} />
    </Locked>
  );
}

function OfferPickBody({ car }: { car: SealedCar }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const v = atOffer(car);
  return (
    <li className={cx('pick', locked && 'is-locked')}>
      <div className="pick__img">
        <CarPhoto car={car} />
        <HouseMark house={car.house} said={false} className="hs--over" />
      </div>
      <div className="pick__body">
        <div className="pick__head">
          <div className="pick__title">
            <h3 className="pick__name">
              <span className="sr">{houseName(car.house, t)}, </span>
              <a className="stretch" href={lotHref(car.id)}>
                {car.name}
              </a>
            </h3>
            <p className="pick__meta num">
              <CarMeta car={car} /> · {lotText(car, t)}
            </p>
          </div>
          <ScoreBadge car={car} />
        </div>
        <p className="pick__bid num">
          <Tpl text={t('t.offerUpTo')} parts={{ aed: <Hide>{f.aed(v.maxBid)}</Hide> }} />
          {locked && <Icon name="lock" size={16} className="pick__lock" />}
        </p>
        <p className="pick__profit num">
          <Tpl
            text={t('t.pkProfit')}
            parts={{ aed: <Hide>{f.aed(v.profit)}</Hide>, pct: <Hide>{f.pct(v.margin).replace(/^\+/, '')}</Hide> }}
          />
        </p>
        {car.repairs && (
          <p className="pick__rep num">
            {t(car.repairs.basis === 'typical' ? 'rep.typical' : 'fee.repairs')} <RepAmount car={car} />
          </p>
        )}
        <p className="pick__live num">
          <span>
            {t('v.conf')} {t(`conf.${v.conf}`)}
          </span>
          <span className="pick__cd">
            <Icon name="clock" size={14} />
            <CarTime car={car} />
          </span>
        </p>
      </div>
    </li>
  );
}

function SoonRow({ car }: { car: Valued }) {
  const { t, canSee } = useApp();
  return (
    <li className="srow">
      <Countdown endsAt={car.endsAt} className="srow__cd" />
      <div className="srow__main">
        <h3 className="srow__name">
          <a className="stretch" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="srow__meta num">
          <CarMeta car={car} /> · {t('list.bids', { n: car.bids })} · <BidAmount car={car} as="span" />
          {car.repairs && (
            <span className="srow__rep">
              <span className="sr">{t('fee.repairs')}: </span>
              <Locked on={!canSee(car.id)}>
                <RepAmount car={car} />
              </Locked>
            </span>
          )}
        </p>
        <Locked on={!canSee(car.id)}>
          <RoomMeter car={car} />
        </Locked>
      </div>
      <ScoreBadge car={car} />
    </li>
  );
}

/** How the cars shown are sold, for the texts that name their price: online (current bid), in the hall (starting price), or both. */
const wayOf = (cars: Car[]): '' | 'Hall' | 'Both' =>
  cars.some((c) => c.hall) ? (cars.some((c) => !c.hall) ? 'Both' : 'Hall') : '';

/** What a group's band means, said for the cars in it. */
function groupText(band: Band, cars: Car[], t: ReturnType<typeof useApp>['t']): string {
  if (band === 'good') return t(`pk.g.good${wayOf(cars)}`);
  if (band === 'none' && cars.some((c) => c.none === 'no_price')) return t('pk.g.noneNoPrice');
  return t(`pk.g.${band}`);
}

const FIRST = 6;
/** More rows at a time: a group can hold a thousand cars. */
const MORE = 30;

/** The cars of one verdict; with `sealed`, the sealed offers, which have a max offer and no score. */
function Group({ band, cars, sealed = false }: { band: Band; cars: Car[]; sealed?: boolean }) {
  const { t } = useApp();
  const [open, setOpen] = useState(band !== 'risky');
  const [shown, setShown] = useState(FIRST);
  const rows = cars.slice(0, shown);
  const left = cars.length - rows.length;
  const id = sealed ? 'grp-sealed' : `grp-${band}`;
  return (
    <section className={cx('grp', `is-${band}`)} aria-labelledby={`${id}-h`}>
      <h3 className="grp__h" id={`${id}-h`}>
        <button type="button" className="grp__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className={cx('grp__icon', `is-${band}`)}>
            <BandIcon band={band} size={10} />
          </span>
          <span className="grp__t">{sealed ? t('band.sealed') : t(`stat.${band}`)}</span>
          <span className="sec__n num">{cars.length}</span>
          <span className="grp__d">{sealed ? t('t.pkSealed') : groupText(band, cars, t)}</span>
          <Icon name="down" size={18} className={cx('grp__chev', open && 'up')} />
        </button>
      </h3>
      <div id={id} hidden={!open}>
        {cars.length ? (
          <div className="results grp__list">
            <ul className="list">
              {rows.map((c) => (
                <LockedRow key={c.id} car={c} />
              ))}
            </ul>
          </div>
        ) : (
          <p className="pk__none">{t('pk.groupNone')}</p>
        )}
        {cars.length > FIRST && (
          <button
            type="button"
            className="btn btn--text btn--sm more"
            aria-expanded={!left}
            onClick={() => setShown(left ? shown + MORE : FIRST)}
          >
            {left ? t('b.more', { n: Math.min(MORE, left) }) : t('b.less')}
            <Icon name="down" size={16} className={cx(!left && 'up')} />
          </button>
        )}
      </div>
    </section>
  );
}

function LockedRow({ car }: { car: Car }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <CarRow car={car} />
    </Locked>
  );
}

/** How much of the max bid the current bid already uses. Locked: an empty bar and a hidden amount. */
export function RoomMeter({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const used = car.bid / Math.max(1, car.maxBid);
  const room = car.maxBid - car.bid;
  const tone = locked ? 'is-locked' : room < 0 ? 'is-over' : used >= 0.92 ? 'is-near' : '';
  return (
    <div className={cx('meter', tone)}>
      {locked ? (
        <div className="meter__bar" aria-hidden="true" />
      ) : (
        <div
          className="meter__bar"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(1, used) * 100)}
          aria-label={t('c.meter', { pct: f.pct(used).replace(/^\+/, '') })}
        >
          <i style={{ width: `${Math.min(1, used) * 100}%` }} />
        </div>
      )}
      <p className="meter__t num">
        {locked ? (
          <>
            <Icon name="lock" size={12} />
            <Tpl text={t('c.room')} parts={{ aed: <Hide>{f.aed(Math.abs(room) || car.step)}</Hide> }} />
          </>
        ) : room > 0 ? (
          t('c.room', { aed: f.aed(room) })
        ) : room === 0 ? (
          t('c.atMax')
        ) : (
          t('c.over', { aed: f.aed(-room) })
        )}
      </p>
    </div>
  );
}

/** For visitors and free accounts: what the scores show, and what the analysis adds. */
function Upsell() {
  const { t, account, open } = useApp();
  if (isPaid(account.plan)) return null;
  const visitor = account.plan === 'visitor';
  return (
    <aside className="upsell">
      <Icon name="lock" size={18} className="upsell__ic" />
      <p className="upsell__t">{t(visitor ? 'up.visitor' : 'up.free')}</p>
      {visitor ? (
        <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'signup' })}>
          {t('nav.signup')}
        </button>
      ) : (
        <a className="btn btn--line btn--sm" href={PRICING_HREF}>
          {t('acc.seePlans')}
        </a>
      )}
    </aside>
  );
}
