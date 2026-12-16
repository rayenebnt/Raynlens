import type { V } from '../lib/app';
import { CAR_BY_ID } from '../lib/data';
import { useApp } from '../lib/app';
import { SpecsTag } from '../components/bits';
import { Actions, ActionBar, Breakdown, CarBars, Details, Gallery, LiveBox, Verdict, WatchOuts } from './car/parts';
import { CarDecision } from './car/CarDecision';
import { CarSim } from './car/CarSim';
import { CarReport } from './car/CarReport';

export function CarPage({ id, v }: { id: string; v: V }) {
  const car = CAR_BY_ID.get(id)!;
  if (v === 'b') return <CarDecision car={car} />;
  if (v === 'c') return <CarSim car={car} />;
  if (v === 'd') return <CarReport car={car} />;
  return <Balanced id={id} />;
}

// ---------------------------------------------------------------- A · photos on the left, verdict on the right

function Balanced({ id }: { id: string }) {
  const car = CAR_BY_ID.get(id)!;
  const { t, f } = useApp();

  return (
    <main id="main" className="car">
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
          <LiveBox car={car} />
          <Verdict car={car} />
          <Actions car={car} />
        </aside>

        <div className="cmore">
          <WatchOuts car={car} />
          <Details car={car} />
          <Breakdown car={car} />
        </div>
      </div>

      <ActionBar car={car} />
    </main>
  );
}
