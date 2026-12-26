/// <reference types="chrome" />
import { useState } from 'react';
import { Icon } from '../../components/bits';
import { isPro, useApp } from '../../lib/app';
import { CAR_BY_ID, isOpen } from '../../lib/data';
import { EXTENSION_SERVER } from '../../lib/snapshot';
import { useNow } from '../../lib/time';
import { hallCars, PASS_OFF_KEY, SITE_WATCHED_KEY, WATCHED_KEY } from '../keep';
import { showPassSample } from '../passer';
import { useKept } from './kept';

// The alert of the cars followed about to come up in the hall (passing.ts), at the foot of the panel: on or off, how many cars it
// watches for, those followed on the Raynlens site included, and an example of its notification.

const KEYS = [PASS_OFF_KEY, WATCHED_KEY, SITE_WATCHED_KEY];
const read = (kept: Record<string, unknown>) => ({
  off: kept[PASS_OFF_KEY] === true,
  cars: new Set([...hallCars(kept[WATCHED_KEY]), ...hallCars(kept[SITE_WATCHED_KEY])]),
});

export function Passing() {
  const { t, account } = useApp();
  const now = useNow();
  const kept = useKept(KEYS, read);
  const [shown, setShown] = useState(false);
  if (!EXTENSION_SERVER || !kept) return null;
  const pro = isPro(account.plan);
  const n = [...kept.cars].filter((id) => {
    const car = CAR_BY_ID.get(id);
    return car && isOpen(car, now);
  }).length;
  return (
    <section className="xp-rem">
      <label className="switch switch--row">
        <Icon name="star" size={18} />
        <span className="switch__t">
          {t('ps.t')}
          <small>{t(pro ? 'ps.d' : 'ps.plan')}</small>
        </span>
        <input type="checkbox" role="switch" checked={pro && !kept.off} disabled={!pro} onChange={() => void chrome.storage.local.set({ [PASS_OFF_KEY]: !kept.off })} />
      </label>
      {pro && !kept.off && (
        <p className="xp-rem__next">
          <span>{n ? t('ps.count', { n }) : t('ps.none')}</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              setShown(true);
              void showPassSample();
            }}
          >
            {t('rm.sample')}
          </button>
        </p>
      )}
      {pro && !kept.off && shown && (
        <p className="xp-rem__hint" role="status">
          {t('rm.hint')}
        </p>
      )}
    </section>
  );
}
