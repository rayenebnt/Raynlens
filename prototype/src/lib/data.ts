// Sample data for the prototype. Nothing here is real: cars, bids and prices are made up.
// The first six cars are the ones shown in step 1; the other 136 are generated from a fixed seed.

import { clamp, gauss, int, pick, rng, roundTo, seedOf, shuffle, weighted, type Rand } from './rng';

export type Specs = 'GCC' | 'US' | 'JP';
export type SpecGroup = 'GCC' | 'US' | 'OTHER';
export type Body = 'suv' | 'sedan' | 'pickup' | 'coupe';
export type Band = 'good' | 'fair' | 'risky';
export type Conf = 'high' | 'medium' | 'low';
export type Drive = '4wd' | 'awd' | 'fwd' | 'rwd';
export type City = 'dubai' | 'sharjah' | 'abudhabi';
export type Seller = 'dealer' | 'private';
export type Service = 'full' | 'partial' | 'none';
export type Paint =
  | 'pearl' | 'white' | 'silver' | 'graphite' | 'grey' | 'black'
  | 'blue' | 'steel' | 'red' | 'beige' | 'green' | 'yellow';
export type RepairKey =
  | 'tyres' | 'rearBumper' | 'frontBumper' | 'dent' | 'windscreen'
  | 'brakes' | 'service' | 'suspension' | 'battery' | 'ac' | 'regional';

export const PAINT_HEX: Record<Paint, string> = {
  pearl: '#DCE3EC', white: '#EEF1F5', silver: '#9AA6B6', graphite: '#7C8592', grey: '#4A5465', black: '#2C333E',
  blue: '#3D68A8', steel: '#6A7C98', red: '#C2453B', beige: '#CDBB9A', green: '#4E6B58', yellow: '#D6AE3A',
};
export const DARK_PAINT: ReadonlySet<Paint> = new Set<Paint>(['grey', 'black', 'green']);
/** Repairs that come from visible damage (the rest is wear and tear). */
export const DAMAGE: ReadonlySet<RepairKey> = new Set<RepairKey>(['rearBumper', 'frontBumper', 'dent', 'windscreen']);

export interface RepairItem { key: RepairKey; amount: number }
export interface Comp { trim: string; year: number; km: number; city: City; seller: Seller; days: number; price: number }
export interface PastSale { date: string; lot: string; year: number; km: number; price: number }

interface Base {
  id: string; make: string; model: string; trim: string; year: number; km: number; specs: Specs; body: Body; paint: Paint;
  engine: string; hp: number; drive: Drive; seats: number; city: City;
  bid: number; bids: number; secs: number;
  resale: number; likely: number; auctionFee: number; repairs: RepairItem[]; transfer: number; transport: number;
  compsTotal: number; salesTotal: number; owners: number; service: Service; keys: number;
}

export interface Car extends Base {
  name: string;
  endsAt: number;
  step: number;
  comps: Comp[];
  sales: PastSale[];
  repairsTotal: number;
  costs: number;
  profit: number;
  margin: number;
  maxBid: number;
  conf: Conf;
  score: number;
  band: Band;
  deposit: number;
}

// ---------------------------------------------------------------- the rules

/** Margin we keep when we compute the max bid. */
export const TARGET_MARGIN = 0.1;
const CONF_ADJ: Record<Conf, number> = { high: 1, medium: -3, low: -8 };
const TRANSPORT: Record<City, number> = { dubai: 450, sharjah: 650, abudhabi: 900 };
const TRANSFER = 850;

export const confOf = (comps: number, sales: number): Conf =>
  comps >= 10 && sales >= 6 ? 'high' : comps >= 5 && sales >= 3 ? 'medium' : 'low';
export const bandOf = (score: number): Band => (score >= 70 ? 'good' : score >= 45 ? 'fair' : 'risky');
export const specGroup = (s: Specs): SpecGroup => (s === 'GCC' ? 'GCC' : s === 'US' ? 'US' : 'OTHER');
const scoreOf = (margin: number, conf: Conf) => clamp(Math.round(40 + 300 * margin + CONF_ADJ[conf]), 3, 97);

// ---------------------------------------------------------------- the money at any purchase price

type Money = Pick<Base, 'resale' | 'likely' | 'auctionFee' | 'transfer' | 'transport' | 'repairs'>;

const repairsOf = (b: Pick<Base, 'repairs'>) => b.repairs.reduce((s, x) => s + x.amount, 0);
/** Auction house fees grow with the price (about 3%). */
export const feeAt = (b: Money, price: number) => roundTo((b.auctionFee * price) / b.likely, 50);
export const costsAt = (b: Money, price: number) => feeAt(b, price) + repairsOf(b) + b.transfer + b.transport;
export const profitAt = (b: Money, price: number) => b.resale - price - costsAt(b, price);
export const marginAt = (b: Money, price: number) => profitAt(b, price) / (price + costsAt(b, price));

/** Highest price, in steps of 500, that still leaves this margin after costs. */
export function maxBidFor(b: Money, margin: number): number {
  const guess = Math.floor((b.resale / (1 + margin) - b.likely * 0.03 - repairsOf(b) - b.transfer - b.transport) / 500) * 500;
  let p = guess + 3000;
  while (p > 500 && marginAt(b, p) < margin) p -= 500;
  return p;
}
/** Highest price, in steps of 500, at which the car does not lose money. */
export const breakEvenOf = (b: Money) => maxBidFor(b, 0);

const NOW = Date.now();

function derive(b: Base, comps: Comp[], sales: PastSale[]): Car {
  const repairsTotal = repairsOf(b);
  const costs = b.auctionFee + repairsTotal + b.transfer + b.transport;
  const profit = b.resale - b.likely - costs;
  const margin = profit / (b.likely + costs);
  const maxBid = maxBidFor(b, TARGET_MARGIN);
  const conf = confOf(b.compsTotal, b.salesTotal);
  const score = scoreOf(margin, conf);
  return {
    ...b,
    comps,
    sales,
    name: [b.make, b.model, b.trim].filter(Boolean).join(' '),
    endsAt: NOW + b.secs * 1000,
    step: b.likely >= 100000 ? 1000 : 500,
    repairsTotal,
    costs,
    profit,
    margin,
    maxBid,
    conf,
    score,
    band: bandOf(score),
    deposit: b.likely < 50000 ? 5000 : b.likely < 150000 ? 10000 : 20000,
  };
}

// ---------------------------------------------------------------- the six cars from step 1

const FIXED: { base: Base; trims: string[] }[] = [
  {
    trims: ['LE Platinum', 'LE Titanium', 'SE'],
    base: {
      id: '1042', make: 'Nissan', model: 'Patrol', trim: 'LE Platinum', year: 2019, km: 98400, specs: 'GCC', body: 'suv',
      paint: 'pearl', engine: 'V8 5.6L', hp: 400, drive: '4wd', seats: 8, city: 'dubai', bid: 112000, bids: 23, secs: 8076,
      resale: 148000, likely: 121000, auctionFee: 3600,
      repairs: [{ key: 'tyres', amount: 2400 }, { key: 'rearBumper', amount: 1800 }],
      transfer: 850, transport: 450, compsTotal: 14, salesTotal: 9, owners: 1, service: 'full', keys: 2,
    },
  },
  {
    trims: ['GLS', 'GLX'],
    base: {
      id: '0877', make: 'Mitsubishi', model: 'Pajero', trim: 'GLS', year: 2021, km: 71900, specs: 'GCC', body: 'suv',
      paint: 'silver', engine: 'V6 3.0L', hp: 178, drive: '4wd', seats: 7, city: 'dubai', bid: 46500, bids: 14, secs: 9070,
      resale: 61500, likely: 51000, auctionFee: 1550,
      repairs: [{ key: 'brakes', amount: 900 }, { key: 'service', amount: 700 }],
      transfer: 850, transport: 450, compsTotal: 11, salesTotal: 7, owners: 1, service: 'partial', keys: 2,
    },
  },
  {
    trims: ['GXR', 'VXR', 'EXR'],
    base: {
      id: '1107', make: 'Toyota', model: 'Land Cruiser', trim: 'GXR', year: 2018, km: 164200, specs: 'GCC', body: 'suv',
      paint: 'grey', engine: 'V8 4.6L', hp: 304, drive: '4wd', seats: 8, city: 'sharjah', bid: 98500, bids: 19, secs: 11152,
      resale: 130000, likely: 108000, auctionFee: 3250,
      repairs: [{ key: 'tyres', amount: 2600 }, { key: 'suspension', amount: 3900 }],
      transfer: 850, transport: 650, compsTotal: 7, salesTotal: 4, owners: 2, service: 'partial', keys: 1,
    },
  },
  {
    trims: ['', 'F Sport'],
    base: {
      id: '0954', make: 'Lexus', model: 'ES 350', trim: '', year: 2021, km: 54800, specs: 'GCC', body: 'sedan',
      paint: 'steel', engine: 'V6 3.5L', hp: 302, drive: 'fwd', seats: 5, city: 'dubai', bid: 79000, bids: 11, secs: 13218,
      resale: 94500, likely: 85000, auctionFee: 2550,
      repairs: [{ key: 'dent', amount: 600 }],
      transfer: 850, transport: 450, compsTotal: 12, salesTotal: 8, owners: 1, service: 'full', keys: 2,
    },
  },
  {
    trims: ['SX', 'EX'],
    base: {
      id: '1215', make: 'Kia', model: 'Telluride', trim: 'SX', year: 2021, km: 88100, specs: 'US', body: 'suv',
      paint: 'graphite', engine: 'V6 3.8L', hp: 291, drive: 'awd', seats: 8, city: 'dubai', bid: 69500, bids: 9, secs: 16212,
      resale: 83500, likely: 74000, auctionFee: 2200,
      repairs: [{ key: 'tyres', amount: 2000 }, { key: 'regional', amount: 800 }],
      transfer: 850, transport: 450, compsTotal: 6, salesTotal: 3, owners: 2, service: 'none', keys: 1,
    },
  },
  {
    trims: ['GT', 'EcoBoost'],
    base: {
      id: '1189', make: 'Ford', model: 'Mustang', trim: 'GT', year: 2020, km: 61300, specs: 'US', body: 'coupe',
      paint: 'red', engine: 'V8 5.0L', hp: 450, drive: 'rwd', seats: 4, city: 'dubai', bid: 71000, bids: 16, secs: 15125,
      resale: 83500, likely: 76000, auctionFee: 2300,
      repairs: [{ key: 'rearBumper', amount: 2400 }, { key: 'tyres', amount: 1200 }],
      transfer: 850, transport: 450, compsTotal: 8, salesTotal: 4, owners: 2, service: 'partial', keys: 1,
    },
  },
];

/** The comparables and past sales of the reference car, written by hand. */
const PATROL_COMPS: Comp[] = [
  { trim: 'LE Platinum', year: 2019, km: 92000, city: 'dubai', seller: 'dealer', days: 12, price: 152000 },
  { trim: 'LE Platinum', year: 2019, km: 105500, city: 'sharjah', seller: 'private', days: 21, price: 145000 },
  { trim: 'LE Platinum', year: 2020, km: 118000, city: 'abudhabi', seller: 'dealer', days: 8, price: 149500 },
  { trim: 'LE Platinum', year: 2018, km: 96300, city: 'dubai', seller: 'dealer', days: 16, price: 142000 },
  { trim: 'LE Titanium', year: 2019, km: 88700, city: 'dubai', seller: 'private', days: 34, price: 139000 },
];
const PATROL_SALES: PastSale[] = [
  { date: '2026-12-10', lot: '0931', year: 2019, km: 101200, price: 119500 },
  { date: '2026-12-03', lot: '1118', year: 2019, km: 87900, price: 124000 },
  { date: '2026-11-26', lot: '0786', year: 2018, km: 95400, price: 116000 },
  { date: '2026-11-19', lot: '1204', year: 2020, km: 112000, price: 123500 },
  { date: '2026-11-12', lot: '0659', year: 2019, km: 99000, price: 121000 },
];

// ---------------------------------------------------------------- the generated cars

interface Model {
  make: string; model: string; trims: string[]; body: Body; engine: string; hp: number; drive: Drive; seats: number;
  /** Rough new price in AED. */ p0: number;
  /** Share imported from the US. */ us: number;
  /** How often it shows up in a sale. */ w: number;
  /** First and last model years with this engine, so no car is older or newer than its model. */
  from?: number; to?: number;
}

const CATALOG: Model[] = [
  { make: 'Nissan', model: 'Patrol', trims: ['LE Platinum', 'LE Titanium', 'SE'], body: 'suv', engine: 'V8 5.6L', hp: 400, drive: '4wd', seats: 8, p0: 330000, us: 0, w: 6 },
  { make: 'Toyota', model: 'Land Cruiser', trims: ['VXR', 'GXR', 'EXR'], body: 'suv', engine: 'V8 4.6L', hp: 304, drive: '4wd', seats: 8, p0: 330000, us: 0, w: 6, to: 2021 },
  { make: 'Toyota', model: 'Prado', trims: ['VXL', 'TXL'], body: 'suv', engine: 'V6 4.0L', hp: 271, drive: '4wd', seats: 7, p0: 210000, us: 0, w: 4, to: 2023 },
  { make: 'Toyota', model: 'Camry', trims: ['GLE', 'SE', 'LE'], body: 'sedan', engine: '2.5L', hp: 203, drive: 'fwd', seats: 5, p0: 115000, us: 0.1, w: 5 },
  { make: 'Toyota', model: 'Corolla', trims: ['GLI', 'XLI'], body: 'sedan', engine: '2.0L', hp: 169, drive: 'fwd', seats: 5, p0: 82000, us: 0.05, w: 4 },
  { make: 'Toyota', model: 'Hilux', trims: ['SR5', 'GLX'], body: 'pickup', engine: '2.7L', hp: 164, drive: '4wd', seats: 5, p0: 120000, us: 0, w: 4 },
  { make: 'Toyota', model: 'Fortuner', trims: ['VXR', 'EXR'], body: 'suv', engine: '2.7L', hp: 164, drive: '4wd', seats: 7, p0: 150000, us: 0, w: 2 },
  { make: 'Lexus', model: 'ES 350', trims: [''], body: 'sedan', engine: 'V6 3.5L', hp: 302, drive: 'fwd', seats: 5, p0: 170000, us: 0.15, w: 3 },
  { make: 'Lexus', model: 'LX 570', trims: [''], body: 'suv', engine: 'V8 5.7L', hp: 383, drive: '4wd', seats: 8, p0: 460000, us: 0.1, w: 2, to: 2021 },
  { make: 'Lexus', model: 'GX 460', trims: [''], body: 'suv', engine: 'V8 4.6L', hp: 301, drive: '4wd', seats: 7, p0: 300000, us: 0.15, w: 2, to: 2023 },
  { make: 'Mitsubishi', model: 'Pajero', trims: ['GLS', 'GLX'], body: 'suv', engine: 'V6 3.0L', hp: 178, drive: '4wd', seats: 7, p0: 110000, us: 0, w: 3, to: 2021 },
  { make: 'Mitsubishi', model: 'L200', trims: ['Sportero', 'GLX'], body: 'pickup', engine: '2.4L', hp: 134, drive: '4wd', seats: 5, p0: 95000, us: 0, w: 2 },
  { make: 'Nissan', model: 'Altima', trims: ['SL', 'SV', 'S'], body: 'sedan', engine: '2.5L', hp: 188, drive: 'fwd', seats: 5, p0: 105000, us: 0.2, w: 4 },
  { make: 'Nissan', model: 'Sunny', trims: ['SV', 'S'], body: 'sedan', engine: '1.6L', hp: 118, drive: 'fwd', seats: 5, p0: 65000, us: 0, w: 4 },
  { make: 'Nissan', model: 'X-Trail', trims: ['SV', 'S'], body: 'suv', engine: '2.5L', hp: 181, drive: 'awd', seats: 7, p0: 115000, us: 0.1, w: 3 },
  { make: 'Infiniti', model: 'QX80', trims: ['Sensory', 'Luxe'], body: 'suv', engine: 'V8 5.6L', hp: 400, drive: '4wd', seats: 8, p0: 370000, us: 0.15, w: 2 },
  { make: 'Hyundai', model: 'Tucson', trims: ['GLS', 'GL'], body: 'suv', engine: '2.0L', hp: 156, drive: 'fwd', seats: 5, p0: 95000, us: 0.1, w: 3 },
  { make: 'Hyundai', model: 'Sonata', trims: ['Limited', 'GL'], body: 'sedan', engine: '2.5L', hp: 191, drive: 'fwd', seats: 5, p0: 100000, us: 0.25, w: 2 },
  { make: 'Kia', model: 'Sportage', trims: ['GT-Line', 'LX'], body: 'suv', engine: '2.0L', hp: 156, drive: 'fwd', seats: 5, p0: 95000, us: 0.1, w: 3 },
  { make: 'Kia', model: 'Telluride', trims: ['SX', 'EX'], body: 'suv', engine: 'V6 3.8L', hp: 291, drive: 'awd', seats: 8, p0: 190000, us: 0.7, w: 2, from: 2020 },
  { make: 'Honda', model: 'Accord', trims: ['Sport', 'EX'], body: 'sedan', engine: '1.5L Turbo', hp: 192, drive: 'fwd', seats: 5, p0: 120000, us: 0.2, w: 3, from: 2018 },
  { make: 'Chevrolet', model: 'Tahoe', trims: ['Premier', 'LT', 'LS'], body: 'suv', engine: 'V8 5.3L', hp: 355, drive: '4wd', seats: 8, p0: 280000, us: 0.35, w: 3 },
  { make: 'GMC', model: 'Yukon', trims: ['Denali', 'SLT'], body: 'suv', engine: 'V8 6.2L', hp: 420, drive: '4wd', seats: 8, p0: 350000, us: 0.4, w: 2 },
  { make: 'Ford', model: 'Explorer', trims: ['Limited', 'XLT'], body: 'suv', engine: 'V6 3.5L', hp: 290, drive: 'awd', seats: 7, p0: 170000, us: 0.4, w: 2 },
  { make: 'Ford', model: 'Mustang', trims: ['GT', 'EcoBoost'], body: 'coupe', engine: 'V8 5.0L', hp: 450, drive: 'rwd', seats: 4, p0: 200000, us: 0.75, w: 2 },
  { make: 'Dodge', model: 'Charger', trims: ['R/T', 'SXT'], body: 'sedan', engine: 'V8 5.7L', hp: 370, drive: 'rwd', seats: 5, p0: 150000, us: 0.75, w: 2, to: 2023 },
  { make: 'Dodge', model: 'Durango', trims: ['R/T', 'GT'], body: 'suv', engine: 'V6 3.6L', hp: 295, drive: 'awd', seats: 7, p0: 180000, us: 0.6, w: 1 },
  { make: 'Jeep', model: 'Wrangler', trims: ['Rubicon', 'Sahara'], body: 'suv', engine: 'V6 3.6L', hp: 285, drive: '4wd', seats: 5, p0: 230000, us: 0.4, w: 2 },
  { make: 'Jeep', model: 'Grand Cherokee', trims: ['Limited', 'Laredo'], body: 'suv', engine: 'V6 3.6L', hp: 293, drive: '4wd', seats: 5, p0: 210000, us: 0.5, w: 2 },
  { make: 'BMW', model: 'X5', trims: ['xDrive40i'], body: 'suv', engine: '3.0L Turbo', hp: 335, drive: 'awd', seats: 5, p0: 390000, us: 0.2, w: 1, from: 2019 },
  { make: 'Mercedes-Benz', model: 'E 300', trims: [''], body: 'sedan', engine: '2.0L Turbo', hp: 255, drive: 'rwd', seats: 5, p0: 280000, us: 0.15, w: 1, from: 2016 },
  { make: 'Land Rover', model: 'Range Rover Sport', trims: ['HSE'], body: 'suv', engine: 'V6 3.0L', hp: 355, drive: '4wd', seats: 5, p0: 430000, us: 0.1, w: 1 },
  { make: 'Mazda', model: 'CX-9', trims: ['GT'], body: 'suv', engine: '2.5L Turbo', hp: 250, drive: 'awd', seats: 7, p0: 170000, us: 0.2, w: 1, from: 2016, to: 2023 },
  { make: 'Chevrolet', model: 'Camaro', trims: ['SS', 'LT'], body: 'coupe', engine: 'V8 6.2L', hp: 455, drive: 'rwd', seats: 4, p0: 190000, us: 0.7, w: 1 },
];

const YEAR_SPAN = new Map(CATALOG.map((m) => [`${m.make} ${m.model}`, [m.from ?? 2010, m.to ?? 2026] as const]));
/** The year moved back inside the model's years. */
function yearIn(b: Pick<Base, 'make' | 'model'>, year: number): number {
  const span = YEAR_SPAN.get(`${b.make} ${b.model}`);
  return span ? clamp(year, span[0], span[1]) : year;
}

const JP_MAKES = new Set(['Toyota', 'Nissan', 'Mitsubishi', 'Lexus', 'Honda', 'Infiniti', 'Mazda']);
const CITIES: City[] = ['dubai', 'sharjah', 'abudhabi'];
const CITY_W: Record<City, number> = { dubai: 60, sharjah: 25, abudhabi: 15 };
const PAINTS = Object.keys(PAINT_HEX) as Paint[];
const PAINT_W: Record<Paint, number> = {
  pearl: 8, white: 30, silver: 14, graphite: 8, grey: 10, black: 12, blue: 6, steel: 3, red: 4, beige: 3, green: 1, yellow: 1,
};
/** Thursday sales of the last 90 days, newest first. */
const THURSDAYS = [
  '2026-12-10', '2026-12-03', '2026-11-26', '2026-11-19', '2026-11-12', '2026-11-05', '2026-10-29',
  '2026-10-22', '2026-10-15', '2026-10-08', '2026-10-01', '2026-09-24', '2026-09-17',
];

const REPAIR_POOL: [RepairKey, number][] = [
  ['tyres', 25], ['service', 15], ['brakes', 12], ['rearBumper', 10], ['frontBumper', 8],
  ['dent', 8], ['battery', 7], ['windscreen', 5], ['ac', 5], ['suspension', 6],
];
const REPAIR_BASE: Record<RepairKey, number> = {
  tyres: 1400, rearBumper: 1600, frontBumper: 1800, dent: 700, windscreen: 1300, brakes: 1100,
  service: 900, suspension: 3200, battery: 450, ac: 350, regional: 800,
};

function makeRepairs(r: Rand, m: Model, specs: Specs, age: number): RepairItem[] {
  const lux = m.p0 >= 300000 ? 1.4 : m.p0 >= 180000 ? 1.15 : 1;
  const n = r() < 0.3 ? 0 : r() < 0.65 ? 1 : 2;
  const keys = new Set<RepairKey>();
  for (let guard = 0; keys.size < n && guard < 20; guard++) {
    keys.add(weighted(r, REPAIR_POOL, ([k, w]) => (k === 'suspension' && age < 6 ? 0 : w))[0]);
  }
  if (specs === 'US' && r() < 0.6) keys.add('regional');
  return [...keys].map((key) => {
    const base = key === 'tyres' && (m.body === 'suv' || m.body === 'pickup') ? 2200 : REPAIR_BASE[key];
    const f = key === 'regional' || key === 'ac' || key === 'battery' ? 1 : lux;
    return { key, amount: roundTo(base * f * (0.9 + r() * 0.25), 50) };
  });
}

function makeComps(r: Rand, b: Base, n: number, trims: readonly string[]): Comp[] {
  const out: Comp[] = [];
  for (let i = 0; i < n; i++) {
    const dy = yearIn(b, b.year + pick(r, [-1, 0, 0, 0, 1])) - b.year;
    const km = Math.max(4000, roundTo(b.km * (0.72 + r() * 0.56), 100));
    const kmAdj = 1 - 0.1 * ((km - b.km) / Math.max(b.km, 30000));
    out.push({
      trim: r() < 0.8 ? b.trim : pick(r, trims),
      year: b.year + dy,
      km,
      city: weighted(r, CITIES, (c) => CITY_W[c]),
      seller: r() < 0.6 ? 'dealer' : 'private',
      days: int(r, 2, 45),
      price: roundTo(b.resale * (1 + dy * 0.07) * kmAdj * (1 + gauss(r) * 0.025), 500),
    });
  }
  return out.sort(
    (x, y) => Math.abs(x.year - b.year) - Math.abs(y.year - b.year) || Math.abs(x.km - b.km) - Math.abs(y.km - b.km),
  );
}

function makeSales(r: Rand, b: Base, n: number, dates: readonly string[] = THURSDAYS): PastSale[] {
  const out: PastSale[] = [];
  for (let i = 0; i < n; i++) {
    const dy = yearIn(b, b.year + pick(r, [-1, 0, 0, 0, 1])) - b.year;
    const km = Math.max(4000, roundTo(b.km * (0.75 + r() * 0.5), 100));
    const kmAdj = 1 - 0.08 * ((km - b.km) / Math.max(b.km, 30000));
    out.push({
      date: pick(r, dates),
      lot: String(int(r, 300, 1499)).padStart(4, '0'),
      year: b.year + dy,
      km,
      price: roundTo(b.likely * (1 + dy * 0.06) * kmAdj * (1 + gauss(r) * 0.03), 500),
    });
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}

function generate(r: Rand, band: Band, id: string): { base: Base; trims: string[] } {
  const m = weighted(r, CATALOG, (x) => x.w);
  const year = int(r, Math.max(2015, m.from ?? 2015), Math.min(2024, m.to ?? 2024));
  const age = 2026 - year;
  const expected = age * 20000;
  const km = clamp(roundTo(expected * Math.exp(gauss(r) * 0.3), 100), 6000, 280000);
  const specs: Specs = r() < m.us ? 'US' : JP_MAKES.has(m.make) && r() < 0.06 ? 'JP' : 'GCC';
  const ti = m.trims.length > 1 && r() >= 0.5 ? int(r, 1, m.trims.length - 1) : 0;
  const trimF = [1, 0.9, 0.82][ti] ?? 0.82;
  const kmF = clamp(1 - 0.12 * (km / expected - 1), 0.85, 1.08);
  const specsF = specs === 'GCC' ? 1 : specs === 'US' ? 0.82 : 0.88;
  const resale = Math.max(9000, roundTo(m.p0 * trimF * 0.89 ** age * kmF * specsF * (0.95 + r() * 0.07), 500));
  const repairs = makeRepairs(r, m, specs, age);
  const city = weighted(r, CITIES, (c) => CITY_W[c]);
  const transport = TRANSPORT[city];
  const compsTotal = int(r, 3, 17);
  const salesTotal = int(r, 2, 11);
  const conf = confOf(compsTotal, salesTotal);

  // Pick a score in the wanted band, then find the auction price that gives it.
  const [lo, hi] = band === 'good' ? [70, 80] : band === 'fair' ? [45, 69] : [14, 44];
  const target = int(r, lo, hi);
  const other = repairs.reduce((s, x) => s + x.amount, 0) + TRANSFER + transport;
  const unit = resale < 40000 ? 100 : 500;
  const scoreAt = (price: number) => {
    const costs = roundTo(price * 0.03, 50) + other;
    return scoreOf((resale - price - costs) / (price + costs), conf);
  };
  let likely = Math.max(4000, roundTo((resale / (1 + (target - 40 - CONF_ADJ[conf]) / 300) - other) / 1.03, unit));
  for (let k = 0; k < 120; k++) {
    const s = scoreAt(likely);
    if (s < lo) likely -= unit;
    else if (s > hi) likely += unit;
    else break;
  }

  const secs = int(r, 360, 19800);
  const step = likely >= 100000 ? 1000 : 500;
  const bid = Math.max(step, roundTo(likely * (0.97 - (0.17 * secs) / 20000), step));
  return {
    trims: m.trims,
    base: {
      id, make: m.make, model: m.model, trim: m.trims[ti], year, km, specs, body: m.body,
      paint: weighted(r, PAINTS, (p) => PAINT_W[p]), engine: m.engine, hp: m.hp, drive: m.drive, seats: m.seats, city,
      bid, bids: int(r, 2, 30), secs, resale, likely, auctionFee: roundTo(likely * 0.03, 50), repairs,
      transfer: TRANSFER, transport, compsTotal, salesTotal,
      owners: weighted(r, [1, 2, 3], (o) => [0, 50, 35, 15][o]),
      service: weighted(r, ['full', 'partial', 'none'] as Service[], (s) => ({ full: 45, partial: 40, none: 15 })[s]),
      keys: r() < 0.6 ? 2 : 1,
    },
  };
}

function build(): Car[] {
  const cars: Car[] = FIXED.map(({ base, trims }) => {
    const r = rng(seedOf(base.id));
    if (base.id === '1042') {
      return derive(
        base,
        [...PATROL_COMPS, ...makeComps(r, base, base.compsTotal - PATROL_COMPS.length, trims)],
        [...PATROL_SALES, ...makeSales(r, base, base.salesTotal - PATROL_SALES.length, THURSDAYS.slice(5))],
      );
    }
    return derive(base, makeComps(r, base, base.compsTotal, trims), makeSales(r, base, base.salesTotal));
  });

  // 142 cars in all: 38 good deals, 61 fair, 43 risky (the six above included).
  const r = rng(20261217);
  const bands = shuffle(r, [
    ...new Array<Band>(36).fill('good'),
    ...new Array<Band>(58).fill('fair'),
    ...new Array<Band>(42).fill('risky'),
  ]);
  const used = new Set(cars.map((c) => c.id));
  for (const band of bands) {
    let id = '';
    do id = String(int(r, 600, 1399)).padStart(4, '0');
    while (used.has(id));
    used.add(id);
    let car: Car | undefined;
    for (let tries = 0; tries < 8 && (!car || car.band !== band); tries++) {
      const { base, trims } = generate(r, band, id);
      const rr = rng(seedOf(id));
      car = derive(base, makeComps(rr, base, base.compsTotal, trims), makeSales(rr, base, base.salesTotal));
    }
    cars.push(car!);
  }
  return cars;
}

export const CARS: Car[] = build();
export const CAR_BY_ID: ReadonlyMap<string, Car> = new Map(CARS.map((c) => [c.id, c]));

export const BAND_COUNT: Record<Band, number> = CARS.reduce(
  (acc, c) => ({ ...acc, [c.band]: acc[c.band] + 1 }),
  { good: 0, fair: 0, risky: 0 } as Record<Band, number>,
);

export const YEARS = [...new Set(CARS.map((c) => c.year))].sort((a, b) => a - b);

/** What the verdict says in one sentence. */
export type Advice = 'over' | 'loss' | 'above' | 'good' | 'thin';
export function adviceOf(c: Car): Advice {
  if (c.bid > c.maxBid) return 'over';
  if (c.profit < 0) return 'loss';
  if (c.likely > c.maxBid) return 'above';
  return c.band === 'good' ? 'good' : 'thin';
}

/** The attention points of a car, most serious first. */
export type WatchKey = 'over' | 'above' | 'us' | 'import' | 'km' | 'damage' | 'tyres' | 'climb' | 'conf' | 'service';
export interface Watch { key: WatchKey; level: 'risky' | 'fair' }
export function watchOuts(c: Car): Watch[] {
  const out: Watch[] = [];
  if (c.bid > c.maxBid) out.push({ key: 'over', level: 'risky' });
  else if (c.likely > c.maxBid) out.push({ key: 'above', level: 'fair' });
  if (c.specs === 'US') out.push({ key: 'us', level: 'risky' });
  if (c.specs === 'JP') out.push({ key: 'import', level: 'fair' });
  if (c.km > 150000 || c.km / Math.max(1, 2026 - c.year) > 32000) out.push({ key: 'km', level: 'fair' });
  if (c.repairs.some((x) => DAMAGE.has(x.key))) out.push({ key: 'damage', level: 'fair' });
  if (c.repairs.some((x) => x.key === 'tyres')) out.push({ key: 'tyres', level: 'fair' });
  const top = topSale(c);
  if (top && c.bid <= c.maxBid && top.price >= c.maxBid - 1500) out.push({ key: 'climb', level: 'fair' });
  if (c.conf === 'low') out.push({ key: 'conf', level: 'fair' });
  if (c.service === 'none') out.push({ key: 'service', level: 'fair' });
  return out;
}

export function topSale(c: Car): PastSale | undefined {
  return c.sales.reduce<PastSale | undefined>((best, s) => (!best || s.price > best.price ? s : best), undefined);
}

/** What went well, to balance the attention points. */
export type CheckKey = 'gcc' | 'service' | 'owner' | 'noDamage';
export function checks(c: Car): CheckKey[] {
  const out: CheckKey[] = [];
  if (c.specs === 'GCC') out.push('gcc');
  if (c.service === 'full') out.push('service');
  if (c.owners === 1) out.push('owner');
  if (!c.repairs.some((x) => DAMAGE.has(x.key))) out.push('noDamage');
  return out;
}
