// Text of Copart in the Emirates: its online live sales, where a car is judged at the best bid placed online before them, the cars
// it sells as a total loss, what it charges its buyers, and the extension on its site. The English, which i18n-en.ts gathers.

export const EN_CP = {
  // the house and its sales
  'h.cp': 'Copart',
  'h.cpShort': 'Copart',
  'sale.kickerCp': 'Copart · Online',
  'sale.metaCp': 'Copart · online, the cars coming up one after another · salvage cars on Mondays, used cars on Tuesdays · cars in the UAE only',
  'h.saleLblOnline': 'Online sale',
  'h.noPrebid': 'Nobody has placed a bid online yet',
  // the verdict of a car of a live sale at the best bid placed online before it, at any house
  'say.goodOnline': 'The online pre-bid leaves a good margin: in the sale, you can go up to {aed} higher.',
  'say.thinOnline': 'Thin margin: in the sale, go no more than {aed} above the online pre-bid.',
  'say.overOnline': 'The online pre-bid is {aed} above your max bid: the margin falls under 10%. Better to let this one go.',
  'say.earlyOnline': 'The online pre-bid is still far from the final price: the bidding at the sale will decide it.',
  'say.endedOnline': 'Sale over: this verdict was given at the online pre-bid.',
  'us.overOnline': 'The online pre-bid is {aed} above what this car usually goes for at auction. Better to let this one go.',
  'w.early.online': 'The bidding goes on at the sale. The verdict is given at the online pre-bid and gets worse as the bids climb: go by the max bid.',
  'w.over.online': 'At the online pre-bid, the margin after costs is under 10%.',
  'win.cp': "If your bid is the highest and reaches the seller's minimum. Under it, the seller decides after the sale.",
  // a car sold as a total loss
  'w.totalled.t': 'Salvage car',
  'w.totalled.d': '{house} sells it as salvage, a total loss: repairing it usually costs more than half of its value. Once repaired, it also sells for less.',
  'w.conf.totalled': 'Salvage car: its repairs, and its price once repaired, are uncertain.',
  'vn.totalled': 'Salvage car: this is the value of a car that never had an accident. Once repaired, it sells for less: the confidence is low.',
  'tc.repHalf': 'Heavily damaged car: Raynlens counts half of its value in repairs.',
  'tc.repLeast': 'Heavily damaged car: at least what its declared damage takes, often more.',
  'rp.half':
    'In the UAE, a car is a total loss when repairing it costs more than half of its value. {house} sells this one as such: Raynlens counts half of its value. Have it examined before you bid.',
  'rp.least':
    'In the UAE, a car is a total loss when repairing it costs more than half of its value. {house} sells this one as such: Raynlens counts what its declared damage takes, the least it needs. Have it examined before you bid.',
  'rp.declared': 'The damage {house} declares',
  // what it costs
  'fee.cpAdmin': "Copart's buyer fees",
  'fee.cpAdminHint': 'Its published rates for fewer than 18 cars a year paid by bank transfer, online bid and VAT included',
  'fee.cpLot': 'Lot retrieval',
  'fee.cpTitle': 'Title fee',
  'fee.cpHint': "Copart's published rate, VAT included",
  'cp.deposit': 'To bid up to {max}, Copart asks for a membership ({fee} a year) and a deposit of {dep}.',
  'cp.pay': 'Pay in full within {d} working days, the day of the sale included. Late: {late} a car.',
  // the cars won
  'by.at.cp': 'Day of the sale',
  'by.atD.cp': 'You have {d} working days to pay, the day of the sale included.',
  'by.rule.pay.cp': 'Within {d} working days, the day of the sale included. Late: {late}.',
  'by.rule.collect.cp': 'Its yard keeps the car for free for {d} days. Then: from {store} a day.',
  // the extension on its site
  'cp.go': 'Open Copart',
  'cp.open': 'Open a sale, then one of its cars, on {house}: its figures show here.',
  'cp.english': "Raynlens reads {house}'s pages in English: show this page in English, without translating it.",
} as const;

export type CpKey = keyof typeof EN_CP;
