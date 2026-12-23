// The strip of cars at the foot of an Al Qaryah car's page: the others of its sale, a few at a time. The site loads the photo
// of a card once it comes into view, and the strip's arrows bring them group after group. When the reader asks for the sale's
// photos (content.ts addPhotos), each group is brought into view in turn, as the arrows would, until its photos are there.

import { aqPhotoOf } from './aq';

const GROUP = '.carousel-item';
const PICTURE = '.product-item .product-image img';

/** The groups of the strip, in order; none when the page has no strip of cars. */
export function groupsOf(doc: Document): HTMLElement[] {
  const strip = [...doc.querySelectorAll('.carousel')].find((c) => c.querySelector(`${GROUP} ${PICTURE}`));
  return strip ? [...strip.querySelectorAll<HTMLElement>(GROUP)] : [];
}

/** Shows one group: the site hides all of them but the active one. */
const show = (groups: HTMLElement[], at: number) => groups.forEach((g, i) => g.classList.toggle('active', i === at));

/** The photos of a group's cars. */
const picturesOf = (group: HTMLElement) => [...group.querySelectorAll<HTMLImageElement>(PICTURE)];

/** Nothing more to wait for: its photo is there, or the site is done with it (the classes of its image loader). */
const isSettled = (img: HTMLImageElement) => aqPhotoOf(img) !== null || /(?:^|\s)ng-(?:failed-)?lazyloaded(?:\s|$)/.test(img.className);

const isInView = (img: HTMLImageElement) => {
  const r = img.getBoundingClientRect();
  return r.height > 0 && r.top < window.innerHeight - 24 && r.bottom > 24;
};

const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

/** How long a group waits for its photos, ms. The time its tab is hidden does not count: nothing loads then. */
const WAIT_MS = 4_000;
const LOOK_MS = 60;
/** So many groups in a row without a single photo: the site gives none for now. */
const EMPTY = 3;

/** Brings the photos of the group shown into view until they are there; false when none came. */
async function wait(group: HTMLElement, stopped: () => boolean): Promise<boolean> {
  const images = picturesOf(group);
  let left = WAIT_MS;
  let last = performance.now();
  for (const img of images) {
    while (!isSettled(img) && left > 0 && group.isConnected && !stopped()) {
      // A narrow window stacks a group's cars: those below come into view in their turn. The event is for a loader that looks
      // at what is in view only when the page moves.
      if (!document.hidden) {
        if (!isInView(img)) img.scrollIntoView({ block: 'center', behavior: 'instant' });
        window.dispatchEvent(new Event('scroll'));
      }
      await pause(LOOK_MS);
      const now = performance.now();
      if (!document.hidden) left -= Math.min(now - last, 500);
      last = now;
    }
  }
  return images.some(isSettled);
}

/**
 * Goes once through the strip, then puts it and the page back where they were. `step`: a group is done, of so many;
 * `stopped`: the reader had enough; `left`: they went to another page, which is left as it is. False when the site gave no
 * photo, group after group.
 */
export async function passStrip(o: { step: (done: number, of: number) => void; stopped: () => boolean; left: () => boolean }): Promise<boolean> {
  const from = { left: window.scrollX, top: window.scrollY, behavior: 'instant' as const };
  const over = () => o.stopped() || o.left();
  // An arrow just clicked: the strip ends its move first.
  for (let i = 0; i < 20 && document.querySelector('.carousel-item-next, .carousel-item-prev'); i += 1) await pause(50);
  let groups = groupsOf(document);
  const first = Math.max(0, groups.findIndex((g) => g.classList.contains('active')));
  groups[first]?.scrollIntoView({ block: 'center', behavior: 'instant' });
  let empty = 0;
  let again = 0;
  for (let at = 0; at < groups.length && empty < EMPTY && !over(); ) {
    const group = groups[at];
    if (!picturesOf(group).every(isSettled)) {
      show(groups, at);
      empty = (await wait(group, over)) ? 0 : empty + 1;
      groups = groupsOf(document);
      // The site wrote its strip anew meanwhile: the same group once more.
      if (!group.isConnected && again < 2) {
        again += 1;
        continue;
      }
    }
    again = 0;
    at += 1;
    if (!over()) o.step(at, groups.length);
  }
  if (!o.left()) {
    show(groups, Math.min(first, groups.length - 1));
    window.scrollTo(from);
  }
  return empty < EMPTY;
}
