# Support monorepo (état réel)

> État au 2026-12-17. Ce document décrit le comportement réellement implémenté dans le détecteur/portail, pas une cible.

## Ce qui est supporté

- Détection d’un monorepo à la racine via : `pnpm-workspace.yaml`, `turbo.json`, `nx.json`, `lerna.json`, ou champ `workspaces` de `package.json`.
- Découverte d’applications candidates par manifeste (`package.json`, `composer.json`, `pyproject.toml`, `requirements.txt`, compose) dans les sous-dossiers.
- Profondeur : `detect()` / résolution monorepo historique à **2 niveaux** (`apps/web`) ; `detectApplications()` peut monter à 3 niveaux (cas `apps/packages/foo`).
- Le plan d’une application de monorepo porte `root` (dossier app) et `repoRoot` (racine à build), plus `workspace` (manager + nom + `buildScript` quand le script correspond exactement à la commande du plan).
- Portail : multi-app derrière le drapeau `EFLEX_MULTI_APP` (désactivé par défaut). Hors drapeau, une seule application est déployée.

## Limites connues

- Les commandes install/build/start ne sont pas encore réécrites avec des filtres workspace (`pnpm --filter`, `npm --workspace`, `yarn workspace`, `turbo run --filter`). Le `workspace` est descriptif ; le build doit rester cohérent avec le plan détecté.
- Les workspaces Bun/Turbo/Nx/Lerna sont détectés comme signal monorepo, mais pas spécialisés au-delà des heuristiques génériques.
- Les apps profondément imbriquées (> profondeur supportée) ne sont pas découvertes.
- Les manifests non applicatifs (`public/index.html` d’assets) sont filtrés, mais des faux positifs restent possibles sur des structures atypiques.
- Le support multi-app portail dépend de Coolify : une application Coolify par app, et les plans multi-services générés restent refusés (voir ADR-0020/EPRO-01).

## Règle

Toute évolution monorepo doit ajouter une fixture + test de non-régression (détecteur, puis deploy-plan/portail si la commande de build change).
