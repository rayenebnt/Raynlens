/// <reference types="chrome" />
// « Mes achats » in the side panel: the cars won, each with its next step and its deadline, as on the site
// (screens/Bought.tsx). Above them, the cars the reader looked at on the houses' sites, or starred, whose sale is now past:
// one won is noted in a click, even once its page is gone (Emirates Auction takes a lot's page down when it closes). The
// panel keeps all this as the site does, in its own storage: until accounts are real, the site's « Mes achats » and the
// extension's are kept apart. Nothing leaves the browser.

import { useEffect, useState, type ReactNode } from 'react';
import { cx, load, save, useApp } from '../../lib/app';
import { CAR_BY_ID, type Car } from '../../lib/data';
import { remindersOf } from '../../lib/buys';
import { lotText } from '../../lib/house';
import { useEvery } from '../../lib/time';
import { HouseMark, Icon } from '../../components/bits';
import { BoughtList, canWin, wonDialog } from '../../screens/Bought';
import { parseSeen, readSeen, SEEN_KEY, type Seen } from '../seen';

/** The cars the reader said they did not win: no longer asked about. In the panel's storage, the last sixty. */
const NOT_WON_KEY = 'raynlens.notWon';
const NOT_WON_MAX = 60;
/** A car is asked about for two weeks after its sale; at most five at once, the latest sales first. */
const ASK_MS = 14 * 86_400_000;
const ASK_MAX = 5;

const readNotWon = (): string[] => {
  const saved = load<unknown>(NOT_WON_KEY, []);
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(-NOT_WON_MAX) : [];
};

/** The lots looked at on the houses' sites (the content script notes them, seen.ts), kept current. */
function useSeen(): Seen {
  const [seen, setSeen] = useState<Seen>({});
  useEffect(() => {
    let on = true;
    void readSeen().then((s) => on && setSeen(s));
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && SEEN_KEY in changes) setSeen(parseSeen(changes[SEEN_KEY].newValue, Date.now()));
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      on = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);
  return seen;
}

/** When a car can have been won from: its lot or its offers close, its live sale starts (as canWin). */
const endOf = (c: Car) => (c.hall ? c.hall.at : c.endsAt);

/** In the panel's head, for an account: the way to « Mes achats », with how many deadlines are near or past. */
export function BuysButton({ on, onClick }: { on: boolean; onClick(): void }) {
  const { t, account, buys } = useApp();
  const now = useEvery(60_000);
  if (account.plan === 'visitor') return null;
  const due = remindersOf(buys, now).length;
  const label = t('by.title');
  return (
    <button
      type="button"
      className={cx('xp-buys', on && 'is-on')}
      aria-pressed={on}
      aria-label={due ? t('by.navDue', { label, n: due }) : undefined}
      onClick={onClick}
    >
      <Icon name="trophy" size={16} />
      <span className="xp-buys__l">{label}</span>
      {due > 0 && (
        <span className="navbadge is-due num" aria-hidden="true">
          {due}
        </span>
      )}
    </button>
  );
}

/** Above a view the reader opened: the way back to the one before. */
export function BackLink({ onBack, children }: { onBack(): void; children: ReactNode }) {
  return (
    <button type="button" className="xb-back" onClick={onBack}>
      <Icon name="left" size={16} className="xs-flip" />
      {children}
    </button>
  );
}

export function BoughtView({ onBack }: { onBack(): void }) {
  const { t } = useApp();
  return (
    <section className="xb" aria-labelledby="page-title">
      <BackLink onBack={onBack}>{t('xb.back')}</BackLink>
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {t('by.title')}
      </h1>
      <Ended />
      <BoughtList photos={false} />
    </section>
  );
}

/** The cars looked at or starred whose sale is past, not noted won nor set aside: « I won it », or « No ». */
function Ended() {
  const { t, f, account, buys, watched, open } = useApp();
  const now = useEvery(60_000);
  const seen = useSeen();
  const [notWon, setNotWon] = useState(readNotWon);
  if (account.plan === 'visitor') return null;
  const ids = new Set([...Object.keys(seen), ...watched]);
  const cars = [...ids]
    .flatMap((id) => {
      const c = CAR_BY_ID.get(id);
      return c && !buys[id] && !notWon.includes(id) && canWin(c, now) && now - endOf(c) < ASK_MS ? [c] : [];
    })
    .sort((a, b) => endOf(b) - endOf(a))
    .slice(0, ASK_MAX);
  if (!cars.length) return null;
  const setAside = (id: string) => {
    const next = [...notWon.filter((x) => x !== id), id].slice(-NOT_WON_MAX);
    setNotWon(next);
    save(NOT_WON_KEY, next);
  };
  const ended = (c: Car) =>
    c.hall
      ? t('xb.end.mh', { day: f.day(c.hall.at) })
      : t(c.house === 'aw' ? 'xb.end.aw' : 'xb.end.ea', { day: f.day(c.endsAt), time: f.time(c.endsAt) });
  return (
    <section className="xb-ended" aria-labelledby="xb-ended-t">
      <h2 className="xs-h" id="xb-ended-t">
        {t('xb.endedT')}
      </h2>
      <p className="xp-sub">{t('xb.endedD')}</p>
      <ul className="xb-rows">
        {cars.map((c) => (
          <li key={c.id} className="xb-row">
            <div className="xb-row__main">
              <p className="xb-row__name">
                <HouseMark house={c.house} />
                <b>{c.name}</b>
              </p>
              <p className="xb-row__meta num">
                {lotText(c, t)} · {ended(c)}
              </p>
            </div>
            <div className="xb-row__acts">
              <button type="button" className="btn btn--line btn--sm" onClick={() => open(wonDialog(c.id, false))}>
                <Icon name="trophy" size={16} />
                {t('by.iWon')}
              </button>
              <button type="button" className="btn btn--text btn--sm" aria-label={t('xb.noL', { name: c.name })} onClick={() => setAside(c.id)}>
                {t('xb.no')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
