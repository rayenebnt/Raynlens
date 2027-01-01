// What the parts of the extension tell each other: the content script (on the auction houses' pages), the service worker
// and the side panel.

import type { Result } from '../lib/outcome';
import type { AdSeen, AdsPage } from './ads';
import type { AqRoom } from './aq-days';
import type { AqSeen } from './aq-read';
import type { CalendarSent } from './calendars';
import type { CpSeen } from './cp-read';
import type { EndSaid, HallBlock } from './hall';
import type { PlSeen } from './pl-read';
import type { MhSite } from './mh';
import type { Category } from './remembered';
import type { Room } from './room';

/** During a live sale, what a page says of it: the car on the block (its Raynlens id, else its run number) and the amount
 *  bid now, in AED. Null when the page does not say. A car Raynlens does not have comes with its name and year as the
 *  page writes them: it is then never taken for the car Raynlens has at its run number. `green`: the sale's light, when the
 *  room shows it (lib/car.ts Hall.green). `next`: the cars to come after it, by their Raynlens ids, in the hall's order, when
 *  it is known. */
export interface Block {
  id: string | null;
  run: number | null;
  amount: number | null;
  green?: boolean | null;
  name?: string | null;
  year?: number | null;
  next?: string[];
}

/** What the open page shows, as the content script reads it. Bids are in AED (on Marhaba, the starting price); null when
 *  not read. A Marhaba car's id is mh-<number>, as in the Raynlens data; an Al Qaryah car's is aq-<lot>, its bid the
 *  starting price; a PLC Auction car's is pl-<number>, its bid (in dollars there) or its fixed price. A Marhaba sale's page
 *  (/auctions/live/<id>) is a 'sale': the cars it shows, and the car on the block when it says. A house's live room, as that of Copart's
 *  sales online, is a 'room': each sale or lane under way on it, and whether the browser translates the page (its text may then stop
 *  following the sale). `abroad`: a car or a sale outside the Emirates, which Raynlens leaves alone: PLC Auction's and Copart's cars of other
 *  countries, Marhaba's sales in Oman, priced in rials. PLC Auction's addresses are given without the chassis number they
 *  may hold (pl.ts plShort). A Copart car's id is cp-<lot>, its bid the best one placed online; `unread`: its cars show there in
 *  another language than English, which Raynlens does not read (cp-read.ts); `total`: how many lots the list of one of its sales counts, which
 *  shows them a page at a time. The calendar of Al Qaryah or of Copart is a 'calendar' (CalendarPage). `site`, on Marhaba's, to the team: what the Raynlens site
 *  has of what the page shows. */
export type PageInfo =
  | { kind: 'lot'; url: string; id: string; bid: number | null; bids: number | null; abroad?: true }
  | { kind: 'list'; url: string; lots: { id: string; bid: number | null }[]; total?: number; site?: MhSite }
  | { kind: 'sale'; url: string; sale: number; lots: { id: string; bid: number | null }[]; block: Block | null; abroad?: true; site?: MhSite }
  | { kind: 'room'; url: string; rooms: Room[]; translated: boolean; lots: { id: string; bid: number | null }[]; site?: MhSite }
  | AdsPage
  | CalendarPage
  | { kind: 'other'; url: string; abroad?: true; unread?: true; site?: MhSite };

/** The calendar of Al Qaryah or of Copart, and what became of it: being read (and sent), on the Raynlens site (`kept`), waiting for the
 *  server, which does not answer (`down`) or no longer takes this version of the extension (`key`), or not a calendar Raynlens knows
 *  how to read. `sales`: how many it announces; `until`: when the last one is, ms. */
export interface CalendarPage {
  kind: 'calendar';
  url: string;
  state: 'reading' | 'kept' | 'down' | 'key' | 'unread';
  sales: number;
  until: number | null;
}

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
  if (a.kind === 'won' && typeof a.car === 'string' && /^(?:(?:mh|aw|aq|pl|cp|gc)-)?\d+$/.test(a.car)) return { kind: 'won', car: a.car, at: a.at };
  return null;
}

/** What the server knows of a car in the hall: the last bid seen on it (null before the first), whether it is on the block now,
 *  as the hall is followed, whether its turn is over, and what became of it then, with what tells it, when something does. */
export interface HallBid {
  bid: number | null;
  on: boolean;
  done: boolean;
  result?: Result;
}

export type Message =
  /** Content script → worker: the compact data of every lot (lite.ts). */
  | { type: 'rl:lite' }
  /** Content script → worker: what these cars of Al Qaryah are worth (aq-store.ts). Its answer is the compact data of
   *  those cars alone, with the ones the site has a photo of when the team asks (dev.ts), or null when there is none. `again`: the
   *  reader asks for the photos the site lacks, even those sent a moment ago. */
  | { type: 'rl:estimate'; house?: undefined; cars: AqSeen[]; again?: boolean }
  /** The same for these cars of PLC Auction (pl-store.ts). `photos`: the addresses the page shows their photos from, by the
   *  car's name there; the worker alone uses them (photos.ts), the server is not told of them. */
  | { type: 'rl:estimate'; house: 'pl'; cars: PlSeen[]; photos: Record<string, string> }
  /** The same for these cars of Copart (cp-store.ts), those of its live sales too (cp-live.ts), their photos by lot number. `list`, from the
   *  team's browsers: the page is one of the list of a sale (cp.ts cpListOf), with every lot it shows; it stays in the browser. */
  | { type: 'rl:estimate'; house: 'cp'; cars: CpSeen[]; photos: Record<string, string>; list?: { name: string; lots: number[] } }
  /** Panel → content script: open the page of this car of Al Qaryah, PLC Auction or Copart, from its card or its row: the first has
   *  no address, the second may have one with the chassis number. */
  | { type: 'rl:open-card'; id: string }
  /** Panel → content script: bring into view the foot of Copart's list, where its other pages are picked. */
  | { type: 'rl:show-foot' }
  /** Content script → worker: the car on the block of each sale the live room shows, its highest bid and the hall's light (hall.ts),
   *  which the worker tells the Raynlens server from the team's browsers only (dev.ts), as all that follows down to `rl:calendar`.
   *  `page`: a name drawn at random as the page opened, to tell it from another's; `room`: the number in the address of the room,
   *  when it has one (at Gulf Cars Auction, that of the sale). Its answer: whether it was heard, by the server when it is told. */
  | { type: 'rl:hall'; house: 'mh' | 'aq' | 'cp' | 'gc'; page: string; room?: string; blocks: HallBlock[] }
  /** Content script → worker: the lanes a page of Copart's live sale has, by their letters, with a car on their block yet or not. For the tabs
   *  this browser opened by itself (opener.ts), which it stays in. */
  | { type: 'rl:lanes'; lanes: string[] }
  /** Content script → worker: a page of Marhaba says that a sale is over (hall.ts endTeller), for that server. Its answer: whether it
   *  took it. */
  | { type: 'rl:hall-end'; page: string; room?: string; ended: EndSaid }
  /** Content script → worker: the live rooms of the sales a list of Al Qaryah's cars is of (aq-days.ts roomsIn), for that server. Its
   *  answer: whether the server heard them. */
  | { type: 'rl:rooms'; rooms: AqRoom[] }
  /** Content script → worker: the sales the calendar of Al Qaryah or of Copart announces (calendars.ts), for the Raynlens server. Its
   *  answer: what became of them, as the page's state says it (CalendarPage). */
  | { type: 'rl:calendar'; calendar: CalendarSent }
  /** Content script → worker: the numbers of the cars and of the sales a page of Marhaba shows, for that server too, which reads that house by
   *  itself. Its answer: what the site has of them (mh.ts), or null when it does not say. */
  | { type: 'rl:marhaba'; cars: number[]; sales: number[] }
  /** Content script → worker: the last bids seen in the halls, for the box on a car's own page. Its answer: a HallBid by car
   *  (its key), those on a block or that came up these last minutes, or null when the server does not answer. */
  | { type: 'rl:hall-bids' }
  /** Content script → worker: the ads of the page of dubizzle or YallaMotor (ads.ts), for the Raynlens server. Its answer: what the
   *  server says of them (AdsTaken), or null when it does not answer. */
  | { type: 'rl:ads'; ads: AdSeen[] }
  /** The Raynlens site's page → worker: « Développeur » as it remembers it, for this extension, which has none. Its answer: what the
   *  server says of the code (dev.ts DevSaid). */
  | { type: 'rl:team'; team: Category }
  /** Panel → worker: open again the live room of this sale, whose tab the reader had closed (opener.ts). */
  | { type: 'rl:reopen'; sale: string }
  /** Panel, or the page being read → worker: go on reading the pages of Al Qaryah's cars, one after the other, or stop (carpager.ts). */
  | { type: 'rl:pages'; on: boolean }
  /** Panel → worker: gather the ads the auctions' cars wait for, on dubizzle and YallaMotor, in tabs of this window, those that
   *  matter first or `all` of them (gather.ts); or stop. */
  | { type: 'rl:gather'; on: boolean; all?: boolean; window?: number }
  /** Content script → worker: answer in this long (ms). A tab that is not in view has its own timers held back. */
  | { type: 'rl:wake'; ms: number }
  /** Content script → worker: open the side panel beside this tab (a click on the Raynlens box), on what `ask` says. */
  | { type: 'rl:open-panel'; ask?: PanelAsk }
  /** Content script → worker and panel: the page changed; panel → content script: what does the page show? */
  | { type: 'rl:page'; page?: PageInfo };

export const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('rl:');
