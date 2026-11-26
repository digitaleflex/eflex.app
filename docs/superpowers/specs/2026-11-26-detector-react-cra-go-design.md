# Design — Détecteur : ajout React CRA + Go

## Contexte

Le détecteur (`packages/detector`) supporte 16 cibles `Framework`. Les signaux produit marquent `React` et `Go` comme « Bientôt » dans `portail/src/components/marketing/tech-marquee.tsx`. L’objectif est d’ajouter une prise en charge complète et déterministe de ces deux cibles.

## Objectifs

- Ajouter **React CRA** (`react-scripts`) comme framework détecté dédié.
- Ajouter **Go** (`go.mod`) comme framework détecté dédié, avec nouveau runtime `go@x.y`.
- Couvrir la chaîne complète : types, schéma, détecteur, renderer/dockerfile, fixtures, tests, vitrine portail.

## Non-objectifs

- Ne pas couvrir tous les projets React (React+Vite reste `vite`, Next reste `nextjs`, etc.). Seulement CRA/react-scripts.
- Ne pas ajouter Ruby/Java/Rust/.NET dans cette session.
- Ne pas faire d’exécution réseau ou de détection non déterministe.

## Design

### React CRA

- **Signal** : `react-scripts` dans `dependencies` ou `devDependencies`, ou scripts contenant `react-scripts`.
- **Framework** : `react`.
- **Plan** : `runtime: "static@1"`, `port: 80`, `publish: "build"`, `install` via `installCommand(ctx)`, `build: "<pm> run build"`.
- **Priorité** : avant fallback Node/générique ; ne pas capter les frameworks JS spécifiques déjà gérés.
- **Raisons/avertissements** : FR, explicites.
- **Renderer** : traité comme statique (`static`/`vite`/`svelte`/`astro`) dans `render.ts` et `dockerfile.ts`.

### Go

- **Signal** : `go.mod` présent.
- **Framework** : `go`.
- **Runtime** : `go@<major.minor>` extrait de `go.mod` (`go 1.22` / `go 1.22.0`), fallback `go@1.22`. Nouvelle fonction `goRuntime()` dans `versions.ts`.
- **Plan** : `install: "go mod download"`, `build: "go build -o app ."`, `start: "./app"`, `port: 8080`.
- **Avertissements** : signaler si `main.go` absent à la racine (point d’entrée à confirmer), sans échouer la détection.
- **Schema** : étendre `Framework` enum et pattern `runtime` pour inclure `go`.
- **Renderer/dockerfile** : image `golang:<version>-alpine` pour build, image runtime légère; mapping serveur dans `render.ts`.

## Fichiers impactés

- `packages/detector/src/detectors/react.ts` (nouveau)
- `packages/detector/src/detectors/go.ts` (nouveau)
- `packages/detector/src/detect.ts`
- `packages/detector/src/types.ts`
- `packages/detector/src/confidence.ts`
- `packages/detector/src/versions.ts`
- `packages/detector/test/fixtures.ts`
- `packages/detector/test/detect.test.ts`
- `packages/detector/test/schema.test.ts` (si nécessaire)
- `schema/v1.json`
- `packages/renderer/src/render.ts`
- `packages/renderer/src/dockerfile.ts`
- `packages/renderer/src/deploy.ts` (si nécessaire)
- `packages/renderer/test/*` (si nécessaire)
- `portail/src/components/marketing/tech-marquee.tsx`

## Vérification

- `pnpm vitest run packages/detector/test/detect.test.ts`
- `pnpm vitest run packages/detector/test/schema.test.ts`
- `pnpm vitest run packages/renderer`
- `pnpm test` (ou sous-ensemble ciblé selon périmètre)
- `pnpm typecheck`

## Risques

- **Go runtime nouveau** : le pattern `runtime` du schema est strict ; oublier une mise à jour casse validation.
- **React CRA vs static générique** : le détecteur doit être prioritaire et ne pas créer de faux positifs.
- **Renderer/dockerfile** : Go nécessite une stratégie image différente des Node/Python/PHP. Garder simple et déterministe.
