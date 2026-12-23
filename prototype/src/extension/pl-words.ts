// The words PLC Auction's pages say of a car, in the English the Raynlens site knows them by (lib/ea.ts). Its pages are in
// eleven languages, and leave some of the words as the selling house wrote them, in English: those are read in English and
// in French; in the other languages, only the words that can be nothing else.

type Words = readonly (readonly [RegExp, string])[];

/** Lower case, the accents of Latin letters left out, one space between words. */
export const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2019\u02bc]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const oneOf =
  (words: Words) =>
  (said: string | null | undefined): string | null => {
    const text = plain(said ?? '');
    return text ? (words.find(([re]) => re.test(text))?.[1] ?? null) : null;
  };

/** The body of a car; that of a motorbike, a truck or a machine too, so that it is not taken for a car. */
export const bodyOf = oneOf([
  [/pick ?-?up|пикап|пікап|بيك ?أب/, 'Pickup'],
  [/^(?:motor ?(?:bike|cycle)|moto(?:cicleta)?\b|motorrad)|мотоцикл|دراجة/, 'Motorcycle'],
  [/^(?:mini)?(?:bus|autobus|autocar)\b|автобус|حافلة/, 'Bus'],
  [/^(?:semi-?)?(?:trailers?|remorques?)\b|прицеп|причіп|مقطورة/, 'Trailer'],
  [/\btrucks?\b|^(?:camions?|lorry|lkw)\b|грузов|вантажн|شاحنة/, 'Truck'],
  [/^(?:sedans?|saloon|berline|limousine)\b|седан|سيدان|صالون/, 'Sedan'],
  [/^(?:suv|crossover|4x4|tout-?terrain|todoterreno)\b|внедорож|позашляхов|кроссовер|кросовер|دفع رباعي/, 'SUV'],
  [/^(?:hatchback|bicorps|compacte)\b|хэтчбек|хетчбек|هاتشباك/, 'Hatchback'],
  [/^coupe\b|(?:^|\s)купе|كوبيه/, 'Coupe'],
  [/^(?:minivan|monospace|mpv)\b|минив[эе]н|мінівен|ميني ?فان/, 'Minivan'],
  [/^(?:wagon|station wagon|estate|break|familiar|kombi)\b|универсал|універсал/, 'Wagon'],
  [/^(?:van|fourgon(?:nette)?|cargo(?: van)?|furgoneta)\b|фургон|(?:^|\s)فان/, 'Van'],
  [/^(?:cabriolet|convertible|decapotable|roadster)\b|кабриолет|кабріолет|مكشوفة/, 'Convertible'],
]);

export const fuelOf = oneOf([
  [/hybrid|hibrid|гибрид|гібрид|هجين|هايبرد/, 'Hybrid'],
  [/^(?:petrol|gasoline|gas|essence|benzin\p{L}*|gasolina)$|^бензин|^بنزين/u, 'Petrol'],
  [/^(?:diesel|gazole|gasoil)$|^дизел|^ديزل/, 'Diesel'],
  [/^(?:electri|elektr)|^электр|^електр|^كهربائ/, 'Electric'],
]);

export const gearboxOf = oneOf([
  [/^(?:auto(?!mobil)|boite auto)|^автомат|^[أا]وتوماتيك/, 'Automatic'],
  [/^(?:manu|boite manu|schalt)|^механ|^ручн|^يدوي/, 'Manual'],
]);

export const colorOf = oneOf([
  [/^(?:white|blanc(?:he)?|blanco|weiss)$|^бел|^біл|^أبيض/, 'White'],
  [/^(?:black|noire?|negro|schwarz)$|^ч[её]рн|^чорн|^أسود/, 'Black'],
  [/^(?:silver|argente?e?|plata|plateado|silber)$|^серебр|^срібл|^فضي/, 'Silver'],
  [/^(?:gr[ea]y|grise?|grau|gray)$|^сер(?:ый|ая)|^сір|^رمادي/, 'Grey'],
  [/^(?:red|rouge|rojo|rot)$|^красн|^червон|^أحمر/, 'Red'],
  [/^(?:blue|bleue?|azul|blau)$|^син|^أزرق/, 'Blue'],
  [/^(?:green|verte?|verde|grun)$|^зел[её]н|^أخضر/, 'Green'],
  [/^(?:brown|brune?|marron|braun)$|^коричн|^بني$/, 'Brown'],
  [/^(?:beige)$|^бежев|^بيج/, 'Beige'],
  [/^(?:gold(?:en)?|doree?|or|dorado)$|^золот|^ذهبي/, 'Gold'],
  [/^orange$|^оранж|^помаранч|^برتقالي/, 'Orange'],
  [/^(?:yellow|jaune|amarillo|gelb)$|^ж[её]лт|^жовт|^أصفر/, 'Yellow'],
  [/^(?:purple|violette?|violett|morado)$|^фиолет|^фіолет|^بنفسجي/, 'Purple'],
  [/^(?:maroon|burgundy|bordeaux)$|^бордов|^عنابي/, 'Maroon'],
  [/^bronze$|^бронз|^برونزي/, 'Bronze'],
]);

/** The state a car is said to be in: whether it runs. */
export const stateOf = oneOf([
  [/^runs?\s*(?:&|and)\s*drives?$|^(?:(?:il|elle|le vehicule)\s+)?(?:fonctionne|demarre)\s+et\s+roule$|^arranca\s+y\s+(?:conduce|circula|anda)$/, 'Run & Drive'],
  [/^(?:(?:the\s+)?(?:vehicle|engine|car)\s+)?(?:does\s*n[o']?t|won't|will\s+not|no)\s+start$|^(?:le\s+(?:vehicule|moteur)\s+)?ne\s+(?:demarre|roule|fonctionne)\s+pas$|^non[\s-]?runner$/, 'No Start'],
  [/^engine\s+start\s+program$/, 'Engine start program'],
  [/^(?:the\s+)?(?:vehicle|engine|car)\s+starts?$|^(?:le\s+(?:vehicule|moteur)\s+)?demarre$/, 'Starts'],
  [/^stationary$|^a\s+l'arret$|^immobile$/, 'Stationary'],
]);

/** The car is said to start: a key goes with it. */
export const starts = (state: readonly string[]) => state.some((s) => s === 'Run & Drive' || s === 'Starts');

export const UNHURT = 'Not Damaged';
/** What is said of damage, in any of the languages: a word alone, such as "Side", could be about anything else. */
export const ofDamage = (said: string) => /damage|dommage|degat|endommag|\bdanos?\b|поврежд|пошкодж|أضرار|متضرر/.test(plain(said));

/** The words around those that matter: "Dommages à l'avant", "Front damage", "Dommages dus à la grêle". */
const AROUND =
  /^(?:dommages?|degats?|damages?|danos?)\s+(?:(?:dus?|dues?|causes?|lies?|a|au|aux|de|du|des|en|dans|sur|par|to|on|in|by|the|la|le|les)\s+|[dl]')*|\s+(?:damaged?|damages|danos?)$/g;

const damageWord = oneOf([
  [/^(?:front\s*(?:&|and|\/)\s*rear|avant\s*(?:&|et|\/)\s*(?:a\s+)?(?:l')?arriere)$/, 'Front & Rear'],
  [/^(?:left\s+front|front\s+left|avant\s+gauche)$/, 'Left Front'],
  [/^(?:right\s+front|front\s+right|avant\s+droite?)$/, 'Right Front'],
  [/^(?:left\s+rear|rear\s+left|arriere\s+gauche)$/, 'Left Rear'],
  [/^(?:right\s+rear|rear\s+right|arriere\s+droite?)$/, 'Right Rear'],
  [/^(?:front(?:\s+end)?|(?:partie\s+)?avant|frontal(?:es|e)?|delanter\p{L}+|(?:parte\s+)?delantera)$/u, 'Front End'],
  [/^(?:rear(?:\s+end)?|back|(?:partie\s+)?arriere|traser\p{L}+|(?:parte\s+)?trasera)$/u, 'Rear End'],
  [/^(?:left(?:\s+side)?|(?:cote\s+)?gauche)$/, 'Left Side'],
  [/^(?:right(?:\s+side)?|(?:cote\s+)?droite?)$/, 'Right Side'],
  [/^(?:sides?|cotes?|lateral(?:e|es)?|lateraux)$/, 'Side'],
  [/^minor\s+dents?\s*(?:\/|&|and)\s*scratch(?:es)?$|^(?:petites?\s+)?bosses?\s*(?:\/|&|et)\s*(?:petites?\s+)?rayures?$/, 'Minor Dent/Scratches'],
  [/^minor\s+dents?$|^petites?\s+bosses?$/, 'Minor Dent'],
  [/^minor\s+scratch(?:es)?$|^petites?\s+rayures?$/, 'Minor Scratches'],
  [/^dents?$|^bosses?$/, 'Dents'],
  [/^scratch(?:es)?$|^rayures?$/, 'Scratches'],
  [/^(?:minor|mineurs?|legers?|superficiels?|menores|leves)$/, 'Minor'],
  [/^normal\s+w(?:ear|are)(?:\s*(?:&|and)\s*tear)?$|^usure\s+normale$/, 'Normal Wear'],
  [/^under\s*(?:carriage|body)$|^train\s+de\s+roulement$|^(?:dessous|bas)\s+de\s+caisse$|^soubassement$/, 'Undercarriage'],
  [/^all\s+over$|^partout$|^tout\s+autour$|^toute\s+la\s+(?:voiture|carrosserie)$/, 'All Over'],
  [/^burn\s*-\s*engine$|^(?:incendie|feu|brulures?)\s+(?:-\s*|du\s+)?moteur$/, 'Burn - Engine'],
  [/^burn\s*-\s*interior$|^(?:incendie|feu|brulures?)\s+(?:-\s*|de\s+l')?(?:interieur|habitacle)$/, 'Burn - Interior'],
  [/^(?:burn(?:ed|t)?|fire|incendie|feu|brulures?|brulee?s?)$/, 'Burn'],
  [/^(?:water|flood|water\s*\/\s*flood|flooded)$|^(?:l')?eaux?(?:\s*\/\s*inondations?)?$|^inondations?$/, 'Water/Flood'],
  [/^hail$|^grele$|^granizo$/, 'Hail'],
  [/^vandali/, 'Vandalism'],
  [/^(?:top|roof|top\s*\/\s*roof)$|^(?:haut\s*\/\s*)?toit$|^pavillon$/, 'Top/Roof'],
  [/^roll\s*-?\s*over$|^(?:tonneau|retournement|capotage)$/, 'Rollover'],
  [/^mechanical$|^mecani(?:ques?|cos?|que)$/, 'Mechanical'],
  [/^electrical$|^electriques?$/, 'Electrical'],
  [/^suspension$/, 'Suspension'],
  [/^frame$|^chassis$|^structure$/, 'Frame damage'],
  [/^stripped$|^depouillee?$/, 'Stripped'],
  [/^theft$|^stolen$|^vol$/, 'Theft'],
  [/^(?:передн|спереди)/, 'Front End'],
  [/^(?:задн|сзади|ззаду)/, 'Rear End'],
  [/^(?:боков|сбоку|збоку)/, 'Side'],
  [/^(?:незначит|мелк|незначн|дрібн)/, 'Minor'],
]);

/** One damage a car is declared with: "Dommages à l'avant" is "Front End"; UNHURT when it has none. Null when it is not known. */
export function damageOf(said: string): string | null {
  const text = plain(said);
  if (/^(?:un|not\s+|non[\s-])(?:damaged?|endommagee?s?)$|^(?:no|without|aucuns?|sans|sin)\s+(?:visible\s+)?(?:damages?|dommages?|degats?|danos?)$/.test(text)) return UNHURT;
  if (/^(?:не\s+повр|не\s+пошк|без\s+повр|без\s+пошк|غير متضرر|بدون أضرار|لا (?:توجد |يوجد )?أضرار)/.test(text)) return UNHURT;
  return damageWord(text.replace(AROUND, '').replace(/^(?:повреждения?|пошкодження)\s+|\s+(?:повреждения?|пошкодження)$/, ''));
}

/** The emirate a text names, in any of the languages of the site: "basé à Dubaï" is "Dubai". */
export const emirateOf = oneOf([
  [/\bduba[ijy]|дуба[йиї]|دبي/, 'Dubai'],
  [/\babo?u\s+dh?abi\b|абу-?\s?даб|[أا]بو\s?ظبي/, 'Abu Dhabi'],
  [/\b(?:sharjah?|charjah?|sarjah?)\b|шардж|الشارقة/, 'Sharjah'],
  [/\bad?jman\b|аджман|عجمان/, 'Ajman'],
  [/\bras\s+al[\s-]khaima|рас-?\s?[эе]ль-?\s?хайм|ر[أا]س الخيمة/, 'Ras Al Khaimah'],
  [/\bfo?ud?ja[iy]ra|фуджейр|الفجيرة/, 'Fujairah'],
  [/\bo?umm\s+al[\s-]qu?[aiouw]+[iy]?n|умм-?\s?[эа]ль|[أا]م القيوين/, 'Umm Al Quwain'],
  [/\bal[\s-]ain\b|аль-?\s?айн|العين/, 'Al Ain'],
]);

/** The country a text says a car is in: true for the Emirates, "Dubaï (Émirats arabes unis)". */
export const saysUae = (said: string) =>
  /\((?:uae|eau|vae|zea|jae|оаэ|оае|the united arab emirates|united arab emirates|emirats arabes unis|emiratos arabes unidos|vereinigte arabische emirate|الإمارات[^)]*)\)/.test(plain(said));
