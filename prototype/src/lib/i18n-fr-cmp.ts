// French interface text: « Comparer des voitures », cars side by side (i18n-cmp.ts).
import type { CmpKey } from './i18n-cmp';

export const FR_CMP: Record<CmpKey, string> = {
  'cmp.title': 'Comparer des voitures',
  'cmp.lead': "Jusqu'à 3 voitures côte à côte : verdict, enchère max, coût total et profit.",
  'cmp.add': 'Comparer',
  'cmp.see': 'Voir la comparaison ({n})',
  'cmp.added': 'Ajoutée à la comparaison.',
  'cmp.full': '3 voitures au plus : {name} sort de la comparaison.',
  'cmp.drop': 'Retirer {name} de la comparaison',
  'cmp.price': 'Prix actuel',
  'cmp.when': 'Vente',
  'cmp.atMax': 'à votre enchère max',
  'cmp.heavy': 'Dégâts lourds',
  'cmp.unknown': 'Inconnues',
  'cmp.best': 'Le meilleur profit estimé : {name}, {aed}.',
  'cmp.bestTag': 'Le meilleur',
  'cmp.noneGood': 'Aucune de ces voitures ne laisse de profit à son prix actuel.',
  'cmp.locked':
    "{n|one:Les chiffres de # voiture sont cachés|other:Les chiffres de # voitures sont cachés} : ouvrez l'analyse pour voir la meilleure.",
  'cmp.lockedX':
    '{n|one:Les chiffres de # voiture sont cachés|other:Les chiffres de # voitures sont cachés} : ils viennent avec un abonnement Pro ou Marchand.',
  'cmp.one': 'Ajoutez une 2e voiture pour comparer.',
  'cmp.foot': 'Coût total et profit au prix affiché, frais et réparations compris, comme sur la page de chaque voiture.',
  'cmp.emptyT': 'Aucune voiture à comparer',
  'cmp.emptyD': "Sur la page d'une voiture, touchez « Comparer » : jusqu'à 3 voitures côte à côte.",
  'cmp.pickT': 'Ajouter une voiture suivie',
  'cmp.pickAdd': 'Ajouter',
  'cmp.pickAddL': 'Ajouter {name} à la comparaison',
  'cmp.pickNone': "Suivez des voitures avec l'étoile : elles s'affichent ici, prêtes à comparer.",
  'cmp.pickFull': '3 voitures au plus : retirez-en une pour en ajouter une autre.',
  'cmp.wlNote': 'Vous hésitez entre plusieurs voitures ? Comparez-les côte à côte.',
};
