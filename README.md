# Raynlens

**Car auction insights.** On fait la lumière sur chaque enchère.

Raynlens aide à acheter des voitures aux enchères aux Émirats arabes unis, en commençant par les voitures vendues sur Emirates Auction. Pour chaque voiture : valeur de revente estimée, prix d'adjudication probable, frais (maison de vente, réparations, transfert, transport), enchère maximale conseillée, profit estimé, score de l'affaire et niveau de confiance. Service indépendant, non affilié aux maisons de vente.

## Prototype

Le dossier [`prototype/`](prototype) contient la maquette cliquable, dans la direction de design « Terminal ».

- Pas de vraie base de données, pas de vrais paiements, pas de vraies données : les voitures et les prix sont des exemples générés.
- Interface en anglais par défaut, avec un bouton pour passer en français. La mise en page utilise des propriétés CSS logiques pour accueillir l'arabe (lecture de droite à gauche) plus tard.
- Version ordinateur à partir de 1 100 px de large, version mobile en dessous.

Les six écrans :

| Écran | Adresse | Fichier |
| --- | --- | --- |
| 1. Accueil : promesse, fonctionnement en 3 étapes, exemple d'analyse, formules, questions fréquentes | `#home` | `src/screens/Home.tsx` |
| 2. Calendrier des ventes à venir : date, maison de vente, nombre de voitures, filtre par ville, rappels | `#calendar` | `src/screens/Calendar.tsx` |
| 3. Liste des voitures d'une vente (sélection : meilleures affaires, ce qui ferme bientôt, puis le reste par verdict ; filtres, tris, score visible par tous) | `#sale` | `src/screens/SaleList.tsx` |
| 4. Analyse d'une voiture (mise en page équilibrée : photos à gauche, verdict à droite) | `#lot-1042` | `src/screens/CarPage.tsx` |
| 5. La même analyse sans formule payante : chiffres floutés, analyse gratuite, offres pour débloquer | `#lot-1189` en visiteur | `src/screens/car/Unlock.tsx` |
| 6. Tarifs : les 5 formules, Pro mis en avant, mensuel ou annuel, membres fondateurs, comparatif | `#pricing` | `src/screens/Pricing.tsx` |

Le lot 1042 sert d'exemple : son analyse reste ouverte à tous, comme sur l'accueil.

### Formules et comptes simulés

- Gratuit : la liste et les scores, plus 1 analyse complète au choix, offerte à l'inscription.
- Pass 24 h (19 AED) et Pass 7 jours (69 AED) : toutes les analyses pendant la durée du pass, paiement unique.
- Pro : 199 AED par mois ou 1 990 AED par an (2 mois offerts). Les 50 premiers abonnés mensuels paient 149 AED par mois tant qu'ils restent abonnés (13 places sont déjà prises dans la maquette).
- Marchand : 699 AED par mois, tout le Pro plus 3 comptes et l'export des données.
- Paiement : sur le site, un bouton « payer par carte » ; dans l'appli (version mobile), l'achat intégré de l'App Store ou de Google Play. Aucun vrai paiement, aucun champ de carte : un clic active la formule.
- Une bande « Maquette » en haut de l'écran (hors produit) montre le site en visiteur, en compte gratuit ou en formule payante. Le compte est gardé dans le navigateur.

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
- `src/lib/plans.ts` : prix des formules et places de membres fondateurs.
- `src/lib/i18n.ts` et `src/lib/i18n-site.ts` : textes anglais et français, formats (AED, km, dates, heure des Émirats).
- `src/lib/app.tsx` : langue, compte simulé (formule, analyse gratuite), voitures suivies, messages, fenêtres, navigation par adresse (`#home`, `#calendar`, `#sale`, `#lot-1042`, `#pricing`).
- `src/components/` : barre du haut, barre d'onglets mobile, panneaux, illustrations des voitures ; `account.tsx` pour la bande « Maquette », l'inscription, le paiement simulé et le compte ; `lock.tsx` pour les chiffres floutés.
- `src/screens/` : un fichier par écran ; `plans.tsx` regroupe les cartes de formules, le bandeau membres fondateurs et le comparatif, partagés par l'accueil et les tarifs.
- `src/screens/list/` : la liste d'une vente (`ListPicks`) et ce qu'elle partage avec les filtres (`model.tsx`).
- `src/screens/car/` : les blocs de l'analyse (`parts.tsx`) et le déblocage (`Unlock.tsx`).
- `src/styles/app.css` : la direction « Terminal » (thème sombre), en Rubik ; `list.css` : la liste d'une vente ; `site.css` : accueil, calendrier, tarifs, fenêtres et chiffres floutés.
- `src/styles/fonts.ts` et `src/styles/fonts-ar.css` : chargement de Rubik (lettres latines, et arabes pour plus tard).

### Règles de calcul de la maquette

- Frais = frais de la maison de vente + réparations estimées + transfert de propriété + transport.
- Profit estimé = valeur de revente − prix probable − frais.
- Enchère max = le prix le plus haut, par paliers de 500 AED, qui laisse encore 10 % de marge après frais. Les frais de la maison de vente (environ 3 %) sont recalculés à ce prix.
- Confiance : élevée avec au moins 10 annonces comparables et 6 ventes passées, moyenne avec au moins 5 et 3, faible sinon.
- Score de 3 à 97, selon la marge au prix probable, ajusté par la confiance : 70 et plus = bonne affaire, 45 à 69 = correcte, moins de 45 = risquée.
- Dépôt pour enchérir : 5 000 AED sous 50 000 AED, 10 000 AED sous 150 000 AED, 20 000 AED au-delà.
