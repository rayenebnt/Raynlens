import { useState } from 'react';
import { CARS, isOpen, YEARS } from '../../lib/data';
import { ALERTS_HREF, cx, isPro, useApp } from '../../lib/app';
import { hasCriteria, NO_CRITERIA, type Criteria } from '../../lib/criteria';
import { HOUSES, houseShort } from '../../lib/house';
import { HouseMark, Icon } from '../../components/bits';
import { Sheet } from '../../components/chrome';
import { BUDGET_STEPS, countBy, KM_STEPS, matches, NO_FILTERS, PLACES, Select, toggled, withCriteria, type ListModel } from './model';

// « Mes critères »: what a person looks for, saved with their account. The car lists open with it (App.tsx); a line above
// each list says whether it is in force, with the way to see every car, to put it back, or to change it, and to be told
// when a car meets it (the alert on the criteria, Pro: lib/alerts.ts).

/** The makes, the most cars first. */
const MAKES = (() => {
  const n = countBy(CARS.filter((c) => !!c.make), (c) => c.make);
  return (Object.keys(n) as string[]).sort((a, b) => (n[b] ?? 0) - (n[a] ?? 0) || a.localeCompare(b));
})();
const FEW_MAKES = 8;

/** The cars still on sale that meet the criteria. */
export const countMine = (c: Criteria) => {
  const fl = withCriteria(NO_FILTERS, c);
  const now = Date.now();
  return CARS.filter((car) => isOpen(car, now) && matches(car, fl, '')).length;
};

// ---------------------------------------------------------------- the line above a list

export function MineLine({ m }: { m: ListModel }) {
  const { t, open } = useApp();
  const on = m.mine === 'on';
  return (
    <div className={cx('mine', on && 'is-on')}>
      <span className="mine__ic" aria-hidden="true">
        <Icon name={on ? 'check' : 'sliders'} size={16} />
      </span>
      <p className="mine__t" aria-live="polite">
        {on ? <b>{t('mine.on')}</b> : m.mine === 'off' ? <b>{t('mine.off')}</b> : t('mine.none')}
      </p>
      <div className="mine__acts">
        {m.mine === 'visitor' && (
          <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'signup', why: 'criteria' })}>
            {t('mine.saveMine')}
          </button>
        )}
        {m.mine === 'none' && (
          <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'mine' })}>
            {t('mine.choose')}
          </button>
        )}
        {on && <MineAlert />}
        {m.mine === 'off' && (
          <button type="button" className="btn btn--line btn--sm" onClick={m.applyMine}>
            {t('mine.apply')}
          </button>
        )}
        {(on || m.mine === 'off') && (
          <button type="button" className="link" onClick={() => open({ kind: 'mine' })}>
            {t('mine.edit')}
          </button>
        )}
        {on && (
          <button type="button" className="link" onClick={m.showAll}>
            {t('mine.all')}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The alert on the criteria: the button that makes it (other plans see what Pro adds), or, once on, the way to it.
 * `wide`: a full button, in the account.
 */
export function MineAlert({ wide = false }: { wide?: boolean }) {
  const { t, account, alerts, alertMine } = useApp();
  const pro = isPro(account.plan);
  const rule = pro ? alerts.rules.find((r) => r.mine) : undefined;
  if (rule?.on)
    return (
      <a className="link minealert" href={ALERTS_HREF}>
        <Icon name="bell" size={16} />
        {t('mine.alertActive')}
      </a>
    );
  return (
    <button type="button" className={cx('btn btn--line', !wide && 'btn--sm')} onClick={alertMine}>
      <Icon name="bell" size={16} />
      {t('mine.alert')}
      {!pro && <span className="protag">{t('tag.pro')}</span>}
    </button>
  );
}

// ---------------------------------------------------------------- the dialog

/** Every criterion, with the cars they keep, saved at once. */
export function MineSheet({ onClose }: { onClose(): void }) {
  const { t, f, criteria, setCriteria } = useApp();
  const [draft, setDraft] = useState<Criteria>(criteria);
  const n = countMine(draft);
  return (
    <Sheet
      id="mine"
      kind="drawer"
      title={t('mine.title')}
      onClose={onClose}
      footer={
        <>
          <p className="mine__count num" aria-live="polite">
            {t('mine.count', { n: f.num(n) })}
          </p>
          <button type="button" className="btn btn--line" onClick={() => setDraft(NO_CRITERIA)} disabled={!hasCriteria(draft)}>
            {t('mine.clear')}
          </button>
          <button
            type="button"
            className="btn btn--pri"
            onClick={() => {
              setCriteria(draft);
              onClose();
            }}
          >
            {t('mine.save')}
          </button>
        </>
      }
    >
      <p className="mine__lead">{t('mine.lead')}</p>
      <MineForm idp="mf" draft={draft} setDraft={setDraft} />
    </Sheet>
  );
}

// ---------------------------------------------------------------- the questions

/**
 * The criteria, as plain questions: budget, place, then the rest. `quick`: the three questions of the first steps
 * (budget, place, makes); the others are in the account.
 */
export function MineForm({ idp, draft, setDraft, quick = false }: { idp: string; draft: Criteria; setDraft(c: Criteria): void; quick?: boolean }) {
  const { t, f } = useApp();
  const [allMakes, setAllMakes] = useState(false);
  const makes = allMakes ? MAKES : MAKES.filter((m, i) => i < FEW_MAKES || draft.makes.includes(m));
  return (
    <div className={cx('fp mineform', quick && 'mineform--quick')}>
      <section className="fg" aria-labelledby={`${idp}-budget`}>
        <h3 className="lbl" id={`${idp}-budget`}>
          {t('mine.budget')}
        </h3>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={draft.budgetMax == null} onClick={() => setDraft({ ...draft, budgetMax: null })}>
            {t('mine.noLimit')}
          </button>
          {BUDGET_STEPS.map((b) => (
            <button key={b} type="button" className="chip num" aria-pressed={draft.budgetMax === b} onClick={() => setDraft({ ...draft, budgetMax: b })}>
              {f.aed(b)}
            </button>
          ))}
        </div>
        <p className="fg__note">{t('f.budgetNote')}</p>
      </section>

      <section className="fg" aria-labelledby={`${idp}-place`}>
        <h3 className="lbl" id={`${idp}-place`}>
          {t('f.place')}
        </h3>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!draft.cities.length} onClick={() => setDraft({ ...draft, cities: [] })}>
            {t('mine.anywhere')}
          </button>
          {PLACES.map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={draft.cities.includes(c)}
              onClick={() => setDraft({ ...draft, cities: toggled(draft.cities, c) })}
            >
              <Icon name="pin" size={14} />
              {t(`city.${c}`)}
            </button>
          ))}
        </div>
        <p className="fg__note">{t('f.placeNote')}</p>
      </section>

      {!quick && (
        <section className="fg" aria-labelledby={`${idp}-house`}>
          <h3 className="lbl" id={`${idp}-house`}>
            {t('mine.houses')}
          </h3>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={!draft.houses.length} onClick={() => setDraft({ ...draft, houses: [] })}>
              {t('h.all')}
            </button>
            {HOUSES.map((h) => (
              <button
                key={h}
                type="button"
                className="chip chip--house"
                aria-pressed={draft.houses.includes(h)}
                onClick={() => setDraft({ ...draft, houses: toggled(draft.houses, h) })}
              >
                <HouseMark house={h} said={false} />
                {houseShort(h, t)}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="fg" aria-labelledby={`${idp}-make`}>
        <h3 className="lbl" id={`${idp}-make`}>
          {t('mine.makes')}
        </h3>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!draft.makes.length} onClick={() => setDraft({ ...draft, makes: [] })}>
            {t('mine.anyMake')}
          </button>
          {makes.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={draft.makes.includes(m)} onClick={() => setDraft({ ...draft, makes: toggled(draft.makes, m) })}>
              {m}
            </button>
          ))}
        </div>
        {MAKES.length > FEW_MAKES && (
          <button type="button" className="link num" aria-expanded={allMakes} onClick={() => setAllMakes(!allMakes)}>
            {allMakes ? t('f.fewerMakes') : t('f.allMakes', { n: MAKES.length })}
          </button>
        )}
      </section>

      {!quick && (
        <>
          <section className="fg" aria-labelledby={`${idp}-year`}>
            <h3 className="lbl" id={`${idp}-year`}>
              {t('mine.year')}
            </h3>
            <Select
              id={`${idp}-ymin`}
              label={t('mine.yearFrom')}
              value={draft.yearMin}
              options={YEARS}
              any={t('f.any')}
              show={String}
              onChange={(v) => setDraft({ ...draft, yearMin: v })}
            />
          </section>

          <section className="fg" aria-labelledby={`${idp}-km`}>
            <h3 className="lbl" id={`${idp}-km`}>
              {t('f.km')}
            </h3>
            <Select
              id={`${idp}-kms`}
              labelledBy={`${idp}-km`}
              value={draft.kmMax}
              options={KM_STEPS}
              any={t('f.any')}
              show={(v) => t('f.kmUpTo', { km: f.km(v) })}
              onChange={(v) => setDraft({ ...draft, kmMax: v })}
            />
            {draft.kmMax != null && <p className="fg__note">{t('f.kmNote')}</p>}
          </section>

          <section className="fg">
            <ul className="switches">
              <li>
                <label className="switch switch--row">
                  <span className="switch__t">
                    {t('mine.gcc')}
                    <small>{t('mine.gccD')}</small>
                  </span>
                  <input type="checkbox" role="switch" checked={draft.gccOnly} onChange={() => setDraft({ ...draft, gccOnly: !draft.gccOnly })} />
                </label>
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the criteria in words

/** The criteria set, one line each; nothing for those left open. */
export function MineSummary({ c }: { c: Criteria }) {
  const { t, f } = useApp();
  const rows: [string, string][] = [];
  if (c.budgetMax != null) rows.push([t('mine.sBudget'), t('mine.vBudget', { aed: f.aed(c.budgetMax) })]);
  if (c.cities.length) rows.push([t('f.place'), c.cities.map((x) => t(`city.${x}`)).join(t('ch.sep'))]);
  if (c.houses.length) rows.push([t('mine.houses'), c.houses.map((h) => houseShort(h, t)).join(t('ch.sep'))]);
  if (c.makes.length) rows.push([t('mine.makes'), c.makes.join(t('ch.sep'))]);
  if (c.yearMin != null) rows.push([t('f.year'), t('mine.vYear', { y: c.yearMin })]);
  if (c.kmMax != null) rows.push([t('f.km'), t('mine.vKm', { km: f.km(c.kmMax) })]);
  if (c.gccOnly) rows.push([t('mine.sSpecs'), t('mine.vGcc')]);
  return (
    <dl className="minesum">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="lbl">{k}</dt>
          <dd className="num">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
