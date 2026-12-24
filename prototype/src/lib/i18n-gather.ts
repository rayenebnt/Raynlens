// Text of the one button that gathers the ads of dubizzle and YallaMotor (extension/panel/Gather.tsx). Spread into the main
// dictionaries of i18n.ts.

export const EN_GA = {
  // before: what it does, and about how long it takes ({s}: the sites it opens)
  'ga.t': 'Every ad in one click',
  'ga.d': 'Raynlens opens the models one by one for you, on dubizzle and YallaMotor, and adds their ads.',
  'ga.go': 'Get all the ads',
  'ga.time': 'About {n|one:# minute|other:# minutes}, in {s|one:a tab|other:two tabs} aside. You can go on browsing.',
  'ga.nothing': 'Every useful page was opened in the last three days.',
  // while it goes on
  'ga.onT': 'Getting the ads',
  'ga.on': '{p|one:# page|other:# pages} opened · {n|one:# ad|other:# ads} added',
  'ga.left': 'About {n|one:# minute|other:# minutes} left. Leave {s|one:the tab|other:the two tabs} open.',
  'ga.stop': 'Stop',
  'ga.line': 'Getting the ads: {n|one:# page|other:# pages} opened',
  // after ({a}, {b}: the auction cars that wait for ads, as it began and now)
  'ga.doneT': 'All done',
  'ga.overT': 'Stopped',
  'ga.added': '{n|one:# ad added|other:# ads added}.',
  'ga.cars': 'Auction cars short of ads: {a} before, {b} now.',
  'ga.again': 'Go on',
  // a site that gives no more pages
  'ga.check': '{site} asks for a check. Open the site yourself, then start again.',
  'ga.rest': '{site} no longer gives its pages. You can try again at {time}.',
  'ga.dry': '{site} gave no more ads: Raynlens stopped there.',
  'ga.down': 'Raynlens is not answering. Try again in a moment.',
  // the short list under it
  'ga.own': 'Pick a model myself',
} as const;

export type GaKey = keyof typeof EN_GA;

export const FR_GA: Record<GaKey, string> = {
  'ga.t': 'Toutes les annonces en un clic',
  'ga.d': 'Raynlens ouvre les modèles un par un à votre place, sur dubizzle et YallaMotor, et ajoute leurs annonces.',
  'ga.go': 'Récupérer toutes les annonces',
  'ga.time': 'Environ {n|one:# minute|other:# minutes}, dans {s|one:un onglet|other:deux onglets} à part. Vous pouvez continuer à naviguer.',
  'ga.nothing': 'Toutes les pages utiles ont été ouvertes ces trois derniers jours.',
  'ga.onT': 'Récupération en cours',
  'ga.on': '{p|one:# page ouverte|other:# pages ouvertes} · {n|one:# annonce ajoutée|other:# annonces ajoutées}',
  'ga.left': 'Encore {n|one:# minute|other:# minutes} environ. Laissez {s|one:l\'onglet ouvert|other:les deux onglets ouverts}.',
  'ga.stop': 'Arrêter',
  'ga.line': 'Récupération des annonces : {n|one:# page ouverte|other:# pages ouvertes}',
  'ga.doneT': 'Récupération terminée',
  'ga.overT': 'Récupération arrêtée',
  'ga.added': '{n|one:# annonce ajoutée|other:# annonces ajoutées}.',
  'ga.cars': "Voitures sans assez d'annonces : {a} avant, {b} maintenant.",
  'ga.again': 'Reprendre',
  'ga.check': '{site} demande une vérification. Ouvrez le site vous-même, puis relancez.',
  'ga.rest': '{site} ne donne plus ses pages. Vous pourrez réessayer à {time}.',
  'ga.dry': "{site} ne donnait plus d'annonces : Raynlens s'est arrêté là.",
  'ga.down': 'Raynlens ne répond pas. Réessayez dans un instant.',
  'ga.own': 'Choisir un modèle moi-même',
};
