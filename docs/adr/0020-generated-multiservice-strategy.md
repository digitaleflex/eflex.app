# ADR-0020 — Stratégie de déploiement pour les plans multi-services générés (Laravel / workers)

- **Statut :** Accepté (Option A)
- **Date :** 2026-12-15
- **Issue :** EPRO-05 (`docs/roadmap/engine-pro-issues.md`) ; à lier à EPRO-01
- **Remplace :** —
- **Remplacé par :** —

## Contexte

Le détecteur Laravel produit aujourd'hui un plan **multi-services généré**. `packages/detector/src/detectors/laravel.ts` (`detectLaravel`) émet, lorsque les signaux sont présents :

- services : `app` (PHP-FPM, port 9000), `web` (nginx, port 80, healthcheck `/`) ; `queue` (`php artisan queue:work --tries=3 --sleep=1`, 1 réplique) si `app/Jobs/**` ou `laravel/horizon` est détecté ; `scheduler` (`php artisan schedule:work`) si `routes/console.php` ou `app/Console/Kernel.php` est présent ;
- `volumes: ['storage']` ;
- `postDeploy` : migrations + caches Laravel + `php artisan queue:restart` ;
- `build` des assets front uniquement si un script `build` existe (`installCommand(ctx) && runScriptCommand(ctx, 'build')`).

Le renderer sait représenter cette forme. `packages/renderer/src/render.ts` génère un compose avec `app` + `web` nginx + workers (`queue`/`scheduler`) et un volume de stockage partagé ; `packages/renderer/src/dockerfile.ts` génère un Dockerfile PHP/FPM (avec étape `assets` quand `plan.build` existe).

Mais le chemin de production du portail refuse ce plan. `portail/src/lib/deploy-plan.ts` (`deploymentKind`) classe un plan `compose` fourni comme `compose`, un plan non-compose avec plus d'un service comme `multiple-without-compose`, sinon `single`. `portail/src/worker.ts` applique cette décision avant tout appel Coolify :

- `invalid-compose` → échec explicite (fichier compose manquant) ;
- `multiple-without-compose` → échec explicite : « Ce plan nécessite plusieurs services (...), mais la plateforme ne génère pas de compose multi-services. » ; le message mentionne la persistance non appliquée quand `artifacts.persistentVolumes` est non vide et oriente vers l'ajout d'un `docker-compose.yml`/`compose.yaml` (voie D1) ;
- `compose` → relecture du fichier du dépôt (`fetchRepositoryFile`), validation `inspectCompose(content, hosts)` (`portail/src/lib/compose-safety.ts`), puis déploiement Coolify `build_pack=dockercompose` sans génération ni réécriture du fichier.

La voie compose fournie (D1) est réelle mais contrainte (voir `docs/architecture/deployment-monorepos-volumes.md`, `docs/operations/deployments.md`) :

- le worker ne crée **aucun** stockage Coolify pour un compose (`ensureApplicationStorages` sauté) ; les volumes doivent être déclarés dans le compose du dépôt ;
- `postDeploy` n'est **pas** exécuté automatiquement pour un compose (journalisé : utiliser un service one-shot `restart: "no"`) ;
- les variables d'environnement sont injectées via le `.env` commun Coolify (visibles par tous les services) ;
- les labels Traefik `websecure` et le réseau `proxy` doivent être portés par le compose du dépôt (les `custom_labels` ne s'appliquent pas au build pack compose) ;
- `inspectCompose` refuse les clauses dangereuses (privilège, `network_mode: host`, espaces de noms hôte, `cap_add`/`devices`/`security_opt`/`volumes_from`, montages hôte, pilotes/options de volume, réseaux/volumes externes hors `proxy`, `include`/`extends.file`, labels Coolify réservés, routeurs TCP/UDP, règles Traefik hors domaines du projet) et avertit sur les routeurs incomplets.

Conséquence produit : un dépôt Laravel standard peut être **détecté** avec un plan riche (queue, scheduler, storage, postDeploy) puis **bloqué** au déploiement, parce que la capacité générée n'est pas supportée par le portail. L'écart est connu (EPRO-01/EPRO-05) mais il n'est pas porté par le contrat du plan ; il est découvert dans le worker.

Périmètre : chemin produit actuel portail + Coolify (ADR-0012). Axiom reste gelé et hors périmètre.

## Décision à prendre

Choisir une stratégie explicite pour les plans multi-services générés, en commençant par Laravel, afin qu'un résultat « détecté » ne promette pas un déploiement impossible. La décision doit être couplée au contrat de déployabilité EPRO-01 (`deployability` / `supportedShape`) pour que la décision soit prise sur une source unique (détecteur/contrat), pas implicitement dans le worker.

### Option A — Généré mono-service web par défaut ; workers via compose explicite

Le détecteur Laravel émet par défaut un plan **mono-service déployable** (service web public uniquement, pas de `queue`/`scheduler` dans le plan généré). Les besoins queue/scheduler/stockage partagé/migrations orchestrées sont traités par un **compose fourni par le dépôt** (voie D1) ou par une configuration explicite ultérieure.

Comportement concret :
- `detectLaravel` ne produit plus `services.queue` / `services.scheduler` / `volumes` / `postDeploy` multi-services par défaut ; il produit un plan dont la shape est `single-service-generated` (ex. service web, port 80, commandes build/install connues).
- La détection conserve des **signaux** (jobs, Horizon, scheduler, storage) sous forme de raisons/avertissements/questions actionnables : « file d'attente détectée : ajoutez un compose pour un worker dédié ».
- Un projet Laravel avec compose fourni continue d'emprunter la voie D1 (`framework: compose`), qui fait foi.
- Le renderer n'a plus à produire un compose multi-services généré pour le cas Laravel standard ; la branche Laravel multi-services du renderer devient soit inutilisée, soit réservée à un shape explicitement supporté.

### Option B — Générer un compose supporté et déployer via la voie compose

Le détecteur/renderer produit un **compose généré supporté** (fichier ou structure équivalente) pour les plans multi-services, et le portail le déploie via la voie compose.

Comportement concret :
- Introduire une shape de plan/deployabilité distincte (ex. `generated-compose`) portée par le contrat EPRO-01.
- Le renderer/deploy génère le compose (services, volumes, réseau `proxy`, labels Traefik `websecure`, service one-shot de migration) et le portail le fournit à Coolify selon un mécanisme compatible avec les contraintes Coolify 4.7.3 (pas de réécriture implicite du dépôt ; pas de `docker_compose_raw` fragile comme source de vérité long terme sans décision).
- `inspectCompose` (ou un validateur équivalent) doit valider le compose généré avant envoi ; les règles de sécurité existantes restent non négociables.
- Les domaines/labels/TLS, le routage du service public, les volumes nommés, les migrations (`postDeploy`) et les workers doivent être couverts de bout en bout.

### Option C — Garder la détection riche mais marquer explicitement non déployable (statut quo structuré)

Conserver le plan Laravel multi-services comme sortie de détection, mais rendre l'impossibilité de déploiement généré **explicite dans le contrat** et dans l'UI/API, jusqu'à ce que la voie compose générée soit complète.

Comportement concret :
- Ajouter le champ de déployabilité EPRO-01 ; le plan Laravel multi-services généré est marqué `unsupported-generated-multiservice` (ou équivalent).
- Le portail refuse avant mise en file (pas seulement au worker), avec la même action recommandée qu'aujourd'hui (ajouter un compose).
- L'API/UI affiche « détecté / non déployable automatiquement / compose requis ».
- Aucun changement de comportement de déploiement : la voie D1 compose fourni reste la seule voie multi-services supportée.

## Décision

**Option A retenue** (décision produit, 2026-12-15) : plan Laravel mono-service généré par défaut, déployable automatiquement ; queue/worker/scheduler/stockage partagé/migrations orchestrées via compose fourni (D1) ou configuration explicite.

Le mécanisme de contrat EPRO-01 (déployabilité explicite) reste en place pour tout futur plan multi-services généré.

Justification technique :

- L'Option B est la seule qui préserve la promesse « Laravel avec queue/scheduler sans écrire de compose », mais elle cumule les zones à risque déjà documentées : Coolify 4.7.3 ne combine pas Dockerfile/compose généré avec source dépôt de façon fiable (`docs/architecture/deployment-monorepos-volumes.md`), les labels `websecure` doivent être exacts, `postDeploy` n'est pas exécuté pour les composes, les volumes ne sont pas créés par le worker pour la voie compose, et la sécurité du compose doit rester bloquante.
- L'Option A supprime le faux positif produit le plus visible (Laravel détecté puis refusé) en alignant la forme générée sur la capacité réellement supportée par le chemin Nixpacks/Dockerfile mono-service.
- L'Option C est le minimum de vérité produit et peut être livrée via EPRO-01 sans changer la stratégie de rendu ; elle ne résout pas seule l'expérience Laravel, mais elle rend le refus explicite et testable.

La décision finale doit confirmer : (1) la shape Laravel générée supportée par défaut ; (2) si les workers/scheduler font partie du MVP supporté ; (3) le point d'entrée utilisateur quand un compose est requis.

## Conséquences

### Positives

- Rend l'écart « détecté » vs « déployable » explicite et testable (contrat EPRO-01).
- Évite les déploiements partiels trompeurs (web sans worker, migrations non jouées, stockage non monté).
- Réutilise la voie D1 existante, déjà bornée par `inspectCompose` et documentée.
- Limite la surface Coolify au comportement déjà prouvé (mono-service ou compose fourni).

### Négatives / contraintes

- Option A : perte de fidélité de détection Laravel (les workers/scheduler ne sont plus générés) ; nécessite une communication UX claire.
- Option B : coût élevé (génération compose sûre, labels Traefik, domaines, volumes, migrations one-shot, stratégie de livraison à Coolify, tests e2e/staging) et risque de régression sécurité si la validation est contournée.
- Option C : ne débloque pas Laravel multi-services ; conserve un refus, mais plus honnête.
- Dans tous les cas, les migrations de base et la restauration restent des opérations à contrat explicite (pas de rollback DB implicite).

### Points de vigilance sécurité

- Ne jamais assouplir `inspectCompose` pour faire passer un compose généré.
- Ne jamais injecter de secrets dans un compose généré/commité ; garder le flux `.env`/variables Coolify existant.
- Les labels Traefik générés doivent être limités aux domaines du projet (règle déjà enforced par `inspectCompose` quand `allowedHosts` est fourni).
- Les volumes nommés/externes/réseaux externes hors `proxy` restent interdits sauf décision sécurité dédiée.

## Plan d'implémentation

Implémentation **conditionnée à l'option retenue**. L'ordre ci-dessous privilégie le contrat avant le comportement.

### Prérequis transversal (EPRO-01)

Fichiers impactés :
- `packages/detector/src/types.ts` — ajouter le champ de déployabilité (shape supportée).
- `schema/v1.json` / `schema/test.ts` — valider le champ.
- `packages/detector/src/detect.ts` et détecteurs concernés — renseigner la shape.
- `portail/src/lib/deploy-plan.ts` — exposer une décision basée sur le contrat (source unique).
- `portail/src/worker.ts` — supprimer la logique implicite de refus au profit du contrat ; conserver les garde-fous compose/sécurité.
- `portail/src/lib/repo-analysis.ts` et API/UI de déploiement — remonter l'état « détecté / déployable / compose requis / non supporté ».
- `docs/architecture/eflex/contracts/buildplan-deployability.md` (nouveau) — contrat.

Tests nouveaux/à adapter :
- `packages/detector/test/deployability.test.ts` (nouveau).
- `portail/src/lib/deploy-plan.deployability.test.ts` (nouveau).
- fixtures `packages/detector/test/fixtures.ts` + `packages/renderer/test/render.test.ts`.

### Si Option A

Fichiers impactés :
- `packages/detector/src/detectors/laravel.ts` — émettre un plan mono-service par défaut ; conserver les signaux queue/scheduler en `warnings`/`questions`/`reasons`.
- `packages/renderer/src/render.ts` — retirer ou neutraliser la génération Laravel multi-services non supportée.
- `packages/renderer/src/dockerfile.ts` — vérifier le Dockerfile Laravel mono-service (port/commande web).
- `packages/detector/README.md`, `docs/architecture/deployment-monorepos-volumes.md`, `docs/operations/deployments.md`, `docs/architecture/eflex/20-capability-matrix.md` — documenter le chemin supporté.

Nouveaux fichiers :
- `docs/adr/0013-generated-multiservice-strategy.md` (ce document, renuméroté).
- `docs/operations/laravel.md` — prérequis DB, queue, scheduler, storage, migrations, chemin compose D1.
- `packages/detector/test/laravel.deployability.test.ts`.
- `portail/src/lib/deploy-plan.laravel.test.ts`.

### Si Option B

Fichiers impactés (en plus du prérequis) :
- `packages/renderer/src/render.ts` / `packages/renderer/src/deploy.ts` — génération compose déterministe (services, volumes nommés, labels `websecure`/`proxy`, service one-shot migration).
- `portail/src/lib/deploy-plan.ts` — nouvelle shape `generated-compose` ; décision de build pack/domaines.
- `portail/src/worker.ts` — branche de déploiement compose généré, avec validation `inspectCompose` obligatoire et absence de `postDeploy` Coolify implicite.
- `portail/src/lib/compose-safety.ts` — seulement si une capacité strictement nécessaire manque ; pas d'assouplissement de sécurité.
- `schema/v1.json` / `packages/detector/src/types.ts` — shape/metadata du compose généré.

Nouveaux fichiers :
- `docs/architecture/eflex/contracts/generated-compose.md`.
- `packages/renderer/test/laravel-compose.generated.test.ts`.
- `portail/src/lib/compose-generated.test.ts`.
- preuve staging documentée (smoke Laravel réel).

### Si Option C

Fichiers impactés (en plus du prérequis) :
- `packages/detector/src/detectors/laravel.ts` — marquer la shape générée comme `unsupported-generated-multiservice`.
- `portail/src/worker.ts` / `portail/src/lib/deploy-plan.ts` — refus avant mise en file, message aligné.
- UI projet / `deployment-panel` — afficher l'action « ajouter un compose ».

Nouveaux fichiers :
- `packages/detector/test/laravel.deployability.test.ts`.
- `portail/src/lib/deploy-plan.laravel.test.ts`.
- `docs/operations/laravel.md`.

## Critères d'acceptation

- Un projet Laravel standard a un chemin supporté documenté, sans blocage ambigu :
  - Option A : déploiement mono-service web supporté ; workers/scheduler via compose D1 documenté.
  - Option B : compose généré déployé via voie compose, avec preuve staging.
  - Option C : détection marquée non déployable automatiquement, refus avant file, action compose explicite.
- Aucun plan multi-services **généré** n'est déployé comme s'il était supporté sans que sa shape de déployabilité le déclare explicitement.
- Le refus/utilisation de la voie compose est déterminé par le contrat de plan (EPRO-01), pas par une heuristique dispersée.
- Les cas queue/scheduler/volumes/migrations ont un comportement explicite (supporté, ou non supporté avec action).
- `inspectCompose` reste bloquant pour les clauses dangereuses ; aucun secret n'est écrit dans un compose/fichier généré.
- Matrice de capacités (`docs/architecture/eflex/20-capability-matrix.md`) et docs opérations mises à jour avec la même vérité.
- Tests : fixture détecteur Laravel, test renderer/deploy-plan selon l'option, validation schéma, non-régression du chemin compose fourni D1.

## Alternatives considered

1. **Déployer le multi-services généré par Nixpacks sans compose.** Rejeté : Coolify/Nixpacks ne matérialise pas les services voisins/volumes partagés/workers comme le plan l'exprime ; le worker refuse déjà ce cas pour éviter un faux succès.
2. **Écrire automatiquement un compose dans le dépôt utilisateur.** Rejeté : modification implicite du dépôt client, dette de synchronisation, risque de conflit avec le compose applicatif, et violation du principe « le compose du dépôt fait foi ».
3. **Relancer Axiom / exécuteur maison pour les workers.** Rejeté par ADR-0012 (Axiom gelé, Coolify seul backend de production).
4. **Continuer le statu quo sans contrat.** Rejeté : le blocage reste tardif (worker), ambigu côté API/UI, et non testable comme capacité produit.
