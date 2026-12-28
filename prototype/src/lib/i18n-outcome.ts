// Text of what became of a car once its turn in the hall, its lot or its bids are over (lib/outcome.ts): sold, not sold, or
// waiting for its seller; and of the cars like it that went through an auction before (screens/car/past.tsx). The English,
// which i18n-en.ts gathers.

export const EN_OUTCOME = {
  // in place of the verdict's word, in the lists, on the live boards and on the car's page
  'oc.sold': 'Sold',
  'oc.likely': 'Probably sold',
  'oc.waiting': 'Awaiting approval',
  'oc.unlikely': 'Probably not sold',
  'oc.unsold': 'Not sold',
  'oc.unknown': 'Result not known',
  'oc.noBid': 'No bid',
  // over the car that came up, or closed, just before the one on the live board
  'oc.just': 'Just finished',
  // what says so
  'oc.why.light': 'The light was green: the highest bid won it.',
  'oc.why.lightAt': 'The light turned green at {aed}: the highest bid won it.',
  'oc.why.pure': 'Its seller had set no minimum: the highest bid won it.',
  'oc.why.firm': 'This lot needed no approval from its seller: the highest bid won it.',
  'oc.why.left': '{house} has not offered it since {day}, as happens with the cars it sells.',
  'oc.why.away': 'It has not come back for sale: its seller most likely accepted the last bid.',
  'oc.why.seller': 'The seller can still accept the last bid, or refuse it.',
  'oc.why.sellerEa': 'The seller still has to accept the last bid. If they refuse, the car is back on sale within a day or two.',
  'oc.why.approval': 'Al Wataneya still has to approve the highest bid, usually within {min} to {max} working days. It publishes no result.',
  'oc.why.noLight': 'No green light: at Al Qaryah, such a car nearly always comes back in a later sale.',
  'oc.why.noBid': 'Nobody bid on it. It can come back in a later sale.',
  'oc.why.again': 'It has been put back on sale since.',
  'oc.why.kept': '{house} still offered it days after its turn.',
  // the cars like it at auction
  'oc.sim.t': 'Similar cars already auctioned',
  'oc.sim.none': 'Raynlens has not seen a similar car come up at auction yet.',
  'oc.sim.own': 'This very car has already been auctioned',
  'oc.sim.same': 'Identical cars',
  'oc.sim.who': '{name} from {y1} to {y2}, {kms}.',
  'oc.sim.near': 'Same model, another year or mileage',
  'oc.sim.nSold': '{n|one:# sold|other:# sold}',
  'oc.sim.nUnsold': '{n|one:# not sold|other:# not sold}',
  'oc.sim.nOpen': '{n|one:# without a known result|other:# without a known result}',
  'oc.sim.range': 'Sold between {low} and {high}.',
  'oc.sim.at': 'Sold at {aed}.',
  'oc.sim.start': 'started at {aed}',
  'oc.sim.cap': 'Auction results of similar cars',
  'oc.sim.thResult': 'Result',
  'oc.sim.note':
    "The last bid Raynlens saw, without the house's fees. “Probably”: the houses publish no results, Raynlens works it out from what they show.",
} as const;

export type OcKey = keyof typeof EN_OUTCOME;
