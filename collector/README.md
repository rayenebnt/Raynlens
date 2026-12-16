# Collecteur Emirates Auction

Il tient à jour une copie locale des véhicules en vente sur Emirates Auction. Cette copie comprend :
- la liste des lots ;
- la fiche de chaque voiture ;
- les enchères en direct.

Il lit le site comme ses propres pages le font. Cette collecte repose sur l'accord d'Emirates Auction : gardez-le par écrit, en précisant ce qu'il couvre (collecte, conservation, affichage, photos).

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

Il note aussi, champ par champ, chaque modification faite par le site (table `changes`) et chaque enchère vue (table `bids`). Le site ne publie pas les prix d'adjudication passés des voitures : cet historique se construit à partir du jour où le collecteur tourne.

## Ce qu'il ne garde pas

Le canal en direct indique aussi l'appareil et le pays de chaque enchérisseur. Le collecteur ne le garde jamais.

## Règles de politesse

- **Une requête à la fois par site,** au moins une seconde d'écart. La liste complète arrive compressée (environ 200 Ko).
- **Après une erreur,** il réessaie avec des délais croissants.
- **S'il est refusé** (401 ou 403), il s'arrête 30 minutes et le signale dans son journal. Il ne cherche jamais à contourner un refus.
- **Il se présente sous un nom générique.** Ce nom se règle (`EA_USER_AGENT`), si Emirates Auction veut reconnaître le collecteur.

## Lancer

Il faut Node 22.18 ou plus récent, qui inclut SQLite et TypeScript.

```bash
cd collector && npm install
```

Pour le faire tourner en continu :

```bash
npm start
```

Pour une passe complète (liste et toutes les fiches), puis arrêt :

```bash
npm run once -- --details=all
```

Pour voir ce que contient la base :

```bash
npm run status
```

Pour écrire les lots ouverts dans `data/lots.json` et `data/lots.csv` :

```bash
npm run export
```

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
| `EA_USER_AGENT` | nom générique | Nom donné au site |

## La base (SQLite)

| Table | Contenu |
| --- | --- |
| `lots` | Un lot par ligne, tel qu'il est maintenant : `open`, `closed` (terminé, avec son prix final) ou `withdrawn` (retiré avant sa fin) |
| `changes` | Chaque modification faite par le site : quel champ, quand, avant et après |
| `bids` | Chaque enchère vue en direct : lot, heure, prix, nombre d'enchères et fin |
| `pulls` | Chaque relecture de la liste, avec ce qu'elle a trouvé |

La réponse brute du site est gardée avec chaque lot. Si le site change sa façon d'écrire une donnée, on peut ainsi la relire sans tout recollecter. Quand la lecture des fiches s'améliore, le collecteur relit à son démarrage les fiches qu'il garde, sans rien redemander au site. Les données restent sur la machine qui fait tourner le collecteur : le dossier `data/` n'est pas versionné.

## Limites

- **Changement du site :** si le site change de structure, la lecture peut demander une adaptation. Les tests couvrent la lecture des données.
- **Ce que le site laisse vide :** le VIN et la finition ne sont jamais remplis ; le kilométrage et le carburant manquent souvent (« N/A »). Le collecteur ne peut pas les inventer.
- **Acceptation du prix final :** les conditions des lots indiquent souvent « Conditional on provider's approval » : la vente au dernier prix dépend alors de l'accord du vendeur, et le site ne dit pas s'il l'a donné. Le champ `approved` du canal en direct est gardé, mais son sens n'est pas documenté.
- **Fonctionnement en continu :** il faut une machine toujours allumée, par exemple un petit serveur.
