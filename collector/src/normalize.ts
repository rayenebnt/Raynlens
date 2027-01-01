import { config } from './config.ts';
import type { RawBid, RawDetail, RawGroup, RawListItem, RawSection } from './types.ts';

/** What the list gives for a lot: enough to follow its price and to notice that it changed. */
export interface LotCore {
  id: number;
  title: string;
  year: number | null;
  odometerKm: number | null;
  /** 'gcc' for GCC specs, 'imported', or null when the site does not say. */
  specs: 'gcc' | 'imported' | null;
  /** salvage, insurance_cancelled, wrong_odometer, accident; of other houses' cars, totalled and wreck too (view.ts). */
  flags: string[];
  price: number | null;
  bids: number;
  minIncrement: number | null;
  /** UTC, ISO 8601. */
  endsAt: string | null;
  url: string;
  /** Photo address with [w] and [h] to fill in. */
  image: string | null;
}

export interface FeeTier {
  /** Sale prices from min to max (AED, both included); max null means "and above". */
  min: number;
  max: number | null;
  /** AED, a share of the price in percent, or one on top of the other. */
  fee: number | null;
  percent: number | null;
}

export interface Fees {
  /** Administrative fee by sale price, before VAT. */
  admin: FeeTier[];
  loading: number | null;
  possession: number | null;
  latePerDay: number | null;
  /** What the company that bids for the buyer charges for the car (PLC Auction), on top of the fees above. */
  agent?: number;
}

/** What the page of a lot adds. */
export interface LotDetail {
  make: string | null;
  model: string | null;
  trim: string | null;
  vin: string | null;
  bodyType: string | null;
  fuel: string | null;
  transmission: string | null;
  exteriorColor: string | null;
  interiorColor: string | null;
  doors: string | null;
  seats: string | null;
  keys: string | null;
  /** "Manufactured in" or the country the car comes from. */
  origin: string | null;
  /** "Important Notes": "Without Documents", "No Engine", "USA Imported"… */
  notes: string[];
  /** "Options" and "Additional Features & Details": "Brand New", "GCC Specifications"… */
  options: string[];
  /** "Defects": "not working"… */
  defects: string[];
  /** "Others": the sale's conditions ("To be Sold As Is Where Is", "Conditional on provider's approval"…). */
  conditions: string[];
  /** Highlight groups this reader does not know yet, by their title: nothing the page shows is left out. */
  otherHighlights: Record<string, string[]>;
  /** Specifications this reader does not know yet, by their title (year and odometer come from the list). */
  otherSpecs: Record<string, string>;
  vat: boolean | null;
  /** Deposit paid online: this share of the highest bid you want to place, within these bounds (AED). */
  depositPercent: number | null;
  depositMin: number | null;
  depositMax: number | null;
  yard: { name: string; lat: number | null; lon: number | null } | null;
  photos: { title: string; url: string }[];
  inspectionReport: string | null;
  fees: Fees;
  /** The lot's terms as plain text, kept whole so the fees can be read again if the wording changes. */
  terms: string | null;
  /** Cut down once the lot was long gone (view.ts lightDetail): its fees, conditions, terms and most of its photos are not here. */
  light?: true;
}

export interface BidUpdate {
  id: number;
  price: number | null;
  bids: number | null;
  endsAt: string | null;
  approved: number | null;
}

/** "42,400" → 42400. Empty, "N/A" or not a number → null. */
export function parseAmount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;
  if (typeof value !== 'string') return null;
  const digits = value.replace(/[^\d.]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** The site writes Dubai times without an offset ("2026-12-22T18:00:00"). Returns UTC ISO 8601. */
export function dubaiTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?)(\.\d+)?(Z|[+-]\d\d:?\d\d)?$/.exec(value.trim());
  if (!m || !m[1]) return null;
  const local = m[1].length === 16 ? `${m[1]}:00` : m[1];
  const d = new Date(`${local}${m[3] ?? '+04:00'}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const clean = (s: unknown): string | null => {
  if (typeof s !== 'string') return null;
  const t = s.replace(/\s+/g, ' ').trim();
  return t && !/^n\/?a$/i.test(t) ? t : null;
};

const FLAGS: Record<string, string> = {
  Salvage: 'salvage',
  'Cancelled by insurance': 'insurance_cancelled',
  'Wrong Odometer Reading': 'wrong_odometer',
  Accident: 'accident',
};

export const lotUrl = (id: number) => `${config.siteBase}/auctions/vehicles/${id}/${config.vehicles}`;

export function fromListItem(raw: RawListItem): LotCore {
  const tags = (raw.Tags ?? []).map((t) => t.TagName ?? '');
  const odometer = typeof raw.Odometer === 'number' && raw.Odometer > 0 ? Math.round(raw.Odometer) : null;
  return {
    id: raw.Id,
    title: clean(raw.Title) ?? `Lot ${raw.Id}`,
    year: typeof raw.Year === 'number' && raw.Year > 1900 ? raw.Year : null,
    odometerKm: odometer,
    specs: tags.includes('GCC specs') ? 'gcc' : tags.includes('Imported') ? 'imported' : null,
    flags: tags.flatMap((t) => (FLAGS[t] ? [FLAGS[t]] : [])).sort(),
    price: parseAmount(raw.CurrentPriceStr),
    bids: typeof raw.Bids === 'number' ? raw.Bids : 0,
    minIncrement: typeof raw.MinIncrement === 'number' ? raw.MinIncrement : null,
    endsAt: dubaiTime(raw.EndDate),
    url: lotUrl(raw.Id),
    image: clean(raw.MainImage),
  };
}

export function fromBid(raw: RawBid): BidUpdate | null {
  if (typeof raw.itemId !== 'number') return null;
  const stamp = typeof raw.endDateTimeStamp === 'number' && raw.endDateTimeStamp > 0 ? new Date(raw.endDateTimeStamp * 1000).toISOString() : null;
  return {
    id: raw.itemId,
    price: parseAmount(raw.currentPrice ?? raw.currentPriceStr),
    bids: typeof raw.bids === 'number' ? raw.bids : null,
    endsAt: stamp ?? dubaiTime(raw.endDate),
    approved: typeof raw.approved === 'number' ? raw.approved : null,
  };
}

const sectionsOf = (raw: RawDetail, view: number): RawSection[] => (raw.Data.Sections ?? []).filter((s) => s.ViewTypeId === view);
const groupsOf = (raw: RawDetail, view: number): RawGroup[] => sectionsOf(raw, view).flatMap((s) => s.OptionGroups ?? []);

/** HTML to plain text, one line per block. */
export function htmlText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** Reads the fees written in a lot's terms. Best effort: whatever it cannot read stays null, and the text is kept. */
export function parseFees(text: string): Fees {
  const t = text
    .replace(/\s+/g, ' ')
    .replace(/(\d)\s*,\s*(\d{3})/g, '$1,$2')
    .replace(/between(\d)/gi, 'between $1');
  const n = (s: string | undefined) => (s === undefined ? null : parseAmount(s));
  const admin: FeeTier[] = [];
  const upTo = /([\d,]+)\s*AED for sale price up to\s*([\d,]+)\s*AED/i.exec(t);
  if (upTo) admin.push({ min: 0, max: n(upTo[2]), fee: n(upTo[1]), percent: null });
  for (const m of t.matchAll(/([\d,]+)\s*AED for sale price between\s*([\d,]+)\s*AED and\s*([\d,]+)\s*AED/gi)) {
    admin.push({ min: n(m[2]) ?? 0, max: n(m[3]), fee: n(m[1]), percent: null });
  }
  const pct = /([\d.]+)\s*% of (?:the )?sale price for\s*([\d,]+)\s*AED (?:or|and) above/i.exec(t);
  if (pct && pct[1]) admin.push({ min: n(pct[2]) ?? 0, max: null, fee: null, percent: Number(pct[1]) });
  admin.sort((a, b) => a.min - b.min);
  return {
    admin,
    loading: n(/AED\s*([\d,]+)\s*loading\s*\/\s*unloading fee/i.exec(t)?.[1]),
    possession: n(/([\d,]+)\s*(?:dirhams|AED) of possession/i.exec(t)?.[1]),
    latePerDay: n(/fees? of\s*([\d,]+)\s*AED for each delay/i.exec(t)?.[1]),
  };
}

/** The administrative fee for a sale price, before VAT, or null when the terms do not cover it. */
export function adminFee(price: number, tiers: FeeTier[]): number | null {
  const tier = tiers.find((x) => price >= x.min && (x.max === null || price <= x.max));
  if (!tier) return null;
  if (tier.fee !== null) return tier.fee;
  return tier.percent !== null ? Math.round((price * tier.percent) / 100) : null;
}

const SPEC_FIELDS: Record<string, keyof LotDetail> = {
  Make: 'make',
  Model: 'model',
  Trim: 'trim',
  'Vin#': 'vin',
  'Body Type': 'bodyType',
  'Fuel Type': 'fuel',
  Transmission: 'transmission',
  Exterior: 'exteriorColor',
  Interior: 'interiorColor',
  Doors: 'doors',
  Seats: 'seats',
  Keys: 'keys',
  'Manufactured in': 'origin',
};

/** Specifications the list already gives. */
const SPECS_FROM_LIST = new Set(['Year', 'Odometer']);

const HIGHLIGHT_FIELDS: Record<string, 'notes' | 'options' | 'defects' | 'conditions'> = {
  'Important Notes': 'notes',
  Options: 'options',
  'Additional Features & Details': 'options',
  Defects: 'defects',
  Others: 'conditions',
};

/**
 * Raise it whenever fromDetail reads more, or reads differently: at start, the collector then reads
 * the pages it keeps again (without asking the site), so that every lot follows the same reading.
 */
export const DETAIL_READER_VERSION = 3;

export function fromDetail(raw: RawDetail): LotDetail {
  const d = raw.Data;
  const specs: Partial<Record<keyof LotDetail, string>> = {};
  const otherSpecs: Record<string, string> = {};
  for (const g of groupsOf(raw, 2)) {
    const title = clean(g.Title);
    const value = clean(g.Value);
    if (!title || !value) continue;
    const field = SPEC_FIELDS[title];
    if (field) {
      if (specs[field] === undefined) specs[field] = value;
    } else if (!SPECS_FROM_LIST.has(title) && otherSpecs[title] === undefined) {
      otherSpecs[title] = value;
    }
  }
  const lists = { notes: [] as string[], options: [] as string[], defects: [] as string[], conditions: [] as string[] };
  const otherHighlights: Record<string, string[]> = {};
  for (const g of groupsOf(raw, 1)) {
    const title = clean(g.Title);
    const items = (g.Options ?? []).map((o) => clean(o.Title)).filter((x): x is string => !!x);
    if (!title || !items.length) continue;
    const field = HIGHLIGHT_FIELDS[title];
    if (field) lists[field].push(...items);
    else (otherHighlights[title] ??= []).push(...items);
  }
  const photos = groupsOf(raw, 5).flatMap((g) =>
    (g.Images ?? []).flatMap((img) => (img.ImageLink ? [{ title: clean(g.Title) ?? '', url: img.ImageLink }] : [])),
  );
  const report = groupsOf(raw, 3).find((g) => g.Link);
  const termsSection = sectionsOf(raw, 7)[0];
  const terms = termsSection?.TermsRefined
    ? htmlText(termsSection.TermsRefined)
    : (termsSection?.OptionGroups ?? []).map((g) => clean(g.Title)).filter(Boolean).join('\n') || null;
  const lat = Number(d.Yard?.Latitude);
  const lon = Number(d.Yard?.Longitude);
  const deposit = raw.DepositConfig?.Online_Percentage ?? raw.DepositConfig?.Percentage;
  return {
    make: specs.make ?? null,
    model: specs.model ?? null,
    trim: specs.trim ?? null,
    vin: specs.vin ?? null,
    bodyType: specs.bodyType ?? clean(d.CarType),
    fuel: specs.fuel ?? null,
    transmission: specs.transmission ?? null,
    exteriorColor: specs.exteriorColor ?? null,
    interiorColor: specs.interiorColor ?? null,
    doors: specs.doors ?? null,
    seats: specs.seats ?? null,
    keys: specs.keys ?? null,
    origin: specs.origin ?? clean(d.Country),
    notes: lists.notes,
    options: lists.options,
    defects: lists.defects,
    conditions: lists.conditions,
    otherHighlights,
    otherSpecs,
    vat: typeof d.ApplyVat === 'boolean' ? d.ApplyVat : null,
    depositPercent: typeof deposit === 'number' ? deposit : null,
    depositMin: typeof raw.DepositConfig?.Online_MinDeposit === 'number' ? raw.DepositConfig.Online_MinDeposit : null,
    depositMax: typeof raw.DepositConfig?.Online_MaxDeposit === 'number' ? raw.DepositConfig.Online_MaxDeposit : null,
    yard: d.Yard?.ParkingName
      ? { name: d.Yard.ParkingName, lat: Number.isFinite(lat) && lat !== 0 ? lat : null, lon: Number.isFinite(lon) && lon !== 0 ? lon : null }
      : null,
    photos,
    inspectionReport: report?.Link ?? null,
    fees: parseFees(terms ?? ''),
    terms,
  };
}

/** A photo address at a given size. */
export const photoAt = (template: string, w: number, h: number) => template.replace('[w]', String(w)).replace('[h]', String(h));

// ---------------------------------------------------------------- what the prototype needs to know about a lot

/** Vehicles that are not cars: motorbikes, buses, trucks (not Tesla's, a pick-up), machines and boats. Raynlens values cars only. */
export const NOT_A_CAR =
  /motor ?cycle|bikes?\b|\bbus\b|coaster|aero ?city|\bcivilian\b|\bunicorn\b|\bfuzo\b|(?<!cyber)truck|trailer|buggy|generator|crane|golf cart|man lift|boat|compressor|loader|machinery|\bmachines?\b|jet ?ski|fork ?lift|tractor|excavator|scooter|tricycle|\batv\b|food caravan|concrete|roller|sweeper|tanker|mixer|canter|\bfuso\b|\brosa\b|\bdyna\b|dutro|actros|\bn[kpq]r\b|\bhd ?\d{2,3}\b|daihatsu delta|stacker|\bcargo ?\d{4}\b|\bcbr ?\d|\bgsx|bicycle|kayak/i;
/** Makes of trucks, buses, machines and motorbikes only. */
const NOT_A_CAR_MAKE =
  /^(man|scania|kenworth|caterpillar|dynapac|bomag|manitou|thwaites|golden dragon|hangcha|jcb|komatsu|fuso|polaris\b.*|can-am|ashok\b.*|howo|sinotruk|shacman|nissan diesel|ud trucks|hino|iveco|bedford|hamm|dulevo|arctic\b.*|cf ?moto|harley\b.*|victory|caravan|hyster|yale|ausa|bobcat|jlg|genie|haulotte|doosan|john deere|kubota|massey\b.*|new holland|xcmg|sany|liebherr|kobelco|tadano|sumitomo|wirtgen|k[aä]rcher|yamaha|kawasaki|ducati|ktm|moto guzzi|vespa|royal enfield|benelli|bajaj?|yutong|temsa|daf|freightliner|peterbilt|mack)$/i;

/** Pick-ups, by their name. Not the heavier Ford and Ram of the same families, which are trucks. */
const PICKUP =
  /\bf[ -]?[1-4]50(?!\d)|\bram\b(?!.*\b[45]500)|\b(?:ranger|maverick|silverado|colorado|avalanche|sierra|canyon|tacoma|tundra|hilux|titan|frontier|navara|ridgeline|gladiator|santa ?cruz|l ?200|triton|d-?max|amarok|bt ?-?50|cybertruck)\b/i;
/** What Americans say of the body of a pick-up, and so do the houses that sell their cars: "Truck", "Pickup Truck", "Crew Cab Truck". A "Heavy
 *  Truck" is none. */
const SAID_TRUCK = /^\s*(?:(?:light|pick[ -]?up|crew|double|extended|king|super|quad|single|regular|cab|duty)[\s/-]+)*trucks?\s*$/i;

/** What a car goes by: its body as its house says it, once known, its title, its make and its model; and how many seats it has, when it says so. */
interface Called {
  body: string | null;
  title: string;
  make: string | null;
  model: string | null;
  seats?: string | null;
}

/** The body of a car as the site says it: that of a pick-up its house calls a truck is a pick-up's. */
export const bodyOf = ({ body, title, make, model }: Called): string | null =>
  body && SAID_TRUCK.test(body) && (/pick/i.test(body) || PICKUP.test([make, model, title].filter(Boolean).join(' '))) ? 'Pickup' : body;

/**
 * A Mercedes named by four figures is a truck (an 1844); a Peugeot is not (a 3008). So is an Isuzu named by such letters as NHR or FVR. A "pick-up"
 * of seven seats is a small truck with two rows of seats, whether its house says its model or not: no pick-up has more than six.
 */
const isTruck = ({ body, make, model, seats }: Called) =>
  (/^\s*mercedes/i.test(make ?? '') && /^\s*\d{4}\b/.test(model ?? '')) ||
  (/^\s*isuzu/i.test(make ?? '') && /^\s*(?:[efgn][a-z][rsz]|elf|forward|giga)\b/i.test(model ?? '')) ||
  (/pick/i.test(body ?? '') && Number.parseInt(seats ?? '', 10) > 6);

/**
 * Several things sold as one lot ("12 Bicycles", "7 Scrap Vehicles", "3 Engines"), or scrap no name tells ("Scrap - Scrap no
 * document"): there is no car to look at. A car's title starts with its year or its make, no make with a figure.
 */
const NO_ONE_CAR = /^\s*(?:\d{1,3}\s+\D|(?:scrap(?:\s+vehicles?)?)?\s*-\s*scrap\b)/i;

/** A car, by its body type once the lot page is read, and by its title, make and model before that. */
export const isCar = (l: Called) =>
  !NO_ONE_CAR.test(l.title) &&
  ![bodyOf(l), l.title, l.model].some((x) => x && NOT_A_CAR.test(x)) &&
  !(l.make && (NOT_A_CAR.test(l.make) || NOT_A_CAR_MAKE.test(l.make.trim()))) &&
  !isTruck(l);

/** The emirate of a yard, from its name. */
export type City = 'dubai' | 'sharjah' | 'abudhabi' | 'alain' | 'ajman' | 'uaq' | 'rak' | 'fujairah';
const CITIES: [RegExp, City][] = [
  [/al ain|hiyar|foah/i, 'alain'],
  [/mawaqif|khalifa|baniyas|\bauh\b|abu dhabi|mus+af+ah|mafraq|ruwais|madinat zayed|western region|ghayathi|dhafra/i, 'abudhabi'],
  [/awir|ras al khor|warsan|dubai|jebel ali|quoz|qusais|muhaisnah/i, 'dubai'],
  [/sharjah|sajaa|juwai?za/i, 'sharjah'],
  [/ajman/i, 'ajman'],
  [/\buaq\b|umm al quwain|falaj al mualla/i, 'uaq'],
  [/\brak\b|ras al khaimah/i, 'rak'],
  [/fujairah/i, 'fujairah'],
];
export const cityOf = (yard: string | null): City | null => (yard ? (CITIES.find(([re]) => re.test(yard))?.[1] ?? null) : null);

export type Specs = 'gcc' | 'us' | 'imported' | null;
/** The list says GCC or imported for some lots; the lot page says more ("USA Imported", "GCC Specifications"). */
export function specsOf(listed: string | null, notes: string[], features: string[]): Specs {
  if (notes.some((n) => /\bUSA? imported\b/i.test(n))) return 'us';
  if (listed === 'imported' || notes.some((n) => /\bimported\b/i.test(n))) return 'imported';
  if (listed === 'gcc' || features.some((o) => /\bGCC spec/i.test(o))) return 'gcc';
  return null;
}
