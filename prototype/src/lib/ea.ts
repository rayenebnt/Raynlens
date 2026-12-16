// The words Emirates Auction writes on its lot pages (in English), in French and Arabic.
// A value that is not here is shown as the site writes it.

import type { Lang } from './i18n';

type Words = { fr: string; ar: string };

const WORDS: Record<string, Words> = {
  // body
  saloon: { fr: 'Berline', ar: 'صالون' },
  'station wagons': { fr: 'SUV, break', ar: 'ستيشن واجن' },
  'pick-up': { fr: 'Pick-up', ar: 'بيك أب' },
  hatchback: { fr: 'Compacte à hayon', ar: 'هاتشباك' },
  van: { fr: 'Fourgon', ar: 'فان' },
  coupe: { fr: 'Coupé', ar: 'كوبيه' },
  suv: { fr: 'SUV', ar: 'دفع رباعي' },
  // gearbox and fuel
  automatic: { fr: 'Automatique', ar: 'أوتوماتيك' },
  manual: { fr: 'Manuelle', ar: 'عادي' },
  petrol: { fr: 'Essence', ar: 'بنزين' },
  diesel: { fr: 'Diesel', ar: 'ديزل' },
  hybrid: { fr: 'Hybride', ar: 'هايبرد' },
  electric: { fr: 'Électrique', ar: 'كهربائي' },
  // colours
  white: { fr: 'Blanc', ar: 'أبيض' },
  silver: { fr: 'Argent', ar: 'فضي' },
  black: { fr: 'Noir', ar: 'أسود' },
  grey: { fr: 'Gris', ar: 'رمادي' },
  red: { fr: 'Rouge', ar: 'أحمر' },
  blue: { fr: 'Bleu', ar: 'أزرق' },
  'dark blue': { fr: 'Bleu foncé', ar: 'أزرق داكن' },
  gold: { fr: 'Doré', ar: 'ذهبي' },
  maroon: { fr: 'Bordeaux', ar: 'عنابي' },
  orange: { fr: 'Orange', ar: 'برتقالي' },
  green: { fr: 'Vert', ar: 'أخضر' },
  brown: { fr: 'Marron', ar: 'بني' },
  yellow: { fr: 'Jaune', ar: 'أصفر' },
  bronze: { fr: 'Bronze', ar: 'برونزي' },
  beige: { fr: 'Beige', ar: 'بيج' },
  unknown: { fr: 'Inconnue', ar: 'غير معروف' },
  // keys
  'no keys': { fr: 'Aucune', ar: 'لا يوجد' },
  // countries
  japan: { fr: 'Japon', ar: 'اليابان' },
  'united states': { fr: 'États-Unis', ar: 'الولايات المتحدة' },
  germany: { fr: 'Allemagne', ar: 'ألمانيا' },
  'south korea': { fr: 'Corée du Sud', ar: 'كوريا الجنوبية' },
  india: { fr: 'Inde', ar: 'الهند' },
  australia: { fr: 'Australie', ar: 'أستراليا' },
  thailand: { fr: 'Thaïlande', ar: 'تايلاند' },
  'china mainland': { fr: 'Chine', ar: 'الصين' },
  canada: { fr: 'Canada', ar: 'كندا' },
  'united kingdom': { fr: 'Royaume-Uni', ar: 'المملكة المتحدة' },
  mexico: { fr: 'Mexique', ar: 'المكسيك' },
  indonesia: { fr: 'Indonésie', ar: 'إندونيسيا' },
  spain: { fr: 'Espagne', ar: 'إسبانيا' },
  france: { fr: 'France', ar: 'فرنسا' },
  taiwan: { fr: 'Taïwan', ar: 'تايوان' },
  austria: { fr: 'Autriche', ar: 'النمسا' },
  'south africa': { fr: 'Afrique du Sud', ar: 'جنوب أفريقيا' },
  belgium: { fr: 'Belgique', ar: 'بلجيكا' },
  slovakia: { fr: 'Slovaquie', ar: 'سلوفاكيا' },
  'united arab emirates': { fr: 'Émirats arabes unis', ar: 'الإمارات العربية المتحدة' },
  italy: { fr: 'Italie', ar: 'إيطاليا' },
  sweden: { fr: 'Suède', ar: 'السويد' },
  turkey: { fr: 'Turquie', ar: 'تركيا' },
  // important notes
  'without documents': { fr: 'Sans papiers', ar: 'بدون أوراق' },
  'usa imported': { fr: 'Importée des États-Unis', ar: 'وارد أمريكا' },
  'canada imported': { fr: 'Importée du Canada', ar: 'وارد كندا' },
  'european imported': { fr: "Importée d'Europe", ar: 'وارد أوروبا' },
  scrap: { fr: 'Épave', ar: 'سكراب' },
  'scrap without papers': { fr: 'Épave sans papiers', ar: 'سكراب بدون أوراق' },
  'no engine': { fr: 'Sans moteur', ar: 'بدون محرك' },
  accident: { fr: 'Accidentée', ar: 'حادث' },
  'odometer reading is not correct': { fr: 'Le compteur kilométrique est faux', ar: 'قراءة العداد غير صحيحة' },
  'the car was previously canceled by insurance company': {
    fr: "Voiture déjà déclarée perte par une assurance",
    ar: 'سبق إلغاء المركبة من قبل شركة التأمين',
  },
  "this vehicle is salvage, it is sold as is , emirates auction doesn't guarantee; vehicle registration, exporting to any country and it's working condition.": {
    fr: "Véhicule accidenté, vendu en l'état : Emirates Auction ne garantit ni son immatriculation, ni son export, ni son fonctionnement.",
    ar: 'المركبة مستهلكة وتباع بحالتها، ولا تضمن الإمارات للمزادات تسجيلها أو تصديرها أو صلاحيتها للعمل.',
  },
  // features and defects
  'gcc specifications': { fr: 'Spécifications GCC', ar: 'مواصفات خليجية' },
  'brand new': { fr: 'Neuve', ar: 'جديدة' },
  'classic car': { fr: 'Voiture de collection', ar: 'سيارة كلاسيكية' },
  'not working': { fr: 'Ne fonctionne pas', ar: 'لا تعمل' },
  // the sale's conditions
  "conditional on provider's approval": { fr: "Soumise à l'accord du vendeur", ar: 'خاضع لموافقة المزوّد' },
  'to be sold as is where is': { fr: "Vendue en l'état, là où elle se trouve", ar: 'تباع بحالتها الراهنة وفي موقعها' },
  '5% vat will be applied to final auction price': { fr: 'TVA de 5\u00a0% sur le prix final', ar: 'تطبق ضريبة القيمة المضافة \u20665%\u2069 على السعر النهائي' },
  'the vehicle will be delivered by the company recovery only according to the set prices.': {
    fr: 'Livrée uniquement par le dépanneur de la société, à ses tarifs',
    ar: 'يتم تسليم المركبة عن طريق سطحة الشركة فقط وفق الأسعار المحددة',
  },
};

/** A value of the site in the reader's language, or as the site writes it. */
export function siteWord(lang: Lang, value: string): string {
  if (lang === 'en') return value;
  return WORDS[value.trim().toLowerCase()]?.[lang] ?? value;
}

/** True when the value is shown as the site writes it (in English): it then sits in its own direction run. */
export const untranslated = (lang: Lang, value: string) => lang !== 'en' && !WORDS[value.trim().toLowerCase()];
