// The cars as the site first asks for them: light. A light lot holds what the lists, the search and the filters need, and
// each car's verdict, costs and points to watch; the rest of what is known of it, its details (lib/car.ts CarDetails: its
// data sheet, its repairs one by one, the cars it is compared with, those sold lately), comes when a page shows them
// (lib/details.ts). The site so opens on an eighth of the data.
//
// On the way, the lots go by columns: every value of a field together, which leaves the names of the fields out and packs
// better; and where few values serve many cars (a house's fees), each one once. The server packs them (server/src/web.ts),
// the page unpacks them. The browser extension reads the lots whole.

import type { House, Repairs, ResaleValue, Snapshot, SnapshotLot } from './lot.ts';

/** What a light lot says of the car's repairs: what they come to. Each one is in its details. */
export interface LightRepairs extends Pick<Repairs, 'basis' | 'cost' | 'ifHard' | 'seen' | 'risks' | 'unread' | 'of' | 'totalled'> {
  /** What the repairs that are not counted come to; absent when there are none. */
  other?: number;
  /** Its report, or its house, names nothing to repair. */
  nothing?: true;
}

/** What a light lot says of its value: not its range, nor the cars it comes from. */
export type LightValue = Omit<ResaleValue, 'low' | 'high' | 'comps' | 'wants'>;

/** What is in the details of a car, and not in its light lot. */
type Detail = 'body' | 'fuel' | 'gearbox' | 'color' | 'doors' | 'seats' | 'origin' | 'features' | 'report' | 'detailsAt' | 'recent' | 'past';

export interface LightLot extends Omit<SnapshotLot, Detail | 'url' | 'resale' | 'repairs'> {
  /** Null at Al Wataneya, whose pages have long addresses that nothing else tells: they come with the details. */
  url: string | null;
  /** Its own page was read: its fees, its VAT and its deposit are its own. */
  detailed: boolean;
  /** It comes with an inspection report. */
  reported: boolean;
  resale: LightValue;
  repairs: LightRepairs | null;
  /** Without a resale value: what cars like it end their auction at, over how many, and whether they are only the closest of
   *  its model (lib/lot.ts UsualPrice). */
  usual?: { price: number | null; count: number; near?: true };
}

/** A lot without its details. */
export function lightOf(l: SnapshotLot): LightLot {
  const { body, fuel, gearbox, color, doors, seats, origin, features, report, detailsAt, recent, past: _, resale, repairs, ...rest } = l;
  const { low, high, comps, wants, ...value } = resale;
  const usual = recent?.usual;
  return {
    ...rest,
    url: l.house === 'aw' ? null : l.url,
    detailed: detailsAt !== null,
    reported: !!report,
    resale: value,
    repairs: repairs && {
      basis: repairs.basis,
      cost: repairs.cost,
      // While its damage is not known, they are those of an average car: not worth a word.
      ...(repairs.other && !repairs.unread ? { other: repairs.other.cost } : {}),
      ...(repairs.ifHard !== undefined ? { ifHard: repairs.ifHard } : {}),
      ...(repairs.seen ? { seen: repairs.seen } : {}),
      risks: repairs.risks,
      ...(repairs.unread ? { unread: repairs.unread } : {}),
      ...(repairs.of !== undefined ? { of: repairs.of } : {}),
      ...(repairs.totalled ? { totalled: repairs.totalled } : {}),
      ...(repairs.lines.length ? {} : { nothing: true as const }),
    },
    ...(usual ? { usual: { price: usual.price, count: usual.count, ...(usual.near?.length ? { near: true as const } : {}) } } : {}),
  };
}

// ---------------------------------------------------------------- on the way

/** The values of a field, one for each lot; or, where few serve many lots, each value once (`t`) and which one each lot has. */
type Column = unknown[] | { t: unknown[]; i: number[] };
/** Light lots by columns: how many, and each field's values. Null: the lot does not have it. */
export interface PackedLots {
  n: number;
  of: Record<string, Column>;
}

/** Whole lots as the server sends them to the site. */
export const packed = (lots: SnapshotLot[]): PackedLots => pack(lots.map(lightOf));

/** The data as the site first reads them from the server: the lots light, and the repair prices left out (the method page asks
 *  for them, lib/details.ts). */
export type LightSnapshot = Omit<Snapshot, 'lots' | 'repairPrices'> & { lots: PackedLots };

/** The fields a light lot may go without. The others always come, null when not known. */
const MAY_LACK = ['house', 'status', 'sale', 'declared', 'tender', 'ref', 'from', 'same', 'fixed', 'again', 'reread', 'pub', 'usual'] as const satisfies (keyof LightLot)[];
type MayLack = { [K in keyof LightLot]-?: undefined extends LightLot[K] ? K : never }[keyof LightLot];
/** A field a lot may go without that is not in that list would come back null instead: the compiler says so here. */
const ALL_NAMED: [MayLack] extends [(typeof MAY_LACK)[number]] ? true : never = true;
const lacks: ReadonlySet<string> = new Set(ALL_NAMED && MAY_LACK);

/** A table is worth it when each value serves four lots or more. */
const TABLE_FROM = 4;

function columnOf(values: unknown[]): Column {
  const at = new Map<string, number>();
  const i = values.map((v) => {
    const text = JSON.stringify(v);
    const known = at.get(text);
    if (known !== undefined) return known;
    at.set(text, at.size);
    return at.size - 1;
  });
  if (at.size * TABLE_FROM > values.length) return values;
  return { t: [...at.keys()].map((text) => JSON.parse(text) as unknown), i };
}

/** The key of a lot across the houses, as lib/car.ts keyOf. */
const keyOf = (l: Pick<LightLot, 'id' | 'house'>) => (!l.house || l.house === 'ea' ? String(l.id) : `${l.house}-${l.id}`);
/** The title most lots have: the year, the make and the model. */
const plainTitle = (l: Pick<LightLot, 'year' | 'make' | 'model'>) => [l.year, l.make, l.model].filter((x) => x !== null).join(' ');
/** The photos the server keeps are named after their lot, one to a file: only the end of the name is told. */
const photoEnds = (l: Pick<LightLot, 'id' | 'house'>) => [`photos/lot/${keyOf(l)}-`, '.jpg'] as const;
/** The lists of the houses some of whose cars have no page of their own to give: the address of a car whose page is not known (Al Qaryah's,
 *  its card was seen in a list), cannot be given (PLC Auction names it by the chassis number), or is gone (Gulf Cars Auction's, with its turn). */
export const LISTS = {
  aq: 'https://alqaryahauction.com/vehicle',
  pl: 'https://plc.auction/auction/from-ae/sale-type-auction',
  gc: 'https://www.gulfcarauction.com/all-vehicle',
} as const satisfies Partial<Record<House, string>>;
/** The address most cars' pages have at their house: with the lot's number, with its title too (Marhaba), by the house's own reference (Gulf
 *  Cars Auction), or its list. */
const PAGES: Partial<Record<House, (l: Pick<LightLot, 'id' | 'title' | 'ref'>) => string>> = {
  ea: (l) => `https://www.emiratesauction.com/auctions/vehicles/${l.id}/4`,
  mh: (l) => `https://marhabaauctions.com/vehicles/${l.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${l.id}`,
  aq: () => LISTS.aq,
  pl: () => LISTS.pl,
  cp: (l) => `https://www.copartmea.com/lot/${l.id}`,
  gc: (l) => `${LISTS.gc}/${l.ref}`,
};
const plainPage = (l: Pick<LightLot, 'id' | 'house' | 'title' | 'ref'>) => PAGES[l.house ?? 'ea']?.(l) ?? null;

/** Light lots as they go: by columns, without what the other fields already tell. */
export function pack(lots: LightLot[]): PackedLots {
  const rows = lots.map((l): Record<string, unknown> => {
    const [start, end] = photoEnds(l);
    const { photo } = l;
    const named = photo && photo.x === 0 && photo.y === 0 && photo.sheet.startsWith(start) && photo.sheet.endsWith(end);
    return {
      ...l,
      title: l.title === plainTitle(l) ? null : l.title,
      url: l.url === plainPage(l) ? null : l.url,
      photo: named ? photo.sheet.slice(start.length, -end.length) : photo,
    };
  });
  const names = new Set(rows.flatMap((r) => Object.keys(r)));
  return { n: rows.length, of: Object.fromEntries([...names].map((k) => [k, columnOf(rows.map((r) => r[k] ?? null))])) };
}

/** The same lots again. A value several lots share is one object, which nobody writes in. */
export function unpack(p: PackedLots): LightLot[] {
  const rows = Array.from({ length: p.n }, (): Record<string, unknown> => ({}));
  for (const [k, column] of Object.entries(p.of)) {
    const optional = lacks.has(k);
    for (let i = 0; i < p.n; i++) {
      const v = Array.isArray(column) ? column[i] : column.t[column.i[i]!];
      if (v !== null || !optional) rows[i]![k] = v;
    }
  }
  return rows.map((r) => {
    const l = r as unknown as LightLot;
    const [start, end] = photoEnds(l);
    if (l.title === null) l.title = plainTitle(l);
    if (l.url === null) l.url = plainPage(l);
    if (typeof l.photo === 'string') l.photo = { sheet: `${start}${l.photo as string}${end}`, x: 0, y: 0 };
    return l;
  });
}
