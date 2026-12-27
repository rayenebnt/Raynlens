// The live rooms Marhaba has open now, by its public page of them (/auctions/live/join, which its robots.txt allows).
//
// A sale is announced for an hour. Its room opens when Marhaba opens it, some minutes later, much later, or not at all, and closes
// with the sale, often long before the end its page announces. That page shows everyone the rooms that are open: with one, it leads to
// it; with several, it lists them.
//
// Only which rooms are open is read there: the number of each, and what the page says of its sale. Nothing of the car on its block, nor
// of anyone who sells, bids or calls the sale.
import { dataOf, dubaiAt, jsonAt, wordsOf } from './marhaba.ts';

/** A live room that is open. */
export interface MhRoom {
  /** Its own number, at the end of the address of its page. */
  room: string;
  /** What the page says of its sale, when it lists it: the numbers that may be the sale's, the hours given for its start (UTC), its place. */
  numbers: number[];
  at: string[];
  place: string | null;
}

const ROOM = /^[0-9a-f]{24}$/;
/** With one room open, the page leads to it: that is written in it, for the browser to go there. */
const LEADS_TO = /NEXT_REDIRECT;(?:replace|push);\/(?:[a-z]{2}\/)?auctions\/live\/join\/([0-9a-f]{24})(?=[;?/])/;
/** What the page is written with when no room is open: those words, or the cards of the sales to come, each with the way to its cars. */
const NONE = /\bNo Live Auctions?\b/i;
const CARD = /<a\b[^>]*?\bhref="(?:https:\/\/(?:www\.)?marhabaauctions\.com)?\/auctions\/live\/\d+[/"?#]/i;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The sales under one of the page's lists of them; null when it has no such list. */
function listed(data: string): Obj[] | null {
  const out: Obj[] = [];
  let found = false;
  for (let i = data.indexOf('"auctions":['); i >= 0; i = data.indexOf('"auctions":[', i + 1)) {
    const list = jsonAt(data, i + '"auctions":'.length);
    if (!Array.isArray(list)) continue;
    found = true;
    out.push(...list.filter(isObj));
  }
  return found ? out : null;
}

/** Whether a sale of that list is live, as the page tells it: it draws the room of each one it is given, and may be given others. */
const isLive = (a: Obj): boolean => [a.actual_live, a.is_live, a.auction_status].every((v) => v === undefined || v === null) || [a.actual_live, a.is_live].some((v) => Number(v) === 1) || Number(a.auction_status) === 1;

/** The rooms open now; none: the page says that no sale is live. Null when it is not a page we know: it says nothing. */
export function readRooms(html: string): MhRoom[] | null {
  const to = LEADS_TO.exec(html)?.[1];
  if (to) return [{ room: to, numbers: [], at: [], place: null }];
  const sales = listed(dataOf(html));
  const rooms = new Map<string, MhRoom>();
  for (const a of sales ?? []) {
    const room = text(a._id);
    if (!room || !ROOM.test(room) || !isLive(a)) continue;
    const at = [dubaiAt(text(a.auction_actual_date), text(a.auction_actual_time)), dubaiAt(text(a.auction_date), text(a.auction_time))];
    rooms.set(room, {
      room,
      numbers: [...new Set([a.new_index, a.auction_index, a.auction_number, a.index].map(Number).filter((n) => Number.isInteger(n) && n > 0))],
      at: [...new Set(at.filter((x) => x !== null))],
      place: text(a.location_id),
    });
  }
  if (sales?.length && !rooms.size) return null;
  return rooms.size || sales || NONE.test(wordsOf(html)) || CARD.test(html) ? [...rooms.values()] : null;
}

/** A room's number, short: its end is enough to tell it from another. */
export const shortRoom = (room: string): string => `…${room.slice(-4)}`;

/** What the log tells of a room is what its page shows to everyone. Of anything else, no more than its name: whose bid, whose car, its
 *  chassis number, the price its seller keeps to themselves… */
const SHOWN = /^(?:new_index|run_number|run_no|lot_no|order|sequence|completed_sequence|index|bid_amount|current_bid|highest_bid|starting_bid|bid_starting|total_bids|bid_increment|totalvehicles|is_live|actual_live|is_in_live|auction_status|approval_status|vehicle_status|is_paused|pause_seconds|before_auction|status|year|make|model|location_id|auction_date|auction_time|auction_actual_date|auction_actual_time|auction_end_date|auction_end_time)$/;

/** The names under which the page writes what it gives of a room, with the values of those SHOWN. */
function namesIn(v: unknown, key = '', deep = 0): string {
  if (Array.isArray(v)) return `[${v.length}${v.length && deep < 4 ? `: ${namesIn(v.at(-1), key, deep + 1)}` : ''}]`;
  if (isObj(v)) return deep < 4 ? `{${Object.entries(v).map(([k, x]) => `${k} ${namesIn(x, k, deep + 1)}`).join(', ')}}` : '{…}';
  if (v === null || typeof v === 'boolean') return String(v);
  if (SHOWN.test(key)) return JSON.stringify(v).slice(0, 48);
  return typeof v === 'string' ? `text(${v.length})` : typeof v;
}

/** How the page is written, for the log: what it gives of each room. */
export function shapeOfRooms(html: string): string {
  const data = dataOf(html);
  const sales = (listed(data) ?? []).slice(0, 4).map((a) => `${shortRoom(String(a._id ?? '?'))} ${namesIn(a)}`).sort();
  const lists = [...data.matchAll(/"auctions":(.{1,12})/g)].map((m) => m[1]);
  return [
    `${html.length} characters`,
    LEADS_TO.test(html) ? 'leads to a room' : '',
    NONE.test(wordsOf(html)) ? 'says there is none' : '',
    CARD.test(html) ? 'shows cards' : '',
    lists.length ? `lists ${lists.join(' | ')}` : '',
    sales.length ? `sales: ${sales.join('; ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
