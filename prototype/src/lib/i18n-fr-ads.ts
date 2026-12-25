// French text of what the extension does on dubizzle and YallaMotor (i18n-ads.ts).
import type { AdKey } from './i18n-ads';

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
