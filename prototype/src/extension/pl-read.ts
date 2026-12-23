// PLC Auction's pages, read in the visitor's own browser: the car of a page, and the cars of its lists. Those in the Emirates
// only, and facts of the cars only. A value is looked at when the words before it are one of the labels below, or on a car's
// card when it can be nothing else (a mileage, a damage). Never the chassis number, which the site writes in its titles and its
// addresses; nor what a page says of the visitor: their account, their deposit, their own bids; nor what it keeps hidden.
//
// A car's card is the largest block whose links lead to that car alone, and a page's facts are found by their labels, in the
// languages of the site seen so far (English, French, Spanish, Ukrainian, Russian). In another language, or on a page the
// browser translates, the names the site gives a few parts of its pages say where its figures are. The words, such as the
// damage, are given in English whatever the page's language (pl-words.ts).

import { isDealer, isPlPhoto, PL_UAE, plPageOf, uaeByNumber, type PlPage } from './pl';
import { bodyOf, colorOf, damageOf, emirateOf, fuelOf, gearboxOf, ofDamage, plain, saysUae, starts, stateOf, UNHURT } from './pl-words';
import { AED_PER_USD } from '../lib/money';

/** A car as the extension sends it to the server, which checks each field again (collector/src/plc.ts). */
export interface PlSeen {
  from: number;
  ref: string;
  /** Where the page says it is: the Emirates, or it is not read. */
  country: typeof PL_UAE;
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
  /** US dollars: the price of a car sold without an auction (isFixed); of one at auction, the price it can be bought at now. */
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
  /** The address of that photo at PLC Auction's own photo server; null when it has none there. */
  picture: string | null;
  /** The link to its page, followed when the reader asks for the car in the panel. */
  link: HTMLAnchorElement;
}

export interface PlRead {
  /** The car of the page, when it is the page of a car in the Emirates and its name shows. */
  car: PlSeen | null;
  /** The page is that of a car in another country: nothing of it is read, nor of the other cars it shows. */
  abroad: boolean;
  /** Where the page shows the car's bid, or its price: in each of its layouts, for a wide window and for a narrow one. */
  spots: Element[];
  /** The address of its first photo at PLC Auction's own photo server. */
  picture: string | null;
  /** The other cars of the page. */
  cards: PlCard[];
}

/** A piece of text of the page, as it is written, and the element it is in. */
interface Piece {
  text: string;
  el: Element;
}

const tidy = (s: string | null | undefined) =>
  (s ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\s+/g, ' ')
    .trim();
const latin = (s: string) => /[a-z]/i.test(s) && !/[^\u0000-\u024f\u2010-\u2027]/.test(s);

/** What never holds the car's facts. */
const ASIDE = 'script, style, noscript, template, svg, nav, footer, textarea, select, [hidden], .paywalled';
/** A field the visitor types in, such as their own bid. */
const FIELD = ':scope > input:not([type="hidden"], [type="checkbox"], [type="radio"])';
/** What the page hides from its visitor (« Log in to see », beside the bid it shows), or what they type. */
const unseen = (e: Element) => (e as HTMLElement).style?.display === 'none' || (e.childElementCount <= 6 && e.querySelector(FIELD) !== null);

/** The texts of a block in their order, those of the blocks `without` left out. */
function piecesOf(root: Element, without: ReadonlySet<Element> = new Set()): Piece[] {
  const out: Piece[] = [];
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => {
    if (n.nodeType !== Node.ELEMENT_NODE) return /\S/.test(n.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    const e = n as Element;
    // The site's header, unless it is the one of the car, with its name.
    return without.has(e) || e.matches(ASIDE) || unseen(e) || (e.localName === 'header' && !e.querySelector('h1')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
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
const NO_BID = /^(?:no bids?(?: yet)?|aucune (?:enchère|offre)|pas (?:encore )?d['\u2019]enchères?|sin pujas|немає ставок|ставок немає|нет ставок|ставок нет|[-\u2013\u2014]+)$/i;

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

const KM = new RegExp(`(${FIGURE})(?:km|км|كم)(?!\\p{L})`, 'iu');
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

/** The months, by the beginning of their name: English, French, Spanish, German, Russian, Ukrainian, Arabic. In the site's other
 *  languages, the time left says the end. */
const MONTH_NAMES = [
  'jan|ene|янв|січ|يناير',
  'feb|fév|фев|лют|فبراير',
  'mar|mär|мар|бер|مارس',
  'apr|avr|abr|апр|кві|[أا]بريل',
  'may|mai|мая|май|тра|مايو',
  'jun|juin|июн|чер|يونيو',
  'jul|juil|июл|лип|يوليو',
  'aug|août|aout|ago|авг|сер|[أا]غسطس',
  'sep|set|сен|вер|سبتمبر',
  'oct|okt|окт|жов|[أا]كتوبر',
  'nov|ноя|лис|نوفمبر',
  'dec|déc|dic|dez|дек|гру|ديسمبر',
];
const MONTHS = MONTH_NAMES.map((names) => new RegExp(`^(?:${names})`, 'iu'));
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

/** A day a text writes: its year, if any, its month from 0, its day, and where it stands in the text. */
interface Day {
  y: number | null;
  m: number;
  d: number;
  from: number;
  to: number;
}
/** "01 oct, 2026", "25 déc. , 2026", "Dec 28", "28.12.2026", "2026-12-28". */
function dayIn(text: string): Day | null {
  const day = (m: RegExpMatchArray, y: string | undefined, month: number, d: string): Day => ({
    y: y ? Number(y) : null,
    m: month,
    d: Number(d),
    from: m.index ?? 0,
    to: (m.index ?? 0) + m[0].length,
  });
  const iso = /(\d{4})-(\d\d)-(\d\d)/.exec(text);
  if (iso) return day(iso, iso[1], Number(iso[2]) - 1, iso[3]);
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})(?:st|nd|rd|th|er|\.)?\s+(?:de\s+)?(\p{L}{3,})(?:\.?\s*,?\s*(?:de\s+)?((?:20)\d\d)(?!\d))?/giu))
    if (monthOf(m[2]) >= 0) return day(m, m[3], monthOf(m[2]), m[1]);
  for (const m of text.matchAll(/(\p{L}{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d:])(?:\s*,?\s*((?:20)\d\d)(?!\d))?/giu))
    if (monthOf(m[1]) >= 0) return day(m, m[3], monthOf(m[1]), m[2]);
  const m = /(?<!\d)(\d{1,2})([./])(\d{1,2})[./]((?:20)\d\d)(?!\d)/.exec(text);
  if (!m) return null;
  // With slashes, the day or the month first: only when one of them can be no month.
  if (m[2] === '.' || Number(m[1]) > 12) return day(m, m[4], Number(m[3]) - 1, m[1]);
  return Number(m[3]) > 12 ? day(m, m[4], Number(m[1]) - 1, m[3]) : null;
}

/** "02:02:33:21", "02 : 02 : 33 : 21": the days, hours, minutes and seconds left. */
const COUNTDOWN = /(?<![\d:])(\d{1,3})\s*:\s*(\d{1,2})\s*:\s*([0-5]?\d)\s*:\s*([0-5]?\d)(?![\d:])/;

/** The moment a text writes, its day and its hour: ms. Without its year, the closest one. */
function momentIn(said: string, now: number): number | null {
  const text = said.replace(COUNTDOWN, ' ');
  const direct = /\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)/.exec(text);
  if (direct) return Date.parse(direct[0]) || null;
  const day = dayIn(text);
  // The hour is written after the day, or before it.
  const clock = day && (clockIn(text.slice(day.to)) ?? clockIn(text.slice(0, day.from)));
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
  const days = unit('d|days?|jours?|j|días?|дн\\p{L}*|д|день');
  const clock = COUNTDOWN.exec(text) ?? /(?<![\d:])(?:(\d{1,3})\s*:\s*)?(\d{1,2})\s*:\s*([0-5]?\d)\s*:\s*([0-5]?\d)(?![\d:])/.exec(text);
  if (clock) return (((Number(clock[1] ?? (days || 0)) * 24 + Number(clock[2])) * 60 + Number(clock[3])) * 60 + Number(clock[4])) * 1000;
  const parts = [days, unit('h|hrs?|hours?|heures?|horas?|год\\p{L}*|г|час\\p{L}*|ч'), unit('m|mins?|minutes?|minutos?|хв\\p{L}*|мин\\p{L}*|м'), unit('s|secs?|seconds?|secondes?|segundos?|сек\\p{L}*|с')];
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
  const day: End | null = at === null ? null : { at, sure: zoneIn(text) !== null || /\dT\d\d:\d\d\S*(?:Z|[+-]\d\d:?\d\d)/.test(text) ? 3 : 1 };
  // Beside a day, "18:10:00" is its hour: only a whole countdown is the time left.
  const left = !day || (day.sure === 1 && COUNTDOWN.test(text)) ? leftIn(day ? (COUNTDOWN.exec(text)?.[0] ?? '') : text) : null;
  return surer(day, left ? { at: Math.round((now + left) / STEP) * STEP, sure: 2 } : null);
}

/** A piece of a date or of a time left: figures, a month, a zone, a unit. */
const TIME_BIT = new RegExp(
  `^(?:[\\d\\s:.,/|()+\\u2212\\u2013\\u2014-]|a\\.?m\\b\\.?|p\\.?m\\b\\.?|(?:utc|gmt|west|wet|bst|cest|cet|eest|eet|msk|gst|[ecmp][sd]t)\\b|` +
    `(?:at|à|le|um|de|a las|о|в)(?!\\p{L})|(?:${MONTH_NAMES.join('|')})\\p{L}*|` +
    '(?:days?|d|jours?|j|días?|hours?|hrs?|h|heures?|horas?|min(?:ute|uto)?s?|m|sec(?:ond)?s?|secondes?|segundos?|s|st|nd|rd|th|er|' +
    'дн\\p{L}*|день|д|год\\p{L}*|г|час\\p{L}*|ч|хв\\p{L}*|мин\\p{L}*|м|сек\\p{L}*|с)(?!\\p{L}))+$',
  'iu',
);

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

/** The end a block shows without a label, `least` as sure: that of its runs of pieces of a date or of a time left. */
function endsIn(pieces: Piece[], now: number, least: End['sure']): End | null {
  let best: End | null = null;
  let text = '';
  const close = () => {
    const end = /\d/.test(text) ? endIn(text, now) : null;
    if (end && end.sure >= least) best = surer(best, end);
    text = '';
  };
  for (const p of pieces) {
    if (TIME_BIT.test(p.text)) text = `${text} ${p.text}`;
    else close();
  }
  close();
  return best;
}
/** An auction that ends further away, or ended longer ago, has no end yet: the site writes one of another year instead (the
 *  server says the same, collector/src/plc.ts). */
const AHEAD_MS = 90 * 86_400_000;
const PAST_MS = 30 * 86_400_000;
const isoOf = (end: End | null, now: number) => (end && end.at > now - PAST_MS && end.at < now + AHEAD_MS ? new Date(end.at).toISOString() : null);

// ---------------------------------------------------------------- labels

type Field = 'place' | 'km' | 'damage' | 'damage2' | 'keys' | 'body' | 'fuel' | 'gearbox' | 'color' | 'last' | 'bid' | 'price' | 'end' | 'left';
const LABELS = Object.entries({
  place: 'location|localisation|emplacement|ubicación|localización|розташування|місцезнаходження|локація|расположение|местонахождение|местоположение|локация',
  km: 'odometer|mileage|kilométrage|odómetro|kilometraje|одометр|пробіг|пробег',
  damage: 'primary damage|main damage|damages?|dommages?(?: primaires?| principa(?:l|ux))?',
  damage2: 'secondary damage|dommages? secondaires?',
  keys: 'keys?|cl[ée]s?|clefs?|llaves?|ключ[іи]?',
  body: 'body(?: type| style)?|(?:type de )?carrosserie',
  fuel: 'fuel(?: type)?|(?:type de )?carburant',
  gearbox: 'transmission|gearbox|boîte de vitesses?',
  color: '(?:exterior |body )?colou?r|couleur(?: extérieure)?',
  last: 'winning bid|final (?:bid|price)|last bid|sold (?:for|at)|enchère (?:gagnante|finale)|dernière enchère|prix final|vendu (?:pour|à)|puja ganadora|(?:puja|precio) final|переможна ставка|фінальна (?:ставка|ціна)|выигрышная ставка|(?:финальная|итоговая) (?:ставка|цена)',
  bid: 'current (?:bid|price|auction price)|highest bid|(?:enchère|offre) actuelle|prix actuel|(?:puja|oferta|precio) actual|поточна (?:ставка|ціна)|текущая (?:ставка|цена)',
  price: 'buy (?:it )?now(?: price)?|fixed price|price|acheter maintenant|achat immédiat|prix fixe|compr[ae]r? ahora|precio(?: fijo| de compra inmediata)?|купити зараз|(?:фіксована )?ціна|купить сейчас|(?:фиксированная )?цена',
  end: '(?:auction|sale) (?:time|date|date and time|ends?|end (?:time|date)|starts?|start (?:time|date))|ends? (?:on|at)|date (?:et heure )?(?:de (?:la )?(?:vente|fin|clôture)|de l[\\u0027\\u2019]enchère)|fin de (?:la vente|l[\\u0027\\u2019]enchère)|(?:fecha|hora)(?: y hora)? de (?:la )?subasta|(?:дата|час)(?: (?:та|і) час)? аукціону|(?:дата|время)(?: и время)? аукциона',
  left: '(?:auction |sale )?(?:ends?|starts?|begins?) in|time (?:left|remaining)|remaining time|(?:se termine|commence|débute) dans|temps restant|(?:termina|empieza) en|tiempo restante|залишилось|до (?:кінця|початку)(?: аукціону)?|осталось|до (?:конца|начала)(?: аукциона)?',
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

const NOTHING = /^(?:n\/?a|none|unknown|other|no information|not specified|unspecified|no data|non (?:précisée?|spécifiée?|renseignée?)|inconnue?|autre|[-\u2013\u2014?]+)$/i;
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
  spots: Element[];
}
function factsOf(pieces: Piece[], now: number): Facts {
  const facts: Facts = { words: {}, usd: {}, km: null, end: null, spots: [] };
  pieces.forEach(({ text, el }, i) => {
    const label = labelOf(text);
    if (!label) return;
    const { field, rest } = label;
    if (field === 'last' || field === 'bid' || field === 'price') {
      const usd = amountAt(pieces, i, rest);
      if (usd === null) return;
      facts.usd[field] ??= usd;
      facts.spots.push(el);
    } else if (field === 'km') facts.km ??= kmAt(pieces, i, rest);
    else if (field === 'end' || field === 'left') facts.end = surer(facts.end, endAt(pieces, i, rest, now));
    else facts.words[field] ??= wordsAt(pieces, i, rest) ?? undefined;
  });
  return facts;
}

// ---------------------------------------------------------------- words

/** A chassis number, whole or its beginning with stars for the rest. */
const CODE = /^(?=(?:.*\d){3})[a-z0-9*]{7,}$|\*{2,}/i;
const FROM = '(?:from|basée?\\s+à|de|з|із|из)';

/** A name as far as the words of the car's address go: "2020 Toyota Corolla aus Dubai" is "2020 Toyota Corolla". */
function cutAt(name: string, address: string | null): string {
  const bare = (t: string) => plain(t).replace(/[^\p{L}\p{N}]+/gu, '');
  const whole = bare(address ?? '');
  const words = name.split(' ');
  for (let n = 1, had = ''; n <= words.length && had.length < whole.length; n++) if ((had += bare(words[n - 1])) === whole) return words.slice(0, n).join(' ');
  return name;
}
/** "JTDBR32E120****** Toyota Corolla 2020 from Dubai (UAE) (Lot: 12345678)", "Toyota Corolla, 2020 (Lot №: 12345678)": "2020
 *  Toyota Corolla". `address`: what the car's address calls it. Null when it names no car. */
function nameIn(title: string, address: string | null): string | null {
  const text = title
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !CODE.test(w))
    .join(' ');
  const first = new RegExp(`^((?:19|20)\\d\\d)\\s+(?!${FROM}\\s)(.+?)(?:\\s+${FROM}\\s.*)?$`, 'iu').exec(text);
  const last = first ? null : /^(.*[^\s,])\s*,?\s+((?:19|20)\d\d)(?=[\s,.]|$)/.exec(text);
  const [year, car] = first ? [first[1], first[2]] : last ? [last[2], last[1]] : ['', new RegExp(`^(.+?)\\s+${FROM}\\s`, 'iu').exec(text)?.[1] ?? ''];
  // A place still there: what comes before it is in a language not known here.
  const name = emirateOf(car) === null ? `${year} ${car}`.trim() : cutAt(`${year} ${car}`, address);
  return car && latin(name) && name.length <= 77 ? name : null;
}
/** "… from Dubai (UAE)", "… basé à Dubaï (Émirats arabes unis)": "Dubai". */
function placeIn(title: string): string | null {
  if (!saysUae(title)) return null;
  const place = new RegExp(`\\s${FROM}\\s+([^()]+?)\\s*\\(`, 'iu').exec(title)?.[1];
  return emirateOf(title) ?? (place && latin(place) && place.length <= 40 ? place.normalize('NFD').replace(/\p{M}/gu, '') : null);
}

/** The country a block shows its car in: the flag on the car's photo, named by its two letters. */
function flagOf(root: Element, without: ReadonlySet<Element> = new Set()): string | null {
  for (const image of root.querySelectorAll('img')) {
    const [, code] = /^([A-Z]{2})$/.exec(image.getAttribute('alt') ?? '') ?? [];
    if (!code || !new RegExp(`(?:^|/)${code}\\.svg(?:[?#]|$)`, 'i').test(image.getAttribute('src') ?? '')) continue;
    if (image.closest('footer, nav, header:not(:has(h1))')) continue;
    let e: Element | null = image;
    while (e && e !== root && !without.has(e)) e = e.parentElement;
    if (e === root) return code;
  }
  return null;
}
/** Its car is in the Emirates: as the page says, else as the number of where it comes from says; null when neither does. */
const isUae = (code: string | null, texts: string[], from: number): boolean | null =>
  code !== null ? code === PL_UAE : texts.some(saysUae) || uaeByNumber(from);

const HURT = /^(?!primary\b|secondary\b|main\b|no\b|without\b)[a-z][a-z&/' -]{1,30}\sdamages?$/i;
/** Words the selling house wrote, which the site leaves as they are: "REJECTED REPAIR". */
const RAW = /^[A-Z][A-Z/&(). -]{4,38}$/;
/** The damage a block says without a label: "Front damage", "Dommages mineurs"; "Not Damaged". `told`: a piece that is where the
 *  site writes the damage, so that a word alone is one. Null when nothing says it. */
function hurtIn(pieces: Piece[], told: (p: Piece, i: number) => boolean): string[] | null {
  const hurt = new Set<string>();
  let unhurt = false;
  pieces.forEach((p, i) => {
    if (p.text.length > 90) return;
    const here = told(p, i);
    for (const part of p.text.split(/\s*[,;|\u2022\u00b7]\s*/)) {
      if (!part || !(here || ofDamage(part))) continue;
      const known = damageOf(part) ?? (HURT.test(part) || (here && RAW.test(part) && !stateOf(part)) ? part : null);
      if (known === UNHURT) unhurt = true;
      else if (known) hurt.add(known);
    }
  });
  return hurt.size ? [...hurt].slice(0, 4) : unhurt ? [UNHURT] : null;
}
/** What a label says of the damage: as the site knows it, else as it is written, when it is in English. */
const hurtSaid = (said: string, english: boolean): string[] =>
  said.split(/\s*[,;|\u2022\u00b7]\s*/).flatMap((part) => (part ? (damageOf(part) ?? (english || RAW.test(part) ? part : [])) : []));
const stateIn = (pieces: Piece[]) => [...new Set(pieces.flatMap((p) => (p.text.length <= 40 ? (stateOf(p.text) ?? []) : [])))].slice(0, 2);

const OVER = new RegExp(
  [
    '^(?:the\\s+)?(?:auction|bidding|sale)\\s+(?:has\\s+|is\\s+)?(?:ended|over|closed|completed|finished)(?!\\p{L})',
    '^sold(?:\\s+out)?[.!]?$',
    '^(?:la\\s+)?(?:vente|enchère|vente aux enchères)\\s+(?:est\\s+)?(?:terminée|clôturée|close|finie)(?!\\p{L})',
    '^(?:les\\s+)?enchères\\s+(?:sont\\s+)?(?:terminées|clôturées|closes|finies)(?!\\p{L})',
    '^vendue?[.!]?$',
    '^(?:la\\s+)?subasta\\s+(?:ha\\s+|está\\s+)?(?:finaliz|termin|cerrad|conclu|venci)',
    '^vendid[oa][.!]?$',
    '^аукц[іи]он\\s+(?:заверш|закінч|закрит|окончен|закрыт)',
    '^(?:продано|продан|verkauft|sprzedan[eoy]|parduota|е?\\s?shitur|продадено|تم البيع|مباع)[.!]?$',
  ].join('|'),
  'iu',
);
const overIn = (pieces: Piece[]) => pieces.some((p) => p.text.length <= 90 && OVER.test(p.text));

const HOUSES: [RegExp, string][] = [
  [/emirates\s+auction/i, 'Emirates Auction'],
  [/copart/i, 'Copart'],
  [/khaleej/i, 'Khaleej Auction'],
];

// ---------------------------------------------------------------- the page's own data

type Json = Record<string, unknown>;
const said = (v: unknown) => (typeof v === 'string' && tidy(v).length <= 30 && !NOTHING.test(tidy(v)) ? tidy(v) || null : null);
const isJson = (v: unknown): v is Json => !!v && typeof v === 'object';

/** What the page says of its cars for the search engines (schema.org), read once for each text: its lists show the time left,
 *  and are looked at each second. Their chassis numbers are there too: never looked at. */
const parsed = new WeakMap<Element, { text: string; nodes: Json[] }>();
function nodesOf(doc: Document): Json[] {
  return [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
    const text = script.textContent ?? '';
    const had = parsed.get(script);
    if (had?.text === text) return had.nodes;
    let nodes: Json[] = [];
    try {
      const json = JSON.parse(text) as Json | Json[];
      nodes = (Array.isArray(json) ? json : isJson(json) && Array.isArray(json['@graph']) ? (json['@graph'] as Json[]) : [json]).filter(isJson);
    } catch {
      // Not data: the page's own words, then.
    }
    parsed.set(script, { text, nodes });
    return nodes;
  });
}
const isVehicle = (n: Json) => [n['@type']].flat().some((x) => /^(?:car|vehicle|motorcycle|product)$/i.test(String(x)));
const offerOf = (n: Json) => [n.offers].flat()[0] as Json | undefined;

/** The words of a car's data, in English when they are known; those of an English page as they are. */
interface Kind {
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
}
const kindOf = (n: Json, english: boolean): Kind => {
  const word = (known: (s: string | null) => string | null, ...of: unknown[]) => {
    const text = of.reduce<string | null>((had, v) => had ?? said(v), null);
    return known(text) ?? (english ? text : null);
  };
  return {
    fuel: word(fuelOf, n.fuelType),
    body: word(bodyOf, n.bodyType, n.body),
    gearbox: word(gearboxOf, n.vehicleTransmission),
    color: word(colorOf, n.color),
  };
};

interface PlData extends Kind {
  km: number | null;
  usd: number | null;
  over: boolean;
}
/** What the page's data say of its car, when they are this car's: the site may move from one car to another without a new page. */
function dataOf(doc: Document, page: PlPage, english: boolean): PlData | null {
  const car = nodesOf(doc).find(
    (n) =>
      isVehicle(n) &&
      [n.url, n['@id'], n.sku, n.productID, n.name, offerOf(n)?.url].some((v) => (typeof v === 'string' || typeof v === 'number') && String(v).toLowerCase().includes(page.ref)),
  );
  if (!car) return null;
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
    ...kindOf(car, english),
    km,
    usd: offer && offer.priceCurrency === 'USD' && Number.isFinite(price) && price >= 0 ? Math.round(price) : null,
    over: /(?:SoldOut|OutOfStock|Discontinued)$/i.test(String(offer?.availability ?? '')),
  };
}

/** What a list's data say of each of its cars that its card does not show: its body, its colour. By the car's name there. */
function kindsOf(doc: Document, english: boolean): Map<string, Kind> {
  const kinds = new Map<string, Kind>();
  for (const list of nodesOf(doc)) {
    if (!Array.isArray(list.itemListElement)) continue;
    for (const entry of list.itemListElement as unknown[]) {
      const car = isJson(entry) && isJson(entry.item) ? entry.item : entry;
      if (!isJson(car) || !isVehicle(car) || typeof car.url !== 'string') continue;
      const page = plPageOf(car.url);
      if (page) kinds.set(keyOf(page), kindOf(car, english));
    }
  }
  return kinds;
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
const placeOf = (pieces: Piece[], usd: number | null): Element | null => {
  const inDollars = (i: number) => /usd|\$/i.test(pieces[i].text) || [i - 1, i + 1].some((at) => /^(?:usd|(?:us)?\$)$/i.test(pieces[at]?.text ?? ''));
  return (usd && pieces.find(({ text }, i) => text.length <= 24 && AMOUNT_BIT.test(text) && wholeOf(AMOUNT.exec(text)?.[2] ?? '') === usd && inDollars(i))?.el) || null;
};

// ---------------------------------------------------------------- the cars

/** The page's words are its own English: its address names no other language, and the browser did not translate it. */
function inEnglish(doc: Document, url: string): boolean {
  const lang = doc.documentElement.lang;
  return !/^https:\/\/[^/]+\/(?!en\/)[a-z]{2}\//i.test(url) && (!lang || /^en\b/i.test(lang)) && !/\btranslated-(?:ltr|rtl)\b/.test(doc.documentElement.className);
}

const LINK = 'a[href*="/auction/lot/"]';
/** The cards a list shows while it loads, with less on them: they stay in the page, hidden, once the real ones are there. */
const LOADING = '[class*="skeleton"]';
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

/** The address of a photo at PLC Auction's own photo server; null for one kept elsewhere, or the site's stand-in for none. */
const addressOf = (image: Element | null | undefined): string | null =>
  image instanceof HTMLImageElement ? ([image.currentSrc, image.src, image.dataset.src].find(isPlPhoto) ?? null) : null;

/** Where the site's pages write a car's figures and words, by the names it gives those parts: for the languages whose labels
 *  are not known, and for words that have none. */
const PART = {
  bid: '.auth-lock-value',
  price: '.btn-content_lot-action--buy, .single-sidebar__buttons-buy',
  damage: '.lot_content--item_meta-list_item',
  word: '.attribute-value',
  facts: '#vehicle-attributes',
};
/** The first amount such a part shows, in US dollars, and where. */
function amountIn(root: Element, part: string, without: ReadonlySet<Element> = new Set()): { usd: number; el: Element } | null {
  for (const el of root.querySelectorAll(part)) {
    let e: Element | null = el;
    while (e && e !== root && !without.has(e)) e = e.parentElement;
    const m = e === root ? AMOUNT.exec(piecesOf(el).flatMap((p) => (AMOUNT_BIT.test(p.text) ? p.text : [])).join(' ')) : null;
    const usd = m && /usd|\$/i.test(m[1] ?? m[3] ?? '') ? wholeOf(m[2]) : null;
    if (usd !== null) return { usd, el };
  }
  return null;
}
const first = <T>(of: readonly T[], read: (x: T) => string | null): string | null => of.reduce<string | null>((had, x) => had ?? read(x), null);

/** A car of a list, by what its card says, and what the page's data add; null when it is not in the Emirates. */
function carOfCard(page: PlPage, block: Element, kind: Kind | undefined, now: number): PlSeen | null {
  const pieces = piecesOf(block);
  const titles = pieces.filter((p) => p.text.length >= 5 && p.text.length <= 140);
  // The country and the place: in the title, or in the words of the photo.
  const texts = [...titles.map((p) => p.text), ...[...block.querySelectorAll('img')].map((i) => tidy(i.alt))];
  if (isUae(flagOf(block), texts, page.from) !== true) return null;
  // Its title, when it is the car its address names; else its address.
  const title = titles.find((p) => {
    const name = nameIn(p.text, page.name);
    return name !== null && /^\d{4} /.test(name) && (!page.name || page.name.slice(0, 4) === name.slice(0, 4));
  });
  const name = (title && nameIn(title.text, page.name)) ?? page.name;
  if (!name) return null;
  const facts = factsOf(pieces, now);
  const { last } = facts.usd;
  const bid = facts.usd.bid ?? amountIn(block, PART.bid)?.usd ?? null;
  const price = facts.usd.price ?? amountIn(block, PART.price)?.usd ?? null;
  const loose = pieces.find((p) => p.text.length <= 40 && kmIn(p.text) !== null && !labelOf(p.text));
  const words = pieces.filter((p) => p.el.matches(PART.word));
  const dealer = isDealer(page.from);
  return {
    from: page.from,
    ref: page.ref,
    country: PL_UAE,
    name,
    km: facts.km ?? (loose ? kmIn(loose.text) : null),
    fuel: first(words, (p) => fuelOf(p.text)) ?? kind?.fuel ?? null,
    body: kind?.body ?? null,
    gearbox: first(words, (p) => gearboxOf(p.text)) ?? kind?.gearbox ?? null,
    color: kind?.color ?? null,
    keys: null,
    damage: hurtIn(pieces, (p) => p.el.closest(PART.damage) !== null),
    state: stateIn(pieces),
    bid: dealer ? null : (last ?? bid),
    price: price ?? (dealer ? bid : null),
    endsAt: isoOf(surer(facts.end, endsIn(pieces, now, 1)), now),
    over: last !== undefined || overIn(pieces),
    house: null,
    place: first(texts, placeIn),
    photos: 0,
    page: false,
    url: page.url,
  };
}

/** The words of a car's facts that lead to the cars of the same kind: those addresses are in English in every language. */
const LEADS = /\/(?:(body|fuel)-|(color|transmission)\/)([^/?#]+)/i;
function linkedIn(doc: Document): Record<string, string> {
  const words: Record<string, string> = {};
  for (const link of doc.querySelectorAll(`${PART.facts} a[href]`)) {
    const [, near, under, word] = LEADS.exec(link.getAttribute('href') ?? '') ?? [];
    if (word) words[(near ?? under).toLowerCase()] ??= tidy(word.replace(/%20|[-_+]+/g, ' '));
  }
  return words;
}

interface OnPage extends Omit<PlRead, 'cards'> {}

/** The car of a page: null while the page still shows another, when nothing on it tells of a car, or of a car in the Emirates. */
function carOfPage(doc: Document, page: PlPage, others: ReadonlySet<Element>, english: boolean, now: number): OnPage {
  const none: OnPage = { car: null, abroad: false, spots: [], picture: null };
  const title = [...doc.querySelectorAll('h1')].map((h) => tidy(h.textContent)).find((h) => nameIn(h, page.name) !== null) ?? '';
  const shown = nameIn(title, page.name);
  // The site moves from one car to another without a new page: the title of the one before may still be there.
  const lot = /\(\s*(?:lot|lote|лот)[\s:№#]*([0-9a-f]{4,32})\s*\)/i.exec(title)?.[1].toLowerCase();
  if ((lot && lot !== page.ref) || (shown && page.name && /^\d{4} /.test(shown) && shown.slice(0, 4) !== page.name.slice(0, 4))) return none;
  const pieces = piecesOf(doc.body, others);
  const facts = factsOf(pieces, now);
  // "AE, Emirates Auction Dubai": the country, then the place, after its label or not.
  const labelled = facts.words.place ?? null;
  const near = pieces.findIndex((p) => /^AE,\s*\S/.test(p.text));
  const [, code, where] = /^([A-Z]{2})\s*[,-]\s*(.+)$/.exec(labelled ?? pieces[near]?.text ?? '') ?? [];
  const uae = isUae(code ?? flagOf(doc.body, others), [title], page.from);
  if (uae !== true) return { ...none, abroad: uae === false };
  const data = dataOf(doc, page, english);
  const name = shown ?? page.name;
  if (!name || (!shown && facts.km === null && !facts.spots.length && !data)) return none;
  const dealer = isDealer(page.from);
  const { last } = facts.usd;
  const offer = facts.usd.bid === undefined ? amountIn(doc.body, PART.bid, others) : null;
  const buy = facts.usd.price === undefined ? amountIn(doc.body, PART.price, others) : null;
  const bid = last ?? facts.usd.bid ?? offer?.usd ?? amountSaid(pieces, BID_SAID);
  const price = facts.usd.price ?? buy?.usd ?? amountSaid(pieces, PRICE_SAID);
  const endsAt = isoOf(surer(facts.end, endsIn(pieces, now, 2)), now);
  // The page's data give one amount: the bid of a car at auction, the price of another.
  const other = data?.usd ?? null;
  const offered = dealer ? null : (bid ?? (endsAt !== null && other !== price ? other : null));
  const fixed = price ?? (dealer ? (bid ?? other) : bid === null && endsAt === null ? other : null);
  const linked = linkedIn(doc);
  const word = (known: (s: string | null | undefined) => string | null, field: 'fuel' | 'body' | 'gearbox' | 'color', lead: string) =>
    known(linked[lead]) ?? known(facts.words[field]) ?? linked[lead] ?? (english ? facts.words[field] : null) ?? data?.[field] ?? null;
  const state = stateIn(pieces);
  const declared = [facts.words.damage, facts.words.damage2].flatMap((d) => (d ? hurtSaid(d, english) : []));
  const keys = facts.words.keys ?? '';
  const place = where ?? labelled;
  return {
    abroad: false,
    spots: facts.spots.length ? facts.spots : [offer?.el ?? buy?.el ?? placeOf(pieces, dealer ? fixed : offered)].flatMap((e) => e ?? []),
    picture: [...doc.body.querySelectorAll('img')].reduce<string | null>(
      (had, image) => had ?? (image.closest('header, footer, nav') || [...others].some((o) => o.contains(image)) ? null : addressOf(image)),
      null,
    ),
    car: {
      from: page.from,
      ref: page.ref,
      country: PL_UAE,
      name,
      km: facts.km ?? pieces.reduce<number | null>((had, p) => had ?? (p.el.closest(PART.facts) ? kmIn(p.text) : null), null) ?? data?.km ?? null,
      fuel: word(fuelOf, 'fuel', 'fuel'),
      body: word(bodyOf, 'body', 'body'),
      gearbox: word(gearboxOf, 'gearbox', 'transmission'),
      color: word(colorOf, 'color', 'color'),
      // « No » is also what the site writes when it was not told: a car that runs has its key.
      keys: /^(?:yes|oui|sí|так|є|да|есть|نعم)$/i.test(keys) ? true : /^(?:no|non|numéro|ні|немає|нет|لا)$/i.test(keys) && !starts(state) ? false : null,
      damage: declared.length ? [...new Set(declared)] : hurtIn(pieces, (p, i) => (near >= 0 && i > near && i <= near + 12) || p.el.closest(PART.damage) !== null),
      state,
      bid: offered,
      price: fixed,
      endsAt,
      over: last !== undefined || overIn(pieces) || !!data?.over,
      house: HOUSES.find(([words]) => words.test(place ?? ''))?.[1] ?? null,
      // Without its label, in a language that is not known: the emirate its facts name.
      place: emirateOf(place) ?? (place && latin(place) ? place : (placeIn(title) ?? first(pieces.filter((p) => p.el.closest(PART.facts)), (p) => emirateOf(p.text)))),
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
  const nothing: PlRead = { car: null, abroad: true, spots: [], picture: null, cards: [] };
  if (page && uaeByNumber(page.from) === false) return nothing;
  const english = inEnglish(doc, url);
  const own = keyOf(page);
  // The cards of every other car, of any country: none of what they say is the page's own car's.
  const blocks = new Map<Element, { car: PlPage; link: HTMLAnchorElement }>();
  for (const link of doc.querySelectorAll<HTMLAnchorElement>(LINK)) {
    const car = plPageOf(link.href);
    if (!car || keyOf(car) === own || link.closest(LOADING)) continue;
    const block = cardOf(link, keyOf(car));
    if (!blocks.has(block)) blocks.set(block, { car, link });
  }
  const main = page && carOfPage(doc, page, new Set(blocks.keys()), english, now);
  if (main?.abroad) return nothing;
  const kinds = blocks.size ? kindsOf(doc, english) : null;
  const cards = new Map<string, PlCard & { size: number }>();
  for (const [block, { car, link }] of blocks) {
    const seen = carOfCard(car, block, kinds?.get(keyOf(car)), now);
    if (!seen) continue;
    const photo = photoOf(block);
    const { width, height } = (photo ?? block).getBoundingClientRect();
    const size = width * height;
    // A car shown twice, such as in the site's header: where its photo is the largest.
    const had = cards.get(keyOf(car));
    if (!had || size > had.size) cards.set(keyOf(car), { seen, photo: photo ?? block, picture: addressOf(photo?.localName === 'picture' ? photo.querySelector('img') : photo), link, size });
  }
  const list = [...cards.values()].map(({ seen, photo, picture, link }) => ({ seen, photo, picture, link }));
  return { ...nothing, abroad: false, ...main, cards: list };
}
