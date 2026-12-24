// The hall's light (lib/car.ts Hall.green), as the live room shows it to everyone: green, the car can be bought, the highest bid
// wins; else the seller has yet to accept that bid. The same on the site and in the extension's side panel.

import { cx, useApp } from '../lib/app';

/** Beside the bid of the car on the block. Nothing when nobody saw the light. `at`: the bid as it turned green (AED). */
export function HallLight({ green, at = null }: { green: boolean | null; at?: number | null }) {
  const { t, f } = useApp();
  if (green === null) return null;
  return (
    <p className={cx('rlight num', green && 'is-green')} role="status">
      <span className="rlight__dot" aria-hidden="true" />
      <span>
        <b>{t(green ? 'hb.canBuy' : 'hb.notYet')}</b> {green ? (at !== null ? t('hb.canBuyAt', { aed: f.aed(at) }) : t('hb.canBuyD')) : t('hb.notYetD')}
      </span>
    </p>
  );
}
