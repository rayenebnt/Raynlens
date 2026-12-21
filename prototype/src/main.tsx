import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts';
import './styles/app.css';
import './styles/list.css';
import './styles/site.css';
import './styles/pro.css';
import './styles/acct.css';
import './styles/auth.css';
import './styles/msg.css';
import './styles/ext.css';
import './styles/fx.css';
import './styles/run.css';
import './styles/cmp.css';
import './styles/buy.css';
import './styles/motion.css';
import { KeyGate } from './components/KeyGate';
import { loadSnapshot, NeedKey } from './lib/snapshot';
import { ACCOUNTS_ON, readAccount } from './lib/account';

const root = createRoot(document.getElementById('root')!);

// The data come first: the app's modules read them as they load. With real accounts, the account comes with them: what
// it may see, and the car of its free analysis, whole.
Promise.all([loadSnapshot(), ACCOUNTS_ON ? readAccount().catch(() => null) : null])
  .then(() => import('./App'))
  .then(({ App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((err: unknown) => {
    // The server asks for its access code: where to type it in.
    if (err instanceof NeedKey) return root.render(<KeyGate />);
    console.error(err);
    root.render(
      <main className="nodata" lang="en" style={{ maxWidth: 560, margin: '15vh auto', padding: 24, font: '16px/1.5 system-ui, sans-serif', color: '#e8ecef' }}>
        <h1>Raynlens</h1>
        <p>The auction data could not be loaded. Reload the page to try again.</p>
        <p lang="fr">Les données des enchères n'ont pas pu être chargées. Rechargez la page pour réessayer.</p>
      </main>,
    );
  });
