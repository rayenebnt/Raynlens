// Marhaba's live room, read in the visitor's own browser: the car on the block of each sale it shows (its run number, name and year, its
// photo), the highest bid, the hall's light, the cars it lists next, its pause, and that the sale is over. For the extension's script
// (content.ts) and the iPhone's (../phone/live.ts), whose pages it is read from as they change.
//
// Never read: who bids, the visitor's own bids and account, nor what the page keeps without showing it. No button is ever touched.

import { cameUp } from '../lib/block';
import type { EndSaid } from './hall';
import { MH_LINK, mhLotIdOf, mhRoomOf } from './mh';
import { countdownIn, isMhPhoto, isPrayer, latinDigits, pauseEnd, photoToTell, roomAmount, wholeIn, type Pause, type Room } from './room';

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
/** Laid out, not hidden by the site's styles at this width of window. */
const shown = (e: Element) => e.getClientRects().length > 0;

/** The title of the car on a room's block: a heading whose first piece is the button with its run number, then the
 *  car's name and year. Known by its shape, not by its words, which the browser may translate. */
function blockHeads(): HTMLHeadingElement[] {
  return [...document.querySelectorAll<HTMLHeadingElement>('h3')].filter((h) => {
    const run = h.firstElementChild;
    return run?.localName === 'button' && wholeIn(run.textContent ?? '') !== null && shown(h);
  });
}

/** A room's highest bid: the figure right after the currency's sign, outside any button (the "Bid" button shows the
 *  next bid, the amount the visitor would offer). */
const BID_FIGURE = 'span[class*="Poppins"]';
function bidFigures(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(BID_FIGURE)].filter((el) => {
    const sign = el.previousElementSibling?.localName;
    return (sign === 'svg' || sign === 'img') && !el.closest('button') && roomAmount(el.textContent ?? '') !== null;
  });
}

/** Whether the hall's light is green: the room then lays a green label ("PURE SALE") over the bid, for everyone. Known by its
 *  shape, not by its words, which the browser may translate. Not lit, there is none. Never the colour of the bid's own card,
 *  which says how the visitor's own bids stand. */
const greenOver = (figure: Element, room: Element) =>
  [...room.querySelectorAll<HTMLElement>('output[class*="emerald"]')].some((el) => !!el.parentElement?.contains(figure) && shown(el));

/** The photo of the car on a room's block: the first of its slider, which is the car's in the lists too, whichever the slider shows
 *  now. */
const photoIn = (room: Element) => {
  const src = room.querySelector<HTMLImageElement>('[class*="main-swiper"] img')?.src;
  return photoToTell(src && isMhPhoto(src) ? src : null);
};

/** The header of a room: the branch's name, beside its auction and run lists. */
const ROOM_HEAD = 'h2 a[href*="/auctions/view-run-list"], h2 a[href*="/auctions/view-auction-list"]';

/** The cars a room lists after the one on its block, in its order ("Upcoming Vehicles", and how many): links to their pages,
 *  each with its place on its photo. A car that leaves the sale leaves the list. */
function upcomingIn(room: Element): { next: number[]; whole: boolean } {
  const out = new Set<number>();
  for (const link of room.querySelectorAll<HTMLAnchorElement>(MH_LINK)) {
    const id = mhLotIdOf(link.href);
    const place = id && [...link.querySelectorAll('span')].some((el) => /^\d{1,4}$/.test(latinDigits(el.textContent ?? '').trim()));
    if (place) out.add(Number(id.slice('mh-'.length)));
  }
  const title = [...room.querySelectorAll('h2, h3, h4')].find((el) => /^\s*upcoming vehicles\b/i.test(el.textContent ?? ''));
  const count = /(\d{1,4})\s*$/.exec(latinDigits(title?.parentElement?.textContent ?? ''));
  return { next: [...out], whole: out.size > 0 && !!count && Number(count[1]) === out.size };
}

/** Reads the rooms of a page, from one look to the next: one reader for each page. */
export function mhRooms(): () => Room[] {
  /** The car on each room's block as last read, its number at the house, and the cars then to come, by the room's place on the
   *  page. */
  const lastBlocks = new Map<number, { car: string; run: number; lot: number | null; next: number[] }>();

  /** The number at the house of the car on a room's block, which its title does not give: that of the car which left the list of
   *  the cars to come as this one came up. Null on a page just opened, until the next car. */
  function numberIn(i: number, run: number | null, title: string, next: number[]): number | null {
    if (run === null) return null;
    const car = `${run} ${title}`;
    const was = lastBlocks.get(i);
    const same = was?.car === car;
    const lot = !was ? null : same ? was.lot : cameUp(was.next, next, run - was.run);
    lastBlocks.set(i, { car, run, lot, next: same && !next.length ? was.next : next });
    return lot;
  }

  /** The end of each room's pause as last read, by the room's place on the page. */
  const pauseEnds = new Map<number, number | null>();

  /** The pause a room shows over its bid: what it is for ("Prayer Break"), then "Resume In:" and a countdown. */
  function pauseIn(room: Element, i: number, now = Date.now()): Pause | null {
    for (const el of room.querySelectorAll<HTMLElement>('p + div')) {
      const left = countdownIn(tidy(el.textContent));
      if (left === null || !/^resumes? in\b/i.test(tidy(el.previousElementSibling?.textContent)) || !shown(el)) continue;
      const until = pauseEnd(pauseEnds.get(i) ?? null, left, now);
      pauseEnds.set(i, until);
      return { prayer: isPrayer(tidy(el.parentElement?.parentElement?.querySelector('h1, h2, h3')?.textContent)), until };
    }
    pauseEnds.delete(i);
    return null;
  }

  /**
   * Each sale the live room shows: the car on the block (run number, name, year, photo) and its highest bid, in dirhams only (the
   * dirham's sign is drawn; another currency's is a picture, as Oman's rial), the hall's light, the cars to come, and its pause.
   * Up from the car's title, the room's bid, then its header: never past a box that holds another sale's title.
   */
  function readRooms(): Room[] {
    const heads = blockHeads();
    return heads.map((h, i) => {
      const runText = h.firstElementChild?.textContent ?? '';
      const title = tidy((h.textContent ?? '').replace(runText, ' '));
      const named = /^(.*?)\s*\b((?:19|20)\d\d)$/.exec(latinDigits(title));
      let figures: HTMLElement[] = [];
      let branch: string | null = null;
      let room: Element = h;
      for (let up = h.parentElement; up && up !== document.body; up = up.parentElement) {
        if (heads.some((other) => other !== h && up.contains(other))) break;
        room = up;
        if (!figures.length) figures = bidFigures(up);
        const head = up.querySelector(ROOM_HEAD)?.closest('h2');
        if (head) {
          branch = tidy(head.querySelector('button')?.textContent) || null;
          break;
        }
      }
      const figure = figures.length === 1 ? figures[0] : null;
      const aed = figure ? figure.previousElementSibling?.localName === 'svg' : null;
      const run = wholeIn(runText);
      const coming = upcomingIn(room);
      return {
        branch,
        lane: null,
        run,
        lot: numberIn(i, run, title, coming.next),
        name: (named ? named[1] : title) || null,
        year: named ? Number(named[2]) : null,
        photo: photoIn(room),
        amount: figure && aed ? roomAmount(figure.textContent ?? '') : null,
        aed,
        green: figure ? greenOver(figure, room) : null,
        ...coming,
        pause: pauseIn(room, i),
      };
    });
  }

  return readRooms;
}

/** What the page says of an end, when it shows no car on a block, in the site's own words, in English whatever its language: that the sale
 *  of its room is over; or, where its rooms open, that no sale is live. Its countdown says "Auction Ended" too, alone, once the announced
 *  end is past, while the sale goes on: that says nothing. */
export function mhEndSaid(): EndSaid | null {
  const says = (title: string, words: RegExp) =>
    [...document.querySelectorAll('h1, h2')].some(
      (h) => shown(h) && tidy(h.textContent).toLowerCase() === title && [...(h.parentElement?.querySelectorAll('p') ?? [])].some((p) => words.test(tidy(p.textContent))),
    );
  if (says('auction ended', /^thank you for joining\b/i)) return 'room';
  if (says('no live auctions', /^there are no auctions currently running\b/i)) return mhRoomOf(location.href) ? 'room' : 'all';
  return null;
}

/** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
export const isMhTranslated = (doc: Document) => doc.querySelector('h3 > button font, h3 > font') !== null;
