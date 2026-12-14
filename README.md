# L’Atelier de Poche

Planificateur d’achats d’équipement : transformer un besoin global en postes, puis en listes de courses arbitrées, chiffrées au coût livré et suivies jusqu’à l’achat.

Projet de démonstration : équiper une maison pour monter une cuisine IKEA et des dressings (budget 1 700 €).

## L’entonnoir

| Niveau | Écran | Ce qu’on y fait |
|---|---|---|
| 1. Besoin | `/p/:id/besoin` | description, objectifs, budget, contraintes, marques, niveau de qualité, déjà possédé, échéance, pays de livraison |
| 2. Postes | `/p/:id/postes` | créer, modifier, réordonner, fusionner, supprimer (avec déplacement des besoins), dépendances ; assistant IA facultatif |
| 2→3. Poste | `/p/:id/postes/:pkg` | besoins par rôle, alternatives comparées, recommandation justifiée, partage d’un besoin entre postes |
| 3. Produit | `/p/:id/produits/:prod` | offres (prix TTC vs coût livré, pays, retour, garantie), caractéristiques, notes, achat |
| 3. Courses | `/p/:id/courses` | à acheter (par poste ou par vendeur), à trouver, achetés, déjà possédés |

Le budget (initial, enveloppes, retenu, dépensé, reste) reste visible en haut de chaque écran du projet.

## Démarrer

```bash
npm install
npm run dev     # API sur :8788, interface sur http://localhost:5174
npm test        # règles métier (coûts, mutualisation, statuts, fusion, alertes)
```

L’assistant de découpage est facultatif : il utilise `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` de `apps/server/.env`. Sans clé, tout le reste fonctionne.
Données : `apps/server/data/db.json` (supprime-le pour retrouver le projet de démonstration).

## Règles métier (calculées côté serveur)

- **Coût livré** = prix × quantité + livraison + frais. Le prix du produit et le coût livré sont toujours affichés séparément.
- **Offre étrangère** : comptée seulement si la livraison vers le pays de l’utilisateur est vérifiée ; sinon signalée, jamais retenue comme meilleure offre.
- **Coût retenu d’un produit** : montant payé › meilleure offre accessible › prix cible × quantité › inconnu ; 0 si déjà possédé.
- **Un seul produit retenu par besoin** ; retenir une alternative renvoie l’autre en lice ; un produit acheté ou possédé bloque le changement.
- **Besoin partagé** entre postes : compté une fois, sur son poste principal.
- **Recommandation** : note pondérée (poids selon le niveau de qualité) combinée au rapport qualité/prix, avec les raisons (écart de prix, critères supérieurs, compatibilité batteries, marque préférée).
- **Cohérence** : budget ou enveloppes dépassés, poste prioritaire sous-équipé, plusieurs plateformes de batteries, chargeurs en double, outil sans fil sans batterie, réemploi de batteries possible, accessoire requis manquant ou orphelin, doublons (référence ou catégorie), offre étrangère à vérifier, produit retenu sans offre, échéance proche.
- **État d’un poste** (à définir, en recherche, arbitré, équipé) et **prochaine étape** déduits des données, jamais saisis.

## Enquêtes prix et occasions

Une enquête est rattachée à un produit (`/p/:id/produits/:prod/enquete`) : façons d'acheter chiffrées au coût livré, classement des offres réelles, pièges, pistes, méthode et sources, puis la **décision** finale (ce qui a été acheté, combien, économie réalisée).

Occasions Leboncoin : la page appelle l'extension Chrome de La Bonne Pioche (`~/Perso/affaires/extension`, id `figojglbgmoolbifomkgeomeaonmffjb`) qui lit chaque annonce dans un onglet du navigateur de l'utilisateur ; le serveur ne va jamais sur Leboncoin. GPT extrait la composition (modèle, batteries, chargeur, coffrets, autres outils), l'utilisateur peut ajouter une **précision** (photo, réponse du vendeur) prise pour vraie, et le serveur compare chaque annonce :

1. au **même lot neuf** (kit identique ou mêmes pièces à la carte, d'après le catalogue de prix neufs de l'enquête) ;
2. au **package voulu** (annonce + pièces manquantes rachetées neuves) face au package neuf le moins cher.

Le verdict retient la moins bonne des deux comparaisons (une occasion n'a pas de garantie).

## Architecture

```
packages/shared   contrat d’API : types partagés (aucune logique)
apps/server       Hono + Zod
  domain/         commands (mutations et invariants), view (assemblage), pricing, scoring, insights, tests
  routes/         REST : chaque mutation renvoie la vue complète recalculée
  storage/        tables plates normalisées (projects, packages, needs, products, offers, purchases, dependencies) dans un JsonStore
  agents/         assistant de découpage (port LLM OpenAI / Anthropic repris de Garage de Poche)
apps/web          React + Vite + React Router + TanStack Query
  components/     coquille projet (entonnoir, budget, fil d’Ariane), UI de base
  features/       un dossier par niveau : requirement, packages, needs, products, shopping, overview
```

Modèle : `Project` (avec `Requirement`) → `EquipmentPackage` → `Need` (ligne de courses, `packageIds` pour la mutualisation, `parentNeedId` pour les accessoires) → `Product` (alternatives, statut) → `MerchantOffer` ; `Purchase` par produit ; `Dependency` entre postes. Budget, ressources partagées et recommandations sont des vues calculées.

Pour la suite : le `Store` peut être remplacé par PostgreSQL (tables déjà plates avec `projectId`) ; les offres ont `url` et `checkedAt` pour brancher plus tard une recherche ou un suivi de prix.

Les vendeurs, prix et offres de la démonstration sont fictifs ; les références non confirmées sont laissées vides.
