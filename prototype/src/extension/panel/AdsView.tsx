/// <reference types="chrome" />
// The side panel beside dubizzle and YallaMotor, for the team (../dev.ts): what became of the ads of the page (ads-page.ts), the one
// button that gathers them all (Gather.tsx), the models whose ads would give the most auction cars a price, each a click away, and
// the switch that turns the reading off. From an auction car that waits for ads, and from the category « Développeur »
// (Developer.tsx), the way there.

import { useEffect, useState } from 'react';
import { Icon, More } from '../../components/bits';
import { useLocked } from '../../components/lock';
import { useApp } from '../../lib/app';
import { isOpen } from '../../lib/car';
import type { Car } from '../../lib/data';
import { carName, makeModel } from '../../lib/makes';
import { marketPages, type MarketPages } from '../../lib/market';
import { EXTENSION_SERVER, keyHeaders, RESALE_NAMES } from '../../lib/snapshot';
import { useNow } from '../../lib/time';
import { AD_CARS, adPageOf, modelOf, noneOf, type AdSite, type AdsPage } from '../ads';
import { devHeaders, heard } from '../dev';
import { listOf, type ToGather } from '../gather';
import { ADS_OFF_KEY, ADS_OPENED_KEY, readDev } from '../keep';
import { Gather, useGathersIn } from './Gather';
import type { Here } from './usePage';

/** A model whose ads would serve this many auction cars, built in these years (server/src/ads.ts wantedAds). */
interface Wanted {
  make: string;
  model: string;
  from: number;
  to: number;
  cars: number;
}

/** The models listed at once: those not opened lately, then the others. */
const ROWS = 5;
/** A model opened on a site is told for this long: its ads hardly change in the meantime. */
const OPENED_MS = 3 * 86_400_000;
/** The cars' values follow the ads of a page after half a minute, two when others were just worked out (server/src/ads.ts): what
 *  they still lack is asked then. */
const AGAIN_MS = [40_000, 160_000];
/** The server has not answered: it is asked again this often. */
const ASK_MS = 30_000;

/** What the server counts: the models to open first, and all there is to gather, with when it said so. */
interface Lacking {
  wanted: Wanted[];
  all: (ToGather & { at: number }) | null;
}

/** What it counts now, the same for everyone; null when it does not answer. */
async function wantedNow(): Promise<Lacking | null> {
  try {
    const code = await readDev();
    const headers = { ...keyHeaders(), ...devHeaders(code) };
    const res = await heard(await fetch(`${EXTENSION_SERVER}api/wanted`, { cache: 'no-store', credentials: 'omit', headers, signal: AbortSignal.timeout(10_000) }), code);
    if (!res.ok) return null;
    const answer = (await res.json()) as { wanted: Wanted[] };
    const all = listOf(answer);
    return { wanted: answer.wanted, all: all && { ...all, at: Date.now() } };
  } catch {
    return null;
  }
}

/** The same, kept; null until the server has said. Asked again after each page that brought new ads (`fresh`). */
function useWanted(page?: AdsPage): Lacking | null {
  const [wanted, setWanted] = useState<Lacking | null>(null);
  const known = wanted !== null;
  const news = page?.fresh ? `${page.url} ${page.fresh}` : '';
  useEffect(() => {
    let on = true;
    const read = () => void wantedNow().then((w) => on && w && setWanted(w));
    if (!known) read();
    const ask = known ? 0 : window.setInterval(read, ASK_MS);
    const hs = news ? AGAIN_MS.map((ms) => window.setTimeout(read, ms)) : [];
    return () => {
      on = false;
      window.clearInterval(ask);
      for (const h of hs) window.clearTimeout(h);
    };
  }, [news, known]);
  return wanted;
}

/** The models opened lately, by site and model ("dubizzle nissan/sunny"), with when. */
type Opened = Record<string, number>;
const openedKey = (site: AdSite, url: string) => {
  const model = modelOf(url);
  return model && `${site} ${model}`;
};
const lately = (v: unknown): Opened =>
  Object.fromEntries(Object.entries(v && typeof v === 'object' ? (v as Opened) : {}).filter(([, at]) => typeof at === 'number' && Date.now() - at < OPENED_MS));

/** What the extension keeps of this: whether the reading is off, and the models opened lately, with when; null until read. */
function useKept(): { off: boolean; opened: Opened } | null {
  const [kept, setKept] = useState<{ off: boolean; opened: Opened } | null>(null);
  useEffect(() => {
    const read = () =>
      void chrome.storage.local.get([ADS_OFF_KEY, ADS_OPENED_KEY]).then((k) => setKept({ off: k[ADS_OFF_KEY] === true, opened: lately(k[ADS_OPENED_KEY]) }));
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && (ADS_OFF_KEY in changes || ADS_OPENED_KEY in changes)) read();
    };
    read();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return kept;
}

export function AdsView({ here, page }: { here: Here; page: AdsPage }) {
  const { t } = useApp();
  const lacking = useWanted(page);
  const kept = useKept();
  const gathers = useGathersIn(here.tab);
  // The model the reader clicked, and the page they were on then.
  const [asked, ask] = useState<{ key: string | null; from: string } | null>(null);
  // The list of a model is open, by whatever way: its ads were read, or it has none, or no page. A site may show another page
  // for a model it does not have: the click counts then.
  const read = page.state === 'done' || page.state === 'none' || page.state === 'missing';
  const there = read ? [openedKey(page.site, page.url), asked && asked.from !== page.url ? asked.key : null] : [];
  const news = kept && !kept.off ? there.filter((k): k is string => !!k && !(k in kept.opened)) : [];
  useEffect(() => {
    if (kept && news.length) void chrome.storage.local.set({ [ADS_OPENED_KEY]: { ...kept.opened, ...Object.fromEntries(news.map((k) => [k, Date.now()])) } });
  }, [news.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!kept) return null;
  const { off, opened } = kept;
  const site = RESALE_NAMES[page.site];
  const other: AdSite = page.site === 'dubizzle' ? 'yallamotor' : 'dubizzle';
  const said = off
    ? t('ad.off')
    : page.state === 'reading'
      ? t('x.wait')
      : page.state === 'down'
        ? t('ad.down')
        : page.state === 'refused'
          ? t('ad.refused', { site })
          : page.state === 'missing'
            ? t('ad.missing', { site })
            : page.taken
              ? t('ad.read', { n: page.taken })
              : t(adPageOf(page.url) === 'other' ? 'ad.none' : 'ad.zero');
  const done = !off && page.state === 'done' && page.taken > 0;
  const models = (lacking?.wanted ?? []).map((w) => {
    const { make, model } = makeModel(w.make, w.model);
    const url = marketPages(w.make, w.model, w.from, w.to)[page.site];
    const key = openedKey(page.site, url);
    const open = () => {
      ask({ key, from: page.url });
      here.go(url);
    };
    return { url, name: carName(make, model), cars: w.cars, seen: !!key && key in opened, open };
  });
  return (
    <section className="xp-ads" aria-labelledby="page-title">
      <header>
        <h1 className="xp-h" id="page-title" tabIndex={-1}>
          {t('ad.t', { site })}
        </h1>
        <p className="xp-ads__said" aria-live="polite">
          {done && <Icon name="check" size={18} />}
          <span>
            {said} {done && page.fresh > 0 && <b className="num">{t('ad.new', { n: page.fresh })}</b>}
            {!off && read && gathers && noneOf(page) && t('ga.next')}
          </span>
        </p>
      </header>
      <Gather list={lacking?.all ?? null} />
      {!off && lacking && (
        <More label={t('ga.own')} hide={t('ga.own')}>
          <p className="xp-sub">{t(models.length ? 'ad.firstD' : 'ad.enough')}</p>
          {models.length > 0 && (
            <ul className="xrows">
              {[...models.filter((m) => !m.seen), ...models.filter((m) => m.seen)].slice(0, ROWS).map((m) => (
                <li key={m.url}>
                  <button type="button" className="xrow" onClick={m.open}>
                    <span className="xrow__main">
                      <b className="xrow__name">{m.name}</b>
                      <span className="xrow__meta num">
                        {t('ad.cars', { n: m.cars })}
                        {m.seen && (
                          <span className="xp-ads__seen">
                            <Icon name="check" size={14} />
                            {t('ad.seen')}
                          </span>
                        )}
                      </span>
                    </span>
                    <Icon name="right" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </More>
      )}
      <p className="xp-ads__all">
        <button type="button" className="link" onClick={() => here.go(AD_CARS[page.site])}>
          {t('ad.all', { site })}
        </button>
        <button type="button" className="link" onClick={() => here.open(AD_CARS[other])}>
          {t('ad.all', { site: RESALE_NAMES[other] })}
        </button>
      </p>
      <div className="xp-ads__sw">
        <AdsSwitch off={off} />
      </div>
    </section>
  );
}

/** Whether the pages of the two sites are read as they open. */
function AdsSwitch({ off }: { off: boolean }) {
  const { t } = useApp();
  return (
    <label className="switch switch--row">
      <span className="switch__t">
        {t('ad.sw')}
        <small>{t('ad.swD')}</small>
      </span>
      <input type="checkbox" role="switch" checked={!off} onChange={() => void chrome.storage.local.set({ [ADS_OFF_KEY]: !off })} />
    </label>
  );
}

/** The two sites, each in a new tab: their used cars, or those of one model. */
function Go({ here, pages }: { here: Here; pages: MarketPages }) {
  return (
    <div className="xp-way__go">
      {(['dubizzle', 'yallamotor'] as const).map((site) => (
        <button key={site} type="button" className="btn btn--line btn--sm" onClick={() => here.open(pages[site])}>
          {RESALE_NAMES[site]}
          <Icon name="ext" size={14} />
        </button>
      ))}
    </div>
  );
}

/** On the analysis of a car still to be auctioned, when more ads of its model would give it a price, or a surer one: those for
 *  sale now. On dubizzle, of its own year; on YallaMotor, of the years beside it too, as the comparison takes them. */
export function AdsWay({ here, car }: { here: Here; car: Car }) {
  const { t } = useApp();
  const locked = useLocked();
  const now = useNow();
  const wants = car.details?.wants;
  if (!EXTENSION_SERVER || !here.team || locked || !wants || car.year === null || !isOpen(car, now)) return null;
  const pages: MarketPages = {
    dubizzle: marketPages(car.make, wants, car.year, car.year).dubizzle,
    yallamotor: marketPages(car.make, wants, car.year - 1, car.year + 1).yallamotor,
  };
  return (
    <section className="xp-way" aria-labelledby="xp-way-t">
      <h2 className="xp-way__t" id="xp-way-t">
        {t('ad.goT')}
      </h2>
      <p>{t('ad.goD', { car: carName(car.make, wants) })}</p>
      <Go here={here} pages={pages} />
    </section>
  );
}

/** In the category « Développeur », beside any other page: all there is to gather, the two sites, and the switch. */
export function AdsLinks({ here }: { here: Here }) {
  const { t } = useApp();
  const lacking = useWanted();
  const kept = useKept();
  if (!kept) return null;
  return (
    <section className="xp-dev__sec" aria-labelledby="xp-dev-ads">
      <h2 className="xp-way__t" id="xp-dev-ads">
        {t('ad.goT')}
      </h2>
      <Gather list={lacking?.all ?? null} />
      {!kept.off && <p>{t('ad.none')}</p>}
      <Go here={here} pages={AD_CARS} />
      <AdsSwitch off={kept.off} />
    </section>
  );
}
