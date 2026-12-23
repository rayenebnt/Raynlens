// Al Qaryah's live room, read in the visitor's own browser: the car on the block of each lane it shows (its run number, which
// is its « Sequence No », its name and year, its lot number) and the highest bid. As soon as a car is sold or left aside, the
// room shows the next one.
//
// Never read: who bids (« Auction History »), the visitor's own bids, limit and account, nor the chassis number, which has the
// row under the lot number's. No button of the room is ever touched.

import type { Room } from './messages';
import { latinDigits, roomAmount, wholeIn } from './room';

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The head of each lane: the place and the lane, the car, its run number, one under the other. */
const HEAD = 'ul.auction-join-details';

/** Whether the page shows a live room, whatever its address. */
export const hasAqRoom = (doc: Document) => doc.querySelector(HEAD) !== null;

/** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
export const isAqTranslated = (doc: Document) => doc.querySelector(`${HEAD} font`) !== null;

/** The car's lot number: the first row of its sheet (« Lot Number »), when its sheet is the tab that shows: the other tabs are
 *  about other cars. Its label is looked at first; in another language, the row is known by its place. */
function lotIn(room: Element): number | null {
  const sheet = room.querySelector('.car-discription');
  if (!sheet?.querySelector('ul.tab-view > li:first-child.active')) return null;
  const cells = sheet.querySelector('table tr')?.querySelectorAll(':scope > td');
  if (cells?.length !== 2) return null;
  const label = tidy(cells[0].textContent);
  if (/[a-z]/i.test(label) && !/^lot\b/i.test(label)) return null;
  const lot = latinDigits(tidy(cells[1].textContent));
  return /^\d{1,8}$/.test(lot) && Number(lot) > 0 ? Number(lot) : null;
}

/** The car on the block of each lane the room shows. */
export function readAqRooms(doc: Document): Room[] {
  return [...doc.querySelectorAll(HEAD)].flatMap((head): Room[] => {
    const [place, car, turn] = head.querySelectorAll(':scope > li');
    const run = wholeIn(turn?.textContent ?? '');
    if (!place || !car || run === null) return [];
    const room = head.closest('app-single-join-auction-view') ?? head.closest('.auction-join-wpr') ?? doc.body;
    const lane = place.querySelector('span');
    // "2021 Jeep Cherokee".
    const title = tidy(car.textContent);
    const named = /^((?:19|20)\d\d)\s+(.+)$/.exec(latinDigits(title));
    const amount = roomAmount(tidy(room.querySelector('.current-bid h2')?.textContent));
    return [
      {
        branch: tidy([...place.childNodes].filter((n) => n !== lane && n.nodeType !== Node.COMMENT_NODE).map((n) => n.textContent).join(' ')) || null,
        lane: tidy(lane?.textContent).replace(/[()]/g, '') || null,
        run,
        lot: lotIn(room),
        name: (named ? named[2] : title) || null,
        year: named ? Number(named[1]) : null,
        amount,
        aed: amount === null ? null : true,
        // The room lists the cars to come in another tab: every car of a sale has its place in the run order already.
        next: [],
        whole: false,
      },
    ];
  });
}
