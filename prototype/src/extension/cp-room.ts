// Copart's live sales, read in the visitor's own browser. On each lane their page shows: the car on the block (its run number, which is
// its « Item », its name and year, its lot number), the highest bid, whether it sells without a minimum or its seller has the last word,
// and the cars to come, in their order, with the facts the page gives of each. As soon as a car is sold or left aside, the page shows the
// next one.
//
// That page stands in a frame of « Join Auctions » (cp.ts). It shows the lane its visitor joined, and the others they add, side by side. It
// sells in Oman and Bahrain too: their lanes are left alone.
//
// Never read: who bids, nor where from, which the dial writes over the amount and a list gives of the bids before; the visitor's own bids,
// status and watchlist; the chassis and registration numbers, part of which stand among the car's details; the house's free notes on the car.
// Once the visitor filters the cars to come, the list is theirs: it is not read either. No button of the page is ever touched, nor a lane
// joined or left.

import { cpLotOf, isUaeYard, keysOf, liveCategoryOf, wholeIn as amountIn } from './cp';
import { addressOf, CHECKED, NAME, runIn, tidy, valueOf, type CpSeen } from './cp-read';
import { isPrayer, wholeIn, type Pause, type Room } from './room';

/** The part of the page a lane has, named by its yard's number and its letter: "widget-COPARTUK470E". */
const PART = '[id^="widget-COPART"]';
const PART_NAME = /^widget-COPART[A-Z]*(\d{3})([A-Z])$/;

interface Lane {
  part: Element;
  /** "lane-a". */
  name: string;
  /** It sells in the Emirates; null while nothing tells. */
  here: boolean | null;
}

/** The words of an element: whole in its title when the page cuts them. */
const said = (e: Element | null | undefined) => tidy(e?.getAttribute('title')) || tidy(e?.textContent);
/** The same, of an element or of the first one in it that has a title. */
const saidIn = (e: Element | null | undefined) => said(e?.matches('[title]') ? e : (e?.querySelector('[title]') ?? e));
const shows = (e: Element | null) => !!e?.getClientRects().length;
/** The number of the car a part of the page is for, by the link to its page. */
const lotIn = (e: Element) => [...e.querySelectorAll<HTMLAnchorElement>('a[href*="/lot/"]')].map((a) => cpLotOf(a.href)).find((lot) => lot !== null) ?? null;

/** The lanes the page shows, whatever the country. */
function lanesIn(doc: Document): Lane[] {
  return [...doc.querySelectorAll(PART)].flatMap((part): Lane[] => {
    const [, yard, letter] = PART_NAME.exec(part.id) ?? [];
    if (!yard || !letter) return [];
    // A yard not known here: by the category of the car on its block.
    const category = liveCategoryOf(saidIn(part.querySelector('[id^="copart-CATEGORY_"]')));
    return [{ part, name: `lane-${letter.toLowerCase()}`, here: isUaeYard(yard) ?? (category && category !== 'other') }];
  });
}

/** The car on the block of a lane. */
interface Block {
  head: Element;
  lot: number | null;
  /** "2020 TOYOTA COROLLA". */
  name: string;
  run: number | null;
}
function blockIn(part: Element): Block | null {
  const head = part.querySelector('[id^="lotDesc-"]');
  if (!head) return null;
  // « Lot », a link, then « Item ».
  const pairs = [...head.querySelectorAll('.itempair')].filter((p) => !p.querySelector('a'));
  return {
    head,
    lot: lotIn(head),
    name: said(head.querySelector('.titlelbl[title]')),
    run: pairs.map((p) => runIn(tidy(p.querySelector('.txtvalue')?.textContent))).find((run) => run !== null) ?? null,
  };
}

/** The highest bid: the large figures of the dial. The small words over and under them are not looked at. */
function bidIn(part: Element): number | null {
  const [bid, other] = new Set([...part.querySelectorAll('bidding-dialer-refactor svg text[y="65"]')].map((t) => amountIn(tidy(t.textContent))));
  return bid && other === undefined ? bid : null;
}

/** What the page says of the car's sale. « Pure Sale »: no minimum, the highest bid wins. « On Reserve », « On Minimum Bid », « On Approval »:
 *  its seller has the last word. */
const lightOf = (words: string): boolean | null =>
  /^pure\s+sale\b|\breserve\s+(?:is\s+|has\s+been\s+)?met\b/i.test(words)
    ? true
    : /^on\s+(?:reserve|minimum\s+bid|approval)\b|\bnot\s+(?:yet\s+)?(?:been\s+)?met\b/i.test(words)
      ? false
      : null;

/** What the page says over a lane it stops following: a pause of the sale; else its own connection is lost, and what it shows of the lane may no
 *  longer be true. */
const PAUSED = /\bpaus|\bbreak\b|\bresum|\bsuspend/i;
const messageOf = (part: Element) => [...part.querySelectorAll('.paused-message')].filter(shows).map((e) => tidy(e.textContent)).join(' ');
function isCut(part: Element): boolean {
  const words = messageOf(part);
  return [...part.querySelectorAll('.reconnectMessage')].some(shows) || (words !== '' && !PAUSED.test(words));
}
function pauseIn(part: Element): Pause | null {
  const words = messageOf(part);
  return PAUSED.test(words) ? { prayer: isPrayer(words), until: null } : null;
}

/** The cars to come on a lane, as the page lists them for everyone: none once its visitor filters them. `whole`: as many as it counts, « 12
 *  Left », the one on the block among them. */
function comingIn(part: Element, lot: number | null): { areas: Element[]; next: number[]; whole: boolean } {
  const areas = [...part.querySelectorAll('future-lot-area')];
  const next = [...new Set(areas.flatMap((a) => lotIn(a) ?? []))].filter((n) => n !== lot);
  const left = [...part.querySelectorAll('[class*="widgetheader-right"] .header-left-title')].map((e) => wholeIn(tidy(e.textContent))).find((n) => n !== null) ?? null;
  const whole = left !== null && (next.length ? left === next.length + 1 : left <= 1);
  // Its first choice shows them all.
  const filters = [...part.querySelectorAll<HTMLSelectElement>('[class*="widgetheader-right"] select')].map((s) => s.selectedIndex);
  const all = filters.every((i) => i <= 0) && (whole || filters.includes(0));
  return all ? { areas, next, whole } : { areas: [], next: [], whole: false };
}

/** What the page shows of its sales. `lanes`: how many it has, whatever the country; `abroad`: none of them is in the Emirates; `letters`:
 *  those that may be, with a car on their block or not. */
export interface CpLive {
  lanes: number;
  abroad: boolean;
  letters: string[];
  /** The browser translates the page: the site's later changes to the words it swapped can go unseen. */
  translated: boolean;
  /** The car on the block of each lane of the Emirates. */
  rooms: Room[];
}

export function readCpLive(doc: Document): CpLive {
  const lanes = lanesIn(doc);
  return {
    lanes: lanes.length,
    abroad: lanes.length > 0 && lanes.every((l) => l.here === false),
    letters: [...new Set(lanes.flatMap((l) => (l.here === false ? [] : [l.name.slice(-1)])))],
    translated: /\btranslated-(?:ltr|rtl)\b/.test(doc.documentElement.className) || doc.querySelector(`${PART} font`) !== null,
    rooms: lanes.flatMap(({ part, name: lane, here }): Room[] => {
      const block = here && !isCut(part) ? blockIn(part) : null;
      if (!block || block.run === null) return [];
      const { run, lot, name } = block;
      const named = /^((?:19|20)\d\d)\s+(.+)$/.exec(name);
      const amount = bidIn(part);
      const mark = part.querySelector(lot === null ? '[id^="lotStatus-"]' : `[id="lotStatus-${lot}"]`);
      const { next, whole } = comingIn(part, lot);
      return [
        {
          branch: null,
          lane,
          run,
          lot,
          name: named?.[2] ?? (name || null),
          year: named ? Number(named[1]) : null,
          // Its photo goes with its facts (readCpCars), the only way it can reach the Raynlens site (photos.ts).
          photo: null,
          amount,
          aed: amount === null ? null : true,
          green: lightOf(said(mark)),
          next,
          whole,
          pause: pauseIn(part),
        },
      ];
    }),
  };
}

/** A car of a live sale, and the address of its photo at Copart's own photo server. */
export interface CpLiveCar {
  seen: CpSeen;
  picture: string | null;
}

/** What Copart checked on the car, by its icons. */
const checksIn = (e: Element) => [...new Set([...e.querySelectorAll('lot-icon-lights [title]')].map(said))].filter((s) => CHECKED.test(s));

/** The rows of the details of the car on the block that are read, by their label, in English. The value of any other is not looked at: the
 *  registration and chassis numbers stand among them. */
const ROWS: Record<string, 'place' | 'category' | 'damage1' | 'damage2' | 'km' | 'keys' | 'body' | 'color' | 'note'> = {
  location: 'place',
  category: 'category',
  'primary dmg': 'damage1',
  'secondary dmg': 'damage2',
  odometer: 'km',
  keys: 'keys',
  'body style': 'body',
  colour: 'color',
  'special note': 'note',
};
/** Its first row, without a label. */
const VAT = /^vat\s+(?:will|to)\s+be\s+applied/i;

/** The facts of the car on the block of a lane; null when the page does not give them, in another language say. */
function carOn(part: Element, lane: string): CpLiveCar | null {
  const block = blockIn(part);
  const is: Partial<Record<(typeof ROWS)[string], string | null>> = {};
  let vat = false;
  for (const row of part.querySelectorAll('[id^="lot-details-wrapper-"] .itemrow')) {
    const label = tidy(row.querySelector('label')?.textContent).replace(/\s*:$/, '').toLowerCase();
    const name = Object.hasOwn(ROWS, label) ? ROWS[label] : undefined;
    if (name) is[name] ??= valueOf(saidIn(row.querySelector('.txtvalue')));
    else if (!label && VAT.test(tidy(row.querySelector('.txtvalue')?.textContent))) vat = true;
  }
  const category = liveCategoryOf(is.category ?? '');
  if (!block || block.lot === null || !NAME.test(block.name) || !category || category === 'other') return null;
  const photos = [...part.querySelectorAll<HTMLImageElement>('image-carousel img')];
  return {
    seen: {
      lot: block.lot,
      name: block.name,
      km: amountIn(is.km ?? ''),
      category,
      note: is.note ?? null,
      body: is.body ?? null,
      color: is.color ?? null,
      keys: keysOf(is.keys ?? ''),
      damage: is.damage1 === undefined ? null : [is.damage1, is.damage2].flatMap((d) => d ?? []),
      state: checksIn(block.head),
      vat,
      // The bid on the dial is followed apart: this one is the best before the car's turn.
      bid: null,
      at: null,
      place: is.place ?? null,
      run: block.run,
      lane,
      photos: 0,
      delivered: false,
      page: false,
      live: true,
    },
    picture: photos.map(addressOf).find((a) => a !== null) ?? null,
  };
}

/** The value beside a label of a car to come. */
const beside = (labels: Element[], label: RegExp) => valueOf(said(labels.find((e) => label.test(tidy(e.textContent)))?.nextElementSibling));

/** The facts of a car to come. */
function carTo(area: Element, lane: string): CpLiveCar | null {
  const lot = lotIn(area);
  const name = said(area.querySelector('.lot-detail p[title]'));
  const category = [...area.querySelectorAll('.lot-detail span[title]')].map((e) => liveCategoryOf(said(e))).find((c) => c !== null);
  if (lot === null || !NAME.test(name) || !category || category === 'other') return null;
  const labels = [...area.querySelectorAll('.lot-detail .lbltext, .txtlbl span')];
  return {
    seen: {
      lot,
      name,
      km: amountIn(beside(labels, /^odo/i) ?? ''),
      category,
      note: null,
      body: null,
      color: null,
      keys: null,
      damage: null,
      state: checksIn(area),
      vat: null,
      bid: amountIn(beside(labels, /^current\s+bid/i) ?? ''),
      at: null,
      place: null,
      run: runIn(beside(labels, /^item/i)),
      lane,
      photos: 0,
      delivered: false,
      page: false,
      live: true,
    },
    picture: addressOf(area.querySelector('img')),
  };
}

/** The cars of the lanes of the Emirates: those on the blocks first, then, unless `blocks` alone are asked for, those to come. */
export function readCpCars(doc: Document, blocks: boolean): CpLiveCar[] {
  const lanes = lanesIn(doc).filter((l) => l.here);
  const on = lanes.flatMap(({ part, name }) => carOn(part, name) ?? []);
  const to = blocks ? [] : lanes.flatMap(({ part, name }) => comingIn(part, blockIn(part)?.lot ?? null).areas.flatMap((a) => carTo(a, name) ?? []));
  return [...on, ...to];
}
