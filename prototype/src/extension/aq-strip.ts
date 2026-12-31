// The strip of cars at the foot of an Al Qaryah car's page: the others of its sale, a few at a time. The site loads the photo
// of a card once it comes into view, and the strip's arrows bring them group after group. When the reader asks for the sale's
// photos (content.ts addPhotos), each group with one still to add is brought into view in turn, as the arrows would, until it
// is there. From an iPhone (../phone/house.ts), the whole list of a sale is gone through the same way, a card at a time.

import { aqPhotoOf } from './aq';

const GROUP = '.carousel-item';
const PICTURE = '.product-item .product-image img';

/** The groups of the strip, in order; none when the page has no strip of cars. */
export function groupsOf(doc: Document): HTMLElement[] {
  const strip = [...doc.querySelectorAll('.carousel')].find((c) => c.querySelector(`${GROUP} ${PICTURE}`));
  return strip ? [...strip.querySelectorAll<HTMLElement>(GROUP)] : [];
}

/** The cards of a list, which has no strip: each is a group of its own. */
export const cardsOf = (doc: Document): HTMLElement[] => [...doc.querySelectorAll<HTMLElement>('.product-item')];

/** Shows one group: the site hides all those of a strip but the active one. */
const show = (groups: HTMLElement[], at: number) => groups.forEach((g, i) => g.matches(GROUP) && g.classList.toggle('active', i === at));

/** The photos of a group's cars. */
const picturesOf = (group: HTMLElement) => [...group.querySelectorAll<HTMLImageElement>(PICTURE)];

/** Nothing more to wait for: its photo is there, or the site is done with it (the classes of its image loader). It shows no photo of the car
 *  then: it has none yet, or its photo did not load, which the site does not try again. */
export const isSettled = (img: HTMLImageElement) => aqPhotoOf(img) !== null || /(?:^|\s)ng-(?:failed-)?lazyloaded(?:\s|$)/.test(img.className);

const isInView = (img: HTMLImageElement) => {
  const r = img.getBoundingClientRect();
  return r.height > 0 && r.top < window.innerHeight - 24 && r.bottom > 24;
};

const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

/** How long a group waits for its photos, ms: the first time it is shown, then once more. Those of a slow site come while the
 *  next groups show. */
const WAITS_MS = [1_500, 4_000];
const LOOK_MS = 60;
/** Not a single photo came in so long: the site gives none for now. */
const NONE_MS = 12_000;

export interface Pass {
  /** What to go through: the strip's groups, or a list's cards. */
  groups?: typeof groupsOf;
  /** Whether the photo of this image is still to add. */
  wanted: (img: HTMLImageElement) => boolean;
  /** So many groups are done, of so many. */
  step: (done: number, of: number) => void;
  /** The reader had enough. */
  stopped: () => boolean;
  /** They went to another page, which is left as it is. */
  left: () => boolean;
}

/**
 * Goes through the groups with a photo still to add, then once more through those where it did not come; then puts the strip and
 * the page back where they were. False when the site gave no photo at all.
 */
export async function passStrip(o: Pass): Promise<boolean> {
  const all = o.groups ?? groupsOf;
  const from = { left: window.scrollX, top: window.scrollY, behavior: 'instant' as const };
  const over = () => o.stopped() || o.left();
  // An arrow just clicked: the strip ends its move first.
  for (let i = 0; i < 20 && document.querySelector('.carousel-item-next, .carousel-item-prev'); i += 1) await pause(50);
  let groups = all(document);
  const first = Math.max(0, groups.findIndex((g) => g.classList.contains('active')));
  groups[first]?.scrollIntoView({ block: 'center', behavior: 'instant' });
  const isMissing = (img: HTMLImageElement) => !isSettled(img) && o.wanted(img);
  const settled = () => groups.reduce((n, g) => n + picturesOf(g).filter(isSettled).length, 0);
  const some = groups.some((g) => picturesOf(g).some(isMissing));
  let came = settled();
  let gave = false;
  /** How long no photo has come, ms. The time the tab is hidden does not count: nothing loads then. */
  let idle = 0;
  const dead = () => idle >= NONE_MS;

  /** Brings the photos of the group shown into view until those missing are there, or so many ms have passed. */
  const wait = async (group: HTMLElement, ms: number) => {
    let left = ms;
    let last = performance.now();
    for (let look = 0; left > 0 && !dead() && group.isConnected && !over(); look += 1) {
      const rest = picturesOf(group).filter(isMissing);
      if (!rest.length) return;
      // A narrow window stacks a group's cars: those out of view come into it in their turn. The event is for a loader that
      // looks at what is in view only when the page moves.
      if (!document.hidden) {
        const img = rest[Math.floor(look / 4) % rest.length];
        if (!isInView(img)) img.scrollIntoView({ block: 'center', behavior: 'instant' });
        window.dispatchEvent(new Event('scroll'));
      }
      await pause(LOOK_MS);
      const now = performance.now();
      const passed = document.hidden ? 0 : Math.min(now - last, 500);
      last = now;
      left -= passed;
      idle += passed;
      const n = settled();
      if (n > came) {
        idle = 0;
        gave = true;
      }
      came = n;
    }
  };

  let done = 0;
  let again = 0;
  for (const ms of WAITS_MS) {
    for (let at = 0; at < groups.length && !dead() && !over(); ) {
      const group = groups[at];
      if (picturesOf(group).some(isMissing)) {
        show(groups, at);
        await wait(group, ms);
        groups = all(document);
        // The site wrote its strip anew meanwhile: the same group once more.
        if (!group.isConnected && again < 2) {
          again += 1;
          continue;
        }
      }
      again = 0;
      at += 1;
      done = Math.max(done, at);
      if (!over()) o.step(done, groups.length);
    }
  }
  if (!o.left()) {
    show(groups, Math.min(first, groups.length - 1));
    window.scrollTo(from);
  }
  return !some || gave || settled() > came;
}
