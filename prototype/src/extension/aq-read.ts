// Al Qaryah's pages, read in the visitor's own browser: the car of a page, and the cars of its lists. Facts of the cars
// only. A row of a page is looked at by its label first, and the value of any other row is never read: not the chassis
// number, nor what the page says of the visitor (whether they may bid, their bids, their limit).
//
// The labels are known in English. In another language (the site's Arabic pages, a page the browser translated), the rows
// of the sheet are found by their place, once two of them are what the page's own data say (the lot number and the body).

import { laneIn } from '../lib/block';
import { aqLargePhoto, aqPageOf, aqPhotoOf, isAqList, isAqPhoto, type AqPage } from './aq';
import type { AqListed } from './aq-days';
import { holdsChassis } from './room';

/** The sale a car goes to. */
export interface AqSale {
  /** UTC: when it starts. */
  at: string;
  /** "ACA - Ind 2". */
  place: string | null;
  /** The car's own page says so; else the page of another car does, or the site's list, which show it among the cars of its sale. */
  own: boolean;
  /** Since when the page is sure of that hour, ms; left out when it may have come late (aq-days.ts countOf). */
  read?: number;
}

/** A car as the extension sends it to the server, which checks each field again (collector/src/alqaryah.ts). */
export interface AqSeen {
  lot: number;
  /** "2023 TESLA Model 3". */
  name: string;
  odometer: number | null;
  unit: 'mi' | 'km' | null;
  fuel: string | null;
  body: string | null;
  gearbox: string | null;
  color: string | null;
  keys: boolean | null;
  /** The damage and the remarks its page declares, none when it says so. Null when they are not known: a card does not show them. */
  damage: string[] | null;
  /** "RUN & DRIVE", when its card says so. */
  state: string[];
  start: number | null;
  prebid: number | null;
  /** Null when the page does not say: the cards of the site's list give no date (aq-days.ts saleOfCards). */
  sale: AqSale | null;
  /** The sale the list with its card shows, when the page does not say when that is: the server finds out. */
  list?: AqListed;
  /** Its place in the run order, and the lane of the sale it goes to, "a": "20 (lane-a)". */
  run: number | null;
  lane: string | null;
  photos: number;
  /** The address of its main photo, once the page has loaded it. */
  photo: string | null;
  /** Those of all its photos, as far as its own page gives them (viewsOf): the Raynlens server has them looked at. Left out of its card. */
  views?: string[];
  url: string | null;
  /** Read in the live room (aq-room.ts): its sheet there completes what the server knows of the car, by its number. */
  room?: true;
}

/** A car of a list: what its card says, its photo, and the way to its page (the cards under a car have no address, only a button). */
export interface AqCard {
  seen: AqSeen;
  photo: HTMLImageElement;
  open: HTMLElement | null;
}

export interface AqRead {
  /** The car of the page, when it is a car's page and its lot number shows. */
  car: AqSeen | null;
  cards: AqCard[];
  /** The time left before that car's sale, as the page counts it, ms; null when it shows none. */
  left: number | null;
  /** The sale whose cars the site's list shows, as it names it there; null when it does not, and on any other page. */
  listed: AqListed | null;
}

const tidy = (e: Element | null | undefined) =>
  (e?.textContent ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\s+/g, ' ')
    .trim();
/** A word of the page, or null when it says nothing. */
export const word = (s: string | null | undefined) => (s && !/^(?:n\/?a|none|null|-+)$/i.test(s) ? s : null);
/** "38500", "38,500", "AED 38,500": the one amount of a text. Null with none or several. */
function amountIn(text: string): number | null {
  const found = text.replace(/[,\u066c]/g, '').match(/\d+(?:\.\d+)?/g);
  const n = found?.length === 1 ? Math.round(Number(found[0])) : NaN;
  return n > 0 && n < 50_000_000 ? n : null;
}
/** "20 (lane-a)": a car's place in the run order, and its lane. */
function turnIn(text: string | undefined): Pick<AqSeen, 'run' | 'lane'> {
  const [, run, lane] = /^\D*(\d{1,4})\b\s*(\([^()]*\))?/.exec(text ?? '') ?? [];
  return Number(run) ? { run: Number(run), lane: laneIn(lane) } : { run: null, lane: null };
}
/** "26129 mi": the figure of a meter and its unit. */
export function meterIn(text: string): Pick<AqSeen, 'odometer' | 'unit'> | null {
  const m = /^([\d,.\u066c]+)\s*(mi|miles?|ميل|أميال|km|kms|كم|كيلومتر)\.?$/i.exec(text);
  if (!m) return null;
  const odometer = Number(m[1].replace(/\D/g, ''));
  return { odometer, unit: /^(?:k|ك)/i.test(m[2]) ? 'km' : 'mi' };
}

/** The facts under a car's photo, each beside its icon: its mileage and its fuel. */
function factsIn(root: ParentNode): Pick<AqSeen, 'odometer' | 'unit' | 'fuel'> {
  let meter: ReturnType<typeof meterIn> = null;
  let fuel: string | null = null;
  for (const li of root.querySelectorAll('ul.product-discription > li')) {
    const text = tidy(li.querySelector('h6'));
    if (li.querySelector('.fa-road')) meter = meterIn(text);
    else if (li.querySelector('.fa-gas-pump')) fuel = word(text);
  }
  return { odometer: meter?.odometer ?? null, unit: meter?.unit ?? null, fuel };
}

/** What the page's own data say of its car (schema.org), when they are those of this page: the site moves from one car to
 *  another without a new page, and they may be those of the car before. */
interface AqData {
  name: string | null;
  lot: number | null;
  body: string | null;
  color: string | null;
  fuel: string | null;
  gearbox: string | null;
  meter: Pick<AqSeen, 'odometer' | 'unit'> | null;
  photos: string[];
}
function dataOf(doc: Document, page: AqPage): AqData | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const json = JSON.parse(script.textContent ?? '') as { '@graph'?: unknown };
      const nodes = (Array.isArray(json['@graph']) ? json['@graph'] : [json]) as Record<string, unknown>[];
      const car = nodes.find((n) => n?.['@type'] === 'Car' && typeof n.url === 'string' && n.url.toLowerCase().includes(page.id));
      if (!car) continue;
      const text = (v: unknown) => (typeof v === 'string' ? word(v.replace(/\s+/g, ' ').trim()) : null);
      const run = car.mileageFromOdometer as { value?: unknown; unitCode?: unknown } | undefined;
      const value = Number(run?.value);
      const unit = run?.unitCode === 'SMI' ? 'mi' : run?.unitCode === 'KMT' ? 'km' : null;
      const lot = Number(car.sku);
      return {
        name: text(car.name),
        lot: Number.isInteger(lot) && lot > 0 ? lot : null,
        body: text(car.bodyType),
        color: text(car.color),
        fuel: text(car.fuelType),
        gearbox: text(car.vehicleTransmission),
        meter: Number.isInteger(value) && value >= 0 && unit ? { odometer: value, unit } : null,
        photos: [car.image].flat().filter(isAqPhoto),
      };
    } catch {
      // Not data: the page's own words, then.
    }
  }
  return null;
}

type Field = 'run' | 'lot' | 'keys' | 'body' | 'gearbox' | 'fuel' | 'color' | 'damage1' | 'damage2' | 'remarks' | 'start' | 'prebid' | 'date' | 'left' | 'place';
/** The rows read, by their label. */
const LABELS: Record<string, Field> = {
  'sequence no': 'run',
  'lot no': 'lot',
  key: 'keys',
  'body type': 'body',
  'transmission type': 'gearbox',
  'fuel type': 'fuel',
  'exterior color': 'color',
  'primary damage': 'damage1',
  'secondary damage': 'damage2',
  remarks: 'remarks',
  'starting bid': 'start',
  'current pre-bid': 'prebid',
  'sale date': 'date',
  'time left': 'left',
  location: 'place',
};
/** The rows of the vehicle's sheet in their order; null: not read (the third is the chassis number). */
const SHEET: (Field | null)[] = ['run', 'lot', null, 'keys', null, null, 'body', null, null, null, 'gearbox', 'fuel', 'color', 'damage1', 'damage2', 'remarks'];

const cellsOf = (row: Element) => {
  const cells = row.querySelectorAll(':scope > td');
  return cells.length === 2 ? ([cells[0], cells[1]] as const) : null;
};

/** The rows of the page's tables, by field. */
function rowsOf(root: Element, data: AqData | null): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  for (const row of root.querySelectorAll('table tr')) {
    const cells = cellsOf(row);
    const field = cells ? LABELS[tidy(cells[0]).replace(/\s*:$/, '').toLowerCase()] : undefined;
    if (cells && field && out[field] === undefined) out[field] = tidy(cells[1]);
  }
  if (out.lot !== undefined || !data) return out;
  // Another language: the sheet, by the place of its rows.
  for (const table of root.querySelectorAll('.tab-pane table')) {
    const rows = [...table.querySelectorAll('tr')].map(cellsOf);
    const value = (field: Field) => tidy(rows[SHEET.indexOf(field)]?.[1]);
    if (rows.length !== SHEET.length || value('lot') !== String(data.lot) || (data.body && value('body') !== data.body)) continue;
    SHEET.forEach((field) => {
      if (field) out[field] = value(field);
    });
  }
  return out;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Dec 23, 2026" as "2026-12-23"; null when it is written another way. */
function dayOf(text: string | undefined): string | null {
  const [, m, d, y] = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i.exec(text ?? '') ?? [];
  const month = m ? MONTHS.indexOf(m.toLowerCase()) + 1 : 0;
  return month ? `${y}-${String(month).padStart(2, '0')}-${d.padStart(2, '0')}` : null;
}

/** The time left a car's page shows before its sale, "0d 17h 3m 48s", ms. Null once the count is over, or written another way. */
function leftIn(text: string | undefined): number | null {
  const [d, h, m, s, more] = (text?.match(/\d+/g) ?? []).map(Number);
  if (s === undefined || more !== undefined || d > 60 || h > 23 || m > 59 || s > 59 || /[-\u2212]/.test(text ?? '')) return null;
  return (((d * 24 + h) * 60 + m) * 60 + s) * 1000 || null;
}

/** The Emirates' clock, all year. */
const DUBAI_MS = 4 * 3_600_000;
/**
 * When the sale starts (UTC), from that time left. The site keeps the hour of its sales without a time zone (17:15, in the
 * Emirates) and counts down to it on the clock of whoever looks. What that clock will say when the count ends is the hour
 * meant, whatever the visitor's country. To five minutes: it stays the same from one look to the next. Null when it ends on
 * another day than the sale's, as its page writes it.
 */
function startOf(left: number, date: string | undefined, now: number): string | null {
  const step = 5 * 60_000;
  // That clock, written as if it were UTC.
  const clock = Math.round((now + left - new Date(now + left).getTimezoneOffset() * 60_000) / step) * step;
  const day = dayOf(date);
  return !day || new Date(clock).toISOString().startsWith(day) ? new Date(clock - DUBAI_MS).toISOString() : null;
}

/** The most photos of a car told. */
const MOST_VIEWS = 30;
/**
 * The photos of the car of a page: those its data name, then those it shows small, once loaded. It loads them as they come into view, and none in
 * a tab left behind another. While the site moves to another car, they may still be those of the car before: they are taken beside one its data
 * name.
 */
function viewsOf(named: string[], loaded: string[]): string[] {
  const [its, others] = [named, loaded].map((urls) => urls.map((url) => aqLargePhoto(url) ?? url));
  const all = new Set(others.some((url) => its.includes(url)) ? [...its, ...others] : its);
  return [...all].filter((url) => !holdsChassis(url)).slice(0, MOST_VIEWS);
}

/** The name with letters Raynlens can look for: the page's, its data's, else its address's (an Arabic page). */
const latin = (s: string | null | undefined): s is string => !!s && /[a-z]/i.test(s) && !/[\u0600-\u06ff]/.test(s);
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const LOT = /^\d{1,8}$/;

function carOfPage(doc: Document, page: AqPage, now: number): { car: AqSeen; left: number | null } | null {
  const root = doc.querySelector('app-vehicle-details') ?? doc.querySelector('.vehicle-details-wpr');
  if (!root) return null;
  const said = dataOf(doc, page);
  const rows = rowsOf(root, said);
  const lot = rows.lot !== undefined ? (LOT.test(rows.lot) ? Number(rows.lot) : null) : (said?.lot ?? null);
  // While the site moves to another car, its data may be the new one's and its rows still the old one's.
  const data = said && (said.lot === null || said.lot === lot) ? said : null;
  const slug = [page.year, page.make, page.model].filter(Boolean).join(' ');
  const title = tidy(root.querySelector('.vehicle-details-heading h1') ?? root.querySelector('h1'));
  const name = [title, data?.name, slug].find(latin);
  if (!lot || !name) return null;
  const facts = factsIn(root.querySelector('.info-details-wpr') ?? root);
  const bids = root.querySelector('.bid-info-card');
  const declared = [rows.damage1, rows.damage2, rows.remarks];
  const left = leftIn(rows.left ?? tidy(bids?.parentElement?.querySelector('.card:not(.bid-info-card) span.text-danger')));
  const at = left && startOf(left, rows.date, now);
  const place = word(rows.place) ?? word(tidy(root.querySelector('.vehicle-details-heading ul.product-details > li:first-child .product-title-info-value')));
  // The photos shown, small ones in a row and one of them in large. Until one is loaded, another picture stands in.
  const small = [...root.querySelectorAll<HTMLImageElement>('.slider-thumbnail img')];
  const loadedOf = (images: HTMLImageElement[]) => images.flatMap((image) => aqPhotoOf(image) ?? []);
  const loaded = loadedOf(small);
  const car: AqSeen = {
    lot,
    name,
    ...(facts.unit ? { odometer: facts.odometer, unit: facts.unit } : (data?.meter ?? { odometer: null, unit: null })),
    fuel: word(rows.fuel) ?? facts.fuel ?? data?.fuel ?? null,
    body: word(rows.body) ?? data?.body ?? null,
    gearbox: word(rows.gearbox) ?? data?.gearbox ?? null,
    color: word(rows.color) ?? data?.color ?? null,
    keys: /^(?:yes|نعم)$/i.test(rows.keys ?? '') ? true : /^(?:no|لا)$/i.test(rows.keys ?? '') ? false : null,
    damage: declared.some((x) => x !== undefined) ? declared.flatMap((x) => word(x) ?? []) : null,
    state: [],
    // In another language, the first amount of the bids' card is the starting price (the dirham's sign is drawn before it).
    start: rows.start !== undefined ? amountIn(rows.start) : amountIn(tidy(bids?.querySelector('span.text-danger'))),
    prebid: rows.prebid !== undefined ? amountIn(rows.prebid) : null,
    sale: at ? { at, place, own: true } : null,
    ...turnIn(rows.run),
    photos: small.length,
    photo: data?.photos[0] ?? loaded[0] ?? loadedOf([...root.querySelectorAll<HTMLImageElement>('.slider-details-wpr img')])[0] ?? null,
    ...(data ? { views: viewsOf(data.photos, loaded) } : {}),
    // The address, likewise, may already be the new car's.
    url: data || flat(name) === flat(slug) ? page.url : null,
  };
  return { car, left };
}

/** The button of a card that opens the car's page: never the one that bids. */
const DETAILS = /^(?:details|تفاصيل|التفاصيل)$/i;

/** What a line of a card starts with, before its value: "Lot No:". */
const labelOf = (e: Element | null | undefined) => (e?.firstChild?.textContent ?? '').trim();

/** "SEQ No : 49 (lane-a)", on the cards of the site's list. */
function cardTurn(item: Element): Pick<AqSeen, 'run' | 'lane'> {
  const line = [...item.querySelectorAll('h4, h5, h6, p, li, div, span')].find((e) => /^seq/i.test(labelOf(e)));
  return turnIn(/^seq[a-z]*\W*(?:no\b)?\W*(\d.*)$/i.exec(tidy(line))?.[1]);
}

/** The page of the car a card links to, as those of the site's list do; null when it links to none, or to several. */
function pageIn(item: Element): string | null {
  const pages = new Set([...item.querySelectorAll('a')].flatMap((a) => aqPageOf(a.href)?.url ?? []));
  return pages.size === 1 ? [...pages][0] : null;
}

/** The sale a list shows, by its choice of sales: the one picked there, else the only one there is. The page has other choices, of a make, of a
 *  fuel: this one gives each sale by its number, and calls them auctions. The title ends with the number of cars left, which falls all along. */
function listedIn(doc: Document): AqListed | null {
  for (const select of doc.querySelectorAll('select')) {
    const sales = [...select.options].filter((o) => /^[0-9a-f]{24}$/.test(o.value));
    if (!/auction|مزاد|مزايدة/i.test([select.getAttribute('placeholder'), ...(sales.length ? [...select.options] : []).map(tidy)].join(' '))) continue;
    const sale = sales.find((o) => o.selected) ?? (sales.length === 1 ? sales[0] : undefined);
    if (sale) return { room: sale.value, title: tidy(sale).replace(/\s*\(\d+\)$/, '').slice(0, 80) };
  }
  return null;
}

function cardOf(item: Element): AqCard | null {
  // Its lot number has a line of its own under the price, the first one; the next is a chassis number, left alone.
  const lines = [...item.querySelectorAll('ul.product-details > li')];
  const line = lines.find((li) => /^lot\b/i.test(labelOf(li.querySelector('.product-title-info')))) ?? lines[0];
  const lot = tidy(line?.querySelector('.product-title-info-value'));
  const name = tidy(item.querySelector('.product-title'));
  const photo = item.querySelector<HTMLImageElement>('.product-image img');
  if (!LOT.test(lot) || !latin(name) || !photo) return null;
  return {
    seen: {
      lot: Number(lot),
      name,
      ...factsIn(item),
      body: null,
      gearbox: null,
      color: null,
      keys: null,
      damage: null,
      state: item.querySelector('ul.product-discription img[src*="run-and-drive"]') ? ['RUN & DRIVE'] : [],
      start: amountIn(tidy(item.querySelector('.product-title-info-highlited'))),
      prebid: null,
      sale: null,
      ...cardTurn(item),
      photos: 0,
      photo: aqPhotoOf(photo),
      url: pageIn(item),
    },
    photo,
    open: [...item.querySelectorAll<HTMLElement>('.product-button a')].find((a) => DETAILS.test(tidy(a))) ?? null,
  };
}

/** The cars an Al Qaryah page shows, at `url`, now. The car of the page is not among its cards. */
export function readAq(doc: Document, url: string, now = Date.now()): AqRead {
  const page = aqPageOf(url);
  const cards = new Map<number, AqCard>();
  for (const item of doc.querySelectorAll('.product-item')) {
    const card = cardOf(item);
    if (card && !cards.has(card.seen.lot)) cards.set(card.seen.lot, card);
  }
  const { car, left } = (page && carOfPage(doc, page, now)) ?? { car: null, left: null };
  const own = car && cards.get(car.lot);
  if (car && own) {
    // Its card says whether it runs, which its page does not.
    car.state = own.seen.state;
    car.photo ??= own.seen.photo;
    cards.delete(car.lot);
  }
  // Under a car, the site shows the others of its sale.
  if (car?.sale) for (const { seen } of cards.values()) seen.sale = { ...car.sale, own: false };
  return { car, cards: [...cards.values()], left, listed: isAqList(url) ? listedIn(doc) : null };
}
