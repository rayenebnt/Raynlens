/// <reference types="chrome" />
// The side panel: the full Raynlens analysis of the car open on Emirates Auction, beside the page. It is the site's own
// analysis (screens/car/parts.tsx), worked out at the bid the page shows now.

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
import { EXTENSION_SERVER, keyHeaders, loadSnapshot, restoreSession } from '../../lib/snapshot';
import { readSession, readState, writeSession } from '../state';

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
 * The session kept from an earlier log-in then goes with its requests, and the account is read before the app starts.
 */
async function connect(): Promise<void> {
  if (!EXTENSION_SERVER) return;
  const kept = await readSession().catch(() => '');
  let on: boolean | null = null;
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/account`, { cache: 'no-store', credentials: 'omit', headers: keyHeaders() });
    on = res.ok ? true : res.status === 404 ? false : null;
  } catch {
    // The server does not answer: the panel opens on the data it carries, the session kept for the next time.
  }
  // A server without accounts: a session kept from before has no use.
  if (on === false && kept) await writeSession('').catch(() => {});
  if (!on) return;
  const meta = document.createElement('meta');
  meta.name = 'raynlens:accounts';
  meta.content = 'on';
  document.head.append(meta);
  restoreSession(kept, (token) => void writeSession(token).catch(() => {}));
  const { readAccount } = await import('../../lib/account');
  await readAccount().catch(() => null);
}

// The data come first: the app's modules read them as they load. So does the account, the session going with the lots.
Promise.all([seed(), connect()])
  .then(() => loadSnapshot())
  .then(() => import('./Panel'))
  .then(({ PanelApp }) =>
    root.render(
      <StrictMode>
        <PanelApp />
      </StrictMode>,
    ),
  )
  .catch((err: unknown) => {
    console.error(err);
    root.render(
      <main className="xp-fail">
        <h1>Raynlens</h1>
        <p>The auction data could not be loaded. Close the panel and open it again.</p>
        <p lang="fr">Les données des enchères n'ont pas pu être chargées. Fermez le panneau et rouvrez-le.</p>
      </main>,
    );
  });
