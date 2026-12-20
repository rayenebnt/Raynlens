import { useApp } from '../lib/app';
import { CompareTable, PayLine, PlanCards } from './plans';

// Screen 6: the five plans, Pro first in weight, how payment works in one line, and the comparison behind « Voir le détail ».

export function Pricing() {
  const { t } = useApp();
  return (
    <main id="main" className="pricing">
      <section className="phead" aria-labelledby="page-title">
        <div className="wrap phead__in">
          <h1 id="page-title" tabIndex={-1}>
            {t('pr.title')}
          </h1>
          <p className="phead__lead">{t('pr.lead')}</p>
        </div>
      </section>
      <div className="wrap pbody">
        <PlanCards idp="pr" />
        <PayLine />
        <CompareTable />
      </div>
    </main>
  );
}
