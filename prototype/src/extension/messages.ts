// What the parts of the extension tell each other: the content script (on the auction houses' pages), the service worker
// and the side panel.

import type { AdSeen, AdSite, AdsTaken } from './ads';
import type { AqSeen } from './aq-read';
import type { HallBlock } from './hall';
import type { PlSeen } from './pl-read';
import type { Room } from './room';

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

/** A page of dubizzle or YallaMotor (ads-page.ts): what became of its ads. `none`: it shows none; `reading`: the server has them
 *  and has not answered yet; `down`: it does not answer; `off`: the reader turned their reading off. With them, what the server
 *  said of them, all told. */
export interface AdsPage extends AdsTaken {
  kind: 'ads';
  url: string;
  site: AdSite;
  state: 'off' | 'none' | 'reading' | 'done' | 'down';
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
  | AdsPage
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

/** What the server knows of a car in the hall: the last bid seen on it (null before the first), whether it is on the block now,
 *  as someone has the room open, and whether its turn is over. */
export interface HallBid {
  bid: number | null;
  on: boolean;
  done: boolean;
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
  /** Content script → worker: the car on the block of each sale the live room shows and its highest bid, for the Raynlens
   *  server (hall.ts). `page`: a name drawn at random as the page opened, to tell it from another's. Its answer: whether the
   *  server heard it. */
  | { type: 'rl:hall'; house: 'mh' | 'aq'; page: string; blocks: HallBlock[] }
  /** Content script → worker: the last bids seen in the halls, for the box on a car's own page. Its answer: a HallBid by car
   *  (its key), those on a block or that came up these last minutes, or null when the server does not answer. */
  | { type: 'rl:hall-bids' }
  /** Content script → worker: the ads of the page of dubizzle or YallaMotor (ads.ts), for the Raynlens server. Its answer: what the
   *  server says of them (AdsTaken), or null when it does not answer. */
  | { type: 'rl:ads'; ads: AdSeen[] }
  /** Content script → worker: answer in this long (ms). A tab that is not in view has its own timers held back. */
  | { type: 'rl:wake'; ms: number }
  /** Content script → worker: open the side panel beside this tab (a click on the Raynlens box), on what `ask` says. */
  | { type: 'rl:open-panel'; ask?: PanelAsk }
  /** Content script → worker and panel: the page changed; panel → content script: what does the page show? */
  | { type: 'rl:page'; page?: PageInfo };

export const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('rl:');
