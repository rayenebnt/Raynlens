// Text of the reminder of the sales in the hall (extension/remind.ts): the notification the browser shows as a sale starts,
// and its block in the side panel; with it the names of those houses and halls, said everywhere else too. The extension's
// worker loads this file alone, without the rest of the texts. Spread into the main dictionaries of i18n.ts.

export const EN_RM = {
  // the houses that sell in the hall, and their halls
  'h.mhShort': 'Marhaba',
  'h.aqShort': 'Al Qaryah',
  'h.sajaa': 'Al Sajaa (Sharjah)',
  'h.ind2': 'Industrial Area 2 (Sharjah)',
  // the notification: its title as the sale starts, or once it is under way (short: a browser cuts it at about 40 letters)
  'rm.starts': '{house}: the sale is starting',
  'rm.on': '{house}: sale under way',
  // its first line
  'rm.cars': '{n|one:# car|other:# cars}',
  'rm.since': 'Since {time}, UAE time',
  // then what a click opens: Marhaba's live room, or Al Qaryah's site, whose menu (in English) leads to its own
  'rm.goMh': 'Click to open the live room, then leave the page open.',
  'rm.goAq': 'Click to open the site, then “Auctions” and “Join Live Auction”. Leave the room open.',
  'rm.openMh': 'Open the live room',
  'rm.openAq': 'Open the site',
  'rm.sampleT': 'Example · {title}',
  // the side panel
  'rm.t': 'Hall sale reminder',
  'rm.d': 'A notification as each Marhaba or Al Qaryah hall sale starts.',
  'rm.next': 'Next: {house}, {when} (UAE time)',
  'rm.none': 'No hall sale announced for now.',
  'rm.sample': 'See an example',
  'rm.hint': "Nothing shows? Allow your browser's notifications in your computer's settings.",
} as const;

export type RmKey = keyof typeof EN_RM;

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
