import { isPro, useApp } from './app';
import { feedOf } from './alerts';
import { useEvery } from './time';

/** How many alerts came since the alerts page was last opened (Pro only). */
export function useUnread(): number {
  const { account, alerts, watched, alertsSeen, criteria } = useApp();
  const now = useEvery(60_000);
  if (!isPro(account.plan)) return 0;
  return feedOf(alerts, watched, now, criteria).filter((a) => a.at > alertsSeen).length;
}
