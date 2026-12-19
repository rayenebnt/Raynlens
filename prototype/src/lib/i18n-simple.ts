// Text of the simpler car analysis: one verdict in words, three figures always in the same order (max bid, total cost,
// profit), and the rest folded behind a button. Spread into the main dictionaries of i18n.ts.

export const EN_SIMPLE = {
  // The verdict in one sentence: what to do now, without repeating the three figures under it.
  'say.good': 'A good price: you can still go {aed} higher.',
  'say.thin': 'Thin margin: go no more than {aed} higher.',
  'say.atMax': 'The price has reached your max bid: go no higher.',
  'say.over': 'The bid is {aed} above your max bid: the margin falls under 10%. Better to let this one go.',
  'say.early': 'The bid is still far from the final price: bids rise most in the last hours.',
  'say.unsure': 'A rough value: check the price of this model elsewhere before you bid.',
  'say.goodHall': 'The starting price leaves a good margin: in the sale, you can go up to {aed} higher.',
  'say.thinHall': 'Thin margin: in the sale, go no more than {aed} above the starting price.',
  'say.overHall': 'The starting price is {aed} above your max bid: the margin falls under 10%. Better to let this one go.',
  'say.earlyHall': 'The starting price is still far from the final price: the bidding at the sale will decide it.',
  // The three figures.
  'fig.maxHint': 'the price not to go above',
  'fig.offerHint': 'the highest offer to make',
  'fig.cost': 'Total cost',
  'fig.price': 'Price',
  'fig.margin': '{pct} of the total cost',
  // At what price the total cost and the profit are counted; the price itself is the first part of the cost.
  'fig.at': 'if you win at the current bid',
  'fig.atMax': 'if you win at your max bid',
  'fig.atLast': 'at the last bid',
  'fig.atStart': 'if you win at the starting price',
  'fig.atPrebid': 'if you win at the online pre-bid',
  'fig.atOffer': 'if your max offer wins',
  'fig.noPrice': 'fees and repairs, before the price',
  // Where the value comes from.
  'v.from': 'From {n|one:# identical car|other:# identical cars} for sale.',
  'v.fewNote': 'That is few: treat this value with care.',
  'v.seeCalc': 'See the detail of the calculation',
  // Folded sections and the watch-outs past the first three.
  'fold.show': 'Show',
  'fold.hide': 'Hide',
  'w.more': '{n|one:# more point|other:# more points}',
  'w.less': 'Show fewer',
};

export type SimpleKey = keyof typeof EN_SIMPLE;

export const FR_SIMPLE: Record<SimpleKey, string> = {
  'say.good': 'Bon prix : vous pouvez encore monter de {aed}.',
  'say.thin': 'Marge faible : ne montez pas de plus de {aed}.',
  'say.atMax': "Le prix a atteint votre enchère max : n'allez pas plus haut.",
  'say.over': "L'enchère dépasse votre maximum de {aed} : la marge tombe sous 10 %. Mieux vaut passer votre tour.",
  'say.early': "L'enchère est encore loin du prix final : elle monte surtout dans les dernières heures.",
  'say.unsure': "Valeur approximative : vérifiez le prix de ce modèle ailleurs avant d'enchérir.",
  'say.goodHall': "La mise à prix laisse une bonne marge : pendant la vente, vous pouvez monter jusqu'à {aed} de plus.",
  'say.thinHall': 'Marge faible : pendant la vente, ne montez pas de plus de {aed} au-dessus de la mise à prix.',
  'say.overHall': 'La mise à prix dépasse votre maximum de {aed} : la marge tombe sous 10 %. Mieux vaut passer votre tour.',
  'say.earlyHall': 'La mise à prix est encore loin du prix final : les enchères de la vente en décideront.',
  'fig.maxHint': 'le prix à ne pas dépasser',
  'fig.offerHint': "l'offre la plus haute à faire",
  'fig.cost': 'Coût total',
  'fig.price': 'Prix',
  'fig.margin': 'soit {pct} du coût total',
  'fig.at': "si vous l'emportez à l'enchère actuelle",
  'fig.atMax': "si vous l'emportez à votre enchère max",
  'fig.atLast': 'à la dernière enchère',
  'fig.atStart': "si vous l'emportez à la mise à prix",
  'fig.atPrebid': "si vous l'emportez à l'offre en ligne",
  'fig.atOffer': "si votre offre max l'emporte",
  'fig.noPrice': 'frais et réparations, sans le prix',
  'v.from': "D'après {n|one:# voiture identique|other:# voitures identiques} en vente.",
  'v.fewNote': "C'est peu : prenez cette valeur avec prudence.",
  'v.seeCalc': 'Voir le détail du calcul',
  'fold.show': 'Voir',
  'fold.hide': 'Masquer',
  'w.more': '{n|one:# autre point|other:# autres points}',
  'w.less': 'Voir moins',
};
