import { cx, hrefWith, useApp, VS, type Route, type Screen, type V } from '../lib/app';

/** Prototype only: the strip that switches between the layout proposals of the screen on view. */
export function Proposals({ route }: { route: Route }) {
  const { t, vs, setV } = useApp();
  const screen: Screen = route.name === 'lot' ? 'lot' : 'list';
  const v = vs[screen];
  const pick = (k: V) => {
    setV(screen, k);
    try {
      // keep the letter in the address, so a reload or a shared link shows the same proposal
      window.location.replace(hrefWith(route, k));
    } catch {
      /* the choice still applies for this visit */
    }
  };
  const name = t(screen === 'list' ? 'pv.list' : 'pv.lot');
  return (
    <aside className="pv" aria-label={t('pv.label')}>
      <div className="wrap pv__in">
        <p className="pv__t">
          <b>{t('pv.title')}</b>
          <span>{name}</span>
        </p>
        <div className="pv__seg" role="group" aria-label={name}>
          {VS.map((k) => (
            <button key={k} type="button" className={cx(v === k && 'is-on')} aria-pressed={v === k} onClick={() => pick(k)}>
              <span className="pv__k" aria-hidden="true">
                {k.toUpperCase()}
              </span>
              <span className="pv__n">{t(`pv.${screen}.${k}`)}</span>
            </button>
          ))}
        </div>
        <p className="pv__d">{t(`pv.${screen}.${v}.d`)}</p>
      </div>
    </aside>
  );
}
