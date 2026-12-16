import { useState } from 'react';
import { useApp } from '../lib/app';
import { BUDGETS, CHANNELS, KMS, MAKES, matchesOf, modelsOf, NEW_RULE, YEARS, type AlertRule, type MinBand } from '../lib/alerts';
import { Select } from '../screens/list/model';
import { Icon } from './bits';
import { Sheet } from './chrome';

// Create or edit a saved search. The count of matching cars in today's sale updates as you choose.

const BANDS: MinBand[] = ['any', 'fair', 'good'];
const BAND_KEY = { any: 'rf.bandAny', fair: 'rf.bandFair', good: 'rf.bandGood' } as const;

export function RuleSheet({ rule }: { rule?: AlertRule }) {
  const { t, f, open, saveRule } = useApp();
  const [r, setR] = useState<Omit<AlertRule, 'id'>>(() => ({ ...NEW_RULE, ...rule }));
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<AlertRule>) => setR({ ...r, ...patch });
  const found = matchesOf(r).length;
  const noChannel = r.channels.length === 0;

  return (
    <Sheet id="rule" kind="modal" title={t(rule ? 'rf.edit' : 'rf.new')} onClose={() => open(null)}>
      <form
        className="dlg rform"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (noChannel) return;
          saveRule({ ...r, id: rule?.id ?? `r${Date.now().toString(36)}` });
        }}
      >
        <div className="rform__grid">
          <TextSelect
            id="rf-make"
            label={t('rf.make')}
            value={r.make}
            any={t('rf.anyMake')}
            options={MAKES}
            onChange={(make) => set({ make, model: null })}
          />
          <TextSelect
            id="rf-model"
            label={t('rf.model')}
            value={r.model}
            any={t('rf.anyModel')}
            options={r.make ? modelsOf(r.make) : []}
            disabled={!r.make}
            onChange={(model) => set({ model })}
          />
          <Select id="rf-year" label={t('rf.year')} value={r.yearFrom} options={YEARS} any={t('rf.any')} show={String} onChange={(yearFrom) => set({ yearFrom })} />
          <Select id="rf-km" label={t('rf.km')} value={r.kmMax} options={KMS} any={t('rf.any')} show={f.km} onChange={(kmMax) => set({ kmMax })} />
          <div className="rform__wide">
            <Select id="rf-budget" label={t('rf.budget')} value={r.budget} options={BUDGETS} any={t('rf.any')} show={(v) => f.aed(v)} onChange={(budget) => set({ budget })} />
            <p className="rform__hint">{t('rf.budgetHint')}</p>
          </div>
        </div>

        <fieldset className="rform__set">
          <legend className="fld__l">{t('rf.band')}</legend>
          <div className="chips">
            {BANDS.map((b) => (
              <label key={b} className="chip rchip">
                <input type="radio" name="rf-band" className="sr" checked={r.band === b} onChange={() => set({ band: b })} />
                {t(BAND_KEY[b])}
              </label>
            ))}
          </div>
        </fieldset>

        <ul className="checks">
          <li>
            <label>
              <input type="checkbox" checked={r.gccOnly} onChange={() => set({ gccOnly: !r.gccOnly })} />
              <span>{t('rf.gcc')}</span>
            </label>
          </li>
        </ul>

        <fieldset className="rform__set" aria-describedby={tried && noChannel ? 'rf-err' : undefined}>
          <legend className="fld__l">{t('rf.channels')}</legend>
          <ul className="checks checks--row">
            {CHANNELS.map((c) => (
              <li key={c}>
                <label>
                  <input
                    type="checkbox"
                    checked={r.channels.includes(c)}
                    onChange={() => set({ channels: r.channels.includes(c) ? r.channels.filter((x) => x !== c) : CHANNELS.filter((x) => x === c || r.channels.includes(x)) })}
                  />
                  <span>{t(`ch.${c}`)}</span>
                </label>
              </li>
            ))}
          </ul>
          {tried && noChannel && (
            <p className="rform__err" id="rf-err" role="alert">
              {t('rf.needChannel')}
            </p>
          )}
        </fieldset>

        <p className="rform__count num" aria-live="polite">
          <Icon name="search" size={16} />
          {found === 0 ? t('al.match0') : found === 1 ? t('al.match1') : t('al.matchN', { n: found })}
        </p>

        <div className="rform__acts">
          <button type="submit" className="btn btn--pri">
            {t('rf.save')}
          </button>
          <button type="button" className="btn btn--line" onClick={() => open(null)}>
            {t('rf.cancel')}
          </button>
        </div>
        <p className="dlg__proto">{t('rf.proto')}</p>
      </form>
    </Sheet>
  );
}

function TextSelect({
  id,
  label,
  value,
  any,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  any: string;
  options: string[];
  disabled?: boolean;
  onChange(v: string | null): void;
}) {
  return (
    <div className="fld">
      <label className="fld__l" htmlFor={id}>
        {label}
      </label>
      <span className="sel">
        <select id={id} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{any}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <Icon name="down" size={16} />
      </span>
    </div>
  );
}
