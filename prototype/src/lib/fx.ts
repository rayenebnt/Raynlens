// What the gain effects need without React, for the site and for the content script on Emirates Auction's pages:
// whether the person asked their system for less motion.

export const motion = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** The person asked for less motion: figures show at once. */
export const isStill = () => motion?.matches ?? false;

/** How long a figure takes to roll to its value: short, so that it reads as a figure settling, not a show. */
export const ROLL_MS = 600;
