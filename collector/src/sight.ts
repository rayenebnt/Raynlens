// What the photos of a car show of its damage. Most houses say where a car was hit ("Front End"), none how hard, and some say nothing at
// all: the photos tell. A model of Claude looks at them (../../server/src/looker.ts) and answers with the words of a closed list, given
// here, read back here, and turned into repairs by repairs.ts.
//
// Nothing else is asked of a photo: its answer has no free text, so that no plate, document or face on a photo can come out of it.
import type { RepairOp } from '../../prototype/src/lib/repair-ops.ts';

/** The instructions' version: a car looked at with older ones is looked at again when this one is higher. */
export const SIGHT_VERSION = 1;

/** The ends and sides of a car a hit comes on. */
export type Place = 'front' | 'rear' | 'side' | 'roof';
export type Force = 'light' | 'hard';

const SIDES = ['front', 'rear', 'left', 'right', 'roof', 'cabin', 'engine'] as const;
export type Side = (typeof SIDES)[number];
const HIT_ON = ['front', 'rear', 'left', 'right', 'roof'] as const;
const FORCES = ['light', 'hard'] as const;
const STATES = ['marked', 'broken', 'missing', 'loose'] as const;
export type PartState = (typeof STATES)[number];
const SIGNS = ['burnt', 'stripped', 'faded_paint', 'rust'] as const;
export type Sign = (typeof SIGNS)[number];
const SUBJECTS = ['car', 'other_vehicle', 'nothing'] as const;
/** What a photo shows, as the second look says it, and the sides of the car that are judged from it. */
const VIEWS = {
  front: ['front'],
  front_left: ['front', 'left'],
  front_right: ['front', 'right'],
  left: ['left'],
  right: ['right'],
  rear: ['rear'],
  rear_left: ['rear', 'left'],
  rear_right: ['rear', 'right'],
  close: [],
  engine: ['engine'],
  cabin: ['cabin'],
  other: [],
} as const satisfies Record<string, readonly Side[]>;
const VIEW_NAMES = Object.keys(VIEWS) as (keyof typeof VIEWS)[];
/** And its states of a part: it tells a scratch from a dent, both repaired and painted. */
const STATES_AGAIN = ['scratched', 'dented', 'loose', 'broken', 'missing'] as const;

interface PartRule {
  /** Its name in English, for who does not know the part. */
  name: string;
  /** How many of them a car has. */
  most: number;
  /** The hits it may come from, the likeliest first; none for a part of the cabin. */
  on: readonly Place[];
  /** The repair each state calls for; a state that calls for none is left out. */
  op: Partial<Record<PartState, RepairOp>>;
}

/** The parts asked about, and the repair each of their states calls for. Scratches and dents are repaired and painted; what is cracked,
 *  torn or crushed is replaced. */
export const PARTS = {
  front_bumper: { name: 'front bumper', most: 1, on: ['front'], op: { marked: 'bumper', broken: 'bumper_new', missing: 'bumper_new', loose: 'bumper_refit' } },
  rear_bumper: { name: 'rear bumper', most: 1, on: ['rear'], op: { marked: 'bumper', broken: 'bumper_new', missing: 'bumper_new', loose: 'bumper_refit' } },
  grille: { name: 'grille', most: 1, on: ['front'], op: { broken: 'grille', missing: 'grille', loose: 'grille' } },
  bonnet: { name: 'bonnet', most: 1, on: ['front', 'roof'], op: { marked: 'panel_paint', broken: 'bonnet', missing: 'bonnet', loose: 'panel_paint' } },
  boot: { name: 'boot', most: 1, on: ['rear'], op: { marked: 'panel_paint', broken: 'boot_lid', missing: 'boot_lid', loose: 'panel_paint' } },
  roof: { name: 'roof', most: 1, on: ['roof'], op: { marked: 'panel_paint', broken: 'panel_paint' } },
  fender: { name: 'front wing', most: 2, on: ['front', 'side'], op: { marked: 'panel_paint', broken: 'fender', missing: 'fender', loose: 'panel_paint' } },
  door: { name: 'door', most: 4, on: ['side'], op: { marked: 'panel_paint', broken: 'door_new', missing: 'door_new', loose: 'panel_paint' } },
  quarter_panel: { name: 'rear wing', most: 2, on: ['rear', 'side'], op: { marked: 'panel_paint', broken: 'quarter_panel', missing: 'quarter_panel' } },
  headlight: { name: 'headlight', most: 2, on: ['front'], op: { marked: 'headlight_restore', broken: 'headlight', missing: 'headlight', loose: 'headlight' } },
  tail_light: { name: 'tail light', most: 2, on: ['rear'], op: { broken: 'taillight', missing: 'taillight', loose: 'taillight' } },
  small_light: { name: 'fog light or indicator', most: 4, on: ['front', 'rear'], op: { broken: 'small_light', missing: 'small_light' } },
  windshield: { name: 'windshield', most: 1, on: ['front', 'roof'], op: { marked: 'windshield_chip', broken: 'windshield', missing: 'windshield' } },
  rear_window: { name: 'rear window', most: 1, on: ['rear', 'roof'], op: { broken: 'rear_glass', missing: 'rear_glass' } },
  side_window: { name: 'side window', most: 4, on: ['side'], op: { broken: 'door_glass', missing: 'door_glass' } },
  mirror: { name: 'mirror', most: 2, on: ['side'], op: { broken: 'mirror', missing: 'mirror', loose: 'mirror' } },
  wheel: { name: 'wheel', most: 4, on: ['side', 'front'], op: { marked: 'rim_paint', broken: 'rim', missing: 'rim' } },
  front_structure: { name: 'metal behind the front bumper', most: 1, on: ['front'], op: { broken: 'front_panel', missing: 'front_panel', loose: 'front_panel' } },
  rear_structure: { name: 'metal behind the rear bumper', most: 1, on: ['rear'], op: { broken: 'rear_panel', missing: 'rear_panel', loose: 'rear_panel' } },
  seat: { name: 'seat', most: 7, on: [], op: { broken: 'seat', missing: 'seat' } },
  headliner: { name: 'headliner', most: 1, on: [], op: { broken: 'headliner', missing: 'headliner', loose: 'headliner' } },
  dashboard: { name: 'dashboard', most: 1, on: [], op: { broken: 'dashboard', missing: 'dashboard', loose: 'dashboard' } },
} as const satisfies Record<string, PartRule>;
export type Part = keyof typeof PARTS;
const PART_NAMES = Object.keys(PARTS) as Part[];
export const ruleOf = (part: Part): PartRule => PARTS[part];

/** What the photos of a car showed of it. */
export interface Sight {
  /** How many photos were looked at. */
  photos: number;
  /** They are large enough, and many enough, for small marks to show. */
  sharp: boolean;
  /** The sides they show well enough to judge, the cabin and the engine bay. */
  seen: Side[];
  /** Where the car was hit, and how hard. `n`: on how many sides, for the sides. */
  hits: { place: Place; force: Force; n?: number }[];
  parts: { part: Part; state: PartState; n: number }[];
  /** Airbags that went off, as far as the photos show them. */
  airbags: number;
  signs: Sign[];
  /** Told by the second look. */
  sure?: true;
}

/** What the site says of the photos of a car that show its body. */
export interface Shown {
  /** How many were looked at. */
  photos: number;
  hits: Sight['hits'];
  /** They show the car all around. */
  around?: true;
  /** Airbags that went off. */
  airbags?: number;
  /** No hit, but parts that are scratched, broken or missing all the same. */
  marks?: true;
  /** What its house declares of the hits they show, in its words. */
  declared?: string[];
  /** The places its house declares hit and they show intact: repaired since, as it seems, and no longer counted. */
  intact?: Place[];
  /** Those it declares hit and they do not tell of (`shows`): counted as without them. */
  unseen?: Place[];
}
export const shownBy = (s: Sight): Shown => ({
  photos: s.photos,
  hits: s.hits,
  ...(showsAll(s) ? { around: true as const } : {}),
  ...(s.airbags > 0 ? { airbags: s.airbags } : {}),
  ...(!s.hits.length && s.parts.length ? { marks: true as const } : {}),
});

// ---------------------------------------------------------------- the photos looked at

/** How many photos of a car are looked at, at most: what a look costs goes by their number. */
export const MOST_PHOTOS = 10;
/** The first photos of a car go around it; the others show its cabin, its engine, a dent: some of them, spread evenly. */
const FIRST = 6;

/** Of a car's photos, in the order its house shows them, those to look at. */
export function someOf(photos: readonly string[]): string[] {
  if (photos.length <= MOST_PHOTOS) return [...photos];
  const rest = photos.slice(FIRST);
  const more = MOST_PHOTOS - FIRST;
  return [...photos.slice(0, FIRST), ...Array.from({ length: more }, (_, i) => rest[Math.floor(((i + 0.5) * rest.length) / more)]!)];
}

/** Emirates Auction's own titles of the photos to look at, the most telling first: those of the outside, then the others. */
const EA_OUTSIDE = ['Full Front View', 'Front Left Angle', 'Front Right Angle', 'Rear View', 'Rear Left Angle', 'Rear Right Angle', 'Left Full View', 'Right Full View'];
const EA_TELLING = ['Engine Bay', 'Full Dashboard View', 'Dent', 'Scratch'];
/** Those that say nothing of what the photo shows. */
const EA_UNTOLD = new Set(['', 'General']);
/** And those that say nothing of its damage: the first two show its chassis number, which is never read nor sent anywhere. */
const EA_NEVER = new Set(['VIN on Frame', 'Keys', 'Odometer Reading', 'Speedometer & RPM Gauges', 'Instruction Manuals & Accessories']);

/**
 * Of the photos of an Emirates Auction lot, each with its title, those to look at: the first of each view, then others when it has few views.
 * None when its titles name its cabin and its tyres, and no side of it: nothing would tell whether it was hit.
 */
export function eaViews(photos: readonly { title: string; url: string }[]): string[] {
  const first = (titles: readonly string[]) => titles.flatMap((title) => photos.find((p) => p.title === title)?.url ?? []);
  const shown = photos.filter((p) => !EA_NEVER.has(p.title));
  const outside = first(EA_OUTSIDE);
  if (!outside.length && shown.some((p) => !EA_UNTOLD.has(p.title))) return [];
  const views = [...outside, ...first(EA_TELLING)];
  const others = shown.flatMap((p) => (views.includes(p.url) ? [] : [p.url]));
  return [...views, ...someOf(others)].slice(0, MOST_PHOTOS);
}

// ---------------------------------------------------------------- what is asked, and what is answered

/** What both looks are told alike: what is no damage, which part each name means, the signs, and what never to report. */
const NO_DAMAGE = `Never damage: dust, sand, mud, water, bird droppings, reflections, shadows, glare, blur, watermarks, stickers, tape, writing or paper on the glass, tinted glass, protective film, a missing plate, black or unpainted plastic parts, accessories, a door, bonnet or boot left open.`;
const PARTS_MEANT = `"fender" is the panel over a front wheel, "quarter_panel" the one over a rear wheel, "boot" the lid or gate at the rear, "small_light" a fog light or an indicator, "front_structure" and "rear_structure" the metal behind the bumpers, "headliner" the lining under the roof.`;
const ENDING = `signs: "burnt" (by a fire), "stripped" (its engine, doors, seats or several wheels were taken off), "faded_paint" (the paint of whole panels is faded or peels off), "rust" (holes or large patches of rust). Empty if none.

subject: "car" (also a van, an SUV or a pick-up), "other_vehicle" (a motorbike, bus, truck, boat or machine), or "nothing" if no photo shows a vehicle.

Do not report what a plate, a document or a sign says, nor anything about people.`;

/** What the model is told, the same for every car. */
export const ASKED = `You are shown photos of one used vehicle that is for sale at an auction. Report the damage they show, so that its repairs can be priced.

All the photos are of the same vehicle, from several sides. Other vehicles may stand around it: judge only the one each photo is about.

Look at each outer part in turn: bumpers, grille, lamps, bonnet, wings, doors, boot, roof, glass, mirrors, wheels. Damage is a dent, a fold, a crack, a tear, a piece that is missing, a part that hangs or sits crooked, a gap that is wider at one end. Report it only where a photo shows it: many of these vehicles have none, and an empty answer is a good answer.
${NO_DAMAGE}

seen: the sides that the photos show well enough to say whether they are damaged. A photo taken from a corner shows an end and a side. "cabin": the seats and the dashboard. "engine": the open engine bay.

hits: each end or side that was hit in an accident and still shows it, even if a single part there is broken.
- hard, as soon as one of these shows: the metal, the radiator or the wiring behind the outer parts, because a bumper or a lamp is torn off or gone; a bonnet, wing, door, quarter panel, boot lid, pillar or roof that is folded, torn or crushed; a wheel pushed out of its place; an airbag that went off.
- light: only outer parts are broken, cracked, pushed in, loose or crooked (bumper, grille, lamp, trim), or a panel is dented or no longer closes flush.
Scratches, scuffs and small dents alone are no hit: they go under parts only.

parts: each damaged part once, even when several photos show it. "count" is how many of that part are damaged (both headlights broken: 2).
- marked: scratched or dented, can be repaired and painted. For a headlight: cloudy or yellow. For the windshield: a small chip.
- broken: cracked, torn, crushed or badly bent, a new one is needed. For a seat or the headliner: torn.
- missing: it is not there.
- loose: it hangs, or no longer lines up with the parts around it.
${PARTS_MEANT}

airbags: how many airbags that went off can be seen; 0 if none.

${ENDING}`;

/**
 * What the better model is told of a car the first look finds hit hard, or sound where its house declares a hit: that look sometimes takes a
 * reflection for a dent, or passes over a bumper torn at its far end. This one says first what each photo shows, then points at each
 * damage it names.
 */
export const ASKED_AGAIN = `You are shown photos of one used vehicle that is for sale at an auction. Report the damage they show, so that its repairs can be priced: a buyer is told to pay for each part you name. Many of these vehicles have no damage, and an empty list is then the right answer.

The photos are numbered from 1, in the order they are given. All are of the same vehicle. Other vehicles may stand around it: judge only the one each photo is about.

views: for each photo, in order, what it shows. From outside: "front", "front_left", "front_right", "left", "right", "rear", "rear_left", "rear_right" (the corners show an end and a side), "close" (one wheel, one panel, the roof from near). "engine": the engine bay, with the bonnet up. "cabin": the seats, the dashboard, the lining. "other": a sticker, a document, keys, anything else.

parts: each damaged part once, even when several photos show it. Look at each outer part in turn: bumpers, grille, lamps, bonnet, wings, doors, boot, roof, glass, mirrors, wheels. Name a part only when you can point at its damage in a photo.
${NO_DAMAGE}
With the bonnet up, the front of any vehicle looks taken apart: its lamps, its grille and the metal behind them show although nothing is damaged. Judge the bonnet, the bumper, the lamps and the wings from photos taken with the bonnet down.
"photo" is the number of the photo that shows the damage best. "count" is how many of that part are damaged (both headlights broken: 2).
- scratched: scratches, scuffs, chips or small dents, to be repaired and painted. For a headlight: cloudy or yellow. For the windshield: a small chip.
- dented: pushed in or creased over more than the size of a hand, but whole.
- loose: it hangs, or no longer lines up with the parts around it.
- broken: cracked, torn, crushed or folded, a new one is needed. For a seat or the headliner: torn.
- missing: it is not there.
${PARTS_MEANT}

airbags: how many airbags that went off can be seen; 0 if none. An airbag that went off is an empty bag of white or cream cloth hanging from the middle of the steering wheel, from the dashboard, from the side of a seat or along the top of the doors. A cover on the steering wheel, gloves, cloths, paper, or the plastic film on the seats are none.

hits: each end or side that was hit in an accident and still shows it, as the parts above tell. Scratches, scuffs and small dents alone are no hit.
- hard, when one of these shows: the metal, the radiator or the wiring behind the outer parts, because a bumper or a lamp is torn off or gone; a bonnet, wing, door, quarter panel, boot lid, pillar or roof that is folded, torn or crushed; a wheel pushed out of its place; an airbag that went off.
- light, when none of these shows, but an outer part is cracked, torn, loose or gone (bumper, grille, lamp, trim), or a panel is clearly pushed in.

${ENDING}`;

const list = (values: readonly string[]) => ({ type: 'array', items: { type: 'string', enum: [...values] } });
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

/** The shape of the first look's answer. */
export const ANSWER = object({
  subject: { type: 'string', enum: [...SUBJECTS] },
  seen: list(SIDES),
  hits: { type: 'array', items: object({ place: { type: 'string', enum: [...HIT_ON] }, force: { type: 'string', enum: [...FORCES] } }) },
  parts: {
    type: 'array',
    items: object({ part: { type: 'string', enum: PART_NAMES }, state: { type: 'string', enum: [...STATES] }, count: { type: 'integer' } }),
  },
  airbags: { type: 'integer' },
  signs: list(SIGNS),
});

/** And of the second's, in the order it has to think: what each photo shows, the parts and the photo each is seen in, then what hit the car. */
export const ANSWER_AGAIN = object({
  subject: { type: 'string', enum: [...SUBJECTS] },
  views: list(VIEW_NAMES),
  parts: {
    type: 'array',
    items: object({
      part: { type: 'string', enum: PART_NAMES },
      state: { type: 'string', enum: [...STATES_AGAIN] },
      count: { type: 'integer' },
      photo: { type: 'integer' },
    }),
  },
  airbags: { type: 'integer' },
  hits: { type: 'array', items: object({ place: { type: 'string', enum: [...HIT_ON] }, force: { type: 'string', enum: [...FORCES] } }) },
  signs: list(SIGNS),
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const among = <T extends string>(values: readonly T[], v: unknown): v is T => typeof v === 'string' && (values as readonly string[]).includes(v);
const arrayOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const whole = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.round(v))) : 0);

/** The states of a part, the one that takes the dearest repair last. */
const WORST: readonly PartState[] = ['marked', 'loose', 'broken', 'missing'];
const AIRBAGS = 8;

/**
 * What an answer says, of the first look or of the second, each word one of those asked for, each part once; null when the photos show no
 * car, or the answer is not one. What it says of a place its own words call for is set right: metal bent behind a bumper, or an airbag that
 * went off, make a hard hit.
 */
export function sightOf(answer: unknown, photos: number, sharp: boolean): Sight | null {
  if (!isObj(answer) || answer.subject !== 'car') return null;
  // The first look says which sides it sees; the second what each photo shows, and the sides follow.
  const again = Array.isArray(answer.views);
  const seen = new Set<Side>(again ? arrayOf(answer.views).flatMap((v) => (among(VIEW_NAMES, v) ? VIEWS[v] : [])) : arrayOf(answer.seen).filter((x): x is Side => among(SIDES, x)));
  const parts = new Map<Part, { state: PartState; n: number }>();
  for (const p of arrayOf(answer.parts)) {
    if (!isObj(p) || !among(PART_NAMES, p.part)) continue;
    const state = p.state === 'scratched' || p.state === 'dented' ? 'marked' : p.state;
    if (!among(STATES, state)) continue;
    const n = Math.max(1, whole(p.count, ruleOf(p.part).most));
    const was = parts.get(p.part);
    // The same part twice, in two states: as many as both say, and the worse of the two for all.
    if (!was) parts.set(p.part, { state, n });
    else parts.set(p.part, { state: WORST.indexOf(state) > WORST.indexOf(was.state) ? state : was.state, n: Math.min(ruleOf(p.part).most, was.n + n) });
  }
  const airbags = whole(answer.airbags, AIRBAGS);
  const on = new Map<(typeof HIT_ON)[number], Force>();
  for (const h of arrayOf(answer.hits)) if (isObj(h) && among(HIT_ON, h.place) && among(FORCES, h.force)) on.set(h.place, on.get(h.place) === 'hard' ? 'hard' : h.force);
  for (const [part, place] of [['front_structure', 'front'], ['rear_structure', 'rear']] as const) if (parts.has(part)) on.set(place, 'hard');
  // An airbag opens at the front first.
  if (airbags && ![...on.values()].includes('hard')) on.set([...on.keys()][0] ?? 'front', 'hard');
  const hits: Sight['hits'] = [];
  for (const [place, force] of on) {
    if (place !== 'left' && place !== 'right') {
      hits.push({ place, force });
      continue;
    }
    const side = hits.find((h) => h.place === 'side');
    if (!side) hits.push({ place: 'side', force });
    else Object.assign(side, { n: 2, force: side.force === 'hard' || force === 'hard' ? 'hard' : 'light' });
  }
  // What is told of a side was seen on it.
  for (const place of on.keys()) seen.add(place);
  return {
    photos,
    sharp,
    seen: SIDES.filter((s) => seen.has(s)),
    hits,
    parts: [...parts].map(([part, p]) => ({ part, ...p })),
    airbags,
    signs: SIGNS.filter((s) => arrayOf(answer.signs).includes(s)),
    ...(again ? { sure: true as const } : {}),
  };
}

/**
 * Whether the photos tell whether that end of the car was hit: a hit shows there; or both its corners do, and both sides of the car. A
 * photo taken from one corner says nothing of the other, and a house often shows the good one first.
 */
export const shows = (s: Sight, place: Place): boolean =>
  s.hits.some((h) => h.place === place) ||
  (place === 'roof' ? s.seen.includes('roof') : s.seen.includes('left') && s.seen.includes('right') && (place === 'side' || s.seen.includes(place)));
/** They show something of its outside: not its cabin or its engine alone. */
export const showsBody = (s: Sight): boolean => s.hits.length > 0 || s.seen.some((x) => x !== 'cabin' && x !== 'engine');
/** They show the car all around. */
export const showsAll = (s: Sight): boolean => (['front', 'rear', 'left', 'right'] as const).every((x) => s.seen.includes(x));

/**
 * The repairs these photos tell of by themselves, needed or not: what cars of its age usually need adds nothing to them. Those of parts a
 * car has on every side, once all of them are seen; those only small marks call for, once the photos are sharp enough.
 */
export function toldBy(s: Sight): RepairOp[] {
  const front = s.seen.includes('front');
  const all = showsAll(s);
  const cabin = s.seen.includes('cabin') && s.sharp;
  return [
    ...(front ? (['bonnet', 'grille', 'headlight', 'windshield'] as const) : []),
    ...(front && s.sharp ? (['headlight_restore', 'windshield_chip'] as const) : []),
    ...(all ? (['bumper_new', 'fender', 'door_new', 'boot_lid', 'quarter_panel', 'taillight', 'small_light', 'rear_glass', 'door_glass', 'mirror', 'rim'] as const) : []),
    ...(all && s.sharp ? (['bumper', 'bumper_refit', 'panel_paint', 'faded_paint', 'full_paint', 'rust', 'rim_paint'] as const) : []),
    ...(cabin ? (['seat', 'headliner', 'dashboard', 'airbag'] as const) : []),
  ];
}
