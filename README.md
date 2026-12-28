# LOGABASE

LOGABASE est une plateforme backend indépendante inspirée des outils BaaS comme Supabase. L'objectif est de construire progressivement notre propre socle : API, gestion des projets, authentification, base de données et stockage.

## Modules

- **Core** : configuration et orchestration des projets.
- **Database** : accès PostgreSQL et gestion du schéma.
- **Auth** : comptes, sessions et permissions.
- **Storage** : fichiers et médias.
- **API** : interface HTTP destinée aux applications clientes.
- **Dashboard** : interface d'administration.

## Démarrage

Le dépôt contient le socle initial du service API, développé en TypeScript avec Node.js et Fastify.

Prérequis : Node.js 20 ou supérieur.

```bash
npm install
npm run dev
```

L'API expose `GET /health` pour vérifier son état.

## Architecture actuelle

```
apps/
  api/
    src/
      server.ts
      routes/health.ts
```

## Principes

- Construire et maîtriser le code de LOGABASE.
- Ne jamais exposer les secrets dans le dépôt.
- Ajouter les modules progressivement, avec tests et documentation.
- Ne pas présenter une fonctionnalité comme opérationnelle avant son implémentation et sa validation.

## État du projet

Phase 1 — initialisation du dépôt et du serveur API.
