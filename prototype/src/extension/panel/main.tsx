/// <reference types="chrome" />
// The side panel: the full Raynlens analysis of the car open on Emirates Auction, beside the page. It is the site's own
// analysis (screens/car/parts.tsx), worked out at the bid the page shows now. While the Raynlens server does not answer, it
// opens on its last lots (lib/late.ts); without any, it says so, and opens once the server answers.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles/fonts';
import '../../styles/app.css';
import '../../styles/list.css';
import '../../styles/site.css';
import '../../styles/pro.css';
import '../../styles/acct.css';
import '../../styles/auth.css';
import '../../styles/msg.css';
import '../../styles/fx.css';
import '../../styles/buy.css';
import '../../styles/cmp.css';
import '../../styles/motion.css';
import '../../styles/run.css';
import './panel.css';
import { isRtl, makeT } from '../../lib/i18n';
import { EXTENSION_SERVER, keyHeaders, loadSnapshot, NeedKey, NoAnswer, restoreSession } from '../../lib/snapshot';
import { WATCHED_KEY } from '../keep';
import { readSession, readState, writeSession } from '../state';
import { keepWatched } from '../watched';
import '../words';

const root = createRoot(document.getElementById('root')!);

/** The panel keeps the account as the site does, in its own storage. The first time: signed out, in the browser's language. */
async function seed() {
  const saved = await readState();
  try {
    if (localStorage.getItem('raynlens.lang') === null) localStorage.setItem('raynlens.lang', JSON.stringify(saved.lang));
    if (localStorage.getItem('raynlens.fx') === null) localStorage.setItem('raynlens.fx', JSON.stringify(saved.fx));
  } catch {
    // Storage blocked: the panel starts as a visitor, in English.
  }
}

/**
 * With a Raynlens server that has the accounts on, the panel uses them as the site does. The server says so to the site
 * with a meta in its page, which lib/account.ts reads as it loads: the panel asks the server, and adds the meta itself.
 * The session `kept` from an earlier log-in then goes with its requests, and the account is read before the app starts.
 */
async function connect(kept: string): Promise<void> {
  if (!EXTENSION_SERVER) return;
  let on: boolean | null = null;
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/account`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: keyHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    on = res.ok ? true : res.status === 404 ? false : null;
  } catch {
    // The server does not answer: the panel opens on its last lots, the session kept for the next time.
  }
  // A server without accounts: a session kept from before has no use.
  if (on === false && kept) await writeSession('').catch(() => {});
  if (!on) return;
  if (!document.querySelector('meta[name="raynlens:accounts"]')) {
    const meta = document.createElement('meta');
    meta.name = 'raynlens:accounts';
    meta.content = 'on';
    document.head.append(meta);
  }
  restoreSession(kept, (token) => void writeSession(token).catch(() => {}));
  const { readAccount } = await import('../../lib/account');
  await readAccount().catch(() => null);
}

/** The server did not answer: it is asked again this long after. */
const AGAIN_MS = 15_000;

/** The data come first: the app's modules read them as they load. So does the account: before the lots when they are asked
 *  for with its session. */
async function open(): Promise<void> {
  try {
    const kept = EXTENSION_SERVER ? await readSession().catch(() => '') : '';
    await Promise.all([seed(), connect(kept), kept ? null : loadSnapshot()]);
    if (kept) await loadSnapshot();
    // The cars followed with the panel's star, for the alert of their turn in the hall.
    keepWatched(WATCHED_KEY);
    const { PanelApp } = await import('./Panel');
    root.render(
      <StrictMode>
        <PanelApp />
      </StrictMode>,
    );
  } catch (err) {
    console.warn(err);
    await fail(err);
    if (err instanceof NoAnswer) window.setTimeout(() => void open(), AGAIN_MS);
  }
}

/** Nothing to show: why, in the reader's language. */
async function fail(err: unknown): Promise<void> {
  const { lang } = await readState();
  const t = makeT(lang);
  const why = err instanceof NoAnswer ? 'x.down' : err instanceof NeedKey ? 'x.outdated' : 'x.broken';
  root.render(
    <main className="xp-fail" lang={lang} dir={isRtl(lang) ? 'rtl' : 'ltr'}>
      <h1 lang="en">Raynlens</h1>
      <p role="status">{t(why)}</p>
      {err instanceof NoAnswer && (
        <button type="button" className="btn btn--line" onClick={() => location.reload()}>
          {t('x.retry')}
        </button>
      )}
    </main>,
  );
}

void open();
