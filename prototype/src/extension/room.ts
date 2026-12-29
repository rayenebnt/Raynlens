// What the readers of the houses' live rooms share (Marhaba's in mh-room.ts, Al Qaryah's in aq-room.ts, Copart's in cp-room.ts, Gulf Cars
// Auction's in gc-room.ts): what is read of a room, its pauses, and the figures of a page, in the digits and the way of writing numbers of
// whoever has it open.

/** A sale of a house's live room, or a lane of it (Al Qaryah's, Copart's), as its page shows it: the branch its header names; the car on the
 *  block, by its run number, its name and year as the room writes them, and its photo; the highest bid; the cars it lists next
 *  (Marhaba's "Upcoming Vehicles"), in their order; and the light it shows everyone, that the highest bid wins or that the
 *  seller has yet to accept it. The amount is null when the room shows none, or in another currency than the dirham (Marhaba's sales in Oman
 *  are in rials: `aed` false). Nothing else of the room is read: neither who bids nor the visitor's own bids, nor any price
 *  the seller wants. */
export interface Room {
  branch: string | null;
  /** Al Qaryah, Copart: which of its lanes, "lane-a". */
  lane: string | null;
  run: number | null;
  /** The car's own number at the house, when it is known: the lot number, which Al Qaryah's page and Copart's give; at Marhaba, that of
   *  the car's page, which the list of the cars to come had until the car came up (lib/block.ts cameUp). Never known at Gulf Cars Auction,
   *  whose room gives its cars' places alone. */
  lot: number | null;
  name: string | null;
  year: number | null;
  /** The address of the car's photo, the first of those the room shows everyone; null when it shows none, at Copart (cp-room.ts), and at Gulf
   *  Cars Auction, whose photos the server has from the house's list. For a moment after the car has changed, it may still be that of the
   *  one before (hall.ts). */
  photo: string | null;
  amount: number | null;
  /** The room's amounts are in dirhams; false in another currency; null when no amount could be read. */
  aed: boolean | null;
  /** The light of the sale. True, green: the room says that the highest bid wins (the seller's minimum is reached, or there is none).
   *  False: it does not, and the seller has yet to accept that bid. Null when the room says nothing of it. */
  green: boolean | null;
  /** The cars to come, by their numbers at the house (that of their page), at Gulf Cars Auction by their places in the sale (`run`);
   *  `whole`: as many as the room counts. */
  next: number[];
  whole: boolean;
  /** The sale is paused; null while it goes on. */
  pause: Pause | null;
}

/** The photos of a car in Marhaba's room, from either of its picture servers. What stands under uploads/public/ is none: the room
 *  shows it in place of a photo. The Raynlens server has the last word (collector/src/marhaba.ts mhPhotoIn). */
const MH_PHOTO = /^https:\/\/(?:api|cdn)\.marhabaauctions\.com\/(?!uploads\/public\/)(?:[\w-]+\/){0,6}[\w-][\w.-]*\.(?:jpe?g|png|webp)$/i;
export const isMhPhoto = (url: string) => MH_PHOTO.test(url);

/** A chassis number: 17 letters and figures. */
const CHASSIS = /(?<![a-z0-9])(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{17}(?![a-z0-9])/i;
export const holdsChassis = (text: string) => CHASSIS.test(text);
/** The address of a photo, when it may leave the page: none that holds a chassis number. */
export const photoToTell = (url: string | null | undefined) => (url && !holdsChassis(url) ? url : null);

/** A pause of a sale, as its room says it: for the prayer, or for another reason (the house's own words stay on its page), and
 *  when it ends, on this computer's clock (ms); null when the room gives no end. */
export interface Pause {
  prayer: boolean;
  until: number | null;
}

/** The house's words for a pause, "Prayer Break": it is one for the prayer. */
export const isPrayer = (words: string) => /\b(?:pray(?:er|ers|ing)?|salah|salat|salaat|namaz)\b/i.test(words) || /صلاة|الصلوات/.test(words);

/** A countdown in minutes and seconds, "12:30", in ms. Null for anything else. */
export function countdownIn(text: string): number | null {
  const m = /^(\d{1,3}):([0-5]\d)$/.exec(latinDigits(text).trim());
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 1000 : null;
}

/** A room with no end to give, or past the one it gave, shows a countdown that turns round from 10 seconds: it says nothing. */
const LOOP_MS = 10_000;
/** The same end is read a little sooner or later from one look to the next; much later while the room's tab is hidden, whose
 *  countdown then moves once a minute only. */
const SOONER_MS = 5_000;
const LATER_MS = 65_000;

/** When a pause ends, from what its countdown shows now (`left`, ms; null without one) and the end known so far. That one stays
 *  as long as the countdown agrees with it. */
export function pauseEnd(known: number | null, left: number | null, now: number): number | null {
  if (left === null || left <= LOOP_MS) return known !== null && known <= now + LOOP_MS + SOONER_MS ? known : null;
  const end = now + left;
  return known !== null && known > now && end >= known - SOONER_MS && end <= known + LATER_MS ? known : end;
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
