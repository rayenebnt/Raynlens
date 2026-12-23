// What the readers of the houses' live rooms share (Marhaba's in content.ts, Al Qaryah's in aq-room.ts): what is read of a
// room, and the figures of a page, in the digits and the way of writing numbers of whoever has it open.

/** A sale of a house's live room (Marhaba's, Al Qaryah's), as its page shows it: the branch its header names; the car on the
 *  block, by its run number, and its name and year as the room writes them; the highest bid; the cars it lists next (Marhaba's
 *  "Upcoming Vehicles"), in their order. The amount is null when the room shows none, or in another currency than the dirham
 *  (Marhaba's sales in Oman are in rials: `aed` false). Nothing else of the room is read: neither who bids nor the visitor's
 *  own bids. */
export interface Room {
  branch: string | null;
  /** Al Qaryah: which of its lanes, "lane-a". */
  lane: string | null;
  run: number | null;
  /** The car's own number at the house, when the room gives it (Al Qaryah's lot number). */
  lot: number | null;
  name: string | null;
  year: number | null;
  amount: number | null;
  /** The room's amounts are in dirhams; false in another currency; null when no amount could be read. */
  aed: boolean | null;
  /** The cars to come, by their numbers at the house (that of their page); `whole`: as many as the room counts. */
  next: number[];
  whole: boolean;
}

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
