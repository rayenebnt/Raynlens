// Al Qaryah's live room, read in the visitor's own browser: the car on the block of each lane it shows (its run number, which
// is its « Sequence No », its name and year, its lot number, its photo), the highest bid, whether the seller has yet to accept
// it, and what the car's sheet says of it: its damage first, which its card in the lists does not show. As soon as a car is sold or left aside, the room shows the next one.
//
// Its sales go on several lanes at the same time, each with its own block. The room shows one lane over the whole page, or, once
// its reader has joined others (« Expand workspace »), a card for each, side by side.
//
// Never read: who bids (« Auction History », « Bidding »), the visitor's own bids, limit and account, nor whether they are
// outbid; nor the chassis number, which has the row under the lot number's, and part of it the head of a card. No button of the
// room is ever touched, nor another lane joined.

import { laneIn } from '../lib/block';
import { isAqPhoto } from './aq';
import { meterIn, word, type AqSeen } from './aq-read';
import { isPrayer, latinDigits, photoToTell, roomAmount, wholeIn, type Pause, type Room } from './room';

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** One lane over the whole page. Its head: the place and the lane, the car, its run number, one under the other. */
const HEAD = 'ul.auction-join-details';
/** Several lanes: the card of each. */
const CARD = 'app-auction-join-card-view .auction-card';
/** What the head of a card says of the sale and its lane, "Onsite & Online Auction (Friday)(lane-a)", and the car's run number.
 *  Between them stands the end of the chassis number: the head is never read as a whole. */
const TITLE = '.auction-header .auction-badge';
const TURN = '.auction-header .badge';

/** Whether the page shows a live room, whatever its address. */
export const hasAqRoom = (doc: Document) => doc.querySelector(`${HEAD}, ${CARD}`) !== null;

/** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
export const isAqTranslated = (doc: Document) => doc.querySelector(`${HEAD} font, ${CARD} ${TITLE} font`) !== null;

/** The car on the block of a lane. */
interface Shown {
  /** The part of the page the lane has. */
  room: Element;
  /** The yard, "ACA - Ind 2": a card does not name it. */
  branch: string | null;
  /** "lane-a". */
  lane: string | null;
  run: number | null;
  /** "2021 Jeep Cherokee". */
  title: string | null;
}

/** A text that may hold a chassis number, or part of one: a long word of letters with several figures, stars in place of others. */
const MAY_BE_VIN = /[*#]|\bvin\b|\b(?=(?:[a-z]*\d){3})[a-z0-9]{11,}\b/i;
/** The name of the car a part of the page is for; nothing of a text that may hold a chassis number. */
const titleIn = (e: Element | null | undefined) => {
  const title = tidy(e?.textContent);
  return !title || MAY_BE_VIN.test(title) ? null : title;
};
/** "(lane-a)" as "lane-a". */
const laneText = (e: Element | null | undefined) => tidy(e?.textContent).replace(/[()]/g, '') || null;

/** The lanes the page shows. */
function shownIn(doc: Document): Shown[] {
  const wide = [...doc.querySelectorAll(HEAD)].flatMap((head): Shown[] => {
    const [place, car, turn] = head.querySelectorAll(':scope > li');
    if (!place || !car) return [];
    const lane = place.querySelector('span');
    return [
      {
        room: head.closest('app-single-join-auction-view') ?? head.closest('.auction-join-wpr') ?? doc.body,
        branch: tidy([...place.childNodes].filter((n) => n !== lane && n.nodeType !== Node.COMMENT_NODE).map((n) => n.textContent).join(' ')) || null,
        lane: laneText(lane),
        run: wholeIn(turn?.textContent ?? ''),
        title: titleIn(car),
      },
    ];
  });
  const cards = [...doc.querySelectorAll(CARD)].map(
    (room): Shown => ({
      room,
      branch: null,
      lane: laneText(room.querySelector(`${TITLE} span`)),
      run: wholeIn(room.querySelector(TURN)?.textContent ?? ''),
      // On the photo.
      title: titleIn(room.querySelector('.image-box .car-description-chip')),
    }),
  );
  return [...wide, ...cards];
}

const cellsOf = (row: Element | null | undefined) => {
  const cells = row?.querySelectorAll(':scope > td');
  return cells?.length === 2 ? ([cells[0], cells[1]] as const) : null;
};
const isLotRow = (row: Element) => /^lot\b/i.test(tidy(cellsOf(row)?.[0].textContent));

/** The rows of the car's sheet, when it is the tab that shows: the other tabs are about other cars. In a card, it is known by its
 *  row of the lot number. */
function sheetIn(room: Element): Element[] {
  if (room.matches(CARD)) {
    const sheet = [...room.querySelectorAll('table')].find((t) => [...t.querySelectorAll('tr')].some(isLotRow));
    return [...(sheet?.querySelectorAll('tr') ?? [])];
  }
  const sheet = room.querySelector('.car-discription');
  return sheet?.querySelector('ul.tab-view > li:first-child.active') ? [...sheet.querySelectorAll('table tr')] : [];
}

/** The car's lot number: the row « Lot Number » of its sheet, the first one. Its label is looked at first; in another language,
 *  the row is known by its place. */
function lotIn(room: Element): number | null {
  const rows = sheetIn(room);
  const cells = cellsOf(rows.find(isLotRow) ?? (room.matches(CARD) ? null : rows[0]));
  if (!cells) return null;
  const label = tidy(cells[0].textContent);
  if (/[a-z]/i.test(label) && !/^lot\b/i.test(label)) return null;
  const lot = latinDigits(tidy(cells[1].textContent));
  return /^\d{1,8}$/.test(lot) && Number(lot) > 0 ? Number(lot) : null;
}

/** The car's photo: over the whole page, the first of its small ones; in a card, the one it shows. Never a text beside it. */
function photoIn(room: Element): string | null {
  const image = room.querySelector<HTMLImageElement>(room.matches(CARD) ? '.image-box img.vehicle-carousel-image' : '.slider-thumbnail img') ?? room.querySelector<HTMLImageElement>('img.carImgZoomIn');
  return photoToTell(image && [image.src, image.currentSrc].find(isAqPhoto));
}

/** The mark the room lays on the car's photo: red, « Under Approval », while the seller has yet to accept the highest bid; green
 *  once it is accepted. In other words than these, it says nothing. */
function greenIn(room: Element): boolean | null {
  const mark = room.querySelector<HTMLElement>('.slider-details-wpr .chip, .image-box .chip-red, .image-box .chip-green');
  if (!mark?.getClientRects().length) return null;
  const words = tidy(mark.textContent);
  if (mark.classList.contains('chip-red')) return /^under approval\b/i.test(words) ? false : null;
  return mark.classList.contains('chip-green') && /^approved\b/i.test(words) ? true : null;
}

/** During a pause, its card takes the place of the bid's, and gives no end. */
function pauseIn(room: Element): Pause | null {
  const card = room.querySelector('.pause-bid');
  return card?.getClientRects().length ? { prayer: isPrayer(tidy(card.textContent)), until: null } : null;
}

/** The car on the block of each lane the room shows. */
export function readAqRooms(doc: Document): Room[] {
  return shownIn(doc).flatMap(({ room, branch, lane, run, title }): Room[] => {
    if (run === null) return [];
    const named = /^((?:19|20)\d\d)\s+(.+)$/.exec(latinDigits(title ?? ''));
    const amount = roomAmount(tidy(room.querySelector('.current-bid h2, .bid-box .price')?.textContent));
    return [
      {
        branch,
        lane,
        run,
        lot: lotIn(room),
        name: named ? named[2] : title,
        year: named ? Number(named[1]) : null,
        photo: photoIn(room),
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
  return shownIn(doc).flatMap(({ room, lane, run, title: name }): AqSeen[] => {
    const lot = lotIn(room);
    if (lot === null || !name) return [];
    const said: Partial<Record<Row, string>> = {};
    for (const line of sheetIn(room)) {
      const cells = cellsOf(line);
      const label = tidy(cells?.[0].textContent).toLowerCase();
      const row = cells && Object.hasOwn(ROWS, label) ? ROWS[label as keyof typeof ROWS] : undefined;
      if (cells && row) said[row] ??= latinDigits(tidy(cells[1].textContent));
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
        run,
        lane: run === null ? null : laneIn(lane),
        photos: 0,
        photo: null,
        url: null,
        room: true,
      },
    ];
  });
}
