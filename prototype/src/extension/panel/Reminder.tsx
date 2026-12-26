/// <reference types="chrome" />
import { useState } from 'react';
import { Icon } from '../../components/bits';
import { useApp } from '../../lib/app';
import { EXTENSION_SERVER } from '../../lib/snapshot';
import { useNow } from '../../lib/time';
import { REMIND_OFF_KEY, SALES_KEY } from '../keep';
import { nextSale, salesOf } from '../remind';
import { showSample } from '../reminder';
import { useKept } from './kept';

// The reminder of the sales in the hall (remind.ts), at the foot of the panel: on or off, the next sale, and an example of
// its notification.

const KEYS = [REMIND_OFF_KEY, SALES_KEY];
/** `sales`: null until the server has listed them once. */
const read = (kept: Record<string, unknown>) => ({ off: kept[REMIND_OFF_KEY] === true, sales: SALES_KEY in kept ? salesOf(kept[SALES_KEY]) : null });

export function Reminder() {
  const { t, f } = useApp();
  const now = useNow();
  const kept = useKept(KEYS, read);
  const [shown, setShown] = useState(false);
  if (!EXTENSION_SERVER || !kept) return null;
  const { off, sales } = kept;
  const next = sales && nextSale(sales, now);
  return (
    <section className="xp-rem">
      <label className="switch switch--row">
        <Icon name="bell" size={18} />
        <span className="switch__t">
          {t('rm.t')}
          <small>{t('rm.d')}</small>
        </span>
        <input type="checkbox" role="switch" checked={!off} onChange={() => void chrome.storage.local.set({ [REMIND_OFF_KEY]: !off })} />
      </label>
      {!off && (
        <p className="xp-rem__next">
          {sales && (
            <span>
              {next
                ? t('rm.next', { house: t(`h.${next.house}Short`), when: t('h.dayTime', { day: f.day(next.at), time: f.time(next.at) }) })
                : t('rm.none')}
            </span>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              setShown(true);
              void showSample(sales ?? []);
            }}
          >
            {t('rm.sample')}
          </button>
        </p>
      )}
      {!off && shown && (
        <p className="xp-rem__hint" role="status">
          {t('rm.hint')}
        </p>
      )}
    </section>
  );
}
