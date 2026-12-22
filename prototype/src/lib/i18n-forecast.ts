// Text of a forecast (lib/lot.ts ForecastUsed): a car without two identical cars for sale, or without a mileage to trust,
// valued from the closest cars of its model. {src} is the publisher of the average prices, linked to its study: its licence
// asks for the credit. Spread into the main dictionaries of i18n.ts.

export const EN_FORECAST = {
  // the first figure, in place of « Max bid »
  'fc.max': 'Forecast max bid',
  // under the figures, and in the extension's box: {what} is one of the next six, {cars} one of the next three
  'fc.from': 'Forecast from {what}, less {pct} to be safe.',
  'fc.cars': '{n|one:the only car of this model for sale|other:the # cars of this model for sale closest in age and mileage}',
  'fc.carsOld': '{n|one:the only listing of this model|other:the # closest listings of this model} (a few months old)',
  'fc.carsMix': 'the {n} closest listings of this model ({old|one:one|other:#} of them a few months old)',
  'fc.both': '{cars} and its average price in the UAE ({src})',
  'fc.avg': 'the average price of this model in the UAE ({src})',
  'fc.series': '{n|one:the only car|other:the # closest cars} of the same series for sale, with another engine',
  // why it is counted at the usual mileage for its age
  'fc.km.keys': 'Sold without a key, odometer not read: counted at {km}, usual at that age.',
  'fc.km.wrong': '{house} says its odometer is wrong: counted at {km}, usual at that age.',
  'fc.km.odd': 'The mileage given cannot be right: counted at {km}, usual at that age.',
  'fc.km.none': 'Mileage not given: counted at {km}, usual at that age.',
  // under the resale value, in the small boxes and the sum
  'fc.hint': 'forecast, {n|one:# listing|other:# close listings}',
  'fc.hintBoth': 'forecast, {n|one:# listing|other:# listings} and average price',
  'fc.hintAvg': 'forecast, average price of the model',
  'fc.hintKm.keys': 'sold without a key',
  'fc.hintKm.wrong': 'wrong odometer',
  'fc.hintKm.odd': 'mileage unknown',
  'fc.hintKm.none': 'mileage unknown',
  // in the detail of the calculation: {what} is one of the next five
  'fc.how': '{what}, less {pct} to be safe. Range: {low} to {high}.',
  'fc.howCars': 'The middle of the prices of the {n} listings below, each brought to {year} and {km}',
  'fc.howOne': 'The price of the listing below, brought to {year} and {km}',
  'fc.howBoth':
    '{n|one:Halfway between that average price and the listing below,|other:The middle of that average price and the # listings below, each} brought to {year} and {km}',
  'fc.howAvg': 'That average price',
  'fc.howLower': 'The lower of two prices, too far apart to tell which is right, brought to {year} and {km}',
  'fc.howOld':
    '{n|one:One listing is|other:# listings are} a few months old: {n|one:its price is|other:their prices are} first lowered to the level of today.',
  'fc.compsCap': 'The closest listings',
  'fc.lockComps': '{n|one:The listing is|other:The # closest listings are} in the full analysis.',
  'vn.closest': 'No two identical cars are for sale: this is a forecast, with low confidence.',
  // on the method page
  'fc.me': 'Here, a forecast: {aed}.',
};

export type FcKey = keyof typeof EN_FORECAST;

export const FR_FORECAST: Record<FcKey, string> = {
  'fc.max': 'Enchère max prévisionnelle',
  'fc.from': "Prévision d'après {what}, moins {pct} par prudence.",
  'fc.cars': "{n|one:la seule annonce de ce modèle|other:les # annonces du même modèle les plus proches en âge et en kilométrage}",
  'fc.carsOld':
    '{n|one:la seule annonce de ce modèle (vieille de quelques mois)|other:les # annonces du même modèle les plus proches (vieilles de quelques mois)}',
  'fc.carsMix': 'les {n} annonces du même modèle les plus proches (dont {old|one:une|other:#} de quelques mois)',
  'fc.both': '{cars} et son prix moyen aux Émirats ({src})',
  'fc.avg': 'le prix moyen de ce modèle aux Émirats ({src})',
  'fc.series': '{n|one:la seule annonce|other:les # annonces les plus proches} de la même série, avec un autre moteur',
  'fc.km.keys': "Vendue sans clé, compteur non relevé : comptée à {km}, l'habitude à cet âge.",
  'fc.km.wrong': "Compteur faux, selon {house} : comptée à {km}, l'habitude à cet âge.",
  'fc.km.odd': "Kilométrage annoncé impossible : comptée à {km}, l'habitude à cet âge.",
  'fc.km.none': "Kilométrage non donné : comptée à {km}, l'habitude à cet âge.",
  'fc.hint': 'prévision, {n|one:# annonce|other:# annonces proches}',
  'fc.hintBoth': 'prévision, {n|one:# annonce|other:# annonces} et prix moyen',
  'fc.hintAvg': 'prévision, prix moyen du modèle',
  'fc.hintKm.keys': 'vendue sans clé',
  'fc.hintKm.wrong': 'compteur faux',
  'fc.hintKm.odd': 'kilométrage inconnu',
  'fc.hintKm.none': 'kilométrage inconnu',
  'fc.how': '{what}, moins {pct} par prudence. Fourchette : {low} à {high}.',
  'fc.howCars': 'Le milieu des prix des {n} annonces ci-dessous, chacun ramené à {year} et à {km}',
  'fc.howOne': "Le prix de l'annonce ci-dessous, ramené à {year} et à {km}",
  'fc.howBoth':
    "{n|one:Le milieu entre ce prix moyen et l'annonce ci-dessous, ramenée|other:Le milieu de ce prix moyen et des # annonces ci-dessous, chacune ramenée} à {year} et à {km}",
  'fc.howAvg': 'Ce prix moyen',
  'fc.howLower': "Le plus bas de deux prix, trop éloignés pour savoir lequel est juste, ramené à {year} et à {km}",
  'fc.howOld':
    "{n|one:Une annonce date|other:# annonces datent} de quelques mois : {n|one:son prix est d'abord baissé|other:leurs prix sont d'abord baissés} au niveau d'aujourd'hui.",
  'fc.compsCap': 'Les annonces les plus proches',
  'fc.lockComps': "{n|one:L'annonce est|other:Les # annonces les plus proches sont} dans l'analyse complète.",
  'vn.closest': "Pas deux voitures identiques en vente : c'est une prévision, à confiance faible.",
  'fc.me': "Ici, c'est une prévision : {aed}.",
};
