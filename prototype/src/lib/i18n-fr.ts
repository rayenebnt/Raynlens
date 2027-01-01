// The interface in French, whole.
import { FR_CORE } from './i18n-fr-core';
import { FR_S } from './i18n-fr-site';
import { FR_P } from './i18n-fr-pro';
import { FR_A } from './i18n-fr-acct';
import { FR_U } from './i18n-fr-auth';
import { FR_R } from './i18n-fr-real';
import { FR_X } from './i18n-fr-fx';
import { FR_REP } from './i18n-fr-rep';
import { FR_SEEN } from './i18n-fr-seen';
import { FR_H } from './i18n-fr-house';
import { FR_T } from './i18n-fr-tender';
import { FR_PL } from './i18n-fr-pl';
import { FR_CP } from './i18n-fr-cp';
import { FR_GC } from './i18n-fr-gc';
import { FR_RUN } from './i18n-fr-run';
import { FR_SIMPLE } from './i18n-fr-simple';
import { FR_CRIT } from './i18n-fr-crit';
import { FR_GD } from './i18n-fr-guide';
import { FR_BY } from './i18n-fr-buy';
import { FR_CMP } from './i18n-fr-cmp';
import { FR_PAY } from './i18n-fr-pay';
import { FR_USUAL } from './i18n-fr-usual';
import { FR_AVERAGE } from './i18n-fr-average';
import { FR_FORECAST } from './i18n-fr-forecast';
import { FR_RM } from './i18n-fr-remind';
import { FR_AD } from './i18n-fr-ads';
import { FR_DV } from './i18n-fr-dev';
import { FR_GA } from './i18n-fr-gather';
import { FR_OUTCOME } from './i18n-fr-outcome';
import { FR_IP } from './i18n-fr-phone';
import type { Key } from './i18n';
import { frenchText } from './lang';

const texts: Record<Key, string> = {
  ...FR_CORE,
  ...FR_S,
  ...FR_P,
  ...FR_A,
  ...FR_U,
  ...FR_R,
  ...FR_X,
  ...FR_REP,
  ...FR_SEEN,
  ...FR_H,
  ...FR_T,
  ...FR_PL,
  ...FR_CP,
  ...FR_GC,
  ...FR_RUN,
  ...FR_SIMPLE,
  ...FR_CRIT,
  ...FR_GD,
  ...FR_BY,
  ...FR_CMP,
  ...FR_PAY,
  ...FR_USUAL,
  ...FR_AVERAGE,
  ...FR_FORECAST,
  ...FR_RM,
  ...FR_AD,
  ...FR_GA,
  ...FR_DV,
  ...FR_OUTCOME,
  ...FR_IP,
};

export const FR = Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, frenchText(v)])) as Record<Key, string>;
