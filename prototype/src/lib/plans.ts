import { FOUNDERS, type Account, type Offer, type Paid } from './app';

// Prices in AED, from the brief. Pro is the main offer; the first 50 Pro subscribers pay the founding price.

export const PRICE = { day: 19, week: 69, pro: 199, proYear: 1990, founder: 149, merchant: 699 } as const;

/** Founding places left, counting the user's own if they took one. */
export const foundersLeft = (account: Account) => FOUNDERS.max - FOUNDERS.taken - (account.founder ? 1 : 0);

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
