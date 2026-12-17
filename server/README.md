# Serveur Raynlens

Le serveur fait tourner la collecte sans arrêt (celle du [collecteur](../collector)) et sert, à une seule adresse :

- le site (la maquette construite, `prototype/dist/`) ;
- les voitures de la vente avec tout ce que l'analyse demande (`/api/lots`) ;
- chaque changement dès qu'il arrive (`/api/live`) : une nouvelle offre, un lot ajouté ou modifié (fiche lue, valeur de revente, clôture), un lot retiré ;
- l'état de la collecte (`/api/status`) ;
- les photos des lots, chacune téléchargée une seule fois au format du site (`/photos/lot/…`).

Le site et l'extension suivent ainsi la vente en direct, au lieu d'une copie figée des données. La base garde tout l'historique : chaque offre vue, chaque modification du site, les annonces Cars24 et leurs prix, le dernier prix de chaque lot terminé.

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

La collecte garde les réglages du collecteur : la base, le rythme de lecture, le nom donné aux sites (voir [`collector/README.md`](../collector/README.md)).

## Ce que voit le site

- **Le serveur ajoute une balise à la page qu'il sert** : `<meta name="raynlens:api" content="api/">`. Avec elle, le site lit les voitures sur le serveur, puis suit les changements. Sans elle (le site seul, ou la maquette sur claude.ai), il lit son fichier `data/lots.json`, comme avant. Il le lit aussi si le serveur ne répond pas.
- **Les offres s'affichent au plus une fois par seconde**, toutes ensemble, pour que les chiffres d'un même affichage concordent : enchère, frais, profit, score, verdict, temps restant. Une enchère qui vient de changer s'allume un instant, sans fondu si l'appareil demande moins d'animations.
- **L'en-tête de la vente dit où en est la page** : en direct, avec l'heure de la dernière offre ; connexion en cours ; Emirates Auction pas lu pour le moment (par exemple après un refus du site), avec l'heure des données ; connexion perdue, avec une reconnexion automatique. Le pied de page, le calendrier et l'analyse d'une voiture disent aussi « en direct ».
- **Un lot retiré** quitte la liste ; si sa page est ouverte, elle dit que le lot a quitté la vente. Les lots terminés restent 48 heures, avec leur dernier prix.
- **Après une coupure**, le navigateur reprend où il en était : il donne le numéro du dernier changement reçu, et le serveur lui renvoie ceux qu'il a manqués (il garde les 5 000 derniers). Si le serveur a redémarré, ou si plus de 200 lots changent d'un coup, il relit toutes les voitures.

## L'extension

Construite avec l'adresse du serveur, l'extension lit ses voitures sur le serveur : les badges sur Emirates Auction relisent les données au plus une fois par minute (l'enchère d'une page ouverte vient toujours de la page elle-même), et le panneau latéral suit les changements en direct. Si le serveur ne répond pas, elle garde les données qu'elle contient.

```bash
cd prototype && RAYNLENS_SERVER=https://serveur.exemple npm run build:ext
```

L'adresse doit être en https ; en http, seulement sur l'ordinateur même, pour un essai (`RAYNLENS_SERVER=http://127.0.0.1:8787`). La construction ajoute ce serveur aux autorisations de l'extension. Sans `RAYNLENS_SERVER`, l'extension reste comme avant : elle lit les données qu'elle contient.

## Les adresses

| Adresse | Réponse |
| --- | --- |
| `GET /api/lots` | Les voitures de la vente (ouvertes, et terminées depuis moins de 48 h), au format de `data/lots.json`, avec `live: { run, seq, since }` : le numéro du dernier changement qu'elles contiennent. Compressées (br ou gzip) ; l'ETag est ce numéro, et une copie à jour reçoit 304 |
| `GET /api/live?since=run.seq` | Les changements après ce numéro, en événements envoyés par le serveur (`text/event-stream`) : `bid` `{ id, price, bids, endsAt }`, `lots` `{ lots, drop }`, `reload` (relire `/api/lots`), et `status` toutes les 30 secondes. Chaque changement porte son numéro (`id: run.seq`) ; le navigateur le redonne de lui-même après une coupure |
| `GET /api/status` | Où en est la collecte : canal en direct, dernière offre, dernière lecture de la liste, pause éventuelle, nombre de navigateurs qui suivent, photos |
| `GET /photos/lot/<lot>-<empreinte>.jpg` | La photo principale d'un lot, en 320 × 180. L'empreinte change avec la photo, si bien que le navigateur peut la garder un an |

## Sécurité et politesse

- **Le serveur écoute la machine seule** par défaut. Pour la mise en ligne, il se place derrière un proxy inverse en https (Caddy ou nginx) ; le flux en direct demande que le proxy ne retienne pas les réponses (le serveur envoie `X-Accel-Buffering: no` pour nginx).
- **En-têtes** : une politique de contenu stricte sur la page (scripts, styles, images et connexions du site lui-même seulement), `nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`. Aucun autre site ne peut lire les données, sauf les pages d'une extension Chrome.
- **Seuls GET et HEAD** sont acceptés ; les fichiers cachés et les chemins hors du site sont refusés.
- **La collecte garde les règles du collecteur** : une requête à la fois par site, une pause de 30 minutes après un refus, un User-Agent générique, aucune donnée sur les enchérisseurs. Les photos viennent une à la fois ; un échec attend 10 minutes avant un nouvel essai.
- **Limite actuelle** : le serveur envoie à tout le monde les chiffres de chaque voiture, enchère max et profit compris ; le flou des formules reste fait par la page. Avec les vrais comptes (étape « Comptes et paiements »), ces chiffres ne partiront plus que pour un abonnement actif.

## Hébergement

Une machine toujours allumée suffit : un petit serveur (1 vCPU, 1 Go de mémoire), Node 22.18 ou plus récent, et un disque pour la base SQLite et les photos. Comptez quelques Go par an : environ 300 nouveaux lots par jour, chacun avec sa fiche, ses offres et une photo d'environ 20 Ko. La base se sauvegarde sans arrêter le serveur, par exemple avec la commande `.backup` de `sqlite3` (copier le fichier seul ne suffit pas : la base écrit aussi dans un journal à côté). Le choix de l'hébergeur viendra à la mise en ligne.

## Le code

- `src/main.ts` : lance la collecte, le flux des changements et le serveur web, et les arrête proprement.
- `src/feed.ts` : les voitures de la vente telles que le site les lit, et chaque changement, numéroté et gardé pour un navigateur qui revient.
- `src/web.ts` : le serveur HTTP (le site, les adresses ci-dessus, les en-têtes).
- `src/photos.ts` : les photos des lots.
- `src/config.ts` : les réglages.
- `test/` : les tests du flux et du serveur web (`npm test`).
- Le collecteur fournit la collecte (`collector/src/engine.ts`) et la vue d'un lot pour le site (`collector/src/view.ts`), partagées avec `npm start` et `npm run snapshot`.
