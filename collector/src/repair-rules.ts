// What the remarks of an inspection report call for: one rule for each item of the form, which says which repairs the
// inspector's words ask, how many of each, and what is only wear or an old repair. The prices come after (repairs.ts).
import type { Report, ReportItem } from './report.ts';
import type { RepairOp } from './repair-prices.ts';
import { readable } from './repair-words.ts';

export type RepairKind = 'fix' | 'check';
export type NotedWhy = 'wear' | 'past';
export type RepairRisk = 'flood' | 'no_start' | 'no_engine' | 'chassis';

export interface Found {
  op: RepairOp;
  kind: RepairKind;
  /** Units repaired: tyres, pairs of shocks, panels. A range when nothing says how many. */
  qty: [number, number];
  /** The units to expect, when they are not the middle of that range. */
  units?: number;
  /** For a check: how likely the repair is, 0 to 1. Absent when the inspector could not try the part: then as often as on the
   *  cars whose part was tried (repairs.ts). */
  odds?: number;
  /** The car sits low: on the makes that ride on air, it is that air that leaks, not the shocks. */
  low?: true;
}

export interface NotedLine {
  code: string;
  item: string;
  /** The inspector's words, as written. */
  words: string;
  why: NotedWhy;
}

interface Ctx {
  /** The year of the inspection, to tell a tyre's age. */
  year: number | null;
  /** The car had current: its battery is there and its engine started. */
  power: boolean;
}
interface Out {
  found: Found[];
  noted?: NotedWhy | undefined;
  risks?: RepairRisk[];
}
type Rule = (r: string, ctx: Ctx) => Out;

const one: [number, number] = [1, 1];
export const fix = (op: RepairOp, qty: [number, number] = one, units?: number): Found => ({ op, kind: 'fix', qty, ...(units === undefined ? {} : { units }) });
/** What has to be looked at: `odds` that it needs repair, when a sign tells it; none for a part nobody could try. */
export const check = (op: RepairOp, odds?: number, qty: [number, number] = one): Found => ({ op, kind: 'check', qty, ...(odds === undefined ? {} : { odds }) });
/** Something is wrong, and the part named is one of the two or three it may come from. */
const SIGN = 0.5;
/** The same when the usual cause is something small. */
const SLIGHT = 0.25;

// ---------------------------------------------------------------- the words

const NOT_CHECKED = /\bNOT\s+(CHE|TEST)\w*/;
const PAST = /\bRE-?PAINT\w*|\bRE-?PAIRED\b|\bRE-?FITTED\b|\bREPLACED\b|\bCHANGED\b|\bRE-?WELDED\b|\bREWEDLED\b/;
const CRACK = /\bCRACK\w*/;
const DRY = /\bDRY\s+CRACK\w*/;
const GONE = /\bMISS(ING|ED)?\b|\bREMOVED\b/;
const HURT = /\bDAMAG\w*|\bBROKEN\b|\bTORN\b|\bCUT\b|\bCRACK\w*|\bHOLES?\b|\bMELT\w*/;
const BENT = /\bBEN[DT]\b|\bKINK\w*/;
const LEAK = /\bLEAK\w*|\bOIL\s+WET\b|\bSIGN\s+OF\s+OIL\b/;
const IDLE = /\bNOT\s+(WORK|FUNCTION|OPERAT|CHARG)\w*|\bDEAD\b|\bDEFECTIVE\b|\bINOPERATIVE\b|\bMALF\w*|\bFAULTY?\b/;
const STUCK = /\bSTUCK\b|\bJAM\w*|\bNOT\s+(OPEN|CLOS)\w*/;
const MINOR = /\bMINOR\b|\bSLIGHT(LY)?\b/;
/** Too far gone to be put right: the part is changed. */
const BADLY = /\bBADLY\b|\bHEAV[EI]LY\b|\bTOTAL+Y\b|\bCOMPLETELY\b|\bBROKEN\b|\bDETACHED\b/;
const PORTION = /\bPORT(ION|IO|ON|N)?\b/;
export const FLOOD = /\bFLOOD\w*|\bWATER\s+EFFECT\w*/;
const ELECTRIC = /\bEL\w*TRIC\w*\s+(ISSUE|PROBLEM|FAULT|NOT\s+WORK)/;

/** Small parts that hang on others: a missing cap, badge or cover is not a bumper, a door or a mirror to repair. */
const SMALL =
  /\bCOVERS?\b|\bCAPS?\b|\bCASE\b|\bC?HOOK\b|\bLOGO\b|\bEMBLEM\b|\bBADGE\b|\bWASHER\b|\bREFLECTOR\b|\bMOU?LDING\b|\bSPOILER\b|\bHINGE\w*|\bSTRIP\b|\bCHROME\b|\bSKIRTS?\b|\bLINERS?\b|\bBRACKETS?\b|\bCLIPS?\b|\bTABS?\b|\bHOLDERS?\b|\bSHADE\b|\bLID\b|\bFLAP\b|\bRUBBER\b|\bBE+DING\b|\bCARRI[EO]R\b|\bANTENNA\b|\bCURTAINS?\b|\bGLOVE?\s*BOX\b|\bCONSOLE\b|\bGRAB\s+HAND\w*|\bSTAND\b|\bSTICK\b|\bSCREWS?\b|\bNUTS?\b|\bBOLTS?\b|\bSTICKER\b/;

/** The state a part is in. A piece of a remark that tells none goes with the next: "front left, rear both sides damaged". */
const STATE =
  /\bNOT?\b|DAMAG|CRACK|\bMISS|REMOVED|BROKEN|\bTORN\b|\bCUT\b|LOOSE|FADED|WORN|DENT|\bBEN[DT]|KINK|RUST|HOLE|WEAK|LEAK|STUCK|DIRTY|MELTED|SCRATCH|MISALIGN|BULG|NOISY|HARD|DETACHED|DISCONNECT|BURN|\bOPEN|REPAIR|REPAINT|REFIT|REPLACED|REWELD|CHANGED|MODIFIED|EXTRA|TINT|STICKER|\bOK\b/;

/** Where inspectors leave out the comma between two parts: "SMALL CRACK TRIM MISSING". */
const NEXT =
  /\b(DAMAGED?|CRACK(?:ED)?|MISSING|BROKEN|LOOSE|CUT|DENT|BEN[DT]|TORN|FADED|WEAK|OPEN|WORKING|PROPERLY|REPAIRED|REPAINTED|REFITTED)\s+(?=(?:LOGO|GRILL|TOW|FRONT|REAR|LEFT|RIGHT|LOWER|UPPER|OUTER|INNER|BOTH|COVER|CAP|SENSOR|FOG|GRAB|HUB|CURTAIN)\b)/g;
/** The pieces of a remark, each with the state it tells. */
function pieces(r: string): string[] {
  const out: string[] = [];
  let held = '';
  // How a part was held back in place ("FIXED WITH TAPE") names no other part.
  const list = r.replace(/\bFIX(ED|ING)?\s+(BY|WITH)\s+\w+(\s+ONLY)?/g, ' ').replace(NEXT, '$1, ');
  for (const piece of list.split(/[,.;&/]+|\bAND\b/)) {
    const p = `${held} ${piece.trim()}`.trim();
    if (STATE.test(p)) {
      out.push(p);
      held = '';
    } else held = p;
  }
  if (held) out.push(out.length ? `${out.pop()} ${held}` : held);
  return out;
}

/** How many sides or corners words name: "front both sides" 2, "rear left" 1, "right side both" 2, none 0. */
function named(piece: string): number {
  if (/\bALL\b/.test(piece)) return 4;
  let n = 0;
  const two = () => {
    n += 2;
    return ' ';
  };
  const rest = piece.replace(/\b(LEFT|RIGHT)(\s+SIDE)?\s+BOTH\b|\bBOTH\s+(LEFT|RIGHT)\b|\bBOTH\b/g, two);
  return n + (rest.match(/\b(LEFT|RIGHT)\b/g) ?? []).length;
}

/** The units in a state, over the pieces of a remark: the sides it names, `most` at most, or `none` when it names none.
 *  Null when no piece is in that state. */
function units(list: string[], state: (piece: string) => boolean, most: number, none: [number, number] = one): [number, number] | null {
  const hit = list.filter(state);
  if (!hit.length) return null;
  const n = Math.min(
    most,
    hit.reduce((sum, p) => sum + named(p), 0),
  );
  return n ? [n, n] : none;
}

const either =
  (...res: RegExp[]) =>
  (piece: string) =>
    res.some((re) => re.test(piece));
/** The part is missing, broken, cut or cracked. */
const bad = either(GONE, HURT);
/** A small part of it is. */
const smallBad = (piece: string) => SMALL.test(piece) && bad(piece) && !PAST.test(piece);

const FINE = /^\W*((VISUAL|CONDITION)\s+)?(CHECK\s+)?(OK|GOOD|NORMAL)\W*$/;
/** What a remark that calls for no repair is: an old repair, wear, or nothing worth telling. */
const rest = (r: string): NotedWhy | undefined => (!r || FINE.test(r) ? undefined : PAST.test(r) ? 'past' : STATE.test(r.replace(/\bOK\b|\bNOT\s+VISIBLE\b/g, '')) && !NOT_CHECKED.test(r) ? 'wear' : undefined);
/** What a rule found; with nothing, what the remark is. */
const say = (found: Found[], r: string, risks?: RepairRisk[]): Out => ({ found, ...(found.length ? {} : { noted: rest(r) }), ...(risks?.length ? { risks } : {}) });

// ---------------------------------------------------------------- wheels

/** The UAE standard for tyres: five years from the date of manufacture. */
export const TYRE_LIFE_YEARS = 5;

/**
 * Tyres: replaced when made five years or more before the inspection, or cracked, expired, worn or damaged; two per axle
 * unless one side is named. The dry cracks of a younger tyre are age.
 */
const tyres: Rule = (r, { year }) => {
  const made = [...r.matchAll(/\b(19[89]\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
  const old = year === null ? [] : made.filter((y) => year - y >= TYRE_LIFE_YEARS);
  const worn = (HURT.test(r) && !DRY.test(r)) || GONE.test(r) || /\bEXPIR\w*|\bWORN\b|\bBALD\b|\bPUNCTURE\w*|\bFLAT\b|\bBULGED?\b/.test(r);
  if (!old.length && !worn) return { found: [], noted: DRY.test(r) ? 'wear' : undefined };
  // "LEFT SIDE 2019 & RIGHT SIDE 2023": a year for each side, and only the old one replaced.
  if (made.length >= 2 && /\bLEFT\b/.test(r) && /\bRIGHT\b/.test(r))
    return { found: [fix('tyre', worn ? [Math.max(1, old.length), 2] : [old.length, old.length])] };
  return { found: [fix('tyre', named(r) === 1 ? one : [2, 2])] };
};

/** A rim bent or cracked is repaired; dents and scratches on its edge are for its look only. */
const rims: Rule = (r) => {
  if (/\bJAM\w*/.test(r)) return { found: [fix('caliper')] };
  const list = pieces(r);
  const found: Found[] = [];
  const bent = units(list, either(BENT, CRACK, /\bBROKEN\b/), 4, [1, 2]);
  if (bent) found.push(fix('rim', bent));
  else if (/\bDENTS?\b|\bPEEL\w*|\bCORRO\w*/.test(r) && !MINOR.test(r)) found.push(fix('rim_paint', units(list, either(/\bDENTS?\b|\bPEEL\w*|\bCORRO\w*/), 4, [1, 4])!));
  if (list.some(smallBad)) found.push(fix('trim'));
  return say(found, r);
};
const spare: Rule = (r) => {
  const list = pieces(r);
  if (list.some((p) => (GONE.test(p) || (/\bTYRE\b|\bTIRE\b/.test(p) && HURT.test(p) && !DRY.test(p))) && !SMALL.test(p))) return { found: [fix('spare_wheel')] };
  return say(list.some(smallBad) ? [fix('trim')] : [], r);
};

// ---------------------------------------------------------------- body

/** The whole body, in one remark. Rust and dents are repaired and painted; a faded paint is polished, a peeling one painted. */
const paint: Rule = (r) => {
  if (/\bPEEL\w*|\b(BADLY|FULLY|TOTAL+Y)\s+FADED\b/.test(r)) return { found: [fix('full_paint')] };
  const found: Found[] = [];
  if (/\bFADED?\b|\bFADING\b/.test(r)) found.push(fix('faded_paint'));
  if (/\bRUST\w*/.test(r) || (/\bDENTS?\b/.test(r) && !/\bMINOR\s+(BODY\s+)?DENTS?\b/.test(r))) found.push(fix('panel_paint', [1, 2]));
  return say(found, r);
};

/** The locks and the gas struts of a door, a bonnet or a boot. */
function hung(list: string[], r: string, doors: boolean, ctx: Ctx): Found[] {
  const found: Found[] = [];
  const lock = /\b(LOCK|HANDLE|LEVER|RELEAS\w*|CABLE|BUTTON|SWITCH)\b/;
  const shut = units(list, (p) => (lock.test(p) && (bad(p) || IDLE.test(p)) && !/\bCOVERS?\b|\bAUTO\b/.test(p)) || (STUCK.test(p) && (ctx.power || /\bNOT\s+CLOS/.test(p) || doors)), 4);
  if (shut) found.push(fix('door_handle', doors ? shut : one));
  if ((/\bSHOCK\w*|\bSTAY\b/.test(r) && (/\bWEAK\b/.test(r) || IDLE.test(r) || bad(r))) || (/\bAUTO\b/.test(r) && (IDLE.test(r) || bad(r)))) found.push(fix('struts'));
  return found;
}
/**
 * A panel of the body: a dent, rust or damage is repaired and painted; missing, badly damaged or holed by rust, the panel is
 * changed (`anew`, from the words: a front wing is bolted, a rear one welded).
 */
const panel =
  (anew: (piece: string) => RepairOp, most = 1): Rule =>
  (r, ctx) => {
    const list = pieces(r);
    const own = list.filter((p) => !SMALL.test(p) && !/\bGRILL\w*|\bSHOCK\w*|\bSTAY\b|\bLOCK\b|\bHANDLE\b|\bLEVER\b|\bRELEAS\w*|\bCABLE\b|\bSWITCH\b/.test(p));
    const lost = (p: string) => (GONE.test(p) || (BADLY.test(p) && either(HURT, BENT, /\bDENTS?\b/)(p)) || (/\bRUST\w*/.test(p) && /\bHOLES?\b/.test(p))) && !/\bSTICKER\b/.test(p);
    const found: Found[] = [];
    const gone = own.filter(lost);
    if (gone.length) found.push(fix(anew(gone.join(' ')), units(gone, () => true, most)!));
    const hurt = units(own.filter((p) => !lost(p)), (p) => either(HURT, BENT, /\bDENTS?\b|\bRUST\w*|\bBULGED?\b/)(p) && !MINOR.test(p), most);
    if (hurt) found.push(fix('panel_paint', hurt));
    found.push(...hung(list, r, most > 1, ctx));
    if (list.some((p) => /\bGRILL\w*/.test(p) && bad(p) && !PORTION.test(p))) found.push(fix('grille'));
    if (list.some(smallBad)) found.push(fix('trim'));
    return say(found, r);
  };
const wings = panel((p) => (/\bREAR\b/.test(p) && !/\bFRONT\b/.test(p) ? 'quarter_panel' : 'fender'), 4);

/**
 * A bumper: a damaged portion is repaired and painted; missing or badly damaged, it is changed, painted and fitted; misaligned,
 * it is refitted. With it, what stands in it or behind it: the grille, the parking sensors, the crash bar.
 */
const bumper: Rule = (r) => {
  const list = pieces(r);
  const around = /\bGRILL\w*|\bSENSORS?\b|\bFRAME\b|\bCRASH\b|\bFOG\b/;
  const own = list.filter((p) => !SMALL.test(p) && !around.test(p)).join(', ');
  const found: Found[] = [];
  const n: [number, number] = /\bFRONT\b/.test(own) && /\bREAR\b/.test(own) ? [2, 2] : one;
  if ((GONE.test(own) || BADLY.test(own)) && !PORTION.test(own)) found.push(fix('bumper_new', n));
  else if (GONE.test(own) || HURT.test(own) || (/\bDENTS?\b/.test(own) && !MINOR.test(own))) found.push(fix('bumper', n));
  else if (/\bMISALIGN\w*|\bLOOSE\b|\bDETACHED\b/.test(own)) found.push(fix('bumper_refit', n));
  if (list.some((p) => /\bGRILL\w*/.test(p) && (GONE.test(p) || (HURT.test(p) && !PORTION.test(p))) && !/\bBRACKETS?\b/.test(p))) found.push(fix('grille'));
  if (list.some((p) => /\bSENSORS?\b/.test(p) && (bad(p) || IDLE.test(p)))) found.push(fix('parking_sensor'));
  if (list.some((p) => /\bFRAME\b|\bCRASH\b/.test(p) && either(HURT, BENT, GONE)(p) && !PAST.test(p))) found.push(fix('crash_bar'));
  if (list.some((p) => smallBad(p) || (/\bGRILL\w*/.test(p) && PORTION.test(p) && HURT.test(p)))) found.push(fix('trim'));
  return say(found, r);
};

/** The parts behind the body's skin, by the words that name them, and what putting each right is. */
const BEHIND: [RegExp, RepairOp][] = [
  [/\bCHASSIS\b|\bPILLARS?\b|\bFIRE\s*WALL\b|\bCROSS\s*MEMBER\b/, 'chassis'],
  [/\bBUMPER\s+FRAME\b|\bCRASH\b/, 'crash_bar'],
  [/\bRADIATOR\b|\bBULK\s*HEAD\b|\bFENDER\s+FRAME\b|\bAPRON\b|\bFRONT\s+(PANEL|FRAME)\b/, 'front_panel'],
  [/\bQUARTER\s+PANEL\b|\bWHEEL\s+ARCH\b|\bROCKER\b|\bSIDE\s+PANEL\b/, 'quarter_panel'],
  [/\bBACK\s+PANEL\b|\bCOMPARTMENT\b|\bHOUSING\b|\bREAR\s+FLOOR\w*/, 'rear_panel'],
  [/\bFENDERS?\b/, 'fender'],
  // Under the doors: beaten and painted.
  [/\bRUNNING\s+BOARD\b/, 'panel_paint'],
];
/**
 * What an accident left behind the bumpers and the panels: bent, cracked or cut, it is straightened or changed; only dented, it
 * is a panel to beat. Said repaired, it is an old repair, and the state told after it is how that repair was left.
 */
const structure: Rule = (r) => {
  const found: Found[] = [];
  let done = false;
  for (const p of pieces(r)) {
    if (PAST.test(p)) {
      done = true;
      continue;
    }
    const parts = BEHIND.filter(([re]) => re.test(p)).map(([, op]) => op);
    if (smallBad(p) && !found.some((f) => f.op === 'trim')) found.push(fix('trim'));
    if ((!parts.length && done) || SMALL.test(p) || MINOR.test(p)) continue;
    if (either(HURT, BENT, GONE)(p) || (/\bRUST\w*/.test(p) && /\bWEAK\b/.test(p))) for (const op of parts.length ? parts : []) found.push(fix(op));
    else if (/\bDENTS?\b/.test(p) && parts.length) found.push(fix('panel_paint'));
    done = false;
  }
  return say(found, r, found.some((f) => f.op === 'chassis') ? ['chassis'] : undefined);
};

/** What hangs on the chassis is not the chassis. */
const ON_CHASSIS = /\bBRACKETS?\b|\bSUPPORTS?\b|\bSKIRTS?\b|\bCOVERS?\b/;
/** A chassis bent, cracked, or holed by rust: straightened or welded, and the first reason to fail the technical inspection. One
 *  repaired, dented or rusty on its surface is history; one said both repaired and bent may pass or not, as may a slight bend. */
const chassis: Rule = (r) => {
  const list = pieces(r);
  const own = list.filter((p) => !ON_CHASSIS.test(p));
  const unsound = own.filter(either(BENT, CRACK, /\bHOLES?\b|\bBROKEN\b|\bDETACHED\b|\bDAMAG\w*|\bWEAK\b/));
  const found: Found[] = [];
  // Its own part, said unsound: not the one said repaired.
  const now = unsound.filter((p) => !MINOR.test(p) && !PAST.test(p) && (!PAST.test(r) || /\bCHASSIS\b|\bSIDE\b|\bEXTENSION\b|\bMEMBER\b|\bFRONT\b|\bREAR\b/.test(p)));
  if (now.length) found.push(fix('chassis'));
  else if (unsound.length) found.push(check('chassis', unsound.every((p) => MINOR.test(p)) ? SLIGHT : SIGN));
  if (list.some((p) => /\bRADIATOR\b|\bBULK\s*HEAD\b/.test(p) && either(HURT, BENT, GONE)(p) && !MINOR.test(p) && !PAST.test(p))) found.push(fix('front_panel'));
  return say(found, r, found.some((f) => f.op === 'chassis') ? ['chassis'] : undefined);
};
/** The floor and the underside: dents and surface rust are age; holed or eaten by rust, they are welded. */
const underside: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  if (list.some((p) => (/\bHOLES?\b|\bWEAK\b/.test(p) && !SMALL.test(p)) || (/\bRUST\w*/.test(p) && /\bHEAV[EI]LY\b|\bBADLY\b/.test(p)))) found.push(fix('rust'));
  if (list.some((p) => /\bRADIATOR\b|\bBULK\s*HEAD\b/.test(p) && either(HURT, BENT, GONE)(p) && !MINOR.test(p) && !PAST.test(p))) found.push(fix('front_panel'));
  // The plastic covers under the engine and the floor.
  if (list.some((p) => /\bCOVER\w*/.test(p) && (GONE.test(p) || /\bDAMAG\w*|\bBROKEN\b|\bTORN\b/.test(p)))) found.push(fix('trim'));
  return say(found, r);
};

const bodyOther: Rule = (r, ctx) => {
  if (/\bBODY\s+LEVE[LR]\b/.test(r)) return shocks(r, ctx);
  if (/\bROLL\s*OVER\b/.test(r)) return { found: [check('chassis', SIGN)] };
  if (/\bQUARTER\s+GLASS\b/.test(r)) return glass(r, ctx);
  if (ELECTRIC.test(r)) return { found: [fix('electrical')] };
  const out = structure(r, ctx);
  return out.found.length ? out : say(pieces(r).some((p) => smallBad(p) || (/\bRUNNING\s+BOARD\b|\bSTEP\b/.test(p) && (bad(p) || IDLE.test(p)))) ? [fix('trim')] : [], r);
};

// ---------------------------------------------------------------- glass, lights and mirrors

const glass: Rule = (r) => {
  const found: Found[] = [];
  const add = (op: RepairOp, qty: [number, number] = one) => {
    if (!found.some((f) => f.op === op)) found.push(fix(op, qty));
  };
  for (const p of pieces(r)) {
    if (PAST.test(p)) continue;
    if (/\bWIPER\w*/.test(p)) {
      if (bad(p)) add('wiper');
    } else if (SMALL.test(p)) {
      if (bad(p) || IDLE.test(p)) add('trim');
    } else if (IDLE.test(p)) add('window');
    else if (/\bSPOT\b|\bCHIP\w*/.test(p)) add('windshield_chip');
    else if (bad(p)) {
      if (/\bQUARTER\b|\b(LEFT|RIGHT)\b/.test(p)) add('door_glass', units([p], () => true, 4)!);
      else if (/\bREAR\b/.test(p)) {
        add('rear_glass');
        if (/\bFRONT\b/.test(p)) add('windshield');
      } else add('windshield');
    }
  }
  return say(found, r);
};

/** A pair of lamps. Cracked, broken or missing, a lamp is changed; out, its bulb; its fixing alone is a small part. */
const lamps =
  (unit: RepairOp, faded?: RepairOp): Rule =>
  (r) => {
    const list = pieces(r).filter((p) => !NOT_CHECKED.test(p) || bad(p));
    const found: Found[] = [];
    const changed = units(list, (p) => bad(p) && !SMALL.test(p), 2);
    if (changed) found.push(fix(unit, changed));
    else if (faded && /\bFADED?\b|\bYELLOW\w*|\bFOGG\w*|\bHAZ\w*/.test(r)) found.push(fix(faded));
    const out = units(list, (p) => IDLE.test(p) || /\bALWAYS\s+ON\b/.test(p), 2);
    if (out) found.push(fix('bulb', out));
    if (list.some(smallBad)) found.push(fix('trim'));
    return say(found, r);
  };
/** A turn signal's own lens or housing is the lamp. */
const signals: Rule = (r, ctx) =>
  /\bSWITCH\b/.test(r) ? say(IDLE.test(r) ? [fix('bulb')] : bad(r) ? [fix('trim')] : [], r) : lamps('small_light')(r.replace(/\b(COVERS?|CASE)\b/g, 'LENS'), ctx);
/** What is told of all the lights, or of the wires that feed them. */
const lightsOther: Rule = (r, ctx) => (ELECTRIC.test(r) || IDLE.test(r) || /\bECM\b|\bWIRING\b/.test(r) ? { found: [fix('electrical')] } : lamps('headlight', 'headlight_restore')(r, ctx));

/** A light on the dashboard: something is wrong, found out with a scanner, then repaired. */
const warningLight: Rule = (r) => {
  if (!/\bON\b|\bSHOW\w*|\bWARNING/.test(r)) return say([], r);
  return { found: [fix(/\bAIR\s*BAGS?\b|\bSRS\b/.test(r) ? 'srs' : /\bABS\b/.test(r) ? 'abs' : 'warning')] };
};

/** The mirrors: outside, one per side, whole or its glass and motor; and the one inside, on the windshield. */
const mirrors: Rule = (r) => {
  const list = pieces(r);
  const inside = /\bCENTER\b|\bINNER\b|\bREAR\s+VIEW\b/;
  const own = (p: string) => !SMALL.test(p);
  const found: Found[] = [];
  const whole = units(list, (p) => !inside.test(p) && bad(p) && own(p) && !/\bGLASS\b/.test(p), 2);
  if (whole) found.push(fix('mirror', whole));
  const outside = units(list, (p) => !inside.test(p) && ((/\bGLASS\b/.test(p) && bad(p)) || IDLE.test(p)), 2);
  const centre = list.some((p) => inside.test(p) && bad(p) && own(p)) ? 1 : 0;
  const parts = (outside?.[0] ?? 0) + centre;
  if (parts) found.push(fix('mirror_glass', [parts, parts]));
  if (list.some(smallBad)) found.push(fix('trim'));
  return say(found, r);
};

const wipers: Rule = (r) => {
  const list = pieces(r);
  const small = (p: string) => /\bTANK\b|\bPIPE\b/.test(p) || SMALL.test(p);
  const n = list.some((p) => !small(p) && (bad(p) || IDLE.test(p)));
  return say([...(n ? [fix('wiper')] : []), ...(list.some((p) => small(p) && bad(p)) ? [fix('trim')] : [])], r);
};

/** The windows, their motors and switches, and the glass itself. */
const windows: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  const pane = units(list, (p) => /\bGLASS\b/.test(p) && bad(p) && !SMALL.test(p) && !/\bHANDLE\b/.test(p), 4);
  if (pane) found.push(fix('door_glass', pane));
  const lock = (p: string) => /\bCENT(ER|RAL)\s+LOCK\b/.test(p);
  if (list.some((p) => lock(p) && IDLE.test(p))) found.push(fix('door_handle'));
  const still = units(list, (p) => !lock(p) && !SMALL.test(p) && (IDLE.test(p) || STUCK.test(p) || (!/\bGLASS\b/.test(p) && bad(p)) || /\bHANDLE\b.*\bMISS/.test(p)), 4, /\bSWITCH\b/.test(r) ? one : [1, 2]);
  if (still) found.push(fix('window', still));
  if (list.some((p) => SMALL.test(p) && (bad(p) || IDLE.test(p)))) found.push(fix('trim'));
  return say(found, r);
};

const doorHandles: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  const n = units(list, (p) => !SMALL.test(p) && (bad(p) || STUCK.test(p) || IDLE.test(p)), 4);
  if (n) found.push(fix('door_handle', n));
  if (list.some(smallBad)) found.push(fix('trim'));
  return say(found, r);
};

// ---------------------------------------------------------------- safety

/** Airbags open or damaged: the airbags themselves, and the unit that fired them. */
const airbags: Rule = (r) => {
  if (PAST.test(r) || !(bad(r) || /\bOPEN\w*|\bFIRED\b|\bDEPLOY\w*/.test(r))) return say([], r);
  return { found: [fix('airbag', units(pieces(r), either(GONE, HURT, /\bOPEN\w*|\bFIRED\b|\bDEPLOY\w*/), 4, [1, 2])!), fix('srs')] };
};
const belts: Rule = (r) => {
  const list = pieces(r);
  const small = (p: string) => SMALL.test(p) || /\bGUIDE\b/.test(p);
  const n = units(list, (p) => IDLE.test(p) || STUCK.test(p) || (!small(p) && (bad(p) || /\bWORN\b/.test(p))), 4);
  return say([...(n ? [fix('seat_belt', n)] : []), ...(list.some((p) => small(p) && bad(p) && !STUCK.test(p)) ? [fix('trim')] : [])], r);
};

// ---------------------------------------------------------------- engine, gearbox and electrics

const NO_ENGINE = /^\W*(ENGINE\s+)?MISSING\b|\bNO\s+ENGINE\b|\bENGINE\s+MISSING\b|\bMAJOR\s+PARTS\s+MISSING\b/;
const NO_START = /\bNOT?\s+START\w*|\bNOT\s+RUNNING\b|\bNOT\s+CRANK\w*/;
/** An oil leak is repaired. What only sweats, or shows a trace of oil, may stay as it is: one in two. */
const leak = (op: RepairOp, r: string): Found[] => {
  const list = pieces(r).filter((p) => LEAK.test(p));
  return !list.length ? [] : list.some((p) => /\bLEAK\w*/.test(p) && !MINOR.test(p) && !/\bSIGNS?\b/.test(p)) ? [fix(op)] : [check(op, SIGN)];
};

const engine: Rule = (r) => {
  const found: Found[] = /\bKEY\s+(NOT\s+FOUND|MISS)/.test(r) ? [fix('key')] : [];
  if (NO_ENGINE.test(r)) return { found: [fix('engine'), ...found], risks: ['no_engine'] };
  const risks: RepairRisk[] = [];
  if (NO_START.test(r)) {
    found.push(check('start', 1));
    risks.push('no_start');
  } else if (/\bKNOCK\w*/.test(r)) found.push(check('engine', SIGN));
  else if (/\bNOIS\w*|\bSOUND\b/.test(r)) found.push(check('engine_repair', SLIGHT));
  if (/\bSHAK\w*|\bMISFIR\w*|\bVIBRAT\w*|\bROUGH\b/.test(r)) found.push(fix('ignition'));
  if (/\bPARTS?\s+MISSING\b/.test(r) && !found.length) found.push(check('engine_repair', SIGN));
  found.push(...leak('oil_leak', r));
  return say(found, r, risks);
};

const engineOther: Rule = (r) => {
  const found: Found[] = [];
  if (/\bALTERNATOR\b/.test(r) && (IDLE.test(r) || bad(r))) found.push(fix('alternator'));
  if (/\bSTARTER\b/.test(r) && IDLE.test(r)) found.push(fix('starter'));
  else if (/\bSTART(ING)?\b/.test(r) && /\bISSUE\b|\bPROBLEM\b|\bDELAY\b/.test(r)) found.push(check('starter', SIGN));
  if (/\bOVER\s*HEAT\w*/.test(r)) found.push(fix('cooling'), check('head_gasket', SLIGHT));
  if (/\bWATER\s+PUMP\b/.test(r) && (LEAK.test(r) || /\bDRIP\w*|\bNOIS\w*/.test(r) || IDLE.test(r))) found.push(fix('cooling'));
  if (/\bWIR\w+\b/.test(r) && /\bUNSAFE\b|\bBURN\w*|\bWORN\b/.test(r)) found.push(fix('electrical'));
  else if (ELECTRIC.test(r) || (/\bACCELERATOR\b/.test(r) && /\bNOT\b|\bHIGH\b/.test(r))) found.push(fix('electrical'));
  else if (/\bGETTING\s+OFF\b|\bSTALL\w*/.test(r) && !found.length) found.push(fix('ignition'));
  if (/\bTANK\b/.test(r) && /\bEMP?TY\b/.test(r)) found.push(check('cooling', SIGN));
  if (!found.length && pieces(r).some((p) => bad(p))) found.push(fix('trim'));
  return say(found, r);
};

/** An engine mount, cracked, cut, weak or leaking. */
const mounts: Rule = (r) =>
  say((/\bCRACK\w*|\bCUT\b|\bBROKEN\b|\bDAMAG\w*|\bTORN\b|\bWORN\b|\bWEAK\b/.test(r) && !DRY.test(r)) || LEAK.test(r) ? [fix('engine_mount', /\bUPPER\b|\bLOWER\b/.test(r) ? one : [1, 2])] : [], r);

/** White smoke may be water that burns, or the vapour of a cold start; black, a mixture too rich, which the emissions test fails. */
const smoke: Rule = (r) => {
  const found: Found[] = [];
  if (/\bWHITE\b/.test(r)) found.push(check('head_gasket', MINOR.test(r) ? SLIGHT : SIGN));
  if (/\bBLUE\b/.test(r)) found.push(check('engine_repair', SIGN));
  if (/\bBLACK\b/.test(r)) found.push(fix('ignition'));
  return { found };
};

const coolant: Rule = (r) => {
  if (/\bOIL\b.*\bWATER\b|\bWATER\b.*\bOIL\b|\bMIX\w*/.test(r)) return { found: [fix('head_gasket')] };
  const list = pieces(r);
  const found: Found[] = [];
  if (list.some((p) => /\bFAN\b/.test(p) && (IDLE.test(p) || bad(p) || /\bNOIS\w*/.test(p)))) found.push(fix('radiator_fan'));
  if (list.some((p) => /\bRADIATOR\b/.test(p) && !SMALL.test(p) && !/\bSUPPORT\b/.test(p) && (bad(p) || LEAK.test(p)))) found.push(fix('radiator'));
  if (list.some((p) => /\bSUPPORT\b/.test(p) && either(HURT, BENT, GONE)(p))) found.push(fix('front_panel'));
  if (list.some((p) => /\bTANK\b/.test(p) && !SMALL.test(p) && bad(p))) found.push(fix('cooling'));
  else if (!found.length && IDLE.test(r)) found.push(fix('cooling'));
  else if (!found.length && /\bEM(P)?TY\b|\bLOW\b|\bLEAK\w*/.test(r)) found.push(check('cooling', SIGN));
  if (!found.length && list.some(smallBad)) found.push(fix('trim'));
  return say(found, r);
};
/** The items of the radiator and of its fan name them no more in their remarks. */
const radiator: Rule = (r, ctx) => coolant(/\bRADIATOR\b|\bFAN\b|\bLEVEL\b|\bSYSTEM\b/.test(r) ? r : `RADIATOR ${r}`, ctx);
const fan: Rule = (r, ctx) => coolant(`FAN ${r}`, ctx);
const hose: Rule = (r) => say(LEAK.test(r) || bad(r) ? [fix('cooling')] : [], r);

/** A minor jerk is often the oil; a jerk, a slip or a gearbox that does not shift needs a repair. */
const gearbox: Rule = (r) => {
  if (/^\W*(GEAR\s*BOX\s+)?MISSING\b/.test(r)) return { found: [fix('gearbox_new')] };
  const found: Found[] = [];
  if (/\bSLIP\w*|\bNOT\s+SHIFT\w*|\bDELAY\w*/.test(r) || IDLE.test(r) || (/\bJERK\w*/.test(r) && !/\bMINOR\s+JERK\w*/.test(r))) found.push(fix('gearbox'));
  else if (/\bMINOR\s+JERK\w*/.test(r)) found.push(fix('gearbox_service'));
  else if (NOT_CHECKED.test(r)) found.push(check('gearbox'));
  found.push(...leak('gearbox_leak', r));
  return say(found, r);
};
/** What carries the engine's force to the wheels, past the gearbox. */
const driveline: Rule = (r) => {
  if (/\bCV\b/.test(r) && (LEAK.test(r) || bad(r))) return { found: [fix('cv_boot')] };
  if (LEAK.test(r)) return { found: leak('gearbox_leak', r) };
  if (pieces(r).every((p) => SMALL.test(p))) return say(pieces(r).some(smallBad) ? [fix('trim')] : [], r);
  const found: Found[] = [];
  if (/\bNOIS\w*|\bNOT\s+(ENGAG|CONNECT)\w*|\bJERK\w*|\bSTUCK\b/.test(r) || IDLE.test(r) || (GONE.test(r) && !/\bSHAFT\b/.test(r))) found.push(fix('differential'));
  else if (GONE.test(r) || /\bDISCONNECTED\b/.test(r)) found.push(fix('propshaft'));
  else if (/\bBUSH\w*/.test(r) && HURT.test(r) && !DRY.test(r)) found.push(fix('engine_mount'));
  return say(found, r);
};
const shaft: Rule = (r) => say((bad(r) && !DRY.test(r)) || /\bNOIS\w*|\bPLAY\b|\bWORN\b/.test(r) ? [fix('propshaft')] : [], r);
const clutch: Rule = (r) =>
  say(bad(r) || IDLE.test(r) || /\bWEAK\b|\bWORN\b|\bSLIP\w*|\bHARD\b|\bNOIS\w*/.test(r) ? [fix('clutch')] : /\bSPONG\w*|\bSOFT\b/.test(r) ? [check('clutch', SLIGHT)] : [], r);

const battery: Rule = (r) => say(GONE.test(r) || IDLE.test(r) || /\bWEAK\b|\bLOW\b|\bDAMAG\w*/.test(r) ? [fix('battery')] : [], r);
/** The start button's item, where inspectors tell the key too. */
const startButton: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  const key = /\bKEY\b|\bREMOTE\b/;
  if (list.some((p) => key.test(p) && !PORTION.test(p) && !/\bPARTS?\b/.test(p) && (GONE.test(p) || /\bNOT\s+FOUND\b/.test(p) || IDLE.test(p)))) found.push(fix('key'));
  else if (list.some((p) => bad(p) && !/\bWORN\b/.test(p))) found.push(fix('trim'));
  if (/\bSTARTING\s+(PROBLEM|ISSUE)\b|\bDELAY\b/.test(r)) found.push(check('starter', SIGN));
  return say(found, r);
};

/** The odometer's item: a car whose key is gone, or whose dials do not light. */
const dials: Rule = (r) => {
  if (/\bNO\s+KEYS?\b|\bKEYS?\s+(MISSING|NOT\s+FOUND)\b/.test(r)) return { found: [fix('key')] };
  return { found: /\b(CLUSTER|DISPLAY|SCREEN)\b/.test(r) && IDLE.test(r) ? [fix('electrical')] : [] };
};

const exhaust: Rule = (r, ctx) => {
  const found: Found[] = [];
  if (/\bCATAL\w*/.test(r) && bad(r)) return catalytic(r, ctx);
  if (LEAK.test(r) || /\bNOISY\b/.test(r) || pieces(r).some((p) => !SMALL.test(p) && /\bHOLES?\b|\bDAMAG\w*|\bBROKEN\b|\bMISSING\b/.test(p))) found.push(fix('exhaust'));
  else if (pieces(r).some(smallBad)) found.push(fix('trim'));
  return say(found, r);
};
/** Cut and welded again, it may have been emptied: its metals are sold. */
const catalytic: Rule = (r) => say(/\bCUT\b/.test(r) && PAST.test(r) ? [check('catalytic', SIGN)] : GONE.test(r) || HURT.test(r) || /\bNOISY\b/.test(r) ? [fix('catalytic')] : [], r);

const fuelTank: Rule = (r) => {
  const list = pieces(r);
  if (LEAK.test(r) || /\bFUEL\s+WET\b/.test(r) || list.some((p) => !SMALL.test(p) && /\bDAMAG\w*|\bHOLES?\b/.test(p))) return { found: [fix('fuel_tank')] };
  return say(list.some(smallBad) ? [fix('trim')] : [], r);
};

// ---------------------------------------------------------------- brakes, steering and suspension

const AIR = /\bAIR\s+(SUSPENSION|SPRING|SHOCK)\w*|\bHYDRAULIC\b/;
/** Shocks leaking or weak, by the pair of an axle. */
const shocks: Rule = (r) => {
  const low = /\bLEVE[LR]\b.*\bLOW\b/.test(r);
  if (AIR.test(r) && (bad(r) || IDLE.test(r) || /\bLOW\b|\bLEAK\w*/.test(r))) return { found: [fix('air_suspension')] };
  const found: Found[] = [];
  const mount = /\bMOUNTS?\b|\bBUSH\w*|\bRUBBER\b/;
  const list = pieces(r);
  const pairs: [number, number] = /\bALL\b/.test(r) || (/\bFRONT\b/.test(r) && /\bREAR\b/.test(r)) ? [2, 2] : one;
  if (LEAK.test(r) || low || /\bWEAK\b/.test(r) || IDLE.test(r) || list.some((p) => !mount.test(p) && bad(p))) found.push({ ...fix('shocks', pairs), ...(low ? { low } : {}) });
  else if (list.some((p) => mount.test(p) && HURT.test(p) && !DRY.test(p))) found.push(fix('shock_mounts'));
  return say(found, r);
};
/** An air suspension, whose item says no more than its fault. */
const airSuspension: Rule = (r) => say(bad(r) || IDLE.test(r) || /\bLOW\b|\bLEAK\w*|\bWEAK\b|\bNOIS\w*|\bDISCONNECTED\b/.test(r) ? [fix('air_suspension')] : [], r);

/**
 * A rubber part: torn or cut, it is replaced; dry cracks on its surface are age. Garages price bushes and links by the
 * pair of an axle (two pairs when front and rear are named), joints, tie rod ends and boots one by one (two when the
 * remark says both sides).
 */
const rubber =
  (op: RepairOp, by: 'pair' | 'side'): Rule =>
  (r) => {
    const torn = /\bCUT\b|\bTORN\b|\bBROKEN\b|\bDAMAG\w*|\bGREASE\b|\bLEAK\w*|\bWORN\s+OUT\b|\bMISSING\b|\bDISCONNECTED\b/.test(r) || BENT.test(r) || (CRACK.test(r) && !DRY.test(r));
    if (!torn) return say([], r);
    const both: [number, number] = /\bFRONT\b/.test(r) && /\bREAR\b/.test(r) ? [2, 2] : one;
    return { found: [fix(op, by === 'pair' ? both : units([r], () => true, 2)!)] };
  };
/** A drive shaft to a wheel: its boot, or the whole of it when it is damaged, noisy or gone. */
const axles: Rule = (r, ctx) => {
  if (pieces(r).every((p) => SMALL.test(p))) return say(pieces(r).some(smallBad) ? [fix('trim')] : [], r);
  return !/\bBOOT\b/.test(r) && (GONE.test(r) || /\bDAMAG\w*|\bNOIS\w*|\bBROKEN\b/.test(r)) ? { found: [fix('propshaft')] } : rubber('cv_boot', 'side')(r, ctx);
};
const suspensionOther: Rule = (r, ctx) => (AIR.test(r) || /\bLEVE[LR]\b/.test(r) ? shocks(r, ctx) : rubber('arm_bushes', 'pair')(r, ctx));
const subframe: Rule = (r) => {
  const own = pieces(r).filter((p) => !(MINOR.test(p) && BENT.test(p)));
  return say(own.some(either(BENT, CRACK, /\bHOLES?\b|\bBROKEN\b|\bDETACHED\b|\bDAMAG\w*|\bWEAK\b/)) ? [fix('subframe')] : [], r);
};

const steeringBox: Rule = (r) => {
  if (/\bCAP\b/.test(r) && !LEAK.test(r)) return say(bad(r) ? [fix('trim')] : [], r);
  if (LEAK.test(r) || /\bNOIS\w*|\bPLAY\b|\bDAMAG\w*|\bBROKEN\b/.test(r)) return { found: [fix('steering_rack')] };
  if (/\bBOOT\b/.test(r) && bad(r)) return { found: [fix('rack_boots')] };
  return say(/\bHARD\b|\bEMP?TY\b|\bLOW\b/.test(r) || IDLE.test(r) ? [fix('power_steering')] : [], r);
};
/** The wheel itself, and what inspectors tell with it: the horn, a steering that is hard, has play or makes a noise. */
const steeringWheel: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  if (/\bHORN\b/.test(r) && IDLE.test(r)) found.push(fix('horn'));
  if (/\bPLAY\b|\bNOIS\w*/.test(r) || LEAK.test(r)) found.push(fix('steering_rack'));
  else if (/\bHARD\b/.test(r)) found.push(fix('power_steering'));
  if (/\bIGNITION\b/.test(r) && bad(r)) found.push(fix('key'));
  if (/\bBOOT\b/.test(r) && bad(r)) found.push(fix('rack_boots'));
  const button = /\bBUTTONS?\b|\bSWITCH\b|\bADJUST\w*|\bLEVER\b|\bPANEL\b|\bIGNITION\b|\bHORN\b|\bBOOT\b/;
  if (list.some((p) => !button.test(p) && !SMALL.test(p) && HURT.test(p))) found.push(fix('steering_wheel'));
  if (list.some((p) => (button.test(p) || SMALL.test(p)) && !/\bHORN\b|\bIGNITION\b|\bBOOT\b/.test(p) && (bad(p) || IDLE.test(p)))) found.push(fix('trim'));
  return say(found, r);
};

const brakePedal: Rule = (r) => {
  const found: Found[] = [];
  if (IDLE.test(r.replace(/\bABS\b.*/, '')) || /\bGONE\b|\bNO\s+BRAKE\w*|\bWEAK\b|\bHARD\b/.test(r)) found.push(fix('brakes'));
  if (/\bABS\b/.test(r)) found.push(fix('abs'));
  if (LEAK.test(r)) found.push(fix('brakes'));
  else if (/\bSPONG\w*|\bSOFT\b|\bLOW\b|\bEMP?TY\b|\bDIRTY\b/.test(r)) found.push(fix('brake_fluid'));
  if (!found.length && pieces(r).some(bad)) found.push(fix('trim'));
  return say(found, r);
};
/** A caliper that leaks, is damaged or stuck is replaced, one per side named. */
const caliper: Rule = (r) => say(LEAK.test(r) || /\bDAMAG\w*|\bBROKEN\b|\bSTUCK\b|\bJAM\w*/.test(r) ? [fix('caliper', units(pieces(r), () => true, 4)!)] : [], r);
const discs: Rule = (r) => say(/\bWORN\b|\bGROOV\w*|\bBADLY\b|\bNOIS\w*/.test(r) || HURT.test(r) ? [fix('brakes')] : [], r);
const handBrake: Rule = (r) => say(/\bWEAK\b|\bLOOSE\b|\bNOT\s+HOLD\w*/.test(r) || IDLE.test(r) || bad(r) ? [fix('hand_brake')] : [], r);

// ---------------------------------------------------------------- cabin

const ac: Rule = (r) => {
  const found: Found[] = [];
  if (/\bNOT?\s+COOL\w*|\bNOT\s+BLOW\w*|\bHOT\s+AIR\b/.test(r) || (IDLE.test(r) && !/\bPROPERLY\b/.test(r))) found.push(fix('ac'));
  else if (/\bLOW\s+COOL\w*|\bWEAK\b/.test(r)) found.push(fix('ac_recharge'));
  else if (NOT_CHECKED.test(r)) found.push(check('ac'));
  if (pieces(r).some((p) => /\bGRILL\w*|\bSWITCH\b|\bPANEL\b|\bADJUST\w*/.test(p) && bad(p))) found.push(fix('trim'));
  return say(found, r);
};
/** The seats. A cover put over them is not the seat. */
const seats: Rule = (r, ctx) => {
  if (/\bBELTS?\b/.test(r)) return belts(r, ctx);
  const list = pieces(r).filter((p) => !/\bEXTRA\b/.test(p));
  const found: Found[] = [];
  const n = units(list, (p) => HURT.test(p) || IDLE.test(p) || (GONE.test(p) && !SMALL.test(p) && !/\bREST\b/.test(p)), 5);
  if (n) found.push(fix('seat', n));
  if (list.some((p) => SMALL.test(p) && GONE.test(p))) found.push(fix('trim'));
  if (/\bDIRTY\b/.test(r)) found.push(fix('interior_clean'));
  return say(found, r);
};
const ceiling: Rule = (r) => {
  const list = pieces(r);
  const found: Found[] = [];
  if (list.some((p) => /\bCONVERTIBLE\b/.test(p) && (IDLE.test(p) || bad(p)))) found.push(fix('sunroof'));
  const own = (p: string) => !SMALL.test(p) && !/\bPILLARS?\b|\bLIGHT\b|\bPANEL\b|\bBOX\b|\bCONVERTIBLE\b/.test(p);
  if (list.some((p) => own(p) && !MINOR.test(p) && (/\bLOOSE\b|\bSAG\w*|\bHANG\w*/.test(p) || bad(p)))) found.push(fix('headliner'));
  if (list.some((p) => !own(p) && !/\bCONVERTIBLE\b/.test(p) && (bad(p) || IDLE.test(p)))) found.push(fix('trim'));
  if (/\bDIRTY\b/.test(r)) found.push(fix('interior_clean'));
  return say(found, r);
};
const sunroof: Rule = (r) => {
  const list = pieces(r);
  const small = (p: string) => SMALL.test(p) || (/\bSWITCH\b/.test(p) && !IDLE.test(p));
  const found: Found[] = [];
  if (list.some((p) => !small(p) && (IDLE.test(p) || STUCK.test(p) || LEAK.test(p) || /\bNOISY\b/.test(p) || bad(p)))) found.push(fix('sunroof'));
  if (list.some((p) => small(p) && (bad(p) || IDLE.test(p) || STUCK.test(p)))) found.push(fix('trim'));
  return say(found, r);
};
/** A trim of the cabin: cracked, cut, melted or damaged, it is covered again or changed; a part of it missing is a small part. */
const cabin =
  (op: RepairOp, most = 1, small: RegExp = SMALL): Rule =>
  (r) => {
    const list = pieces(r).filter((p) => !/\bEXTRA\b/.test(p));
    const isSmall = (p: string) => SMALL.test(p) || small.test(p) || /\bPARTS?\s+MISS/.test(p);
    const found: Found[] = [];
    const n = units(list, (p) => !isSmall(p) && bad(p) && !PAST.test(p), most);
    if (n) found.push(fix(op, n));
    if (list.some((p) => isSmall(p) && (bad(p) || IDLE.test(p)))) found.push(fix('trim'));
    if (/\bDIRTY\b/.test(r)) found.push(fix('interior_clean'));
    return say(found, r);
  };
const audio: Rule = (r, ctx) => (IDLE.test(r) && !/\bBUTTONS?\s+NOT\b/.test(r) ? { found: [fix('audio')] } : cabin('audio', 1, /\bBUTTONS?\b|\bSWITCH\b|\bPANEL\b|\bREAR\b|\bTOUCH\s+PAD\b/)(r, ctx));
/** What is told of the cabin as a whole, where its floods are. */
const cabinOther: Rule = (r) => {
  const found: Found[] = [];
  if (ELECTRIC.test(r)) found.push(fix('electrical'));
  if (/\bDIRTY\b/.test(r)) found.push(fix('interior_clean'));
  if (pieces(r).some((p) => (bad(p) && !PAST.test(p)) || (SMALL.test(p) && IDLE.test(p)))) found.push(fix('trim'));
  return say(found, r);
};
/** Any trim: what is broken or missing is a small part. */
const trims: Rule = (r) => say(pieces(r).some((p) => bad(p) || IDLE.test(p)) ? [fix('trim')] : [], r);

// ---------------------------------------------------------------- the items

/** Items whose remarks are history or wear only. */
const history: Rule = (r) => (ELECTRIC.test(r) ? { found: [fix('electrical')] } : { found: [], noted: rest(r) });

/** The parts a remark in free text may name, and the rule of each. */
const PARTS: [RegExp, Rule][] = [
  [/\bSEAT\s*BELTS?\b/, belts],
  [/\bSEATS?\b(?!\s*BELT)/, seats],
  [/\bAIR\s*BAGS?\b/, airbags],
  [/\bWIND\s*SHIELD\b|\bWINDSCREEN\b/, glass],
  [/\bWINDOWS?\b/, windows],
  [/\bMIRRORS?\b/, mirrors],
  [/\bBUMPERS?\b/, bumper],
  [/\bBONNET\b|\bHOOD\b/, panel(() => 'bonnet')],
  [/\bFENDERS?\b/, wings],
  [/\bDOORS?\b/, panel(() => 'door_new', 4)],
  [/\bTRUNK\b|\bTAIL\s*GATE\b/, panel(() => 'boot_lid')],
  [/\bHEAD\s*(LIGHT|LAMP)S?\b/, lamps('headlight', 'headlight_restore')],
  [/\bTAIL\s*(LIGHT|LAMP)S?\b/, lamps('taillight')],
  [/\bFOG\b|\bINDICATORS?\b|\bBRAKE\s+LIGHTS?\b/, signals],
  [/\bWIPERS?\b/, wipers],
  [/\bTYRES?\b|\bTIRES?\b/, tyres],
  [/\bRIMS?\b/, rims],
  [/\bA\/?C\b|\bAIR\s+CONDITION\w*/, ac],
  [/\bBATTERY\b/, battery],
  [/\bRADIATOR\b/, radiator],
  [/\bGEAR\s*BOX\b|\bTRANSMISSION\b/, gearbox],
  [/\bEXHAUST\b|\bSILENCER\b|\bMUFFLER\b|\bCATAL\w*/, exhaust],
  [/\bSHOCK\s*ABSORBERS?\b|\bSUSPENSION\b/, shocks],
  [/\bSTEERING\s+WHEEL\b/, steeringWheel],
  [/\bSTEERING\b(?!\s+WHEEL)/, steeringBox],
  [/\bBRAKES?\b(?!\s+LIGHT)/, (r) => say(IDLE.test(r) || bad(r) || /\bWEAK\b|\bWORN\b|\bNOIS\w*/.test(r) ? [fix('brakes')] : [], r)],
  [/\bDASH\s*BOARD\b/, cabin('dashboard')],
  [/\bSUN\s*ROOF\b/, sunroof],
  [/\bCHASSIS\b(?!\s+(NO\b|NUM))/, chassis],
];

/**
 * Remarks in free text (Tasjeel's "Others", and an item no rule knows): each sentence goes to the rule of every part it names
 * ("THE FRONT LEFT SEAT IS DAMAGED": a seat); a sentence that names none is read as history.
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
      if (!out.found.length) noted ??= out.noted;
    }
  }
  return { found, ...(found.length ? {} : { noted }), ...(risks.length ? { risks } : {}) };
};

/** The rule of each item of the report, by its name. Items not listed here go by the parts their remark names. */
const RULES: [RegExp, Rule][] = [
  [/^spare/i, spare],
  [/^(front|rear)\s+tyre|^tyres?$|^tires?$/i, tyres],
  [/^rims?/i, rims],
  [/^paint$/i, paint],
  [/^bumper/i, bumper],
  [/^(bonnet|hood)$/i, panel(() => 'bonnet')],
  [/^fenders?$/i, wings],
  [/^quarter\s+panels?$/i, panel(() => 'quarter_panel', 2)],
  [/^doors?$/i, panel(() => 'door_new', 4)],
  [/^(trunk|tail\s*gate)$/i, panel(() => 'boot_lid')],
  [/^roof$/i, (r, ctx) => (/\bCONVERTIBLE\b/.test(r) ? ceiling(r, ctx) : panel((p) => (/\bRUST\w*/.test(p) ? 'rust' : 'panel_paint'))(r, ctx))],
  [/^sign\s+of|^pillars?/i, structure],
  [/^floor$|^rusty?$/i, underside],
  [/^wind\s*shield|^windscreen|^glass(es)?$/i, glass],
  [/^head\s*lights?/i, lamps('headlight', 'headlight_restore')],
  [/^tail\s*lights?/i, lamps('taillight')],
  [/^fog/i, lamps('small_light')],
  [/^indicator|^brake\s+light|^stop\s+light/i, signals],
  [/^warning\s+lights?/i, warningLight],
  [/^wiper/i, wipers],
  [/^mirror/i, mirrors],
  [/^door\s+handle/i, doorHandles],
  [/^power\s+window/i, windows],
  [/^air\s*bag/i, airbags],
  [/^seat\s+belt/i, belts],
  [/^engine\s+visual|^engine$/i, engine],
  [/^engine\s+start/i, startButton],
  [/^odometer/i, dials],
  [/^mount|\bmounts?$/i, mounts],
  [/^smoke/i, smoke],
  [/^coolant/i, coolant],
  [/^radiator.*\bhose|^hose/i, hose],
  [/^radiator.*\bfan|^cooling\s+fan/i, fan],
  [/^radiator/i, radiator],
  [/^gear\s*box\s+visual|^gear\s*box$|^transmission$/i, gearbox],
  [/^differential|^four\s+wheel/i, driveline],
  [/^propell?er|^drive\s+shaft/i, shaft],
  [/^clutch/i, clutch],
  [/^catal/i, catalytic],
  [/^exhaust/i, exhaust],
  [/^fuel\s+tank/i, fuelTank],
  [/^battery\s+bracket/i, trims],
  [/^battery/i, battery],
  [/^shock\s+absorbers?/i, shocks],
  [/^hydraulic|^air\s+suspension/i, airSuspension],
  [/^coil\s+spring/i, (r) => say(bad(r) || /\bWEAK\b/.test(r) ? [fix('shocks')] : [], r)],
  [/^leaf\s+spring/i, rubber('leaf_springs', 'pair')],
  [/^arms?$|^control\s+arms?/i, rubber('arm_bushes', 'pair')],
  [/^ball\s+joints?/i, rubber('ball_joint', 'side')],
  [/^stabili[sz]er/i, rubber('link_rods', 'pair')],
  [/^tie\s+rod/i, rubber('tie_rod_ends', 'side')],
  [/^steering\s+boot/i, rubber('rack_boots', 'side')],
  [/^steering\s+wheel/i, steeringWheel],
  [/^axle/i, axles],
  [/^steering\s+(box|rack|oil)|^power\s+steering|^rack\b/i, steeringBox],
  [/sub\s*frame/i, subframe],
  [/^brake\s+(pedal|oil|fluid)/i, brakePedal],
  [/^disc|^brake\s+disc/i, discs],
  [/^cal+[ie]\w*|^brake\s+cal/i, caliper],
  [/^hand\s*brake|^parking\s+brake/i, handBrake],
  [/^chassis/i, chassis],
  [/^ac\b|^a\/c\b|^air\s+condition/i, ac],
  [/^seat/i, seats],
  [/^roof\s+ceiling|^headliner|^roof\s+lining/i, ceiling],
  [/^sun\s*roof/i, sunroof],
  [/^dash/i, cabin('dashboard')],
  [/^door\s+panel/i, cabin('door_panel', 4, /\bSPEAKER\b|\bSWITCH\b|\bHANDLE\b|\bPILLAR\b/)],
  [/^gear\s+shift/i, cabin('gear_knob', 1, /\bLOCK\b|\bBUTTON\b/)],
  [/^sun\s*visor/i, cabin('sun_visor', 2, /\bMIRROR\b|\bLIGHT\b|\bLOCK\b|\bGLASS\b/)],
  [/^floor\s+mat/i, cabin('mats')],
  [/^audio|^radio/i, audio],
  [/^roof\s+light/i, trims],
];

/** Items of a section: "Other" says something else in each section. */
const SECTION_RULES: [RegExp, RegExp, Rule][] = [
  [/^engine/i, /^other$/i, engineOther],
  [/^exhaust/i, /^other$|^exhaust$|^muffler$|^modif/i, exhaust],
  [/^wiper/i, /^other$/i, wipers],
  [/^steering/i, /^other$/i, steeringBox],
  [/^brake/i, /^other$/i, brakePedal],
  [/^lights?$/i, /^other$/i, lightsOther],
  [/^seats?/i, /^other$/i, seats],
  [/^interior/i, /^other$/i, cabinOther],
  [/^suspension/i, /^other$/i, suspensionOther],
  [/^body/i, /^other$/i, bodyOther],
  // The yard asks for a wash and the covers to be taken off, to look again.
  [/^chassis/i, /^other$/i, (r, ctx) => (/\bREMOVE\b|\bSTEAM\b|\bINSPECT\w*|\bRE-?CHECK\b/.test(r) ? { found: [] } : chassis(r, ctx))],
  // Tasjeel's reports (Al Wataneya): the inspector's own words, under "Remarks".
  [/^remarks$/i, /^others?$/i, freeText],
];

/** The road test is never done at the yard, and the rest is what the car is: nothing of its state. */
const SKIP = /^road\s+test$|^vehicle\s+(colou?r|year|model|make)|^chassis\s+number/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** What an inspection can leave untried, on a car that does not start or cannot be driven. */
const TRIED: [RepairOp, RegExp][] = [
  ['gearbox', /^gear\s*box|^transmission$/i],
  ['ac', /^ac\b|^a\/c\b|^air\s+condition/i],
];

export interface Findings {
  found: (Found & { at: ReportItem })[];
  noted: NotedLine[];
  risks: RepairRisk[];
  /** Of the gearbox and the air conditioning, what the inspector tried. */
  tried: RepairOp[];
}

const read = new WeakMap<Report, Findings>();
/** The repairs and the rest a report says, before prices. Each report is read once. */
export function readFindings(report: Report): Findings {
  let f = read.get(report);
  if (!f) read.set(report, (f = reading(report)));
  return f;
}

function reading(report: Report): Findings {
  const lines = report.items.map((at) => ({ at, item: clean(at.item), words: clean(at.remark), r: readable(at.remark) })).filter((l) => !SKIP.test(l.item));
  const ctx: Ctx = {
    year: report.inspectedAt ? Number(report.inspectedAt.slice(0, 4)) : null,
    power: !lines.some((l) => (/^battery/i.test(l.item) && battery(l.r, { year: null, power: true }).found.length) || (/^engine\s+visual|^engine$/i.test(l.item) && (NO_START.test(l.r) || NO_ENGINE.test(l.r)))),
  };
  const found: Findings['found'] = [];
  const noted: NotedLine[] = [];
  const risks = new Set<RepairRisk>();
  for (const { at, item, words, r } of lines) {
    if (FLOOD.test(r)) risks.add('flood');
    const rule = SECTION_RULES.find(([s, i]) => s.test(at.section ?? '') && i.test(item))?.[2] ?? RULES.find(([re]) => re.test(item))?.[1] ?? freeText;
    const out = rule(r, ctx);
    for (const f of out.found) found.push({ ...f, at });
    for (const k of out.risks ?? []) risks.add(k);
    if (!out.found.length && out.noted) noted.push({ why: out.noted, code: at.code, item, words });
  }
  const tried = TRIED.filter(([, re]) => lines.some((l) => re.test(l.item) && l.r && !NOT_CHECKED.test(l.r) && !GONE.test(l.r))).map(([op]) => op);
  return { found, noted, risks: [...risks], tried };
}
