// The iPhone's script, one file the Raynlens server gives out (scripts/build-phone.mjs, server/src/web.ts phoneScript). « Userscripts », a
// free app for Safari, runs it on the pages of the houses whose sites let no program in, and on the Raynlens site itself. It does there what
// the extension does on a computer to feed the site, for the team alone: the cars of the lists it opens.

import { onHouse } from './house';
import { onRaynlens } from './site';
import { SITE } from './version';

/** Of a script the app has run twice, the first works. */
const world = globalThis as { raynlensPhone?: true };
if (!world.raynlensPhone) {
  world.raynlensPhone = true;
  void (location.href.startsWith(SITE) ? onRaynlens() : onHouse());
}
