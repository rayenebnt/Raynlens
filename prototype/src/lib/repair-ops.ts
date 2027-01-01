/**
 * The repairs Raynlens prices, by the part of the car they are told under, and the classes of cars they are priced for. The
 * collector finds what a car needs and prices it (collector/src/repairs.ts, repair-prices.ts); the site and the extension name
 * the repairs (i18n-rep.ts) and add them up by part of the car.
 */
export const FAMILIES = {
  body: [
    'panel_paint', 'bumper', 'bumper_new', 'bumper_refit', 'bonnet', 'fender', 'door_new', 'boot_lid', 'quarter_panel', 'grille', 'crash_bar',
    'front_panel', 'rear_panel', 'chassis', 'rust', 'faded_paint', 'full_paint', 'struts',
  ],
  glass: [
    'windshield', 'windshield_chip', 'rear_glass', 'door_glass', 'headlight', 'headlight_restore', 'taillight', 'small_light', 'bulb', 'mirror',
    'mirror_glass', 'wiper',
  ],
  safety: [
    'airbag', 'srs', 'seat_belt', 'horn',
  ],
  engine: [
    'start', 'engine', 'engine_repair', 'head_gasket', 'ignition', 'oil_leak', 'engine_mount', 'cooling', 'radiator', 'radiator_fan', 'fuel_pump',
    'fuel_tank', 'exhaust', 'catalytic', 'gearbox', 'gearbox_new', 'gearbox_service', 'gearbox_leak', 'clutch', 'propshaft', 'differential',
    'battery', 'alternator', 'starter', 'electrical', 'warning', 'key', 'flood', 'diagnosis',
  ],
  running: [
    'shocks', 'shock_mounts', 'air_suspension', 'arm_bushes', 'ball_joint', 'link_rods', 'leaf_springs', 'subframe', 'wheel_bearing', 'cv_boot',
    'steering_rack', 'power_steering', 'tie_rod_ends', 'rack_boots', 'alignment', 'brakes', 'brake_fluid', 'caliper', 'abs', 'hand_brake',
  ],
  wheels: [
    'tyre', 'rim', 'rim_paint', 'spare_wheel',
  ],
  cabin: [
    'ac', 'ac_recharge', 'condenser', 'window', 'door_handle', 'sunroof', 'audio', 'parking_sensor', 'seat', 'headliner', 'dashboard', 'door_panel',
    'steering_wheel', 'gear_knob', 'sun_visor', 'trim', 'interior_clean', 'mats',
  ],
} as const;

/** Damage no price covers, as the photos of a car show it: kept among its defects, beside those its house names. */
export const HEAVY_SEEN = { burnt: 'Burnt, in its photos', stripped: 'Stripped of its parts, in its photos' } as const;
const SEEN_WORDS: ReadonlySet<string> = new Set(Object.values(HEAVY_SEEN));
export const isHeavySeen = (defect: string): boolean => SEEN_WORDS.has(defect);

export type RepairFamily = keyof typeof FAMILIES;
export type RepairOp = (typeof FAMILIES)[RepairFamily][number];

const FAMILY = new Map<string, RepairFamily>(
  (Object.entries(FAMILIES) as [RepairFamily, readonly RepairOp[]][]).flatMap(([family, ops]) => ops.map((op) => [op, family] as const)),
);
/** This version knows the repair: a newer server may send another one. */
export const isRepairOp = (op: string): op is RepairOp => FAMILY.has(op);
/** The part of the car a repair is told under. */
export const familyOf = (op: RepairOp): RepairFamily => FAMILY.get(op) ?? 'engine';

/**
 * A small cars (Sunny, Corolla, Elantra), B mid-size saloons, SUVs and vans (Camry, Altima, X-Trail), C large four-wheel drives
 * and pick-ups (Land Cruiser, Patrol, Hilux, Tahoe), E other American and European makes (Ford, Chevrolet, Jeep, Volkswagen,
 * Peugeot), D Japanese, Korean and American premium makes (Lexus, Infiniti, Genesis, Cadillac), G German and other European
 * premium makes (Mercedes, BMW, Audi, Volvo), L luxury (Range Rover, Porsche, Maserati, Bentley), with the sports versions and the
 * largest models of the others (BMW M, AMG, Audi RS, an S-Class, a Corvette).
 */
export const CLASSES = ['A', 'B', 'C', 'E', 'D', 'G', 'L'] as const;
export type CarClass = (typeof CLASSES)[number];

/** The repairs of a part of the car, and what they come to. */
export interface FamilyRow<T> {
  family: RepairFamily;
  cost: number;
  lines: T[];
}
/** Repairs by part of the car: the dearest part first, and in each its dearest repair first. */
export function byFamily<T extends { op: RepairOp; cost: number }>(lines: readonly T[]): FamilyRow<T>[] {
  const rows = new Map<RepairFamily, FamilyRow<T>>();
  for (const l of lines) {
    const family = familyOf(l.op);
    const row = rows.get(family) ?? { family, cost: 0, lines: [] };
    rows.set(family, { family, cost: row.cost + l.cost, lines: [...row.lines, l] });
  }
  return [...rows.values()].map((r) => ({ ...r, lines: [...r.lines].sort((a, b) => b.cost - a.cost) })).sort((a, b) => b.cost - a.cost);
}

/** Said in the address of what the site and the extension read from the server: they know the repairs and the classes above. A version
 *  from before them does not say it, and gets what it knows (server/src/older.ts). */
export const REPAIRS_PARAM = 'repairs=2';

/** Cars out of ten; one and nine at the ends, unless all of them did. */
export const ofTen = (share: number) => Math.max(1, Math.min(share < 1 ? 9 : 10, Math.round(share * 10)));

/** A usual repair (lib/lot.ts UsualRepair) as it counts: how many cars out of ten needed it, what it costs each time, and what that
 *  adds for this car. */
export interface UsualPart {
  op: RepairOp;
  inTen: number;
  cost: number;
  adds: number;
}

/**
 * What the usual repairs of a group come to, line by line, the dearest first: each its price times the cars out of ten that needed it, so
 * that anyone can check it, then the rest of the `total`: all the rarer ones together. Rounded shares may come to a little more than the
 * total: the exact ones then, and never more than it.
 */
export function usualParts(usual: readonly { op: RepairOp; share: number; cost: number }[], total: number): { rows: UsualPart[]; rest: number } {
  const sum = (amounts: number[]) => amounts.reduce((s, n) => s + n, 0);
  const at = (part: (share: number) => number) => usual.map((u) => Math.max(50, Math.round((part(u.share) * u.cost) / 50) * 50));
  let adds = at((share) => ofTen(share) / 10);
  if (sum(adds) > total) adds = at((share) => share);
  const over = sum(adds) / Math.max(1, total);
  if (over > 1) adds = adds.map((n) => Math.floor(n / over / 50) * 50);
  return {
    rows: usual
      .map((u, i) => ({ op: u.op, inTen: ofTen(u.share), cost: u.cost, adds: adds[i]! }))
      .filter((r) => r.adds > 0)
      .sort((a, b) => b.adds - a.adds),
    rest: Math.max(0, total - sum(adds)),
  };
}
