// The page of a model on dubizzle and YallaMotor: their used cars of that model, for the reader to open in one click from the
// side panel. The extension then reads the ads of the page (extension/ads-page.ts), and the auctions' cars of that model get
// their price from them.
//
// Both sites name a model in their addresses as it is written, in small letters with dashes ("land-cruiser"). They differ for
// the cars named after their engine: dubizzle groups them by series ("is-series", "c-class"), YallaMotor does so for BMW,
// Mercedes and the Lexus IS alone.

import { makeModel } from './makes.ts';

export interface MarketPages {
  dubizzle: string;
  yallamotor: string;
}

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // "L 200", "XC 90" and "350 Z" are one word there.
    .replace(/\b([a-z]{1,2}) (\d+)\b/g, '$1$2')
    .replace(/\b(\d{3}) (z)\b/g, '$1$2')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** What a model is called in the addresses of both sites, by make and model; [dubizzle, YallaMotor] where they differ. */
const NAMED: Record<string, string | [string, string]> = {
  'toyota/rav4': ['rav-4', 'rav4'],
  'toyota/rav-4': ['rav-4', 'rav4'],
  'toyota/prado': ['prado', 'land-cruiser-prado'],
  'toyota/land-cruiser-prado': ['prado', 'land-cruiser-prado'],
  'toyota/land-cruiser-pickup': ['land-cruiser-70-series', 'land-cruiser-pickup'],
  'ford/f150': ['f-series-pickup', 'f-150'],
  'ford/f-150': ['f-series-pickup', 'f-150'],
  'infiniti/fx35': ['fx45fx35', 'fx35'],
  'infiniti/fx45': ['fx45fx35', 'fx45'],
  'kia/sedona': 'carnival',
  'kia/grand-carnival': 'carnival',
  'nissan/navara-pickup': 'navara',
  'honda/crv': 'cr-v',
  'honda/hrv': 'hr-v',
};

/** The makes whose addresses stop at the first word of a model: a 911 Turbo S is a 911, an A8 L an A8. */
const FIRST_WORD = new Set(['porsche', 'audi', 'volvo']);

/** The makes that name a car after its engine or its version, where the sites stop at its series; [dubizzle, YallaMotor]. */
function seriesOf(make: string, model: string): string | [string, string] | null {
  const name = model.toUpperCase().replace(/\bAMG\b/g, ' ').trim();
  if (make === 'mercedes-benz') {
    // "C 300", "C200", "E-CLASS", "GLE". An ML is an M-Class; a G is one, whatever follows ("G63").
    const of = /^(A|B|C|E|G|S|V|R|ML|M|CL|CLA|CLC|CLK|CLS|GL|GLA|GLB|GLC|GLE|GLK|GLS|SL|SLC|SLK)(?=[\s-]?\d|[\s-]CLASS|$)/.exec(name)?.[1];
    return of ? `${of === 'ML' ? 'm' : of.toLowerCase()}-class` : null;
  }
  if (make === 'bmw') {
    // "320I", "3 Series", "750LI", "M340I"; "X5 M", "X7 XDRIVE40I"; an M3 or an M5 is a car of its own.
    const n = /^M?([1-8])(?:\d{2}(?!\d)|[\s-]SERIES)/.exec(name)?.[1];
    return n ? `${n}-series` : (/^(?:[XZI]\d|M\d)(?!\d)/.exec(name)?.[0].toLowerCase() ?? null);
  }
  if (make === 'lexus') {
    const [, of, engine] = /^(CT|ES|GS|GX|IS|LC|LS|LX|NX|RC|RX|UX)[\s-]?(\d{3})?(?!\d)/.exec(name) ?? [];
    if (!of) return null;
    const all = `${of.toLowerCase()}-series`;
    return [all, of === 'IS' || !engine ? all : `${of.toLowerCase()}-${engine}`];
  }
  if (make === 'land-rover') return /^(?:RANGE ROVER(?: (?:SPORT|EVOQUE|VELAR))?|DEFENDER|DISCOVERY(?: SPORT)?)/.exec(name)?.[0].toLowerCase().replace(/ /g, '-') ?? null;
  return null;
}

/**
 * Where to find more cars like one, on each site: its model, built in these years. dubizzle gives one year a page, and no
 * page to a span of them: it is then the model's.
 */
export function marketPages(make: string, model: string, from: number, to: number): MarketPages {
  const car = makeModel(make, model);
  const mk = slug(car.make);
  const own = slug(car.model.replace(/^MG (?=\d)/i, '')).replace(/^cx(\d)/, 'cx-$1');
  const name = seriesOf(mk, car.model) ?? NAMED[`${mk}/${own}`] ?? (FIRST_WORD.has(mk) ? own.split('-')[0]! : own);
  const [dz, ym] = typeof name === 'string' ? [name, name] : name;
  return {
    dubizzle: `https://uae.dubizzle.com/motors/used-cars/${mk}/${dz}/${from === to ? `s/year/${from}/` : ''}`,
    yallamotor: `https://uae.yallamotor.com/used-cars/${mk}/${ym}/yr_${from}_${to}`,
  };
}
