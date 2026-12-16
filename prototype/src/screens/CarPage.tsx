import { CAR_BY_ID } from '../lib/data';
import { cx, isPaid, SAMPLE_LOT, useApp } from '../lib/app';
import { Icon, SpecsTag } from '../components/bits';
import { Locked } from '../components/lock';
import { Actions, ActionBar, Breakdown, CarBars, Details, Gallery, LiveBox, Verdict, WatchOuts } from './car/parts';
import { PriceHistory } from './car/History';

// Screen 4, the car analysis: photos on the left, verdict on the right, details below.
// Screen 5 is the same page for a visitor or a free account: the paid figures blur and the offers take the advice's place.

export function CarPage({ id }: { id: string }) {
  const car = CAR_BY_ID.get(id)!;
  const { t, f, canSee, account } = useApp();
  const locked = !canSee(id);
  const sample = id === SAMPLE_LOT && !isPaid(account.plan) && account.freeCar !== id;

  return (
    <Locked on={locked}>
      <main id="main" className={cx('car', locked && 'car--locked')}>
        <CarBars car={car} />

        <div className="wrap cgrid">
          <section className="cgal" aria-label={t('g.label')}>
            <Gallery car={car} />
          </section>

          <aside className="cside">
            <header className="ctitle">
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
            </header>
            {sample && (
              <p className="sample">
                <Icon name="check" size={16} />
                <span>
                  <b>{t('ex.badge')}</b> {t('ex.badgeD')}
                </span>
              </p>
            )}
            <LiveBox car={car} />
            <Verdict car={car} />
            <Actions car={car} />
          </aside>

          <div className="cmore">
            <WatchOuts car={car} />
            <Details car={car} />
            <Breakdown car={car} />
            <PriceHistory car={car} />
          </div>
        </div>

        <ActionBar car={car} />
      </main>
    </Locked>
  );
}
