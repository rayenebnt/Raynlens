import type { CSSProperties } from 'react';
import type { Car } from '../lib/data';
import { cx, useApp } from '../lib/app';

const pct = (n: number) => `${+(n * 100).toFixed(4)}%`;

/**
 * The lot's main photo, from the auction house; a plain frame that says so when there is none.
 * The photo is one of six in a sheet (lib/snapshot.ts): a frame at the photo's shape covers the space, centred, like
 * object-fit: cover, and shows the sheet moved so that only this photo is in it.
 */
export function CarPhoto({ car, label, hero = false }: { car: Pick<Car, 'photo'>; label?: string; hero?: boolean }) {
  const { t } = useApp();
  const p = car.photo;
  if (!p)
    return (
      <span className="art cphoto cphoto--none" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
        {t('car.noPhoto')}
      </span>
    );
  const crop = { '--ratio': p.width / p.height } as CSSProperties;
  const sheet: CSSProperties = {
    width: pct(p.sheetWidth / p.width),
    height: pct(p.sheetHeight / p.height),
    left: pct(-p.x / p.width),
    top: pct(-p.y / p.height),
  };
  return (
    <span className={cx('art cphoto', hero && 'cphoto--hero')}>
      <span className="cphoto__crop" style={crop}>
        <img
          src={p.sheet}
          alt={label ?? ''}
          width={p.sheetWidth}
          height={p.sheetHeight}
          style={sheet}
          loading={hero ? 'eager' : 'lazy'}
          decoding="async"
        />
      </span>
    </span>
  );
}
