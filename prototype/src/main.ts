// The page's first script, kept small: it asks at once for the data and the texts of the reader's language, while the app's
// code comes on its own (vite.config.ts names it in the page). The app starts once all are there.

import './styles/fonts';
import './styles/app.css';
import './styles/list.css';
import './styles/site.css';
import './styles/pro.css';
import './styles/acct.css';
import './styles/auth.css';
import './styles/msg.css';
import './styles/ext.css';
import './styles/phone.css';
import './styles/fx.css';
import './styles/run.css';
import './styles/cmp.css';
import './styles/buy.css';
import './styles/motion.css';
import { keptLang } from './lib/lang';
import { loadSnapshot, NeedKey } from './lib/snapshot';
import { readWords } from './lib/words';

const root = document.getElementById('root')!;
const lang = keptLang();

/** With real accounts (lib/account.ts), the account comes with the data: what it may see, and the car of its free analysis,
 *  whole. */
const account = document.querySelector('meta[name="raynlens:accounts"]')
  ? import('./lib/account').then(({ readAccount }) => readAccount()).catch(() => null)
  : null;

Promise.all([readWords(lang), loadSnapshot(), account])
  .then(async ([words]) => (await import('./start')).start(root, lang, words))
  // The server asks for its access code: where to type it in.
  .catch(async (err: unknown) => (err instanceof NeedKey ? (await import('./gate')).askKey(root) : Promise.reject(err)))
  .catch((err: unknown) => {
    console.error(err);
    // The app's texts may not have come either: these three are the page's own.
    root.innerHTML = `<main class="nodata">
      <h1>Raynlens</h1>
      <p lang="en">The auction data could not be loaded. Reload the page to try again.</p>
      <p lang="fr">Les données des enchères n'ont pas pu être chargées. Rechargez la page pour réessayer.</p>
      <p lang="ar" dir="rtl">تعذّر تحميل بيانات المزادات. أعد تحميل الصفحة للمحاولة مرة أخرى.</p>
    </main>`;
  });
