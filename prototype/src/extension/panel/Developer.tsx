/// <reference types="chrome" />
// « Développeur », the last line of the panel: what feeds the Raynlens site for everyone, for its team alone (../dev.ts). It opens on
// the field for the team's code; with it, on the live rooms this browser sends the site and those that open by themselves (Opening.tsx),
// the ads of dubizzle and YallaMotor, and the way to the calendars it reads (../calendars.ts). Closed again, or once the server no longer takes the code,
// nothing more is sent.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/bits';
import { useApp } from '../../lib/app';
import { houseName } from '../../lib/house';
import { EXTENSION_SERVER } from '../../lib/snapshot';
import { useEvery } from '../../lib/time';
import { AQ_CALENDAR } from '../aq';
import { CP_CALENDAR } from '../cp';
import { askDevAgain, closeDev, openDev, type DevSaid } from '../dev';
import { HALLS_OFF_KEY, ROOMS_KEY } from '../keep';
import { roomsNow } from '../notes';
import { AdsLinks } from './AdsView';
import { useDev, useKept } from './kept';
import { Opening } from './Opening';
import type { Here } from './usePage';

/** `inAds`: the page beside the panel is one of the two sites', whose view has all of the ads already (AdsView.tsx). */
export function Developer({ here, inAds, open, onOpen }: { here: Here; inAds: boolean; open: boolean; onOpen(open: boolean): void }) {
  const { t } = useApp();
  const dev = useDev();
  const title = useRef<HTMLElement>(null);
  // The code may have been changed since the panel was last open.
  useEffect(() => void askDevAgain().catch(() => {}), []);
  const gone = !!dev?.gone && !dev.code;
  useEffect(() => {
    if (gone) onOpen(true);
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!EXTENSION_SERVER || !dev) return null;
  return (
    <details className="xp-dev" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary ref={title}>
        {!dev.code && <Icon name="lock" size={14} />}
        {t('dv.t')}
        <Icon name="down" size={16} />
      </summary>
      {open &&
        (dev.code ? (
          <Tools
            here={here}
            inAds={inAds}
            onLeave={() => {
              onOpen(false);
              title.current?.focus();
              void closeDev();
            }}
          />
        ) : (
          <CodeForm gone={gone} onRight={() => title.current?.focus()} />
        ))}
    </details>
  );
}

/** The code was typed; and what the server said of it, or of the one there was. */
type Said = Exclude<DevSaid, 'ok'> | 'gone' | 'asked' | null;
const WHY = { wrong: 'dv.wrong', wait: 'dv.wait', key: 'x.outdated', down: 'dv.down', gone: 'dv.gone' } as const;

function CodeForm({ gone, onRight }: { gone: boolean; onRight(): void }) {
  const { t } = useApp();
  const [code, setCode] = useState('');
  const [said, say] = useState<Said>(gone ? 'gone' : null);
  const input = useRef<HTMLInputElement>(null);
  const why = said && said !== 'asked' ? WHY[said] : null;
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (said === 'asked') return;
    say('asked');
    const answer = await openDev(code);
    if (answer === 'ok') return onRight();
    say(answer);
    input.current?.focus();
  };
  return (
    <form className="xp-dev__body" onSubmit={(e) => void onSubmit(e)}>
      <p>{t('dv.only')}</p>
      <div className="field">
        <label className="field__l" htmlFor="dev-code">
          {t('dv.code')}
        </label>
        <input
          ref={input}
          id="dev-code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          dir="ltr"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            if (said !== 'asked') say(null);
          }}
          aria-invalid={said === 'wrong' || undefined}
          aria-describedby={why ? 'dev-why' : undefined}
        />
        {why && (
          <p className="fielderr" id="dev-why" role="alert">
            {t(why)}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn--line" aria-disabled={said === 'asked' || undefined}>
        {t('dv.open')}
      </button>
    </form>
  );
}

function Tools({ here, inAds, onLeave }: { here: Here; inAds: boolean; onLeave(): void }) {
  const { t } = useApp();
  return (
    <div className="xp-dev__body">
      <p>{t('dv.d')}</p>
      <Halls />
      {!inAds && <AdsLinks here={here} />}
      <section className="xp-dev__sec" aria-labelledby="xp-dev-cal">
        <h2 className="xp-way__t" id="xp-dev-cal">
          {t('dv.cal')}
        </h2>
        <p>{t('dv.calD')}</p>
        <div className="xp-dev__two">
          {([['aq', AQ_CALENDAR], ['cp', CP_CALENDAR]] as const).map(([house, url]) => (
            <button key={house} type="button" className="btn btn--line btn--sm" onClick={() => here.open(url)}>
              {houseName(house, t)}
              <Icon name="ext" size={14} />
            </button>
          ))}
        </div>
      </section>
      <button type="button" className="link xp-dev__leave" onClick={onLeave}>
        {t('dv.leave')}
      </button>
    </div>
  );
}

const HALL_KEYS = [HALLS_OFF_KEY];
const isOff = (kept: Record<string, unknown>) => kept[HALLS_OFF_KEY] === true;

/** Whether the live rooms open in this browser feed the site, and which do now; those that open by themselves are for that. */
function Halls() {
  const { t } = useApp();
  const off = useKept(HALL_KEYS, isOff);
  const rooms = useRooms();
  if (off === null || !rooms) return null;
  const names = rooms.map(({ house, lane }) => {
    const name = t(`h.${house}Short`);
    return lane === null ? name : `${name} · ${t('ps.lane', { lane: lane.toUpperCase() })}`;
  });
  return (
    <>
      <section className="xp-dev__sec">
        <label className="switch switch--row">
          <span className="switch__t">
            {t('dv.hall')}
            <small>{t('dv.hallD')}</small>
          </span>
          <input type="checkbox" role="switch" checked={!off} onChange={() => void chrome.storage.local.set({ [HALLS_OFF_KEY]: !off })} />
        </label>
        {!off && <p role="status">{names.length ? t('dv.rooms', { rooms: names.join(t('ch.sep')) }) : t('dv.noRoom')}</p>}
      </section>
      {!off && <Opening />}
    </>
  );
}

/** The rooms this browser follows, read again as one opens, and now and then: one that closes says nothing. */
function useRooms() {
  const [rooms, setRooms] = useState<Awaited<ReturnType<typeof roomsNow>> | null>(null);
  const now = useEvery(15_000);
  useEffect(() => {
    let on = true;
    const read = () => void roomsNow().then((r) => on && setRooms(r), () => {});
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'session' && ROOMS_KEY in changes) read();
    };
    read();
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      on = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, [now]);
  return rooms;
}
