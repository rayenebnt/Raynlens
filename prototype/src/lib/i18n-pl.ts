// Text of PLC Auction: a company that bids online for its buyers at the auctions of other houses. The house that sells each
// car, its commission, its terms, its cars sold at a fixed price, and the extension on its site. The English, which
// i18n-en.ts gathers.

export const EN_PL = {
  // the house, its marker and its cars
  'h.pl': 'PLC Auction',
  'h.plShort': 'PLC Auction',
  'sale.kickerPl': 'PLC Auction · Online',
  'sale.metaPl': 'PLC Auction · online, each car closing at its own time · it bids for you at the house that sells the car · cars in the UAE only',
  'data.pl': "PLC Auction's cars: last read {when}.",
  'data.plWait': "PLC Auction's cars are not read yet.",
  // the car page: the house that sells it, what PLC Auction does, and once its auction is over
  'pl.soldBy': 'sold by {house}',
  'pl.rules': 'PLC Auction bids for you at the house that sells the car, up to the maximum you give it.',
  'pl.overNote': 'Its auction ended on {day}, and Raynlens does not know whether the car was awarded.',
  'w.origin.t': 'Origin not given',
  'w.origin.d': '{house} does not say where the car comes from. Imported, it would be worth {less|zero:about as much at this age|other:about # less}.',
  'w.origin.none': '{house} does not say where the car comes from. Imported, it would be worth less.',
  // what it costs
  'fee.agent': "PLC Auction's commission",
  'fee.agentHint': '500 US dollars a car, whatever its price',
  'cx.agent': 'PLC commission',
  'fee.sellerFee': "Selling house's fee",
  'fee.sellerFeeNA': 'Amount not published by PLC Auction: not counted',
  'pl.deposit': "PLC Auction asks for a deposit before it bids: its amount is on the car's page.",
  'pl.pay': 'Pay in full within {d} working days of its invoice.',
  // the beginner's guide
  'gd.account.pl': 'An identity document, then a deposit: its amount depends on the car, and shows before you confirm.',
  'gd.check.pl': 'PLC Auction is an intermediary: another house sells the car, such as Copart or Emirates Auction. Its page declares the damage, without an inspection report.',
  'gd.bid.pl': 'Online: you give PLC Auction your maximum, and it bids for you up to it.',
  'gd.pay.pl': "Within {d} working days of its invoice. Its commission: {fee} a car (500 US dollars), plus the selling house's fee (amount not published).",
  'gd.collect.pl': 'PLC Auction mostly ships cars abroad: before you bid, ask it where and when you can collect yours in the UAE.',
  // the cars won
  'by.at.pl': "PLC Auction's invoice received on",
  'by.atD.pl': 'You have {d} working days to pay from the invoice.',
  'by.rule.pay.pl': 'Within {d} working days of the invoice.',
  'by.rule.collect.pl': 'On the day set with PLC Auction.',
  // the extension on its site: its prices are in US dollars; some of its cars are sold at a fixed price, without an auction
  'pl.usd': '\u2248\u00a0{usd}\u00a0USD',
  'pl.noEnd': "its page on PLC Auction says when it ends",
  'pl.fixed': 'Fixed price',
  'pl.noBids': 'no auction: this price is to take or to leave',
  'pl.sold': 'already sold, according to its page',
  'pl.sale': 'Fees and VAT',
  'pl.max': 'Max price',
  'pl.maxFc': 'Forecast max price',
  'pl.at': 'if you buy it at this price',
  'pl.atMax': 'if you buy it at your max price',
  'pl.costsAt': 'At the price of {aed}',
  'pl.plus': '+ its price',
  'pl.noPrice': 'Price not read',
  'pl.adv': "Its price could not be read here: see it on the car's page. Pay at most {max}: that keeps a 10% margin after all costs.",
  'pl.say.good': 'A good price: {aed} under your max price.',
  'pl.say.thin': 'Thin margin: only {aed} under your max price.',
  'pl.say.atMax': 'The price is right at your max price: pay no more.',
  'pl.say.over': 'The price is {aed} above your max price: the margin falls under 10%. Better to let this one go.',
  'pl.say.unsure': 'The margin looks good, but the value is approximate: pay well under the max price.',
  'pl.say.ended': 'Already sold: this verdict was given at its price.',
  'pl.usOver': 'The price is {aed} above what this car usually goes for at auction. Better to let this one go.',
  'pl.sameAs': 'Sold by {house}: its page on Raynlens',
  'pl.go': 'Open PLC Auction',
  'pl.open': 'Open the list of cars in the UAE, or one of them, on {house}: its figures show here.',
  'pl.abroad': 'This car is not in the UAE: Raynlens only analyses cars in the Emirates.',
} as const;

export type PlKey = keyof typeof EN_PL;
