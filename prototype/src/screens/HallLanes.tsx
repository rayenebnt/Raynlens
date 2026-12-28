import { cx, useApp } from '../lib/app';
import { atMaxBid, isNoBid, type Car } from '../lib/data';
import { BandIcon, VerdictTag } from '../components/bits';
import { Locked } from '../components/lock';

// The lanes of a sale that sells on several at the same time, as Al Qaryah and Copart do (lib/hall-now.ts): a small card each,
// with the number on its block, the car, its bid and its verdict, so that all of them are in sight at once; a tap shows that lane's
// own card under them. Two stand side by side; more than two, on one line where there is room, else one under another, in two lines
// each. On the site where the screen has no room for the boards themselves side by side (HallRun.tsx), and in the extension's side
// panel (extension/panel/SaleView.tsx).

export interface LanePick {
  lane: string;
  /** The run number on its block; null when nobody has followed it. */
  run: number | null;
  /** That car, at the amount bid; null when Raynlens does not have it: then its year and name, when they are known. */
  car: Car | null;
  name: string | null;
  /** AED; null when no bid was seen. */
  amount: number | null;
  /** The reader's plan does not show its figures. */
  locked: boolean;
  /** It sells now, or the hall takes a break; or nobody follows it any more: the last car seen; or its sale has not started. */
  state: 'now' | 'paused' | 'last' | 'soon';
}

/** Too many lanes for a board each side by side. */
export const isMany = (lanes: readonly unknown[]) => lanes.length > 2;

export function LanePicks({ lanes, on, onPick }: { lanes: LanePick[]; on: string; onPick(lane: string): void }) {
  const { t, f } = useApp();
  return (
    <div className={cx('rpicks', isMany(lanes) && 'is-many')} role="group" aria-label={t('hb.lanes')}>
      {lanes.map(({ lane, run, car, name, amount, locked, state }) => {
        const said = lane.toUpperCase();
        return (
          <Locked key={lane} on={locked}>
            <button type="button" className={cx('rpick', `is-${state}`, lane === on && 'is-on')} aria-pressed={lane === on} onClick={() => onPick(lane)}>
              <span className="rpick__k num">
                <span className="rnow__dot" aria-hidden="true" />
                {run !== null ? t('hb.laneRun', { lane: said, n: run }) : t('hb.lane', { lane: said })}
              </span>
              <b className="rpick__name">{run === null ? t('hb.laneOff') : (car?.title ?? name ?? t('hb.car', { n: run }))}</b>
              {run !== null && (
                <span className="rpick__bid num">{state === 'paused' ? t('hb.paused') : state === 'last' ? t('hb.lost') : amount !== null ? f.aed(amount) : t(state === 'soon' ? 'x.sFirst' : 'hb.now')}</span>
              )}
              {car && <VerdictTag car={isNoBid(car) ? atMaxBid(car) : car} max={false} />}
              {!car && run !== null && (
                <span className="vt is-none">
                  <span className="vt__w">
                    <BandIcon band="none" />
                    {t('band.none')}
                  </span>
                </span>
              )}
            </button>
          </Locked>
        );
      })}
    </div>
  );
}
