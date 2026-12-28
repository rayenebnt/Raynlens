import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { Car } from '../lib/data';
import { cx, useApp } from '../lib/app';

const pct = (n: number) => `${+(n * 100).toFixed(4)}%`;
/** The small photo of one of Copart's lists, until its car's own page gives the large one (server/src/photos.ts names it so). */
const SMALL = /\/cp-\d+-s[0-9a-f]+\.jpg$/;

/**
 * The lot's main photo, from the auction house; a plain frame that says so when there is none.
 * The photo is one of six in a sheet (lib/snapshot.ts): a frame at the photo's shape covers the space, centred, like
 * object-fit: cover, and shows the sheet moved so that only this photo is in it. A photo the server cannot give
 * (not downloaded yet, or Marhaba's "Coming Soon" card) shows the plain frame too.
 */
export function CarPhoto({ car, label, hero = false }: { car: Pick<Car, 'photo'>; label?: string; hero?: boolean }) {
  const { t } = useApp();
  const p = car.photo;
  const [failed, setFailed] = useState<string | null>(null);
  // The sheet in the browser: the photo shows. Until then its frame waits (styles/motion.css).
  const [ready, setReady] = useState<string | null>(null);
  if (!p || failed === p.sheet)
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
    <span className={cx('art cphoto', hero && 'cphoto--hero', hero && SMALL.test(p.sheet) && 'cphoto--small', ready !== p.sheet && 'is-loading')}>
      <span className="cphoto__crop" style={crop}>
        <img
          ref={(img) => {
            // Already there (seen before): no wait to show.
            if (img?.complete && img.naturalWidth > 0 && ready !== p.sheet) setReady(p.sheet);
          }}
          onLoad={() => setReady(p.sheet)}
          src={p.sheet}
          alt={label ?? ''}
          width={p.sheetWidth}
          height={p.sheetHeight}
          style={sheet}
          loading={hero ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(p.sheet)}
        />
      </span>
    </span>
  );
}
