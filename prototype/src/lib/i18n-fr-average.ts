// French interface text: a value that rests on the average price of the car's model (i18n-average.ts).
import type { AvKey } from './i18n-average';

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
