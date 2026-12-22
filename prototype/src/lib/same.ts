import type { Fmt, T } from './i18n';
import { identicalTo } from './lot';

/** What "identical" means for a car, for a sentence: its name, the years and the mileage compared. The site and the extension. */
export function sameAs(car: { name: string; year: number | null; km: number | null }, t: T, f: Fmt) {
  if (car.year === null || car.km === null) return { name: car.name, y1: '', y2: '', kms: '' };
  const { y1, y2, k1, k2 } = identicalTo(car.year, car.km);
  return { name: car.name, y1, y2, kms: k2 === null ? t('same.kmTop', { k1: f.num(k1) }) : t('same.km', { k1: f.num(k1), k2: f.num(k2) }) };
}
