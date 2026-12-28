import { Fragment, useState } from 'react';
import { atMaxBid, bidUnread, byEarly, isNoBid, isPastUsual, isUsual, isValued, openUntil, type Band, type Car, type Later } from '../../lib/data';
import { cx, isPaid, PRICING_HREF, useApp } from '../../lib/app';
import { inHall } from '../../lib/house';
import { useEvery } from '../../lib/time';
import { BandIcon, Icon } from '../../components/bits';
import { BANDS, EmptyList, KmNote, MobileControls, QuickBar, TagList, type ListModel } from './model';
import { LockedRow, Over, SaleOrder } from './SaleOrder';
import { MineLine } from './Mine';

// The cars of a sale, in the order of the sale (SaleOrder.tsx), each with its verdict. Every car of every house: what
// closes within the hour (online lots: a car of a live sale does not close, it comes up during its sale), when there is
// any, then every car still on sale by verdict, each in the same row; last, folded, those whose sale is over. The cars with
// no price yet (lib/car.ts isNoBid) have none to judge: their own group gives each car's max bid, the surest values first. So
// does the group of the cars whose max bid comes from other auctions (lib/car.ts Usual), their profit unknown. Verdicts are
// free for everyone; max bids stay blurred until the car's analysis is open.

const HOUR = 3600_000;

export function ListPicks({ m }: { m: ListModel }) {
  const { t } = useApp();
  const now = useEvery(15_000);
  const soon = m.open
    .filter((c) => !c.hall && (isValued(c) ? c.band !== 'risky' : isUsual(c) && !isPastUsual(c)) && c.endsAt - now <= HOUR)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 6);
  const noBid = surest(m.open.filter(isNoBid));
  const usual = m.open.filter(isUsual).sort((a, b) => Number(isPastUsual(a)) - Number(isPastUsual(b)) || a.endsAt - b.endsAt);
  // No verdict in view, only max bids: no deal to judge, only their groups and the cars without value.
  const noneOnly = noBid.length + usual.length > 0 && m.open.every((c) => c.band === 'none');

  return (
    <div className="wrap lpicks">
      <MineLine m={m} />
      <QuickBar m={m} sort={false} bands={false} />
      <div className="ltags d-only">
        <TagList m={m} />
      </div>
      <MobileControls m={m} sort={false} />
      <KmNote m={m} />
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
            {!m.open.length && <p className="pk__none">{t('list.openNone')}</p>}
            {BANDS.filter((b) => m.open.length > 0 && (!noneOnly || b === 'none')).map((b) => {
              const cars = m.open.filter((c) => c.band === b && !isNoBid(c) && !isUsual(c));
              return (
                <Fragment key={b}>
                  {b === 'none' && noBid.length > 0 && <Group band="none" of="nobid" cars={noBid} />}
                  {b === 'none' && usual.length > 0 && <Group band="none" of="usual" cars={usual} />}
                  {(!noneOnly || cars.length > 0) && (
                    <Group
                      band={b}
                      cars={cars.sort((x, y) => byEarly(x, y) || (y.score ?? 0) - (x.score ?? 0) || x.endsAt - y.endsAt)}
                    />
                  )}
                </Fragment>
              );
            })}
            {m.over.length > 0 && (
              <Over cars={m.over.sort((a, b) => openUntil(b) - openUntil(a))} title={t('so.over')} house start={!m.open.length} key={m.open.length ? 'over' : 'only'} />
            )}
          </section>
        </>
      )}
    </div>
  );
}

type NoBidCar = Car & { later: Later };
const CONF_RANK = { high: 3, medium: 2, low: 1 } as const;

/** Cars with no price yet, the surest values first, then the biggest profit if won at the max bid, then the soonest to close. */
function surest(cars: NoBidCar[]): NoBidCar[] {
  const profit = new Map(cars.map((c) => [c.id, atMaxBid(c).profit]));
  return cars.sort(
    (a, b) =>
      CONF_RANK[b.later.conf] - CONF_RANK[a.later.conf] ||
      (profit.get(b.id) ?? 0) - (profit.get(a.id) ?? 0) ||
      a.endsAt - b.endsAt,
  );
}

/** How the cars shown are sold, for the texts that name their price: online (current bid), in the hall (starting price), or both; in
 *  a live sale held online (its pre-bid). */
const wayOf = (cars: Car[]): '' | 'Hall' | 'Both' | 'Online' =>
  cars.some((c) => inHall(c.house)) ? (cars.every((c) => inHall(c.house)) ? 'Hall' : 'Both') : cars.length && cars.every((c) => c.hall) ? 'Online' : '';

/** What a group's band means, said for the cars in it. */
function groupText(band: Band, cars: Car[], t: ReturnType<typeof useApp>['t']): string {
  if (band === 'good') return t(`pk.g.good${wayOf(cars)}`);
  return t(`pk.g.${band}`);
}

const FIRST = 6;
/** More rows at a time: a group can hold a thousand cars. */
const MORE = 30;

/** The cars of one verdict; with `of`, cars that have a max bid and no verdict: with no price yet, or their profit unknown. */
function Group({ band, cars, of }: { band: Band; cars: Car[]; of?: 'nobid' | 'usual' }) {
  const { t } = useApp();
  const [open, setOpen] = useState(band !== 'risky');
  const [shown, setShown] = useState(FIRST);
  const rows = cars.slice(0, shown);
  const left = cars.length - rows.length;
  const id = `grp-${of ?? band}`;
  // Some of them with a bid not read yet: the group says only that no bid is known. Without one, « no price yet » is true of
  // Marhaba's cars and of Al Wataneya's alike.
  const waits = cars.some(bidUnread)
    ? (['t.noKnown', 't.pkNoKnown'] as const)
    : cars.some((c) => c.hall)
      ? (['band.noPrice', 'h.pkNoPrice'] as const)
      : (['band.noBid', 't.pkNoBid'] as const);
  const [title, text] =
    of === 'usual' ? [t('us.band'), t('us.grp')] : of === 'nobid' ? [t(waits[0]), t(waits[1])] : [t(`stat.${band}`), groupText(band, cars, t)];
  return (
    <section className={cx('grp', `is-${band}`)} aria-labelledby={`${id}-h`}>
      <h3 className="grp__h" id={`${id}-h`}>
        <button type="button" className="grp__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className={cx('grp__icon', `is-${band}`)}>
            <BandIcon band={band} size={10} />
          </span>
          <span className="grp__t">{title}</span>
          <span className="sec__n num">{cars.length}</span>
          <span className="grp__d">{text}</span>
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
