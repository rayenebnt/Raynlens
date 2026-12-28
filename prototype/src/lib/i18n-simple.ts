// Text of the simpler car analysis: one verdict in words, three figures always in the same order (max bid, total cost,
// profit), and the rest folded behind a button. The English, which i18n-en.ts gathers.

const NB = '\u00a0';

export const EN_SIMPLE = {
  // The verdict in one sentence: what to do now, without repeating the three figures under it.
  'say.good': 'A good price: you can still go {aed} higher.',
  'say.thin': 'Thin margin: go no more than {aed} higher.',
  'say.atMax': 'The price has reached your max bid: go no higher.',
  'say.over': 'The bid is {aed} above your max bid: the margin falls under 10%. Better to let this one go.',
  'say.early': 'The bid is still far from the final price: bids rise most in the last hours.',
  'say.unsure': 'The margin looks good, but this estimate is approximate: stay well under the max bid.',
  'say.goodHall': 'The starting price leaves a good margin: in the sale, you can go up to {aed} higher.',
  'say.thinHall': 'Thin margin: in the sale, go no more than {aed} above the starting price.',
  'say.overHall': 'The starting price is {aed} above your max bid: the margin falls under 10%. Better to let this one go.',
  'say.earlyHall': 'The starting price is still far from the final price: the bidding at the sale will decide it.',
  'say.earlyBlock': 'The bid is still far from the final price: during the sale, it climbs within moments.',
  // The sale is over: the verdict stays, at the last price seen.
  'say.ended': 'Sale over: this verdict was given at the last bid seen.',
  'say.endedHall': 'Sale over: this verdict was given at the starting price.',
  // The three figures.
  'fig.maxHint': 'the price not to go above',
  'fig.cost': 'Total cost',
  'fig.price': 'Price',
  'fig.margin': '{pct} of the total cost',
  // At what price the total cost and the profit are counted; the price itself is the first part of the cost.
  'fig.at': 'if you win at the current bid',
  'fig.atMax': 'if you win at your max bid',
  'fig.atLast': 'at the last bid seen',
  'fig.atStart': 'if you win at the starting price',
  'fig.atPrebid': 'if you win at the online pre-bid',
  'fig.noPrice': 'fees and repairs, before the price',
  // Where the value comes from.
  'v.from': 'From {n|one:# identical car|other:# identical cars} for sale.',
  'v.fewNote': 'That is few: treat this value with care.',
  'v.seeCalc': 'See the detail of the calculation',
  // Folded sections and the watch-outs past the first three.
  'fold.show': 'Show',
  'fold.hide': 'Hide',
  'more.show': 'See the detail',
  'more.hide': 'Hide the detail',
  'w.more': '{n|one:# more point|other:# more points}',
  'w.less': 'Show fewer',
  // a car's verdict in a list, and the max bid under it; without a forecast, its repairs
  'vt.max': 'max {aed}',
  'vt.rep': 'Repairs {aed}',
  'vt.repOthers': 'Other repairs {aed}',
  // a sale's cars in the order of the sale
  'so.title': 'All the cars, in the order of the sale',
  'so.session': `Sale no.${NB}{id} · {time}`,
  'so.eaLater': 'Emirates Auction gives each lot its closing time an hour before the sale, at {time}. Until then, by name.',
  'so.later': 'Their place in the sale is not known yet: sorted by name.',
  'so.over': 'Already over',
  'so.passed': 'Came up or withdrawn',
};

export type SimpleKey = keyof typeof EN_SIMPLE;
