# Serveur Raynlens

Le serveur fait tourner la collecte sans arrêt (celle du [collecteur](../collector)) et sert, à une seule adresse :

- le site (la maquette construite, `prototype/dist/`) ;
- les voitures de la vente avec tout ce que l'analyse demande (`/api/lots`) ;
- chaque changement dès qu'il arrive (`/api/live`) : une nouvelle offre, un lot ajouté ou modifié (fiche lue, valeur de revente, clôture), un lot retiré ;
- l'état de la collecte (`/api/status`) ;
- les photos des lots, chacune téléchargée une seule fois au format du site (`/photos/lot/…`) ;
- avec une clé, l'analyse des photos de chaque voiture par une IA, qui dit où elle est touchée et jusqu'où ;
- un signe de vie pour l'hébergeur (`/health`).

Le site et l'extension suivent ainsi la vente en direct, au lieu d'une copie figée des données. La base garde tout l'historique : chaque offre vue, chaque modification du site, les annonces de revente et leurs prix, le dernier prix de chaque lot terminé.

## Lancer

Il faut Node 22.18 ou plus récent.

```bash
cd collector && npm install
```

```bash
cd prototype && npm install && npm run build
```

```bash
cd server && npm install && npm start
```

Puis ouvrir http://127.0.0.1:8787. Arrêt propre avec Ctrl+C.

Le serveur fait la collecte lui-même : ne lancez pas en même temps `npm start` dans `collector/`, qui lirait les mêmes sites une deuxième fois et écrirait dans la même base.

Pour servir ce que la base contient sans lire les sites (démonstration, second serveur) :

```bash
COLLECT=0 npm start
```

Le serveur relit alors la base toutes les 5 minutes, pour que les lots se ferment avec le temps.

Pour lancer les tests :

```bash
npm test
```

## Réglages

| Variable | Par défaut | Rôle |
| --- | --- | --- |
| `PORT` | `8787` | Port d'écoute |
| `HOST` | `127.0.0.1` | Adresse d'écoute : la machine seule. `0.0.0.0` seulement derrière un proxy ou un pare-feu |
| `SITE_DIR` | `../prototype/dist` | Le site construit |
| `PHOTO_DIR` | `../collector/data/photos/live` | Les photos gardées |
| `COLLECT` | (vide) | `0` : servir la base sans lire les sites |
| `RAYNLENS_KEY` | (vide) | Le code d'accès que demandent les données (voir « Le code d'accès »). Vide : données ouvertes, à garder sur la machine même |
| `RAYNLENS_DEV_KEY` | (vide) | Le code développeur, celui de l'équipe : sans lui, une extension n'envoie rien au site (voir « Le code développeur »). Vide : c'est le code d'accès |
| `RAYNLENS_DEV_FROM` | (vide) | Jusqu'à cette heure (`2027-03-01T00:00+04:00`), une extension construite avant le code développeur envoie encore avec le seul code d'accès |
| `ADMIN_KEY` | (vide) | Ouvre le déménagement vers un nouveau serveur (au moins 24 caractères). À retirer une fois le déménagement fait |
| `BACKUP_DIR` | `backups/` à côté de la base | Où vont les copies quotidiennes de la base |
| `BACKUP_KEEP` | `2` | Combien de copies garder ; `0` : aucune |
| `PUBLIC_URL` | (vide) | L'adresse du site telle qu'on l'ouvre (`https://…`) : Stripe y renvoie les acheteurs. Voir « Comptes et paiements » |
| `STRIPE_SECRET_KEY` | (vide) | La clé secrète de Stripe : `sk_test_…` pour ses paiements d'essai, `sk_live_…` pour les vrais |
| `STRIPE_WEBHOOK_SECRET` | (vide) | Seulement pour une adresse des avis de Stripe faite à la main ; sans elle, le serveur crée la sienne |
| `RESEND_API_KEY`, `MAIL_FROM` | (vides) | La clé de Resend, et l'adresse d'où partent les codes (`Raynlens <codes@votre-domaine>`, sur un domaine vérifié chez Resend) |
| `MAIL_TO_LOG` | (vide) | `1` : les codes vont dans le journal du serveur au lieu d'un e-mail. Pour les essais avec les clés de test de Stripe seulement |
| `ACCOUNTS_DB` | `accounts.db` à côté de la base | La base des comptes |
| `ANTHROPIC_API_KEY` | (vide) | La clé de l'IA qui regarde les photos (voir « L'analyse des photos »). Vide : rien n'est envoyé ni dépensé |
| `RAYNLENS_AI_USD` | `20` | Ce que cette analyse peut coûter dans un mois, en dollars, au plus |
| `ANTHROPIC_BASE_URL` | (vide) | Une autre adresse pour cette IA : pour les tests |
| `STRIPE_API_BASE`, `RESEND_API_BASE` | (vides) | D'autres adresses pour les API de Stripe et de Resend : pour les tests |

La collecte garde les réglages du collecteur : la base, le rythme de lecture, le nom donné aux sites (voir [`collector/README.md`](../collector/README.md)).

## Le code d'accès

Avec `RAYNLENS_KEY`, les voitures, leur analyse et les changements en direct (`/api/…`) ne partent que vers qui donne le code :

- **le site** le demande une fois, sur une page à lui (anglais, français ou arabe, selon la langue choisie sur le site). Un bon code est gardé un an dans un cookie réservé aux adresses `/api/` (`HttpOnly`, `SameSite=Strict`, `Secure` en https) ; un mauvais code fait attendre un peu et le dit. Un lien `https://…/?key=CODE` fait la même chose en un clic ;
- **l'extension** le porte depuis sa construction (`RAYNLENS_KEY=… npm run build:ext`) et l'envoie dans l'en-tête `X-Raynlens-Key`, ou dans l'adresse du flux en direct.

Les espaces et les majuscules ne comptent pas. Le site lui-même (ses pages, ses scripts), `/health` et les photos restent ouverts ; la copie des données que contient la maquette (`/data/`) n'est plus servie. Changer le code : changer `RAYNLENS_KEY`, puis reconstruire l'extension.

## Le code développeur

Ce qui nourrit le site pour tout le monde ne vient que de l'équipe : les ventes suivies en direct, en salle ou en ligne chez Copart, les annonces de dubizzle et de YallaMotor, les ventes des calendriers d'Al Qaryah et de Copart, les voitures et les photos des pages d'Al Qaryah, de PLC Auction et de Copart, et ce que les pages de Marhaba montrent de nouveau. L'extension est la même pour tous. Sa catégorie « Développeur », tout en bas du panneau, s'ouvre avec un code que le serveur vérifie (`GET /api/developer`) ; elle le joint alors à ce qu'elle envoie, dans l'en-tête `X-Raynlens-Dev`. Sans ce code, elle n'envoie rien de tout cela, et le serveur le refuserait (403, `{ "error": "dev" }`).

- `RAYNLENS_DEV_KEY` est ce code (espaces et majuscules ne comptent pas) ; sans lui, le code d'accès en tient lieu.
- Le changer ferme la catégorie partout : le panneau demande alors le nouveau.
- `RAYNLENS_DEV_FROM` laisse le temps d'installer la nouvelle extension : jusqu'à cette heure, l'ancienne nourrit encore le site avec le code d'accès.
- Un mauvais code fait attendre un peu, et 120 essais par heure et par adresse au plus.
- Ce code ouvre `/api/` à lui seul, sans le code d'accès : le script de l'iPhone (`/raynlens.user.js`) n'envoie que lui.

## Comptes et paiements

Les comptes s'allument seuls quand ces variables sont là : `STRIPE_SECRET_KEY`, `PUBLIC_URL`, et `RESEND_API_KEY` avec `MAIL_FROM` (ou `MAIL_TO_LOG=1` avec une clé de test). S'il en manque une, le serveur le dit au démarrage et reste comme avant : le site garde ses comptes simulés et sa barre « MAQUETTE ».

- **Les comptes** : on s'inscrit et on se connecte avec un code de 6 chiffres reçu par e-mail (10 minutes, 5 essais). La session dure 90 jours après la dernière visite : un cookie que seul le serveur lit (`HttpOnly`) sur le site, un jeton envoyé dans l'en-tête `Authorization` par l'extension. Chaque compte a droit à une analyse gratuite, sur une voiture au choix.
- **Le paiement** : sur les pages de Stripe (carte, Apple Pay, Google Pay) ; le site ne voit jamais de carte. Au premier démarrage, le serveur crée sur Stripe ce qu'il faut, une fois : les produits et leurs prix en AED (ceux de `prototype/src/lib/prices.ts`), le portail client et l'adresse des avis (`/api/stripe/webhook`). Stripe renouvelle, envoie les reçus et gère la résiliation dans son portail. Le prix fondateur (149 AED par mois) va aux 50 premiers abonnés Pro.
- **Les chiffres** : l'enchère max, le profit et la valeur de revente ne partent que vers un pass ou un abonnement actif, et vers la voiture de l'analyse gratuite. Les autres reçoivent le verdict en mots, sans les chiffres. Le code d'accès (`RAYNLENS_KEY`) reste demandé en plus, tant qu'il est là.
- **L'extension** se connecte avec un compte Pro ou Marchand, par le même code e-mail ; elle garde son jeton et le perd à la déconnexion.
- **Essai complet sans vrai paiement** : une clé `sk_test_…` de Stripe et `MAIL_TO_LOG=1`. Les paiements d'essai n'ouvrent rien une fois les vraies clés en place, et inversement.
- **La sauvegarde** : la base des comptes est copiée chaque jour comme celle de la collecte, sous son propre nom.

## L'analyse des photos

Avec `ANTHROPIC_API_KEY`, le serveur donne à regarder à une IA (Claude, d'Anthropic) les photos de **toutes les voitures** que montre le site, et leurs réparations sont comptées d'après ce qu'elles montrent ([`collector/README.md`](../collector/README.md#réparations)). Sans cette clé, rien ne part, et le site reste comme avant.

- **Dans quel ordre** : d'abord les voitures dont la vente est en cours ou commence dans les 3 heures, une par une, tout de suite ; puis les autres à venir, de la plus proche à la plus lointaine, et enfin celles déjà passées, par paquets de 40, à moitié prix, dont la réponse vient le plus souvent dans l'heure.
- **Une seule fois chacune**. Une voiture n'est regardée de nouveau que si sa maison en montre au moins 3 photos de plus, ou d'autres que celles déjà vues, ou si les consignes ont changé (`SIGHT_VERSION`). « Brûlée » et « vidée de ses pièces » ne sont crues que vues deux fois. Chez Marhaba et Gulf Cars Auction, qui ajoutent les photos peu à peu, une voiture qui n'en a encore qu'une ou deux attend les autres, jusqu'à 3 heures de sa vente.
- **Un second regard pour les voitures douteuses**. Le premier coûte presque rien et tombe le plus souvent juste, mais ses erreurs coûtent cher à l'acheteur : un choc fort qui n'existe pas, ou un choc déclaré qu'il ne voit pas. Une voiture à venir qu'il dit touchée fort, avec un airbag ouvert, brûlée ou vidée de ses pièces, ou bien sans choc là où sa maison en déclare un et où ses photos la montrent, est donc regardée une seconde fois, sur les mêmes photos, par un modèle plus précis et vingt fois plus cher. C'est lui qui a le dernier mot ; en attendant, le site montre ce qu'a dit le premier. Ces seconds regards ont la part du plafond que les premiers laissent (ce qui dépasse 10 $, et au moins la moitié), répartie sur le mois, pour les ventes les plus proches d'abord.
- **Quelles photos** : 10 au plus, réduites à 800 × 600. Celles d'Emirates Auction, de Marhaba, d'Al Wataneya, d'Al Qaryah et de Gulf Cars Auction viennent de leur serveur de photos, une à la fois, avec la même politesse que la collecte ; une maison qui en refuse une est laissée en paix 30 minutes, la voiture concernée passe après les autres, et une photo refusée deux fois n'est plus demandée. Un lot d'Emirates Auction dont aucune photo ne montre l'extérieur n'est pas regardé. Chez Al Qaryah, une voiture n'en a qu'une tant que sa fiche n'a pas été lue : la fiche donne les adresses des autres, et la voiture est alors regardée de nouveau. Celles de PLC Auction et de Copart sont les petites copies envoyées par l'extension de l'équipe, une par voiture. Les photos ne sont pas gardées.
- **Ce qui ne part pas** : le nom de la voiture, celui de sa maison, son numéro de lot, ni les photos où Emirates Auction montre le numéro de châssis et les clés.
- **Ce que cela coûte** : environ un dixième de centime de dollar par voiture, et moins de deux centimes pour un second regard ; la moitié par paquets. Une fois `RAYNLENS_AI_USD` atteint, l'analyse attend le mois suivant. Sans crédit, ou si la clé est refusée, elle réessaie toutes les heures ; le reste du site n'en souffre pas.

`GET /api/status` dit où elle en est (`eyes`) : combien de voitures regardées, combien avec un choc fort, un choc léger ou rien, combien l'ont été une seconde fois (et combien n'avaient finalement pas de choc fort, ou en avaient un), combien attendent leur premier ou leur second regard, et pourquoi elle se repose. Dans le journal, ses lignes commencent par « eyes: ». Pour contrôler ce qu'elle dit d'une voiture, l'équipe a `GET /api/eyes/<voiture>` : ce qui a été vu, et, avec le numéro d'une photo à la suite, cette photo telle qu'elle a été regardée.

## Ce que voit le site

- **Le serveur ajoute une balise à la page qu'il sert** : `<meta name="raynlens:api" content="api/">`. Avec elle, le site lit les voitures sur le serveur, puis suit les changements. Sans elle (le site seul, ou la maquette sur claude.ai), il lit son fichier `data/lots.json`, comme avant. Il le lit aussi si le serveur ne répond pas.
- **Les offres s'affichent au plus une fois par seconde**, toutes ensemble, pour que les chiffres d'un même affichage concordent : enchère, frais, profit, score, verdict, temps restant. Une enchère qui vient de changer s'allume un instant, sans fondu si l'appareil demande moins d'animations.
- **L'en-tête de la vente dit où en est la page** : en direct, avec l'heure de la dernière offre ; connexion en cours ; Emirates Auction pas lu pour le moment (par exemple après un refus du site), avec l'heure des données ; connexion perdue, avec une reconnexion automatique. Le pied de page, le calendrier et l'analyse d'une voiture disent aussi « en direct ».
- **Un lot retiré** quitte la liste ; si sa page est ouverte, elle dit que le lot a quitté la vente. Les lots terminés restent 48 heures, avec leur dernier prix.
- **Après une coupure**, le navigateur reprend où il en était : il donne le numéro du dernier changement reçu, et le serveur lui renvoie ceux qu'il a manqués (il garde les derniers : jusqu'à 5 000 enchères, ou 500 voitures). Si le serveur a redémarré, si plus de 200 lots changent d'un coup, ou s'il en a manqué trop (un ordinateur en veille toute la nuit), il relit toutes les voitures. Coupé cinq fois de suite avant un mot du serveur, il les relit aussi.

## L'extension

Construite avec l'adresse du serveur, l'extension lit ses voitures sur le serveur : les badges sur Emirates Auction relisent les données au plus une fois par minute (l'enchère d'une page ouverte vient toujours de la page elle-même), et le panneau latéral suit les changements en direct. Elle n'emporte aucune donnée avec elle. Si le serveur ne répond pas, elle montre les derniers chiffres reçus, dit de quand ils datent dès qu'ils ont plus de dix minutes, et n'en montre plus aucun au bout d'un jour (`prototype/src/lib/late.ts`) ; elle redemande toute seule. Si le serveur refuse son code d'accès, elle demande d'installer la nouvelle version.

```bash
cd prototype && RAYNLENS_SERVER=https://serveur.exemple RAYNLENS_KEY=CODE npm run build:ext
```

L'adresse doit être en https ; en http, seulement sur l'ordinateur même, pour un essai (`RAYNLENS_SERVER=http://127.0.0.1:8787`). La construction ajoute ce serveur aux autorisations de l'extension. Sans `RAYNLENS_SERVER`, l'extension reste comme avant : elle lit les données qu'elle contient.

## Les adresses

| Adresse | Réponse |
| --- | --- |
| `GET /api/lots` | Les voitures de la vente (ouvertes, et terminées depuis moins de 48 h), au format de `data/lots.json`, avec `live: { run, seq, since }` : le numéro du dernier changement qu'elles contiennent. Compressées (br ou gzip) ; l'ETag est ce numéro, et une copie à jour reçoit 304 |
| `GET /api/lots?light=1` | Les mêmes voitures, réduites à l'essentiel des listes (photo, nom, enchère, chiffres), les champs rangés sans répéter leur nom (`prototype/src/lib/light.ts`) : 8 fois moins de données. Le site s'ouvre avec elles ; l'extension lit la liste entière |
| `POST /api/details` | Le reste de ces voitures, demandé par le site quand il les montre de près : `{ ids: [...] }`, 40 au plus, réponse `{ lots }` au format de `/api/lots`, avec en plus les voitures semblables déjà passées aux enchères (`past` : cette même voiture lors d'une vente passée, celles du même modèle, de la même année à un an près et du même groupe de kilométrage, puis les autres du modèle ; pour chacune, la dernière enchère et ce qu'elle est devenue) ; celles que le site n'a plus manquent. Les clés sont dans le corps de la demande : ni l'adresse, ni le journal ne disent quelle voiture est regardée. 7 200 par heure et par adresse au plus |
| `GET /api/repair-prices` | Les prix des réparations, avec leurs sources, pour la page Méthode |
| `GET /api/live?since=run.seq` | Les changements après ce numéro, en événements envoyés par le serveur (`text/event-stream`) : `bid` `{ id, price, bids, endsAt }`, `hallbid` `{ id, bid }` (l'enchère de la voiture qui passe en salle : le montant seulement), `lots` `{ lots, drop }`, `reload` (relire `/api/lots` : trop de changements à la fois, ou une vente de Marhaba ajoutée, déplacée ou retirée), `halls` `{ halls, rooms, shut }` (`rooms` : le numéro de la salle en direct de chaque vente dont on le connaît, `{ "aq-20270114": "…" }`, chez Marhaba tant qu'elle est ouverte ; `shut`, quand il y en a : les ventes de Marhaba dont l'heure est venue, mais dont la salle n'est pas ouverte, `["mh-1875"]` ; `halls` : où en est chaque vente en salle suivie : numéro de passage, voiture, depuis quand, voitures suivantes ; une voiture que le site n'a pas y est avec ce que la salle en montre, `make`, `model`, `year`, `photo`, `bid` et `green`, et les cinq dernières de ces voitures déjà passées sont dans `gone`, jusqu'à ce que le site les ait ; une vente sur plusieurs voies a une entrée par voie, avec son nom `lane` et les numéros de passage qui lui reviennent, `from` et `to`, et `reached`, le plus loin où elle est allée, quand la salle rappelle une voiture laissée de côté ; `every`, quand personne n'est dans la salle et que le serveur la suit par la page de sa maison : toutes les combien de secondes ; et `still`, depuis quand plus rien n'y bouge, sa salle ouverte et sans pause annoncée (chez Al Qaryah, une voie, tant que l'autre avance) ; et `ended`, quand une voie est terminée alors que l'autre continue : depuis quand plus rien n'y bouge (`lost` y est alors vrai aussi) ; envoyé à la connexion, puis à chaque voiture), et `status` toutes les 30 secondes. Chaque changement porte son numéro (`id: run.seq`) ; le navigateur le redonne de lui-même après une coupure. Avec `&light=1`, les voitures de `lots` sont réduites à l'essentiel, comme dans `/api/lots?light=1` |
| `GET /api/status` | Où en est la collecte : canal en direct, dernière offre, dernière lecture de la liste, pause éventuelle, nombre de navigateurs qui suivent, photos, analyse des photos (`eyes`), place prise sur le disque |
| `GET /api/eyes/<voiture>`, `GET /api/eyes/<voiture>/<n>` | Pour l'équipe, avec le code développeur : ce que l'analyse a vu d'une voiture, par sa clé (`mh-12345`, ou le numéro seul pour Emirates Auction), et combien de photos elle a à regarder ; puis l'une d'elles, à partir de 0, telle qu'elle est regardée. La photo est redemandée à la maison : 1 200 par heure et par adresse au plus, et aucune tant que la maison vient d'en refuser une |
| `POST /api/estimate` | Pour l'extension sur les pages d'Al Qaryah, de PLC Auction et de Copart, que le serveur ne lit pas : elle envoie les voitures affichées à l'écran (`{ cars: [...] }`, avec `house: 'pl'` pour PLC Auction et `house: 'cp'` pour Copart ; 150 au plus, des faits sur la voiture seulement ; `live: true` et `lane` pour une voiture lue dans une vente en direct de Copart, dont la page ne donne pas la date : elle est de la vente en cours), et reçoit `{ lots, site }` : les voitures au format de `/api/lots`, et les numéros de celles que le site a. Avec le code développeur, elles sont gardées, et celles dont la vente est connue rejoignent `/api/lots` ; la réponse dit alors aussi, dans `photos`, les numéros de lot d'Al Qaryah dont le site a la photo, et dans `wants`, les voitures de PLC Auction et de Copart dont il lui en manque une (chez Copart, aussi celles dont il n'a que la petite photo d'une liste, quand leur page est ouverte) ; la liste d'une vente d'Al Qaryah en cours dit aussi quelles voitures restent à venir (`halls.ts`, `listed`). La fiche d'une voiture d'Al Qaryah envoie aussi, dans `views`, les adresses de toutes ses photos (30 au plus), pour l'analyse des photos. Une liste d'Al Qaryah ne dit pas toujours le jour de sa vente : chaque voiture porte alors, dans `list`, le numéro et le titre de la vente affichée, le serveur retrouve ce jour (`collector/src/alqaryah.ts`, `aqDayOf`), et ce numéro devient celui de la salle. Sans ce code, rien n'est gardé : chaque voiture est seulement jointe à ce que le site sait déjà d'elle, pour que chacun lise la même enchère max. Le journal n'en dit rien, sauf la forme d'une adresse de photo inconnue (chiffres et lettres masqués) ; 1 200 demandes par heure et par adresse au plus |
| `POST /api/listings` | Pour l'extension sur les pages de dubizzle et de YallaMotor, avec le code développeur : les annonces de voitures d'occasion de la page ouverte à la main, ou par le bouton du panneau (`{ ads: [{ url, year, km, price, trim, specs, fuel }] }` ; 60 au plus, 2 000 demandes par heure et par adresse). Réponse `{ taken, fresh }` : combien peuvent servir, et combien sont nouvelles ou à un autre prix. Les valeurs sont recalculées 30 secondes après, une fois pour toutes les pages reçues entre-temps, et toutes les 2 minutes au plus. Rien n'est retenu de qui a ouvert la page |
| `POST /api/marhaba` | Pour l'extension sur les pages de Marhaba, que le serveur lit lui-même, avec le code développeur : les numéros des voitures et des ventes que la page montre (`{ cars: [12345], sales: [1875] }` ; 600 voitures et 60 ventes au plus, 1 200 demandes par heure et par adresse). Réponse `{ on, sales: [{ id, at, cars, total }], news: { cars, sales }, reading, readAt }` : combien de ces voitures sont sur le site ; celles de ces ventes qu'il a, à venir ou en cours, avec le nombre de leurs voitures et celui que Marhaba annonce ; combien de voitures et de ventes sont nouvelles pour lui ; si Marhaba est en train d'être lue, et quand elle l'a été. Ce qui est nouveau est lu aussitôt, ou dix minutes après la lecture précédente, une fois chacun |
| `GET /api/developer` | Dit si le code de l'en-tête `X-Raynlens-Dev` est celui de l'équipe : 200, 403, ou 429 après trop d'essais. Pour la catégorie « Développeur » du panneau |
| `GET /api/wanted` | Avec le code développeur : les annonces qui manquent aux voitures à venir : combien de voitures en attendent (`cars`), les modèles qui en aideraient le plus (`wanted: [{ make, model, from, to, cars }]`), que le panneau propose d'ouvrir d'abord, et les pages à ouvrir par le bouton qui récupère les annonces : d'abord l'essentiel (`pages: [{ make, model, year, cars }]`), c'est-à-dire les voitures sans aucun prix, puis celles vendues aujourd'hui ou demain (jour des Émirats) sur un prix moyen ou moins de quatre voitures comparées ; à part, les autres (`later`), dont le prix tient déjà, et les voitures de plus de 20 ans, que ces sites n'ont presque pas. Dans chaque liste, les modèles jamais vus en vente viennent en dernier. 800 pages au plus par liste, la même pour tous |
| `POST /api/photo/pl-<voiture>`, `POST /api/photo/cp-<lot>` | Pour l'extension, avec le code développeur : la petite copie (JPEG, 200 Ko au plus) de la photo d'une voiture de PLC Auction ou de Copart que le site montre sans photo. La première reste ; mais une photo de moins de 320 pixels de large, celle d'une liste de Copart, laisse la place à une plus grande. 1 200 par heure et par adresse au plus |
| `POST /api/hall` | Pour l'extension, avec le code développeur : la voiture qui passe dans une vente en salle, ou dans une vente en ligne de Copart, telle que la montre la page de cette vente ouverte dans ce navigateur (`{ house: 'mh', 'aq', 'gc' ou 'cp', page, blocks: [{ branch, lane, run, lot, name, year, photo, age, bid, bidAge, green, greenBid, next, whole, pause }] }` : de l'enchère, le montant et depuis quand, jamais l'enchérisseur ; `green`, le feu de la salle, quand elle le montre : vert, la plus haute enchère gagne, sinon le vendeur peut encore la refuser ; `greenBid`, l'enchère au moment où cette page l'a vu passer au vert ; `page`, un mot tiré au hasard qui distingue les salles ouvertes ; `lane` et `lot`, chez Al Qaryah, qui vend sur deux voies à la fois, et chez Copart, sur cinq : chacune se suit à part ; `whole` : ce sont toutes les voitures à venir (chez Copart, même s'il n'y en a plus : la voiture qui passe est alors la dernière) ; `photo`, l'adresse de la photo que la salle montre à tous, prise seulement sur le serveur de photos de la maison : elle fait reconnaître une voiture dont le numéro de passage a changé, évite de prendre une voiture que le site n'a pas pour une autre du même nom, et lui sert d'image ; `pause`, `{ prayer, left, age }` quand la vente est en pause : pour la prière ou non, combien de temps encore si la salle le dit, et depuis quand ; `room`, à côté de `page`, le numéro de la salle, qui est dans son adresse, et chez Gulf Cars Auction celui de la vente, toujours donné : sa salle ne désigne une voiture que par sa place, et le serveur la retrouve dans la liste de cette vente (`numbered`) ; ou, sans voiture (`blocks: []`), `ended`, chez Marhaba : `room` quand la page dit la vente de cette salle finie, `all` quand elle dit qu'aucune vente n'est en cours, ce que le serveur ne croit pas tant qu'une autre page montre encore une voiture de la vente). Il répond `{ taken, halls: [{ sale, lane }] }` : combien de voitures il a reconnues et, dans l'ordre des `blocks`, la vente et la voie de chacune (`null` quand il n'en a pas trouvé). Il le dit aussitôt à tous ceux qui suivent (`halls` et `hallbid` de `/api/live`), et garde l'heure de passage, la dernière enchère vue et le feu de chaque voiture (table `hall_cars`). Si plusieurs personnes ont la même salle ouverte, l'enchère suit une seule page, sauf si une autre en montre une plus haute et plus récente : une voiture passée ou retirée n'est plus proposée. Le feu est vert dès qu'une page le montre vert, et ne l'est plus quand cette page ne le montre plus. Une pause finit dès qu'une page qui la montrait ne la montre plus, ou avec une enchère faite depuis. Sans nouvelle pendant 100 secondes, la salle est dite « pas suivie » : rien n'est deviné (`src/halls.ts`). 20 000 par heure et par adresse au plus : une page peut suivre cinq voies |
| `GET /api/hall` | Les dernières enchères vues en salle, sur les voitures qui passent ou qui sont passées depuis moins de 10 minutes (`{ cars: { "mh-12345": { bid, on, done, result } } }` ; `result`, une fois son passage fini : vendue, retirée ou en attente du vendeur, et à quoi cela se voit ; absent quand rien ne le dit) : pour l'encadré de l'extension sur la page d'une voiture, qui les redemande toutes les 2 secondes pendant son passage, plus rarement avant et après. La même liste pour tous : l'extension y cherche elle-même sa voiture, et le serveur ne sait pas laquelle est regardée. |
| `GET /api/passing` | Les voitures qui vont passer dans les ventes en salle en cours, pour l'alerte de passage de l'extension et pour l'ouverture automatique des salles ; et celles des voies de Copart que quelqu'un a suivies, pour la seconde seulement : `{ halls: [{ house, sale, lane, branch, empty, pause, soon, left }], next }`, une entrée par voie, y compris celle que personne n'a encore ouverte quand l'autre est suivie, mais pas une voie d'Al Qaryah qui est terminée, ou bien où il n'y a plus personne ni aucune voiture à venir. `soon` : la voiture en cours et les 10 suivantes (`{ id, n, run, name, year, max, about }`, `n` voitures avant son tour) ; `left` : toutes celles qui restent à passer ; `empty` : depuis quand rien ne dit où en est la salle, `null` sinon ; `alone` : depuis quand le serveur la suit seul, par la page de sa maison, ou chez Gulf Cars Auction par la liste de ses voitures, dès l'heure de la vente (`empty` est alors `null`) ; les deux manquent quand la salle n'est pas encore ouverte ; `unknown` : combien de voitures de suite le site n'a pas, jusqu'à celle qui passe (absent quand il a celle-ci) : la liste de la vente est alors à relire ; `next` : l'heure de la prochaine vente. La même réponse pour tous : l'extension y cherche elle-même les voitures suivies, et le serveur ne sait pas lesquelles. Avec les comptes, l'enchère max ne part que pour une formule payante |
| `GET /api/sales` | Les ventes en salle à venir et en cours, la plus proche d'abord (`{ sales: [{ house, id, at, endsAt, branch, cars, room }] }`, `room` : le numéro de la salle en direct, chez Al Qaryah, quand on le connaît) : pour le rappel de l'extension au début de chacune, et l'ouverture automatique. Celles de Copart, en ligne, y sont pour la seconde seulement ; celle qui est en cours donne ses voies connues (`lanes`), et `more` : vrai quand ses voitures disent qu'il en reste d'autres. La même liste pour tous |
| `POST /api/sales` | Pour l'extension, avec le code développeur : les ventes que le calendrier d'Al Qaryah annonce, tel que le montre leur page ouverte dans ce navigateur (`{ from, to, sales: [{ day, place, time }] }` : du premier au dernier jour lu, une vente par jour, son dépôt, son heure quand la page la donne). Le site les montre avant d'avoir une seule de leurs voitures ; sans heure annoncée, avec l'heure habituelle de la maison (17 h 15), dite comme telle. Une vente absente d'un calendrier relu est annulée. Ou les numéros des salles en direct que donne leur liste de voitures (`{ rooms: [{ day, room }] }`), gardés dans la table `hall_rooms` : le site mène alors droit à la salle. Ou le calendrier de Copart (`{ house: 'cp', now, read, from, to, sales: [{ at, place, yard }], unsure }`) : l'heure exacte de chaque vente et le numéro de son dépôt, l'horloge du navigateur et depuis quand sa page le montre ainsi. Sans `from` ni `to`, il ajoute des ventes et n'en annule aucune ; `unsure` : les ventes dont le lieu n'est pas connu, et dont le jour ne change donc pas |
| `POST /api/estimate?brief` | La même demande, en bref, pour le script de l'iPhone, qui ne montre aucun chiffre : `lots` ne donne que le numéro de chaque voiture (`{ id, ref, undated }` ; `ref` chez PLC Auction, `undated` quand sa vente n'a pas encore de date), avec les mêmes `site`, `photos` et `wants` |
| `GET /raynlens.user.js` | Le script de l'iPhone, fabriqué avec le site (`prototype/scripts/build-phone.mjs`), où le serveur écrit l'adresse à laquelle on le lui demande. Jamais gardé par le navigateur : une nouvelle version se voit tout de suite. Il ne contient aucun code |
| `GET /photos/lot/<lot>-<empreinte>.jpg` | La photo principale d'un lot, en 320 × 180. L'empreinte change avec la photo, si bien que le navigateur peut la garder un an. Celle d'une voiture qui passe en salle et que le site n'a pas est sous le numéro 0. Quand Emirates Auction n'a plus la photo de face d'un lot, la vue suivante la remplace |
| `GET /health` | `ok` tant que le serveur répond : pour les vérifications de l'hébergeur, sans aucune donnée |
| `PUT /admin/db`, `PUT /admin/photo/<nom>` | Le déménagement (voir plus bas), seulement avec `ADMIN_KEY` et son en-tête `X-Admin-Key` |
| `POST /api/auth/start`, `/api/auth/verify`, `/api/auth/logout` | Avec les comptes : envoyer un code, ouvrir une session (cookie du site, ou jeton pour l'extension), la fermer |
| `GET /api/account` | Le compte et ce qu'il a ; la voiture de son analyse gratuite, entière |
| `POST /api/account/free-car`, `/api/account/delete` | Choisir la voiture de l'analyse gratuite ; supprimer le compte (un abonnement s'arrête d'abord) |
| `POST /api/pay/checkout`, `/api/pay/portal`, `GET /api/pay/done` | La page de paiement de Stripe, son portail client, et le retour sur le site après un paiement |
| `POST /api/stripe/webhook` | Les avis de Stripe, vérifiés par leur signature |

Le site et l'extension ajoutent `repairs=2` à ces adresses (`REPAIRS_PARAM`, dans `prototype/src/lib/repair-ops.ts`) : ils connaissent les réparations de décembre 2026. Sans ce mot, la réponse va à une version d'avant (l'extension 0.4.0, une page restée ouverte) : les mêmes montants, avec les seules réparations dont elle a le nom (`src/older.ts`), et pas de table des prix. Ils ajoutent de même `houses=7` à celles des voitures du site (`HOUSES_PARAM`, dans `prototype/src/lib/lot.ts`) : ils connaissent les sept maisons. Avec `houses=6` (l'extension 0.7.5), la réponse laisse de côté les voitures et les ventes de Gulf Cars Auction ; sans ce mot (l'extension 0.5.0), celles de Copart aussi.

## Sécurité et politesse

- **Le serveur écoute la machine seule** par défaut. Pour la mise en ligne, il se place derrière un proxy inverse en https (Caddy ou nginx) ; le flux en direct demande que le proxy ne retienne pas les réponses (le serveur envoie `X-Accel-Buffering: no` pour nginx).
- **En-têtes** : une politique de contenu stricte sur la page (scripts, styles, images et connexions du site lui-même seulement), `nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`. Aucun autre site ne peut lire les données, sauf les pages d'une extension Chrome, ou de l'extension Safari qui fait marcher le script de l'iPhone.
- **Seuls GET et HEAD** sont acceptés, sauf `POST /api/details` (qui ne fait que lire), `POST /api/estimate` (qui ne garde des voitures que d'une extension munie du code développeur), `POST /api/listings`, `POST /api/photo/…`, `POST /api/hall`, `POST /api/sales` et `POST /api/marhaba` (qui demandent ce code), le déménagement quand `ADMIN_KEY` est donné, et les adresses des comptes quand ils sont allumés : celles-ci ne prennent que du JSON venu du site ou d'une extension Chrome (leur `Origin`), si bien qu'un autre site ne peut pas les faire appeler par un navigateur. Les fichiers cachés et les chemins hors du site sont refusés. Le code d'accès, le code développeur et les sessions n'apparaissent jamais dans le journal, ni les codes e-mail (sauf avec `MAIL_TO_LOG=1`, pour les essais).
- **La collecte garde les règles du collecteur** : une requête à la fois par site, une pause de 30 minutes après un refus, un User-Agent générique, aucune donnée sur les enchérisseurs. Les photos viennent une à la fois ; un échec attend 10 minutes avant un nouvel essai.
- **Sans les comptes**, le serveur envoie à quiconque a le code les chiffres de chaque voiture, enchère max et profit compris ; le flou des formules reste fait par la page. Avec les comptes, ces chiffres ne partent que pour une formule payante (voir « Comptes et paiements »).

## Hébergement

Une machine toujours allumée suffit : 1 vCPU, 1 Go de mémoire, Node 22.18 ou plus récent, et un disque pour la base SQLite, les photos et les copies de la base. Comptez 300 à 450 Mo le premier mois, puis quelques Mo de plus par jour : le serveur fait le ménage lui-même (ci-dessous).

**Railway** (le choix fait pour Raynlens) construit le serveur depuis le dépôt avec le `Dockerfile` de la racine. Envoyer un commit ne le met pas en ligne : la construction se lance à la main, sur le dernier commit envoyé (« Deploy latest commit » dans Railway, ou `serviceInstanceDeploy` par son API) :

- l'image construit le site, installe les paquets du collecteur et du serveur, et lance `src/main.ts` ; elle écoute sur `0.0.0.0:8080` ;
- un disque monté sur `/data` garde la base (`/data/raynlens.db`), les photos (`/data/photos`) et les copies (`/data/backups`) d'une version à l'autre ;
- Railway vérifie `/health` avant d'envoyer le trafic à une nouvelle version, et relance le serveur s'il s'arrête (relance « toujours ») ; ces réglages se font sur le service, dans Railway : Railway ne lit plus de fichier `railway.json` ;
- variables à donner : `RAYNLENS_KEY` et `RAYNLENS_DEV_KEY` (et `ADMIN_KEY` le temps du déménagement) ; pour les comptes, celles de « Comptes et paiements » ; pour l'analyse des photos, `ANTHROPIC_API_KEY`. Un disque ne peut servir qu'à un seul serveur : une seule copie du service tourne, et une nouvelle version coupe le site quelques secondes.

**La copie quotidienne** : chaque jour, le serveur copie la base telle qu'elle est (la sauvegarde de SQLite, qui ne l'arrête pas), la compresse et garde les `BACKUP_KEEP` dernières. Ces copies sont sur le même disque : elles protègent d'une base abîmée, pas de la perte du disque. Pour en garder une ailleurs, Railway sait aussi sauvegarder le disque entier.

**Le ménage du disque** (`src/disk.ts`), au démarrage puis toutes les 3 heures : trois jours après leur départ, les lots d'Emirates Auction ne gardent que ce que lisent les ventes récentes et les réparations habituelles (leur page complète pèse six fois plus) ; les photos des voitures que le site ne montre plus sont effacées trois jours après (redemandées, elles sont téléchargées de nouveau ; celles de PLC Auction et de Copart, que seule l'extension envoie, restent 60 jours) ; au démarrage, la base est réécrite quand elle contient plus de 20 % de vide. S'il reste moins de 15 % du disque (et moins de 1 Go), les photos des ventes finies partent aussi, et une seule copie de la base reste. Une ligne `disk: …` du journal, reprise dans `/api/status`, dit chaque fois ce qui prend la place.

**Le déménagement**, une seule fois, pour garder l'historique au lieu de tout relire sur les sites : le nouveau serveur démarre avec `COLLECT=0` et `ADMIN_KEY`, puis, depuis la machine qui a la base :

```bash
cd server && ADMIN_KEY=… RAYNLENS_KEY=… NODE_USE_ENV_PROXY=1 node --disable-warning=ExperimentalWarning scripts/move.ts https://serveur.exemple
```

Le script copie la base sans l'arrêter, envoie les photos que montreront les voitures du site, puis la base, compressée. Le serveur la vérifie, la garde à côté de la sienne et redémarre dessus ; le script attend son retour et compare le nombre de voitures. Ensuite, retirer `COLLECT=0` et `ADMIN_KEY` : le serveur reprend la collecte là où la base s'était arrêtée, et le déménagement est fermé.

## Le code

- `src/main.ts` : lance la collecte, le flux des changements et le serveur web, et les arrête proprement.
- `src/feed.ts` : les voitures de la vente telles que le site les lit, et chaque changement, numéroté et gardé pour un navigateur qui revient.
- `src/web.ts` : le serveur HTTP (le site, les adresses ci-dessus, les en-têtes).
- `src/photos.ts` : les photos des lots.
- `src/looker.ts` : l'analyse des photos, quelle voiture et quand ; `src/eyes.ts` : les demandes à l'IA et leur prix ; `src/shrink.ts` : la photo réduite. Les consignes sont dans `collector/src/sight.ts`.
- `src/config.ts` : les réglages.
- `src/admin.ts` : le déménagement (`ADMIN_KEY`) ; `scripts/move.ts` l'utilise.
- `src/backup.ts` : la copie quotidienne des bases.
- `src/disk.ts` : le ménage du disque.
- `src/accounts.ts` : les comptes, les codes et les sessions ; `src/account-routes.ts` : leurs adresses.
- `src/stripe.ts` : le paiement ; `src/mail.ts` : les e-mails des codes ; `src/access.ts` : ce que voit qui n'a pas de formule payante.
- `test/` : les tests du flux, du serveur web, des comptes et du paiement (`npm test`, avec un faux Stripe et une fausse IA).
- Le collecteur fournit la collecte (`collector/src/engine.ts`) et la vue d'un lot pour le site (`collector/src/view.ts`), partagées avec `npm start` et `npm run snapshot`.
