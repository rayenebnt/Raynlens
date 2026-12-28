// The cars for a version of the extension, or a page of the site left open, from before what they now hold.
// - From before the repairs of December 2026, it has no name for the repairs, the classes of cars and the reason for a low confidence
//   that came with them, and stops at the first one it meets. It does not say REPAIRS_PARAM (prototype/src/lib/repair-ops.ts) in what it
//   asks: it then gets the same amounts, with the repairs it knows. To take out with that parameter once nobody has the extension's
//   0.4.0 any more.
// - From before Copart's cars were on the site, it would show their sale as one held in a hall. It does not say HOUSES_PARAM
//   (prototype/src/lib/lot.ts): it gets the cars of the other houses. To take out once nobody has the extension's 0.5.0 any more.
import { REPAIRS_PARAM, type CarClass, type RepairOp } from '../../prototype/src/lib/repair-ops.ts';
import { HOUSES_PARAM, type SnapshotLot } from '../../prototype/src/lib/lot.ts';

const KNOWN: ReadonlySet<RepairOp> = new Set<RepairOp>([
  'tyre', 'rim', 'faded_paint', 'panel_paint', 'bumper', 'bumper_new', 'bumper_refit', 'windshield', 'windshield_chip', 'headlight', 'headlight_restore',
  'taillight', 'warning', 'engine', 'ignition', 'oil_leak', 'alternator', 'electrical', 'engine_mount', 'head_gasket', 'cooling', 'gearbox', 'gearbox_service',
  'gearbox_leak', 'ac', 'ac_recharge', 'shocks', 'arm_bushes', 'ball_joint', 'link_rods', 'tie_rod_ends', 'rack_boots', 'cv_boot', 'steering_rack', 'brake_fluid',
  'brakes', 'caliper', 'battery', 'exhaust', 'seat', 'headliner', 'window', 'fuel_tank', 'diagnosis',
]);
/** The class each new one was in. */
const CLASS_WAS: Partial<Record<CarClass, CarClass>> = { E: 'B', G: 'D', L: 'D' };

/** A car as such a version can show it. */
export function older<L extends Pick<SnapshotLot, 'repairs' | 'resale'>>(l: L): L {
  const { repairs: r, resale } = l;
  const notes = resale.notes.includes('wreck') ? [...new Set(resale.notes.map((n) => (n === 'wreck' ? ('condition' as const) : n)))] : null;
  const known = <T extends { op: RepairOp }>(list: T[]) => list.filter((x) => KNOWN.has(x.op));
  const repairs = r && { ...r, class: CLASS_WAS[r.class] ?? r.class, lines: known(r.lines), ...(r.usual ? { usual: known(r.usual) } : {}) };
  return { ...l, repairs, ...(notes ? { resale: { ...resale, notes } } : {}) };
}

/** Whether a request comes from a version that does not know the repairs of today: `search`, the end of its address. */
export const isOld = (search: string): boolean => !search.includes(REPAIRS_PARAM);

/** The cars of the site for the version a request comes from, and a name for them (one copy never stands for another); null when it
 *  knows all they hold. */
export function siteFor(search: string): {
  name: string;
  of<L extends Pick<SnapshotLot, 'house' | 'repairs' | 'resale'>>(lots: L[]): L[];
  /** The sales followed live, by their houses. */
  halls<H extends { house: string }>(now: H[]): H[];
} | null {
  const old = isOld(search);
  if (!old && search.includes(HOUSES_PARAM)) return null;
  return {
    name: old ? 'old-' : 'five-',
    of: (lots) => {
      const known = lots.filter((l) => l.house !== 'cp');
      return old ? known.map(older) : known;
    },
    halls: (now) => now.filter((h) => h.house !== 'cp'),
  };
}
