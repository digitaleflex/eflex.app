# Issues proposées — Moteur d’ingénierie E-FLEX (pro / top tier)

> Portée : chemin produit actuel (**portail Next.js + Prisma + BullMQ + worker + Coolify**).  
> Axiom (`services/engine`, `services/agent`, `services/orchestrator`) est **gelé** (ADR-0012) : aucune issue ci-dessous ne doit l’étendre.  
> Règle : une capacité n’est “supportée” que si elle est prouvée (fixture + test + smoke/déploiement reproductible) et documentée dans la matrice.

## Vue d’ensemble

| Priorité | Issue | Objectif |
|---|---|---|
| P0 | EPRO-01 | Contrat plan ↔ déploiement sans ambiguïté |
| P0 | EPRO-02 | Matrice de support certifiée + preuves automatiques |
| P1 | EPRO-03 | Durcissement monorepo/workspaces |
| P1 | EPRO-04 | Fiabiliser les stacks déjà détectées (cas réels) |
| P1 | EPRO-05 | Voie multi-services / Laravel / workers claire |
| P1 | EPRO-06 | Vérification post-déploiement et rollback honnête |
| P1 | EPRO-07 | Build Plane séparé (images immuables) |
| P2 | EPRO-08 | Observabilité du moteur (métriques & diagnostics) |

---

## EPRO-01 (P0) — Contrat `BuildPlan` ↔ capacité de déploiement explicite

**Statut : implémenté (MVP).** Contrat type/schéma/détecteurs, décision `deploy-plan` (source unique + normalisation legacy), garde worker, gardes API création/redéploiement, avertissement UI analyse/projet, tests. Reste : migration explicite des anciens plans stockés en base si validation stricte nécessaire.

**Problème.** Le détecteur peut produire un plan valide (ex. Laravel multi-services) alors que le portail refuse son déploiement sans compose fourni (`portail/src/worker.ts` : “plan généré multi-services → refus explicite”). L’écart “détecté” vs “déployable” doit être porté par le contrat, pas découvert à l’exécution.

**Résultat attendu.**
- Le plan porte une capacité explicite de déploiement (ex. `deployability`/`supportedShape` : `single-service-generated`, `compose-provided`, `dockerfile-provided`, `unsupported-generated-multiservice`).
- Le portail/worker prend la décision sur ce champ (source unique), avec message utilisateur actionnable.
- L’API/UI affiche clairement : détecté / déployable automatiquement / nécessite compose ou Dockerfile.

**Fichiers impactés (existants).**
- `packages/detector/src/types.ts` (champ contrat)
- `packages/detector/src/detect.ts` et `packages/detector/src/detectors/*.ts` (renseignement du champ)
- `schema/v1.json` (schéma BuildPlan/contrat)
- `schema/test.ts` (validation fixtures)
- `packages/renderer/src/render.ts` (alignement rendu/shape)
- `packages/renderer/src/deploy.ts` (si artefacts exposent la shape)
- `portail/src/lib/deploy-plan.ts` (décision build_pack / refus)
- `portail/src/worker.ts` (suppression de la logique implicite, usage du contrat)
- `portail/src/lib/repo-analysis.ts` (persistance/résultat)
- `portail/src/components/deployment-panel.tsx` / UI projet (affichage état “nécessite compose”)
- `packages/detector/README.md`, `schema/README.md`, `docs/architecture/deployment-monorepos-volumes.md` (doc)

**Nouveaux fichiers à créer.**
- `docs/architecture/eflex/contracts/buildplan-deployability.md` (contrat + exemples)
- `packages/detector/test/deployability.test.ts` (cas mono-service, compose, docker, Laravel multi-service)
- `portail/src/lib/deploy-plan.deployability.test.ts` (mapping contrat → décision Coolify)

**Critères d’acceptation.**
- Aucun plan “généré multi-services” ne passe en déploiement sans compose fourni.
- Le refus est explicite avant mise en file/en exécution, avec action recommandée.
- Tous les fixtures existants valident le nouveau schéma.

---

## EPRO-02 (P0) — Matrice de support certifiée + preuves automatiques

**Statut : partiel (matrice + smoke test mapping ; reste fixtures réelles/smoke déploiement).**

**Problème.** La couverture réelle n’est pas exprimée comme matrice certifiée. “Détecté” est confondu avec “déployable correctement”.

**Résultat attendu.**
- Matrice par stack : `détecté`, `rendu`, `déployé smoke`, `limites`, `prérequis` (Dockerfile/compose/eflex.json).
- Chaque ligne supportée a une preuve automatisée.

**Fichiers impactés.**
- `docs/architecture/eflex/20-capability-matrix.md` (mettre à jour / enrichir par stack)
- `docs/architecture/eflex/19-roadmap.md` (lien preuve/phase)
- `packages/detector/test/fixtures.ts` + `packages/detector/test/detect.test.ts`
- `packages/renderer/test/*.test.ts` (rendu par framework)
- `README.md` (résumé honnête)

**Nouveaux fichiers à créer.**
- `docs/architecture/eflex/support-matrix.md` (matrice détaillée, source produit)
- `packages/detector/test/fixtures/realworld/` (fixtures minimales issues de cas réels anonymisés)
- `portail/src/lib/deploy-plan.matrix.test.ts` (plan → build_pack/commandes/domaines)
- `scripts/smoke-stack.sh` (smoke manuel reproductible: detect/render + checks)
- `.github/workflows/stack-smoke.yml` (optionnel, CI ciblée / nightly sur fixtures représentatives)

**Critères d’acceptation.**
- Chaque stack “supportée” a : fixture détecteur, test renderer, test deploy-plan, entrée matrice.
- Les limites connues (Laravel multi-services, monorepo profond, builds custom) sont visibles.

---

## EPRO-03 (P1) — Durcissement monorepo / workspaces

**Problème.** Apps candidates cherchées en profondeur 1–2 avec manifeste ; pas de filtres install/build workspace ; multi-app portail derrière flag.

**Résultat attendu.**
- Détection monorepo fiable pour pnpm/yarn/npm/bun workspaces, Turbo/Nx/Lerna.
- Commandes install/build/start cohérentes avec le root workspace (filtres, Corepack, lockfile).
- UX claire quand plusieurs apps ; contrat stable pour `EFLEX_MULTI_APP`.

**Fichiers impactés.**
- `packages/detector/src/monorepo.ts`
- `packages/detector/src/detect.ts` (`workspaceContext`, `resolveApplication`)
- `packages/detector/src/detectors/node.ts` (`installCommand`, `jsScriptOrExecCommand`)
- `packages/detector/src/applications.ts`
- `packages/detector/test/monorepo*.test.ts` (existant à étendre)
- `portail/src/lib/project-apps.ts`
- `portail/src/lib/deployment-context.ts`
- `portail/src/lib/project-deployments.ts`
- `portail/src/lib/repo-analysis.ts`

**Nouveaux fichiers à créer.**
- `packages/detector/test/fixtures/monorepo-pnpm-filter/` (ou cas équivalents dans fixtures existantes)
- `packages/detector/test/monorepo-workspace-commands.test.ts`
- `docs/architecture/eflex/monorepo-support.md` (profondeur, limites, cas supportés)

**Critères d’acceptation.**
- App dans workspace pnpm : install/build exécutable depuis la racine sans casser les deps internes.
- Monorepo >1 app : sélection explicite, pas de déploiement du mauvais dossier.
- Pas de régression sur mono-app.

---

## EPRO-04 (P1) — Fiabiliser les stacks déjà détectées (cas réels)

**Problème.** Les détecteurs couvrent les cas nominaux ; les cas réels échouent sur entrypoints/commandes/versions.

**Résultat attendu.** Corrections ciblées, chaque correction = fixture + test.

**Fichiers impactés.**
- `packages/detector/src/detectors/python.ts` (poetry/pdm/uv, Django ASGI/WSGI, gunicorn/uvicorn, entrypoint)
- `packages/detector/src/detectors/node.ts` (Nest/Next/Remix scripts non standards, Bun lock format/version)
- `packages/detector/src/detectors/go.ts` (main non racine, multi-binaire, `cmd/<app>`)
- `packages/detector/src/detectors/php.ts` + `laravel.ts` (version PHP/composer, build assets)
- `packages/detector/src/detectors/static.ts` / `vite.ts` / `astro.ts` / `svelte.ts`
- `packages/detector/src/versions.ts`
- `packages/renderer/src/dockerfile.ts` (image/runtime/commandes cohérentes)
- `packages/renderer/src/nginx.ts` (SPA/static fallback)
- tests associés dans `packages/detector/test/` et `packages/renderer/test/`

**Nouveaux fichiers à créer.**
- `packages/detector/test/python.realworld.test.ts`
- `packages/detector/test/node.realworld.test.ts`
- `packages/detector/test/go.realworld.test.ts`
- `packages/detector/test/php.realworld.test.ts`
- `packages/renderer/test/dockerfile.realworld.test.ts`

**Critères d’acceptation.**
- Chaque bug de détection corrigé a une fixture de non-régression.
- Les commandes générées sont exécutables par le buildpack/image cible (ou signalées “à confirmer”).

---

## EPRO-05 (P1) — Voie multi-services / Laravel / workers

**Statut : partiel (Option A implémentée).** ADR-0020 accepté (Option A) : Laravel détecté en plan mono-service déployable automatiquement (`php artisan serve`), avec avertissements/signaux queue/scheduler ; workers/scheduler/stockage partagé via compose fourni (D1). Reste : preuve smoke Laravel réel + chemin compose D1 guidé bout en bout.

**Problème.** Laravel détecte app/web/queue/scheduler, mais le portail refuse les plans générés multi-services sans compose. Les utilisateurs ont une détection “positive” puis un blocage.

**Résultat attendu (choix à trancher par ADR avant implémentation).**
- Option A (pragmatique) : Laravel/worker généré = **mono-service web** par défaut + doc/assistant pour compose quand queue/scheduler requis.
- Option B : générer un **compose supporté** et le déployer via voie compose (attention : sécurité, labels Traefik, contrat Coolify, migrations).
- Dans les deux cas : message clair, pas de faux succès.

**Fichiers impactés.**
- `packages/detector/src/detectors/laravel.ts` (shape du plan)
- `packages/detector/src/types.ts` / `schema/v1.json` (si nouveau shape)
- `packages/renderer/src/render.ts` (services Laravel)
- `packages/renderer/src/dockerfile.ts`
- `portail/src/lib/deploy-plan.ts`
- `portail/src/worker.ts`
- `portail/src/lib/compose-safety.ts` (si compose généré)
- `docs/architecture/deployment-monorepos-volumes.md`
- `docs/operations/deployments.md`
- `docs/architecture/eflex/20-capability-matrix.md`

**Nouveaux fichiers à créer.**
- `docs/adr/0020-generated-multiservice-strategy.md` (décision obligatoire)
- `packages/detector/test/laravel.deployability.test.ts`
- `portail/src/lib/deploy-plan.laravel.test.ts`
- `docs/operations/laravel.md` (prérequis: DB, queue, scheduler, storage, migrations, compose)

**Critères d’acceptation.**
- Un projet Laravel standard a un chemin supporté documenté (mono-service ou compose), sans blocage ambigu.
- Queue/scheduler/volumes/migrations ont un comportement explicite.

---

## EPRO-06 (P1) — Vérification post-déploiement et rollback honnête

**Statut : partiel (MVP).** Sonde HTTP post-déploiement non bloquante branchée dans le worker (`portail/src/lib/healthcheck.ts`, log `[HTTP]`). Avertissements de rollback explicites (env actuelles, DB non restaurée, volumes/compose inchangés) dans l’UI et la réponse API (`portail/src/lib/rollback-guard.ts`). Reste : rapport de déploiement structuré, règle « degraded/échec » selon probe, garde rollback plus riche.

**Problème.** Le déploiement peut être “live” côté Coolify sans garantie applicative complète. Le rollback ne restaure pas env/DB/volumes/compose.

**Résultat attendu.**
- Healthcheck applicatif post-déploiement (HTTP attendu, délai borné, statut clair).
- Rapport de déploiement : commit, image/buildpack, domaine, TLS, healthcheck.
- Rollback UI/API affiche les limites avant confirmation.

**Fichiers impactés.**
- `portail/src/worker.ts`
- `portail/src/lib/coolify.ts`
- `portail/src/lib/deployment-state.ts`
- `portail/src/lib/tls.ts` (complément, pas remplacement)
- `portail/src/app/api/projects/[id]/deployments/[deploymentId]/rollback/route.ts`
- `portail/src/components/deployments-list.tsx` / `deployment-panel.tsx`
- `docs/operations/deployments.md`

**Nouveaux fichiers à créer.**
- `portail/src/lib/healthcheck.ts` (probe HTTP applicative, timeouts, résultats structurés)
- `portail/src/lib/healthcheck.test.ts`
- `portail/src/lib/rollback-guard.ts` (préconditions + avertissements structurés)
- `portail/src/lib/rollback-guard.test.ts`

**Critères d’acceptation.**
- Un déploiement dont le endpoint health échoue est signalé comme échec/degraded selon règle définie.
- Le rollback affiche explicitement : env actuelles, DB non restaurée, volumes/compose inchangés.

---

## EPRO-07 (P1) — Build Plane séparé (phase 3 roadmap)

**Problème.** Builds sur le chemin runtime/Coolify ; pas d’isolation ressources ni d’image immuable généralisée.

**Résultat attendu.**
- Build worker dédié pour les parcours compatibles.
- Artefact image immuable (digest) + déploiement depuis registre.
- Limites CPU/RAM/disque/durée, logs et nettoyage.

**Fichiers impactés.**
- `portail/src/worker.ts` (orchestration build/deploy)
- `portail/src/lib/deploy-plan.ts`
- `portail/src/lib/coolify.ts`
- `portail/src/lib/queue.ts` (jobs build séparés)
- `docker-compose.prod.yml` / infra déploiement (worker/build)
- `docs/architecture/eflex/layers/06-build-plane.md`
- `docs/architecture/eflex/19-roadmap.md`

**Nouveaux fichiers à créer.**
- `docs/adr/0014-build-plane-isolation.md`
- `portail/src/lib/build-runner.ts` (interface d’exécution build)
- `portail/src/lib/build-runner.test.ts`
- `portail/src/worker-build.ts` (si worker dédié)
- `scripts/build-benchmark.sh` (mesure 3 apps représentatives)

**Critères d’acceptation.**
- Un build intensif ne sature pas le runtime client.
- Chaque déploiement référence un commit + artefact/digest traçable.
- Mode ancien conservé derrière flag jusqu’à validation.

---

## EPRO-08 (P2) — Observabilité du moteur d’ingénierie

**Problème.** Peu de mesures sur la qualité de détection/déploiement (taux d’échec, raisons, durée, drift).

**Résultat attendu.**
- Événements structurés : detected, plan_rejected, build_started/failed, deploy_started/failed/live, healthcheck_failed, rollback.
- Tableau admin : taux succès par framework, top raisons d’échec, temps moyen.

**Fichiers impactés.**
- `portail/src/lib/deployment-events.ts`
- `portail/src/lib/audit.ts` (ou événements dédiés)
- `portail/src/worker.ts`
- `portail/src/lib/repo-analysis.ts`
- `portail/src/app/admin/deployments/page.tsx`
- `portail/src/app/admin/metrics/` (si présent)

**Nouveaux fichiers à créer.**
- `portail/src/lib/engine-metrics.ts` (agrégations)
- `portail/src/lib/engine-metrics.test.ts`
- `portail/src/app/api/admin/engine-metrics/route.ts`
- `docs/operations/engine-metrics.md`

**Critères d’acceptation.**
- On peut répondre : “quel framework échoue le plus, à quelle étape, et pourquoi”.
- Aucune donnée secrète/log sensible dans les métriques.

---

## Ordre d’exécution recommandé

1. **EPRO-01** (contrat) + **EPRO-02** (matrice/preuves) — fondation.
2. **EPRO-05** (décision Laravel/multi-services) — supprime l’ambiguïté produit la plus visible.
3. **EPRO-04** + **EPRO-03** — fiabilité sur stacks réelles.
4. **EPRO-06** — confiance post-déploiement.
5. **EPRO-07** — isolation build (après mesures).
6. **EPRO-08** — pilotage continu.

## Définition de “done” pour une stack

Une stack passe “pro” seulement si :
- détection déterministe + fixture réelle ;
- plan valide schéma ;
- décision de déploiement explicite (auto / compose requis / Dockerfile requis / non supporté) ;
- smoke déploiement reproductible ;
- limites documentées ;
- logs/erreurs actionnables sans fuite de secret.
