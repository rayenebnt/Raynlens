// Text of a max bid that comes from other auctions (lib/car.ts Usual): no car of the model is for sale to know what the
// car resells for, but identical cars, or others of the model, ended their auction lately. A max bid, and no profit: it is
// said unknown.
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
  'us.profit': 'Profit unknown: no car of this model is for sale.',
  'us.from': 'Max bid from {n|one:# identical car|other:# identical cars} at auction lately.',
  'us.fromNear': 'Max bid from the {n|one:# car|other:# cars} of this model closest to it at auction lately.',
  // in the detail of the calculation
  'us.how':
    'The middle of the last bids on {n|one:# identical car|other:# identical cars} at auction lately, brought to the year and mileage of this car: {name} from {y1} to {y2}, {kms}. The fees come on top.',
  'us.howNear':
    'The middle of the last bids on the {n|one:# car|other:# cars} of this model closest to it at auction lately, of other years or mileages, each brought to this car. The fees come on top.',
  // what the analysis opens
  'us.lead': 'The max bid and every cost of this car. No estimated profit: no car of this model is for sale.',
  // the extension's box, without a subscription
  'us.lockX': 'The max bid of this car comes with a Pro or Merchant subscription.',
  // the group of these cars in a list
  'us.grp': 'No car of the model for sale: the max bid comes from what the same model reaches at auction.',
  // with the recent sales, those a max bid rests on when they are not identical cars
  'us.near': 'The {n|one:# car|other:# cars} of this model closest to it at auction, of other years or mileages.',
};

export type UsKey = keyof typeof EN_USUAL;

export const FR_USUAL: Record<UsKey, string> = {
  'us.band': 'Profit inconnu',
  'us.hint': 'le prix habituel aux enchères',
  'us.say': "Ne dépassez pas {aed} : c'est le prix habituel de cette voiture aux enchères.",
  'us.over': "L'enchère dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.",
  'us.overHall': 'La mise à prix dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.',
  'us.ended': 'Vente terminée. Le prix habituel de cette voiture aux enchères : {aed}.',
  'us.profit': 'Profit inconnu : aucune voiture de ce modèle en vente.',
  'us.from': "Enchère max d'après {n|one:# voiture identique passée|other:# voitures identiques passées} aux enchères.",
  'us.fromNear': "Enchère max d'après {n|one:# voiture du même modèle passée|other:# voitures du même modèle passées} aux enchères.",
  'us.how':
    "Le milieu des dernières enchères de {n|one:# voiture identique|other:# voitures identiques}, ramenées à l'année et au kilométrage de cette voiture : {name} de {y1} à {y2}, {kms}. Les frais viennent en plus.",
  'us.howNear':
    "Le milieu des dernières enchères {n|one:de la voiture la plus proche|other:des # voitures les plus proches} du même modèle, d'autres années ou kilométrages, ramenées à celle-ci. Les frais viennent en plus.",
  'us.lead': "L'enchère max et tous les frais de cette voiture. Pas de profit estimé : aucune voiture de ce modèle n'est en vente.",
  'us.lockX': "L'enchère max de cette voiture vient avec un abonnement Pro ou Marchand.",
  'us.grp': "Aucune voiture du modèle en vente : l'enchère max vient de ce que le même modèle atteint aux enchères.",
  'us.near': "{n|one:La voiture la plus proche|other:Les # voitures les plus proches} du même modèle passées aux enchères, d'autres années ou kilométrages.",
};
