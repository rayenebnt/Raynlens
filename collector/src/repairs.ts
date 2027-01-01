// What a car needs repaired before it sells at the price of the cars it is compared with, and what that costs in the UAE.
//
// Four things tell it:
//   its inspection report, when there is one, read remark by remark (repair-rules.ts);
//   else the damage its auction house declares ("Front End"), with the parts such a hit usually takes;
//   its photos, once looked at (sight.ts): where the car was hit, how hard, and the parts it shows damaged. They tell better than a
//   word does what a hit took, and add to a report the serious damage it leaves out;
//   then what inspected cars of its age needed (tyres, bushes, leaks…), which no declared damage says and no photo shows;
//   and in every case the key, when its house sells it without one.
//
// Each repair is counted at what it usually costs for the class of the car (repair-prices.ts), times the units it takes:
//   fix    something to repair: a cracked lamp, expired tyres, leaking shocks. Counted whole.
//   check  something nobody could try, or a sign that has several causes: a gearbox not tried, white smoke. Counted for the part
//          of such cars that need the repair, and said as such; the whole of it only in the high end of the range.
// Normal wear (a worn gear knob, rusty brake discs) and old repairs (repainted, refitted) are shown, not counted.
//
// The repairs then make two groups. Those the car needs to pass the technical inspection of the Emirates, without which its
// buyer cannot register it, are counted in its costs. The others (OTHERS: paint, dents, air conditioning, seats…) are priced
// all the same, and told apart. The two together are the whole repair of the car.
// Signs of something else are risks: a flood, an engine that does not start or is gone, a bent or cracked chassis.
import { familyOf, HEAVY_SEEN, type RepairFamily } from '../../prototype/src/lib/repair-ops.ts';
import type { Report } from './report.ts';
import { PRICES } from './repair-prices.ts';
import type { CarClass, RepairOp } from './repair-prices.ts';
import { check, fix, readFindings } from './repair-rules.ts';
import type { Findings, Found, NotedLine, NotedWhy, RepairKind, RepairRisk } from './repair-rules.ts';
import { ruleOf, shownBy, shows, showsAll, showsBody, toldBy } from './sight.ts';
import type { Force, Part, Place, Shown, Sight } from './sight.ts';

export type { CarClass, RepairOp } from './repair-prices.ts';
export { TYRE_LIFE_YEARS } from './repair-rules.ts';
export type { NotedLine, NotedWhy, RepairKind, RepairRisk } from './repair-rules.ts';

/**
 * The repairs a car can pass the technical inspection of the Emirates without (RTA, Tasjeel…). That inspection looks at the
 * lights, wipers, axles, wheels, tyres, suspension, chassis, bodywork, belts, horn and emissions (the RTA's own list); it is
 * known to fail cars for tyres over five years old, weak brakes, play in the steering, leaks, a crack in the driver's view, a
 * part of the body that is loose or has sharp edges. No source names faded paint, a dent, a torn seat or an air conditioning
 * that does not cool. An engine or a gearbox at fault is counted: the car has to drive there, and through its lanes.
 */
export const OTHERS: ReadonlySet<RepairOp> = new Set<RepairOp>([
  'faded_paint', 'full_paint', 'panel_paint', 'bumper', 'struts', 'rim_paint', 'windshield_chip', 'spare_wheel', 'gearbox_service',
  'ac', 'ac_recharge', 'condenser', 'window', 'sunroof', 'audio', 'parking_sensor', 'seat', 'headliner', 'dashboard', 'door_panel',
  'steering_wheel', 'gear_knob', 'sun_visor', 'trim', 'interior_clean', 'mats',
]);

export interface RepairLine {
  op: RepairOp;
  kind: RepairKind;
  /** Units repaired: tyres, pairs of shocks, panels. A range when nothing says how many. */
  qty: [number, number];
  /** AED for this car, all units. A repair that is not sure has a low of 0. */
  low: number;
  high: number;
  /** What is counted: the usual price of the units expected. */
  cost: number;
  /**
   * How likely the repair is, 0 to 1, when it is not sure (a part nobody could try, one a hit takes one time in two), and what
   * it comes to when it is needed: `cost` is that share of `full`.
   */
  odds?: number;
  full?: number;
  /** The report's items it comes from, with the inspector's words as written. Empty for what goes with other repairs: the
   *  garage's own look, the alignment of the wheels. */
  said: Said[];
  /** Not needed to pass the technical inspection (OTHERS): not counted in the car's costs. */
  other?: true;
}

export interface Said {
  code: string;
  item: string;
  words: string;
  /** Of what its photos show (code 'photo'): the part, or the hit as "front:hard", for a reader of another language. */
  see?: string;
}

/** What some repairs come to. */
interface Sum {
  cost: number;
  low: number;
  high: number;
}

export interface Repairs {
  /**
   * 'report': from the lot's inspection report. 'typical': no report; what inspected cars of the same age need on average, at the
   * prices of its class. 'damage': no report; the damage its auction house declares ("Front End"), priced as such damage
   * usually is, and what cars of its age usually need besides. In all three, a key when its house sells it without one.
   */
  basis: 'report' | 'typical' | 'damage';
  class: CarClass;
  inspectedAt: string | null;
  /** AED: what is counted in the costs, the repairs the technical inspection asks for; then their range. */
  cost: number;
  low: number;
  high: number;
  /** The other repairs, not counted: what they come to, and their range. Absent when there are none. */
  other?: Sum;
  /**
   * Its house declares where the car was hit, not how hard, and a light hit is counted: what would be were it a hard one, AED. Absent
   * when nothing is left unsaid: no hit declared, or one counted as a hard one already (a car that does not start, a total loss).
   */
  ifHard?: number;
  /** Its photos were looked at, and show its body. */
  seen?: Shown;
  /** One by one, those counted first. Without a report, those known of this very car: its declared damage, its missing key. */
  lines: RepairLine[];
  noted: NotedLine[];
  risks: RepairRisk[];
  /**
   * The house declares the damage of its cars, but this one's is not known yet: only its card was read. 'house': what is counted is
   * what the cars of the house whose damage is known need on average, `of` and `usual` being theirs (houseRepairs). 'age': too few of
   * them are known, and what is usual at its age is counted alone.
   */
  unread?: 'house' | 'age';
  /** Without a report: the number of inspected cars the figures, or the usual part of them, come from. */
  of?: number;
  /** Without a report: what those cars needed most often, the most frequent first; those counted, then the others. */
  usual?: UsualRepair[];
  /** The parts of the car all the rarer repairs are of, which `usual` leaves out: those that weigh the most first. */
  rarer?: { counted: RepairFamily[]; others: RepairFamily[] };
  /** Without a report, when something is known of this very car (`lines`): what that comes to, and what the usual needs of
   *  inspected cars add; counted, and the others. */
  parts?: { own: { cost: number; other: number }; usual: { cost: number; other: number } };
  /**
   * A car sold as a total loss, or hit all over: more is counted than the damage its house declares, which only tells what
   * shows. 'half': half of what the car is worth (totalLoss). 'least': all it is known to need, which comes to more than that,
   * or whose car has no known value.
   */
  totalled?: 'half' | 'least';
}

/** A repair inspected cars of an age often need. */
export interface UsualRepair {
  op: RepairOp;
  /** The part of those cars that needed it, 0 to 1. */
  share: number;
  /** AED: what it comes to, at the prices of the car's class. */
  cost: number;
  /** One of those not counted (OTHERS). */
  other?: true;
}

interface Car {
  make: string | null;
  model: string | null;
  body: string | null;
}

// ---------------------------------------------------------------- the class of a car

const LUXURY =
  /^(range rover|land rover|porsche|bentley|rolls[ -]?royce|ferrari|lamborghini|maserati|aston martin|mclaren|maybach|mercedes[- ](?:maybach|amg)|bugatti|lotus|lucid|rivian)$/i;
const GERMAN = /^(mercedes|mercedes[- ]?benz|bmw|audi|jaguar|mini|volvo|tesla|alfa romeo|polestar|smart|saab|ds)$/i;
const PREMIUM = /^(lexus|infiniti|genesis|cadillac|lincoln|acura|hummer)$/i;
const WESTERN = /^(ford|chevrolet|dodge|jeep|gmc|chrysler|ram|buick|pontiac|mercury|volkswagen|vw|peugeot|renault|skoda|seat|cupra|opel|fiat|abarth|citro[eë]n)$/i;
/**
 * The cars of other makes whose parts cost what a luxury make's do: the sports versions of the premium European makes (BMW M, AMG, Audi
 * RS) and their largest models, then a few supercars. A garage of Dubai asks AED 8,000 to 11,000 for the front bumper of an M4, before it
 * is painted and fitted, and 2,200 to 3,500 for an ordinary BMW's. What only dresses a car as one ("M Sport", a C 200 "AMG", "S line")
 * changes nothing.
 */
const BEST: readonly (readonly [make: RegExp, model: RegExp])[] = [
  [/^bmw$/i, /^(?:(?:m ?[1-8]|xm|x7|i[78]|[78][ -]?series)\b|x[3-6] ?m\b(?! ?(?:sport|pack))|m?[78][2-6]\d(?!\d))/i],
  // An AMG has two figures after its class: "C 63 S", "G63", "AMG GLE 53".
  [/^mercedes/i, /(?:^|\s)[a-z]{1,3}[ -]?(?:3[256]|4[35]|5[35]|6[35])(?!\d)|\bamg ?gt\b|^gt\b|\bmaybach\b/i],
  [/^mercedes/i, /^s[ -]?(?:class\b|[2-6]\d\d(?!\d))|^g[ -]?(?:class\b|wagon\b|\d{3}(?!\d))|^(?:gls|sls?|slr|cl|eqs)(?![a-z])/i],
  [/^audi$/i, /^(?:rs ?q?\d|r ?8\b|[as] ?8 ?l?\b)|\brs\b|e-?tron ?gt/i],
  [/^nissan$/i, /^gt-?r\b/i],
  [/^chevrolet$/i, /^corvette\b/i],
  [/^dodge$/i, /^viper\b/i],
  [/^(?:honda|acura)$/i, /^nsx\b/i],
  [/^lexus$/i, /^lfa\b/i],
];
/** Large four-wheel drives and pick-ups: big tyres, heavy parts. Their version may follow their name: "Wrangler Unlimited", "Yukon XL". */
const LARGE =
  /^(?:land cruiser|prado|sequoia|tundra|hilux|fortuner|fj ?cruiser|4 ?runner|patrol|armada|titan|navara|pick ?up|2400|pathfinder|pajero(?! (?:mini|io))|l ?200|montero|tahoe|suburban|silverado|yukon|sierra|escalade|(?:grand )?wagoneer|expedition|excursion|bronco(?! sport)|f[- ]?[1-4]50|ranger|raptor|ram|[1-3]500|durango|wrangler|grand cherokee|gladiator|d-?max|mu-?x|h2|h3|colorado|canyon|everest|tacoma)\b/i;
/** Small cars: small tyres, cheap parts. */
const SMALL =
  /^(sunny|corolla|yaris|tiida|micra|versa|sentra|kicks|juke|lancer|attrage|mirage|asx|pajero mini|civic|city|jazz|fit|hr-?v|elantra|accent|i10|i20|i30|creta|venue|kona|veloster|cerato|rio|picanto|pegas|soul|seltos|stonic|cruze|aveo|sonic|spark|trax|focus|fiesta|figo|ecosport|ciaz|swift|dzire|baleno|celerio|ertiga|alto|vitara|jimny|sirion|terios|rush|mazda ?2|mazda ?3|2|3|cx-?3|polo|golf|jetta|duster|symbol|logan|sandero|captur|megane|301|208|2008|zs|mg ?3|mg ?5|5|gt|tiggo|arrizo|emgrand|coolray|qashqai|tivoli|note|almera|corolla cross|raize|vios|wigo|avanza|sail|spin|beat|cr-?z|aygo|clio|ibiza|leon|fabia|octavia|rapid|i40)$/i;

/**
 * The class a car's repair prices are read in (repair-prices.ts): L luxury makes, and the sports versions and largest models of other
 * makes (BEST), G German and other European premium makes, D Japanese, Korean and American premium makes, C large four-wheel drives and
 * pick-ups, A small cars, E the other American and
 * European makes, B every other one (mid-size saloons, SUVs and vans).
 */
export function classOf(car: Car): CarClass {
  const make = (car.make ?? '').trim();
  const model = (car.model ?? '').trim().replace(/\s+/g, ' ');
  if (LUXURY.test(make) || BEST.some(([of, its]) => of.test(make) && its.test(model))) return 'L';
  if (GERMAN.test(make)) return 'G';
  if (PREMIUM.test(make)) return 'D';
  if (LARGE.test(model) || /pick-?up/i.test(car.body ?? '')) return 'C';
  if (SMALL.test(model) || /hatchback/i.test(car.body ?? '')) return 'A';
  return WESTERN.test(make) ? 'E' : 'B';
}

// ---------------------------------------------------------------- the price of what a car needs

/** What was not tried at the inspection, and the part of the cars it was tried on that needed the repair, 0 to 1. */
export type Untried = Partial<Record<RepairOp, number>>;
/** That part, as long as too few cars were tried to tell it. */
const UNTRIED = 0.25;
const UNTRIED_MIN = 30;

/** The part of the inspected cars whose gearbox and air conditioning were tried, and needed work. */
export function untriedOf(reports: Findings[]): Untried {
  const shares: Untried = {};
  for (const op of ['gearbox', 'ac'] as const) {
    const tried = reports.filter((f) => f.tried.includes(op));
    if (tried.length >= UNTRIED_MIN) shares[op] = Math.round((tried.filter((f) => f.found.some((x) => x.op === op)).length / tried.length) * 100) / 100;
  }
  return shares;
}

/** A repair several items or words of a car call for, with all of them. */
type Need = Found & { said: Said[] };

/** The key of a car its house sells without one. */
const NO_KEY: Need = { ...fix('key'), said: [{ code: 'keys', item: 'Keys', words: 'No Keys' }] };

const none: [number, number] = [0, 0];
/** What is said to call for a repair, added to what does already (`by`, by repair and kind). A second hit takes other parts; what is one
 *  job for the car (its frame, its alignment) is done once. */
function addTo(by: Map<string, Need>, f: Found, said: Said): void {
  const k = `${f.op}:${f.kind}`;
  const was = by.get(k);
  const units = f.units ?? 1;
  if (!was) {
    by.set(k, { ...f, ...(f.kind === 'check' ? { odds: f.odds ?? UNTRIED } : {}), said: [said] });
    return;
  }
  if (f.kind === 'fix') {
    const had = was.units ?? 1;
    const job = PRICES[f.op].unit === 'job';
    was.units = job ? 1 - (1 - had) * (1 - units) : had + units;
    was.qty = job ? [Math.max(was.qty[0], f.qty[0]), Math.max(was.qty[1], f.qty[1])] : [Math.max(was.qty[0] + f.qty[0], was.units >= 1 ? 1 : 0), was.qty[1] + f.qty[1]];
  } else was.odds = Math.max(was.odds ?? 0, f.odds ?? 0);
  if (!was.said.some((x) => x.words === said.words)) was.said.push(said);
}
/** Units that are sure, and all of them: the rest may not be needed. */
const isSure = (n: Found) => n.kind === 'fix' && n.qty[0] > 0;
/** The units to count: those expected, times how likely the repair is. */
const expected = (n: Found) => (n.units ?? (n.qty[0] + n.qty[1]) / 2) * (n.kind === 'check' ? (n.odds ?? UNTRIED) : 1);

/** Repairs whose units add up when two items call for them: the front and rear tyres, two body panels, two lamps, small parts. */
const ADDS_UP: ReadonlySet<RepairOp> = new Set<RepairOp>(['tyre', 'panel_paint', 'bulb', 'small_light', 'trim']);
/** A repair, and those it takes care of by itself. */
const COVERS: Partial<Record<RepairOp, readonly RepairOp[]>> = {
  engine: ['engine_repair', 'head_gasket', 'oil_leak', 'ignition', 'cooling', 'start'],
  head_gasket: ['cooling'],
  radiator: ['cooling'],
  gearbox_new: ['gearbox', 'gearbox_leak', 'gearbox_service'],
  gearbox: ['gearbox_service'],
  steering_rack: ['rack_boots', 'power_steering'],
  air_suspension: ['shocks'],
  ac: ['ac_recharge'],
  bumper_new: ['bumper', 'bumper_refit'],
  bumper: ['bumper_refit'],
  headlight: ['headlight_restore'],
  windshield: ['windshield_chip'],
  full_paint: ['faded_paint', 'panel_paint'],
  flood: ['electrical', 'interior_clean', 'warning'],
};
/** What only seeps may be left as it is: no garage has to look for the cause. */
const SEEPS: ReadonlySet<RepairOp> = new Set<RepairOp>(['oil_leak', 'gearbox_leak']);
/** Work on what holds the wheels: they are aligned after it. */
const ALIGNED: ReadonlySet<RepairOp> = new Set<RepairOp>(['steering_rack', 'tie_rod_ends', 'arm_bushes', 'ball_joint', 'subframe', 'shocks', 'air_suspension', 'leaf_springs']);

/** All a car needs, once: without what another repair takes care of, and with what goes with them, a garage's own look when
 *  there is something to look for, the alignment of the wheels. */
function whole(needs: Need[]): Need[] {
  const sure = new Set(needs.filter(isSure).map((n) => n.op));
  const covered = new Set([...sure].flatMap((op) => COVERS[op] ?? []));
  // A check of a part that is repaired is not a repair of its own. A battery or a key that is gone may be all that keeps an engine
  // from starting.
  const kept = needs
    .filter((n) => !covered.has(n.op) && !(n.kind === 'check' && sure.has(n.op)))
    .map((n) => (n.op === 'start' && (sure.has('battery') || sure.has('key')) ? { ...n, odds: 0.5 } : n));
  if (kept.some((n) => n.kind === 'check' && !SEEPS.has(n.op))) kept.push({ ...fix('diagnosis'), said: [] });
  if (!sure.has('alignment') && kept.some((n) => isSure(n) && ALIGNED.has(n.op)) && !kept.some((n) => n.op === 'alignment')) kept.push({ ...fix('alignment'), said: [] });
  return kept;
}

/** AED, to the nearest 50, and never nothing for what costs something. */
const round50 = (n: number) => (n <= 0 ? 0 : Math.max(50, Math.round(n / 50) * 50));
const total = (amounts: number[]) => amounts.reduce((s, n) => s + n, 0);

/** A need at the prices of a class. `onlyOthers`: what is looked for is not needed for the technical inspection either. */
function lineOf(n: Need, cls: CarClass, onlyOthers: boolean): RepairLine {
  const [low, typical, high] = PRICES[n.op][cls];
  const [least, most] = n.qty;
  const other = OTHERS.has(n.op) || (n.op === 'diagnosis' && onlyOthers) ? { other: true as const } : {};
  const cost = round50(typical * expected(n));
  const odds = n.kind === 'check' ? (n.odds ?? UNTRIED) : least > 0 ? 1 : (n.units ?? most / 2) / most;
  // Sure, or sure to be one of several repairs: an engine that does not start needs a battery at least.
  if (odds >= 1) return { op: n.op, kind: n.kind, qty: n.qty, low: Math.min(cost, round50(low * least)), high: Math.max(cost, round50(high * most)), cost, said: n.said, ...other };
  // At worst, a gearbox nobody tried is another gearbox.
  const worst = n.op === 'gearbox' ? PRICES.gearbox_new[cls][1] : high * most;
  return { op: n.op, kind: n.kind, qty: n.qty, low: 0, high: round50(worst), cost, odds: Math.round(odds * 100) / 100, full: round50(typical * most), said: n.said, ...other };
}

/**
 * What some repairs come to together, and their range. A garage is cheap or dear for all of them by about half; for the other
 * half, the dear repairs make up for the cheap ones. What is not sure is a chance of its own.
 */
function sumOf(lines: RepairLine[]): Sum {
  const cost = total(lines.map((l) => l.cost));
  const off = (side: 'low' | 'high') => {
    const by = (list: RepairLine[]) => list.map((l) => Math.abs(l[side] - l.cost));
    const sure = by(lines.filter((l) => l.odds === undefined));
    return Math.hypot((total(sure) + Math.hypot(...sure)) / 2, ...by(lines.filter((l) => l.odds !== undefined)));
  };
  return { cost, low: Math.max(0, round50(cost - off('low'))), high: round50(cost + off('high')) };
}

/** The repairs of a car priced for its class, those the technical inspection asks for first, and what each group comes to. */
function priced(needs: Need[], cls: CarClass): Pick<Repairs, 'cost' | 'low' | 'high' | 'other' | 'lines'> {
  const checks = needs.filter((n) => n.kind === 'check');
  const onlyOthers = checks.length > 0 && checks.every((n) => OTHERS.has(n.op));
  const lines = needs.map((n) => lineOf(n, cls, onlyOthers));
  lines.sort((a, b) => Number(!!a.other) - Number(!!b.other) || Number(a.odds !== undefined) - Number(b.odds !== undefined) || b.cost - a.cost || b.high - a.high);
  const others = lines.filter((l) => l.other);
  return { ...sumOf(lines.filter((l) => !l.other)), ...(others.length ? { other: sumOf(others) } : {}), lines };
}

// ---------------------------------------------------------------- lots with a report

/** The classes of the makes that ride on air. */
const ON_AIR: ReadonlySet<CarClass> = new Set<CarClass>(['G', 'L']);
/** The item of the report that sums up the whole body's paint. */
const WHOLE_BODY = /^paint$/i;

/**
 * The needs a report tells, one per repair. Front and rear tyres, panels, lamps and small parts of several items add up; any
 * other repair seen on two items (an oil leak) is counted once. The Paint item speaks of the whole body, the fenders, doors and
 * bonnet of their own: the same dents, so the larger of the two counts, not both. `noKey`: its house says that it has none.
 */
function needsOf({ found }: Findings, cls: CarClass, untried: Untried, noKey: boolean): Need[] {
  type Seen = Need & { whole: [number, number]; parts: [number, number] };
  const byOp = new Map<string, Seen>();
  for (const { at, low, ...one } of found) {
    const f: Found = low && ON_AIR.has(cls) ? { ...one, op: 'air_suspension', qty: [1, 1] } : one;
    const k = `${f.op}:${f.kind}`;
    const said = { code: at.code, item: at.item.replace(/\s+/g, ' ').trim(), words: at.remark.replace(/\s+/g, ' ').trim() };
    const odds = f.kind === 'check' ? { odds: f.odds ?? untried[f.op] ?? UNTRIED } : {};
    const seen: Seen = byOp.get(k) ?? { ...f, ...odds, qty: none, said: [], whole: none, parts: none };
    const add = (q: [number, number]): [number, number] =>
      ADDS_UP.has(f.op) ? [q[0] + f.qty[0], q[1] + f.qty[1]] : [Math.max(q[0], f.qty[0]), Math.max(q[1], f.qty[1])];
    if (WHOLE_BODY.test(said.item)) seen.whole = add(seen.whole);
    else seen.parts = add(seen.parts);
    seen.qty = [Math.max(seen.whole[0], seen.parts[0]), Math.max(seen.whole[1], seen.parts[1])];
    if (odds.odds !== undefined) seen.odds = Math.max(seen.odds ?? 0, odds.odds);
    if (!seen.said.some((x) => x.code === said.code)) seen.said.push(said);
    byOp.set(k, seen);
  }
  const needs = [...byOp.values()].map(({ whole: _, parts: __, ...need }): Need => need);
  return whole(noKey && !byOp.has('key:fix') ? [...needs, NO_KEY] : needs);
}

/**
 * The repairs of a car from its report, priced for its class. `noKey`: its house sells it without one. `sight`: what its photos show. An
 * inspector sees more than a photo does, and his report stands. Only a hard hit adds to it: the parts it shows damaged that he left out,
 * and, when he tells of none of them, all that such a hit takes.
 */
export function repairsOf(report: Report, car: Car, untried: Untried = {}, noKey = false, sight: Sight | null = null): Repairs {
  const cls = classOf(car);
  const f = readFindings(report);
  const needs = needsOf(f, cls, untried, noKey);
  const hits = sight?.hits.filter(isHard) ?? [];
  const more = new Map<string, Need>();
  if (sight && hits.length) {
    const had = new Set(needs.map((n) => n.op));
    const told = new Set(hits.filter(({ place }) => HITS[place].severe.some(({ op }) => ON_SIGHT.has(op) && had.has(op))).map(saidOfHit));
    const parts = sight.parts.filter((p) => ruleOf(p.part).on.some((place) => hits.some((h) => h.place === place)));
    for (const [found, said] of needsSeen({ ...sight, hits, parts, signs: [] })) {
      if (!had.has(found.op) && (ON_SIGHT.has(found.op) || !told.has(said.see!))) addTo(more, found, said);
    }
  }
  const added = [...more.values()].filter((n) => !OTHERS.has(n.op));
  const covered = new Set(added.filter(isSure).flatMap((n) => COVERS[n.op] ?? []));
  return {
    basis: 'report', class: cls, inspectedAt: report.inspectedAt, ...priced([...needs.filter((n) => !covered.has(n.op)), ...added], cls),
    noted: f.noted, risks: f.risks, ...(sight && showsBody(sight) ? { seen: shownBy(sight) } : {}),
  };
}

// ---------------------------------------------------------------- what inspected cars usually need

/** An inspected car: its class, its age at the inspection, and what it needed, in units: those of any car can then be priced
 *  for another class. */
export interface RepairSample {
  cls: CarClass;
  age: number | null;
  /** It started, its gearbox was tried without a serious fault, and nothing tells a flood: a car said to run and drive. */
  drives: boolean;
  needs: { op: RepairOp; units: number; sure: boolean }[];
}

/** An inspected car as a sample of what cars like it need: but for a key, which the house of a car says whether it has. */
export function sampleOf(report: Report, car: Car & { year: number | null }, untried: Untried = {}, noKey = false): RepairSample {
  const cls = classOf(car);
  const f = readFindings(report);
  const inspected = report.inspectedAt ? Number(report.inspectedAt.slice(0, 4)) : null;
  return {
    cls,
    age: car.year !== null && inspected !== null ? inspected - car.year : null,
    drives: !f.risks.some((r) => r !== 'chassis') && f.tried.includes('gearbox') && !f.found.some((x) => x.op === 'gearbox' || x.op === 'gearbox_new'),
    needs: needsOf(f, cls, untried, noKey).flatMap((n) => (n.op === 'key' ? [] : [{ op: n.op, units: expected(n), sure: isSure(n) && n.said.length > 0 }])),
  };
}

/** Age bands, in years: up to 4, 5 to 9, 10 to 14, 15 and more. */
const AGE_BANDS = [5, 10, 15];
/** Fewer inspected cars than this of an age: those of every age. */
export const TYPICAL_MIN = 12;
/** From this many inspected cars of its own class and age, a car is told by them alone. */
export const CLASS_MIN = 40;

const bandOf = (age: number | null) => (age === null ? null : AGE_BANDS.filter((b) => age >= b).length);

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const a = sorted[Math.floor(pos)] ?? 0;
  const b = sorted[Math.ceil(pos)] ?? a;
  return a + (b - a) * (pos - Math.floor(pos));
}

/** The mean of some amounts, rounded, and their middle half. The mean, not the middle one: it is what the repairs come to over many
 *  cars, those that need nothing and those that need a gearbox, and it is each repair times how often it is needed, so that the lines
 *  told (usualOf) add up to it. */
function meanOf(amounts: number[]): Sum {
  const sorted = [...amounts].sort((a, b) => a - b);
  const cost = round50(total(amounts) / Math.max(1, amounts.length));
  return { cost, low: Math.min(cost, round50(quantile(sorted, 0.25))), high: Math.max(cost, round50(quantile(sorted, 0.75))) };
}

/** A repair is told as usual when at least this part of those cars needed it; at most this many of those counted, and of the
 *  others, those that weigh the most. When none is that frequent, the first few: an amount never goes without a word. */
const USUAL_SHARE = 0.25;
const USUAL_MOST = 4;
const USUAL_OTHERS = 3;
const USUAL_LEAST = 2;

/** What the cars of a group needed most often, those counted then the others: in each, by how much a repair weighs in what
 *  they cost, then the most frequent first. */
function usualOf(group: RepairSample[], cls: CarClass, without: ReadonlySet<RepairOp>): UsualRepair[] {
  const by = new Map<RepairOp, number[]>();
  for (const s of group) {
    for (const { op, units, sure } of s.needs) {
      if (!sure || without.has(op)) continue;
      const list = by.get(op);
      if (list) list.push(units);
      else by.set(op, [units]);
    }
  }
  return mostUsual(
    [...by].map(([op, list]): UsualRepair => ({
      op,
      share: Math.round((list.length / group.length) * 100) / 100,
      cost: round50((total(list) / list.length) * PRICES[op][cls][1]),
      ...(OTHERS.has(op) ? { other: true as const } : {}),
    })),
  );
}

/** Of what a group of cars needed, what is told: the most usual ones. */
function mostUsual(all: UsualRepair[]): UsualRepair[] {
  const byShare = (a: UsualRepair, b: UsualRepair) => b.share - a.share || b.cost - a.cost;
  const most = (of: UsualRepair[], n: number) => {
    const often = of.filter((u) => u.share >= USUAL_SHARE);
    if (!often.length) return of.sort(byShare).slice(0, USUAL_LEAST);
    return often
      .sort((a, b) => b.share * b.cost - a.share * a.cost)
      .slice(0, n)
      .sort(byShare);
  };
  return [...most(all.filter((u) => !u.other), USUAL_MOST), ...most(all.filter((u) => u.other), USUAL_OTHERS)];
}

/** What each repair weighs in what the cars of a group need: AED a car, those that do not need it included. */
type Weights = ReadonlyMap<RepairOp, number>;

/** How many parts of the car are named for the rarer repairs. */
const RARER = 3;

/** The parts of the car the repairs that are not told one by one are of. */
function rarerOf(weights: Weights, told: UsualRepair[]): Pick<Repairs, 'rarer'> {
  const named = new Set(told.map((u) => u.op));
  const parts = (others: boolean) => {
    const by = new Map<RepairFamily, number>();
    for (const [op, aed] of weights) if (OTHERS.has(op) === others && !named.has(op)) by.set(familyOf(op), (by.get(familyOf(op)) ?? 0) + aed);
    return [...by].sort((a, b) => b[1] - a[1]).slice(0, RARER).map(([family]) => family);
  };
  const rarer = { counted: parts(false), others: parts(true) };
  return rarer.counted.length || rarer.others.length ? { rarer } : {};
}

/** What the inspected cars needed: at the prices of a class, for an age; those that drive only, and without some repairs. */
export type TypicalRepairs = (
  cls: CarClass,
  age: number | null,
  only?: { drives?: boolean; without?: ReadonlySet<RepairOp> },
) => (Pick<Repairs, 'cost' | 'low' | 'high' | 'other' | 'rarer'> & { of: number; usual: UsualRepair[]; weights: Weights }) | null;

/**
 * What cars like a lot without a report need, from the inspected ones: what their repairs come to on average at the prices
 * of its class, the middle half as the range, and the repairs they needed most often. The cars of its age, whatever their
 * class: a car's age tells what is worn, its class what that costs. Those of its class alone when there are enough of them;
 * those of every age when there are too few.
 */
export function typicalRepairs(samples: RepairSample[]): TypicalRepairs {
  const pool = (band: number | null, drives: boolean) => samples.filter((s) => (!drives || s.drives) && (band === null || bandOf(s.age) === band));
  // Each group's figures, worked out once: many lots share them.
  const known = new Map<string, ReturnType<TypicalRepairs>>();
  return (cls, age, { drives = false, without = new Set<RepairOp>() } = {}) => {
    const band = bandOf(age);
    const key = `${cls}:${band}:${drives}:${[...without].sort().join()}`;
    let t = known.get(key);
    if (t === undefined) {
      const ages = pool(band, drives);
      const own = ages.filter((s) => s.cls === cls);
      const g = [own.length >= CLASS_MIN ? own : [], ages, pool(null, drives), samples].find((x) => x.length >= TYPICAL_MIN);
      if (!g) t = null;
      else {
        const sums = (others: boolean) =>
          g.map((s) => total(s.needs.filter((n) => OTHERS.has(n.op) === others && !without.has(n.op)).map((n) => n.units * PRICES[n.op][cls][1])));
        const other = meanOf(sums(true));
        const usual = usualOf(g, cls, without);
        const weights = new Map<RepairOp, number>();
        for (const { op, units } of g.flatMap((s) => s.needs)) if (!without.has(op)) weights.set(op, (weights.get(op) ?? 0) + (units * PRICES[op][cls][1]) / g.length);
        t = { ...meanOf(sums(false)), ...(other.high > 0 ? { other } : {}), of: g.length, usual, ...rarerOf(weights, usual), weights };
      }
      known.set(key, t);
    }
    return t;
  };
}

// ---------------------------------------------------------------- cars with declared damage, without a report

/** Damage said repaired already, whatever its place ("REPAIRED IN UAE", "FRONT REPAIRED"): nothing left to count. */
export const REPAIRED = /^(?!.*\b(?:not|to\s+be)\b).*\brepaired\b/i;

/** A part a hit takes: how many of them on average, and how many at most. */
const part = (op: RepairOp, units: number, most = Math.ceil(units)): Found => fix(op, [units >= 1 ? 1 : 0, most], units);

/**
 * What a hit takes, by the end of the car it came on: the parts, and how many of each on average. Nobody publishes such
 * averages: they are set so that a repair comes to what body shops of the Emirates announce for one (AED 2,000 to 6,000 for a
 * front corner, 8,000 to 15,000 for a front hit of medium force, 10,000 to 20,000 for a side with its doors), and so that a car
 * that still drives, whose hit was a light one, loses what buyers take off in finished sales.
 */
const HITS = {
  front: {
    light: [
      part('bumper_new', 1), part('headlight', 0.8, 2), part('bonnet', 0.5), part('fender', 0.7, 2), part('grille', 0.5), part('front_panel', 0.35),
      part('crash_bar', 0.35), part('radiator', 0.2), part('radiator_fan', 0.15), part('condenser', 0.25), part('alignment', 1),
    ],
    severe: [
      part('bumper_new', 1), part('headlight', 1.5, 2), part('bonnet', 0.9), part('fender', 1.3, 2), part('grille', 0.8), part('front_panel', 0.8),
      part('crash_bar', 0.8), part('radiator', 0.7), part('radiator_fan', 0.5), part('condenser', 0.7), part('chassis', 0.35), part('airbag', 0.8, 2),
      part('srs', 0.4), part('seat_belt', 0.4, 2), part('windshield', 0.2), part('arm_bushes', 0.3), part('alignment', 1),
    ],
  },
  rear: {
    light: [
      part('bumper_new', 1), part('boot_lid', 0.45), part('taillight', 0.7, 2), part('rear_panel', 0.35), part('crash_bar', 0.25), part('quarter_panel', 0.3, 2),
      part('parking_sensor', 0.2),
    ],
    severe: [
      part('bumper_new', 1), part('boot_lid', 0.9), part('taillight', 1.5, 2), part('rear_panel', 0.9), part('crash_bar', 0.8), part('quarter_panel', 1.1, 2),
      part('rear_glass', 0.3), part('exhaust', 0.4), part('chassis', 0.25), part('parking_sensor', 0.6), part('alignment', 0.5),
    ],
  },
  side: {
    light: [
      part('panel_paint', 1.5, 3), part('door_new', 0.5, 2), part('fender', 0.25), part('quarter_panel', 0.25), part('mirror', 0.35), part('door_glass', 0.15),
      part('arm_bushes', 0.15), part('alignment', 0.4),
    ],
    severe: [
      part('panel_paint', 1.5, 3), part('door_new', 1.4, 2), part('fender', 0.5), part('quarter_panel', 0.7), part('mirror', 0.7), part('door_glass', 0.8, 2),
      part('chassis', 0.5), part('airbag', 0.9, 2), part('srs', 0.45), part('seat_belt', 0.4, 2), part('arm_bushes', 0.35), part('rim', 0.4, 2), part('alignment', 1),
    ],
  },
  roof: {
    light: [part('panel_paint', 1.5, 2), part('windshield', 0.4), part('headliner', 0.2)],
    severe: [part('panel_paint', 2, 3), part('chassis', 0.5), part('windshield', 0.8), part('rear_glass', 0.4), part('headliner', 0.8)],
  },
  under: {
    light: [
      part('arm_bushes', 1), part('exhaust', 0.5), part('chassis', 0.3), part('subframe', 0.3), part('fuel_tank', 0.3), part('gearbox_leak', 0.3), part('oil_leak', 0.3),
      part('alignment', 1),
    ],
    severe: [
      part('arm_bushes', 1), part('exhaust', 0.7), part('chassis', 0.6), part('subframe', 0.6), part('fuel_tank', 0.5), part('gearbox_leak', 0.5), part('oil_leak', 0.5),
      part('shocks', 0.5), part('alignment', 1),
    ],
  },
} satisfies Record<string, { light: Found[]; severe: Found[] }>;
/** A car that rolled over: its roof and every side of it. */
const ROLLED = [
  part('full_paint', 1), part('chassis', 1), part('windshield', 1), part('rear_glass', 0.6), part('door_glass', 2, 4), part('bonnet', 0.7), part('fender', 1.4, 2),
  part('door_new', 1.5, 4), part('quarter_panel', 0.8, 2), part('mirror', 1.5, 2), part('headlight', 0.8, 2), part('bumper_new', 1, 2), part('airbag', 2, 4),
  part('srs', 1), part('seat_belt', 2, 4), part('headliner', 1), part('arm_bushes', 0.5), part('alignment', 1),
];

/** The sides of the car words name: both, one or none. "LEFT FRONT" names a corner of the front, not a side. */
function sidesOf(words: string): number {
  const ends = /\bfront|\brear\b|\bback\b/i.test(words);
  const side = /\bsides?\b|\bdoors?\b/i.test(words);
  const both = /\bsides\b|\bleft\b.*\bright\b|\bright\b.*\bleft\b/i.test(words);
  return both && (side || !ends) ? 2 : side || (!ends && /\blefts?\b|\bright\b/i.test(words)) ? 1 : 0;
}

interface Damage {
  re: Pick<RegExp, 'test'>;
  found?: Found[];
  /** The same hit when it was a hard one: the car no longer starts, or was given up as a total loss. */
  severe?: Found[];
  risks?: RepairRisk[];
  noted?: NotedWhy;
  /** No price covers it: the car is not compared with running cars. */
  heavy?: true;
  /** The whole car is hit: what is seen of it is not all it takes (totalLoss). */
  wreck?: true;
  /** A place on the car. One phrase can name two ("FRONT & REAR"): each counts. */
  place?: Place;
  /** Both ends and the sides of the car. */
  around?: true;
}
/**
 * The damage a house declares, worded as the US auctions word it ("Front End", "Minor Dent/Scratches"), and what such damage
 * usually takes. A fire, chemicals, a car stripped of its parts or sold for scrap, a VIN altered or missing: no price covers them.
 */
const DAMAGE: Damage[] = [
  { re: /\bnormal\s+w[ea]+re?\b|\bwear\b/i, noted: 'wear' },
  { re: REPAIRED, noted: 'past' },
  { re: /\bburn|\bfire\b/i, heavy: true },
  { re: /\bbio-?hazard|\bchemical/i, heavy: true },
  { re: /\bstripped\b|\bscrap\b/i, heavy: true },
  { re: /\bvin\b/i, heavy: true },
  { re: /\bframe\b/i, found: [part('chassis', 1), part('subframe', 0.4), part('arm_bushes', 0.5), part('alignment', 1)], risks: ['chassis'], wreck: true },
  { re: /\broll-?\s?over/i, found: ROLLED, risks: ['chassis'], wreck: true },
  { re: /\ball\s+over\b/i, found: [...HITS.front.light, ...HITS.rear.light, ...HITS.side.light, part('panel_paint', 2, 4)], severe: [...HITS.front.severe, ...HITS.rear.light, ...HITS.side.severe], wreck: true, around: true },
  { re: /\bwater\b|\bflood/i, found: [part('flood', 1)], risks: ['flood'] },
  { re: /\bfront/i, found: HITS.front.light, severe: HITS.front.severe, place: 'front' },
  { re: /\brear\b|\bback\b/i, found: HITS.rear.light, severe: HITS.rear.severe, place: 'rear' },
  { re: { test: (d) => sidesOf(d) === 1 }, found: HITS.side.light, severe: HITS.side.severe, place: 'side' },
  // Both sides: two hits.
  { re: { test: (d) => sidesOf(d) === 2 }, found: [...HITS.side.light, ...HITS.side.light], severe: [...HITS.side.severe, ...HITS.side.light], place: 'side' },
  { re: /\broof\b|\btop\b/i, found: HITS.roof.light, severe: HITS.roof.severe, place: 'roof' },
  { re: /\bunder\s*(carriage|body)/i, found: HITS.under.light, severe: HITS.under.severe },
  { re: /\bhail\b/i, found: [part('panel_paint', 4.5, 6)] },
  { re: /\bminor\s+scratch/i, found: [part('panel_paint', 1, 2)] },
  { re: /\bminor\b|\bdents?\b|\bscratch/i, found: [part('panel_paint', 1.5, 2)] },
  { re: /\btransmission|\bgears?\b|\bgear\s*box/i, found: [part('gearbox', 0.6), part('gearbox_new', 0.4)] },
  { re: /\bengine\b.*\b(replaced|changed|new)\b/i, noted: 'past' },
  { re: /\bengine/i, found: [part('engine_repair', 0.6), part('engine', 0.4)] },
  { re: /\bmechanical/i, found: [part('engine_repair', 0.35), part('gearbox', 0.35), part('cooling', 0.3)] },
  { re: /\belectric(?!\w*\s+(?:car|vehicle)\b)/i, found: [part('electrical', 1), part('warning', 0.5)] },
  { re: /\bsuspension/i, found: [part('shocks', 1), part('arm_bushes', 1), part('ball_joint', 0.5), part('alignment', 1)] },
  { re: /\bwindshield|\bwindscreen/i, found: [part('windshield', 1)] },
  { re: /\bglass\b|\bwindows?\b/i, found: [part('door_glass', 1)] },
  { re: /\binterior/i, found: [part('seat', 1, 2), part('trim', 1, 2), part('interior_clean', 1)] },
  { re: /\bvandal/i, found: [part('panel_paint', 1.5, 3), part('door_glass', 0.5), part('mirror', 0.3)] },
  { re: /\btheft|\bstolen|\brecovered/i, found: [part('key', 0.7), part('door_handle', 0.5), part('electrical', 0.5)] },
  { re: /\bstorm/i, found: [part('panel_paint', 2, 4)], risks: ['flood'] },
  { re: /\brust\b|\bcorro/i, found: [part('rust', 1)] },
  { re: /\brepair|\bhistory/i, noted: 'past' },
];

/** The state a house declares. An engine that does not start is a risk, as in a report; one that starts and does not drive has
 *  its gearbox to look at first. */
const STATE: { re: RegExp; found: Found[]; risks?: RepairRisk[] }[] = [
  { re: /\bno\s+start|\bnot\s+start|\bdoes\s*n[o']?t\s+start|\bnon[-\s]?run|\bnot\s+running/i, found: [check('start', 1), check('gearbox')], risks: ['no_start'] },
  { re: /\bstarts?\s+only\b|\bnot\s+(driv|mov)/i, found: [check('gearbox', 0.5)] },
  { re: /\baxle\b/i, found: [part('propshaft', 1)] },
];
/** "RUN & DRIVE": what the usual needs of a car are read from are then the cars that drive. */
const DRIVES = /\bruns?\b\W+(?:and\s+)?\bdriv/i;

/** Damage that hit the body: the car had an accident. */
export const COLLISION = /\bfront|\brear\b|\bback\b|\bsides?\b|\bdoors?\b|\blefts?\b|\bright\b|\broof\b|\btop\b|\ball\s+over\b|\broll-?\s?over|\bunder\s*(carriage|body)|\bframe\b/i;

// ---------------------------------------------------------------- what its photos show

/** The parts of a hit that photos of the place show. The others are behind the skin, or under the car. */
const ON_SIGHT: ReadonlySet<RepairOp> = new Set<RepairOp>([
  'bumper_new', 'bonnet', 'fender', 'door_new', 'boot_lid', 'quarter_panel', 'grille', 'panel_paint', 'headlight', 'taillight', 'windshield', 'rear_glass',
  'door_glass', 'mirror', 'rim', 'headliner',
]);
/** What goes with an airbag that went off: photos of the cabin show whether one did. */
const WITH_AIRBAGS: ReadonlySet<RepairOp> = new Set<RepairOp>(['airbag', 'srs', 'seat_belt']);
/** Of the parts a hard hit usually takes, those not told one by one are counted for this part of the cars that need them: a photo does not
 *  show both sides of a crushed front, nor does an answer name every part of it. */
const MISSED = 0.5;

const SEEN = { code: 'photo', item: 'Seen in the photos' };
const PLACES: Record<Place, string> = { front: 'at the front', rear: 'at the rear', side: 'on the side', roof: 'on the roof' };
type Hit = Sight['hits'][number];
const isHard = ({ force }: Hit) => force === 'hard';
const saidOfHit = ({ place, force }: Hit) => `${place}:${force}`;
const exactly = (op: RepairOp, n: number): Found => fix(op, [n, n], n);

/**
 * What the photos of a car call for. Of each hit they show: the parts seen damaged, and those behind them as often as a hit of that force
 * takes them, but when it only left marks; of a hit none of whose parts is told, all that such a hit usually takes. Then the damaged
 * parts that no hit explains, each on its own.
 */
function needsSeen(s: Sight): [Found, Said][] {
  const out: [Found, Said][] = [];
  const placeOf = (p: Part) => ruleOf(p).on.find((place) => s.hits.some((h) => h.place === place));
  const cabin = s.airbags > 0 || s.seen.includes('cabin');
  const own = (parts: Sight['parts'], sure = new Map<RepairOp, number>()): ReadonlyMap<RepairOp, number> => {
    for (const { part, state, n } of parts) {
      const op = ruleOf(part).op[state];
      if (!op) continue;
      sure.set(op, (sure.get(op) ?? 0) + n);
      out.push([exactly(op, n), { ...SEEN, words: ruleOf(part).name, see: part }]);
      // A wheel that is gone took its tyre with it.
      if (part === 'wheel' && state === 'missing') out.push([exactly('tyre', n), { ...SEEN, words: ruleOf(part).name, see: part }]);
    }
    return sure;
  };
  own(s.parts.filter((p) => !placeOf(p.part)));
  for (const hit of s.hits) {
    const { place, force, n = 1 } = hit;
    const parts = s.parts.filter((p) => placeOf(p.part) === place);
    const sure = own(parts);
    if (force === 'light' && parts.length && parts.every((p) => p.state === 'marked')) continue;
    const said: Said = { ...SEEN, words: `a ${force} hit ${PLACES[place]}`, see: saidOfHit(hit) };
    const { light, severe } = HITS[place];
    for (const f of [...(force === 'hard' ? severe : light), ...(n > 1 ? light : [])]) {
      if (cabin && WITH_AIRBAGS.has(f.op)) continue;
      const usual = f.units ?? 1;
      const named = sure.get(f.op) ?? 0;
      const left = usual - named;
      const units = !parts.length || !ON_SIGHT.has(f.op) ? left : force === 'hard' ? MISSED * left : 0;
      if (units > 0) out.push([units < usual ? fix(f.op, [0, Math.max(1, f.qty[1] - named)], units) : f, said]);
    }
  }
  if (s.airbags > 0) {
    const said: Said = { ...SEEN, words: 'airbags that went off', see: 'airbags' };
    out.push([exactly('airbag', s.airbags), said], [exactly('srs', 1), said], [exactly('seat_belt', Math.min(2, s.airbags)), said]);
  }
  for (const [sign, op, words] of [['faded_paint', 'faded_paint', 'faded paint'], ['rust', 'rust', 'rust']] as const) {
    if (s.signs.includes(sign)) out.push([exactly(op, 1), { ...SEEN, words, see: sign }]);
  }
  return out;
}

/** Where a car said to be hit all over was. */
const AROUND = ['front', 'rear', 'side'] as const;

export interface Declared {
  repairs: Repairs;
  /** The damage no price covers, in the house's words. */
  heavy: string[];
  /** Words no rule knows, left out of the figures: the site shows them as declared all the same. */
  unknown: string[];
  /** Hit all over, rolled over or bent: what shows is not all it takes. */
  wreck: boolean;
  /** Its house says that it runs and drives. */
  drives: boolean;
  /** Where the car was hit is declared, not how hard: `repairs` are those of a light hit, these those of a hard one. */
  hard?: Repairs;
  /** Its photos show that it was hit hard. */
  hit?: true;
}

/**
 * The repairs of a car without a report, from the damage and the state its house declares, priced for its class. `usual`: damage
 * not declared, but that most cars like it have, counted and said as such. `severe`: its house gave it up as a total loss.
 * `noKey`: it sells it without one. `sight`: what its photos show, which tells of each end and side they show in place of its house: how
 * hard it was hit, what that took, or that nothing of a declared hit is left.
 */
export function damageRepairs(
  damage: string[],
  state: string[],
  car: Car | CarClass,
  { usual = [], severe = false, noKey = false, sight = null }: { usual?: string[]; severe?: boolean; noKey?: boolean; sight?: Sight | null } = {},
): Declared {
  const cls = typeof car === 'string' ? car : classOf(car);
  const heavy: string[] = [];
  const unknown: string[] = [];
  const noted: NotedLine[] = [];
  const risks = new Set<RepairRisk>();
  const states = state.map((words) => ({ words, rule: STATE.find((r) => r.re.test(words)) }));
  const hard = severe || states.some((s) => s.rule?.risks?.includes('no_start'));
  /** A hit that could have been a hard one: its house does not say. */
  let unsaid = false;
  let wreck = false;
  const intact = new Set<Place>();
  const unseen = new Set<Place>();
  const shown = new Set<string>();
  let rolled = false;
  /** What the hits take, on each end and side of the car. Beside it, all else its house declares: of a part its photos tell of too, the
   *  more of the two. */
  const byOp = new Map<string, Need>();
  const others = sight ? new Map<string, Need>() : byOp;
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
      let { found = [], severe: worse } = rule;
      if (sight && (rule.place || rule.around)) {
        // Its photos tell of the ends and sides they show: those of a hit are counted below.
        const places = rule.place ? [rule.place] : AROUND;
        const left = places.filter((p) => !shows(sight, p));
        const sound = places.filter((p) => shows(sight, p) && !sight.hits.some((h) => h.place === p));
        for (const p of sound) intact.add(p);
        for (const p of left) unseen.add(p);
        if (sound.length === places.length) noted.push({ ...said, why: 'past' });
        else if (left.length + sound.length < places.length) shown.add(d);
        if (!left.length) continue;
        if (rule.around) {
          found = [...left.flatMap((p) => HITS[p].light), part('panel_paint', 2, 4)];
          worse = left.flatMap((p) => (p === 'rear' ? HITS[p].light : HITS[p].severe));
        }
      }
      if (rule.found === ROLLED) rolled = true;
      if (rule.heavy) heavy.push(d);
      if (rule.wreck) wreck = true;
      if (rule.noted) noted.push({ ...said, why: rule.noted });
      if (worse && !hard) unsaid = true;
      for (const f of (hard && worse) || found) addTo(rule.place || rule.around ? byOp : others, f, said);
      for (const r of rule.risks ?? []) risks.add(r);
    }
  }
  for (const { words, rule } of states) {
    const said = { code: 'state', item: 'Declared state', words };
    for (const f of rule?.found ?? []) addTo(others, f, said);
    for (const r of rule?.risks ?? []) risks.add(r);
  }
  if (noKey) byOp.set('key:fix', NO_KEY);
  if (sight) {
    // It rolled over: every side of it is counted already.
    if (!rolled) for (const [f, said] of needsSeen(sight)) addTo(byOp, f, said);
    for (const [k, n] of others) {
      const was = byOp.get(k);
      if (was) byOp.set(k, { ...(expected(was) >= expected(n) ? was : n), said: [...was.said, ...n.said] });
      else byOp.set(k, n);
    }
    for (const sign of ['burnt', 'stripped'] as const) if (sight.signs.includes(sign)) heavy.push(HEAVY_SEEN[sign]);
  }
  const drives = !hard && state.some((s) => DRIVES.test(s));
  const told = {
    ...(shown.size ? { declared: [...shown] } : {}),
    ...(intact.size ? { intact: [...intact] } : {}),
    ...(unseen.size ? { unseen: [...unseen] } : {}),
  };
  return {
    repairs: {
      basis: 'damage', class: cls, inspectedAt: null, ...priced(whole([...byOp.values()]), cls), noted, risks: [...risks],
      ...(sight && showsBody(sight) ? { seen: { ...shownBy(sight), ...told } } : {}),
    },
    heavy,
    unknown,
    wreck,
    drives,
    ...(unsaid && !wreck && !heavy.length ? { hard: damageRepairs(damage, state, cls, { usual, severe: true, noKey, sight }).repairs } : {}),
    ...(sight?.hits.some(isHard) ? { hit: true as const } : {}),
  };
}

/** The repairs a line leaves out of the usual ones: itself, and those it takes care of. */
const takenBy = ({ op }: Pick<RepairLine, 'op'>): RepairOp[] => [op, ...(COVERS[op] ?? [])];

/**
 * All a car without a report needs: what is known of it (the damage its house declares, its missing key), and what inspected
 * cars of its age needed besides, which no house says (tyres, bushes, leaks…), left out what the damage has repaired already, and
 * what its photos tell by themselves (`sight`). Null when nothing is known, nor what such cars need.
 */
export function withUsual(declared: Repairs, typical: TypicalRepairs, car: { year: number | null }, year: number, drives: boolean, sight: Sight | null = null): Repairs | null {
  const without = new Set([...declared.lines.flatMap(takenBy), ...(sight ? toldBy(sight) : [])]);
  const t = typical(declared.class, car.year === null ? null : year - car.year, { drives, without });
  if (!t) return declared.lines.length || declared.noted.length ? declared : null;
  const both = (a: Sum, b: Sum): Sum => {
    const cost = a.cost + b.cost;
    return { cost, low: Math.max(0, round50(cost - Math.hypot(a.cost - a.low, b.cost - b.low))), high: round50(cost + Math.hypot(a.high - a.cost, b.high - b.cost)) };
  };
  const nothing: Sum = { cost: 0, low: 0, high: 0 };
  const other = declared.other || t.other ? { other: both(declared.other ?? nothing, t.other ?? nothing) } : {};
  const { other: _, ...rest } = declared;
  return {
    ...rest,
    ...both(declared, t),
    ...other,
    of: t.of,
    ...(t.usual.length ? { usual: t.usual } : {}),
    ...(t.usual.length && t.rarer ? { rarer: t.rarer } : {}),
    ...(declared.lines.some((l) => l.said.some((s) => s.code !== NO_KEY.said[0]!.code)) ? {} : { basis: 'typical' as const }),
    ...(declared.lines.length ? { parts: { own: { cost: declared.cost, other: declared.other?.cost ?? 0 }, usual: { cost: t.cost, other: t.other?.cost ?? 0 } } } : {}),
  };
}

/** Damage a house declares some of its cars with, in its words, and how many of them. */
export interface HouseDamage {
  damage: string[];
  cars: number;
}

/**
 * What a car needs whose house declares the damage of its cars, but whose own is not known yet, only its card having been read: what
 * the cars of the house whose damage is known would need on average if each were this one, with what is usual at its age. Most cars of
 * such a house were hit: counted as a sound one until its page is read, it would come thousands of dirhams too low. All that a car hit
 * all over needs is counted (totalLoss), but not half of a value: this amount would tell it.
 */
export function houseRepairs(known: HouseDamage[], typical: TypicalRepairs): TypicalRepairs {
  // Worked out once for each kind of car: many cars share them.
  const worked = new Map<string, ReturnType<TypicalRepairs>>();
  const workOut = (cls: CarClass, age: number | null, drives: boolean, without: ReadonlySet<RepairOp>): ReturnType<TypicalRepairs> => {
    const weights = new Map<RepairOp, number>();
    const weigh = (op: RepairOp, aed: number) => weights.set(op, (weights.get(op) ?? 0) + aed);
    const needs = new Map<RepairOp, { cars: number; cost: number; other: boolean }[]>();
    const need = (op: RepairOp, cars: number, cost: number, other = false) => {
      const list = needs.get(op);
      if (list) list.push({ cars, cost, other });
      else needs.set(op, [{ cars, cost, other }]);
    };
    const rows = known.flatMap(({ damage, cars }) => {
      const { repairs, heavy, wreck } = damageRepairs(damage, [], cls);
      // No price covers it: such a car says nothing of what another needs.
      if (heavy.length) return [];
      const lines = repairs.lines.filter((l) => !without.has(l.op));
      const t = typical(cls, age, { drives, without: new Set([...without, ...lines.flatMap(takenBy)]) });
      for (const l of lines) need(l.op, cars * (l.odds ?? 1), l.full ?? l.cost, l.other);
      for (const u of t?.usual ?? []) need(u.op, cars * u.share, u.cost, u.other);
      for (const l of lines) weigh(l.op, cars * l.cost);
      for (const [op, aed] of t?.weights ?? []) weigh(op, cars * aed);
      const sum = (others: boolean) => total(lines.filter((l) => !!l.other === others).map((l) => l.cost)) + ((others ? t?.other?.cost : t?.cost) ?? 0);
      const [cost, other] = [sum(false), sum(true)];
      return [wreck ? { cars, cost: cost + other, other: 0 } : { cars, cost, other }];
    });
    const of = total(rows.map((r) => r.cars));
    if (of < TYPICAL_MIN) return null;
    const each = (amount: 'cost' | 'other') => meanOf(rows.flatMap((r) => Array<number>(r.cars).fill(r[amount])));
    const other = each('other');
    const usual = mostUsual(
      [...needs].map(([op, list]): UsualRepair => {
        const cars = total(list.map((n) => n.cars));
        return {
          op,
          share: Math.round((cars / of) * 100) / 100,
          cost: round50(total(list.map((n) => n.cars * n.cost)) / cars),
          ...(list.every((n) => n.other) ? { other: true as const } : {}),
        };
      }),
    );
    return { ...each('cost'), ...(other.high > 0 ? { other } : {}), of, usual, ...rarerOf(weights, usual), weights };
  };
  return (cls, age, { drives = false, without = new Set<RepairOp>() } = {}) => {
    const key = `${cls}:${bandOf(age)}:${drives}:${[...without].sort().join()}`;
    let t = worked.get(key);
    if (t === undefined) worked.set(key, (t = workOut(cls, age, drives, without)));
    return t;
  };
}

/** In the Emirates, a car whose repairs come to more than this share of its value is a total loss: its insurer pays its value
 *  rather than the repairs, and sells it (the Central Bank's motor insurance policy). */
export const TOTAL_LOSS = 0.5;

/**
 * The repairs of a car sold as a total loss, or hit all over, `value` being what it is worth once repaired: half of it, which
 * an insurer finds such a car to need at least, or all it is known to need when that is more. An insurer counts at the prices
 * of dealers, and a workshop asks less; but the car then sells for less than one that was never hit, and that is not counted
 * apart. Null when neither says anything.
 */
export function totalLoss(known: Repairs, value: number | null): Repairs | null {
  const { other, ...counted } = known;
  const half = value === null ? 0 : round50(value * TOTAL_LOSS);
  const all = { cost: counted.cost + (other?.cost ?? 0), low: counted.low + (other?.low ?? 0), high: counted.high + (other?.high ?? 0) };
  if (half > all.cost) return { ...counted, cost: half, low: half, high: Math.max(half, all.high), totalled: 'half' };
  return all.cost > 0 ? { ...counted, ...all, totalled: 'least' } : null;
}
