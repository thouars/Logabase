# LOGABASE

LOGABASE est une plateforme backend indépendante inspirée des plateformes BaaS. Le projet construit progressivement son propre socle technique : API, gestion des projets, authentification, base de données et stockage.

## Modules

- **LOGABASE CORE** : configuration et orchestration des projets.
- **LOGABASE DATABASE** : PostgreSQL, tables, relations et migrations.
- **LOGABASE AUTH** : comptes, sessions et permissions.
- **LOGABASE STORAGE** : fichiers et médias.
- **LOGABASE API** : interface HTTP destinée aux applications clientes.
- **LOGABASE DASHBOARD** : administration et supervision.

## Démarrage local

Prérequis : Node.js 22 ou supérieur et PostgreSQL.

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

Santé :
- `GET /health` : vérifie que le processus API répond.
- `GET /health/ready` : vérifie que PostgreSQL est configuré et joignable.

Comptes et sessions :
- `POST /auth/register` : crée un compte (mot de passe de 12 à 128 caractères).
- `POST /auth/login` : ouvre une session.
- `POST /auth/logout` : révoque la session courante.
- `GET /auth/me` : retourne l'utilisateur de la session courante.

Projets (session requise) :
- `GET /projects` : liste les projets accessibles à l'utilisateur.
- `POST /projects` : crée un projet et attribue le rôle owner au créateur.
- `GET /projects/:id` : affiche un projet auquel l'utilisateur appartient.
- `PATCH /projects/:id` : modifie le nom ou le slug (owner/admin).
- `DELETE /projects/:id` : supprime un projet (owner uniquement).

Clés API :
- `GET /projects/:id/keys` : liste les clés (owner/admin).
- `POST /projects/:id/keys` : crée une clé avec des scopes limités. Le secret complet n'est retourné qu'une seule fois.
- `DELETE /projects/:id/keys/:keyId` : révoque une clé.
- `GET /v1/project` : vérifie une clé transmise dans l'en-tête `x-logabase-key` et retourne les informations du projet.

Stockage :
- `GET /projects/:id/storage` : liste les fichiers du projet.
- `POST /projects/:id/storage` : téléverse un fichier (multipart, 10 Mo maximum).
- `GET /projects/:id/storage/:objectId` : télécharge un fichier.
- `DELETE /projects/:id/storage/:objectId` : supprime un fichier.

Les sessions sont des jetons aléatoires stockés sous forme de hash en base et transmis dans un cookie HttpOnly, SameSite Strict. En production, le cookie utilise Secure. Les routes de création de compte et de connexion sont limitées en fréquence. Les secrets des clés API ne sont jamais stockés en clair.

## Base de données

Appliquez les migrations dans l'ordre après avoir créé une base PostgreSQL :

```bash
psql "$DATABASE_URL" -f database/migrations/0001_initial_schema.sql
psql "$DATABASE_URL" -f database/migrations/0002_auth.sql
psql "$DATABASE_URL" -f database/migrations/0003_storage.sql
```

La migration initiale crée les projets, clés API, membres, journaux d'audit et versions de schéma. Les migrations suivantes ajoutent les comptes, sessions et métadonnées des fichiers.

Les fichiers sont enregistrés localement dans `.logabase-storage` par défaut. Ce mode convient au développement et à une instance unique ; en production multi-instance, il faudra un volume persistant ou un adaptateur de stockage objet durable.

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
        api-keys.ts
        auth.ts
        health.ts
        projects.ts
        ready.ts
        storage.ts
    test/
      auth-crypto.test.ts
      health.test.ts
database/
  migrations/
    0001_initial_schema.sql
    0002_auth.sql
    0003_storage.sql
.github/
  workflows/
    ci.yml
.env.example
```

## État du développement

**Socle API, AUTH, gestion des projets, clés API et stockage local initial.** Les endpoints de compte, session, gestion des projets, création/révocation de clés et téléversement de fichiers sont présents. Les contrôles d'accès aux projets reposent sur les appartenances et les rôles.

La vérification d'adresse, la récupération de compte, l'authentification multifacteur, les invitations, une API de données générique, le stockage objet durable et le dashboard restent à développer. La base PostgreSQL doit être configurée et les migrations appliquées avant utilisation.

## Principes

- Construire et maîtriser le code de LOGABASE.
- Ne jamais exposer les secrets dans le dépôt.
- Développer chaque module avec des tests et une documentation.
- Séparer les données et les permissions entre les projets.
- Ne pas déclarer une fonctionnalité opérationnelle avant de l'avoir testée.
