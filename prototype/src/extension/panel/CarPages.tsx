/// <reference types="chrome" />
import { useApp } from '../../lib/app';
import { useNow } from '../../lib/time';
import { countOf, keptOf, NOT_READING, PACE_MS, restOf, resumed, type Reading } from '../carpages';
import { PAGES_KEY, READING_KEY, VISITS_KEY } from '../keep';
import type { Message } from '../messages';
import { visitsOf } from '../opening';
import { about } from './Gather';
import { useKept } from './kept';

// The pages of Al Qaryah's cars, which open one after the other once its switch is on (../carpager.ts), under the switches of « Développeur »
// (Opening.tsx): how many were read and how many are left, and the way to stop; or why none opens now, and the way to go on.

const KEYS = [PAGES_KEY, VISITS_KEY];
const readKept = (kept: Record<string, unknown>) => ({ k: keptOf(kept[PAGES_KEY], Date.now()), refused: visitsOf(kept[VISITS_KEY], Date.now()).refused.aq });
const SESSION = [READING_KEY];
const readReading = (kept: Record<string, unknown>): Reading => ({ ...NOT_READING, ...(kept[READING_KEY] as Reading | undefined) });
/** Where it stands is the worker's to write. */
const tell = (on: boolean) => void chrome.runtime.sendMessage({ type: 'rl:pages', on } satisfies Message).catch(() => {});

export function CarPages() {
  const { t, f } = useApp();
  const now = useNow();
  const kept = useKept(KEYS, readKept);
  const reading = useKept(SESSION, readReading, 'session');
  if (!kept || !reading) return null;
  const rest = restOf(kept.k, kept.refused, now);
  const { read, left } = countOf(reading, kept.k, now);
  if (!rest && !reading.unread) return null;
  const button = (on: boolean) => (
    <button type="button" className="link" onClick={() => tell(on)}>
      {t(on ? 'ga.again' : 'ga.stop')}
    </button>
  );
  return (
    <div role="status">
      {rest ? (
        <>
          <p>{t(rest.why === 'refused' ? 'dv.pgRefused' : rest.why === 'late' ? 'dv.pgLate' : 'dv.pgStopped', { time: f.time(rest.until) })}</p>
          {resumed({ ...kept.k, rest }).rest === null && button(true)}
        </>
      ) : left ? (
        <>
          <p className="num">{t('dv.pg', { read, left, n: about(Math.ceil((left * PACE_MS) / 60_000)) })}</p>
          {button(false)}
        </>
      ) : (
        <p>{t('dv.pgAll')}</p>
      )}
    </div>
  );
}
