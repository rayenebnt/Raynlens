// The letters of the first page, asked for as the app's code starts to run (start.tsx): they come while the page is worked
// out, and not once it is drawn. (styles/fonts.ts has them; the page never waits for them.)

import { keptLang } from './lang';

const sample = keptLang() === 'ar' ? 'aا' : 'a';
for (const weight of [400, 500, 600, 700]) document.fonts?.load(`${weight} 1em Rubik`, sample).catch(() => {});
