import { Fragment, useMemo, useState, type ReactNode } from 'react';
import type { Fmt, T } from '../../lib/i18n';
import { byEarly, CARS, isOpen, maxBidOf, mostOf, specGroup, YEARS, type Band, type Car, type City, type House, type SpecGroup } from '../../lib/data';
import { hasCriteria, type Criteria } from '../../lib/criteria';
import { CALENDAR_HREF, cx, lotHref, useApp } from '../../lib/app';
import { useLive } from '../../lib/live';
import { dayIdOf, noonOf } from '../../lib/sales';
import { found } from '../../lib/search';
import { useEvery } from '../../lib/time';
import { bandShortCount, HOUSES, houseShort, priceKey, saleLabel } from '../../lib/house';
import { BandIcon, BidAmount, CarTime, HouseMark, Icon, SpecsTag, VerdictTag } from '../../components/bits';
import { CarPhoto } from '../../components/CarPhoto';
import { Sheet } from '../../components/chrome';

// The list state, filters and controls of the sale list.

export type Sort = 'deal' | 'end' | 'priceAsc' | 'priceDesc';
export interface Filters {
  /** The auction houses to show; none: all of them. */
  houses: House[];
  /** The emirates where the cars wait; none: anywhere. A car whose place is not given stays in the list. */
  cities: City[];
  bands: Band[];
  makes: string[];
  yearMin: number | null;
  yearMax: number | null;
  kmMax: number | null;
  /** With a mileage chosen: the cars whose mileage is not given stay in the list too. */
  kmUnknown: boolean;
  /** The most to pay for a car: its max bid (lib/car.ts mostOf). */
  budgetMax: number | null;
  specs: SpecGroup[];
  /** The day the cars close, yyyy-mm-dd in Dubai. */
  day: string | null;
}
export interface ListUi { sort: Sort; filters: Filters; q: string }

/**
 * One sale, opened from the sales page: one house's cars on one day. Its house and its day are the page itself, not
 * filters: no other house is offered, and neither can be taken off. They are never written into the list's filters, so
 * the whole list keeps its own.
 */
export interface SaleScope { house: House; day: string }

export const NO_FILTERS: Filters = { houses: [], cities: [], bands: [], makes: [], yearMin: null, yearMax: null, kmMax: null, kmUnknown: false, budgetMax: null, specs: [], day: null };
export const START_UI: ListUi = { sort: 'deal', filters: NO_FILTERS, q: '' };

const SORTS: Sort[] = ['deal', 'end', 'priceAsc', 'priceDesc'];
export const BANDS: Band[] = ['good', 'fair', 'risky', 'none'];
const SPEC_GROUPS: SpecGroup[] = ['GCC', 'US', 'IMPORT', 'NA'];
export const KM_STEPS = [50000, 100000, 150000, 200000];
export const BUDGET_STEPS = [10000, 20000, 30000, 50000, 100000];
export const ALL_MAKES = [...new Set(CARS.flatMap((c) => (c.make ? [c.make] : [])))];
/**
 * The emirates the cars wait in, those that have cars: Dubai, Abu Dhabi, Sharjah and Al Ain first, as people name them,
 * then any other, the most cars first. The sites name a yard for about seven cars in ten.
 */
const PLACE_ORDER: City[] = ['dubai', 'abudhabi', 'sharjah', 'alain'];
export const PLACES: City[] = (() => {
  const n = countBy(CARS.filter((c) => c.city !== null), (c) => c.city as City);
  const rank = (c: City) => (PLACE_ORDER.includes(c) ? PLACE_ORDER.indexOf(c) : PLACE_ORDER.length);
  return (Object.keys(n) as City[]).sort((a, b) => rank(a) - rank(b) || (n[b] ?? 0) - (n[a] ?? 0));
})();

type Facet = 'houses' | 'cities' | 'bands' | 'makes' | 'specs';

export function matches(c: Car, f: Filters, q: string, skip?: Facet): boolean {
  return (
    (skip === 'houses' || !f.houses.length || f.houses.includes(c.house)) &&
    (skip === 'cities' || !f.cities.length || c.city === null || f.cities.includes(c.city)) &&
    (skip === 'bands' || !f.bands.length || f.bands.includes(c.band)) &&
    (skip === 'makes' || !f.makes.length || f.makes.includes(c.make)) &&
    (skip === 'specs' || !f.specs.length || f.specs.includes(specGroup(c.specs))) &&
    (f.yearMin == null || (c.year !== null && c.year >= f.yearMin)) &&
    (f.yearMax == null || (c.year !== null && c.year <= f.yearMax)) &&
    (f.kmMax == null || (c.km === null ? f.kmUnknown : c.km <= f.kmMax)) &&
    (f.budgetMax == null || mostOf(c) <= f.budgetMax) &&
    (f.day == null || dayIdOf(c.endsAt) === f.day) &&
    found(c, q)
  );
}

export function sortCars(cars: Car[], sort: Sort, at: number): Car[] {
  const open = (c: Car) => (isOpen(c, at) ? 0 : 1);
  const xs = cars.slice();
  // Verdict first, cars without a score last, those with a max bid all the same (no price yet, or from other auctions) before the
  // others; within a verdict, the cars whose bid has already climbed.
  const band = (c: Car) => BANDS.indexOf(c.band) + (c.band === 'none' && maxBidOf(c) === null ? 1 : 0);
  if (sort === 'deal')
    xs.sort((a, b) => open(a) - open(b) || band(a) - band(b) || byEarly(a, b) || (b.score ?? -1) - (a.score ?? -1) || a.endsAt - b.endsAt);
  if (sort === 'end') xs.sort((a, b) => open(a) - open(b) || a.endsAt - b.endsAt);
  if (sort === 'priceAsc') xs.sort((a, b) => open(a) - open(b) || a.bid - b.bid);
  if (sort === 'priceDesc') xs.sort((a, b) => open(a) - open(b) || b.bid - a.bid);
  return xs;
}

export function countBy<K extends string>(cars: Car[], key: (c: Car) => K): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const c of cars) out[key(c)] = (out[key(c)] ?? 0) + 1;
  return out;
}

export function toggled<V>(list: V[], v: V): V[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

const sameSet = <V,>(a: V[], b: V[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The filters with the person's criteria in force: each criterion sets its filter, the other filters stay. */
export function withCriteria(f: Filters, c: Criteria): Filters {
  return {
    ...f,
    houses: c.houses,
    cities: c.cities,
    makes: c.makes,
    yearMin: c.yearMin,
    kmMax: c.kmMax,
    budgetMax: c.budgetMax,
    specs: c.gccOnly ? ['GCC'] : [],
  };
}

/** Whether the filters hold the person's criteria. Within a sale, its house is the page's: the houses do not count. */
export function criteriaOn(f: Filters, c: Criteria, inSale: boolean): boolean {
  return (
    (inSale || sameSet(f.houses, c.houses)) &&
    sameSet(f.cities, c.cities) &&
    sameSet(f.makes, c.makes) &&
    f.yearMin === c.yearMin &&
    f.kmMax === c.kmMax &&
    f.budgetMax === c.budgetMax &&
    sameSet(f.specs, c.gccOnly ? ['GCC'] : [])
  );
}

// ---------------------------------------------------------------- the model the list reads

type SheetName = null | 'filters' | 'sort';

export interface ListModel {
  /** The list as shown: within a sale, its house and day in the filters. */
  ui: ListUi;
  setUi(ui: ListUi): void;
  /** The sale the page shows, or null for the whole list. */
  sale: SaleScope | null;
  /** Cars that pass the filters, in the chosen order. */
  shown: Car[];
  /** Those still on sale; and those whose sale is over, which stay listed a while, apart. */
  open: Car[];
  over: Car[];
  /** Within a sale: it is over, with nothing left to buy. */
  ended: boolean;
  /** Whether a car counts in the figures: still on sale; on the page of a sale that is over, any car of it. */
  counts(c: Car): boolean;
  /** With a mileage chosen: how many of the cars that pass the other filters do not give theirs. */
  noKm: number;
  tags: ActiveTag[];
  countText: string;
  setFilters(f: Filters): void;
  setSort(s: Sort): void;
  sheet: SheetName;
  setSheet(s: SheetName): void;
  clearAll(): void;
  /** The person's saved criteria, as the list stands: no account, none saved, in force, or set aside. */
  mine: 'visitor' | 'none' | 'on' | 'off';
  /** Puts the saved criteria back in force. */
  applyMine(): void;
  /** Every car: no filter, no search (within a sale, every car of the sale). */
  showAll(): void;
}

export function useListModel(ui: ListUi, setUi: (ui: ListUi) => void, sale: SaleScope | null = null): ListModel {
  const { t, f, account, criteria } = useApp();
  const [sheet, setSheet] = useState<SheetName>(null);
  const [sortedAt, setSortedAt] = useState(() => Date.now());

  // Within a sale: its house and its day, whatever the list's own filters say; the person's other filters apply.
  const shownUi: ListUi = sale ? { ...ui, filters: { ...ui.filters, houses: [sale.house], day: sale.day } } : ui;
  // What the person changes within a sale goes back to the list without the sale's house and day.
  const keep = (filters: Filters): Filters => (sale ? { ...filters, houses: ui.filters.houses, day: ui.filters.day } : filters);

  const { version } = useLive();
  // Again with new data: a bid moves a car's verdict, a lot appears or leaves the sale.
  const shown = useMemo(
    () => sortCars(CARS.filter((c) => matches(c, shownUi.filters, shownUi.q)), shownUi.sort, sortedAt),
    [ui, sale?.house, sale?.day, sortedAt, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const setFilters = (filters: Filters) => setUi({ ...ui, filters: keep(filters) });
  const tags = activeTags(shownUi.filters, setFilters, t, f, sale !== null);
  const now = useEvery(15_000);
  // Within a sale, out of its own cars.
  const all = sale ? CARS.filter((c) => c.house === sale.house && dayIdOf(c.endsAt) === sale.day) : CARS;
  const ended = sale !== null && all.length > 0 && !all.some((c) => isOpen(c, now));
  const counts = (c: Car) => ended || isOpen(c, now);
  const open = shown.filter((c) => isOpen(c, now));
  const n = ended ? shown.length : open.length;
  const total = all.filter(counts).length;
  const countText =
    n !== total ? t('list.of', { n: f.num(n), total: f.num(total) }) : n === 1 ? t('list.count1') : t('list.count', { n: f.num(n) });
  const wide = { ...shownUi.filters, kmUnknown: true };
  const noKm = wide.kmMax == null ? 0 : all.filter((c) => c.km === null && counts(c) && matches(c, wide, shownUi.q)).length;

  return {
    ui: shownUi,
    setUi,
    sale,
    shown,
    open,
    over: shown.filter((c) => !isOpen(c, now)),
    ended,
    counts,
    noKm,
    tags,
    countText,
    setFilters,
    setSort: (sort) => {
      setSortedAt(Date.now());
      setUi({ ...ui, sort });
    },
    sheet,
    setSheet,
    clearAll: () => setUi({ ...ui, filters: keep(NO_FILTERS), q: '' }),
    mine:
      account.plan === 'visitor' ? 'visitor' : !hasCriteria(criteria) ? 'none' : criteriaOn(ui.filters, criteria, sale !== null) ? 'on' : 'off',
    applyMine: () => setUi({ ...ui, filters: withCriteria(ui.filters, criteria) }),
    showAll: () => setUi({ ...ui, filters: NO_FILTERS, q: '' }),
  };
}

// ---------------------------------------------------------------- active filters, as removable tags

export interface ActiveTag { key: string; label: string; icon?: ReactNode; remove(): void }

/** The filters in force, each with a way to take it off. Within a sale, its house and day are the page: no tag. */
function activeTags(fl: Filters, set: (f: Filters) => void, t: T, f: Fmt, inSale: boolean): ActiveTag[] {
  const out: ActiveTag[] = [];
  if (!inSale)
    for (const h of fl.houses)
      out.push({ key: `h-${h}`, label: houseShort(h, t), icon: <HouseMark house={h} said={false} />, remove: () => set({ ...fl, houses: fl.houses.filter((x) => x !== h) }) });
  for (const c of fl.cities)
    out.push({ key: `c-${c}`, label: t(`city.${c}`), icon: <Icon name="pin" size={14} />, remove: () => set({ ...fl, cities: toggled(fl.cities, c) }) });
  for (const b of fl.bands)
    out.push({ key: `b-${b}`, label: bandShortCount(b, t), icon: <span className={`tag__icon is-${b}`}><BandIcon band={b} /></span>, remove: () => set({ ...fl, bands: toggled(fl.bands, b) }) });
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
    out.push({ key: 'budget', label: t('tag.budget', { aed: f.aed(fl.budgetMax) }), remove: () => set({ ...fl, budgetMax: null }) });
  for (const s of fl.specs) out.push({ key: `s-${s}`, label: t(`specs.${s}`), remove: () => set({ ...fl, specs: toggled(fl.specs, s) }) });
  if (fl.day && !inSale) out.push({ key: 'day', label: t('tag.day', { day: f.day(noonOf(fl.day)) }), remove: () => set({ ...fl, day: null }) });
  return out;
}

export function TagList({ m }: { m: ListModel }) {
  const { t } = useApp();
  if (!m.tags.length) return null;
  return (
    <ul className="tags">
      {m.tags.map((x) => (
        <li key={x.key} className="tag num">
          {x.icon}
          {x.label}
          <button type="button" aria-label={t('f.remove', { label: x.label })} onClick={x.remove}>
            <Icon name="close" size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** With a mileage chosen: the cars left out because theirs is not given, and the way to see them, or to leave them out again. */
export function KmNote({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  if (!m.noKm) return null;
  const fl = m.ui.filters;
  return (
    <p className="kmnote num">
      <span>{t(fl.kmUnknown ? 'f.noKmIn' : 'f.noKmOut', { n: m.noKm, num: f.num(m.noKm) })}</span>{' '}
      <button type="button" className="link" onClick={() => m.setFilters({ ...fl, kmUnknown: !fl.kmUnknown })}>
        {t(fl.kmUnknown ? 'f.noKmHide' : 'f.noKmShow')}
      </button>
    </p>
  );
}

// ---------------------------------------------------------------- controls

export function SortSeg({ m }: { m: ListModel }) {
  const { t } = useApp();
  const s = m.ui.sort;
  return (
    <div className="seg" role="group" aria-label={t('sort.label')}>
      <button type="button" aria-pressed={s === 'deal'} onClick={() => m.setSort('deal')}>
        {t('sort.deal')}
      </button>
      <button type="button" aria-pressed={s === 'end'} onClick={() => m.setSort('end')}>
        {t('sort.end')}
      </button>
      <button
        type="button"
        aria-pressed={s === 'priceAsc' || s === 'priceDesc'}
        aria-label={t(s === 'priceAsc' ? 'sort.priceDesc' : 'sort.priceAsc')}
        onClick={() => m.setSort(s === 'priceAsc' ? 'priceDesc' : 'priceAsc')}
      >
        {t('sort.price')}
        <Icon name={s === 'priceDesc' ? 'arrowDown' : 'arrowUp'} size={14} />
      </button>
    </div>
  );
}

/** Mobile: sort and filter buttons, then the active filters in one line. */
export function MobileControls({ m, sort = true }: { m: ListModel; sort?: boolean }) {
  const { t } = useApp();
  return (
    <>
      <div className="mctl m-only">
        {sort && (
          <button type="button" className="mbtn mbtn--grow" onClick={() => m.setSheet('sort')} aria-haspopup="dialog">
            <span className="mbtn__v">
              <Icon name="sort" size={16} />
              <span className="sr">{t('sort.label')}, </span>
              <span className="v">{t(`sort.${m.ui.sort}`)}</span>
            </span>
            <Icon name="down" size={16} />
          </button>
        )}
        <button type="button" className={cx('mbtn', !sort && 'mbtn--grow mbtn--start')} onClick={() => m.setSheet('filters')} aria-haspopup="dialog">
          <Icon name="sliders" size={16} />
          {t('f.title')}
          {m.tags.length > 0 && <span className="badge">{m.tags.length}</span>}
        </button>
      </div>
      <HouseFilter m={m} className="hfilter--m m-only" />
      <p className="fline m-only num" aria-live="polite">
        {[...m.tags.map((x) => x.label), m.countText].join(' · ')}
      </p>
    </>
  );
}

/**
 * The auction house: all of them, or one, with the cars each has under the other filters. First in the bar, so a
 * visitor sees at once where the cars come from; a row that scrolls on a phone. Not within a sale: its house is the
 * page's, and its head names it.
 */
export function HouseFilter({ m, className }: { m: ListModel; className?: string }) {
  const { t, f } = useApp();
  if (m.sale) return null;
  const fl = m.ui.filters;
  const counts = countBy(CARS.filter((c) => m.counts(c) && matches(c, fl, m.ui.q, 'houses')), (c) => c.house);
  const all = HOUSES.reduce((n, h) => n + (counts[h] ?? 0), 0);
  return (
    <div className={cx('hfilter', className)} role="group" aria-label={t('h.label')}>
      <span className="lbl" aria-hidden="true">
        {t('h.lbl')}
      </span>
      <button type="button" className="hchip" aria-pressed={!fl.houses.length} onClick={() => m.setFilters({ ...fl, houses: [] })}>
        {t('h.all')}
        <span className="n num">{f.num(all)}</span>
      </button>
      {HOUSES.map((h) => {
        const only = fl.houses.length === 1 && fl.houses[0] === h;
        return (
          <button key={h} type="button" className="hchip" aria-pressed={fl.houses.includes(h)} onClick={() => m.setFilters({ ...fl, houses: only ? [] : [h] })}>
            <HouseMark house={h} said={false} />
            {houseShort(h, t)}
            <span className="n num">{f.num(counts[h] ?? 0)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Desktop: verdict chips, budget, all filters, count and sort in one row. */
export function QuickBar({ m, sort = true, bands = true, children }: { m: ListModel; sort?: boolean; bands?: boolean; children?: ReactNode }) {
  const { t, f } = useApp();
  const fl = m.ui.filters;
  const bandCounts = countBy(CARS.filter((c) => m.counts(c) && matches(c, fl, m.ui.q, 'bands')), (c) => c.band);
  const others = m.tags.filter((x) => (bands ? !x.key.startsWith('b-') : true) && x.key !== 'budget' && !x.key.startsWith('h-')).length;
  return (
    <div className="qbar d-only">
      <HouseFilter m={m} />
      {bands && <div className="chips" role="group" aria-label={t('f.score')}>
        {BANDS.map((b) => (
          <button
            key={b}
            type="button"
            className={cx('chip', `is-${b}`)}
            aria-pressed={fl.bands.includes(b)}
            onClick={() => m.setFilters({ ...fl, bands: toggled(fl.bands, b) })}
          >
            <BandIcon band={b} />
            {bandShortCount(b, t)}
            <small className="num">{bandCounts[b] ?? 0}</small>
          </button>
        ))}
      </div>}
      <label className="qsel" htmlFor="qb-budget">
        <span className="lbl">{t('f.budgetShort')}</span>
        <span className="sel">
          <select
            id="qb-budget"
            value={fl.budgetMax ?? ''}
            onChange={(e) => m.setFilters({ ...fl, budgetMax: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{t('f.anyBudget')}</option>
            {BUDGET_STEPS.map((o) => (
              <option key={o} value={o}>
                {t('f.budgetUpTo', { aed: f.num(o) })}
              </option>
            ))}
          </select>
          <Icon name="down" size={16} />
        </span>
      </label>
      <button type="button" className="btn btn--line btn--sm" onClick={() => m.setSheet('filters')} aria-haspopup="dialog">
        <Icon name="sliders" size={16} />
        {t('f.all')}
        {others > 0 && <span className="badge">{others}</span>}
      </button>
      {children}
      <p className="qbar__count num" aria-live="polite">
        {m.countText}
      </p>
      {sort && <SortSeg m={m} />}
    </div>
  );
}

export function EmptyList({ m }: { m: ListModel }) {
  const { t } = useApp();
  // A sale whose cars are no longer in the data, and no filter of the person's to take off: back to the sales.
  if (m.sale && !m.tags.length && !m.ui.q.trim())
    return (
      <div className="empty">
        <p>{t('list.saleNone')}</p>
        <a className="btn btn--line" href={CALENDAR_HREF}>
          {t('cal.crumb')}
        </a>
      </div>
    );
  return (
    <div className="empty">
      <p>{t('list.empty')}</p>
      <button type="button" className="btn btn--line" onClick={m.clearAll}>
        {t('list.clear')}
      </button>
    </div>
  );
}

/** The sort and filter dialogs: bottom sheets on a phone, a side panel on a computer. */
export function ListSheets({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const n = m.ended ? m.shown.length : m.open.length;
  return (
    <>
      {m.sheet === 'sort' && (
        <Sheet id="sort" title={t('sort.title')} onClose={() => m.setSheet(null)}>
          <div className="radios" role="group" aria-labelledby="sort-t">
            {SORTS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={m.ui.sort === s}
                className="radio"
                onClick={() => {
                  m.setSort(s);
                  m.setSheet(null);
                }}
              >
                {t(`sort.${s}`)}
                <span className="radio__dot" aria-hidden="true" />
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {m.sheet === 'filters' && (
        <Sheet
          id="filters"
          kind="drawer"
          title={t('f.title')}
          onClose={() => m.setSheet(null)}
          footer={
            <>
              <button type="button" className="btn btn--line" onClick={() => m.setFilters(NO_FILTERS)}>
                {t('f.reset')}
              </button>
              <button type="button" className="btn btn--pri" onClick={() => m.setSheet(null)}>
                {n === 1 ? t('f.show1') : t('f.show', { n: f.num(n) })}
              </button>
            </>
          }
        >
          <FilterPanel idp="fp-m" filters={m.ui.filters} q={m.ui.q} setFilters={m.setFilters} counts={m.counts} houses={!m.sale} />
        </Sheet>
      )}
    </>
  );
}

// ---------------------------------------------------------------- the filter panel

/** Every filter, each choice with the cars it keeps (those that count, ListModel). `houses`: false within a sale, whose house is the page's. */
export function FilterPanel({
  idp,
  filters,
  q,
  setFilters,
  counts,
  houses = true,
}: {
  idp: string;
  filters: Filters;
  q: string;
  setFilters(f: Filters): void;
  counts(c: Car): boolean;
  houses?: boolean;
}) {
  const { t, f } = useApp();
  const [allMakes, setAllMakes] = useState(false);

  const cars = CARS.filter(counts);
  const houseCounts = countBy(cars.filter((c) => matches(c, filters, q, 'houses')), (c) => c.house);
  const cityCounts = countBy(cars.filter((c) => c.city !== null && matches(c, filters, q, 'cities')), (c) => c.city as City);
  const bandCounts = countBy(cars.filter((c) => matches(c, filters, q, 'bands')), (c) => c.band);
  const makeCounts = countBy(cars.filter((c) => matches(c, filters, q, 'makes')), (c) => c.make);
  const specCounts = countBy(cars.filter((c) => matches(c, filters, q, 'specs')), (c) => specGroup(c.specs));
  const wide = { ...filters, kmUnknown: true };
  const noKm = filters.kmMax == null ? 0 : cars.filter((c) => c.km === null && matches(c, wide, q)).length;
  const makes = ALL_MAKES.slice().sort((a, b) => (makeCounts[b] ?? 0) - (makeCounts[a] ?? 0) || a.localeCompare(b));
  const visibleMakes = allMakes ? makes : makes.filter((m, i) => i < 8 || filters.makes.includes(m));

  return (
    <div className="fp">
      {houses && (
        <section className="fg" aria-labelledby={`${idp}-house`}>
          <h3 className="lbl" id={`${idp}-house`}>
            {t('h.label')}
          </h3>
          <div className="chips">
            {HOUSES.map((h) => (
              <button
                key={h}
                type="button"
                className="chip chip--house"
                aria-pressed={filters.houses.includes(h)}
                onClick={() => setFilters({ ...filters, houses: toggled(filters.houses, h) })}
              >
                <HouseMark house={h} said={false} />
                {houseShort(h, t)}
                <small className="num">{houseCounts[h] ?? 0}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="fg" aria-labelledby={`${idp}-place`}>
        <h3 className="lbl" id={`${idp}-place`}>
          {t('f.place')}
        </h3>
        <div className="chips">
          {PLACES.map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={filters.cities.includes(c)}
              onClick={() => setFilters({ ...filters, cities: toggled(filters.cities, c) })}
            >
              <Icon name="pin" size={14} />
              {t(`city.${c}`)}
              <small className="num">{cityCounts[c] ?? 0}</small>
            </button>
          ))}
        </div>
        <p className="fg__note">{t('f.placeNote')}</p>
      </section>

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
              {bandShortCount(b, t)}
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
        {noKm > 0 && (
          <ul className="checks">
            <li>
              <label>
                <input type="checkbox" checked={filters.kmUnknown} onChange={() => setFilters({ ...filters, kmUnknown: !filters.kmUnknown })} />
                <span>{t('f.kmUnknown')}</span>
                <span className="cnt num">{f.num(noKm)}</span>
              </label>
            </li>
          </ul>
        )}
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
          show={(v) => t('f.budgetUpTo', { aed: f.aed(v) })}
          onChange={(v) => setFilters({ ...filters, budgetMax: v })}
        />
        <p className="fg__note">{t('f.budgetNote')}</p>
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

export function Select({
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

// ---------------------------------------------------------------- one car

/**
 * One car, the same in every list: its photo, its name, its price and the time left, then the verdict with the max bid.
 * `house`: its house's marker, left out within a sale, whose house the page names. `acts`: more buttons before the star
 * (the watchlist's alert bell), shown on a phone too; `below`: a line under the row.
 */
export function CarRow({ car, house = true, acts, below }: { car: Car; house?: boolean; acts?: ReactNode; below?: ReactNode }) {
  const { t, watched, toggleWatch } = useApp();
  const on = watched.has(car.id);
  // A car of a live sale: its place in the run order, when known.
  const run = car.hall?.run ?? null;
  return (
    <li className={cx('row', below != null && 'has-below')}>
      <div className="row__img">
        <CarPhoto car={car} />
      </div>
      <div className="row__main">
        <h3 className="row__name">
          {house && <HouseMark house={car.house} />}
          <a className="row__link" href={lotHref(car.id)}>
            {car.name}
          </a>
        </h3>
        <p className="row__meta num">
          <CarMeta car={car} />
        </p>
        <p className="row__live num m-only">
          <PriceAmount car={car} />
          <CarTime car={car} />
          {run !== null && <span className="row__run">{t('h.run', { n: run })}</span>}
        </p>
      </div>
      <div className="row__bid d-only num">
        <PriceAmount car={car} />
        <small>{priceLabel(car, t)}</small>
      </div>
      <div className="row__time d-only">
        <CarTime car={car} />
        <small>{run !== null ? t('h.run', { n: run }) : t(car.hall ? saleLabel(car.house) : car.tender ? 't.closesLbl' : 'car.endsIn')}</small>
      </div>
      <VerdictTag car={car} className="row__vt" />
      <div className={cx('row__acts', !acts && 'd-only')}>
        {acts}
        <button
          type="button"
          className={cx('row__watch', on && 'is-on')}
          aria-pressed={on}
          aria-label={t(on ? 'watch.off' : 'watch.on', { name: car.name })}
          onClick={() => toggleWatch(car.id)}
        >
          <Icon name="star" filled={on} size={18} />
        </button>
      </div>
      {below != null && <div className="row__below">{below}</div>}
    </li>
  );
}

/** What a car's price is: the current bid online, the last one once closed, the starting price (or the online pre-bid) in the
 *  hall. */
export const priceLabel = (car: Car, t: T) =>
  t(car.hall || car.tender ? priceKey(car) : car.fixed ? 'pl.fixed' : isOpen(car, Date.now()) ? 'car.currentBid' : 't.last');

/** A car's price: its current bid, or a dash for a car with no price yet (a live sale's car, an Al Wataneya vehicle with no bid). */
export function PriceAmount({ car, as, loose }: { car: Car; as?: 'b' | 'span'; loose?: boolean }) {
  if ((car.hall || car.tender) && !car.bid) {
    const As = as ?? 'b';
    return <As className="muted">—</As>;
  }
  return <BidAmount car={car} as={as} loose={loose} />;
}

/** Year · mileage · specs, leaving out what the site does not give. */
export function CarMeta({ car }: { car: Pick<Car, 'year' | 'km' | 'specs'> }) {
  const { t, f } = useApp();
  const parts = [
    car.year !== null && <span key="y">{car.year}</span>,
    <span key="k">{car.km !== null ? f.km(car.km) : t('car.kmNA')}</span>,
    car.specs !== 'NA' && <SpecsTag key="s" specs={car.specs} />,
  ].filter(Boolean);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <>
              {' '}
              <span aria-hidden="true">·</span>{' '}
            </>
          )}
          {p}
        </Fragment>
      ))}
    </>
  );
}
