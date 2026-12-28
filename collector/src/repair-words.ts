// The words of an inspection report made readable: inspectors type fast, and a remark misread is a repair missed.

/** The words the rules (repair-rules.ts) look for, long enough for a slip of the finger not to make another one of them. */
const SOUGHT = [
  'ABNORMAL', 'ADJUSTMENT', 'ALTERNATOR', 'ANTENNA', 'ASSEMBLY', 'BATTERY', 'BLOWER', 'BRACKET', 'BROKEN', 'BULGED', 'BUMPER', 'BUSHES',
  'CENTER', 'CHASSIS', 'CHECKED', 'COMPRESSOR', 'CONSOLE', 'CONVERTIBLE', 'COOLANT', 'COOLING', 'COVER', 'CRACK', 'CRACKED', 'CURTAIN',
  'DAMAGE', 'DAMAGED', 'DENTS', 'DETACHED', 'DIFFERENTIAL', 'DIRTY', 'DISCONNECTED', 'DISPLAY', 'ELECTRIC', 'EMPTY', 'ENGAGED', 'ENGINE',
  'EXHAUST', 'EXPIRED', 'EXTENSION', 'FADED', 'FAULT', 'FENDER', 'FLOODED', 'FRONT', 'GETTING', 'GLASS', 'GREASE', 'HANDLE', 'HOUSING',
  'INDICATOR', 'INTERIOR', 'JERKING', 'KNOCKING', 'LEAKING', 'LEATHER', 'LIGHT', 'LOOSE', 'MELTED', 'MIRROR', 'MISALIGN', 'MISALIGNED',
  'MISSING', 'MODIFIED', 'MUFFLER', 'NOISY', 'PORTION', 'QUARTER', 'RADIATOR', 'REFITTED', 'REMOTE', 'REPAINTED', 'REPAIRED', 'REPLACED',
  'REWELDED', 'RUBBER', 'RUSTY', 'SCRATCH', 'SCRATCHES', 'SCREEN', 'SENSOR', 'SHAKING', 'SHOCK', 'SPONGY', 'SPRING', 'STARTER', 'STEERING',
  'SUPPORT', 'SUSPENSION', 'SWITCH', 'WARNING', 'WINDOW', 'WIPER', 'WORKING',
] as const;
/** Words that are right as they are, one letter away from a sought one. */
const RIGHT = new Set(['REMOVE', 'ROVER', 'CRANK', 'TRACK', 'BLACK', 'CLASS', 'GRASS', 'COVERED', 'CHECK', 'CHECKS', 'CRACKS', 'LOOSEN', 'SIGHT', 'NIGHT', 'RIGHT', 'EIGHT', 'FENDERS', 'SENSORS', 'WINDOWS', 'MIRRORS', 'LIGHTS', 'HANDLES', 'BUMPERS', 'SWITCHES', 'SCREENS', 'STARTED', 'DAMAGES', 'SHAKE', 'SHOCKS', 'SPRINGS', 'WALKING', 'TALKING', 'BROKER', 'TOKEN', 'HOVER', 'COVERS', 'LOWER', 'POWER', 'BLOWERS', 'ELECTRICS', 'ENGINES', 'ENGAGE', 'FAULTS', 'FAULTY', 'JADED', 'WADED', 'NOISE', 'MISSED']);
const KNOWN = new Set<string>(SOUGHT);
const LONG = 5;

/** One letter added, left out or changed, or two that changed places. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const [x, y] = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  return x.length + y.length <= 1 || (x.length === 1 && y.length === 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

const seen = new Map<string, string>();
/** The word meant: itself, the sought word it is one slip away from, or the two it is made of. */
function meant(word: string): string {
  if (word.length < LONG || KNOWN.has(word) || RIGHT.has(word)) return word;
  let m = seen.get(word);
  if (m === undefined) {
    // Two words typed without the space between them: "MIRRORBROKEN".
    const first = SOUGHT.find((s) => word.startsWith(s) && KNOWN.has(word.slice(s.length)));
    m = SOUGHT.find((s) => near(word, s)) ?? (first ? `${first} ${word.slice(first.length)}` : word);
    seen.set(word, m);
  }
  return m;
}

/** A remark as the rules read it: capitals, single spaces, the slips of long words put right. */
export const readable = (remark: string): string =>
  remark
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
    // A full stop typed before a word's last letter; a word stuck to the one before it, or to a year.
    .replace(/([A-Z]{4,})\.([A-Z])\b/g, '$1$2')
    .replace(/\bOIL(?=LEAK)/g, 'OIL ')
    .replace(/(\d)(?=[A-Z]{4,})/g, '$1 ')
    .replace(/[A-Z]{5,}/g, meant);
