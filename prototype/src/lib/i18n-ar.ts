// The interface in Arabic, whole. A percentage written in a sentence ("10%") is isolated so that it reads left to right, like
// the formatted ones (i18n.ts Fmt.pct).
import { AR_CORE } from './i18n-ar-core';
import { AR_S } from './i18n-ar-site';
import { AR_P } from './i18n-ar-pro';
import { AR_A } from './i18n-ar-acct';
import { AR_U } from './i18n-ar-auth';
import { AR_R } from './i18n-ar-real';
import { AR_X } from './i18n-ar-fx';
import { AR_REP } from './i18n-ar-rep';
import { AR_SEEN } from './i18n-ar-seen';
import { AR_H } from './i18n-ar-house';
import { AR_T } from './i18n-ar-tender';
import { AR_PL } from './i18n-ar-pl';
import { AR_CP } from './i18n-ar-cp';
import { AR_GC } from './i18n-ar-gc';
import { AR_RUN } from './i18n-ar-run';
import { AR_SIMPLE } from './i18n-ar-simple';
import { AR_CRIT } from './i18n-ar-crit';
import { AR_GD } from './i18n-ar-guide';
import { AR_BY } from './i18n-ar-buy';
import { AR_CMP } from './i18n-ar-cmp';
import { AR_PAY } from './i18n-ar-pay';
import { AR_USUAL } from './i18n-ar-usual';
import { AR_AVERAGE } from './i18n-ar-average';
import { AR_FORECAST } from './i18n-ar-forecast';
import { AR_RM } from './i18n-ar-remind';
import { AR_AD } from './i18n-ar-ads';
import { AR_DV } from './i18n-ar-dev';
import { AR_GA } from './i18n-ar-gather';
import { AR_OUTCOME } from './i18n-ar-outcome';
import { AR_IP } from './i18n-ar-phone';
import type { Key } from './i18n';

const texts: Record<Key, string> = {
  ...AR_CORE,
  ...AR_S,
  ...AR_P,
  ...AR_A,
  ...AR_U,
  ...AR_R,
  ...AR_X,
  ...AR_REP,
  ...AR_SEEN,
  ...AR_H,
  ...AR_T,
  ...AR_PL,
  ...AR_CP,
  ...AR_GC,
  ...AR_RUN,
  ...AR_SIMPLE,
  ...AR_CRIT,
  ...AR_GD,
  ...AR_BY,
  ...AR_CMP,
  ...AR_PAY,
  ...AR_USUAL,
  ...AR_AVERAGE,
  ...AR_FORECAST,
  ...AR_RM,
  ...AR_AD,
  ...AR_GA,
  ...AR_DV,
  ...AR_OUTCOME,
  ...AR_IP,
};

export const AR = Object.fromEntries(
  Object.entries(texts).map(([k, v]) => [k, v.replace(/\d+(?:\.\d+)?%/g, '\u2066$&\u2069')]),
) as Record<Key, string>;
