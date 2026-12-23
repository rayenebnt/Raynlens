// What the readers of the houses' live rooms share (Marhaba's in content.ts, Al Qaryah's in aq-room.ts): the figures of a
// page, in the digits and the way of writing numbers of whoever has it open.

/** Arabic-Indic and Persian digits as Latin ones. */
export const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** The one whole number of a text: "Run# 76", "Run No 76", "Course n° 76" once the browser translates it. Null with none or
 *  several. */
export function wholeIn(text: string): number | null {
  const groups = latinDigits(text).match(/\d+/g);
  return groups?.length === 1 && groups[0].length <= 4 ? Number(groups[0]) : null;
}

/** An amount as a room writes it, in the visitor's own way of writing numbers (Marhaba's uses the browser's):
 *  "36,000", "36 000", "36.000", "36’000", "٣٦٬٠٠٠", "9500". Null for anything else, a decimal part included. */
export function roomAmount(text: string): number | null {
  const t = latinDigits(text).trim();
  if (!/^(?:\d{1,3}(?:[\s\u00a0\u202f,.'\u2019\u066c]\d{2,3})+|\d+)$/.test(t)) return null;
  return Number(t.replace(/\D/g, ''));
}
