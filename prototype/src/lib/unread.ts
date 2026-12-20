import { isPro, useApp } from './app';
import { feedOf } from './alerts';
import { remindersOf } from './buys';
import { useEvery } from './time';

/** How many alerts came since the alerts page was last opened (Pro only). */
export function useUnread(): number {
  const { account, alerts, watched, alertsSeen, criteria } = useApp();
  const now = useEvery(60_000);
  if (!isPro(account.plan)) return 0;
  return feedOf(alerts, watched, now, criteria).filter((a) => a.at > alertsSeen).length;
}

/** The steps of « Mes achats » due within a day, or late: every account, on the watchlist's link. */
export function useDue(): number {
  const { buys } = useApp();
  const now = useEvery(60_000);
  return remindersOf(buys, now).length;
}
