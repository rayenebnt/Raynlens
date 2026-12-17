/// <reference types="chrome" />
// The reader's choices the content script needs: language, plan and effects. The side panel owns them (it holds the
// account, as the site does) and copies them here, in the extension's storage, so the marks on Emirates Auction follow at once.

import { LANGS, type Lang } from '../lib/i18n';
import type { Fx, Plan } from '../lib/app';

export interface ExtState {
  lang: Lang;
  plan: Plan;
  /** The car of the free analysis, whose figures a free account sees. */
  freeCar: string | null;
  /** The reward effects (the prototype switch): none, sober or festive. */
  fx: Fx;
  /** The win sound of the festive level, off until the person turns it on. */
  sound: boolean;
}

/** As the site's FX_LEVELS (lib/app.tsx), which the content script cannot load. */
const FX: Fx[] = ['off', 'terminal', 'jackpot'];

export const STATE_KEY = 'rl.state';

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
    fx: FX.includes(s.fx as Fx) ? (s.fx as Fx) : 'terminal',
    sound: s.sound === true,
  };
}

export const writeState = (s: ExtState) => chrome.storage.local.set({ [STATE_KEY]: s });

/** As the site's isPro (lib/app.tsx), which the content script cannot load: it reads the collected data as it loads. */
export const subscribed = (p: Plan) => p === 'pro' || p === 'merchant';

/** Whether the figures of this lot show in the extension: a subscription (Pro or Merchant), the example, or the car of the
 *  free analysis. The passes open the analyses on the site, not in the extension. */
export const seesFigures = (s: ExtState, id: string, sample: string) => subscribed(s.plan) || id === sample || id === s.freeCar;
