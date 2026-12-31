import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cx, useApp } from '../lib/app';
import { CARS } from '../lib/data';
import { houseShort } from '../lib/house';
import { apiBase } from '../lib/snapshot';
import { calendarSales, carsOfSale, hallsOn, noonOf } from '../lib/sales';
import { save } from '../lib/saved';
import { teamCode } from '../lib/team';
import { useEvery } from '../lib/time';
import { Icon } from '../components/bits';
import { JoinHall } from '../components/JoinHall';
import { AD_CARS } from '../extension/ads';
import { AQ_CALENDAR, AQ_CARS } from '../extension/aq';
import { CP_CALENDAR, CP_CARS } from '../extension/cp';
import { GC_SIGN_IN } from '../extension/gc';
import { devCodeOf } from '../extension/keep';
import { PL_CARS } from '../extension/pl';
import { COPY_KEY } from '../extension/remembered';
import { LEFT_KEY, PAGE_SAYS, PHONE_SCRIPT, PHONE_VERSION, SCRIPT_MARK, SCRIPT_SAYS } from '../phone/version';

// Raynlens on an iPhone, for the team alone, with its code: how to install the script that sends the site what is opened in Safari (../phone),
// whether it is at work here, and what there is to open: the live sales, the lists of cars, the ads. The code is typed here, never on a
// house's page: the script takes it from this browser's storage.

const APP = 'https://apps.apple.com/app/userscripts/id1463298887';
const onPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function PhonePage() {
  const { t } = useApp();
  const dev = useCode();
  return (
    <main id="main">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('dv.t')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('ip.t')}
            </h1>
            <p className="cal__lead">{t('ip.lead')}</p>
          </div>
        </div>
      </section>
      <div className="wrap iph">
        {dev.code ? (
          <>
            <Script />
            <Live />
            <Lists />
            <Ads />
            <button type="button" className="btn btn--text" onClick={dev.close}>
              {t('dv.leave')}
            </button>
          </>
        ) : (
          <CodeForm gone={dev.gone} onRight={dev.open} />
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- the team's code

type Said = 'ok' | 'wrong' | 'wait' | 'down';
/** What the server says of a code. */
async function askCode(code: string): Promise<Said> {
  const api = apiBase();
  if (!code) return 'wrong';
  if (!api) return 'down';
  try {
    const res = await fetch(`${api}developer`, { cache: 'no-store', headers: { 'X-Raynlens-Dev': code }, signal: AbortSignal.timeout(10_000) });
    return res.ok ? 'ok' : res.status === 429 ? 'wait' : [401, 403, 404].includes(res.status) ? 'wrong' : 'down';
  } catch {
    return 'down';
  }
}

const tellScript = () => document.dispatchEvent(new Event(PAGE_SAYS));

/** The code kept in this browser; `gone`: the server took it once, and does not any more. */
function useCode() {
  const [code, setCode] = useState(teamCode);
  const [gone, setGone] = useState(false);
  // The script gives it back when Safari has erased it.
  useEffect(() => {
    const again = () => setCode(teamCode());
    document.addEventListener(SCRIPT_SAYS, again);
    return () => document.removeEventListener(SCRIPT_SAYS, again);
  }, []);
  const forget = () => {
    save(COPY_KEY, null);
    setCode('');
  };
  useEffect(() => {
    let here = true;
    if (code)
      void askCode(code).then((said) => {
        if (!here || said !== 'wrong') return;
        forget();
        setGone(true);
      });
    return () => void (here = false);
  }, [code]);
  return {
    code,
    gone,
    open(right: string) {
      save(LEFT_KEY, false);
      save(COPY_KEY, { code: right, hallsOff: false, auto: {} });
      setCode(right);
      setGone(false);
      tellScript();
    },
    close() {
      save(LEFT_KEY, true);
      forget();
      tellScript();
    },
  };
}

function CodeForm({ gone, onRight }: { gone: boolean; onRight(code: string): void }) {
  const { t } = useApp();
  const [typed, setTyped] = useState('');
  const [said, say] = useState<Said | 'asked' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const why = said === 'wrong' || said === 'wait' || said === 'down' ? (`dv.${said}` as const) : gone && !typed ? 'dv.gone' : null;
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (said === 'asked') return;
    say('asked');
    const code = devCodeOf(typed.replace(/\s+/g, ''));
    const answer = await askCode(code);
    if (answer === 'ok') return onRight(code);
    say(answer);
    input.current?.focus();
  };
  return (
    <form className="alcard" onSubmit={(e) => void onSubmit(e)}>
      <p>{t('dv.only')}</p>
      <div className="field">
        <label className="field__l" htmlFor="phone-code">
          {t('dv.code')}
        </label>
        <input
          ref={input}
          id="phone-code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          dir="ltr"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            if (said !== 'asked') say(null);
          }}
          aria-invalid={why === 'dv.wrong' || undefined}
          aria-describedby={why ? 'phone-why' : undefined}
        />
        {why && (
          <p className="fielderr" id="phone-why" role="alert">
            {t(why)}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn--pri btn--block" aria-busy={said === 'asked' || undefined}>
        {t('dv.open')}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------- the script

/** In this tab's own storage: the script's page was opened from here. */
const WENT = 'raynlens.phoneWent';
const wentThere = () => {
  try {
    return sessionStorage.getItem(WENT) !== null;
  } catch {
    return false;
  }
};

/** The version of the script at work in this page; null without it. */
function useScript(): string | null {
  const [version, setVersion] = useState(() => document.documentElement.getAttribute(SCRIPT_MARK));
  useEffect(() => {
    const look = () => setVersion(document.documentElement.getAttribute(SCRIPT_MARK));
    look();
    document.addEventListener(SCRIPT_SAYS, look);
    return () => document.removeEventListener(SCRIPT_SAYS, look);
  }, []);
  return version;
}

function Script() {
  const { t } = useApp();
  const version = useScript();
  // Back from the script's own page: it runs in this one once it is opened anew. Should it not, the step to do again says so.
  const went = useRef(false);
  const [tried] = useState(wentThere);
  useEffect(() => {
    const back = () => {
      if (went.current && !document.hidden) window.location.reload();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
    };
  }, []);
  const go = () => {
    went.current = true;
    try {
      sessionStorage.setItem(WENT, '1');
    } catch {
      // Nothing more is said on the way back.
    }
  };
  // The page of code shows nothing of this one: the script's first lines say it again there (scripts/build-phone.mjs).
  const steps = (
    <>
      <li>
        <p>{t('ip.s3')}</p>
        <a className="btn btn--pri btn--sm" href={`/${PHONE_SCRIPT}`} target="_blank" rel="noopener" onClick={go}>
          {t('ip.script')}
          <Icon name="ext" size={16} />
        </a>
      </li>
      <li>
        <p>{t('ip.s4')}</p>
        <Taps again={version !== null} />
        {tried && !version && <p className="iph__again">{t('ip.notYet')}</p>}
      </li>
      <li>
        <p>{t('ip.s5')}</p>
      </li>
    </>
  );
  if (version) {
    const old = version !== PHONE_VERSION;
    return (
      <section className={cx('alcard iph__script', !old && 'is-on')} aria-labelledby="phone-script">
        <h2 className="alcard__t" id="phone-script">
          {!old && <Icon name="check" size={20} />}
          {t(old ? 'ip.old' : 'ip.ready')}
        </h2>
        {old ? (
          <ol className="iph__steps">{steps}</ol>
        ) : (
          <>
            <p className="alcard__sub">{t('ip.version', { v: version })}</p>
            <p className="alcard__sub">{t('ip.bar')}</p>
          </>
        )}
      </section>
    );
  }
  if (!onPhone())
    return (
      <section className="alcard">
        <p>{t('ip.pc')}</p>
        <p className="iph__at" dir="ltr">
          {window.location.host}/#iphone
        </p>
      </section>
    );
  return (
    <section className="alcard" aria-labelledby="phone-script">
      <div>
        <h2 className="alcard__t" id="phone-script">
          {t('ip.install')}
        </h2>
        <p className="alcard__sub">{t('ip.ios')}</p>
      </div>
      <ol className="iph__steps">
        <li>
          <p>{t('ip.s1')}</p>
          <a className="btn btn--line btn--sm" href={APP} target="_blank" rel="noopener noreferrer">
            {t('ip.store')}
            <Icon name="ext" size={16} />
          </a>
        </li>
        <li>
          <p>{t('ip.s2')}</p>
        </li>
        {steps}
      </ol>
    </section>
  );
}

/** What to tap on the script's page, one after the other, each as it looks there: the app is in English alone. `again`: over an older one. */
function Taps({ again }: { again: boolean }) {
  const { t } = useApp();
  return (
    <ol className="iph__taps">
      <li>
        <b>
          <Icon name="puzzle" size={18} />
        </b>
        <span>{t('ip.tapIcon')}</span>
      </li>
      <li>
        <b dir="ltr">Userscripts</b>
      </li>
      <li>
        <b className="is-band" dir="ltr">
          {again ? 'Tap to re-install' : 'Tap to install'}
        </b>
        <span>{t('ip.tapBand')}</span>
      </li>
      <li>
        <b dir="ltr">Install</b>
        <span>{t('ip.tapLast')}</span>
      </li>
    </ol>
  );
}

// ---------------------------------------------------------------- the live sales

/** Those a browser of the team's is needed for: Marhaba's, the server follows by itself; at Gulf Cars Auction, it has the order of the cars, not
 *  their bids. */
const FOLLOWED = ['aq', 'cp', 'gc'] as const;

function Live() {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const coming = calendarSales(now);
  return (
    <section className="alcard" aria-labelledby="phone-live">
      <div>
        <h2 className="alcard__t" id="phone-live">
          {t('ip.lives')}
        </h2>
        <p className="alcard__sub">{t('ip.livesD')}</p>
      </div>
      {FOLLOWED.map((house) => {
        const sales = coming.filter((s) => s.house === house && s.hall);
        const on = sales.find((s) => hallsOn(s, now).length > 0);
        const next = sales[0];
        return (
          <div className="iph__house" key={house}>
            <h3>{t(`h.${house}`)}</h3>
            {on ? (
              hallsOn(on, now).map((h) => <JoinHall key={h.id} house={house} sale={h.id} cars={carsOfSale(on)} main />)
            ) : (
              <p>{next ? t('ip.nextLive', { day: f.day(noonOf(next.id)), time: f.time(next.first) }) : t('ip.noSale')}</p>
            )}
            {house === 'gc' && (
              <>
                <p>{t('ip.gcD')}</p>
                <a className="iph__cal" href={GC_SIGN_IN} target="_blank" rel="noopener noreferrer">
                  {t('ip.signIn')}
                  <Icon name="ext" size={14} />
                </a>
              </>
            )}
          </div>
        );
      })}
      <div className="iph__house">
        <h3>{t('h.mh')}</h3>
        <p>{t('ip.mhAlone')}</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the lists to open

/** As many sales to come are named at each house. */
const NEXT = 4;
/** The server reads the lists of these by itself. */
const ALONE = ['ea', 'mh', 'aw', 'gc'] as const;

function Lists() {
  const { t, f } = useApp();
  const coming = calendarSales(Date.now());
  const sales = (house: 'cp' | 'aq') => {
    const next = coming.filter((s) => s.house === house).slice(0, NEXT);
    if (!next.length) return <p>{t('ip.noSale')}</p>;
    return (
      <ul>
        {next.map((s) => (
          <li key={s.key} className={cx(!s.cars && 'is-none')}>
            {t('ip.sale', { day: f.day(noonOf(s.id)), n: s.cars })}
          </li>
        ))}
      </ul>
    );
  };
  const calendar = (url: string) => (
    <a className="iph__cal" href={url} target="_blank" rel="noopener noreferrer">
      {t('ip.calendar')}
      <Icon name="ext" size={14} />
    </a>
  );
  const plc = CARS.filter((c) => c.house === 'pl' && c.endsAt > Date.now()).length;
  return (
    <section className="alcard" aria-labelledby="phone-lists">
      <div>
        <h2 className="alcard__t" id="phone-lists">
          {t('ip.lists')}
        </h2>
        <p className="alcard__sub">{t('ip.listsD')}</p>
      </div>
      <House name={t('h.cp')} at={CP_CARS}>
        {sales('cp')}
        {calendar(CP_CALENDAR)}
      </House>
      <House name={t('h.aq')} at={AQ_CARS}>
        {sales('aq')}
        {calendar(AQ_CALENDAR)}
      </House>
      <House name={t('h.pl')} at={PL_CARS}>
        <p>{t('ip.onSite', { n: plc })}</p>
      </House>
      <p className="alcard__sub">{t('ip.listsAlone', { houses: f.list(ALONE.map((house) => houseShort(house, t))) })}</p>
    </section>
  );
}

// ---------------------------------------------------------------- the ads

function Ads() {
  const { t } = useApp();
  return (
    <section className="alcard" aria-labelledby="phone-ads">
      <div>
        <h2 className="alcard__t" id="phone-ads">
          {t('ip.adsT')}
        </h2>
        <p className="alcard__sub">{t('ip.adsD')}</p>
      </div>
      <House name="dubizzle" at={AD_CARS.dubizzle} />
      <House name="YallaMotor" at={AD_CARS.yallamotor} />
      <p className="alcard__sub">{t('ip.adsApp')}</p>
    </section>
  );
}

function House({ name, at, children }: { name: string; at: string; children?: ReactNode }) {
  const { t } = useApp();
  return (
    <div className="iph__house">
      <h3>{name}</h3>
      <a className="btn btn--pri btn--sm" href={at} target="_blank" rel="noopener noreferrer" aria-label={t('ip.openHouse', { house: name })}>
        {t('ip.open')}
        <Icon name="ext" size={16} />
      </a>
      {children}
    </div>
  );
}
