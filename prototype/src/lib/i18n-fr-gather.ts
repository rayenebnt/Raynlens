// French text of the one button that gathers the ads of dubizzle and YallaMotor (i18n-gather.ts).
import type { GaKey } from './i18n-gather';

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
