// French interface text: a value forecast from the closest cars of the model (i18n-forecast.ts).
import type { FcKey } from './i18n-forecast';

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
