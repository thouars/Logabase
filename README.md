# LOGABASE

LOGABASE est un projet de plateforme backend indépendante inspirée des services BaaS. Le dépôt contient le code source d'une API, la gestion de projets, l'authentification, une couche PostgreSQL, le stockage et une console web.

## Modules

- **LOGABASE CORE** : configuration et orchestration des projets.
- **LOGABASE DATABASE** : PostgreSQL, tables et migrations.
- **LOGABASE AUTH** : comptes, sessions et permissions.
- **LOGABASE STORAGE** : fichiers et médias.
- **LOGABASE API** : interface HTTP pour les applications clientes.
- **LOGABASE DASHBOARD** : console d'administration.

## Console et site public

- Site de démonstration GitHub Pages : https://thouars.github.io/Logabase/
- Dépôt source : https://github.com/thouars/Logabase
- Console servie par le backend lorsqu'il est lancé : `http://localhost:3000/dashboard`.

Le site GitHub Pages est une interface statique de démonstration. Les projets et tables créés depuis cette page sont conservés dans le navigateur. Les comptes, les API, PostgreSQL et le stockage ne sont pas connectés à cette démonstration.

## Déploiement GitHub Pages

Le contenu public se trouve dans `docs/`. Le workflow `.github/workflows/pages-deploy.yml` publie ce dossier à chaque push sur `main`.

Dans **Settings → Pages → Build and deployment**, la source doit être réglée sur **GitHub Actions**.

## Démarrage local du backend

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
- Disponibilité PostgreSQL : http://localhost:3000/health/ready

Les migrations sont exécutées au démarrage via `npm start`. Pour les appliquer manuellement après compilation : `npm run build && npm run db:migrate`.

## API disponible dans le code source

- Santé : `GET /health`, `GET /health/ready`.
- Comptes : `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.
- Projets : `GET/POST /projects`, `GET/PATCH/DELETE /projects/:id`.
- Clés API : `GET/POST /projects/:id/keys`, `DELETE /projects/:id/keys/:keyId`.
- API publique : `GET /v1/project`, `GET/POST /v1/data/:table`.
- Tables : `GET/POST /projects/:id/database/tables`.
- Lignes : `GET/POST /projects/:id/database/tables/:table/rows`, `PATCH/DELETE /projects/:id/database/tables/:table/rows/:rowId`.
- Stockage : `GET/POST /projects/:id/storage`, `GET/DELETE /projects/:id/storage/:objectId`.

Les routes protégées nécessitent une session. L'API publique utilise l'en-tête `x-logabase-key` et les permissions associées à la clé. Le détail est dans [le guide développeur](DEVELOPPEUR.md).

## Sécurité

Les sessions sont des jetons aléatoires stockés sous forme de hash et transmis dans un cookie HttpOnly avec SameSite Strict. Les secrets des clés API ne sont pas stockés en clair. Les routes de création de compte et de connexion sont limitées en fréquence.

Ne commitez jamais `.env`, un mot de passe ou une clé réelle. Les politiques RLS avancées, la vérification d'adresse e-mail, la récupération de compte, le MFA, les invitations et un stockage objet durable restent à développer.

## Limites d'hébergement

GitHub Pages héberge uniquement des fichiers statiques. GitHub Actions automatise les tests et la publication, mais ne fournit pas un serveur Node.js permanent ni une base PostgreSQL. Le backend présent dans ce dépôt est du code source et n'est pas exposé publiquement par GitHub Pages. Aucun hébergeur externe n'est configuré : le site reste exclusivement sur GitHub comme demandé.

## Validation

GitHub Actions exécute :

```bash
npm run typecheck
npm test
npm run build
```
