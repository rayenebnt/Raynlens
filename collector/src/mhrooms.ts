// The live rooms Marhaba has open now, by its public page of them (/auctions/live/join, which its robots.txt allows).
//
// A sale is announced for an hour. Its room opens when Marhaba opens it: some minutes later, much later, or not at all; and closes with the
// sale, often long before the end its page announces. That page shows everyone the rooms that are open, each with the car on its block.
// With only one open, it leads to the page of that room, which shows the same.
//
// Read there, of each room: its number and that of its sale, where it takes place, the run number of the car on its block and the
// address of its page, the amount of the last bid, the label above it (« PURE SALE »: the highest bid wins the car), and whether the sale is
// paused. Never who bids, calls or sells, nor anything else the page is written with and does not show: the rest is not looked at.
import { dataOf, idOf, jsonAt, valueOf, wordsOf } from './marhaba.ts';

/** A live room that is open, and the car on its block. */
export interface MhRoom {
  /** Its own number, at the end of the address of its page. */
  room: string;
  /** The number of its sale; null when the page gives none. */
  sale: number | null;
  /** Where it takes place, as the page writes it. */
  place: string | null;
  /** The car on its block: its run number, then its number, its name ("TOYOTA CAMRY") and its year by the address of its page. Null when
   *  there is none yet. */
  run: number | null;
  car: number | null;
  name: string | null;
  year: number | null;
  /** AED: the last bid on it, or the price it opens at while nobody bids; null when the page gives none. */
  bid: number | null;
  /** The highest bid wins it; else its seller has yet to accept it. Null when the page does not say. */
  green: boolean | null;
  /** The sale is paused. */
  paused: boolean;
}

/** What the page says: the rooms open now, none when no sale is live; or the only one, whose own page shows it. */
export interface MhRooms {
  open: MhRoom[];
  to?: string;
}

const ROOM = /^[0-9a-f]{24}$/;
/** With one room open, the page leads to it: that is written in it, for the browser to go there. */
const LEADS_TO = /NEXT_REDIRECT;(?:replace|push);\/(?:[a-z]{2}\/)?auctions\/live\/join\/([0-9a-f]{24})(?=[;?/])/;
/** What the page is written with when no room is open: those words, or the cards of the sales to come, each with the way to its cars. */
const NONE = /\bNo Live Auctions?\b/i;
const CARD = /<a\b[^>]*?\bhref="(?:https:\/\/(?:www\.)?marhabaauctions\.com)?\/auctions\/live\/\d+[/"?#]/i;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);
const whole = (v: unknown): number | null => (v !== null && v !== '' && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

/** The sales of the page's list of them; null when it has none. */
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

/** Whether a sale of that list is live, as the page tells it. */
const isLive = (a: Obj): boolean => {
  const said = [a.actual_live, a.is_live, a.auction_status].filter((v) => v !== undefined && v !== null);
  return !said.length || said.some((v) => Number(v) === 1);
};

/** The car an address leads to: "2019-toyota-camry-12345". */
function carAt(permalink: unknown): Pick<MhRoom, 'car' | 'name' | 'year'> {
  const car = idOf(permalink);
  const m = car === null ? null : /^(?:(\d{4})-)?(.*)-\d+$/.exec(String(permalink));
  return { car, name: m?.[2] ? m[2].replaceAll('-', ' ').toUpperCase().slice(0, 80) : null, year: m?.[1] ? Number(m[1]) : null };
}

/** The last bid of a list of them: its amount only. */
const lastOf = (bids: unknown): number | null => {
  const last: unknown = Array.isArray(bids) ? bids.at(-1) : null;
  return isObj(last) ? whole(last.bid_amount) : null;
};

/** Its state, as its page draws it: 1 is the label « PURE SALE ». */
const greenOf = (state: unknown): boolean | null => (state === null || state === undefined || state === '' || !Number.isFinite(Number(state)) ? null : Number(state) === 1);

/** A room as the list gives it: with its sale, the car on its block. */
function roomOf(a: Obj): MhRoom[] {
  const room = text(a._id);
  if (!room || !ROOM.test(room) || !isLive(a)) return [];
  const run = whole(a.order);
  const car = run === null ? { car: null, name: null, year: null } : carAt(a.permalink);
  return [{ room, sale: whole(a.new_index), place: text(a.location_id), run, ...car, bid: run === null ? null : lastOf(a.vehicle_bids), green: run === null ? null : greenOf(a.approval_status), paused: Number(a.is_paused) === 2 }];
}

/** The room a page is of, as it gives it apart from the list: its sale, and the car on its block. */
function ownRoom(data: string): MhRoom[] {
  const inside = (v: unknown, key: string): Obj | null => (isObj(v) && isObj(v[key]) ? v[key] : null);
  const sale = inside(valueOf(data, 'initialDetails'), 'auction');
  const room = text(sale?._id);
  if (!sale || !room || !ROOM.test(room) || !isLive(sale)) return [];
  const its = inside(valueOf(data, 'initialVehicle'), 'auction_vehicle');
  const on = inside(its, 'current_vehicle');
  const run = whole(on?.new_index) ?? whole(on?.run_number);
  const at = { room, sale: whole(sale.new_index), place: text(sale.location_id), paused: Number(sale.is_paused) === 2 };
  if (!its || !on || run === null) return [{ ...at, run: null, car: null, name: null, year: null, bid: null, green: null }];
  return [{ ...at, run, ...carAt(its.permalink), bid: lastOf(on.vehicle_bids) ?? whole(its.bid_starting), green: greenOf(on.approval_status) }];
}

/** What a page of the live rooms says, or that of one of them. Null when it is not a page we know: nothing follows from it. */
export function readRooms(html: string): MhRooms | null {
  const to = LEADS_TO.exec(html)?.[1];
  if (to) return { open: [], to };
  const data = dataOf(html);
  const sales = listed(data);
  const rooms = new Map<string, MhRoom>();
  // The list may name the room of a page without the car on its block.
  for (const r of [...ownRoom(data), ...(sales ?? []).flatMap(roomOf)]) if (r.run !== null || !rooms.has(r.room)) rooms.set(r.room, r);
  if (sales?.length && !rooms.size) return null;
  return rooms.size || sales || NONE.test(wordsOf(html)) || CARD.test(html) ? { open: [...rooms.values()].sort((a, b) => (a.sale ?? 0) - (b.sale ?? 0) || a.room.localeCompare(b.room)) } : null;
}

/** What a page without a room writes from "No live auction" on, for the log: the sales to come, when it announces some. */
export function sinceNone(html: string): string {
  const words = wordsOf(html.replace(/<script[\s\S]*?<\/script>/gi, ' ')).replace(/[ |]*\|[ |]*/g, ' | ');
  const at = words.search(NONE);
  return at < 0 ? '' : words.slice(at, at + 500).trim();
}

/** The names a page writes its data under, for the log, when it is not one we know: never what stands under them. */
export function namesIn(html: string): string {
  const data = dataOf(html);
  const names = new Set([...data.matchAll(/"([A-Za-z_]\w{2,30})":/g)].map((m) => m[1]!));
  return `${html.length} characters, ${[...names].slice(0, 60).join(' ')}`;
}
