# Modélisation Merise — Realstak°

Ce document présente la conception des données selon l’ordre Merise :
**MCD → MLD → MPD**. Le modèle correspond au schéma SQL de
[`realstak.sql`](./realstak.sql).

## 1. MCD — Modèle conceptuel des données

Le MCD décrit les informations métier et leurs relations sans dépendre de
MySQL, de PHP ou d’un autre système technique.

### Entités

- **RÔLE** : profil et niveau d’autorisation.
- **SERVICE** : équipe à laquelle un utilisateur ou une opération peut être
  rattaché.
- **UTILISATEUR** : personne qui se connecte et réalise les opérations.
- **CATÉGORIE** : famille d’un produit.
- **UNITÉ** : unité de mesure, avec indication d’autorisation des décimales.
- **PRODUIT** : référence suivie dans le stock, avec son seuil minimum.
- **OPÉRATION** : entrée, consommation ou ajustement, daté et attribué à un
  utilisateur.
- **LIGNE D’OPÉRATION** : produit concerné, quantité du mouvement et état du
  stock avant et après celui-ci.

### Associations et cardinalités

| Association | Cardinalités métier |
|---|---|
| Un rôle est attribué aux utilisateurs | Un utilisateur a exactement un rôle ; un rôle peut être attribué à zéro ou plusieurs utilisateurs. |
| Un service est affecté aux utilisateurs | Un utilisateur est associé à zéro ou un service ; un service peut regrouper plusieurs utilisateurs. Le service est obligatoire pour le profil Utilisateur et facultatif pour le Responsable. |
| Un responsable crée une unité personnalisée | Une unité peut ne pas avoir de créateur (unité initiale) ou avoir un responsable créateur ; un responsable peut créer plusieurs unités. |
| Une catégorie classe les produits | Un produit appartient à exactement une catégorie ; une catégorie peut contenir zéro ou plusieurs produits. |
| Une unité mesure les produits | Un produit utilise exactement une unité ; une unité peut être utilisée par zéro ou plusieurs produits. |
| Un utilisateur rédige les opérations | Une opération a exactement un auteur ; un utilisateur peut rédiger zéro ou plusieurs opérations. |
| Un service concerne une opération | Une opération concerne zéro ou un service pour le Responsable, exactement un service pour un Utilisateur ; un service peut concerner plusieurs opérations. |
| Une opération contient des lignes | Une opération validée contient une ou plusieurs lignes ; chaque ligne appartient à exactement une opération. |
| Une ligne concerne un produit | Chaque ligne concerne exactement un produit ; un produit peut apparaître dans zéro ou plusieurs lignes. Un produit ne peut apparaître qu’une seule fois dans la même opération. |

```mermaid
erDiagram
    ROLES ||--o{ UTILISATEURS : attribue
    SERVICES o|--o{ UTILISATEURS : affecte
    UTILISATEURS o|--o{ UNITES : cree
    CATEGORIES ||--o{ PRODUITS : classe
    UNITES ||--o{ PRODUITS : mesure
    UTILISATEURS ||--o{ OPERATIONS : redige
    SERVICES o|--o{ OPERATIONS : concerne
    OPERATIONS ||--|{ LIGNES_OPERATION : contient
    PRODUITS ||--o{ LIGNES_OPERATION : concerne
```

La relation plusieurs-à-plusieurs entre **OPÉRATION** et **PRODUIT** est
résolue par **LIGNE D’OPÉRATION**. Les restrictions propres au rôle
(service obligatoire, opérations autorisées) complètent les cardinalités.

Le retrait d’un service le masque des listes actives sans supprimer la ligne
ni son lien avec les opérations historiques. Un service affecté à un compte
actif ne peut pas être retiré.

## 2. MLD — Modèle logique des données

Le MLD transforme le MCD en relations. `PK` désigne une clé primaire,
`FK` une clé étrangère et `UQ` une valeur unique.

```text
ROLES(
  PK id_role,
  UQ code
)

SERVICES(
  PK id_service,
  UQ nom,
  actif
)

UTILISATEURS(
  PK id_utilisateur,
  FK id_role -> ROLES.id_role,
  FK id_service -> SERVICES.id_service [nullable],
  UQ email,
  nom,
  mot_de_passe_hash,
  actif,
  cree_le,
  modifie_le
)

CATEGORIES(
  PK id_categorie,
  UQ nom,
  actif
)

UNITES(
  PK id_unite,
  UQ nom,
  autorise_decimales,
  actif,
  FK cree_par -> UTILISATEURS.id_utilisateur [nullable],
  cree_le
)

PRODUITS(
  PK id_produit,
  UQ reference,
  FK id_categorie -> CATEGORIES.id_categorie,
  FK id_unite -> UNITES.id_unite,
  nom,
  stock_actuel,
  stock_minimum,
  emplacement [nullable],
  actif,
  cree_le,
  modifie_le
)

OPERATIONS(
  PK id_operation,
  UQ numero_operation,
  type_operation,
  date_heure_operation,
  FK id_auteur -> UTILISATEURS.id_utilisateur,
  FK id_service -> SERVICES.id_service [nullable],
  motif [nullable],
  annulee_le [nullable],
  FK annulee_par -> UTILISATEURS.id_utilisateur [nullable],
  UQ operation_annulation_id [nullable],
  cree_le
)

LIGNES_OPERATION(
  PK/FK id_operation -> OPERATIONS.id_operation,
  PK numero_ligne,
  FK id_produit -> PRODUITS.id_produit,
  quantite_mouvement,
  stock_avant,
  stock_apres,
  UQ (id_operation, id_produit)
)
```

La clé primaire de `LIGNES_OPERATION` est composée de
`(id_operation, numero_ligne)`. La contrainte unique
`(id_operation, id_produit)` empêche de répéter un produit dans une opération.

## 3. MPD — Modèle physique des données

Le MPD précise l’implémentation pour MySQL/MariaDB : types, index, contraintes
et déclencheurs. Il est implémenté dans [`realstak.sql`](./realstak.sql).

- Tables InnoDB et encodage `utf8mb4`.
- Identifiants numériques `AUTO_INCREMENT`, avec clés étrangères protégées
  contre les suppressions accidentelles.
- Références, e-mails, noms de rôle, services, catégories et unités soumis aux
  contraintes d’unicité définies dans le SQL.
- Stocks et quantités enregistrés en `DECIMAL(12,3)` ; les unités déterminent
  si les décimales sont permises.
- Types d’opération limités à `ENTREE`, `CONSOMMATION` et `AJUSTEMENT`.
- Opérations horodatées en `DATETIME(3)`. Les mots de passe sont stockés sous
  forme de hash dans `VARCHAR(255)`.
- Une annulation conserve l’opération d’origine, enregistre son responsable et
  la date, puis ajoute un ajustement inverse lié à l’original.
- Vérifications SQL : stock non négatif, calcul cohérent
  `stock_apres = stock_avant + quantite_mouvement`, règles de rôle et de
  service, motif obligatoire pour un ajustement négatif.
- Déclencheur : l’insertion d’une ligne met à jour le stock du produit.
  L’opération et toutes ses lignes sont exécutées par l’API dans une
  transaction.
- Déclencheurs d’immutabilité : une opération ou une ligne d’historique
  enregistrée ne peut pas être modifiée ni supprimée ; seule la marque
  d’annulation contrôlée par l’API peut être ajoutée à une opération.

Les rôles, services, catégories et unités de base sont initialisés par le
script SQL. Aucun compte utilisateur ni mouvement fictif n’est créé.
