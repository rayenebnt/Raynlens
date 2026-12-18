// Text of selling the car again: the buyer's discount off the asking price, the insurance paid at purchase, and the costs
// of the resale (lib/money.ts), in the sum, the total cost, the costs of the analysis, the extension and the method
// page. Spread into i18n.ts.

const NB = '\u00a0';

export const EN_SELL = {
  'fee.selling': 'Resale costs',
  'fee.sellingHd': 'To sell it again',
  'fee.insurance': 'Third-party insurance',
  'fee.insuranceHint': 'Estimate: a year, the least the car needs to be registered in your name',
  'fee.prep': 'Preparation for sale',
  'fee.prepCar': 'Estimate: interior cleaning and polishing of a saloon',
  'fee.prepLarge': 'Estimate: interior cleaning and polishing of an SUV, a pick-up or a van',
  'fee.listing': 'Ad on dubizzle',
  'fee.listingHint': '30 days',
  'fee.test': 'RTA test before the sale',
  'fee.testHint': 'Estimate: the test its transfer to the next owner needs',
  'fee.seller': "Seller's transfer fees",
  'fee.sellerHint': 'Estimate: the buyer pays the transfer itself',

  'cx.neg': "Buyer's discount",
  'cx.negD': '{pct} off the asking price: sells for about {aed}',
  'cx.insurance': 'Insurance',
  'cx.prep': 'Preparation',
  'cx.listing': 'Ad',
  'cx.test': 'RTA test',
  'cx.seller': 'Seller fees',

  'm.neg': "Buyer's discount ({pct})",
  'b.resaleNeg': 'Buyers get about {pct} off the asking price: the sum expects the car to sell for about {aed}.',
  'ex.neg': "Buyer's discount",
  'ex.negD': 'About {pct} off the asking price',

  'me.sell.t': 'Selling the car again',
  'me.sell.d':
    'The resale value is a median of asking prices, and a buyer seldom pays the asking price. Selling costs too: the car is prepared, advertised and tested. Every analysis counts these estimates, from published UAE prices, and the insurance the car needs to be registered in your name.',
  'me.sell.table': 'The estimates each analysis counts',
  'me.sell.th.item': 'Item',
  'me.sell.th.amount': 'Amount',
  'me.sell.negV': '{pct} of the resale value',
  'me.sell.negD': 'The typical buyer gets about 8% off the asking price, the best negotiators about 13% (CarSwitch listings, July 2026).',
  'me.sell.insD':
    'The lowest third-party premium Policybazaar lists, for a sample car (prices checked in June 2026); another broker gives 550 to 750 AED for a family saloon. Paid when you buy.',
  'me.sell.prepD': 'Interior cleaning and exterior polishing at a dealer, VAT included: {car} for a saloon, {large} for an SUV, a pick-up or a van.',
  'me.sell.listD': 'The standard price of an ad for 30 days, without managed services.',
  'me.sell.testD': 'From CarSwitch (November 2026); another guide gives 120 to 170 AED for a car over three years old.',
  'me.sell.sellerD': 'About 50 AED, and 20 AED of Knowledge and Innovation fees; the buyer usually pays the transfer itself, 350 to 400 AED.',
  'me.sell.not': 'Not counted: selling at once to a dealer. It costs less to sell, but guides put dealer offers 10 to 30% below a private sale.',
};

export type SellKey = keyof typeof EN_SELL;

export const FR_SELL: Record<SellKey, string> = {
  'fee.selling': 'Frais de revente',
  'fee.sellingHd': 'Pour la revendre',
  'fee.insurance': 'Assurance au tiers',
  'fee.insuranceHint': "Estimation : un an, le minimum pour l'immatriculer à votre nom",
  'fee.prep': 'Préparation à la vente',
  'fee.prepCar': "Estimation : nettoyage intérieur et polissage d'une berline",
  'fee.prepLarge': "Estimation : nettoyage intérieur et polissage d'un SUV, d'un pick-up ou d'un utilitaire",
  'fee.listing': 'Annonce sur dubizzle',
  'fee.listingHint': `30${NB}jours`,
  'fee.test': 'Contrôle RTA avant la vente',
  'fee.testHint': "Estimation : le contrôle qu'exige son transfert au prochain propriétaire",
  'fee.seller': 'Frais du vendeur au transfert',
  'fee.sellerHint': "Estimation : l'acheteur paie le transfert lui-même",

  'cx.neg': 'Négociation',
  'cx.negD': '{pct} sous le prix affiché : vendue environ {aed}',
  'cx.insurance': 'Assurance',
  'cx.prep': 'Préparation',
  'cx.listing': 'Annonce',
  'cx.test': 'Contrôle RTA',
  'cx.seller': 'Frais vendeur',

  'm.neg': 'Négociation ({pct})',
  'b.resaleNeg': 'Les acheteurs obtiennent environ {pct} de remise sur le prix affiché : le calcul compte une vente à environ {aed}.',
  'ex.neg': 'Négociation',
  'ex.negD': 'Environ {pct} sous le prix affiché',

  'me.sell.t': 'Revendre la voiture',
  'me.sell.d':
    "La valeur de revente est une médiane de prix affichés, et un acheteur paie rarement le prix affiché. Revendre coûte aussi : la voiture est préparée, mise en annonce et contrôlée. Chaque analyse compte ces estimations, d'après des prix publiés aux Émirats, ainsi que l'assurance qu'exige son immatriculation à votre nom.",
  'me.sell.table': 'Les estimations que compte chaque analyse',
  'me.sell.th.item': 'Poste',
  'me.sell.th.amount': 'Montant',
  'me.sell.negV': '{pct} de la valeur de revente',
  'me.sell.negD': `L'acheteur type obtient environ 8${NB}% de remise sur le prix affiché, les meilleurs négociateurs environ 13${NB}% (annonces CarSwitch, juillet 2026).`,
  'me.sell.insD':
    "La prime au tiers la plus basse affichée par Policybazaar, pour une voiture type (prix vérifiés en juin 2026) ; un autre courtier indique 550 à 750 AED pour une berline familiale. Payée à l'achat.",
  'me.sell.prepD': 'Nettoyage intérieur et polissage extérieur chez un concessionnaire, TVA comprise : {car} pour une berline, {large} pour un SUV, un pick-up ou un utilitaire.',
  'me.sell.listD': `Le prix normal d'une annonce de 30${NB}jours, sans service géré.`,
  'me.sell.testD': "D'après CarSwitch (novembre 2026) ; un autre guide indique 120 à 170 AED pour une voiture de plus de trois ans.",
  'me.sell.sellerD': "Environ 50 AED, et 20 AED de frais Knowledge and Innovation ; l'acheteur paie en général le transfert lui-même, 350 à 400 AED.",
  'me.sell.not': `Non compté : vendre tout de suite à un marchand. La vente coûte moins, mais les guides placent ses offres 10 à 30${NB}% sous une vente entre particuliers.`,
};
