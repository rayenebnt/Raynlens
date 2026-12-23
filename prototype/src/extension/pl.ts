// PLC Auction as the extension sees it: its address, how the page of a car is named, and which of its cars are in the United
// Arab Emirates, the only ones Raynlens looks at. The Raynlens server does not read this site: as at Al Qaryah (aq.ts), the
// extension reads the facts of the cars on the page its visitor has open (pl-read.ts), and sends them to the server, which
// says what they are worth.
//
// The address of a car often holds its chassis number: it is dropped here, and goes nowhere else.

export const PL_ORIGIN = 'https://plc.auction';
const ORIGINS = [PL_ORIGIN, 'https://www.plc.auction'];
/** The pages the extension works on (manifest.json says the same). */
export const PL_PAGES = ORIGINS.map((o) => `${o}/*`);
/** Where to start on the site: its cars at auction in the Emirates. */
export const PL_CARS = `${PL_ORIGIN}/auction/from-ae/sale-type-auction`;

export const isPlUrl = (url: string | null | undefined): url is string => !!url && ORIGINS.some((o) => url === o || url.startsWith(`${o}/`));

/** Where the site has a car from, by the number its address gives: those in the forties are the Emirates', the others are
 *  other countries (01 the United States, 11 South Korea…). */
export const inUae = (from: number) => from >= 40 && from <= 49;
/** Dealers' cars, sold at a fixed price: no auction (collector/src/plc.ts says the same). */
export const isDealer = (from: number) => from === 42 || from === 43;

/** A car's page, in any language: /auction/lot/<make>-<model>-<year>-<chassis number>-<where from>-<number>, what comes
 *  before the last two not always there. */
const LOT_PATH = /^\/(?:[a-z]{2}\/)?auction\/lot\/(?:([^/]{1,200})-)?(\d{2})-(\d{4,9}|[0-9a-f]{24}|[0-9a-f]{32})\/?$/i;
/** What an address calls the car: its make and model, its year, then a chassis number or the beginning of one. */
const NAME = /^(?:(.+?)-)?((?:19|20)\d\d)(?:-[a-z0-9*]{5,20})?$/i;
/** A word of an address that is a chassis number, or a piece of one: long, with figures. As the server tells them. */
const CHASSIS = /^(?=.*\d.*\d.*\d)[a-z0-9]{7,}$/i;
/** Emirates Auction's own cars (44), which Raynlens reads at that house: PLC Auction bids there for its buyers. */
export const PL_EA = 44;
/** Copart (41) shows the first eleven characters of a chassis number only, those every car of a model, a year and a plant shares. */
const COPART = 41;
const SHARED = 11;

export interface PlPage {
  /** Where the site has the car from, by its own number, and the car's number there: 41 and "12345678". */
  from: number;
  ref: string;
  /** The car as its address writes it: "2020 toyota corolla". Null when it does not. */
  name: string | null;
  /** The address without what follows it (?…, #…); null when it holds a chassis number. */
  url: string | null;
}

/** The car's page an address opens, or null. */
export function plPageOf(url: string | null | undefined): PlPage | null {
  if (!isPlUrl(url)) return null;
  try {
    const u = new URL(url);
    const [, words = '', from, ref] = LOT_PATH.exec(u.pathname) ?? [];
    if (!from || !ref) return null;
    const source = Number(from);
    const [, car, year] = NAME.exec(decodeURIComponent(words)) ?? [];
    const named = words.split('-').some((w) => CHASSIS.test(w) && !(source === COPART && w.length === SHARED));
    return {
      from: source,
      ref: ref.toLowerCase(),
      name: car ? `${year} ${car.replace(/-+/g, ' ').trim()}` : null,
      url: named ? null : PL_ORIGIN + u.pathname.replace(/\/$/, ''),
    };
  } catch {
    return null;
  }
}

/** The car's name at PLC Auction, as the server writes it: "41-12345678". */
export const plRef = (c: Pick<PlPage, 'from' | 'ref'>) => `${String(c.from).padStart(2, '0')}-${c.ref}`;
/** The address of a page without the car's name nor its chassis number, for the extension's own use: the site's other pages
 *  as they are. */
export const plShort = (url: string): string => {
  const page = plPageOf(url);
  return page ? `${PL_ORIGIN}/auction/lot/${plRef(page)}` : url;
};

/** The most cars sent at once (collector/src/plc.ts says the same). */
export const PL_MOST = 150;

/** A car whose key only the server gives (its number at PLC Auction is not a plain one), until it has answered. */
export const PL_WAIT = 'pl-0';
/** The key of a car of PLC Auction: pl-<its number on the Raynlens site> (collector/src/plc.ts plId). Null when its number
 *  there is not a plain one: the server says it. */
export const plKey = (c: Pick<PlPage, 'from' | 'ref'>): string | null => (/^\d{1,9}$/.test(c.ref) ? `pl-${c.from * 1e9 + Number(c.ref)}` : null);
export const isPlKey = (id: string) => /^pl-\d+$/.test(id);
