// Text of what the extension does on dubizzle and YallaMotor (extension/ads-page.ts, extension/panel/AdsView.tsx): the note it
// leaves for a moment on a page whose ads it read, and the side panel beside it. The script of those pages loads this file
// alone, without the rest of the texts. Spread into the main dictionaries of i18n.ts.

export const EN_AD = {
  // the note on the page
  'ad.note': '{n|one:# ad added|other:# ads added} to Raynlens',
  // the side panel: what the page beside it gave
  'ad.t': 'Cars for sale on {site}',
  'ad.read': '{n|one:# ad on this page helps|other:# ads on this page help} price the auction cars.',
  'ad.new': '{n|one:# new|other:# new}',
  'ad.none': 'Open a list of used cars: Raynlens reads their prices on its own.',
  'ad.zero': 'No ad on this page can be used.',
  'ad.missing': 'This page does not exist on {site}: there is nothing to add here.',
  'ad.refused': '{site} did not show its page: it asks for a check, or is out of order.',
  'ad.down': 'Raynlens is not answering. It will try again shortly.',
  'ad.off': 'Reading is off: nothing is sent.',
  // the models whose ads help the most cars
  'ad.firstD': 'Their ads give the auction cars a price.',
  'ad.cars': '{n|one:# auction car|other:# auction cars} to price',
  'ad.seen': 'Opened',
  'ad.enough': 'Every model has enough ads for now.',
  'ad.all': 'All used cars on {site}',
  // its switch
  'ad.sw': 'Read the ads of the pages I open',
  'ad.swD': 'Price, year and mileage only. Nothing about you or the seller.',
  'ad.legal': 'Independent service, not affiliated with dubizzle or YallaMotor.',
  // the way there, from any other site, and from an auction car that waits for ads ({car}: its make and model)
  'ad.goT': 'Add cars to compare with',
  'ad.goD': 'Open the {car} for sale: Raynlens adds their prices to the comparison.',
} as const;

export type AdKey = keyof typeof EN_AD;

export const FR_AD: Record<AdKey, string> = {
  'ad.note': '{n|one:# annonce ajoutée|other:# annonces ajoutées} à Raynlens',
  'ad.t': 'Voitures en vente sur {site}',
  'ad.read': '{n|one:# annonce de cette page sert|other:# annonces de cette page servent} à estimer les voitures des enchères.',
  'ad.new': '{n|one:# nouvelle|other:# nouvelles}',
  'ad.none': "Ouvrez une liste de voitures d'occasion : Raynlens lit leurs prix tout seul.",
  'ad.zero': 'Aucune annonce utile sur cette page.',
  'ad.missing': "Cette page n'existe pas sur {site} : il n'y a rien à ajouter ici.",
  'ad.refused': "{site} n'a pas montré sa page : il demande une vérification, ou il est en panne.",
  'ad.down': 'Raynlens ne répond pas. Nouvel essai dans un instant.',
  'ad.off': "Lecture arrêtée : rien n'est envoyé.",
  'ad.firstD': 'Leurs annonces donnent un prix aux voitures des enchères.',
  'ad.cars': '{n|one:# voiture|other:# voitures} à estimer',
  'ad.seen': 'Déjà ouvert',
  'ad.enough': "Tous les modèles ont assez d'annonces pour l'instant.",
  'ad.all': "Toutes les voitures d'occasion sur {site}",
  'ad.sw': "Lire les annonces des pages que j'ouvre",
  'ad.swD': 'Prix, année et kilométrage seulement. Rien sur vous ni sur le vendeur.',
  'ad.legal': 'Service indépendant, non affilié à dubizzle ni à YallaMotor.',
  'ad.goT': 'Ajouter des voitures à comparer',
  'ad.goD': 'Ouvrez les {car} en vente : Raynlens ajoute leurs prix à la comparaison.',
};
