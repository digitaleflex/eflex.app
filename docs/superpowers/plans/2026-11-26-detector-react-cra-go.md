# Detector React CRA + Go Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter la prise en charge complète et déterministe de React CRA (`react-scripts`) et Go (`go.mod`) dans le détecteur, le schéma, le renderer et la vitrine portail.

**Architecture:** Étendre le pattern existant du détecteur : chaque techno reçoit un détecteur pur basé sur `RepoSnapshot`, est enregistrée dans `collectCandidates()`, déclarée dans `Framework`/`schema/v1.json`, mappée dans le renderer/dockerfile, et couverte par fixtures + tests. Aucune détection réseau/fichier hors snapshot.

**Tech Stack:** TypeScript ESM (`.js` imports), Vitest, Ajv 2020, JSON Schema draft 2020-12, renderer Dockerfile/compose déterministe, Next.js portail (marquee).

**Spec:** `docs/superpowers/specs/2026-11-26-detector-react-cra-go-design.md`

## Global Constraints

- Détection déterministe : entrées uniquement `RepoSnapshot`; pas de filesystem/réseau dans `detect()`.
- Ajouter un framework = détecteur + enregistrement dans `collectCandidates()` + fixture dans `allFixtures()` + `Framework` type + `schema/v1.json` + renderer. (AGENTS)
- Toute modification de champ `BuildPlan` met à jour `packages/detector/src/types.ts` et `schema/v1.json`; `schema.test.ts` valide tous les plans/alternatives des fixtures.
- Chaînes user-facing du détecteur (reasons, warnings, questions) en **français**.
- Imports TS relatifs avec suffixe `.js` explicite.
- `pnpm test`, `pnpm typecheck` doivent rester verts; tests ciblés Vitest autorisés pendant le dev.
- Ne pas toucher aux sous-systèmes Axiom gelés.

## Review Focus

- **CRA avec `public/index.html` mais sans `index.html` racine** : doit être détecté comme `react`, pas tomber dans `node` fallback ou `static` générique avec mauvais `publish`.
- **Repo Go sans `main.go` à la racine** : doit produire un plan `go` utilisable avec avertissement explicite, pas un `plan: null` silencieux.
- **Runtime schema strict** : `schema/v1.json` n’accepte aujourd’hui que `node|php|python|static|docker` ; oublier `go` casse `schema.test.ts` et tout plan Go.
- **STATIC_FRAMEWORKS dupliqués** : `packages/renderer/src/render.ts` n’en a pas, mais `dockerfile.ts`, `renderer/src/deploy.ts`, `portail/src/lib/deploy-plan.ts` ont chacun un `Set` statique ; oublier un endroit casse la génération Dockerfile/publish.
- **Ordre `collectCandidates`** : React CRA doit être avant `detectStaticBuild`/`detectNodeFallback` pour éviter une mauvaise classification ; Go doit être avant `detectNodeFallback`.

---

## File Structure

- `packages/detector/src/detectors/react.ts` — détecteur CRA/react-scripts, renvoie `Candidate` framework `react`, runtime `static@1`, `publish: "build"`.
- `packages/detector/src/detectors/go.ts` — détecteur Go, lit `go.mod`, renvoie `Candidate` framework `go`, runtime `go@x.y`, build/start par défaut.
- `packages/detector/src/versions.ts` — ajoute `goRuntime()` et constantes Go.
- `packages/detector/src/confidence.ts` — ajoute `react` et `go` dans `BASE_CONFIDENCE`.
- `packages/detector/src/types.ts` — ajoute `'react' | 'go'` au type `Framework`.
- `packages/detector/src/detect.ts` — importe/enregistre les nouveaux détecteurs dans `collectCandidates()`.
- `schema/v1.json` — ajoute `react`, `go` à `framework.enum` et `go` au pattern `runtime`.
- `packages/detector/test/fixtures.ts` — ajoute fixtures CRA et Go, les enregistre dans `allFixtures()`.
- `packages/detector/test/detect.test.ts` — tests de détection React CRA et Go.
- `packages/detector/test/schema.test.ts` — assertion explicite que runtime `go@1.22` est accepté par le schéma.
- `packages/renderer/src/dockerfile.ts` — traite `react` comme statique, ajoute génération Dockerfile Go.
- `packages/renderer/src/render.ts` — mappe `react` au cas statique, `go` au cas serveur.
- `packages/renderer/src/deploy.ts` — ajoute `react` à `STATIC_FRAMEWORKS`.
- `portail/src/lib/deploy-plan.ts` — ajoute `react` à `STATIC_FRAMEWORKS`.
- `portail/src/components/marketing/tech-marquee.tsx` — retire `soon: true` pour React et Go.
- `portail/src/lib/frameworks.ts` — ajoute libellés framework/runtime pour React et Go.

---

### Task 1: Contrat de type + schéma pour `react` et `go`

**Files:**
- Modify: `packages/detector/src/types.ts`
- Modify: `packages/detector/src/confidence.ts`
- Modify: `schema/v1.json`
- Modify: `packages/detector/test/schema.test.ts`

**Interfaces:**
- Produces: `Framework` accepte `'react' | 'go'`; schema accepte `framework: react|go` et `runtime: go@1.22`.

- [ ] **Step 1: Écrire le test schema qui échoue**

Dans `packages/detector/test/schema.test.ts`, ajouter :

```ts
it('accepte les runtimes Go et le framework react/go', () => {
  expect(
    validate({ version: 1, framework: 'go', runtime: 'go@1.22', root: '', port: 8080 }),
  ).toBe(true);
  expect(
    validate({ version: 1, framework: 'react', runtime: 'static@1', root: '', port: 80 }),
  ).toBe(true);
  expect(
    validate({ version: 1, framework: 'go', runtime: 'node@22', root: '', port: 8080 }),
  ).toBe(true);
});
```

- [ ] **Step 2: Lancer le test pour vérifier l’échec**

Run: `pnpm vitest run packages/detector/test/schema.test.ts`
Expected: FAIL car `react`/`go` ne sont pas dans l’enum schema.

- [ ] **Step 3: Mettre à jour le contrat**

Dans `packages/detector/src/types.ts`, ajouter `'react'` et `'go'` au type `Framework` (garder l’ordre lisible, ex. ajouter `react` près des frameworks JS/static et `go` près des runtimes serveur, ou en fin ; l’ordre du type n’a pas de sémantique). Mettre à jour le commentaire `runtime` pour inclure `go@1.22`.

Dans `packages/detector/src/confidence.ts`, ajouter :

```ts
react: 0.9,
go: 0.88,
```

dans `BASE_CONFIDENCE`.

Dans `schema/v1.json`, ajouter `"react"` et `"go"` dans `properties.framework.enum`; étendre `properties.runtime.pattern` à `^(node|php|python|go|static|docker)@[0-9]+(\\.[0-9]+)?$` et la description runtime pour mentionner `go@1.22`.

- [ ] **Step 4: Relancer le test schema**

Run: `pnpm vitest run packages/detector/test/schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/detector/src/types.ts packages/detector/src/confidence.ts schema/v1.json packages/detector/test/schema.test.ts
git commit -m "feat(detector): add react and go framework contracts"
```

---

### Task 2: Versions Go

**Files:**
- Modify: `packages/detector/src/versions.ts`
- Test: `packages/detector/test/detect.test.ts` (ou test dédié si existant; préférer un test simple dans `detect.test.ts` ou un nouveau `versions` test uniquement si nécessaire — ici garder simple)

**Interfaces:**
- Produces: `DEFAULT_GO_VERSION = '1.22'`, `parseGoVersion(text)`, `goRuntime(goModContent)` retournant `ResolvedRuntime`.

- [ ] **Step 1: Écrire le test qui échoue**

Ajouter dans `packages/detector/test/detect.test.ts` (ou un nouveau fichier `packages/detector/test/versions-go.test.ts` si plus propre) :

```ts
import { goRuntime, parseGoVersion } from '../src/versions.js';

it('parse les versions Go depuis go.mod', () => {
  expect(parseGoVersion('go 1.22')).toBe('1.22');
  expect(parseGoVersion('go 1.22.0')).toBe('1.22');
  expect(parseGoVersion('go 1.21')).toBe('1.21');
  expect(parseGoVersion(null)).toBeNull();
});
```

Si placé dans `detect.test.ts`, ajouter l’import. Sinon créer `packages/detector/test/versions-go.test.ts`.

- [ ] **Step 2: Vérifier l’échec**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "parse les versions Go"`
Expected: FAIL car export absent.

- [ ] **Step 3: Implémenter**

Dans `packages/detector/src/versions.ts`, ajouter :

```ts
export const DEFAULT_GO_VERSION = '1.22';

export function parseGoVersion(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(/^\s*go\s+(\d+\.\d+)(?:\.\d+)?/m);
  if (!match?.[1]) return null;
  return match[1];
}

export function goRuntime(goMod: string | null | undefined): ResolvedRuntime {
  const version = parseGoVersion(goMod) ?? DEFAULT_GO_VERSION;
  return {
    runtime: `go@${version}`,
    version,
    pinned: parseGoVersion(goMod) !== null,
  };
}
```

- [ ] **Step 4: Vérifier le passage**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "parse les versions Go"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/detector/src/versions.ts packages/detector/test/detect.test.ts
git commit -m "feat(detector): add Go runtime version parsing"
```

---

### Task 3: Détecteur React CRA

**Files:**
- Create: `packages/detector/src/detectors/react.ts`
- Modify: `packages/detector/src/detect.ts`
- Modify: `packages/detector/test/fixtures.ts`
- Modify: `packages/detector/test/detect.test.ts`

**Interfaces:**
- Produces: `detectReact(ctx: DetectionContext): Candidate | null`.
- Consumes: `installCommand`, `withJsTooling` de `./node.js`, `BASE_CONFIDENCE`/`scoreConfidence`.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `packages/detector/test/fixtures.ts`, ajouter fixtures :

```ts
export const reactCra = makeSnapshot({
  'package.json': json({
    name: 'react-cra',
    scripts: { start: 'react-scripts start', build: 'react-scripts build', test: 'react-scripts test' },
    dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0', 'react-scripts': '5.0.1' },
  }),
  'public/index.html': '<!doctype html><html><body><div id="root"></div></body></html>\n',
  'src/index.tsx': 'export {};\n',
});

export const reactCraPnpm = makeSnapshot({
  'package.json': json({
    name: 'react-cra',
    scripts: { build: 'react-scripts build', start: 'react-scripts start' },
    dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0', 'react-scripts': '5.0.1' },
  }),
  'pnpm-lock.yaml': 'lockfileVersion: "9.0"\n',
  'public/index.html': '<div id="root"></div>\n',
});
```

Les enregistrer dans `allFixtures()`.

Dans `packages/detector/test/detect.test.ts`, ajouter imports/fixtures et tests :

```ts
it('détecte React CRA comme site statique avec publish build', () => {
  const result = detect(reactCra);
  expect(result.framework).toBe('react');
  expect(result.plan?.framework).toBe('react');
  expect(result.plan?.runtime).toBe('static@1');
  expect(result.plan?.port).toBe(80);
  expect(result.plan?.publish).toBe('build');
  expect(result.plan?.build).toBe('npm run build');
  expect(result.plan?.install).toBe('npm install');
});

it('détecte React CRA avec le gestionnaire de paquets lockfile', () => {
  const result = detect(reactCraPnpm);
  expect(result.framework).toBe('react');
  expect(result.plan?.install).toBe('pnpm install --frozen-lockfile');
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "React CRA"`
Expected: FAIL (framework non détecté / pas react).

- [ ] **Step 3: Implémenter le détecteur**

Créer `packages/detector/src/detectors/react.ts` :

```ts
import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { installCommand, withJsTooling } from './node.js';

function hasReactScripts(ctx: DetectionContext): boolean {
  const deps = ctx.deps();
  if (typeof deps['react-scripts'] === 'string') return true;
  const scripts = ctx.scripts();
  return Object.values(scripts).some((value) => typeof value === 'string' && value.includes('react-scripts'));
}

export function detectReact(ctx: DetectionContext): Candidate | null {
  if (!hasReactScripts(ctx)) return null;

  const pm = ctx.packageManager();
  const plan: BuildPlan = {
    version: 1,
    framework: 'react',
    runtime: 'static@1',
    root: '',
    install: installCommand(ctx),
    build: `${pm} run build`,
    publish: 'build',
    port: 80,
  };

  return withJsTooling(ctx, {
    framework: 'react',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.react, {
      lockfile: ctx.hasJsLockfile(),
    }),
    reasons: [
      'Dépendance ou script `react-scripts` détecté (Create React App).',
      'La sortie est servie en statique avec `publish: build`.',
      `Gestionnaire de paquets détecté : ${pm}.`,
    ],
    warnings: [],
  });
}
```

Dans `packages/detector/src/detect.ts`, importer `detectReact` et l’ajouter dans `collectCandidates()` avant `detectStaticBuild()` (après `detectServerFramework()` ou après `detectRedwoodjs()` — choisir une position qui précède `detectStaticBuild` et `detectNodeFallback` ; recommandation : juste avant `detectStaticBuild`).

- [ ] **Step 4: Vérifier le passage**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "React CRA"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/detector/src/detectors/react.ts packages/detector/src/detect.ts packages/detector/test/fixtures.ts packages/detector/test/detect.test.ts
git commit -m "feat(detector): detect Create React App projects"
```


---

### Task 4: Détecteur Go

**Files:**
- Create: `packages/detector/src/detectors/go.ts`
- Modify: `packages/detector/src/detect.ts`
- Modify: `packages/detector/test/fixtures.ts`
- Modify: `packages/detector/test/detect.test.ts`

**Interfaces:**
- Produces: `detectGo(ctx: DetectionContext): Candidate | null`.
- Consumes: `goRuntime` de `../versions.js`, `BASE_CONFIDENCE`/`scoreConfidence`.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `packages/detector/test/fixtures.ts`, ajouter :

```ts
export const goApp = makeSnapshot({
  'go.mod': 'module example.com/app\n\ngo 1.22.0\n',
  'go.sum': 'example.com/dep v1.0.0 h1:abc=\n',
  'main.go': 'package main\n\nfunc main() {}\n',
});

export const goAppNoMain = makeSnapshot({
  'go.mod': 'module example.com/app\n\ngo 1.21\n',
  'cmd/server/main.go': 'package main\n\nfunc main() {}\n',
});
```

Les enregistrer dans `allFixtures()`.

Dans `packages/detector/test/detect.test.ts`, ajouter tests :

```ts
it('détecte un projet Go avec go.mod', () => {
  const result = detect(goApp);
  expect(result.framework).toBe('go');
  expect(result.plan?.framework).toBe('go');
  expect(result.plan?.runtime).toBe('go@1.22');
  expect(result.plan?.port).toBe(8080);
  expect(result.plan?.install).toBe('go mod download');
  expect(result.plan?.build).toBe('go build -o app .');
  expect(result.plan?.start).toBe('./app');
});

it('détecte Go sans main.go racine avec avertissement', () => {
  const result = detect(goAppNoMain);
  expect(result.framework).toBe('go');
  expect(result.plan?.runtime).toBe('go@1.21');
  expect(result.warnings.join(' ')).toContain('main.go');
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "Go"`
Expected: FAIL.

- [ ] **Step 3: Implémenter le détecteur**

Créer `packages/detector/src/detectors/go.ts` :

```ts
import type { BuildPlan, Candidate, DetectionContext } from '../types.js';
import { BASE_CONFIDENCE, scoreConfidence } from '../confidence.js';
import { goRuntime } from '../versions.js';

export function detectGo(ctx: DetectionContext): Candidate | null {
  if (!ctx.has('go.mod')) return null;

  const goMod = ctx.read('go.mod');
  const version = goRuntime(goMod);
  const hasRootMain = ctx.has('main.go');
  const hasGoSum = ctx.has('go.sum');

  const plan: BuildPlan = {
    version: 1,
    framework: 'go',
    runtime: version.runtime,
    root: '',
    install: 'go mod download',
    build: 'go build -o app .',
    start: './app',
    port: 8080,
  };

  const warnings: string[] = [];
  if (!hasRootMain) {
    warnings.push('Aucun `main.go` trouvé à la racine : vérifiez la commande de build et le point d’entrée.');
  }

  return {
    framework: 'go',
    plan,
    confidence: scoreConfidence(BASE_CONFIDENCE.go, {
      lockfile: hasGoSum,
      pinnedRuntime: version.pinned,
      missingEntrypoint: !hasRootMain,
    }),
    reasons: [
      'Fichier `go.mod` détecté : projet Go.',
      `Version Go retenue : ${version.version}.`,
    ],
    warnings,
  };
}
```

Dans `packages/detector/src/detect.ts`, importer `detectGo` et l’ajouter dans `collectCandidates()` avant `detectNodeFallback()` (après `detectPython()` est un bon emplacement).

- [ ] **Step 4: Vérifier le passage**

Run: `pnpm vitest run packages/detector/test/detect.test.ts -t "détecte un projet Go|détecte Go sans"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/detector/src/detectors/go.ts packages/detector/src/detect.ts packages/detector/test/fixtures.ts packages/detector/test/detect.test.ts
git commit -m "feat(detector): detect Go projects"
```

---

### Task 5: Renderer + Dockerfile + deploy-plan pour React et Go

**Files:**
- Modify: `packages/renderer/src/render.ts`
- Modify: `packages/renderer/src/dockerfile.ts`
- Modify: `packages/renderer/src/deploy.ts`
- Modify: `portail/src/lib/deploy-plan.ts`
- Test: `packages/renderer/test/render.test.ts` (ou tests existants), `packages/renderer/test/deploy.test.ts` si pertinent

**Interfaces:**
- `render.ts` : `react` rendu comme statique, `go` rendu comme service serveur.
- `dockerfile.ts` : `react` dans `STATIC_FRAMEWORKS`; Go génère un Dockerfile multi-étapes simple.
- `deploy.ts` et `portail/src/lib/deploy-plan.ts` : `react` dans `STATIC_FRAMEWORKS`.

- [ ] **Step 1: Écrire/adapter un test renderer qui échoue**

Dans le test renderer approprié (chercher `packages/renderer/test/*.test.ts`), ajouter un cas minimal :

```ts
it('rend un plan React CRA comme site statique', () => {
  const result = renderStack({
    version: 1, framework: 'react', runtime: 'static@1', root: '', install: 'npm install', build: 'npm run build', publish: 'build', port: 80,
  }, { projectId: 'p1', image: 'img', domain: 'example.com', network: 'proxy' });
  expect(result.metadata.services).toContain('web');
});

it('rend un plan Go comme service app', () => {
  const result = renderStack({
    version: 1, framework: 'go', runtime: 'go@1.22', root: '', install: 'go mod download', build: 'go build -o app .', start: './app', port: 8080,
  }, { projectId: 'p1', image: 'img', domain: 'example.com', network: 'proxy' });
  expect(result.metadata.services).toContain('app');
  expect(result.metadata.ports.app).toBe(8080);
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `pnpm vitest run packages/renderer/test/render.test.ts -t "React CRA|Go"`
Expected: FAIL avec “non pris en charge”.

- [ ] **Step 3: Implémenter le mapping renderer**

Dans `packages/renderer/src/render.ts` :
- ajouter `case 'react':` avec les cas statiques (`static/vite/svelte/astro`) pour renvoyer `webService` sur port 80.
- ajouter `case 'go':` avec les cas serveurs (`nextjs/nuxt/node/remix/solidstart/redwoodjs/php/python`) pour `appService` avec `plan.start`, `plan.port`, `plan.healthcheck`.

Dans `packages/renderer/src/dockerfile.ts` :
- ajouter `'react'` à `STATIC_FRAMEWORKS`.
- ajouter le support Go : si `plan.framework === 'go'`, générer un Dockerfile multi-étapes déterministe, par ex. builder `golang:${runtimeVersion(r,'go@','1.22')}-alpine`, `WORKDIR /src`, `COPY . .`, `RUN go mod download` si install, `RUN CGO_ENABLED=0 GOOS=linux go build -o /out/app .` (ou respecter `plan.build` s’il est sûr ; rester simple : utiliser commandes du plan avec garde `safe()`), runtime `alpine:3.20`, `WORKDIR /app`, `COPY --from=build /out/app ./app`, `EXPOSE ${plan.port}`, `CMD ["./app"]` ou `CMD` shell selon plan.start. Préférer utiliser les commandes du plan quand elles sont présentes, mais pour Go un builder est nécessaire ; implémenter un chemin dédié clair.
- mettre à jour `baseImage()` si nécessaire pour ne pas renvoyer node par défaut à Go.

Dans `packages/renderer/src/deploy.ts` et `portail/src/lib/deploy-plan.ts`, ajouter `'react'` à `STATIC_FRAMEWORKS`.

- [ ] **Step 4: Vérifier**

Run: `pnpm vitest run packages/renderer`
Expected: PASS (ou au minimum les nouveaux tests + tests existants renderer).

- [ ] **Step 5: Commit**

```bash
git add packages/renderer/src/render.ts packages/renderer/src/dockerfile.ts packages/renderer/src/deploy.ts portail/src/lib/deploy-plan.ts packages/renderer/test
git commit -m "feat(renderer): support react and go build plans"
```

---

### Task 6: Vitrine portail + libellés

**Files:**
- Modify: `portail/src/components/marketing/tech-marquee.tsx`
- Modify: `portail/src/lib/frameworks.ts`

**Interfaces:**
- Produces: `react` et `go` sans `soon: true`; `frameworkLabel('react')`, `frameworkLabel('go')`, `runtimeLabel('go@1.22')` lisibles.

- [ ] **Step 1: Modifier la vitrine et les libellés**

Dans `tech-marquee.tsx`, retirer `soon: true` pour `react` et `go`.

Dans `portail/src/lib/frameworks.ts`, ajouter :

```ts
react: 'React',
go: 'Go',
```

dans `FRAMEWORK_LABELS`, et :

```ts
go: 'Go',
```

dans `RUNTIME_LABELS`.

- [ ] **Step 2: Vérifier**

Run: `pnpm vitest run portail/src/lib/frameworks` (si test existant) ou `pnpm typecheck:all`.
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add portail/src/components/marketing/tech-marquee.tsx portail/src/lib/frameworks.ts
git commit -m "feat(portal): mark react and go detector support as available"
```

---

### Task 7: Vérification complète

**Files:**
- Modify only if fixes required.

- [ ] **Step 1: Tests détecteur ciblés**

Run: `pnpm vitest run packages/detector/test/detect.test.ts packages/detector/test/schema.test.ts`
Expected: PASS.

- [ ] **Step 2: Tests renderer**

Run: `pnpm vitest run packages/renderer`
Expected: PASS.

- [ ] **Step 3: Suite TS racine pertinente**

Run: `pnpm test`
Expected: PASS. Si des tests portail non liés à la DB échouent pour environnement, documenter; ne pas masquer.

- [ ] **Step 4: Typecheck**

Run: `pnpm typecheck`
Expected: PASS. Puis `pnpm typecheck:all` si le temps le permet.

- [ ] **Step 5: Vérification manuelle rapide**

Run: `pnpm detect` sur un snapshot simulé n’est pas CLI-friendly; à défaut, vérifier via tests/fixtures que `reactCra` et `goApp` sont dans `allFixtures`.

- [ ] **Step 6: Commit final si ajustements**

```bash
git status --short
# commit only intentional files
```

