// The light of a live sale (lib/car.ts Hall.green), as its live room shows it to everyone: green, the car can be bought, the highest
// bid wins; else the seller has yet to accept that bid. Under it, a small link says what the light is. The same on the site and in the
// extension's side panel.

import { useId, useState } from 'react';
import { cx, useApp } from '../lib/app';
import type { Expects } from '../lib/car';
import { houseShort, liveKey } from '../lib/house';
import type { House } from '../lib/snapshot';
import { Icon } from '../components/bits';

/** Beside the bid of the car on the block. Nothing when nobody saw the light. `at`: the bid as it turned green (AED). `last`: for
 *  a car back in a sale, the amount that was not enough the last time, or that turned the light green (expectsNow). */
export function HallLight({ house, green, at = null, last = null }: { house: House; green: boolean | null; at?: number | null; last?: Expects | null }) {
  const { t, f } = useApp();
  if (green === null && !last) return null;
  return (
    <div className="rlightx">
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
      <WhatLight house={house} />
    </div>
  );
}

/** The reader has it open: it stays so from one car to the next, and wherever else the light shows. */
let isOpen = false;

/** « C'est quoi, le feu vert ? »: what each of its two states means, and who lights it. */
function WhatLight({ house }: { house: House }) {
  const { t } = useApp();
  const [open, setOpen] = useState(isOpen);
  const id = useId();
  return (
    <div className="rwhat">
      <button
        type="button"
        className="rwhat__btn"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          isOpen = !open;
          setOpen(!open);
        }}
      >
        <Icon name="info" size={15} />
        {t('hb.what')}
      </button>
      <ul className="rwhat__d" id={id} hidden={!open}>
        <li className="is-green">
          <span className="rlight__dot" aria-hidden="true" />
          <span>
            <b>{t('hb.whatGreen')}</b> {t(liveKey(house, 'hb.whatGreenD'))}
          </span>
        </li>
        <li>
          <span className="rlight__dot" aria-hidden="true" />
          <span>
            <b>{t('hb.whatNot')}</b> {t(liveKey(house, 'hb.whatNotD'))}
          </span>
        </li>
        <li className="rwhat__who">{t(liveKey(house, 'hb.whatWho'), { house: houseShort(house, t) })}</li>
      </ul>
    </div>
  );
}
