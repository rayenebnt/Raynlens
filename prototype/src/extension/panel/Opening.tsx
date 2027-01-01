/// <reference types="chrome" />
import { Fragment } from 'react';
import { useApp } from '../../lib/app';
import { useNow } from '../../lib/time';
import { AUTO_KEY, OPENED_KEY, SALES_KEY } from '../keep';
import type { Message } from '../messages';
import { seeSale } from '../opener';
import { autoOf, houseOf, isAuto, NOTHING_OPENED, noteOfWrong, toOpen, waiting, type Opened } from '../opening';
import { LIVE_HOUSES, salesIn } from '../remind';
import { CarPages } from './CarPages';
import { useKept } from './kept';

// The live rooms that open by themselves (../opener.ts), in « Développeur » (Developer.tsx): on or off, house by house; then what is
// wrong with one, those open before their sale has begun, and the next to open.

const KEYS = [AUTO_KEY, SALES_KEY];
const read = (kept: Record<string, unknown>) => ({ auto: autoOf(kept[AUTO_KEY]), sales: salesIn(kept[SALES_KEY], LIVE_HOUSES) });
const OPENED = [OPENED_KEY];
const readOpened = (kept: Record<string, unknown>): Opened => ({ ...NOTHING_OPENED, ...(kept[OPENED_KEY] as Opened | undefined) });
/** What was opened is the worker's to write. */
const reopen = (sale: string) => void chrome.runtime.sendMessage({ type: 'rl:reopen', sale } satisfies Message).catch(() => {});

export function Opening() {
  const { t, f, lang } = useApp();
  const now = useNow();
  const kept = useKept(KEYS, read);
  const opened = useKept(OPENED, readOpened, 'session');
  if (!kept || !opened) return null;
  const { auto, sales } = kept;
  const next = toOpen(auto, sales, now);
  const idle = waiting(opened).flatMap((r) => (auto[r.house] ? [t(`h.${r.house}Short`)] : []));
  return (
    <section className="xp-dev__sec" aria-labelledby="xp-dev-auto">
      <h2 className="xp-way__t" id="xp-dev-auto">
        {t('dv.auto')}
      </h2>
      <p>{t('dv.autoD')}</p>
      {LIVE_HOUSES.map((house) => (
        <label key={house} className="switch switch--row">
          <span className="switch__t">
            {t(`h.${house}Short`)}
            {house === 'aq' && <small>{t('dv.autoAq')}</small>}
            {house === 'gc' && <small>{t('dv.autoGc')}</small>}
            {house === 'cp' && <small>{t('dv.autoCp')}</small>}
          </span>
          <input type="checkbox" role="switch" checked={auto[house]} onChange={() => void chrome.storage.local.set({ [AUTO_KEY]: { ...auto, [house]: !auto[house] } })} />
        </label>
      ))}
      {auto.aq && <CarPages />}
      {isAuto(auto) && (
        <>
          <p>{t('dv.autoOn')}</p>
          <div role="status">
            {Object.entries(opened.wrong).map(([sale, why]) => {
              const { title, message, button } = noteOfWrong({ house: houseOf(sale), why }, lang);
              return (
                <Fragment key={sale}>
                  <p>
                    <b>{title}.</b> {message}
                  </p>
                  <button type="button" className="link" onClick={() => (why === 'closed' ? reopen(sale) : void seeSale(sale))}>
                    {button}
                  </button>
                </Fragment>
              );
            })}
            {idle.length > 0 && <p>{t('dv.autoWait', { rooms: [...new Set(idle)].join(t('ch.sep')) })}</p>}
            {next ? (
              <p>{t('rm.next', { house: t(`h.${next.house}Short`), when: t('h.dayTime', { day: f.day(next.at), time: f.time(next.at) }) })}</p>
            ) : (
              !opened.tabs.length && !Object.keys(opened.wrong).length && <p>{t('dv.autoNone')}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
