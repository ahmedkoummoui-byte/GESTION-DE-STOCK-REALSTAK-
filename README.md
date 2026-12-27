# Realstak°

Application web de gestion de stock Realstak°, avec interface JavaScript, API PHP/PDO et base MySQL/MariaDB.

## Architecture

```text
realestak/
├── index.html
├── app.js
├── styles.css
├── frontend/
│   ├── templates/
│   │   └── app.html
│   └── js/
│       ├── api-client.mjs
│       ├── config.mjs
│       ├── domain/
│       │   └── operations.mjs
│       └── ui/
│           ├── presentation.mjs
│           ├── template-renderer.mjs
│           └── views.mjs
├── api/
│   ├── api.php
│   ├── bootstrap.php
│   ├── db.php
│   └── src/
│       ├── Http/
│       ├── Repositories/
│       ├── Services/
│       └── Support/
├── database/
│   ├── realstak.sql
│   └── merise.md
├── assets/
│   └── icons.svg
└── tests/
    ├── frontend/
    └── php/
```

- `index.html` : structure initiale et chargement de scripts externes ; aucun JavaScript inline.
- `styles.css` : présentation de l’interface.
- `app.js` : état, événements, appels API et initialisation des visualisations.
- `frontend/templates/app.html` : modèles HTML statiques utilisés pour composer toutes les pages et modales.
- `frontend/js/config.mjs` : configuration du client, valeurs initiales et palettes.
- `frontend/js/api-client.mjs` : requêtes HTTP JSON, jeton CSRF et traitement des réponses.
- `frontend/js/domain/operations.mjs` : règles pures de validation des opérations de stock.
- `frontend/js/ui/presentation.mjs` : échappement HTML, formats d’affichage et privilèges des profils.
- `frontend/js/ui/template-renderer.mjs` : chargement des modèles et échappement automatique des valeurs texte.
- `frontend/js/ui/views.mjs` : logique de préparation des données d’affichage, séparée des modèles HTML.
- `api/api.php` : composition des modules API et gestion centralisée des erreurs.
- `api/bootstrap.php` : démarrage PHP, session sécurisée et en-têtes HTTP.
- `api/db.php` : connexion PDO construite depuis la configuration locale.
- `api/src/Http/` : dispatch des routes et gestion des erreurs HTTP.
- `api/src/Services/` : authentification, autorisation et règles applicatives.
- `api/src/Repositories/` : requêtes PDO et accès aux données.
- `api/src/Support/` : validation partagée, réponses JSON et formats communs.
- `api/config.example.php` : modèle de configuration sans secret ; `api/config.local.php` reste local et ignoré par Git.
- `database/` : schéma relationnel, déclencheurs SQL et documentation Merise.
- `assets/` : logo, sprite SVG des icônes et ressources d’interface.
- `tests/` : tests unitaires JavaScript et PHP sans dépendances tierces.

## Lancer l’application

L’application doit être servie par Apache et PHP ; ne pas ouvrir `index.html` directement avec `file://`.

1. Installer un environnement local tel que XAMPP ou WAMP, avec PHP 8+ et l’extension PDO MySQL activée.
2. Copier le dossier du projet dans le répertoire web, par exemple `C:\xampp\htdocs\realstak`.
3. Démarrer Apache et MySQL, puis importer `database/realstak.sql` dans phpMyAdmin.
4. Copier `api/config.example.php` en `api/config.local.php` et renseigner l’hôte, le port, la base, l’utilisateur et le mot de passe MySQL. Ce fichier local est ignoré par Git.
5. Ouvrir `http://localhost/realstak/`. La première page de connexion propose de créer l’unique premier compte responsable ; aucun mot de passe de démonstration n’est fourni.

Le compte MySQL configuré dans PHP doit pouvoir lire et modifier les tables du schéma, ainsi qu’exécuter les déclencheurs. N’utilisez pas les identifiants `root` sans mot de passe en dehors d’un environnement local isolé.

Pour une base existante, importer une seule fois `database/migrations/2026-12-stock-cancellations.sql` après sauvegarde. Le schéma `database/realstak.sql` contient déjà ces changements pour toute nouvelle installation.

## Vérifications

Depuis la racine du projet, exécuter les tests JavaScript avec `node --test tests/frontend/*.test.mjs` et les vérifications PHP avec `php tests/php/validation_test.php`. La syntaxe de l’API peut être vérifiée avec `php -l api/api.php`.

## Schéma MySQL — MPD

Le script `database/realstak.sql` crée la base `realstak_stock` et ses tables, clés, index, données de référence et déclencheurs. Il cible MySQL 8.0.16 ou plus récent (ou MariaDB 10.2.1 ou plus récent), avec InnoDB et `utf8mb4`.

La conception Merise complète — MCD, cardinalités, MLD et MPD — est décrite dans [`database/merise.md`](database/merise.md).

Dans phpMyAdmin, utiliser **Importer**, sélectionner `database/realstak.sql` et lancer l’import. Le script initialise les rôles fixes, les services, les catégories et les unités Pièce, Kilogramme et Litre. Il ne crée aucun compte ni mouvement de démonstration ; le premier responsable est configuré depuis l’écran d’initialisation et les mots de passe sont stockés sous forme hachée.

Les opérations et leurs lignes sont protégées contre la modification et la suppression. Les règles de rôle, d’unité, de service, de motif et de quantité sont aussi validées côté base ; les mises à jour de stock doivent être exécutées par l’API dans une transaction en définissant `@realstak_operation_tx` à `1` pendant cette transaction.

Le compte responsable peut créer des produits et des utilisateurs, enregistrer des entrées, consommations et ajustements, et consulter l’historique complet. Le profil utilisateur peut consulter le catalogue et enregistrer uniquement des consommations pour son service. Ces autorisations sont contrôlées côté API.

## Fonctionnalités présentes

- Tableau de bord avec indicateurs, niveaux par catégorie et alertes de seuil.
- Catalogue avec recherche, filtre et création de produits, catégories et unités personnalisées.
- Opérations multi-produits d’entrée, de consommation et d’ajustement avec numéro d’opération, date/heure serveur automatique, service, utilisateur, observation et quantités avant/après.
- Historique enrichi avec la date de création des produits et les observations. L’administratrice peut archiver un produit dont le stock est nul et retirer un service non affecté à un compte actif de la liste des services ; les opérations historiques restent conservées.
- Annulation d’une opération réservée à l’administratrice : un mouvement inverse est enregistré avec sa propre date/heure et l’opération d’origine est marquée comme annulée. Les traces restent immuables et visibles dans l’historique.
- Blocage des sorties dépassant le stock disponible.
- Export CSV de l’historique des mouvements.
- Connexion, déconnexion et affichage des privilèges de chaque profil.
- Typographie : Alfa Slab One pour les petits textes, BBH Bogle pour les formats intermédiaires et Playfair Display pour les grands titres.
- Logo Realstak° cliquable : ramène l’utilisateur au tableau de bord sans le déconnecter, ou à la page d’accueil depuis la connexion.
- Arrière-plan « Flow Fields » sur les écrans connectés : graine initiale 1407, mouvement du pointeur qui courbe les lignes, palettes de couleurs, inversion du sens, réglages interactifs et export PNG depuis « Flux visuel ».
- Identité Realstak° avec le logo 3D fourni, harmonisée sur la page d’entrée, la connexion et l’espace de travail.
- Page d’entrée avec description générale, accès à la connexion et section pleine largeur « Les 3 grands principes ». Son orbe WebGL Three.js couvre la section en arrière-plan, respire et se transforme au défilement entre les principes avec GSAP ScrollTrigger.

## Limites avant mise en production

Pour une mise en production, configurer HTTPS, des sauvegardes testées, des comptes MySQL à privilèges minimaux, et une politique de journalisation et de mises à jour PHP/MySQL. Valider le schéma et les déclencheurs sur la version précise de MySQL ou MariaDB déployée avant de saisir des données réelles.

Les animations chargent p5.js, Three.js et GSAP depuis cdnjs. Elles nécessitent une connexion internet et un navigateur compatible WebGL ; le reste de l’application reste utilisable si les bibliothèques visuelles ne sont pas disponibles. Dans « Découvrir l’expérience », faites défiler les trois principes pour synchroniser la forme et la couleur de l’orbe avec le contenu présenté.
