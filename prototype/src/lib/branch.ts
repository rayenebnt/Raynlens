/** The places Raynlens has its own words for. */
type PlaceKey = 'h.sajaa' | 'h.ind2' | 'h.haraj' | 'h.dic' | 'h.courts';

/** Where a live sale takes place: in the reader's language for a branch Raynlens knows, else as the house writes it, without the street of
 *  an address nor its country. */
export function branchText(branch: string | null, t: (key: PlaceKey) => string): string | null {
  if (!branch) return null;
  if (/saj+a'?a/i.test(branch)) return t('h.sajaa');
  // Industrial Area 2, where Al Qaryah has a yard, "ACA - Ind 2", and Marhaba a hall, "12 Some Road, Industrial Area-2, Sharjah, UAE" or
  // "Main Branch, Ind. Area 2, Sharjah".
  if (/\bind(?:ustrial)?\b\.?(?:\s*area)?[\s-]*(?:no\.?\s*)?2\b/i.test(branch)) return t('h.ind2');
  // Marhaba's hall at the car market of Sharjah.
  if (/\bharaj\b/i.test(branch)) return t('h.haraj');
  // Copart's: "DUBAI INDUSTRIAL CITY - Dubai", and "Bank Repo Court Vehicles", which says whose cars it sells rather than where.
  if (/\bdubai\s+industrial\s+city\b/i.test(branch)) return t('h.dic');
  if (/\b(?:bank|court)\b.*\bvehicles?\b/i.test(branch)) return t('h.courts');
  const parts = branch.split(',').map((p) => p.trim());
  const place = parts.filter((p, i) => p && !(i === 0 && parts.length > 1 && /^\d/.test(p)) && !/^u\.?a\.?e\.?$/i.test(p));
  return (place.length ? place.join(', ') : branch).replace(/\s+branch$/i, '');
}

/** The hall of a sale among those its house has open at the same time, in a few words: its place, without the emirate ("Al Sajaa"); else
 *  the hour of its sale. */
export function hallName(h: { at: number; branch: string | null }, t: (key: PlaceKey | 'hb.saleAt', vars?: { time: string }) => string, time: (ms: number) => string): string {
  const place = branchText(h.branch, t)?.replace(/\s*\([^)]*\)$/, '');
  return place || t('hb.saleAt', { time: time(h.at) });
}
