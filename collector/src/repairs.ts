// What a car needs repaired before it sells at the price of the cars it is compared with, and what that costs in the
// UAE. It reads the inspection report of the lot (report.ts), remark by remark, and prices each repair from a table of
// published UAE prices (repair-prices.ts), by class of car.
//
// Each remark of the inspector becomes one of these:
//   fix    something to repair: a cracked bumper, expired tyres, leaking shocks. Counted at the middle of its price range.
//   check  something not checked or whose cause is unknown: an engine that did not start, an air conditioning not tried.
//          A diagnosis is counted; the repair only in the high end of the range, as the worst case.
//   wear   normal wear for a used car (a worn gear knob, rusty brake discs): shown, not counted.
//   past   an old repair (repainted, refitted): shown, not counted.
// The repairs then make two groups. Those the car needs to pass the technical inspection of the Emirates, without which its
// buyer cannot register it, are counted in its costs. The others (OTHERS: paint, dents, air conditioning, seats…) are priced
// all the same, and told apart.
// Signs that no repair price covers are risks: a flood, an engine that does not start lower the confidence of the analysis; a
// bent or cracked chassis, the first reason to fail that inspection, is something to look at before bidding.
import type { Report, ReportItem } from './report.ts';
import { PRICES } from './repair-prices.ts';
import type { CarClass, RepairOp } from './repair-prices.ts';

export type { CarClass, RepairOp } from './repair-prices.ts';

/**
 * The repairs a car can pass the technical inspection of the Emirates without (RTA, Tasjeel…). That inspection looks at the
 * lights, wipers, axles, wheels, tyres, suspension, chassis, bodywork, belts, horn and emissions (the RTA's own list); it is
 * known to fail cars for tyres over five years old, weak brakes, play in the steering, leaks, a crack in the driver's view, a
 * part of the body that is loose or has sharp edges. No source names faded paint, a dent, a torn seat or an air conditioning
 * that does not cool. An engine or a gearbox at fault is counted: the car has to drive there, and through its lanes.
 */
export const OTHERS: ReadonlySet<RepairOp> = new Set<RepairOp>([
  'faded_paint', 'panel_paint', 'bumper', 'windshield_chip', 'gearbox_service', 'ac', 'ac_recharge', 'seat', 'headliner', 'window',
]);

export type RepairKind = 'fix' | 'check';
/** unpriced: a damage no published price covers (a bent chassis), said by a risk too. */
export type NotedWhy = 'wear' | 'past' | 'unpriced';
export type RepairRisk = 'flood' | 'no_start' | 'no_engine' | 'chassis';

export interface RepairLine {
  op: RepairOp;
  kind: RepairKind;
  /** Units repaired: tyres, pairs of shocks, panels. A range when the report does not say how many. */
  qty: [number, number];
  /** AED for this car, all units. A check's low is 0: the repair may not be needed. */
  low: number;
  high: number;
  /** What is counted: the middle of the range for a fix, nothing for a check (its diagnosis is a line of its own). */
  cost: number;
  /** The report's items it comes from, with the inspector's words as written. Empty for the diagnosis. */
  said: Said[];
  /** Not needed to pass the technical inspection (OTHERS): not counted in the car's costs. */
  other?: true;
}

export interface Said {
  code: string;
  item: string;
  words: string;
}

export interface NotedLine extends Said {
  why: NotedWhy;
}

export interface Repairs {
  /**
   * 'report': from the lot's inspection report. 'typical': no report; the middle of inspected cars of the same class and
   * age. 'damage': no report; from the damage its auction house declares ("Front End"), priced as such damage usually is.
   */
  basis: 'report' | 'typical' | 'damage';
  class: CarClass;
  inspectedAt: string | null;
  /** AED: what is counted in the costs, the repairs the technical inspection asks for; then their range. */
  cost: number;
  low: number;
  high: number;
  /** The other repairs, not counted: what they come to, and their range. Absent when there are none. */
  other?: { cost: number; low: number; high: number };
  /** One by one, those counted first. */
  lines: RepairLine[];
  noted: NotedLine[];
  risks: RepairRisk[];
  /** With basis 'typical': the number of inspected cars the figures come from. */
  of?: number;
  /** With basis 'typical': what those cars needed most often, the most frequent first; those counted, then the others. */
  usual?: UsualRepair[];
  /**
   * With basis 'damage', a car sold as a total loss: more is counted than the damage its house declares, which only tells what
   * shows. 'half': half of what the car is worth (totalLoss). 'least': all the damage declared, which comes to more than
   * that, or whose car has no known value.
   */
  totalled?: 'half' | 'least';
}

/** A repair inspected cars of a class and age often need. */
export interface UsualRepair {
  op: RepairOp;
  /** The part of those cars that needed it, 0 to 1. */
  share: number;
  /** AED: what it comes to on them, the middle one. */
  cost: number;
  /** One of those not counted (OTHERS). */
  other?: true;
}

// ---------------------------------------------------------------- the class of a car

const PREMIUM =
  /^(mercedes|mercedes-?benz|bmw|audi|lexus|range rover|land rover|porsche|jaguar|bentley|rolls[ -]?royce|ferrari|lamborghini|maserati|aston martin|mclaren|cadillac|lincoln|infiniti|volvo|tesla|genesis|alfa romeo|mini|hummer|maybach)$/i;
/** Large four-wheel drives and pick-ups: big tyres, heavy parts. */
const LARGE =
  /^(land cruiser|land cruiser pickup|prado|sequoia|tundra|hilux|fortuner|fj ?cruiser|4 ?runner|patrol|patrol pickup|armada|titan|navara|pickup|pick up|2400|pathfinder|pajero|l ?200|montero|tahoe|suburban|silverado|yukon|sierra|escalade|expedition|f-?150|f-?250|ranger|raptor|ram|durango|wrangler|grand cherokee|gladiator|d-?max|mu-?x|h2|h3|colorado|canyon|everest|tacoma)$/i;
/** Small cars: small tyres, cheap parts. */
const SMALL =
  /^(sunny|corolla|yaris|tiida|micra|versa|sentra|kicks|juke|lancer|attrage|mirage|asx|pajero mini|civic|city|jazz|fit|hr-?v|elantra|accent|i10|i20|i30|creta|venue|kona|veloster|cerato|rio|picanto|pegas|soul|seltos|stonic|cruze|aveo|sonic|spark|trax|focus|fiesta|figo|ecosport|ciaz|swift|dzire|baleno|celerio|ertiga|alto|vitara|jimny|sirion|terios|rush|mazda ?2|mazda ?3|2|3|cx-?3|polo|golf|jetta|duster|symbol|logan|sandero|captur|megane|301|208|2008|zs|mg ?3|mg ?5|5|gt|tiggo|arrizo|emgrand|coolray|qashqai|tivoli|note|almera|corolla cross|raize|vios|wigo|avanza|sail|spin|beat|cr-?z|aygo|clio|ibiza|leon|fabia|octavia|rapid|i40)$/i;

/**
 * The class a car's repair prices are read in: A small cars, B mid-size saloons and SUVs (and vans), C large four-wheel
 * drives and pick-ups, D premium makes.
 */
export function classOf(car: { make: string | null; model: string | null; body: string | null }): CarClass {
  const make = (car.make ?? '').trim();
  const model = (car.model ?? '').trim().replace(/\s+/g, ' ');
  if (PREMIUM.test(make)) return 'D';
  if (LARGE.test(model) || /pick-?up/i.test(car.body ?? '')) return 'C';
  if (SMALL.test(model) || /hatchback/i.test(car.body ?? '')) return 'A';
  return 'B';
}

// ---------------------------------------------------------------- the remarks

interface Found {
  op: RepairOp;
  kind: RepairKind;
  qty: [number, number];
}
type Rule = (r: string, ctx: Ctx) => { found: Found[]; noted?: NotedWhy; risks?: RepairRisk[] };

interface Ctx {
  /** The year of the inspection, to tell a tyre's age. */
  year: number | null;
}

const has = (r: string, re: RegExp) => re.test(r);
const NOT_CHECKED = /\bNOT\s+CHE\w*|\bNOT\s+TEST\w*/;
const PAST = /\bRE-?PAINT\w*|\bRE-?PAIRED\b|\bRE-?FITTED\b|\bREPLACED\b|\bCHANGED\b|\bRE-?WELDED\b|\bREWEDLED\b/;
const CRACK = /\bCRACK\w*/;
const DAMAGED = /\bDAMAGE\w*|\bBROKEN\b|\bTORN\b|\bHOLE\b/;
const MISSING = /\bMISS\w*/;
const NOT_WORKING = /\bNOT\s+WORK\w*|\bNOT\s+FUNCTION\w*|\bDEAD\b/;
const LEAK = /\bLEAK\w*|\bOIL\s+WET\b|\bSIGN\s+OF\s+OIL\b/;
const BOTH = /\bBOTH\b|\bALL\b/;
const ONE_SIDE = /\b(LEFT|RIGHT)\b/;
const FLOOD = /\bFLOOD\w*|\bOF\s+LOODED\b/;
const ELECTRIC = /\bEL\w*TRIC\w*\s+(ISSUE|PROBLEM|FAULT)\b/;

/** One unit, or two when the remark says both sides (or names neither, for parts replaced in pairs). */
const sides = (r: string, pairs: boolean): [number, number] => {
  if (BOTH.test(r)) return [2, 2];
  if (ONE_SIDE.test(r)) return [1, 1];
  return pairs ? [2, 2] : [1, 1];
};
const one: [number, number] = [1, 1];
const fix = (op: RepairOp, qty: [number, number] = one): Found => ({ op, kind: 'fix', qty });
const check = (op: RepairOp, qty: [number, number] = one): Found => ({ op, kind: 'check', qty });

/**
 * Tyres: replaced when made five years or more before the inspection, or cracked, expired, worn or damaged; two per axle
 * unless one side is named. The dry cracks of a younger tyre are age.
 */
const tyres: Rule = (r, { year }) => {
  const made = [...r.matchAll(/\b(19[89]\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
  const old = year === null ? [] : made.filter((y) => year - y >= TYRE_LIFE_YEARS);
  const dry = has(r, /\bDRY\s+CRACK\w*/);
  const bad =
    (has(r, CRACK) && !dry) || has(r, DAMAGED) || has(r, MISSING) || has(r, /\bEXPIR\w*|\bWORN\b|\bBALD\b|\bPUNCTURE\w*|\bFLAT\b|\bBULGE\w*/);
  if (!old.length && !bad) return dry ? { found: [], noted: 'wear' } : { found: [] };
  // "LEFT SIDE 2019 & RIGHT SIDE 2023": a year for each side, and only the old one replaced.
  if (made.length >= 2 && has(r, /\bLEFT\b/) && has(r, /\bRIGHT\b/))
    return { found: [fix('tyre', bad ? [Math.max(1, old.length), 2] : [old.length, old.length])] };
  return { found: [fix('tyre', sides(r, true))] };
};
/** The UAE standard for tyres: five years from the date of manufacture (repair-prices.ts, `tyre`). */
export const TYRE_LIFE_YEARS = 5;

const rims: Rule = (r) => {
  if (has(r, /\bBEND\w*|\bBENT\b|\bCRACK\w*|\bBROKEN\b/)) return { found: [fix('rim', [1, 2])] };
  if (has(r, /\bDENTS?\b/) && !has(r, /\bMINOR\b/)) return { found: [fix('rim', [1, 2])] };
  if (has(r, /\bDENT|\bSCRATCH|\bRUST|\bCOVER\s+MISS|\bHUB/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const paint: Rule = (r) => {
  const found: Found[] = [];
  if (has(r, /\bFADED?\b|\bFADING\b/)) found.push(fix('faded_paint'));
  if (has(r, /\bRUST\w*/)) found.push(fix('panel_paint', [1, 2]));
  // "MINOR DENTS", and as Tasjeel words it, "MINOR BODY DENTS".
  else if (has(r, /\bDENTS?\b/) && !has(r, /\bMINOR\s+(BODY\s+)?DENTS?\b/)) found.push(fix('panel_paint', [1, 2]));
  if (found.length) return { found };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (has(r, /\bSCRATCH|\bMINOR\s+(BODY\s+)?DENT|\bSTICKER/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

/** Small parts on a bumper or a panel: a missing tow hook cover, badge or handle is not a bumper or a panel to repair. */
const TRIM =
  /\bC?HOOK\b|\bLOGO\b|\bEMBLEM\b|\bBADGE\b|\bWASHER\b|\bREFLECTOR\b|\bGRILL\w*|\bFOG\b|\bSENSOR\w*|\bMOU?LDING\b|\bHANDLE\b|\bLEVER\b|\bSPOILER\b|\bLOCK\b|\bHINGE\w*|\bSTRIP\b|\bCHROME\b/;
/** A remark without the clauses about small parts. */
const withoutTrim = (r: string) =>
  r
    .split(/[,.;&]/)
    .filter((c) => !TRIM.test(c))
    .join(',');
/** A body panel (fender, door, bonnet, trunk): a dent to repair and paint, or an old repair. */
const panel: Rule = (r) => {
  const p = withoutTrim(r);
  if (has(p, /\bDENTS?\b|\bBEND\w*/) && !has(p, /\bMINOR\b/)) return { found: [fix('panel_paint', sides(p, false))] };
  if (has(p, /\bRUST\w*/)) return { found: [fix('panel_paint')] };
  if (has(p, DAMAGED)) return { found: [fix('panel_paint', sides(p, false))] };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (has(r, /\bNOT\s+OPEN\w*/)) return { found: [], noted: 'wear' };
  if (has(r, /\bSCRATCH|\bMISALIGN|\bMINOR|\bFADED|\bLOOSE|\bSHOCK|\bNOT\s+(WORK|CLOS)|\bMISSING\b/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

/** "Portion" and its typing errors: part of the bumper. */
const PORTION = /\bPORT(I?O?N|IO)\b/;

/**
 * A bumper: a damaged portion is repaired and painted; a missing or badly damaged bumper is replaced, painted and fitted;
 * a misaligned one is refitted.
 */
const bumper: Rule = (r) => {
  const n: [number, number] = has(r, /\bFRONT\b/) && has(r, /\bREAR\b/) ? [2, 2] : one;
  const b = withoutTrim(r);
  if ((has(b, MISSING) || has(b, /\bBADLY\b|\bHEAVILY\b|\bBROKEN\b|\bTORN\b/)) && !has(b, PORTION)) return { found: [fix('bumper_new', n)] };
  if (has(b, CRACK) || has(b, DAMAGED) || has(b, MISSING)) return { found: [fix('bumper', n)] };
  if (has(b, /\bMIS-?AL?IGN\w*|\bLOOSE\b/)) return { found: [fix('bumper_refit', n)] };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (b.length < r.length || has(r, /\bSCRATCH|\bDENT|\bFADED/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const windshield: Rule = (r) => {
  if (has(r, /\bSPOT\b|\bCHIP\w*/)) return { found: [fix('windshield_chip')] };
  if (has(r, CRACK) || has(r, DAMAGED)) return { found: [fix('windshield')] };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (has(r, MISSING)) return { found: [], noted: 'wear' };
  return { found: [] };
};

/** A light's bracket or clip, not the light itself: a small repair, shown, not counted. */
const FIXING = /\bBRACKET\w*|\bCLIPS?\b|\bTABS?\b|\bHOLDER\w*|\bMOUNT\w*|\bLOOSE\b/;

const headlights: Rule = (r) => {
  const found: Found[] = [];
  const unit = has(r, CRACK) || has(r, /\bBROKEN\b|\bMISSING\b/) || (has(r, DAMAGED) && !has(r, FIXING));
  if (unit) found.push(fix('headlight', sides(r, false)));
  else if (has(r, /\bFADED?\b|\bYELLOW\w*|\bFOGG\w*|\bHAZ\w*/)) found.push(fix('headlight_restore'));
  if (found.length) return { found };
  if (has(r, DAMAGED) || has(r, FIXING)) return { found: [], noted: 'wear' };
  return { found };
};

const taillights: Rule = (r) => {
  if (has(r, CRACK) || has(r, /\bBROKEN\b|\bMISSING\b/) || (has(r, DAMAGED) && !has(r, FIXING))) return { found: [fix('taillight', sides(r, false))] };
  if (has(r, /\bFADED|\bMISALIGN|\bNOT\s+WORK/) || has(r, DAMAGED) || has(r, FIXING)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const warningLight: Rule = (r) => (has(r, /\bON\b|\bSHOW\w*|\bWARNING/) ? { found: [check('warning')] } : { found: [] });

const engine: Rule = (r) => {
  if (has(r, /^\W*(ENGINE\s+)?MISSING\b|\bNO\s+ENGINE\b|\bENGINE\s+MISSING\b|\bMAJOR\s+PARTS\s+MISSING\b/)) return { found: [], risks: ['no_engine'] };
  const found: Found[] = [];
  const risks: RepairRisk[] = [];
  if (has(r, /\bNOT\s+START\w*|\bNO\s+START\w*|\bNOT\s+RUNNING\b|\bNOT\s+CRANK\w*/)) {
    found.push(check('engine'));
    risks.push('no_start');
  } else if (has(r, /\bNOIS\w*|\bKNOCK\w*|\bSOUND\b/)) found.push(check('engine'));
  if (has(r, /\bSHAK\w*|\bMISFIR\w*|\bVIBRAT\w*|\bROUGH\b/)) found.push(fix('ignition'));
  if (has(r, LEAK)) found.push(fix('oil_leak'));
  if (found.length || risks.length) return { found, risks };
  if (has(r, PAST) || has(r, /\bRUST/)) return { found: [], noted: has(r, PAST) ? 'past' : 'wear' };
  return { found: [] };
};

const engineOther: Rule = (r) => {
  if (has(r, /\bALTERNATOR\b/) && has(r, /\bNOT\s+CHARG\w*|\bNOT\s+WORK\w*/)) return { found: [fix('alternator')] };
  if (has(r, /\bBURN\w*|\bUNSAFE\b|\bACCELERATOR\b.*\bNOT\b/) || has(r, ELECTRIC)) return { found: [check('electrical')] };
  if (has(r, /\bTANK\b/) && has(r, /\bEMP?TY\b/)) return { found: [check('cooling')] };
  if (has(r, MISSING) || has(r, DAMAGED) || has(r, /\bMODIFIED\b|\bLOOSE\b/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const mounts: Rule = (r) =>
  has(r, /\bCRACK\w*|\bCUT\b|\bBROKEN\b|\bDAMAGE\w*|\bTORN\b|\bWORN/) ? { found: [fix('engine_mount', has(r, /\bUPPER\b|\bLOWER\b/) ? one : [1, 2])] } : { found: [] };

const smoke: Rule = (r) => {
  if (has(r, /\bWHITE\b/)) return { found: [check('head_gasket')] };
  if (has(r, /\bBLACK\b|\bBLUE\b/)) return { found: [check('engine')] };
  return { found: [] };
};

const coolant: Rule = (r) => {
  if (has(r, /\bOIL\b.*\bWATER\b|\bWATER\b.*\bOIL\b|\bMIX\w*/)) return { found: [fix('head_gasket')] };
  if (has(r, /\bEMP?TY\b|\bLOW\b|\bLEAK\w*/)) return { found: [check('cooling')] };
  if (has(r, MISSING) || has(r, DAMAGED) || has(r, /\bLOOSE\b|\bWIRE\b/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const gearbox: Rule = (r) => {
  const found: Found[] = [];
  // A minor jerk is often the oil; a jerk, a slip or a gearbox that does not shift needs a repair, or another gearbox.
  if (has(r, /\bSLIP\w*|\bNOT\s+SHIFT\w*|\bNOT\s+WORK\w*|\bDELAY\w*/) || (has(r, /\bJERK\w*/) && !has(r, /\bMINOR\s+JERK\w*/))) found.push(fix('gearbox'));
  else if (has(r, /\bMINOR\s+JERK\w*/)) found.push(fix('gearbox_service'));
  else if (has(r, NOT_CHECKED)) found.push(check('gearbox'));
  if (has(r, LEAK)) found.push(fix('gearbox_leak'));
  if (found.length) return { found };
  if (has(r, PAST) || has(r, /\bRUST/)) return { found: [], noted: has(r, PAST) ? 'past' : 'wear' };
  return { found: [] };
};

const ac: Rule = (r) => {
  if (has(r, /\bNOT\s+COOL\w*|\bNO\s+COOL\w*|\bNOT\s+WORK\w*|\bNOT\s+BLOW\w*|\bHOT\s+AIR\b/)) return { found: [fix('ac')] };
  if (has(r, /\bLOW\s+COOL\w*|\bWEAK\b/)) return { found: [fix('ac_recharge')] };
  if (has(r, NOT_CHECKED)) return { found: [check('ac')] };
  if (has(r, DAMAGED) || has(r, MISSING)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const shocks: Rule = (r) => {
  const pairs: [number, number] = has(r, /\bFRONT\b/) && has(r, /\bREAR\b/) ? [2, 2] : has(r, /\bALL\b/) ? [2, 2] : one;
  if (has(r, LEAK) || has(r, /\bWEAK\b|\bLEVEL\s+(VERY\s+)?LOW\b|\bDAMAGE\w*|\bBROKEN\b/)) return { found: [fix('shocks', pairs)] };
  if (has(r, /\bMODIFIED\b/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

/**
 * A rubber part: torn or cut, it is replaced; dry cracks on its surface are age. Garages price bushes and links by the
 * pair of an axle (two pairs when front and rear are named), joints, tie rod ends and boots one by one (two when the
 * remark says both sides).
 */
const rubber =
  (op: RepairOp, by: 'pair' | 'side'): Rule =>
  (r) => {
    const qty: [number, number] = by === 'pair' ? (has(r, /\bFRONT\b/) && has(r, /\bREAR\b/) ? [2, 2] : one) : sides(r, false);
    if (has(r, /\bCUT\b|\bTORN\b|\bBROKEN\b|\bDAMAGE\w*|\bGREASE\b|\bLEAK\w*|\bWORN\s+OUT\b|\bMISSING\b/)) return { found: [fix(op, qty)] };
    if (has(r, /\bCRACK\w*/) && !has(r, /\bDRY\s+CRACK\w*/)) return { found: [fix(op, qty)] };
    if (has(r, /\bDRY\s+CRACK\w*/)) return { found: [], noted: 'wear' };
    if (has(r, PAST)) return { found: [], noted: 'past' };
    return { found: [] };
  };

const steeringBox: Rule = (r) => (has(r, LEAK) || has(r, /\bHARD\b|\bNOIS\w*|\bPLAY\b/) ? { found: [fix('steering_rack')] } : { found: [] });

const brakePedal: Rule = (r) => {
  if (has(r, /\bNOT\s+WORK\w*|\bGONE\b|\bNO\s+BRAKE\w*|\bABS\b/)) return { found: [check('brakes')] };
  if (has(r, /\bSPONG\w*|\bSOFT\b|\bWEAK\b|\bLOW\b/)) return { found: [fix('brake_fluid')] };
  return { found: [] };
};

/** A caliper that leaks, is damaged or stuck is replaced, one per side named. */
const caliper: Rule = (r) => (has(r, LEAK) || has(r, DAMAGED) || has(r, /\bSTUCK\b|\bJAM\w*/) ? { found: [fix('caliper', sides(r, false))] } : { found: [] });

const discs: Rule = (r) => (has(r, /\bRUST\w*/) ? { found: [], noted: 'wear' } : { found: [] });

const battery: Rule = (r) => (has(r, MISSING) || has(r, /\bWEAK\b|\bDEAD\b|\bLOW\b|\bNOT\s+WORK\w*|\bDAMAGE\w*/) ? { found: [fix('battery')] } : { found: [] });

const exhaust: Rule = (r) => {
  if (has(r, LEAK) || has(r, /\bHOLE\b|\bDAMAGE\w*|\bBROKEN\b|\bMISSING\b/)) return { found: [fix('exhaust')] };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (has(r, /\bDENT|\bRUST|\bMODIFIED/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const seats: Rule = (r) => {
  if (has(r, /\bCUT\b|\bTORN\b|\bDAMAGE\w*|\bBROKEN\b|\bCRACK\w*/)) return { found: [fix('seat')] };
  if (has(r, /\bWORN|\bDIRTY|\bLOOSE|\bCOVER/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const ceiling: Rule = (r) => {
  if (has(r, /\bLOOSE\b|\bSAG\w*|\bHANG\w*/) && !has(r, /\bHANDLE\b/)) return { found: [fix('headliner')] };
  if (has(r, /\bWORN|\bDAMAGE|\bMISSING|\bCUT|\bDIRTY|\bMODIFIED/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const windows: Rule = (r) => {
  const n = (r.match(/\b(FRONT|REAR)\b/g) ?? []).length;
  if (has(r, /\bGLASS\b.*\bNOT\s+WORK\w*|\bNOT\s+WORK\w*.*\bGLASS\b|\bWINDOW\b.*\bNOT\s+WORK\w*|\bNOT\s+(UP|DOWN|OPEN)\b/))
    return { found: [fix('window', BOTH.test(r) ? [2, 2] : [1, Math.max(1, n)])] };
  if (has(r, NOT_WORKING) || has(r, DAMAGED) || has(r, MISSING) || has(r, /\bSTUCK\b|\bLOOSE\b/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

const doorHandles: Rule = (r) => (has(r, DAMAGED) || has(r, /\bMISSING\b|\bNOT\s+OPEN\w*/) ? { found: [], noted: 'wear' } : { found: [] });

const fuelTank: Rule = (r) => {
  if (has(r, LEAK) || has(r, /\bFUEL\s+WET\b/)) return { found: [fix('fuel_tank')] };
  if (has(r, /\bDENT|\bMISSING|\bMISALIGN|\bBEND|\bNOT\s+CLOSE/)) return { found: [], noted: 'wear' };
  return { found: [] };
};

/** What hangs on the chassis (a bracket, the radiator's support, a skirt) is not the chassis. */
const ON_CHASSIS = /\bBRACKET\w*|\bSUPPORT\w*|\bSKIRT\w*/;
/** A chassis bent, cracked, or holed by rust; not one repaired, dented or rusty on its surface. */
const UNSOUND = /\bBEN[DT]\b|\bKINK\w*|\bCRACK\w*|\bHOLES?\b|\bBROKEN\b|\bDETACHED\b|\bDAMAGE\w*|\bWEAK\b/;
/**
 * The chassis. What is wrong with it has no published price, and is the first reason for a car to fail the technical
 * inspection: a risk, said as such. The rest is history.
 */
const chassis: Rule = (r, ctx) => {
  const own = r
    .split(/[,.;&/]/)
    .filter((c) => !ON_CHASSIS.test(c))
    .join(',')
    .replace(/\b(SLIGHT(LY)?|MINOR)\s+BEN[DT]\b/g, '');
  return UNSOUND.test(own) ? { found: [], noted: 'unpriced', risks: ['chassis'] } : history(r, ctx);
};

/** Items whose remarks are history or wear only: accidents repaired, floor, interior trim. */
const history: Rule = (r) => {
  if (!r || /^\W*(OK|GOOD|NORMAL|VISUAL\s+OK)\W*$/.test(r)) return { found: [] };
  if (has(r, ELECTRIC)) return { found: [check('electrical')] };
  if (has(r, PAST)) return { found: [], noted: 'past' };
  if (has(r, /\bDENT|\bRUST|\bWORN|\bLOOSE|\bFADED|\bCRACK|\bDAMAGE|\bMISSING|\bMISALIGN|\bBEND|\bKINK|\bDIRTY|\bMUDDY|\bCUT\b|\bHOLE\b|\bNOT\s+(WORK|CLOS)|\bDISCONNECT|\bMODIFIED|\bEXTRA\b/))
    return { found: [], noted: 'wear' };
  return { found: [] };
};

const interiorOther: Rule = (r) => ({ ...history(r, { year: null }), ...(FLOOD.test(r) ? { risks: ['flood' as const] } : {}) });

/** The parts a remark in free text may name, and the rule of each. */
const PARTS: [RegExp, Rule][] = [
  [/\bSEATS?\b/, (r, c) => seats(r, c)],
  [/\bWIND\s*SHIELD\b|\bWINDSCREEN\b/, (r, c) => windshield(r, c)],
  [/\bBUMPERS?\b/, (r, c) => bumper(r, c)],
  [/\bHEAD\s*(LIGHT|LAMP)S?\b/, (r, c) => headlights(r, c)],
  [/\bTAIL\s*(LIGHT|LAMP)S?\b/, (r, c) => taillights(r, c)],
  [/\bTYRES?\b|\bTIRES?\b/, (r, c) => tyres(r, c)],
  [/\bA\/?C\b|\bAIR\s+CONDITION\w*/, (r, c) => ac(r, c)],
  [/\bBATTERY\b/, (r, c) => battery(r, c)],
  [/\bEXHAUST\b|\bSILENCER\b|\bMUFFLER\b/, (r, c) => exhaust(r, c)],
  [/\bSHOCK\s*ABSORBERS?\b/, (r, c) => shocks(r, c)],
  [/\bCHASSIS\b(?!\s+(NO\b|NUM))/, (r, c) => chassis(r, c)],
];

/**
 * Remarks in free text (Tasjeel's "Others"): each sentence goes to the rule of every part it names ("THE FRONT LEFT SEAT
 * IS DAMAGED": a seat); a sentence that names none is read as history.
 */
const freeText: Rule = (r, ctx) => {
  const found: Found[] = [];
  const risks: RepairRisk[] = [];
  let noted: NotedWhy | undefined;
  for (const sentence of r.split(/[.;]\s*/).filter((x) => x.trim())) {
    const rules = PARTS.filter(([re]) => re.test(sentence)).map(([, rule]) => rule);
    for (const rule of rules.length ? rules : [history]) {
      const out = rule(sentence, ctx);
      found.push(...out.found);
      risks.push(...(out.risks ?? []));
      if (!out.found.length && out.noted) noted = out.noted === 'unpriced' ? out.noted : (noted ?? out.noted);
    }
  }
  return { found, ...(found.length ? {} : noted ? { noted } : {}), ...(risks.length ? { risks } : {}) };
};

/** The rule of each item of the report, by its name. Items not listed here are shown when they say something, not counted. */
const RULES: [RegExp, Rule][] = [
  [/^(front|rear|spare)\s+tyre|^tyres?$|^tires?$/i, tyres],
  [/^rims?/i, rims],
  [/^paint$/i, paint],
  [/^bumper/i, bumper],
  [/^(fenders?|doors?|bonnet|hood|trunk|tail\s*gate|roof|quarter\s+panels?)$/i, panel],
  [/^wind\s*shield|^windscreen|^glass(es)?$/i, windshield],
  [/^head\s*lights?/i, headlights],
  [/^tail\s*lights?/i, taillights],
  [/^warning\s+lights?/i, warningLight],
  [/^engine\s+visual|^engine$/i, engine],
  [/^mount/i, mounts],
  [/^smoke/i, smoke],
  [/^coolant|^radiator/i, coolant],
  [/^gear\s*box\s+visual|^gear\s*box$|^transmission$/i, gearbox],
  [/^ac\b|^a\/c\b|^air\s+condition/i, ac],
  [/^shock\s+absorbers?/i, shocks],
  [/^arms?$|^control\s+arms?/i, rubber('arm_bushes', 'pair')],
  [/^ball\s+joints?/i, rubber('ball_joint', 'side')],
  [/^stabili[sz]er/i, rubber('link_rods', 'pair')],
  [/^tie\s+rod/i, rubber('tie_rod_ends', 'side')],
  [/^steering\s+boot/i, rubber('rack_boots', 'side')],
  [/^axle/i, rubber('cv_boot', 'side')],
  [/^steering\s+(box|rack|oil)|^power\s+steering/i, steeringBox],
  [/^brake\s+pedal/i, brakePedal],
  [/^disc|^brake\s+disc/i, discs],
  [/^cal+[ie]\w*|^brake\s+cal/i, caliper],
  [/^battery/i, battery],
  [/^seat/i, seats],
  [/^roof\s+ceiling|^headliner|^roof\s+lining/i, ceiling],
  [/^power\s+window/i, windows],
  [/^door\s+handle/i, doorHandles],
  [/^fuel\s+tank/i, fuelTank],
  [/^exhaust/i, exhaust],
  [/^chassis|sub\s*frame/i, chassis],
];

/** Items of a section: "Other" says something else in each section. */
const SECTION_RULES: [RegExp, RegExp, Rule][] = [
  [/^engine/i, /^other$/i, engineOther],
  [/^exhaust/i, /^other$|^exhaust$|^muffler$/i, exhaust],
  [/^interior/i, /^other$/i, interiorOther],
  [/^suspension/i, /^other$/i, (r, c) => (has(r, /\bLEVEL\s+(VERY\s+)?LOW\b/) ? shocks(r, c) : rubber('arm_bushes', 'pair')(r, c))],
  // Tasjeel's reports (Al Wataneya): the inspector's own words, under "Remarks".
  [/^remarks$/i, /^others?$/i, freeText],
];

/** The road test is never done at the yard: it says nothing of the car. */
const SKIP = /^road\s+test$|^vehicle\s+colou?r$|^odometer|^chassis\s+number/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The repairs and the rest a report says, before prices. */
export function readFindings(report: Report): { found: (Found & { at: ReportItem })[]; noted: NotedLine[]; risks: RepairRisk[] } {
  const year = report.inspectedAt ? Number(report.inspectedAt.slice(0, 4)) : null;
  const found: (Found & { at: ReportItem })[] = [];
  const noted: NotedLine[] = [];
  const risks = new Set<RepairRisk>();
  for (const at of report.items) {
    const item = clean(at.item);
    if (SKIP.test(item)) continue;
    const words = clean(at.remark);
    const r = words.toUpperCase();
    if (FLOOD.test(r)) risks.add('flood');
    const rule = SECTION_RULES.find(([s, i]) => s.test(at.section ?? '') && i.test(item))?.[2] ?? RULES.find(([re]) => re.test(item))?.[1] ?? history;
    const out = rule(r, { year });
    for (const f of out.found) found.push({ ...f, at });
    for (const k of out.risks ?? []) risks.add(k);
    if (!out.found.length && out.noted) noted.push({ why: out.noted, code: at.code, item, words });
  }
  return { found, noted, risks: [...risks] };
}

const round50 = (n: number) => Math.round(n / 50) * 50;
/** The item of the report that sums up the whole body's paint. */
const WHOLE_BODY = /^paint$/i;
/** Repairs whose units add up when two items call for them: the front and rear tyres, two body panels, two bumpers. */
const ADDS_UP: ReadonlySet<RepairOp> = new Set(['tyre', 'panel_paint', 'bumper', 'bumper_new', 'bumper_refit', 'rim']);

/** A repair several items or words of a car call for, with all of them. */
type Merged = Found & { said: Said[] };

/** What some repairs come to: what is counted, and the range. */
const sumOf = (lines: RepairLine[]) => {
  const sum = (k: 'cost' | 'low' | 'high') => lines.reduce((s, l) => s + l[k], 0);
  return { cost: sum('cost'), low: sum('low'), high: sum('high') };
};

/**
 * The repairs of a car priced for its class, those the technical inspection asks for first, and what each group comes to.
 */
function addedUp(merged: Merged[], cls: CarClass): Pick<Repairs, 'cost' | 'low' | 'high' | 'other' | 'lines'> {
  const fixed = new Set(merged.filter((f) => f.kind === 'fix').map((f) => f.op));
  const lines = merged
    // A check already covered by a fix of the same part is not a worst case of its own.
    .filter((f) => f.kind === 'fix' || !fixed.has(f.op))
    .map((f): RepairLine => {
      const p = PRICES[f.op];
      const [lo, hi] = p[cls];
      const unsure = f.kind === 'check';
      return {
        op: f.op,
        kind: f.kind,
        qty: f.qty,
        low: unsure ? 0 : round50(lo * f.qty[0]),
        high: round50((unsure ? (p.worst?.[cls] ?? hi) : hi) * f.qty[1]),
        cost: unsure ? 0 : round50((lo * f.qty[0] + hi * f.qty[1]) / 2),
        said: f.said,
        ...(OTHERS.has(f.op) ? { other: true as const } : {}),
      };
    });
  // Anything to check means a garage has to look first: one diagnosis, counted as soon as one of the checks is.
  const checks = lines.filter((l) => l.kind === 'check');
  if (checks.length) {
    const [lo, hi] = PRICES.diagnosis[cls];
    const other = checks.every((l) => l.other);
    lines.push({ op: 'diagnosis', kind: 'fix', qty: one, low: lo, high: hi, cost: round50((lo + hi) / 2), said: [], ...(other ? { other } : {}) });
  }
  lines.sort(
    (a, b) =>
      Number(!!a.other) - Number(!!b.other) || Number(a.kind === 'check') - Number(b.kind === 'check') || b.cost - a.cost || b.high - a.high,
  );
  const others = lines.filter((l) => l.other);
  return { ...sumOf(lines.filter((l) => !l.other)), ...(others.length ? { other: sumOf(others) } : {}), lines };
}

/** The repairs of a car from its report, priced for its class. */
export function repairsOf(report: Report, car: { make: string | null; model: string | null; body: string | null }): Repairs {
  const cls = classOf(car);
  const { found, noted, risks } = readFindings(report);
  // One line per repair. Front and rear tyres, panels and bumpers of two items add up; any other repair seen on two items
  // (an oil leak) is counted once. The Paint item speaks of the whole body, the fenders, doors and bonnet of their own:
  // the same dents, so the larger of the two counts, not both.
  type Seen = Merged & { whole: [number, number]; parts: [number, number] };
  const byOp = new Map<string, Seen>();
  const none: [number, number] = [0, 0];
  for (const f of found) {
    const k = `${f.op}:${f.kind}`;
    const said = { code: f.at.code, item: clean(f.at.item), words: clean(f.at.remark) };
    const seen: Seen = byOp.get(k) ?? { op: f.op, kind: f.kind, qty: none, said: [], whole: none, parts: none };
    const add = (q: [number, number]): [number, number] =>
      ADDS_UP.has(f.op) ? [q[0] + f.qty[0], q[1] + f.qty[1]] : [Math.max(q[0], f.qty[0]), Math.max(q[1], f.qty[1])];
    if (WHOLE_BODY.test(said.item)) seen.whole = add(seen.whole);
    else seen.parts = add(seen.parts);
    seen.qty = [Math.max(seen.whole[0], seen.parts[0]), Math.max(seen.whole[1], seen.parts[1])];
    if (!seen.said.some((x) => x.code === said.code)) seen.said.push(said);
    byOp.set(k, seen);
  }
  return { basis: 'report', class: cls, inspectedAt: report.inspectedAt, ...addedUp([...byOp.values()], cls), noted, risks };
}

// ---------------------------------------------------------------- lots without a report

/** An inspected car: its class, its age at the inspection, what its repairs come to, those counted and the others, and each
 *  of them. */
export interface RepairSample {
  cls: CarClass;
  age: number | null;
  cost: number;
  other?: number;
  fixes?: { op: RepairOp; cost: number }[];
}

/** Age bands, in years: up to 4, 5 to 9, 10 to 14, 15 and more. */
const AGE_BANDS = [5, 10, 15];
/** Fewer inspected cars than this in a class and age band: the class alone, then all cars. */
export const TYPICAL_MIN = 12;

const bandOf = (age: number | null) => (age === null ? null : AGE_BANDS.filter((b) => age >= b).length);

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const a = sorted[Math.floor(pos)] ?? 0;
  const b = sorted[Math.ceil(pos)] ?? a;
  return a + (b - a) * (pos - Math.floor(pos));
}

/** The middle of some amounts, rounded, and their middle half. */
function middleOf(amounts: number[]): { cost: number; low: number; high: number } {
  const sorted = [...amounts].sort((a, b) => a - b);
  const at = (q: number) => round50(quantile(sorted, q));
  return { cost: at(0.5), low: at(0.25), high: at(0.75) };
}

/** A repair is told as usual when at least this part of those cars needed it; at most this many of those counted, and of the
 *  others, those that weigh the most. */
const USUAL_SHARE = 0.25;
const USUAL_MOST = 4;
const USUAL_OTHERS = 3;

/** What the cars of a group needed most often, those counted then the others: in each, by how much a repair weighs in what
 *  they cost, then the most frequent first. */
function usualOf(group: RepairSample[]): UsualRepair[] {
  const costs = new Map<RepairOp, number[]>();
  for (const s of group) {
    for (const { op, cost } of s.fixes ?? []) {
      const list = costs.get(op);
      if (list) list.push(cost);
      else costs.set(op, [cost]);
    }
  }
  const often = [...costs]
    .map(([op, list]): UsualRepair => ({
      op,
      share: Math.round((list.length / group.length) * 100) / 100,
      cost: middleOf(list).cost,
      ...(OTHERS.has(op) ? { other: true as const } : {}),
    }))
    .filter((u) => u.share >= USUAL_SHARE);
  const most = (of: UsualRepair[], n: number) =>
    of
      .sort((a, b) => b.share * b.cost - a.share * a.cost)
      .slice(0, n)
      .sort((a, b) => b.share - a.share || b.cost - a.cost);
  return [...most(often.filter((u) => !u.other), USUAL_MOST), ...most(often.filter((u) => u.other), USUAL_OTHERS)];
}

export type TypicalRepairs = (cls: CarClass, age: number | null) => (Pick<Repairs, 'cost' | 'low' | 'high' | 'other'> & { of: number; usual: UsualRepair[] }) | null;

/**
 * What cars like a lot without a report need, from the inspected ones: the median of their repairs, its middle half as the
 * range, and the repairs they needed most often. The same class and age band when there are enough of them, else the same
 * class, else every inspected car.
 */
export function typicalRepairs(samples: RepairSample[]): TypicalRepairs {
  const groups = new Map<string, RepairSample[]>();
  const add = (k: string, s: RepairSample) => {
    const g = groups.get(k);
    if (g) g.push(s);
    else groups.set(k, [s]);
  };
  for (const s of samples) {
    add('all', s);
    add(s.cls, s);
    const band = bandOf(s.age);
    if (band !== null) add(`${s.cls}:${band}`, s);
  }
  // Each group's figures, worked out once: many lots share them.
  const known = new Map<RepairSample[], NonNullable<ReturnType<TypicalRepairs>>>();
  return (cls, age) => {
    const band = bandOf(age);
    const g = [band !== null ? groups.get(`${cls}:${band}`) : undefined, groups.get(cls), groups.get('all')].find((x) => x && x.length >= TYPICAL_MIN);
    if (!g) return null;
    let t = known.get(g);
    if (!t) {
      const other = middleOf(g.map((s) => s.other ?? 0));
      t = { ...middleOf(g.map((s) => s.cost)), ...(other.high > 0 ? { other } : {}), of: g.length, usual: usualOf(g) };
      known.set(g, t);
    }
    return t;
  };
}

/** The repairs of a lot without a report: those of inspected cars like it, said as such. */
export function typicalOf(typical: TypicalRepairs, car: { make: string | null; model: string | null; body: string | null; year: number | null }, year: number): Repairs | null {
  const cls = classOf(car);
  const t = typical(cls, car.year === null ? null : year - car.year);
  if (!t) return null;
  const { usual, ...figures } = t;
  return { basis: 'typical', class: cls, inspectedAt: null, ...figures, lines: [], noted: [], risks: [], ...(usual.length ? { usual } : {}) };
}

// ---------------------------------------------------------------- cars with declared damage, without a report (Marhaba)

/** Damage said repaired already, whatever its place ("REPAIRED IN UAE", "FRONT REPAIRED"): nothing left to count. */
export const REPAIRED = /^(?!.*\b(?:not|to\s+be)\b).*\brepaired\b/i;

/**
 * The damage a house declares, worded as the US auctions word it ("Front End", "Minor Dent/Scratches"), and what such
 * damage usually takes: the parts at that end of the car, as a range of units since its extent is not known. Damage no
 * price covers (a fire, a frame, a rollover, damage all over, a VIN altered or missing) is heavy: the car is then not
 * compared with running cars.
 */
const DAMAGE: { re: RegExp; found?: Found[]; risks?: RepairRisk[]; noted?: NotedWhy; heavy?: true; place?: true }[] = [
  { re: /\bnormal\s+w[ea]+re?\b|\bwear\b/i, noted: 'wear' },
  { re: REPAIRED, noted: 'past' },
  { re: /\bburn|\bfire\b/i, heavy: true },
  { re: /\bbio-?hazard|\bchemical/i, heavy: true },
  { re: /\bstripped\b/i, heavy: true },
  { re: /\bvin\b/i, heavy: true },
  { re: /\bframe\b/i, heavy: true },
  { re: /\broll-?\s?over/i, heavy: true },
  { re: /\ball\s+over\b/i, heavy: true },
  { re: /\bwater|\bflood/i, found: [check('electrical')], risks: ['flood'] },
  // Both sides: two panels at least.
  { re: /\b(left|right)\b.*\b(left|right)\b.*\bsides?\b|\bboth\s+sides\b/i, found: [fix('panel_paint', [2, 4])] },
  // A place on the car. One phrase can name two ("FRONT & REAR"): each counts.
  { re: /\bfront/i, found: [fix('bumper_new'), fix('panel_paint', [1, 2]), fix('headlight', [0, 2]), check('cooling')], place: true },
  { re: /\brear\b|\bback\b/i, found: [fix('bumper_new'), fix('panel_paint', [1, 2]), fix('taillight', [0, 2])], place: true },
  { re: /\bside\b|\bdoors?\b/i, found: [fix('panel_paint', [1, 3])], place: true },
  { re: /\broof\b|\btop\b/i, found: [fix('panel_paint', [1, 2]), check('windshield')], place: true },
  { re: /\bhail\b/i, found: [fix('panel_paint', [3, 6])] },
  { re: /\bminor\b|\bdents?\b|\bscratch/i, found: [fix('panel_paint', [1, 2])] },
  { re: /\bunder\s*(carriage|body)/i, found: [check('exhaust'), check('fuel_tank'), check('arm_bushes')] },
  { re: /\btransmission|\bgear\s*box/i, found: [check('gearbox')] },
  { re: /\bmechanical|\bengine/i, found: [check('engine'), check('gearbox')] },
  { re: /\belectric/i, found: [check('electrical')] },
  { re: /\bsuspension/i, found: [check('shocks'), check('arm_bushes')] },
  { re: /\bvandal/i, found: [fix('panel_paint', [1, 2]), check('window')] },
  { re: /\btheft|\bstolen|\brecovered/i, found: [check('ignition')] },
  { re: /\brepair|\bhistory/i, noted: 'past' },
];

/** The state a house declares ("RUN & DRIVE", "NO START"): an engine that does not start is a risk, as in a report. */
const STATE: { re: RegExp; found: Found[]; risks: RepairRisk[] }[] = [
  { re: /\bno\s+start|\bnot\s+start|\bdoes\s*n[o']?t\s+start|\bnon[-\s]?run|\bnot\s+running/i, found: [check('engine')], risks: ['no_start'] },
];

/** Damage that hit the body: the car had an accident. */
export const COLLISION = /\bfront|\brear\b|\bback\b|\bside\b|\bdoors?\b|\broof\b|\btop\b|\ball\s+over\b|\broll-?\s?over|\bunder\s*(carriage|body)|\bframe\b/i;

/**
 * The repairs of a car without a report, from the damage and the state its house declares, priced for its class; and the
 * damage no price covers (`heavy`). Declared damage that no rule knows is left out of the figures: the site shows it as
 * declared all the same. `usual`: damage not declared, but that most cars like it have, counted and said as such.
 */
export function damageRepairs(
  damage: string[],
  state: string[],
  car: { make: string | null; model: string | null; body: string | null },
  usual: string[] = [],
): { repairs: Repairs; heavy: string[]; unknown: string[] } {
  const cls = classOf(car);
  const heavy: string[] = [];
  const unknown: string[] = [];
  const noted: NotedLine[] = [];
  const risks = new Set<RepairRisk>();
  const byOp = new Map<string, Merged>();
  const add = (f: Found, said: Said) => {
    const k = `${f.op}:${f.kind}`;
    const seen = byOp.get(k);
    if (!seen) {
      byOp.set(k, { ...f, said: [said] });
      return;
    }
    seen.qty = ADDS_UP.has(f.op) ? [seen.qty[0] + f.qty[0], seen.qty[1] + f.qty[1]] : [Math.max(seen.qty[0], f.qty[0]), Math.max(seen.qty[1], f.qty[1])];
    if (!seen.said.some((x) => x.words === said.words)) seen.said.push(said);
  };
  const all = [
    ...damage.map((words) => ({ code: 'damage', item: 'Declared damage', words })),
    ...usual.map((words) => ({ code: 'usual', item: 'Not declared, but usual', words })),
  ];
  for (const said of all) {
    const d = said.words;
    const first = DAMAGE.find((r) => r.re.test(d));
    if (!first) {
      unknown.push(d);
      continue;
    }
    // The first rule that knows the words; when they name a place, the other places they name too.
    const rules = first.place ? DAMAGE.filter((r) => r.place && r.re.test(d)) : [first];
    for (const rule of rules) {
      if (rule.heavy) heavy.push(d);
      if (rule.noted) noted.push({ ...said, why: rule.noted });
      for (const f of rule.found ?? []) add(f, said);
      for (const r of rule.risks ?? []) risks.add(r);
    }
  }
  for (const t of state) {
    const rule = STATE.find((r) => r.re.test(t));
    if (!rule) continue;
    const said = { code: 'state', item: 'Declared state', words: t };
    for (const f of rule.found) add(f, said);
    for (const r of rule.risks) risks.add(r);
  }
  return {
    repairs: { basis: 'damage', class: cls, inspectedAt: null, ...addedUp([...byOp.values()], cls), noted, risks: [...risks] },
    heavy,
    unknown,
  };
}

/** In the Emirates, a car whose repairs come to more than this share of its value is a total loss: its insurer pays its value
 *  rather than the repairs, and sells it (the Central Bank's motor insurance policy). */
export const TOTAL_LOSS = 0.5;

/**
 * The repairs of a car sold as a total loss, `value` being what it is worth once repaired: half of it, which its insurer
 * found it to need at least, or all that its declared damage takes when that is more. An insurer counts at the prices of
 * dealers, and a workshop asks less; but the car then sells for less than one that was never hit, and that is not counted
 * apart. Null when neither says anything.
 */
export function totalLoss(declared: Repairs, value: number | null): Repairs | null {
  const { other, ...counted } = declared;
  const half = value === null ? 0 : round50(value * TOTAL_LOSS);
  const all = { cost: counted.cost + (other?.cost ?? 0), low: counted.low + (other?.low ?? 0), high: counted.high + (other?.high ?? 0) };
  if (half > all.cost) return { ...counted, cost: half, low: half, high: Math.max(half, all.high), totalled: 'half' };
  return all.cost > 0 ? { ...counted, ...all, totalled: 'least' } : null;
}
