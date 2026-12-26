// The extension's script on the Raynlens site itself: it keeps the cars followed there for the alert of their turn in the hall, which
// comes with the site closed too (watched.ts). It shows nothing and reads nothing else.

import { SITE_WATCHED_KEY } from './keep';
import { keepWatched } from './watched';

keepWatched(SITE_WATCHED_KEY);
