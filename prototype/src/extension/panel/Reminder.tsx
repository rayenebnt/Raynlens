/// <reference types="chrome" />
import { useEffect, useState } from 'react';
import { Icon } from '../../components/bits';
import { useApp } from '../../lib/app';
import { EXTENSION_SERVER } from '../../lib/snapshot';
import { useNow } from '../../lib/time';
import { REMIND_OFF_KEY, SALES_KEY } from '../keep';
import { nextSale, salesOf, type HallSaleAhead } from '../remind';
import { showSample } from '../reminder';

// The reminder of the sales in the hall (remind.ts), at the foot of the panel: on or off, the next sale, and an example of
// its notification.

/** As the worker keeps it. `sales`: null until the server has listed them once. */
interface Kept {
  off: boolean;
  sales: HallSaleAhead[] | null;
}

function useKept(): Kept | null {
  const [kept, setKept] = useState<Kept | null>(null);
  useEffect(() => {
    const read = () =>
      void chrome.storage.local.get([REMIND_OFF_KEY, SALES_KEY]).then((k) => {
        setKept({ off: k[REMIND_OFF_KEY] === true, sales: SALES_KEY in k ? salesOf(k[SALES_KEY]) : null });
      });
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && (REMIND_OFF_KEY in changes || SALES_KEY in changes)) read();
    };
    read();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return kept;
}

export function Reminder() {
  const { t, f } = useApp();
  const now = useNow();
  const kept = useKept();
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
