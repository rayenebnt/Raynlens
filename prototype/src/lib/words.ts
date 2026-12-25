// The texts of one language, read alone: the site opens with those of its reader's language (main.ts), and reads another
// language's when it is chosen (lib/app.tsx).

import type { Words } from './i18n';
import type { Lang } from './lang';

export async function readWords(lang: Lang): Promise<Words> {
  if (lang === 'fr') return (await import('./i18n-fr')).FR;
  if (lang === 'ar') return (await import('./i18n-ar')).AR;
  return (await import('./i18n-en')).EN;
}
