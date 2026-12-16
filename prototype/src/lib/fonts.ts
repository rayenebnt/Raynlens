// Typeface pairings under review. Each one fills four roles; app.css holds the matching
// [data-font] rules, and styles/fonts.ts loads the files.

export type FontId = 'grotesk' | 'plex' | 'geist' | 'barlow' | 'rubik';

export interface FontOption {
  id: FontId;
  letter: string;
  /** Family names per role, as shown to the reader. */
  title: string;
  text: string;
  num: string;
  /** Family planned for the right-to-left version. */
  arabic: string;
}

export const FONTS: readonly FontOption[] = [
  { id: 'grotesk', letter: 'A', title: 'Space Grotesk', text: 'Inter', num: 'IBM Plex Mono', arabic: 'IBM Plex Sans Arabic' },
  { id: 'plex', letter: 'B', title: 'IBM Plex Sans', text: 'IBM Plex Sans', num: 'IBM Plex Mono', arabic: 'IBM Plex Sans Arabic' },
  { id: 'geist', letter: 'C', title: 'Geist', text: 'Geist', num: 'Geist Mono', arabic: 'Noto Kufi Arabic' },
  { id: 'barlow', letter: 'D', title: 'Barlow Semi Condensed', text: 'Barlow', num: 'Barlow Semi Condensed', arabic: 'Cairo' },
  { id: 'rubik', letter: 'E', title: 'Rubik', text: 'Rubik', num: 'Rubik', arabic: 'Rubik' },
];

export const DEFAULT_FONT: FontId = 'grotesk';
export const RECOMMENDED_FONT: FontId = 'plex';

export const isFontId = (v: unknown): v is FontId => FONTS.some((o) => o.id === v);
export const fontOf = (id: FontId): FontOption => FONTS.find((o) => o.id === id) ?? FONTS[0];
