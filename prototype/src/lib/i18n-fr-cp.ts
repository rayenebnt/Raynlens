// French text of Copart (i18n-cp.ts). i18n-fr.ts gathers it.

import type { CpKey } from './i18n-cp';

const NB = '\u00a0';

export const FR_CP: Record<CpKey, string> = {
  'h.cp': 'Copart',
  'h.cpShort': 'Copart',
  'sale.kickerCp': 'Copart · En ligne',
  'sale.metaCp': "Copart · en ligne, les voitures passent une par une · voitures sinistrées le lundi, d'occasion le mardi · voitures aux Émirats seulement",
  'h.saleLblOnline': 'Vente en ligne',
  'h.noPrebid': "Personne n'a encore fait d'offre en ligne",
  'h.noPrebidRead': 'Aucune offre en ligne, vérifié {when}',
  'h.prebidLast': 'lue {when}, avant la vente',
  'h.prebidRead': 'lue {when}',
  'pk.g.goodOnline': "Une marge d'environ 10 % ou plus à l'offre en ligne.",
  'hb.joinCp': 'Sur le site {house}, avec votre compte : choisissez la vente en cours.',
  'hb.boardOn': 'Vente en ligne {house}, {day}',
  'hb.inHallOn': 'Les enchères se font en direct, en ligne',
  'hb.bidOn': 'Enchère en direct',
  'hb.whatGreenDOn': "« Pure Sale », le vendeur n'a fixé aucun minimum. La plus haute enchère l'emporte.",
  'hb.whatNotDOn': '« On Reserve », le vendeur a fixé un minimum. En dessous, il peut refuser, même si votre enchère est la plus haute.',
  'hb.whatWhoOn': "C'est {house} qui l'affiche sous le nom de la voiture. Raynlens le recopie en direct, sans rien calculer.",
  'data.cp': 'Voitures de Copart : dernière lecture {when}.',
  'data.cpWait': 'Voitures de Copart pas encore lues.',
  'fd.turn.t': `Vente en ligne dans {n}${NB}min`,
  'fd.turn.d': '{name} · {lot}, {house}. {price} {bid}, enchère max {max}.',
  'say.goodOnline': "L'offre en ligne laisse une bonne marge : pendant la vente, vous pouvez monter jusqu'à {aed} de plus.",
  'say.thinOnline': "Marge faible : pendant la vente, ne montez pas de plus de {aed} au-dessus de l'offre en ligne.",
  'say.overOnline': "L'offre en ligne dépasse votre maximum de {aed} : la marge tombe sous 10 %. Mieux vaut passer votre tour.",
  'say.earlyOnline': "L'offre en ligne est encore loin du prix final : les enchères de la vente en décideront.",
  'say.endedOnline': "Vente terminée : ce verdict portait sur l'offre en ligne.",
  'us.overOnline': "L'offre en ligne dépasse de {aed} le prix habituel de cette voiture aux enchères. Mieux vaut passer votre tour.",
  'w.early.online': "Les enchères continuent à la vente. Le verdict est donné à l'offre en ligne et se dégrade quand les enchères montent : fiez-vous à l'enchère max.",
  'w.over.online': "À l'offre en ligne, la marge après frais passe sous 10 %.",
  'win.cp': 'Si votre enchère est la plus haute et atteint le minimum du vendeur. En dessous, le vendeur décide après la vente.',
  'w.totalled.t': 'Voiture sinistrée',
  'w.totalled.d': '{house} la vend comme « salvage », une perte totale : la réparer coûte en général plus de la moitié de sa valeur. Réparée, elle se revend aussi moins cher.',
  'w.conf.totalled': 'Voiture sinistrée : ses réparations, et son prix une fois réparée, sont incertains.',
  'vn.totalled': "Voiture sinistrée : cette valeur est celle d'une voiture sans accident. Réparée, elle se revend moins cher : la confiance est faible.",
  'tc.repHalf': 'Voiture très abîmée : Raynlens compte la moitié de sa valeur en réparations.',
  'tc.repLeast': 'Voiture très abîmée : au moins ce que demandent ses dommages déclarés, souvent plus.',
  'rp.half':
    "Aux Émirats, une voiture est une perte totale quand la réparer coûte plus de la moitié de sa valeur. {house} vend celle-ci comme telle : Raynlens compte la moitié de sa valeur. Faites-la examiner avant d'enchérir.",
  'rp.least':
    "Aux Émirats, une voiture est une perte totale quand la réparer coûte plus de la moitié de sa valeur. {house} vend celle-ci comme telle : Raynlens compte ce que demandent ses dommages déclarés, un minimum. Faites-la examiner avant d'enchérir.",
  'rp.declared': 'Les dommages que déclare {house}',
  'fee.cpAdmin': 'Frais acheteur de Copart',
  'fee.cpAdminHint': 'Son barème publié pour moins de 18 voitures par an payées par virement, enchère en ligne et TVA comprises',
  'fee.cpLot': 'Sortie du parc',
  'fee.cpTitle': 'Frais de papiers',
  'fee.cpHint': 'Barème publié par Copart, TVA comprise',
  'cp.deposit': "Pour enchérir jusqu'à {max}, Copart demande une adhésion ({fee} par an) et un dépôt de {dep}.",
  'cp.pay': 'Payez le tout sous {d} jours ouvrés, celui de la vente compris. En retard : {late} par voiture.',
  'by.at.cp': 'Jour de la vente',
  'by.atD.cp': 'Vous avez {d} jours ouvrés pour payer, celui de la vente compris.',
  'by.rule.pay.cp': 'Sous {d} jours ouvrés, celui de la vente compris. En retard : {late}.',
  'by.rule.collect.cp': 'Son parc garde la voiture gratuitement {d} jours. Ensuite : à partir de {store} par jour.',
  'cp.go': 'Ouvrir Copart',
  'cp.open': "Ouvrez une vente, puis l'une de ses voitures, sur {house} : l'analyse s'affiche ici.",
  'cp.join': 'Choisissez une vente en cours sur cette page : Raynlens la suit seul.',
  'cp.english': 'Raynlens lit les pages de {house} en anglais : affichez cette page en anglais, sans la traduire.',
  // the guide
  'gd.account.dCp': "Ici, l'adhésion est payante. Un dépôt s'y ajoute : il fixe jusqu'où vous pouvez enchérir.",
  'gd.account.cp': "{fee} par an, et un dépôt de {dep} pour enchérir jusqu'à {max}.",
  'gd.check.cp':
    "Le lundi, des voitures sinistrées ; le mardi, des voitures d'occasion de banques et de tribunaux. La page de chaque voiture déclare ses dommages, et si elle démarre et roule, sans rapport d'inspection.",
  'gd.bid.cp':
    "En ligne, en direct : les voitures passent une par une. Vous pouvez faire une offre avant, jusqu'à 30 minutes avant la vente. « Pure Sale » : la plus haute enchère gagne. Sous le minimum du vendeur, c'est lui qui décide.",
  'gd.pay.cp':
    'Sous {d} jours ouvrés, celui de la vente compris, avec des frais selon le prix. En retard : {late} par voiture. Toujours impayée après {lost} jours : la voiture est remise en vente et vous devez {fine} de son prix, au moins {min}.',
  'gd.collect.cp':
    'Son parc garde la voiture gratuitement {d} jours, puis à partir de {store} par jour. Retrait du lundi au jeudi de 9 h à 16 h, le vendredi de 8 h à 11 h.',
};
