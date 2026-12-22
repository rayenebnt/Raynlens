import type { Valued } from '../lib/car';
import { fcHint } from '../lib/forecast';
import type { T } from '../lib/i18n';
import { AVERAGES } from '../lib/lot';

// The credit the average prices' licence asks for (lib/lot.ts AVERAGES): the publisher's name, linked to its study, and
// the licence, linked to its text. Parts of a sentence (lock.tsx Tpl), left to right in Arabic too.

const Out = ({ href, children }: { href: string; children: string }) => (
  <a className="srclink" href={href} target="_blank" rel="noopener noreferrer" lang="en" dir="ltr">
    {children}
  </a>
);

export const AVERAGE_CREDIT = {
  src: <Out href={AVERAGES.url}>{AVERAGES.name}</Out>,
  lic: <Out href={AVERAGES.licenceUrl}>{AVERAGES.licence}</Out>,
};

/** What `t` puts in place of the two, for Tpl to swap: they stay as they are in the sentence. */
export const CREDIT_KEYS = { src: '{src}', lic: '{lic}' };

/** What a resale value rests on, in a few words under it: the identical cars, the average price of the model, or for a
 *  forecast, the closest cars of the model. */
export const basisText = (car: Valued, t: T) =>
  car.forecast
    ? fcHint(car, car.forecast, t)
    : car.average
      ? t(car.compsTotal ? 'av.hint1' : 'av.hint')
      : t('v.confHint', { n: car.compsTotal });
