/// <reference types="chrome" />
// What Raynlens adds to the pages of the auction houses: on the photo of each car of a list, its verdict; under the bid of a
// lot's page (on Marhaba, its starting price), the verdict in a sentence and three figures at the price the page shows now
// (max bid, total cost, profit), with a button to the full analysis in the side panel. Both are drawn in shadow roots, so
// the site's styles and Raynlens's never meet, and the badges let every click through to the site. The figures come from the
// Raynlens server through the worker (background.ts); while it does not answer, the box says so, and when they are from.
// Nothing of the page is sent anywhere, but the facts of the cars on Al Qaryah, PLC Auction and Copart, for their worth, and what
// the team's browsers send for the Raynlens site (dev.ts): their live rooms, and all that is said to be the team's below. The cars
// that meet the reader's criteria (« Mes critères ») carry a mark under their badge, and a lot's box says whether it meets them.
//
// On Marhaba, the page's address and starting price are all it reads; in its live room, the car on the block (its run
// number, name and year), the cars listed after it, the highest bid, never who bids, and that the sale is over. From the team's
// browsers, which car is on the block, which come next, that end and the number of the room, in the page's address, go to the
// Raynlens server, so that its site follows the hall (hall.ts).
// On Al Wataneya, the page's address and the highest bid a vehicle's page shows, never who made it: the box rates the car at
// it or, with no bid yet, gives the highest bid to make.
// The Raynlens server does not read Al Qaryah's site: the facts of the cars its page shows and their sale go to it (aq-read.ts:
// never the chassis number, nor anything of the visitor), and it says what they are worth. The team's go with the address of
// their photo, and are kept for the Raynlens site. Al Qaryah's loads a car's photo only once it shows: at the click of someone of
// the team, those of the whole sale are brought into view, then sent too (addPhotos). Its live room is read as Marhaba's is
// (aq-room.ts), and its car on the block goes to the server the same way; so do the sales its calendar announces
// (aq-calendar.ts), and the number of the live room of each sale its lists are of, for the way straight there (aq-days.ts): both
// are the team's. A list says as well which sale its cars go to, as long as nobody has clicked in it (saleListed). PLC Auction's
// cars go the same way: those in the Emirates only (pl-read.ts), and from the team a small copy of the photo of those the Raynlens
// site has none of (photos.ts); its pages of cars elsewhere are left as they are. So do Copart's (cp-read.ts), its lists giving a
// small photo of each car, and the car's own page a larger one. Its live sales stand in a frame of its page, which another script
// reads (cp-live.ts): of that page, this one says nothing.

import css from './content.css?inline';
import { lotIdOf } from './ea';
import { isMhForAll, isMhRoom, isMhUrl, mhLotIdOf, mhRoomOf, mhSaleIdOf, type MhSite } from './mh';
import { CP_FRAME, CP_MOST, cpKey, cpListOf, isCpUrl } from './cp';
import { NO_CP, readCp, type CpRead } from './cp-read';
import { awObjOf, isAwUrl } from './aw';
import { aqKey, aqRoomOf, isAqCalendar, isAqList, isAqRoom, isAqUrl, MOST_CARS } from './aq';
import { readAqCalendar } from './aq-calendar';
import { roomsIn, saleListed, type AqRoom } from './aq-days';
import { readAq, type AqRead, type AqSeen } from './aq-read';
import { hasAqRoom, isAqTranslated, readAqRooms, readAqSheets } from './aq-room';
import { groupsOf, passStrip } from './aq-strip';
import { endTeller, hallTeller, lightKeeper, type EndSaid } from './hall';
import { isFixed, isPlUrl, PL_EA, PL_MOST, PL_WAIT, plKey, plRef, plShort } from './pl';
import { readPl, type PlRead, type PlSeen } from './pl-read';
import { hallPriceIs, markOn, priceOn, type Lite, type LiteLot, type Mark } from './lite';
import { isMessage, type CalendarPage, type HallBid, type Message, type PageInfo, type PanelAsk } from './messages';
import { alive, OWNER, shadowOf, token } from './own';
import { countdownIn, isMhPhoto, isPrayer, latinDigits, pauseEnd, photoToTell, roomAmount, wholeIn, type Pause, type Room } from './room';
import { parseState, readState, seesFigures, STATE_KEY, type ExtState } from './state';
import { BAND_PATH, LOGO_SVG, MARK_SVG } from '../lib/glyphs';
import { cameUp } from '../lib/block';
import { isEarlyBid, isSold, sayOf, usOverKey, type Band, type Judged, type Outcome, type Result, type Usual } from '../lib/car';
import { siteWord } from '../lib/ea';
import { isRtl, makeFmt, makeT, type Fmt, type T } from '../lib/i18n';
import { aedOf, outlayAt, TARGET_MARGIN, usdOf } from '../lib/money';
import { EXTENSION_SERVER, type House } from '../lib/snapshot';
import { AVERAGES } from '../lib/lot';
import { fcFrom, fcKm, forecastYears } from '../lib/forecast';
import { houseName, houseShort, OUTCOME_BAND, whyText } from '../lib/house';
import { hasCriteria, missedOf, type Miss } from '../lib/criteria';
import { devIn, HALLS_OFF_KEY, readDev } from './keep';
import { isKept, isLate } from '../lib/late';
import { isStill, ROLL_MS } from '../lib/fx';
import { gainOf, nextOf, stepsOf } from '../lib/buys';
import { gainText, statusText, stepTitle } from '../lib/buy-words';
import { noteSeen } from './seen';
import './words';

// ---------------------------------------------------------------- reading the page

/** The page is Marhaba's: its cars are read their own way (readMhLot, readMhCards). */
const ON_MH = isMhUrl(location.href);
/** The page is Al Wataneya's (readAwLot, readAwCards). */
const ON_AW = isAwUrl(location.href);
/** The page is Al Qaryah's: its cars are read all at once (lookAq), and their worth asked for (askWorth). */
const ON_AQ = isAqUrl(location.href);
/** The page is PLC Auction's: read and asked for in the same way (lookPl), the cars in the Emirates only. */
const ON_PL = isPlUrl(location.href);
/** The page is Copart's: the same (lookCp). */
const ON_CP = isCpUrl(location.href);
/** The cars of the page are not in the data of the lots: the server says what they are worth. */
const ASKS = ON_AQ || ON_PL || ON_CP;
/** The house whose site this is: the cars of its pages are its own. */
const HOUSE: House = ON_MH ? 'mh' : ON_AW ? 'aw' : ON_AQ ? 'aq' : ON_PL ? 'pl' : ON_CP ? 'cp' : 'ea';
/** An Al Wataneya vehicle by its page's address: the data say which car its id is; a vehicle they do not hold (not a car,
 *  or listed since) gets nothing. */
const awKeyOf = (u: string) => {
  const obj = awObjOf(u);
  return obj ? (lite?.aw?.[obj] ?? null) : null;
};
/** A vehicle's page of Al Wataneya while there are no data to know it by: its box says why. */
const AW_WAIT = 'aw-0';
const awUnknown = (u: string) => ((lite?.out === 'none' || lite?.out === 'key') && awObjOf(u) ? AW_WAIT : null);
/** The car an address opens, as the Raynlens data name it; on Al Qaryah, PLC Auction and Copart, the car its page was last seen
 *  to be of. */
const carIdOf = (u: string) =>
  ON_MH
    ? mhLotIdOf(u)
    : ON_AW
      ? (awKeyOf(u) ?? awUnknown(u))
      : ON_AQ
        ? aq.car && aqKey(aq.car.lot)
        : ON_PL
          ? pl.car && plIdOf(pl.car)
          : ON_CP
            ? cp.car && cpKey(cp.car.lot)
            : lotIdOf(u);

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
  /** `spot` is the last part of the card around the bid: the box ends the card, for want of room under it. */
  within?: boolean;
}

function readLot(id: string): LotRead {
  return ON_MH ? readMhLot(id) : ON_AW ? readAwLot() : ON_AQ ? readAqLot() : ON_PL ? readPlLot() : ON_CP ? readCpLot() : readEaLot();
}

/** The page's largest photo shown: its gallery's main picture. */
function mainPhoto(): HTMLImageElement | null {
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

/** The block of the main photo: the gallery, up to the largest box about its size. Past it, the column or the page. */
function galleryOf(photo: HTMLImageElement): Element {
  const { width, height } = photo.getBoundingClientRect();
  let block: Element = photo;
  for (let up = photo.parentElement; up && up !== document.body; up = up.parentElement) {
    const r = up.getBoundingClientRect();
    if (r.width > width * 1.35 || r.height > height * 1.6) break;
    block = up;
  }
  return block;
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
  /** Its photo is too small to hold a badge: the badge goes under this, the car's name, on a line of its own. */
  under?: Element;
}

/** The cars a page shows with their photo: a list, the lots of a sale, the similar lots under a lot. */
function readCards(current: string | null): CardRead[] {
  if (ON_CP) return readCpCards();
  return ON_MH ? readMhCards(current) : ON_AW ? readAwCards(current) : ON_AQ ? readAqCards() : ON_PL ? readPlCards() : readEaCards(current);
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

/** The photos and the card beside them, where the page has no bid box; the photos alone when nothing stands beside them. */
function mhPhotos(): Element | null {
  const photo = mainPhoto();
  if (!photo) return null;
  const gallery = galleryOf(photo);
  const { width, height } = gallery.getBoundingClientRect();
  for (let up = gallery.parentElement; up && up !== document.body; up = up.parentElement) {
    const r = up.getBoundingClientRect();
    if (r.height > height * 1.6) break;
    if (r.width > width * 1.15) return up;
  }
  return gallery;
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
 * promotions Marhaba lays over the card. No bid box: no other amount of the page is taken for the price, and no box, save
 * for a car known to have no price yet, whose max bid goes right under its photos.
 */
function readMhLot(id: string): LotRead {
  const pick = mhAmounts().find((a) => isStepper(a.el));
  if (!pick) {
    const lot = lite?.lots[id];
    return { bid: null, bids: null, spot: lot?.hall && lot.bid <= 0 ? mhPhotos() : null, narrow: false };
  }
  let bid = pick.bid;
  if (bid !== null) {
    if (mhLow?.url === location.href) bid = Math.min(mhLow.bid, bid);
    mhLow = { url: location.href, bid };
  }
  return { bid, bids: null, spot: mhBlock(pick.el) ?? cardAround(pick.el) ?? pick.el, narrow: false };
}

/** Marhaba's sign of the rial, the currency of its sales in Oman: a picture, when the dirham's is drawn. */
const RIAL = 'img[alt="OMR"], img[src*="omr-symbol"]';
/** The car of the page is priced in rials: the signs in links to other cars are theirs. */
const carInRials = () => [...document.querySelectorAll(RIAL)].some((sign) => shown(sign) && !sign.closest(MH_LINK));
/** So are most of the cars a page shows. */
const listInRials = (cards: CardRead[]) => cards.filter((c) => c.photo.closest(MH_LINK)?.querySelector(RIAL)).length * 2 > cards.length;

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

/** The label of a vehicle's highest bid on Al Wataneya's pages, in English or Arabic, or once the browser translated it. */
const AW_HIGH = /^(?:highest\s+bid|current\s+bid|أعلى\s+(?:مزايدة|سعر|عرض)|المزايدة\s+الأعلى|(?:enchère|offre)\s+(?:la\s+plus\s+(?:haute|élevée)|actuelle))(?=\s|:|$)/i;
/** An amount with its currency, before or after it: "AED 41250.0", "41,250.00 AED", "د.إ 41250". */
const AW_PRICE = /(?:AED|د\.?\s?إ\.?|درهم)\s*([\d\u0660-\u0669][\d\u0660-\u0669,.\u066b\u066c]*)|([\d\u0660-\u0669][\d\u0660-\u0669,.\u066b\u066c]*)\s*(?:AED|د\.?\s?إ\.?|درهم)/i;

/** An amount as Al Wataneya writes it: "41250.0", "41,250.00", "41250"; null for anything else. */
function awAmount(text: string): number | null {
  const t = latinDigits(text).replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/[.,]$/, '');
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return n < 10_000_000 ? n : null;
}

/**
 * The highest bid an Al Wataneya vehicle's page shows: the amount right after its label, in the same text or the block
 * around it, never who made it. 0 when the page says there is none yet; null when it shows none (not signed in, or laid
 * out another way): the one Raynlens last read stands in.
 */
function readAwHigh(): number | null {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const own = tidy(n.nodeValue);
    const label = own.length <= 60 ? AW_HIGH.exec(own) : null;
    const el = n.parentElement;
    if (!label || !el || !shown(el)) continue;
    let text = own.slice(label[0].length);
    for (let up: Element | null = el, i = 0; up && i < 4; up = up.parentElement, i++) {
      if (i > 0) {
        const all = tidy(up.textContent);
        const at = all.indexOf(own);
        text = at < 0 ? '' : all.slice(at + label[0].length);
      }
      const m = AW_PRICE.exec(text);
      // Right after the label, only punctuation between them: not an amount further on (a deposit, a minimum bid).
      if (m && m.index <= 16 && !/[\p{L}\d]/u.test(text.slice(0, m.index))) return awAmount(m[1] ?? m[2]);
    }
  }
  return null;
}

/**
 * An Al Wataneya vehicle's page: its highest bid (readAwHigh). The box goes right under its gallery (galleryOf). Not after
 * the column around it, which also holds the vehicle's description: the page orders its columns on screen, and the box
 * would come first, above them all.
 */
function readAwLot(): LotRead {
  const photo = mainPhoto();
  return { bid: readAwHigh(), bids: null, spot: photo && galleryOf(photo), narrow: false };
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

// Al Qaryah

/** What its page shows, as last looked at (aq-read.ts). */
let aq: AqRead = { car: null, cards: [] };
/** In its live room, what the page says of the car on each block (aq-room.ts). */
let onBlock: AqSeen[] = [];
/** The data the page came with for its own script; they stay as they came, wherever the reader goes from there. */
const aqData = (): string => document.getElementById('ng-state')?.textContent ?? '';
/** The sale the cars of the site's list go to, as it came in (aq-days.ts saleListed); undefined before it is looked for. */
let aqListed: ReturnType<typeof saleListed> | undefined;

/** Looks at an Al Qaryah page: its car and its cards. The site shows the time left to the second: the hour worked out from it
 *  stays the first one seen, unless the sale moves. */
function lookAq() {
  const was = aq.car;
  aq = readAq(document, location.href);
  onBlock = readAqSheets(document);
  const { car, cards } = aq;
  // The cards of a list do not say their sale. The data say it of those it came with: that is, until someone clicks in the page, where
  // another sale can be picked.
  if (cards.length && isAqList(location.href) && !navigator.userActivation.hasBeenActive) {
    aqListed ??= saleListed(aqData());
    for (const { seen } of cards) seen.sale ??= aqListed && { ...aqListed, own: false };
  }
  if (!car?.sale || !was?.sale || was.lot !== car.lot) return;
  if (Math.abs(Date.parse(car.sale.at) - Date.parse(was.sale.at)) > 5 * 60_000) return;
  for (const { sale } of [car, ...cards.map((c) => c.seen)]) if (sale) sale.at = was.sale.at;
}

/** The thinnest column the box holds in, px. */
const COLUMN = 280;

/** An Al Qaryah car's page: its starting price. The box goes right under the bids' card, once the server has answered for this
 *  car (askWorth); under the whole block, photos and card, when the window is too narrow for a box in the card's column. */
function readAqLot(): LotRead {
  const card = document.querySelector('.bid-info-card');
  let spot = shown(card) && card.clientWidth >= COLUMN ? card : null;
  for (let e = card; !spot && e && e !== document.body; e = e.parentElement) if (e.querySelector('.slider-details-wpr')) spot = e;
  spot ??= document.querySelector('.p-slider');
  return { bid: aq.car?.start ?? null, bids: null, spot: aq.car && aqKey(aq.car.lot) === told ? spot : null, narrow: false };
}

/** The cars of an Al Qaryah page with their photo. Those its strip hides for now are marked too: its arrows bring them. */
const readAqCards = (): CardRead[] => aq.cards.map(({ seen, photo }) => ({ id: aqKey(seen.lot), bid: seen.start, photo }));

// PLC Auction

/** What its page shows, as last looked at (pl-read.ts). */
let pl: PlRead = { car: null, abroad: false, spots: [], picture: null, cards: [] };
/** When each car's auction ends, as first seen on this page, by the car's name there (plRef). */
const plEnds = new Map<string, string>();
/** Two ends as close as this are the same one: worked out from the time left, it moves a little from one look to the next. */
const SAME_END_MS = 2 * 60_000;

/** Looks at a PLC Auction page: its car and its cards, those in the Emirates. */
function lookPl() {
  pl = readPl(document, location.href);
  for (const seen of [...(pl.car ? [pl.car] : []), ...pl.cards.map((c) => c.seen)]) {
    if (!seen.endsAt) continue;
    const was = plEnds.get(plRef(seen));
    if (was && Math.abs(Date.parse(seen.endsAt) - Date.parse(was)) <= SAME_END_MS) seen.endsAt = was;
    else plEnds.set(plRef(seen), seen.endsAt);
  }
}

/** A car's key in the Raynlens data: the one the server gave it, else what its number there says. */
const plIdOf = (seen: PlSeen) => lite?.refs?.[plRef(seen)] ?? plKey(seen) ?? PL_WAIT;

/** What the page shows of a car's price, in dirhams: its bid, 0 with none yet, or its fixed price. Null when it does not say;
 *  and for a car of Emirates Auction's with no bid on this page, that house's own bid holds. */
function plPrice(seen: PlSeen): number | null {
  const usd = isFixed(seen) ? seen.price : seen.bid;
  return usd === null || (usd === 0 && seen.from === PL_EA) ? null : aedOf(usd);
}

/** The box waits: the server has not answered for the car of the page. */
const NO_SPOT = { spot: null, within: false };

/** A block that lays its parts out side by side: the box, put between them, would push one of them away. */
function isRow(e: Element): boolean {
  const s = getComputedStyle(e);
  return s.display.endsWith('flex') ? s.flexDirection.startsWith('row') : s.display.endsWith('grid') && s.gridTemplateColumns.split(' ').length > 1;
}

/** What is put under a block stays in the column the block is in, by the width of the window it was tried at. A block as tall as
 *  its column pushes it out of there, over the rest of the page; so does one kept in view as the page moves under it. */
const rooms = new WeakMap<Element, { width: number; room: boolean }>();
function hasRoom(block: Element): boolean {
  const had = rooms.get(block);
  if (had?.width === window.innerWidth) return had.room;
  const column = block.parentElement;
  let room = !!column && getComputedStyle(block).position !== 'sticky';
  if (room && column) {
    const probe = document.createElement('div');
    fixStyle(probe, { display: 'block', flex: 'none', height: '40px', margin: '0' });
    block.after(probe);
    room = probe.getBoundingClientRect().bottom <= column.getBoundingClientRect().bottom + 1;
    probe.remove();
  }
  rooms.set(block, { width: window.innerWidth, room });
  return room;
}

/** Where the box goes: right under the card of the car's bid, the first around it wide enough for the box; else under the
 *  photos, as when the page keeps that card at the edge of the window. Never between two parts side by side: under both. In
 *  the card itself, at its end, when there is no room under it. */
function spotIn(bids: Element[], card: Element | null = cardIn(bids) ?? null): { spot: Element | null; within: boolean } {
  let spot = card;
  if (!spot) {
    const photo = mainPhoto();
    spot = photo && galleryOf(photo);
  }
  while (spot?.parentElement && spot.parentElement !== document.body && isRow(spot.parentElement)) spot = spot.parentElement;
  if (!spot || hasRoom(spot) || isRow(spot)) return { spot, within: false };
  const last = [...spot.children].filter((e) => e.localName !== BOX && shown(e)).pop();
  return last && hasRoom(last) ? { spot: last, within: true } : { spot, within: false };
}
/** The card of the car's bid, or of its price. PLC Auction's page has one for each of its layouts, and shows some of them. */
function cardIn(bids: Element[]): Element | undefined {
  return bids.filter(shown).flatMap((spot) => {
    let card = cardAround(spot);
    while (card && card.getBoundingClientRect().width < COLUMN) card = card.parentElement && cardAround(card.parentElement);
    let held = false;
    for (let e: Element | null = card; e; e = e.parentElement) held ||= getComputedStyle(e).position === 'fixed';
    return card && !held && card.getBoundingClientRect().height <= window.innerHeight * 1.5 ? card : [];
  })[0];
}

/** The page of a car in the Emirates on PLC Auction: its bid, or its fixed price. The box shows once the server has answered. */
function readPlLot(): LotRead {
  const { car } = pl;
  const at = car && plRef(car) === told ? spotIn(pl.spots) : NO_SPOT;
  return { bid: car && plPrice(car), bids: null, narrow: false, ...at };
}

const readPlCards = (): CardRead[] => pl.cards.map(({ seen, photo }) => ({ id: plIdOf(seen), bid: plPrice(seen), photo }));

// Copart

/** What its page shows, as last looked at (cp-read.ts). */
let cp: CpRead = NO_CP;
/** The most lots the list of each sale counted since the page was opened (cp.ts cpListOf): a filter chosen there leaves fewer. */
const cpTotals = new Map<string, number>();
/** The time left before each sale, as the page wrote it, and when it first did, by the page's address: it stays as it was written
 *  until the site writes it again. Null when nobody was looking then. */
const cpSince = new Map<string, number | null>();
let cpLooked = 0;
/** What is new since the last look was written since then: known to the minute when that look, or the page's opening, is this near. */
const CP_NEAR_MS = 90_000;
const CP_LEFTS = 2_000;

/** Looks at a page of Copart: its car, or the cars of its list, those in the Emirates. */
function lookCp() {
  const now = Date.now();
  const near = (cpLooked ? now - cpLooked : performance.now()) <= CP_NEAR_MS;
  cpLooked = now;
  cp = readCp(document, location.href, (left) => {
    const key = `${location.href} ${left}`;
    if (!cpSince.has(key)) cpSince.set(key, near ? now : null);
    // A list left open writes one more for each of its cars every minute: the oldest are no longer shown.
    if (cpSince.size > CP_LEFTS) cpSince.delete(cpSince.keys().next().value!);
    return cpSince.get(key) ?? null;
  });
  const list = cpListOf(location.href);
  if (list && cp.total) cpTotals.set(list, Math.max(cp.total, cpTotals.get(list) ?? 0));
}

/** The panel a car's page has its bids in, known by its name rather than by how it is drawn. */
const CP_BIDS = '.bid-information-section';

/** The page of a car on Copart: the best bid placed online. The box shows once the server has answered, under the panel of the
 *  bids, even when it shows none. */
function readCpLot(): LotRead {
  const { car, spots } = cp;
  const panel = spots.find(shown)?.closest(CP_BIDS) ?? [...document.querySelectorAll(CP_BIDS)].find(shown);
  return { bid: car && car.bid, bids: null, narrow: false, ...(car && cpKey(car.lot) === told ? spotIn(spots, panel) : NO_SPOT) };
}

const readCpCards = (): CardRead[] => cp.cards.map(({ seen, photo, name }) => ({ id: cpKey(seen.lot), bid: seen.bid, photo, under: name }));

/** From the side panel: the page of a car of the page's cards. Al Qaryah's cards have no address: the « Details » button of
 *  one opens it, as the reader's click would; without one, the card is brought into view. PLC Auction's have a link, whose
 *  address may hold the chassis number: it is followed here, and goes nowhere else. Copart's have one too, which leads there without
 *  loading the site again. */
function openCard(id: string) {
  if (ON_PL || ON_CP) {
    if (ON_PL) lookPl();
    else lookCp();
    const link = ON_PL ? pl.cards.find((c) => plIdOf(c.seen) === id)?.link : cp.cards.find((c) => cpKey(c.seen.lot) === id)?.link;
    // A link that opens a new tab, clicked by a script: the browser would stop it.
    if (link?.target === '_blank') location.assign(link.href);
    else link?.click();
    return;
  }
  lookAq();
  const card = aq.cards.find((c) => aqKey(c.seen.lot) === id);
  if (card?.open) card.open.click();
  else card?.photo.scrollIntoView({ block: 'center', behavior: isStill() ? 'auto' : 'smooth' });
}

/** From the side panel: the foot of Copart's list, where its other pages are picked. */
function showFoot() {
  lookCp();
  cp.foot?.scrollIntoView({ block: 'center', behavior: isStill() ? 'auto' : 'smooth' });
}

// Marhaba's live room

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

/** What the page says of an end, when it shows no car on a block, in the site's own words, in English whatever its language: that the sale
 *  of its room is over; or, where its rooms open, that no sale is live. Its countdown says "Auction Ended" too, alone, once the announced
 *  end is past, while the sale goes on: that says nothing. */
function endSaid(): EndSaid | null {
  const says = (title: string, words: RegExp) =>
    [...document.querySelectorAll('h1, h2')].some(
      (h) => shown(h) && tidy(h.textContent).toLowerCase() === title && [...(h.parentElement?.querySelectorAll('p') ?? [])].some((p) => words.test(tidy(p.textContent))),
    );
  if (says('auction ended', /^thank you for joining\b/i)) return 'room';
  if (says('no live auctions', /^there are no auctions currently running\b/i)) return mhRoomOf(location.href) ? 'room' : 'all';
  return null;
}

/** The browser translates the page: it then swaps the site's words for its own, and the site's later changes to them can
 *  go unseen. */
const translated = () =>
  /\btranslated-(?:ltr|rtl)\b/.test(document.documentElement.className) || (ON_AQ ? isAqTranslated(document) : !!document.querySelector('h3 > button font, h3 > font'));

/** A car's own page. */
const lotPage = (url: string, id: string, { bid, bids }: LotRead): PageInfo => ({ kind: 'lot', url, id, bid, bids, ...(ON_MH && carInRials() && { abroad: true }) });

/** What a page with cars and no car of its own shows: a house's live room, a Marhaba sale's page, a list, or nothing of
 *  Raynlens's. */
function listed(url: string, cards: CardRead[]): PageInfo {
  const lots = cards.map(({ id, bid }) => ({ id, bid }));
  if (onCalendar()) return calendarPage(url);
  if (ON_MH && isMhRoom(url)) return { kind: 'room', url, rooms: readRooms(), translated: translated(), lots };
  if (ON_AQ && (isAqRoom(url) || hasAqRoom(document))) return { kind: 'room', url, rooms: readAqRooms(document), translated: translated(), lots };
  const sale = ON_MH ? mhSaleIdOf(url) : null;
  if (sale !== null) return { kind: 'sale', url, sale, lots, block: null, ...(listInRials(cards) && { abroad: true }) };
  if ((ON_PL && pl.abroad) || (ON_CP && cp.abroad)) return { kind: 'other', url, abroad: true };
  if (ON_CP && cp.unread) return { kind: 'other', url, unread: true };
  const total = ON_CP && cpTotals.get(cpListOf(url) ?? '');
  return lots.length ? { kind: 'list', url, lots, ...(total && { total }) } : { kind: 'other', url };
}

/** The page's address as the rest of the extension hears of it: PLC Auction's without the chassis number it may hold. */
const addressOf = (u: string) => (ON_PL ? plShort(u) : u);

/** What the page shows, for the side panel and the toolbar button. */
function pageNow(): PageInfo {
  if (ON_AQ) lookAq();
  if (ON_PL) lookPl();
  if (ON_CP) lookCp();
  const id = carIdOf(location.href);
  const url = addressOf(location.href);
  return id ? lotPage(url, id, readLot(id)) : listed(url, readCards(null));
}

// ---------------------------------------------------------------- this copy of the script

const BADGE = 'raynlens-badge';
const BOX = 'raynlens-box';
const BAR = 'raynlens-bar';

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

/**
 * The reader's criteria a lot misses, at the price it is marked at; null without criteria. As on the site's lists
 * (lib/criteria.ts): the budget is held against its max bid, or its price once higher; a car whose place is not given meets
 * any place.
 */
function missesOf(lot: LiteLot, price: number): Miss[] | null {
  if (!hasCriteria(state.criteria)) return null;
  const car = {
    house: HOUSE,
    city: lite?.bases[lot.basis]?.city ?? null,
    make: lot.make,
    year: lot.year,
    km: lot.km,
    specs: lot.gcc ? ('GCC' as const) : ('NA' as const),
  };
  const max = lot.pub ? null : (lot.maxBid ?? (lot.usual?.hidden ? null : lot.usual?.maxBid));
  return missedOf(car, state.criteria, Math.max(price, max ?? 0));
}

// ---------------------------------------------------------------- drawing

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const langAttrs = () => `lang="${state.lang}" dir="${isRtl(state.lang) ? 'rtl' : 'ltr'}"`;
const bandSvg = (band: Band, size = 8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 8 8" aria-hidden="true"><path d="${BAND_PATH[band]}" fill="currentColor"/></svg>`;
/** « Mes critères »: the check of a car that meets them, the sliders of the criteria (components/bits.tsx, Icon). */
const CHECK_SVG = (size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
/** What became of a car: its seller has yet to say, or it was not sold (components/bits.tsx, OutcomeIcon). */
const CLOCK_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>';
const CROSS_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const outcomeSvg = (is: Outcome) => (isSold(is) ? CHECK_SVG(12) : is === 'waiting' ? CLOCK_SVG : CROSS_SVG);
const SLIDERS_SVG =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
/** « Mes achats »: the trophy of a car won, and the arrow to the list (components/bits.tsx, Icon). */
const TROPHY_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6.5h2.5a2.5 2.5 0 0 1-2.6 3.4"/><path d="M12 13.5v3.5M8.5 19.5h7l-.8-2.5H9.3z"/></svg>';
const NEXT_SVG =
  '<svg class="next" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
/** Al Qaryah: the photos of a sale. */
const PHOTO_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M3.5 7.5h4l1.6-2.5h5.8l1.6 2.5h4v11.5h-17z"/><circle cx="12" cy="13" r="3.4"/></svg>';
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

/** The figures of a lot show: the plan opens them (state.ts), and the data have them (the server leaves them out for an
 *  account without a subscription: the verdict only). */
const shows = (id: string) => seesFigures(state, id, lite?.sample ?? '') && !lite?.lots[id]?.pub && !lite?.lots[id]?.usual?.hidden;

/** A good deal whose figures show, on a value of some confidence: the box gets a green edge. */
const isWin = (id: string, m: Mark) => m.band === 'good' && !m.noBid && m.conf !== 'low' && !m.early && shows(id);

/** After the box of a lot is painted: its profit rolls to its value. A value of low confidence shows at once. */
function afterBox(host: Element, id: string, m: Mark | null) {
  const root = host.shadowRoot;
  if (!root || !fxOn()) return;
  const first = entered !== id;
  entered = id;
  if (!m || m.band === 'none') return;
  const calm = m.conf === 'low';
  rollIn(root, id, first, calm);
}

// The badges

function badgeOn({ photo, under }: CardRead): HTMLElement {
  const beside = under ? under.nextElementSibling : photo.previousElementSibling;
  if (beside instanceof HTMLElement && beside.localName === BADGE) return beside;
  const host = document.createElement(BADGE);
  host.setAttribute(OWNER, token);
  const none = { display: 'block', padding: '0', border: '0', 'pointer-events': 'none' };
  // Under the car's name: a line as wide as its column, which it does not widen.
  if (under) fixStyle(host, { ...none, width: '0', 'min-width': '100%', margin: '4px 0' });
  // On its photo: an empty box at the photo's top corner. The badge hangs from it, over the photo, without moving anything.
  else fixStyle(host, { ...none, position: 'relative', width: '0', height: '0', margin: '0', 'z-index': '5' });
  shadowOf(host, css);
  if (under) under.after(host);
  else photo.before(host);
  return host;
}

/**
 * A lot's badge on a list; `unpriced`: a car with a value that waits for a price, whose figures are left out: a car of a live
 * sale ('no_price') or an Al Wataneya vehicle with no bid yet ('no_bid'). `fits`: the car meets the reader's criteria, said
 * under the badge.
 */
type Unpriced = 'no_price' | 'no_bid' | 'unread' | null;
const UNPRICED = { no_price: 'noPrice', no_bid: 'noBid', unread: 'unread' } as const;
/** The word of such a car, or « no score » for a car without a value; `short` as the badge has room for it. PLC Auction: the
 *  fixed price of a car, when it could not be read. */
const wordOf = (lot: LiteLot | undefined, word: 'noPrice' | 'noBid' | 'unread' | 'none', short = false) =>
  lot?.fixed && word !== 'none' ? t('pl.noPrice') : t(`${short ? 'bandShort' : 'band'}.${word}`);
/** The name of its max bid; of a car sold at a fixed price, its max price. */
const maxName = (lot: LiteLot | undefined) => t(lot?.fixed ? 'pl.max' : 'v.maxBid');
function badgeHtml(id: string, m: Mark, unpriced: Unpriced, fits: boolean, usual: Usual | undefined, line: boolean): string {
  const crit = fits
    ? `<div class="crit" ${langAttrs()} role="img" aria-label="${esc(`Raynlens · ${t('xc.fits')}`)}">${CHECK_SVG(11)}<span class="crit__lb">${esc(t('xc.badge'))}</span></div>`
    : '';
  const lot = lite?.lots[id];
  const is = lot && resultIn(lot);
  const pin = `<div class="pin${line ? ' is-line' : ''}">`;
  if (is) return `${pin}${badgeOver(is)}</div>`;
  return `${pin}${m.band === 'none' && usual ? badgeUsual(id, usual, m.bid) : badgeOnly(id, m, unpriced)}${crit}</div>`;
}

/** The badge of a car whose turn or bids are over: what became of it, in place of the verdict and of the bid not to go above. */
const badgeOver = (is: Outcome): string =>
  `<div class="badge is-${OUTCOME_BAND[is]}" ${langAttrs()} role="img" aria-label="${esc(`Raynlens · ${t(`oc.${is}`)}`)}">${MARK_SVG}` +
  `<span class="badge__sc">${outcomeSvg(is)}</span><span class="badge__lb">${esc(t(`oc.${is}`))}</span></div>`;

/** The badge of a car whose max bid comes from other auctions: no verdict, its profit unknown, that max bid. Red once the
 *  bid is above it. */
function badgeUsual(id: string, usual: Usual, bid: number): string {
  const max = shows(id) ? usual.maxBid : null;
  const past = max !== null && bid > max;
  const said = [`Raynlens · ${t('us.band')}`, max === null ? '' : `${maxName(lite?.lots[id])} ${f.aed(max)}`].filter(Boolean).join(' · ');
  return (
    `<div class="badge is-${past ? 'risky' : 'none'}" ${langAttrs()} role="img" aria-label="${esc(said)}">${MARK_SVG}` +
    `<span class="badge__sc">${bandSvg(past ? 'risky' : 'none')}</span><span class="badge__lb">${esc(t('us.band'))}</span>` +
    (max === null ? '' : `<span class="badge__mx num"><small>${esc(t('x.max'))}</small> ${esc(f.num(max))}</span>`) +
    `</div>`
  );
}

/** « ≈ » before its repairs: no inspector saw the car (lib/car.ts isRough). */
const aboutRep = (lot: LiteLot) => (lot.repairsFrom !== 'report' || lot.totalled ? '\u2248\u00a0' : '');

/** « ≈ » before a max bid that is a forecast, as in the site's lists; for a car of Al Qaryah or PLC Auction whose card does not
 *  show its damage: typical repairs are counted, until its page is opened; and for a car sold as a total loss. */
const aboutMax = (lot: LiteLot) => (lot.fc || lot.totalled || (ASKS && lot.repairsFrom === 'typical') ? '\u2248\u00a0' : '');

function badgeOnly(id: string, m: Mark, unpriced: Unpriced): string {
  const lot = lite?.lots[id];
  const about = lot ? aboutMax(lot) : '';
  if (m.band === 'none') {
    const word = unpriced ? UNPRICED[unpriced] : 'none';
    // What its repairs cost is known all the same, as in the site's lists (lib/car.ts repairsAlone).
    const all = lot && lot.repairs !== null && !lot.heavy ? lot : null;
    const others = all?.repairs === 0 && all.others !== undefined;
    const fix = others ? (all.others ?? null) : (all?.repairs ?? null);
    const usually = lot ? aboutRep(lot) : '';
    const said = [`Raynlens · ${wordOf(lot, word)}`, fix === null ? '' : `${t(others ? 'rp.others' : 'fee.repairs')} ${usually}${f.aed(fix)}`]
      .filter(Boolean)
      .join(' · ');
    return (
      `<div class="badge is-none is-bare" ${langAttrs()} role="img" aria-label="${esc(said)}">` +
      `${MARK_SVG}<span class="badge__sc">${bandSvg('none')}</span><span class="badge__lb">${esc(wordOf(lot, word, true))}</span>` +
      (fix === null ? '' : `<span class="badge__mx num"><small>${esc(t(others ? 'x.repOthers' : 'x.rep'))}</small> ${esc(usually + f.num(fix))}</span>`) +
      `</div>`
    );
  }
  const max = shows(id) && m.maxBid > 0 ? m.maxBid : null;
  // No price yet: no score, the highest bid to make.
  if (m.noBid) {
    const word = m.unread ? 'unread' : lot?.hall ? 'noPrice' : 'noBid';
    const said = [`Raynlens · ${wordOf(lot, word)}`, max === null ? '' : `${maxName(lot)} ${about}${f.aed(max)}`].filter(Boolean).join(' · ');
    return (
      `<div class="badge is-none" ${langAttrs()} role="img" aria-label="${esc(said)}">${MARK_SVG}` +
      `<span class="badge__sc">${bandSvg('none')}</span><span class="badge__lb">${esc(wordOf(lot, word, true))}</span>` +
      (max === null ? '' : `<span class="badge__mx num"><small>${esc(t('x.max'))}</small> ${esc(about + f.num(max))}</span>`) +
      `</div>`
    );
  }
  const label = [`Raynlens · ${t(`band.${m.band}`)}`, max === null ? '' : `${maxName(lot)} ${about}${f.aed(max)}`].filter(Boolean).join(' · ');
  // With the effects on, a good deal on a value of some confidence gets a green edge.
  const glow = state.fx !== 'off' && m.band === 'good' && m.conf !== 'low' ? ' is-glow' : '';
  return (
    `<div class="badge is-${m.band}${glow}" ${langAttrs()} role="img" aria-label="${esc(label)}">${MARK_SVG}` +
    `<span class="badge__sc">${bandSvg(m.band)}</span><span class="badge__lb">${esc(t(`bandShort.${m.band}`))}</span>` +
    (max === null ? '' : `<span class="badge__mx num"><small>${esc(t('x.max'))}</small> ${esc(about + f.num(max))}</span>`) +
    `</div>`
  );
}

function drawBadges(cards: CardRead[]) {
  const keep = new Set<Element>();
  const drawn: [HTMLElement, CardRead][] = [];
  if (lite) {
    for (const card of cards) {
      const lot = lite.lots[card.id];
      if (!lot) continue;
      const host = badgeOn(card);
      keep.add(host);
      const price = priceOn(lot, card.bid);
      const unpriced = lot.none === 'no_bid' && lot.unread && card.bid === null ? 'unread' : lot.none === 'no_price' || lot.none === 'no_bid' ? lot.none : null;
      paint(host, badgeHtml(card.id, markOn(lite, lot, card.bid), unpriced, missesOf(lot, price)?.length === 0, lot.usual, !!card.under));
      drawn.push([host, card]);
    }
  }
  // The badges of cars no longer on the page: another page of the list, a filter.
  for (const host of document.querySelectorAll(`${BADGE}[${OWNER}="${token}"]`)) if (!keep.has(host)) host.remove();
  fitBadges(drawn);
}

/** What a badge leaves free on its photo: its own inset, and the site's buttons at the other end with a gap. */
const BESIDE = 48;
const GAP = 6;
/** Between the check and the word of the criteria's mark (content.css, .crit). */
const CRIT_GAP = 4;

/** On a narrow photo (four cars a row beside the side panel), a badge drops its word, then its max bid, so it never runs
 *  under the site's buttons; the criteria's mark under it drops its word too, where it would not fit. A part dropped
 *  keeps its width, so the badge can be measured whole at any time. On a line of its own, it has all of its column. */
function fitBadges(drawn: [HTMLElement, CardRead][]) {
  // All the reading, then all the writing: one layout for the whole page.
  const plans = drawn.map(([host, { photo, under }]) => {
    const badge = host.shadowRoot?.querySelector('.badge');
    if (!badge) return null;
    const width = (part: string) => badge.querySelector(part)?.getBoundingClientRect().width ?? 0;
    const label = width('.badge__lb');
    const max = width('.badge__mx');
    const whole =
      badge.getBoundingClientRect().width +
      (badge.classList.contains('no-lb') ? label + GAP : 0) +
      (badge.classList.contains('no-mx') && max ? max + GAP : 0);
    const room = under ? host.getBoundingClientRect().width : photo.getBoundingClientRect().width - BESIDE;
    const drop = room <= 0 || whole <= room ? 0 : whole - label - GAP <= room ? 1 : 2;
    const crit = host.shadowRoot?.querySelector('.crit') ?? null;
    const critWhole = crit
      ? crit.getBoundingClientRect().width +
        (crit.classList.contains('no-lb') ? (crit.querySelector('.crit__lb')?.getBoundingClientRect().width ?? 0) + CRIT_GAP : 0)
      : 0;
    // A car without a forecast says what its repairs cost, which takes more room: it drops its word without the others'.
    const alike = `${Math.round(room)}${badge.classList.contains('is-bare') ? ' bare' : ''}`;
    return { badge, drop, size: Math.round(room), alike, crit, critDrop: room > 0 && critWhole > room };
  });
  // Photos of one size show their badges alike: a word dropped on one of a row is dropped on all of them.
  const most = new Map<string, number>();
  const critMost = new Set<number>();
  for (const plan of plans) {
    if (!plan) continue;
    most.set(plan.alike, Math.max(most.get(plan.alike) ?? 0, plan.drop));
    if (plan.crit && plan.critDrop) critMost.add(plan.size);
  }
  for (const plan of plans) {
    if (!plan) continue;
    const drop = most.get(plan.alike) ?? plan.drop;
    plan.badge.classList.toggle('no-lb', drop >= 1);
    plan.badge.classList.toggle('no-mx', drop >= 2);
    plan.crit?.classList.toggle('no-lb', critMost.has(plan.size));
  }
}

// The box on a lot's page

/** Spaced like the site's own cards: under the photos, set in like them; in the column of the bid, by the column's gap or
 *  else by a margin. */
function marginAfter(spot: Element, { narrow, within }: LotRead): string {
  if (narrow) return '16px 16px 0';
  if (within) return '0 16px 16px';
  const column = spot.parentElement ? getComputedStyle(spot.parentElement) : null;
  return column && /flex|grid/.test(column.display) && parseFloat(column.rowGap) > 0 ? '0' : '16px 0 0';
}

function boxAfter(spot: Element, read: LotRead): HTMLElement {
  const old = document.querySelector<HTMLElement>(`${BOX}[${OWNER}="${token}"]`);
  if (old && old.previousElementSibling === spot) return old;
  old?.remove();
  const host = document.createElement(BOX);
  host.setAttribute(OWNER, token);
  fixStyle(host, { display: 'block', margin: marginAfter(spot, read), padding: '0', border: '0' });
  // Beside the photos in a row: the box has no width of its own (it sizes its figures to its width), so it takes the room left.
  const row = spot.parentElement ? getComputedStyle(spot.parentElement) : null;
  if (row && /flex/.test(row.display) && row.flexDirection.startsWith('row')) fixStyle(host, { flex: '1 1 320px', 'min-width': '0' });
  const root = shadowOf(host, css);
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest?.('button');
    if (!button) return;
    if (button.classList.contains('open')) openPanel();
    else if (button.dataset.do === 'photos') void addPhotos();
    else if (button.dataset.ask === 'won' && button.dataset.car) openPanel({ kind: 'won', car: button.dataset.car });
    else if (button.dataset.ask === 'bought') openPanel({ kind: 'bought' });
  });
  spot.after(host);
  return host;
}

/** Opens the side panel beside the page; `ask`: on the form of the car won, or on « Mes achats ». */
function openPanel(ask?: PanelAsk) {
  if (!alive()) return;
  const msg: Message = ask ? { type: 'rl:open-panel', ask } : { type: 'rl:open-panel' };
  chrome.runtime.sendMessage(msg).then(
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

// The box says what the site's car page says first, in the same words: the verdict in a sentence, then three figures,
// always in this order: the max bid, the total cost (the price, the fees and the repairs under it), the profit. The rest
// (the sum line by line, the repairs one by one, the attention points) is in the side panel, behind the button.

type Verdict = Exclude<Mark, { band: 'none' }>;

/** Its live sale, or its bids (Al Wataneya, PLC Auction), over: nothing left to do. */
const isOver = (lot: LiteLot) => lot.over !== undefined && Date.now() >= lot.over;
/** What became of the car then, as far as anything tells (lib/outcome.ts). */
const resultIn = (lot: LiteLot): Outcome | undefined => (isOver(lot) ? lot.result?.is : undefined);
/** What tells it, in a sentence, as on the car's page of the site. */
const whyHtml = (lot: LiteLot): string => {
  if (!isOver(lot) || !lot.result) return '';
  const { greenBid = null, left = null } = lot.hall ?? {};
  return `<p class="say">${esc(whyText({ house: HOUSE, hall: { greenBid, left } }, lot.result, t, f))}</p>`;
};
/** The word for a car with no price to judge, as on the site (lib/house.ts noBidKey). */
const noBidWord = (lot: LiteLot, unread: boolean) =>
  lot.fixed
    ? t('pl.noPrice')
    : lot.hall
      ? t(isOver(lot) ? 'bandShort.noPrice' : 'band.noPrice')
      : t(unread ? 'band.unread' : isOver(lot) ? 'bandShort.noBid' : 'band.noBid');

/** The price the figures are made at, as on the site: the max bid while the bid is still far below it, or with no price
 *  yet, else the bid. `none`: no price yet (nor a max bid to make), the costs that do not depend on it. */
function priceOfBox(lot: LiteLot, m: Mark, onPage: number | null) {
  const valued = m.band !== 'none';
  const noBid = valued && !!m.noBid;
  // A max bid that comes from other auctions, while the car is on sale and its bid is far below it. A fixed price is the one
  // to pay, once known.
  const usual = !valued && lot.usual && !isOver(lot) && !(lot.fixed && m.bid > 0) && isEarlyBid(m.bid, lot.usual.maxBid) ? lot.usual.maxBid : null;
  const none = (!!lot.hall || !!lot.aw || !!lot.fixed) && m.bid <= 0 && usual === null;
  const early = usual ?? (valued && m.early ? m.maxBid : null);
  const atMax = noBid || early !== null;
  const at = lot.fixed
    ? atMax
      ? 'pl.atMax'
      : 'pl.at'
    : atMax
      ? 'fig.atMax'
      : !lot.hall
        ? isOver(lot)
          ? 'fig.atLast'
          : 'fig.at'
        : ({ last: 'fig.atLast', prebid: 'fig.atPrebid', start: 'fig.atStart' } as const)[hallPriceIs(lot, onPage)];
  return { none, price: early ?? m.bid, at, paid: atMax } as const;
}

/** One of the three figures: its name and what it means, its value; `more` under them. */
const figHtml = (cls: string, label: string, hint: string, value: string, more = '') =>
  `<div class="fig ${cls}"><dt><span class="fig__k">${esc(label)}</span>${hint ? `<small class="fig__h">${hint}</small>` : ''}</dt>` +
  `<dd class="fig__v num">${value}</dd>${more}</div>`;

/** The highest bid to make: it still leaves a 10 % margin, or it is what the same cars reach at auction (`hint`). It says so
 *  when it is a forecast; for a car sold at a fixed price, it is the most to pay. On PLC Auction, whose bids are in US
 *  dollars, in dollars too. */
function maxHtml(lot: LiteLot, max: number, locked: boolean, hint: 'fig.maxHint' | 'us.hint' = 'fig.maxHint'): string {
  const none = max <= 0;
  const name = t(lot.fixed ? (lot.fc ? 'pl.maxFc' : 'pl.max') : lot.fc ? 'fc.max' : 'v.maxBid');
  const usd = ON_PL ? `<small class="fig__usd">${fill(t('pl.usd', { usd: '{usd}' }), { usd: hider(locked)(f.num(usdOf(max))) })}</small>` : '';
  return figHtml('fig--max', name, none ? '' : esc(t(hint)), none ? '\u2014' : hider(locked)(f.aed(max)) + usd);
}

/** The heavy damage a house declares, in the reader's language: "All Over, Burn". */
const heavyWords = (words: string[]) => words.map((w) => siteWord(state.lang, w)).join(', ');

/** What the buyer pays in all if they win the lot, and under it its three parts, the repairs among them. */
function costFigHtml(lot: LiteLot, m: Mark, locked: boolean, onPage: number | null): string {
  const terms = lite?.bases[lot.basis];
  if (!terms) return '';
  const hide = hider(locked);
  const p = priceOfBox(lot, m, onPage);
  const o = outlayAt({ ...terms, repairs: lot.repairs }, p.price);
  // The repairs: from the inspection report; without one, from the damage declared and what cars of its age usually need (≈); or a share
  // of the value of a car sold as a total loss or hit all over (≈). Heavy damage has no price: they are then left out, and the figure
  // says why.
  const from = lot.repairs !== null && !lot.heavy ? lot.repairsFrom : null;
  const about = from ? aboutRep(lot) : '';
  const priceText = p.none ? esc(t('tc.toAdd')) : p.paid ? hide(f.aed(p.price)) : esc(f.aed(p.price));
  const total = hide(about + f.aed(o.total)) + (p.none ? `<small class="fig__plus">${esc(t(lot.fixed ? 'pl.plus' : 'tc.plusPrice'))}</small>` : '');
  const part = (cls: string, name: string, value: string) => `<li class="${cls}"><span>${esc(name)}</span><b class="num">${value}</b></li>`;
  // The repairs it can pass the vehicle test without are not in that total.
  const note = lot.heavy
    ? esc(t('tc.repDamageHeavy', { words: heavyWords(lot.heavy), house: houseShort(HOUSE, t) }))
    : !from
      ? esc(t('tc.noRep'))
      : lot.totalled
        ? esc(t(lot.totalled === 'half' ? 'tc.repHalf' : 'tc.repLeast'))
        : lot.others
          ? fill(t('tc.repOthers', { aed: '{aed}' }), { aed: hide(about + f.aed(lot.others)) })
          : '';
  const parts =
    `<dd class="fig__more"><ul class="fig__parts">` +
    part('is-price', t('fig.price'), priceText) +
    part('is-fees', t('tc.fees'), hide(f.aed(o.sale + o.road))) +
    part('is-repairs', t('fee.repairs'), from ? hide(about + f.aed(o.repairs ?? 0)) : '\u2014') +
    `</ul>${note && `<p class="fig__note">${note}</p>`}</dd>`;
  return figHtml('fig--cost', t('fig.cost'), esc(t(p.none ? 'fig.noPrice' : p.at)), total, parts);
}

/** The profit at that price: green from the 10 % margin the max bid keeps, orange below it, red for a loss. */
function profitHtml(lot: LiteLot, m: Verdict, locked: boolean): string {
  const terms = lite?.bases[lot.basis];
  if (!terms) return '';
  const hide = hider(locked);
  const o = outlayAt({ ...terms, repairs: lot.repairs }, priceOfBox(lot, m, null).price);
  const profit = m.resale - o.total;
  const rate = profit / Math.max(1, o.total);
  const tone = profit < 0 ? 'is-neg' : rate < TARGET_MARGIN ? 'is-thin' : 'is-pos';
  const value = locked ? hide(f.aed(profit, true)) : `<span class="${tone}">${rollHtml('profit', 'signed', profit, f.aed(profit, true))}</span>`;
  const hint = fill(t('fig.margin', { pct: '{pct}' }), { pct: hide(rate >= 0 ? f.share(rate) : f.spct(rate)) });
  return figHtml('fig--profit', t('v.profit'), hint, value);
}

/** What a car of a live sale is judged at, as on the site (lib/car.ts judgedIn), with the price its page shows. */
const JUDGED = { last: 'block', prebid: 'online', start: 'before' } as const satisfies Record<ReturnType<typeof hallPriceIs>, Judged>;
const judgedOn = (lot: LiteLot, onPage: number | null): Judged | null => (lot.hall ? JUDGED[hallPriceIs(lot, onPage)] : null);

/** The verdict in a sentence, as on the site; above the max bid, a red stop. Locked, what opens the figures. */
function sayHtml(lot: LiteLot, m: Verdict, locked: boolean, onPage: number | null): string {
  const why = whyHtml(lot);
  if (why) return why;
  if (locked) return `<p class="say">${esc(t('x.lockLead'))}</p>`;
  // Over, the verdict was that of the last price seen.
  const over = isOver(lot);
  if (m.noBid) {
    const adv = lot.fixed ? 'pl.adv' : lot.hall ? 'h.adv' : m.unread ? 't.advUnread' : 't.adv';
    return `<p class="say">${esc(over ? t(lot.hall ? 'h.advOver' : 't.advOver') : m.maxBid <= 0 ? t('t.advNone') : t(adv, { max: f.aed(m.maxBid) }))}</p>`;
  }
  const s = sayOf(m.advice, m.bid, m.maxBid, judgedOn(lot, onPage), lot.repairsFrom, over, !!lot.fixed);
  const text = esc(t(s.key, { aed: f.aed(s.aed) }));
  return s.stop ? `<p class="say is-stop">${STOP_SVG}<span>${text}</span></p>` : `<p class="say">${text}</p>`;
}

/** The credit of the average prices, that their licence asks for: the publisher's name, linked to its study. */
const AVERAGE_LINK = `<a class="srclink" href="${esc(AVERAGES.url)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(AVERAGES.name)}</a>`;

/** What the value rests on: the identical cars for sale, the average price of the model with its credit, or for a forecast
 *  the closest cars of the model, and the mileage it counts the car at; for a value of low confidence, why to take it with
 *  care. */
function fromHtml(lot: LiteLot, m: Verdict): string {
  const low = m.conf === 'low';
  const why = !low
    ? ''
    : lot.why === 'forecast'
      ? lot.fc
        ? fcKm(lot.fc, lot.kmWhy ?? 'none', houseName(HOUSE, t), t, f)
        : ''
      : lot.why === 'few'
        ? t('v.fewNote')
        : lot.why === 'average'
          ? t('av.note')
          : t(`w.conf.${lot.why ?? 'other'}`, { c: lot.comps, house: houseShort(HOUSE, t) });
  const from = lot.fc
    ? fill(fcFrom(lot.fc, lot.comps, !!lot.avg, t, f), { src: AVERAGE_LINK })
    : lot.avg
      ? fill(t(lot.comps ? 'av.from1' : 'av.from', { src: '{src}' }), { src: AVERAGE_LINK })
      : esc(t('v.from', { n: lot.comps }));
  return `<p class="vfrom${low ? ' is-low' : ''}">${from}${why ? ` ${esc(why)}` : ''}</p>`;
}

/**
 * « Mes achats », under the box's head. Once the sale is over (the lot or the bids close, the live sale starts: the
 * site's car page asks from then too; not while the car is on the block of its hall), « Did you win this car? » and the
 * way to note it, in the side panel. Once noted,
 * the price, the next step and its deadline, late in red and due within a day in amber, always in words too; once resold,
 * the real gain. The rest of the box stays: during a live sale, its figures are still needed.
 */
function wonHtml(id: string, lot: LiteLot): string {
  const b = state.buys[id];
  const now = Date.now();
  if (!b) {
    if (now < lot.ends || lot.unsold || resultIn(lot) === 'unsold' || lot.apart || lot.off || (hallOn.on && hallOn.id === id)) return '';
    return (
      `<div class="won"><p class="won__t">${esc(t('by.wonQ'))}</p>` +
      `<button class="won__do" type="button" data-ask="won" data-car="${esc(id)}">${TROPHY_SVG}${esc(t('by.iWon'))}</button></div>`
    );
  }
  const go = `<button class="won__go" type="button" data-ask="bought">${esc(t('by.title'))}${NEXT_SVG}</button>`;
  const gain = gainOf(b);
  if (b.sold && gain !== null)
    return (
      `<div class="won is-bought is-sold${gain < 0 ? ' is-neg' : ''}">${TROPHY_SVG}<div class="won__txt">` +
      `<p class="won__t num">${esc(t('rs.soldAt', { aed: f.aed(b.sold.price) }))}</p>` +
      `<p class="won__d"><span class="won__gain num">${esc(gainText(gain, t, f))}</span></p></div>${go}</div>`
    );
  const next = nextOf(stepsOf(b), now);
  const status = next ? statusText(b.car.house, next.step, next.state, now, t, f) : null;
  const what = next
    ? `<p class="won__d"><span>${esc(t('by.next'))}</span> <b class="num">${esc(stepTitle(next.step, b, t, f))}</b>` +
      (status ? `<span class="won__s num is-${next.state}">${esc(status)}</span>` : '') +
      '</p>'
    : `<p class="won__d">${esc(t('by.allDone'))}</p>`;
  return (
    `<div class="won is-bought${next ? ` is-${next.state}` : ''}">${TROPHY_SVG}<div class="won__txt">` +
    `<p class="won__t num">${esc(t('by.boughtAt', { aed: f.aed(b.price) }))}</p>${what}</div>${go}</div>`
  );
}

/** The box's head, with its verdict in a word; once the sale is over, what became of the car in its place, as on the site. */
const headHtml = (lot: LiteLot, chip: string, band: Band) => {
  const is = resultIn(lot);
  return (
    `<header class="box__hd"><span class="brand">${LOGO_SVG}<span class="sr">Raynlens</span></span>` +
    `<span class="chip">${is ? outcomeSvg(is) : bandSvg(band)}${esc(is ? t(`oc.${is}`) : chip)}</span></header>${lateHtml()}`
  );
};

/** While the Raynlens server does not answer: it does not, and when the figures of the box are from. */
function lateHtml(): string {
  const at = lite?.out === 'old' ? Date.parse(lite.at) : NaN;
  return isLate(at, Date.now()) ? `<p class="late" role="status">${esc(t('x.late', { date: f.day(at), time: f.time(at) }))}</p>` : '';
}

/** Why there is nothing to say of a car: the server does not answer, or no longer takes this version of the extension; else
 *  its lot came on sale after the data were collected; on Al Qaryah, PLC Auction and Copart, it is not a car. */
function whyNothing(): string {
  if (!lite || lite.out) return t(lite?.out === 'key' ? 'x.outdated' : 'x.down');
  const at = Date.parse(lite.at);
  return ASKS ? t('aq.none') : t('x.unknown', { date: f.day(at), time: f.time(at) });
}

/** Under the box's head, with criteria: the car meets them, or which of them it misses. */
function critHtml(lot: LiteLot, price: number): string {
  const miss = missesOf(lot, price);
  if (miss === null) return '';
  if (!miss.length) return `<p class="crit-line is-fit">${CHECK_SVG(16)}<span>${esc(t('xc.fits'))}</span></p>`;
  const list = miss.map((k) => t(`xc.m.${k}`)).join(t('ch.sep'));
  return `<p class="crit-line">${SLIDERS_SVG}<span>${esc(t('xc.misses', { list }))}</span></p>`;
}

function verdictHtml(id: string, lot: LiteLot, m: Verdict, onPage: number | null): string {
  const locked = !shows(id);
  return (
    headHtml(lot, m.noBid ? noBidWord(lot, !!m.unread) : t(`band.${m.band}`), m.noBid ? 'none' : m.band) +
    wonHtml(id, lot) +
    critHtml(lot, priceOn(lot, onPage)) +
    sayHtml(lot, m, locked, onPage) +
    `<dl class="figs">${maxHtml(lot, m.maxBid, locked)}${costFigHtml(lot, m, locked, onPage)}${profitHtml(lot, m, locked)}</dl>` +
    fromHtml(lot, m)
  );
}

/** In place of the verdict, for a car whose max bid comes from other auctions (screens/car/parts.tsx UsualVerdict): the bid
 *  not to go above, what the car costs, and that its profit is not known. */
function usualHtml(id: string, lot: LiteLot, usual: Usual, m: Mark, onPage: number | null): string {
  const locked = !shows(id);
  const over = isOver(lot);
  const past = !over && m.bid > usual.maxBid;
  const say = locked
    ? `<p class="say">${esc(t('us.lockX'))}</p>`
    : past
      ? `<p class="say is-stop">${STOP_SVG}<span>${esc(t(usOverKey(lot.fixed, judgedOn(lot, onPage)), { aed: f.aed(m.bid - usual.maxBid) }))}</span></p>`
      : `<p class="say">${esc(t(over ? 'us.ended' : 'us.say', { aed: f.aed(usual.maxBid) }))}</p>`;
  return (
    headHtml(lot, t('us.band'), 'none') +
    wonHtml(id, lot) +
    critHtml(lot, priceOn(lot, onPage)) +
    (whyHtml(lot) || say) +
    `<dl class="figs">${maxHtml(lot, usual.maxBid, locked, 'us.hint')}${costFigHtml(lot, m, locked, onPage)}</dl>` +
    `<p class="vfrom">${esc(t('us.profit'))} ${esc(t(usual.near ? 'us.fromNear' : 'us.from', { n: usual.count }))}</p>`
  );
}

/** Why a lot has no resale value; with no car of its model for sale, which ones were looked for, as on the site's car page. */
function noValueText(lot: LiteLot): string {
  if (lot.none === 'not_comparable' && lot.heavy) return t('nv.heavyMh', { words: heavyWords(lot.heavy), house: houseShort(HOUSE, t) });
  if (lot.none === 'odd_km' && lot.year !== null && lot.km !== null) return t('nv.odd_km', { km: f.km(lot.km), year: lot.year });
  if (lot.none === 'not_enough' && lot.year !== null) return t('nv.not_enough', { name: lot.name, ...forecastYears(lot.year) });
  return t(`nv.${lot.none ?? 'unknown_car'}`);
}

/** In place of the verdict, for a car without a resale value nor a max bid: why, and what the car costs. */
function noValueHtml(id: string, lot: LiteLot, m: Mark, onPage: number | null): string {
  const word = lot.none === 'no_bid' || lot.none === 'no_price' ? noBidWord(lot, !!lot.unread && onPage === null) : t('band.none');
  return (
    headHtml(lot, word, 'none') +
    wonHtml(id, lot) +
    critHtml(lot, priceOn(lot, onPage)) +
    whyHtml(lot) +
    `<p class="say">${esc(noValueText(lot))}</p>` +
    `<dl class="figs">${costFigHtml(lot, m, false, onPage)}</dl>`
  );
}

function boxHtml(id: string, read: LotRead): string {
  const lot = lite?.lots[id];
  const m = lite && lot ? markOn(lite, lot, read.bid) : null;
  let top: string;
  let button = '';
  if (!lot || !m) {
    top = `<header class="box__hd"><span class="brand">${LOGO_SVG}<span class="sr">Raynlens</span></span></header><p class="say">${esc(whyNothing())}</p>`;
  } else {
    const locked = (m.band !== 'none' || !!lot.usual) && !shows(id);
    top =
      m.band !== 'none'
        ? verdictHtml(id, lot, m, read.bid)
        : lot.usual
          ? usualHtml(id, lot, lot.usual, m, read.bid)
          : noValueHtml(id, lot, m, read.bid);
    const icon =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
      '<rect x="3.5" y="4.5" width="17" height="15" rx="1"/><path d="M14.5 4.5v15"/></svg>';
    button =
      `<button class="open" type="button">${esc(locked ? t('lock.bar') : t('x.open'))}${icon}</button>` +
      (hint ? `<p class="hint" role="status">${esc(t('x.panelHint'))}</p>` : '');
  }
  const is = lot && resultIn(lot);
  const band = is ? OUTCOME_BAND[is] : !m || m.noBid ? 'none' : m.band;
  return (
    `<section class="box is-${band}${m && !is && m.band !== 'none' && state.fx !== 'off' && isWin(id, m) ? ' is-glow' : ''}" ${langAttrs()} aria-label="${esc(t('x.boxLabel'))}">` +
    `${top}${button}${photosHtml()}<p class="legal">${esc(t('x.legal'))}</p></section>`
  );
}

function drawBox(id: string | null, read: LotRead | null) {
  if (!id || !read?.spot) {
    document.querySelector(`${BOX}[${OWNER}="${token}"]`)?.remove();
    return;
  }
  const host = boxAfter(read.spot, read);
  if (!paint(host, boxHtml(id, read))) return;
  const lot = lite?.lots[id];
  afterBox(host, id, lite && lot ? markOn(lite, lot, read.bid) : null);
}

// ---------------------------------------------------------------- Al Qaryah, PLC Auction, Copart: what their cars are worth

/** The cars last asked for, without what moves at any moment (their photos, their bids), and until when their answer holds. */
let asked = '';
let holds = 0;
/** What moves, as sent with them, and until when the news of it waits. */
let moving = '';
let moves = 0;
/** The car of the page the server has answered for (its key; on PLC Auction, its name there), or could not: its box can show. */
let told: string | null = null;
/** Asked again after this long, should the resale prices have moved: the worker keeps its answers a few minutes (estimates.ts). */
const AGAIN_MS = 3 * 60_000;
/** After no answer. */
const RETRY_MS = 30_000;
/** What moves goes together: Al Qaryah's photos, which a list shows as they come into view, and the strip under a car a few at
 *  each turn; PLC Auction's and Copart's bids, which the box follows by itself: the Raynlens site hears of them, and gets the photos. */
const MOVES_MS = ON_AQ ? 3_000 : 5_000;
/** The look at the page that sends those that wait. */
let waiting = 0;
/** The next question is the reader's own: it sends again the photos the site did not take. */
let again = false;
/** The answer to the last question asked. */
let answer: Promise<void> = Promise.resolve();

/** The team's code is in this browser: what this page gives the Raynlens site is sent (dev.ts). Only whether it is there matters here. */
let team = false;

/** What the page asks: the cars it shows, its own first; what moves of them; and which car its box is of. Their photos, and their
 *  bids as they move, are for the Raynlens site: the team's. */
function worthAsk(): { ask: Message & { type: 'rl:estimate' }; moves: string; car: string | null } {
  // The addresses of the photos the page shows, by the car's name there; and what moves.
  const photosOf = <Seen>(shown: { seen: Seen; picture: string | null }[], nameOf: (seen: Seen) => string): Record<string, string> =>
    Object.fromEntries(shown.flatMap(({ seen, picture }) => (picture && team ? [[nameOf(seen), picture]] : [])));
  const movesOf = (photos: Record<string, string>, cars: { bid: number | null }[]) =>
    team ? [Object.keys(photos).length, ...cars.map((c) => c.bid ?? '')].join(' ') : '';
  if (ON_PL) {
    const cars = [...(pl.car ? [pl.car] : []), ...pl.cards.map((c) => c.seen)].slice(0, PL_MOST);
    const photos = photosOf([...(pl.car ? [{ seen: pl.car, picture: pl.picture }] : []), ...pl.cards], plRef);
    return { ask: { type: 'rl:estimate', house: 'pl', cars, photos }, moves: movesOf(photos, cars), car: pl.car && plRef(pl.car) };
  }
  if (ON_CP) {
    const cars = [...(cp.car ? [cp.car] : []), ...cp.cards.map((c) => c.seen)].slice(0, CP_MOST);
    const photos = photosOf([...(cp.car ? [{ seen: cp.car, picture: cp.picture }] : []), ...cp.cards], (c) => String(c.lot));
    const name = team ? cpListOf(location.href) : null;
    const list = name ? { list: { name, lots: cp.lots } } : {};
    return { ask: { type: 'rl:estimate', house: 'cp', cars, photos, ...list }, moves: movesOf(photos, cars), car: cp.car && cpKey(cp.car.lot) };
  }
  const cards = aq.cards.map((c) => c.seen).filter((c) => !onBlock.some((b) => b.lot === c.lot));
  const all = [...(aq.car ? [aq.car] : []), ...onBlock, ...cards].slice(0, MOST_CARS);
  const cars = team ? all : all.map((c) => ({ ...c, photo: null }));
  return {
    ask: { type: 'rl:estimate', cars, ...(again ? { again } : {}) },
    moves: cars.map((c) => c.photo ?? '').join(' '),
    car: aq.car && aqKey(aq.car.lot),
  };
}

/** Asks the worker what the cars of a page of Al Qaryah, PLC Auction or Copart are worth, when they change, show their photo, get
 *  a bid, or their answer is old. */
function askWorth() {
  const { ask, moves: moved, car } = worthAsk();
  const facts = JSON.stringify(ask.cars, (key, value: unknown) => (key === 'photo' || key === 'bid' ? undefined : value));
  const now = Date.now();
  if (!ask.cars.length) return;
  if (facts === asked && now < holds) {
    if (moved === moving) return;
    if (now < moves) {
      waiting ||= window.setTimeout(() => {
        waiting = 0;
        schedule();
      }, moves - now);
      return;
    }
  }
  asked = facts;
  holds = now + AGAIN_MS;
  moving = moved;
  moves = now + MOVES_MS;
  again = false;
  answer = (chrome.runtime.sendMessage(ask).catch(() => null) as Promise<Lite | null>).then((d) => {
    if (!alive()) return;
    if (d) {
      lite = d;
      // The toolbar button and the side panel hear of the page again: they now know its cars.
      sent = '';
    }
    if ((!d || d.out) && asked === facts) holds = Date.now() + RETRY_MS;
    told = car;
    schedule();
  });
}

/** Sends the photos seen so far, or the last bids, without waiting for more. */
function sendNow() {
  if (ON_PL) lookPl();
  else if (ON_CP) lookCp();
  else lookAq();
  moves = 0;
  askWorth();
}

/** The page is left, or its tab hidden: what waits goes now. Back in view: what it says may have moved meanwhile. */
function onSeen() {
  if (!alive()) return;
  if (!document.hidden) schedule();
  else if (ASKS) sendNow();
}

// ---------------------------------------------------------------- Al Qaryah: the photos of a whole sale

/** The photos being added: how many groups of the strip are done. Null when none are. */
let run: { at: number; of: number; stop: boolean } | null = null;
/** The last run on this page: how many photos the Raynlens site had before it, and whether it could not add those that show. */
let ran: { from: number; failed: boolean } | null = null;

/** Of the cars of the page that the Raynlens site can show: how many it has a photo of (`have`), how many of the others
 *  show theirs on the page (`seen` counts both). Null on another page, or when the server does not say. */
function photosNow(): { have: number; seen: number; of: number } | null {
  if (!aq.car || !lite?.pics) return null;
  const lots = lite.lots;
  const has = new Set(lite.pics);
  const cars = [aq.car, ...aq.cards.map((c) => c.seen)].filter((c) => lots[aqKey(c.lot)]);
  const have = cars.filter((c) => has.has(aqKey(c.lot))).length;
  return { have, seen: cars.filter((c) => c.photo !== null || has.has(aqKey(c.lot))).length, of: cars.length };
}

/** How a run ended, in words. */
const ranText = (n: { have: number; of: number }) =>
  n.have >= n.of ? t('aq.ph.done', { of: n.of }) : ran?.failed && n.have <= ran.from ? t('aq.ph.fail') : t('aq.ph.part', { n: n.have, of: n.of });

/** Under the button of a car's box: how many of the sale's photos the Raynlens site has, and the way to add the others. */
function photosHtml(): string {
  const n = photosNow();
  if (!n || (n.have >= n.of && !ran)) return '';
  const line = (icon: string, text: string, button = '') =>
    `<div class="won ph">${icon}<p class="won__t num" role="status">${esc(text)}</p>${button}</div>`;
  if (run) return line(PHOTO_SVG, t('aq.ph.on'));
  if (n.have >= n.of) return line(CHECK_SVG(18), ranText(n));
  if (groupsOf(document).length < 2) return '';
  const button = `<button class="won__do" type="button" data-do="photos">${PHOTO_SVG}${esc(t(ran ? 'aq.ph.again' : 'aq.ph.add'))}</button>`;
  return line('', ran ? ranText(n) : t('aq.ph.have', { n: n.have, of: n.of }), button);
}

/** At the foot of the window: how far the photos being added are, with the way to stop; or, a few seconds, that the calendar
 *  was read. */
function drawBar() {
  const old = document.querySelector<HTMLElement>(`${BAR}[${OWNER}="${token}"]`);
  const n = photosNow();
  const note = calendarNote();
  if (!note && (!run || !n)) return void old?.remove();
  const host = old ?? document.createElement(BAR);
  if (!old) {
    host.setAttribute(OWNER, token);
    fixStyle(host, {
      display: 'flex',
      position: 'fixed',
      left: '0',
      right: '0',
      bottom: '24px',
      'justify-content': 'center',
      margin: '0',
      padding: '0',
      border: '0',
      'z-index': '2147483000',
      'pointer-events': 'none',
    });
    shadowOf(host, css).addEventListener('click', (e) => {
      if (run && (e.target as Element).closest?.('button')) run.stop = true;
    });
    document.documentElement.append(host);
  }
  if (!run || !n) {
    paint(host, `<div class="bar bar--note" ${langAttrs()} role="status">${MARK_SVG}<p class="bar__t num">${esc(note)}</p>${CHECK_SVG(18)}</div>`);
    return;
  }
  // What moves is written in place: a button drawn anew between press and release would miss the click.
  paint(
    host,
    `<div class="bar" ${langAttrs()} role="group" aria-label="Raynlens">${MARK_SVG}<p class="bar__t num"></p>` +
      `<button class="won__do" type="button">${esc(t('aq.ph.stop'))}</button>` +
      `<progress max="${run.of}" aria-label="${esc(t('aq.ph.on'))}"></progress></div>`,
  );
  const root = host.shadowRoot!;
  root.querySelector('.bar__t')!.textContent = t('aq.ph.run', { n: n.seen, of: n.of });
  root.querySelector('progress')!.value = run.at;
}

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && run) run.stop = true;
};

/** Whether the photo of this card of the strip is still to add: the Raynlens site does not have it. */
function isWanted(img: HTMLImageElement): boolean {
  const card = aq.cards.find((c) => c.photo === img);
  return !card || !lite?.pics?.includes(aqKey(card.seen.lot));
}

/** At the reader's click: goes through the strip of the sale's cars so that the site loads the photos still to add, sends
 *  them, comes back to the button and says there how many the Raynlens site now has. */
async function addPhotos() {
  if (run || !aq.car) return;
  const mine = { at: 0, of: Math.max(1, groupsOf(document).length), stop: false };
  const here = location.href;
  const left = () => !alive() || location.href !== here;
  const from = photosNow()?.have ?? 0;
  let went = false;
  run = mine;
  ran = null;
  document.addEventListener('keydown', onKey, true);
  scan();
  try {
    went = await passStrip({
      wanted: isWanted,
      stopped: () => mine.stop,
      left,
      step: (at, of) => {
        mine.at = at;
        mine.of = of;
        schedule();
      },
    });
    if (!left()) {
      const n = photosNow();
      // The server did not answer the last time, or did not take them: asked again now, not when its pause ends.
      if (n && n.seen > n.have) {
        holds = 0;
        again = true;
      }
      sendNow();
      if (!mine.stop) await answer;
    }
  } finally {
    run = null;
    document.removeEventListener('keydown', onKey, true);
  }
  if (!alive()) return;
  if (!left() && !mine.stop) {
    const n = photosNow();
    // No more than before is no failure when the site has shown all there is: some cars have no photo.
    ran = { from, failed: !n || !(n.have > from || (went && n.seen <= n.have)) };
  }
  scan();
}

// ---------------------------------------------------------------- Marhaba: what the Raynlens site has of the page

/** What the page shows, as last told to the server: since when it shows it, when it was last told (0: not yet) and is to be told again, and its
 *  answer, the last one for this page. */
interface MhPage {
  shows: string;
  since: number;
  told: number;
  again: number;
  site: MhSite | null;
}
let mhPage: MhPage | null = null;
/** So long after the server's answer is it asked again: while the site reads what is new on the page, while something waits to be read, and the
 *  rest of the time. */
const MH_READS_MS = 15_000;
const MH_WAITS_MS = 60_000;
const MH_KEEPS_MS = 5 * 60_000;
/** A page that changes is told again this long after the last time at the soonest: its cars may turn by themselves. */
const MH_APART_MS = 8_000;
/** So many cars at most of a page, the first ones, and so many sales. */
const MH_MOST = { cars: 600, sales: 60 };

/** The numbers of the cars the page shows, and of the sales it leads to. */
function shownOnMh(cards: CardRead[]): { cars: number[]; sales: number[] } {
  const cars = cards.map((c) => Number(c.id.slice(3)));
  const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="/auctions/live/"]')].map((a) => mhSaleIdOf(a.href));
  const sales = new Set([mhSaleIdOf(location.href), ...links].filter((id) => id !== null));
  return { cars: cars.slice(0, MH_MOST.cars), sales: [...sales].slice(0, MH_MOST.sales) };
}

/** Has the Raynlens server told of them, from the team, on the pages that show everyone the same (isMhForAll): it reads Marhaba by itself, says
 *  what the site has of them, and reads at once what is new. Asked again as the page changes, and as long as it is in view. */
function lookMh(cards: CardRead[]) {
  const { cars, sales } = isMhForAll(location.href) ? shownOnMh(cards) : { cars: [], sales: [] };
  if (!team || !EXTENSION_SERVER || !(cars.length || sales.length)) {
    mhPage = null;
    return;
  }
  const now = Date.now();
  const shows = JSON.stringify([cars, sales]);
  if (mhPage?.shows !== shows) mhPage = { shows, since: now, told: mhPage?.told ?? 0, again: (mhPage?.told ?? 0) + MH_APART_MS, site: mhPage?.site ?? null };
  if (document.hidden) return;
  const mine = mhPage;
  const wait = Math.max(mine.since + WHOLE_MS, mine.again) - now;
  if (wait > 0) return lookAgain(wait);
  // Until the answer, which says when to ask again.
  mine.told = now;
  mine.again = now + RETRY_MS;
  const ask: Message = { type: 'rl:marhaba', cars, sales };
  void (chrome.runtime.sendMessage(ask).catch(() => null) as Promise<MhSite | null>).then((site) => {
    if (!alive() || mhPage !== mine) return;
    if (site) {
      mine.site = site;
      mine.again = Date.now() + (site.reading ? MH_READS_MS : site.fresh || site.freshSales ? MH_WAITS_MS : MH_KEEPS_MS);
    }
    scan();
  });
}

// ---------------------------------------------------------------- Al Qaryah: its calendar

/** The calendar of the page as last read: since when it reads so, what became of it, and when it may be sent again. */
interface CalendarRead extends Pick<CalendarPage, 'state' | 'sales' | 'until'> {
  said: string;
  since: number;
  again: number;
}
let calendar: CalendarRead | null = null;
/** The page is that calendar, and there is a server to tell, from the team. */
const onCalendar = () => team && ON_AQ && !!EXTENSION_SERVER && isAqCalendar(location.href);
/** The site fills its calendar bit by bit: it is whole once it has read the same for this long. */
const WHOLE_MS = 1_500;
/** A page with nothing to read by then is not a calendar Raynlens knows. */
const UNREAD_MS = 10_000;
/** The page says for this long that its calendar was read; the side panel goes on saying it. */
const NOTE_MS = 9_000;
/** Noon of a day in the Emirates, ms. */
const noonOf = (day: string) => Date.parse(`${day}T12:00:00+04:00`);

/** Reads the calendar the page shows, and has the Raynlens server told of the sales it announces: once whole, and again each
 *  time it changes. */
function lookCalendar() {
  const now = Date.now();
  const read = readAqCalendar(document, now);
  if (!read) {
    calendar = null;
    if (now < opened + UNREAD_MS) lookAgain(opened + UNREAD_MS - now);
    return;
  }
  const said = JSON.stringify(read);
  if (calendar?.said !== said) {
    // Yesterday's sale, where the page still shows it, is sent (it may run past midnight) but not counted.
    const ahead = read.sales.filter((s) => noonOf(s.day) > now - 12 * 3_600_000).length;
    calendar = { said, since: now, again: 0, state: 'reading', sales: ahead || read.sales.length, until: noonOf(read.sales.at(-1)!.day) };
  }
  const mine = calendar;
  if (mine.state === 'kept' || mine.state === 'unread') {
    if (now < mine.since + NOTE_MS) lookAgain(mine.since + NOTE_MS - now);
    return;
  }
  const wait = Math.max(mine.since + WHOLE_MS, mine.again) - now;
  if (wait > 0) return lookAgain(wait);
  // Until the answer, which says when to ask again.
  mine.again = now + RETRY_MS;
  const news: Message = { type: 'rl:calendar', calendar: read };
  void (chrome.runtime.sendMessage(news).catch(() => 'down') as Promise<CalendarPage['state']>).then((state) => {
    if (!alive() || calendar !== mine) return;
    mine.state = state;
    if (state === 'kept') mine.since = Date.now();
    scan();
  });
}

/** What the page says of itself, for the side panel. */
const calendarPage = (url: string): CalendarPage =>
  calendar
    ? { kind: 'calendar', url, state: calendar.state, sales: calendar.sales, until: calendar.until }
    : { kind: 'calendar', url, state: Date.now() < opened + UNREAD_MS ? 'reading' : 'unread', sales: 0, until: null };

/** The calendar's sales as they were just added to the Raynlens site, in words; none the rest of the time. */
const calendarNote = () =>
  calendar?.state === 'kept' && calendar.until && Date.now() < calendar.since + NOTE_MS
    ? t('aq.cal.kept', { n: calendar.sales, date: f.day(calendar.until) })
    : '';

// ---------------------------------------------------------------- Al Qaryah: its live rooms

/** The numbers of the live rooms of the sales this page lists the cars of, which it came with (aq-days.ts roomsIn): until the server has
 *  heard them, once. */
let untold: AqRoom[] | null = null;
let roomsAt = 0;

function lookRooms() {
  if (!EXTENSION_SERVER || !team) return;
  untold ??= roomsIn(aqData());
  if (!untold.length) return;
  const now = Date.now();
  if (now >= roomsAt) {
    roomsAt = now + RETRY_MS;
    const news: Message = { type: 'rl:rooms', rooms: untold };
    void (chrome.runtime.sendMessage(news).catch(() => false) as Promise<unknown>).then((heard) => {
      if (heard === true) untold = [];
    });
  }
  lookAgain(roomsAt - now);
}

// ---------------------------------------------------------------- following the page

let url = '';
/** When this page was opened, ms: the script comes with it, and stays from one page of the site to the next. */
let opened = Date.now();
let pending = 0;
/** The last lot noted as looked at (seen.ts). */
let noted = '';
/** A car of a hall sale is noted until the end of its sale's day: it may still be bid on in the room. */
const HALL_MS = 12 * 3_600_000;

/** When the page is to be looked at again, whether it changes or not. */
let againAt = 0;

/** Looks at the page again in this long, unless it is to be sooner already. In a tab that is not in view, the browser holds
 *  its timers back, up to a minute: the worker's keep the time for it, the hall does not wait. */
function lookAgain(ms: number) {
  const now = Date.now();
  if (againAt > now && againAt <= now + ms) return;
  const at = now + ms;
  againAt = at;
  const due = () => {
    if (againAt !== at) return;
    againAt = 0;
    scan();
  };
  const here = () => void window.setTimeout(due, Math.max(0, at - Date.now()));
  if (!document.hidden) return here();
  const wake: Message = { type: 'rl:wake', ms };
  try {
    void (chrome.runtime.sendMessage(wake) as Promise<unknown>).then(due, here);
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

/** The car on the block of each sale of a live room and its highest bid, for the worker, which tells the Raynlens server from the
 *  team's browsers (background.ts tellHall): at each change, and now and then while nothing moves. Not while the browser
 *  translates the page, whose words may no longer follow the sale. */
const teller = hallTeller();
const lightsOf = lightKeeper();
/** The number of the room goes with it once the address has been the same for this long: the site changes it before what it shows. */
const SAME_MS = 15_000;
function tellHall(house: 'mh' | 'aq', rooms: Room[]) {
  if (!EXTENSION_SERVER) return;
  const { tell, again } = teller.look(rooms);
  if (again !== null) lookAgain(again);
  if (!tell) return;
  const room = Date.now() - opened >= SAME_MS && (house === 'aq' ? aqRoomOf : mhRoomOf)(location.href);
  const news: Message = { type: 'rl:hall', house, page: token, ...(room && { room }), blocks: tell };
  const missed = () => lookAgain(teller.missed() + 50);
  try {
    void (chrome.runtime.sendMessage(news) as Promise<unknown>).then((heard) => (heard === true ? teller.heard() : missed()), missed);
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

/** That a sale is over, as this page of Marhaba says it: the same way. */
const ender = endTeller();
function tellEnd(said: EndSaid | null) {
  if (!EXTENSION_SERVER) return;
  const room = mhRoomOf(location.href);
  const { tell, again } = ender.look(said, room);
  if (again !== null) lookAgain(again);
  if (!tell || !said) return;
  const news: Message = { type: 'rl:hall-end', page: token, ...(room && { room }), ended: said };
  void (chrome.runtime.sendMessage(news).catch(() => false) as Promise<unknown>).then((taken) => {
    if (taken === true) ender.heard();
  });
}

/** The page of a car whose sale goes on, in the hall or, at Copart, online: its bid is asked for again this often, on the block, before its
 *  turn, and once its turn is over (the hall may come back to it). */
const ON_BLOCK_MS = 2_000;
const TO_COME_MS = 5_000;
const CAME_UP_MS = 60_000;
/** Off the block, its turn is over a few seconds later: asked for as often as on it until then, at most this long. */
const TURNING_MS = 20_000;
/** The car whose bid is asked for, the bid as last said, whether it was then on the block and when it last was, what became of it
 *  once its turn was said to be over, and until when that answer holds. */
let hallOn: { id: string; bid: number | null; on: boolean; at: number; done: { result?: Result } | null; until: number } = {
  id: '',
  bid: null,
  on: false,
  at: 0,
  done: null,
  until: 0,
};

/** The bid seen in the hall on a car, in the data its box is drawn from. */
function seeBid(id: string, bid: number) {
  const lot = lite?.lots[id];
  if (lite && lot?.hall) lite = { ...lite, lots: { ...lite.lots, [id]: { ...lot, hall: { ...lot.hall, bid } } } };
}

/** Its turn over there, and what became of it; or under way again, until the data of the lots say when its sale is over. */
function seeTurn(id: string, done: { result?: Result } | null) {
  const lot = lite?.lots[id];
  if (lite && lot?.hall) lite = { ...lite, lots: { ...lite.lots, [id]: { ...lot, over: done ? 0 : Infinity, result: done?.result } } };
}

/** The box on that page follows the hall too: the server says the last bid seen on the car (from whoever has the room open, else by its
 *  house's own page), then what became of it, as long as its sale goes on and the page is in view. */
function followHall(id: string, lot: LiteLot) {
  const now = Date.now();
  if (hallOn.id !== id) hallOn = { id, bid: null, on: false, at: 0, done: null, until: 0 };
  if (!EXTENSION_SERVER || !lot.hall || lot.apart || document.hidden || now < lot.ends || (isOver(lot) && !hallOn.done)) return;
  // The data of the lots were read again: they may be a minute behind, or ahead.
  if (hallOn.bid !== null && lot.hall.bid !== hallOn.bid) {
    seeBid(id, hallOn.bid);
    hallOn.until = Math.min(hallOn.until, now);
  }
  if (hallOn.done && !isOver(lot)) {
    seeTurn(id, hallOn.done);
    hallOn.until = Math.min(hallOn.until, now);
  }
  if (now < hallOn.until) return lookAgain(hallOn.until - now);
  // Until the answer, which says when to ask again.
  hallOn.until = now + RETRY_MS;
  const ask: Message = { type: 'rl:hall-bids' };
  void (chrome.runtime.sendMessage(ask).catch(() => null) as Promise<Record<string, HallBid> | null>).then((cars) => {
    if (!alive() || hallOn.id !== id) return;
    const d = cars?.[id];
    if (d && d.bid !== null && d.bid !== hallOn.bid) {
      hallOn.bid = d.bid;
      seeBid(id, d.bid);
    }
    hallOn.on = !!d?.on;
    const t = Date.now();
    if (hallOn.on) hallOn.at = t;
    if (d && (d.done && !d.on || hallOn.done)) seeTurn(id, (hallOn.done = d.done && !d.on ? { result: d.result } : null));
    // Not among them: its turn has not come, or came a while ago, its last bid being then in the data of the lots.
    if (cars && !d) hallOn.done = null;
    const over = d ? d.done : !!lite?.lots[id]?.hall?.bid;
    hallOn.until = t + (!cars ? RETRY_MS : hallOn.on ? ON_BLOCK_MS : over ? CAME_UP_MS : t - hallOn.at < TURNING_MS ? ON_BLOCK_MS : TO_COME_MS);
    scan();
  });
}

/** Copart's live sales are in a frame of this page: cp-live.ts speaks for it. */
const isAround = () => ON_CP && document.querySelector(CP_FRAME) !== null;

/** When the page was last looked at. */
let looked = 0;

function scan() {
  looked = Date.now();
  if (!alive()) return stop();
  if (location.href !== url) {
    url = location.href;
    opened = looked;
    calendar = null;
    mhPage = null;
    hint = false;
    ran = null;
  }
  if (ON_AQ) {
    lookAq();
    askWorth();
    if (onCalendar()) lookCalendar();
    lookRooms();
    drawBar();
  }
  if (ON_PL) {
    lookPl();
    askWorth();
  }
  if (ON_CP) {
    lookCp();
    askWorth();
  }
  const id = carIdOf(url);
  // A lot looked at while it can still be bid on: once its sale is over, the panel's « Mes achats » asks whether it was won.
  const lot = id ? lite?.lots[id] : undefined;
  if (id && lot && !lot.apart && id !== noted) {
    noted = id;
    if (Date.now() < lot.ends + (lot.hall ? HALL_MS : 0)) void noteSeen(id);
  }
  if (id && lot?.hall) followHall(id, lot);
  const read = id ? readLot(id) : null;
  const cards = readCards(id);
  drawBadges(cards);
  drawBox(id, read);
  page = id && read ? lotPage(addressOf(url), id, read) : listed(addressOf(url), cards);
  if (page.kind === 'room') {
    const { rooms, again } = lightsOf(page.rooms);
    page = { ...page, rooms };
    if (again !== null) lookAgain(again);
    if (!page.translated) tellHall(ON_AQ ? 'aq' : 'mh', rooms);
  }
  if (ON_MH) {
    tellEnd(page.kind === 'room' && !page.rooms.length ? endSaid() : null);
    // In a live room, the page says where the sale stands: nothing else.
    if (page.kind === 'room' && page.rooms.length) mhPage = null;
    else lookMh(cards);
    if (mhPage?.site && (page.kind === 'list' || page.kind === 'sale' || page.kind === 'room' || page.kind === 'other')) page = { ...page, site: mhPage.site };
  }
  if (isAround()) return;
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
  // A live room in a tab that is not in view: at once, or a second after the last look.
  if (document.hidden && page?.kind === 'room') {
    const since = Date.now() - looked;
    if (since >= 1_000) scan();
    else lookAgain(1_000 - since);
  } else schedule();
});
let poll = 0;
let fresh = 0;
let soon = 0;
let tick = 0;
const LITE: Message = { type: 'rl:lite' };

/** The team's code was typed in the panel, or taken away. */
function onTeam(is: boolean) {
  if (is === team) return;
  team = is;
  if (run && !team) run.stop = true;
  teller.anew();
  ender.anew();
  calendar = null;
  ran = null;
  // The cars of the page are asked for again: they are now kept for the site, or no longer.
  holds = 0;
  scan();
}

function onStorage(changes: Record<string, chrome.storage.StorageChange>, area: string) {
  if (area !== 'local') return;
  const is = devIn(changes);
  if (is !== null) onTeam(is);
  if (HALLS_OFF_KEY in changes) {
    teller.anew();
    ender.anew();
    schedule();
  }
  if (!(STATE_KEY in changes)) return;
  const next = parseState((changes[STATE_KEY].newValue ?? {}) as Partial<ExtState>);
  // Logged in or out, a plan taken or over: the data the server gives change with them.
  const moved = next.plan !== state.plan || next.freeCar !== state.freeCar;
  setState(next);
  scan();
  if (moved && EXTENSION_SERVER) readLiteAgain();
}

/** The compact data of the lots, again (the worker reads them from the server when its copy is old). */
function readLiteAgain() {
  if (ASKS) {
    holds = 0;
    schedule();
    return;
  }
  void askLite().then((d) => {
    if (!alive()) return;
    takeLite(d);
    schedule();
  });
}

const askLite = () => chrome.runtime.sendMessage(LITE).catch(() => null) as Promise<Lite | null>;

/** The data as the worker gives them; it is asked again soon while the server does not answer. */
function takeLite(d: Lite | null) {
  // Put to sleep meanwhile, the worker may have lost the last ones: the page keeps its own, as long as it would have.
  if (d?.out === 'none' && lite && (!lite.out || lite.out === 'old') && isKept(Date.parse(lite.at), Date.now())) lite = { ...lite, out: 'old' };
  else if (d) lite = d;
  window.clearTimeout(soon);
  if (EXTENSION_SERVER && (!d || d.out)) soon = window.setTimeout(readLiteAgain, RETRY_MS);
}

function onMessage(msg: unknown, _sender: chrome.runtime.MessageSender, reply: (r: unknown) => void) {
  // The side panel asks what the page shows.
  if (isMessage(msg) && msg.type === 'rl:page' && !msg.page) {
    if (!isAround()) reply(page ?? pageNow());
    return false;
  }
  if (ASKS && isMessage(msg) && msg.type === 'rl:open-card') openCard(msg.id);
  if (ON_CP && isMessage(msg) && msg.type === 'rl:show-foot') showFoot();
  return false;
}

function stop() {
  if (run) run.stop = true;
  observer.disconnect();
  window.removeEventListener('resize', schedule);
  document.removeEventListener('visibilitychange', onSeen);
  document.removeEventListener('load', schedule, true);
  window.clearInterval(poll);
  window.clearInterval(fresh);
  window.clearTimeout(soon);
  window.clearInterval(tick);
  window.clearTimeout(pending);
  window.clearTimeout(waiting);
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
  // The cars of Al Qaryah, PLC Auction and Copart are not in the data: those of their pages are asked for as they are looked at.
  const [data, saved, code] = await Promise.all([ASKS ? null : askLite(), readState(), readDev()]);
  if (!alive()) return;
  if (!ASKS) takeLite(data);
  setState(saved);
  team = code !== '';
  chrome.storage.onChanged.addListener(onStorage);
  // Al Qaryah's site gives a card its photo by a new address of the same image.
  const photos = ON_AQ ? { attributes: true, attributeFilter: ['src'] } : {};
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, ...photos });
  // A window made narrower or wider, as when the side panel opens or closes: the site shows its other layout.
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', onSeen);
  // PLC Auction: a card's photo is told from its icons by its size, known once it is there.
  if (ON_PL) document.addEventListener('load', schedule, true);
  // Pages that change without touching the page's content, and a last look in case a change was missed.
  poll = window.setInterval(() => (location.href !== url ? scan() : undefined), 700);
  // Time passing alone: a sale coming to its end, a deadline drawing near.
  tick = window.setInterval(schedule, 30_000);
  // With the Raynlens server, the data again every few minutes: new lots, new values (askWorth does it where it asks).
  if (EXTENSION_SERVER && !ASKS) fresh = window.setInterval(readLiteAgain, 3 * 60_000);
  scan();
}

chrome.runtime.onMessage.addListener(onMessage);
// The site builds its pages in the browser: wait until it has, so the marks never upset the page while it starts.
const later = () => window.setTimeout(() => void start(), 800);
if (document.readyState === 'complete') later();
else window.addEventListener('load', later, { once: true });
