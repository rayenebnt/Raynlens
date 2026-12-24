// Al Qaryah's live room, read in the visitor's own browser: the car on the block of each lane it shows (its run number, which
// is its « Sequence No », its name and year, its lot number), the highest bid, whether the seller has yet to accept it, and what
// the car's sheet says of it: its damage first, which its card in the lists does not show. As soon as a car is sold or left aside, the room shows the next one.
//
// Never read: who bids (« Auction History »), the visitor's own bids, limit and account, nor the chassis number, which has the
// row under the lot number's. No button of the room is ever touched.

import { meterIn, word, type AqSeen } from './aq-read';
import { isPrayer, latinDigits, roomAmount, wholeIn, type Pause, type Room } from './room';

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The head of each lane: the place and the lane, the car, its run number, one under the other. */
const HEAD = 'ul.auction-join-details';

/** Whether the page shows a live room, whatever its address. */
export const hasAqRoom = (doc: Document) => doc.querySelector(HEAD) !== null;

/** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
export const isAqTranslated = (doc: Document) => doc.querySelector(`${HEAD} font`) !== null;

/** The part of the page a lane has. */
const roomOf = (head: Element, doc: Document): Element => head.closest('app-single-join-auction-view') ?? head.closest('.auction-join-wpr') ?? doc.body;

/** The car's sheet, when it is the tab that shows: the other tabs are about other cars. */
function sheetIn(room: Element): Element | null {
  const sheet = room.querySelector('.car-discription');
  return sheet?.querySelector('ul.tab-view > li:first-child.active') ? sheet : null;
}

/** The car's lot number: the first row of its sheet (« Lot Number »). Its label is looked at first; in another language, the
 *  row is known by its place. */
function lotIn(room: Element): number | null {
  const cells = sheetIn(room)?.querySelector('table tr')?.querySelectorAll(':scope > td');
  if (cells?.length !== 2) return null;
  const label = tidy(cells[0].textContent);
  if (/[a-z]/i.test(label) && !/^lot\b/i.test(label)) return null;
  const lot = latinDigits(tidy(cells[1].textContent));
  return /^\d{1,8}$/.test(lot) && Number(lot) > 0 ? Number(lot) : null;
}

/** The mark the room lays on the car's photo: red, « Under Approval », while the seller has yet to accept the highest bid; green
 *  once it is accepted. In other words than these, it says nothing. */
function greenIn(room: Element): boolean | null {
  const mark = room.querySelector<HTMLElement>('.slider-details-wpr .chip');
  if (!mark?.getClientRects().length) return null;
  const words = tidy(mark.textContent);
  if (mark.classList.contains('chip-red')) return /^under approval\b/i.test(words) ? false : null;
  return mark.classList.contains('chip-green') && /^approved\b/i.test(words) ? true : null;
}

/** During a pause, its card takes the place of the bid's, and gives no end. */
function pauseIn(room: Element): Pause | null {
  const card = room.querySelector('.bid-info.pause-bid');
  return card?.getClientRects().length ? { prayer: isPrayer(tidy(card.textContent)), until: null } : null;
}

/** The car on the block of each lane the room shows. */
export function readAqRooms(doc: Document): Room[] {
  return [...doc.querySelectorAll(HEAD)].flatMap((head): Room[] => {
    const [place, car, turn] = head.querySelectorAll(':scope > li');
    const run = wholeIn(turn?.textContent ?? '');
    if (!place || !car || run === null) return [];
    const room = roomOf(head, doc);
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
        green: greenIn(room),
        // The room lists the cars to come in another tab: every car of a sale has its place in the run order already.
        next: [],
        whole: false,
        pause: pauseIn(room),
      },
    ];
  });
}

/** The rows of the sheet read for the car's worth, by their label. The value of any other row is never read: the second is the
 *  chassis number. */
const ROWS = {
  mileage: 'meter',
  'key available': 'keys',
  'body type': 'body',
  transmission: 'gearbox',
  'fuel type': 'fuel',
  'exterior color': 'color',
  'start code': 'state',
  'primary damage': 'damage1',
  'secondary damage': 'damage2',
  remarks: 'remarks',
} as const;
type Row = (typeof ROWS)[keyof typeof ROWS];

/** What the sheet of the car on each block says of it: its damage above all. None in another language than English, whose rows
 *  are not known, nor while another tab shows. */
export function readAqSheets(doc: Document): AqSeen[] {
  if (isAqTranslated(doc)) return [];
  return [...doc.querySelectorAll(HEAD)].flatMap((head): AqSeen[] => {
    const [, car, turn] = head.querySelectorAll(':scope > li');
    const room = roomOf(head, doc);
    const name = tidy(car?.textContent);
    const lot = lotIn(room);
    if (lot === null || !name) return [];
    const said: Partial<Record<Row, string>> = {};
    for (const line of sheetIn(room)?.querySelectorAll('table tr') ?? []) {
      const cells = line.querySelectorAll(':scope > td');
      const label = tidy(cells[0]?.textContent).toLowerCase();
      const row = cells.length === 2 && Object.hasOwn(ROWS, label) ? ROWS[label as keyof typeof ROWS] : undefined;
      if (row) said[row] ??= latinDigits(tidy(cells[1].textContent));
    }
    const declared = [said.damage1, said.damage2, said.remarks];
    if (declared.every((x) => x === undefined)) return [];
    const state = word(said.state);
    return [
      {
        lot,
        name,
        ...(meterIn(said.meter ?? '') ?? { odometer: null, unit: null }),
        fuel: word(said.fuel),
        body: word(said.body),
        gearbox: word(said.gearbox),
        color: word(said.color),
        keys: /^yes$/i.test(said.keys ?? '') ? true : /^no$/i.test(said.keys ?? '') ? false : null,
        damage: declared.flatMap((x) => word(x) ?? []),
        state: state ? [state] : [],
        start: null,
        prebid: null,
        sale: null,
        run: wholeIn(turn?.textContent ?? ''),
        photos: 0,
        photo: null,
        url: null,
        room: true,
      },
    ];
  });
}
