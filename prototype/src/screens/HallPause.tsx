// A pause of a sale in the hall (lib/hall-now.ts, pauseNow), as its live room announces it: for the prayer, or for another
// reason, and when the sale resumes. The same on the site and in the extension's side panel.

import { useApp } from '../lib/app';
import type { HallPause } from '../lib/halls';
import type { Fmt, T } from '../lib/i18n';
import { useNow } from '../lib/time';
import { Icon } from '../components/bits';

/** 12:30, 72:05: minutes and seconds. */
export const minutesOf = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** In a few words, in a list: paused, and until when. */
export const pauseShort = ({ until }: HallPause, now: number, t: T, f: Pick<Fmt, 'time'>): string =>
  until !== null && until > now ? t('hb.pausedAt', { time: f.time(until) }) : t('hb.paused');

/** When the sale resumes, in a sentence. */
export const resumeText = ({ until }: HallPause, now: number, t: T, f: Pick<Fmt, 'time'>): string =>
  until === null ? t('hb.resumeNo') : until > now ? t('hb.resumeAt', { time: f.time(until) }) : t('hb.resumeSoon');

/** The line that says it: why, then when the sale resumes. */
export function PauseNote({ pause }: { pause: HallPause }) {
  const { t, f } = useApp();
  const now = useNow();
  return (
    <p className="rbreak" role="status">
      <Icon name="pause" size={18} />
      <span>
        <b>{t(pause.prayer ? 'hb.pausePrayer' : 'hb.pauseOther')}</b> {resumeText(pause, now, t, f)}
      </span>
    </p>
  );
}

/** The countdown to it, in the live card: nothing without an end, nor past it. */
export function ResumeIn({ pause }: { pause: HallPause }) {
  const { t } = useApp();
  const now = useNow();
  const left = pause.until === null ? 0 : pause.until - now;
  if (left <= 0) return null;
  return (
    <div className="rnow__fig rnow__fig--end">
      <p className="lbl">{t('hb.resumeIn')}</p>
      <p className="rnow__cd num">
        <time dateTime={`PT${Math.floor(left / 1000)}S`}>{minutesOf(left)}</time>
      </p>
    </div>
  );
}
