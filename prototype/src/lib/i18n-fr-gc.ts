// French text of Gulf Cars Auction (i18n-gc.ts). i18n-fr.ts gathers it.

import type { GcKey } from './i18n-gc';

export const FR_GC: Record<GcKey, string> = {
  'h.gc': 'Gulf Cars Auction',
  'sale.kickerGc': 'Gulf Cars Auction · En présentiel et en ligne',
  'sale.metaGc': 'Gulf Cars Auction · en présentiel en salle à Sharjah, et en ligne · le dimanche, le mardi et le vendredi · les voitures passent une par une',
  'data.gc': 'Voitures de Gulf Cars relues toutes les 30 minutes.',
  'cal.gcUsual': "Gulf Cars vend d'habitude le dimanche, le mardi et le vendredi. Sa prochaine vente s'affiche ici dès qu'elle est annoncée.",
  'h.noStartOnly': "{house} n'en a pas fixé",
  'hb.bidsThere': "Les enchères s'affichent sur le site {house}, avec votre compte",
  'hb.beforeNotePast': 'Les voitures défileront ici dès que la première sera passée.',
  'gc.go': 'Ouvrir Gulf Cars Auction',
  'gc.unknown': "Pas encore d'analyse : sa vente n'est pas annoncée, ou ce n'est pas une voiture.",
  'gc.listNone': "Aucune voiture de cette page n'est dans une vente annoncée. Raynlens les analyse dès que Gulf Cars donne leur date.",
  'hb.off': "N'est pas passée",
  'oc.why.withdrawn': "{house} l'a retirée de la vente avant son passage.",
  'oc.why.back': '{house} la propose de nouveau à la vente.',
  'oc.later': 'Résultat après la vente',
  'oc.laterNote': '{house} ne publie pas le résultat. Raynlens le déduit une dizaine de minutes après la fin de la vente.',
  'w.buyerFee.none': "{house} ne publie aucun frais d'acheteur : aucun n'est compté. Demandez avant d'enchérir.",
  'w.unread.none':
    "{house} ne dit pas quels dommages a cette voiture : ses réparations sont estimées d'après ses autres voitures. Regardez ses photos, ou allez la voir, avant d'enchérir.",
  'b.payGc': '{house} demande {pct} du prix dès que vous gagnez (non remboursables), et le reste sous {days} jours. Après {store} jours, le gardiennage coûte {aed} par jour.',
  'b.depositGc': "Pour enchérir en ligne jusqu'à {max}, elle demande une caution remboursable de {dep}.",
  'by.at.gc': 'Jour de la vente',
  'by.atD.gc': 'Vous avez {d} jours pour payer à partir de la vente, dont une partie le jour même.',
  'by.lateVoid': 'Plus de {n} jours de retard : la vente peut être annulée',
  'by.rule.pay.gc': '{pct} dès que vous gagnez, le reste sous {d} jours. En retard : {store} par jour pendant {more} jours, puis la vente peut être annulée.',
  'by.rule.collect.gc': 'Sous {d} jours après la vente. Ensuite : {store} par jour de gardiennage.',
  'gd.account.gc': "Une caution remboursable de {dep} au moins, en espèces ou par virement local, pour enchérir en ligne jusqu'à {max}.",
  'gd.check.gc': "Allez la voir avant la vente, dans son parc d'Al Sajaa, à Sharjah. Sa page déclare les dommages, sans rapport d'inspection.",
  'gd.bid.gc':
    'En salle à Sharjah ou en ligne, en direct, le dimanche, le mardi et le vendredi. La plus haute enchère gagne une fois acceptée : le voyant est alors vert.',
  'gd.pay.gc':
    "{pct} du prix dès que vous gagnez (non remboursables), le reste sous {d} jours. Aucun frais d'acheteur publié. En retard : {store} par jour pendant {more} jours, puis la vente peut être annulée.",
  'gd.collect.gc': 'Sous {d} jours après la vente. Ensuite : {store} par jour de gardiennage. Les papiers sont remis une fois tout payé.',
};
