// What the parts of the extension tell each other: the content script (on Emirates Auction and Marhaba), the service
// worker and the side panel.

/** During a live sale, what a page says of it: the car on the block (its Raynlens id, else its run number) and the amount
 *  bid now, in AED. Null when the page does not say. A car Raynlens does not have comes with its name and year as the
 *  page writes them: it is then never taken for the car Raynlens has at its run number. */
export interface Block {
  id: string | null;
  run: number | null;
  amount: number | null;
  name?: string | null;
  year?: number | null;
}

/** A sale of Marhaba's live room, as its page shows it: the branch its header names; the car on the block, by its run
 *  number, and its name and year as the room writes them; the highest bid. The amount is null when the room shows none,
 *  or in another currency than the dirham (Marhaba's sales in Oman are in rials: `aed` false). Nothing else of the room
 *  is read: neither who bids nor the visitor's own bids. */
export interface Room {
  branch: string | null;
  run: number | null;
  name: string | null;
  year: number | null;
  amount: number | null;
  /** The room's amounts are in dirhams; false in another currency; null when no amount could be read. */
  aed: boolean | null;
}

/** What the open page shows, as the content script reads it. Bids are in AED (on Marhaba, the starting price); null when
 *  not read. A Marhaba car's id is mh-<number>, as in the Raynlens data. A Marhaba sale's page (/auctions/live/<id>) is a
 *  'sale': the cars it shows, and the car on the block when it says. Marhaba's live room is a 'room': each sale under way
 *  on it, and whether the browser translates the page (its text may then stop following the sale). */
export type PageInfo =
  | { kind: 'lot'; url: string; id: string; bid: number | null; bids: number | null }
  | { kind: 'list'; url: string; lots: { id: string; bid: number | null }[] }
  | { kind: 'sale'; url: string; sale: number; lots: { id: string; bid: number | null }[]; block: Block | null }
  | { kind: 'room'; url: string; rooms: Room[]; translated: boolean; lots: { id: string; bid: number | null }[] }
  | { kind: 'other'; url: string };

export type Message =
  /** Content script → worker: the compact data of every lot (lite.ts). */
  | { type: 'rl:lite' }
  /** Content script → worker: open the side panel beside this tab (a click on the Raynlens box). */
  | { type: 'rl:open-panel' }
  /** Content script → worker and panel: the page changed; panel → content script: what does the page show? */
  | { type: 'rl:page'; page?: PageInfo };

export const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('rl:');
