// Text of a value that rests on the average price of the car's model in the UAE (lib/lot.ts AverageUsed): fewer than two
// identical cars are for sale. {src} is the publisher's name, linked to its study: its licence asks for the credit.
// Spread into the main dictionaries of i18n.ts.

export const EN_AVERAGE = {
  // under the verdict's figures, and in the extension's box
  'av.from': 'From the average price of this model in the UAE ({src}).',
  'av.from1': 'From 1 identical car for sale and the average price of this model in the UAE ({src}).',
  'av.note': 'Treat this value with care.',
  // under the resale value, in the small boxes and the sum
  'av.hint': 'average price of the model',
  'av.hint1': '1 identical car, average price',
  // in the detail of the calculation
  'av.how': 'Average price in the UAE, {name} {year}: {price}, for about {km}. Brought to the {to} of this car: {aed}.',
  'av.howNear': 'Average price in the UAE, {name} {years}, brought to {year}: {price}, for about {km}. Brought to the {to} of this car: {aed}.',
  'av.count':
    '{n|zero:No identical car is for sale.|other:Only one identical car is for sale: the value is halfway between its price and this average price.} Range: {low} to {high}.',
  'av.src': 'Average price: {src} ({lic}), at least {n} listings, {date}.',
  'av.and': '{a} and {b}',
  'vn.average': 'An average price takes no account of the version or the condition: low confidence.',
  // on the method page, and at the foot of every page
  'av.me': 'Here, from the average price of the model: {aed}.',
  'av.srcT': 'Average prices',
  'av.srcD': 'The average price of each model and year in the UAE, published by {src} ({lic}). Used when fewer than two identical cars are for sale.',
  'av.foot': 'Average prices by model: {src} ({lic}).',
};

export type AvKey = keyof typeof EN_AVERAGE;

export const FR_AVERAGE: Record<AvKey, string> = {
  'av.from': "D'après le prix moyen de ce modèle aux Émirats ({src}).",
  'av.from1': "D'après 1 voiture identique en vente et le prix moyen de ce modèle aux Émirats ({src}).",
  'av.note': 'Prenez cette valeur avec prudence.',
  'av.hint': 'prix moyen du modèle',
  'av.hint1': '1 voiture identique, prix moyen',
  'av.how': 'Prix moyen aux Émirats, {name} {year} : {price}, pour environ {km}. Ramené aux {to} de cette voiture : {aed}.',
  'av.howNear': 'Prix moyen aux Émirats, {name} {years}, ramené à {year} : {price}, pour environ {km}. Ramené aux {to} de cette voiture : {aed}.',
  'av.count':
    "{n|zero:Aucune voiture identique n'est en vente.|other:Une seule voiture identique est en vente : la valeur est le milieu entre son prix et ce prix moyen.} Fourchette : {low} à {high}.",
  'av.src': 'Prix moyen : {src} ({lic}), au moins {n} annonces, le {date}.',
  'av.and': '{a} et {b}',
  'vn.average': "Un prix moyen ne tient pas compte de la version ni de l'état : confiance faible.",
  'av.me': "Ici, d'après le prix moyen du modèle : {aed}.",
  'av.srcT': 'Prix moyens',
  'av.srcD': 'Le prix moyen de chaque modèle et année aux Émirats, publié par {src} ({lic}). Il sert quand moins de deux voitures identiques sont en vente.',
  'av.foot': 'Prix moyens par modèle : {src} ({lic}).',
};
