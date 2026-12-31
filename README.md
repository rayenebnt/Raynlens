# Raynlens

**Car auction insights.** On fait la lumière sur chaque enchère.

Raynlens aide à acheter des voitures aux enchères aux Émirats arabes unis, en commençant par les voitures vendues sur Emirates Auction. Pour chaque voiture : valeur de revente estimée, prix d'adjudication probable, frais (maison de vente, réparations, transfert, transport), enchère maximale conseillée, profit estimé, score de l'affaire et niveau de confiance. Service indépendant, non affilié aux maisons de vente.

## Données réelles : le collecteur Emirates Auction

Le dossier [`collector/`](collector) contient le collecteur. Il tient à jour une copie des véhicules publiés sur Emirates Auction :
- la liste de tous les lots ;
- la fiche de chaque voiture, avec ses photos et les frais propres au lot ;
- les enchères en direct.

Les nouvelles enchères arrivent en moins d'une seconde. Les lots ajoutés, modifiés ou terminés sont repérés en 5 minutes au plus.

Le mode d'emploi est dans [`collector/README.md`](collector/README.md). `npm run snapshot` en tire une copie pour la maquette et pour l'extension.

## Données en direct : le serveur Raynlens

Le dossier [`server/`](server) contient le serveur. Il fait tourner la collecte sans arrêt et sert le site, les voitures de la vente et chaque changement dès qu'il arrive : nouvelle offre, lot ajouté, modifié, terminé ou retiré. Le site qu'il sert et l'extension construite pour lui suivent ainsi la vente en direct. Il garde tout l'historique dans la base (offres, modifications, annonces de revente, derniers prix des lots terminés), pour rendre les valeurs plus fiables avec le temps.

Le mode d'emploi est dans [`server/README.md`](server/README.md). Pour l'instant, il tourne sur une machine de développement ; l'hébergement viendra à la mise en ligne.

## Prototype

Le dossier [`prototype/`](prototype) contient la maquette cliquable, dans la direction de design « Terminal ».

- Les voitures, leurs enchères, leurs frais et leurs valeurs de revente viennent du serveur Raynlens quand il sert la page : elles suivent alors la vente en direct. Seule (par exemple la maquette sur claude.ai), la page lit une copie des données collectées (`npm run snapshot`), figée au moment de la copie. Pas de vrais comptes ni de vrais paiements ; les chiffres de précision de la page Méthode restent des exemples.
- Interface en anglais par défaut, en français et en arabe (lecture de droite à gauche). En arabe : chiffres latins, comme dans les applis des Émirats, et montants en dirhams (« 125,000 درهم »). Cette première version arabe doit être relue par un locuteur natif.
- Version ordinateur à partir de 1 100 px de large, version mobile en dessous.

Les écrans :

| Écran | Adresse | Fichier |
| --- | --- | --- |
| 1. Accueil : les ventes en direct tout en haut, puis la promesse, le fonctionnement en 3 étapes, un exemple d'analyse, les formules, les questions fréquentes | `#home` | `src/screens/Home.tsx`, `HomeLive.tsx` |
| 2. Ventes, en deux parties : en présentiel (en salle) et en ligne. Dans chacune, ce qui est en direct, puis ce qui vient : date, maison de vente, nombre de voitures, rappels. Sous les deux parties, chaque maison qui y a une vente : un clic ne montre que les siennes | `#calendar-hall`, `#calendar-online` ; `#calendar` ouvre celle où une vente a lieu ; `#calendar-cp` : celles d'une maison (`ea`, `mh`, `aw`, `aq`, `pl`, `cp` ou `gc`) | `src/screens/Calendar.tsx`, `SaleItem.tsx` |
| 3. Liste des voitures d'une vente (sélection : meilleures affaires, ce qui ferme bientôt, puis le reste par verdict ; filtres, tris, score visible par tous) | `#sale` | `src/screens/SaleList.tsx` |
| 4. Analyse d'une voiture (mise en page équilibrée : photos à gauche, verdict à droite). Une fois passée : vendue ou retirée. Les véhicules similaires déjà passés aux enchères, à quel prix, vendus ou retirés | `#lot-` puis le numéro du lot | `src/screens/CarPage.tsx`, `src/screens/car/past.tsx` |
| 5. La même analyse sans formule payante : chiffres floutés, analyse gratuite, offres pour débloquer | une analyse, en visiteur | `src/screens/car/Unlock.tsx` |
| 6. Tarifs : les 5 formules, Pro mis en avant, mensuel ou annuel, membres fondateurs, comparatif | `#pricing` | `src/screens/Pricing.tsx` |
| 7. Voitures suivies : enchère actuelle, enchère max et temps restant, regroupées par heure de clôture | `#watchlist` | `src/screens/Watchlist.tsx` |
| 8. Alertes (Pro) : dernières alertes, recherches enregistrées, rappels, alertes d'enchère par voiture | `#alerts` | `src/screens/Alerts.tsx` |
| 9. Annonces comparables, dans l'analyse : les annonces de Cars24, de CarSwitch, de dubizzle, de YallaMotor et d'ok.com qui donnent la valeur de revente, chacune avec son site | une analyse, en Pro | `src/screens/car/parts.tsx` |
| 10. Mon compte : formule, renouvellement, changement de formule ou résiliation, factures, préférences | `#account` | `src/screens/Account.tsx` |
| 11. Espace Marchand : équipe de 3 comptes, export des analyses en CSV ou Excel | `#merchant` | `src/screens/Merchant.tsx` |
| 12. Méthode et précision : ce que veut dire chaque chiffre, et l'écart entre nos estimations et les prix finaux | `#method` | `src/screens/Method.tsx` |
| 13. Premiers pas, juste après l'inscription : choisir son analyse gratuite, être prévenu des nouvelles ventes | `#welcome` en compte gratuit | `src/screens/Welcome.tsx` |
| 14. Les messages envoyés (page de maquette, hors produit) : notifications de l'appli, WhatsApp, e-mails | `#messages` | `src/screens/Messages.tsx` |
| 15. L'extension Chrome : ce qu'elle montre sur Emirates Auction, et le bouton pour l'ajouter (Pro et Marchand) | `#extension` | `src/screens/Extension.tsx` |
| 16. Raynlens sur iPhone, pour l'équipe : le code développeur, l'installation dans Safari, puis ce qu'il y a à ouvrir : ventes en direct, listes de voitures, annonces (voir « Sur iPhone, sans ordinateur ») | `#iphone` | `src/screens/Phone.tsx` |

Une voiture de la vente sert d'exemple : son analyse reste ouverte à tous, comme sur l'accueil (`sampleOf`, dans `src/lib/car.ts`).

### Formules et comptes simulés

- Gratuit : la liste et les scores, plus 1 analyse complète au choix, offerte à l'inscription.
- Pass 24 h (19 AED) et Pass 7 jours (69 AED) : toutes les analyses pendant la durée du pass, paiement unique.
- Pro : 199 AED par mois ou 1 990 AED par an (2 mois offerts). Les 50 premiers abonnés mensuels paient 149 AED par mois tant qu'ils restent abonnés (13 places sont déjà prises dans la maquette).
- Marchand : 699 AED par mois, tout le Pro plus 3 comptes et l'export des données.
- L'extension Chrome vient avec les abonnements, Pro et Marchand (membres fondateurs compris) ; les pass et le compte gratuit ne l'incluent pas.
- Paiement : sur le site, un bouton « payer par carte » ; dans l'appli (version mobile), l'achat intégré de l'App Store ou de Google Play. Aucun vrai paiement, aucun champ de carte : un clic active la formule.
- Une bande « Maquette » en haut de l'écran (hors produit) montre le site en visiteur, en compte gratuit, en Pro ou en Marchand. Le compte est gardé dans le navigateur.

### Inscription et connexion

- **Pas de mot de passe.** « Sign up free » ou « Log in » ouvre une fenêtre : on saisit son e-mail, on reçoit un code à 6 chiffres, on le tape (le code se valide au 6e chiffre, et un nouveau code peut être demandé après 30 secondes). Ou bien « Continuer avec Apple » / « Continuer avec Google ».
- **Dans la maquette** : aucun e-mail n'est envoyé, n'importe quels 6 chiffres conviennent et 000000 montre le message d'erreur. Apple et Google connectent directement. Le lien « See the email » de la fenêtre montre l'e-mail du code.
- **« Log in » retrouve le dernier compte déconnecté dans ce navigateur** (même adresse, ou Apple ou Google). Une adresse inconnue crée un compte gratuit, et la fenêtre le dit.
- **Un seul compte pour le site et l'appli.** La page Mon compte indique comment on se connecte (code par e-mail, Apple ou Google).
- **Premiers pas** (`#welcome`), juste après l'inscription : choisir son analyse gratuite parmi les 3 meilleures affaires du jour (ou dans toute la vente), puis choisir d'être prévenu de chaque nouvelle vente, par l'appli ou par e-mail. Le même réglage se retrouve dans les préférences du compte.
- Les vrais boutons Apple et Google devront suivre leurs règles de présentation (logo, libellé, couleurs) ; la maquette n'affiche que du texte.

### Compte, abonnement et espace Marchand

- **Mon compte** (bouton du compte, en haut à droite) : la formule et son état (active, se termine le…, pass qui expire dans…), le prix et la date du prochain paiement, le prix fondateur garanti, puis les actions selon la formule : passer à l'annuel, passer à Marchand, revenir à Pro à la fin du mois payé, résilier (la formule reste active jusqu'à la fin de la période payée, et on peut revenir sur la résiliation).
- **Factures** des paiements par carte, avec un bouton PDF (simulé). Préférences : nouvelles ventes, langue et nouveautés par e-mail. Déconnexion et suppression du compte.
- **Abonnement acheté dans l'appli** : il se gère chez Apple ou Google. La page le dit, n'offre ni résiliation ni changement de formule, et montre le chemin dans les réglages du téléphone ; les reçus viennent d'Apple ou de Google. Pour le voir : sur mobile, payer avec l'App Store ou Google Play.
- **Espace Marchand** : le titulaire invite 2 collègues par e-mail (3 comptes en tout ; chacun garde ses voitures suivies et ses alertes), renvoie ou annule une invitation, retire un membre. Export des analyses d'une vente (dès que son catalogue sort), des voitures suivies ou de l'historique des prix, en CSV ou en Excel, avec un aperçu des premières lignes, les exports récents et un envoi automatique de chaque nouveau catalogue. Aucun fichier n'est vraiment téléchargé. Sans la formule Marchand, la page montre ce qu'elle apporte et un aperçu d'export.

### Méthode et précision

- La page explique les sept chiffres d'une analyse (valeur de revente, prix probable, frais, profit, enchère max, score, confiance) sur la voiture d'exemple, puis la précision : écart entre le prix probable affiché avant la vente et le prix final, en graphique (au survol, au toucher ou au clavier) ou en tableau, l'écart par niveau de confiance, les derniers résultats (erreurs comprises) et les cas où l'on se trompe le plus.
- **Les chiffres de précision sont des données d'exemple**, signalées comme telles sur la page : les vrais viendront des premiers mois du service.
- La page est liée depuis le pied de page, les questions fréquentes de l'accueil, l'analyse d'une voiture et le compte.

### Fonctions Pro

- **Alertes** : une recherche enregistrée (marque, modèle, année, kilométrage, enchère max jusqu'à un montant, normes GCC, verdict minimum) envoie un message pour chaque nouvelle voiture qui correspond, par l'appli, l'e-mail ou WhatsApp. Le formulaire (`src/components/RuleSheet.tsx`) compte en direct les voitures de la vente du jour qui correspondent.
- **Rappels** sur les voitures suivies : avant la clôture (10 min, 30 min ou 1 h), quand l'enchère atteint 90 % de l'enchère max, quand elle la dépasse, et le prix final.
- **Alerte d'enchère sur une voiture**, depuis son analyse (bouton « Alert me near… »).
- **Historique des prix** : retiré avec le passage aux données réelles ; il reviendra avec les prix finaux que le collecteur enregistre depuis le 16 décembre 2026.
- **Extension Chrome** pour Emirates Auction, ajoutée depuis la page `#extension` (voir plus bas).
- Sans Pro : la page Alertes montre ce que le Pro apporte et un exemple ; le bouton d'alerte ouvre l'offre Pro. Les pass débloquent les analyses, pas les alertes ni l'extension.
- Les alertes reçues sont simulées à partir des voitures de la vente ; aucun message n'est envoyé.

### Effets de gain

La bande « Maquette » a un réglage « Effets » à deux positions, gardé dans le navigateur (`raynlens.fx`) : « Aucun » (le site sans ces effets) et « Discrets » (par défaut). Les effets restent discrets : pas de son ni de notification, et rien ne bouge tout seul.

- **Le bandeau du profit à saisir**, sous la barre du haut : le profit total des bonnes affaires encore ouvertes, si chacune part à son enchère max, puis les meilleures de ces voitures côte à côte, avec leur profit et le temps restant (on les fait glisser). Sur l'accueil, la prochaine vente qui a de bonnes affaires ; sur le calendrier et la liste d'une vente, toutes les ventes ouvertes. Le total baisse quand une voiture ferme ou quand son enchère dépasse l'enchère max.
- **Le podium**, sur l'accueil : les trois bonnes affaires au plus gros profit à l'enchère max, dans la prochaine vente qui en compte au moins trois.
- **Le total à saisir de chaque jour**, dans le calendrier.
- **Le verdict** : le profit et le score se posent sur leur valeur en une demi-seconde, la jauge du score se remplit, et une bonne affaire prend un liseré vert ; un chiffre qui change ensuite se teinte un instant de vert ou de rouge. Quand l'enchère dépasse l'enchère max : « Stop » en rouge.
- **Les voitures suivies comme un portefeuille** : le profit en jeu, les gains des voitures déclarées remportées (« Je l'ai remportée », avec le prix payé, gardé dans `raynlens.wins`) et le surpaiement évité (les voitures parties au-dessus du max).
- **Dans l'extension** : le badge et l'encadré d'une bonne affaire prennent un liseré vert, le profit et le score se posent sur leur valeur, la jauge se remplit, et « Stop » s'affiche au-dessus du max. Le réglage est dans la bande « Maquette » du panneau.

Garde-fous : seuls des chiffres réels bougent, jamais d'activité inventée ; une valeur à confiance faible n'est jamais mise en avant ; on met en avant une bonne affaire ou une voiture gagnée sous l'enchère max, jamais le fait d'enchérir ; « Stop » reste toujours visible. Quand le système demande moins d'animations, rien ne bouge : les chiffres s'affichent directement.

### Messages envoyés

La page `#messages` (hors produit) montre ce que Raynlens envoie, dans la langue du compte (anglais, français ou arabe), avec des exemples tirés de la vente du jour. On y arrive par la bande « Maquette » (sur ordinateur), le pied de page, les rappels de la page Alertes, la fenêtre du code et l'espace Marchand.

- **Notifications de l'appli** : nouvelle vente (catalogue en ligne, trois jours avant ; tous les comptes qui l'ont demandé), puis pour le Pro : nouvelle voiture pour une recherche, clôture proche, enchère proche du max, enchère au-dessus du max, prix final. L'appli demande l'accord avant d'envoyer des notifications ; sans cet accord, les messages partent par e-mail.
- **WhatsApp** : seulement pour les alertes Pro, quand la personne choisit WhatsApp dans ses alertes (ce choix vaut consentement). Chaque message suit un modèle validé à l'avance par WhatsApp, un par langue, dans la catégorie « utilitaire » (pas de promotion) ; seules les valeurs changent. Un bouton coupe aussitôt les alertes WhatsApp. La vue « Template to approve » montre les modèles à faire valider, avec leurs variables `{{1}}`, `{{2}}`…
- **E-mails** : code de connexion, bienvenue, nouvelles voitures pour une recherche (un seul e-mail pour toutes), reçu d'un paiement par carte (facture PDF jointe), fin d'un pass 7 jours (la veille), rappel 7 jours avant le renouvellement annuel, invitation dans une équipe Marchand, export automatique d'un nouveau catalogue (fichier Excel joint). Les achats faits dans l'appli reçoivent leur reçu d'Apple ou de Google.
- Aucun message n'est envoyé par la maquette. Avant le lancement, il faudra faire valider les modèles WhatsApp dans chaque langue et faire relire les textes arabes.

### La marque

- Le logo vient des fichiers de la marque, sans retouche : le logo complet, et le R seul là où le nom est déjà écrit à côté ou quand la place manque. Il est en blanc, parce que toutes les pages de Raynlens sont sombres ; son bleu, `#1746FF`, ne sert qu'au carré des icônes. À éviter : l'étirer, changer ses couleurs, mettre la version en couleur sur un fond sombre.
- `src/lib/glyphs.ts` garde les dessins : le R à cinq barres, le même à trois barres pour les petites tailles, les autres lettres. `src/components/Logo.tsx` les montre sur le site et dans le panneau ; l'extension les écrit elle-même sur les pages des maisons ; `vite.config.ts` les met dans l'écran d'attente de la page.
- `public/` : les icônes du site (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`) et `manifest.webmanifest`, qui les donne au téléphone quand on ajoute le site à son écran d'accueil.

### Police

Rubik pour tout : titres, texte, étiquettes et chiffres. Les chiffres sont alignés en colonnes (chiffres tabulaires), pour lire les montants d'un coup d'œil. Rubik couvre aussi l'arabe : ses lettres arabes sont déclarées dans `src/styles/fonts-ar.css` et ne se téléchargent que lorsqu'un texte arabe s'affiche.

### Lancer la maquette

```bash
cd prototype
npm install
npm run dev
```

`npm run build` vérifie les types et produit le site statique dans `prototype/dist/`, avec le script de l'iPhone (`raynlens.user.js`). Pour le voir en direct, servi par le serveur Raynlens : voir [`server/README.md`](server/README.md).

### Organisation du code

- `src/main.ts` : le premier script de la page, petit : il demande tout de suite les données et les textes de la langue du visiteur, pendant que le code de l'application arrive de son côté ; `src/start.tsx` : l'application, lancée une fois les deux là ; `src/gate.tsx` : la page du code d'accès.
- `src/lib/snapshot.ts` : les données des voitures, lues sur le serveur Raynlens quand il sert la page, sinon dans la copie des données collectées (`public/data/lots.json`) ; `src/lib/light.ts` : l'essentiel d'une voiture, le seul que le serveur donne à l'ouverture du site ; `src/lib/details.ts` : le reste, demandé quand une voiture est montrée de près (sa fiche, la vente en direct) ; `src/lib/data.ts` : les voitures de la vente qui en sont tirées ; `src/lib/live.ts` : le suivi en direct (offres, lots ajoutés ou retirés, état de la connexion), affiché au plus une fois par seconde.
- `src/lib/car.ts` : l'analyse d'un lot (frais, valeur de revente, enchère max, profit, score, verdict), partagée par le site et l'extension ; `src/lib/money.ts` : les règles de calcul ; `src/lib/glyphs.ts` : les dessins du logo et les formes des verdicts, partagés aussi.
- `src/lib/outcome.ts` : ce qu'est devenue une voiture une fois passée. Aucune maison ne publie ses résultats : ils se déduisent de ce qu'elle montre à tous (feu vert en salle, enchère restée à la mise à prix, voiture revenue dans une vente suivante, voiture sortie de ses listes). « Vendue » et « Retirée » quand c'est sûr ; « Sans doute » quand c'est déduit ; « En attente d'accord » tant que le vendeur n'a pas répondu ; « Résultat non connu » quand rien ne le dit.
- `src/lib/sales.ts` : le calendrier des ventes, tiré des jours de clôture des lots, et les ventes annoncées par leur maison (en salle, ou en ligne chez Copart) avant que Raynlens ait une de leurs voitures : celles du calendrier de Marhaba, un mois à l'avance, disent « Voitures pas encore annoncées ». Un jour où une maison vend dans deux lieux tient sur une ligne, avec les deux heures.
- `src/lib/gain.ts` : les bonnes affaires encore ouvertes et leur profit à l'enchère max ; `src/lib/fx.ts` : la demande de moins d'animations et la durée d'un chiffre qui se pose, partagées par le site et l'extension ; `src/components/fx.tsx` : les chiffres qui se posent sur leur valeur ; `src/screens/Gain.tsx` : le bandeau du profit à saisir et le podium.
- `src/lib/plans.ts` : prix des formules, places de membres fondateurs, fin de période et paiements (factures) d'un compte.
- `src/lib/track.ts` : chiffres de précision d'exemple (page Méthode).
- `src/lib/i18n.ts` : formats (AED, km, dates, heure des Émirats) et pluriels. Les textes sont rangés par sujet et par langue : `i18n-<sujet>.ts` en anglais, `i18n-fr-<sujet>.ts` en français, `i18n-ar-<sujet>.ts` en arabe, réunis par `i18n-en.ts`, `i18n-fr.ts` et `i18n-ar.ts`. `src/lib/words.ts` ne charge que ceux de la langue du visiteur ; l'extension emporte les trois (`src/extension/words.ts`).
- `src/lib/alerts.ts` : recherches enregistrées, rappels et alertes reçues (simulées) ; `src/lib/unread.ts` : nombre d'alertes non lues ; `src/lib/news.ts` : le choix d'être prévenu des nouvelles ventes.
- `src/lib/app.tsx` : langue, compte simulé (formule, analyse gratuite, façon de se connecter, dernier compte déconnecté), effets de gain (activés ou non) et voitures déclarées remportées, voitures suivies, messages, fenêtres, alertes, navigation par adresse (`#home`, `#calendar`, `#sale`, `#lot-679820`, `#pricing`, `#watchlist`, `#alerts`, `#account`, `#merchant`, `#method`, `#welcome`, `#extension`, `#messages`, `#messages-wa`, `#messages-receipt`…).
- `src/components/` : barre du haut, barre d'onglets mobile, panneaux, illustrations des voitures ; `JoinHall.tsx` pour le bouton qui mène à la salle d'une vente en cours, partagé avec l'extension ; `account.tsx` pour la bande « Maquette », le paiement simulé et l'offre Pro ; `auth.tsx` pour l'inscription et la connexion (e-mail et code, Apple, Google) ; `RuleSheet.tsx` pour le formulaire d'alerte ; `lock.tsx` pour les chiffres floutés.
- `src/screens/` : un fichier par écran ; `plans.tsx` regroupe les cartes de formules, le bandeau membres fondateurs et le comparatif, partagés par l'accueil et les tarifs.
- `src/phone/` : le script de l'iPhone (voir « Sur iPhone, sans ordinateur »).
- `src/screens/list/` : la liste d'une vente (`ListPicks`) et ce qu'elle partage avec les filtres (`model.tsx`).
- `src/screens/car/` : les blocs de l'analyse (`parts.tsx`), dont ses réparations par partie de la voiture (`repairs.tsx`, partagé avec le direct et l'extension), et le déblocage (`Unlock.tsx`).
- `src/lib/repair-ops.ts` : la liste des réparations par partie de la voiture et les catégories de voitures, partagée avec le collecteur.
- `src/styles/app.css` : la direction « Terminal » (thème sombre), en Rubik ; `list.css` : la liste d'une vente ; `site.css` : accueil, calendrier, tarifs, fenêtres et chiffres floutés ; `pro.css` : voitures suivies, alertes, historique des prix et réglages de l'arabe ; `acct.css` : compte, espace Marchand et méthode ; `auth.css` : connexion et premiers pas ; `msg.css` : la page des messages ; `ext.css` : la page de l'extension et son bandeau sur l'accueil ; `fx.css` : les effets de gain.
- `src/styles/fonts.ts` et `src/styles/fonts-ar.css` : chargement de Rubik (lettres latines, et arabes à la demande).

### Règles de calcul

Elles sont dans `src/lib/money.ts` et `src/lib/car.ts` (prototype), et dans `src/compare.ts` (collecteur) pour la valeur de revente.

- Frais = frais administratifs du lot selon la tranche de prix (TVA comprise) + TVA de 5 % sur le prix quand les conditions du lot la prévoient + frais de chargement du lot (et de mise en possession, s'il y en a) + transfert de propriété (850 AED, estimation) + transport du parc jusqu'à Dubaï (450 à 1 000 AED selon la ville, estimation) + réparations pour le contrôle technique.
- Réparations = le prix de la réparation complète, en deux parts. Comptée dans les frais : ce qu'il faut à la voiture pour passer le contrôle technique des Émirats. À part : le reste (peinture, bosses, climatisation, sièges…). Elles viennent du rapport d'inspection du lot ; à défaut, des dommages que la maison déclare et de ce dont les voitures inspectées du même âge ont besoin ; et de la clé, quand la voiture est vendue sans. Chaque réparation compte son prix habituel aux Émirats pour l'une des 7 catégories de voitures ; celle qui n'est pas sûre compte pour la part des voitures qui en ont besoin. Des traces d'inondation, un moteur qui n'a pas démarré ou une voiture touchée de partout font baisser la confiance ; un châssis plié ou fissuré est aussi un point d'attention. Détails dans [`collector/README.md`](collector/README.md#réparations).
- Valeur de revente = la médiane des voitures identiques en vente sur Cars24, CarSwitch, dubizzle et YallaMotor : même modèle, un an d'écart au plus, même groupe de kilométrage. Il en faut au moins deux. En ligne ou parties du site depuis moins de 180 jours, elles sont ajustées à l'année (12 % par an) et au kilométrage du lot, et une voiture importée est ramenée au prix d'une voiture GCC, d'un écart mesuré sur les annonces : large sur les voitures récentes, nul vers 15 ans ; le résultat est arrondi à 500 AED. Avec moins de deux voitures identiques, le prix moyen du modèle aux Émirats, publié par GCC Car Deals (CC BY 4.0), prend le relais. Sinon, une prévision : les 4 annonces du modèle les plus proches en âge et en kilométrage, moins 10 % par prudence (20 % sans kilométrage fiable). Quand elles manquent, celles d'ok.com les complètent : elles ont quelques mois, et leur prix est ramené à celui d'aujourd'hui. Une ou deux annonces seules ne comptent que si l'une est proche de la voiture (4 ans et 150 000 km d'écart au plus), et la prévision est retirée dès que les acheteurs misent plus que toute sa fourchette. Pour une prévision, la page dit « Enchère max prévisionnelle » et les listes « max ≈ ». Les règles détaillées et leur précision mesurée sont dans [`collector/README.md`](collector/README.md).
- Confiance : élevée avec au moins 6 voitures identiques, moyenne avec 3 à 5, faible avec 2, avec un prix moyen ou avec une prévision ; un cran de moins pour une voiture importée ou après un accident ; faible quand le rapport d'inspection montre des traces d'inondation ou un moteur qui n'a pas démarré, et à partir de 300 000 km.
- Profit estimé = valeur de revente − enchère actuelle − frais. Tant que l'enchère reste sous la moitié de l'enchère max, le profit n'est pas affiché (« Trop tôt »).
- Enchère max = le prix le plus haut, par paliers d'enchère du lot, qui laisse encore 10 % de marge après frais.
- Score de 3 à 97 : 40 points, plus 3 par point de marge à l'enchère actuelle, moins 3 si la confiance est moyenne et 8 si elle est faible ; jamais plus de 69 avec une confiance faible. 70 et plus = bonne affaire, 45 à 69 = correcte, moins de 45 = risquée.
- Voiture sinistrée (perte totale, chez Copart) ou touchée de partout : ses réparations comptent pour la moitié de sa valeur au moins, et sa confiance est faible.
- Dépôt pour enchérir : 20 % de l'enchère la plus haute que l'on veut placer, entre 3 000 et 200 000 AED, selon les conditions du lot.
- Une voiture correspond à une recherche si elle remplit tous ses critères ; le montant choisi pour l'enchère max se compare à l'enchère max de la voiture.

## Extension pour navigateur : Raynlens sur Emirates Auction

Le dossier [`prototype/src/extension/`](prototype/src/extension) contient une extension pour Chrome sur ordinateur (elle n'a pas été essayée dans les autres navigateurs). Sur emiratesauction.com, elle ajoute :

- **sur la photo de chaque voiture** (liste des lots, ventes, voitures similaires) : le score, le verdict et l'enchère max ;
- **sous l'enchère d'une voiture** : l'enchère max, le profit estimé à l'enchère affichée, le score, la confiance et le conseil, recalculés dès que l'enchère change sur la page ;
- **sur l'icône de l'extension** : le score de la voiture ouverte, ou le nombre de bonnes affaires de la page ;
- **un panneau latéral**, ouvert par l'icône ou par « Voir l'analyse complète » : l'analyse complète de la voiture ouverte, les voitures de la page triées par verdict, ou ailleurs les meilleures affaires de la vente.

Fonctionnement :

- Les chiffres viennent de la copie des données faite par `npm run snapshot`, rangée dans l'extension, et des enchères lues sur la page. Les calculs sont ceux du site (`src/lib/car.ts`). L'extension n'envoie rien nulle part et ne lit que les pages d'Emirates Auction.
- Le panneau reprend le site en version mobile, en anglais, français ou arabe. La formule (bande « Maquette ») et la langue choisies dans le panneau valent aussi pour ce qui est ajouté sur la page.
- Le panneau ouvert rétrécit la page : sous 1 100 px de large environ, Emirates Auction passe à sa mise en page étroite, et l'encadré Raynlens se place sous les photos.
- Tout ce qui est ajouté porte la marque Raynlens, dans ses couleurs, et la mention « Service indépendant, non affilié à Emirates Auction ».
- Les repères lus sur les pages d'Emirates Auction sont en tête de `content.ts` : c'est là qu'il faut regarder si le site change.

Elle marche aussi sur les pages de Marhaba, d'Al Wataneya, de Gulf Cars Auction, d'**Al Qaryah**, de **PLC Auction** et de **Copart**. Ces trois dernières maisons sont à part, car le serveur ne lit pas leur site.

Chez Gulf Cars Auction, une voiture se reconnaît à sa référence, qui est dans l'adresse de sa page et dans les liens des listes (`gc.ts`, `gcLotOf`). Sur sa page, l'extension lit l'enchère en ligne que tout le monde voit (« Current Bid »), jamais ce que la page dit au lecteur de la sienne.

**Ce qui nourrit le site vient de l'équipe Raynlens seulement** (`dev.ts`, `panel/Developer.tsx`). L'extension est la même pour tous : chacun y lit ses verdicts et ses chiffres, et rien de ses pages n'est gardé par le serveur. La dernière ligne du panneau, « Développeur », s'ouvre avec le code de l'équipe, que le serveur vérifie (voir [`server/README.md`](server/README.md)). Alors seulement, l'extension envoie au site :

- les ventes en direct ouvertes dans ce navigateur, en salle ou, chez Copart, en ligne (un interrupteur les arrête) ;
- les annonces de dubizzle et de YallaMotor ;
- les ventes qu'annoncent les calendriers d'Al Qaryah et de Copart, et le numéro des salles d'Al Qaryah ;
- les voitures et les photos des pages d'Al Qaryah, de PLC Auction et de Copart ;
- les numéros des voitures et des ventes que montrent les pages de Marhaba, que le serveur lit lui-même (voir plus bas).

L'ouverture automatique des salles, décrite plus bas, est dans la même catégorie.

Sur une page de voitures de l'une de ces trois maisons, le panneau dit alors combien d'entre elles sont sur le site (« Sur le site Raynlens : 19 sur 20. »), ou, à côté de la liste d'une vente de Copart, combien de ses lots ont été lus (voir plus bas).

Sans ce code, les pages de dubizzle, de YallaMotor et des calendriers ne sont même pas lues. « Fermer l'accès développeur » y met fin ; un code que le serveur ne prend plus ferme la catégorie de lui-même. Dans ce même navigateur, le site Raynlens retient aussi ce code et ce qui est allumé (`raynlens-page.ts`, `remembered.ts`) : une extension retirée puis réinstallée les retrouve à la première page du site ouverte, sans rien retaper. Fermer l'accès l'efface des deux côtés.

Dans la **salle en direct de Marhaba** ou **d'Al Qaryah**, quand le visiteur l'ouvre, elle lit la voiture qui passe (numéro de passage, nom, année, photo) et l'enchère, jamais qui enchérit ; chez Marhaba, les voitures annoncées ensuite ; chez Al Qaryah (`aq-room.ts`), le numéro de lot, qui désigne la voiture à coup sûr, et ce que sa fiche déclare (dommages, compteur…) : le serveur chiffre alors chaque réparation, pour tout le monde. Quand la vente est en pause (pour la prière, par exemple), elle lit aussi jusqu'à quand, si la salle le dit (chez Al Qaryah, elle ne le dit pas) : le site et le panneau affichent « En pause » et l'heure de reprise. Elle lit enfin le **feu** de la salle, que celle-ci montre à tous (l'étiquette verte de Marhaba, la pastille d'Al Qaryah) : vert, la plus haute enchère gagne ; sinon, le vendeur peut encore la refuser. Le site et le panneau disent alors « Achetable maintenant » ou « Pas encore achetable ». Jamais le prix minimum du vendeur, que la salle ne montre pas. Le serveur garde la dernière enchère vue et le feu de chaque voiture : quand une voiture invendue revient dans une vente suivante, sa fiche dit avant la vente « Le vendeur attend probablement plus de … » (ou le montant qu'il acceptait la dernière fois), à côté de l'enchère max. Une voiture que Raynlens n'a pas (ajoutée au dernier moment, ou passée à un numéro que personne n'avait) s'affiche comme les autres, avec sa photo, son enchère et son feu, pendant son passage et après : il est seulement dit « Pas de prévision ». À chaque changement, celle de l'équipe dit la voiture, sa photo, son enchère (le montant seulement), le feu, les voitures suivantes et la pause au serveur (`hall.ts`, `POST /api/hall`) : le site et le panneau avancent alors en même temps que la salle, prix compris, pour tout le monde. Chez Al Qaryah, il faut donc que quelqu'un de l'équipe ait la salle ouverte ; sans personne, le site le dit et garde l'ordre prévu. Une page où plus rien ne bouge depuis 6 minutes, sans pause affichée, est peut-être figée : elle ne dit plus rien au serveur (`hall.ts`). Mais tant qu'une des deux voies d'Al Qaryah avance, l'autre est seulement arrêtée : le site dit depuis quand, puis la ferme si c'était sa dernière voiture (voir plus bas). Chez Marhaba, sans personne, le serveur prend le relais, à dix secondes près (voir plus bas). Une vente se ferme cinq minutes après la dernière nouvelle de sa dernière voiture, ou chez Al Qaryah après son dernier mouvement (`halls.ts`, `overSince`), avec les voitures que personne n'a vues passer ; si personne ne l'a vue finir, deux heures après sa fin annoncée, ou plus tard tant que ses voitures continuent de passer (`halls.ts`, `putOff`). Une page traduite par le navigateur n'est pas suivie : elle peut rester figée sur une voiture.

**La salle de Gulf Cars Auction** (`gc-room.ts`) ne s'ouvre qu'avec un compte chez elle : le serveur n'y entre pas. Il suit l'ordre de passage par la liste des voitures encore à venir, sans les enchères ([comment](collector/README.md)). Quand quelqu'un de l'équipe ouvre cette salle dans son navigateur, l'extension y lit la voiture qui passe (sa place dans la vente, son année et son nom), le montant de l'enchère, le feu vert, si elle est vendue, la pause et les voitures suivantes : le site les montre alors à la seconde, enchères comprises. Elle n'y lit jamais qui enchérit, ni ce que la page dit au lecteur de ses propres enchères, ni le prix minimum du vendeur, ni le numéro de châssis. Une page qui montre deux ventes à la fois n'est pas lue.

**Marhaba, sans onglet ouvert** : sa page publique des salles en direct (`/auctions/live/join`) dit, pour chaque salle ouverte, la vente, le numéro de passage, la voiture, sa dernière enchère, le feu et la pause. Le serveur la lit lui-même pendant les ventes (`collector/src/mhrooms.ts`, `engine.ts`, `marhabaRooms`) : toutes les 10 secondes quand une salle n'est suivie par le navigateur de personne, une fois par minute sinon ; hors des ventes, jamais. Une page qui arrive sans ses voitures est relue au même rythme, cinq fois de suite au plus. Il n'y prend que ces champs, jamais qui enchérit. Une salle suivie ainsi l'est « toutes les 10 secondes », et le site le dit ; dès que quelqu'un de l'équipe l'ouvre, elle l'est à la seconde, et quand il la ferme, le serveur reprend avant qu'elle soit perdue (`halls.ts`, `opened`). Quand plus rien n'y bouge depuis 6 minutes, salle ouverte et sans pause annoncée, le site dit depuis quand, au lieu de la dire « pas suivie » (`still`).

**Marhaba vend parfois dans deux salles à la fois**, le même soir : le site montre alors une carte par salle, avec son lieu (« Al Sajaa », « Zone industrielle 2 »), et le bouton de chacune mène droit à elle. Une vente dont l'heure est venue, mais dont la salle n'est pas encore ouverte chez Marhaba, n'est pas dite « en direct » : le site et le panneau de l'extension écrivent « La salle n'est pas encore ouverte », et ses voitures « Pas encore ouverte ». Si Marhaba ne l'annonce plus et que sa salle n'a pas ouvert une heure après, elle est retirée du site, et des pages déjà ouvertes, sans que personne n'ait à le dire ([comment](collector/README.md)). Elle y revient si sa salle ouvre.

**Une salle peut ouvrir une heure avant la première enchère** : elle montre déjà sa première voiture, à son prix d'ouverture. Tant que personne n'a enchéri dessus, le site écrit « La vente va commencer » au lieu de « En direct », voie par voie (`outcome.ts`, `isFirstUp` ; `hall-now.ts`, `isBefore`). L'extension ne dit plus rien d'une page où rien ne bouge depuis 6 minutes ; avant cette première enchère, c'est normal : le serveur tient la salle pour ouverte un quart d'heure encore, au lieu de la dire « Pas suivie en ce moment » (`halls.ts`, `QUIET_MS`).

**Al Qaryah vend sur deux voies à la fois** (A et B) : deux voitures passent en même temps, et sa salle montre alors une carte par voie. L'extension suit chaque voie ouverte à l'écran ; le serveur garde une position par voie, avec son enchère et son feu ; le site et le panneau les montrent côte à côte (l'une ou l'autre, au choix, sur un téléphone) et rangent les voitures par voie (`HallLanes.tsx`, `HallRun.tsx`, `SaleOrder.tsx`). La voie d'une voiture vient de sa carte, de sa page ou de la salle ; à défaut, de son numéro de passage, quand il est assez proche d'une voiture dont la voie est connue (`block.ts`, `lanesOf`). Sinon, la liste la range sous « Voie pas encore connue ». Une voie que personne ne suit est dite telle.

Les deux voies **ne finissent pas ensemble** : l'une peut s'arrêter des heures avant l'autre. Le serveur ferme de lui-même celle dont la dernière voiture est passée et où plus rien ne bouge depuis cinq minutes, ou trente quand la salle affiche une pause (`halls.ts`, `close`). Le site ne garde alors d'elle qu'une ligne, « Voie B terminée », avec ses dernières voitures à déplier : plus de carte, plus de bouton pour la rejoindre. Une voiture que la maison n'a mise dans aucune voie ne la retient pas, même avec un numéro plus grand. Une enchère, une voiture rappelée ou des voitures ajoutées la rouvrent.

Al Qaryah donne parfois le **même numéro de passage à deux voitures** : l'une passe à ce numéro, l'autre plus tard, à un numéro libre. Le serveur met alors ce numéro de côté (`given`) : la voiture reste « à venir » dans sa voie, sans numéro, jusqu'à son passage. Il fait de même pour une voiture laissée de côté à son tour. Il le sait par la salle, et par la liste du jour d'Al Qaryah, qui ne montre que les voitures encore à venir : quand un visiteur l'ouvre avec l'extension, les voitures passées sans que personne les voie sont dites passées. Et quand personne n'a vu laquelle des deux est passée, le nouveau numéro qu'Al Qaryah donne ensuite à l'une d'elles, si aucune autre voiture ne l'a et s'il ne dépasse pas le dernier de la vente, est sa place (au-delà, c'est celui d'une prochaine vente) ; la salle la reconnaît aussi, à un numéro libre, à sa photo, la même que dans la liste, ou à son nom (`halls.ts`, `twinsOf`, `strays`, `read`, `moved`, `picturedIn`, `carIn`).

Marhaba ajoute, reporte ou retire aussi des ventes entières, parfois la veille. Le serveur lit donc toutes les 10 minutes la page où elle annonce ses ventes à venir, et son calendrier (`marhaba.ts`, `readCalendar` : numéro, jour, heures, lieu, pays, nombre de voitures, rien d'autre ; le pays décide si la vente est aux Émirats, `heldAbroad`, car la page d'une vente montre parfois surtout des voitures garées à Oman), qui garde les ventes que l'autre page perd un moment (l'heure prise est celle de ses données : celle qu'il affiche peut être l'horaire habituel du lieu) : une vente ajoutée ou déplacée arrive sur le site en quelques minutes, avec ses voitures, sans que personne n'ait à ouvrir le site de Marhaba. Les ventes que ce calendrier prévoit pour le mois à venir, avant qu'elles aient un numéro et des voitures, sont sur le site aussi (`mhweek.ts`) ; le rappel et l'ouverture automatique de l'extension ne les connaissent qu'une fois numérotées. Une voiture vendue une première fois, puis remise en vente, y revient par les seules listes (`again`) : sa page, qui garde la trace de cette vente, n'est plus jamais ouverte. Sa fiche dit alors « Vendue le …, puis remise en vente », et non « Invendue le … » (`mh_runs.sold`). **Aucune voiture d'Oman sur le site** : une voiture garée à Oman peut passer dans une vente des Émirats. Marhaba le dit elle-même par son marché, sa monnaie, son parc ou le pas de ses enchères (`standsInOman`) ; le dernier mot est celui de ses listes (`mh_cars.oman`). Elle n'est alors ni dans la vente, ni parmi les voitures passées, et sa page n'est plus ouverte. Quand elle passe en salle, la page en direct dit seulement « Voiture d'Oman », sans son nom, sa photo ni son enchère (`halls.ts`, `aside`). La salle d'une vente tenue à Oman n'est jamais prise pour celle d'une autre vente : son nom, ses voitures (`isAbroad`) ou le numéro de sa salle, que donne la page des salles ouvertes, la font reconnaître ; et ce qui aurait été rangé par erreur avant cela est effacé (`forget`). Le journal dit ce qui manque encore à une vente à venir, et pourquoi (`mhLacks`).

**À côté des pages de Marhaba, le panneau dit à l'équipe ce que le site en a déjà** (`mh.ts`, `mhSiteOf` ; `panel/Panel.tsx`, `MhOnSite`) : sur la liste de tous les véhicules, sur la page d'une vente et sur celle des salles en direct. On y lit combien des voitures affichées sont sur le site (« Sur le site Raynlens : 12 sur 15. »), pourquoi les autres n'y sont pas, les ventes annoncées, avec un bouton vers chacune, et l'heure de la dernière lecture de Marhaba. L'extension envoie pour cela au serveur les numéros des voitures et des ventes que la page montre, rien d'autre (`content.ts`, `lookMh`), et seulement sur ces pages, les mêmes pour tout le monde (`mh.ts`, `isMhForAll`) : ni la voiture que l'on ouvre, ni l'espace personnel de Marhaba. Ce que le serveur ne connaît pas encore est lu aussitôt, sans aucun clic, ou dix minutes après sa lecture précédente. Sans le code de l'équipe, rien n'est envoyé ni affiché.

Marhaba ajoute des voitures à une vente jusqu'à la dernière heure, et même pendant. La page de chaque vente à venir les compte toutes, mais n'en montre que douze : le serveur la lit donc par petits groupes (carrosserie, années, marque, modèle), jusqu'à les avoir toutes, chacune avec son ordre de passage (`mhparts.ts`). Il recommence dès que la vente est annoncée avec plus de voitures, toutes les trois heures, et une dernière fois juste avant l'heure (`marhaba.ts`, `wholeDue`). Une voiture tout juste ajoutée n'a souvent encore ni photo ni kilométrage : sa fiche est relue toutes les heures, puis toutes les 20 minutes juste avant la vente, jusqu'à ce qu'elle soit remplie (`BARE_MS`) ; d'ici là, ce que les listes et la page de la vente montrent d'elle la complète (`completed`). Cette page a le dernier mot : une voiture qu'elle montre reste dans la vente, une voiture qu'elle ne montre plus la quitte. Marhaba change parfois l'ordre jusqu'à l'ouverture de la salle, souvent une heure ou deux après l'heure annoncée : tant que cette page montre ses voitures, le serveur y relit leur ordre toutes les demi-heures (`wholeLate`). Ensuite, ses numéros ne se lisent plus : une voiture dont le numéro sert à une autre en salle reste « à venir » (`halls.ts`, `twinsOf`). Les listes publiques de Marhaba, parfois en retard de plusieurs heures, sont relues juste avant chaque vente en salle, puis toutes les 25 minutes tant qu'elle dure (`listsDue`) ; elles rangent chaque voiture dans la vente de son jour. La salle ouverte avec l'extension complète : une voiture qu'elle annonce, rangée jusque-là dans une autre vente, rejoint aussitôt celle-ci (`mhInRoom`). Une voiture connue par la liste seule n'a qu'un dommage et une photo : le site et le panneau le disent.

**La vraie enchère à un clic** (`HouseLink.tsx`) : pendant une vente, chaque voiture affichée en direct mène à sa page chez sa maison de vente, dans un nouvel onglet : la voiture en cours, celles qui suivent, et la carte de la vente. **« C'est quoi, le feu vert ? »** (`HallLight.tsx`), sous le feu de la salle, l'explique en trois lignes ; ouvert, il le reste d'une voiture à l'autre.

**Une voiture passée** dit vite ce qu'elle est devenue (`src/lib/outcome.ts`) : en direct, juste au-dessus de la voiture suivante (« Vient de passer »), puis à la place du verdict sur sa fiche, dans l'encadré et sur les badges de l'extension.

**Une voiture sans prévision** montre ce que Raynlens sait d'elle : le prix de ses réparations pour le contrôle technique (à défaut, celui des autres), dans les listes, en direct et sur les badges de l'extension (`repairsAlone`, `src/lib/car.ts`) ; sauf quand la maison déclare un dommage qu'aucun prix ne couvre.

**Rejoindre la salle** (`JoinHall.tsx`) : pendant une vente en salle, un bouton mène au site de la maison, où le visiteur la rejoint avec son compte. Il est sur la page « Ventes », sur la page de la vente, sur la fiche d'une voiture qui n'est pas encore passée et dans le panneau de l'extension.

- Le bouton mène dans la salle même (`way.ts`). Chez Marhaba, une même adresse montre toutes les salles ouvertes ; quand le numéro d'une salle est connu, le bouton mène droit à elle. Chez Al Qaryah, chaque vente a sa salle, avec son numéro ; quand elle a deux voies, il y a un bouton par voie, et la fiche d'une voiture n'a que celui de la sienne. Chez Gulf Cars Auction, la salle porte le numéro de la vente : le bouton y mène toujours.
- Le numéro d'une salle d'Al Qaryah est dans la page de leur liste de voitures, avec le jour de la vente (`aq-days.ts`, `roomsIn`), quel que soit le titre que la maison donne à sa vente, et dans l'adresse de la salle : dès que quelqu'un de l'équipe ouvre l'une ou l'autre, le lien direct est là pour tout le monde. D'ici là, le bouton ouvre leur page « Auctions » et dit où cliquer.
- Dans le panneau, si la salle est déjà ouverte dans un onglet, le bouton y ramène au lieu d'en ouvrir un autre.
- Quand deux maisons vendent en même temps, le panneau montre la vente de la salle ouverte à côté de lui.

**Une salle ouverte avant l'heure** : Al Qaryah ouvre la sienne plusieurs heures avant la vente, avec la première voiture de chaque voie, qui attend, et les enchères déjà faites en ligne. Le panneau reconnaît cette vente jusqu'à vingt-quatre heures avant (par le numéro de la salle, sinon par ses voitures) et dit dans combien de temps elle commence. Le serveur ne la dit « en direct » qu'à l'heure annoncée, ou avant si deux voitures ont suivi la première (`halls.ts`, `waits`).

**La fin d'une vente en salle** : une vente finit souvent avant l'heure annoncée. Le serveur la voit de lui-même (`halls.ts`), et le site cesse aussitôt de la dire « en direct » :

- **par la salle suivie** : sa dernière voiture est passée, puis plus rien ne bouge ;
- **par la page de Marhaba** : sa salle n'est plus parmi celles qui sont ouvertes depuis 40 secondes, ou depuis 3 minutes quand la page n'en montre plus aucune : cela lui arrive, quelques secondes, en pleine vente (`halls.ts`, `opened`) ; ou « Auction Ended » dans la salle, ou « No Live Auctions », lus par l'extension de l'équipe (`content.ts`, `endSaid`) ;
- **par les listes publiques de Marhaba**, même quand personne n'a ouvert la salle : elles disent quelles voitures attendent encore leur tour (`mhturns.ts`) ;
- **chez Al Qaryah, quand plus personne ne suit la salle** : par le temps que prennent les voitures qui restent, compté large.

Une vente qui reprend, ou qui n'était pas finie, redevient « en direct » dès que la salle montre d'autres voitures.

**Un rappel au début de chaque vente en salle** (`reminder.ts`, `remind.ts`) : l'extension demande au serveur les ventes en salle à venir (`GET /api/sales`, la même demande pour tout le monde), tous les quarts d'heure et à l'heure de chacune. Quand une vente de Marhaba, d'Al Qaryah ou de Gulf Cars Auction commence, le navigateur affiche une notification. Un clic ouvre le site de la maison ; le rappel, lui, n'ouvre rien.

- Le navigateur doit être ouvert. S'il l'est seulement plus tard, la vente est encore annoncée pendant 3 heures, « en cours ».
- La notification reste affichée jusqu'au clic. Elle s'en va aussi dès que l'extension suit la salle dans un onglet, que le navigateur ne met alors plus en veille pour économiser la mémoire.
- Une vente reportée d'au moins 30 minutes est annoncée à nouveau. Une vente d'Al Qaryah ou de Copart est connue dès que son calendrier a été lu, ou une de ses voitures ajoutée au site.
- En bas du panneau : un interrupteur, les ventes en cours (avec le lien pour les rejoindre), la prochaine vente et « Voir un exemple ». Il faut une extension construite avec `RAYNLENS_SERVER`.
- Une maison dont les salles s'ouvrent toutes seules (ci-dessous) n'a pas de rappel.

**L'ouverture automatique des salles** (`opener.ts`, `opening.ts`, `panel/Opening.tsx`) : dans « Développeur », un interrupteur par maison, éteint au départ. À l'heure de chaque vente de Marhaba, d'Al Qaryah, de Gulf Cars Auction ou de Copart, ce navigateur ouvre lui-même la salle (chez Copart, la page de la vente en ligne), dans un onglet en arrière-plan et sans son, et le site suit la vente sans personne devant l'ordinateur. Ce sont les pages que l'on ouvrirait soi-même, avec ses propres comptes, peu nombreuses et espacées ; rien n'y est jamais cliqué.

- **Quand** : dès que le serveur dit la vente commencée et la salle suivie par personne (`GET /api/passing`). Une salle déjà ouverte par quelqu'un de l'équipe, dans ce navigateur ou un autre, n'est pas ouverte une seconde fois.
- **Marhaba** : le serveur suit déjà ses salles, à dix secondes près ; l'onglet les suit à la seconde. S'il n'y arrive pas (compte à reconnecter, page vide), rien n'est donc signalé, et un onglet que l'on ferme n'est pas rouvert. Sa page ne se met pas à jour d'elle-même. Elle est rechargée toutes les 2 à 3 minutes, puis de plus en plus rarement, jusqu'à ce que la vente y soit. Une deuxième vente le même soir a son propre onglet, sauf si un onglet ouvert à la main la suit déjà.
- **Al Qaryah** : un onglet montre les deux voies. La liste des voitures de la vente est ouverte une fois dans l'heure qui la précède, quelques secondes : elle donne au site les voitures, leur ordre et le numéro de la salle. Elle l'est encore 20 minutes, 2, 4 et 6 heures après le début, tant que la vente dure : la maison change alors l'ordre des voitures, et dit la voie de chacune. Deux voitures de suite que le site n'a pas la font relire aussitôt (une demi-heure après la dernière fois au moins, huit fois en tout pendant une vente). Elle l'est aussi plus tôt dans la journée quand le site n'a aucune de ces voitures et qu'aucune autre vente n'est en cours, et leur calendrier une fois par jour au plus, quand les ventes connues s'épuisent.
- **Gulf Cars Auction** : un onglet, à l'heure de la vente. Le serveur suit déjà l'ordre de passage, mais n'a pas les enchères : si la salle ne s'affiche pas (compte à reconnecter, page vide), c'est donc signalé, comme chez Al Qaryah. Sa page avance seule ; elle n'est rechargée que si plus rien n'en vient.
- **Copart** : une vente passe sur plusieurs voies, et une page n'en montre qu'une : un onglet par voie. La voie A s'ouvre à l'heure de la vente, les suivantes une par minute, jusqu'à la lettre qui ne montre rien. Cet onglet-là se ferme au bout de trois minutes ; la lettre est essayée une seconde fois 20 minutes plus tard, si les voitures du site disent qu'il reste des voies. Tant que quelqu'un suit la vente dans un onglet à lui, rien ne s'ouvre : il y enchérit peut-être. Si deux pages se coupent l'une l'autre, ou montrent la même voie, l'extension s'arrête là et le dit : les autres voies s'ajoutent alors à la main dans l'onglet ouvert (« + Add Auction »). Une vente que seul son calendrier annonce s'ouvre aussi, au bon dépôt : sa page en direct donne alors les voitures. Ce calendrier est ouvert une fois par jour, et une fois de plus dans la dernière heure avant une vente, quelques secondes, mais jamais à côté d'une page de vente de Copart ; s'il est refusé, rien de Copart ne s'ouvre avant douze heures. Les listes de Copart ne s'ouvrent jamais toutes seules. L'adresse d'une voie (`auctionDashboard?auctionDetails=470-B`) n'a encore été vue que pour la voie A.
- **À la fin** : l'onglet se ferme quelques minutes après la vente. Un onglet que l'on regarde n'est pas fermé, ni rechargé, sauf s'il dit qu'aucune vente n'est en cours ; une salle que l'on ferme soi-même n'est pas rouverte toute seule : si plus personne ne suit la vente, une notification le dit et propose « Rouvrir la salle ». Dès que quelqu'un l'a suivie de nouveau, l'ouverture automatique reprend.
- **Quand ça ne marche pas** : une seule notification, et une ligne dans le panneau. Le site demande de se connecter : la salle est rouverte peu après le passage du lecteur sur l'onglet. Il refuse la page, ou demande une vérification : rien n'y est rouvert avant douze heures (Al Qaryah, Copart) ou la vente suivante. Le site n'a pas les voitures de la vente : il faut ouvrir leur liste.
- L'ordinateur reste allumé et le navigateur ouvert : l'extension l'empêche de se mettre en veille de lui-même douze heures avant une vente et jusqu'à sa fin (`chrome.power`), pas quand on le ferme.
- Un navigateur ne dessine pas un onglet que personne ne regarde, et une page qui attend de l'être reste vide : sur ces pages seulement, `draw.ts` fait avancer le dessin à l'horloge.

**Une alerte avant le passage des voitures suivies** (`passer.ts`, `passing.ts`) : 5 voitures avant qu'une voiture suivie passe en salle, le navigateur affiche une notification avec son enchère max. Un clic montre la salle, un bouton ouvre l'analyse. Elle vient avec les formules de l'extension (Pro et Marchand).

- L'extension demande au serveur les voitures qui vont passer (`GET /api/passing`, la même demande pour tout le monde), chaque minute pendant une vente, et toutes les 30 secondes quand une voiture suivie approche. Elle y cherche les voitures suivies dans le navigateur : le serveur ne sait pas lesquelles.
- Les voitures suivies sont celles de l'étoile du panneau et celles de l'étoile du site : une page de Raynlens ouverte dans ce navigateur les donne à l'extension (`raynlens-page.ts`, `watched.ts`).
- Chaque voiture est annoncée une fois, puis une dernière fois quand elle est la suivante, si sa première notification est encore là. Une voiture rappelée plus tard, ou à qui la maison donne un autre numéro, est annoncée à nouveau. La notification s'en va quand le tour est passé.
- Chez Al Qaryah, comme le suivi en direct, elle a besoin que quelqu'un de l'équipe ait la salle ouverte ; le serveur suit seul celles de Marhaba et de Gulf Cars Auction. Quand personne ne l'a depuis 5 minutes et qu'une voiture suivie doit encore y passer, une notification le dit : à l'équipe, d'ouvrir la salle (sauf si elle s'ouvre toute seule) ; aux autres, de suivre la vente eux-mêmes.
- Sur le site, une ligne en bas de la page dit la même chose, en direct (`PassStrip.tsx`). La page Alertes l'arrête, avec les notifications des voitures suivies sur le site ; l'interrupteur du panneau arrête toutes les notifications.

Dans le panneau, la voiture en vente montre aussi **ses réparations une par une**, avec leur prix, et **les voitures en vente auxquelles elle est comparée** : année, kilométrage, prix demandé, prix ajusté et lien vers l'annonce. Sans rapport ni dommage déclaré, ce sont celles qui pèsent le plus chez les voitures inspectées de la même catégorie et du même âge, chacune comptée selon sa fréquence, puis toutes les autres ensemble : les lignes donnent exactement le total, et le panneau dit d'où elles viennent. Le tableau d'une vente d'Emirates Auction montre les mêmes lignes.

Sur les pages d'Al Qaryah :

- L'extension lit la page que le visiteur a ouverte, dans son propre navigateur (`aq-read.ts`) : la voiture affichée et les cartes des autres voitures. Des faits sur la voiture, sa vente et l'adresse de sa photo seulement ; ni le numéro de châssis, ni rien du compte du visiteur, et elle ne touche jamais au bouton « Pre-Bid ».
- Elle envoie ces faits au serveur (`POST /api/estimate`), qui rend leur analyse avec les mêmes règles que les autres maisons. Les réponses restent en mémoire du navigateur jusqu'à sa fermeture (`estimates.ts`, `aq-store.ts`). Il faut donc une extension construite avec `RAYNLENS_SERVER`.
- **Ces voitures arrivent ainsi sur le site** : le serveur garde celles que l'extension de l'équipe lui envoie, et montre celles dont la vente est connue. La page d'une voiture dit sa vente, et la bande de voitures en bas de cette page est celle de la même vente : ouvrir une voiture suffit donc pour toute la vente. La liste du site d'Al Qaryah la dit aussi, dans les données de sa page (`aq-days.ts`, `saleListed`), tant que personne n'y a cliqué ; ensuite, une autre vente peut y être choisie, et la liste ne fait que compléter les voitures déjà connues (prix de départ, ordre de passage, photo).
- **Son calendrier des ventes** (`aq-calendar.ts`, `aq-days.ts`) : quand quelqu'un de l'équipe l'ouvre, l'extension lit les jours, les dépôts et l'heure si elle y est, et les envoie au serveur (`POST /api/sales`). Les ventes s'affichent alors sur le site avant même d'avoir une voiture, et celles que le calendrier ne donne plus s'en vont. La page n'écrit pas le mois : les jours ne sont retenus que si au moins quatorze se suivent comme dans le vrai calendrier, chacun sous son jour de la semaine. Au moindre doute, rien n'est envoyé, et le panneau le dit. Le panneau propose d'ouvrir ce calendrier quand les ventes connues s'épuisent, et d'ouvrir une voiture quand celles d'une liste n'ont pas encore de date.
- **Les photos de la vente** : ce site ne charge la photo d'une voiture qu'une fois sa carte à l'écran, et sa bande n'en montre que quelques-unes à la fois. Chez l'équipe, l'encadré Raynlens dit combien de photos de la vente sont sur le site, avec le bouton « Ajouter les photos » (`aq-strip.ts`) : à ce clic, la bande va droit aux voitures dont le site n'a pas la photo, chaque adresse part vers le serveur, puis la page revient où elle était ; celles qui tardent à venir ont droit à un second passage, et tout s'arrête si aucune photo ne vient pendant 12 secondes. Rien ne défile sans ce clic. « Arrêter » ou Échap l'interrompt, et un onglet caché le met en pause.
- L'heure de la vente vient du temps restant affiché. Le site d'Al Qaryah compte ce temps sur l'horloge de celui qui regarde, sans tenir compte du fuseau : l'extension retrouve l'heure des Émirats, où que soit le visiteur.
- Une carte ne dit pas les dommages : la voiture est alors comptée comme la moyenne de celles de la maison dont les dommages sont connus. Le site et le panneau le disent (« Dommages pas encore connus »), son enchère max porte « ≈ », et elle n'est jamais annoncée « bonne affaire ». La page de la voiture déclare ses dommages, et sa fiche dans la salle aussi : le chiffre se précise dès que l'une des deux est ouverte.
- Dans la salle, la fiche n'est dans la page que si l'onglet « Car Description » de la carte est ouvert. S'il ne l'est pas, le panneau le rappelle six secondes après l'arrivée d'une voiture (`SheetHint`, dans `panel/SaleView.tsx`). L'extension n'ouvre jamais cet onglet elle-même.
- Un compteur en miles compte la voiture comme importée (moins chère, de l'écart mesuré sur les annonces pour son âge et sa marque) : la maison ne dit pas l'origine, la fiche le signale. Les frais de dossier, non publiés, ne sont pas comptés, et la fiche le dit aussi.
- Une fois la vente connue, la voiture se suit, se compare et se note achetée comme les autres. Ce qu'elle est devenue après la vente n'est pas connu, sauf si elle revient dans une autre.

Sur les pages de PLC Auction (`pl.ts`, `pl-read.ts`, `pl-words.ts`, `pl-store.ts`), le système est le même : la page ouverte par le visiteur, des faits sur la voiture seulement, et la même demande au serveur. Ce qui change :

- **Les voitures des Émirats seulement.** La page dit où est la voiture ; à défaut, son adresse le dit (les numéros 40 à 49 sont ceux des Émirats). Sur la page d'une voiture d'un autre pays, l'extension ne lit rien et n'ajoute rien ; le panneau le dit.
- **Une page de la liste suffit** : ses 30 voitures sont lues d'un coup, sans les ouvrir. La page d'une voiture ajoute ce que la liste ne dit pas (dommages, moteur, boîte…).
- **Les photos** : le serveur n'en demande aucune à PLC Auction. Il dit de quelles voitures le site n'a pas la photo (`wants`), et l'extension de l'équipe lui envoie une petite copie de celles que la page affiche, une à la fois et une seule fois par voiture (`photos.ts`). Si leur serveur en refuse une, elle n'en demande plus pendant 30 minutes.
- Leur site est en onze langues : les mots de la page (dommages, couleur, boîte…) sont ramenés à ceux que Raynlens connaît (`pl-words.ts`), et ce que la page garde caché ou verrouillé n'est pas lu.
- **PLC Auction enchérit pour ses clients chez une autre maison**, que la fiche nomme (« vendue par Copart »). Les voitures d'Emirates Auction et de Copart que le site a déjà sont reconnues par leur numéro de lot : l'encadré donne l'analyse de ce lot avec la commission de PLC Auction en plus, et le site ne les montre pas deux fois.
- **Des voitures à prix fixe** y sont aussi en vente : l'encadré dit alors « Prix max » au lieu de « Enchère max ». Elles ne vont pas sur le site, et ne servent jamais de prix de comparaison.
- Ses prix sont en dollars : ils sont comptés en dirhams (3,6725 pour un dollar), et l'enchère max est aussi donnée en dollars.
- Ses adresses et ses titres contiennent souvent le numéro de châssis : il n'est ni gardé, ni envoyé. La voiture renvoie alors à la liste des enchères des Émirats, et non à sa page.
- Le site montre les voitures aux enchères dont la fin est connue, puis pendant 30 jours. Le résultat des ventes n'est pas connu.

Sur les pages de Copart (`cp.ts`, `cp-read.ts`, `cp-store.ts`), c'est encore le même système. Ce qui change :

- **Une page de la liste suffit** pour toutes les voitures qu'elle montre : elles sont lues d'un coup, avec leur place dans la vente (« Item# ») quand Copart l'a donnée. Mais Copart ne montre que 20 lots par page au départ, et l'extension ne lit que la page affichée. À côté de la liste d'une vente, le panneau de l'équipe dit donc combien de lots ont été lus sur combien (`Panel.tsx`, `CpSale`), comment avoir les autres (le plus grand nombre par page, tout en bas, puis les pages suivantes), et ouvre cette vente sur le site. Ce compte reste dans le navigateur (`cp-store.ts`), et l'extension ne clique sur rien : son bouton descend seulement jusqu'au bas de la liste. Le site montre celles dont l'heure de vente est connue, dans cet ordre, puis pendant 30 jours. Le résultat des ventes n'est pas connu.
- **Les photos** (`photos.ts`), comme pour PLC Auction. Celles d'une liste sont petites : le site montre d'abord celle-là, puis la grande dès que quelqu'un de l'équipe ouvre la page de la voiture.
- **Une vente en ligne et en direct** : les voitures passent une par une, mais pas dans une salle. Sur le site, elle est donc dans les ventes « En ligne ». Le bouton pour la rejoindre mène à la page des ventes en direct de Copart. Avant la vente, le site montre la dernière offre vue, et dit quand elle a été lue.
- **Son calendrier des ventes** (`cp-calendar.ts`, `cp-days.ts`) : quand quelqu'un de l'équipe ouvre https://www.copartmea.com/auctionCalendar, ou quand cette page s'ouvre toute seule, l'extension y lit le jour, l'heure et le dépôt de chaque vente, et les envoie au serveur (`POST /api/sales`). Une vente ajoutée est alors sur le site avant toute voiture. Une vente à venir qu'il n'a plus en part avec ses voitures, sauf si quelqu'un l'a suivie en direct ou si une page l'a encore montrée depuis. Personne ne sait combien de temps avant leur heure Copart en retire celles du jour : l'absence d'une vente à moins d'une journée ne compte donc pas, jusqu'à ce qu'il en ait montré une de plus près. La page donne ses heures à l'horloge du visiteur, qu'elle nomme (« Auction time (CET) ») ; les ventes d'Oman et de Bahreïn sont laissées. Rien n'est envoyé quand aucune vente n'est sûre ; rien n'est annulé quand les semaines de la page ne se suivent pas, ou quand l'heure d'une seule vente n'a pas pu être lue.
- **Une page laissée ouverte** ne remet pas une voiture dans la vente qu'elle a quittée : l'extension de l'équipe dit depuis quand la page la montre ainsi (`look.ts`), et le serveur garde ce qui a été lu en dernier (`copart.ts`, `cpOlder`).
- **Une vente déplacée ou annulée** se voit aussi sans son calendrier : Copart ne le dit pas, mais presque toutes ses voitures sont alors dans une autre vente. Quand les trois quarts de celles que Raynlens connaissait, cinq au moins, ont changé de vente, elle quitte le site, avec celles que personne n'a relues : elles y reviennent dès qu'une page dit leur nouvelle date (`collector/src/copart.ts`, `cpNotHeld`). Elle y reste si quelqu'un l'a suivie en direct, ou si l'une de ses voitures y a encore été lue depuis, avant son heure.
- **Pendant la vente, chaque voie est suivie** (`cp-live.ts`, `cp-room.ts`). Copart vend sur cinq voies à la fois, A à E. Sa page « Join Auctions » montre, dans un cadre, celle que le visiteur a rejointe et celles qu'il y ajoute. L'extension y lit la voiture qui passe, son enchère, « Pure Sale » ou « On Reserve », et les voitures à venir, avec leur place et leurs faits : ouvrir une voie suffit donc à les mettre sur le site. Une voie que personne n'a ouverte est dite telle. L'ouverture automatique peut les ouvrir elle-même, à l'heure de la vente (plus haut).
- **Sur le site et dans le panneau**, une petite carte par voie, et en dessous la voie choisie, en entier (`HallLanes.tsx`, `HallRun.tsx`). Quand Raynlens n'a encore aucune voiture de la vente, le panneau montre quand même celle qui passe, avec son estimation (`LiveAlone`, `panel/SaleView.tsx`).
- **Le feu** est vert avec « Pure Sale » : le vendeur n'a pas de minimum, la plus haute enchère gagne. Sinon, il a deux jours ouvrés pour accepter la dernière enchère, et rien ne dit ce qu'il répond (`src/lib/outcome.ts`).
- **La fin d'une voie** : Copart dit combien de voitures il reste. Quand il n'y en a plus et que rien n'a bougé depuis deux minutes, elle est terminée ; la vente l'est avec sa dernière voie (`halls.ts`).
- **Jamais lus dans ce cadre** : qui enchérit et d'où, les offres, le statut et la liste du visiteur, les numéros de châssis et d'immatriculation, les notes libres de la maison. Quand le visiteur y filtre les voitures à venir, cette liste est la sienne : elle n'est plus lue. Aucun bouton n'y est touché, et rien n'y est dessiné.
- **Les voitures des Émirats seulement** : le même site vend à Oman et à Bahreïn. La catégorie de la voiture le dit (M, sinistrées ; Q, d'occasion), et sur sa page, son drapeau ou sa monnaie.
- **Les pages en anglais seulement** : un fait est ce qui suit son libellé anglais. Sur une page en arabe, ou que le navigateur traduit, l'extension ne lit rien, et le panneau le dit.
- **Une voiture sinistrée est comptée comme une perte totale.** Aux Émirats, c'est une voiture dont la réparation coûte plus de la moitié de sa valeur : ses réparations comptent donc pour la moitié de sa valeur, ou pour tout ce qu'on lui connaît à réparer quand c'est plus. La confiance est faible : elle n'est jamais une « bonne affaire ». Avec des dommages qu'aucun prix ne couvre (incendie, voiture démontée ou vendue pour la casse), il n'y a pas d'enchère max. Une voiture de banque ou de tribunal, même vendue parmi elles, est comptée comme les autres.
- **Le prix est l'offre en ligne**, faite avant la vente ; la vente se passe ensuite en ligne, une voiture après l'autre. L'extension ne lit jamais les offres du visiteur, son dépôt ni son compte.
- **Des noms coupés** : Copart ne garde que dix signes d'un modèle (« LAND CRUIS ») et écrit certaines marques en quatre lettres (« TESL »). Le site leur rend leur nom entier (`collector/src/copart.ts`) pour les comparer aux bonnes annonces. « RANGE ROVE » reste ainsi, sans valeur : c'est le début de quatre modèles, aux prix très différents.
- **Les frais de l'acheteur** viennent du barème que Copart publie, pour moins de 18 voitures par an payées par virement (`collector/src/copart.ts`). La TVA de 5 % sur le prix est comptée quand la page de la voiture l'annonce. Une liste ne parle ni de la TVA ni des papiers : la première y est comptée, et les frais des seconds aussi pour une voiture sinistrée, pour que l'enchère max soit celle de la page.
- L'heure de la vente vient de la page de la voiture, ou du temps restant affiché.
- La photo d'une ligne de liste est trop petite pour porter un repère : il se place sous le nom de la voiture.

**Sur dubizzle et YallaMotor** (`ads-page.ts`, `ads.ts`), l'extension de l'équipe lit les annonces de voitures d'occasion de la page ouverte dans son navigateur : ces deux sites ne laissent entrer aucun programme. Elle les envoie au serveur (`POST /api/listings`), et elles rejoignent les voitures comparées, sur le site et dans l'extension, pour tout le monde.

- **Des faits sur la voiture seulement** : marque, modèle, année, version, kilométrage, prix demandé, origine (GCC ou importée), carburant, ville et lien. Rien sur le vendeur, aucune photo, et aucun bouton de la page n'est touché.
- **Une liste suffit** : ses 25 annonces environ sont lues d'un coup, sans les ouvrir. Un petit mot en bas de la page dit combien ont été ajoutées, puis s'en va.
- **Un seul bouton du panneau récupère les annonces qui manquent** (`gatherer.ts`, `gather.ts`). Après ce clic, l'extension ouvre un onglet à part pour chaque site et y passe les pages une par une (un modèle, une année), à 8 secondes d'écart au moins sur YallaMotor, à 30 sur dubizzle, qui en refuse sinon. Le panneau montre où elle en est. Le bouton « Arrêter », ou fermer les onglets, y met fin.
- **L'essentiel d'abord** (`GET /api/wanted`, la même liste pour tous) : les voitures sans aucun prix, puis celles vendues aujourd'hui ou demain sur un prix fragile. Les modèles jamais vus en vente passent en dernier. Chacune de ces pages n'est ouverte qu'une fois, sur le site qui est libre. Ensuite, un second bouton continue avec les autres voitures, et avec ce qu'un site n'avait pas, demandé à l'autre.
- **Un site qui refuse une page, ou qui demande une vérification, est laissé aussitôt**, et pour six heures s'il avait déjà donné des pages ; la fois suivante, elles viennent deux fois moins souvent. Une page ouverte, par le bouton ou à la main, ne l'est plus par le bouton pendant trois jours. Sans le clic, aucune page ne s'ouvre ni ne se recharge d'elle-même.
- **Une page qui n'existe pas** (« 404 » : le site n'a pas ce modèle) est passée, et le panneau le dit. Elle n'est plus ouverte pendant quatorze jours ; une page sans aucune voiture, pendant trois. L'autre site peut l'avoir : le second bouton la lui demande.
- **On peut aussi choisir ses modèles** : le panneau propose ceux qui manquent le plus de voitures comparées, et un clic ouvre leurs annonces sur le site où l'on est. Un interrupteur arrête la lecture.
- **Dans l'analyse d'une voiture sans assez de voitures comparées**, le panneau mène aux annonces du même modèle sur les deux sites (`lib/market.ts` connaît leurs adresses, et le nom que chaque site donne au modèle).
- **Laissées de côté** : les voitures neuves, accidentées, vendues en pièces ou pour l'export seulement, les prix qui sont une mensualité, et les annonces sans année, sans kilométrage ou sans prix.
- Rien ne dit au serveur qu'une annonce a disparu : elle compte donc 180 jours après la dernière fois qu'elle a été vue, et l'analyse donne ce jour (« Vue le 1 déc. »).

Accès, réservé aux abonnements :

- **Sur le site**, la page `#extension` présente l'extension et sert de seule porte d'entrée. Avec Pro ou Marchand : « Ajouter à Chrome », puis l'état « connectée » avec l'adresse du compte, « Ouvrir Emirates Auction » et « Déconnecter » (sur téléphone : « M'envoyer le lien par e-mail »). Sinon : « Réservée aux abonnés Pro et Marchand », avec l'offre Pro, les formules et, pour un visiteur, « Se connecter ». Liens depuis l'accueil, le compte, les tarifs (carte Pro et comparatif) et le pied de page.
- **Dans la maquette**, l'ajout est simulé : le bouton ne fait que passer la page à l'état « connectée », gardé dans le navigateur (`raynlens.ext`). Sur téléphone, aucun e-mail n'est envoyé ; une note le dit sous le bouton.
- **Dans l'extension**, personne n'est connecté au premier lancement. Sans abonnement, les badges et l'encadré gardent le score et le verdict ; l'enchère max et le profit restent floutés, et le panneau dit comment se connecter (visiteur) ou passer au Pro sur le site (compte gratuit, pass). La bande « Maquette » du panneau montre les autres formules.
- **En version réelle** : publier l'extension sur le Chrome Web Store en « non répertoriée », pour qu'on n'y arrive que par le lien du site ; elle se connecte au compte Raynlens et vérifie l'abonnement. Dans la maquette, les données sont rangées dans l'extension et le flou n'est qu'un affichage : en vrai, l'enchère max et le profit doivent venir du serveur de Raynlens, et seulement pour un abonnement actif.

Construire et installer :

```bash
cd prototype
npm run build:ext
```

Le résultat est le dossier `prototype/dist-extension/` et son archive `prototype/dist-extension.zip`. Pour l'installer : ouvrir `chrome://extensions`, activer le mode développeur, cliquer « Charger l'extension non empaquetée » et choisir ce dossier (ou celui tiré de l'archive). Après un nouveau `npm run snapshot`, refaire `npm run build:ext` puis recharger l'extension.

Avec le serveur Raynlens, `RAYNLENS_SERVER=https://… npm run build:ext` construit une extension qui lit ses données sur le serveur : les badges relisent les voitures au plus une fois par minute, le panneau suit la vente en direct, et l'extension montre ses derniers chiffres reçus, avec leur heure, si le serveur ne répond pas (voir [`server/README.md`](server/README.md)).

Le code :

- `content.ts` et `content.css` : ce qui est ajouté sur les pages des maisons, dans des « shadow roots » (`own.ts`) pour que les styles du site et ceux de Raynlens ne se mélangent pas.
- `mh-room.ts`, `aq-room.ts` et `cp-room.ts` : la vente en direct de Marhaba, d'Al Qaryah et de Copart, lue dans sa page.
- `ads-page.ts` et `ads-page.css` : les pages de dubizzle et de YallaMotor ; `ads-read.ts` : leurs annonces, lues dans la page ; `ads.ts` : ce que disent ces annonces, sans rien du navigateur (testé dans `server/test/ad-pages.test.ts`).
- `gatherer.ts` : le bouton qui récupère leurs annonces (onglets, minuterie) ; `gather.ts` : quelle page ouvrir ensuite et quand s'arrêter, sans rien du navigateur (testé dans `server/test/gather.test.ts`).
- `background.ts` : charge les données (du serveur, ou celles de l'extension), met le score sur l'icône, ouvre le panneau.
- `dev.ts` : le code de l'équipe, demandé au serveur, gardé dans le navigateur et joint à ce qui nourrit le site.
- `reminder.ts` : le rappel des ventes en salle (alarme et notifications du navigateur) ; `remind.ts` : quelle vente annoncer, quand et avec quels mots, sans rien du navigateur (testé dans `server/test/remind.test.ts`).
- `panel/` et `sidepanel.html` : le panneau latéral (`Developer.tsx` : la catégorie de l'équipe ; `AdsView.tsx` et `Gather.tsx` : dubizzle et YallaMotor).
- `lite.ts` : les données réduites à ce qu'il faut sur la page ; `state.ts` : la langue et la formule partagées, et ce qu'une formule ouvre dans l'extension ; `ea.ts`, `mh.ts`, `aw.ts`, `aq.ts`, `pl.ts` et `cp.ts` : les adresses des maisons ; `messages.ts` : les messages entre la page, le panneau et l'extension.
- `static/` : le manifeste, les icônes (refaites par `node scripts/extension-icons.mjs` si le logo change) et les noms de l'extension dans les trois langues.
- `prototype/scripts/build-extension.mjs` : la construction.

## Sur iPhone, sans ordinateur

L'extension ne s'installe pas sur un iPhone. Le dossier [`prototype/src/phone/`](prototype/src/phone) contient ce qui la remplace pour nourrir le site : un script pour Safari, que fait marcher « Userscripts », une app gratuite de l'App Store. Il est réservé à l'équipe : sans le code développeur, il n'envoie rien. La page `#iphone` du site (iOS 16.4 ou plus récent) demande ce code, montre l'installation étape par étape, dit si le script y est (« Prêt sur cet iPhone ») ou s'il en existe un plus récent, et donne ce qu'il y a à ouvrir : la vente en direct, ou l'heure de la prochaine ; les listes de voitures, avec les ventes à venir qui n'en ont encore aucune sur le site ; dubizzle et YallaMotor.

**Les voitures** (`house.ts`), sur les pages d'**Al Qaryah**, de **PLC Auction** et de **Copart** ouvertes à la main :

- il lit les voitures de la page comme l'extension (`extension/look.ts`, partagé) et les envoie au site : les nouvelles tout de suite, un changement toutes les 3 à 5 secondes au plus ;
- il envoie les photos qui manquent. Chez Copart et PLC Auction, une petite copie, une à la fois (`pictures.ts`, `extension/copy.ts`), avec une pause d'une demi-heure au premier refus. Chez Al Qaryah, dont la page ne charge une photo qu'à l'écran, « Ajouter les photos » fait défiler la liste jusqu'au bout, ou jusqu'à « Arrêter » ;
- il lit les calendriers d'Al Qaryah et de Copart ;
- une barre au bas de la page (`bar.ts`) dit où il en est : « 60 voitures sur le site », « 20 lots lus sur 60 », pourquoi une voiture n'est pas reprise, ce qui n'a pas marché. Sa croix la range jusqu'à la page suivante.

**Les ventes en direct** (`live.ts`), dans les salles d'Al Qaryah, de Marhaba et de Gulf Cars Auction et dans les ventes de Copart, tant que la page reste affichée :

- il dit au site la voiture qui passe, l'enchère, le feu, les voitures suivantes, la pause et la fin, comme l'extension (`extension/hall.ts`, partagé) : à chaque changement, sinon toutes les 25 secondes ;
- la barre donne le numéro et l'enchère de chaque voie. « Garder l'écran allumé » (`awake.ts`) demande un appui : Safari ne l'accepte pas autrement, et le reprend dès qu'on sort de la page. Le prochain appui, n'importe où dans la page, le redemande ;
- chez Copart, la vente est dans un cadre d'une autre adresse (`g2auction.copartmea.com`) : le script y tourne aussi, et la page autour dit ce qu'il voit. S'il n'y a pas droit, la barre demande d'autoriser tous les sites web ;
- chez Gulf Cars Auction, le serveur suit déjà l'ordre de passage, sans les enchères : la salle ouverte les ajoute, avec le feu et la pause (`extension/gc-room.ts`, partagé). Elle ne s'ouvre qu'avec un compte chez elle, et la maison envoie ailleurs qui n'est pas connecté : la barre le dit, puis « Revenir à la vente » ramène dans la salle, dans le même onglet. Ses voitures, comme celles de Marhaba, sont lues par le serveur ;
- une vente que le site n'a pas encore, une vente hors des Émirats, une page traduite : la barre le dit.

**Les annonces** (`ads.ts`), sur dubizzle et YallaMotor : il lit celles de la page ouverte, comme l'extension (`extension/ads-read.ts`, partagé), puis la barre propose la page la plus utile au site. « Page suivante » l'ouvre dans le même onglet, au plus tôt 30 secondes après la précédente chez dubizzle, 8 chez YallaMotor. Au premier refus, le site est laissé en repos six heures.

Ses limites : Safari arrête une page quand l'écran s'éteint ou qu'on en sort. Le script n'ouvre aucune page de lui-même, ne clique sur rien et ne lit rien de ce qui appartient au visiteur.

**Le code** se tape sur le site Raynlens, jamais sur la page d'une maison. Le script le prend dans la mémoire de cette page, le range dans la sienne, que les pages ne peuvent pas lire, et le rend au site quand Safari l'a effacé (au bout d'une semaine sans visite). Un code que le site ne prend plus est oublié, sur la parole du site seulement : un réseau Wi-Fi qui bloque une demande ne le fait pas perdre.

**Le fichier** : `npm run build` fabrique `dist/raynlens.user.js` (`prototype/scripts/build-phone.mjs`), sans aucun code dedans. L'adresse du site y est remplacée par celle à laquelle le serveur le donne (voir [`server/README.md`](server/README.md)). Ses premières lignes disent comment l'installer : dans Safari, sa page ne montre que lui. À chaque changement du script, augmenter `PHONE_VERSION` (`version.ts`) : la page `#iphone` propose alors la mise à jour.
