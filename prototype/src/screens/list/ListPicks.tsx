import { Fragment, useState } from 'react';
import { atOffer, byEarly, isOpen, isSealed, isValued, type Band, type Car, type Later } from '../../lib/data';
import { cx, isPaid, PRICING_HREF, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { BandIcon, Icon } from '../../components/bits';
import { BANDS, EmptyList, MobileControls, QuickBar, TagList, type ListModel } from './model';
import { LockedRow, SaleOrder } from './SaleOrder';
import { MineLine } from './Mine';

// The cars of a sale, in the order of the sale (SaleOrder.tsx), each with its verdict. Every car of every house: what
// closes within the hour (online lots: a car of a live sale does not close, it comes up during its sale), when there is
// any, then every car by verdict, each in the same row. Sealed offers (Al Wataneya) have no price to judge: their own
// group gives each car's max offer, the surest values first. Verdicts are free for everyone; max bids stay blurred until
// the car's analysis is open.

const HOUR = 3600_000;

export function ListPicks({ m }: { m: ListModel }) {
  const { t } = useApp();
  const now = useEvery(15_000);
  const soon = m.shown
    .filter((c) => isOpen(c, now) && isValued(c) && !c.hall && c.band !== 'risky' && c.endsAt - now <= HOUR)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 6);
  const sealed = surest(m.shown.filter(isSealed), now);
  // Within a verdict, the cars still on sale first: a car whose sale is over stays listed a while, after them.
  const over = (c: Car) => (isOpen(c, now) ? 0 : 1);
  // Only sealed offers in view: no deal to judge, only the offers group.
  const sealedOnly = m.shown.length > 0 && m.shown.every((c) => !!c.tender?.sealed);

  return (
    <div className="wrap lpicks">
      <MineLine m={m} />
      <QuickBar m={m} sort={false} bands={false} />
      <div className="ltags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />
      <Upsell />

      {!m.shown.length ? (
        <EmptyList m={m} />
      ) : m.sale ? (
        <SaleOrder m={m} />
      ) : (
        <>
          {soon.length > 0 && (
            <section className="pk" aria-labelledby="pk-soon">
              <header className="pk__head">
                <h2 className="pk__t" id="pk-soon">
                  {t('pk.soon')}
                  <span className="sec__n num">{soon.length}</span>
                </h2>
                <p className="pk__sub">{t('pk.soonSub')}</p>
              </header>
              <div className="results">
                <ul className="list list--whole">
                  {soon.map((c) => (
                    <LockedRow key={c.id} car={c} />
                  ))}
                </ul>
              </div>
            </section>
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
                    <Group
                      band={b}
                      cars={cars.sort((x, y) => over(x) - over(y) || byEarly(x, y) || (y.score ?? 0) - (x.score ?? 0) || x.endsAt - y.endsAt)}
                    />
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

type SealedCar = Car & { later: Later };
const CONF_RANK = { high: 3, medium: 2, low: 1 } as const;

/** Sealed offers, those still open first, the surest values first, then the biggest profit if the max offer wins, then
 *  the soonest to close. */
function surest(cars: SealedCar[], now: number): SealedCar[] {
  const profit = new Map(cars.map((c) => [c.id, atOffer(c).profit]));
  const over = (c: Car) => (isOpen(c, now) ? 0 : 1);
  return cars.sort(
    (a, b) =>
      over(a) - over(b) ||
      CONF_RANK[b.later.conf] - CONF_RANK[a.later.conf] ||
      (profit.get(b.id) ?? 0) - (profit.get(a.id) ?? 0) ||
      a.endsAt - b.endsAt,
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

/** For visitors and free accounts: what the verdicts show, and what the analysis adds. */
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
