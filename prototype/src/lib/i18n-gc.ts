// Text of Gulf Cars Auction: its live sales in its hall in Sharjah and online, whose bids its own bidders alone can see, and what it asks
// of its buyers. The English, which i18n-en.ts gathers.

export const EN_GC = {
  // the house and its sales
  'h.gc': 'Gulf Cars Auction',
  'sale.kickerGc': 'Gulf Cars Auction · In person and online',
  'sale.metaGc': 'Gulf Cars Auction · in person in the hall in Sharjah, and online · on Sundays, Tuesdays and Fridays · the cars come up one by one',
  'data.gc': "Gulf Cars' cars are read again every half hour.",
  'cal.gcUsual': 'Gulf Cars usually sells on Sundays, Tuesdays and Fridays. Its next sale shows here as soon as it is announced.',
  // its hall, followed car after car, without the bids
  'h.noStartOnly': '{house} has set none',
  'hb.bidsThere': 'The bids show on the {house} site, with your account there',
  'hb.beforeNotePast': 'The cars start moving here once the first one has had its turn.',
  'hb.off': 'Did not come up',
  // the extension: the way to its site
  'gc.go': 'Open Gulf Cars Auction',
  'gc.unknown': 'No analysis yet: its sale is not announced, or it is not a car.',
  'gc.listNone': 'None of the cars on this page is in an announced sale. Raynlens analyses them as soon as Gulf Cars gives their date.',
  'oc.why.withdrawn': '{house} took it off the sale before its turn.',
  'oc.why.back': '{house} offers it for sale again.',
  'oc.later': 'Result after the sale',
  'oc.laterNote': '{house} does not publish the result. Raynlens works it out about ten minutes after the sale ends.',
  // the points to check
  'w.buyerFee.none': "{house} publishes no buyer's fee: none is counted. Ask before you bid.",
  'w.unread.none': '{house} does not say what damage this car has: its repairs are estimated from its other cars. Look at its photos, or go and see it, before bidding.',
  // what it costs
  'b.payGc': '{house} asks for {pct} of the price as soon as you win (not refundable), and the rest within {days} days. After {store} days, storage costs {aed} a day.',
  'b.depositGc': 'To bid online up to {max}, it asks for a refundable deposit of {dep}.',
  // the cars won
  'by.at.gc': 'Day of the sale',
  'by.atD.gc': 'You have {d} days to pay from the sale, part of it the same day.',
  'by.lateVoid': 'Over {n} days late: the sale can be cancelled',
  'by.rule.pay.gc': '{pct} as soon as you win, the rest within {d} days. Late: {store} a day for {more} days, then the sale can be cancelled.',
  'by.rule.collect.gc': 'Within {d} days of the sale. Then: {store} a day of storage.',
  // the guide
  'gd.account.gc': 'A refundable deposit of {dep} at least, in cash or by local bank transfer, to bid online up to {max}.',
  'gd.check.gc': 'See it before the sale, at its yard in Al Sajaa, Sharjah. Its page declares the damage, without an inspection report.',
  'gd.bid.gc': 'In the hall in Sharjah or online, live, on Sundays, Tuesdays and Fridays. The highest bid wins once it is approved: the light is then green.',
  'gd.pay.gc':
    '{pct} of the price as soon as you win (not refundable), the rest within {d} days. No buyer’s fee published. Late: {store} a day for {more} days, then the sale can be cancelled.',
  'gd.collect.gc': 'Within {d} days of the sale. After that: {store} a day of storage. The papers come once everything is paid.',
} as const;

export type GcKey = keyof typeof EN_GC;
