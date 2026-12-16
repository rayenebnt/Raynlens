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

Les écrans 1 (accueil), 2 (calendrier des ventes), 5 (visiteur sans formule payante) et 6 (tarifs) viendront à l'étape suivante.

### Propositions de mise en page des écrans 3 et 4

Une bande en haut de la maquette (hors produit) passe d'une proposition à l'autre. Le choix est gardé dans l'adresse et dans le navigateur.

| Proposition | Écran 3 · liste | Écran 4 · analyse |
| --- | --- | --- |
| A | Tableau : une ligne par voiture (`#sale-a`) | Équilibrée : photos à gauche, verdict à droite (`#lot-1042-a`) |
| B | Vignettes : photo, trois chiffres clés, marge restante avant le max (`#sale-b`) | Décision : la réponse d'abord, d'où vient le profit, les preuves en graphiques (`#lot-1042-b`) |
| C | Sélection : meilleures affaires, ce qui ferme dans l'heure, puis le reste par verdict (`#sale-c`) | Simulateur : choisir un prix d'achat et voir profit, marge et verdict (`#lot-1042-c`) |
| D | Carte des affaires : toute la vente sur un graphique, avec le même contenu en tableau (`#sale-d`) | Rapport : sections lues de haut en bas, graphiques des annonces et des ventes passées (`#lot-1042-d`) |

Sans lettre (`#sale`, `#lot-1042`), la maquette affiche la dernière proposition choisie.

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
- `src/lib/i18n.ts` : textes anglais et français, formats (AED, km, dates, heure des Émirats).
- `src/lib/app.tsx` : langue, voitures suivies, messages, proposition affichée, navigation par adresse (`#sale`, `#lot-1042`, `#sale-b`, `#lot-1042-c`).
- `src/components/` : barre du haut, barre d'onglets mobile, panneaux, illustrations des voitures.
- `src/components/Proposals.tsx` : la bande qui change de proposition ; `src/components/charts.tsx` : outils communs aux graphiques.
- `src/screens/list/` : propositions B, C et D de la liste (`ListCards`, `ListPicks`, `ListMap`) et ce qu'elles partagent (`model.tsx`).
- `src/screens/car/` : propositions B, C et D de l'analyse (`CarDecision`, `CarSim`, `CarReport`) et les éléments communs (`parts.tsx`).
- `src/styles/app.css` : la direction « Terminal » (thème sombre), en Rubik ; `src/styles/proposals.css` : la mise en forme des propositions.
- `src/styles/fonts.ts` et `src/styles/fonts-ar.css` : chargement de Rubik (lettres latines, et arabes pour plus tard).

### Règles de calcul de la maquette

- Frais = frais de la maison de vente + réparations estimées + transfert de propriété + transport.
- Profit estimé = valeur de revente − prix probable − frais.
- Enchère max = le prix le plus haut, par paliers de 500 AED, qui laisse encore 10 % de marge après frais. Les frais de la maison de vente (environ 3 %) sont recalculés à ce prix.
- Seuil de rentabilité = le prix le plus haut, par paliers de 500 AED, qui ne fait pas perdre d'argent.
- Confiance : élevée avec au moins 10 annonces comparables et 6 ventes passées, moyenne avec au moins 5 et 3, faible sinon.
- Score de 3 à 97, selon la marge au prix probable, ajusté par la confiance : 70 et plus = bonne affaire, 45 à 69 = correcte, moins de 45 = risquée.
- Dépôt pour enchérir : 5 000 AED sous 50 000 AED, 10 000 AED sous 150 000 AED, 20 000 AED au-delà.
