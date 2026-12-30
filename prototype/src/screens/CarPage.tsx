import { atMaxBid, CAR_BY_ID, hasAnalysis, isNoBid, isUsual, isValued } from '../lib/data';
import { cx, guideHref, isPaid, SAMPLE_LOT, useApp } from '../lib/app';
import { Icon } from '../components/bits';
import { Locked } from '../components/lock';
import { CarMeta } from './list/model';
import { houseShort, lotText } from '../lib/house';
import { Actions, ActionBar, Breakdown, CarBars, Costs, Details, HouseStrip, LiveBox, NoBidVerdict, NoValue, Photo, UsualVerdict, Verdict, WatchOuts } from './car/parts';
import { PastAuctions } from './car/past';
import { RecentSales } from './car/recent';
import { BuyBox } from './Bought';
import { CompareButton } from './Compare';

// Screen 4, the car analysis: the photo on the left; on the right the bid, then the verdict in words and its three figures
// (max bid, total cost, profit); under the photo the attention points, the recent sales, and folded, the vehicle's sheet
// and the detail of the calculation. Each thing is said once.
// Screen 5 is the same page for a visitor or a free account: the paid figures blur and the offers take the advice's place.
// A car without a resale value has nothing to unlock: its page gives the lot's facts, fees and deposit to everyone. Unless
// identical cars ended their auction lately: what they reached gives its max bid, which unlocks as a verdict does.
// A car with no price yet, an Al Wataneya vehicle with no bid or a car of Marhaba without a starting price, has none to
// judge: its verdict is the highest bid to make, and its costs are counted at that bid; it unlocks as a valued car does. When no bid
// would leave a margin, it is risky before any price.
// Once its sale is over (or under way in the hall), the page asks whether the person won it: « Mes achats » (Bought.tsx).
// « Comparer » puts the car beside two others at most (Compare.tsx).

export function CarPage({ id }: { id: string }) {
  const car = CAR_BY_ID.get(id)!;
  const { t, canSee, account } = useApp();
  const valued = isValued(car);
  const atMax = isNoBid(car) ? atMaxBid(car) : null;
  const judged = valued ? car : atMax?.band === 'risky' ? atMax : null;
  const locked = hasAnalysis(car) && !canSee(id);
  const sample = valued && id === SAMPLE_LOT && !isPaid(account.plan) && account.freeCar !== id;

  return (
    <Locked on={locked}>
      <main id="main" className={cx('car', locked && 'car--locked')}>
        <CarBars car={car} />

        <div className="wrap cgrid">
          <section className="cgal" aria-label={t('g.label')}>
            <Photo car={car} />
          </section>

          <aside className="cside">
            <header className="ctitle">
              <h1 id="page-title" tabIndex={-1}>
                {car.name}
              </h1>
              <p className="ctitle__meta num">
                <CarMeta car={car} />
                <span aria-hidden="true">·</span>
                <span>{lotText(car, t)}</span>
              </p>
              <HouseStrip car={car} />
              <p className="hguide">
                {t('gd.carFirst', { house: houseShort(car.house, t) })}{' '}
                <a className="link" href={guideHref(car.house)}>
                  {t('gd.firstCta')}
                </a>
              </p>
            </header>
            {sample && (
              <p className="sample">
                <Icon name="check" size={16} />
                <span>
                  <b>{t('ex.badge')}</b> {t('ex.badgeD')}
                </span>
              </p>
            )}
            <LiveBox car={car} join />
            <BuyBox car={car} />
            {judged ? <Verdict car={judged} /> : atMax ? <NoBidVerdict car={atMax} /> : isUsual(car) ? <UsualVerdict car={car} /> : <NoValue car={car} />}
            <Actions car={car} />
            <CompareButton car={car} className="cmpbtn" />
          </aside>

          <div className="cmore">
            <WatchOuts car={car} />
            <PastAuctions car={car} />
            <RecentSales car={car} />
            <Details car={car} />
            {valued ? <Breakdown car={car} /> : atMax ? <Breakdown car={atMax} /> : <Costs car={car} />}
          </div>
        </div>

        <ActionBar car={car} />
      </main>
    </Locked>
  );
}
