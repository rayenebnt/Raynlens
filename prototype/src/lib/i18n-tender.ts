// Text of Al Wataneya Auctions: online sales whose vehicles close together, each one's page showing its highest bid; with
// no bid yet, the highest bid to make in place of a score; its terms (fee, deposit by band of price, payment) and its
// reports. The English, which i18n-en.ts gathers.

export const EN_T = {
  // the house, its marker and its sales
  'h.aw': 'Al Wataneya Auctions',
  'h.awShort': 'Al Wataneya',
  'sale.nameAw': 'Online car sale',
  'sale.kickerAw': 'Al Wataneya · Online',
  'sale.metaAw': "Al Wataneya Auctions · online, the highest bid shown on each vehicle's page, the vehicles closing together · yards in Sharjah, Abu Dhabi, Al Ain and Dubai",
  't.closesOn': 'closes {day}, {time}',
  't.gov': 'Government vehicle',
  // in the lists: the highest bid, or none yet with the max bid
  't.high': 'Highest bid',
  't.last': 'Last bid',
  't.noBid': 'No bid yet',
  't.closedShort': 'Closed',
  'band.noBid': 'No bid yet',
  'bandShort.noBid': 'No bid',
  'band.unread': 'Bid not read',
  'bandShort.unread': 'Not read',
  't.noKnown': 'No known bid',
  't.pkNoKnown': 'No known bid: the max bid for each car, the surest values first.',
  'nv.no_bid': 'No bid yet: there is no price to rate. Raynlens gives the highest bid to make.',
  't.pkNoBid': 'No bid yet: the max bid for each car, the surest values first.',
  't.calNoBid': '{n|one:# car worth a bid|other:# cars worth a bid}',
  // the head of its cars' list, of Marhaba's and of Al Qaryah's: how fresh they are
  'data.aw': "Al Wataneya's bids are read again every hour, then every 5 to 10 minutes near the close; last read {when}.",
  'data.awWait': "Al Wataneya's bids are read again every hour, then every 5 to 10 minutes near the close.",
  'data.mh': "Marhaba's cars are read again every half hour.",
  'data.aq': "Al Qaryah's cars: last read {when}.",
  'data.aqWait': "Al Qaryah's cars are not read yet.",
  // the car page: its highest bid, then after the close
  't.at': 'at {time}',
  't.on': 'on {day} at {time}',
  't.bidRead': 'read {when}, it may have risen since',
  't.bidReadOver': 'read {when}, it may have risen before the close',
  't.bidReadAfter': 'read {when}, after the close',
  't.bidNotRead': 'not read yet: see it on the vehicle\u2019s page',
  't.bidNeverRead': 'not read before the close',
  't.noBidRead': 'checked {when}',
  't.noBidBig': 'None yet',
  't.noBidSeen': 'None seen',
  't.noBidNone': 'None',
  't.nBids': '{n|one:# bid|other:# bids}',
  't.opensLbl': 'Bids open',
  't.closesLbl': 'Closes in',
  't.overLbl': 'Sale',
  't.over': 'Over',
  't.closedOn': 'Closed {day} at {time}, UAE time',
  't.review': 'Bids closed: awaiting approval',
  't.reviewNote':
    'Bids closed on {day}. Al Wataneya approves the highest bid, usually within {min} to {max} working days, then tells the winner. It publishes no result.',
  't.none': 'Closed without a bid',
  't.noneNote': 'No one bid on it before it closed on {day}.',
  't.left': 'No longer listed by Al Wataneya',
  't.leftNote': "It left Al Wataneya's lists on {day}: sold or withdrawn, Al Wataneya does not say which.",
  't.keptNote': 'Raynlens keeps it here and in your watchlist for 30 days after the close.',
  // the verdict with no bid yet: the highest bid to make
  't.vTitle': 'Your max bid',
  't.adv': 'No bid yet. Bid at most {max}: that keeps a 10% margin after all costs.',
  't.advUnread': 'Bid not read yet: see it on the vehicle\u2019s page. Bid at most {max}: that keeps a 10% margin after all costs.',
  't.advNone': 'Even at a very low bid, the costs leave no margin. We would let this one go.',
  't.advOver': 'Bids closed: this verdict held until the close.',
  // what it costs, at the max bid
  't.costsAtMax': 'At your max bid of {aed}.',
  't.adminHint': "Al Wataneya's fee on the vehicle's page, plus 5% VAT",
  't.depositHow': "Al Wataneya's deposit depends on the bid: {tiers}. For your max bid: {aed}.",
  't.tierUpTo': '{dep} up to {upTo}',
  't.tierAbove': '{dep} above',
  't.pay': 'Pay in full within 48 hours of the award. Late, Al Wataneya charges {late} a day.',
  // the facts
  't.govLbl': 'Previous use',
  't.govYes': 'Government vehicle',
  't.reportNone': 'No inspection report published by Al Wataneya for this vehicle: the repairs counted are those of inspected cars like it.',
  't.reportSrc': "From the vehicle's page on Al Wataneya.",
  't.notRead': "The vehicle's page is not read yet: the fee counted is a light vehicle's (750 AED).",
  // the extension, elsewhere
  't.offGoAw': 'Open Al Wataneya Auctions',
} as const;

export type TKey = keyof typeof EN_T;
