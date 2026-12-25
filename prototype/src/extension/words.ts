// The texts of the three languages, which the extension carries: for its box and its badges (content.ts), and for its panel
// (panel/main.tsx).

import { addWords } from '../lib/i18n';
import { AR } from '../lib/i18n-ar';
import { EN } from '../lib/i18n-en';
import { FR } from '../lib/i18n-fr';

addWords('en', EN);
addWords('fr', FR);
addWords('ar', AR);
