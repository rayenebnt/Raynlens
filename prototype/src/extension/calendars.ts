// The calendars of two houses, each a page of its own that announces its sales: Al Qaryah's (aq-calendar.ts) and Copart's (cp-calendar.ts). For
// the extension's script (content.ts) and the iPhone's (../phone/house.ts), which tell the Raynlens site of them from the team's browsers.

import { isAqCalendar } from './aq';
import { readAqCalendar } from './aq-calendar';
import type { AqCalendar } from './aq-days';
import { isCpCalendar } from './cp';
import { readCpCalendar } from './cp-calendar';
import type { CpCalendar, CpCalendarSent } from './cp-days';

/** The house whose calendar an address opens; null for any other page. */
export const calendarOn = (url: string): 'aq' | 'cp' | null => (isAqCalendar(url) ? 'aq' : isCpCalendar(url) ? 'cp' : null);

/** A calendar as its page shows it, and when its sales are, ms, the first one first: noon of their day at Al Qaryah's, whose page may not give
 *  the hour. */
export interface CalendarSeen {
  calendar: AqCalendar | CpCalendar;
  times: number[];
}
/** The same, as it goes to the server. */
export type CalendarSent = AqCalendar | CpCalendarSent;

/** What the calendar of the page announces; null when it shows none that Raynlens is sure of. */
export function readCalendar(house: 'aq' | 'cp', doc: Document, now: number): CalendarSeen | null {
  if (house === 'aq') {
    const calendar = readAqCalendar(doc, now);
    return calendar && { calendar, times: calendar.sales.map((s) => Date.parse(`${s.day}T12:00:00+04:00`)) };
  }
  const calendar = readCpCalendar(doc, now);
  return calendar && { calendar, times: calendar.sales.map((s) => Date.parse(s.at)) };
}
/** How many of them are not over: one of the day itself may run past midnight. */
export const aheadIn = ({ times }: CalendarSeen, now: number): number => times.filter((at) => at > now - 12 * 3_600_000).length;

/** As it goes to the server: Copart's with this browser's clock, and when its page first showed it so (`shown`), for one opened before to
 *  change nothing of what another one said since. */
export const toSend = ({ calendar }: CalendarSeen, shown: number): CalendarSent => ('house' in calendar ? { ...calendar, now: Date.now(), read: shown } : calendar);
