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
import './panel.css';
import { loadSnapshot } from '../../lib/snapshot';
import { readState } from '../state';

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

// The data come first: the app's modules read them as they load.
Promise.all([seed(), loadSnapshot()])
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
