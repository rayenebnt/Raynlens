/// <reference types="chrome" />
// What Raynlens adds to the pages of Emirates Auction and of Marhaba Auctions: on the photo of each car of a list, its
// verdict; under the bid of a lot's page (on Marhaba, its starting price), its max bid, profit and score at the price the
// page shows now, with a button to the full analysis in the side panel. Both are drawn in shadow roots, so the site's
// styles and Raynlens's never meet, and the badges let every click through to the site. Nothing is sent anywhere: the
// figures come from the data inside the extension. On Marhaba, the page's address and starting price are all it reads;
// in its live room, the car on the block (its run number, name and year) and the highest bid, never who bids. On Al
// Wataneya, whose offers are sealed, the page's address only: the box gives the highest offer to make.

import css from './content.css?inline';
import { lotIdOf } from './ea';
import { isMhRoom, isMhUrl, mhLotIdOf, mhSaleIdOf } from './mh';
import { awObjOf, isAwUrl } from './aw';
import { atPrebid, markAt, priceOn, type Lite, type LiteLot, type LiteRepair, type Mark } from './lite';
import { isMessage, type Message, type PageInfo, type Room } from './messages';
import { parseState, readState, seesFigures, STATE_KEY, type ExtState } from './state';
import { BAND_PATH, LOGO_SVG } from '../lib/glyphs';
import { repairsSay, type Band } from '../lib/car';
import { isRtl, makeFmt, makeT, type Fmt, type T } from '../lib/i18n';
import { costLines, outlayAt, type CostBasis, type CostKey } from '../lib/money';
import { EXTENSION_SERVER, identicalTo } from '../lib/snapshot';
import { isStill, ROLL_MS } from '../lib/fx';

// ---------------------------------------------------------------- reading the page

/** The page is Marhaba's: its cars are read their own way (readMhLot, readMhCards). */
const ON_MH = isMhUrl(location.href);
/** The page is Al Wataneya's (readAwLot, readAwCards). */
const ON_AW = isAwUrl(location.href);
/** An Al Wataneya vehicle by its page's address: the data say which car its id is; a vehicle they do not hold (not a car,
 *  or listed since) gets nothing. */
const awKeyOf = (u: string) => {
  const obj = awObjOf(u);
  return obj ? (lite?.aw?.[obj] ?? null) : null;
};
/** The car an address opens, as the Raynlens data name it. */
const carIdOf = (u: string) => (ON_MH ? mhLotIdOf(u) : ON_AW ? awKeyOf(u) : lotIdOf(u));

/** The site's box of the bid on a lot's page: current price, minimum step, number of bids. */
const BID_BOX = '[data-onboarding="motorsdetails.bidding.info"]';
/** The same on a narrower window (below about 1,100 px, as with the side panel open on a laptop): a sheet held at the
 *  bottom of the window, with the current price, the number of bids and the time left. */
const BID_SHEET = '[data-onboarding="motorsdetails.bidding.info.mobile"]';
/** The lot's photos: on a narrower window, the box goes right under them. */
const PHOTOS = '[data-onboarding="motorsdetails.images.images"]';
const LOT_LINK = 'a[href*="/auctions/vehicles/"]';
/** A car's photo, from the site's image server (the icons of a card are not). */
const PHOTO = 'img[src*="/media/"]';

/** "42,400" → 42400; null when it is not an amount. Arabic-Indic digits too, should the site use them. */
function amount(text: string | null | undefined): number | null {
  const digits = (text ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[,\s\u00a0\u202f\u066c]/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** The first amount of an element: the site writes a hidden "AED" before each one. */
function priceIn(root: ParentNode): number | null {
  for (const label of root.querySelectorAll('.sr-only')) {
    const n = amount(label.nextElementSibling?.textContent);
    if (n !== null) return n;
  }
  return null;
}

/** The number of bids: beside its icon in the box, the one figure of its own in the sheet. */
function bidsIn(info: Element): number | null {
  const counts = info.querySelector('img[src*="/details/options/bid"]')?.parentElement?.querySelectorAll('p');
  if (counts?.length) return amount(counts[counts.length - 1].textContent);
  if (!info.matches(BID_SHEET)) return null;
  for (const p of info.querySelectorAll('p')) {
    const n = amount(p.textContent);
    if (n !== null) return n;
  }
  return null;
}

/** Laid out, not hidden by the site's styles at this width of window. */
const shown = (e: Element | null): e is Element => !!e && e.getClientRects().length > 0;

interface LotRead {
  bid: number | null;
  bids: number | null;
  /** The box goes right after it: the site's white card around the bid or, on a narrower window, the photos. */
  spot: Element | null;
  /** The page is in its narrower layout. */
  narrow: boolean;
}

function readLot(): LotRead {
  return ON_MH ? readMhLot() : ON_AW ? readAwLot() : readEaLot();
}

function readEaLot(): LotRead {
  const box = document.querySelector(BID_BOX);
  const sheet = document.querySelector(BID_SHEET);
  const photos = document.querySelector(PHOTOS);
  // The page holds both the box and the sheet, and shows one of them as the window is wide or narrow.
  const narrow = !shown(box) && shown(photos);
  const infos = (narrow ? [sheet, box] : [box, sheet]).filter((e): e is Element => !!e);
  const first = (read: (e: Element) => number | null) => infos.reduce<number | null>((n, e) => n ?? read(e), null);
  const spot = shown(box) ? cardAround(box) : narrow ? photos : null;
  return { bid: first(priceIn), bids: first(bidsIn), spot, narrow };
}

const isCard = (e: Element) => {
  const s = getComputedStyle(e);
  return s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent' && parseFloat(s.borderTopLeftRadius) > 0;
};
const sameBox = (a: DOMRect, b: DOMRect) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;

/** The first box around the bid with a background and round corners, and the wrappers of exactly its size. */
function cardAround(info: Element): Element | null {
  let card: Element | null = info;
  while (card && card !== document.body && !isCard(card)) card = card.parentElement;
  if (!card || card === document.body) return null;
  const r = card.getBoundingClientRect();
  if (r.width === 0) return card;
  for (let up = card.parentElement; up && up !== document.body && sameBox(up.getBoundingClientRect(), r); up = up.parentElement) card = up;
  return card;
}

interface CardRead {
  id: string;
  bid: number | null;
  /** The link around the car's photo: the badge goes just before it. */
  photo: Element;
}

/** The cars a page shows with their photo: a list, the lots of a sale, the similar lots under a lot. */
function readCards(current: string | null): CardRead[] {
  return ON_MH ? readMhCards(current) : ON_AW ? readAwCards(current) : readEaCards(current);
}

function readEaCards(current: string | null): CardRead[] {
  const cards = new Map<string, CardRead>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(LOT_LINK)) {
    const id = lotIdOf(link.href);
    if (!id || id === current || cards.has(id) || !link.querySelector(PHOTO)) continue;
    const card = cardOf(link, id);
    cards.set(id, { id, bid: card ? priceIn(card) : null, photo: link });
  }
  return [...cards.values()];
}

/** A list's card has the lot's id; elsewhere, the largest box around the link that shows this lot only. */
function cardOf(link: Element, id: string): Element | null {
  const byId = document.getElementById(`CARD_PRICE_${id}`);
  if (byId?.contains(link)) return byId;
  let card: Element = link;
  for (let i = 0; i < 8 && card.parentElement && card.parentElement !== document.body; i++) {
    const up: Element = card.parentElement;
    if ([...up.querySelectorAll<HTMLAnchorElement>(LOT_LINK)].some((a) => lotIdOf(a.href) !== id)) break;
    card = up;
  }
  return card === link ? null : card;
}

// Marhaba

/** An amount in dirhams as Marhaba writes it: "AED 45,500", or the figure first; the dirham's sign (U+20C3) as well. */
const MH_AED = /^(?:AED|د\.?\s?إ\.?|درهم|\u20c3)\s*([\d,\u0660-\u0669\u066c]+)$|^([\d,\u0660-\u0669\u066c]+)\s*(?:AED|د\.?\s?إ\.?|درهم|\u20c3)$/i;
const MH_LINK = 'a[href*="/vehicles/"]';
/** The starting price on a list's card: "Starting Bid 6,950", a sign of the dirham between them or not. */
const MH_CARD_START = /Starting Bid\D{0,4}?([\d,\u0660-\u0669\u066c]+)/i;

/** The lowest amount the bid box of the page has shown since it was opened: the visitor's own steps up do not count. */
let mhLow: { url: string; bid: number } | null = null;

/** The amounts in dirhams the page shows, in its order: the element that holds each, and the figure. */
function mhAmounts(): { el: Element; bid: number | null }[] {
  const out: { el: Element; bid: number | null }[] = [];
  const seen = new Set<Element>();
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (/[\d\u0660-\u0669]/.test(n.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  });
  for (let n = words.nextNode(); n; n = words.nextNode()) {
    // "AED" and the figure can be two pieces of text: up to the small element that holds both.
    let el = n.parentElement;
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text.length > 32) break;
      const m = MH_AED.exec(text);
      if (!m) continue;
      if (!seen.has(el) && shown(el)) {
        seen.add(el);
        out.push({ el, bid: amount(m[1] ?? m[2]) });
      }
      break;
    }
  }
  return out;
}

/** The amount sits in a small box with two buttons beside it, to step it down and up (a few levels up at most). */
function isStepper(el: Element): boolean {
  let e: Element | null = el.parentElement;
  for (let i = 0; e && i < 3; i++, e = e.parentElement) {
    if (e.querySelectorAll('button').length < 2) continue;
    return (e.textContent ?? '').replace(/\s+/g, ' ').trim().length <= 40;
  }
  return false;
}

/** The first block around the bid that also holds the car's photos. */
function mhBlock(el: Element): Element | null {
  for (let e = el.parentElement; e && e !== document.body; e = e.parentElement)
    for (const img of e.querySelectorAll('img')) if (img.getBoundingClientRect().width >= 300) return e;
  return null;
}

/**
 * A Marhaba car's page: the amount of its bid box, between the buttons that step it down and up (its starting price until
 * the visitor steps it up), and the block of the photos and the bid card, the box going right after it: below the
 * promotions Marhaba lays over the card. No bid box, no box: no other amount of the page is taken for the price.
 */
function readMhLot(): LotRead {
  const pick = mhAmounts().find((a) => isStepper(a.el));
  if (!pick) return { bid: null, bids: null, spot: null, narrow: false };
  let bid = pick.bid;
  if (bid !== null) {
    if (mhLow?.url === location.href) bid = Math.min(mhLow.bid, bid);
    mhLow = { url: location.href, bid };
  }
  return { bid, bids: null, spot: mhBlock(pick.el) ?? cardAround(pick.el) ?? pick.el, narrow: false };
}

/** The cars a Marhaba page shows with their photo: its lists, a sale's cars, the similar cars under a car. */
function readMhCards(current: string | null): CardRead[] {
  const cards = new Map<string, CardRead>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(MH_LINK)) {
    const id = mhLotIdOf(link.href);
    const img = link.querySelector('img');
    if (!id || id === current || cards.has(id) || !img || !shown(img)) continue;
    // The starting price its card shows, when it says one; else the one collected.
    const m = MH_CARD_START.exec((link.textContent ?? '').replace(/\s+/g, ' '));
    cards.set(id, { id, bid: m ? amount(m[1]) : null, photo: img });
  }
  return [...cards.values()];
}

// Al Wataneya

/** A link to a vehicle's page, as Al Wataneya's lists write it (vehicle-view-details) or not (awObjOf). */
const AW_LINK = 'a[href*="vehicle-view-details"], a[href*="vehicle-details"]';

/** The vehicle's largest photo shown: its gallery's main picture. */
function awMainPhoto(): HTMLImageElement | null {
  let best: HTMLImageElement | null = null;
  let area = 0;
  for (const img of document.querySelectorAll('img')) {
    const r = img.getBoundingClientRect();
    if (r.width < 240 || r.height < 120 || r.width * r.height <= area) continue;
    best = img;
    area = r.width * r.height;
  }
  return best;
}

/**
 * An Al Wataneya vehicle's page: no price to read (the offers are sealed). The box goes right under the block of the
 * main photo: the gallery, up to the largest box about its size. Not after the column around it, which also holds the
 * vehicle's description: the page orders its columns on screen, and the box would come first, above them all.
 */
function readAwLot(): LotRead {
  const photo = awMainPhoto();
  if (!photo) return { bid: null, bids: null, spot: null, narrow: false };
  const { width, height } = photo.getBoundingClientRect();
  let spot: Element = photo;
  for (let up = photo.parentElement; up && up !== document.body; up = up.parentElement) {
    const r = up.getBoundingClientRect();
    // Past the gallery (its photos and their thumbnails): the column, or the page.
    if (r.width > width * 1.35 || r.height > height * 1.6) break;
    spot = up;
  }
  return { bid: null, bids: null, spot, narrow: false };
}

/** The vehicles an Al Wataneya page shows with their photo: its lists. */
function readAwCards(current: string | null): CardRead[] {
  const cards = new Map<string, CardRead>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(AW_LINK)) {
    const id = awKeyOf(link.href);
    if (!id || id === current || cards.has(id)) continue;
    // The photo is inside the link, or in the card around it.
    let img = link.querySelector('img');
    for (let up: Element | null = link.parentElement, i = 0; !img && up && i < 4; up = up.parentElement, i++) {
      if ([...up.querySelectorAll<HTMLAnchorElement>(AW_LINK)].some((a) => awKeyOf(a.href) !== id)) break;
      img = up.querySelector('img');
    }
    if (!img || !shown(img)) continue;
    cards.set(id, { id, bid: null, photo: img });
  }
  return [...cards.values()];
}

// Marhaba's live room

/** Arabic-Indic and Persian digits as Latin ones. */
const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** The one whole number of a text: "Run# 76", "Course n° 76" once the browser translates it. Null with none or several. */
function wholeIn(text: string): number | null {
  const groups = latinDigits(text).match(/\d+/g);
  return groups?.length === 1 && groups[0].length <= 4 ? Number(groups[0]) : null;
}

/** An amount as the room writes it, in the visitor's own way of writing numbers (the site uses the browser's):
 *  "36,000", "36 000", "36.000", "36’000", "٣٦٬٠٠٠", "9500". Null for anything else, a decimal part included. */
function roomAmount(text: string): number | null {
  const t = latinDigits(text).trim();
  if (!/^(?:\d{1,3}(?:[\s\u00a0\u202f,.'\u2019\u066c]\d{2,3})+|\d+)$/.test(t)) return null;
  return Number(t.replace(/\D/g, ''));
}

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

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

/** The header of a room: the branch's name, beside its auction and run lists. */
const ROOM_HEAD = 'h2 a[href*="/auctions/view-run-list"], h2 a[href*="/auctions/view-auction-list"]';

/**
 * Each sale the live room shows: the car on the block (run number, name, year) and its highest bid, in dirhams only (the
 * dirham's sign is drawn; another currency's is a picture, as Oman's rial). Up from the car's title, the room's bid,
 * then its header: never past a box that holds another sale's title.
 */
function readRooms(): Room[] {
  const heads = blockHeads();
  return heads.map((h) => {
    const runText = h.firstElementChild?.textContent ?? '';
    const title = tidy((h.textContent ?? '').replace(runText, ' '));
    const named = /^(.*?)\s*\b((?:19|20)\d\d)$/.exec(latinDigits(title));
    let figures: HTMLElement[] = [];
    let branch: string | null = null;
    for (let up = h.parentElement; up && up !== document.body; up = up.parentElement) {
      if (heads.some((other) => other !== h && up.contains(other))) break;
      if (!figures.length) figures = bidFigures(up);
      const head = up.querySelector(ROOM_HEAD)?.closest('h2');
      if (head) {
        branch = tidy(head.querySelector('button')?.textContent) || null;
        break;
      }
    }
    const figure = figures.length === 1 ? figures[0] : null;
    const aed = figure ? figure.previousElementSibling?.localName === 'svg' : null;
    return {
      branch,
      run: wholeIn(runText),
      name: (named ? named[1] : title) || null,
      year: named ? Number(named[2]) : null,
      amount: figure && aed ? roomAmount(figure.textContent ?? '') : null,
      aed,
    };
  });
}

/** The browser translates the page: it then swaps the site's words for its own, and the site's later changes to them can
 *  go unseen. */
const translated = () => /\btranslated-(?:ltr|rtl)\b/.test(document.documentElement.className) || !!document.querySelector('h3 > button font, h3 > font');

/** What a page with cars and no car of its own shows: a Marhaba sale's page or live room, a list, or nothing of
 *  Raynlens's. */
function listed(url: string, cards: CardRead[]): PageInfo {
  const lots = cards.map(({ id, bid }) => ({ id, bid }));
  if (ON_MH && isMhRoom(url)) return { kind: 'room', url, rooms: readRooms(), translated: translated(), lots };
  const sale = ON_MH ? mhSaleIdOf(url) : null;
  if (sale !== null) return { kind: 'sale', url, sale, lots, block: null };
  return lots.length ? { kind: 'list', url, lots } : { kind: 'other', url };
}

/** What the page shows, for the side panel and the toolbar button. */
function pageNow(): PageInfo {
  const url = location.href;
  const id = carIdOf(url);
  if (id) {
    const { bid, bids } = readLot();
    return { kind: 'lot', url, id, bid, bids };
  }
  return listed(url, readCards(null));
}

// ---------------------------------------------------------------- this copy of the script

/** Every element this script adds carries it, with the copy's own token. */
const OWNER = 'data-raynlens';
const token = Math.random().toString(36).slice(2);
const BADGE = 'raynlens-badge';
const BOX = 'raynlens-box';

/** After the extension is reloaded or updated, the copy already in the page can no longer reach it. */
const alive = () => {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
};

let lite: Lite | null = null;
let state: ExtState = parseState({});
let t: T = makeT(state.lang);
let f: Fmt = makeFmt(state.lang);
let page: PageInfo | null = null;
let sent = '';
/** The box's button could not open the panel: say where it is. */
let hint = false;
const painted = new WeakMap<Element, string>();

function setState(s: ExtState) {
  state = s;
  t = makeT(s.lang);
  f = makeFmt(s.lang);
}

// ---------------------------------------------------------------- drawing

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const langAttrs = () => `lang="${state.lang}" dir="${isRtl(state.lang) ? 'rtl' : 'ltr'}"`;
const bandSvg = (band: Band, size = 8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 8 8" aria-hidden="true"><path d="${BAND_PATH[band]}" fill="currentColor"/></svg>`;
/** Same length and shape, made-up digits: the real figure is never in the page (components/lock.tsx). */
const lookAlike = (s: string) => s.replace(/\d/g, (_, i: number) => '86429753'[i % 8]);
/** A figure as the buyer may see it, escaped: as it is, or locked, a blurred look-alike that says it is hidden. */
const hider = (locked: boolean) => (s: string) =>
  locked ? `<span class="hid" aria-hidden="true">${esc(lookAlike(s))}</span><span class="sr">${esc(t('x.lockSr'))}</span>` : esc(s);
/** A sentence whose {holes} take markup, such as a figure from hider(); the rest of its text is escaped. */
const fill = (text: string, holes: Record<string, string>) =>
  text
    .split(/(\{\w+\})/)
    .map((s) => {
      const k = /^\{(\w+)\}$/.exec(s)?.[1];
      return k !== undefined && Object.prototype.hasOwnProperty.call(holes, k) ? holes[k] : esc(s);
    })
    .join('');

function fixStyle(el: HTMLElement, styles: Record<string, string>) {
  for (const [name, value] of Object.entries(styles)) el.style.setProperty(name, value, 'important');
}

function shadowOf(host: HTMLElement): ShadowRoot {
  const root = host.attachShadow({ mode: 'open' });
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.append(Object.assign(document.createElement('style'), { textContent: css }));
  }
  root.append(document.createElement('div'));
  return root;
}

/** Writes a mark's markup, only when it changed; says whether it did. */
function paint(host: Element, html: string): boolean {
  if (painted.get(host) === html) return false;
  painted.set(host, html);
  const root = host.shadowRoot?.lastElementChild;
  if (root) root.innerHTML = html;
  return true;
}

// ---------------------------------------------------------------- the gain effects (the panel's switch)

/** Effects on: the switch is on and the system allows motion. */
const fxOn = () => state.fx !== 'off' && !isStill();

/** A figure of the box that rolls to its value after the paint (rollIn): its text is already the final value. */
const rollHtml = (key: string, fmt: 'aed' | 'signed' | 'int', value: number, text: string) =>
  fxOn()
    ? `<span class="rl" data-roll="${key}" data-fmt="${fmt}" data-to="${value}" aria-hidden="true">${esc(text)}</span><span class="sr">${esc(text)}</span>`
    : esc(text);

/** The last value each rolling figure showed, by lot: a change rolls from it, with a short green or red tint. */
const rolled = new Map<string, number>();

function rollIn(root: ParentNode, id: string, first: boolean, calm: boolean) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-roll]')) {
    const key = `${id}:${el.dataset.roll}`;
    const to = Number(el.dataset.to);
    const had = rolled.get(key);
    rolled.set(key, to);
    // The first time a lot's box shows, its figures roll up from zero; a value of low confidence shows at once.
    const from = had ?? (first && !calm ? 0 : to);
    if (from === to || !Number.isFinite(to)) continue;
    const fmt = (n: number) => (el.dataset.fmt === 'signed' ? f.aed(n, true) : el.dataset.fmt === 'aed' ? f.aed(n) : String(n));
    const final = el.textContent ?? '';
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;
    if (had !== undefined) el.classList.add(to > from ? 'is-up' : 'is-down');
    const t0 = performance.now();
    const tick = (now: number) => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / ROLL_MS);
      el.textContent = p >= 1 ? final : fmt(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

/** The lot whose box showed last: a new one enters with the effects. */
let entered = '';

/** A good deal whose figures show, on a value of some confidence: the box gets a green edge. */
const isWin = (id: string, m: Mark) =>
  m.band === 'good' && !m.sealed && m.conf !== 'low' && !m.early && seesFigures(state, id, lite?.sample ?? '');

/** After the box of a lot is painted: its figures roll, and the first time it shows, the score fills. A value of low
 *  confidence shows at once, without any of it. */
function afterBox(host: Element, id: string, m: Mark | null) {
  const root = host.shadowRoot;
  if (!root || !fxOn()) return;
  const first = entered !== id;
  entered = id;
  if (!m || m.band === 'none') return;
  const calm = m.conf === 'low';
  rollIn(root, id, first, calm);
  if (first && !calm) root.querySelector('.box')?.classList.add('is-enter');
}

// The badges

function badgeBefore(photo: Element): HTMLElement {
  const prev = photo.previousElementSibling;
  if (prev instanceof HTMLElement && prev.localName === BADGE) return prev;
  const host = document.createElement(BADGE);
  host.setAttribute(OWNER, token);
  // An empty box at the photo's top corner: the badge hangs from it, over the photo, without moving anything.
  fixStyle(host, { display: 'block', position: 'relative', width: '0', height: '0', margin: '0', padding: '0', border: '0', 'z-index': '5', 'pointer-events': 'none' });
  shadowOf(host);
  photo.before(host);
  return host;
}

/** A lot's badge on a list; `unpriced`: a car of a live sale with no price yet, which has a value and waits for a price. */
function badgeHtml(id: string, m: Mark, unpriced = false): string {
  if (m.band === 'none') {
    return (
      `<div class="pin"><div class="badge is-none" ${langAttrs()} role="img" aria-label="${esc(`Raynlens · ${t(unpriced ? 'score.noPrice' : 'score.none')}`)}">` +
      `${LOGO_SVG}<span class="badge__sc">${bandSvg('none')}</span><span class="badge__lb">${esc(t(unpriced ? 'bandShort.noPrice' : 'bandShort.none'))}</span></div></div>`
    );
  }
  const max = seesFigures(state, id, lite?.sample ?? '') && m.maxBid > 0 ? m.maxBid : null;
  // Sealed offers (Al Wataneya): no score, the max offer to make.
  if (m.sealed) {
    const said = [`Raynlens · ${t('band.sealed')}`, max === null ? '' : `${t('t.maxOffer')} ${f.aed(max)}`].filter(Boolean).join(' · ');
    return (
      `<div class="pin"><div class="badge is-none" ${langAttrs()} role="img" aria-label="${esc(said)}">${LOGO_SVG}` +
      `<span class="badge__sc">${bandSvg('none')}</span><span class="badge__lb">${esc(t('bandShort.sealed'))}</span>` +
      (max === null ? '' : `<span class="badge__mx num"><small>${esc(t('x.max'))}</small> ${esc(f.k(max))}</span>`) +
      `</div></div>`
    );
  }
  const label = [`Raynlens · ${t('score.aria', { score: m.score, band: t(`band.${m.band}`) })}`, max === null ? '' : `${t('v.maxBid')} ${f.aed(max)}`]
    .filter(Boolean)
    .join(' · ');
  // With the effects on, a good deal on a value of some confidence gets a green edge.
  const glow = state.fx !== 'off' && m.band === 'good' && m.conf !== 'low' ? ' is-glow' : '';
  return (
    `<div class="pin"><div class="badge is-${m.band}${glow}" ${langAttrs()} role="img" aria-label="${esc(label)}">${LOGO_SVG}` +
    `<span class="badge__sc num">${bandSvg(m.band)}${m.score}</span><span class="badge__lb">${esc(t(`bandShort.${m.band}`))}</span>` +
    (max === null ? '' : `<span class="badge__mx num"><small>${esc(t('x.max'))}</small> ${esc(f.k(max))}</span>`) +
    `</div></div>`
  );
}

function drawBadges(cards: CardRead[]) {
  const keep = new Set<Element>();
  const drawn: [Element, Element][] = [];
  if (lite) {
    for (const card of cards) {
      const lot = lite.lots[card.id];
      if (!lot) continue;
      const host = badgeBefore(card.photo);
      keep.add(host);
      paint(host, badgeHtml(card.id, markAt(lite, lot, priceOn(lot, card.bid)), lot.none === 'no_price'));
      drawn.push([host, card.photo]);
    }
  }
  // The badges of cars no longer on the page: another page of the list, a filter.
  for (const host of document.querySelectorAll(`${BADGE}[${OWNER}="${token}"]`)) if (!keep.has(host)) host.remove();
  fitBadges(drawn);
}

/** What a badge leaves free on its photo: its own inset, and the site's buttons at the other end with a gap. */
const BESIDE = 48;
const GAP = 6;

/** On a narrow photo (four cars a row beside the side panel), a badge drops its word, then its max bid, so it never runs
 *  under the site's buttons. A part dropped keeps its width, so the badge can be measured whole at any time. */
function fitBadges(drawn: [Element, Element][]) {
  // All the reading, then all the writing: one layout for the whole page.
  const plans = drawn.map(([host, photo]) => {
    const badge = host.shadowRoot?.querySelector('.badge');
    if (!badge) return null;
    const width = (part: string) => badge.querySelector(part)?.getBoundingClientRect().width ?? 0;
    const label = width('.badge__lb');
    const max = width('.badge__mx');
    const whole =
      badge.getBoundingClientRect().width +
      (badge.classList.contains('no-lb') ? label + GAP : 0) +
      (badge.classList.contains('no-mx') && max ? max + GAP : 0);
    const room = photo.getBoundingClientRect().width - BESIDE;
    const drop = room <= 0 || whole <= room ? 0 : whole - label - GAP <= room ? 1 : 2;
    return { badge, drop, size: Math.round(room) };
  });
  // Photos of one size show their badges alike: a word dropped on one of a row is dropped on all of them.
  const most = new Map<number, number>();
  for (const plan of plans) if (plan) most.set(plan.size, Math.max(most.get(plan.size) ?? 0, plan.drop));
  for (const plan of plans) {
    if (!plan) continue;
    const drop = most.get(plan.size) ?? plan.drop;
    plan.badge.classList.toggle('no-lb', drop >= 1);
    plan.badge.classList.toggle('no-mx', drop >= 2);
  }
}

// The box on a lot's page

/** Spaced like the site's own cards: under the photos, set in like them; in the column of the bid, by the column's gap or
 *  else by a margin. */
function marginAfter(spot: Element, narrow: boolean): string {
  if (narrow) return '16px 16px 0';
  const column = spot.parentElement ? getComputedStyle(spot.parentElement) : null;
  return column && /flex|grid/.test(column.display) && parseFloat(column.rowGap) > 0 ? '0' : '16px 0 0';
}

function boxAfter(spot: Element, narrow: boolean): HTMLElement {
  const old = document.querySelector<HTMLElement>(`${BOX}[${OWNER}="${token}"]`);
  if (old && old.previousElementSibling === spot) return old;
  old?.remove();
  const host = document.createElement(BOX);
  host.setAttribute(OWNER, token);
  fixStyle(host, { display: 'block', margin: marginAfter(spot, narrow), padding: '0', border: '0' });
  const root = shadowOf(host);
  root.addEventListener('click', (e) => {
    if ((e.target as Element).closest?.('.open')) openPanel();
  });
  spot.after(host);
  return host;
}

function openPanel() {
  if (!alive()) return;
  const ask: Message = { type: 'rl:open-panel' };
  chrome.runtime.sendMessage(ask).then(
    (opened: unknown) => {
      if (opened !== true) showHint();
    },
    () => showHint(),
  );
}

function showHint() {
  hint = true;
  scan();
}

const STOP_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8.3 3.5h7.4l5.3 5.3v7.4l-5.3 5.3H8.3L3 16.2V8.8z"/><path d="M8.5 12h7"/></svg>';

type Part = 'price' | 'fees' | 'repairs';
const PARTS: Part[] = ['price', 'fees', 'repairs'];

/**
 * What the buyer pays in all if they win the lot, as on the site: its price, the fees, and the repairs, which come forward.
 * At an opening bid, at the max bid. Locked, the figures are look-alikes and the bar, which would give their shares away, is
 * not drawn. The widths of the bar are set after the paint (drawBox), as a page's rules may refuse styles written in markup.
 */
function costHtml(lot: LiteLot, m: Mark, locked: boolean, onPage: number | null): string {
  const terms = lite?.bases[lot.basis];
  if (!terms) return '';
  const hide = hider(locked);
  const early = m.band !== 'none' && m.early;
  const price = m.band !== 'none' && m.early ? m.maxBid : m.bid;
  // Sealed offers with no offer to advise: the costs that do not depend on the price.
  const noOffer = !!lot.sealed && m.band === 'none';
  const o = outlayAt({ ...terms, repairs: lot.repairs }, price);
  // The repairs, with their range: from the inspection report, or typical of inspected cars like it.
  const r = lot.repairs !== null && lot.repairsFrom && lot.repairsRange ? { from: lot.repairsFrom, ...lot.repairsRange } : null;
  const typical = r?.from === 'typical';
  const amount: Record<Part, number> = { price: o.price, fees: o.sale + o.road, repairs: o.repairs ?? 0 };
  const total = Math.max(1, o.total);
  const share = (p: Part) => f.share(amount[p] / total);
  const aedOf = (p: Part) => (p === 'repairs' && typical ? '\u2248\u00a0' : '') + f.aed(amount[p]);
  const priceText = noOffer ? '\u2014' : early ? hide(f.aed(price)) : esc(f.aed(price));
  const repHow = r
    ? fill(t(repairsSay(r.from, r.fixes, r.lines), { n: r.fixes, low: '{low}', high: '{high}' }), { low: hide(f.aed(r.low)), high: hide(f.aed(r.high)) })
    : esc(t('fee.repairsNA'));
  const bar =
    !locked && o.total > 0
      ? `<div class="tc__bar" role="img" aria-label="${esc(
          t('tc.barAria', {
            price: `${f.aed(amount.price)} (${share('price')})`,
            fees: `${f.aed(amount.fees)} (${share('fees')})`,
            repairs: r ? `${aedOf('repairs')} (${share('repairs')})` : t('fee.repairsNA'),
          }),
        )}">${PARTS.filter((p) => amount[p] > 0)
          .map((p) => `<i class="tc__seg is-${p}" data-grow="${amount[p]}"></i>`)
          .join('')}</div>`
      : '';
  const row = (p: Part, name: string, value: string, sub: string) =>
    `<li class="tc__part is-${p}"><i class="tc__key" aria-hidden="true"></i><span class="tc__name">${name}</span>` +
    `<b class="tc__v num">${value}</b><small class="tc__sub">${sub}</small></li>`;
  // Their share of the total, unless it rounds to nothing.
  const pct = r && amount.repairs / total >= 0.005 ? ` <small class="tc__pct num">${fill(t('tc.share', { pct: '{pct}' }), { pct: hide(share('repairs')) })}</small>` : '';
  return (
    `<section class="tc" aria-label="${esc(t('tc.title'))}">` +
    `<p class="tc__hd"><span class="lbl">${esc(t('tc.title'))}</span><b class="tc__total num">${hide((typical ? '\u2248\u00a0' : '') + f.aed(o.total))}</b></p>` +
    `<p class="tc__at">${noOffer ? esc(t('t.tcNoOffer')) : fill(t(early ? 'tc.atMax' : !lot.hall ? 'tc.at' : atPrebid(lot, onPage) ? 'tc.atPrebid' : 'tc.atStart', { aed: '{aed}' }), { aed: priceText })}${r ? '' : ` ${esc(t('tc.noRep'))}`}</p>` +
    bar +
    `<ul class="tc__parts">` +
    row('price', esc(t('tc.price')), priceText, '') +
    row('fees', esc(t('tc.fees')), hide(f.aed(amount.fees)), fill(t('tc.feesD', { sale: '{sale}', road: '{road}' }), { sale: hide(f.aed(o.sale)), road: hide(f.aed(o.road)) })) +
    row('repairs', esc(t('fee.repairs')) + pct, r ? hide(aedOf('repairs')) : '\u2014', repHow) +
    `</ul></section>`
  );
}

// ---------------------------------------------------------------- the sum: from the resale value to the profit

type Verdict = Exclude<Mark, { band: 'none' }>;

/** A repair's units, as the site writes them: ×4, ×1–2; nothing for one. */
const unitsOf = (lo: number, hi: number) => (hi <= 1 ? '' : lo === hi ? `×${hi}` : `×${lo}–${hi}`);
/** The box lists every repair up to this many; past it, the first six, and the others are in the full analysis. */
const REPAIRS_ALL = 8;
const REPAIRS_FIRST = 6;

/** The short name of each cost, for the details under its line. */
const FEE_SHORT = {
  admin: 'cx.admin',
  vat: 'cx.vat',
  loading: 'fee.loading',
  possession: 'fee.possession',
  transfer: 'cx.transfer',
  transport: 'fee.transport',
  repairs: 'fee.repairs',
} as const;

/**
 * What the sum rests on, at the price it is made at: the max bid while the bid is still far below it (the profit there
 * is what the max bid keeps), else the bid.
 */
function sumOf(lot: LiteLot, m: Verdict, locked: boolean, onPage: number | null) {
  const terms = lite?.bases[lot.basis];
  if (!terms) return null;
  const hide = hider(locked);
  const price = m.early ? m.maxBid : m.bid;
  const basis: CostBasis = { ...terms, repairs: lot.repairs };
  const lines = costLines(basis, price);
  const o = outlayAt(basis, price);
  const profit = m.resale - o.total;
  const r = lot.repairs !== null && lot.repairsFrom && lot.repairsRange ? { from: lot.repairsFrom, ...lot.repairsRange } : null;
  // At the max bid, or the max offer of sealed offers, the price is a figure of the analysis.
  const priceText = m.early || m.sealed ? hide(f.aed(price)) : esc(f.aed(price));
  const atKey = m.sealed ? 't.tcAtOffer' : m.early ? 'tc.atMax' : !lot.hall ? 'tc.at' : atPrebid(lot, onPage) ? 'tc.atPrebid' : 'tc.atStart';
  const at = fill(t(atKey, { aed: '{aed}' }), {
    aed: priceText,
  });
  const repHow = r
    ? fill(t(repairsSay(r.from, r.fixes, r.lines), { n: r.fixes, low: '{low}', high: '{high}' }), { low: hide(f.aed(r.low)), high: hide(f.aed(r.high)) })
    : esc(t('fee.repairsNA'));
  const repairs = r ? hide((r.from === 'typical' ? '\u2248\u00a0' : '') + f.aed(o.repairs ?? 0)) : '\u2014';
  const profitHtml = locked
    ? hide(f.aed(profit, true))
    : `<span class="${profit >= 0 ? 'is-pos' : 'is-neg'}">${rollHtml('profit', 'signed', profit, f.aed(profit, true))}</span>`;
  // The margin whole: unsigned when it is a gain, signed when it is a loss.
  const rate = profit / Math.max(1, o.total);
  const margin = fill(t('cx.margin', { pct: '{pct}', aed: '{aed}' }), { pct: hide(rate >= 0 ? f.share(rate) : f.spct(rate)), aed: hide(f.aed(o.total)) });
  return { hide, lines, o, priceText, at, repHow, repairs, profitHtml, margin };
}

/** The repairs one by one: the first counted ones with what each adds, then what is to check, which is not counted. */
function repairsListHtml(lot: LiteLot, hide: (s: string) => string): string {
  const all = lot.repairLines ?? [];
  const fixes = all.filter((x) => x[1] === 'fix');
  const checks = all.filter((x) => x[1] === 'check');
  const shown = fixes.length > REPAIRS_ALL ? REPAIRS_FIRST : fixes.length;
  const more = fixes.length - shown;
  const name = ([op, , lo, hi]: LiteRepair) => {
    const units = unitsOf(lo, hi);
    // The units read left to right in Arabic too (an isolate): ×1–2, not 2–1×.
    return `<span>${esc(t(`rp.op.${op}`))}${units ? ` <small class="num" dir="ltr">${units}</small>` : ''}</span>`;
  };
  const fixLi = (x: LiteRepair) => `<li>${name(x)}<b class="num">${hide(f.num(x[6]))}</b></li>`;
  const checkLi = (x: LiteRepair) =>
    `<li>${name(x)}<small class="num">${x[5] > 0 ? fill(t('rp.upTo', { aed: '{aed}' }), { aed: hide(f.num(x[5])) }) : esc(t('rp.byCause'))}</small></li>`;
  return (
    (fixes.length
      ? `<ul class="reps">${fixes.slice(0, shown).map(fixLi).join('')}` +
        `${more > 0 ? `<li class="is-more">${esc(t('cx.more', { n: more }))}</li>` : ''}</ul>`
      : '') +
    (checks.length ? `<p class="lbl reps__chk">${esc(t('cx.check'))}</p><ul class="reps is-check">${checks.map(checkLi).join('')}</ul>` : '')
  );
}

/**
 * The sum line by line, as on a receipt: the resale value, less the price, the auction's fees and VAT, transfer and
 * transport, and the repairs one by one, gives the profit.
 */
function sumHtml(lot: LiteLot, m: Verdict, locked: boolean, onPage: number | null): string {
  const s = sumOf(lot, m, locked, onPage);
  if (!s) return '';
  const { hide, o } = s;
  const parts = (keys: CostKey[]) =>
    s.lines
      .filter((x) => keys.includes(x.key))
      .map((x) => `${esc(t(FEE_SHORT[x.key]))} ${x.estimate ? '\u2248\u00a0' : ''}${hide(f.num(x.amount))}`)
      .join(' · ');
  const row = (op: string, cls: string, name: string, value: string, sub: string, more = '') =>
    `<li class="cx__row ${cls}"><i class="cx__op" aria-hidden="true">${op}</i><span class="cx__name">${name}</span>` +
    `<b class="cx__v num">${value}</b>${sub ? `<small class="cx__sub">${sub}</small>` : ''}${more}</li>`;
  return (
    `<section class="cx" aria-label="${esc(t('cx.title'))}">` +
    `<p class="lbl">${esc(t('cx.title'))}</p><p class="tc__at">${s.at}</p>` +
    `<ul class="cx__rows">` +
    row('', 'is-resale', esc(t('b.resale')), hide(f.aed(m.resale)), esc(t('v.confHint', { n: lot.comps }))) +
    row('\u2212', 'is-price', esc(t(m.sealed ? 't.maxOffer' : 'tc.price')), s.priceText, '') +
    (o.sale > 0
      ? row('\u2212', 'is-fees', esc(t(s.lines.some((x) => x.key === 'vat') ? 'cx.sale' : 'cx.saleOnly')), hide(f.aed(o.sale)), parts(['admin', 'vat', 'loading', 'possession']))
      : '') +
    row('\u2212', 'is-fees', esc(t('cx.road')), `\u2248\u00a0${hide(f.aed(o.road))}`, parts(['transfer', 'transport'])) +
    row('\u2212', 'is-repairs', esc(t('fee.repairs')), s.repairs, s.repHow, repairsListHtml(lot, hide)) +
    row('=', 'is-profit', esc(t('v.profit')), s.profitHtml, s.margin) +
    `</ul></section>`
  );
}

const kpi = (cls: string, label: string, body: string) => `<div class="kpi ${cls}"><dt class="lbl">${esc(label)}</dt><dd>${body}</dd></div>`;

function verdictHtml(id: string, lot: LiteLot, m: Exclude<Mark, { band: 'none' }>, onPage: number | null): string {
  const locked = !seesFigures(state, id, lite?.sample ?? '');
  // A car of a live sale (Marhaba): at its starting price, the bidding in the hall decides the rest.
  const hall = !!lot.hall;
  const hide = hider(locked);
  const lit = Math.max(1, Math.round(m.score / 10));
  const bars = { high: 3, medium: 2, low: 1 }[m.conf];
  const max = f.aed(m.maxBid);
  const advice = locked
    ? t('x.lockLead')
    : {
        good: () => t(hall ? 'adv.goodHall' : 'adv.good', { max, profit: f.aed(m.profit) }),
        thin: () => t(hall ? 'adv.thinHall' : 'adv.thin', { max, profit: f.aed(m.profit) }),
        loss: () => t(lot.repairsFrom === 'report' ? 'adv.lossRep' : lot.repairsFrom === 'typical' ? 'adv.lossTyp' : 'adv.loss'),
        over: () => t(hall ? 'adv.overHall' : 'adv.over', { max }),
        unsure: () => t('adv.unsure', { max }),
        early: () => t(hall ? 'adv.earlyHall' : 'adv.early', { max }),
      }[m.advice]();
  // Above the max bid, with the effects on: a plain red stop at the top.
  const stop =
    !locked && m.advice === 'over' && state.fx !== 'off'
      ? `<p class="stop">${STOP_SVG}<span>${esc(t('fx.stop', { max }))}</span></p>`
      : '';
  return (
    `<header class="box__hd"><span class="brand">${LOGO_SVG}Raynlens</span><span class="chip num">${bandSvg(m.band)}${esc(t(`band.${m.band}`))}</span></header>` +
    stop +
    sumHtml(lot, m, locked, onPage) +
    `<dl class="kpis kpis--3">` +
    kpi('kpi--max', t('v.maxBid'), `<b class="num">${hide(max)}</b><small>${esc(t(lot.repairs !== null ? 'v.maxHintRep' : 'v.maxHint'))}</small>`) +
    kpi(
      '',
      t('v.score'),
      `<b class="num">${rollHtml('score', 'int', m.score, String(m.score))}<span class="kpi__of">/100</span></b><span class="segs" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < lit ? ` class="on" style="--i:${i}"` : ''}></i>`).join('')}</span>`,
    ) +
    kpi(
      '',
      t('v.conf'),
      `<b class="kpi__conf">${esc(t(`conf.${m.conf}`))}<span class="cbars c${bars}" aria-hidden="true"><i></i><i></i><i></i></span></b>` +
        `<small class="num">${esc(t('v.confHint', { n: lot.comps }))}</small>`,
    ) +
    `</dl>` +
    `<p class="advice">${esc(advice)}</p>` +
    (onPage !== null
      ? `<p class="live num"><i class="live__dot" aria-hidden="true"></i><span>${esc(t(hall ? 'x.liveStart' : 'x.live', { aed: f.aed(hall ? onPage : m.bid) }))}</span></p>`
      : '')
  );
}

/** Sealed offers (Al Wataneya): the sum at the highest offer to make, that offer, the profit it leaves, the confidence. */
function offerHtml(id: string, lot: LiteLot, m: Verdict): string {
  const locked = !seesFigures(state, id, lite?.sample ?? '');
  const hide = hider(locked);
  const bars = { high: 3, medium: 2, low: 1 }[m.conf];
  const none = m.maxBid <= 0;
  const max = f.aed(m.maxBid);
  const profit = locked
    ? hide(f.aed(m.profit, true))
    : `<span class="${m.profit >= 0 ? 'is-pos' : 'is-neg'}">${rollHtml('profit', 'signed', m.profit, f.aed(m.profit, true))}</span>`;
  const advice = locked ? t('x.lockLead') : none ? t('t.advNone') : t('t.adv', { max });
  return (
    `<header class="box__hd"><span class="brand">${LOGO_SVG}Raynlens</span><span class="chip">${bandSvg('none')}${esc(t('band.sealed'))}</span></header>` +
    sumHtml(lot, m, locked, null) +
    `<dl class="kpis kpis--3">` +
    kpi('kpi--max', t('t.maxOffer'), `<b class="num">${none ? '\u2014' : hide(max)}</b><small>${esc(t(lot.repairs !== null ? 'v.maxHintRep' : 'v.maxHint'))}</small>`) +
    kpi('', t('t.profitLbl'), `<b class="num">${profit}</b><small>${esc(t(none ? 't.profitAtZero' : 't.profitAtMax'))}</small>`) +
    kpi(
      '',
      t('v.conf'),
      `<b class="kpi__conf">${esc(t(`conf.${m.conf}`))}<span class="cbars c${bars}" aria-hidden="true"><i></i><i></i><i></i></span></b>` +
        `<small class="num">${esc(t('v.confHint', { n: lot.comps }))}</small>`,
    ) +
    `</dl>` +
    `<p class="advice">${esc(advice)}</p>`
  );
}

/** Why a lot has no resale value; for too few identical cars, which ones were looked for. */
function noValueText(lot: LiteLot): string {
  if (lot.none === 'not_enough' && lot.same) {
    const { y1, y2, k1, k2 } = identicalTo(...lot.same);
    return t('nv.not_enough', { name: lot.name, y1, y2, k1: f.num(k1), k2: f.num(k2), n: lot.comps });
  }
  return t(`nv.${lot.none === 'not_enough' || lot.none === null ? 'no_km' : lot.none}`);
}

function boxHtml(id: string, read: LotRead): string {
  const lot = lite?.lots[id];
  const m = lite && lot ? markAt(lite, lot, priceOn(lot, read.bid)) : null;
  const brand = `<span class="brand">${LOGO_SVG}Raynlens</span>`;
  let top: string;
  let button = '';
  if (!lot || !m) {
    // A lot that came on sale after the data were collected.
    const at = lite ? Date.parse(lite.at) : Date.now();
    top = `<header class="box__hd">${brand}</header><p class="advice">${esc(t('x.unknown', { date: f.day(at), time: f.time(at) }))}</p>`;
  } else {
    const locked = m.band !== 'none' && !seesFigures(state, id, lite?.sample ?? '');
    top =
      m.band === 'none'
        ? `<header class="box__hd">${brand}<span class="chip">${bandSvg('none')}${esc(t(lot.none === 'no_price' ? 'band.noPrice' : 'band.none'))}</span></header>` +
          costHtml(lot, m, false, read.bid) +
          `<p class="advice">${esc(noValueText(lot))}</p>`
        : m.sealed
          ? offerHtml(id, lot, m)
          : verdictHtml(id, lot, m, read.bid);
    const icon =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
      '<rect x="3.5" y="4.5" width="17" height="15" rx="1"/><path d="M14.5 4.5v15"/></svg>';
    button =
      `<button class="open" type="button">${esc(locked ? t('lock.bar') : t('x.open'))}${icon}</button>` +
      (hint ? `<p class="hint" role="status">${esc(t('x.panelHint'))}</p>` : '');
  }
  return (
    `<section class="box is-${!m || m.sealed ? 'none' : m.band}${m && m.band !== 'none' && state.fx !== 'off' && isWin(id, m) ? ' is-glow' : ''}" ${langAttrs()} aria-label="${esc(t('x.boxLabel'))}">` +
    `${top}${button}<p class="legal">${esc(t('x.legal'))}</p></section>`
  );
}

function drawBox(id: string | null, read: LotRead | null) {
  if (!id || !read?.spot) {
    document.querySelector(`${BOX}[${OWNER}="${token}"]`)?.remove();
    return;
  }
  const host = boxAfter(read.spot, read.narrow);
  if (!paint(host, boxHtml(id, read))) return;
  for (const seg of host.shadowRoot?.querySelectorAll<HTMLElement>('[data-grow]') ?? []) seg.style.flexGrow = seg.dataset.grow ?? '1';
  const lot = lite?.lots[id];
  afterBox(host, id, lite && lot ? markAt(lite, lot, priceOn(lot, read.bid)) : null);
}

// ---------------------------------------------------------------- following the page

let url = '';
let pending = 0;

function scan() {
  if (!alive()) return stop();
  if (location.href !== url) {
    url = location.href;
    hint = false;
  }
  const id = carIdOf(url);
  const read = id ? readLot() : null;
  const cards = readCards(id);
  drawBadges(cards);
  drawBox(id, read);
  page = id && read ? { kind: 'lot', url, id, bid: read.bid, bids: read.bids } : listed(url, cards);
  const now = JSON.stringify(page);
  if (now !== sent) {
    sent = now;
    const news: Message = { type: 'rl:page', page };
    try {
      chrome.runtime.sendMessage(news).catch(() => {});
    } catch {
      // The extension went away between two looks: the next one stops.
    }
  }
}

const schedule = () => {
  if (!pending) {
    pending = window.setTimeout(() => {
      pending = 0;
      scan();
    }, 250);
  }
};

const ours = (n: Node) => n instanceof Element && n.hasAttribute(OWNER);
/** The site changes its prices and pages in place: look again after each change, except our own marks coming and going. */
const observer = new MutationObserver((records) => {
  if (records.every((r) => r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(ours))) return;
  schedule();
});
let poll = 0;
let fresh = 0;

function onStorage(changes: Record<string, chrome.storage.StorageChange>, area: string) {
  if (area !== 'local' || !(STATE_KEY in changes)) return;
  setState(parseState((changes[STATE_KEY].newValue ?? {}) as Partial<ExtState>));
  scan();
}

function onMessage(msg: unknown, _sender: chrome.runtime.MessageSender, reply: (r: unknown) => void) {
  // The side panel asks what the page shows.
  if (isMessage(msg) && msg.type === 'rl:page' && !msg.page) {
    reply(page ?? pageNow());
    return false;
  }
  return false;
}

function stop() {
  observer.disconnect();
  window.removeEventListener('resize', schedule);
  window.clearInterval(poll);
  window.clearInterval(fresh);
  window.clearTimeout(pending);
  for (const el of document.querySelectorAll(`[${OWNER}="${token}"]`)) el.remove();
  try {
    chrome.storage.onChanged.removeListener(onStorage);
    chrome.runtime.onMessage.removeListener(onMessage);
  } catch {
    // The extension is gone: nothing to remove.
  }
}

// ---------------------------------------------------------------- fonts

const FONT = 'Raynlens Rubik';
const ARABIC = 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';

/** Rubik, from the extension, under a name of its own so the site's fonts are left alone. */
function addFonts() {
  if (document.querySelector(`style[${OWNER}]`)) return;
  const face = (subset: string, weight: number, range?: string) =>
    `@font-face{font-family:'${FONT}';font-style:normal;font-weight:${weight};font-display:swap;` +
    `src:url('${chrome.runtime.getURL(`fonts/rubik-${subset}-${weight}-normal.woff2`)}') format('woff2')${range ? `;unicode-range:${range}` : ''}}`;
  const style = document.createElement('style');
  style.setAttribute(OWNER, token);
  // Latin first: for a letter both cover, the face declared last is tried first, and it only covers Arabic.
  style.textContent = [400, 500, 600].map((w) => face('latin', w)).join('') + [400, 500, 600].map((w) => face('arabic', w, ARABIC)).join('');
  (document.head ?? document.documentElement).append(style);
}

// ---------------------------------------------------------------- start

async function start() {
  // A copy left by an earlier version of the extension steps aside: its marks go.
  for (const el of document.querySelectorAll(`[${OWNER}]`)) if (el.getAttribute(OWNER) !== token) el.remove();
  addFonts();
  const ask: Message = { type: 'rl:lite' };
  const [data, saved] = await Promise.all([chrome.runtime.sendMessage(ask).catch(() => null) as Promise<Lite | null>, readState()]);
  if (!alive()) return;
  lite = data;
  setState(saved);
  chrome.storage.onChanged.addListener(onStorage);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  // A window made narrower or wider, as when the side panel opens or closes: the site shows its other layout.
  window.addEventListener('resize', schedule);
  // Pages that change without touching the page's content, and a last look in case a change was missed.
  poll = window.setInterval(() => (location.href !== url ? scan() : undefined), 700);
  // With the Raynlens server, the data again every few minutes: new lots, new values.
  if (EXTENSION_SERVER)
    fresh = window.setInterval(() => {
      void (chrome.runtime.sendMessage(ask).catch(() => null) as Promise<Lite | null>).then((d) => {
        if (!alive() || !d) return;
        lite = d;
        schedule();
      });
    }, 3 * 60_000);
  scan();
}

chrome.runtime.onMessage.addListener(onMessage);
// The site builds its pages in the browser: wait until it has, so the marks never upset the page while it starts.
const later = () => window.setTimeout(() => void start(), 800);
if (document.readyState === 'complete') later();
else window.addEventListener('load', later, { once: true });
