# LOGABASE — Guide développeur

Ce document décrit l'architecture du dépôt et les contrats HTTP actuellement prévus par le backend.

## Architecture

- `apps/api/src` : serveur Fastify, routes HTTP, sessions, clés API et accès PostgreSQL.
- `apps/api/test` : tests automatisés.
- `database/migrations` : migrations SQL versionnées.
- `apps/dashboard` : console servie par le backend sur `/dashboard`.
- `docs` : site statique publié avec GitHub Pages.

Le site GitHub Pages est une vitrine et une démonstration côté navigateur. Il ne lance pas le serveur Node.js. Les données créées dans la démonstration restent locales au navigateur et ne sont pas partagées entre utilisateurs.

## Démarrage local du backend

Prérequis : Node.js 22 ou supérieur et une instance PostgreSQL accessible.

1. Installer les dépendances : `npm install`.
2. Copier `.env.example` vers `.env`.
3. Renseigner une URL PostgreSQL dans `DATABASE_URL`.
4. Lancer `npm run dev`.

Adresses locales par défaut :
- Console : `http://localhost:3000/dashboard`
- API : `http://localhost:3000`
- Santé du serveur : `GET /health`
- Disponibilité de la base : `GET /health/ready`

Ne publiez jamais le fichier `.env` et n'insérez aucun secret réel dans le dépôt.

## Référence API

Les routes ci-dessous sont celles déclarées dans le projet. Les routes de compte utilisent une session HTTP :

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/health` | Santé du processus |
| GET | `/health/ready` | Vérification de disponibilité de PostgreSQL |
| POST | `/auth/register` | Créer un compte |
| POST | `/auth/login` | Ouvrir une session |
| POST | `/auth/logout` | Fermer la session |
| GET | `/auth/me` | Lire le compte connecté |
| GET | `/projects` | Lister les projets accessibles |
| POST | `/projects` | Créer un projet |
| GET | `/projects/:id` | Lire un projet |
| PATCH | `/projects/:id` | Modifier un projet (owner/admin) |
| DELETE | `/projects/:id` | Supprimer un projet (owner) |
| GET | `/projects/:id/keys` | Lister les clés API |
| POST | `/projects/:id/keys` | Créer une clé API |
| DELETE | `/projects/:id/keys/:keyId` | Révoquer une clé |
| GET | `/v1/project` | Vérifier une clé API |
| GET | `/v1/data/:table` | Lire des données (scope `database:read`) |
| POST | `/v1/data/:table` | Insérer des données (scope `database:write`) |
| GET | `/projects/:id/database/tables` | Lister les tables |
| POST | `/projects/:id/database/tables` | Créer une table |
| GET | `/projects/:id/database/tables/:table/rows` | Lire des lignes avec pagination |
| POST | `/projects/:id/database/tables/:table/rows` | Insérer une ligne |
| PATCH | `/projects/:id/database/tables/:table/rows/:rowId` | Modifier une ligne |
| DELETE | `/projects/:id/database/tables/:table/rows/:rowId` | Supprimer une ligne |
| GET | `/projects/:id/storage` | Lister les fichiers |
| POST | `/projects/:id/storage` | Envoyer un fichier (10 Mo maximum) |
| GET | `/projects/:id/storage/:objectId` | Télécharger un fichier |
| DELETE | `/projects/:id/storage/:objectId` | Supprimer un fichier |

Pour les endpoints de données publiques, transmettre la clé dans l'en-tête `x-logabase-key`. Les clés ne doivent jamais être placées dans le code public du navigateur.

## Vérifications avant contribution

Exécuter localement :

```bash
npm run typecheck
npm test
npm run build
```

La CI GitHub exécute ces trois contrôles à chaque push sur `main` et sur les pull requests.

## Limites connues

GitHub Pages ne fournit pas de processus Node.js permanent, de PostgreSQL ni de stockage objet persistant. Le backend présent dans ce dépôt est du code source : il doit être lancé dans un environnement d'exécution compatible pour que les routes API soient accessibles. Le stockage local du backend n'est pas un stockage objet de production. Les politiques RLS avancées, la vérification d'e-mail, la récupération de compte et le MFA restent à développer.

LOGABASE n'est pas encore un service backend public opérationnel. Ne transmettez pas de données sensibles à la démonstration GitHub Pages.