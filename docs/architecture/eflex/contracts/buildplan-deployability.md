# Contrat `BuildPlan` ↔ déployabilité (EPRO-01)

> **Statut :** implémenté partiellement (contrat EPRO-01 en code ; reste UX/migration legacy).  
> **Issue :** `EPRO-01` — [docs/roadmap/engine-pro-issues.md](../../../roadmap/engine-pro-issues.md).  
> **Portée :** chemin produit actuel portail Next.js → API/Prisma → BullMQ/Redis → worker → Coolify. Axiom est gelé ([ADR-0012](../../../adr/0012-eflex-production-coolify-axiom-paused.md)) et hors périmètre.

## Implémentation (état)

**Implémenté (code) :**

- Types détecteur : `BuildPlanDeployability` + champ `deployability` sur `BuildPlan`.
- Schéma : `schema/v1.json` (`deployability` enum + contraintes de cohérence).
- Détecteurs : renseignement de `deployability` (dont `detect` inline/static).
- Décision portail : `deploy-plan` branche la décision sur le contrat (source unique) avec garde-fou legacy.
- Worker : garde-fou sur plan non déployable automatiquement.
- API : gardes sur création et redéploiement (refus avant mise en file quand le plan l'exige).
- UI : avertissement sur la page projet pour les plans nécessitant une action.
- Tests : couverture détecteur/schéma/deploy-plan/worker/API (mapping), dont le smoke mapping EPRO-02 dans `portail/src/lib/deploy-plan.test.ts`.

**Reste à faire :**

- UI flux création/analyse : afficher l'état de déployabilité de façon explicite avant lancement.
- Stratégie plans legacy en base : migration ou normalisation/validation en lecture pour les plans sans `deployability`.
- Renderer : métadonnées/alignement si nécessaire (sans devenir source de vérité).

## Contexte / problème actuel

Le détecteur (`packages/detector/src/detect.ts`) produit un `BuildPlan` valide au sens du type (`packages/detector/src/types.ts`) et du schéma (`schema/v1.json`). Le portail traduit ensuite ce plan en artefacts (`portail/src/lib/deploy-plan.ts` → `@eflex/renderer`) puis le worker (`portail/src/worker.ts`) décide de la voie Coolify.

L'écart actuel est que la **détectabilité** et la **déployabilité automatique** ne sont pas portées par le même contrat :

- Le détecteur peut retourner un plan `framework: "laravel"` avec plusieurs services (`app`, `web`, `queue`, `scheduler`) et des volumes. C'est un plan structurellement valide et utile pour décrire le dépôt.
- Le renderer sait rendre ce plan (`packages/renderer/src/render.ts`, branche `laravel` : services `app`/`web`/`queue`/`scheduler`, volume `storage`, config nginx). Il expose aussi des `persistentVolumes` et un `postDeploy`.
- Le portail calcule un aiguillage implicite dans `portail/src/lib/deploy-plan.ts` :
  - `deploymentKind(plan, artifacts)` renvoie `'compose'` si `plan.framework === 'compose'`, `'invalid-compose'` si compose déclaré mais artefact compose absent, `'multiple-without-compose'` si `artifacts.services.length > 1`, sinon `'single'`.
  - `effectiveBuildPack(plan)` renvoie `dockercompose` / `dockerfile` / `nixpacks|railpack` / `dockerimage` selon le framework ou la source image.
- Le worker refuse explicitement les plans générés multi-services sans compose fourni (`portail/src/worker.ts`, lignes ~452-483) :

  > « Ce plan nécessite plusieurs services (...), mais la plateforme ne génère pas de compose multi-services. ... Action : ajoutez un fichier `docker-compose.yml` (ou `compose.yaml`) ... EFLEX déploiera alors ce compose fourni tel quel (voie D1). »

  Le worker refuse aussi un plan `compose` sans artefact compose exploitable (`invalid-compose`).

Conséquences observées :

1. **Ambiguïté produit** : un résultat « détecté » peut être bloqué tard, au moment du déploiement, alors que la limite est connue dès l'analyse.
2. **Logique implicite** : la décision est dispersée entre `deploy-plan.ts` (`deploymentKind` dérivé des artefacts) et `worker.ts` (refus + message). L'UI/API ne dispose pas d'un signal de contrat simple.
3. **Risque de dérive** : ajouter un framework ou une shape multi-services impose de penser au worker ; sans champ explicite, un nouveau plan multi-services peut retomber dans le même piège.
4. **Cas Laravel** : Laravel est le cas nominal documenté (`docs/architecture/deployment-monorepos-volumes.md` : « Plans multi-services générés sans compose fourni : refusés »), mais le contrat du plan ne l'exprime pas.

## Objectif du contrat

Rendre la déployabilité **explicite, déterministe et portée par le `BuildPlan`**.

Le plan doit répondre, sans exécuter le déploiement :

- ce qui a été détecté (`framework`, `services`, `compose`, etc.) ;
- **comment** ce plan peut être déployé par le portail actuel ;
- si un déploiement automatique est possible, ou quelle action utilisateur est requise.

Le portail/worker ne doit plus déduire la déployabilité à partir d'heuristiques implicites (`artifacts.services.length > 1`) comme source principale ; il doit consommer le champ de contrat et ne garder qu'une garde-fou défensive.

## Proposition de contrat

### Champ proposé

Ajouter un champ obligatoire `deployability` sur `BuildPlan`.

```ts
export type BuildPlanDeployability =
  | 'single-service-generated'
  | 'compose-provided'
  | 'dockerfile-provided'
  | 'generated-multiservice-unsupported';
```

```ts
export interface BuildPlan {
  version: 1;
  // ... champs existants ...
  deployability: BuildPlanDeployability;
}
```

Le champ est placé au niveau du plan (pas seulement dans `DetectionResult`) car il doit survivre à la persistance (`Project.plan` / `ProjectApp.plan`), être relu par le worker, l'API et l'UI, et rester cohérent avec le schéma.

### Sémantique des valeurs

| Valeur | Signification | Déploiement portail actuel | Action utilisateur |
|---|---|---|---|
| `single-service-generated` | Plan mono-service que le portail sait traduire en configuration Coolify (Nixpacks/Railpack ou rendu mono-service). | Oui, voie normale. | Aucune, hors variables/domaine. |
| `compose-provided` | Le dépôt fournit un compose ; le plan est descriptif et le fichier compose fait foi. | Oui, voie D1 (`dockercompose`). | Fournir/maintenir le compose ; déclarer les labels Traefik/domaines selon la doc compose. |
| `dockerfile-provided` | Le dépôt fournit un Dockerfile ; Coolify construit avec ce Dockerfile. | Oui, voie Dockerfile. | Maintenir le Dockerfile. |
| `generated-multiservice-unsupported` | Le détecteur a identifié une shape multi-services réelle, mais la plateforme ne génère pas de compose déployable pour cette shape. | Non, refus explicite avant déclenchement. | Ajouter un `docker-compose.yml`/`compose.yaml` (voie D1) ou fournir un `eflex.json`/Dockerfile ramenant à une shape supportée. |

### Règles de renseignement (détecteur)

Le détecteur renseigne `deployability` au moment où il produit le `BuildPlan` :

- `detectCompose()` → `compose-provided` (le plan a `framework: 'compose'` et `compose.location`).
- `detectDocker()` → `dockerfile-provided` (le plan a `framework: 'docker'`).
- `detectEflexConfig()` :
  - `dockerfile-provided` si la config résolue décrit un Dockerfile fourni ;
  - `single-service-generated` si la config décrit un service unique déployable sans compose ;
  - `generated-multiservice-unsupported` si la config décrit plusieurs services sans compose fourni.
- Détecteurs de framework générant un plan **mono-service** (`nextjs`, `nuxt`, `node`, `python`, `go`, `php` simple, `static`, `vite`, `astro`, `svelte`, `react`, `remix`, `solidstart`, `redwoodjs`, etc.) → `single-service-generated`.
- `detectLaravel()` (plan actuel avec `services.app/web` et potentiellement `queue`/`scheduler`) → `generated-multiservice-unsupported` **tant que** la stratégie EPRO-05 n'est pas décidée et implémentée. C'est le cas qui motive EPRO-01.

Invariants :

- `framework === 'compose'` ⇔ `deployability === 'compose-provided'`.
- `framework === 'docker'` ⇔ `deployability === 'dockerfile-provided'` (sauf décision explicite future documentée par ADR ; à défaut, garder l'équivalence).
- `deployability === 'generated-multiservice-unsupported'` implique que le plan ne doit pas être envoyé au chemin Coolify mono-service.
- `deployability !== 'compose-provided'` implique qu'aucun déploiement `dockercompose` n'est tenté.

### Exemples JSON

#### Next.js mono-service (déployable)

```json
{
  "version": 1,
  "framework": "nextjs",
  "runtime": "node@22",
  "root": "",
  "install": "npm ci",
  "build": "npm run build",
  "start": "npx --no-install next start -p 3000",
  "port": 3000,
  "deployability": "single-service-generated"
}
```

#### Compose fourni par le dépôt (déployable, voie D1)

```json
{
  "version": 1,
  "framework": "compose",
  "runtime": "docker@1",
  "root": "",
  "port": 80,
  "compose": {
    "location": "/docker-compose.yaml",
    "services": ["web", "worker", "redis"],
    "service": "web"
  },
  "deployability": "compose-provided"
}
```

#### Dockerfile fourni (déployable)

```json
{
  "version": 1,
  "framework": "docker",
  "runtime": "docker@1",
  "root": "",
  "port": 8080,
  "dockerfile": "Dockerfile",
  "deployability": "dockerfile-provided"
}
```

#### Laravel multi-services généré (détecté mais non déployable automatiquement)

```json
{
  "version": 1,
  "framework": "laravel",
  "runtime": "php@8.3",
  "root": "",
  "install": "composer install --no-dev --optimize-autoloader",
  "build": "npm ci && npm run build",
  "start": "php-fpm",
  "port": 9000,
  "services": {
    "app": { "command": "php-fpm" },
    "web": { "command": "nginx -g 'daemon off;'", "port": 80 },
    "queue": { "command": "php artisan queue:work --sleep=1 --tries=3", "replicas": 1 },
    "scheduler": { "command": "php artisan schedule:work" }
  },
  "volumes": ["storage"],
  "deployability": "generated-multiservice-unsupported"
}
```

## Règles de décision portail/worker (source unique)

### Principe

La **source unique** de décision est `plan.deployability`. `deploymentKind()` (`portail/src/lib/deploy-plan.ts`) doit être remplacé ou réduit à une projection du contrat, pas à une inférence depuis `artifacts.services.length`.

### Mapping contrat → décision

| `deployability` | Build pack / voie | Comportement |
|---|---|---|
| `single-service-generated` | `dockerfile` seulement si un Dockerfile est explicitement porté par le plan (cas à éviter par invariant) ; sinon `resolveDefaultBuildPack()` (`nixpacks`/`railpack`). | Chemin mono-service existant. |
| `dockerfile-provided` | `dockerfile`. | Chemin Dockerfile existant. |
| `compose-provided` | `dockercompose`. | Chemin D1 existant ; validation compose avant appel Coolify. |
| `generated-multiservice-unsupported` | aucun. | Refus avant création d'application / avant `deploy`. |

### Points d'application

1. **`portail/src/lib/deploy-plan.ts`**
   - Exposer une fonction pure de décision basée sur `plan.deployability` (ex. `deploymentDecision(plan)` ou adapter `deploymentKind`).
   - `effectiveBuildPack(plan)` doit rester cohérent avec le contrat.
   - Conserver une garde défensive : si `deployability` manque (anciens plans persistés avant migration), appliquer le comportement historique dérivé pour compatibilité de lecture, mais marquer le plan comme legacy.

2. **`portail/src/worker.ts`**
   - Lire la décision de `deploy-plan.ts` (contrat) avant la branche image/compose/mono-service.
   - Refuser `generated-multiservice-unsupported` avec le message actionnable actuel (conserver la clarté), sans dépendre de `artifacts.services.length`.
   - Refuser `compose-provided` sans compose exploitable (`invalid-compose`) comme aujourd'hui.
   - Ne jamais créer d'application Coolify ni déclencher de build pour une shape non déployable.

3. **API de création/redéploiement**
   - `POST /api/projects` et les flux de redéploiement doivent pouvoir refuser ou signaler clairement un plan non déployable automatiquement avant mise en file, avec action recommandée.
   - Le refus précoce est préférable au refus en worker, mais le worker reste la garde-fou finale.

4. **UI**
   - Afficher un état explicite : `Détecté`, `Déployable automatiquement`, `Compose requis`, `Dockerfile requis`, `Configuration requise`.
   - Pour `generated-multiservice-unsupported`, afficher la raison et l'action : « Ajoutez un fichier `docker-compose.yml` ou `compose.yaml` à la racine de l'application. »

### Messages utilisateur (référence)

Les messages doivent rester en français, actionnables, sans fuite de secret.

- `generated-multiservice-unsupported` : conserver le fond du message worker actuel (services détectés, pas de compose généré, action D1). Ajouter la mention « déploiement automatique non supporté pour cette forme de plan ».
- `compose-provided` mais compose invalide/absent : conserver le message `invalid-compose` actuel.
- `dockerfile-provided` mais Dockerfile absent au build : erreur Coolify existante, mais le plan doit déjà signaler la dépendance.

## Impact schéma / types / tests

### Fichiers à modifier

| Fichier | Changement attendu |
|---|---|
| `packages/detector/src/types.ts` | Ajouter `BuildPlanDeployability` et `deployability` sur `BuildPlan`. |
| `packages/detector/src/detect.ts` | Propager `deployability` lors de la construction/finalisation des plans (y compris alternatives et monorepo). |
| `packages/detector/src/detectors/*.ts` | Renseigner `deployability` dans chaque plan produit. |
| `packages/detector/src/detectors/laravel.ts` | Renseigner `generated-multiservice-unsupported` (état actuel). |
| `packages/detector/src/detectors/compose.ts` | Renseigner `compose-provided`. |
| `packages/detector/src/detectors/dockerfile.ts` | Renseigner `dockerfile-provided`. |
| `packages/detector/src/detectors/eflex-config.ts` | Renseigner selon la shape résolue. |
| `schema/v1.json` | Ajouter `deployability` (`enum`) au schéma du plan ; décider de la rétrocompatibilité (`required` pour nouveaux plans, stratégie de lecture pour anciens plans persistés). |
| `schema/test.ts` | Inclure le champ dans la validation des fixtures/plans. |
| `packages/renderer/src/render.ts` | Aucune génération de compose multi-services implicite ; s'assurer que la shape rendue est cohérente. Optionnel : exposer un avertissement/métadonnée alignée. |
| `packages/renderer/src/deploy.ts` | Exposer la deployability/shape dans les artefacts si utile à l'affichage (sans devenir source de vérité). |
| `portail/src/lib/deploy-plan.ts` | Faire de `deployability` la source de décision ; adapter `deploymentKind`/`effectiveBuildPack` ; garder garde-fou legacy. |
| `portail/src/worker.ts` | Brancher le refus sur le contrat ; conserver la garde-fou défensive. |
| `portail/src/lib/repo-analysis.ts` | Persister/retourner le champ sans le recalculer côté client. |
| `portail/src/components/deployment-panel.tsx` et UI projet | Afficher l'état détecté/déployable/action requise. |
| `packages/detector/README.md`, `schema/README.md`, `docs/architecture/deployment-monorepos-volumes.md` | Documenter le contrat et les cas non déployables automatiquement. |

### Nouveaux tests à créer

| Test | Objectif |
|---|---|
| `packages/detector/test/deployability.test.ts` | Vérifie le champ pour mono-service, Dockerfile, compose fourni, Laravel multi-services, eflex-config. |
| `portail/src/lib/deploy-plan.deployability.test.ts` | Vérifie le mapping contrat → décision Coolify (`single`/`compose`/refus), y compris garde-fou legacy. |
| `packages/detector/test/fixtures.ts` (mise à jour) | Toutes les fixtures incluent `deployability` cohérent. |
| `packages/renderer/test/*.test.ts` (compléments ciblés) | Vérifie l'absence de régression sur les plans multi-services rendus (Laravel) et la cohérence des métadonnées. |

### Tests existants à mettre à jour

- `packages/detector/test/detect.test.ts` : assertions sur le champ pour les cas représentatifs.
- `schema/test.ts` : validation du champ.
- Tests portail qui construisent des plans inline (`repo-analysis`, `deploy-plan`, worker) : ajouter `deployability`.

## Cas d'acceptation

1. Un plan Laravel détecté porte `deployability: "generated-multiservice-unsupported"`.
2. Un plan compose fourni porte `deployability: "compose-provided"`.
3. Un plan Dockerfile fourni porte `deployability: "dockerfile-provided"`.
4. Un plan Next.js/Node/Python/Go/statique mono-service porte `deployability: "single-service-generated"`.
5. Le portail refuse un plan `generated-multiservice-unsupported` avant la création d'application Coolify ou avant le déclenchement du build, avec un message actionnable mentionnant le compose (D1).
6. Le worker refuse aussi ce cas en garde-fou si un plan legacy/non filtré arrive jusqu'à lui.
7. Aucun plan `generated-multiservice-unsupported` ne passe en déploiement mono-service.
8. Les plans existants supportés (mono-service, Dockerfile, compose) continuent de se déployer sans régression.
9. Toutes les fixtures `schema/` et détecteur valident le schéma mis à jour.

## Limites / hors périmètre

- **Support multi-services généré** : non ouvert. Le contrat rend le refus explicite ; il ne crée pas une voie de génération/déploiement compose. La stratégie produit fait l'objet d'EPRO-05 / ADR-0020.
- **Pas de reprise Axiom** : aucun rapprochement avec `services/engine`, `services/agent`, `services/orchestrator`.
- **Plans legacy en base** : des plans déjà stockés peuvent ne pas avoir `deployability`. La compatibilité legacy est gardée en lecture/décision (garde-fou), mais la migration/normalisation explicite reste à traiter.
- **`docker-image` source plans** : le worker gère aujourd'hui des plans `source: "docker-image"` (`isDockerImageSourcePlan` / `isDockerImagePlan`) qui ne font pas partie du contrat `BuildPlan` détecteur. L'implémentation devra décider soit d'étendre explicitement le contrat, soit de conserver un chemin séparé documenté. Ne pas mélanger implicitement.
- **eflex-config multi-services** : une config explicite peut décrire plusieurs services. Sans compose fourni, elle doit être considérée comme non déployable automatiquement dans l'état actuel du portail, sauf décision contraire documentée.
- **Pas de promesse de support Laravel complet** : la détection Laravel reste utile, mais la déployabilité automatique multi-services n'est pas ouverte par EPRO-01.

## Décision recommandée pour l'implémentation

Implémenter EPRO-01 avant EPRO-05 :

1. introduire le champ et le schéma ;
2. faire passer les détecteurs et fixtures ;
3. brancher `deploy-plan.ts` puis le worker sur le contrat ;
4. exposer l'état dans l'API/UI ;
5. ensuite seulement trancher EPRO-05 (mono-service Laravel par défaut ou compose supporté) via ADR.
