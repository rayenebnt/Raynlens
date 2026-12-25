import { useState } from 'react';
import { CARS, hallOver, isOpen, type Car } from '../../lib/data';
import { rankOf, useHalls } from '../../lib/halls';
import { dayIdOf } from '../../lib/sales';
import { cx, useApp } from '../../lib/app';
import { useEvery } from '../../lib/time';
import { Icon } from '../../components/bits';
import { Locked } from '../../components/lock';
import { CarRow, type ListModel } from './model';

// A sale's cars in the order the sale takes them, the next one first, each with its verdict; what is over comes last,
// folded. Emirates Auction closes its lots one by one, each at its own time, which it gives an hour before the sale: until
// then every lot shows the sale's time, and their order is not known. Marhaba calls its cars in the hall in its run order,
// which it publishes as a list before the sale (its sale page gives the first places sooner); a day can hold several of
// its sales, each in its own order. While its hall is followed (lib/halls.ts), the list starts at the car on the block, then
// those the hall takes next, in its own order; a car whose turn is over leaves for the folded ones at once. Al Wataneya's
// offers close in batches, a quarter of an hour apart. The cars whose place is not known yet come after the others, by
// name, under a line that says so. A sale that is over shows its cars at once, not folded.

const HOUR = 3_600_000;
/** Rows shown at first (each of a day's several Marhaba sales: fewer), then added at a time. */
const FIRST = 20;
const FIRST_EACH = 10;
const MORE = 30;
/** Emirates Auction lots sharing a closing time with this many lots or more show the sale's time, not their own. */
const SHARED = 3;
const LAST = Number.MAX_SAFE_INTEGER;

const byName = (a: Car, b: Car) =>
  a.name.localeCompare(b.name, 'en', { numeric: true }) || a.id.localeCompare(b.id, 'en', { numeric: true });

/** A car's place from the one on the block, while its hall is followed. */
const placeIn = (c: Car) => Math.min(LAST, rankOf(c));

/** The order of a sale: at Marhaba, each of the day's sales from its start, then the hall's order from the car on the block
 *  while it is followed, and the run order; else when each closes. */
export const inSaleOrder = (a: Car, b: Car) =>
  a.hall && b.hall
    ? a.hall.at - b.hall.at || a.hall.id - b.hall.id || placeIn(a) - placeIn(b) || (a.hall.run ?? LAST) - (b.hall.run ?? LAST) || byName(a, b)
    : a.endsAt - b.endsAt || byName(a, b);

interface Part {
  key: string;
  /** A day of several Marhaba sales: which one, and when it starts. */
  title: string | null;
  /** The cars whose place is known, in the order of the sale; then the others, by name, under `note`. */
  placed: Car[];
  later: Car[];
  note: string;
}

export function SaleOrder({ m }: { m: ListModel }) {
  const { t, f } = useApp();
  const now = useEvery(15_000);
  const halls = useHalls();
  const day = m.sale?.day ?? '';
  const open = m.open;
  const over = m.over.sort(inSaleOrder);

  // Emirates Auction: how many open lots of the day close at each time, over the whole sale (the filters aside).
  const atTime = new Map<number, number>();
  for (const c of CARS)
    if (c.house === 'ea' && dayIdOf(c.endsAt) === day && isOpen(c, now)) atTime.set(c.endsAt, (atTime.get(c.endsAt) ?? 0) + 1);
  const placedEa = (c: Car) => (atTime.get(c.endsAt) ?? 0) < SHARED;

  // One part per Marhaba sale; one for the online lots or the offers.
  const groups = new Map<string, Car[]>();
  for (const c of open) {
    const key = c.hall ? `s${c.hall.id}` : 'all';
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const sessions = [...groups.keys()].filter((k) => k !== 'all').length;
  const parts: Part[] = [...groups.entries()]
    .map(([key, cars]): Part => {
      const hall = cars[0]?.hall ?? null;
      const known = (c: Car) => (c.hall ? c.hall.run !== null || rankOf(c, halls) < LAST : c.tender ? true : placedEa(c));
      const placed = cars.filter(known).sort(inSaleOrder);
      const later = cars.filter((c) => !known(c)).sort(byName);
      // Emirates Auction, before it gives each lot its time: none placed, and when they will be.
      const firstEnd = Math.min(...later.map((c) => c.endsAt));
      const note = !hall && !placed.length && later.length ? t('so.eaLater', { time: f.time(firstEnd - HOUR) }) : t('so.later');
      return { key, title: hall && sessions > 1 ? t('so.session', { id: hall.id, time: f.time(hall.at) }) : null, placed, later, note };
    })
    .sort((a, b) => inSaleOrder((a.placed[0] ?? a.later[0])!, (b.placed[0] ?? b.later[0])!));

  return (
    <section className="pk" aria-labelledby="pk-order">
      <header className="pk__head">
        <h2 className="pk__t" id="pk-order">
          {t('so.title')}
        </h2>
      </header>
      {!open.length && !m.ended && <p className="pk__none">{t('list.openNone')}</p>}
      {parts.map((p) => (
        <OrderPart key={p.key} part={p} first={parts.length > 1 ? FIRST_EACH : FIRST} />
      ))}
      {m.ended ? (
        <OrderPart part={{ key: 'over', title: null, placed: over, later: [], note: '' }} first={FIRST} />
      ) : (
        over.length > 0 && <Over cars={over} title={over.every((c) => c.hall && now < hallOver(c.hall)) ? t('so.passed') : t('so.over')} />
      )}
    </section>
  );
}

/** One sale's cars in its order, a page of rows at a time. */
function OrderPart({ part, first }: { part: Part; first: number }) {
  const { t } = useApp();
  const [shown, setShown] = useState(first);
  const all = part.placed.length + part.later.length;
  const placed = part.placed.slice(0, shown);
  const later = part.later.slice(0, Math.max(0, shown - part.placed.length));
  const left = all - placed.length - later.length;
  const id = `ord-${part.key}`;
  return (
    <section className="ord" aria-labelledby={part.title ? id : undefined}>
      {part.title && (
        <h3 className="ord__t" id={id}>
          {part.title}
          <span className="sec__n num">{all}</span>
        </h3>
      )}
      {placed.length > 0 && <Rows cars={placed} />}
      {later.length > 0 && (
        <>
          <p className="ord__note">
            <Icon name="clock" size={16} />
            <span>{part.note}</span>
          </p>
          <Rows cars={later} />
        </>
      )}
      {all > first && (
        <button type="button" className="btn btn--text btn--sm more" aria-expanded={!left} onClick={() => setShown(left ? shown + MORE : first)}>
          {left ? t('b.more', { n: Math.min(MORE, left) }) : t('b.less')}
          <Icon name="down" size={16} className={cx(!left && 'up')} />
        </button>
      )}
    </section>
  );
}

/** The cars whose sale or close is over, or whose turn in the hall is: folded, unless `start`. `house`: each with its house's marker. */
export function Over({ cars, title, house = false, start = false }: { cars: Car[]; title: string; house?: boolean; start?: boolean }) {
  const { t, f } = useApp();
  const [open, setOpen] = useState(start);
  const [shown, setShown] = useState(FIRST);
  const rows = cars.slice(0, shown);
  const left = cars.length - rows.length;
  return (
    <section className="grp is-none" aria-labelledby="grp-over-h">
      <h3 className="grp__h" id="grp-over-h">
        <button type="button" className="grp__btn" aria-expanded={open} aria-controls="grp-over" onClick={() => setOpen(!open)}>
          <span className="grp__t">{title}</span>
          <span className="sec__n num">{f.num(cars.length)}</span>
          <Icon name="down" size={18} className={cx('grp__chev', open && 'up')} />
        </button>
      </h3>
      <div id="grp-over" hidden={!open}>
        <Rows cars={rows} house={house} />
        {cars.length > FIRST && (
          <button type="button" className="btn btn--text btn--sm more" aria-expanded={!left} onClick={() => setShown(left ? shown + MORE : FIRST)}>
            {left ? t('b.more', { n: Math.min(MORE, left) }) : t('b.less')}
            <Icon name="down" size={16} className={cx(!left && 'up')} />
          </button>
        )}
      </div>
    </section>
  );
}

/** Rows of a sale's cars: its house is the page's, the rows do not repeat it. */
function Rows({ cars, house = false }: { cars: Car[]; house?: boolean }) {
  return (
    <div className="results">
      <ul className="list">
        {cars.map((c) => (
          <LockedRow key={c.id} car={c} house={house} />
        ))}
      </ul>
    </div>
  );
}

export function LockedRow({ car, house = true }: { car: Car; house?: boolean }) {
  const { canSee } = useApp();
  return (
    <Locked on={!canSee(car.id)}>
      <CarRow car={car} house={house} />
    </Locked>
  );
}
