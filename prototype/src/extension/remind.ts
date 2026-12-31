// The reminder of the sales in the hall: as a sale of Marhaba, Al Qaryah or Gulf Cars Auction starts, the browser shows a notification, one
// click from the live room. Someone of the team who then has that room open lets everyone follow the hall on the Raynlens site,
// second by second (hall.ts, dev.ts). Here, without the browser: which sale to tell now, when to look again, and the words. The rest is the
// worker's (reminder.ts).

import { branchText } from '../lib/branch.ts';
import { AR_RM } from '../lib/i18n-ar-remind.ts';
import { FR_RM } from '../lib/i18n-fr-remind.ts';
import { EN_RM, type RmKey } from '../lib/i18n-remind.ts';
import { filler, frenchText, LOCALE, type Lang, type Vars } from '../lib/lang.ts';
import { isStraight } from './way.ts';

/** The houses that sell in the hall. */
export const HALL_HOUSES = ['mh', 'aq', 'gc'] as const;
export type HallHouse = (typeof HALL_HOUSES)[number];
/** And Copart, which sells online alone, one car after the other: the houses whose live sales the reader's tabs follow (notes.ts), and that
 *  open by themselves (opening.ts). */
export const LIVE_HOUSES = [...HALL_HOUSES, 'cp'] as const;
export type LiveHouse = (typeof LIVE_HOUSES)[number];

/** A sale of one of them to come or under way (times in ms). */
export interface SaleAhead<House extends LiveHouse> {
  house: House;
  id: number;
  at: number;
  /** The end its house announces, if any. */
  endsAt: number | null;
  branch: string | null;
  cars: number;
  /** Of Al Qaryah's, the number of its live room, once it is known (way.ts); of Gulf Cars Auction's, the sale's own, always. */
  room?: string;
  /** Of Copart's under way: its lanes the server knows of, over or not; and whether it has more, by its cars (halls.ts lanesKnown). */
  lanes?: string[];
  more?: boolean;
  /** Of Copart's: the number of its yard, once its calendar gave it (cp-days.ts). */
  yard?: string;
}
/** A sale in the hall. */
export type HallSaleAhead = SaleAhead<HallHouse>;
export type LiveSaleAhead = SaleAhead<LiveHouse>;

/** The sales as the server lists them (GET /api/sales), or as they were kept, of these houses: the ones that make sense, the first to start
 *  first. */
export function salesIn<House extends LiveHouse>(list: unknown, houses: readonly House[]): SaleAhead<House>[] {
  if (!Array.isArray(list)) return [];
  return list
    .flatMap((s: Record<string, unknown> | null): SaleAhead<House>[] => {
      const at = Date.parse(String(s?.at));
      const endsAt = Date.parse(String(s?.endsAt));
      const house = houses.find((h) => h === s?.house);
      if (!s || !house || !Number.isSafeInteger(s.id) || Number.isNaN(at)) return [];
      return [
        {
          house,
          id: s.id as number,
          at,
          endsAt: endsAt > at ? endsAt : null,
          branch: typeof s.branch === 'string' ? s.branch.slice(0, 60) : null,
          cars: Number.isSafeInteger(s.cars) && (s.cars as number) > 0 ? (s.cars as number) : 0,
          ...(house === 'gc' ? { room: String(s.id) } : typeof s.room === 'string' && /^[0-9a-f]{24}$/.test(s.room) ? { room: s.room } : {}),
          ...(house === 'cp' && Array.isArray(s.lanes) && {
            lanes: s.lanes.filter((l): l is string => typeof l === 'string' && /^[a-z]$/.test(l)),
            more: s.more === true,
          }),
          ...(house === 'cp' && /^\d{3}$/.test(String(s.yard)) && { yard: String(s.yard) }),
        },
      ];
    })
    .sort((a, b) => a.at - b.at || a.id - b.id);
}
/** Those in the hall. */
export const salesOf = (list: unknown): HallSaleAhead[] => salesIn(list, HALL_HOUSES);

/** The sales are asked for again this often: one can be added, moved or called off on its very day. */
export const LOOK_MS = 15 * 60_000;
/** With the browser opened once a sale has started, it is still told for this long. */
export const LATE_MS = 3 * 3_600_000;
/** Told as starting for this long; past it, as under way, since its hour. */
const STARTING_MS = 10 * 60_000;
/** A sale put off by this much is told again, at its new hour. The hour of Al Qaryah's sales, read on its pages, can move by
 *  a few minutes. */
const MOVED_MS = 30 * 60_000;
/** The sales told are remembered this long. */
const TOLD_MS = 2 * 86_400_000;

/** The sales told: by their key, the hour each was told for. */
export type Told = Record<string, number>;
export const saleKey = (s: Pick<LiveSaleAhead, 'house' | 'id'>) => `${s.house}-${s.id}`;

/** A sale started, still worth going to. */
export const isOn = (s: HallSaleAhead, now: number) => s.at <= now && now < Math.min(s.at + LATE_MS, s.endsAt ?? Infinity);

/** The server takes a sale off its list once it is over: until its hall is seen to end, else so long after its announced end, or
 *  its start without one (collector/src/marhaba.ts mhSaleOver). A list kept from before may still hold it. */
const OVERRUN_MS = 2 * 3_600_000;
const LONGEST_MS = 10 * 3_600_000;
/** The sales under way, as last listed: the way to their live rooms shows in the panel. */
export const underWay = <Sale extends LiveSaleAhead>(sales: Sale[], now: number): Sale[] =>
  sales.filter((s) => s.at <= now && now < (s.endsAt === null ? s.at + LONGEST_MS : s.endsAt + OVERRUN_MS));

/** The sales to tell now. */
export const dueOf = (sales: HallSaleAhead[], told: Told, now: number) =>
  sales.filter((s) => isOn(s, now) && Math.abs((told[saleKey(s)] ?? -Infinity) - s.at) >= MOVED_MS);

/** What to remember once these are told. */
export const toldWith = (told: Told, due: HallSaleAhead[], now: number): Told =>
  Object.fromEntries([...Object.entries(told).filter(([, at]) => at > now - TOLD_MS), ...due.map((s) => [saleKey(s), s.at] as const)]);

/** When to look again: as the next sale starts, else in a quarter of an hour. */
export const nextLook = (sales: HallSaleAhead[], now: number) => Math.min(now + LOOK_MS, ...sales.filter((s) => s.at > now).map((s) => s.at));

/** The next sale to start. */
export const nextSale = (sales: HallSaleAhead[], now: number): HallSaleAhead | null => sales.find((s) => s.at > now) ?? null;

export interface Note {
  title: string;
  message: string;
  button: string;
}

/** The few texts the worker needs, in the reader's language. */
export function wordsIn(lang: Lang): (key: RmKey, vars?: Vars) => string {
  const texts: Record<RmKey, string> = lang === 'fr' ? FR_RM : lang === 'ar' ? AR_RM : EN_RM;
  const fill = filler(lang);
  return (key, vars) => fill(lang === 'fr' ? frenchText(texts[key]) : texts[key], vars);
}

/** What a click opens: the live room itself (`straight`), or its house's site. `feeds`: its page is to be left open, for it feeds the
 *  Raynlens site from this browser (dev.ts). */
export const clickText = (straight: boolean, feeds: boolean): RmKey => (feeds ? (straight ? 'rm.goRoom' : 'rm.goSite') : straight ? 'rm.room' : 'rm.site');

/** The notification of a sale, in the reader's language. `sample`: the one the panel shows on request, said to be an example. */
export function noteOf(s: HallSaleAhead, lang: Lang, now: number, feeds: boolean, sample = false): Note {
  const t = wordsIn(lang);
  const time = new Intl.DateTimeFormat(LOCALE[lang], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' });
  const starting = now < s.at + STARTING_MS;
  const straight = isStraight(s.house, s.room ?? null);
  const title = t(starting ? 'rm.starts' : 'rm.on', { house: t(`h.${s.house}Short`) });
  const facts = [starting ? s.cars > 0 && t('rm.cars', { n: s.cars }) : t('rm.since', { time: time.format(s.at) }), branchText(s.branch, t)];
  return {
    title: sample ? t('rm.sampleT', { title }) : title,
    message: [facts.filter(Boolean).join(' · '), t(clickText(straight, feeds))].filter(Boolean).join('\n'),
    button: t(straight ? 'rm.openRoom' : 'rm.openSite'),
  };
}
