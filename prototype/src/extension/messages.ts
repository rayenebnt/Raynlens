// What the parts of the extension tell each other: the content script (on the auction houses' pages), the service worker
// and the side panel.

import type { AqSeen } from './aq-read';
import type { HallBlock } from './hall';
import type { PlSeen } from './pl-read';

/** During a live sale, what a page says of it: the car on the block (its Raynlens id, else its run number) and the amount
 *  bid now, in AED. Null when the page does not say. A car Raynlens does not have comes with its name and year as the
 *  page writes them: it is then never taken for the car Raynlens has at its run number. `next`: the cars to come after it,
 *  by their Raynlens ids, in the hall's order, when it is known. */
export interface Block {
  id: string | null;
  run: number | null;
  amount: number | null;
  name?: string | null;
  year?: number | null;
  next?: string[];
}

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

/** What the open page shows, as the content script reads it. Bids are in AED (on Marhaba, the starting price); null when
 *  not read. A Marhaba car's id is mh-<number>, as in the Raynlens data; an Al Qaryah car's is aq-<lot>, its bid the
 *  starting price; a PLC Auction car's is pl-<number>, its bid (in dollars there) or its fixed price. A Marhaba sale's page
 *  (/auctions/live/<id>) is a 'sale': the cars it shows, and the car on the block when it says. A house's live room is a
 *  'room': each sale under way on it, and whether the browser translates the page (its text may then stop following the
 *  sale). `abroad`: a car or a sale outside the Emirates, which Raynlens leaves alone: PLC Auction's cars of other
 *  countries, Marhaba's sales in Oman, priced in rials. PLC Auction's addresses are given without the chassis number they
 *  may hold (pl.ts plShort). */
export type PageInfo =
  | { kind: 'lot'; url: string; id: string; bid: number | null; bids: number | null; abroad?: true }
  | { kind: 'list'; url: string; lots: { id: string; bid: number | null }[] }
  | { kind: 'sale'; url: string; sale: number; lots: { id: string; bid: number | null }[]; block: Block | null; abroad?: true }
  | { kind: 'room'; url: string; rooms: Room[]; translated: boolean; lots: { id: string; bid: number | null }[] }
  | { kind: 'other'; url: string; abroad?: true };

/** What a click in a lot's box asks the side panel to show as it opens: the form of a car won, or « Mes achats ». */
export type PanelAsk = { kind: 'won'; car: string } | { kind: 'bought' };

/** Where the worker leaves that ask for the panel (the session's storage), with when it was asked. */
export const ASK_KEY = 'rl.ask';

/** An ask as the panel finds it: one it can act on, else null. */
export function askOf(v: unknown): (PanelAsk & { at: number }) | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as { kind?: unknown; car?: unknown; at?: unknown };
  if (typeof a.at !== 'number' || !Number.isFinite(a.at)) return null;
  if (a.kind === 'bought') return { kind: 'bought', at: a.at };
  if (a.kind === 'won' && typeof a.car === 'string' && /^(?:(?:mh|aw|aq|pl)-)?\d+$/.test(a.car)) return { kind: 'won', car: a.car, at: a.at };
  return null;
}

export type Message =
  /** Content script → worker: the compact data of every lot (lite.ts). */
  | { type: 'rl:lite' }
  /** Content script → worker: what these cars of Al Qaryah are worth (aq-store.ts). Its answer is the compact data of
   *  those cars alone, with the ones the site has a photo of, or null when there is none. `again`: the reader asks for the
   *  photos the site lacks, even those sent a moment ago. */
  | { type: 'rl:estimate'; house?: undefined; cars: AqSeen[]; again?: boolean }
  /** The same for these cars of PLC Auction (pl-store.ts). `photos`: the addresses the page shows their photos from, by the
   *  car's name there; the worker alone uses them (pl-photos.ts), the server is not told of them. */
  | { type: 'rl:estimate'; house: 'pl'; cars: PlSeen[]; photos: Record<string, string> }
  /** Panel → content script: open the page of this car of Al Qaryah or PLC Auction, from its card: the card has no address,
   *  or one with the chassis number. */
  | { type: 'rl:open-card'; id: string }
  /** Content script → worker: the car on the block of each sale the live room shows, for the Raynlens server (hall.ts). Its
   *  answer: whether the server heard it. */
  | { type: 'rl:hall'; house: 'mh' | 'aq'; blocks: HallBlock[] }
  /** Content script → worker: open the side panel beside this tab (a click on the Raynlens box), on what `ask` says. */
  | { type: 'rl:open-panel'; ask?: PanelAsk }
  /** Content script → worker and panel: the page changed; panel → content script: what does the page show? */
  | { type: 'rl:page'; page?: PageInfo };

export const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('rl:');
