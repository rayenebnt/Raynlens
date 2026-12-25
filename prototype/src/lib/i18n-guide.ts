// Text of the beginner's guide: buying at auction in five steps, with each house's own rule under each step (the figures
// are in guide.ts), and the links that lead to it. The English, which i18n-en.ts gathers.

export const EN_GD = {
  'gd.nav': 'Guide',
  'gd.link': "Beginner's guide",
  'gd.title': 'Buying a car at auction, step by step',
  'gd.lead': 'Five steps, from the deposit to the car in your name, by the rules each house publishes.',
  'gd.house': 'Your auction house',
  'gd.phase.before': 'Before the sale',
  'gd.phase.during': 'During the sale',
  'gd.phase.after': 'After the sale',
  'gd.step': 'Step {n}',
  'gd.at': 'At {house}',
  // 1. account and deposit
  'gd.account.t': 'Open an account and pay the deposit',
  'gd.account.d': 'Signing up is free. The deposit comes back if you buy nothing: it sets how high you can bid.',
  'gd.account.ea': '{share} of the highest bid you plan, at least {min}. For example, {ex} to bid up to {exMax}.',
  'gd.account.mh': 'In the hall: {hall}, for {cars} cars or {hallMax} at most. Online: {online} to bid up to {onlineMax}.',
  'gd.account.aw': 'By the offer you plan: {tiers}.',
  'gd.account.aq': 'A refundable deposit, by the bid limit you choose: its amount is on their site.',
  // 2. the car
  'gd.check.t': 'Choose the car and check it',
  'gd.check.d': 'It is sold as is: no warranty, no return. Read the inspection report and look at every photo.',
  'gd.check.ea': 'Most lots have an inspection report on their page.',
  'gd.check.mh': 'See it on site before the sale: Marhaba guarantees neither the engine nor the gearbox.',
  'gd.check.aw': 'The cars are locked: only the outside can be seen, during the sale. Some have an inspection report.',
  'gd.check.aq': 'Most of its cars had an accident. Their page declares the damage and the state, without an inspection report.',
  // 3. the bids
  'gd.bid.t': 'Bid, and stop at your max',
  'gd.bid.d': 'Decide your highest price before the sale, and keep to it. Raynlens gives it for every car.',
  'gd.bid.ea': 'Online, one lot after another. You win once the seller accepts the price, normally within {days} working days.',
  'gd.bid.mh': 'In the hall or online, live. Green light: the reserve price is reached and the highest bid wins.',
  'gd.bid.aw': "Online: each vehicle's page shows its highest bid, and the vehicles close together. The highest bid wins once Al Wataneya approves it, within {min} to {max} working days.",
  'gd.bid.aq': 'In the hall in Sharjah or online, live: the cars come up one by one.',
  // 4. payment
  'gd.pay.t': 'Pay on time',
  'gd.pay.d': "On top of the price: the house's fees and {vat} VAT. Late, penalties run and the deposit can be lost.",
  'gd.pay.ea':
    "Within {h} hours of the seller's approval, by bank transfer or banker's cheque, with an admin fee by price. Late: {late} a day. Unpaid: the deposit is kept and {fine} of the price is fined.",
  'gd.pay.mh': 'Within {d} days of the sale, any day but Friday, by bank transfer or in cash. No buyer’s fee published. Late: {late} a day, {ld} days at most, then the deposit is lost.',
  'gd.pay.aw': 'Within {h} hours of the result. Fee: {fee} plus VAT for a car. Late: {late} a day. Unpaid: the deposit is kept and {fine} of the price is fined.',
  'gd.pay.aq': '{pct} of the price the day you win, the rest within {d} days, plus document fees (amount not published). Unpaid: the sale is cancelled and the deposit kept.',
  // 5. collection and transfer
  'gd.collect.t': 'Collect the car and put it in your name',
  'gd.collect.d': 'Collect it on time, or storage is charged. Then transfer it: registration, test and plates. Raynlens puts it at about {aed}.',
  'gd.collect.ea': "Within the time on the lot's page, or delivered on request. Late: {late} a day.",
  'gd.collect.mh': 'Within {d} days of payment, any day but Friday. After that: {store} a day of storage and {tow} of towing.',
  'gd.collect.aw': 'Book the pick-up with them after paying, Monday to Friday; the car leaves without plates. After {d} days: {park} a day of parking. Papers within {docs} working days, then {tr} days to transfer it.',
  'gd.collect.aq': 'Within {d} days of the sale. After that: up to {store} a day of storage.',
  // sources and the way on
  'gd.src': "From the terms {house} publishes, read on {date}. They can change: the lot's page is what counts.",
  'gd.srcAq': 'From what {house} publishes, as a web search showed it on {date}. Check it with the house before you bid.',
  'gd.terms': 'Read their terms',
  'gd.go': 'See the sales',
  // the links to the guide
  'gd.first': 'First time at an auction?',
  'gd.firstCta': 'The guide, step by step',
  'gd.carFirst': 'First time at {house}?',
} as const;

export type GdKey = keyof typeof EN_GD;
