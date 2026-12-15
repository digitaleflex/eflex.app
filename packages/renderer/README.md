# @eflex/renderer

Le renderer transforme un `BuildPlan` (détecteur / `schema/v1.json`) en artefacts de déploiement déterministes. Il ne fait **aucun appel réseau**, n'exécute rien et ne manipule **aucun secret**.

Entrée : `BuildPlan` + contexte (`projectId`, `image`, domaine/réseau/ressources selon le cas).  
Sortie : compose YAML (ou marqueur « compose fourni »), fichiers auxiliaires, Dockerfile si nécessaire, métadonnées (ports, volumes persistants, avertissements).

## API

```ts
import { renderStack, renderDeploymentArtifacts } from "@eflex/renderer";

// Rendu bas niveau (stack)
const stack = renderStack(plan, {
  projectId: "mon-projet",
  image: "ghcr.io/acme/mon-projet:abc123",
  domain: "mon-projet.eflex.app",
});

// Artefacts complets pour le portail/worker
const artifacts = renderDeploymentArtifacts(plan, {
  projectId: "mon-projet",
  image: "ghcr.io/acme/mon-projet:abc123",
  domain: "mon-projet.eflex.app",
});
```

## Ce que produit le renderer

- **`renderStack()`** : `compose`, `files` (ex. `nginx/default.conf`), `envTemplate`, `metadata` (`services`, `ports`, `volumes`, `warnings`).
- **`renderDeploymentArtifacts()`** : ajoute `dockerfile`, `portsExposes`, `buildPack`, `postDeploy`, `persistentVolumes`, et `repositoryCompose` quand le dépôt fournit son propre compose.

Exemple (plan Node simple) :

```json
{
  "version": 1,
  "framework": "node",
  "runtime": "node@22",
  "root": "",
  "install": "npm ci",
  "build": "npm run build",
  "start": "npm start",
  "port": 3000,
  "healthcheck": "/health"
}
```

Résultat (forme) :

```ts
{
  compose: "name: eflex-mon-projet\nservices:\n  app: ...",
  files: {},
  envTemplate: "...",
  portsExposes: 3000,
  buildPack: "dockerfile", // selon le plan
  postDeploy: [],
  services: ["app"],
  persistentVolumes: [],
  warnings: []
}
```

## Règles importantes

- **Déterministe** : même plan + même contexte => même sortie.
- **Pas de secrets** : les variables sensibles sont injectées par l'orchestrateur/Coolify, jamais écrites dans le plan ni dans les artefacts générés.
- **Validation d'identifiant** : `projectId` doit être un slug sûr (`[a-z0-9-]`, minuscules/chiffres/tirets).
- **Compose fourni (`framework: "compose"`)** : le renderer **ne génère pas** de compose. Il renvoie un compose vide et des métadonnées indiquant que le fichier du dépôt fait foi (`repositoryCompose` / `location` / `services`). Coolify relit le compose dans le dépôt.
- **Volumes persistants** : dérivés de `BuildPlan.volumes` ; chemins relatifs montés sous `/app/<chemin>` (compatibilité Nixpacks), chemins absolus conservés. Les noms sont normalisés pour Coolify.
- **Frameworks supportés** : serveurs (`nextjs`, `nuxt`, `node`, `remix`, `solidstart`, `redwoodjs`, `php`, `python`, `go`) → service `app` ; statiques (`static`, `vite`, `astro`, `svelte`, `react`) → service `web` (nginx) ; `laravel` → `app` + `web` + workers/scheduler selon le plan ; `docker`/`eflex-config` → mapping générique. Framework inconnu → `RenderError`.
- **Réseau** : réseau externe `proxy` par défaut (Traefik/Coolify).

## Développement

```bash
pnpm test -- packages/renderer
pnpm typecheck
```

Le package est consommé par le portail via l'alias `@eflex/renderer` (import de types uniquement côté client). Toute évolution du `BuildPlan` doit rester cohérente avec `packages/detector/src/types.ts` et `schema/v1.json`.
