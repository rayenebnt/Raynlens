// Al Qaryah's pages, read in the visitor's own browser: the car of a page, and the cars of its lists. Facts of the cars
// only. A row of a page is looked at by its label first, and the value of any other row is never read: not the chassis
// number, nor what the page says of the visitor (whether they may bid, their bids, their limit).
//
// The labels are known in English. In another language (the site's Arabic pages, a page the browser translated), the rows
// of the sheet are found by their place, once two of them are what the page's own data say (the lot number and the body).

import { aqPageOf, type AqPage } from './aq';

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
  /** When its sale starts (UTC), from the time left its page shows. */
  at: string | null;
  place: string | null;
  run: number | null;
  photos: number;
  url: string | null;
}

/** A car of a list: what its card says, its photo, and the way to its page (its card has no address, only a button). */
export interface AqCard {
  seen: AqSeen;
  photo: HTMLImageElement;
  open: HTMLElement | null;
}

export interface AqRead {
  /** The car of the page, when it is a car's page and its lot number shows. */
  car: AqSeen | null;
  cards: AqCard[];
}

const tidy = (e: Element | null | undefined) =>
  (e?.textContent ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\s+/g, ' ')
    .trim();
/** A word of the page, or null when it says nothing. */
const word = (s: string | null | undefined) => (s && !/^(?:n\/?a|none|null|-+)$/i.test(s) ? s : null);
/** "38500", "38,500", "AED 38,500": the one amount of a text. Null with none or several. */
function amountIn(text: string): number | null {
  const found = text.replace(/[,\u066c]/g, '').match(/\d+(?:\.\d+)?/g);
  const n = found?.length === 1 ? Math.round(Number(found[0])) : NaN;
  return n > 0 && n < 50_000_000 ? n : null;
}
/** "26129 mi": the figure of a meter and its unit. */
function meterIn(text: string): Pick<AqSeen, 'odometer' | 'unit'> | null {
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
      };
    } catch {
      // Not data: the page's own words, then.
    }
  }
  return null;
}

type Field = 'run' | 'lot' | 'keys' | 'body' | 'gearbox' | 'fuel' | 'color' | 'damage1' | 'damage2' | 'remarks' | 'start' | 'prebid' | 'left' | 'place';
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

/** "0d 17h 3m 48s" from now, to five minutes: the hour of the sale stays the same from one look to the next. */
function startOf(left: string | undefined, now: number): string | null {
  const [d, h, m, s, more] = (left?.match(/\d+/g) ?? []).map(Number);
  if (s === undefined || more !== undefined || d > 60 || h > 23 || m > 59 || s > 59) return null;
  const step = 5 * 60_000;
  return new Date(Math.round((now + (((d * 24 + h) * 60 + m) * 60 + s) * 1000) / step) * step).toISOString();
}

/** The name with letters Raynlens can look for: the page's, its data's, else its address's (an Arabic page). */
const latin = (s: string | null | undefined): s is string => !!s && /[a-z]/i.test(s) && !/[\u0600-\u06ff]/.test(s);
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const LOT = /^\d{1,8}$/;

function carOfPage(doc: Document, page: AqPage, now: number): AqSeen | null {
  const root = doc.querySelector('app-vehicle-details') ?? doc.querySelector('.vehicle-details-wpr');
  if (!root) return null;
  const data = dataOf(doc, page);
  const rows = rowsOf(root, data);
  const lot = rows.lot !== undefined ? (LOT.test(rows.lot) ? Number(rows.lot) : null) : (data?.lot ?? null);
  const slug = [page.year, page.make, page.model].filter(Boolean).join(' ');
  const title = tidy(root.querySelector('.vehicle-details-heading h1') ?? root.querySelector('h1'));
  const name = [title, data?.name, slug].find(latin);
  if (!lot || !name) return null;
  const facts = factsIn(root.querySelector('.info-details-wpr') ?? root);
  const bids = root.querySelector('.bid-info-card');
  const declared = [rows.damage1, rows.damage2, rows.remarks];
  return {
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
    at: startOf(rows.left ?? tidy(bids?.parentElement?.querySelector('.card:not(.bid-info-card) span.text-danger')), now),
    place: word(rows.place) ?? word(tidy(root.querySelector('.vehicle-details-heading ul.product-details > li:first-child .product-title-info-value'))),
    run: rows.run !== undefined ? amountIn(rows.run) : null,
    photos: root.querySelectorAll('.slider-thumbnail img').length,
    // While the site moves to another car, the address is the new one's and the page still the old one's.
    url: data || flat(name) === flat(slug) ? page.url : null,
  };
}

/** The button of a card that opens the car's page: never the one that bids. */
const DETAILS = /^(?:details|تفاصيل|التفاصيل)$/i;

function cardOf(item: Element): AqCard | null {
  // Its lot number is in the first line under the price; the second one is a chassis number, left alone.
  const lot = tidy(item.querySelector('ul.product-details > li:first-child .product-title-info-value'));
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
      at: null,
      place: null,
      run: null,
      photos: 0,
      url: null,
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
  const car = page && carOfPage(doc, page, now);
  const own = car && cards.get(car.lot);
  if (car && own) {
    // Its card says whether it runs, which its page does not.
    car.state = own.seen.state;
    cards.delete(car.lot);
  }
  return { car, cards: [...cards.values()] };
}
