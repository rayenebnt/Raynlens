# Collecteur

Il tient à jour une copie locale des véhicules en vente sur Emirates Auction. Cette copie comprend :
- la liste des lots ;
- la fiche de chaque voiture ;
- les enchères en direct.

Il lit aussi les annonces de trois sites de revente, Cars24, CarSwitch et ok.com, pour estimer ce que chaque voiture vaut à la revente. Celles de dubizzle et de YallaMotor arrivent par l'extension.

Il lit chaque site comme ses propres pages le font. Cette collecte repose sur l'accord des sites : gardez-le par écrit, en précisant ce qu'il couvre (collecte, conservation, affichage, photos).

## Ce qu'il récupère

**La liste de tous les lots de véhicules** (environ 2 200), en une seule requête, celle que fait le site. Pour chaque lot :
- le titre, l'année et le kilométrage ;
- les spécifications : GCC ou import ;
- les mentions : épave, annulé par l'assurance, compteur erroné, accident ;
- le prix actuel, le nombre d'enchères et le pas minimum ;
- la date de fin et la photo principale.

**La fiche de chaque voiture :**
- **identité :** marque, modèle, finition et VIN ;
- **description :** carrosserie, carburant, boîte, couleurs, portes, places, clés et pays d'origine ;
- **état :** notes importantes (sans papiers, sans moteur, importée des États-Unis…), défauts signalés (« not working »…) et équipements (neuve, spécifications GCC…) ;
- **conditions :** conditions de vente, TVA et dépôt de garantie ;
- **pour voir la voiture :** le parc où elle se trouve, toutes les photos et le rapport d'inspection ;
- **frais propres au lot,** lus dans ses conditions : frais administratifs par tranche de prix, chargement, mise en possession et pénalités de retard. Ils changent d'un vendeur à l'autre ;
- **tout le reste :** une rubrique ou une caractéristique que la fiche affiche et que le collecteur ne connaît pas encore est gardée telle quelle, sous son nom.

**Les rapports d'inspection.** La plupart des fiches renvoient au certificat Car Check de la voiture (un PDF). Le collecteur le lit une fois et en garde le tableau d'état : chaque élément contrôlé et la remarque de l'inspecteur. Il en tire les réparations et leur prix (voir [Réparations](#réparations)).

**Les enchères en direct.** Chaque nouvelle enchère arrive en moins d'une seconde, avec :
- le nouveau prix ;
- le nombre d'enchères ;
- la date de fin, qui recule quand une enchère tombe dans les 3 dernières minutes.

## Comment il reste à jour

| Ce qui change sur le site | Comment le collecteur le voit | Délai |
| --- | --- | --- |
| Une nouvelle enchère | Le canal en direct du site | Moins d'une seconde |
| Un nouveau lot, un lot modifié ou retiré | Il relit la liste complète | 5 minutes au plus (réglable) |
| La fiche d'une voiture | Il la lit dès que le lot apparaît ou que sa description change, puis la relit chaque jour | De quelques secondes à 24 h |
| Un lot terminé | Le lot quitte la liste après sa fin ; son dernier prix est gardé comme prix final | 5 minutes au plus |
| Un rapport d'inspection | Il le lit quand la fiche en donne un, puis à nouveau si le lien change | Quelques minutes |

**Seules les voitures sont montrées**, la même règle pour toutes les maisons (`src/normalize.ts`, `isCar`) : ni motos, ni bus, ni camions, ni engins, d'après le nom et la carrosserie. Un pick-up que sa maison appelle « Truck » est bien une voiture (`bodyOf`) ; un « pick-up » de sept places est un petit camion à deux rangées de sièges. Le journal nomme ce qui est laissé de côté chez Marhaba, Al Qaryah, Copart et PLC Auction (`mhNoCars`, `noCars`) : de quoi repérer une vraie voiture écartée par erreur.

Il note aussi, champ par champ, chaque modification faite par le site (table `changes`) et chaque enchère vue (table `bids`). Le site ne publie pas les prix d'adjudication passés des voitures : cet historique se construit à partir du jour où le collecteur tourne.

**Al Wataneya** (`src/wataneya.ts`) n'a pas de canal en direct. Le collecteur lit ses listes toutes les 30 minutes, et la fiche de chaque voiture toutes les heures ; celle des motos, bus et camions, que Raynlens n'affiche pas, une fois par jour. Dans les trois dernières heures d'une voiture, il relit son enchère la plus haute toutes les 10 minutes, puis toutes les 5 minutes dans la dernière demi-heure (`readAwBids`) : moins souvent quand beaucoup de voitures ferment ensemble, pour ne jamais lire plus de la moitié du temps, et toujours deux secondes entre deux demandes. Une voiture qui ne répond pas attend la lecture suivante ; après cinq de suite, la lecture s'arrête là et garde ce qu'elle a lu. Le site ne publie aucun résultat, alors chaque voiture est relue autour de sa clôture :
- **juste avant,** dans ses dernières minutes, au plus tard que le permet le nombre de voitures qui ferment ensemble ;
- **juste après,** une minute après la clôture, pour sa dernière enchère. Si la réponse ne dit rien (plus de fiche, plus de montant), deux nouvelles demandes suivent, à dix minutes d'écart ;
- **une enchère déjà lue n'est jamais effacée :** la réponse d'après ne compte que si elle dit au moins autant. Le 22 décembre 2026, le site a remis le montant à zéro dès la clôture, pour toutes les voitures : c'est donc l'enchère lue juste avant qui reste, et la page dit « au moins » ;
- **une voiture qui ne répond pas ne retarde pas les autres :** avant la clôture, elle repasse après elles ; après, dix minutes plus tard ;
- **si le site ne répond plus pour les voitures fermées,** leur lecture attend, mais celle des voitures sur le point de fermer continue.

Seul le montant est gardé, jamais le nom de l'enchérisseur. Al Wataneya doit encore accepter cette enchère : ce n'est pas une vente confirmée.

**Marhaba** (`src/marhaba.ts`) vend en salle et en ligne à la fois. Ses listes publiques sont lues toutes les 2 heures, et toutes les 25 minutes pendant une vente. Sa page des salles en direct (`src/mhrooms.ts`) est lue de plus près pendant ses ventes, de 5 minutes avant l'heure à 20 minutes après la fin : toutes les 2 minutes par le collecteur seul ; avec le serveur, toutes les 10 secondes tant qu'une salle ouverte n'est suivie par aucun navigateur de l'équipe, sinon une fois par minute. Quand une seule salle est ouverte, cette page renvoie vers la sienne, lue directement. Pour chaque salle : le numéro de la vente, son lieu, le numéro de passage, la voiture, le montant de la dernière enchère, l'étiquette verte et la pause ; jamais qui enchérit, ni le prix minimum du vendeur. Une page qu'il ne reconnaît pas ne change rien, et il le dit une fois dans son journal.

Les ventes de Marhaba changent sans prévenir : une vente est ajoutée la veille, reportée, retirée, ou reprend le numéro d'une ancienne. Le collecteur le voit seul :
- **la page des salles annonce aussi les ventes à venir,** chacune avec son jour, ses heures et son lieu. Elle est lue au moins toutes les 10 minutes, jour et nuit (`engine.ts`, `marhabaCards`). Une vente inconnue, ou annoncée à un autre jour ou à une autre heure que ce qu'il sait, fait tout relire aussitôt : la page de la vente, les listes, puis ses voitures ;
- **son calendrier aussi,** lu toutes les 10 minutes (`readCalendar` ; `engine.ts`, `marhabaCalendar`) : il donne le jour, l'heure, le lieu, le pays et le nombre de voitures de chaque vente, même quand la page des salles n'annonce rien ;
- **ses ventes prévues, un mois à l'avance** (`mhweek.ts`) : Marhaba en tient presque tous les jours, chaque lieu à ses jours et à son heure. Son calendrier les montre toutes, mais ses données ne nomment que les prochaines, celles qui ont déjà un numéro. Le collecteur lit donc aussi le mois tel que la page le dessine (`readMonth`) : le jour, l'heure et le lieu de chaque vente, sans celles d'Oman. Les jours que la page ne dessine pas encore, à la fin du mois, sont comme les derniers du même jour de la semaine (`planAfter`). Une vente prévue laisse sa place à la vraie dès que celle-ci a son numéro (`plannedOf`). Si Marhaba dessine un jour sa page autrement, le journal le dit, et ce qui était connu reste deux semaines ;
- **toutes les voitures d'une vente à venir, par sa propre page :** elle les compte toutes et n'en montre que douze, mais répond à ses filtres. Le collecteur la lit par groupes de carrosserie et d'années, puis de marque et de modèle là où ils sont encore trop grands, une trentaine de pages pour deux cents voitures (`mhparts.ts`). Il recommence toutes les 3 heures, dès que le nombre de voitures annoncé change (au plus tôt 25 minutes après la fois précédente), une heure après quand il en a manqué, et une dernière fois 25 minutes avant l'heure (`wholeDue`). Une fois l'heure venue, tant que la page montre encore ses voitures, et non sa salle, et que personne n'en a vu passer une, il y relit leur ordre à chaque lecture, pendant 3 heures au plus ; aucune voiture n'est alors retirée de la vente (`wholeLate`). Si Marhaba retire des voitures pendant cette lecture, elles ne sont pas prises pour des oubliées : la page est regardée une fois de plus, à la fin ;
- **les fiches encore vides :** une voiture tout juste ajoutée n'a souvent ni photo, ni kilométrage, ni carrosserie. Sa page est relue 50 minutes après la fois précédente au lieu de 6 heures, et 20 minutes après dans l'heure qui précède la vente (`BARE_MS`, `BARE_SOON_MS`). D'ici là, la photo, le kilométrage ou les dommages que montrent les listes ou la page de la vente la complètent, même une fois la vente commencée (`completed`) ;
- **cette page l'emporte sur les listes et sur la page de chaque voiture,** qui retardent parfois de plusieurs heures : une voiture qu'elle a montrée reste dans la vente jusqu'à la lecture suivante, même si rien d'autre ne la nomme ; une voiture qu'elle ne montre plus la quitte. Quand beaucoup manquent d'un coup, elle n'est pas crue, et le journal le dit ;
- **des voitures ajoutées à une vente dont la page n'a pas tout donné :** les listes sont relues (`mhGrown`). Une lecture coupée par un arrêt du collecteur ne compte pas ;
- **une page de Marhaba ouverte dans le navigateur de quelqu'un de l'équipe** montre des voitures et des ventes, dont l'extension donne les numéros (`marhaba.ts`, `mhNews` ; `engine.ts`, `marhabaSeen`). Celles qui sont inconnues ici font relire Marhaba aussitôt, ou dix minutes après la lecture précédente, une fois chacune ;
- **la page d'une voiture le dit aussi :** si elle place sa vente aujourd'hui ou plus tard, la page de cette vente est relue, même si elle semblait passée depuis longtemps ;
- **si la page de la vente ne donne pas son nouveau jour,** l'annonce de la page des salles fait foi, sinon le jour écrit sur au moins trois de ses voitures ;
- **un numéro repris pour un autre jour :** si la première vente a eu lieu, elle garde ses voitures, ses enchères et sa fin, sous un numéro à part (son numéro suivi de son jour). Sinon elle était reportée : rien ne reste de l'ancien jour, et ce n'est pas un passage de plus pour ses voitures (`store.ts`, `mhDayMoved`) ;
- **une vente retirée :** Marhaba ne le dit nulle part, et la page de la vente reste telle quelle. Mais ni la page des salles ni le calendrier ne l'annoncent plus (`mhoff.ts`). La vente est retirée du site après au moins 20 minutes et 3 lectures sans elle : avant son heure, si cette page l'annonçait et en annonce une plus tardive, ou si la page de la vente a disparu ; après son heure, si sa salle n'a pas ouvert en une heure. Rien n'est conclu dans l'heure qui précède ni dans celle qui suit, ni quand des voitures y attendent leur tour ou que quelque chose y a été vu. Ses voitures quittent le site jusqu'à leur prochaine vente, et ce n'est pas un passage de plus. Elle revient aussitôt si la page l'annonce de nouveau, si sa salle ouvre, si ses voitures attendent leur tour, ou si elle change de jour ;
- **un contrôle après chaque lecture des listes** (`mhShort`) : une vente à venir annoncée avec au moins 10 voitures, et dont moins de la moitié sont connues ici, est signalée dans le journal (« WARNING sale … ») ;
- **un autre toutes les 10 minutes** (`mhLacks`) : pour chaque vente à venir, le journal dit combien de voitures sont annoncées, combien sont ici, et ce qui est laissé de côté.

Aucune voiture d'Oman n'est montrée, même quand elle passe dans une vente tenue aux Émirats (`standsInOman`) : son prix en rials, son palier d'enchère ou son parc le disent. La page d'une telle voiture n'est jamais ouverte.

**Gulf Cars Auction** (`src/gulf.ts`) vend en salle et en ligne à la fois, le dimanche, le mardi et le vendredi. Son site est ouvert aux programmes, et tout ce que montrent ses pages publiques vient d'un même service, que le collecteur interroge lentement, une question à la fois :
- **son calendrier,** toutes les 10 minutes : le jour, l'heure, le lieu et le nombre de voitures de chaque vente annoncée. La maison n'annonce une vente que peu avant : ses voitures arrivent sur le site à ce moment-là. Celles qui n'ont pas encore de vente n'y sont pas. Une vente de moins de 10 voitures n'est montrée nulle part : la maison essaie ainsi son propre site, avec quelques voitures inventées, alors qu'une vraie vente en a plus de cent (`GC_FEWEST`). Elle est prise dès qu'elle en a davantage ;
- **les voitures d'une vente :** dès qu'elle est annoncée, dès que son nombre change, puis toutes les 30 minutes. Pour chacune : le nom, l'année, le compteur, les dommages déclarés, la clé, la mise à prix, le numéro de passage et la première photo ;
- **la salle, sans y être :** la maison retire une voiture de son site dès que son tour est passé. Pendant une vente, le collecteur demande toutes les 10 secondes si la voiture qui passe y est encore (`lookAt`), et relit toute la liste toutes les 5 minutes. La première voiture restante est celle qui passe. Une voiture laissée de côté par la salle, ou remise en vente plus tard, passe après les autres ; si la salle revient aussitôt à celle d'avant, c'est de nouveau elle qui passe. Une voiture partie alors que dix autres au moins devaient passer avant elle a été retirée de la vente ; plus près, la salle l'a appelée un peu avant son tour ;
- **la fin :** la liste de la vente reste vide une minute, au plus tôt 20 minutes après l'heure (`isOver`) ;
- **ce que deviennent les voitures passées** (`readOffered`) : quelques minutes après la fin, la maison remet parmi toutes ses voitures celles qu'elle n'a pas vendues. Le collecteur lit alors cette liste (les numéros des voitures seulement) toutes les 5 minutes, jusqu'à savoir pour chacune, puis toutes les 2 heures pendant 4 jours. Une voiture qui n'y est pas revenue, ou qui n'y est plus, est « sans doute vendue » (sa page a disparu aussi : c'est vérifié) ; une voiture revenue est « sans doute retirée », et « retirée » si elle y est encore 4 jours après ;
- **une vente que le calendrier n'annonce plus,** et dont aucune voiture n'est passée, est retirée du site.

Les enchères et le feu de la salle ne sont visibles qu'avec un compte : le collecteur ne les a pas, et le site ne dit alors jamais que « personne n'a enchéri ». Ils n'arrivent que si quelqu'un de l'équipe a la salle ouverte dans son navigateur, avec l'extension : ce que devient une voiture est alors ce que la salle en montre, et non plus « sans doute », et son prix compte parmi les ventes passées (`src/recent.ts`, `hallResults`). Les mêmes réponses contiennent le numéro de châssis, le vendeur et des notes internes de la maison : le collecteur ne les lit jamais.

## Les sites de revente

| Site | Ce que fait le collecteur |
| --- | --- |
| Cars24 | Il lit toutes les annonces chaque heure : environ 1 300 voitures, en 70 requêtes et moins de 2 minutes |
| CarSwitch | Il lit toutes les annonces toutes les 4 heures : environ 2 600 voitures, une page toutes les 25 secondes, donc une lecture d'environ 50 minutes |
| ok.com | Il ne lit que ce qui manque : les annonces des modèles aux enchères qui n'ont pas assez de voitures en vente sur les deux premiers, une page toutes les 10 secondes. Voir [plus bas](#les-annonces-dokcom) |
| GCC Car Deals | Il lit une fois par semaine son fichier de données ouvertes : le prix moyen demandé aux Émirats, par modèle et par année (475 lignes, 31 marques). Licence CC BY 4.0 : son nom et un lien sont affichés partout où ce prix sert |
| dubizzle, YallaMotor | Il ne les lit pas : ces sites bloquent les robots par une protection technique. L'extension envoie au serveur les annonces des pages que ses visiteurs y ouvrent, une par une ou toutes d'un clic. Voir [plus bas](#les-annonces-de-dubizzle-et-de-yallamotor) |

Le collecteur ne contourne pas ces protections. Pour qu'il lise lui-même dubizzle et YallaMotor, il faut que ces sites lui ouvrent un accès : une API, ou l'autorisation de son adresse IP. Il faut alors le faire tourner sur un serveur à adresse fixe.

Pour chaque annonce, il garde :
- la marque, le modèle, l'année, la version et le carburant ;
- le kilométrage et les spécifications ;
- le prix demandé et le prix barré ;
- la ville, le lien et la photo (ni photo ni prix barré pour CarSwitch, ok.com, dubizzle et YallaMotor).

Chaque nouveau prix est noté (table `resale_prices`). Une annonce qui disparaît du site est marquée `gone`, avec la date de son départ (`gone_at`) ; celles de dubizzle et de YallaMotor gardent seulement le jour où elles ont été vues.

**L'estimation de la valeur de revente** (`src/compare.ts`). Les règles sont simples, pour qu'un acheteur puisse les vérifier à la main :
- **Le même modèle, quelle que soit l'écriture :** « Range Rover Vogue HSE » et « Range Rover », « Patrol Platinum LE » et « Patrol », « Land Cruiser Prado » et « Prado », « C 63 AMG » et « C 63 », « 740i » et « 740 » sont le même modèle. Les mots qui ne nomment qu'une version (Platinum, Hybrid, GXR, LTZ…) sont laissés de côté.
- **Les voitures identiques seulement :** le même modèle, à un an près, dans le même groupe de kilométrage : de 0 à 50 000 km, de 50 000 à 100 000, de 100 000 à 150 000, de 150 000 à 200 000, puis un seul groupe à partir de 200 000 km. Il en faut au moins deux : sinon, le prix moyen du modèle, puis une prévision (voir plus bas). Au-dessus de 200 000 km, un seul groupe, parce que beaucoup de voitures aux enchères y sont et peu d'annonces (une sur sept).
- **L'historique :** les annonces parties du site depuis moins de 180 jours comptent encore : leur prix demandé était réel. Elles passent après les annonces en ligne, et la page les marque « Plus en vente ». Une annonce de dubizzle ou de YallaMotor compte 180 jours après la dernière fois qu'elle a été vue, et la page donne ce jour.
- **L'ajustement :** chaque prix est ramené à l'année et au kilométrage du lot : 12 % par année d'écart, 1,5 % par tranche de 10 000 km, 15 % au plus pour le kilométrage. Les 12 % sont mesurés sur Cars24 (le même modèle d'une année à l'autre perd 12,7 % par an en moyenne).
- **La valeur :** c'est la médiane de ces prix. La fourchette va du quart le plus bas au quart le plus haut à partir de quatre voitures, du prix le plus bas au plus haut en dessous.
- **Les voitures importées :** elles se vendent moins cher que la même en version GCC. L'écart est mesuré sur les annonces elles-mêmes, à chaque lecture (`compare.ts` `gapsOf`) : chaque annonce importée est mise à côté des annonces GCC du même modèle (deux au moins, à un an et 40 000 km près). Il est le plus large pour une voiture neuve, se referme avec l'âge et disparaît vers 15 ans ; il est plus large pour les marques américaines. Le prix d'une annonce importée est d'abord ramené à celui d'une voiture GCC de son âge, et la valeur d'un lot importé est baissée de l'écart de son âge. La page donne ce pourcentage, et marque l'annonce « Importée ». Tant que trop peu d'annonces le disent, c'est 15 %.
- **Une mesure qui ne bouge pas à chaque annonce :** la mesure précédente, gardée dans la base (`forsale.ts`), reste tant qu'une nouvelle ne se trompe pas nettement moins : l'enchère max d'une voiture ne change pas d'une heure à l'autre sans raison. Vérifiée sur des modèles mis de côté : avec un seul écart pour tous les âges, les importées récentes étaient estimées trop haut et celles de plus de dix ans trop bas ; avec celui-ci, ni l'un ni l'autre.
- **La confiance** (haute, moyenne ou faible) : haute avec au moins 6 voitures identiques, moyenne avec 3 à 5, faible avec 2. Elle baisse d'un niveau pour une voiture importée ou un antécédent (accident, assurance annulée). Elle est faible après une inondation, avec un moteur qui ne démarre pas, et à partir de 300 000 km. Avec une confiance faible, le verdict ne va jamais jusqu'à « bonne affaire ».
- **Pas de valeur** pour une épave, une voiture sans papiers, sans moteur ou qui ne fonctionne pas : elle ne se compare pas à une voiture qui roule. Ni pour une voiture de deux ans ou plus dont le compteur indique moins de 1 000 km (`odd_km`) : elle est presque neuve, ou son compteur est faux. Un kilométrage inconnu, signalé faux, ou une faute de frappe (plus d'un million de kilomètres, ou plus de 125 000 km par an depuis sa construction : les taxis et les camionnettes aux enchères vont jusqu'à 122 000) ne permet que la prévision. Une annonce de revente dans ce cas n'est comparée à aucune voiture.

**Le prix moyen du modèle** (`src/gccdeals.ts`, champ `resale.average`). C'est le secours des voitures qui n'ont pas deux voitures identiques en vente :
- **La source :** le fichier « Gulf car prices » de GCC Car Deals, colonne des Émirats seulement : la médiane des prix demandés pour un modèle et une année, avec au moins 6 annonces. Elle ne tient compte ni de la version, ni du kilométrage, ni de l'état.
- **Sans aucune voiture identique :** la valeur est ce prix moyen, ramené au kilométrage du lot. Un prix moyen est compté au kilométrage habituel de son année ; l'écart est corrigé de 1,5 % par tranche de 10 000 km, jusqu'à 150 000 km d'écart.
- **Avec une seule voiture identique :** la valeur est le milieu entre son prix ajusté et ce prix moyen.
- **L'année n'est pas dans le fichier :** les années voisines servent (l'une, ou le milieu des deux), à 12 % par an.
- **La confiance est toujours faible,** et la fourchette d'au moins ±12 %. La page et l'extension disent d'où vient la valeur, et mettent le lien vers GCC Car Deals.
- **Pas de valeur** quand l'annonce et le prix moyen, ou les deux années voisines, vont du simple à plus du double.
- **Contrôlé avant usage :** à chaque lecture, ces prix sont comparés à ceux des annonces de Cars24 et de CarSwitch. Au-delà de 25 % d'écart au milieu, le fichier est refusé et le précédent reste. Un fichier de plus de 180 jours ne sert plus.
- **La précision mesurée** le 22 décembre 2026, sur des annonces dont on connaît le prix : à moins de 11 % pour la moitié, 21 % pour trois sur quatre, 31 % pour neuf sur dix. C'est presque la règle des voitures identiques (10 %, 18 %, 30 %).

**La prévision** (`src/compare.ts`, champ `resale.forecast`). C'est le dernier recours, pour que presque chaque voiture ait une enchère max. La page et l'extension la disent telle quelle : « Enchère max prévisionnelle », et « ≈ » devant le montant dans les listes.
- **Les 4 annonces du modèle les plus proches** en âge et en kilométrage, à 7 ans d'écart au plus. Chacune est ramenée au lot au rythme de sa marque : 9 % par an et 1 % par tranche de 10 000 km pour Toyota et Lexus, 10 % et 2,5 % pour les autres marques d'Asie, 12 % et 2,5 % pour les américaines, 14 % et 2,5 % pour les européennes.
- **Moins de deux voitures en vente :** le prix moyen du modèle (GCC Car Deals) compte pour une annonce, à côté de celles d'ok.com (plus bas). Sans annonce ni prix moyen, les annonces de sa série servent (une C 200 pour une C 300). Si deux prix vont du simple à plus du double, le plus bas est gardé.
- **La prudence :** 10 % de moins ; 20 % sans kilométrage fiable, la voiture étant alors comptée au kilométrage habituel de son âge (10 000 km, plus 14 000 par an, 200 000 au plus). La confiance est toujours faible : jamais de « bonne affaire ».
- **Une ou deux annonces seules ne comptent que si l'une est proche :** à 4 ans et 150 000 km d'écart au plus, sauf si le prix moyen du modèle est connu. Une seule annonce d'une voiture bien plus récente, ou au double du kilométrage, donnait une valeur fausse, trop basse ou trop haute.
- **Les acheteurs ont le dernier mot :** dès qu'une vraie enchère dépasse toute la fourchette d'une prévision, la prévision est retirée (`resale.outbid`), aux enchères en ligne comme en salle. Une valeur tirée de voitures identiques ou d'un prix moyen reste : on trouve la même voiture à ce prix ailleurs. Une mise à prix n'est pas une enchère.
- **Les ventes passées aussi :** une prévision de 20 000 AED ou plus faite sur une ou deux annonces est retirée quand elle dépasse 3,5 fois ce que les voitures les plus proches ont atteint aux enchères, deux au moins (`src/recent.ts`, `isUnbacked`). À ce prix, une valeur faite sur trois annonces ou plus reste presque toujours sous trois fois ces enchères environ.
- **À partir de 30 ans, pas de prévision :** les annonces d'un modèle si ancien sont celles de voitures de collection.
- **Pas de prévision** quand rien de son modèle ni de sa série n'est en vente à 7 ans près, sans annonce d'ok.com ni prix moyen, ou rien d'assez proche. L'enchère max vient alors de ce que ce modèle atteint aux enchères, quand il y est assez passé (`recent.usual`) ; sinon la page dit « Pas de prévision ».
- **La précision mesurée** le 22 décembre 2026 sur 3 726 annonces dont on connaît le prix, avant la prudence : à moins de 12 % pour la moitié, 22 % pour trois sur quatre, 34 % pour neuf sur dix.

**Le prix habituel aux enchères** (`src/recent.ts`, champ `recent.usual`). Une voiture sans annonce, sans prix moyen et sans prévision n'a pas de valeur de revente, donc pas de profit. Elle peut quand même avoir une enchère max : ce que des voitures identiques atteignent aux enchères ; à défaut, les 4 voitures du modèle les plus proches, à 5 ans d'écart au plus (`near`).
- **La règle :** la médiane des dernières enchères d'au moins deux autres voitures identiques (même modèle, un an d'écart au plus, même groupe de kilométrage), chacune ramenée à l'année et au kilométrage du lot. Les ventes terminées d'Emirates Auction et d'Al Wataneya comptent ensemble.
- **Les voitures importées ou accidentées** ne sont comparées qu'à des voitures du même genre. Une voiture remise en vente (même année, même kilométrage) compte une seule fois ; sans kilométrage, chaque voiture compte pour elle-même : 98 fois sur 100, deux telles voitures étaient en vente en même temps.
- **Pas de prix habituel** quand la plus haute de ces enchères dépasse le double de la plus basse, quand l'enchère du lot dépasse déjà ce double, après une inondation, ou avec un moteur qui ne démarre pas.
- **La précision mesurée** le 22 décembre 2026, sur 77 voitures : à moins de 7 % de la dernière enchère pour la moitié, à moins de 18 % pour trois sur quatre, à moins de 36 % pour neuf sur dix.

**La précision mesurée** avec deux voitures identiques ou plus (chaque annonce estimée à partir des autres, le 22 décembre 2026) : la moitié des prix tombent à moins de 9 % du prix demandé sous 200 000 km (1 785 annonces), et à moins de 13 % au-dessus (260 annonces), sans dérive vers le haut.

### Les annonces d'ok.com

ok.com republie des annonces d'autres sites des Émirats, chacune sur sa page, avec sa date (`src/okcom.ts`). Elles servent à la prévision seulement, là où les voitures en vente manquent.

- **Quelles annonces :** la carte du site (`ensitemap.xml`) nomme toutes ses pages, et le nom d'une page dit la voiture : `nissan-patrol-2014-…`. Toutes les 30 minutes, le collecteur cherche les voitures à venir qui manquent de voitures en vente (`src/short.ts`) : aucune annonce de leur modèle, un seul prix, ou des annonces à 4 ans d'écart ou plus. Il lit pour chacune jusqu'à 12 annonces, les années les plus proches d'abord, et la première de chaque voiture avant la deuxième des autres. Une page n'est lue qu'une fois.
- **Ce qu'il garde :** la voiture, son kilométrage, le prix demandé, la ville, la date de l'annonce et le lien. Rien sur le vendeur, aucune photo.
- **Avec précaution :** il lit d'abord les règles du site pour les robots (`robots.txt`) et les suit. Une page toutes les 10 secondes. Au premier refus, ou après 4 pages de suite sans leur annonce, il s'arrête pour 30 minutes.
- **Laissées de côté :** les annonces déposées sur ok.com même, au prix souvent inventé ; les prix trop bas pour une voiture entière (une mensualité) ; les annonces de plus d'un an, ou sans date.
- **Leur prix est ramené à celui d'aujourd'hui :** d'abord la baisse de la marque depuis la date de l'annonce (9 à 14 % par an), puis 87 % de ce prix : pour la même voiture, ok.com demande plus que Cars24 et CarSwitch.
- **Leur place dans la prévision :** une annonce d'ok.com compte comme si elle était 3 ans plus loin qu'une voiture en vente. Elle n'entre donc parmi les 4 plus proches que si les voitures en vente sont peu nombreuses ou lointaines. Elle ne compte jamais comme une voiture identique, et ne dit rien des ventes récentes.
- **La précision mesurée** le 22 décembre 2026 sur 629 voitures en vente de 52 modèles, avant la prudence. Avec les annonces d'ok.com seules : à moins de 18 % pour la moitié, 29 % pour trois sur quatre, 42 % pour neuf sur dix. Là où les voitures en vente sont toutes à 4 ans d'écart ou plus, elles ramènent la prévision de 17, 28 et 45 % à 15, 27 et 41 %.
- **Ce que disent la page et l'extension :** « les 4 annonces du même modèle les plus proches (vieilles de quelques mois) », et la date de chaque annonce dans le détail du calcul.

### Les annonces de dubizzle et de YallaMotor

L'extension lit les annonces des pages que son visiteur ouvre sur ces sites, une par une ou toutes d'un clic, et les envoie au serveur (`POST /api/listings`, voir [`server/README.md`](../server/README.md)). `src/ads.ts` les contrôle une par une, et elles se rangent avec les autres (table `resale`).

- **Elles comptent comme celles de Cars24 et de CarSwitch** : voitures identiques, puis prévision. Leur prix n'est pas corrigé : pour la même voiture, ces sites demandent à peu près autant.
- **L'adresse de l'annonce dit la voiture** (marque, modèle, numéro). Une adresse qui n'est pas celle d'une annonce de voiture d'occasion des Émirats est refusée, comme un titre qui contient un numéro de téléphone.
- **Ce qui est gardé :** l'année, le kilométrage, le prix demandé, la version, l'origine (GCC ou importée), le carburant, la ville, le lien et le jour où elle a été vue. Rien sur le vendeur, ni description, ni photo.
- **Laissées de côté :** une voiture accidentée, vendue en pièces ou pour l'export seulement ; un prix trop bas pour une voiture entière (moins de 10 000 AED jusqu'à 5 ans, de 5 000 jusqu'à 12 ans, de 2 000 au-delà) ; un kilométrage qui n'est pas croyable.
- **Une même voiture en vente sur plusieurs sites ne compte qu'une fois** : même année, même kilométrage, à peu près le même prix.
- **Ce qui manque :** `resale.wants` dit, pour une voiture sans assez de voitures comparées, le nom du modèle à chercher ; le serveur en tire la liste des modèles et des pages à ouvrir d'abord (`GET /api/wanted`).

## Réparations

Le but : le prix d'une réparation complète, et dedans, ce qu'il faut pour passer le contrôle technique.

| Fichier | Rôle |
|---|---|
| `src/report.ts` | lire le certificat d'inspection |
| `src/repair-words.ts` | corriger les fautes de frappe des remarques |
| `src/repair-rules.ts` | des remarques aux réparations |
| `src/repairs.ts` | les réparations d'une voiture, et ce qu'elles coûtent |
| `src/sight.ts` | les photos à regarder, ce qu'on leur demande, et ce que leurs réponses deviennent |
| `src/repair-prices.ts`, `src/repair-sources.ts` | les prix, et les pages d'où ils viennent |
| `../prototype/src/lib/repair-ops.ts` | la liste des réparations par partie de la voiture, la même pour le site |

**Ce qui dit les réparations d'une voiture :**
- son **rapport d'inspection**, remarque par remarque ;
- à défaut, les **dommages que sa maison déclare** (« Front End ») : les pièces qu'un tel choc touche, chacune comptée selon le nombre de fois où il la touche (un pare-chocs à chaque choc avant, un radiateur bien plus rarement). Une voiture qui ne démarre plus, ou vendue comme perte totale, a pris un choc fort : airbags, châssis et ceintures s'ajoutent. Pour les autres, la maison ne dit pas si le choc est fort : un choc léger est compté, et `ifHard` dit ce que demanderait un gros choc ;
- ses **photos**, une fois regardées : où elle est touchée, jusqu'où, et quelles pièces sont abîmées (plus bas) ;
- avec ces dommages, ou sans rien de connu, ce dont les **voitures inspectées du même âge** ont eu besoin (pneus, silentblocs, fuites…) ;
- et dans tous les cas la **clé**, quand la voiture est vendue sans.

Personne ne publie combien de pièces prend un choc : ces parts sont réglées pour que le total rejoigne ce que les carrossiers des Émirats annoncent pour un tel choc.

**Ce que montrent les photos** (`src/sight.ts`). La plupart des maisons disent où une voiture est touchée, aucune jusqu'où, et certaines rien du tout. Le serveur donne donc ses photos à regarder à une IA ([`server/README.md`](../server/README.md#lanalyse-des-photos)). Elle ne répond que par les mots d'une liste fermée : les côtés qu'elle voit bien, les chocs (avant, arrière, côté, toit ; léger ou fort), les pièces abîmées (marquée, cassée, absente, mal fixée), les airbags ouverts, et quatre signes (brûlée, vidée de ses pièces, peinture ternie, rouille). Aucun texte libre : ni une plaque, ni un document, ni un visage ne peut en sortir. Un second regard, réservé aux voitures douteuses, dit d'abord ce que montre chaque photo, puis sur laquelle il voit chaque dégât ; il est ramené aux mêmes mots, et reconnaissable (`sure`).
- **Sans rapport d'inspection**, les photos passent avant ce que déclare la maison, partout où elles suffisent pour juger la voiture. Une pièce vue abîmée est comptée telle quelle ; celles qu'un tel choc cache (radiateur, châssis) gardent leur part. Un choc déclaré qu'elles ne montrent pas n'est plus compté (`intact`) : il est léger, ou déjà réparé. Encore faut-il qu'elles montrent ce bout de la voiture par ses deux angles : les maisons montrent souvent le bon d'abord, et une photo prise de là ne dit rien de l'autre. Là où elles ne suffisent pas, ou ne montrent rien, il est compté comme sans elles (`unseen`). Et ce qu'elles montreraient d'elles-mêmes (un pare-chocs rayé, des phares ternis) n'est plus ajouté au titre de l'âge.
- **Avec un rapport**, c'est lui qui compte : seul un choc fort y ajoute les pièces dont il ne parle pas.
- **Les petites marques** ne comptent que sur des photos assez grandes pour les montrer (`sharp`).
- **Brûlée ou vidée de ses pièces**, et vue ainsi deux fois, une voiture n'a plus ni prix de réparation ni valeur : le site dit pourquoi.

Le champ `seen` dit au site ce que montrent les photos d'une voiture, et combien ont été regardées. Une IA peut se tromper, et des photos ne montrent pas tout : le site le dit, et demande d'aller voir la voiture.

**Des remarques aux réparations.** Chaque remarque de l'inspecteur devient l'une de ces lignes :
- **à réparer**, au prix habituel : amortisseur qui fuit, phare fissuré, pneus à remplacer, airbag ouvert ;
- **à vérifier**, quand l'élément n'a pas été contrôlé ou que la cause est inconnue. La réparation compte alors pour la part des voitures contrôlées qui en ont besoin (un quart, tant que moins de 30 voitures le disent), et tout entière dans le haut de la fourchette ; un diagnostic en garage est compté une fois. Une voiture qui ne démarre pas compte la moyenne de ce qui peut l'en empêcher, de la batterie au moteur ;
- **usure** (pommeau usé, disques de frein rouillés, craquelures sèches d'un caoutchouc) et **ancienne réparation** (repeint, remplacé) : montrées, pas comptées.

Une fuite nette se répare ; une fuite mineure, un signe de fuite ou une trace d'huile comptent pour moitié. Une réparation en couvre d'autres (`COVERS`) : un moteur remplacé vient avec ses joints et son refroidissement. Ce qui tient les roues demande ensuite un réglage de la géométrie.

**Deux groupes** (`OTHERS`, dans `src/repairs.ts`). Le coût d'une voiture ne compte que ce qu'il lui faut pour passer le contrôle technique des Émirats (RTA, Tasjeel), sans lequel elle ne peut pas être immatriculée. Les deux groupes ensemble font la réparation complète :

| Comptées : le contrôle technique | À part : les autres |
|---|---|
| pneus, jantes, freins, étriers, frein à main, ABS | peinture ternie, panneaux (bosse, peinture), jantes rayées |
| direction, rotules, silentblocs, amortisseurs, roulements, géométrie | pare-chocs fissuré ou rayé, vérins de capot |
| phares, feux, rétroviseurs, vitres, essuie-glaces | impact de pare-brise |
| airbags, ceintures, klaxon | climatisation |
| moteur, démarrage, boîte de vitesses, transmission, refroidissement, clé | sièges, ciel de toit, tableau de bord, habillages, nettoyage |
| fuites (huile, boîte, carburant), échappement, catalyseur | lève-vitres, toit ouvrant, autoradio, capteurs de stationnement |
| capot, aile, porte ou pare-chocs à changer, châssis, trou de rouille | vidange de la boîte, roue de secours |

La RTA publie [ce qu'elle contrôle](https://rta.ae/wps/wcm/connect/rta/cd2510db-ec7e-42a7-a58d-30a4abd73386/VIMS.pdf?MOD=AJPERES&useDefaultText=0&useDefaultDesc=0) (éclairage, essuie-glaces, essieux, roues, pneus, suspension, châssis, carrosserie, ceintures, émissions) et la presse a donné [les causes d'échec](https://gulfnews.com/uae/transport/25-of-vehicles-in-dubai-fail-annual-test-1.1700831) ; aucune règle publiée que nous ayons trouvée ne refuse une voiture pour une peinture ternie, une bosse, la climatisation ou un siège. C'est notre lecture : le centre de contrôle décide. Le moteur et la boîte sont comptés parce qu'une voiture doit rouler pour passer le contrôle. Le diagnostic en garage est compté dès qu'un point du contrôle technique est à vérifier ; sinon il est avec les autres. Chaque groupe a son total (`cost`, et `other.cost`).

**Un châssis plié, fissuré ou percé** est la première cause d'échec : la voiture porte un point d'attention rouge (`risks: ['chassis']`), et son redressement est compté. Déjà réparé mais encore plié, il compte pour moitié ; à peine plié, pour un quart.

Les pneus sont remplacés quand ils ont 5 ans ou plus à la date de l'inspection, ou quand ils sont fissurés, usés ou abîmés. Aux Émirats, un pneu de plus de 5 ans échoue au contrôle technique ([Dubai Media Office, octobre 2020](https://www.mediaoffice.ae/en/news/2020/october/06-10/rta-carries-field-inspection-of-vehicle-tyres-in-dubai)). Le contrôle sur route n'est jamais fait au parc : il est ignoré.

**Ce qui abaisse la confiance.** Des traces d'inondation dans un rapport ne sont pas chiffrées : personne ne sait jusqu'où l'eau est montée. Avec elles, comme avec un moteur qui n'a pas démarré, la valeur reste affichée, mais l'affaire n'est jamais « bonne ». Une voiture sans moteur n'est pas comparable, ni une voiture brûlée, démontée, vendue pour la casse ou sans numéro de châssis : rien n'est compté, et le site dit pourquoi.

**Les prix** viennent de pages publiques de garages indépendants, de carrossiers, de vendeurs de pneus et de pièces, d'assureurs et d'articles de presse aux Émirats, lues en décembre 2026 et en janvier 2027. Chaque prix garde ses sources (lien, date, ce que la page en dit). Pour chaque réparation et chaque catégorie de voiture, trois montants : ce que demande un garage bon marché, ce qu'on paie d'habitude (le seul compté), ce que demande un garage cher. Les catégories :
- **A** : petites voitures (Sunny, Corolla, Elantra) ;
- **B** : berlines, SUV moyens et monospaces (Camry, Altima, X-Trail) ;
- **C** : grands 4x4 et pick-up (Land Cruiser, Patrol, Hilux, Tahoe) ;
- **E** : autres marques américaines et européennes (Ford, Chevrolet, Jeep, Volkswagen, Peugeot) ;
- **D** : marques premium japonaises, coréennes et américaines (Lexus, Infiniti, Genesis, Cadillac) ;
- **G** : marques premium allemandes et européennes (Mercedes, BMW, Audi, Volvo) ;
- **L** : luxe (Range Rover, Porsche, Maserati, Bentley), et ce dont les pièces coûtent autant chez les autres (`BEST`, dans `src/repairs.ts`) : versions sportives (BMW M, AMG, Audi RS), plus grands modèles (Classe S, Série 7, A8…), quelques supercars (Corvette, GT-R).

`published` nomme les catégories pour lesquelles un prix est publié ; pour les autres, il est déduit de l'écart entre les catégories sur les réparations publiées pour toutes. Les prix sont repris tels que publiés, presque toujours avant la TVA de 5 %.

**Les réparations habituelles d'un âge** (`typicalRepairs`) sont ce qu'il a fallu en moyenne aux voitures inspectées, aux prix de la catégorie de la voiture, avec la moitié centrale comme fourchette. La moyenne, et non la médiane : c'est ce que les réparations coûtent vraiment sur l'ensemble des voitures, et chaque réparation comptée selon sa fréquence s'additionne jusqu'au total montré. Les âges vont par tranches de 5 ans ; à moins de 12 voitures dans la tranche, on prend tous les âges ; à partir de 40 voitures de la même catégorie, celles-là seulement. Quand la maison dit que la voiture roule, on ne regarde que celles qui roulent. Ce que ses dommages déclarés comptent déjà n'est pas compté deux fois. L'analyse nomme celles qui pèsent le plus : combien de voitures en ont eu besoin (« 8 voitures sur 10 »), leur prix à chaque fois et ce que cela ajoute ; puis toutes les autres, plus rares, ensemble, avec les parties de la voiture qu'elles touchent (`usualParts`, dans `prototype/src/lib/repair-ops.ts`). Elle conseille de voir la voiture.

**Ce qui n'est pas un dommage.** Dans les lignes des dommages et des remarques, les fiches d'Al Qaryah écrivent aussi les papiers de la voiture (« HAYAZA », son certificat de possession), le pays pour lequel elle a été faite (« KOREAN SPECS »), un passé sans accident, un compteur faux, ou qu'elle est vendue pour l'export seulement ; et « Unkown » quand la maison ne sait pas. `aqTold` (`src/alqaryah.ts`) met chaque mot à sa place, quelle que soit son orthographe : aux normes de la voiture, et donc à sa valeur ; au compteur, qui ne compte alors plus ; à son état déclaré. Seul ce qui reste est un dommage.

**Une voiture dont les dommages ne sont pas encore connus.** Al Qaryah, PLC Auction, Copart et Gulf Cars Auction déclarent les dommages de leurs voitures, mais pas toujours dans leurs listes : tant que personne n'a ouvert la fiche d'une voiture, on ne sait rien des siens. La compter comme intacte l'estimerait bien trop bas. Elle est donc comptée comme la moyenne des voitures de la même maison dont les dommages sont connus, vues ces 90 derniers jours (`houseRepairs`, dans `src/repairs.ts` ; `withDamage`, dans `src/view.ts`). À moins de 12 voitures connues, seul l'habituel de son âge est compté. Le champ `unread` le dit, la confiance est faible, et l'affaire n'est jamais « bonne ». Dès que sa fiche est lue, ses propres dommages prennent la place. Les pertes totales de Copart ont leur propre règle, ci-dessous.

**Une voiture vendue comme perte totale** (les voitures sinistrées de Copart) **ou touchée de partout** (« All Over », tonneau, structure) n'a pas de rapport, et ses dommages déclarés disent où elle a été touchée, pas jusqu'où. Aux Émirats, la police d'assurance automobile unifiée dit une voiture perdue quand la réparer coûte plus de [50 % de sa valeur](https://rulebook.centralbank.ae/node/3013) : ses réparations comptent donc pour la moitié de sa valeur, ou pour tout ce qu'on lui connaît à réparer quand c'est plus (`totalLoss`, dans `src/repairs.ts`). C'est un ordre de grandeur prudent, et non un devis : la confiance est faible.

## Ce qu'il ne garde pas

Le canal en direct indique aussi l'appareil et le pays de chaque enchérisseur. Le collecteur ne le garde jamais.

Certains rapports d'inspection ajoutent une page de contrôle d'immatriculation, avec le VIN complet, le numéro de moteur et le nom de l'inspecteur. Le collecteur ne la garde pas : il ne garde que le tableau d'état Car Check.

## Règles de politesse

- **Une requête à la fois par site,** au moins une seconde d'écart (un quart de seconde pour les photos, servies par un CDN). La liste complète arrive compressée (environ 200 Ko).
- **Après une erreur,** il réessaie avec des délais croissants.
- **S'il est refusé** (401 ou 403), il s'arrête 30 minutes et le signale dans son journal. Il ne cherche jamais à contourner un refus.
- **Il se présente sous un nom générique.** Ce nom se règle (`EA_USER_AGENT`), si un site veut reconnaître le collecteur.

## Lancer

Il faut Node 22.18 ou plus récent, qui inclut SQLite et TypeScript.

```bash
cd collector && npm install
```

Pour le faire tourner en continu :

```bash
npm start
```

Le serveur Raynlens ([`server/`](../server)) fait tourner la même collecte (`src/engine.ts`) et sert en plus le site et l'extension en direct. Lancez l'un ou l'autre, pas les deux : ils liraient les sites deux fois et écriraient dans la même base.

Pour une passe complète (liste, toutes les fiches et les sites de revente), puis arrêt :

```bash
npm run once -- --details=all --resale
```

Pour lire tout de suite les rapports d'inspection des lots ouverts qui n'ont pas encore été lus (la collecte en continu le fait d'elle-même, quelques-uns à la fois) :

```bash
npm run reports
```

Pour voir ce que contient la base :

```bash
npm run status
```

Pour écrire les lots ouverts dans `data/lots.json` et `data/lots.csv` :

```bash
npm run export
```

Pour donner au prototype une image des données (lots ouverts, valeurs de revente et photos) :

```bash
npm run snapshot
```

Il écrit `prototype/public/data/lots.json` et les photos principales dans `prototype/public/photos/`, assemblées par planches de 6 : un artefact claude.ai ne peut pas contenir plus de 512 fichiers. Les voitures qui ont une valeur de revente viennent en premier, puis les autres, chaque groupe par heure de clôture, pour qu'une page charge peu de planches. Chaque photo n'est téléchargée qu'une fois, puis gardée dans `data/photos/`. Pour ne télécharger aucune photo et faire les planches avec celles déjà gardées : `npm run snapshot -- --no-photos`.

Pour lancer les tests :

```bash
npm test
```

## Réglages

| Variable | Par défaut | Rôle |
| --- | --- | --- |
| `EA_LIST_EVERY_S` | 300 | Intervalle entre deux relectures de la liste, en secondes |
| `EA_GAP_MS` | 1000 | Écart minimum entre deux requêtes au même site, en millisecondes |
| `EA_DETAIL_MAX_AGE_H` | 24 | Âge maximum d'une fiche avant relecture, en heures |
| `EA_DB` | `data/emirates-auction.db` | Fichier de la base |
| `EA_USER_AGENT` | nom générique | Nom donné aux sites |
| `RESALE_EVERY_S` | 3600 | Intervalle entre deux lectures de Cars24, en secondes |
| `CS_EVERY_S` | 14400 | Intervalle entre deux lectures complètes de CarSwitch, en secondes ; une lecture arrêtée avant la fin est refaite l'heure suivante |
| `CS_GAP_MS` | 25000 | Écart entre deux pages de CarSwitch, en millisecondes : plus vite, le site répond par un contrôle anti-robot au bout de 25 à 30 pages |
| `OK_EVERY_S` | 1800 | Intervalle entre deux recherches des voitures qui manquent d'annonces, en secondes ; les annonces d'ok.com qu'il leur faut sont lues à la suite |
| `OK_GAP_MS` | 10000 | Écart entre deux pages d'ok.com, en millisecondes |
| `OK_MAP_EVERY_H` | 24 | Intervalle entre deux lectures de la carte d'ok.com, en heures |
| `AVG_EVERY_H` | 168 | Intervalle entre deux lectures des prix moyens de GCC Car Deals, en heures |
| `AW_EVERY_S` | 1800 | Intervalle entre deux lectures d'Al Wataneya (listes, puis fiches dues), en secondes |
| `AW_BID_EVERY_MIN` | 60 | Âge maximum de la fiche d'une voiture Al Wataneya en vente, pour son enchère la plus haute, en minutes ; toutes les 10 puis 5 minutes dans ses trois dernières heures |
| `AW_MAX_AGE_H` | 24 | Âge maximum d'une fiche Al Wataneya dont les enchères ne sont pas encore ouvertes, ou qui n'est pas une voiture, en heures |
| `GC_EVERY_S` | 600 | Intervalle entre deux lectures du calendrier de Gulf Cars Auction, en secondes |
| `GC_HALL_S` | 10 | Pendant une de ses ventes : intervalle entre deux questions sur la voiture qui passe, en secondes |
| `GC_GAP_MS`, `GC_PHOTO_GAP_MS` | 2000, 500 | Écart entre deux demandes à son service, et à ses photos, en millisecondes |
| `RETRY_MS` | 2000 | Première attente après une requête qui échoue, en millisecondes ; les suivantes sont plus longues |
| `EA_CDN_GAP_MS` | 250 | Écart minimum entre deux téléchargements de photos, en millisecondes |
| `PROTOTYPE_DIR` | `../prototype` | Dossier du prototype, où `npm run snapshot` écrit |

## La base (SQLite)

| Table | Contenu |
| --- | --- |
| `lots` | Un lot par ligne, tel qu'il est maintenant : `open`, `closed` (terminé, avec son prix final) ou `withdrawn` (retiré avant sa fin) |
| `changes` | Chaque modification faite par le site : quel champ, quand, avant et après |
| `bids` | Chaque enchère vue en direct : lot, heure, prix, nombre d'enchères et fin |
| `pulls` | Chaque relecture de la liste, avec ce qu'elle a trouvé |
| `resale` | Une annonce de revente par ligne, avec son prix actuel : `listed` (en ligne) ou `gone` (retirée) |
| `resale_prices` | Chaque prix vu pour une annonce |
| `resale_pulls` | Chaque lecture d'un site de revente, avec ce qu'elle a trouvé |
| `reports` | Le rapport d'inspection de chaque lot : lien, date de l'inspection, éléments et remarques lus (`read`), PDF illisible (`unknown`) ou absent (`missing`) |
| `aw_cars` | Un véhicule d'Al Wataneya par ligne : ce que disent sa liste et sa fiche, dont son enchère la plus haute (le montant seulement) |
| `gc_sales`, `gc_cars` | Les ventes annoncées par Gulf Cars Auction et leurs voitures : les faits de chacune, quand elle a quitté la liste de sa vente (`gone_at`), si elle a été retirée avant son tour (`withdrawn`), quand la maison la proposait encore après la vente (`listed_at`), et depuis quand elle ne la propose plus (`left_at`) |
| `sights`, `sight_batches` | Ce que montrent les photos de chaque voiture (jamais les photos), lesquelles ont été regardées (une empreinte de leur adresse) et avec quelles consignes ; et les voitures dont la réponse est attendue |
| `aw_results` | Comment chaque vente d'Al Wataneya s'est terminée : la dernière enchère, lue après la clôture (`after` = 1) ou dans ses dernières minutes (`after` = 0) |

La réponse brute du site est gardée avec chaque lot. Si le site change sa façon d'écrire une donnée, on peut ainsi la relire sans tout recollecter. Quand la lecture des fiches s'améliore, le collecteur relit à son démarrage les fiches qu'il garde, sans rien redemander au site. Les données restent sur la machine qui fait tourner le collecteur : le dossier `data/` n'est pas versionné.

## Limites

- **Changement du site :** si le site change de structure, la lecture peut demander une adaptation. Les tests couvrent la lecture des données.
- **Ce que le site laisse vide :** le VIN et la finition ne sont jamais remplis ; le kilométrage et le carburant manquent souvent (« N/A »). Le collecteur ne peut pas les inventer.
- **Acceptation du prix final :** les conditions des lots indiquent souvent « Conditional on provider's approval » : la vente au dernier prix dépend alors de l'accord du vendeur, et le site ne dit pas s'il l'a donné. Le champ `approved` du canal en direct est gardé, mais son sens n'est pas documenté.
- **Prix de revente :** les sites de revente affichent des prix demandés, et non des prix de vente conclus. La valeur estimée est donc haute : un particulier ou un marchand revend souvent moins cher.
- **Couverture :** Cars24 vend surtout des voitures récentes (2018 à 2026), alors qu'Emirates Auction vend surtout des voitures de 2004 à 2016. Le 17 décembre 2026, 636 voitures sur 2 084 avaient une valeur (409 avec les anciennes règles) ; 585 sont des épaves ou sans papiers, environ 430 n'ont pas d'annonce à moins de quatre ans, et environ 420 sont des modèles absents de Cars24 (Nissan Tiida, Mitsubishi Lancer, Toyota Hilux…). Pour les voitures plus anciennes, les autres sources comptent : ok.com, et les annonces de dubizzle et de YallaMotor que l'extension envoie.
- **Fonctionnement en continu :** il faut une machine toujours allumée, par exemple un petit serveur. Le serveur Raynlens (`server/`) y fait tourner la collecte.
