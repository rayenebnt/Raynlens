# Raynlens

**Car auction insights.** On fait la lumière sur chaque enchère.

Raynlens aide à acheter des voitures aux enchères aux Émirats arabes unis, en commençant par les voitures vendues sur Emirates Auction. Pour chaque voiture : valeur de revente estimée, prix d'adjudication probable, frais (maison de vente, réparations, transfert, transport), enchère maximale conseillée, profit estimé, score de l'affaire et niveau de confiance. Service indépendant, non affilié aux maisons de vente.

## Prototype

Le dossier [`prototype/`](prototype) contient la maquette cliquable, dans la direction de design « Terminal ».

- Pas de vraie base de données, pas de vrais paiements, pas de vraies données : les voitures et les prix sont des exemples générés.
- Interface en anglais par défaut, avec un bouton pour passer en français. La mise en page utilise des propriétés CSS logiques pour accueillir l'arabe (lecture de droite à gauche) plus tard.
- Version ordinateur à partir de 1 100 px de large, version mobile en dessous.

Écrans faits :

| Écran | Adresse | Fichier |
| --- | --- | --- |
| 3. Liste des voitures d'une vente (filtres, tris, score visible par tous) | `#sale` | `src/screens/SaleList.tsx` |
| 4. Page d'analyse d'une voiture (verdict, détail du calcul, points d'attention) | `#lot-1042` | `src/screens/CarPage.tsx` |
| Comparaison des polices (outil de la maquette, en attente du choix) | `#fonts` | `src/screens/FontsPage.tsx` |

Les écrans 1 (accueil), 2 (calendrier des ventes), 5 (visiteur sans formule payante) et 6 (tarifs) viendront à l'étape suivante.

### Polices à l'essai

Cinq associations de polices, toutes libres et hébergées avec le site, sont à l'essai : A Space Grotesk · Inter · IBM Plex Mono (actuelle), B IBM Plex Sans · IBM Plex Mono, C Geist · Geist Mono, D Barlow Semi Condensed · Barlow, E Rubik. Le bouton « Aa » en bas à gauche les applique à tous les écrans, et la page `#fonts` les compare côte à côte. Chaque association a sa police arabe prévue pour la future version de droite à gauche.

Une fois le choix fait, on garde la règle `[data-font=…]` retenue dans `src/styles/app.css`, on retire les autres de `src/styles/fonts.ts`, et on supprime le sélecteur et la page de comparaison.

### Lancer la maquette

```bash
cd prototype
npm install
npm run dev
```

`npm run build` vérifie les types et produit le site statique dans `prototype/dist/`.

### Organisation du code

- `src/lib/data.ts` : voitures d'exemple et règles de calcul.
- `src/lib/i18n.ts` : textes anglais et français, formats (AED, km, dates, heure des Émirats).
- `src/lib/app.tsx` : langue, police à l'essai, voitures suivies, messages, navigation par adresse (`#sale`, `#lot-1042`, `#fonts`).
- `src/lib/fonts.ts` : les cinq associations de polices à comparer.
- `src/components/` : barre du haut, barre d'onglets mobile, panneaux, illustrations des voitures.
- `src/styles/app.css` : la direction « Terminal » (thème sombre), avec un jeu de variables par association de polices.
- `src/styles/fonts.ts` et `src/styles/fonts-ar.css` : chargement des polices (latin, et arabe pour la comparaison).

### Règles de calcul de la maquette

- Frais = frais de la maison de vente + réparations estimées + transfert de propriété + transport.
- Profit estimé = valeur de revente − prix probable − frais.
- Enchère max = le prix le plus haut qui laisse encore 10 % de marge après frais, arrondi à 500 AED.
- Confiance : élevée avec au moins 10 annonces comparables et 6 ventes passées, moyenne avec au moins 5 et 3, faible sinon.
- Score de 3 à 97, selon la marge au prix probable, ajusté par la confiance : 70 et plus = bonne affaire, 45 à 69 = correcte, moins de 45 = risquée.
- Dépôt pour enchérir : 5 000 AED sous 50 000 AED, 10 000 AED sous 150 000 AED, 20 000 AED au-delà.
