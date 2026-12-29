import { useState } from 'react';
import { CALENDAR_HREF, guideHref, METHOD_HREF, useApp } from '../lib/app';
import { HOUSES, houseName, houseShort } from '../lib/house';
import {
  AQ_RULES,
  AW_RULES,
  CP_RULES,
  EA_RULES,
  GC_RULES,
  GUIDE_READ,
  GUIDE_SEARCHED,
  GUIDE_STEPS,
  GUIDE_TERMS,
  GUIDE_TRANSFER,
  GUIDE_VAT,
  MH_RULES,
  PL_RULES,
  type GuideStep,
} from '../lib/guide';
import type { House } from '../lib/snapshot';
import type { Fmt, Key, T } from '../lib/i18n';
import { HouseMark, Icon } from '../components/bits';

// The beginner's guide: buying a car at a UAE auction in five steps, before, during and after the sale. Under each step,
// the rule of the house the reader picks, from the terms it publishes (lib/guide.ts). Everyone can read it.

export function GuidePage({ house: start }: { house?: House }) {
  const { t, f } = useApp();
  const [house, setHouse] = useState<House>(start ?? 'ea');
  const pick = (h: House) => {
    setHouse(h);
    // The address follows the house, to share its guide, without opening a new page.
    try {
      history.replaceState(null, '', guideHref(h));
    } catch {
      // A frame that does not allow it keeps the address it has.
    }
  };
  return (
    <main id="main" className="gdp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="lbl">{t('gd.link')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('gd.title')}
            </h1>
            <p className="cal__lead">{t('gd.lead')}</p>
          </div>
        </div>
      </section>
      <div className="wrap gdbody">
        <div className="gdpick">
          <p className="lbl" id="gd-house">
            {t('gd.house')}
          </p>
          <div className="seg gdseg" role="group" aria-labelledby="gd-house">
            {HOUSES.map((h) => (
              <button key={h} type="button" aria-pressed={h === house} onClick={() => pick(h)}>
                <HouseMark house={h} said={false} />
                {houseShort(h, t)}
              </button>
            ))}
          </div>
        </div>
        <ol className="gdsteps">
          {GUIDE_STEPS.map(({ key, phase }, i) => (
            <li key={key} className="gdstep">
              {(i === 0 || GUIDE_STEPS[i - 1].phase !== phase) && <p className="gdstep__phase lbl">{t(`gd.phase.${phase}`)}</p>}
              <div className="gdstep__rail" aria-hidden="true">
                <span className="gdstep__n num">{i + 1}</span>
              </div>
              <div className="gdstep__body">
                <h2 className="gdstep__t">
                  <span className="sr">{t('gd.step', { n: i + 1 })}: </span>
                  {t(`gd.${key}.t`)}
                </h2>
                <p className="gdstep__d">{textOf(key, house, t, f)}</p>
                <div className="gdstep__h">
                  <p className="gdstep__at">
                    <HouseMark house={house} said={false} />
                    {t('gd.at', { house: houseShort(house, t) })}
                  </p>
                  <p>{ruleOf(key, house, t, f)}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <footer className="gdfoot">
          <p className="gdsrc">
            {t(GUIDE_SEARCHED.has(house) ? 'gd.srcAq' : 'gd.src', { house: houseName(house, t), date: f.long(Date.parse(`${GUIDE_READ[house]}T12:00:00+04:00`)) })}{' '}
            <a className="link gdsrc__a" href={GUIDE_TERMS[house]} target="_blank" rel="noopener noreferrer">
              {t('gd.terms')}
              <Icon name="ext" size={14} />
            </a>
          </p>
          <div className="gdgo">
            <a className="btn btn--pri" href={CALENDAR_HREF}>
              {t('gd.go')}
            </a>
            <a className="btn btn--text" href={METHOD_HREF}>
              {t('me.link')}
              <Icon name="right" size={16} />
            </a>
          </div>
        </footer>
      </div>
    </main>
  );
}

/** What a step says for every house; Copart alone charges its members. */
function textOf(step: GuideStep, house: House, t: T, f: Fmt): string {
  if (step === 'account' && house === 'cp') return t('gd.account.dCp');
  if (step === 'pay') return t('gd.pay.d', { vat: f.share(GUIDE_VAT) });
  if (step === 'collect') return t('gd.collect.d', { aed: f.aed(GUIDE_TRANSFER) });
  return t(`gd.${step}.d`);
}

/** The house's own rule under a step, its figures in the reader's language. */
function ruleOf(step: GuideStep, house: House, t: T, f: Fmt): string {
  const aed = f.aed;
  const key = `gd.${step}.${house}` as Key;
  switch (step) {
    case 'account':
      if (house === 'ea')
        return t(key, {
          share: f.share(EA_RULES.depositShare),
          min: aed(EA_RULES.depositMin),
          ex: aed(EA_RULES.depositShare * EA_RULES.exampleMax),
          exMax: aed(EA_RULES.exampleMax),
        });
      if (house === 'mh')
        return t(key, {
          hall: aed(MH_RULES.hallDeposit),
          cars: MH_RULES.hallCars,
          hallMax: aed(MH_RULES.hallMax),
          online: aed(MH_RULES.onlineDeposit),
          onlineMax: aed(MH_RULES.onlineMax),
        });
      if (house === 'aq' || house === 'pl') return t(key);
      if (house === 'cp') return t(key, { fee: aed(CP_RULES.membership), dep: aed(CP_RULES.deposit), max: aed(CP_RULES.bidsTo) });
      if (house === 'gc') return t(key, { dep: aed(GC_RULES.deposit), max: aed(GC_RULES.bidsTo) });
      return t(key, {
        tiers: AW_RULES.tiers
          .map((x) => (x.upTo === null ? t('t.tierAbove', { dep: aed(x.deposit) }) : t('t.tierUpTo', { dep: aed(x.deposit), upTo: aed(x.upTo) })))
          .join(' · '),
      });
    case 'check':
      return t(key);
    case 'bid':
      if (house === 'ea') return t(key, { days: EA_RULES.approveDays });
      if (house === 'aw') return t(key, { min: AW_RULES.approve.min, max: AW_RULES.approve.max });
      return t(key);
    case 'pay':
      if (house === 'ea') return t(key, { h: EA_RULES.payHours, late: aed(EA_RULES.latePerDay), fine: f.share(EA_RULES.fine) });
      if (house === 'mh') return t(key, { d: MH_RULES.payDays, late: aed(MH_RULES.latePerDay), ld: MH_RULES.lateDays });
      if (house === 'aq') return t(key, { pct: f.share(AQ_RULES.downShare), d: AQ_RULES.payDays });
      if (house === 'pl') return t(key, { d: PL_RULES.payDays, fee: aed(PL_RULES.fee) });
      if (house === 'cp')
        return t(key, { d: CP_RULES.payDays, late: aed(CP_RULES.late), lost: CP_RULES.lostDays, fine: f.share(CP_RULES.fine), min: aed(CP_RULES.fineMin) });
      if (house === 'gc') return t(key, { pct: f.share(GC_RULES.downShare), d: GC_RULES.payDays, store: aed(GC_RULES.storagePerDay), more: GC_RULES.graceDays });
      return t(key, { h: AW_RULES.payHours, fee: aed(AW_RULES.fee), late: aed(AW_RULES.latePerDay), fine: f.share(AW_RULES.fine) });
    case 'collect':
      if (house === 'ea') return t(key, { late: aed(EA_RULES.latePerDay) });
      if (house === 'mh') return t(key, { d: MH_RULES.collectDays, store: aed(MH_RULES.storagePerDay), tow: aed(MH_RULES.tow) });
      if (house === 'aq') return t(key, { d: AQ_RULES.collectDays, store: aed(AQ_RULES.storagePerDay) });
      if (house === 'pl') return t(key);
      if (house === 'cp') return t(key, { d: CP_RULES.freeDays, store: aed(CP_RULES.storagePerDay) });
      if (house === 'gc') return t(key, { d: GC_RULES.collectDays, store: aed(GC_RULES.storagePerDay) });
      return t(key, { d: AW_RULES.collectDays, park: aed(AW_RULES.parkPerDay), docs: AW_RULES.docsDays, tr: AW_RULES.transferDays });
  }
}
