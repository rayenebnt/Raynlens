# Raynlens

**Car auction insights.** On fait la lumière sur chaque enchère.

Raynlens aide à acheter des voitures aux enchères aux Émirats arabes unis, en commençant par les voitures vendues sur Emirates Auction. Pour chaque voiture : valeur de revente estimée, prix d'adjudication probable, frais (maison de vente, réparations, transfert, transport), enchère maximale conseillée, profit estimé, score de l'affaire et niveau de confiance. Service indépendant, non affilié aux maisons de vente.

## Données réelles : le collecteur Emirates Auction

Le dossier [`collector/`](collector) contient le collecteur. Il tient à jour une copie des véhicules publiés sur Emirates Auction :
- la liste de tous les lots ;
- la fiche de chaque voiture, avec ses photos et les frais propres au lot ;
- les enchères en direct.

Les nouvelles enchères arrivent en moins d'une seconde. Les lots ajoutés, modifiés ou terminés sont repérés en 5 minutes au plus.

Le mode d'emploi est dans [`collector/README.md`](collector/README.md). La maquette ci-dessous utilise encore des données d'exemple.

## Prototype

Le dossier [`prototype/`](prototype) contient la maquette cliquable, dans la direction de design « Terminal ».

- Pas de vraie base de données, pas de vrais paiements, pas de vraies données : les voitures et les prix sont des exemples générés.
- Interface en anglais par défaut, en français et en arabe (lecture de droite à gauche). En arabe : chiffres latins, comme dans les applis des Émirats, et montants en dirhams (« 125,000 درهم »). Cette première version arabe doit être relue par un locuteur natif.
- Version ordinateur à partir de 1 100 px de large, version mobile en dessous.

Les écrans :

| Écran | Adresse | Fichier |
| --- | --- | --- |
| 1. Accueil : promesse, fonctionnement en 3 étapes, exemple d'analyse, formules, questions fréquentes | `#home` | `src/screens/Home.tsx` |
| 2. Calendrier des ventes à venir : date, maison de vente, nombre de voitures, filtre par ville, rappels | `#calendar` | `src/screens/Calendar.tsx` |
| 3. Liste des voitures d'une vente (sélection : meilleures affaires, ce qui ferme bientôt, puis le reste par verdict ; filtres, tris, score visible par tous) | `#sale` | `src/screens/SaleList.tsx` |
| 4. Analyse d'une voiture (mise en page équilibrée : photos à gauche, verdict à droite) | `#lot-1042` | `src/screens/CarPage.tsx` |
| 5. La même analyse sans formule payante : chiffres floutés, analyse gratuite, offres pour débloquer | `#lot-1189` en visiteur | `src/screens/car/Unlock.tsx` |
| 6. Tarifs : les 5 formules, Pro mis en avant, mensuel ou annuel, membres fondateurs, comparatif | `#pricing` | `src/screens/Pricing.tsx` |
| 7. Voitures suivies : enchère actuelle, enchère max et temps restant, regroupées par heure de clôture | `#watchlist` | `src/screens/Watchlist.tsx` |
| 8. Alertes (Pro) : dernières alertes, recherches enregistrées, rappels, alertes d'enchère par voiture | `#alerts` | `src/screens/Alerts.tsx` |
| 9. Historique des prix (Pro), dans l'analyse : prix d'adjudication et valeur de revente sur 12 mois, en graphique ou en tableau | `#lot-1107` en Pro | `src/screens/car/History.tsx` |
| 10. Mon compte : formule, renouvellement, changement de formule ou résiliation, factures, préférences | `#account` | `src/screens/Account.tsx` |
| 11. Espace Marchand : équipe de 3 comptes, export des analyses en CSV ou Excel | `#merchant` | `src/screens/Merchant.tsx` |
| 12. Méthode et précision : ce que veut dire chaque chiffre, et l'écart entre nos estimations et les prix finaux | `#method` | `src/screens/Method.tsx` |
| 13. Premiers pas, juste après l'inscription : choisir son analyse gratuite, être prévenu des nouvelles ventes | `#welcome` en compte gratuit | `src/screens/Welcome.tsx` |
| 14. Les messages envoyés (page de maquette, hors produit) : notifications de l'appli, WhatsApp, e-mails | `#messages` | `src/screens/Messages.tsx` |

Le lot 1042 sert d'exemple : son analyse reste ouverte à tous, comme sur l'accueil.

### Formules et comptes simulés

- Gratuit : la liste et les scores, plus 1 analyse complète au choix, offerte à l'inscription.
- Pass 24 h (19 AED) et Pass 7 jours (69 AED) : toutes les analyses pendant la durée du pass, paiement unique.
- Pro : 199 AED par mois ou 1 990 AED par an (2 mois offerts). Les 50 premiers abonnés mensuels paient 149 AED par mois tant qu'ils restent abonnés (13 places sont déjà prises dans la maquette).
- Marchand : 699 AED par mois, tout le Pro plus 3 comptes et l'export des données.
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

- La page explique les sept chiffres d'une analyse (valeur de revente, prix probable, frais, profit, enchère max, score, confiance) sur l'exemple du lot 1042, puis la précision : écart entre le prix probable affiché avant la vente et le prix final, en graphique (au survol, au toucher ou au clavier) ou en tableau, l'écart par niveau de confiance, les derniers résultats (erreurs comprises) et les cas où l'on se trompe le plus.
- **Les chiffres de précision sont des données d'exemple**, signalées comme telles sur la page : les vrais viendront des premiers mois du service.
- La page est liée depuis le pied de page, les questions fréquentes de l'accueil, l'analyse d'une voiture et le compte.

### Fonctions Pro

- **Alertes** : une recherche enregistrée (marque, modèle, année, kilométrage, prix probable maximum, normes GCC, verdict minimum) envoie un message pour chaque nouvelle voiture qui correspond, par l'appli, l'e-mail ou WhatsApp. Le formulaire (`src/components/RuleSheet.tsx`) compte en direct les voitures de la vente du jour qui correspondent.
- **Rappels** sur les voitures suivies : avant la clôture (10 min, 30 min ou 1 h), quand l'enchère atteint 90 % de l'enchère max, quand elle la dépasse, et le prix final.
- **Alerte d'enchère sur une voiture**, depuis son analyse (bouton « Alert me near… »).
- **Historique des prix** : médianes mensuelles sur 12 mois ; graphique au survol ou au clavier (flèches), ou tableau.
- Sans Pro : la page Alertes montre ce que le Pro apporte et un exemple ; le bouton d'alerte et l'historique ouvrent l'offre Pro. L'historique reste visible sur la voiture d'exemple (lot 1042). Les pass débloquent les analyses, pas les alertes ni l'historique.
- Les alertes reçues sont simulées à partir des voitures d'exemple ; aucun message n'est envoyé.

### Messages envoyés

La page `#messages` (hors produit) montre ce que Raynlens envoie, dans la langue du compte (anglais, français ou arabe), avec des exemples tirés de la vente du jour. On y arrive par la bande « Maquette » (sur ordinateur), le pied de page, les rappels de la page Alertes, la fenêtre du code et l'espace Marchand.

- **Notifications de l'appli** : nouvelle vente (catalogue en ligne, trois jours avant ; tous les comptes qui l'ont demandé), puis pour le Pro : nouvelle voiture pour une recherche, clôture proche, enchère proche du max, enchère au-dessus du max, prix final. L'appli demande l'accord avant d'envoyer des notifications ; sans cet accord, les messages partent par e-mail.
- **WhatsApp** : seulement pour les alertes Pro, quand la personne choisit WhatsApp dans ses alertes (ce choix vaut consentement). Chaque message suit un modèle validé à l'avance par WhatsApp, un par langue, dans la catégorie « utilitaire » (pas de promotion) ; seules les valeurs changent. Un bouton coupe aussitôt les alertes WhatsApp. La vue « Template to approve » montre les modèles à faire valider, avec leurs variables `{{1}}`, `{{2}}`…
- **E-mails** : code de connexion, bienvenue, nouvelles voitures pour une recherche (un seul e-mail pour toutes), reçu d'un paiement par carte (facture PDF jointe), fin d'un pass 7 jours (la veille), rappel 7 jours avant le renouvellement annuel, invitation dans une équipe Marchand, export automatique d'un nouveau catalogue (fichier Excel joint). Les achats faits dans l'appli reçoivent leur reçu d'Apple ou de Google.
- Aucun message n'est envoyé par la maquette. Avant le lancement, il faudra faire valider les modèles WhatsApp dans chaque langue et faire relire les textes arabes.

### Police

Rubik pour tout : titres, texte, étiquettes et chiffres. Les chiffres sont alignés en colonnes (chiffres tabulaires), pour lire les montants d'un coup d'œil. Rubik couvre aussi l'arabe : ses lettres arabes sont déclarées dans `src/styles/fonts-ar.css` et ne se téléchargent que lorsqu'un texte arabe s'affiche.

### Lancer la maquette

```bash
cd prototype
npm install
npm run dev
```

`npm run build` vérifie les types et produit le site statique dans `prototype/dist/`.

### Organisation du code

- `src/lib/data.ts` : voitures d'exemple et règles de calcul.
- `src/lib/sales.ts` : calendrier d'exemple des ventes à venir.
- `src/lib/plans.ts` : prix des formules, places de membres fondateurs, fin de période et paiements (factures) d'un compte.
- `src/lib/track.ts` : chiffres de précision d'exemple (page Méthode).
- `src/lib/i18n.ts`, `i18n-site.ts`, `i18n-pro.ts`, `i18n-acct.ts` et `i18n-auth.ts` : textes anglais et français, formats (AED, km, dates, heure des Émirats) et pluriels arabes ; `i18n-ar-core.ts`, `i18n-ar-site.ts`, `i18n-ar-pro.ts`, `i18n-ar-acct.ts` et `i18n-ar-auth.ts` : les textes arabes.
- `src/lib/alerts.ts` : recherches enregistrées, rappels et alertes reçues (simulées) ; `src/lib/history.ts` : historique des prix d'exemple ; `src/lib/unread.ts` : nombre d'alertes non lues ; `src/lib/news.ts` : le choix d'être prévenu des nouvelles ventes.
- `src/lib/app.tsx` : langue, compte simulé (formule, analyse gratuite, façon de se connecter, dernier compte déconnecté), voitures suivies, messages, fenêtres, alertes, navigation par adresse (`#home`, `#calendar`, `#sale`, `#lot-1042`, `#pricing`, `#watchlist`, `#alerts`, `#account`, `#merchant`, `#method`, `#welcome`, `#messages`, `#messages-wa`, `#messages-receipt`…).
- `src/components/` : barre du haut, barre d'onglets mobile, panneaux, illustrations des voitures ; `account.tsx` pour la bande « Maquette », le paiement simulé et l'offre Pro ; `auth.tsx` pour l'inscription et la connexion (e-mail et code, Apple, Google) ; `RuleSheet.tsx` pour le formulaire d'alerte ; `lock.tsx` pour les chiffres floutés.
- `src/screens/` : un fichier par écran ; `plans.tsx` regroupe les cartes de formules, le bandeau membres fondateurs et le comparatif, partagés par l'accueil et les tarifs.
- `src/screens/list/` : la liste d'une vente (`ListPicks`) et ce qu'elle partage avec les filtres (`model.tsx`).
- `src/screens/car/` : les blocs de l'analyse (`parts.tsx`), le déblocage (`Unlock.tsx`) et l'historique des prix (`History.tsx`).
- `src/styles/app.css` : la direction « Terminal » (thème sombre), en Rubik ; `list.css` : la liste d'une vente ; `site.css` : accueil, calendrier, tarifs, fenêtres et chiffres floutés ; `pro.css` : voitures suivies, alertes, historique des prix et réglages de l'arabe ; `acct.css` : compte, espace Marchand et méthode ; `auth.css` : connexion et premiers pas ; `msg.css` : la page des messages.
- `src/styles/fonts.ts` et `src/styles/fonts-ar.css` : chargement de Rubik (lettres latines, et arabes à la demande).

### Règles de calcul de la maquette

- Frais = frais de la maison de vente + réparations estimées + transfert de propriété + transport.
- Profit estimé = valeur de revente − prix probable − frais.
- Enchère max = le prix le plus haut, par paliers de 500 AED, qui laisse encore 10 % de marge après frais. Les frais de la maison de vente (environ 3 %) sont recalculés à ce prix.
- Confiance : élevée avec au moins 10 annonces comparables et 6 ventes passées, moyenne avec au moins 5 et 3, faible sinon.
- Score de 3 à 97, selon la marge au prix probable, ajusté par la confiance : 70 et plus = bonne affaire, 45 à 69 = correcte, moins de 45 = risquée.
- Dépôt pour enchérir : 5 000 AED sous 50 000 AED, 10 000 AED sous 150 000 AED, 20 000 AED au-delà.
- Une voiture correspond à une recherche si elle remplit tous ses critères ; le prix maximum se compare au prix probable de la voiture.
- Historique des prix d'exemple : 12 mois qui baissent doucement jusqu'aux valeurs d'aujourd'hui, avec un creux en juillet et en août, quand moins d'acheteurs restent aux Émirats.
