import { FOUNDERS, isPaid, type Account, type Offer, type Paid } from './app';
import { ACCOUNTS_ON } from './account';
import { PRICE } from './prices';

// Prices in AED (lib/prices.ts), and what an account pays.

export { PRICE };

/** Founding places left, counting the user's own if they took one (the server's count holds it already). */
export const foundersLeft = (account: Account) => FOUNDERS.max - FOUNDERS.taken - (account.founder && !ACCOUNTS_ON ? 1 : 0);

/** What an offer costs today: Pro monthly goes at the founding price while places remain. */
export function priceOf(offer: Offer, account: Account): number {
  if (offer.plan === 'day') return PRICE.day;
  if (offer.plan === 'week') return PRICE.week;
  if (offer.plan === 'merchant') return PRICE.merchant;
  if (offer.billing === 'year') return PRICE.proYear;
  return foundersLeft(account) > 0 || account.founder ? PRICE.founder : PRICE.pro;
}

export const isFounderOffer = (offer: Offer, account: Account) =>
  offer.plan === 'pro' && offer.billing === 'month' && priceOf(offer, account) === PRICE.founder;

/** Passes are paid once; Pro and Merchant renew. */
export const isPass = (p: Paid) => p === 'day' || p === 'week';

// ---------------------------------------------------------------- the paid period and the payments of an account

const DAY = 86_400_000;

/** What the account pays each time: once for a pass, each month or year for a subscription. */
export function planPrice(a: Account): number {
  if (a.plan === 'day') return PRICE.day;
  if (a.plan === 'week') return PRICE.week;
  if (a.plan === 'merchant') return PRICE.merchant;
  if (a.plan !== 'pro') return 0;
  if (a.billing === 'year') return PRICE.proYear;
  return a.founder ? PRICE.founder : PRICE.pro;
}

const yearly = (a: Account) => a.plan === 'pro' && a.billing === 'year';
const addMonths = (ms: number, n: number) => {
  const d = new Date(ms);
  d.setMonth(d.getMonth() + n);
  return d.getTime();
};

/** When the paid period ends: a pass after 1 or 7 days, a subscription at its next renewal (real accounts: Stripe's). */
export function periodEnd(a: Account, now: number): number {
  if (a.until) return a.until;
  if (a.plan === 'day') return a.since + DAY;
  if (a.plan === 'week') return a.since + 7 * DAY;
  const step = yearly(a) ? 12 : 1;
  for (let k = step; ; k += step) {
    const at = addMonths(a.since, k);
    if (at > now) return at;
  }
}

/** The payments so far, newest first. */
export function paymentsOf(a: Account, now: number): { at: number; amount: number }[] {
  if (!isPaid(a.plan)) return [];
  const amount = planPrice(a);
  if (isPass(a.plan)) return [{ at: a.since, amount }];
  const out: { at: number; amount: number }[] = [];
  const step = yearly(a) ? 12 : 1;
  for (let k = 0; ; k += step) {
    const at = addMonths(a.since, k);
    if (at > now) break;
    out.push({ at, amount });
  }
  return out.reverse();
}
