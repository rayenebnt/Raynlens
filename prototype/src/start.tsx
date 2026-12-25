// The app itself, loaded once the data are there (main.ts): its modules read them as they load.

import './lib/letters';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { addWords, type Words } from './lib/i18n';
import type { Lang } from './lib/lang';

export function start(root: HTMLElement, lang: Lang, words: Words): void {
  addWords(lang, words);
  createRoot(root).render(
    <StrictMode>
      <App lang={lang} />
    </StrictMode>,
  );
}
