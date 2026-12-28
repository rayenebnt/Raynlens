import { LOGO_BOX, NAME_PATH, R_PATH, SMALL_R_BOX, SMALL_R_PATH } from '../lib/glyphs';

// The logo, as its files draw it (README « La marque »): in white, every page of Raynlens being dark; never stretched, nor in another
// colour. Its blue is for the tile of the icons alone. lib/glyphs.ts has the drawings, which the extension writes as markup.

/** The whole logo; `size` is the height of its R, in px. It reads « Raynlens », unless what holds it has a name of its own. */
export function Logo({ size, named = false }: { size: number; named?: boolean }) {
  return (
    <svg
      className="logo"
      width={size * 6.405}
      height={size * 1.5742}
      viewBox={LOGO_BOX}
      fill="#fff"
      {...(named ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Raynlens' })}
    >
      <path d={R_PATH} transform="translate(0 6)" />
      <path d={NAME_PATH} />
    </svg>
  );
}

/** The R alone, where the name is written beside it; with fewer bars when it is small. `size`: its height. */
export function Mark({ size }: { size: number }) {
  const small = size < 32;
  return (
    <svg className="mark" width={small ? size : size * 0.94} height={size} viewBox={small ? SMALL_R_BOX : '0 0 94 100'} fill="#fff" aria-hidden="true">
      <path d={small ? SMALL_R_PATH : R_PATH} />
    </svg>
  );
}

/** The icon of the site and of the extension, as a browser or a phone shows it: the R on its blue tile. */
export function AppIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" rx="3.5" fill="#1746FF" />
      <path d={SMALL_R_PATH} fill="#fff" />
    </svg>
  );
}
