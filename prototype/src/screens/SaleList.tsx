import { useMemo, useState, type ReactNode } from 'react';
import type { Fmt, T } from '../lib/i18n';
import { BAND_COUNT, CARS, specGroup, YEARS, type Band, type Car, type SpecGroup } from '../lib/data';
import { cx, lotHref, useApp } from '../lib/app';
import { useNow } from '../lib/time';
import { BandIcon, Countdown, Icon, ScoreBadge, SpecsTag } from '../components/bits';
import { CarArt } from '../components/CarArt';
import { Sheet } from '../components/chrome';

// ---------------------------------------------------------------- list state (kept by the app between pages)

export type Sort = 'deal' | 'end' | 'priceAsc' | 'priceDesc';
export interface Filters {
  bands: Band[];
  makes: string[];
  yearMin: number | null;
  yearMax: number | null;
  kmMax: number | null;
  budgetMax: number | null;
  specs: SpecGroup[];
}
export interface ListUi { sort: Sort; filters: Filters; q: string }

export const NO_FILTERS: Filters = { bands: [], makes: [], yearMin: null, yearMax: null, kmMax: null, budgetMax: null, specs: [] };
export const START_UI: ListUi = { sort: 'deal', filters: NO_FILTERS, q: '' };

const SORTS: Sort[] = ['deal', 'end', 'priceAsc', 'priceDesc'];
const BANDS: Band[] = ['good', 'fair', 'risky'];
const SPEC_GROUPS: SpecGroup[] = ['GCC', 'US', 'OTHER'];
const KM_STEPS = [50000, 100000, 150000, 200000];
const BUDGET_STEPS = [50000, 100000, 150000, 250000];
const ALL_MAKES = [...new Set(CARS.map((c) => c.make))];

type Facet = 'bands' | 'makes' | 'specs';

function matches(c: Car, f: Filters, q: string, skip?: Facet): boolean {
  const query = q.trim().toLowerCase();
  return (
    (skip === 'bands' || !f.bands.length || f.bands.includes(c.band)) &&
    (skip === 'makes' || !f.makes.length || f.makes.includes(c.make)) &&
    (skip === 'specs' || !f.specs.length || f.specs.includes(specGroup(c.specs))) &&
    (f.yearMin == null || c.year >= f.yearMin) &&
    (f.yearMax == null || c.year <= f.yearMax) &&
    (f.kmMax == null || c.km <= f.kmMax) &&
    (f.budgetMax == null || c.bid <= f.budgetMax) &&
    (!query || `${c.name} ${c.id} lot ${c.id}`.toLowerCase().includes(query))
  );
}

function sortCars(cars: Car[], sort: Sort, at: number): Car[] {
  const open = (c: Car) => (c.endsAt > at ? 0 : 1);
  const xs = cars.slice();
  if (sort === 'deal') xs.sort((a, b) => open(a) - open(b) || b.score - a.score || a.endsAt - b.endsAt);
  if (sort === 'end') xs.sort((a, b) => open(a) - open(b) || a.endsAt - b.endsAt);
  if (sort === 'priceAsc') xs.sort((a, b) => open(a) - open(b) || a.bid - b.bid);
  if (sort === 'priceDesc') xs.sort((a, b) => open(a) - open(b) || b.bid - a.bid);
  return xs;
}

function countBy<K extends string>(cars: Car[], key: (c: Car) => K): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const c of cars) out[key(c)] = (out[key(c)] ?? 0) + 1;
  return out;
}

function toggled<V>(list: V[], v: V): V[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

// ---------------------------------------------------------------- the screen

export function SaleList({ ui, setUi }: { ui: ListUi; setUi(ui: ListUi): void }) {
  const { t, f } = useApp();
  const [sheet, setSheet] = useState<null | 'filters' | 'sort'>(null);
  const [sortedAt, setSortedAt] = useState(() => Date.now());

  const shown = useMemo(
    () => sortCars(CARS.filter((c) => matches(c, ui.filters, ui.q)), ui.sort, sortedAt),
    [ui, sortedAt],
  );
  const setFilters = (filters: Filters) => setUi({ ...ui, filters });
  const setSort = (sort: Sort) => {
    setSortedAt(Date.now());
    setUi({ ...ui, sort });
  };

  const tags = activeTags(ui.filters, setFilters, t, f);
  const filtered = shown.length !== CARS.length;
  const countText = filtered
    ? t('list.of', { n: shown.length, total: CARS.length })
    : shown.length === 1
      ? t('list.count1')
      : t('list.count', { n: shown.length });
  const showLabel = shown.length === 1 ? t('f.show1') : t('f.show', { n: shown.length });

  return (
    <main id="main" className="sale">
      <SaleHead />

      <div className="wrap sbody">
        <aside className="side d-only" aria-labelledby="fp-d-title">
          <div className="fpanel">
            <div className="fpanel__head">
              <h2 className="lbl" id="fp-d-title">
                {t('f.title')}
              </h2>
              {tags.length > 0 && (
                <button type="button" className="link num" onClick={() => setFilters(NO_FILTERS)}>
                  {t('f.reset')}
                </button>
              )}
            </div>
            <FilterPanel idp="fp-d" filters={ui.filters} q={ui.q} setFilters={setFilters} />
          </div>
        </aside>

        <section className="results" aria-labelledby="results-title">
          <h2 className="sr" id="results-title">
            {t('list.label')}
          </h2>

          {/* mobile controls */}
          <div className="mctl m-only">
            <button type="button" className="mbtn mbtn--grow" onClick={() => setSheet('sort')} aria-haspopup="dialog">
              <span className="mbtn__v">
                <Icon name="sort" size={16} />
                <span className="sr">{t('sort.label')}, </span>
                <span className="v">{t(`sort.${ui.sort}`)}</span>
              </span>
              <Icon name="down" size={16} />
            </button>
            <button type="button" className="mbtn" onClick={() => setSheet('filters')} aria-haspopup="dialog">
              <Icon name="sliders" size={16} />
              {t('f.title')}
              {tags.length > 0 && <span className="badge">{tags.length}</span>}
            </button>
          </div>
          <p className="fline m-only num" aria-live="polite">
            {[...tags.map((x) => x.label), countText].join(' · ')}
          </p>

          {/* desktop toolbar */}
          <div className="tbar d-only">
            <p className="tbar__count" aria-live="polite">
              <b className="num">{countText}</b>
            </p>
            {tags.length > 0 && (
              <ul className="tags">
                {tags.map((x) => (
                  <li key={x.key} className="tag num">
                    {x.icon}
                    {x.label}
                    <button type="button" aria-label={t('f.remove', { label: x.label })} onClick={x.remove}>
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="seg" role="group" aria-label={t('sort.label')}>
              <button type="button" aria-pressed={ui.sort === 'deal'} onClick={() => setSort('deal')}>
                {t('sort.deal')}
              </button>
              <button type="button" aria-pressed={ui.sort === 'end'} onClick={() => setSort('end')}>
                {t('sort.end')}
              </button>
              <button
                type="button"
                aria-pressed={ui.sort === 'priceAsc' || ui.sort === 'priceDesc'}
                aria-label={t(ui.sort === 'priceAsc' ? 'sort.priceDesc' : 'sort.priceAsc')}
                onClick={() => setSort(ui.sort === 'priceAsc' ? 'priceDesc' : 'priceAsc')}
              >
                {t('sort.price')}
                <Icon name={ui.sort === 'priceDesc' ? 'arrowDown' : 'arrowUp'} size={14} />
              </button>
            </div>
          </div>

          <div className="lhead" aria-hidden="true">
            <span className="lbl m-only">{t('col.photo')}</span>
            <span className="lbl m-only">{t('col.carM')}</span>
            <span className="lbl m-only ta-e">{t('col.score')}</span>
            <span className="d-only" />
            <span className="lbl d-only">{t('col.car')}</span>
            <span className="lbl d-only ta-e">{t('col.bid')}</span>
            <span className="lbl d-only ta-e">{t('col.time')}</span>
            <span className="lbl d-only ta-e">{t('col.max')}</span>
            <span className="lbl d-only ta-c">{t('col.score')}</span>
            <span className="d-only" />
          </div>

          {shown.length ? (
            <ul className="list">
              {shown.map((c) => (
                <CarRow key={c.id} car={c} />
              ))}
            </ul>
          ) : (
            <div className="empty">
              <p>{t('list.empty')}</p>
              <button type="button" className="btn btn--line" onClick={() => setUi({ ...ui, filters: NO_FILTERS, q: '' })}>
                {t('list.clear')}
              </button>
            </div>
          )}
          {shown.length > 0 && <p className="lend num">{t('list.end', { n: f.num(shown.length) })}</p>}
        </section>
      </div>

      {sheet === 'sort' && (
        <Sheet id="sort" title={t('sort.title')} onClose={() => setSheet(null)}>
          <div className="radios" role="group" aria-labelledby="sort-t">
            {SORTS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={ui.sort === s}
                className="radio"
                onClick={() => {
                  setSort(s);
                  setSheet(null);
                }}
              >
                {t(`sort.${s}`)}
                <span className="radio__dot" aria-hidden="true" />
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'filters' && (
        <Sheet
          id="filters"
          title={t('f.title')}
          onClose={() => setSheet(null)}
          footer={
            <>
              <button type="button" className="btn btn--line" onClick={() => setFilters(NO_FILTERS)}>
                {t('f.reset')}
              </button>
              <button type="button" className="btn btn--pri" onClick={() => setSheet(null)}>
                {showLabel}
              </button>
            </>
          }
        >
          <FilterPanel idp="fp-m" filters={ui.filters} q={ui.q} setFilters={setFilters} />
        </Sheet>
      )}
    </main>
  );
}

// ---------------------------------------------------------------- sale header

function SaleHead() {
  const { t, f, soon } = useApp();
  return (
    <section className="shead" aria-labelledby="page-title">
      <div className="wrap shead__in">
        <div className="shead__title">
          <nav className="crumbs d-only" aria-label="Breadcrumb">
            <button type="button" className="lbl" onClick={soon}>
              {t('sale.crumb')}
            </button>
            <span className="lbl" aria-hidden="true">
              /
            </span>
            <span className="lbl" aria-current="page">
              Emirates Auction
            </span>
          </nav>
          <p className="kicker m-only">
            <span className="lbl">{t('sale.kicker')}</span>
            <span className="live">{t('sale.live')}</span>
          </p>
          <h1 id="page-title" tabIndex={-1}>
            {t('sale.name')}
          </h1>
          <p className="shead__meta d-only">
            {t('sale.meta')}
            <span className="live">{t('sale.live')}</span>
          </p>
        </div>
        <dl className="stats">
          <div>
            <dt className="lbl">{t('stat.cars')}</dt>
            <dd className="num">{f.num(CARS.length)}</dd>
          </div>
          <div className="is-good">
            <dt className="lbl">{t('stat.good')}</dt>
            <dd className="num">
              <BandIcon band="good" size={10} /> {BAND_COUNT.good}
            </dd>
          </div>
          <div className="is-fair d-only">
            <dt className="lbl">{t('stat.fair')}</dt>
            <dd className="num">
              <BandIcon band="fair" size={10} /> {BAND_COUNT.fair}
            </dd>
          </div>
          <div className="is-risky d-only">
            <dt className="lbl">{t('stat.risky')}</dt>
            <dd className="num">
              <BandIcon band="risky" size={10} /> {BAND_COUNT.risky}
            </dd>
          </div>
          <div className="stats__next">
            <dt className="lbl">{t('stat.next')}</dt>
            <dd>
              <NextClose />
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function NextClose() {
  const now = useNow();
  const next = CARS.reduce((m, c) => (c.endsAt > now && c.endsAt < m ? c.endsAt : m), Infinity);
  return Number.isFinite(next) ? <Countdown endsAt={next} /> : <span className="cd cd--closed">—</span>;
}

// ---------------------------------------------------------------- one car

function CarRow({ car }: { car: Car }) {
  const { t, f, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  return (
    <li className="row">
      <div className="row__img">
        <CarArt car={car} />
      </div>
      <div className="row__main">
        <h3 className="row__name">
          <a className="row__link" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="row__meta num">
          <span>{car.year}</span>
          <span aria-hidden="true">·</span>
          <span>{f.km(car.km)}</span>
          <span aria-hidden="true">·</span>
          <SpecsTag specs={car.specs} />
          <span className="row__lot d-only" aria-hidden="true">
            ·
          </span>
          <span className="row__lot d-only">{t('list.lot', { id: car.id })}</span>
        </p>
        <p className="row__live num m-only">
          <b>{f.aed(car.bid)}</b>
          <Countdown endsAt={car.endsAt} />
        </p>
      </div>
      <div className="row__bid d-only num">
        <b>{f.aed(car.bid)}</b>
        <small>{t('list.bids', { n: car.bids })}</small>
      </div>
      <div className="row__time d-only">
        <Countdown endsAt={car.endsAt} />
      </div>
      <div className={cx('row__max d-only num', car.bid > car.maxBid && 'is-over')}>
        {car.maxBid > 0 ? f.aed(car.maxBid) : '—'}
      </div>
      <ScoreBadge car={car} />
      <button
        type="button"
        className={cx('row__watch d-only', on && 'is-on')}
        aria-pressed={on}
        aria-label={t(on ? 'watch.off' : 'watch.on', { name: car.name })}
        onClick={() => toggleWatch(car.id)}
      >
        <Icon name="star" filled={on} size={18} />
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- filters

interface ActiveTag { key: string; label: string; icon?: ReactNode; remove(): void }

function activeTags(fl: Filters, set: (f: Filters) => void, t: T, f: Fmt): ActiveTag[] {
  const out: ActiveTag[] = [];
  for (const b of fl.bands)
    out.push({ key: `b-${b}`, label: t(`bandShort.${b}`), icon: <span className={`tag__icon is-${b}`}><BandIcon band={b} /></span>, remove: () => set({ ...fl, bands: toggled(fl.bands, b) }) });
  for (const m of fl.makes) out.push({ key: `m-${m}`, label: m, remove: () => set({ ...fl, makes: toggled(fl.makes, m) }) });
  if (fl.yearMin != null || fl.yearMax != null) {
    const label =
      fl.yearMin != null && fl.yearMax != null
        ? t('tag.yearRange', { a: fl.yearMin, b: fl.yearMax })
        : fl.yearMin != null
          ? t('tag.yearFrom', { y: fl.yearMin })
          : t('tag.yearTo', { y: fl.yearMax ?? '' });
    out.push({ key: 'year', label, remove: () => set({ ...fl, yearMin: null, yearMax: null }) });
  }
  if (fl.kmMax != null) out.push({ key: 'km', label: t('tag.km', { km: f.km(fl.kmMax) }), remove: () => set({ ...fl, kmMax: null }) });
  if (fl.budgetMax != null)
    out.push({ key: 'budget', label: t('tag.budget', { aed: f.aedK(fl.budgetMax) }), remove: () => set({ ...fl, budgetMax: null }) });
  for (const s of fl.specs) out.push({ key: `s-${s}`, label: t(`specs.${s}`), remove: () => set({ ...fl, specs: toggled(fl.specs, s) }) });
  return out;
}

function FilterPanel({ idp, filters, q, setFilters }: { idp: string; filters: Filters; q: string; setFilters(f: Filters): void }) {
  const { t, f } = useApp();
  const [allMakes, setAllMakes] = useState(false);

  const bandCounts = countBy(CARS.filter((c) => matches(c, filters, q, 'bands')), (c) => c.band);
  const makeCounts = countBy(CARS.filter((c) => matches(c, filters, q, 'makes')), (c) => c.make);
  const specCounts = countBy(CARS.filter((c) => matches(c, filters, q, 'specs')), (c) => specGroup(c.specs));
  const makes = ALL_MAKES.slice().sort((a, b) => (makeCounts[b] ?? 0) - (makeCounts[a] ?? 0) || a.localeCompare(b));
  const visibleMakes = allMakes ? makes : makes.filter((m, i) => i < 8 || filters.makes.includes(m));

  return (
    <div className="fp">
      <section className="fg" aria-labelledby={`${idp}-score`}>
        <h3 className="lbl" id={`${idp}-score`}>
          {t('f.score')}
        </h3>
        <div className="chips">
          {BANDS.map((b) => (
            <button
              key={b}
              type="button"
              className={cx('chip', `is-${b}`)}
              aria-pressed={filters.bands.includes(b)}
              onClick={() => setFilters({ ...filters, bands: toggled(filters.bands, b) })}
            >
              <BandIcon band={b} />
              {t(`bandShort.${b}`)}
              <small className="num">{bandCounts[b] ?? 0}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="fg" aria-labelledby={`${idp}-make`}>
        <h3 className="lbl" id={`${idp}-make`}>
          {t('f.make')}
        </h3>
        <ul className="checks">
          {visibleMakes.map((m) => (
            <li key={m}>
              <label>
                <input
                  type="checkbox"
                  checked={filters.makes.includes(m)}
                  onChange={() => setFilters({ ...filters, makes: toggled(filters.makes, m) })}
                />
                <span>{m}</span>
                <span className="cnt num">{makeCounts[m] ?? 0}</span>
              </label>
            </li>
          ))}
        </ul>
        {makes.length > 8 && (
          <button type="button" className="link num" aria-expanded={allMakes} onClick={() => setAllMakes(!allMakes)}>
            {allMakes ? t('f.fewerMakes') : t('f.allMakes', { n: makes.length })}
          </button>
        )}
      </section>

      <section className="fg" aria-labelledby={`${idp}-year`}>
        <h3 className="lbl" id={`${idp}-year`}>
          {t('f.year')}
        </h3>
        <div className="row2">
          <Select
            id={`${idp}-ymin`}
            label={t('f.from')}
            value={filters.yearMin}
            options={YEARS.filter((y) => filters.yearMax == null || y <= filters.yearMax)}
            any={t('f.any')}
            show={String}
            onChange={(v) => setFilters({ ...filters, yearMin: v })}
          />
          <Select
            id={`${idp}-ymax`}
            label={t('f.to')}
            value={filters.yearMax}
            options={YEARS.filter((y) => filters.yearMin == null || y >= filters.yearMin)}
            any={t('f.any')}
            show={String}
            onChange={(v) => setFilters({ ...filters, yearMax: v })}
          />
        </div>
      </section>

      <section className="fg" aria-labelledby={`${idp}-km`}>
        <h3 className="lbl" id={`${idp}-km`}>
          {t('f.km')}
        </h3>
        <Select
          id={`${idp}-kms`}
          labelledBy={`${idp}-km`}
          value={filters.kmMax}
          options={KM_STEPS}
          any={t('f.any')}
          show={(v) => t('f.kmUpTo', { km: f.km(v) })}
          onChange={(v) => setFilters({ ...filters, kmMax: v })}
        />
      </section>

      <section className="fg" aria-labelledby={`${idp}-budget`}>
        <h3 className="lbl" id={`${idp}-budget`}>
          {t('f.budget')}
        </h3>
        <Select
          id={`${idp}-bud`}
          labelledBy={`${idp}-budget`}
          value={filters.budgetMax}
          options={BUDGET_STEPS}
          any={t('f.any')}
          show={(v) => t('f.budgetUpTo', { aed: f.aedK(v) })}
          onChange={(v) => setFilters({ ...filters, budgetMax: v })}
        />
      </section>

      <section className="fg" aria-labelledby={`${idp}-specs`}>
        <h3 className="lbl" id={`${idp}-specs`}>
          {t('f.specs')}
        </h3>
        <div className="chips">
          {SPEC_GROUPS.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={filters.specs.includes(s)}
              onClick={() => setFilters({ ...filters, specs: toggled(filters.specs, s) })}
            >
              {t(`specs.${s}`)}
              <small className="num">{specCounts[s] ?? 0}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Select({
  id,
  label,
  labelledBy,
  value,
  options,
  any,
  show,
  onChange,
}: {
  id: string;
  label?: string;
  labelledBy?: string;
  value: number | null;
  options: number[];
  any: string;
  show(v: number): string;
  onChange(v: number | null): void;
}) {
  return (
    <div className="fld">
      {label && (
        <label className="fld__l" htmlFor={id}>
          {label}
        </label>
      )}
      <span className="sel">
        <select
          id={id}
          aria-labelledby={labelledBy}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{any}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {show(o)}
            </option>
          ))}
        </select>
        <Icon name="down" size={16} />
      </span>
    </div>
  );
}
