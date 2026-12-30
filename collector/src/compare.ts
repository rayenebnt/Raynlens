import type { AveragePrice, AveragePrices } from './gccdeals.ts';
import { republished, RESALE_NAMES, sighted, soldOnSite } from './resale.ts';
import type { ResaleListing, ResaleSource } from './resale.ts';
import type { RepairRisk } from './repairs.ts';

/**
 * Resale value of an auction lot, from identical cars for sale on resale sites.
 *
 * Identical: the same make and model, built the same year or one year apart, with a mileage in the same band: 50,000 km
 * wide under 200,000 km (0 to 49,999 km, 50,000 to 99,999 km, and so on), then a single one, 200,000 km and more. At least
 * two identical cars are needed. Each identical car's price is brought to the lot's year and mileage, then the value is the
 * median of those prices. Listings that left the site recently still count: their price was a real asking price. A car
 * advertised on two sites counts once. The rules are simple on purpose, so that a buyer can check them by hand.
 *
 * With fewer than two, the average price of the model and year stands in for them, when it is known (gccdeals.ts): alone, or
 * halfway with the one identical car there is. Such a value is always of low confidence, and says what it rests on.
 *
 * Without it either, or for a lot whose mileage is not known, the value is a forecast: the middle of the closest cars of its
 * model for sale, whatever their mileage and up to seven years apart, each brought to the lot's year and mileage, less a
 * margin of prudence (`closest`). Ads of some months ago that ok.com republishes fill in there, their price brought to
 * today's, for a model with too few cars for sale. With none at all, or one or two that are too far from the lot (FEW), there is
 * no reliable price, and none is given. Nor is a forecast that the lot's buyers went beyond (`outbid`), or one that what cars like it
 * reached at auction speaks against (recent.ts isUnbacked).
 */

/**
 * Price change per year of age: a car one year older is worth about 12 % less. Measured on Cars24, the same model
 * across years (12.7 % in 2026).
 */
export const PER_YEAR = 0.12;
/** Price change per 10,000 km: at most 7.5 % within a band of 50,000 km. */
export const PER_10K_KM = 0.015;
/**
 * The mileage a price is corrected for, at most (15 %): cars of the last band can be further apart than that, and an old
 * car's price no longer falls with every kilometre.
 */
export const KM_APART = 100_000;
/** Mileage bands: a car is compared only with cars of its band (0 to 49,999 km, 50,000 to 99,999 km…). */
export const KM_BAND = 50_000;
/**
 * From this mileage, a single band: six in ten of the auction cars without a price are above it, but only one in seven of
 * the cars for sale, so that bands of 50,000 km seldom held two identical cars. On the listings above it, the single band
 * gives a price as close to the asking price as the bands did: half of them within 13 %.
 */
export const KM_TOP = 200_000;
/** From this mileage, hardly any car is for sale: the value is less sure, whatever the number of identical cars. */
export const KM_UNSURE = 300_000;
/**
 * A mileage above one of these is a typing error (515,000 km for 51,500): in all, and for each year since the car was
 * built. The taxis and vans at auction do up to 122,000 km a year. In a single band, such a listing would stand among the
 * identical cars, at the price of a car that has hardly driven.
 */
export const KM_MAX = 1_000_000;
export const KM_MAX_YEAR = 125_000;
/** Years apart, at most. */
export const YEARS = 1;
/** Identical cars needed for a price. */
export const MIN_IDENTICAL = 2;
/** How much less than the same car made for the Gulf an imported one is asked for, in hundredths, until enough ads tell it (gapsOf). */
export const IMPORTED_LESS = 15;
/**
 * What tells it: an imported ad beside GAP_BESIDE ads or more of its model made for the Gulf, built at most YEARS apart from it,
 * their mileages at most GAP_KM apart; GAP_ADS such ads at least.
 */
const GAP_BESIDE = 2;
const GAP_KM = 40_000;
const GAP_ADS = 150;
/** The widest gap a price is brought across. */
const GAP_MOST = 0.45;
/** In the gap of the makes of one origin, that of all of them together weighs as much as this many ads. */
const GAP_SHARED = 30;
/** A new measure takes the place of the one held only when its errors are smaller by this share: the values, and the highest bids to
 *  make, do not move with every ad that comes or goes. */
const GAP_STEADY = 0.01;
/**
 * Listings that left the site this many days ago at most still count as comparables, as do those of a site that only the
 * visitors of the extension see, from the last time they were seen (sighted); an average price is that old at most.
 */
export const HISTORY_DAYS = 180;
/**
 * Two ads of one model, year and mileage, to the kilometre, whose prices are within this share of each other are the same car,
 * advertised twice: on 23 December 2026, 13 of 29 ads of dubizzle and YallaMotor were cars that Cars24 had for sale too.
 */
const SAME_PRICE = 0.05;
const SITES = Object.keys(RESALE_NAMES) as ResaleSource[];
/** Of two ads of one car, the first is kept: one still on its site, from the site named first; a republished one comes last. */
const rank = (l: ResaleListing) => (republished(l) ? 200 : l.goneAt ? 100 : 0) + SITES.indexOf(l.source);
/** Prices of like cars further apart than this, the highest over the lowest, say nothing sure. */
export const APART_MAX = 2;
/**
 * The mileage an average price is corrected for, at most: it is further from the lot's than an identical car's, which is of
 * the lot's own band.
 */
const AVERAGE_KM_APART = 150_000;
/** Half of the cars for sale ask a price this close to the average of their model, brought to their mileage. */
const AVERAGE_SPREAD = 0.12;

/** The closest cars a forecast rests on: this many of them, and this many years apart, at most. */
export const CLOSEST = 4;
export const CLOSEST_YEARS = 7;
/**
 * So many ads or fewer, on their own, say something of a car only when one of them is this close to it, in years and in mileage:
 * a car built in another decade, or driven twice as far, is not worth what one ad makes of it. Measured on 29 December 2026 on
 * 7,900 ads, each brought to the car of another one of its model: this close, half of them are within 19 % of what that one asks,
 * and nine in ten within 53 %; further away, 25 and 69 %, and one in six of those cars asks half as much again, or more.
 */
export const FEW = 2;
export const FEW_YEARS = 4;
export const FEW_KM = 150_000;
/** From this age on, the few cars of a model still for sale are collectors' cars: no forecast is made of what they ask. */
export const CLASSIC_YEARS = 30;
/** What a forecast takes off the price the closest cars give, by prudence. */
export const PRUDENCE = 0.1;
/**
 * What it takes off for a lot whose mileage is not known, counted at the usual one for its age. Those whose auction ended by
 * 22 December 2026 went for 0.5 of that price, and the others for 0.6 of theirs: buyers count with a high mileage.
 */
export const PRUDENCE_NO_KM = 0.2;
/** The range around the price the closest cars give, before the cut of prudence: seven in ten of the cars for sale ask that. */
const CLOSEST_SPREAD = 0.2;
/**
 * What a republished ad (resale.ts) counts for, in a forecast only: `price`, the share of its price that the other sites ask
 * for the same car, once it is brought to today at the rate of its make; `apart`, how much further it stands than a car for
 * sale, on the scale of `closest` (three years); `days`, how old it can be.
 *
 * `price` is measured on 22 December 2026 on 629 cars for sale of 52 models that have republished ads too. On those cars the
 * share that errs neither way is 0.89; on 723 cars open to bids, 0.91; on 124 whose auction ended, 0.87. The lowest is kept: a
 * forecast had better be too low.
 */
const REPUBLISHED = { price: 0.87, apart: 2, days: 365 };
/**
 * How prices fall by year of age and by 10,000 km, by where the make comes from. Measured on 22 December 2026 on 4,500 UAE
 * prices: a Toyota holds its price best, a European car loses it fastest. Two prices five to seven years apart are within
 * 17 % of each other for half of the cars with these, within 22 % with one rate for all.
 */
const FALLS = {
  toyota: { year: 0.09, km: 0.01 },
  asia: { year: 0.1, km: 0.025 },
  us: { year: 0.12, km: 0.025 },
  europe: { year: 0.14, km: 0.025 },
};
const TOYOTA = new Set(['TOYOTA', 'LEXUS']);
const AMERICAN = new Set([
  'BUICK', 'CADILLAC', 'CHEVROLET', 'CHRYSLER', 'DODGE', 'FORD', 'GMC', 'HUMMER', 'JEEP', 'LINCOLN', 'LUCID', 'PONTIAC', 'RAM', 'RIVIAN', 'TESLA',
]);
const EUROPEAN = new Set([
  'ALFAROMEO', 'ASTONMARTIN', 'AUDI', 'BENTLEY', 'BMW', 'CITROEN', 'FERRARI', 'FIAT', 'INEOS', 'JAGUAR', 'LAMBORGHINI', 'LANDROVER', 'LOTUS',
  'MASERATI', 'MCLAREN', 'MERCEDESBENZ', 'MINI', 'OPEL', 'PEUGEOT', 'POLESTAR', 'PORSCHE', 'RENAULT', 'ROLLSROYCE', 'SEAT', 'SKODA', 'SMART',
  'VOLKSWAGEN', 'VOLVO',
]);

export interface LotToValue {
  make: string | null;
  model: string | null;
  year: number | null;
  km: number | null;
  specs: 'gcc' | 'imported' | null;
  title: string;
  flags: string[];
  notes: string[];
  defects: string[];
  /** What the lot's inspection report says no repair price covers: a flood, an engine that did not start, no engine. */
  risks?: RepairRisk[];
}

export interface Comparable {
  source: ResaleListing['source'];
  id: string;
  year: number;
  km: number;
  variant: string | null;
  city: string | null;
  price: number;
  /** The price brought to the lot's year, mileage and specs. */
  adjusted: number;
  url: string;
  /** No longer on the site: sold, or taken down; `sold` when the site marked it sold. */
  gone?: true;
  sold?: true;
  /** The same car under another name (an X-Trail beside a Rogue): the name the site gives it. */
  model?: string;
  /** A republished ad (resale.ts): the day it was published. Its price is that old, and `adjusted` brings it to today. */
  posted?: string;
  /** An ad that only the visitors of the extension see (resale.ts sighted): the day it was last seen for sale. */
  seen?: string;
  /** Not made for the Gulf: `adjusted` counts it as the same car made for the Gulf (importedLess). */
  imported?: true;
}

export type Confidence = 'high' | 'medium' | 'low';

export type NoValue =
  /** Make, model or year unknown. */
  | 'unknown_car'
  /** Sold for parts, without engine, not working or without papers: resale prices of running cars do not apply. */
  | 'not_comparable'
  /** It has hardly been driven for its age: almost new, or its meter replaced. No car for sale is like it. */
  | 'odd_km'
  /** No car of its model for sale within seven years, or none close enough, nor an average price; or its buyers bid beyond what
   *  those say of it (ResaleValue.outbid). */
  | 'not_enough';

export type ValueNote =
  | 'imported'
  | 'condition'
  /** Two identical cars only. */
  | 'few'
  /** Fewer than two identical cars: the average price of the model stands in for them. */
  | 'average'
  /** A forecast: neither two identical cars nor an average price, or no mileage. The closest cars of the model give it. */
  | 'closest'
  /** The lot's mileage is not known, or not believable: it is counted at the usual one for its age. */
  | 'no_km'
  /** A mileage of KM_UNSURE or more. */
  | 'high_km'
  /** The inspection report shows signs of a flood: damage no repair price covers, and a car that sells for less. */
  | 'flood'
  /** The engine did not start at the inspection: what it needs is not known. */
  | 'no_start'
  /** Sold as a total loss (Copart): the value is that of a car like it that was never hit, and its repairs are a rule of thumb. */
  | 'totalled'
  /** Its house declares it hit all over, rolled over or its frame bent: the same. */
  | 'wreck';

/**
 * The average price of a model that a value rests on, for want of two identical cars. Its amounts are null when the server
 * leaves them out, for a viewer without a paid plan: they give the value.
 */
export interface AverageUsed {
  /** AED: the average price of the model, for a car built in the lot's year. */
  price: number | null;
  /** The year it is published for: the lot's own, or when it has none, the years just before and after. */
  years: number[];
  /** The mileage it stands at: the usual one of a car of that age. */
  km: number;
  /** The cars for sale it rests on: this many at least. */
  cars: number;
  /** The day it was taken (2026-11-20). */
  day: string;
  /** The price brought to the lot's mileage and specs. */
  adjusted: number | null;
}

/** What a forecast counts with (the note 'closest'). */
export interface ForecastUsed {
  /** The share taken off the price its closest cars give: PRUDENCE, or PRUDENCE_NO_KM. */
  cut: number;
  /** The mileage the lot is counted at when its own is not known: the usual one for its age. */
  km?: number;
  /** No car of its model is for sale: the closest are of its series, with another engine (a C 200 for a C 280). */
  series?: true;
  /** Two prices only, more than twice apart: the lower one counts, not their middle. */
  lower?: true;
  /** How many of its cars are republished ads, of some months ago (Comparable.posted). */
  old?: number;
}

export interface ResaleValue {
  value: number | null;
  low: number | null;
  high: number | null;
  /** Identical cars found; for a forecast, the closest cars it rests on. */
  count: number;
  conf: Confidence | null;
  /** Why there is no value. */
  none: NoValue | null;
  /** There was one, a forecast: its buyers bid beyond it. */
  outbid?: true;
  /** What lowered the confidence or changed the value. */
  notes: ValueNote[];
  /** Every identical car, closest first; for a forecast, the closest cars it rests on. */
  comps: Comparable[];
  /** With fewer than two of them: the average price that stands in. */
  average?: AverageUsed;
  /** The value is a forecast. */
  forecast?: ForecastUsed;
  /** How much less than the same car made for the Gulf an imported one of its make and age is asked for, in hundredths: what its
   *  value counts with when it is imported itself, and nearly what it counts with for the imported cars among `comps`. */
  less?: number;
  /** More ads of its model would serve this car: that model, as the sites of the UAE name it (an American Rogue is an
   *  X-Trail there). */
  wants?: string;
}

/** Where a make comes from: prices fall (FALLS), and imported cars are asked for less, by that. */
type Origin = 'toyota' | 'asia' | 'us' | 'europe';

/**
 * How much less an imported car is asked for than the same one made for the Gulf. The gap is the widest for a new car, closes with
 * every year of age, and nothing is left of it at about fifteen years; it is wider for the American makes. It is measured on the
 * ads themselves (gapsOf), and so follows the market: no figure of it is written here.
 */
export interface ImportedGaps {
  /** The gap of a car built in the year `from`, as a share of the price of one made for the Gulf, and by how much it closes with each
   *  year of age. */
  from: number;
  widest: number;
  perYear: number;
  /** The gap of the makes of each origin, beside that. */
  by: Record<Origin, number>;
}

/** The resale listings by car (carKey), ready for many lookups. */
export interface ListingIndex {
  exact: Map<string, ResaleListing[]>;
  /** The republished ads by car, apart: only a forecast counts with them. */
  republished: Map<string, ResaleListing[]>;
  /** The cars of each series that have listings (seriesOf). */
  series: Map<string, string[]>;
  /** The average prices by car and year, and the day they were taken; none when they are not known, or too old. */
  averages: Map<string, Map<number, AveragePrice>>;
  averagesDay: string;
  /** How much less the imported cars are asked for, once it is measured (forsale.ts); null counts IMPORTED_LESS. */
  gaps: ImportedGaps | null;
  /** Listings still on the sites, or seen there lately (sighted), in all and by site. */
  listed: number;
  listedBy: Record<ResaleSource, number>;
}

const key = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
const words = (s: string | null | undefined) => (s ?? '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);

const MAKES: Record<string, string> = {
  MERCEDES: 'MERCEDESBENZ',
  MERCEDESAMG: 'MERCEDESBENZ',
  BENZ: 'MERCEDESBENZ',
  VW: 'VOLKSWAGEN',
  CHEVY: 'CHEVROLET',
  ROLLSROYCE: 'ROLLSROYCE',
  LANDROVER: 'LANDROVER',
};

/** Words that only name a version: a "Patrol Platinum LE" is a Patrol, a "Camry Hybrid" a Camry. */
const VERSION_WORDS = new Set([
  'HYBRID', 'PLATINUM', 'LIMITED', 'PREMIUM', 'LUXURY', 'TITANIUM', 'BASE', 'STANDARD',
  'LE', 'LS', 'LT', 'LTZ', 'SE', 'SEL', 'SL', 'SV', 'EX', 'GL', 'GLS', 'GLX', 'GX', 'GXR', 'VXR', 'EXR', 'XLE', 'XSE',
  '4X4', '4WD', 'AWD', '2WD', 'V6', 'V8', 'AT', 'MT', '1500', '2500', '3500', 'SR5', 'SLINE',
]);
/** A word that only names a version: one of those, a model year ("MY20") or a BMW drive ("xDrive40i"). */
const versionWord = (w: string) => VERSION_WORDS.has(w) || /^MY\d{2}$/.test(w) || /^[SX]DRIVE\d*[A-Z]?$/.test(w);

/**
 * The same car under another name: the name of another market (an American Nissan Rogue is the X-Trail sold here, a Kia
 * Sedona the Carnival, a Korean Hyundai Avante the Elantra), the name its maker gave it later (an Infiniti FX35 is a QX70
 * since 2014), the name a site writes in full (a Mini "Cooper Countryman" is the Countryman), or the one an auction house
 * cuts short or misspells (a "Cruize", a Lincoln "Town"). `from`: the first year the two are the same car (the first Rogue
 * was another car).
 */
const SAME_CAR: Record<string, { key: string; from?: number }> = {
  'NISSAN|ROGUE': { key: 'NISSAN|XTRAIL', from: 2014 },
  'NISSAN|VERSA': { key: 'NISSAN|SUNNY', from: 2012 },
  'MITSUBISHI|MONTERO': { key: 'MITSUBISHI|PAJERO' },
  'MITSUBISHI|PAJEROSPORT': { key: 'MITSUBISHI|MONTEROSPORT' },
  'MITSUBISHI|NATIVA': { key: 'MITSUBISHI|MONTEROSPORT' },
  'HONDA|MRV': { key: 'HONDA|PILOT' },
  'KIA|FORTE': { key: 'KIA|CERATO' },
  'RAM|1500': { key: 'DODGE|RAM' },
  'RAM|1500CLASSIC': { key: 'DODGE|RAM' },
  'CHRYSLER|300C': { key: 'CHRYSLER|300' },
  'INFINITI|EX35': { key: 'INFINITI|QX50' },
  'INFINITI|FX35': { key: 'INFINITI|QX70' },
  'INFINITI|FX37': { key: 'INFINITI|QX70' },
  'INFINITI|FX50': { key: 'INFINITI|QX70' },
  'INFINITI|JX35': { key: 'INFINITI|QX60' },
  'INFINITI|QX56': { key: 'INFINITI|QX80' },
  'KIA|SEDONA': { key: 'KIA|CARNIVAL' },
  'KIA|GRANDCARNIVAL': { key: 'KIA|CARNIVAL' },
  'KIA|MORNING': { key: 'KIA|PICANTO' },
  'HYUNDAI|AVANTE': { key: 'HYUNDAI|ELANTRA' },
  'HYUNDAI|GRANDEUR': { key: 'HYUNDAI|AZERA' },
  'HYUNDAI|STAREX': { key: 'HYUNDAI|H1' },
  'HYUNDAI|GRANDSTAREX': { key: 'HYUNDAI|H1' },
  'MINI|COOPERCOUNTRYMAN': { key: 'MINI|COUNTRYMAN' },
  'MINI|COOPERCLUBMAN': { key: 'MINI|CLUBMAN' },
  'MINI|COOPERPACEMAN': { key: 'MINI|PACEMAN' },
  'TOYOTA|YARISSEDAN': { key: 'TOYOTA|YARIS' },
  'TOYOTA|YARISHATCHBACK': { key: 'TOYOTA|YARIS' },
  'NISSAN|SUNNYCLASSIC': { key: 'NISSAN|SUNNY' },
  'CHEVROLET|CRUIZE': { key: 'CHEVROLET|CRUZE' },
  'CHEVROLET|SILVARADO': { key: 'CHEVROLET|SILVERADO' },
  // The only pickup Mitsubishi sells here, and the only electric SUV of its size at Mercedes.
  'MITSUBISHI|PICKUP': { key: 'MITSUBISHI|L200' },
  'MERCEDESBENZ|EQC': { key: 'MERCEDESBENZ|EQC400' },
  'KIA|K7': { key: 'KIA|CADENZA' },
  'INFINITI|G25S': { key: 'INFINITI|G25' },
  'INFINITI|G25SEDAN': { key: 'INFINITI|G25' },
  'INFINITI|G37S': { key: 'INFINITI|G37' },
  'INFINITI|G37SEDAN': { key: 'INFINITI|G37' },
  'JAGUAR|XJL': { key: 'JAGUAR|XJ' },
  'JAGUAR|XJLPORTFOLIO': { key: 'JAGUAR|XJ' },
  'AUDI|A8L': { key: 'AUDI|A8' },
  'LEXUS|LS460L': { key: 'LEXUS|LS460' },
  'LEXUS|CT200': { key: 'LEXUS|CT200H' },
  'LINCOLN|TOWN': { key: 'LINCOLN|TOWNCAR' },
  'CHRYSLER|PACIFICATOURINGL': { key: 'CHRYSLER|PACIFICA' },
  'TOYOTA|GT86': { key: 'TOYOTA|86' },
  'TOYOTA|GR86': { key: 'TOYOTA|86' },
  'SUBARU|IMPREZAWRX': { key: 'SUBARU|WRX' },
  'SUBARU|IMPREZAWRXSTI': { key: 'SUBARU|WRXSTI' },
  'MG|1': { key: 'MG|ONE' },
};

/**
 * One make, one model, as the sites write them differently: "Range Rover Sport" is filed under Land Rover by some and
 * under Range Rover by others, the Range Rover HSE and Vogue are versions of the Range Rover, and the words that only
 * name a version (Platinum, Hybrid, GXR) are left out, as resale sites put them apart from the model.
 */
function names(make: string | null, model: string | null): { mk: string; md: string } | null {
  let mk = key(make);
  let md = words(model);
  if (!mk || !md.length) return null;
  if (mk === 'RANGEROVER' || mk === 'RANGE') {
    mk = 'LANDROVER';
    if (md[0] !== 'RANGE') md = ['RANGE', 'ROVER', ...md];
  }
  mk = MAKES[mk] ?? mk;
  if (mk === 'LANDROVER' && md[0] === 'RANGE' && md[1] === 'ROVER') {
    const rest = md[2];
    return { mk, md: rest === 'SPORT' || rest === 'SVR' ? 'RANGEROVERSPORT' : rest === 'EVOQUE' || rest === 'VELAR' ? `RANGEROVER${rest}` : 'RANGEROVER' };
  }
  while (md.length > 1 && versionWord(md[md.length - 1] ?? '')) md = md.slice(0, -1);
  let joined = md.join('');
  if (mk === 'TOYOTA' && joined === 'LANDCRUISERPRADO') joined = 'PRADO';
  // A "C 63 AMG" is a C 63, an "AMG GT" a GT; an "E 300 AMG" is an E 300 with the AMG look.
  if (mk === 'MERCEDESBENZ') joined = joined.replace(/AMG/g, '') || joined;
  // A 740i is a 740, a 530iA a 530, a 750Li or a 740iL a 750L or a 740L.
  if (mk === 'BMW') joined = joined.replace(/^(M?\d{3})(L?)I(L?)A?$/, (_, n: string, a: string, b: string) => n + (a || b));
  // An "MG 5" is a 5.
  if (mk === 'MG') joined = joined.replace(/^MG(?=.)/, '');
  return { mk, md: joined };
}

/**
 * Sites write some makes and models differently: one key per car. The year tells a car that took another's name from a
 * given year (without it, the name is kept).
 */
export function carKey(make: string | null, model: string | null, year: number | null = null): string | null {
  const n = names(make, model);
  if (!n) return null;
  const k = `${n.mk}|${n.md}`;
  const same = SAME_CAR[k];
  return same && (same.from === undefined || (year !== null && year >= same.from)) ? same.key : k;
}

/** The car's own name, before another name is taken for it: a Rogue's is not an X-Trail's (carKey gives both one key). */
export function nameKey(make: string | null, model: string | null): string | null {
  const n = names(make, model);
  return n && `${n.mk}|${n.md}`;
}

/**
 * The series of a car named after its engine: a C 200 and a C 300 are the C-Class, a 320i and a 330i the 3 Series, an ES 300
 * and an ES 350 the ES. Null for any other car, and for the sports versions (C 63, M3), which sell for far more.
 */
function seriesOf(k: string): string | null {
  const [mk = '', md = ''] = k.split('|');
  const name =
    mk === 'MERCEDESBENZ'
      ? /^([A-Z]{1,3})(?:CLASS|\d{3})$/.exec(md)
      : mk === 'BMW'
        ? /^(\d)(?:\d{2}L?|SERIES)$/.exec(md)
        : mk === 'LEXUS'
          ? /^([A-Z]{2})(?:\d{3})?[HT]?$/.exec(md)
          : null;
  return name ? `${mk}|${name[1]}` : null;
}

/** A model as a site writes it, to show beside another name: "X-TRAIL" is "X-Trail". */
export const displayModel = (model: string) =>
  model
    .trim()
    .split(/([\s-]+)/)
    .map((w) => (/^[A-Z]{3,}$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join('');

/**
 * The model of a resale listing: a Patrol "Safari" or "Super Safari" (the older Patrol, still sold beside the new one) is
 * a model of its own, whether the site writes it in the model or in the version.
 */
export function listingModel(l: Pick<ResaleListing, 'make' | 'model' | 'variant'>): string {
  return carKey(l.make, l.model) === 'NISSAN|PATROL' && /\bsafari\b/i.test(l.variant ?? '') ? `${l.model} Safari` : l.model;
}

/** The band of a mileage: 0 under 50,000 km, 1 from 50,000 to 99,999 km… and 4 from 200,000 km, whatever the mileage. */
export const kmBand = (km: number) => Math.floor(Math.min(km, KM_TOP) / KM_BAND);

/** Under 1,000 km on a car two years old or more: a car never used, or a meter not read or replaced. */
const hardlyDriven = (km: number, year: number, now: Date) => km < 1_000 && now.getUTCFullYear() - year >= 2;

/**
 * A mileage that can be believed: known, not next to nothing for the age of the car (hardlyDriven), and not a typing error
 * (KM_MAX; a model year is on the road from the year before).
 */
export function believable(km: number | null, year: number, now = new Date()): km is number {
  if (km === null || km < 0) return false;
  return !hardlyDriven(km, year, now) && km <= Math.min(KM_MAX, KM_MAX_YEAR * Math.max(1, now.getUTCFullYear() - year + 1));
}

/** A listing that says all it takes to compare its price: its year, and a mileage that can be believed. */
type SureListing = ResaleListing & { year: number; km: number; price: number };
const isSure = (l: ResaleListing, now: Date): l is SureListing => l.year !== null && l.price !== null && believable(l.km, l.year, now);

/** The resale listings grouped by car, ready for many lookups, with the average prices of the models when they are known. */
export function indexListings(listings: ResaleListing[], known: AveragePrices | null = null, now = new Date()): ListingIndex {
  const exact = new Map<string, ResaleListing[]>();
  const old = new Map<string, ResaleListing[]>();
  const listedBy: Record<ResaleSource, number> = { cars24: 0, carswitch: 0, dubizzle: 0, yallamotor: 0, okcom: 0 };
  let listed = 0;
  /** The prices each car kept is advertised at, by its model, its year and its mileage. */
  const kept = new Map<string, number[]>();
  for (const l of [...listings].sort((a, b) => rank(a) - rank(b))) {
    const { price } = l;
    const k = carKey(l.make, listingModel(l), l.year);
    if (!k || price === null || l.year === null) continue;
    // Too old, or without its date: nothing says how far its price is from today's.
    if (republished(l) && !(now.getTime() - Date.parse(l.posted ?? '') <= REPUBLISHED.days * 86_400_000)) continue;
    if (l.km !== null) {
      const car = `${k}|${l.year}|${l.km}`;
      const prices = kept.get(car) ?? [];
      // The price of a republished ad is some months old: whatever it is, that is the car.
      if (prices.some((p) => republished(l) || Math.abs(p - price) <= SAME_PRICE * Math.max(p, price))) continue;
      kept.set(car, [...prices, price]);
    }
    const by = republished(l) ? old : exact;
    const list = by.get(k);
    if (list) list.push(l);
    else by.set(k, [l]);
    if (!l.goneAt) {
      listed += 1;
      listedBy[l.source] += 1;
    }
  }
  const series = new Map<string, string[]>();
  for (const k of exact.keys()) {
    const s = seriesOf(k);
    if (s) series.set(s, [...(series.get(s) ?? []), k]);
  }
  const averages: ListingIndex['averages'] = new Map();
  if (known && now.getTime() - Date.parse(known.day) <= HISTORY_DAYS * 86_400_000) {
    for (const p of known.prices) {
      const k = carKey(p.make, p.model, p.year);
      if (!k) continue;
      const years = averages.get(k) ?? new Map<number, AveragePrice>();
      years.set(p.year, p);
      averages.set(k, years);
    }
  }
  return { exact, republished: old, series, averages, averagesDay: known?.day ?? '', gaps: null, listed, listedBy };
}

/** The resale sites and the cars each has for sale, as the snapshot names them. */
export const resaleSourcesOf = (index: ListingIndex) =>
  SITES.map((s) => ({ name: RESALE_NAMES[s], listed: index.listedBy[s] }));

const NOT_RUNNING = /\b(scrap|no engine|without (documents|papers)|not working|parts only)\b/i;

/** Sold for parts or not on the road: its value is not that of a running car. */
export function notComparable(lot: LotToValue): boolean {
  return (
    lot.flags.includes('salvage') ||
    lot.defects.length > 0 ||
    lot.risks?.includes('no_engine') === true ||
    NOT_RUNNING.test(lot.title) ||
    lot.notes.some((n) => NOT_RUNNING.test(n))
  );
}

const round500 = (n: number) => Math.round(n / 500) * 500;

/** The value a share `q` of the way through sorted numbers: 0.5 gives the middle one. */
export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

/** The identical car's price brought to the lot's year and mileage (for KM_APART at most). */
export function adjust(price: number, compYear: number, lotYear: number, compKm: number, lotKm: number, most = KM_APART): number {
  const apart = Math.max(-most, Math.min(most, compKm - lotKm));
  return price * (1 - PER_YEAR) ** (compYear - lotYear) * (1 + (PER_10K_KM * apart) / 10_000);
}

/**
 * The usual mileage of a car for sale, by its age on a day: 10,000 km, and 14,000 km a year (measured on 4,000 cars for sale
 * in December 2026), up to 200,000 km: older cars that did more are seldom for sale.
 */
export const usualKm = (year: number, day: string) =>
  Math.round(Math.min(KM_TOP, 10_000 + 14_000 * Math.max(0, 1970 + Date.parse(day) / 31_557_600_000 - year)) / 1_000) * 1_000;

const originOf = (k: string): Origin => {
  const make = k.slice(0, k.indexOf('|'));
  return TOYOTA.has(make) ? 'toyota' : AMERICAN.has(make) ? 'us' : EUROPEAN.has(make) ? 'europe' : 'asia';
};
const fallOf = (k: string) => FALLS[originOf(k)];

/**
 * A price brought to another year and mileage for a forecast, at the rates its make's prices fall at. From KM_UNSURE on,
 * they hardly fall any more.
 */
export function bring(k: string, price: number, from: { year: number; km: number }, to: { year: number; km: number }): number {
  const fall = fallOf(k);
  return price * (1 - fall.year) ** (from.year - to.year) * (1 - fall.km) ** ((Math.min(to.km, KM_UNSURE) - Math.min(from.km, KM_UNSURE)) / 10_000);
}

/** The gap of an imported car, in whole hundredths, as its page says it: nothing is counted that the reader does not see. */
function gapAt({ from, widest, perYear, by }: ImportedGaps, origin: Origin, year: number): number {
  const gap = Math.max(0, widest - perYear * Math.max(0, from - year)) * by[origin];
  return Math.round(100 * Math.min(GAP_MOST, gap));
}

/** How much less than the same car made for the Gulf an imported one is asked for, by its key and its year, in hundredths. */
export const importedLess = (gaps: ImportedGaps | null, k: string, year: number): number =>
  gaps ? gapAt(gaps, originOf(k), year) : IMPORTED_LESS;

/**
 * How much less the imported cars are asked for, as the ads tell it. `held`: the measure before this one, which stays while it is
 * about as good (GAP_STEADY), and when too few ads are left to tell; null when there is neither.
 *
 * Each imported ad that stands beside enough ads of its model made for the Gulf tells its own gap: what it asks, over the middle
 * of what they ask, each brought to its year and mileage. The gap of all of them is the straight line over the ages that leaves the
 * smallest errors, and that of the makes of an origin, the share of that line that leaves the smallest ones on their own ads.
 *
 * Checked on 30 December 2026 on ads of models kept aside: with one gap for all ages, the imported cars of the last years were
 * valued too high, and those of more than ten years too low; with this one, neither.
 */
export function gapsOf({ exact }: Pick<ListingIndex, 'exact'>, now = new Date(), held: ImportedGaps | null = null): ImportedGaps | null {
  /** What these ads ask beside the same car made for the Gulf, by origin and year, as logarithms: twice as much and half as much err
   *  alike. */
  const byCar = new Map<string, { origin: Origin; year: number; asks: number[] }>();
  for (const [k, ads] of exact) {
    const sure = ads.filter((l) => isSure(l, now));
    const made = sure.filter((l) => l.specs !== 'imported');
    if (made.length < GAP_BESIDE) continue;
    for (const l of sure) {
      if (l.specs !== 'imported') continue;
      const beside = made.filter((g) => Math.abs(g.year - l.year) <= YEARS && Math.abs(g.km - l.km) <= GAP_KM).map((g) => bring(k, g.price, g, l));
      if (beside.length < GAP_BESIDE) continue;
      const origin = originOf(k);
      const car = byCar.get(`${origin} ${l.year}`) ?? { origin, year: l.year, asks: [] };
      car.asks.push(Math.log(l.price / quantile(beside.sort((a, b) => a - b), 0.5)));
      byCar.set(`${origin} ${l.year}`, car);
    }
  }
  const told = [...byCar.values()];
  const adsOf = (cars: typeof told) => cars.reduce((n, { asks }) => n + asks.length, 0);
  if (adsOf(told) < GAP_ADS) return held;
  /** How far these ads are, in all, from what a measure says of them. */
  const errors = (cars: typeof told, gaps: ImportedGaps) =>
    cars.reduce((all, { origin, year, asks }) => {
      const is = Math.log(1 - gapAt(gaps, origin, year) / 100);
      return asks.reduce((sum, ask) => sum + Math.abs(ask - is), all);
    }, 0);
  const best = (cars: typeof told, among: ImportedGaps[]) =>
    among.map((gaps) => ({ gaps, off: errors(cars, gaps) })).reduce((a, b) => (b.off < a.off ? b : a)).gaps;
  const alike: ImportedGaps['by'] = { toyota: 1, asia: 1, us: 1, europe: 1 };
  const from = now.getUTCFullYear();
  const lines = Array.from({ length: 81 }, (_, w) => Array.from({ length: 41 }, (__, y) => ({ from, widest: w / 200, perYear: y / 1_000, by: alike }))).flat();
  const line = best(told, lines);
  /** Beside the gap of all makes, that of an origin's: only its ads of an age that has a gap tell it. */
  const own = (origin: Origin) => {
    const cars = told.filter((c) => c.origin === origin && gapAt(line, origin, c.year) > 0);
    const share = best(cars, Array.from({ length: 33 }, (_, s) => ({ ...line, by: { ...alike, [origin]: 0.4 + s / 20 } }))).by[origin];
    return (share * adsOf(cars) + GAP_SHARED) / (adsOf(cars) + GAP_SHARED);
  };
  const measured = { ...line, by: { toyota: own('toyota'), asia: own('asia'), us: own('us'), europe: own('europe') } };
  return held && errors(told, held) <= errors(told, measured) * (1 + GAP_STEADY) ? held : measured;
}

/** What a car is asked for beside the same one made for the Gulf: as much, or less when it is imported. */
const besideGulf = (index: ListingIndex, k: string, car: { specs: ResaleListing['specs']; year: number }) =>
  car.specs === 'imported' ? 1 - importedLess(index.gaps, k, car.year) / 100 : 1;

/**
 * The average price of a lot's model, brought to its mileage and specs (`factor`); null when it is not known. That of its
 * own year, else of the closest years before and after, `apart` years at most, each brought to it: their middle when both
 * are known. A forecast (more than YEARS apart) brings prices at the rates of the make.
 *
 * Measured on 22 December 2026 on the 938 cars for sale whose model and year have one: half of them ask a price within 12 %
 * of it, three in four within 20 %, nine in ten within 30 % (one year apart: 13, 24 and 34 %), as close as the identical
 * cars themselves (10, 18 and 30 %). The cars whose auction ended reached the same share of it as of a value from identical
 * cars (0.64 and 0.63).
 */
function averageOf(
  index: ListingIndex,
  k: string,
  year: number,
  km: number,
  factor: number,
  apart = YEARS,
): (AverageUsed & { adjusted: number }) | null {
  const known = index.averages.get(k);
  if (!known) return null;
  let used: AveragePrice[] = [];
  for (let d = 0; d <= apart && !used.length; d += 1) used = (d ? [year - d, year + d] : [year]).flatMap((y) => known.get(y) ?? []);
  if (!used.length) return null;
  const at = usualKm(year, index.averagesDay);
  const far = apart > YEARS;
  const perYear = far ? fallOf(k).year : PER_YEAR;
  const price = used.reduce((sum, p) => sum + p.price * (1 - perYear) ** (p.year - year), 0) / used.length;
  return {
    price: Math.round(price),
    years: used.map((p) => p.year),
    km: at,
    cars: used.reduce((sum, p) => sum + p.cars, 0),
    day: index.averagesDay,
    adjusted: Math.round(
      (far ? bring(k, price, { year, km: at }, { year, km }) : adjust(price, year, year, at, km, AVERAGE_KM_APART)) * factor,
    ),
  };
}

const LEVELS: Confidence[] = ['high', 'medium', 'low'];
const lower = (c: Confidence): Confidence => LEVELS[Math.min(LEVELS.indexOf(c) + 1, LEVELS.length - 1)] ?? 'low';

/** A listing as a comparable of the lot, its price brought to it. `own`: the lot's own name (nameKey). */
const comparable = (l: SureListing, adjusted: number, own: string | null): Comparable => ({
  source: l.source,
  id: l.id,
  year: l.year,
  km: l.km,
  variant: l.variant,
  city: l.city,
  price: l.price,
  adjusted: Math.round(adjusted),
  url: l.url,
  ...(l.goneAt ? { gone: true as const } : {}),
  ...(soldOnSite(l) ? { sold: true as const } : {}),
  ...(nameKey(l.make, listingModel(l)) !== own ? { model: displayModel(listingModel(l)) } : {}),
  ...(republished(l) && l.posted ? { posted: l.posted.slice(0, 10) } : {}),
  ...(sighted(l) && l.seenAt ? { seen: l.seenAt.slice(0, 10) } : {}),
  ...(l.specs === 'imported' ? { imported: true as const } : {}),
});

/** The listings of some cars built at most `years` years apart from a lot, whose mileage can be believed. */
const near = (listings: ResaleListing[], year: number, years: number, now: Date) =>
  listings.filter((l): l is SureListing => isSure(l, now) && Math.abs(l.year - year) <= years);

/** A listing's price, as if its car were made for the Gulf. */
const gulf = (index: ListingIndex, k: string, l: SureListing) => l.price / besideGulf(index, k, l);
/** What a listing asks for its car today, as if it were made for the Gulf: a republished ad's price, less what the car lost since,
 *  and what it asks too much. */
const priceNow = (index: ListingIndex, k: string, l: SureListing, now: Date) =>
  gulf(index, k, l) * (republished(l) ? REPUBLISHED.price * (1 - fallOf(k).year) ** ((now.getTime() - Date.parse(l.posted ?? '')) / 31_557_600_000) : 1);

/** What a value rests on: the prices, cheapest first, and where they come from. */
interface Basis {
  prices: number[];
  comps: Comparable[];
  average: (AverageUsed & { adjusted: number }) | null;
  forecast?: ForecastUsed;
}

/** The identical cars, or for want of two, the average price of the model with the one there is; null when neither says. */
function identical(index: ListingIndex, k: string, own: string | null, year: number, km: number, factor: number, now: Date): Basis | null {
  const band = kmBand(km);
  const comps = near(index.exact.get(k) ?? [], year, YEARS, now)
    .filter((l) => kmBand(l.km) === band)
    .map((l) => comparable(l, adjust(gulf(index, k, l), l.year, year, l.km, km) * factor, own))
    .sort(
      (a, b) =>
        Math.abs(a.year - year) - Math.abs(b.year - year) ||
        Number(a.gone === true) - Number(b.gone === true) ||
        Math.abs(a.km - km) - Math.abs(b.km - km),
    );
  const average = comps.length < MIN_IDENTICAL ? averageOf(index, k, year, km, factor) : null;
  const prices = [...comps.map((c) => c.adjusted), ...(average ? [average.adjusted] : [])].sort((a, b) => a - b);
  const [lowest = 0] = prices;
  // Too few, or the one identical car asks twice the average of its model, or half of it: neither tells which is right.
  if (comps.length < MIN_IDENTICAL && (!average || (prices.at(-1) ?? 0) > lowest * APART_MAX)) return null;
  return { prices, comps, average };
}

/**
 * A forecast: the closest cars of the model for sale, in years and in mileage (a year and a half weighs as much as 50,000 km),
 * whatever their mileage band, republished ads included, further away (REPUBLISHED); with fewer than two for sale, the average
 * price of the model in the closest year it is known for; and when there is neither, the cars for sale of its series. Null
 * when there is nothing within CLOSEST_YEARS, or nothing but one or two ads that are all too far to tell (FEW), and for a car of
 * CLASSIC_YEARS or more.
 *
 * Measured on 22 December 2026 on the 3,700 cars for sale, their identical cars put aside: half of them ask a price within
 * 12 % of the middle of these, three in four within 22 %, nine in ten within 34 %, as close as an average price. Eight years
 * apart and more, half of them are 35 % off: such cars are not used. The cars whose auction ended reached the same share of
 * it as of a value from identical cars (0.60). Less PRUDENCE, one in eight only is worth 11 % less than the forecast, against
 * one in four for a value from identical cars.
 *
 * On 629 of these, of 52 models that have republished ads: with those ads alone, half are within 18 %, three in four within
 * 29 %, nine in ten within 42 %. Beside cars for sale that are all four years away or more, they bring the forecast from
 * within 17, 28 and 45 % to within 15, 27 and 41 %.
 */
function closest(index: ListingIndex, k: string, own: string | null, year: number, km: number | null, factor: number, now: Date): Basis | null {
  if (now.getUTCFullYear() - year >= CLASSIC_YEARS) return null;
  const to = { year, km: km ?? usualKm(year, now.toISOString()) };
  const far = (l: { source: ResaleSource; year: number; km: number }) =>
    Math.abs(l.year - year) / 1.5 + Math.abs(l.km - to.km) / 50_000 + (republished(l) ? REPUBLISHED.apart : 0);
  const pick = (listings: ResaleListing[]) =>
    near(listings, year, CLOSEST_YEARS, now)
      .sort((a, b) => far(a) - far(b))
      .slice(0, CLOSEST);
  let cars = pick([...(index.exact.get(k) ?? []), ...(index.republished.get(k) ?? [])]);
  const average = cars.filter((l) => !republished(l)).length < MIN_IDENTICAL ? averageOf(index, k, year, to.km, factor, CLOSEST_YEARS) : null;
  const ofSeries = !cars.length && !average;
  if (ofSeries) cars = pick((index.series.get(seriesOf(k) ?? '') ?? []).flatMap((x) => index.exact.get(x) ?? []));
  const isNear = (l: { year: number; km: number }) => Math.abs(l.year - year) <= FEW_YEARS && Math.abs(l.km - to.km) <= FEW_KM;
  if (!average && cars.length <= FEW && !cars.some(isNear)) return null;
  const comps = cars.map((l) => comparable(l, bring(k, priceNow(index, k, l, now), l, to) * factor, own));
  const old = cars.filter(republished).length;
  return {
    prices: [...comps.map((c) => c.adjusted), ...(average ? [average.adjusted] : [])].sort((a, b) => a - b),
    comps,
    average,
    forecast: {
      cut: km === null ? PRUDENCE_NO_KM : PRUDENCE,
      ...(km === null ? { km: to.km } : {}),
      ...(ofSeries ? { series: true as const } : {}),
      ...(old > 0 ? { old } : {}),
    },
  };
}

/** A model as the sites of the UAE name it: by the ads found under the car's key when they are of another name, and without
 *  the words that only name a version ("Palisade SEL"). */
function soldAs(index: ListingIndex, k: string, make: string, model: string): string {
  const ad = nameKey(make, model) === k ? undefined : (index.exact.get(k) ?? index.republished.get(k))?.[0];
  const words = (ad ? displayModel(ad.model) : model).trim().split(/\s+/);
  const all = nameKey(make, words.join(' '));
  const n = words.findIndex((_, i) => nameKey(make, words.slice(0, i + 1).join(' ')) === all);
  return words.slice(0, n + 1).join(' ');
}

const empty = (none: NoValue): ResaleValue => ({ value: null, low: null, high: null, count: 0, conf: null, none, notes: [], comps: [] });

/** No value where there was one, a forecast that proved wrong. More ads would serve the car as much as before. */
export const takenBack = (r: ResaleValue): ResaleValue => ({ ...empty('not_enough'), ...(r.wants ? { wants: r.wants } : {}) });

/**
 * A lot's value once its buyers had their say, `offer` being the highest bid on it: a forecast they bid beyond the whole range of
 * is taken back. They see the car, and it is better than those the forecast rests on: bids stand at about half of a value, and
 * hardly ever reach it. A value from identical cars, or from the average price of its model, stays: the same car can be bought
 * for it elsewhere.
 */
export const outbid = (r: ResaleValue, offer: number | null): ResaleValue =>
  r.forecast && r.high !== null && offer !== null && offer > r.high ? { ...takenBack(r), outbid: true } : r;

export function resaleValue(lot: LotToValue, index: ListingIndex, now = new Date()): ResaleValue {
  const k = carKey(lot.make, lot.model, lot.year);
  // A wreck says so even when the site leaves out its make or year.
  if (notComparable(lot)) return empty('not_comparable');
  if (!k || lot.year === null) return empty('unknown_car');
  // The auction house says its meter is wrong: its mileage is not known either.
  const wrong = lot.flags.includes('wrong_odometer');
  // 47 km on a car of 2019: at the usual mileage, a car that is almost new would be worth half its price.
  if (lot.km !== null && lot.km > 0 && hardlyDriven(lot.km, lot.year, now) && !wrong) return empty('odd_km');
  const km = believable(lot.km, lot.year, now) && !wrong ? lot.km : null;

  const factor = besideGulf(index, k, { specs: lot.specs, year: lot.year });
  const own = nameKey(lot.make, lot.model);
  const basis = (km !== null && identical(index, k, own, lot.year, km, factor, now)) || closest(index, k, own, lot.year, km, factor, now);
  const wants = soldAs(index, k, lot.make!, lot.model!);
  if (!basis) return { ...empty('not_enough'), wants };
  const { prices, comps, average, forecast } = basis;
  const n = comps.length;
  const [lowest = 0] = prices;
  const highest = prices.at(-1) ?? 0;

  // Of two prices too far apart to tell which is right, a forecast takes the lower one.
  const toLower = !!forecast && prices.length === 2 && highest > lowest * APART_MAX;
  const middle = toLower ? lowest : quantile(prices, 0.5);
  const value = round500(middle * (1 - (forecast?.cut ?? 0)));
  let low = round500(n >= 4 ? quantile(prices, 0.25) : lowest);
  let high = round500(n >= 4 ? quantile(prices, 0.75) : highest);
  if (forecast) {
    // Around the price itself: what is taken off beyond PRUDENCE is what an unknown mileage costs.
    const centre = 1 - forecast.cut + PRUDENCE;
    low = round500(middle * (centre - CLOSEST_SPREAD));
    high = round500(middle * (centre + CLOSEST_SPREAD));
  } else if (average) {
    low = round500(Math.min(lowest, middle * (1 - AVERAGE_SPREAD)));
    high = round500(Math.max(highest, middle * (1 + AVERAGE_SPREAD)));
  }
  // Worth less than the steps values are given in.
  if (value <= 0) return { ...empty('not_enough'), wants };

  const notes: ValueNote[] = [];
  let conf: Confidence = forecast ? 'low' : n >= 6 ? 'high' : n >= 3 ? 'medium' : 'low';
  if (forecast) notes.push('closest');
  else if (average) notes.push('average');
  else if (n < 3) notes.push('few');
  if (km === null) notes.push('no_km');
  else if (km >= KM_UNSURE) {
    notes.push('high_km');
    conf = 'low';
  }
  if (lot.specs === 'imported') {
    notes.push('imported');
    conf = lower(conf);
  }
  const lost = (['totalled', 'wreck'] as const).find((f) => lot.flags.includes(f));
  if (lost) {
    notes.push(lost);
    conf = 'low';
  } else if (lot.flags.some((f) => f === 'accident' || f === 'insurance_cancelled')) {
    notes.push('condition');
    conf = lower(conf);
  }
  // What the inspection found that no price covers: the value and the repairs are then too uncertain for a firm advice.
  if (lot.risks?.includes('flood')) {
    notes.push('flood');
    conf = 'low';
  }
  if (lot.risks?.includes('no_start')) {
    notes.push('no_start');
    conf = 'low';
  }
  // Two identical cars would take the place of a forecast or of an average price. Without a mileage none is identical, and
  // only a car built within a year would bring the forecast closer.
  const waits = (forecast || average) && (km !== null || !comps.some((c) => Math.abs(c.year - lot.year!) <= YEARS));
  return {
    value, low, high, count: n, conf, none: null, notes, comps,
    ...(average ? { average } : {}),
    ...(forecast ? { forecast: { ...forecast, ...(toLower ? { lower: true as const } : {}) } } : {}),
    less: importedLess(index.gaps, k, lot.year),
    ...(waits ? { wants } : {}),
  };
}
