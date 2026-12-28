// The Raynlens team's code as this browser keeps it for the pages of the site (extension/remembered.ts): the extension writes it there, and so
// does the page « Raynlens on iPhone » (screens/Phone.tsx). Without it, nothing of the site speaks of what feeds it.

import { devCodeOf } from '../extension/keep';
import { COPY_KEY } from '../extension/remembered';
import { load } from './saved';

/** That code; '' without one. */
export const teamCode = (): string => devCodeOf(load<{ code?: unknown } | null>(COPY_KEY, null)?.code);
