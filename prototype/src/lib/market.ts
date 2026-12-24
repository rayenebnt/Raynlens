// The page of a model on dubizzle and YallaMotor: their used cars of that model, for the reader to open in one click from the
// side panel. The extension then reads the ads of the page (extension/ads-page.ts), and the auctions' cars of that model get
// their price from them.
//
// Both sites name a model in their addresses as it is written, in small letters with dashes ("land-cruiser"). They differ for
// the cars named after their engine: dubizzle groups them by series ("is-series", "c-class"), YallaMotor does so for BMW,
// Mercedes and the Lexus IS, but gives a page of their own to some bodies ("4-series-coupe") and to the AMG 63. A name one of
// them does not have leads to its « 404 » page.

import { makeModel } from './makes.ts';

export interface MarketPages {
  dubizzle: string;
  yallamotor: string;
}

/** What a model is called on both, or [dubizzle, YallaMotor]. */
type Name = string | [string, string];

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

const RAV4: Name = ['rav-4', 'rav4'];
const PRADO: Name = ['prado', 'land-cruiser-prado'];
const STI: Name = ['wrx', 'impreza-wrx-sti'];

/** What a model is called in the addresses of both sites, by make and model: under another name, or the one an auction house
 *  misspells or cuts short. */
const NAMED: Record<string, Name> = {
  'toyota/rav4': RAV4,
  'toyota/rav-4': RAV4,
  'toyota/prado': PRADO,
  'toyota/land-cruiser-prado': PRADO,
  'toyota/land-cruiser-pickup': ['land-cruiser-70-series', 'land-cruiser-pickup'],
  'toyota/4-runner': '4runner',
  'toyota/gr86': '86',
  'toyota/gt86': '86',
  'ford/f150': 'f-150',
  'infiniti/fx35': ['fx45fx35', 'fx-35'],
  'infiniti/fx45': ['fx45fx35', 'fx-45'],
  'infiniti/fx50': ['fx50', 'fx-50'],
  'kia/sedona': 'carnival',
  'kia/grand-carnival': 'carnival',
  'kia/k7': 'cadenza',
  'nissan/navara-pickup': 'navara',
  'nissan/xtrail': 'x-trail',
  'honda/crv': 'cr-v',
  'honda/hrv': 'hr-v',
  'mitsubishi/pickup': 'l200',
  'mitsubishi/pick-up': 'l200',
  'chevrolet/cruize': 'cruze',
  'chrysler/300': ['300', '300c'],
  'chrysler/300c': ['300', '300c'],
  'chrysler/pacifica-touring-l': 'pacifica',
  'jaguar/xjl': 'xj',
  'jaguar/xjl-portfolio': 'xj',
  'jeep/wrangler-unlimited': ['wrangler', 'wrangler-unlimited'],
  'lincoln/town': 'town-car',
  'mg/1': 'one',
  'mg/6': ['6', '-6'],
  'peugeot/307': ['307', '-307'],
  'subaru/wrx-sti': STI,
  'subaru/impreza-wrx-sti': STI,
};

/** The makes whose addresses stop at the first word of a model: a 911 Turbo S is a 911, an A8 L an A8. */
const FIRST_WORD = new Set(['porsche', 'audi', 'volvo']);

/** The BMW that YallaMotor files by body; the others by series alone. */
const BMW_BODY: Record<string, string> = { '2': 'coupe', '4': 'coupe', '6': 'sedan', '8': 'coupe' };

/** The Lexus that only come as hybrids, whether the auction house says it ("RX 450H") or not; so does the ES 300 since 2012. */
const HYBRID = /^(?:RX4[05]0|LS600|GS450|UX250)$/;

/** The makes that name a car after its engine or its version, where the sites stop at its series; `year`: the last asked. */
function seriesOf(make: string, model: string, year: number): Name | null {
  const name = model.toUpperCase().replace(/\bAMG\b/g, ' ').trim();
  if (make === 'mercedes-benz') {
    // "EQE 350".
    const electric = /^EQ[A-CES]\b/.exec(name)?.[0].toLowerCase();
    if (electric) return electric;
    // "C 300", "C200", "E-CLASS", "GLE". An ML is an M-Class; a G is one, whatever follows ("G63").
    const [, of, engine] = /^(A|B|C|E|G|S|V|R|ML|M|CL|CLA|CLC|CLK|CLS|GL|GLA|GLB|GLC|GLE|GLK|GLS|SL|SLC|SLK)(?:[\s-]?(\d+)|(?=[\s-]CLASS|$))/.exec(name) ?? [];
    if (!of) return null;
    const all = `${of === 'ML' ? 'm' : of.toLowerCase()}-class`;
    return [all, engine === '63' && /^(?:C|E|G|S|GLE)$/.test(of) ? `${of.toLowerCase()}-63-amg` : /^GL[ABS]$/.test(of) ? of.toLowerCase() : all];
  }
  if (make === 'bmw') {
    // "320I", "3 Series", "750LI", "M340I"; "X5 M", "X7 XDRIVE40I"; an M3 or an M5 is a car of its own.
    const n = /^M?([1-8])(?:\d{2}(?!\d)|[\s-]SERIES)/.exec(name)?.[1];
    if (n) return [`${n}-series`, BMW_BODY[n] ? `${n}-series-${BMW_BODY[n]}` : `${n}-series`];
    const own = /^(?:[XZI]\d|M\d)(?!\d)/.exec(name)?.[0].toLowerCase() ?? null;
    return own === 'm6' ? [own, 'm6-coupe'] : own;
  }
  if (make === 'lexus') {
    const [, of, engine, hybrid] = /^(CT|ES|GS|GX|IS|LC|LS|LX|NX|RC|RX|TX|UX)[\s-]?(?:(\d{3})(?!\d)[\s-]?(H\b)?)?(?!\d)/.exec(name) ?? [];
    if (!of) return null;
    if (of === 'TX') return 'tx';
    const all = `${of.toLowerCase()}-series`;
    // A hybrid has no page of its own on YallaMotor, but the CT, which is one.
    const own = engine && !hybrid && !HYBRID.test(of + engine) && !(of + engine === 'ES300' && year > 2010);
    return [all, of === 'CT' ? 'ct-200h' : own && of !== 'IS' ? `${of.toLowerCase()}-${engine}` : all];
  }
  if (make === 'infiniti') {
    // "QX-80"; the G25, G35 and G37 share a page on dubizzle.
    const [, of, n] = /^(G|Q|QX)[\s-]?(\d{2})(?!\d)/.exec(name) ?? [];
    return !of ? null : of === 'G' ? ['gseries', n === '25' ? 'g25-sedan' : `g${n}`] : `${of.toLowerCase()}${n}`;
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
  const name = seriesOf(mk, car.model, to) ?? NAMED[`${mk}/${own}`] ?? (FIRST_WORD.has(mk) ? own.split('-')[0]! : own);
  const [dz, ym] = typeof name === 'string' ? [name, name] : name;
  return {
    dubizzle: `https://uae.dubizzle.com/motors/used-cars/${mk}/${dz}/${from === to ? `s/year/${from}/` : ''}`,
    yallamotor: `https://uae.yallamotor.com/used-cars/${mk}/${ym}/yr_${from}_${to}`,
  };
}
