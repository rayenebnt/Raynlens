// The words of a purchase's steps, as the site's « Mes achats » and the extension's box on the auction houses' pages say
// them: what to do, where it stands, and the real gain once the car is resold. No data, no React: the content script uses
// them as they are.

import { dayOfDue, lateCost, lateDays, type Buy, type Step, type StepState } from './buys';
import { GC_RULES, MH_RULES } from './guide';
import type { House } from './car';
import type { Fmt, T } from './i18n';

/** The real gain, or the loss, in words. */
export const gainText = (gain: number, t: T, f: Fmt) => (gain >= 0 ? t('rs.gain', { aed: f.aed(gain, true) }) : t('rs.loss', { aed: f.aed(-gain) }));

export const stepTitle = (s: Step, b: Buy, t: T, f: Fmt) => (s.key === 'pay' ? t('by.step.pay', { aed: f.aed(b.price + b.fees) }) : t(`by.step.${s.key}`));

/** Where a step stands, in words: its deadline, how late it is and what that costs, when it was done, or what it waits for. */
export function statusText(house: House, s: Step, state: StepState, now: number, t: T, f: Fmt): string | null {
  switch (state) {
    case 'done':
      return t(s.key === 'papers' ? 'by.gotOn' : 'by.doneOn', { day: f.day(s.done!) });
    case 'wait':
      return t(`by.wait.${s.needs!}`);
    case 'late': {
      if (s.key === 'papers') return t('by.papersLate');
      const n = lateDays(s.due!, now);
      const cost = lateCost(house, s.key, n);
      if (cost?.lost) return house === 'gc' ? t('by.lateVoid', { n: GC_RULES.graceDays }) : t('by.lateLost', { n: MH_RULES.lateDays });
      return cost ? t('by.lateAed', { n, aed: f.aed(cost.aed) }) : t('by.late', { n });
    }
    case 'soon':
    case 'later': {
      const due = s.due!;
      if (s.key === 'papers') return t('by.papersBy', { day: f.day(due - 1) });
      const when = dayOfDue(s, now);
      if (s.timed) {
        const time = f.time(due);
        return when === 'today' ? t('by.dueTodayAt', { time }) : when === 'tomorrow' ? t('by.dueTomorrowAt', { time }) : t('by.dueAt', { day: f.day(due), time });
      }
      return when === 'today' ? t('by.dueToday') : when === 'tomorrow' ? t('by.dueTomorrow') : t('by.dueDay', { day: f.day(due - 1) });
    }
    case 'free':
      return house === 'ea' && s.key === 'collect' ? t('by.seeLot') : null;
  }
}
