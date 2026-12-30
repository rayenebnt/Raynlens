// Gulf Cars Auction's live room, read in the visitor's own browser: the car on its block (its place in the sale, its name and year), the
// highest bid on it, the hall's light, the cars listed next, and the sale's break. For the extension's script (content.ts), whose page it is
// read from as it changes.
//
// The room gives no number of a car but its place in the sale's order ("Sequence # 023"): the Raynlens server, which reads the house's list,
// knows the car by it (server/src/halls.ts numbered). Everything there changes at once with the car.
//
// Never read: who bids (the "Online Bid By …" over the amount beyond its first words, the flag beside it, the list of the bids), the reader's
// own bids and what the room says of them, the chassis number in the car's details, nor what the seller asks or the car is worth, which the
// room tells some of its readers. No button is ever touched.

import { holdsChassis, isPrayer, latinDigits, pauseEnd, roomAmount, type Pause, type Room } from './room';

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
/** Laid out, not hidden by the site's styles at this width of window. */
const shown = (e: Element) => e.getClientRects().length > 0;

/** A car's place in the sale's order, as the room writes it: "Sequence # 023" in its header, "Sequence #: 024" on a car to come. */
const PLACE = /^[^\d#]*#\s*:?\s*(\d{1,4})$/;
function placeIn(e: Element): number | null {
  const n = Number(PLACE.exec(latinDigits(tidy(e.textContent)))?.[1] ?? 0);
  return n > 0 ? n : null;
}

/** What the amount is, by the first words over it: the highest bid, made in the hall or online; or the price to start from, while nobody has
 *  bid. */
const HIGHEST = /^(?:onsite|online) bid\b/i;
const START = /^starting bid$/i;
const AED = /\s*AED$/;

/** The green line under the amount, which everyone has in the same colour: "car is on green light", in other words to the one who wins. */
const GREEN = ':scope > p[class*="#005f33"]';

/** The break laid over the room: what it is for ("Prayer Break"), then "Resume In: 1 hours 12 minutes 30 seconds", with the parts it needs. */
const RESUMES = /^resumes? in\s*:?\s*/i;
function leftIn(text: string): number | null {
  const m = /^(?:(\d+)\s*hours?)?\s*(?:(\d+)\s*minutes?)?\s*(?:(\d+)\s*seconds?)?$/i.exec(latinDigits(text));
  const [hours, minutes, seconds] = (m ?? []).slice(1).map((n) => Number(n ?? 0));
  return m?.[0] ? ((hours! * 60 + minutes!) * 60 + seconds!) * 1000 : null;
}

/** Reads the room of a page, from one look to the next: one reader for each page. */
export function gcRooms(): () => Room[] {
  /** The end of the break as last read. */
  let end: number | null = null;

  function pauseNow(now: number): Pause | null {
    const line = [...document.querySelectorAll('h4')].find((h) => RESUMES.test(tidy(h.textContent)) && shown(h));
    if (!line) {
      end = null;
      return null;
    }
    end = pauseEnd(end, leftIn(tidy(line.textContent).replace(RESUMES, '')), now);
    return { prayer: isPrayer(tidy(line.parentElement?.querySelector('h4')?.textContent)), until: end };
  }

  /**
   * The sale the room shows. None when it shows several, which its reader may have it do: nothing on the page says which sale each is of. None
   * either while the words over the amount are not the house's own, as in a page the browser translates: it would not be known whether
   * somebody has bid.
   */
  return function readRooms(now = Date.now()): Room[] {
    const heads = [...document.querySelectorAll('h4')].filter((h) => placeIn(h) !== null && shown(h));
    const figures = [...document.querySelectorAll('h3')].filter((h) => AED.test(tidy(h.textContent)) && shown(h));
    if (heads.length !== 1 || figures.length !== 1) return [];
    const figure = figures[0]!;
    const words = tidy(figure.previousElementSibling?.textContent);
    const amount = START.test(words) ? null : HIGHEST.test(words) ? roomAmount(tidy(figure.textContent).replace(AED, '')) : undefined;
    // An amount that cannot be read is not the same as no bid.
    if (amount === undefined || (amount === null && !START.test(words))) return [];
    const block = figure.parentElement!;
    const title = tidy(block.parentElement?.querySelector(':scope > h4')?.textContent);
    const named = holdsChassis(title) ? null : /^((?:19|20)\d\d)\s+(.+)$/.exec(latinDigits(title));
    // At the hammer, what the hall says of the car stands in the ring over its amount.
    const said = tidy(block.querySelector('div.font-bold')?.textContent).toLowerCase();
    const coming = [...document.querySelectorAll('h6')].find((h) => /^upcoming lots$/i.test(tidy(h.textContent)) && shown(h))?.parentElement;
    return [
      {
        branch: null,
        lane: null,
        run: placeIn(heads[0]!),
        lot: null,
        name: named?.[2] ?? null,
        year: named ? Number(named[1]) : null,
        photo: null,
        amount,
        aed: true,
        green: said === 'sold' ? true : said === 'sold on approval' ? false : block.querySelector(GREEN) !== null,
        next: [...(coming?.querySelectorAll('p') ?? [])].flatMap((p) => placeIn(p) ?? []),
        whole: false,
        pause: pauseNow(now),
      },
    ];
  };
}

/** Its room says that the sale is over ("Auction Ended : …"). */
export const isGcOver = (doc: Document): boolean => [...doc.querySelectorAll('h4')].some((h) => /^auction ended\b/i.test(tidy(h.textContent)));

/** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
export const isGcTranslated = (doc: Document) => doc.querySelector('h3 > font, h4 > font') !== null;
