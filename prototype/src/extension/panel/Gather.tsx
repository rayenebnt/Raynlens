/// <reference types="chrome" />
// The one button that gathers the ads of dubizzle and YallaMotor for the auction cars that wait for some (../gather.ts), in the
// panel: what it does and about how long it takes; while it goes on (../gatherer.ts), the pages opened, the ads added and the
// way to stop it; then what it brought, and the way to go on with the other cars. A line tells of it on the other sites' pages.

import { useEffect, useState } from 'react';
import { Icon } from '../../components/bits';
import { useApp } from '../../lib/app';
import { EXTENSION_SERVER, RESALE_NAMES } from '../../lib/snapshot';
import { useEvery } from '../../lib/time';
import { goingOn, lately, leftOn, paceFor, restOf, SITES, totalOf, type Gathered, type Gathering, type ToGather } from '../gather';
import { ADS_OFF_KEY, GATHERED_KEY, GATHERING_KEY, PACES_KEY, RESTING_KEY } from '../keep';
import type { Message } from '../messages';

/** What it brought is told for this long once it is over. */
const TOLD_MS = 30 * 60_000;
/** A click the worker says nothing of may be made again after this long: it may wait for the server until then. */
const ASKED_MS = 12_000;

/** Where it stands, as the worker keeps it; the pages opened lately, the sites left alone after a refusal and how far apart
 *  their pages come since, and whether the reading is off. */
interface Kept {
  g: Gathering | null;
  opened: Gathered;
  rest: unknown;
  paces: unknown;
  off: boolean;
}

function useGathering(): Kept | null {
  const [kept, setKept] = useState<Kept | null>(null);
  useEffect(() => {
    let on = true;
    const read = async () => {
      const [local, session] = await Promise.all([
        chrome.storage.local.get([GATHERED_KEY, RESTING_KEY, PACES_KEY, ADS_OFF_KEY]),
        chrome.storage.session.get(GATHERING_KEY),
      ]);
      const g = (session[GATHERING_KEY] as Gathering | undefined) ?? null;
      if (on) setKept({ g, opened: lately(local[GATHERED_KEY], Date.now()), rest: local[RESTING_KEY], paces: local[PACES_KEY], off: local[ADS_OFF_KEY] === true });
    };
    const onChange = (changes: Record<string, unknown>) => {
      if ([GATHERED_KEY, RESTING_KEY, ADS_OFF_KEY, GATHERING_KEY].some((k) => k in changes)) void read().catch(() => {});
    };
    void read().catch(() => {});
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      on = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);
  return kept;
}

/** Whether it goes on, with this tab as one of its own: the next page then comes by itself. */
export function useGathersIn(tab: number | null): boolean {
  const g = useGathering()?.g;
  return !!g && g.over === null && tab !== null && SITES.some((s) => !g.sites[s].end && g.sites[s].tab === tab);
}

/** A time to come is a guess: to five minutes, past twenty. */
export const about = (minutes: number) => (minutes > 20 ? Math.round(minutes / 5) * 5 : Math.max(1, minutes));

/** The tabs open in the panel's own window. `all`: the other cars too, not only those that matter first. */
async function ask(on: boolean, all = false) {
  const { id } = await chrome.windows.getCurrent();
  const m: Message = { type: 'rl:gather', on, all, window: id };
  void chrome.runtime.sendMessage(m).catch(() => {});
}

/** `list`: what the server says is left to gather, and when it said so; null until then. */
export function Gather({ list }: { list: (ToGather & { at: number }) | null }) {
  const { t, f } = useApp();
  const now = useEvery(10_000);
  const kept = useGathering();
  // The click counts at once; the worker's first word takes over.
  const [asked, setAsked] = useState(false);
  const last = kept?.g ?? null;
  useEffect(() => setAsked(false), [last?.from, last?.over]);
  useEffect(() => {
    if (!asked) return;
    const h = window.setTimeout(() => setAsked(false), ASKED_MS);
    return () => window.clearTimeout(h);
  }, [asked]);
  const g = last && (last.over === null || now - last.over < TOLD_MS) ? last : null;
  if (!EXTENSION_SERVER || !kept || kept.off) return null;
  const { opened, rest, paces } = kept;

  if (g && g.over === null) {
    const going = goingOn(g, now);
    const done = totalOf(g);
    const left = leftOn(going, g, opened, now);
    const all = done.pages + left.pages;
    return (
      <section className="xp-ga is-on" aria-labelledby="xp-ga-t">
        <h2 className="xp-ga__t" id="xp-ga-t">
          {t('ga.onT')}
        </h2>
        <span className="xp-ga__bar" role="progressbar" aria-labelledby="xp-ga-t" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done.pages}>
          <i style={{ inlineSize: `${all ? Math.max(2, (100 * done.pages) / all) : 2}%` }} />
        </span>
        <p className="xp-ga__n num">{t('ga.on', { p: f.num(done.pages), n: f.num(done.ads) })}</p>
        <Sites g={g} rest={rest} now={now} />
        <p className="xp-ga__sub">{t('ga.left', { n: about(left.minutes), s: going.length })}</p>
        <button type="button" className="btn btn--line" onClick={() => void ask(false)}>
          {t('ga.stop')}
        </button>
      </section>
    );
  }

  // Over, or not asked for yet: the latest list, the worker's or the panel's.
  const from = last && last.listed > (list?.at ?? 0) ? last : list;
  const going = SITES.filter((s) => restOf(rest, s, now) === null).map((s) => ({ site: s, pace: paceFor(paces, s) }));
  // The pages that matter first; once they were all opened, the rest.
  const first = from && leftOn(going, { ...from, all: false }, opened, now);
  const all = first?.pages === 0;
  const left = from && all ? leftOn(going, { ...from, all }, opened, now) : first;
  // What it brought: nothing to tell of when it never read a page. A site is done when no page was left to open.
  const told = g && totalOf(g).pages > 0 ? g : null;
  const whole = told !== null && SITES.some((s) => told.sites[s].end === 'done');
  if (!g && !from) return null;
  return (
    <section className="xp-ga" aria-labelledby="xp-ga-t">
      <h2 className="xp-ga__t" id="xp-ga-t">
        {whole && <Icon name="check" size={18} />}
        {t(told ? (whole ? 'ga.doneT' : 'ga.overT') : 'ga.t')}
      </h2>
      {told ? (
        <p className="xp-ga__n num">
          <b>{t('ga.added', { n: f.num(totalOf(told).ads) })}</b>{' '}
          {told.cars < told.waited && t('ga.cars', { a: f.num(told.waited), b: f.num(told.cars) })}
        </p>
      ) : (
        <p className="xp-ga__sub">{t(!all || !going.length ? 'ga.d' : left?.pages ? 'ga.upto' : 'ga.nothing')}</p>
      )}
      <Sites g={g} rest={rest} now={now} />
      {left && left.pages > 0 && (
        <>
          <button
            type="button"
            className={`btn ${all ? 'btn--line' : 'btn--pri'}`}
            disabled={asked}
            onClick={() => {
              setAsked(true);
              void ask(true, all);
            }}
          >
            {t(all ? 'ga.more' : told && !whole ? 'ga.again' : 'ga.go')}
          </button>
          <p className="xp-ga__sub">{t('ga.time', { n: about(left.minutes), s: going.length })}</p>
        </>
      )}
    </section>
  );
}

/** The sites that give no more pages, and why. */
function Sites({ g, rest, now }: { g: Gathering | null; rest: unknown; now: number }) {
  const { t, f } = useApp();
  const said = SITES.flatMap((s) => {
    const site = RESALE_NAMES[s];
    const until = restOf(rest, s, now);
    if (until !== null) return [t('ga.rest', { site, time: f.time(until) })];
    const end = g?.sites[s].end;
    return end === 'refused' ? [t('ga.check', { site })] : end === 'late' || end === 'empty' ? [t('ga.dry', { site })] : [];
  });
  if (g && SITES.some((s) => g.sites[s].end === 'server')) said.push(t('ga.down'));
  return said.length ? (
    <ul className="xp-ga__why" role="status">
      {said.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  ) : null;
}

/** On the pages of the other sites, while it goes on. */
export function GatherLine() {
  const { t, f } = useApp();
  const g = useGathering()?.g;
  if (!g || g.over !== null) return null;
  return (
    <p className="xp-ga__line">
      <span className="num">{t('ga.line', { n: f.num(totalOf(g).pages) })}</span>
      <button type="button" className="link" onClick={() => void ask(false)}>
        {t('ga.stop')}
      </button>
    </p>
  );
}
