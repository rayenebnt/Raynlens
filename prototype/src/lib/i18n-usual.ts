// Text of a max bid that comes from other auctions (lib/car.ts Usual): too few identical cars are for sale to know what
// the car resells for, but identical cars ended their auction lately. A max bid, and no profit: it is said unknown.
// Spread into the main dictionaries of i18n.ts.

export const EN_USUAL = {
  // in place of the verdict's word, in the lists and on the car's page
  'us.band': 'Profit unknown',
  // under the max bid
  'us.hint': 'the usual price at auction',
  'us.say': 'Go no higher than {aed}: that is what this car usually goes for at auction.',
  'us.over': 'The bid is {aed} above what this car usually goes for at auction. Better to let this one go.',
  // a car of a hall sale: its price is the one its sale starts at
  'us.overHall': 'The starting price is {aed} above what this car usually goes for at auction. Better to let this one go.',
  'us.ended': 'Sale over. What this car usually goes for at auction: {aed}.',
  'us.profit': 'Profit unknown: fewer than 2 identical cars are for sale.',
  'us.from': 'Max bid from {n|one:# identical car|other:# identical cars} at auction lately.',
  // in the detail of the calculation
  'us.how':
    'The middle of the last bids on {n|one:# identical car|other:# identical cars} at auction lately, brought to the year and mileage of this car: {name} from {y1} to {y2}, {kms}. The fees come on top.',
  // what the analysis opens
  'us.lead': 'The max bid and every cost of this car. No estimated profit: fewer than 2 identical cars are for sale.',
  // the extension's box, without a subscription
  'us.lockX': 'The max bid of this car comes with a Pro or Merchant subscription.',
  // the group of these cars in a list
  'us.grp': 'Fewer than two identical cars for sale: the max bid comes from what identical cars reach at auction.',
};

export type UsKey = keyof typeof EN_USUAL;

export const FR_USUAL: Record<UsKey, string> = {
  'us.band': 'Profit inconnu',
  'us.hint': 'le prix habituel aux enchères',
  'us.say': "Ne dépassez pas {aed} : c'est le prix habituel de cette voiture aux enchères.",
  'us.over': "L'enchère dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.",
  'us.overHall': 'La mise à prix dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.',
  'us.ended': 'Vente terminée. Le prix habituel de cette voiture aux enchères : {aed}.',
  'us.profit': 'Profit inconnu : moins de 2 voitures identiques en vente.',
  'us.from': "Enchère max d'après {n|one:# voiture identique passée|other:# voitures identiques passées} aux enchères.",
  'us.how':
    "Le milieu des dernières enchères de {n|one:# voiture identique|other:# voitures identiques}, ramenées à l'année et au kilométrage de cette voiture : {name} de {y1} à {y2}, {kms}. Les frais viennent en plus.",
  'us.lead': "L'enchère max et tous les frais de cette voiture. Pas de profit estimé : moins de 2 voitures identiques sont en vente.",
  'us.lockX': "L'enchère max de cette voiture vient avec un abonnement Pro ou Marchand.",
  'us.grp': "Moins de deux voitures identiques en vente : l'enchère max vient de ce que des voitures identiques atteignent aux enchères.",
};
