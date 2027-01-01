// The pages of Al Qaryah, PLC Auction and Copart, looked at again and again as they change. The facts of their cars are read anew at each
// look (aq-read.ts, pl-read.ts, cp-read.ts); an hour worked out from the time left to a sale stays the one first seen. For the
// extension's script (content.ts) and the iPhone's (../phone/script.ts): one of each for a page.

import { isAqList } from './aq';
import { countOf, hourOf, pagesIn, photosIn, saleListed, type AqCount, type AqHour } from './aq-days';
import { readAq, type AqRead } from './aq-read';
import { readCp, type CpRead } from './cp-read';
import { plRef } from './pl';
import { readPl, type PlRead } from './pl-read';

/** The data an Al Qaryah page came with for its own script; they stay as they came, wherever the reader goes from there. */
export const aqData = (): string => document.getElementById('ng-state')?.textContent ?? '';
/** What is new since the last look was written since then: known to the minute when that look, or the page's opening, is this near. */
const NEAR_MS = 90_000;

export interface AqLook extends AqRead {
  /** The lots the house had no photo of as the page came in, as the data of its list say (photosIn). */
  bare: ReadonlySet<number>;
}

/**
 * Al Qaryah's: the car of the page and its cards. The page of a car counts the time left before its sale, and may run late: the hour is the
 * one it began with (aq-days.ts countOf). The cards of a list do not say their sale: the data say it of those it came with, that is, until
 * another sale may have been `picked` there. Those data also name the photos of cars whose card shows none yet: they are given to those the
 * Raynlens site `lacks` a photo of, which only the team is told; and to the `team`, the address of each card's own page.
 */
export function aqLooks(picked: () => boolean, lacks: (lot: number) => boolean, team: () => boolean): () => AqLook {
  /** The sale the cars of the site's list go to, as it came in (aq-days.ts saleListed); undefined before it is looked for. */
  let listed: ReturnType<typeof saleListed> | undefined;
  /** The photos of its cars, likewise (photosIn), and the cars that got theirs from there: they keep it. */
  let named: ReturnType<typeof photosIn> | undefined;
  let pages: ReturnType<typeof pagesIn> | undefined;
  const given = new Set<number>();
  const bare = new Set<number>();
  /** The count of the page of a car, and the hour of its sale as last said here. */
  let count: AqCount | null = null;
  let hour: AqHour | null = null;
  let looked = 0;
  return () => {
    const now = Date.now();
    const near = (looked ? now - looked : performance.now()) <= NEAR_MS;
    looked = now;
    const aq = readAq(document, location.href, now);
    const { car, cards, left } = aq;
    const all = [...(car ? [car] : []), ...cards.map((c) => c.seen)];
    if (cards.length && isAqList(location.href) && !picked()) {
      listed ??= saleListed(aqData());
      for (const seen of all) seen.sale ??= listed && { ...listed, own: false, read: Math.round(performance.timeOrigin) };
    }
    if (cards.length && isAqList(location.href) && team()) {
      pages ??= pagesIn(aqData());
      for (const { seen } of cards) seen.url ??= pages.get(seen.lot) ?? null;
    }
    if (!car) count = null;
    else if (car.sale && left !== null) {
      count = countOf(count, { lot: car.lot, at: car.sale.at, left, looked: now }, near);
      hour = hour ? hourOf(hour, count) : count;
      for (const { sale } of all) if (sale) [sale.at, sale.read] = [hour.at, hour.read];
    }
    for (const seen of all) {
      if (seen.photo !== null || !(given.has(seen.lot) || lacks(seen.lot))) continue;
      named ??= photosIn(aqData());
      const photo = named.get(seen.lot);
      if (photo) given.add(seen.lot);
      else if (photo === null) bare.add(seen.lot);
      seen.photo = photo ?? null;
    }
    return { ...aq, bare };
  };
}

/** Two ends as close as this are the same one: worked out from the time left, it moves a little from one look to the next. */
const SAME_END_MS = 2 * 60_000;

/** PLC Auction's: the car of the page and its cards, those in the Emirates. */
export function plLooks(): () => PlRead {
  /** When each car's auction ends, as first seen on this page, by the car's name there (plRef). */
  const ends = new Map<string, string>();
  return () => {
    const pl = readPl(document, location.href);
    for (const seen of [...(pl.car ? [pl.car] : []), ...pl.cards.map((c) => c.seen)]) {
      if (!seen.endsAt) continue;
      const was = ends.get(plRef(seen));
      if (was && Math.abs(Date.parse(seen.endsAt) - Date.parse(was)) <= SAME_END_MS) seen.endsAt = was;
      else ends.set(plRef(seen), seen.endsAt);
    }
    return pl;
  };
}

/** Times left kept, at most. */
const LEFTS = 2_000;

/** Copart's: the car of the page, or the cars of its list, those in the Emirates. */
export function cpLooks(): () => CpRead {
  /** The time left before each sale, as the page wrote it, and when it first did, by the page's address: it stays as it was written
   *  until the site writes it again. Null when nobody was looking then. */
  const since = new Map<string, number | null>();
  /** The sale of each car the page shows, by lot, and since when it does without a break: from its opening on, for those there at the first
   *  look. */
  let shown = new Map<number, { at: string; read: number }>();
  let looked = 0;
  return () => {
    const now = Date.now();
    const near = (looked ? now - looked : performance.now()) <= NEAR_MS;
    const from = looked ? now : Math.round(performance.timeOrigin);
    looked = now;
    const cp = readCp(document, location.href, (left) => {
      const key = `${location.href} ${left}`;
      if (!since.has(key)) since.set(key, near ? now : null);
      // A list left open writes one more for each of its cars every minute: the oldest are no longer shown.
      if (since.size > LEFTS) since.delete(since.keys().next().value!);
      return since.get(key) ?? null;
    });
    const before = shown;
    shown = new Map();
    for (const seen of [...(cp.car ? [cp.car] : []), ...cp.cards.map((c) => c.seen)]) {
      if (!seen.at) continue;
      const was = before.get(seen.lot);
      const its = was?.at === seen.at ? was : { at: seen.at, read: from };
      shown.set(seen.lot, its);
      seen.read = its.read;
    }
    return cp;
  };
}
