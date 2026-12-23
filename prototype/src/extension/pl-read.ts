// PLC Auction's pages, read in the visitor's own browser: the car of a page, and the cars of its lists. Those in the Emirates
// only, and facts of the cars only. A value is looked at when the words before it are one of the labels below, or on a car's
// card when it can be nothing else (a mileage, a damage). Never the chassis number, which the site writes in its titles and its
// addresses, nor what a page says of the visitor: their account, their deposit, their own bids.
//
// Nothing here rests on the names the site gives the parts of its pages: a car's card is the largest block whose links lead to
// that car alone, and a page's facts are found by their words. The figures are read in the languages of the site seen so far
// (English, Spanish, Ukrainian, Russian); the words, such as the damage, in English only.

import { inUae, isDealer, plPageOf, type PlPage } from './pl';
import { AED_PER_USD } from '../lib/money';

/** A car as the extension sends it to the server, which checks each field again (collector/src/plc.ts). */
export interface PlSeen {
  from: number;
  ref: string;
  /** "2020 Toyota Corolla". */
  name: string;
  km: number | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  keys: boolean | null;
  /** The damage it is declared with, "Not Damaged" when it has none. Null when it is not known. */
  damage: string[] | null;
  /** "Run & Drive". */
  state: string[];
  /** US dollars: the current bid, 0 with none yet; once the auction is over, the last one. Null when it is not known. */
  bid: number | null;
  /** US dollars: the price of a car sold without an auction. */
  price: number | null;
  /** UTC: when its auction ends. */
  endsAt: string | null;
  /** The page says that the auction is over. */
  over: boolean;
  /** The house that sells it, when the page names one Raynlens knows. */
  house: string | null;
  place: string | null;
  photos: number;
  /** Read on its own page, which says more than its card. */
  page: boolean;
  /** The address of its page, when it holds no chassis number. */
  url: string | null;
}

export interface PlCard {
  seen: PlSeen;
  /** Its photo, else the whole card. */
  photo: Element;
  /** The link to its page, followed when the reader asks for the car in the panel. */
  link: HTMLAnchorElement;
}

export interface PlRead {
  /** The car of the page, when it is the page of a car in the Emirates and its name shows. */
  car: PlSeen | null;
  /** The page is that of a car in another country: nothing of it is read, nor of the other cars it shows. */
  abroad: boolean;
  /** Where the page shows the car's bid, or its price. */
  spot: Element | null;
  /** The other cars of the page. */
  cards: PlCard[];
}

/** A piece of text of the page, as it is written, and the element it is in. */
interface Piece {
  text: string;
  el: Element;
}

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const latin = (s: string) => /[a-z]/i.test(s) && !/[^\u0000-\u024f\u2010-\u2027]/.test(s);

/** What never holds the car's facts. */
const ASIDE = 'script, style, noscript, template, svg, nav, footer, textarea, select';

/** The texts of a block in their order, those of the blocks `without` left out. */
function piecesOf(root: Element, without: ReadonlySet<Element> = new Set()): Piece[] {
  const out: Piece[] = [];
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => {
    if (n.nodeType !== Node.ELEMENT_NODE) return /\S/.test(n.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    const e = n as Element;
    // The site's header, unless it is the one of the car, with its name.
    return without.has(e) || e.matches(ASIDE) || (e.localName === 'header' && !e.querySelector('h1')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.parentElement) out.push({ text: tidy(n.nodeValue), el: n.parentElement });
  return out;
}

// ---------------------------------------------------------------- figures

/** "1 800", "1,800", "1.800", "1800.00": a whole number; null for anything else. */
function wholeOf(text: string): number | null {
  const t = text
    .replace(/[\s'\u2019]/g, '')
    .replace(/[.,](?=\d{3}(?:\D|$))/g, '')
    .replace(/[.,]\d{0,2}$/, '');
  return /^\d{1,9}$/.test(t) ? Number(t) : null;
}

const FIGURE = "\\d[\\d\\s.,'\\u2019]*";
/** "1 800 USD", "$1,800", "AED 6,610". */
const AMOUNT = new RegExp(`(usd|us\\$|\\$|aed)?\\s*(${FIGURE})(usd|us\\$|\\$|aed)?`, 'i');
/** A piece of an amount: a figure, a currency, or both. */
const AMOUNT_BIT = /^(?:[\d\s.,'\u2019()\u2248~$-]|usd|aed)+$/i;
const NO_BID = /^(?:no bids?(?: yet)?|sin pujas|немає ставок|ставок немає|нет ставок|ставок нет|[-\u2013\u2014]+)$/i;

/** The amount that follows a label, in US dollars: `rest` of its own text, then the pieces after it, as far as they are one.
 *  0 when it says there is no bid. The site's prices are in US dollars; in dirhams too, should it offer them. */
function amountAt(pieces: Piece[], at: number, rest: string): number | null {
  if (NO_BID.test(rest || (pieces[at + 1]?.text ?? ''))) return 0;
  let text = rest;
  for (let i = at + 1; ; i++) {
    const m = AMOUNT.exec(text);
    const next = i <= at + 4 ? pieces[i]?.text : undefined;
    const more = next !== undefined && AMOUNT_BIT.test(next);
    if (m && (m[1] || m[3] || !more)) {
      const n = wholeOf(m[2]);
      return n === null ? null : /^aed$/i.test(m[1] ?? m[3] ?? '') ? Math.round(n / AED_PER_USD) : n;
    }
    if (!more) return null;
    text = `${text} ${next}`;
  }
}

const KM = new RegExp(`(${FIGURE})(?:km|км)(?!\\p{L})`, 'iu');
const MILES = new RegExp(`(${FIGURE})(?:mi|miles?|миль)(?!\\p{L})`, 'iu');
/** "66 991 km (41 626 mi)": kilometres. */
function kmIn(text: string): number | null {
  const km = KM.exec(text);
  if (km) return wholeOf(km[1]);
  const miles = wholeOf(MILES.exec(text)?.[1] ?? '');
  return miles === null ? null : Math.round(miles * 1.609344);
}
const kmAt = (pieces: Piece[], at: number, rest: string): number | null => {
  const text = [rest, ...pieces.slice(at + 1, at + 4).map((p) => (p.text.length <= 40 && !labelOf(p.text) ? p.text : ''))].join(' ').trim();
  return kmIn(text) ?? wholeOf(/^[\d\s.,]+$/.test(rest) ? rest : (pieces[at + 1]?.text ?? ''));
};

// ---------------------------------------------------------------- when the auction ends

/** The months, by the beginning of their name: English, Spanish, Russian, Ukrainian. */
const MONTHS = [
  /^(?:jan|ene|янв|січ)/i,
  /^(?:feb|фев|лют)/i,
  /^(?:mar|мар|бер)/i,
  /^(?:apr|abr|апр|кві)/i,
  /^(?:may|мая|май|тра)/i,
  /^(?:jun|июн|чер)/i,
  /^(?:jul|июл|лип)/i,
  /^(?:aug|ago|авг|сер)/i,
  /^(?:sep|set|сен|вер)/i,
  /^(?:oct|окт|жов)/i,
  /^(?:nov|ноя|лис)/i,
  /^(?:dec|dic|дек|гру)/i,
];
const monthOf = (word: string) => MONTHS.findIndex((m) => m.test(word));

/** Minutes ahead of UTC. The site writes the hours in the visitor's own zone, and says which. */
const ZONES: Record<string, number> = {
  UTC: 0, GMT: 0, WET: 0, WEST: 60, BST: 60, CET: 60, CEST: 120, EET: 120, EEST: 180, MSK: 180, GST: 240,
  EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420,
};
function zoneIn(text: string): number | null {
  const off = /(?:utc|gmt)\s*([+\-\u2212])\s*(\d{1,2})(?::?(\d\d))?/i.exec(text);
  if (off) return (off[1] === '+' ? 1 : -1) * (Number(off[2]) * 60 + Number(off[3] ?? 0));
  const name = /\b(?:utc|gmt|west|wet|bst|cest|cet|eest|eet|msk|gst|[ecmp][sd]t)\b/i.exec(text)?.[0].toUpperCase();
  return name ? ZONES[name] : null;
}

/** "8 PM", "6:00", "18:30:00": minutes since midnight. */
function clockIn(text: string): number | null {
  const [, h12, m12, half] = /(?:^|\D)(\d{1,2})(?::(\d\d))?(?::\d\d)?\s*([ap])\.?\s?m\b/i.exec(text) ?? [];
  if (h12) return Number(h12) >= 1 && Number(h12) <= 12 ? ((Number(h12) % 12) + (/p/i.test(half) ? 12 : 0)) * 60 + Number(m12 ?? 0) : null;
  const [, h, m] = /(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?!\d)/.exec(text) ?? [];
  return h ? Number(h) * 60 + Number(m) : null;
}

/** "01 oct, 2026", "Dec 28", "28.12.2026", "2026-12-28": its year, if any, its month from 0, its day. */
function dayIn(text: string): { y: number | null; m: number; d: number } | null {
  const iso = /(\d{4})-(\d\d)-(\d\d)/.exec(text);
  if (iso) return { y: Number(iso[1]), m: Number(iso[2]) - 1, d: Number(iso[3]) };
  const year = (s: string | undefined) => (s ? Number(s) : null);
  for (const [, d, word, y] of text.matchAll(/(?<!\d)(\d{1,2})(?:st|nd|rd|th|\.)?\s+(?:de\s+)?(\p{L}{3,})\.?,?\s*(?:de\s+)?((?:20)\d\d)?/giu))
    if (monthOf(word) >= 0) return { y: year(y), m: monthOf(word), d: Number(d) };
  for (const [, word, d, y] of text.matchAll(/(\p{L}{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d:])(?:,?\s*((?:20)\d\d))?/giu))
    if (monthOf(word) >= 0) return { y: year(y), m: monthOf(word), d: Number(d) };
  const [, a, dot, b, y] = /(?<!\d)(\d{1,2})([./])(\d{1,2})[./]((?:20)\d\d)(?!\d)/.exec(text) ?? [];
  if (!a) return null;
  // With slashes, the day or the month first: only when one of them can be no month.
  const [p, q] = [Number(a), Number(b)];
  if (dot === '.' || p > 12) return { y: Number(y), m: q - 1, d: p };
  return q > 12 ? { y: Number(y), m: p - 1, d: q } : null;
}

/** The moment a text writes, its day and its hour: ms. Without its year, the closest one. */
function momentIn(text: string, now: number): number | null {
  const direct = /\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)/.exec(text);
  if (direct) return Date.parse(direct[0]) || null;
  const day = dayIn(text);
  const clock = clockIn(text);
  if (!day || clock === null || day.m < 0 || day.m > 11 || day.d < 1 || day.d > 31) return null;
  const zone = zoneIn(text);
  const at = (y: number) =>
    zone === null ? new Date(y, day.m, day.d, 0, clock).getTime() : Date.UTC(y, day.m, day.d, 0, clock) - zone * 60_000;
  if (day.y !== null) return at(day.y);
  const y = new Date(now).getFullYear();
  return [y - 1, y, y + 1].map(at).reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
}

/** "2d 5h 10m", "2 days 05:10:03": the time left, ms. Null when it is not said to the minute. */
function leftIn(text: string): number | null {
  const unit = (names: string) => Number(new RegExp(`(\\d{1,3})\\s*(?:${names})(?!\\p{L})`, 'iu').exec(text)?.[1] ?? NaN);
  const days = unit('d|days?|días?|дн\\p{L}*|д|день');
  const clock = /(?<![\d:])(?:(\d{1,3})\s*:\s*)?(\d{1,2})\s*:\s*([0-5]?\d)\s*:\s*([0-5]?\d)(?![\d:])/.exec(text);
  if (clock) return (((Number(clock[1] ?? (days || 0)) * 24 + Number(clock[2])) * 60 + Number(clock[3])) * 60 + Number(clock[4])) * 1000;
  const parts = [days, unit('h|hrs?|hours?|horas?|год\\p{L}*|г|час\\p{L}*|ч'), unit('m|mins?|minutes?|minutos?|хв\\p{L}*|мин\\p{L}*|м'), unit('s|secs?|seconds?|segundos?|сек\\p{L}*|с')];
  // One unit alone could be anything ("5 m"), and days and hours alone would say an end that keeps moving.
  if (Number.isNaN(parts[2]) || parts.filter((n) => !Number.isNaN(n)).length < 2) return null;
  const [d, h, m, s] = parts.map((n) => n || 0);
  return (((d * 24 + h) * 60 + m) * 60 + s) * 1000;
}

/** An end, and how sure it is: 3 with its zone, 2 from the time left, 1 in a zone that is not said, taken as the visitor's own. */
interface End {
  at: number;
  sure: 1 | 2 | 3;
}
const surer = (a: End | null, b: End | null) => (a && b ? (b.sure > a.sure ? b : a) : (a ?? b));

/** An end worked out from the time left is given to the minute. */
const STEP = 60_000;
function endIn(text: string, now: number): End | null {
  const at = momentIn(text, now);
  if (at !== null) return { at, sure: zoneIn(text) !== null || /\dT\d\d:\d\d\S*(?:Z|[+-]\d\d:?\d\d)/.test(text) ? 3 : 1 };
  const left = leftIn(text);
  return left ? { at: Math.round((now + left) / STEP) * STEP, sure: 2 } : null;
}

/** A piece of a date or of a time left: figures, a month, a zone, a unit. */
const TIME_BIT =
  /^(?:[\d\s:.,/|()+\u2212\u2013\u2014-]|a\.?m\b\.?|p\.?m\b\.?|(?:utc|gmt|west|wet|bst|cest|cet|eest|eet|msk|gst|[ecmp][sd]t)\b|(?:at|de|a las|о|в)(?!\p{L})|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|ene|abr|ago|set|dic|янв|фев|мар|апр|мая|май|июн|июл|авг|сен|окт|ноя|дек|січ|лют|бер|кві|тра|чер|лип|сер|вер|жов|лис|гру)\p{L}*|(?:days?|d|días?|hours?|hrs?|h|horas?|min(?:ute|uto)?s?|m|sec(?:ond)?s?|segundos?|s|st|nd|rd|th|дн\p{L}*|день|д|год\p{L}*|г|час\p{L}*|ч|хв\p{L}*|мин\p{L}*|м|сек\p{L}*|с)(?!\p{L}))+$/iu;

/** The end that follows a label: its text, then the pieces after it as far as they are of a date or a time left. */
function endAt(pieces: Piece[], at: number, rest: string, now: number): End | null {
  let text = rest;
  let best: End | null = null;
  for (let i = at + 1; ; i++) {
    const marked = pieces[i - 1].el.closest('time[datetime]')?.getAttribute('datetime');
    best = (marked && endIn(marked, now)) || endIn(text, now) || best;
    const next = i <= at + 14 ? pieces[i]?.text : undefined;
    if (next === undefined || !TIME_BIT.test(next)) return best;
    text = `${text} ${next}`;
  }
}

// ---------------------------------------------------------------- labels

type Field = 'place' | 'km' | 'damage' | 'damage2' | 'keys' | 'body' | 'fuel' | 'gearbox' | 'color' | 'last' | 'bid' | 'price' | 'end' | 'left';
const LABELS = Object.entries({
  place: 'location|ubicación|localización|розташування|місцезнаходження|локація|расположение|местонахождение|местоположение|локация',
  km: 'odometer|mileage|odómetro|kilometraje|одометр|пробіг|пробег',
  damage: 'primary damage|main damage|damages?',
  damage2: 'secondary damage',
  keys: 'keys?|llaves?|ключ[іи]?',
  body: 'body(?: type| style)?',
  fuel: 'fuel(?: type)?',
  gearbox: 'transmission|gearbox',
  color: '(?:exterior |body )?colou?r',
  last: 'winning bid|final (?:bid|price)|last bid|sold (?:for|at)|puja ganadora|(?:puja|precio) final|переможна ставка|фінальна (?:ставка|ціна)|выигрышная ставка|(?:финальная|итоговая) (?:ставка|цена)',
  bid: 'current (?:bid|price|auction price)|highest bid|(?:puja|oferta|precio) actual|поточна (?:ставка|ціна)|текущая (?:ставка|цена)',
  price: 'buy (?:it )?now(?: price)?|fixed price|price|compr[ae]r? ahora|precio(?: fijo| de compra inmediata)?|купити зараз|(?:фіксована )?ціна|купить сейчас|(?:фиксированная )?цена',
  end: '(?:auction|sale) (?:time|date|date and time|ends?|end (?:time|date)|starts?|start (?:time|date))|ends? (?:on|at)|(?:fecha|hora)(?: y hora)? de (?:la )?subasta|(?:дата|час)(?: (?:та|і) час)? аукціону|(?:дата|время)(?: и время)? аукциона',
  left: '(?:auction |sale )?(?:ends?|starts?|begins?) in|time (?:left|remaining)|remaining time|(?:termina|empieza) en|tiempo restante|залишилось|до (?:кінця|початку)(?: аукціону)?|осталось|до (?:конца|начала)(?: аукциона)?',
} satisfies Record<Field, string>).map(([field, names]) => [field as Field, new RegExp(`^(?:${names})(?:\\s*[:\\uff1a]\\s*|\\s*$|\\s+(?=[\\d$]))(.*)$`, 'iu')] as const);

/** The label a text is, or starts with, and what follows it there. */
function labelOf(text: string): { field: Field; rest: string } | null {
  if (text.length > 160) return null;
  for (const [field, name] of LABELS) {
    const m = name.exec(text);
    if (m) return { field, rest: m[1].trim() };
  }
  return null;
}

const NOTHING = /^(?:n\/?a|none|unknown|no information|not specified|no data|[-\u2013\u2014?]+)$/i;
/** The words that follow a label: the rest of its text, else the next piece. */
function wordsAt(pieces: Piece[], at: number, rest: string): string | null {
  const text = rest || (pieces[at + 1]?.text ?? '');
  return text && text.length <= 60 && !NOTHING.test(text) && (rest || !labelOf(text)) ? text : null;
}

/** What the labels of a block give, the first of each: the figures, the words, and the block's text of the bid or the price. */
interface Facts {
  words: Partial<Record<Field, string>>;
  usd: Partial<Record<'last' | 'bid' | 'price', number>>;
  km: number | null;
  end: End | null;
  spot: Element | null;
}
function factsOf(pieces: Piece[], now: number): Facts {
  const facts: Facts = { words: {}, usd: {}, km: null, end: null, spot: null };
  pieces.forEach(({ text, el }, i) => {
    const label = labelOf(text);
    if (!label) return;
    const { field, rest } = label;
    if (field === 'last' || field === 'bid' || field === 'price') {
      if (facts.usd[field] !== undefined) return;
      const usd = amountAt(pieces, i, rest);
      if (usd === null) return;
      facts.usd[field] = usd;
      facts.spot ??= el;
    } else if (field === 'km') facts.km ??= kmAt(pieces, i, rest);
    else if (field === 'end' || field === 'left') facts.end = surer(facts.end, endAt(pieces, i, rest, now));
    else facts.words[field] ??= wordsAt(pieces, i, rest) ?? undefined;
  });
  return facts;
}

// ---------------------------------------------------------------- words

/** A chassis number, whole or its beginning with stars for the rest. */
const CODE = /^(?=(?:.*\d){3})[a-z0-9*]{7,}$|\*{2,}/i;
const FROM = '(?:from|de|з|із|из)';

/** "JTDBR32E120****** Toyota Corolla 2020 from Dubai (UAE) (Lot: 12345678)": "2020 Toyota Corolla". Null when it names no car. */
function nameIn(title: string): string | null {
  const text = title
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !CODE.test(w))
    .join(' ');
  const first = new RegExp(`^((?:19|20)\\d\\d)\\s+(?!${FROM}\\s)(.+?)(?:\\s+${FROM}\\s.*)?$`, 'iu').exec(text);
  const last = first ? null : /^(.*\S)\s+((?:19|20)\d\d)(?=[\s,.]|$)/.exec(text);
  const [year, car] = first ? [first[1], first[2]] : last ? [last[2], last[1]] : ['', new RegExp(`^(.+?)\\s+${FROM}\\s`, 'iu').exec(text)?.[1] ?? ''];
  return car && latin(car) && car.length <= 72 ? `${year} ${car}`.trim() : null;
}
/** "… from Dubai (UAE)": "Dubai". */
function placeIn(title: string): string | null {
  const place = new RegExp(`\\s${FROM}\\s+([^()]+?)\\s*\\((?:UAE|EAU|ОАЕ|ОАЭ)\\)`, 'iu').exec(title)?.[1];
  return place && latin(place) && place.length <= 40 ? place.normalize('NFD').replace(/\p{M}/gu, '') : null;
}

const UNHURT = /^(?:not|no|without)\s+(?:visible\s+)?damaged?s?$/i;
const HURT = /^(?!primary\b|secondary\b|main\b|no\b|without\b)[a-z][a-z&/' -]{1,30}\sdamages?$/i;
/** The damage a block says without a label: "Front damage", "Minor damage"; "Not Damaged". */
function hurtIn(pieces: Piece[]): string[] | null {
  const parts = pieces.filter((p) => p.text.length <= 80).flatMap((p) => p.text.split(/\s*[,;|\u2022\u00b7]\s*/));
  const hurt = [...new Set(parts.filter((p) => HURT.test(p)))];
  return hurt.length ? hurt.slice(0, 4) : parts.some((p) => UNHURT.test(p)) ? ['Not Damaged'] : null;
}
const STATE = /^(?:runs?\s*(?:&|and)\s*drives?|engine\s+starts?(?:\s+program)?|(?:does\s+not|won['\u2019]t)\s+start|non[\s-]?runner|stationary)$/i;
const stateIn = (pieces: Piece[]) => [...new Set(pieces.filter((p) => STATE.test(p.text)).map((p) => p.text))].slice(0, 2);

const OVER =
  /^(?:the\s+)?(?:auction|bidding|sale)\s+(?:has\s+|is\s+)?(?:ended|over|closed|completed|finished)(?!\p{L})|^sold(?:\s+out)?[.!]?$|^(?:la\s+)?subasta\s+(?:ha\s+|está\s+)?(?:finaliz|termin|cerrad|conclu|venci)|^аукц[іи]он\s+(?:заверш|закінч|закрит|окончен|закрыт)/iu;
const overIn = (pieces: Piece[]) => pieces.some((p) => p.text.length <= 90 && OVER.test(p.text));

const HOUSES: [RegExp, string][] = [
  [/emirates\s+auction/i, 'Emirates Auction'],
  [/copart/i, 'Copart'],
];

// ---------------------------------------------------------------- the page's own data

interface PlData {
  km: number | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  usd: number | null;
  over: boolean;
}
type Json = Record<string, unknown>;
const said = (v: unknown) => (typeof v === 'string' && tidy(v).length <= 30 && !NOTHING.test(tidy(v)) ? tidy(v) || null : null);

/** What the page's data say of its car (schema.org), when they are this car's: the site may move from one car to another without
 *  a new page. Its chassis number is there too: never looked at. */
function dataOf(doc: Document, page: PlPage): PlData | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const json = JSON.parse(script.textContent ?? '') as Json | Json[];
      const nodes = (Array.isArray(json) ? json : Array.isArray(json['@graph']) ? (json['@graph'] as Json[]) : [json]).filter((n) => n && typeof n === 'object');
      const offerOf = (n: Json) => [n.offers].flat()[0] as Json | undefined;
      const car = nodes.find(
        (n) =>
          [n['@type']].flat().some((x) => /^(?:car|vehicle|motorcycle|product)$/i.test(String(x))) &&
          [n.url, n['@id'], n.sku, n.productID, n.name, offerOf(n)?.url].some((v) => (typeof v === 'string' || typeof v === 'number') && String(v).toLowerCase().includes(page.ref)),
      );
      if (!car) continue;
      const meter = car.mileageFromOdometer as Json | string | undefined;
      const km =
        typeof meter === 'string'
          ? kmIn(meter)
          : meter && (typeof meter.value === 'number' || typeof meter.value === 'string')
            ? kmIn(`${meter.value} ${/smi|mi/i.test(String(meter.unitCode ?? meter.unitText ?? '')) ? 'mi' : 'km'}`)
            : null;
      const offer = offerOf(car);
      const price = Number(offer?.price);
      return {
        km,
        fuel: said(car.fuelType),
        body: said(car.bodyType),
        gearbox: said(car.vehicleTransmission),
        color: said(car.color),
        usd: offer && offer.priceCurrency === 'USD' && Number.isFinite(price) && price >= 0 ? Math.round(price) : null,
        over: /(?:SoldOut|OutOfStock|Discontinued)$/i.test(String(offer?.availability ?? '')),
      };
    } catch {
      // Not data: the page's own words, then.
    }
  }
  return null;
}

/** The sentences of a page's description that give its price, in English, when no label does. */
const BID_SAID = new RegExp(`(?:current auction price for the lot (?:remains|is)|cost of the lot is)\\s*(${FIGURE})usd`, 'i');
const PRICE_SAID = new RegExp(`(?:fixed (?:\\(?buy[ -]now\\)? )?price of|at the price of)\\s*(${FIGURE})usd`, 'i');
const amountSaid = (pieces: Piece[], sentence: RegExp): number | null => {
  for (const { text } of pieces) {
    const m = text.length > 30 ? sentence.exec(text) : null;
    if (m) return wholeOf(m[1]);
  }
  return null;
};

/** Where the page shows an amount, when no label says it: the first text that is that amount alone. */
const placeOf = (pieces: Piece[], usd: number | null): Element | null =>
  usd ? (pieces.find(({ text }) => text.length <= 24 && AMOUNT_BIT.test(text) && wholeOf(AMOUNT.exec(text)?.[2] ?? '') === usd && /usd|\$/i.test(text))?.el ?? null) : null;

// ---------------------------------------------------------------- the cars

const isoOf = (ms: number | undefined) => (ms !== undefined && Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/** The words of the page are English: its address names no other language, and the browser did not translate it. */
function inEnglish(doc: Document, url: string): boolean {
  const lang = doc.documentElement.lang;
  return !/^https:\/\/[^/]+\/(?!en\/)[a-z]{2}\//i.test(url) && (!lang || /^en\b/i.test(lang)) && !/\btranslated-(?:ltr|rtl)\b/.test(doc.documentElement.className);
}

const LINK = 'a[href*="/auction/lot/"]';
/** What holds the cards, never one of them. */
const HOLDER = 'main, body, ul, ol, table, tbody, header, footer, nav';

/** The largest block around a link whose links lead to that car alone. */
function cardOf(link: Element, name: string): Element {
  let card = link;
  for (let up = link.parentElement; up && !up.matches(HOLDER) && !up.querySelector('h1'); up = up.parentElement) {
    if ([...up.querySelectorAll<HTMLAnchorElement>(LINK)].some((a) => keyOf(plPageOf(a.href)) !== name)) break;
    card = up;
  }
  return card;
}
const keyOf = (p: PlPage | null) => (p ? `${p.from}-${p.ref}` : '');

/** The largest picture of a card: its photo, not an icon; null when it has none. */
function photoOf(card: Element): Element | null {
  let best: HTMLImageElement | null = null;
  let area = -1;
  for (const image of card.querySelectorAll('img')) {
    if (/\.svg(?:[?#]|$)|^data:image\/svg/i.test(image.currentSrc || image.src)) continue;
    const { width, height } = image.getBoundingClientRect();
    if ((width > 0 && width < 60) || width * height <= area) continue;
    best = image;
    area = width * height;
  }
  return best && best.parentElement?.localName === 'picture' ? best.parentElement : best;
}

/** A car of a list, by what its card says. */
function carOfCard(page: PlPage, pieces: Piece[], english: boolean, now: number): PlSeen | null {
  const titles = pieces.filter((p) => p.text.length >= 5 && p.text.length <= 140);
  // Its title, when it is the car its address names; else its address.
  const title = titles.find((p) => {
    const name = nameIn(p.text);
    return name !== null && /^\d{4} /.test(name) && (!page.name || page.name.slice(0, 4) === name.slice(0, 4));
  });
  const name = (title && nameIn(title.text)) ?? page.name;
  if (!name) return null;
  const facts = factsOf(pieces, now);
  const { last, bid, price } = facts.usd;
  const loose = pieces.find((p) => p.text.length <= 40 && kmIn(p.text) !== null && !labelOf(p.text));
  return {
    from: page.from,
    ref: page.ref,
    name,
    km: facts.km ?? (loose ? kmIn(loose.text) : null),
    fuel: null,
    body: null,
    gearbox: null,
    color: null,
    keys: null,
    damage: english ? hurtIn(pieces) : null,
    state: english ? stateIn(pieces) : [],
    bid: isDealer(page.from) ? null : (last ?? bid ?? null),
    price: price ?? (isDealer(page.from) ? (bid ?? null) : null),
    endsAt: isoOf((facts.end ?? pieces.reduce<End | null>((end, p) => surer(end, TIME_BIT.test(p.text) ? endIn(p.text, now) : null), null))?.at),
    over: last !== undefined || overIn(pieces),
    house: null,
    place: titles.reduce<string | null>((place, p) => place ?? placeIn(p.text), null),
    photos: 0,
    page: false,
    url: page.url,
  };
}

/** The car of a page: null while the page still shows another, or when nothing on it tells of a car. */
function carOfPage(doc: Document, page: PlPage, pieces: Piece[], english: boolean, now: number): { car: PlSeen | null; abroad: boolean; spot: Element | null } {
  const none = { car: null, abroad: false, spot: null };
  const title = [...doc.querySelectorAll('h1')].map((h) => tidy(h.textContent)).find((h) => nameIn(h) !== null) ?? '';
  const shown = nameIn(title);
  // The site moves from one car to another without a new page: the title of the one before may still be there.
  const lot = /\(\s*(?:lot|lote|лот)[\s:№#]*([0-9a-f]{4,32})\s*\)/i.exec(title)?.[1].toLowerCase();
  if ((lot && lot !== page.ref) || (shown && page.name && /^\d{4} /.test(shown) && shown.slice(0, 4) !== page.name.slice(0, 4))) return none;
  const facts = factsOf(pieces, now);
  const data = dataOf(doc, page);
  const place = facts.words.place ?? null;
  // "AE, Emirates Auction Dubai": the country, then the place.
  const [, country, where] = /^([A-Z]{2})\s*[,-]\s*(.+)$/.exec(place ?? '') ?? [];
  if (country && country !== 'AE') return { ...none, abroad: true };
  const { last, bid, price } = facts.usd;
  const name = shown ?? page.name;
  if (!name || (!shown && facts.km === null && !facts.spot && !data)) return none;
  const dealer = isDealer(page.from);
  const declared = [facts.words.damage, facts.words.damage2].flatMap((d) => d ?? []);
  const word = (field: 'fuel' | 'body' | 'gearbox' | 'color') => (english ? (facts.words[field] ?? data?.[field] ?? null) : null);
  const at = where ?? place;
  const offered = dealer ? null : (last ?? bid ?? amountSaid(pieces, BID_SAID) ?? data?.usd ?? null);
  const fixed = price ?? amountSaid(pieces, PRICE_SAID) ?? (dealer ? (bid ?? data?.usd ?? null) : null);
  return {
    abroad: false,
    spot: facts.spot ?? placeOf(pieces, dealer ? fixed : offered),
    car: {
      from: page.from,
      ref: page.ref,
      name,
      km: facts.km ?? data?.km ?? null,
      fuel: word('fuel'),
      body: word('body'),
      gearbox: word('gearbox'),
      color: word('color'),
      keys: /^(?:yes|sí|так|є|да|есть)$/i.test(facts.words.keys ?? '') ? true : /^(?:no|ні|немає|нет)$/i.test(facts.words.keys ?? '') ? false : null,
      damage: !english ? null : declared.length ? declared : hurtIn(pieces),
      state: english ? stateIn(pieces) : [],
      bid: offered,
      price: fixed,
      endsAt: isoOf(facts.end?.at),
      over: last !== undefined || overIn(pieces) || !!data?.over,
      house: HOUSES.find(([words]) => words.test(place ?? ''))?.[1] ?? null,
      place: at && latin(at) ? at : placeIn(title),
      photos: 0,
      page: true,
      url: page.url,
    },
  };
}

/** The cars of the Emirates a PLC Auction page shows, at `url`, now. The car of the page is not among its cards. The page of
 *  a car abroad gives none. */
export function readPl(doc: Document, url: string, now = Date.now()): PlRead {
  const page = plPageOf(url);
  const nothing: PlRead = { car: null, abroad: true, spot: null, cards: [] };
  if (page && !inUae(page.from)) return nothing;
  const english = inEnglish(doc, url);
  const own = keyOf(page);
  // The cards of every other car, of any country: none of what they say is the page's own car's.
  const blocks = new Map<Element, { car: PlPage; link: HTMLAnchorElement }>();
  for (const link of doc.querySelectorAll<HTMLAnchorElement>(LINK)) {
    const car = plPageOf(link.href);
    if (!car || keyOf(car) === own) continue;
    const block = cardOf(link, keyOf(car));
    if (!blocks.has(block)) blocks.set(block, { car, link });
  }
  const cards = new Map<string, PlCard & { size: number }>();
  for (const [block, { car, link }] of blocks) {
    if (!inUae(car.from)) continue;
    const seen = carOfCard(car, piecesOf(block), english, now);
    if (!seen) continue;
    const photo = photoOf(block) ?? block;
    const { width, height } = photo.getBoundingClientRect();
    const size = width * height;
    // A car shown twice, such as in the site's header: where its photo is the largest.
    const had = cards.get(keyOf(car));
    if (!had || size > had.size) cards.set(keyOf(car), { seen, photo, link, size });
  }
  const list = [...cards.values()].map(({ seen, photo, link }) => ({ seen, photo, link }));
  if (!page) return { ...nothing, abroad: false, cards: list };
  const main = carOfPage(doc, page, piecesOf(doc.body, new Set(blocks.keys())), english, now);
  return main.abroad ? nothing : { ...main, cards: list };
}
