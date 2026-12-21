/// <reference types="chrome" />
// The reader's choices the content script needs: language, plan, effects, criteria and the cars won. The side panel owns
// them (it holds the account, as the site does) and copies them here, in the extension's storage, so the marks on the
// auction houses' pages follow at once.

import { LANGS, type Lang } from '../lib/i18n';
import type { Fx, Plan } from '../lib/app';
import { parseCriteria, type Criteria } from '../lib/criteria';
import { parseBuys, type Buys } from '../lib/buys';

export interface ExtState {
  lang: Lang;
  plan: Plan;
  /** The car of the free analysis, whose figures a free account sees. */
  freeCar: string | null;
  /** The gain effects (the prototype switch): none, or discreet. */
  fx: Fx;
  /** The account's criteria (« Mes critères »): the cars that meet them are marked. None for a visitor. */
  criteria: Criteria;
  /** The cars won (« Mes achats »): a lot's box says the next step and its deadline. None for a visitor. */
  buys: Buys;
}

import { STATE_KEY } from './keep';

export { readSession, SESSION_KEY, STATE_KEY, writeSession } from './keep';

const PLANS: Plan[] = ['visitor', 'free', 'day', 'week', 'pro', 'merchant'];

/** The browser's language when it is one of Raynlens's, else English. */
export function browserLang(): Lang {
  const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGS.includes(l as Lang) ? (l as Lang) : 'en';
}

/** The extension comes with the subscriptions, added from the site: it opens signed out until the person connects their
 *  account. The panel's switch shows the plans. */
export const START_PLAN: Plan = 'visitor';

export async function readState(): Promise<ExtState> {
  const saved = ((await chrome.storage.local.get(STATE_KEY)) as Record<string, Partial<ExtState> | undefined>)[STATE_KEY] ?? {};
  return parseState(saved);
}

export function parseState(s: Partial<ExtState>): ExtState {
  return {
    lang: LANGS.includes(s.lang as Lang) ? (s.lang as Lang) : browserLang(),
    plan: PLANS.includes(s.plan as Plan) ? (s.plan as Plan) : START_PLAN,
    freeCar: typeof s.freeCar === 'string' ? s.freeCar : null,
    // The levels of an earlier version, sober and festive, are the discreet effects now.
    fx: s.fx === 'off' ? 'off' : 'on',
    criteria: parseCriteria(s.criteria),
    buys: parseBuys(s.buys),
  };
}

export const writeState = (s: ExtState) => chrome.storage.local.set({ [STATE_KEY]: s });

/** As the site's isPro (lib/app.tsx), which the content script cannot load: it reads the collected data as it loads. */
export const subscribed = (p: Plan) => p === 'pro' || p === 'merchant';

/** Whether the figures of this lot show in the extension: a subscription (Pro or Merchant), the example, or the car of the
 *  free analysis. The passes open the analyses on the site, not in the extension. */
export const seesFigures = (s: ExtState, id: string, sample: string) => subscribed(s.plan) || id === sample || id === s.freeCar;
