# Support matrix — moteur E-FLEX

> Source produit pour **EPRO-02** (`docs/roadmap/engine-pro-issues.md`).
> Portée : chemin actuel **portail Next.js + Prisma + BullMQ + worker + Coolify**.
> Axiom (`services/engine`, `services/agent`, `services/orchestrator`) est hors périmètre (ADR-0012).
>
> Règle : une capacité n'est « supportée » que si elle est prouvée (fixture + test + smoke/déploiement reproductible) et consignée ici. « Détecté » n'implique pas « déployable correctement ».

## Définitions des statuts

| Statut | Signification | Preuve minimale attendue |
|---|---|---|
| **Supporté** | Parcours nominal prouvé de bout en bout sur le chemin portail/Coolify. | Fixture détecteur + test renderer + test deploy-plan (ou équivalent) + smoke déploiement reproductible + limites documentées. |
| **Conditionnel** | Détection/rendu possibles, mais le déploiement dépend d'un prérequis explicite (compose/Dockerfile/branche/variable) ou d'une shape de plan précise. | Mêmes preuves que « supporté » sur le cas nominal, plus la condition documentée et testée. |
| **Expérimental** | Implémenté mais non certifié sur cas réels ; régressions ou faux positifs probables. | Au moins une fixture nominale ; smoke réel manquant. |
| **Non supporté** | Hors contrat actuel. Le système doit refuser proprement ou demander une action explicite, jamais faire semblant de réussir. | Test de refus/message actionnable quand applicable. |

Niveaux observés dans la matrice :

- **Détection** : `detect()` / détecteurs (`packages/detector`).
- **Plan généré** : `BuildPlan` valide (schéma `schema/v1.json`, types `packages/detector/src/types.ts`).
- **Rendu artefacts** : `@eflex/renderer` (`render.ts`, `dockerfile.ts`, `deploy.ts`) produit des artefacts cohérents.
- **Déploiement portail/Coolify** : décision réelle du worker (`portail/src/worker.ts`) et de `lib/deploy-plan.ts` (build pack, domaines, volumes, compose, refus).

## État de preuve (2026-12-15)

- **EPRO-01 (contrat de déployabilité) — implémenté dans le code** : champ `deployability` présent dans les types détecteur, le schéma (`schema/v1.json`, enum + contraintes), les détecteurs (dont `static-inline`), la décision `deploy-plan`, le garde-fou worker, les gardes API (création / redéploiement) et l'avertissement sur la page projet. Tests associés présents.
- **EPRO-02 (smoke mapping) — preuve automatique partielle** : un test de mapping existe dans `portail/src/lib/deploy-plan.test.ts` (`"support matrix (EPRO-02 smoke)"`). Il valide la décision `plan → deployability / build pack` sur des cas représentatifs, **sans déploiement réel**.
- **Non prouvé à ce stade** : smoke de déploiement Coolify réel, fixtures `realworld/` anonymisées, ni script de smoke bout en bout.

## Matrice

| Stack / signal | Détection | Plan généré | Rendu artefacts | Déploiement portail/Coolify | Statut | Limites / prérequis | Preuve à ajouter |
|---|---|---|---|---|---|---|---|
| `eflex.json` valide | Oui, priorité absolue (`detectAt` étape 0). `framework: eflex-config`, confiance `1.0`, pas de question. | Oui. Plan issu du fichier (runtime/commandes/port/services/volumes/postDeploy/buildEnv/buildArgs selon config). | Oui. `render.ts` gère `eflex-config` (services déclarés ou `app` par défaut). `generateDockerfile()` génère un Dockerfile pour plan non-`docker`/non-`compose`. | Conditionnel. Traité comme plan généré (pas compose fourni, pas Dockerfile de dépôt) : le worker passe par le chemin Nixpacks/commandes sauf cas image/compose. Les services multiples déclarés dans le plan tombent dans le refus « plan généré multi-services » si aucun compose n'est fourni. | Conditionnel | Fichier versionné, sans secret. Un `eflex.json` invalide donne `plan: null` et aucune détection de repli. Ne contourne pas les garde-fous compose/Coolify. | Test deploy-plan pour `eflex-config` mono-service vs multi-services ; fixture réelle avec `services` ; doc du contrat d'échappatoire. |
| `eflex.json` invalide | Détecté comme configuration présente mais invalide. | Non (`plan: null`, confiance `0`). | N/A. | N/A (pas de plan déployable). | Non supporté (entrée invalide) | Refus volontaire, sans fallback heuristique. Message d'erreur + question de stack. | Conserver/étendre fixtures d'invalidité (`schema/test.ts`, détecteur) avec message actionnable côté UI. |
| Compose fourni (`docker-compose.y(a)ml` / `compose.y(a)ml`) | Oui, avant Dockerfile et avant découverte monorepo (`detectCompose`, étape 0.5). Confiance boostée si service HTTP identifiable. | Oui. `framework: compose`, `runtime: docker@1`, `compose.location` (chemin relatif à `root`, préfixé `/`), `services`, `service` public éventuel, `port` 80/port détecté. | `renderStack()` ne génère pas de compose (`compose: ''`) ; retourne métadonnées + avertissement « déployé tel quel ». `generateDockerfile()` retourne `null`. | Oui, voie D1. Worker relit le fichier du dépôt, refuse si absent/inexploitable (`invalid-compose`), valide sécurité via `inspectCompose()` (privilège, `network_mode` host/container, montages sensibles, etc.), puis crée/met à jour une app Coolify `build_pack=dockercompose`, attache les domaines au service public, n'applique pas les labels générés Eflex au compose. Logs par service possibles côté portail. | Conditionnel | Le compose doit être commité à la racine de l'app. Le routage public dépend de labels Traefik `websecure`/réseau `proxy` ou d'un service public identifiable. Volumes déclarés dans le compose (pas de stockage Coolify créé par Eflex). Post-deploy/migrations non exécutés automatiquement ; utiliser un service one-shot. Revalidation à chaque déploiement ; un push concurrent peut changer le contenu entre validation et clone Coolify. | Smoke compose mono-service + compose multi-services réel ; tests `inspectCompose` sur cas limites ; test worker/deploy-plan pour `dockerComposeDomains` et absence de labels générés. |
| `Dockerfile` (repo) | Oui, après `eflex.json` et compose (`detectDocker`, étape 1). | Oui. `framework: docker`, `runtime: docker@1`, `port` depuis `EXPOSE` sinon 3000, `dockerfile` si non standard. | `render.ts` génère un service `app` (image `${IMAGE}`) + volumes déclarés ; avertit sur `buildArgs` figés au build. `generateDockerfile()` retourne `null` (Dockerfile du dépôt fait foi). | Oui, si le Dockerfile est celui du dépôt (`build_pack=dockerfile`, `dockerfileLocation`). Le worker ne pousse pas de Dockerfile généré ; il laisse Coolify builder le dépôt. | Conditionnel | Le Dockerfile doit builder en environnement Coolify. Secrets runtime injectés par variables, jamais dans le Dockerfile. Healthcheck/commandes non déduits au-delà du plan. | Fixture Dockerfile non racine ; smoke build réel ; test du chemin `repoHasDockerfile` (settings dockerfile vs nixpacks). |
| Next.js (`next` / `next.config.*`) | Oui. Détecteur Node/Next (avant génériques). | Oui. `framework: nextjs`, runtime Node (`engines.node`), install/build/start via scripts ou `npx --no-install`/`pnpm exec`/`bunx`. | Renderer : service `app` (port plan, start). Dockerfile généré possible côté renderer (image Node/Bun) ; worker actuel utilise Nixpacks pour plan généré. | Conditionnel. Chemin nominal : Nixpacks + commandes du plan + variables runtime Nixpacks. Dockerfile de dépôt prioritaire s'il existe (mais un Dockerfile explicite change le signal de détection). | Scripts non standards / sorties custom à confirmer. Monorepo : root/workspace pris en charge au niveau détection, mais build depuis racine dépend du contexte workspace. | Matrice deploy-plan Next (npm/pnpm/bun) ; smoke Next standalone/non-standalone ; cas monorepo Next. |
| Nuxt | Oui (`detectNuxt`). | Oui. `framework: nuxt`, runtime Node, port 3000. | Service `app` rendu ; Dockerfile généré possible (renderer). | Conditionnel, même chemin Nixpacks/commandes que Next. | Vérifier scripts `build/start` réels (`nuxt build`, `node .output/server/index.mjs` selon projet). | Fixture + smoke Nuxt 3 réel. |
| Vite | Oui (`detectVite`), après frameworks plus spécifiques. | Oui. `framework: vite`, `runtime: static@1`, build/install JS, port 80. | `render.ts` : service `web` nginx. `dockerfile.ts` : build assets puis image nginx, publish `dist` par défaut. | Conditionnel. Plan généré statique : Nixpacks par défaut côté worker (pas le Dockerfile généré renderer) ; le build doit produire le répertoire publié attendu. | SPA/fallback, `base` path, build custom ou publish dir non standard peuvent casser. | Test deploy-plan Vite (publish/build) ; smoke Vite SPA avec routage client. |
| Astro | Oui (`detectAstro`). | Oui. `framework: astro`, `runtime: static@1` (sortie statique détectée par le plan). | Service `web` nginx ; Dockerfile statique renderer. | Conditionnel. Comme Vite/statique. | Sorties SSR/hybrides Astro non couvertes comme static pur ; besoin de signal/fixture dédié. | Fixture Astro SSR vs static ; smoke. |
| Svelte / SvelteKit | Oui (`detectSvelte`). | Oui. `framework: svelte`, `runtime: static@1` dans le contrat actuel. | Service `web` nginx ; Dockerfile statique renderer. | Conditionnel / expérimental selon mode SvelteKit. | SvelteKit Node/adapter-node n'est pas équivalent à un site statique : risque de mauvais classement. | Cas réels SvelteKit adapter-node/adapter-static ; test de non-régression. |
| Remix | Oui (`detectRemix`). | Oui. `framework: remix`, runtime Node, port 3000. | Service `app` rendu. | Conditionnel. Nixpacks + commandes plan. | Scripts/start custom selon template Remix. | Smoke Remix récent. |
| SolidStart | Oui (`detectSolidStart`). | Oui. `framework: solidstart`, runtime Node, port 3000. | Service `app` rendu. | Conditionnel. | Presets de sortie variables (node/static). | Fixture + smoke SolidStart node preset. |
| RedwoodJS | Oui (`detectRedwoodjs`). | Oui. `framework: redwoodjs`, runtime Node, port 3000. | Service `app` rendu. | Expérimental. | Redwood est multi-côté (api/web) ; un plan mono-service peut être insuffisant. | Définir le shape supporté (mono-service ou compose) avant smoke. |
| CRA / React (`react-scripts`) | Oui (`detectReact`). | Oui. `framework: react`, `runtime: static@1`, port 80. | Service `web` nginx ; Dockerfile statique renderer. | Conditionnel. | Build `build/` vs `dist/` selon outil ; variables `REACT_APP_*` au build. | Fixture CRA et Vite-React ; smoke CRA. |
| NestJS (`@nestjs/core`) | Oui (`detectNest`). `framework` renvoyé : `node`. | Oui. `framework: node`, install, build `nest`/`npm run build` par défaut, start `start:prod` ou `node dist/main.js`. | Service `app` rendu. | Conditionnel. | Dépend du script réel (`start:prod`, port, `dist/main.js`). | Fixture Nest avec `start:prod` absent/présent ; smoke. |
| Express / Fastify / Koa / Hono | Oui (`detectServerFramework`). `framework` renvoyé : `node`. | Oui. Build optionnel (`npm run build` si script), start `npm start` ou `node index.js`. | Service `app` rendu. | Conditionnel. | Entrypoint/port à confirmer si pas de script `start`. Confiance baisse sans entrypoint. | Fixtures par framework serveur ; smoke Fastify/Express. |
| Node générique (fallback `package.json`) | Oui (`detectNodeFallback`) en dernier recours manifesté. | Oui. `framework: node`, start `npm start` ou `node index.js`. | Service `app` rendu. | Expérimental. | Risque élevé de mauvaise commande de démarrage. Avertissement explicite. | Cas réels TS sans script start/build ; renforcer questions/action UI. |
| Laravel (`laravel/framework` + `artisan`) | Oui, priorité haute (`detectLaravel`). | Oui. `framework: laravel`, runtime PHP, services `app`/`web` + `queue` si jobs/Horizon + `scheduler` si console/kernel ; volumes `storage` ; postDeploy migrations/cache. | `render.ts` génère compose Laravel (app/web/queue/scheduler, nginx conf, volume storage). `dockerfile.ts` peut générer un Dockerfile PHP avec étape assets JS. | **Conditionnel / bloqué en plan généré multi-services.** Si le plan contient plusieurs services sans compose fourni, le worker refuse explicitement (`multiple-without-compose`) avant appel Coolify, avec message actionnable et note de persistance. Chemin supportable actuel : Dockerfile du dépôt ou compose fourni décrivant les services ; pas de compose multi-services généré déployé automatiquement. | Multi-services généré non déployé par la plateforme. Migrations/post-deploy ne sont pas exécutés sur la voie compose. Queue/scheduler/volumes nécessitent une décision/contrat (EPRO-05/ADR-0013). | ADR stratégie Laravel/multi-services ; test deploy-plan Laravel ; smoke Laravel mono-service (Dockerfile) et compose fourni multi-services. |
| PHP générique (`composer.json` ou `index.php`) | Oui (`detectPhp`) après Laravel. | Oui. `framework: php`, runtime PHP, start PHP built-in server par défaut (`php -S 0.0.0.0:80 -t <docroot>` ou équivalent détecteur). | Service `app` rendu ; Dockerfile PHP renderer. | Conditionnel. | Pas de gestion FPM/Nginx multi-processus par défaut. Docroot/Front controller à confirmer. | Fixture PHP simple + app avec `public/` ; smoke. |
| Python FastAPI / Flask / Django / WSGI | Oui (`detectPython`) sur manifests/`manage.py`. | Oui. `framework: python`, runtime Python 3.12 par défaut (ou version détectée), install pip/pipenv/poetry-like selon manifeste, start uvicorn/gunicorn. | Service `app` rendu ; Dockerfile Python renderer. | Conditionnel. | Point d'entrée peut être incertain (module ASGI/WSGI, projet Django). Poetry/PDM/uv non complètement couverts (README/limitations). Port 8000 attendu. | Fixtures `realworld` FastAPI/Django/Flask ; smoke avec `requirements.txt` et avec `pyproject.toml`. |
| Go (`go.mod`) | Oui (`detectGo`). | Oui. `framework: go`, runtime Go (go.mod), install `go mod download`, build `go build -o app .`, start `./app`, port 8080. | Service `app` rendu ; Dockerfile multi-stage Go renderer. | Conditionnel. | `main` non racine / multi-binaires / `cmd/<app>` non gérés finement. Avertissement si pas de `main.go` racine. | Fixtures `cmd/api` et mono-binaire ; smoke Go. |
| Static (`index.html` seul, ou build statique générique) | Oui (`detectStaticIndex` / `detectStaticBuild` selon signaux). Cas HTML racine sans `index.*` géré avec questions/avertissements. | Oui. `framework: static`, `runtime: static@1`, port 80, `publish` éventuel. | Service `web` nginx. Dockerfile statique copie publish dir + fallback `index.html`. | Conditionnel. | Absence d'`index.html` = pas de plan automatique fiable (question/avertissement). Sites avec build exotique doivent passer par `eflex.json`/Dockerfile. | Smoke site statique pur et site buildé ; test publish dir absent. |
| Monorepo (pnpm/yarn/npm workspaces, Turbo/Nx/Lerna) | Oui, détection de marqueurs (`isMonorepo`) puis découverte d'apps profondeur 1-2 avec manifeste. | Oui si une seule app candidate : plan de l'app + `root`, `repoRoot`, contexte `workspace` (manager/nom/buildScript) quand applicable. Si plusieurs apps : `plan: null`, confiance 0.45, question `app`, jusqu'à 2 alternatives. | Rendu comme la stack de l'app résolue. | Conditionnel. Une seule app : déployable via chemin normal. Plusieurs apps : sélection explicite requise (API/UI) ; multi-app portail derrière `EFLEX_MULTI_APP` (désactivé par défaut, voir `AGENTS.md`). | Profondeur limitée (1-2). Pas de filtres install/build workspace garantis pour tous les gestionnaires. Risque de mauvaise racine/commande en workspace complexe. Docker compose à la racine d'app pris en charge comme signal compose. | Fixtures pnpm workspace + app imbriquée ; test commandes filtrées ; smoke monorepo 2 apps avec sélection. |
| Monorepo : plusieurs apps, flag multi-app OFF | Détection possible (question/alternatives). | Plan sélectionnable par app. | N/A tant que non sélectionné/déployé. | Refus API si `apps > 1` (`multi_app_disabled`, 403) selon `AGENTS.md`. | Protection volontaire. | Test API `EFLEX_MULTI_APP=0`. |
| Monorepo : plusieurs apps, flag multi-app ON | Idem. | Un `ProjectApp` par app, plan/root résolus côté serveur. | Par app. | Conditionnel : un déploiement par app (`groupId` partagé), verrou par app, domaine `<slug>-<app>` pour non-primaire (règle `project-apps.ts`). | Quota par `ProjectApp`. Complexité opérationnelle accrue (logs/domaines/rollback par app). | Smoke 2 apps, même commit, domaines distincts ; test rollback/groupe. |
| Plan généré multi-services sans compose (générique) | Peut être détecté (ex. Laravel). | Plan valide possible (schéma) avec `services`. | `render.ts` peut rendre certains shapes (Laravel, eflex-config). | **Refus explicite avant Coolify** (`multiple-without-compose`). Le worker journalise la persistance déclarée non appliquée. | Ce n'est pas un chemin supporté. Action attendue : fournir un `docker-compose.yml`/`compose.yaml` (D1). | Test worker sur plan multi-services sans compose ; message UI actionnable. |
| Image Docker (source image) | Hors détecteur Git standard ; plan/source image côté déploiement. | Plan image Docker (`isDockerImagePlan` / `isDockerImageSourcePlan`). | N/A côté renderer compose classique. | Chemin dédié worker : création/update app image Coolify, pas de build repo. | Référence d'image valide requise. Registres publics selon règles produit (`AGENTS.md`). | Smoke image publique ; test refus image invalide. |
| Repo avec Dockerfile + compose | Les deux signaux peuvent exister. | Compose gagne sur Dockerfile (détection). `eflex.json` gagnerait sur compose. | Compose : non généré. | Compose fourni déployé tel quel. | Comportement voulu : compose décrit la stack complète ; Dockerfile souvent référencé par le compose. | Fixture repo contenant les deux ; assertion de priorité. |

## Notes de cohérence (constats code)

- **Priorité de détection** (`detect.ts`) : `eflex.json` > compose > Dockerfile > monorepo > candidats manifestes. Un `eflex.json` invalide ne retombe pas sur une détection automatique.
- **Ordre des candidats manifestes** (`collectCandidates`) : Laravel, Next, Nuxt, Astro, Svelte, Vite, Remix, SolidStart, RedwoodJS, Nest, serveurs Node (Express/Fastify/Koa/Hono), React/CRA, build statique avec `build`, PHP générique, Python, Go, fallback Node, puis heuristiques HTML/statique racine.
- **Plan ≠ déploiement** : le renderer sait rendre certains plans multi-services (ex. Laravel, `eflex-config`), mais le worker refuse un plan généré multi-services sans compose fourni. C'est l'écart principal à rendre explicite dans le contrat (EPRO-01).
- **Dockerfile généré vs déploiement** : `packages/renderer/src/dockerfile.ts` génère des Dockerfiles déterministes pour plusieurs stacks, mais le worker utilise Coolify `dockerfile` uniquement quand le dépôt fournit son propre Dockerfile ; sinon il utilise Nixpacks (ou compose/image). Le Dockerfile généré n'est donc pas aujourd'hui la voie d'exécution principale du portail.
- **Compose fourni** : Coolify relit le compose dans le dépôt. Le worker le relit aussi pour inspection de sécurité avant déploiement. Les domaines sont attachés via `docker_compose_domains` quand un service public est identifiable ; les labels Traefik du domaine doivent être dans le compose.
- **Persistance** : pour un compose fourni, les volumes sont gérés par le compose/Docker, pas par des stockages Coolify créés par Eflex. Pour les plans générés, les volumes déclarés peuvent être signalés mais ne sont pas appliqués sur le chemin refusé multi-services.
- **Post-déploiement** : `postDeploy` peut être transmis sur le chemin non-compose ; pour un compose fourni, le worker avertit que les commandes ne sont pas exécutées automatiquement (utiliser un service one-shot).

## Définition des statuts par colonne

| Colonne | Valeur attendue |
|---|---|
| Détection | `Oui`, `Partielle`, `Non`, ou `N/A` avec précision du signal. |
| Plan généré | `Oui` si `BuildPlan` exploitable ; `Non` si refus/question sans plan. |
| Rendu artefacts | `Oui` si renderer/dockerfile produit une sortie cohérente pour la shape ; `N/A` si la voie ne passe pas par le renderer. |
| Déploiement portail/Coolify | `Oui` chemin nominal, `Conditionnel` (prérequis), `Refus explicite`, ou `N/A`. |
| Preuve à ajouter | Action vérifiable (fixture, test, smoke, doc). Jamais « à voir ». |

## Preuves manquantes prioritaires

Priorité P0 (bloque la qualification « pro ») :

1. **Contrat de déployabilité** (EPRO-01) : ajouter un champ/contrat portant la shape (`single-service-generated`, `compose-provided`, `dockerfile-provided`, `unsupported-generated-multiservice`) et tester le mapping `plan -> décision worker/deploy-plan`.
2. **Matrice automatisée deploy-plan** : `portail/src/lib/deploy-plan.matrix.test.ts` couvrant au minimum compose fourni, Dockerfile repo, Next/Nuxt, Vite/static, Node générique, Python, Go, Laravel (plan mono-service Option A; multi-services via compose) refusé.
3. **Fixtures réelles anonymisées** : `packages/detector/test/fixtures/realworld/` pour Next, Vite, FastAPI, Django, Go `cmd/`, Laravel, monorepo pnpm.
4. **Smoke reproductible** : script `scripts/smoke-stack.sh` (detect + render + checks de pré-déploiement) puis smoke Coolify ciblé sur stacks prioritaires.

Priorité P1 :

5. **Laravel/multi-services** : trancher ADR-0013 (mono-service par défaut ou compose généré supporté) ; ajouter tests de non-régression sur le refus actuel tant que la décision n'est pas prise.
6. **Monorepo workspace commands** : fixtures pnpm/yarn/npm/bun avec dépendances internes ; prouver install/build depuis la racine.
7. **Python packaging moderne** : cas `uv`/`poetry`/`pdm`, entrypoint Django ASGI/WSGI.
8. **SvelteKit/Redwood shapes** : certifier le mode réellement supporté (statique, node, ou compose).
9. **Dockerfile généré vs Nixpacks** : décider si le Dockerfile renderer devient une voie supportée/visible ; sinon le documenter comme artefact interne non utilisé par le worker.

Priorité P2 :

10. **Observabilité** (EPRO-08) : taux de succès/échec par framework et par étape (détection, plan refusé, build, deploy, healthcheck).
11. **Post-déploiement** (EPRO-06) : healthcheck applicatif structuré et rollback honnête (env/DB/volumes/compose non restaurés).

## Références

- `docs/roadmap/engine-pro-issues.md` (EPRO-01 à EPRO-08)
- `docs/architecture/eflex/20-capability-matrix.md` (vue maturité globale)
- `docs/architecture/deployment-monorepos-volumes.md`
- `docs/operations/deployments.md`
- `packages/detector/README.md`
- `packages/detector/src/detect.ts`, `packages/detector/src/types.ts`
- `packages/detector/src/detectors/node.ts`, `python.ts`, `go.ts`, `laravel.ts`
- `packages/renderer/src/render.ts`, `packages/renderer/src/dockerfile.ts`
- `portail/src/worker.ts`