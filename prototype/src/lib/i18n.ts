// Interface text in English (default), French and Arabic (right to left).
// Rubik covers Arabic (styles/fonts-ar.css); the layout uses logical CSS properties, so it mirrors without rewriting.
// Arabic keeps Latin digits, as UAE apps do; counts take Arabic plural forms: {n|one:…|two:…|few:…|many:…|other:…}.

import { EN_S, FR_S } from './i18n-site';
import { EN_P, FR_P } from './i18n-pro';
import { EN_A, FR_A } from './i18n-acct';
import { EN_U, FR_U } from './i18n-auth';
import { AR_CORE } from './i18n-ar-core';
import { AR_S } from './i18n-ar-site';
import { AR_P } from './i18n-ar-pro';
import { AR_A } from './i18n-ar-acct';
import { AR_U } from './i18n-ar-auth';

export type Lang = 'en' | 'fr' | 'ar';
export const LANGS: Lang[] = ['en', 'fr', 'ar'];
export const isRtl = (lang: Lang) => lang === 'ar';

const en = {
  skip: 'Skip to content',
  house: 'Emirates Auction',
  'nav.main': 'Main',
  'nav.sales': 'Sales',
  'nav.watchlist': 'Watchlist',
  'nav.alerts': 'Alerts',
  'nav.pricing': 'Pricing',
  'lang.label': 'Language',
  'search.label': 'Search this sale',
  'search.ph': 'Search make, model or lot',
  'search.open': 'Search',
  'search.close': 'Close search',
  'plan.pro': 'Pro',
  'plan.label': 'Your account, {plan} plan',
  soon: 'Not in this prototype yet.',
  'foot.tag': 'Car auction insights',
  'foot.legal': 'Indicative estimates. Independent service, not affiliated with auction houses.',
  'foot.proto': 'Prototype with sample data: no real cars, prices or payments.',

  'sale.crumb': 'Upcoming sales',
  'sale.name': 'Online car sale',
  'sale.kicker': 'Emirates Auction · Online',
  'sale.meta': 'Emirates Auction · online sale · lots close one by one',
  'sale.live': 'Live',
  'stat.cars': 'Cars',
  'stat.good': 'Good deals',
  'stat.fair': 'Fair',
  'stat.risky': 'Risky',
  'stat.next': 'Next close',

  'list.count': '{n} cars',
  'list.count1': '1 car',
  'list.of': '{n} of {total}',
  'list.empty': 'No car matches these filters.',
  'list.clear': 'Clear the filters',
  'list.bids': '{n} bids',
  'list.lot': 'Lot {id}',
  'list.closed': 'Closed',

  'sort.label': 'Sort',
  'sort.title': 'Sort the cars',
  'sort.deal': 'Best deal',
  'sort.end': 'Ending soon',
  'sort.price': 'Price',
  'sort.priceAsc': 'Lowest price',
  'sort.priceDesc': 'Highest price',

  'f.title': 'Filters',
  'f.reset': 'Reset',
  'f.show': 'Show {n} cars',
  'f.show1': 'Show 1 car',
  'f.close': 'Close',
  'f.score': 'Score',
  'f.make': 'Make',
  'f.allMakes': 'All makes ({n})',
  'f.fewerMakes': 'Fewer makes',
  'f.year': 'Year',
  'f.from': 'From',
  'f.to': 'To',
  'f.any': 'Any',
  'f.km': 'Mileage',
  'f.kmUpTo': 'Up to {km}',
  'f.budget': 'Budget (current bid)',
  'f.budgetUpTo': 'Up to {aed}',
  'f.specs': 'Specs',
  'f.remove': 'Remove filter: {label}',
  'tag.yearFrom': 'From {y}',
  'tag.yearTo': 'Up to {y}',
  'tag.yearRange': '{a}–{b}',
  'tag.km': 'Up to {km}',
  'tag.budget': 'Bid up to {aed}',

  'specs.GCC': 'GCC',
  'specs.US': 'US',
  'specs.JP': 'Japan',
  'specs.OTHER': 'Other',
  'band.good': 'Good deal',
  'band.fair': 'Fair',
  'band.risky': 'Risky',
  'bandShort.good': 'Good',
  'bandShort.fair': 'Fair',
  'bandShort.risky': 'Risky',
  'score.aria': 'Score {score} out of 100, {band}',

  'watch.on': 'Watch {name}',
  'watch.off': 'Stop watching {name}',
  'watch.added': 'Added to your watchlist.',
  'watch.removed': 'Removed from your watchlist.',

  'car.back': 'Back to the sale',
  'car.backShort': 'Online car sale',
  'car.lot': 'Lot {id}',
  'car.share': 'Share',
  'car.copied': 'Link copied.',
  'car.copyFail': 'Copying is not available here.',
  'car.watch': 'Watch',
  'car.watching': 'Watching',
  'car.currentBid': 'Current bid',
  'car.endsIn': 'Ends in',
  'car.bidSteps': '{n} bids · steps of {aed}',
  'car.endsAt': 'Closes at {time}, UAE time',
  'car.photoLabel': '{name}, {view} (illustration)',

  'g.side': 'side',
  'g.front': 'front',
  'g.rear': 'rear',
  'g.interior': 'interior',
  'g.odo': 'odometer',
  'g.prev': 'Previous photo',
  'g.next': 'Next photo',
  'g.show': 'Show the {view} photo',
  'g.count': '{i} / {n}',
  'g.label': 'Photos',

  'v.title': 'Verdict',
  'v.maxBid': 'Max bid',
  'v.maxHint': 'keeps a 10% margin',
  'v.profit': 'Est. profit',
  'v.profitAt': 'at {aed}',
  'v.score': 'Score',
  'v.conf': 'Confidence',
  'v.confHint': '{c} listings · {s} sales',
  'conf.high': 'High',
  'conf.medium': 'Medium',
  'conf.low': 'Low',
  'v.ladder': 'Price ladder · AED',
  'lad.bid': 'Bid',
  'lad.max': 'Max',
  'lad.likely': 'Likely',
  'lad.resale': 'Resale',
  'v.ladderAria': 'Current bid {bid}, max bid {max}, likely price {likely}, resale value {resale}',
  'v.room': '{aed} of headroom before your max bid',
  'v.atMax': 'The bid has reached your max bid',
  'v.overMax': 'The bid is {aed} above your max bid',
  'adv.good': 'Bid up to {max}. If it sells around {likely}, you would make about {profit} after all costs.',
  'adv.thin': 'Thin margin. Bid up to {max}: at the likely price of {likely}, you would make about {profit} after costs.',
  'adv.above': 'It will probably sell above your max bid of {max}. Only bid while it stays below.',
  'adv.loss': 'At the likely price of {likely}, you would lose about {loss} after costs. We would let this one go.',
  'adv.over': 'The bid is already above your max of {max}. We would let this one go.',
  'act.alert': 'Alert me near {aed}',
  'act.alertSet': 'Alert set: we will tell you when the bid nears {aed}.',
  'act.alertEnd': 'Tell me the final price',
  'act.alertEndSet': 'Alert set: we will tell you the final price of this lot.',
  'act.open': 'Open the lot on Emirates Auction',
  'act.openToast': 'In the real service, this opens the lot on the auction house website.',

  'd.title': 'Car details',
  'd.year': 'Year',
  'd.km': 'Mileage',
  'd.specs': 'Specs',
  'd.engine': 'Engine',
  'd.gearbox': 'Gearbox',
  'd.auto': 'Automatic',
  'd.drive': 'Drive',
  'drive.4wd': '4WD',
  'drive.awd': 'All-wheel drive',
  'drive.fwd': 'Front-wheel drive',
  'drive.rwd': 'Rear-wheel drive',
  'd.body': 'Body',
  'body.suv': 'SUV',
  'body.sedan': 'Sedan',
  'body.pickup': 'Pickup',
  'body.coupe': 'Coupe',
  'd.seats': '{n} seats',
  'd.hp': '{n} hp',
  'd.paint': 'Colour',
  'd.owners': 'Owners',
  'd.service': 'Service history',
  'service.full': 'Full, at the dealer',
  'service.partial': 'Partial',
  'service.none': 'None shown',
  'd.keys': 'Keys',
  'd.location': 'Location',
  'd.yard': '{city} yard',
  'd.report': 'Condition report',
  'd.reportSrc': 'From the auction house listing.',
  'd.reportNone': 'No damage or defect reported.',

  'paint.pearl': 'Pearl white',
  'paint.white': 'White',
  'paint.silver': 'Silver',
  'paint.graphite': 'Graphite',
  'paint.grey': 'Dark grey',
  'paint.black': 'Black',
  'paint.blue': 'Blue',
  'paint.steel': 'Steel blue',
  'paint.red': 'Red',
  'paint.beige': 'Beige',
  'paint.green': 'Green',
  'paint.yellow': 'Yellow',
  'city.dubai': 'Dubai',
  'city.sharjah': 'Sharjah',
  'city.abudhabi': 'Abu Dhabi',
  'seller.dealer': 'Dealer',
  'seller.private': 'Private',

  'b.title': 'How we got these numbers',
  'b.resale': 'Resale value',
  'b.resaleHow': 'Median of {n} comparable listings, adjusted for mileage and condition.',
  'b.likely': 'Likely hammer price',
  'b.likelyHow': 'Based on {n} similar cars sold at auction in the last 90 days.',
  'b.compsCap': 'Comparable listings',
  'b.salesCap': 'Similar past sales',
  'th.listing': 'Listing',
  'th.year': 'Year',
  'th.km': 'Mileage',
  'th.listed': 'Listed',
  'th.price': 'Price',
  'th.date': 'Date',
  'th.lot': 'Lot',
  'th.hammer': 'Hammer price',
  'b.days': '{n} days',
  'b.more': 'Show {n} more',
  'b.less': 'Show less',
  'b.costs': 'Costs to plan',
  'fee.auction': 'Auction house fees',
  'fee.auctionHint': "Buyer's fee and admin",
  'fee.repairs': 'Estimated repairs',
  'fee.repairsNone': 'None expected',
  'fee.transfer': 'Ownership transfer',
  'fee.transferHint': 'Registration and inspection',
  'fee.transport': 'Transport',
  'fee.transportHint': '{city} yard to Dubai',
  'fee.transportLocal': 'Within Dubai',
  'fee.total': 'Total costs',
  'b.math': 'The math',
  'm.resale': 'Resale value',
  'm.likely': 'Likely price',
  'm.costs': 'Costs',
  'm.profit': 'Est. profit',
  'm.rule': 'Max bid = the highest price that still leaves a 10% margin after costs: {aed}.',
  'b.deposit': 'Deposit to bid',
  'b.depositHow': 'Blocked on your card before you can bid on this lot, released if you do not win.',

  'rep.tyres': 'Tyres, set of 4',
  'rep.rearBumper': 'Rear bumper respray',
  'rep.frontBumper': 'Front bumper repair',
  'rep.dent': 'Paintless dent repair',
  'rep.windscreen': 'Windscreen',
  'rep.brakes': 'Brake pads and discs',
  'rep.service': 'Full service',
  'rep.suspension': 'Suspension bushes',
  'rep.battery': 'Battery',
  'rep.ac': 'A/C regas',
  'rep.regional': 'Radio and navigation setup for the UAE',
  'rpt.tyres': 'Tyres worn: replace within about 5,000 km.',
  'rpt.rearBumper': 'Minor scratches on the rear bumper.',
  'rpt.frontBumper': 'Scuffs on the front bumper.',
  'rpt.dent': 'Small dent on the rear door.',
  'rpt.windscreen': 'Crack across the windscreen.',
  'rpt.brakes': 'Brakes due soon.',
  'rpt.service': 'Service overdue.',
  'rpt.suspension': 'Worn suspension bushes.',
  'rpt.battery': 'Weak battery.',
  'rpt.ac': 'A/C not cooling well.',
  'rpt.regional': 'US radio and navigation need a UAE setup.',

  'w.title': 'Watch-outs',
  'w.none': 'Nothing worrying found.',
  'w.over.t': 'Already above your max bid',
  'w.over.d': 'At the current bid, the margin after costs is under 10%.',
  'w.above.t': 'May sell above your max bid',
  'w.above.d': 'The likely price ({likely}) is above your max bid ({max}).',
  'w.us.t': 'US specs',
  'w.us.d': 'Imported from the US: it resells for less in the UAE, and buyers will ask for its title history (accident, flood).',
  'w.import.t': 'Japanese specs',
  'w.import.d': 'Imported: fewer buyers, and some parts take longer to find.',
  'w.km.t': 'High mileage',
  'w.km.d': '{km}: buyers negotiate harder above 150,000 km.',
  'w.damage.t': 'Damage reported',
  'w.damage.d': '{list} Included in the repair estimate.',
  'w.tyres.t': 'Tyres to replace',
  'w.tyres.d': 'Worn tyres: {aed} included in the repair estimate.',
  'w.climb.t': 'The price can climb',
  'w.climb.d': 'A similar car sold for {aed} on {date}, close to your max bid.',
  'w.conf.t': 'Few comparables',
  'w.conf.d': 'Only {c} listings and {s} past sales: treat these estimates with care.',
  'w.service.t': 'No service history',
  'w.service.d': 'Ask for the service records before bidding, and plan for a full service.',
  'ok.title': 'Checked',
  'ok.gcc': 'GCC specs',
  'ok.service': 'Full service history',
  'ok.owner': 'One owner',
  'ok.noDamage': 'No damage reported',
  ...EN_S,
  ...EN_P,
  ...EN_A,
  ...EN_U,
} as const;

export type Key = keyof typeof en;

const fr: Record<Key, string> = {
  skip: 'Aller au contenu',
  house: 'Emirates Auction',
  'nav.main': 'Principal',
  'nav.sales': 'Ventes',
  'nav.watchlist': 'Suivis',
  'nav.alerts': 'Alertes',
  'nav.pricing': 'Tarifs',
  'lang.label': 'Langue',
  'search.label': 'Rechercher dans la vente',
  'search.ph': 'Marque, modèle ou lot',
  'search.open': 'Rechercher',
  'search.close': 'Fermer la recherche',
  'plan.pro': 'Pro',
  'plan.label': 'Votre compte, formule {plan}',
  soon: "Pas encore dans cette maquette.",
  'foot.tag': 'Car auction insights',
  'foot.legal': 'Estimations indicatives. Service indépendant, non affilié aux maisons de vente.',
  'foot.proto': "Maquette avec des données d'exemple : aucune vraie voiture, aucun vrai prix, aucun paiement.",

  'sale.crumb': 'Ventes à venir',
  'sale.name': 'Vente de voitures en ligne',
  'sale.kicker': 'Emirates Auction · En ligne',
  'sale.meta': 'Emirates Auction · vente en ligne · les lots ferment un par un',
  'sale.live': 'En direct',
  'stat.cars': 'Voitures',
  'stat.good': 'Bonnes affaires',
  'stat.fair': 'Correctes',
  'stat.risky': 'Risquées',
  'stat.next': 'Prochaine clôture',

  'list.count': '{n} voitures',
  'list.count1': '1 voiture',
  'list.of': '{n} sur {total}',
  'list.empty': 'Aucune voiture ne correspond à ces filtres.',
  'list.clear': 'Effacer les filtres',
  'list.bids': '{n} offres',
  'list.lot': 'Lot {id}',
  'list.closed': 'Terminée',

  'sort.label': 'Trier',
  'sort.title': 'Trier les voitures',
  'sort.deal': 'Meilleure affaire',
  'sort.end': "Fin d'enchère",
  'sort.price': 'Prix',
  'sort.priceAsc': 'Prix le plus bas',
  'sort.priceDesc': 'Prix le plus haut',

  'f.title': 'Filtres',
  'f.reset': 'Effacer',
  'f.show': 'Voir {n} voitures',
  'f.show1': 'Voir 1 voiture',
  'f.close': 'Fermer',
  'f.score': 'Score',
  'f.make': 'Marque',
  'f.allMakes': 'Toutes les marques ({n})',
  'f.fewerMakes': 'Moins de marques',
  'f.year': 'Année',
  'f.from': 'De',
  'f.to': 'À',
  'f.any': 'Toutes',
  'f.km': 'Kilométrage',
  'f.kmUpTo': "Jusqu'à {km}",
  'f.budget': 'Budget (enchère actuelle)',
  'f.budgetUpTo': "Jusqu'à {aed}",
  'f.specs': 'Normes',
  'f.remove': 'Retirer le filtre : {label}',
  'tag.yearFrom': 'Dès {y}',
  'tag.yearTo': "Jusqu'à {y}",
  'tag.yearRange': '{a}–{b}',
  'tag.km': "Jusqu'à {km}",
  'tag.budget': "Enchère jusqu'à {aed}",

  'specs.GCC': 'GCC',
  'specs.US': 'US',
  'specs.JP': 'Japon',
  'specs.OTHER': 'Autres',
  'band.good': 'Bonne affaire',
  'band.fair': 'Correcte',
  'band.risky': 'Risquée',
  'bandShort.good': 'Bonne',
  'bandShort.fair': 'Correcte',
  'bandShort.risky': 'Risquée',
  'score.aria': 'Score {score} sur 100, {band}',

  'watch.on': 'Suivre {name}',
  'watch.off': 'Ne plus suivre {name}',
  'watch.added': 'Ajoutée à vos suivis.',
  'watch.removed': 'Retirée de vos suivis.',

  'car.back': 'Retour à la vente',
  'car.backShort': 'Vente de voitures en ligne',
  'car.lot': 'Lot {id}',
  'car.share': 'Partager',
  'car.copied': 'Lien copié.',
  'car.copyFail': "La copie n'est pas disponible ici.",
  'car.watch': 'Suivre',
  'car.watching': 'Suivie',
  'car.currentBid': 'Enchère actuelle',
  'car.endsIn': 'Fin dans',
  'car.bidSteps': '{n} offres · paliers de {aed}',
  'car.endsAt': 'Clôture à {time}, heure des Émirats',
  'car.photoLabel': '{name}, vue {view} (illustration)',

  'g.side': 'de profil',
  'g.front': 'avant',
  'g.rear': 'arrière',
  'g.interior': 'intérieure',
  'g.odo': 'du compteur',
  'g.prev': 'Photo précédente',
  'g.next': 'Photo suivante',
  'g.show': 'Afficher la vue {view}',
  'g.count': '{i} / {n}',
  'g.label': 'Photos',

  'v.title': 'Verdict',
  'v.maxBid': 'Enchère max',
  'v.maxHint': 'garde 10 % de marge',
  'v.profit': 'Profit estimé',
  'v.profitAt': 'à {aed}',
  'v.score': 'Score',
  'v.conf': 'Confiance',
  'v.confHint': '{c} annonces · {s} ventes',
  'conf.high': 'Élevée',
  'conf.medium': 'Moyenne',
  'conf.low': 'Faible',
  'v.ladder': 'Échelle des prix · AED',
  'lad.bid': 'Enchère',
  'lad.max': 'Max',
  'lad.likely': 'Probable',
  'lad.resale': 'Revente',
  'v.ladderAria': 'Enchère actuelle {bid}, enchère max {max}, prix probable {likely}, valeur de revente {resale}',
  'v.room': '{aed} de marge avant votre enchère max',
  'v.atMax': "L'enchère a atteint votre maximum",
  'v.overMax': "L'enchère dépasse votre maximum de {aed}",
  'adv.good': "Enchérissez jusqu'à {max}. Si elle part vers {likely}, vous gagnerez environ {profit}, tous frais compris.",
  'adv.thin': "Marge faible. Enchérissez jusqu'à {max} : au prix probable de {likely}, vous gagnerez environ {profit} après frais.",
  'adv.above': "Elle partira sans doute au-dessus de votre maximum de {max}. N'enchérissez que tant qu'elle reste en dessous.",
  'adv.loss': 'Au prix probable de {likely}, vous perdriez environ {loss} après frais. Mieux vaut passer votre tour.',
  'adv.over': "L'enchère dépasse déjà votre maximum de {max}. Mieux vaut passer votre tour.",
  'act.alert': "M'alerter vers {aed}",
  'act.alertSet': "Alerte créée : on vous prévient quand l'enchère approche {aed}.",
  'act.alertEnd': 'Me dire le prix final',
  'act.alertEndSet': 'Alerte créée : on vous dira le prix final de ce lot.',
  'act.open': 'Voir le lot sur Emirates Auction',
  'act.openToast': 'Dans le vrai service, ce bouton ouvre le lot sur le site de la maison de vente.',

  'd.title': 'Fiche du véhicule',
  'd.year': 'Année',
  'd.km': 'Kilométrage',
  'd.specs': 'Normes',
  'd.engine': 'Moteur',
  'd.gearbox': 'Boîte',
  'd.auto': 'Automatique',
  'd.drive': 'Transmission',
  'drive.4wd': '4x4',
  'drive.awd': 'Intégrale',
  'drive.fwd': 'Traction',
  'drive.rwd': 'Propulsion',
  'd.body': 'Carrosserie',
  'body.suv': 'SUV',
  'body.sedan': 'Berline',
  'body.pickup': 'Pick-up',
  'body.coupe': 'Coupé',
  'd.seats': '{n} places',
  'd.hp': '{n} ch',
  'd.paint': 'Couleur',
  'd.owners': 'Propriétaires',
  'd.service': "Carnet d'entretien",
  'service.full': 'Complet, chez le concessionnaire',
  'service.partial': 'Partiel',
  'service.none': 'Non fourni',
  'd.keys': 'Clés',
  'd.location': 'Lieu',
  'd.yard': 'Parc de {city}',
  'd.report': "Rapport d'état",
  'd.reportSrc': "D'après l'annonce de la maison de vente.",
  'd.reportNone': 'Aucun dommage ni défaut signalé.',

  'paint.pearl': 'Blanc nacré',
  'paint.white': 'Blanc',
  'paint.silver': 'Argent',
  'paint.graphite': 'Graphite',
  'paint.grey': 'Gris foncé',
  'paint.black': 'Noir',
  'paint.blue': 'Bleu',
  'paint.steel': 'Bleu acier',
  'paint.red': 'Rouge',
  'paint.beige': 'Beige',
  'paint.green': 'Vert',
  'paint.yellow': 'Jaune',
  'city.dubai': 'Dubaï',
  'city.sharjah': 'Charjah',
  'city.abudhabi': 'Abou Dabi',
  'seller.dealer': 'Pro',
  'seller.private': 'Particulier',

  'b.title': 'Le détail du calcul',
  'b.resale': 'Valeur de revente',
  'b.resaleHow': "Médiane de {n} annonces comparables, ajustée selon le kilométrage et l'état.",
  'b.likely': "Prix d'adjudication probable",
  'b.likelyHow': "D'après {n} voitures similaires vendues aux enchères ces 90 derniers jours.",
  'b.compsCap': 'Annonces comparables',
  'b.salesCap': 'Ventes passées similaires',
  'th.listing': 'Annonce',
  'th.year': 'Année',
  'th.km': 'Km',
  'th.listed': 'En ligne',
  'th.price': 'Prix',
  'th.date': 'Date',
  'th.lot': 'Lot',
  'th.hammer': 'Prix adjugé',
  'b.days': '{n} jours',
  'b.more': 'Voir {n} de plus',
  'b.less': 'Voir moins',
  'b.costs': 'Frais à prévoir',
  'fee.auction': 'Frais de la maison de vente',
  'fee.auctionHint': 'Commission acheteur et frais de dossier',
  'fee.repairs': 'Réparations estimées',
  'fee.repairsNone': 'Aucune prévue',
  'fee.transfer': 'Transfert de propriété',
  'fee.transferHint': 'Immatriculation et contrôle',
  'fee.transport': 'Transport',
  'fee.transportHint': 'Du parc de {city} à Dubaï',
  'fee.transportLocal': 'Dans Dubaï',
  'fee.total': 'Total des frais',
  'b.math': 'Le calcul',
  'm.resale': 'Valeur de revente',
  'm.likely': 'Prix probable',
  'm.costs': 'Frais',
  'm.profit': 'Profit estimé',
  'm.rule': 'Enchère max = le prix le plus haut qui laisse encore 10 % de marge après frais : {aed}.',
  'b.deposit': 'Dépôt pour enchérir',
  'b.depositHow': 'Bloqué sur votre carte avant de pouvoir enchérir sur ce lot, libéré si vous ne gagnez pas.',

  'rep.tyres': 'Pneus, jeu de 4',
  'rep.rearBumper': 'Peinture du pare-chocs arrière',
  'rep.frontBumper': 'Réparation du pare-chocs avant',
  'rep.dent': 'Débosselage sans peinture',
  'rep.windscreen': 'Pare-brise',
  'rep.brakes': 'Plaquettes et disques',
  'rep.service': 'Révision complète',
  'rep.suspension': 'Silentblocs de suspension',
  'rep.battery': 'Batterie',
  'rep.ac': 'Recharge de climatisation',
  'rep.regional': 'Radio et navigation aux normes locales',
  'rpt.tyres': "Pneus usés : à changer d'ici 5 000 km environ.",
  'rpt.rearBumper': 'Rayures légères sur le pare-chocs arrière.',
  'rpt.frontBumper': 'Éraflures sur le pare-chocs avant.',
  'rpt.dent': 'Petite bosse sur la portière arrière.',
  'rpt.windscreen': 'Fissure sur le pare-brise.',
  'rpt.brakes': 'Freins à faire prochainement.',
  'rpt.service': 'Révision en retard.',
  'rpt.suspension': 'Silentblocs de suspension usés.',
  'rpt.battery': 'Batterie faible.',
  'rpt.ac': 'Climatisation peu efficace.',
  'rpt.regional': 'Radio et navigation américaines à adapter.',

  'w.title': "Points d'attention",
  'w.none': "Rien d'inquiétant repéré.",
  'w.over.t': 'Déjà au-dessus de votre maximum',
  'w.over.d': "À l'enchère actuelle, la marge après frais passe sous 10 %.",
  'w.above.t': 'Peut partir au-dessus de votre maximum',
  'w.above.d': 'Le prix probable ({likely}) dépasse votre enchère max ({max}).',
  'w.us.t': 'Normes US',
  'w.us.d': 'Importée des États-Unis : elle se revend moins cher aux Émirats, et les acheteurs demanderont son historique (accident, inondation).',
  'w.import.t': 'Normes japonaises',
  'w.import.d': "Importée : moins d'acheteurs, et certaines pièces sont plus longues à trouver.",
  'w.km.t': 'Kilométrage élevé',
  'w.km.d': '{km} : les acheteurs négocient davantage au-delà de 150 000 km.',
  'w.damage.t': 'Dommages signalés',
  'w.damage.d': '{list} Inclus dans les réparations estimées.',
  'w.tyres.t': 'Pneus à changer',
  'w.tyres.d': 'Pneus usés : {aed} inclus dans les réparations estimées.',
  'w.climb.t': 'Le prix peut grimper',
  'w.climb.d': 'Une voiture similaire est partie à {aed} le {date}, près de votre enchère max.',
  'w.conf.t': 'Peu de comparables',
  'w.conf.d': 'Seulement {c} annonces et {s} ventes passées : estimations à prendre avec prudence.',
  'w.service.t': "Pas de carnet d'entretien",
  'w.service.d': "Demandez les factures d'entretien avant d'enchérir, et prévoyez une révision complète.",
  'ok.title': 'Vérifié',
  'ok.gcc': 'Normes GCC',
  'ok.service': "Carnet d'entretien complet",
  'ok.owner': 'Un seul propriétaire',
  'ok.noDamage': 'Aucun dommage signalé',
  ...FR_S,
  ...FR_P,
  ...FR_A,
  ...FR_U,
};

// French: "e-mail" never breaks after its hyphen (a word joiner holds the two halves),
// and : ; ? ! never start a line (a no-break space holds them to the word before).
const french = Object.fromEntries(
  Object.entries(fr).map(([k, v]) => [
    k,
    v
      .replace(/([Ee])-mail/g, '$1-\u2060mail')
      .replace(/ ([:;?!»])/g, '\u00a0$1')
      .replace(/« /g, '«\u00a0'),
  ]),
) as Record<Key, string>;

// Arabic: one file per English source (core, site, Pro). A percentage written in a sentence
// ("10%") is isolated so it reads left to right, like the formatted ones (Fmt.pct).
const arabic = Object.fromEntries(
  Object.entries({ ...AR_CORE, ...AR_S, ...AR_P, ...AR_A, ...AR_U }).map(([k, v]) => [k, v.replace(/\d+(?:\.\d+)?%/g, '\u2066$&\u2069')]),
) as Record<Key, string>;

export type Vars = Record<string, string | number>;
export type T = (key: Key, vars?: Vars) => string;

/** {n|one:…|two:…|few:…|many:…|other:…}: the form for the count n, # standing for n. */
const PLURAL = /\{(\w+)\|([^{}]*)\}/g;

export function makeT(lang: Lang): T {
  const dict: Record<Key, string> = lang === 'fr' ? french : lang === 'ar' ? arabic : en;
  const rules = new Intl.PluralRules(LOCALE[lang]);
  return (key, vars) => {
    const s = dict[key] ?? en[key];
    if (!vars) return s;
    return s
      .replace(PLURAL, (_, k: string, body: string) => {
        const v = vars[k] ?? '';
        const forms = new Map(body.split('|').map((p) => [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)]));
        const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.]/g, ''));
        return (forms.get(rules.select(n)) ?? forms.get('other') ?? '').replace(/#/g, String(v));
      })
      .replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
  };
}

// ---------------------------------------------------------------- numbers and dates

// Arabic as written in the UAE, with Latin digits.
const LOCALE: Record<Lang, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-AE-u-nu-latn' };

export interface Fmt {
  num(n: number): string;
  /** AED 112,000 · 112 000 AED. With sign: +AED 17,900. */
  aed(n: number, sign?: boolean): string;
  /** 121K · 121 k */
  k(n: number): string;
  /** AED 121K · 121 k AED */
  aedK(n: number): string;
  km(n: number): string;
  pct(x: number): string;
  /** A plain share, unsigned and whole: 93% · 93 % */
  share(x: number): string;
  /** A value on the axis of a chart: 140K · 140 k · 140,000 */
  tick(n: number): string;
  date(iso: string): string;
  /** 20:41, in UAE time */
  time(ms: number): string;
  /** Thu 17 Dec · jeu. 17 déc., in UAE time */
  day(ms: number): string;
  /** THU / 17 / DEC, for a date block */
  dayParts(ms: number): { wd: string; d: string; m: string };
  /** Aug · août (a month in UTC, for the price history) */
  month(ms: number): string;
  /** August 2026 · août 2026 */
  monthYear(ms: number): string;
  /** 16 January 2027 · 16 janvier 2027, in UAE time */
  long(ms: number): string;
  /** An unsigned rate with one decimal: 4.1% · 4,1 % */
  rate(x: number): string;
  /** A signed whole percent, for the axis of a chart: −10% · −10 % */
  spct(x: number): string;
  /** A signed number without its unit, for a table: +2,500 · −3,400 */
  signed(n: number): string;
}

export function makeFmt(lang: Lang): Fmt {
  // French groups thousands with a narrow space, which Inter draws almost closed: use a full no-break space.
  const wide = (nfmt: Intl.NumberFormat) => ({ format: (n: number) => nfmt.format(n).replace(/\u202f/g, '\u00a0') });
  const nf = wide(new Intl.NumberFormat(LOCALE[lang]));
  const n1 = wide(new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 }));
  const p1 = wide(new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const sh = wide(new Intl.NumberFormat(LOCALE[lang], { style: 'percent', maximumFractionDigits: 0 }));
  const df = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const tf = new Intl.DateTimeFormat(LOCALE[lang], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' });
  const dayf = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' });
  const wdf = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', timeZone: 'Asia/Dubai' });
  const dnf = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', timeZone: 'Asia/Dubai' });
  const mf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', timeZone: 'Asia/Dubai' });
  const monf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', timeZone: 'UTC' });
  const myf = new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const longf = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' });
  const noDot = (x: string) => x.replace(/\.$/, '');
  const signOf = (n: number, sign?: boolean) => (n < 0 ? '−' : sign && n > 0 ? '+' : '');
  // In Arabic, a signed number or a percentage stays left to right inside the sentence (an isolate),
  // so that "+17,900" does not turn into "17,900+".
  const ar = lang === 'ar';
  const iso = (s: string) => (ar ? `\u2066${s.replace(/[\u200e\u200f\u061c]/g, '')}\u2069` : s);
  const k = (n: number) =>
    lang === 'fr' ? `${n1.format(n / 1000)} k` : ar ? `${n1.format(n / 1000)} ألف` : `${n1.format(n / 1000)}K`;
  return {
    num: (n) => nf.format(n),
    aed: (n, sign) => {
      const s = signOf(n, sign) + nf.format(Math.abs(Math.round(n)));
      if (ar) return `${/^[−+]/.test(s) ? iso(s) : s} درهم`;
      return lang === 'fr' ? `${s} AED` : `${signOf(n, sign)}AED ${nf.format(Math.abs(Math.round(n)))}`;
    },
    k,
    aedK: (n) => (lang === 'fr' ? `${k(n)} AED` : ar ? `${k(n)} درهم` : `AED ${k(n)}`),
    km: (n) => `${nf.format(n)} ${ar ? 'كم' : 'km'}`,
    pct: (x) => {
      const v = x * 100;
      const s = signOf(v, true) + p1.format(Math.abs(v));
      return lang === 'fr' ? `${s} %` : iso(`${s}%`);
    },
    tick: (n) => (ar ? nf.format(n) : k(n)),
    share: (x) => iso(sh.format(x)),
    date: (iso) => df.format(new Date(`${iso}T00:00:00Z`)),
    time: (ms) => tf.format(new Date(ms)),
    day: (ms) => dayf.format(new Date(ms)).replace(/\./g, ''),
    dayParts: (ms) => ({ wd: noDot(wdf.format(new Date(ms))), d: dnf.format(new Date(ms)), m: noDot(mf.format(new Date(ms))) }),
    month: (ms) => noDot(monf.format(new Date(ms))),
    monthYear: (ms) => myf.format(new Date(ms)),
    long: (ms) => longf.format(new Date(ms)),
    rate: (x) => (lang === 'fr' ? `${p1.format(x * 100)} %` : iso(`${p1.format(x * 100)}%`)),
    signed: (n) => {
      const s = signOf(n, true) + nf.format(Math.abs(Math.round(n)));
      return ar ? iso(s) : s;
    },
    spct: (x) => {
      const v = Math.round(x * 100);
      const s = signOf(v, true) + nf.format(Math.abs(v));
      return lang === 'fr' ? `${s} %` : iso(`${s}%`);
    },
  };
}
