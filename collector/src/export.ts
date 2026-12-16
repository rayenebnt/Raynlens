// npm run export: writes the open lots to data/lots.json and data/lots.csv, for a look or for another tool.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config } from './config.ts';
import type { LotDetail } from './normalize.ts';
import { adminFee, photoAt } from './normalize.ts';
import { openStore } from './store.ts';

const store = openStore(config.dbPath);
const lots = store.lots('open');
const dir = dirname(config.dbPath);

/** Dubai local time, "2026-12-22 18:00". */
const dubai = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 4 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') : '');

const out = lots.map((l) => {
  const d = l.detail ? (JSON.parse(l.detail) as LotDetail) : null;
  return {
    id: l.id,
    url: l.url,
    title: l.title,
    make: l.make,
    model: l.model,
    trim: l.trim,
    year: l.year,
    odometerKm: l.odometer_km,
    specs: l.specs,
    flags: JSON.parse(l.flags) as string[],
    origin: d?.origin ?? null,
    bodyType: d?.bodyType ?? null,
    transmission: d?.transmission ?? null,
    exteriorColor: d?.exteriorColor ?? null,
    keys: d?.keys ?? null,
    notes: d?.notes ?? [],
    defects: d?.defects ?? [],
    features: d?.options ?? [],
    otherHighlights: d?.otherHighlights ?? {},
    otherSpecs: d?.otherSpecs ?? {},
    price: l.price,
    bids: l.bids,
    minIncrement: l.min_increment,
    endsAt: l.ends_at,
    endsDubai: dubai(l.ends_at),
    adminFeeAtCurrentPrice: d && l.price !== null ? adminFee(l.price, d.fees.admin) : null,
    vat: d?.vat ?? null,
    depositPercent: d?.depositPercent ?? null,
    yard: d?.yard?.name ?? null,
    photos: d?.photos.length ?? 0,
    image: l.image ? photoAt(l.image, 800, 600) : null,
    inspectionReport: d?.inspectionReport ?? null,
    detailsReadAt: l.detail_at,
  };
});

writeFileSync(join(dir, 'lots.json'), JSON.stringify(out, null, 1));

const cols = [
  'id', 'title', 'make', 'model', 'year', 'odometerKm', 'specs', 'flags', 'origin', 'bodyType', 'transmission', 'exteriorColor', 'keys',
  'notes', 'defects', 'features', 'price', 'bids', 'endsDubai', 'adminFeeAtCurrentPrice', 'yard', 'photos', 'url',
] as const;
const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : Array.isArray(v) ? v.join(' | ') : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
writeFileSync(join(dir, 'lots.csv'), [cols.join(','), ...out.map((o) => cols.map((c) => cell(o[c])).join(','))].join('\n') + '\n');

console.log(`${out.length} open lots written to ${join(dir, 'lots.json')} and lots.csv`);
store.close();
