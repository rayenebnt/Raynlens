// Drawings shared by the site and by what the extension adds to Emirates Auction's pages, which cannot load React.

import type { Band } from './car';

/** The verdict shapes, in an 8 × 8 box: ▲ good, ◆ fair, ▼ risky, – no value. */
export const BAND_PATH: Record<Band, string> = {
  good: 'M4 1L7.5 7H.5z',
  fair: 'M4 .5L7.5 4 4 7.5.5 4z',
  risky: 'M4 7L.5 1h7z',
  none: 'M1 3.1h6v1.8H1z',
};

/** The logo, a magnifier over a gauge, as markup: the same drawing as Logo in components/bits.tsx. */
export const LOGO_SVG =
  '<svg class="logo" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
  '<circle cx="20" cy="20" r="13" stroke="#E6EDF7" stroke-width="3.6"/>' +
  '<path d="M30.47 30.47L41.2 41.2" stroke="#E6EDF7" stroke-width="5.5" stroke-linecap="square"/>' +
  '<path d="M13.5 20H10.8M15.4 15.4L13.49 13.49M20 13.5V10.8M24.6 15.4L26.51 13.49M26.5 20H29.2" stroke="#8E9BB0" stroke-width="1.8"/>' +
  '<path d="M20 20L28.27 14.75" stroke="#4F9DFF" stroke-width="3" stroke-linecap="round"/>' +
  '<circle cx="20" cy="20" r="2.6" fill="#4F9DFF"/>' +
  '</svg>';
