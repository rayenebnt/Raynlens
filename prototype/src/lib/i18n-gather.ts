// Text of the one button that gathers the ads of dubizzle and YallaMotor (extension/panel/Gather.tsx). Spread into the main
// dictionaries of i18n.ts.

export const EN_GA = {
  // before: what it does, and about how long it takes ({s}: the sites it opens)
  'ga.t': 'The ads in one click',
  'ga.d':
    'Raynlens opens the pages of dubizzle and YallaMotor for you, never one already seen. First for the cars with no price, then for those sold today or tomorrow.',
  'ga.go': 'Get the ads',
  'ga.time': 'About {n|one:# minute|other:# minutes}, in {s|one:a tab|other:two tabs} aside. You can go on browsing.',
  // once these are done: the other cars
  'ga.upto': 'The cars that matter first are done.',
  'ga.more': 'Go on with the other cars',
  'ga.nothing': 'Every useful page was opened in the last three days.',
  // while it goes on
  'ga.onT': 'Getting the ads',
  'ga.on': '{p|zero:Opening the first page|one:# page opened|other:# pages opened} · {n|zero:no new ad yet|one:# ad added|other:# ads added}',
  // beside a page that gives nothing
  'ga.next': 'Raynlens goes on to the next one by itself.',
  'ga.left': 'About {n|one:# minute|other:# minutes} left. Leave {s|one:the tab|other:the two tabs} open.',
  'ga.stop': 'Stop',
  'ga.line': 'Getting the ads: {n|one:# page|other:# pages} opened',
  // after ({a}, {b}: the auction cars that wait for ads, as it began and now)
  'ga.doneT': 'All done',
  'ga.overT': 'Stopped',
  'ga.added': '{n|zero:No new ad this time|one:# ad added|other:# ads added}.',
  'ga.cars': 'Auction cars short of ads: {a} before, {b} now.',
  'ga.again': 'Go on',
  // a site that gives no more pages
  'ga.check': '{site} asks for a check. Open the site yourself, then start again.',
  'ga.rest': '{site} refuses more pages for now. Nothing is lost: you can go on at {time}.',
  'ga.dry': '{site} gave no more ads: Raynlens stopped there.',
  'ga.down': 'Raynlens is not answering. Try again in a moment.',
  // the short list under it
  'ga.own': 'Pick a model myself',
} as const;

export type GaKey = keyof typeof EN_GA;

export const FR_GA: Record<GaKey, string> = {
  'ga.t': 'Les annonces en un clic',
  'ga.d':
    "Raynlens ouvre les pages de dubizzle et YallaMotor à votre place, sans rouvrir celles déjà vues. D'abord pour les voitures sans prix, puis pour celles vendues aujourd'hui ou demain.",
  'ga.go': 'Récupérer les annonces',
  'ga.time': 'Environ {n|one:# minute|other:# minutes}, dans {s|one:un onglet|other:deux onglets} à part. Vous pouvez continuer à naviguer.',
  'ga.upto': "L'essentiel est déjà récupéré.",
  'ga.more': 'Continuer avec les autres voitures',
  'ga.nothing': 'Toutes les pages utiles ont été ouvertes ces trois derniers jours.',
  'ga.onT': 'Récupération en cours',
  'ga.on':
    "{p|zero:Ouverture de la première page|one:# page ouverte|other:# pages ouvertes} · {n|zero:aucune nouvelle annonce pour l'instant|one:# annonce ajoutée|other:# annonces ajoutées}",
  'ga.next': 'Raynlens passe tout seul à la suivante.',
  'ga.left': 'Encore {n|one:# minute|other:# minutes} environ. Laissez {s|one:l\'onglet ouvert|other:les deux onglets ouverts}.',
  'ga.stop': 'Arrêter',
  'ga.line': 'Récupération des annonces : {n|one:# page ouverte|other:# pages ouvertes}',
  'ga.doneT': 'Récupération terminée',
  'ga.overT': 'Récupération arrêtée',
  'ga.added': '{n|zero:Aucune nouvelle annonce cette fois|one:# annonce ajoutée|other:# annonces ajoutées}.',
  'ga.cars': "Voitures sans assez d'annonces : {a} avant, {b} maintenant.",
  'ga.again': 'Reprendre',
  'ga.check': '{site} demande une vérification. Ouvrez le site vous-même, puis relancez.',
  'ga.rest': "{site} refuse d'ouvrir plus de pages pour l'instant. Rien n'est perdu : vous pourrez reprendre à {time}.",
  'ga.dry': "{site} ne donnait plus d'annonces : Raynlens s'est arrêté là.",
  'ga.down': 'Raynlens ne répond pas. Réessayez dans un instant.',
  'ga.own': 'Choisir un modèle moi-même',
};
