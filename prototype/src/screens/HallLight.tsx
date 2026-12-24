// The hall's light (lib/car.ts Hall.green), as the live room shows it to everyone: green, the car can be bought, the highest bid
// wins; else the seller has yet to accept that bid. The same on the site and in the extension's side panel.

import { cx, useApp } from '../lib/app';
import type { Expects } from '../lib/car';

/** Beside the bid of the car on the block. Nothing when nobody saw the light. `at`: the bid as it turned green (AED). `last`: for
 *  a car back in a sale, the amount that was not enough the last time, or that turned the light green (expectsNow). */
export function HallLight({ green, at = null, last = null }: { green: boolean | null; at?: number | null; last?: Expects | null }) {
  const { t, f } = useApp();
  if (green === null && !last) return null;
  return (
    <p className={cx('rlight num', green && 'is-green')} role="status">
      {green !== null && <span className="rlight__dot" aria-hidden="true" />}
      <span>
        {green !== null && (
          <>
            <b>{t(green ? 'hb.canBuy' : 'hb.notYet')}</b> {green ? (at !== null ? t('hb.canBuyAt', { aed: f.aed(at) }) : t('hb.canBuyD')) : t('hb.notYetD')}
          </>
        )}
        {last && <span className="rlight__last">{t(last.is === 'green' ? 'ask.lastGreen' : 'ask.lastMore', { aed: f.aed(last.aed) })}</span>}
      </span>
    </p>
  );
}
