# LOGABASE

LOGABASE est une plateforme backend indépendante inspirée des plateformes BaaS. Le projet construit progressivement son propre socle technique : API, gestion des projets, authentification, base de données et stockage.

## Modules prévus

- **LOGABASE CORE** : configuration et orchestration des projets.
- **LOGABASE DATABASE** : PostgreSQL, tables, relations et migrations.
- **LOGABASE AUTH** : comptes, sessions et permissions.
- **LOGABASE STORAGE** : fichiers et médias.
- **LOGABASE API** : interface HTTP destinée aux applications clientes.
- **LOGABASE DASHBOARD** : administration et supervision.

## Démarrage local

Prérequis : Node.js 20 ou supérieur et PostgreSQL.

```bash
npm install
cp .env.example .env
```

Renseignez `DATABASE_URL` dans le fichier `.env`, puis démarrez l'API :

```bash
npm run dev
```

L'API écoute par défaut sur le port 3000.

## Vérification de l'API

- `GET /health` : vérifie que le processus API répond.
- `GET /health/ready` : vérifie que PostgreSQL est configuré et joignable. Retourne HTTP 503 si la base est absente ou indisponible.

## Base de données

La première migration crée les tables de contrôle suivantes :

- `projects` : projets LOGABASE.
- `project_api_keys` : clés API dont seul le hash du secret est stocké.
- `project_members` : membres et rôles par projet.
- `audit_logs` : journal d'audit.
- `logabase_schema_migrations` : versions de schéma appliquées.

Après avoir créé une base PostgreSQL, appliquez la migration initiale :

```bash
psql "$DATABASE_URL" -f database/migrations/0001_initial_schema.sql
```

Ne commitez jamais le fichier `.env`, un mot de passe ou une clé réelle. Utilisez des secrets distincts pour chaque environnement.

## Architecture actuelle

```
apps/
  api/
    src/
      app.ts
      database.ts
      server.ts
      routes/
        health.ts
        ready.ts
    test/
      health.test.ts
database/
  migrations/
    0001_initial_schema.sql
.github/
  workflows/
    ci.yml
.env.example
```

## Commandes

- `npm run dev` : démarre l'API en mode développement.
- `npm run typecheck` : vérifie les types TypeScript.
- `npm test` : exécute les tests de l'API.
- `npm run build` : compile le projet.

Une pipeline GitHub Actions exécute ces vérifications à chaque push sur `main` et lors des pull requests.

## État du développement

**Phase 1 — socle technique en cours.** Le serveur HTTP, le pool PostgreSQL, les contrôles de disponibilité, le premier schéma de gestion et un test de santé sont présents dans le dépôt.

L'authentification, les endpoints de gestion de projets, les clés API utilisables, le stockage de fichiers et le dashboard ne sont pas encore implémentés. La migration SQL doit être appliquée à une instance PostgreSQL avant que le contrôle de disponibilité puisse répondre positivement.

## Principes

- Construire et maîtriser le code de LOGABASE.
- Ne jamais exposer les secrets dans le dépôt.
- Développer chaque module avec des tests et une documentation.
- Séparer les données et les permissions entre les projets.
- Ne pas déclarer une fonctionnalité opérationnelle avant de l'avoir testée.
