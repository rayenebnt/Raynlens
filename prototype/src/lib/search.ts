import type { Car, House } from './car.ts';

// The search of the car lists: a car as people write it. « rav4 » and « RAV 4 », « landcruiser », « es350 » or « camry 2018 »
// find it as well as its title does: each word typed is one of the car's words, whole or begun, in any order; the spaces,
// dashes and accents do not count, and letters and figures are words of their own (« Rav4 »: « Rav », « 4 »). Its house, its
// lot's number and its place in its sale are searched too.

const HOUSE_WORDS: Record<House, string> = {
  ea: 'EA Emirates Auction',
  mh: 'MH Marhaba Auctions',
  aw: 'AW Al Wataneya Auctions',
  aq: 'AQ Al Qaryah Auctions',
  pl: 'PL PLC Auction',
  cp: 'CP Copart',
  gc: 'GC Gulf Cars Auction',
};
/** Makes as people shorten them. */
const SHORT: Record<string, string> = { vw: 'volkswagen', chevy: 'chevrolet', benz: 'mercedes' };
/** « C Class », « Classe C »: the letter is a word of its own (« C 200 »), not the start of one (« Camry »). */
const CLASS = /^(class|classe|klasse)$/;
/** « 3 Series », « Série 3 »: « 320I » or « 3 Series », not « Mazda 3 ». */
const SERIES = /^(series?)$/;
/** The figures from which a lot's number is searched: with less, « Mazda 6 » would find the lots whose number starts with 6. */
const NUM_FROM = 3;

/** In small letters, without accents. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
/** Its letters and figures alone. */
const bare = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '');

interface Text {
  /** The letters and figures alone, one after the other; a space between two parts, which no word typed crosses. */
  glued: string;
  /** Where each of its words starts, and ends. */
  words: [number, number][];
  /** The lot's number, whole and from each of its groups of figures. */
  nums: string[];
  run: string | null;
}

type SearchedCar = Pick<Car, 'title' | 'name' | 'num' | 'house' | 'hall'>;

function textOf(c: SearchedCar): Text {
  let glued = '';
  const words: [number, number][] = [];
  for (const part of [c.title, c.name, 'lot no', HOUSE_WORDS[c.house]]) {
    for (const w of plain(part).match(/\p{L}+|\p{N}+/gu) ?? []) {
      words.push([glued.length, glued.length + w.length]);
      glued += w;
    }
    glued += ' ';
  }
  const groups = plain(c.num).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return { glued, words, nums: groups.map((_, i) => groups.slice(i).join('')), run: c.hall?.run != null ? String(c.hall.run) : null };
}
const texts = new WeakMap<object, Text>();

interface Word {
  text: string;
  as: 'start' | 'whole' | 'series';
}
let last: { q: string; words: Word[] } = { q: '', words: [] };
function wordsOf(q: string): Word[] {
  if (q === last.q) return last.words;
  const typed = plain(q).split(/\s+/).map(bare).filter(Boolean);
  const [classed, series] = [typed.some((w) => CLASS.test(w)), typed.some((w) => SERIES.test(w))];
  const kept = typed.filter((w) => !CLASS.test(w) && !SERIES.test(w));
  const words = (kept.length ? kept : typed).map((w): Word => ({
    text: SHORT[w] ?? w,
    as: classed && /^\p{L}{1,3}$/u.test(w) ? 'whole' : series && /^\d$/.test(w) ? 'series' : 'start',
  }));
  last = { q, words };
  return words;
}

function has(text: Text, w: Word): boolean {
  if (w.text === text.run || (w.text.length >= NUM_FROM && text.nums.some((n) => n.startsWith(w.text)))) return true;
  return text.words.some(([from, to]) => {
    if (!text.glued.startsWith(w.text, from)) return false;
    if (w.as === 'series') return to - from === 3 || text.glued.startsWith('series', to);
    return w.as === 'start' || to === from + w.text.length;
  });
}

/** Whether a search finds a car; an empty one finds them all. */
export function found(c: SearchedCar, q: string): boolean {
  const words = wordsOf(q);
  if (!words.length) return true;
  let text = texts.get(c);
  if (!text) texts.set(c, (text = textOf(c)));
  return words.every((w) => has(text, w));
}
