# LOGABASE

LOGABASE est une plateforme backend indépendante inspirée des plateformes BaaS. Le projet construit son propre socle technique : API, gestion des projets, authentification, base de données et stockage.

## Modules

- **LOGABASE CORE** : configuration et orchestration des projets.
- **LOGABASE DATABASE** : PostgreSQL, tables, relations et migrations.
- **LOGABASE AUTH** : comptes, sessions et permissions.
- **LOGABASE STORAGE** : fichiers et médias.
- **LOGABASE API** : interface HTTP destinée aux applications clientes.
- **LOGABASE DASHBOARD** : console web responsive d'administration.

## Accéder à la console

La console est servie par le backend sur la route `/dashboard`. Après déploiement, ouvrez `https://VOTRE-DOMAINE/dashboard`. La racine `/` est réservée à la future page de présentation publique.

La console contient l'inscription et la connexion, la vue générale, les projets, l'explorateur de tables et de lignes, le stockage, les clés API et les paramètres de compte. Elle est prévue pour les écrans de bureau et mobiles.

## Site web sur GitHub Pages

Le site public est dans `docs/` et est déployé par GitHub Actions avec `.github/workflows/pages-deploy.yml`.

1. Dans le dépôt GitHub, ouvrir **Settings → Pages**.
2. Dans **Build and deployment**, sélectionner **GitHub Actions** comme source.
3. Chaque push sur `main` déclenche ensuite la publication du site.

URL prévue : `https://thouars.github.io/Logabase/`.

**Limite importante :** GitHub Pages héberge uniquement des fichiers statiques. La console publiée est une interface de démonstration ; les projets créés dans cette version sont conservés dans le navigateur. Les comptes réels, PostgreSQL, les routes API et le stockage persistant ne peuvent pas être exécutés par GitHub Pages. Le code du backend Node.js et les migrations SQL restent versionnés dans ce dépôt, mais il faudra un environnement d'exécution pour les rendre accessibles en ligne. Aucun hébergeur externe n'est configuré dans ce projet.

## Développement local

Prérequis : Node.js 22+ et PostgreSQL.

```bash
npm install
cp .env.example .env
```

Renseignez `DATABASE_URL` dans `.env`, puis :

```bash
npm run dev
```

- API : http://localhost:3000
- Console : http://localhost:3000/dashboard
- Santé : http://localhost:3000/health
- Disponibilité base : http://localhost:3000/health/ready

## API

Santé : `GET /health` et `GET /health/ready`.

Comptes et sessions : `POST /auth/register`, `POST /auth/login`, `POST /auth/logout` et `GET /auth/me`.

Projets (session requise) : `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id` (owner/admin) et `DELETE /projects/:id` (owner uniquement).

Clés API : `GET /projects/:id/keys`, `POST /projects/:id/keys` (secret montré une seule fois), `DELETE /projects/:id/keys/:keyId` et `GET /v1/project` avec l'en-tête `x-logabase-key`. API publique de données : `GET /v1/data/:table` (scope `database:read`), `POST /v1/data/:table` (`database:write`), `PATCH /v1/data/:table/:rowId` et `DELETE /v1/data/:table/:rowId`.

Base de données par projet (session requise) : `GET /projects/:id/database/tables` liste les tables, `POST /projects/:id/database/tables` crée une table isolée, `GET /projects/:id/database/tables/:table/rows` liste les lignes avec pagination, `POST` sur la même route insère une ligne, `PATCH /projects/:id/database/tables/:table/rows/:rowId` modifie une ligne et `DELETE` sur cette route la supprime.

Stockage : `GET /projects/:id/storage`, `POST /projects/:id/storage` (multipart, 10 Mo maximum), `GET /projects/:id/storage/:objectId` et `DELETE /projects/:id/storage/:objectId`.

## Migrations

Les migrations sont dans `database/migrations`. Elles sont appliquées automatiquement au démarrage par `npm start` et dans l'image Docker. Pour les appliquer manuellement après compilation : `npm run build && npm run db:migrate`.

## Sécurité et limites

Les sessions sont des jetons aléatoires stockés sous forme de hash en base et transmis dans un cookie HttpOnly, SameSite Strict. En production, le cookie utilise Secure. Les routes de création de compte et de connexion sont limitées en fréquence. Les secrets des clés API ne sont jamais stockés en clair.

Ne commitez jamais `.env`, un mot de passe ou une clé réelle. PostgreSQL est isolé par projet pour les tables métier. Les politiques d'accès avancées au niveau de chaque ligne, la vérification d'adresse e-mail, la récupération de compte, le MFA, les invitations et un stockage objet durable restent à développer.

## Validation

GitHub Actions exécute la vérification TypeScript, les tests automatisés et la compilation à chaque push sur `main` et lors des pull requests.
