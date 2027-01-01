// The interface in English, whole: its keys are those of the other languages (i18n.ts Key).
import { EN_CORE } from './i18n-core';
import { EN_S } from './i18n-site';
import { EN_P } from './i18n-pro';
import { EN_A } from './i18n-acct';
import { EN_U } from './i18n-auth';
import { EN_R } from './i18n-real';
import { EN_X } from './i18n-fx';
import { EN_REP } from './i18n-rep';
import { EN_SEEN } from './i18n-seen';
import { EN_H } from './i18n-house';
import { EN_T } from './i18n-tender';
import { EN_PL } from './i18n-pl';
import { EN_CP } from './i18n-cp';
import { EN_GC } from './i18n-gc';
import { EN_RUN } from './i18n-run';
import { EN_SIMPLE } from './i18n-simple';
import { EN_CRIT } from './i18n-crit';
import { EN_GD } from './i18n-guide';
import { EN_BY } from './i18n-buy';
import { EN_CMP } from './i18n-cmp';
import { EN_PAY } from './i18n-pay';
import { EN_USUAL } from './i18n-usual';
import { EN_AVERAGE } from './i18n-average';
import { EN_FORECAST } from './i18n-forecast';
import { EN_RM } from './i18n-remind';
import { EN_AD } from './i18n-ads';
import { EN_DV } from './i18n-dev';
import { EN_GA } from './i18n-gather';
import { EN_OUTCOME } from './i18n-outcome';
import { EN_IP } from './i18n-phone';

export const EN = {
  ...EN_CORE,
  ...EN_S,
  ...EN_P,
  ...EN_A,
  ...EN_U,
  ...EN_R,
  ...EN_X,
  ...EN_REP,
  ...EN_SEEN,
  ...EN_H,
  ...EN_T,
  ...EN_PL,
  ...EN_CP,
  ...EN_GC,
  ...EN_RUN,
  ...EN_SIMPLE,
  ...EN_CRIT,
  ...EN_GD,
  ...EN_BY,
  ...EN_CMP,
  ...EN_PAY,
  ...EN_USUAL,
  ...EN_AVERAGE,
  ...EN_FORECAST,
  ...EN_RM,
  ...EN_AD,
  ...EN_GA,
  ...EN_DV,
  ...EN_OUTCOME,
  ...EN_IP,
} as const;
