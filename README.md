# LOGABASE

LOGABASE est une plateforme backend indépendante inspirée des plateformes BaaS. Le projet construit progressivement son propre socle technique : API, gestion des projets, authentification, base de données et stockage.

## Modules

- **LOGABASE CORE** : configuration et orchestration des projets.
- **LOGABASE DATABASE** : PostgreSQL, tables, relations et migrations.
- **LOGABASE AUTH** : comptes, sessions et permissions.
- **LOGABASE STORAGE** : fichiers et médias.
- **LOGABASE API** : interface HTTP destinée aux applications clientes.
- **LOGABASE DASHBOARD** : console web d'administration.

## Démarrage local

Prérequis : Node.js 22 ou supérieur et PostgreSQL.

Installez les dépendances avec npm install, copiez .env.example vers .env, puis renseignez DATABASE_URL.

Démarrage : npm run dev

- API : http://localhost:3000
- Console : http://localhost:3000/dashboard

## API

Santé : GET /health et GET /health/ready.

Comptes et sessions : POST /auth/register, POST /auth/login, POST /auth/logout et GET /auth/me.

Projets (session requise) : GET /projects, POST /projects, GET /projects/:id, PATCH /projects/:id (owner/admin) et DELETE /projects/:id (owner uniquement).

Clés API : GET /projects/:id/keys, POST /projects/:id/keys (secret montré une seule fois), DELETE /projects/:id/keys/:keyId et GET /v1/project avec l'en-tête x-logabase-key. API publique de données : GET /v1/data/:table (scope database:read), POST /v1/data/:table (database:write), PATCH /v1/data/:table/:rowId et DELETE /v1/data/:table/:rowId.

Base de données par projet (session requise) : GET /projects/:id/database/tables liste les tables, POST /projects/:id/database/tables crée une table isolée, GET /projects/:id/database/tables/:table/rows liste les lignes avec pagination, POST sur la même route insère une ligne, PATCH /projects/:id/database/tables/:table/rows/:rowId modifie une ligne et DELETE sur cette route la supprime. Les types de colonnes sont limités à une liste autorisée, les identifiants SQL sont validés et les valeurs sont transmises par paramètres.

Stockage : GET /projects/:id/storage, POST /projects/:id/storage (multipart, 10 Mo maximum), GET /projects/:id/storage/:objectId et DELETE /projects/:id/storage/:objectId.

Les sessions sont des jetons aléatoires stockés sous forme de hash en base et transmis dans un cookie HttpOnly, SameSite Strict. En production, le cookie utilise Secure. Les routes de création de compte et de connexion sont limitées en fréquence. Les secrets des clés API ne sont jamais stockés en clair.

## Base de données

Appliquez dans l'ordre les migrations SQL 0001_initial_schema.sql, 0002_auth.sql et 0003_storage.sql dans database/migrations après avoir créé une base PostgreSQL.

Les migrations créent les projets, clés API, membres, journaux d'audit, comptes, sessions et métadonnées des fichiers. Les tables métier sont créées dans un schéma PostgreSQL dédié à chaque projet.

Les fichiers sont enregistrés localement dans .logabase-storage par défaut. Ce mode convient au développement et à une instance unique ; en production multi-instance, il faudra un volume persistant ou un adaptateur de stockage objet durable.

Ne commitez jamais .env, un mot de passe ou une clé réelle.

## Console web

La console web responsive est servie par l'API sur /dashboard. Elle comprend une connexion/inscription, une vue générale, la gestion des projets, l'exploration des tables et lignes, l'import et la gestion des fichiers, la création/révocation des clés API et les paramètres du compte. L'interface s'adapte aux écrans mobiles et de bureau. Les pages DATABASE, STORAGE et API utilisent les routes authentifiées du backend.

## Commandes

- npm run dev : démarre l'API en mode développement.
- npm run typecheck : vérifie les types TypeScript.
- npm test : exécute les tests automatisés.
- npm run build : compile le projet.

GitHub Actions exécute ces vérifications à chaque push sur main et lors des pull requests.

## Architecture actuelle

- apps/api/src/auth : cryptographie et sessions.
- apps/api/src/routes : routes API, AUTH, CORE, DATABASE, clés, stockage et dashboard.
- apps/api/test : tests automatisés.
- apps/dashboard/index.html : console web.
- database/migrations : migrations PostgreSQL.
- .github/workflows/ci.yml : validation continue.

## État du développement

Première version du socle API, AUTH, CORE, gestion de tables isolées, clés API, stockage local et console web multi-modules. La console permet de gérer les projets, consulter les tables et leurs lignes, importer/supprimer/télécharger des fichiers et générer/révoquer des clés API. Les endpoints de compte, session, gestion des projets, création/révocation de clés, téléversement de fichiers et opérations CRUD sur les lignes sont présents.

La vérification d'adresse, la récupération de compte, l'authentification multifacteur, les invitations, les opérations CRUD génériques sur les lignes, l'accès aux tables par clé API avec scopes database:read et database:write, le stockage objet durable, les politiques de sécurité par ligne et un dashboard complet restent à développer. PostgreSQL doit être configuré et les migrations appliquées avant utilisation.

## Principes

- Construire et maîtriser le code de LOGABASE.
- Ne jamais exposer les secrets dans le dépôt.
- Développer chaque module avec des tests et une documentation.
- Séparer les données et les permissions entre les projets.
- Ne pas déclarer une fonctionnalité opérationnelle avant de l'avoir testée.
