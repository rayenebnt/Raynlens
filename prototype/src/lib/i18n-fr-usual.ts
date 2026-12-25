// French interface text: a max bid that comes from other auctions (i18n-usual.ts).
import type { UsKey } from './i18n-usual';

export const FR_USUAL: Record<UsKey, string> = {
  'us.band': 'Profit inconnu',
  'us.hint': 'le prix habituel aux enchères',
  'us.say': "Ne dépassez pas {aed} : c'est le prix habituel de cette voiture aux enchères.",
  'us.over': "L'enchère dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.",
  'us.overHall': 'La mise à prix dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.',
  'us.ended': 'Vente terminée. Le prix habituel de cette voiture aux enchères : {aed}.',
  'us.profit': 'Profit inconnu : aucune voiture de ce modèle en vente.',
  'us.from': "Enchère max d'après {n|one:# voiture identique passée|other:# voitures identiques passées} aux enchères.",
  'us.fromNear': "Enchère max d'après {n|one:# voiture du même modèle passée|other:# voitures du même modèle passées} aux enchères.",
  'us.how':
    "Le milieu des dernières enchères de {n|one:# voiture identique|other:# voitures identiques}, ramenées à l'année et au kilométrage de cette voiture : {name} de {y1} à {y2}, {kms}. Les frais viennent en plus.",
  'us.howNear':
    "Le milieu des dernières enchères {n|one:de la voiture la plus proche|other:des # voitures les plus proches} du même modèle, d'autres années ou kilométrages, ramenées à celle-ci. Les frais viennent en plus.",
  'us.lead': "L'enchère max et tous les frais de cette voiture. Pas de profit estimé : aucune voiture de ce modèle n'est en vente.",
  'us.lockX': "L'enchère max de cette voiture vient avec un abonnement Pro ou Marchand.",
  'us.grp': "Aucune voiture du modèle en vente : l'enchère max vient de ce que le même modèle atteint aux enchères.",
  'us.near': "{n|one:La voiture la plus proche|other:Les # voitures les plus proches} du même modèle passées aux enchères, d'autres années ou kilométrages.",
};
