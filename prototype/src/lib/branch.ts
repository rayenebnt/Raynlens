/** Where a live sale takes place: in the reader's language for a branch Raynlens knows, else as the house writes it. */
export function branchText(branch: string | null, t: (key: 'h.sajaa' | 'h.ind2') => string): string | null {
  if (!branch) return null;
  if (/saj+a'?a/i.test(branch)) return t('h.sajaa');
  // Al Qaryah's other yard, in Industrial Area 2: "ACA - Ind 2".
  if (/\bind(?:ustrial)?\b(?:\s*area)?\s*(?:no\.?\s*)?2\b/i.test(branch)) return t('h.ind2');
  return branch.replace(/\s+branch$/i, '');
}
