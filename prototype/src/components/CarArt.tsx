import type { ReactNode } from 'react';
import type { Body, Car } from '../lib/data';
import { DARK_PAINT, PAINT_HEX } from '../lib/data';

// Flat studio illustrations stand in for the auction photos in the prototype.

export type View = 'side' | 'front' | 'rear' | 'interior' | 'odo';
export const VIEWS: View[] = ['side', 'front', 'rear', 'interior', 'odo'];

interface SideShape { body: string; win: string; wheels: [number, number][]; tyre: number; rim: number; head: string; tail: string; door: string; extra?: string }

const SIDE: Record<Body, SideShape> = {
  suv: {
    body: 'M28 120L22 114L20 78Q20 71 28 70L112 64L144 31Q148 27 155 27L316 27Q324 27 327 34L337 70L340 112Q340 120 332 120L303.6 120A30 30 0 1 0 244.4 120L115.6 120A30 30 0 1 0 56.4 120Z',
    win: 'M124 63L150 35Q153 32.5 158 32.5L228 32.5L228 63ZM236 63L236 32.5L312 32.5Q318 32.5 320 38L327 63Z',
    wheels: [[86, 115], [274, 115]], tyre: 25, rim: 13,
    head: 'M21 78L38 76L38 84L22 86Z', tail: 'M334 40h5v18h-5z', door: 'M232 67V114',
  },
  sedan: {
    body: 'M26 118L20 112L20 92Q20 86 28 85L104 78L146 50Q152 46 160 46L250 46Q258 46 264 50L300 76L332 80Q340 81 340 90L340 112Q340 118 334 118L301.7 118A28 28 0 1 0 246.3 118L115.7 118A28 28 0 1 0 60.3 118Z',
    win: 'M118 76L150 54Q154 52 160 52L204 52L204 76ZM212 76L212 52L248 52Q254 52 258 55L282 76Z',
    wheels: [[88, 114], [274, 114]], tyre: 23, rim: 12,
    head: 'M21 93L40 91L40 98L22 100Z', tail: 'M333 86h6v9h-6z', door: 'M208 80V112',
  },
  pickup: {
    body: 'M28 120L22 114L20 78Q20 71 28 70L112 64L144 31Q148 27 155 27L224 27Q230 27 231 33L233 66L334 66Q339 66 339 71L340 112Q340 120 332 120L303.6 120A30 30 0 1 0 244.4 120L115.6 120A30 30 0 1 0 56.4 120Z',
    win: 'M124 63L150 35Q153 32.5 158 32.5L180 32.5L180 63ZM187 63L187 32.5L220 32.5Q225 32.5 226 37L227 63Z',
    wheels: [[86, 115], [274, 115]], tyre: 25, rim: 13,
    head: 'M21 78L38 76L38 84L22 86Z', tail: 'M335 70h4v14h-4z', door: 'M183 67V114', extra: 'M238 73H334',
  },
  coupe: {
    body: 'M26 118L20 112L20 94Q20 88 28 87L108 80L156 54Q163 49 172 49L226 49Q236 49 246 55L300 82L332 85Q340 86 340 95L340 112Q340 118 334 118L301.7 118A28 28 0 1 0 246.3 118L115.7 118A28 28 0 1 0 60.3 118Z',
    win: 'M126 79L160 58Q165 55 172 55L212 55L212 79ZM218 79L218 55L224 55Q232 55 240 60L264 79Z',
    wheels: [[88, 114], [274, 114]], tyre: 23, rim: 12,
    head: 'M21 95L42 92L42 99L22 102Z', tail: 'M333 89h6v8h-6z', door: 'M214 82V112',
  },
};

const TALL = (b: Body) => b === 'suv' || b === 'pickup';

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
const fx = (n: number) => n.toFixed(1);

function Gauge({ cx, cy, r, needle }: { cx: number; cy: number; r: number; needle: number }) {
  const [sx, sy] = polar(cx, cy, r, 135);
  const [ex, ey] = polar(cx, cy, r, 45);
  const ticks = [135, 202.5, 270, 337.5, 405].map((d) => {
    const [ax, ay] = polar(cx, cy, r - 7, d);
    const [bx, by] = polar(cx, cy, r - 1, d);
    return `M${fx(ax)} ${fx(ay)}L${fx(bx)} ${fx(by)}`;
  });
  const [nx, ny] = polar(cx, cy, r - 9, needle);
  return (
    <g>
      <path d={`M${fx(sx)} ${fx(sy)}A${r} ${r} 0 1 1 ${fx(ex)} ${fx(ey)}`} stroke="#263246" strokeWidth="3" fill="none" />
      <path d={ticks.join('')} stroke="#8E9BB0" strokeWidth="2" />
      <path d={`M${cx} ${cy}L${fx(nx)} ${fx(ny)}`} stroke="#4F9DFF" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="4" fill="#4F9DFF" />
    </g>
  );
}

function Studio({ children, shadow }: { children: ReactNode; shadow: [number, number, number] }) {
  return (
    <>
      <rect x="-2000" y="-2000" width="4400" height="2122" fill="#1B2533" />
      <rect x="-2000" y="122" width="4400" height="2000" fill="#151D29" />
      <ellipse cx={180} cy={shadow[0]} rx={shadow[1]} ry={shadow[2]} fill="#06090D" opacity=".7" />
      {children}
    </>
  );
}

export function CarArt({
  car,
  view = 'side',
  label,
  hero = false,
}: {
  car: Pick<Car, 'body' | 'paint' | 'km'>;
  view?: View;
  /** Accessible name; leave empty when the picture only repeats nearby text. */
  label?: string;
  /** Larger margins for the photo gallery. */
  hero?: boolean;
}) {
  const paint = PAINT_HEX[car.paint];
  const dark = DARK_PAINT.has(car.paint);
  const glass = dark ? '#0E141C' : '#233042';
  const edge = dark ? { stroke: '#5A6A80', strokeWidth: 1.5 } : {};
  const tall = TALL(car.body);
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  const box = hero ? '-34 -38 428 214' : '-10 -24 380 190';

  let scene: ReactNode;
  if (view === 'side') {
    const s = SIDE[car.body];
    scene = (
      <Studio shadow={[141, 160, 6]}>
        <path d={s.body} fill={paint} {...edge} />
        <path d={s.win} fill={glass} />
        {s.extra && <path d={s.extra} stroke="rgba(6,9,13,.35)" strokeWidth="2" />}
        <path d={s.door} stroke="rgba(6,9,13,.28)" strokeWidth="1.5" />
        <path d={s.head} fill="#F4F7FB" />
        <path d={s.tail} fill="#E5484D" />
        {s.wheels.map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r={s.tyre} fill="#0B0F15" />
            <circle cx={x} cy={y} r={s.rim} fill="#8E9BB0" />
            <circle cx={x} cy={y} r={s.rim * 0.35} fill="#4A5465" />
          </g>
        ))}
      </Studio>
    );
  } else if (view === 'front' || view === 'rear') {
    const top = tall ? 30 : 50;
    const shoulder = tall ? 72 : 84;
    const body = `M84 112L80 ${shoulder + 10}Q80 ${shoulder + 2} 88 ${shoulder}L108 ${shoulder - 2}L124 ${top + 6}Q127 ${top} 134 ${top}L226 ${top}Q233 ${top} 236 ${top + 6}L252 ${shoulder - 2}L272 ${shoulder}Q280 ${shoulder + 2} 280 ${shoulder + 10}L276 112Q276 118 270 118L90 118Q84 118 84 112Z`;
    const g = view === 'front' ? 0 : 6;
    const glassPath = `M${128 + g} ${shoulder - 6}L${140 + g} ${top + 10}Q${142 + g} ${top + 6} ${146 + g} ${top + 6}L${214 - g} ${top + 6}Q${218 - g} ${top + 6} ${220 - g} ${top + 10}L${232 - g} ${shoulder - 6}Z`;
    const ly = shoulder + 8;
    scene = (
      <Studio shadow={[127, 118, 5]}>
        <rect x="88" y="104" width="30" height="22" rx="3" fill="#0B0F15" />
        <rect x="242" y="104" width="30" height="22" rx="3" fill="#0B0F15" />
        <rect x="64" y={shoulder - 12} width="18" height="10" rx="2" fill={glass} />
        <rect x="278" y={shoulder - 12} width="18" height="10" rx="2" fill={glass} />
        <path d={body} fill={paint} {...edge} />
        <path d={glassPath} fill={glass} />
        {view === 'front' ? (
          <>
            <rect x="142" y={ly} width="76" height={tall ? 22 : 16} rx="2" fill="#151C27" />
            <path d={`M148 ${ly + 7}h64M148 ${ly + (tall ? 15 : 11)}h64`} stroke="#3A475A" strokeWidth="2" />
            <path d={`M92 ${ly}L132 ${ly}L132 ${ly + 10}L96 ${ly + 10}Z`} fill="#F4F7FB" />
            <path d={`M228 ${ly}L268 ${ly}L264 ${ly + 10}L228 ${ly + 10}Z`} fill="#F4F7FB" />
          </>
        ) : (
          <>
            <rect x="90" y={ly} width="30" height="12" rx="2" fill="#E5484D" />
            <rect x="240" y={ly} width="30" height="12" rx="2" fill="#E5484D" />
            <rect x="160" y={ly + 4} width="40" height="4" rx="1" fill="rgba(6,9,13,.3)" />
          </>
        )}
        <path d="M96 109h168" stroke="rgba(6,9,13,.25)" strokeWidth="2" />
      </Studio>
    );
  } else if (view === 'interior') {
    scene = (
      <>
        <rect x="-2000" y="-2000" width="4400" height="2090" fill="#22324A" />
        <rect x="-2000" y="70" width="4400" height="2000" fill="#18222F" />
        <path d="M-2000 -2000H2400V-6H-2000Z" fill="#0B1018" />
        <path d="M-2000 -6L40 -6L-6 200L-2000 200Z" fill="#0B1018" />
        <path d="M2400 -6L320 -6L366 200L2400 200Z" fill="#0B1018" />
        <rect x="160" y="-4" width="40" height="13" rx="3" fill="#0B1018" />
        <path d="M-2000 200L-2000 96Q180 64 2400 96L2400 2000L-2000 2000Z" fill="#0F151E" />
        <path d="M58 100Q108 74 162 98Z" fill="#0B1018" />
        <rect x="176" y="84" width="88" height="44" rx="3" fill="#13243B" stroke="rgba(79,157,255,.6)" strokeWidth="1.5" />
        <path d="M186 97h40M186 107h64M186 117h50" stroke="rgba(79,157,255,.55)" strokeWidth="3" strokeLinecap="round" />
        <rect x="282" y="94" width="36" height="8" rx="2" fill="#1A2230" />
        <circle cx="110" cy="134" r="40" stroke="#3A475A" strokeWidth="9" fill="none" />
        <path d="M71 134h26M123 134h26M110 147v27" stroke="#3A475A" strokeWidth="7" />
        <circle cx="110" cy="134" r="13" fill="#232C3A" />
      </>
    );
  } else {
    scene = (
      <>
        <rect x="-2000" y="-2000" width="4400" height="4400" fill="#06090D" />
        <rect x="30" y="8" width="300" height="134" rx="12" fill="#0D131C" stroke="#263246" strokeWidth="1.5" />
        <Gauge cx={92} cy={80} r={44} needle={150} />
        <Gauge cx={268} cy={80} r={44} needle={160} />
        <rect x="138" y="50" width="84" height="56" rx="4" fill="#0A0F16" stroke="#263246" strokeWidth="1.5" />
        <text x="180" y="82" textAnchor="middle" style={{ fontFamily: 'var(--f-num)', fontVariantNumeric: 'tabular-nums' }} fontSize="17" fontWeight="600" fill="#E6EDF7">
          {String(car.km).padStart(6, '0')}
        </text>
        <text x="180" y="98" textAnchor="middle" style={{ fontFamily: 'var(--f-label)' }} fontSize="10" letterSpacing="1.5" fill="#8E9BB0">
          KM
        </text>
      </>
    );
  }

  return (
    <svg viewBox={box} preserveAspectRatio="xMidYMid meet" className="art" {...a11y}>
      {scene}
    </svg>
  );
}
