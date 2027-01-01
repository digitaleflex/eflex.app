/** Immutable view of a repository. Paths use forward slashes, relative to repo root. */
export interface RepoSnapshot {
  files: string[];
  read: (path: string) => string | null;
}

export interface ServiceSpec {
  command: string;
  replicas?: number; // 1..10
  healthcheck?: string;
  port?: number;
}

/** Informations minimales d'une application appartenant à un workspace JavaScript. */
export interface WorkspaceContext {
  manager: PackageManager;
  /** `package.json#name` du paquet applicatif, quand il est déclaré. */
  name?: string;
  /** Script de build exécutable via le filtre du gestionnaire (généralement `build`). */
  buildScript?: string;
}

/**
 * Compose fourni par le dépôt (framework `compose`).
 *
 * Le plan est **descriptif** : Eflex ne génère, ne fusionne et ne réécrit aucun
 * service. `location` est relatif à la racine de l'application (donc à
 * `base_directory` côté Coolify) et commence toujours par `/`.
 */
export interface ComposeContext {
  /** Chemin du fichier compose, relatif à `root` (ex. `/docker-compose.yaml`). */
  location: string;
  /** Services déclarés par le fichier, dans l'ordre du compose. */
  services: string[];
  /** Service qui porte le domaine public, quand un port HTTP a été identifié. */
  service?: string;
}

/**
 * Déployabilité explicite du plan sur le chemin portail/Coolify actuel.
 * Source unique pour décider si le portail peut déployer automatiquement.
 */
export type BuildPlanDeployability =
  | 'single-service-generated'
  | 'compose-provided'
  | 'dockerfile-provided'
  | 'generated-multiservice-unsupported';

export interface BuildPlan {
  version: 1;
  framework: Framework;
  runtime: string; // "node@22" | "php@8.3" | "python@3.12" | "go@1.22" | "static@1" | "docker@1"
  root: string; // "" for repo root, else "apps/web"
  repoRoot?: string; // set when root !== ""
  /**
   * Fichier compose fourni par le dépôt. Présent uniquement pour
   * `framework: "compose"` : le compose fait foi, le portail ne le génère pas.
   */
  compose?: ComposeContext;
  /**
   * Contexte de workspace JavaScript, présent seulement quand `root` est une
   * application d'un monorepo (marqueurs de workspace à la racine du dépôt).
   * Le déploiement construit alors depuis la racine du dépôt pour que les
   * dépendances internes soient visibles.
   */
  workspace?: WorkspaceContext;
  /** Gestionnaire de paquets JavaScript détecté (utile notamment pour Bun). */
  packageManager?: PackageManager;
  /** Version du gestionnaire de paquets quand elle est déclarée (`bun@1.2.3`, `.bun-version`, etc.). */
  packageManagerVersion?: string;
  install?: string;
  build?: string;
  start?: string;
  port: number;
  healthcheck?: string;
  /** Static output directory relative to `root` (e.g. "dist"); absent when `root` itself is served. */
  publish?: string;
  /** Dockerfile path relative to `root`, only when it is not the default "Dockerfile". */
  dockerfile?: string;
  services?: Record<string, ServiceSpec>;
  volumes?: string[];
  postDeploy?: string[];
  buildEnv?: Record<string, string>;
  /** Public values frozen into the image at build time. Never runtime secrets. */
  buildArgs?: Record<string, string>;
  /** Optional resource hints consumed by the renderer (limits). */
  resources?: {
    cpu?: number;
    memoryMb?: number;
  };
  /** Capacité de déploiement automatique sur le chemin portail/Coolify actuel. Source unique de décision pour le portail/worker. Optionnel pour compatibilité avec les plans stockés avant ce contrat (géré par `planDeployability()`). */
  deployability?: BuildPlanDeployability;
}

export type Framework =
  | 'docker'
  | 'compose'
  | 'eflex-config'
  | 'nextjs'
  | 'nuxt'
  | 'astro'
  | 'vite'
  | 'svelte'
  | 'remix'
  | 'solidstart'
  | 'redwoodjs'
  | 'node'
  | 'laravel'
  | 'php'
  | 'python'
  | 'go'
  | 'react'
  | 'static';

export interface Question {
  id: string;
  prompt: string; // French
  kind: 'select' | 'text' | 'boolean';
  options?: string[];
  default?: string;
}

export interface DetectionResult {
  plan: BuildPlan | null;
  confidence: number; // 0..1, rounded to 2 decimals
  framework: Framework | null;
  reasons: string[]; // French, human-readable, ordered by importance
  warnings: string[]; // French
  questions: Question[]; // empty when confidence >= 0.7
  alternatives: BuildPlan[]; // 0..2 other plausible plans
}

/** Package manager inferred from lockfiles. Deterministic priority: pnpm, yarn, bun, npm. */
export type PackageManager = 'pnpm' | 'yarn' | 'npm' | 'bun';

/** Minimal, loosely typed view of package.json. */
export interface PackageJson {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  engines?: { node?: string };
  packageManager?: string;
  workspaces?: unknown;
  [key: string]: unknown;
}

/** Minimal, loosely typed view of composer.json. */
export interface ComposerJson {
  require?: Record<string, string>;
  'require-dev'?: Record<string, string>;
  [key: string]: unknown;
}

/**
 * Read-only detection context for one application root.
 * All paths passed to `has`, `read` and `list` are relative to `root`.
 */
export interface DetectionContext {
  readonly root: string;
  readonly repoRoot: string;
  readonly files: readonly string[];
  has(path: string): boolean;
  hasRepo(path: string): boolean;
  read(path: string): string | null;
  readRepo(path: string): string | null;
  list(): string[];
  packageJson(): PackageJson | null;
  composerJson(): ComposerJson | null;
  deps(): Record<string, string>;
  scripts(): Record<string, string>;
  packageManager(): PackageManager;
  hasJsLockfile(): boolean;
  hasLockfile(): boolean;
}

/** Internal candidate produced by a detector before final ranking. */
export interface Candidate {
  framework: Framework;
  plan: BuildPlan;
  confidence: number;
  reasons: string[];
  warnings: string[];
  questions?: Question[];
}
