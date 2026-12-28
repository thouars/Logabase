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

## API

- `GET /health` : vérifie que le processus API répond.
- `GET /health/ready` : vérifie que PostgreSQL est configuré et joignable.
- `POST /auth/register` : crée un compte avec une adresse e-mail et un mot de passe de 12 à 128 caractères.
- `POST /auth/login` : ouvre une session.
- `POST /auth/logout` : révoque la session courante.
- `GET /auth/me` : retourne l'utilisateur de la session courante.

Les sessions sont des jetons aléatoires stockés sous forme de hash en base et transmis dans un cookie HttpOnly, SameSite Strict. En production, le cookie utilise Secure. Les routes de création de compte et de connexion sont limitées en fréquence.

## Base de données

Appliquez les migrations dans l'ordre après avoir créé une base PostgreSQL :

```bash
psql "$DATABASE_URL" -f database/migrations/0001_initial_schema.sql
psql "$DATABASE_URL" -f database/migrations/0002_auth.sql
```

La migration initiale crée les projets, clés API, membres, journaux d'audit et versions de schéma. La migration AUTH ajoute les comptes et sessions.

Ne commitez jamais le fichier `.env`, un mot de passe ou une clé réelle. Utilisez des secrets distincts pour chaque environnement.

## Commandes

- `npm run dev` : démarre l'API en mode développement.
- `npm run typecheck` : vérifie les types TypeScript.
- `npm test` : exécute les tests automatisés.
- `npm run build` : compile le projet.

GitHub Actions exécute ces vérifications à chaque push sur `main` et lors des pull requests.

## Architecture actuelle

```
apps/
  api/
    src/
      app.ts
      auth/
        crypto.ts
        session.ts
      database.ts
      server.ts
      routes/
        auth.ts
        health.ts
        ready.ts
    test/
      auth-crypto.test.ts
      health.test.ts
database/
  migrations/
    0001_initial_schema.sql
    0002_auth.sql
.github/
  workflows/
    ci.yml
.env.example
```

## État du développement

**Socle API et première version AUTH en cours de validation.** Le serveur HTTP, le pool PostgreSQL, les contrôles de disponibilité, les migrations de contrôle, les routes de compte et de session, ainsi que des tests de cryptographie sont présents.

L'authentification par e-mail n'inclut pas encore la vérification d'adresse, la récupération de compte, l'authentification multifacteur ni les outils d'administration. Les endpoints de gestion de projets, les clés API utilisables, le stockage de fichiers et le dashboard restent à développer. La migration SQL doit être appliquée à une instance PostgreSQL avant de pouvoir utiliser AUTH.

## Principes

- Construire et maîtriser le code de LOGABASE.
- Ne jamais exposer les secrets dans le dépôt.
- Développer chaque module avec des tests et une documentation.
- Séparer les données et les permissions entre les projets.
- Ne pas déclarer une fonctionnalité opérationnelle avant de l'avoir testée.
