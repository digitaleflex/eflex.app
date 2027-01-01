# Plan d'implémentation — Séparation build / runtime (mode image pré-buildée)

## Objectif

Permettre au portail EFLEX de déployer un projet à partir d'une **image Docker pré-buildée** (tirée d'un registre), au lieu de builder sur le serveur de production. Cela soulage le serveur (CPU/RAM/disque) et accélère les déploiements.

## Phase 0 — Préparation (1 jour)

- [ ] Valider l'ADR (si nécessaire) dans `docs/adr/`.
- [ ] Mettre à jour `docs/architecture/eflex/layers/06-build-plane.md` pour mentionner le mode image.
- [ ] Vérifier la version de l'API Coolify installée (`GET /version`) pour confirmer le support de `build_pack=dockerimage`.

## Phase 1 — Worker Coolify : support `dockerimage` (#359)

**Dépendances** : aucune.

**Étapes** :
1. Étendre l'enum `BuildPack` dans `portail/prisma/schema.prisma` avec `dockerimage`.
2. Migration Prisma (`npx prisma migrate dev`).
3. Modifier `lib/coolify.ts` :
   - `createApplication()` : ajouter le cas `build_pack = 'dockerimage'` avec `docker_registry_image_name`.
   - `updateApplication()` : permettre de changer d'image/tag.
4. Modifier `lib/deploy-plan.ts` : propager `buildPack` et `imageName`.
5. Modifier `lib/deployment-context.ts` : résoudre le mode et l'image depuis `Project`/`ProjectApp`.
6. Modifier `worker.ts` : si `buildPack === 'dockerimage'`, skip le build, tirer l'image et déployer.
7. Adapter `deployment-state.ts` : pas de phase `building` en mode image (passer directement à `deploying`).

**Tests** :
- Tests unitaires `coolify.test.ts` (mock API).
- Tests worker avec mode image.

**Livrable** : un projet en mode `dockerimage` peut être déployé manuellement (image déjà présente dans le registre).

## Phase 2 — Credentials de registre (#361)

**Dépendances** : Phase 1.

**Étapes** :
1. Ajouter le modèle `RegistryCredential` dans `schema.prisma` (ou champs sur `Project`).
2. Migration Prisma.
3. Réutiliser `lib/crypto.ts` pour chiffrer le token/password (AAD `projectId:registry`).
4. Créer la route API `POST/GET/DELETE /api/projects/[id]/registry`.
5. Créer le composant UI `components/project-registry.tsx`.
6. Modifier `coolify.ts` pour passer les credentials à Coolify.

**Tests** :
- Tests d'intégration (chiffrement, isolation tenant).

**Livrable** : l'utilisateur peut configurer un registre privé depuis l'interface.

## Phase 3 — UI : choix du mode de déploiement (#362)

**Dépendances** : Phase 1, Phase 2.

**Étapes** :
1. Ajouter le sélecteur dans `dashboard/projects/[id]/settings/page.tsx`.
2. Valider dans `lib/project-settings.ts`.
3. Créer le composant `components/deploy-mode-selector.tsx`.
4. Bloquer le déploiement en mode image si aucun registre configuré.
5. Ajouter un badge « Image » / « Build » dans la liste des projets.

**Tests** :
- Tests E2E sur le flux de changement de mode.

**Livrable** : l'utilisateur peut basculer un projet en mode image.

## Phase 4 — CI : build et push sur GHCR (#360)

**Dépendances** : aucune (parallèle à Phase 1).

**Étapes** :
1. Créer `.github/workflows/build-image.yml`.
2. Configurer le build Docker avec cache (GitHub Actions cache).
3. Pousser sur GHCR avec le SHA comme tag (+ `latest`).
4. Appeler le webhook E-FLEX après le push.
5. Documenter la configuration dans `docs/operations/build-image-ci.md`.

**Tests** :
- Vérifier le workflow sur un projet test.

**Livrable** : une image est buildée et poussée à chaque push.

## Phase 5 — Webhook : pull d'image (#363)

**Dépendances** : Phase 1, Phase 4.

**Étapes** :
1. Adapter `app/api/webhooks/github/route.ts` pour détecter le mode.
2. En mode `dockerimage` : extraire le SHA, construire le tag, créer un `Deployment`.
3. Idempotence : ne pas redéployer si le tag est déjà déployé.
4. Adapter les logs (`deployment-state.ts`) : « Pulling image ... ».

**Tests** :
- Tests unitaires du webhook.

**Livrable** : un push déclenche un pull d'image (pas de rebuild).

## Phase 6 — Documentation (#364)

**Dépendances** : Phase 1-5.

**Étapes** :
1. Rédiger `docs/operations/deploy-from-image.md`.
2. Rédiger `docs/operations/migrate-build-to-image.md`.
3. Mettre à jour `docs/architecture/eflex/layers/06-build-plane.md`.
4. Rédiger un ADR si la décision est structurante.

**Livrable** : documentation complète et testée.

## Ordre d'exécution

```
Phase 0 (prép)
  ├── Phase 1 (worker) ──┬── Phase 2 (credentials) ── Phase 3 (UI)
  │                      └── Phase 5 (webhook)
  └── Phase 4 (CI) ──────── Phase 5 (webhook)
                           Phase 6 (docs) après 1-5
```

## Risques et mitigations

| Risque | Mitigation |
|--------|------------|
| Coolify ne supporte pas `dockerimage` dans la version installée | Vérifier `GET /version` en Phase 0 |
| Régression sur les modes existants | Tests de non-régression sur `nixpacks`/`railpack`/`dockerfile` |
| Credentials de registre mal chiffrés | Réutiliser le pattern existant (`lib/crypto.ts`) + tests |
| Webhook déclenche des déploiements en boucle | Idempotence par tag SHA |

## Estimation

- Phase 1 : 2-3 jours
- Phase 2 : 1-2 jours
- Phase 3 : 1-2 jours
- Phase 4 : 1 jour
- Phase 5 : 1 jour
- Phase 6 : 1 jour

**Total** : ~7-10 jours de développement.