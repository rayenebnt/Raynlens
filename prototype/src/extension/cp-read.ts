// Copart's pages, read in the visitor's own browser: the car of a page, and the cars of its lists (its live sales: cp-room.ts). Those in the Emirates only,
// and facts of the cars only, with the address of their photo, as the page shows them to anyone. Never the chassis number, though a car's page writes the
// beginning of it; nor what a page says of its visitor: their account, their deposit, their watchlist, their own bids; nor the
// data the page keeps for its own script.
//
// A fact is what follows its own label, in English: the page in another language, the site's own Arabic or one the browser
// translates it into, is not read, and says so (`unread`).

import { categoryOf, countedOf, cpLotOf, IN_UAE, isCpArabic, isCpPhoto, keysOf, whenOf, wholeIn, type CpCategory } from './cp';

/** A car as the extension sends it to the server, which checks each field again (collector/src/copart.ts). */
export interface CpSeen {
  lot: number;
  /** "2020 TOYOTA COROLLA". */
  name: string;
  km: number | null;
  category: CpCategory;
  /** "INSURANCE FULL TITLE-DUBAI", "COURT-BANK VEHICLE". */
  note: string | null;
  body: string | null;
  color: string | null;
  keys: boolean | null;
  /** The damage it is declared with. Null when it is not known. */
  damage: string[] | null;
  /** What Copart checked on it: "Run and Drive". */
  state: string[];
  /** VAT applies to its price. Null when it is not known: a list does not say. */
  vat: boolean | null;
  /** AED: the best bid placed online, 0 with none yet. Null when it is not known. */
  bid: number | null;
  /** UTC: when its sale starts. */
  at: string | null;
  /** Since when the page shows it in that sale (look.ts), ms, by the browser's clock: one left open for days says an old one. */
  read?: number;
  /** The yard it stands in. */
  place: string | null;
  /** Its place in the order of the sale, which its own page does not give; null until Copart has set it. */
  run: number | null;
  /** The lane of the sale it comes up on, "lane-a": the page of the live sale alone says it. */
  lane: string | null;
  photos: number;
  /** Copart alone delivers it. */
  delivered: boolean;
  /** Read on its own page, which says more than its row in a list. */
  page: boolean;
  /** Read on the page of its live sale, which gives no date. */
  live?: true;
}

export interface CpCard {
  seen: CpSeen;
  /** Its photo, a small one, which would not hold the badge of a car. */
  photo: Element;
  /** The address of that photo at Copart's own photo server; null when it has none there. */
  picture: string | null;
  /** Its name, the link to its page or what holds it: the badge goes under it. */
  name: Element;
  /** The link to its page, followed when the reader asks for the car in the panel. */
  link: HTMLAnchorElement;
}

export interface CpRead {
  /** The car of the page, when it is the page of a car in the Emirates and its facts show. */
  car: CpSeen | null;
  /** The page is that of a car in Oman or Bahrain: nothing of it is read. */
  abroad: boolean;
  /** The page shows cars in a language its labels are not known in. */
  unread: boolean;
  /** The address of its large photo, the first of the page, at Copart's own photo server. */
  picture: string | null;
  /** Where the page shows the car's bid. */
  spots: Element[];
  /** The cars of the page's list. */
  cards: CpCard[];
  /** The lots of all its rows, those Raynlens leaves alone among them. */
  lots: number[];
  /** How many lots the list counts, on all its pages; null when it does not say. */
  total: number | null;
  /** Where another of its pages is picked, at its foot. */
  foot: Element | null;
}
/** A page that shows none of this. */
export const NO_CP: CpRead = { car: null, abroad: false, unread: false, picture: null, spots: [], cards: [], lots: [], total: null, foot: null };

/** A piece of text of the page, as it is written, and the element it is in. */
interface Piece {
  text: string;
  el: Element;
}

export const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
/** « N/A », « - »: nothing. */
export const valueOf = (s: string | undefined): string | null => (s && !/^(?:n\/?a|none|unknown|[-\u2013\u2014.]+)$/i.test(s) ? s : null);

/** What never holds the car's facts: the site's own frame, what the visitor fills in, and the other cars under this one. */
const ASIDE = 'script, style, noscript, template, svg, nav, footer, input, textarea, select, [hidden], copart-lot-recommendations, .recommendations-widget';
/** The chassis number, whole or in part. */
const CHASSIS = 'vin-vrn-masking, [class*="vin-"], [id^="vin" i], [id*="-vin" i], [id*="_vin" i]';

/** The texts of a block, in their order. */
function piecesOf(root: Element): Piece[] {
  const out: Piece[] = [];
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => {
    if (n.nodeType !== Node.ELEMENT_NODE) return /\S/.test(n.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    const e = n as Element;
    return e.matches(ASIDE) || e.matches(CHASSIS) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.parentElement) out.push({ text: tidy(n.nodeValue), el: n.parentElement });
  return out;
}

/** The labels read, as the pages write them, a colon after them or not. Any other label ends the value before it. */
const LABELS = {
  lot: /^lot\s*(?:number|#)$/i,
  sale: /^sale\s+date$/i,
  place: /^location$/i,
  category: /^category$/i,
  km: /^odometer$/i,
  keys: /^has\s+keys?$/i,
  damage: /^primary\s+damage$/i,
  damage2: /^secondary\s+damage$/i,
  body: /^body\s+(?:style|type)$/i,
  color: /^colou?r$/i,
  state: /^highlights?$/i,
  note: /^special\s+notes?$/i,
  delivery: /^exclusive\s+delivery$/i,
  left: /^auction\s+(?:countdown|in)$/i,
  bid: /^current\s+bid$/i,
  run: /^item\s*#$/i,
} as const;
type Label = keyof typeof LABELS;
const NAMES = Object.keys(LABELS) as Label[];
/** Labels whose value is not read. */
const OTHER =
  /^(?:vin|sale\s+name|minimum\s+bid|starting\s+bid|bidding\s+increment|additional\s+information|estimated\s+retail\s+value|(?:engine|transmission|fuel|drive|drive\s*line|drive\s*train)(?:\s+(?:type|size))?|cylinders?)$/i;

const bare = (text: string) => text.replace(/\s*:$/, '');
const labelOf = (text: string): Label | null => {
  if (text.length > 24) return null;
  const name = bare(text);
  return NAMES.find((n) => LABELS[n].test(name)) ?? null;
};
const isLabel = (text: string) => labelOf(text) !== null || (text.length <= 32 && OTHER.test(bare(text)));

/** What follows each label of a block, up to the next one: the first time it is given. */
function saidIn(pieces: Piece[], most = 8): Partial<Record<Label, Piece[]>> {
  const said: Partial<Record<Label, Piece[]>> = {};
  pieces.forEach((p, i) => {
    const name = labelOf(p.text);
    if (!name || said[name]) return;
    const value: Piece[] = [];
    for (const next of pieces.slice(i + 1, i + 1 + most)) {
      if (isLabel(next.text)) break;
      value.push(next);
    }
    if (value.length) said[name] = value;
  });
  return said;
}
const first = (value: Piece[] | undefined): string | null => valueOf(value?.[0]?.text);
/** What comes just after a label, each time a block gives it. */
const after = (pieces: Piece[], name: Label): string[] => pieces.flatMap((p, i) => (labelOf(p.text) === name && pieces[i + 1] ? [pieces[i + 1].text] : []));

/** An amount and its currency: « د.إ », « 12,000 », « AED », whole or in pieces. Null when it is not one. */
function amountIn(value: Piece[] | undefined): { aed: number | null; code: string | null } {
  let aed: number | null = null;
  for (const { text } of value?.slice(0, 4) ?? []) {
    const code = /\b(AED|OMR|BHD|USD)$/i.exec(text)?.[1]?.toUpperCase() ?? null;
    aed ??= wholeIn(code ? text.slice(0, -3) : text);
    if (aed !== null && code) return { aed: code === 'AED' ? aed : null, code };
  }
  return { aed, code: null };
}

/** « 12 »: a place in the order of the sale. « 0 »: none was given yet. */
export const runIn = (text: string | null): number | null => (text && /^[1-9]\d{0,3}$/.test(text) ? Number(text) : null);

/** The address of a photo at Copart's own photo server; null for a picture kept elsewhere: an icon, or what stands in for none. */
export const addressOf = (image: HTMLImageElement | null | undefined): string | null =>
  image ? ([image.currentSrc, image.src, image.dataset.src].find(isCpPhoto) ?? null) : null;
/** The large photo of a car's page, else the first of those under it. */
const pictureOf = (doc: Document): string | null =>
  [...doc.querySelectorAll<HTMLImageElement>('img#zoomImgElement, #media-container-box img')].map(addressOf).find((a) => a !== null) ?? null;

/** A car's name as the site writes it: its year, then its make and model. */
export const NAME = /^(?:19|20)\d\d\s+\S.{1,70}$/;
/** What Copart checked on the car. The other highlights are of the sale (VAT), or of its photos. */
export const CHECKED = /^(?:run\s+(?:and|&)\s+drive|engine\s+start\s+program|starts?\b.*)$/i;
const VAT = /^vat\s+to\s+be\s+applied/i;

/** The page of a car: its facts, null while they do not show, or 'abroad'. */
function carOf(doc: Document, lot: number, pieces: Piece[], since: Since): CpSeen | 'abroad' | null {
  const said = saidIn(pieces);
  // The site goes from one car to the next without a new page: until its number changes too, the page shows the one before.
  const number = first(said.lot)?.replace(/^#\s*/, '');
  if (number ? number !== String(lot) : !doc.querySelector(`[class~="data-lot-${lot}"]`)) return null;
  const name = [...doc.querySelectorAll('h1')].map((h) => tidy(h.textContent)).find((t) => NAME.test(t));
  if (!name) return null;
  const category = categoryOf(first(said.category) ?? '');
  const place = first(said.place);
  const flag = /(?:^|\/)([a-z]{2})\.svg/i.exec([...doc.querySelectorAll('img[class*="flag"]')].map((i) => i.getAttribute('src')).join(' '))?.[1]?.toLowerCase();
  const { aed, code } = amountIn(said.bid);
  // Where it stands: by the flag beside its yard, else by its currency, else by the yard's name. Null while none of them shows.
  const here = flag ? flag === 'ae' : code ? code === 'AED' : place && IN_UAE.test(place);
  if (category === 'other' || here === false) return 'abroad';
  if (!category || !here) return null;
  const marks = (said.state ?? []).map((p) => p.text);
  const damage = [first(said.damage), first(said.damage2)].filter((d) => d !== null);
  return {
    lot,
    name,
    km: wholeIn(first(said.km) ?? ''),
    category,
    note: first(said.note),
    body: first(said.body),
    color: first(said.color),
    // Said twice: in a sentence, then among its facts.
    keys: after(pieces, 'keys').map(keysOf).find((k) => k !== null) ?? null,
    damage: said.damage || damage.length ? damage : null,
    state: marks.filter((m) => CHECKED.test(m)),
    vat: marks.some((m) => VAT.test(m)),
    bid: aed,
    at: whenOf(said.sale?.map((p) => p.text).join(' ') ?? '') ?? startIn(first(said.left), since),
    place,
    run: null,
    lane: null,
    photos: Number(/^\d+\s*\/\s*(\d{1,3})$/.exec(tidy(doc.querySelector('#viewAllImagesBtn')?.textContent))?.[1] ?? 0),
    delivered: /exclusively\s+by\s+copart/i.test(said.delivery?.map((p) => p.text).join(' ') ?? ''),
    page: true,
  };
}

/** The foot of a list, which shows its lots a page at a time: « Showing 1 to 20 of 45 entries », then its other pages. */
function footOf(doc: Document): Pick<CpRead, 'total' | 'foot'> {
  const said = [...doc.querySelectorAll('[class*="paginator-current"]')].flatMap((el) => {
    const total = wholeIn(/\bof\s+([\d,]+)\s+entries\b/i.exec(tidy(el.textContent))?.[1] ?? '');
    return total ? [{ total, foot: el.parentElement }] : [];
  });
  return said.at(-1) ?? { total: null, foot: null };
}

/** A row of a list: its car, in the Emirates; null for any other. */
function rowOf(row: Element, since: Since): CpCard | null {
  const links = [...row.querySelectorAll<HTMLAnchorElement>('a[href*="/lot/"]')].filter((a) => cpLotOf(a.href) !== null);
  const lot = links.length ? cpLotOf(links[0].href) : null;
  const photo = links.map((a) => a.querySelector('img')).find((i) => !!i) ?? row.querySelector('img');
  if (lot === null || !photo || links.some((a) => cpLotOf(a.href) !== lot)) return null;
  const pieces = piecesOf(row);
  const named = pieces.find((p) => NAME.test(p.text));
  const at = pieces.findIndex((p) => categoryOf(p.text));
  const category = at < 0 ? null : categoryOf(pieces[at].text);
  if (!named || !category || category === 'other') return null;
  const said = saidIn(pieces);
  const { aed, code } = amountIn(said.bid);
  if (code && code !== 'AED') return null;
  // Its state in a few words, under its category: its damage, then whether its key is there.
  const cell = pieces[at].el.closest('td') ?? row;
  const state = pieces.slice(at + 1).filter((p) => cell.contains(p.el));
  const place = row.querySelector('[class*="yard_location"]');
  const left = pieces.map((p) => /auction\s+in\s+(\d.*)/i.exec(p.text)?.[1]).find((x) => !!x) ?? first(said.left);
  return {
    seen: {
      lot,
      name: named.text,
      km: wholeIn(first(said.km) ?? ''),
      category,
      note: null,
      body: null,
      color: null,
      keys: state.map((p) => keysOf(p.text)).find((k) => k !== null) ?? null,
      damage: state.flatMap((p) => (keysOf(p.text) === null && valueOf(p.text) ? [p.text] : [])),
      state: [...row.querySelectorAll('img[alt]')].map((i) => tidy(i.getAttribute('alt')).replace(/\s+icon$/i, '')).filter((s) => CHECKED.test(s)),
      vat: null,
      bid: aed,
      at: startIn(left, since),
      place: valueOf(tidy(place?.textContent)),
      run: runIn(first(said.run)),
      lane: null,
      photos: 0,
      delivered: false,
      page: false,
    },
    photo,
    picture: addressOf(photo),
    name: named.el.closest('a') ?? named.el,
    link: links[0],
  };
}

/** The words of the page are not the site's English ones: it is in Arabic, or the browser translates it. */
const isOther = (doc: Document, url: string) =>
  isCpArabic(url) || !/^en\b/i.test(doc.documentElement.lang || 'en') || doc.documentElement.className.includes('translated') || doc.querySelector('body font') !== null;

/** When the page first showed the time left before a sale, ms; null when nobody was looking then. */
export type Since = (left: string) => number | null;
/** When a sale starts, by the time left before it. */
function startIn(left: string | null | undefined, since: Since): string | null {
  const at = left ? since(left) : null;
  return left && at !== null ? countedOf(left, at) : null;
}

/** What a page of Copart shows. */
export function readCp(doc: Document, url: string, since: Since): CpRead {
  const lot = cpLotOf(url);
  if (!doc.body) return NO_CP;
  if (lot !== null) {
    const pieces = piecesOf(doc.body);
    const car = carOf(doc, lot, pieces, since);
    if (car === 'abroad') return { ...NO_CP, abroad: true };
    if (!car) return { ...NO_CP, unread: isOther(doc, url) && [...doc.querySelectorAll('h1')].some((h) => NAME.test(tidy(h.textContent))) };
    // Each time it is written: a page may hold one for each of its layouts.
    const spots = pieces.flatMap((p, i) => (labelOf(p.text) === 'bid' ? (pieces.slice(i + 1, i + 4).find((x) => wholeIn(x.text) !== null)?.el ?? []) : []));
    return { ...NO_CP, car, picture: pictureOf(doc), spots };
  }
  const rows = [...doc.querySelectorAll('tr')].filter((r) => r.querySelector('a[href*="/lot/"]'));
  const cards = new Map<number, CpCard>();
  for (const row of rows) {
    const card = rowOf(row, since);
    if (card && !cards.has(card.seen.lot)) cards.set(card.seen.lot, card);
  }
  const lots = new Set(rows.flatMap((r) => cpLotOf(r.querySelector<HTMLAnchorElement>('a[href*="/lot/"]')?.href) ?? []));
  return { ...NO_CP, cards: [...cards.values()], lots: [...lots], ...footOf(doc), unread: rows.length > 0 && !cards.size && isOther(doc, url) };
}
