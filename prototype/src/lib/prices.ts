// The prices of the plans, in AED, from the brief: the site shows them (lib/plans.ts) and the Raynlens server sells them
// through Stripe at these amounts (server/src/stripe.ts). Pro is the main offer; the first 50 Pro subscribers pay the
// founding price.

export const PRICE = { day: 19, week: 69, pro: 199, proYear: 1990, founder: 149, merchant: 699 } as const;

/** The founding places: the first 50 Pro subscribers. */
export const FOUNDERS_MAX = 50;
