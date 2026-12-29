// The sales Marhaba holds every week. Its calendar (/auctions/calendar) shows one nearly every day, months ahead: only the next few are in the
// page's data, with their number (marhaba.ts readCalendar). The others are drawn in the browser by the page's own code, from the days and the
// hours of each of its yards. That code is public, like the page (its robots.txt closes neither).
import { dataOf, jsonAt, MH_BASE } from './marhaba.ts';

/** The files of the code that draws the calendar, by their addresses: the page's own first, then those it shares with others. None when the page
 *  is not one we know. */
export function weekFiles(html: string): string[] {
  const data = dataOf(html);
  const part = /\["\$","\$L([0-9a-f]+)",null,\{"initialAuctions":/.exec(data)?.[1];
  const line = part ? new RegExp(`(?:^|\\n)${part}:I\\[\\d+,`).exec(data) : null;
  const files = line ? jsonAt(data, line.index + line[0].length) : null;
  const paths = (Array.isArray(files) ? files : []).filter((f): f is string => typeof f === 'string' && /^static\/chunks\/[\w()[\]/.-]+\.js$/.test(f));
  return paths.reverse().map((f) => `${MH_BASE}/_next/${f.split('/').map(encodeURIComponent).join('/')}`);
}

const PLACES = /saja+a|haraj|main branch|oman/gi;
/** What a piece of code says around the names of its yards, for the log, while how it writes them is not known. */
export function weekWords(code: string, around = 500, most = 9_000): string[] {
  const out: string[] = [];
  let to = 0;
  for (const m of code.matchAll(PLACES)) {
    const from = Math.max(to, m.index - around);
    const end = Math.min(code.length, m.index + around);
    if (end <= to) continue;
    if (from === to && out.length) out[out.length - 1] += code.slice(from, end);
    else out.push(code.slice(from, end));
    to = end;
    if (out.join('').length > most) break;
  }
  return out;
}

/** The same without what is not needed there: phone numbers, addresses of e-mails, long keys. */
export const plainCode = (code: string): string => code.replace(/\+?\d[\d ()-]{7,}\d/g, '<n>').replace(/[\w.+-]+@[\w-]+\.\w+/g, '<mail>').replace(/[A-Za-z0-9_-]{40,}/g, '<key>').replace(/\s+/g, ' ');
