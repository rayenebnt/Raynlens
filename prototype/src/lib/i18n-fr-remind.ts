// French interface text: the reminder of the sales in the hall (i18n-remind.ts).
import type { RmKey } from './i18n-remind.ts';

export const FR_RM: Record<RmKey, string> = {
  'h.mhShort': 'Marhaba',
  'h.aqShort': 'Al Qaryah',
  'h.sajaa': 'Al Sajaa (Sharjah)',
  'h.ind2': 'Zone industrielle 2 (Sharjah)',
  'rm.starts': '{house} : la vente commence',
  'rm.on': '{house} : vente en cours',
  'rm.cars': '{n|one:# voiture|other:# voitures}',
  'rm.since': 'Depuis {time}, heure des Émirats',
  'rm.goMh': 'Cliquez pour ouvrir la salle, puis laissez la page ouverte.',
  'rm.goAq': 'Cliquez pour ouvrir le site, puis « Auctions » et « Join Live Auction ». Laissez la salle ouverte.',
  'rm.openMh': 'Ouvrir la salle',
  'rm.openAq': 'Ouvrir le site',
  'rm.sampleT': 'Exemple · {title}',
  'rm.t': 'Rappel des ventes en salle',
  'rm.d': "Une notification au début de chaque vente en salle de Marhaba et d'Al Qaryah.",
  'rm.next': 'Prochaine : {house}, {when} (heure des Émirats)',
  'rm.none': "Aucune vente en salle annoncée pour l'instant.",
  'rm.sample': 'Voir un exemple',
  'rm.hint': "Rien ne s'affiche ? Autorisez les notifications de votre navigateur dans les réglages de votre ordinateur.",
};
