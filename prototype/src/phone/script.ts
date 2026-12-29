// The iPhone's script, one file the Raynlens server gives out (scripts/build-phone.mjs, server/src/web.ts phoneScript). « Userscripts », a
// free app for Safari, runs it on the pages of the houses and of the two sites of ads whose sites let no program in, and on the Raynlens site
// itself. It does there what the extension does on a computer to feed the site, for the team alone: the cars of the lists it opens, the live
// sales it has on its screen, and the ads of the pages it opens.

import { adSiteOf } from '../extension/ads';
import { isCpLive } from '../extension/cp';
import { onAds } from './ads';
import { onHouse } from './house';
import { onRaynlens } from './site';
import { SITE } from './version';

/** Of a script the app has run twice, the first works. */
const world = globalThis as { raynlensPhone?: true };
/** Copart's live page stands in a frame of its site; any other frame is left alone. */
const isOurs = window.top === window.self || isCpLive(location.href);
if (isOurs && !world.raynlensPhone) {
  world.raynlensPhone = true;
  void (location.href.startsWith(SITE) ? onRaynlens() : adSiteOf(location.href) ? onAds() : onHouse());
}
